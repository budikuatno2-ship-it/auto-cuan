'use strict';
/**
 * V3-F07 / V6.5.4 — /api/landing-snapshot (publik, tanpa auth).
 * Menyajikan snapshot EOD riil Three-Horizon terbaru (`data/three-horizon-latest.json`)
 * dengan fallback ke snapshot v3f04 hanya jika file Three-Horizon belum ada.
 * 0 mock, 0 sintetis. Gagal jujur bila file hilang/korup (success:false).
 */
const fs = require('fs');
const path = require('path');
const { resolveScreenerViewer, setPrivateNoStoreHeaders } = require('../lib/screener-auth');

function readJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (_) {
    return null;
  }
}

function num(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function pickRow(r, fallbackHorizonLabel) {
  if (!r || typeof r !== 'object') return null;
  const ticker = String(r.ticker || '').toUpperCase().trim();
  const lastPrice = num(r.last_price != null ? r.last_price : r.close);
  if (!ticker || lastPrice == null || lastPrice < 1) return null;
  const entryLow = num(r.entry_low != null ? r.entry_low : r.entry2);
  const entryHigh = num(r.entry_high != null ? r.entry_high : (r.entry1 != null ? r.entry1 : r.entry));
  const sl = num(r.stop_loss != null ? r.stop_loss : r.sl);
  if (entryLow != null && entryLow < 1) return null;
  if (sl != null && sl < 1) return null;
  const rawStatus = r.status != null ? String(r.status).trim().toUpperCase() : null;
  const rawReadiness = r.readiness != null ? String(r.readiness).trim().toUpperCase() : null;
  return {
    ticker,
    emiten: r.emiten || r.company_name || ticker,
    score: num(r.score != null ? r.score : r.conviction_score),
    last_price: lastPrice,
    entry_low: entryLow,
    entry_high: entryHigh,
    entry: entryHigh,
    tp: num(r.tp1 != null ? r.tp1 : r.tp),
    tp2: num(r.tp2),
    sl,
    rr: num(r.risk_reward != null ? r.risk_reward : r.rr),
    change_pct: num(r.change_pct),
    volume_ratio: num(r.volume_ratio_20d != null ? r.volume_ratio_20d : r.volume_ratio),
    rsi14: num(r.rsi14),
    readiness: rawReadiness,
    status: rawStatus || 'UNKNOWN',
    holding_label: r.holding_label || fallbackHorizonLabel || null,
    horizon: r.horizon || r.horizon_key || null,
    signal_age_status: r.signal_age_status || null,
    signal_age_label: r.signal_age_label || null,
    machine: r.holding_label || r.horizon_label || r.machine || fallbackHorizonLabel || 'Three-Horizon EOD',
    trade_date: r.trade_date != null ? String(r.trade_date) : null
  };
}

function resolveDataFile(root, relName) {
  const dirs = [];
  if (process.env.AUTO_CUAN_DATA_DIR) dirs.push(process.env.AUTO_CUAN_DATA_DIR);
  dirs.push(path.join(root, 'data'));
  for (const dir of dirs) {
    try {
      const cand = path.join(dir, relName);
      if (fs.existsSync(cand)) return cand;
    } catch (_) {}
  }
  return path.join(root, 'data', relName);
}

function resolveCanonicalEodDate() {
  try {
    const src = require('../lib/canonical-daily-history-source');
    if (src && typeof src.readLatestTradeDate === 'function') {
      const d = src.readLatestTradeDate();
      if (d) return String(d).slice(0, 10);
    }
  } catch (_) {}
  try {
    const store = require('../lib/financial-fundamentals-adapter');
    const h = store && typeof store.openStoreReadOnly === 'function' ? store.openStoreReadOnly() : null;
    if (h && h.db) {
      const r = h.db.prepare("SELECT MAX(substr(row_key, -10)) AS d FROM market_rows WHERE table_name = 'stock_daily_history'").get();
      if (r && r.d && /^\d{4}-\d{2}-\d{2}$/.test(r.d)) return r.d;
    }
  } catch (_) {}
  return null;
}

function buildThreeHorizonLanding(threeDoc, top5Doc, eodCandleDate) {
  if (!threeDoc || !threeDoc.horizons || !threeDoc.trade_date) return null;
  const tradeDate = String(threeDoc.trade_date).slice(0, 10);
  const canonicalPubStatus = String(
    (top5Doc && (top5Doc.publication_status || top5Doc.data_status)) ||
    threeDoc.publication_status ||
    ''
  ).trim().toUpperCase();
  const top5Blocked = Boolean(
    top5Doc && (top5Doc.data_status === 'BLOCKED' || top5Doc.publication_blocked === true || top5Doc.top5_locked === false)
  );
  const isSkewedBehindEod = Boolean(eodCandleDate && tradeDate < eodCandleDate);
  const missingCanonicalStatus = !canonicalPubStatus || ['UNKNOWN', 'NOT_READY', 'DRAFT', 'ARCHIVE_ONLY'].includes(canonicalPubStatus);
  const isHistoricalSnapshot = isSkewedBehindEod || top5Blocked || missingCanonicalStatus;
  const publicationStatus = top5Blocked
    ? 'BLOCKED'
    : (isSkewedBehindEod ? 'HISTORICAL_BEHIND_EOD' : (canonicalPubStatus || 'NOT_READY'));
  const hMap = threeDoc.horizons;
  const specs = [
    { key: 'potensi_besok', label: 'Potensi Besok (1–5H)' },
    { key: 'short_swing', label: 'Short Swing (3–10H)' },
    { key: 'swing', label: 'Swing (7–30H)' }
  ];

  const horizonsOut = {};
  const sectors = [];
  for (const s of specs) {
    const src = hMap[s.key] || {};
    const list = (Array.isArray(src.top20) ? src.top20 : (Array.isArray(src.picks) ? src.picks : []))
      .map((r) => {
        const picked = pickRow(r, src.holding_label || s.label);
        if (!picked) return null;
        const hasValidPlanLevels = picked.entry_low != null && picked.entry_high != null && picked.sl != null && picked.tp != null && picked.sl < picked.entry_low && picked.tp > picked.entry_high;
        const hasExplicitReady = (picked.readiness === 'READY' || picked.status === 'READY') && picked.readiness !== 'NOT_READY' && picked.status !== 'NOT_READY' && picked.status !== 'UNKNOWN';
        const rowActive = !isHistoricalSnapshot && hasExplicitReady && hasValidPlanLevels;
        if (isHistoricalSnapshot) {
          picked.status = 'HISTORIS';
          picked.signal_age_status = 'HISTORIS';
          picked.signal_age_label = 'Arsip Historis';
          picked.plan_active = false;
          picked.entry_low = null;
          picked.entry_high = null;
          picked.entry = null;
          picked.tp = null;
          picked.tp2 = null;
          picked.sl = null;
          picked.rr = null;
        } else if (!rowActive) {
          picked.status = picked.status === 'UNKNOWN' ? 'NOT_READY' : picked.status;
          picked.plan_active = false;
          picked.entry_low = null;
          picked.entry_high = null;
          picked.entry = null;
          picked.tp = null;
          picked.tp2 = null;
          picked.sl = null;
          picked.rr = null;
        } else {
          picked.plan_active = true;
        }
        return picked;
      })
      .filter(Boolean);
    horizonsOut[s.key] = {
      key: s.key,
      label: src.holding_label || s.label,
      published_count: list.length,
      universe_count: num(src.universe_count) || list.length,
      max_holding_days: num(src.holding_days_max),
      top5: list.slice(0, 5)
    };
    let sumChg = 0; let cnt = 0; let leader = list[0] ? list[0].ticker : null;
    for (const r of list) {
      if (r.change_pct != null) { sumChg += r.change_pct; cnt += 1; }
    }
    sectors.push({
      name: s.label,
      key: s.key,
      change_pct: cnt > 0 ? Math.round((sumChg / cnt) * 100) / 100 : null,
      leader
    });
  }

  const primaryList = (horizonsOut.short_swing && horizonsOut.short_swing.top5.length)
    ? horizonsOut.short_swing.top5
    : ((horizonsOut.potensi_besok && horizonsOut.potensi_besok.top5) || []);
  const dtSource = (horizonsOut.potensi_besok && horizonsOut.potensi_besok.top5) || [];
  const dtSignals = dtSource.slice(0, 3).map((r) => ({
    ticker: r.ticker,
    signal_type: isHistoricalSnapshot ? 'HISTORIS' : (r.plan_active ? 'READY' : (r.status || 'NOT_READY')),
    entry: r.plan_active ? r.entry : null,
    tp: r.plan_active ? r.tp : null,
    sl: r.plan_active ? r.sl : null,
    rr: r.plan_active ? r.rr : null,
    plan_active: Boolean(r.plan_active),
    last_price: r.last_price,
    change_pct: r.change_pct,
    created_at: tradeDate
  }));

  return {
    trade_date: tradeDate,
    eod_candle_date: eodCandleDate || null,
    session_status: isHistoricalSnapshot ? 'HISTORICAL_SNAPSHOT' : 'FINAL_EOD',
    publication_status: publicationStatus,
    is_eod_final: !isHistoricalSnapshot,
    is_historical_snapshot: isHistoricalSnapshot,
    sectors,
    dt_signals: dtSignals,
    top_picks: primaryList.slice(0, 5),
    horizons: horizonsOut,
    generated_at: threeDoc.generated_at || new Date().toISOString(),
    source: 'three-horizon-latest'
  };
}

function sanitizeLandingForPublic(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return snapshot;
  const cleanSectors = Array.isArray(snapshot.sectors)
    ? snapshot.sectors.map((s) => ({
        name: s.name,
        key: s.key,
        change_pct: s.change_pct,
        leader: null
      }))
    : [];

  let cleanHorizons = undefined;
  let totalUniverse = num(snapshot.universe_count) || null;
  if (snapshot.horizons && typeof snapshot.horizons === 'object') {
    cleanHorizons = {};
    for (const key of Object.keys(snapshot.horizons)) {
      const h = snapshot.horizons[key] || {};
      const uCount = num(h.universe_count);
      if (uCount && (!totalUniverse || uCount > totalUniverse)) totalUniverse = uCount;
      cleanHorizons[key] = {
        key: h.key || key,
        label: h.label || null,
        universe_count: uCount,
        max_holding_days: num(h.max_holding_days),
        top5: []
      };
    }
  }

  return {
    trade_date: snapshot.trade_date || null,
    eod_candle_date: snapshot.eod_candle_date || null,
    session_status: snapshot.session_status || null,
    publication_status: snapshot.publication_status || null,
    is_eod_final: Boolean(snapshot.is_eod_final),
    is_historical_snapshot: Boolean(snapshot.is_historical_snapshot),
    universe_count: totalUniverse,
    public_redacted: true,
    sectors: cleanSectors,
    dt_signals: [],
    top_picks: [],
    ...(cleanHorizons ? { horizons: cleanHorizons } : {}),
    generated_at: snapshot.generated_at || null,
    source: snapshot.source || 'three-horizon-latest'
  };
}

let _cachedThreeSnap = null;
let _cachedThreeSnapAt = 0;
let _cachedThreeSnapSig = null;
const LANDING_CACHE_TTL_MS = 30 * 1000;

module.exports = async function handler(req, res) {
  try {
    const method = String((req && req.method) || 'GET').toUpperCase();
    setPrivateNoStoreHeaders(res);
    if (method !== 'GET' && method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ success: false, error: 'Method tidak didukung.' }));
    }

    const viewer = await resolveScreenerViewer(req);
    const allowPrivatePicks = Boolean(viewer && viewer.ok && viewer.premium === true);

    const now = Date.now();
    const { getSnapshotVersionSig } = require('../lib/snapshot-mtime-guard');
    const snapSig = getSnapshotVersionSig();
    const root = path.resolve(__dirname, '..');

    let threeSnap = null;
    if (_cachedThreeSnap && _cachedThreeSnapSig === snapSig && (now - _cachedThreeSnapAt < LANDING_CACHE_TTL_MS)) {
      threeSnap = _cachedThreeSnap;
    } else {
      const threeDoc = readJson(resolveDataFile(root, 'three-horizon-latest.json'));
      const top5Doc = readJson(resolveDataFile(root, 'top5-radar.json'));
      const eodCandleDate = resolveCanonicalEodDate();
      threeSnap = buildThreeHorizonLanding(threeDoc, top5Doc, eodCandleDate);
      if (threeSnap) {
        _cachedThreeSnap = threeSnap;
        _cachedThreeSnapAt = now;
        _cachedThreeSnapSig = snapSig;
      }
    }

    if (threeSnap) {
      const outSnapshot = allowPrivatePicks ? threeSnap : sanitizeLandingForPublic(threeSnap);
      const bodyStr = JSON.stringify({
        success: true,
        stale: outSnapshot.is_historical_snapshot,
        updated_at: outSnapshot.generated_at,
        snapshot: outSnapshot
      });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(bodyStr);
    }

    const k = readJson(resolveDataFile(root, 'screener-v3f04-konglo.json'));
    const n = readJson(resolveDataFile(root, 'screener-v3f04-nonkonglo.json'));
    const d = readJson(resolveDataFile(root, 'screener-v3f04-daytrade.json'));
    if (!k || !n || !d) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ success: false, error: 'Snapshot EOD belum tersedia.' }));
    }
    const tradeDate = k.trade_date || n.trade_date || d.trade_date || null;
    const sessionOk = (k.session_status === 'FINAL_EOD' && k.is_eod_final === true)
      && (n.session_status === 'FINAL_EOD' && n.is_eod_final === true)
      && (d.session_status === 'FINAL_EOD' && d.is_eod_final === true);
    if (!tradeDate || sessionOk !== true) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ success: false, error: 'Snapshot EOD belum final.' }));
    }
    const kRows = Array.isArray(k.results) ? k.results.map((r) => pickRow(r, 'Short Swing')).filter(Boolean) : [];
    const nRows = Array.isArray(n.results) ? n.results.map((r) => pickRow(r, 'Swing')).filter(Boolean) : [];
    const dPub = Array.isArray(d.results) ? d.results.map((r) => pickRow(r, 'Potensi Besok')).filter(Boolean) : [];
    const dRadar = (Array.isArray(d.radar) ? d.radar : []).map((r) => pickRow(r, 'Potensi Besok')).filter(Boolean);
    const dtSource = dPub.length ? dPub : dRadar.slice(0, 3);
    const dtSignals = dtSource.slice(0, 3).map((r) => ({
      ticker: r.ticker, signal_type: r.status || 'WATCH', entry: r.entry, tp: r.tp, sl: r.sl, rr: r.rr,
      last_price: r.last_price, change_pct: r.change_pct, created_at: tradeDate
    }));
    const combined = kRows.concat(nRows).filter((r) => r.score != null).sort((a, b) => b.score - a.score).slice(0, 5);
    const fullFallbackSnap = {
      trade_date: tradeDate,
      session_status: 'FINAL_EOD',
      is_eod_final: true,
      universe_count: Math.max(num(k.universe_count) || 0, num(n.universe_count) || 0, num(d.universe_count) || 0) || null,
      sectors: [],
      dt_signals: dtSignals,
      top_picks: combined,
      konglo: { published_count: k.published_count, universe_count: k.universe_count },
      nonkonglo: { published_count: n.published_count, universe_count: n.universe_count },
      daytrade: { published_count: d.published_count, radar_count: dRadar.length },
      generated_at: new Date().toISOString(),
      source: 'eod-screener-v3f04'
    };
    const bodyStr = JSON.stringify({
      success: true,
      stale: false,
      updated_at: k.calculated_at || k.updated_at || new Date().toISOString(),
      snapshot: allowPrivatePicks ? fullFallbackSnap : sanitizeLandingForPublic(fullFallbackSnap)
    });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(bodyStr);
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ success: false, error: 'Gagal membaca snapshot EOD.' }));
  }
};

module.exports.buildThreeHorizonLanding = buildThreeHorizonLanding;
module.exports.sanitizeLandingForPublic = sanitizeLandingForPublic;
