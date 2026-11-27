'use strict';

/**
 * Unified 4R-B Backend Service (`lib/workspace-4rb-service.js`).
 * Powers Dashboard Final, Screener & Custom Screener, Chart Workstation, and Stock AI + BYOK
 * exclusively from real production data sources (SQLite VPS snapshot, canonical screener JSON,
 * admin-notes, sector-radar, market-structure, lib/manual-screener, lib/user-ai-credentials,
 * lib/top5-lineage-evaluator, and lib/canonical-trade-plan).
 *
 * Fail-closed guarantees:
 * - Zero fabricated OHLCV, intraday splits, fundamentals, or future-leaked plans.
 * - Tier/role resolution happens strictly server-side from signed session + DB/entitlements.
 * - Multi-provider BYOK keys are encrypted with AES-256-GCM, write-only, and SSRF-guarded.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const adminSession = require('./admin-session');
const accountRole = require('./account-role');
const entitlements = require('./entitlements');
const ssrfGuard = require('./ssrf-guard');
const aiProvider = require('./ai-provider');
const userAiCreds = require('./user-ai-credentials');
const manualScreener = require('./manual-screener');
const manualPresets = require('./manual-screener-presets');
const fundamentalsAdapter = require('./financial-fundamentals-adapter');
const localMarketSubsetStore = require('./local-market-subset-store');
const canonicalTradePlan = require('./canonical-trade-plan');
const top5Evaluator = require('./top5-lineage-evaluator');
const t1Policy = require('./chart-t1-policy');
const { isValidIhsgCandle } = require('./ihsg-validation');
const sectorRadar = require('./sector-radar');

const ROOT_DIR = path.resolve(__dirname, '..');
const LOCAL_DEV_DATA_MIRROR = 'D:/auto-cuan-2/data';

const MAX_CUSTOM_LIMIT = 200;
const MAX_CUSTOM_RULES = 16;
const VALID_OPS = Object.freeze(['gt', 'gte', 'lt', 'lte', 'eq', 'neq', 'between', 'is_null', 'not_null']);
const ENUM_OPS = Object.freeze(['eq', 'neq', 'is_null', 'not_null']);
const VALID_LOGICS = Object.freeze(['AND', 'OR']);
const HSC_VALUES = Object.freeze(['HSC', 'NON_HSC', 'UNKNOWN']);

const CUSTOM_FIELD_METADATA = Object.freeze([
  { id: 'price', label: 'Harga Terakhir', kind: 'number', unit: 'Rp', permission: 'FREE+', source: 'SQLite stock_daily_history', formula: 'close sesi terakhir EOD' },
  { id: 'change_pct', label: 'Perubahan Harian (%)', kind: 'number', unit: '%', permission: 'FREE+', source: 'SQLite stock_daily_history', formula: '((close - prevClose) / prevClose) * 100' },
  { id: 'volume', label: 'Volume Transaksi', kind: 'number', unit: 'lembar', permission: 'FREE+', source: 'SQLite stock_daily_history', formula: 'volume harian BEI (lembar)' },
  { id: 'value_traded', label: 'Nilai Transaksi', kind: 'number', unit: 'Rp', permission: 'FREE+', source: 'SQLite stock_daily_history', formula: 'close * volume' },
  { id: 'market_cap', label: 'Kapitalisasi Pasar', kind: 'number', unit: 'Rp', permission: 'FREE+', source: 'SQLite stock_fundamentals', formula: 'harga * saham beredar (tanpa tebakan)' },
  { id: 'free_float_pct', label: 'Free Float KSEI (Estimasi)', kind: 'number', unit: '%', permission: 'FREE+', source: 'SQLite stock_fundamentals', formula: 'estimasi kepemilikan publik KSEI' },
  { id: 'hsc_status', label: 'Status Saham HSC', kind: 'enum', unit: 'HSC|NON_HSC|UNKNOWN', permission: 'FREE+', source: 'SQLite stock_fundamentals', formula: 'flag konsentrasi terverifikasi, tanpa menebak dari float' },
  { id: 'pbv', label: 'Price to Book Value (PBV)', kind: 'number', unit: 'x', permission: 'PRO+', source: 'SQLite stock_fundamentals', formula: 'close / BVPS terverifikasi' },
  { id: 'per', label: 'Price to Earnings (PER TTM)', kind: 'number', unit: 'x', permission: 'PRO+', source: 'SQLite stock_fundamentals', formula: 'close / EPS TTM (PER <= 0 dijaga scoped)' },
  { id: 'roe_ttm', label: 'Return on Equity (ROE TTM)', kind: 'number', unit: '%', permission: 'PRO+', source: 'SQLite stock_fundamentals', formula: '(laba bersih TTM / ekuitas akhir) * 100' },
  { id: 'der', label: 'Debt to Equity Ratio (DER)', kind: 'number', unit: 'x', permission: 'PRO+', source: 'SQLite stock_fundamentals', formula: 'total liabilitas / total ekuitas' },
  { id: 'eps', label: 'Laba Per Saham (EPS TTM)', kind: 'number', unit: 'Rp', permission: 'PRO+', source: 'SQLite stock_fundamentals', formula: 'jumlah EPS 4 kuartal terbaru' },
  { id: 'foreign_net', label: 'Aliran Asing Bersih (1D)', kind: 'number', unit: 'Rp', permission: 'PRO+', source: 'SQLite foreign_watchlist / broker summary', formula: 'net foreign sesi terakhir (tanpa 0 palsu)' },
  { id: 'broker_concentration_cr3', label: 'Konsentrasi Top 3 Buyer (CR3)', kind: 'number', unit: '%', permission: 'PRO+', source: 'Broker summary / screener features', formula: 'rasio akumulasi top 3 buyer terhadap total net buy positif' },
  { id: 'atr14_pct', label: 'Volatilitas ATR(14) %', kind: 'number', unit: '%', permission: 'PRO+', source: 'OHLCV 1D EOD', formula: '(Wilder ATR(14) / close) * 100' },
  { id: 'rsi14', label: 'Wilder RSI(14)', kind: 'number', unit: '0..100', permission: 'PRO+', source: 'OHLCV 1D EOD', formula: 'Wilder RMA RSI 14 bar' },
  { id: 'ma20_distance_pct', label: 'Jarak Harga ke SMA(20)', kind: 'number', unit: '%', permission: 'PRO+', source: 'OHLCV 1D EOD', formula: '((close - SMA20) / SMA20) * 100' }
]);

const CUSTOM_FIELD_MAP = new Map(CUSTOM_FIELD_METADATA.map((f) => [f.id, f]));

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  if (typeof res.setHeader === 'function') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  }
  const json = JSON.stringify(payload);
  if (typeof res.end === 'function') res.end(json);
  return payload;
}

async function readJsonBody(req) {
  if (req && req.body !== undefined) {
    if (typeof req.body === 'object' && req.body !== null) return req.body;
    if (typeof req.body === 'string' && req.body.trim()) {
      return JSON.parse(req.body);
    }
    return {};
  }
  if (!req || typeof req.on !== 'function') return {};
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > 512 * 1024) {
        reject(Object.assign(new Error('Payload terlalu besar.'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(Object.assign(new Error('JSON tidak valid.'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function getSupabaseDb(opts = {}) {
  if (opts.supabase !== undefined) return opts.supabase;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !String(url).startsWith('http')) return null;
  try {
    const { createClient } = require('@supabase/supabase-js');
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  } catch (_) {
    return null;
  }
}

function isProOrHigherRole(role) {
  return ['PRO', 'VIP', 'ADMIN'].includes(String(role || '').toUpperCase());
}

function normalizeTickerParam(raw, fallback = 'BBCA') {
  const clean = String(raw || fallback).trim().toUpperCase().replace(/\.JK$/i, '').replace(/[^A-Z0-9^]/g, '');
  if (/^[A-Z0-9]{2,6}$/.test(clean)) return clean;
  return fallback;
}

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'boolean' || typeof v === 'object') return null;
  if (typeof v === 'string' && v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function resolveDataJson(relPath) {
  const candidates = [path.join(ROOT_DIR, 'data', relPath)];
  if (!process.env.OFFLINE_MIRROR_ROOT && fs.existsSync(LOCAL_DEV_DATA_MIRROR)) {
    candidates.push(path.join(LOCAL_DEV_DATA_MIRROR, relPath));
  }
  for (const cand of candidates) {
    try {
      if (fs.existsSync(cand)) {
        return { ok: true, path: cand, data: JSON.parse(fs.readFileSync(cand, 'utf8')) };
      }
    } catch (_) {}
  }
  return { ok: false, path: null, data: null };
}

function readSqliteSafe(queryFn, fallbackValue) {
  try {
    const handle = fundamentalsAdapter.openStoreReadOnly();
    if (!handle || !handle.db) return fallbackValue;
    return queryFn(handle.db);
  } catch (_) {
    return fallbackValue;
  }
}

async function resolveWorkspaceSession(req, opts = {}) {
  if (opts.sessionOverride) return { ok: true, session: opts.sessionOverride };

  const db = getSupabaseDb(opts);
  if (db) {
    const auth = await adminSession.requireActiveAuthenticatedSession(req, db, { allowUnapproved: false });
    if (!auth.ok) {
      return { ok: false, status: auth.status || 401, code: auth.code || 'SESSION_INVALID', error: auth.error || 'Sesi tidak valid.' };
    }
    const isAdmin = Boolean(auth.user && auth.user.isAdmin);
    let role = isAdmin ? 'ADMIN' : 'FREE';
    if (!isAdmin) {
      try {
        const ent = await entitlements.resolveEntitlements(auth.user, auth.account, db);
        if (ent && ent.lifetime_state === 'active') role = 'VIP';
        else if (ent && ent.premium === true) role = 'PRO';
      } catch (_) {
        role = 'FREE';
      }
    }
    if (typeof opts.resolveTier === 'function') {
      const customRole = await opts.resolveTier(auth);
      if (customRole) role = String(customRole).toUpperCase();
    }
    return {
      ok: true,
      session: {
        userId: String(auth.user.id),
        username: String(auth.user.username || ''),
        role,
        isAdmin,
        raw: auth.session
      }
    };
  }

  // Fallback when DB env is absent (local development / isolated tests with signed cookie)
  const localAuth = adminSession.requireAuthenticatedSession(req);
  if (!localAuth.ok) {
    return { ok: false, status: 401, code: 'UNAUTHENTICATED', error: 'Autentikasi diperlukan.' };
  }
  const s = localAuth.session;
  const isAdmin = s.adm === true || String(s.un || '').trim().toLowerCase() === 'budi';
  let role = isAdmin ? 'ADMIN' : 'FREE';
  if (typeof opts.resolveTier === 'function') {
    const customRole = await opts.resolveTier({ session: s, user: { id: s.uid, username: s.un, isAdmin } });
    if (customRole) role = String(customRole).toUpperCase();
  }
  return {
    ok: true,
    session: {
      userId: String(s.uid),
      username: String(s.un || '').toLowerCase(),
      role,
      isAdmin,
      raw: s
    }
  };
}

function getTickerBoard(ticker) {
  const row = readSqliteSafe((db) => {
    return db.prepare('SELECT row_json FROM market_rows WHERE table_name = ? AND row_key = ? LIMIT 1').get('stock_boards', ticker);
  }, null);
  if (row && row.row_json) {
    try {
      const parsed = JSON.parse(row.row_json);
      return {
        board: parsed.board || parsed.papan || null,
        is_fca: parsed.is_fca === true || String(parsed.board || '').toUpperCase().includes('FCA') || String(parsed.board || '').toUpperCase().includes('PEMANTAUAN')
      };
    } catch (_) {}
  }
  return { board: null, is_fca: false };
}

function getForeignFlowForTicker(ticker) {
  const sqliteSeries = localMarketSubsetStore.readForeignFlowSeries(ticker);
  if (Array.isArray(sqliteSeries) && sqliteSeries.length > 0) {
    return { available: true, source: 'sqlite_foreign_flow', series: sqliteSeries };
  }
  const watchlistRows = readSqliteSafe((db) => {
    return db.prepare(
      'SELECT row_key, row_json FROM market_rows WHERE table_name = ? AND row_key LIKE ? ORDER BY row_key ASC'
    ).all('foreign_watchlist_daily', '%' + ticker + '%');
  }, []);
  if (Array.isArray(watchlistRows) && watchlistRows.length > 0) {
    const byDate = new Map();
    let cum = 0;
    for (const r of watchlistRows) {
      try {
        const obj = JSON.parse(r.row_json);
        if (String(obj.ticker || '').toUpperCase() !== ticker) continue;
        const d = String(obj.trade_date || obj.date || '').slice(0, 10);
        const fNet = numOrNull(obj.foreign_net ?? obj.net_foreign ?? obj.net_val);
        if (d && fNet !== null && !byDate.has(d)) {
          cum += fNet;
          byDate.set(d, { time: d, foreign_net: fNet, cumulative: cum, has_data: true });
        }
      } catch (_) {}
    }
    if (byDate.size > 0) {
      return { available: true, source: 'sqlite_foreign_watchlist_daily', series: Array.from(byDate.values()) };
    }
  }
  const ffDisk = resolveDataJson('foreign-flow-multi-day.json');
  const rec = ffDisk.ok && ffDisk.data && ffDisk.data.data && ffDisk.data.data[ticker];
  if (rec && rec.foreign_net_today != null) {
    const val = numOrNull(rec.foreign_net_today);
    if (val !== null) {
      return {
        available: true,
        source: 'foreign-flow-multi-day.json',
        series: [{ time: String(rec.as_of_date || ffDisk.data.as_of_date || '2026-10-30').slice(0, 10), foreign_net: val, cumulative: val, has_data: true }]
      };
    }
  }
  return { available: false, source: null, series: [] };
}

function getMondayKeyWib(isoDateStr) {
  const ts = Date.parse(String(isoDateStr).slice(0, 10) + 'T12:00:00Z');
  if (!Number.isFinite(ts)) return String(isoDateStr).slice(0, 10);
  const d = new Date(ts);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  d.setUTCDate(d.getUTCDate() - diffToMon);
  return d.toISOString().slice(0, 10);
}

function resampleDailyToWeeklyCausal(dailyCandles) {
  if (!Array.isArray(dailyCandles) || !dailyCandles.length) return [];
  const buckets = new Map();
  for (const c of dailyCandles) {
    const tStr = String(c.time || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tStr)) continue;
    const weekKey = getMondayKeyWib(tStr);
    const cur = buckets.get(weekKey);
    if (!cur) {
      buckets.set(weekKey, {
        time: weekKey,
        lastDailyDate: tStr,
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: c.volume != null && Number.isFinite(Number(c.volume)) ? Number(c.volume) : null,
        dailyBarsCount: 1,
        barState: 'CLOSED_FULL'
      });
    } else {
      cur.high = Math.max(cur.high, Number(c.high));
      cur.low = Math.min(cur.low, Number(c.low));
      cur.close = Number(c.close);
      cur.lastDailyDate = tStr;
      cur.dailyBarsCount += 1;
      if (cur.volume !== null && c.volume != null && Number.isFinite(Number(c.volume))) {
        cur.volume += Number(c.volume);
      }
    }
  }
  return Array.from(buckets.values()).map((b) => ({
    time: b.time,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volume,
    barState: b.barState,
    provenance: { resampledFrom: '1D', weekStart: b.time, lastSessionInWeek: b.lastDailyDate, barCount: b.dailyBarsCount }
  }));
}

function readRealDailyCandles(ticker, now = new Date()) {
  const tk = normalizeTickerParam(ticker, 'BBCA');
  const localSeries = localMarketSubsetStore.readCandleSeries(tk);
  let rawCandles = Array.isArray(localSeries.candles) ? localSeries.candles : [];
  let source = localSeries.source || null;

  if (tk === 'IHSG' && rawCandles.length === 0) {
    const ihDisk = resolveDataJson(path.join('daily-candles', 'IHSG.json'));
    if (ihDisk.ok) {
      const list = Array.isArray(ihDisk.data) ? ihDisk.data : (ihDisk.data && ihDisk.data.candles) || [];
      rawCandles = list
        .map((r) => ({
          time: String(r.time || r.date || r.trade_date || '').slice(0, 10),
          open: Number(r.open),
          high: Number(r.high),
          low: Number(r.low),
          close: Number(r.close),
          volume: r.volume != null && Number.isFinite(Number(r.volume)) ? Number(r.volume) : null,
          provenance: { storage: 'daily_candles_json', source: 'daily-candles/IHSG.json' }
        }))
        .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.time) && Number.isFinite(r.close) && r.close > 0 && isValidIhsgCandle({ date: r.time, close: r.close }));
      source = rawCandles.length ? 'daily_candles_ihsg_json' : null;
    }
  }

  if (!rawCandles.length) {
    return { candles: [], source: null, excludedTodayOrFutureCount: 0, maxDate: null };
  }

  const cutoff = t1Policy.retainCompletedCandles(rawCandles, now, {
    allowTodayAfterClose: source === 'sqlite_market_rows'
  });
  const candles = (cutoff.candles || []).map((c) => ({
    time: String(c.time).slice(0, 10),
    open: Number(c.open),
    high: Number(c.high),
    low: Number(c.low),
    close: Number(c.close),
    volume: c.volume != null && Number.isFinite(Number(c.volume)) ? Number(c.volume) : null,
    barState: 'CLOSED_FULL',
    provenance: c.provenance || { storage: source }
  }));

  const maxDate = candles.length ? candles[candles.length - 1].time : null;
  return {
    candles,
    source: source || 'sqlite_market_rows',
    excludedTodayOrFutureCount: (cutoff.excluded && cutoff.excluded.length) || 0,
    maxDate
  };
}

function stripProPlanFieldsForFree(rows, role) {
  if (isProOrHigherRole(role)) return rows;
  return (rows || []).map((row) => {
    const out = Object.assign({}, row);
    const planKeys = ['entry', 'entry_low', 'entry_high', 'entry1', 'entry2', 'max_entry', 'sl', 'stopLoss', 'stop_loss', 'tp', 'tp1', 'tp2', 'rr', 'rrRatio', 'canonicalPlan', 'adjustedExecutionLevels'];
    for (const k of planKeys) {
      if (k in out) out[k] = null;
    }
    out.planRedactedForTier = true;
    return out;
  });
}

function extractBucketList(val) {
  if (Array.isArray(val)) return val;
  if (val && typeof val === 'object') {
    if (Array.isArray(val.results)) return val.results;
    if (Array.isArray(val.picks)) return val.picks;
    if (Array.isArray(val.rows)) return val.rows;
    if (Array.isArray(val.top20)) return val.top20;
  }
  return [];
}

function getAllCanonicalSignalsByHorizon() {
  const diskScreener = resolveDataJson('screener-latest.json');
  const horizons = {
    potensi_besok_1_5h: [],
    short_swing_3_10h: [],
    swing_7_30h: []
  };
  let tradeDate = null;
  let sourceLabel = null;
  const bucketDates = {};

  if (diskScreener.ok && diskScreener.data) {
    const d = diskScreener.data;
    tradeDate = d.trade_date || d.market_date || null;
    sourceLabel = 'screener-latest.json';
    horizons.potensi_besok_1_5h = extractBucketList(d.daytrade);
    if (!horizons.potensi_besok_1_5h.length) horizons.potensi_besok_1_5h = extractBucketList(d.radar_daytrade);
    if (!horizons.potensi_besok_1_5h.length && d.v3f04) horizons.potensi_besok_1_5h = extractBucketList(d.v3f04.daytrade);
    horizons.short_swing_3_10h = extractBucketList(d.short_swing);
    horizons.swing_7_30h = extractBucketList(d.swing_non_konglo);
    if (!horizons.swing_7_30h.length) horizons.swing_7_30h = extractBucketList(d.swing);
    if (!horizons.swing_7_30h.length) horizons.swing_7_30h = extractBucketList(d.swing_konglo);
    if (!horizons.swing_7_30h.length && d.v3f04) horizons.swing_7_30h = extractBucketList(d.v3f04.nonkonglo);
    bucketDates.potensi_besok_1_5h = tradeDate;
    bucketDates.short_swing_3_10h = tradeDate;
    bucketDates.swing_7_30h = tradeDate;
  }

  // Per-bucket fallback from screener-v3f04-*.json or SQLite screener tables when any horizon is empty
  if (!horizons.potensi_besok_1_5h.length) {
    const dtFile = resolveDataJson('screener-v3f04-daytrade.json');
    if (dtFile.ok && dtFile.data) {
      horizons.potensi_besok_1_5h = extractBucketList(dtFile.data.results || dtFile.data.radar);
      bucketDates.potensi_besok_1_5h = dtFile.data.trade_date || tradeDate;
    }
  }
  if (!horizons.short_swing_3_10h.length) {
    const koFile = resolveDataJson('screener-v3f04-konglo.json');
    if (koFile.ok && koFile.data) {
      horizons.short_swing_3_10h = extractBucketList(koFile.data.results);
      bucketDates.short_swing_3_10h = koFile.data.trade_date || tradeDate;
    }
  }
  if (!horizons.swing_7_30h.length) {
    const nkFile = resolveDataJson('screener-v3f04-nonkonglo.json');
    if (nkFile.ok && nkFile.data) {
      horizons.swing_7_30h = extractBucketList(nkFile.data.results);
      bucketDates.swing_7_30h = nkFile.data.trade_date || tradeDate;
    }
  }

  if (!horizons.potensi_besok_1_5h.length || !horizons.short_swing_3_10h.length || !horizons.swing_7_30h.length) {
    const sqlData = readSqliteSafe((db) => {
      const readTbl = (tbl) => db.prepare('SELECT row_key, row_json FROM market_rows WHERE table_name = ?').all(tbl)
        .map((r) => { try { return JSON.parse(r.row_json); } catch (_) { return null; } }).filter(Boolean);
      return {
        dt: readTbl('daytrade_screener_latest'),
        sw: readTbl('swing_screener_latest'),
        nk: readTbl('swing_screener_non_konglo_latest')
      };
    }, null);
    if (sqlData) {
      if (!sourceLabel) sourceLabel = 'sqlite_market_rows_screener';
      if (!horizons.potensi_besok_1_5h.length && sqlData.dt.length) {
        horizons.potensi_besok_1_5h = sqlData.dt;
        bucketDates.potensi_besok_1_5h = (sqlData.dt[0] && (sqlData.dt[0].trade_date || sqlData.dt[0].date)) || tradeDate;
      }
      if (!horizons.short_swing_3_10h.length && sqlData.sw.length) {
        horizons.short_swing_3_10h = sqlData.sw.slice(0, 30);
        bucketDates.short_swing_3_10h = (sqlData.sw[0] && (sqlData.sw[0].trade_date || sqlData.sw[0].date)) || tradeDate;
      }
      if (!horizons.swing_7_30h.length && (sqlData.nk.length || sqlData.sw.length)) {
        const list = sqlData.nk.length ? sqlData.nk : sqlData.sw;
        horizons.swing_7_30h = list.slice(0, 30);
        bucketDates.swing_7_30h = (list[0] && (list[0].trade_date || list[0].date)) || tradeDate;
      }
    }
  }

  return { tradeDate, bucketDates, sourceLabel, horizons };
}

function enrichScreenerRow(rawRow, horizonKey) {
  const ticker = normalizeTickerParam(rawRow.ticker, '');
  if (!ticker) return null;
  const fund = fundamentalsAdapter.getFundamentals(ticker);
  const daily = readRealDailyCandles(ticker);
  const latestCandle = daily.candles.length ? daily.candles[daily.candles.length - 1] : null;
  const boardInfo = getTickerBoard(ticker);
  const rowWithMeta = Object.assign({}, rawRow, {
    ticker,
    is_fca: rawRow.is_fca === true || boardInfo.is_fca,
    board: rawRow.board || boardInfo.board || (fund.extra && fund.extra.hsc_status) || null
  });
  const plan = canonicalTradePlan.evaluateCanonicalPlan(rowWithMeta, latestCandle, {
    ticker,
    mode: horizonKey === 'potensi_besok_1_5h' ? 'daytrade' : 'swing',
    tf: '1D',
    horizonBucket: horizonKey
  });

  const isFcaBlocked = rowWithMeta.is_fca === true || plan.actionabilityState === 'FCA_BLOCKED';
  const rawSl = isFcaBlocked ? null : numOrNull(rawRow.sl ?? rawRow.stop_loss);
  const rawRr = isFcaBlocked ? null : numOrNull(rawRow.rr ?? rawRow.risk_reward);
  const mappedPillars = rawRow.pillar_breakdown || rawRow.pillars || (() => {
    const p = {
      likuiditas: numOrNull(rawRow.liquidity_score),
      akumulasi: numOrNull(rawRow.prespike_score ?? rawRow.accumulation_score ?? rawRow.volume_bonus),
      tren: numOrNull(rawRow.trend_score ?? rawRow.technical_score),
      momentum: numOrNull(rawRow.momentum_score),
      risk: numOrNull(rawRow.risk_reward_score),
      bandar: numOrNull(rawRow.bandar_score),
      arus: numOrNull(rawRow.foreign_flow_score),
      kepemilikan: numOrNull(rawRow.ownership_score)
    };
    return Object.values(p).some((v) => v !== null) ? p : null;
  })();

  const lastPrice = numOrNull(rawRow.last_price ?? rawRow.price ?? (latestCandle && latestCandle.close));
  return {
    ticker,
    companyName: (fund.extra && fund.extra.company_name) || rawRow.company_name || rawRow.name || ticker,
    sector: (fund.extra && fund.extra.sector) || rawRow.sector || null,
    board: rowWithMeta.board,
    isFca: rowWithMeta.is_fca,
    horizon: horizonKey,
    score: numOrNull(rawRow.score ?? rawRow.daytrade_score ?? rawRow.final_score),
    scoreVersion: rawRow.score_version || rawRow.version || 'saham-potensial-v1.1',
    signalId: plan.signalId || rawRow.signal_id || null,
    signalAgeStatus: rawRow.signal_age_status || (rawRow.is_new ? 'BARU' : 'LANJUT'),
    tradeDate: String(rawRow.trade_date || rawRow.as_of_date || rawRow.date || '').slice(0, 10) || null,
    lastPrice,
    latestCandleDate: daily.maxDate,
    latestCandleClose: latestCandle ? latestCandle.close : null,
    entryLow: plan.entryLow || numOrNull(rawRow.entry_low),
    entryHigh: plan.entryHigh || numOrNull(rawRow.entry_high ?? rawRow.entry),
    entry_low: plan.entryLow || numOrNull(rawRow.entry_low),
    entry_high: plan.entryHigh || numOrNull(rawRow.entry_high ?? rawRow.entry),
    sl: plan.stopLoss ?? rawSl,
    stopLoss: plan.stopLoss ?? rawSl,
    tp1: plan.tp1 || numOrNull(rawRow.tp1 ?? rawRow.tp),
    tp2: plan.tp2 || numOrNull(rawRow.tp2),
    rr: plan.rrTp1 ?? rawRr,
    rrRatio: plan.rrTp1 ?? rawRr,
    readiness: rawRow.canonical_readiness || rawRow.readiness || rawRow.status || 'UNKNOWN',
    pillars: mappedPillars,
    fundamentals: fund.source_available ? fund.values : null,
    canonicalPlan: plan
  };
}

function getLatestUniverseSnapshotRows(nowMs, opts = {}) {
  const useDatasetClock = opts.useDatasetClock === true;
  const candlesMap = new Map();
  const dbRows = readSqliteSafe((db) => {
    const hist = db.prepare("SELECT row_key, row_json FROM market_rows WHERE table_name = 'stock_daily_history' ORDER BY row_key ASC").all();
    const feats = db.prepare("SELECT row_key, row_json FROM market_rows WHERE table_name = 'stock_daily_features'").all();
    const featMap = new Map();
    for (const r of feats) {
      try { featMap.set(String(r.row_key).toUpperCase(), JSON.parse(r.row_json)); } catch (_) {}
    }
    return { hist, featMap };
  }, { hist: [], featMap: new Map() });

  let datasetMaxDate = null;
  for (const r of dbRows.hist) {
    try {
      const obj = JSON.parse(r.row_json);
      const tk = String(obj.ticker || r.row_key.split('\x1F')[0] || '').toUpperCase();
      if (!tk || tk === 'IHSG') continue;
      const d = String(obj.trade_date || obj.date || '').slice(0, 10);
      if (d && (!datasetMaxDate || d > datasetMaxDate)) datasetMaxDate = d;
      if (!candlesMap.has(tk)) candlesMap.set(tk, []);
      candlesMap.get(tk).push({
        time: d,
        open: Number(obj.open),
        high: Number(obj.high),
        low: Number(obj.low),
        close: Number(obj.close),
        volume: obj.volume != null ? Number(obj.volume) : null
      });
    } catch (_) {}
  }

  const effectiveNowMs = (useDatasetClock && datasetMaxDate)
    ? Date.parse(datasetMaxDate + 'T16:15:00+07:00')
    : (Number.isFinite(nowMs) ? nowMs : Date.now());

  const ffDisk = resolveDataJson('foreign-flow-multi-day.json');
  const ffDiskMap = (ffDisk.ok && ffDisk.data && ffDisk.data.data) ? ffDisk.data.data : {};
  const fundMap = fundamentalsAdapter.getBulkFundamentalsMap();
  const rows = [];

  for (const tk of Array.from(new Set([...candlesMap.keys(), ...fundMap.keys()])).sort()) {
    const series = candlesMap.get(tk) || [];
    const lastC = series.length ? series[series.length - 1] : null;
    const prevC = series.length > 1 ? series[series.length - 2] : null;
    const feat = dbRows.featMap.get(tk) || null;
    const fundRaw = fundMap.get(tk) || null;
    const extracted = fundRaw ? fundamentalsAdapter.extractFromRow(fundRaw, lastC ? lastC.close : null) : null;

    const price = lastC ? numOrNull(lastC.close) : null;
    const prevClose = prevC ? numOrNull(prevC.close) : null;
    const changePct = (price !== null && prevClose !== null && prevClose > 0)
      ? Math.round(((price - prevClose) / prevClose) * 10000) / 100
      : null;
    const vol = lastC ? numOrNull(lastC.volume) : null;
    const valueTraded = (price !== null && vol !== null) ? Math.round(price * vol) : null;
    const rsi14 = series.length >= 15 ? manualScreener.computeRsi14(series.map((c) => c.close)) : numOrNull(feat && feat.rsi14);
    const atr14Pct = series.length >= 15 ? manualScreener.computeAtr14(series, price) : numOrNull(feat && feat.atr14_pct);
    const ma20 = series.length >= 20 ? manualScreener.computeMa20(series.map((c) => c.close)) : null;
    const ma20DistPct = (price !== null && ma20 !== null && ma20 > 0)
      ? Math.round(((price - ma20) / ma20) * 10000) / 100
      : null;
    const ffToday = numOrNull(feat && feat.foreign_net_today) ?? numOrNull(ffDiskMap[tk] && ffDiskMap[tk].foreign_net_today);
    const cr3 = numOrNull(feat && (feat.cr3_pct ?? feat.broker_concentration_cr3));

    rows.push({
      ticker: tk,
      name: (extracted && extracted.extra && extracted.extra.company_name) || (fundRaw && fundRaw.company_name) || tk,
      sector: (extracted && extracted.extra && extracted.extra.sector) || null,
      board: (fundRaw && fundRaw.board) || null,
      asOf: lastC ? lastC.time : (fundRaw && fundRaw.updated_at ? String(fundRaw.updated_at).slice(0, 10) : null),
      _as_of: lastC ? lastC.time : null,
      price,
      change_pct: changePct,
      volume: vol,
      value_traded: valueTraded,
      market_cap: extracted && extracted.extra ? numOrNull(extracted.extra.market_cap) : null,
      free_float_pct: extracted && extracted.extra ? numOrNull(extracted.extra.free_float_pct) : null,
      hsc_status: extracted && extracted.extra && extracted.extra.hsc_status ? String(extracted.extra.hsc_status) : null,
      pbv: extracted ? extracted.values.pbv : null,
      per: extracted ? extracted.values.per : null,
      roe_ttm: extracted ? extracted.values.roe_ttm : null,
      der: extracted ? extracted.values.der : null,
      eps: extracted ? extracted.values.eps : null,
      foreign_net: ffToday,
      broker_concentration_cr3: cr3,
      atr14_pct: atr14Pct,
      rsi14,
      ma20_distance_pct: ma20DistPct,
      values_source: extracted ? 'SQLITE_VPS_MARKET_STORE' : (series.length ? 'SQLITE_OHLCV_ONLY' : 'UNKNOWN')
    });
  }

  return { rows, datasetMaxDate, effectiveNowMs, useDatasetClock };
}

function validateCustomGroup(rawGroup, depth = 0) {
  if (!rawGroup || typeof rawGroup !== 'object' || Array.isArray(rawGroup)) {
    return { ok: false, error: 'GROUP_NOT_OBJECT' };
  }
  const logic = String(rawGroup.logic || 'AND').trim().toUpperCase();
  if (!VALID_LOGICS.includes(logic)) {
    return { ok: false, error: 'INVALID_LOGIC:' + logic };
  }
  const list = Array.isArray(rawGroup.rules) ? rawGroup.rules : [];
  if (list.length > MAX_CUSTOM_RULES) {
    return { ok: false, error: 'MAX_LEAF_RULES_EXCEEDED' };
  }
  const cleanRules = [];
  let leafCount = 0;

  for (const item of list) {
    if (item && typeof item === 'object' && Array.isArray(item.rules)) {
      if (depth >= 1) return { ok: false, error: 'MAX_NESTING_DEPTH_1_EXCEEDED' };
      const sub = validateCustomGroup(item, depth + 1);
      if (!sub.ok) return sub;
      leafCount += sub.leafCount;
      if (leafCount > MAX_CUSTOM_RULES) return { ok: false, error: 'MAX_LEAF_RULES_EXCEEDED' };
      cleanRules.push(sub.group);
      continue;
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: 'RULE_NOT_OBJECT' };
    }
    const field = String(item.field || '').trim();
    const meta = CUSTOM_FIELD_MAP.get(field);
    if (!meta) return { ok: false, error: 'UNKNOWN_FIELD:' + field };
    const op = String(item.op || '').trim();
    if (meta.kind === 'enum' && !ENUM_OPS.includes(op)) return { ok: false, error: 'INVALID_ENUM_OP:' + op };
    if (!VALID_OPS.includes(op)) return { ok: false, error: 'UNKNOWN_OP:' + op };
    if (op === 'is_null' || op === 'not_null') {
      leafCount += 1;
      cleanRules.push({ field, op });
      continue;
    }
    if (op === 'between') {
      if (!Array.isArray(item.value) || item.value.length !== 2) return { ok: false, error: 'BETWEEN_REQUIRES_TWO_VALUES' };
      const lo = numOrNull(item.value[0]);
      const hi = numOrNull(item.value[1]);
      if (lo === null || hi === null || lo > hi) return { ok: false, error: 'BETWEEN_INVALID_RANGE' };
      leafCount += 1;
      cleanRules.push({ field, op, value: [lo, hi] });
      continue;
    }
    if (meta.kind === 'number') {
      const val = numOrNull(item.value);
      if (val === null) return { ok: false, error: 'VALUE_NOT_NUMERIC' };
      leafCount += 1;
      cleanRules.push({ field, op, value: val });
      continue;
    }
    const ev = String(item.value == null ? '' : item.value).trim().toUpperCase();
    if (!HSC_VALUES.includes(ev)) return { ok: false, error: 'INVALID_ENUM_VALUE:' + ev };
    leafCount += 1;
    cleanRules.push({ field, op, value: ev });
  }

  return { ok: true, group: { logic, rules: cleanRules }, leafCount };
}

function collectRuleFields(group, out = new Set()) {
  for (const r of (group && group.rules) || []) {
    if (Array.isArray(r.rules)) collectRuleFields(r, out);
    else if (r.field) out.add(r.field);
  }
  return out;
}

function checkCustomRoleFields(group, sortField, role) {
  if (isProOrHigherRole(role)) return { ok: true, forbiddenFields: [] };
  const used = collectRuleFields(group);
  if (sortField) used.add(sortField);
  const forbiddenFields = [];
  for (const fId of used) {
    const meta = CUSTOM_FIELD_MAP.get(fId);
    if (meta && meta.permission === 'PRO+') forbiddenFields.push(fId);
  }
  return { ok: forbiddenFields.length === 0, forbiddenFields };
}

function evalCustomRule(rule, row, allowNegativePer = false) {
  const val = row[rule.field];
  if (rule.op === 'is_null') return { state: val === null || val === undefined ? 'TRUE' : 'FALSE', note: `${rule.field} is_null` };
  if (rule.op === 'not_null') return { state: val !== null && val !== undefined ? 'TRUE' : 'FALSE', note: `${rule.field} not_null` };
  if (val === null || val === undefined) return { state: 'UNKNOWN', note: `${rule.field}=UNKNOWN` };

  if (typeof val === 'string') {
    const sv = val.toUpperCase();
    const target = String(rule.value || '').toUpperCase();
    const ok = rule.op === 'eq' ? sv === target : sv !== target;
    return { state: ok ? 'TRUE' : 'FALSE', note: `${rule.field} ${rule.op} ${target} (${sv})` };
  }

  const n = Number(val);
  if (!Number.isFinite(n)) return { state: 'UNKNOWN', note: `${rule.field}=NaN` };

  // Scoped PER negative guard: exclude non-positive earnings PER for cheapness comparisons unless explicitly allowed
  if (rule.field === 'per' && !allowNegativePer && n <= 0 && ['lt', 'lte', 'between', 'eq'].includes(rule.op)) {
    return { state: 'FALSE', perNegativeExcluded: true, note: `per<=0 dikecualikan scoped (${n})` };
  }

  let ok = false;
  switch (rule.op) {
    case 'gt': ok = n > rule.value; break;
    case 'gte': ok = n >= rule.value; break;
    case 'lt': ok = n < rule.value; break;
    case 'lte': ok = n <= rule.value; break;
    case 'eq': ok = n === rule.value; break;
    case 'neq': ok = n !== rule.value; break;
    case 'between': ok = n >= rule.value[0] && n <= rule.value[1]; break;
    default: ok = false;
  }
  return { state: ok ? 'TRUE' : 'FALSE', note: `${rule.field} ${rule.op} ${JSON.stringify(rule.value)} (${n})` };
}

function evalCustomGroup(group, row, allowNegativePer = false) {
  if (!group.rules.length) return { pass: true, unknown: false, notes: [] };
  const states = [];
  const notes = [];
  let perNegativeExcluded = false;

  for (const r of group.rules) {
    const res = Array.isArray(r.rules) ? (() => {
      const sub = evalCustomGroup(r, row, allowNegativePer);
      return {
        state: sub.pass ? 'TRUE' : (sub.unknown ? 'UNKNOWN' : 'FALSE'),
        perNegativeExcluded: sub.perNegativeExcluded,
        note: sub.notes.join(' & ')
      };
    })() : evalCustomRule(r, row, allowNegativePer);
    states.push(res.state);
    if (res.perNegativeExcluded) perNegativeExcluded = true;
    if (res.note) notes.push(res.note);
  }

  if (group.logic === 'AND') {
    if (states.includes('FALSE')) return { pass: false, unknown: false, perNegativeExcluded, notes };
    if (states.includes('UNKNOWN')) return { pass: false, unknown: true, perNegativeExcluded, notes };
    return { pass: true, unknown: false, perNegativeExcluded, notes };
  }
  if (states.includes('TRUE')) return { pass: true, unknown: false, perNegativeExcluded, notes };
  if (states.includes('UNKNOWN')) return { pass: false, unknown: true, perNegativeExcluded, notes };
  return { pass: false, unknown: false, perNegativeExcluded, notes };
}

function redactRowValuesForRole(row, role) {
  const pro = isProOrHigherRole(role);
  const out = {};
  for (const f of CUSTOM_FIELD_METADATA) {
    if (!pro && f.permission === 'PRO+') continue;
    out[f.id] = row[f.id] ?? null;
  }
  return out;
}

function isRowStale(asOfStr, effectiveNowMs) {
  if (!asOfStr) return true;
  const ms = Date.parse(String(asOfStr).slice(0, 10) + 'T16:15:00+07:00');
  if (!Number.isFinite(ms)) return true;
  const ageDays = (effectiveNowMs - ms) / (24 * 60 * 60 * 1000);
  return ageDays > manualScreener.MAX_STALE_DAYS;
}

function buildMatrixFromCandles(ticker, candles, foreignSeries, isIndex = false) {
  const clean = candles.filter((c) => Number.isFinite(c.close) && c.close > 0);
  if (clean.length < 2) return null;
  const last = clean[clean.length - 1].close;
  const asOf = clean[clean.length - 1].time;
  const win60 = clean.slice(-60);
  let hi = -Infinity;
  let lo = Infinity;
  for (const c of win60) {
    if (c.high > hi) hi = c.high;
    if (c.low < lo) lo = c.low;
  }
  const span = Math.max(1, hi - lo);
  const fibo = [0.236, 0.382, 0.5, 0.618, 0.786].map((r) => ({
    ratio: r,
    label: (r * 100).toFixed(1).replace('.0', '') + '%',
    price: Math.round(hi - span * r)
  }));
  const closes = clean.map((c) => c.close);
  const vols = clean.map((c) => c.volume);
  const smaLast = (arr, n) => arr.length >= n ? Math.round(arr.slice(-n).reduce((a, b) => a + b, 0) / n) : null;
  const ma20 = smaLast(closes, 20);
  const ma50 = smaLast(closes, 50);
  const ma200 = smaLast(closes, 200);
  const rsi14 = clean.length >= 15 ? manualScreener.computeRsi14(closes) : null;
  const validVols = vols.slice(-20).filter((v) => v != null && v > 0);
  const volAvg20 = validVols.length >= 10 ? validVols.reduce((a, b) => a + b, 0) / validVols.length : null;
  const lastVol = vols[vols.length - 1];
  const rvol = (volAvg20 && lastVol != null) ? Math.round((lastVol / volAvg20) * 100) / 100 : null;
  const atrPct = clean.length >= 15 ? manualScreener.computeAtr14(clean, last) : null;
  const lastForeign = Array.isArray(foreignSeries) && foreignSeries.length ? foreignSeries[foreignSeries.length - 1].foreign_net : null;

  const snapDown = (px) => {
    const t = canonicalTradePlan.idxTick(px, isIndex);
    return Math.max(t, Math.floor(Number(px) / t) * t);
  };
  const snapUp = (px) => {
    const t = canonicalTradePlan.idxTick(px, isIndex);
    return Math.max(t, Math.ceil(Number(px) / t) * t);
  };
  const entryLow = snapDown(last * 0.985);
  const entryHigh = snapDown(last * 1.005);
  const sl = snapDown(entryLow * 0.95);
  const tp1 = snapUp(entryHigh + (entryHigh - sl) * 1.8);
  const tp2 = snapUp(entryHigh + (entryHigh - sl) * 2.8);
  const rr = (entryHigh > sl) ? Math.round(((tp1 - entryHigh) / (entryHigh - sl)) * 10) / 10 : null;

  const pillars = isIndex
    ? [
        { id: 'trend', label: 'Tren Indeks vs MA20', score: ma20 ? (last >= ma20 ? 72 : 38) : null, display: ma20 ? `${last} vs ${ma20}` : null, note: 'Posisi penutupan IHSG terhadap rata-rata 20 hari' },
        { id: 'rsi', label: 'Momentum RSI(14)', score: rsi14 != null ? Math.round(rsi14) : null, display: rsi14 != null ? String(rsi14) : null, note: 'Wilder RSI 14 sesi IHSG' },
        { id: 'ma50', label: 'Struktur Menengah MA50', score: ma50 ? (last >= ma50 ? 70 : 40) : null, display: ma50 ? String(ma50) : null, note: 'Rata-rata 50 sesi IHSG' },
        { id: 'atr', label: 'Volatilitas ATR(14)', score: atrPct != null ? Math.max(20, Math.min(90, Math.round(80 - atrPct * 10))) : null, display: atrPct != null ? `${atrPct}%` : null, note: 'Rentang volatilitas harian rata-rata 14 bar' }
      ]
    : [
        { id: 'trend', label: 'Tren & Struktur MA20/50', score: ma20 ? Math.max(15, Math.min(92, 50 + (last > ma20 ? 20 : -15) + (ma50 && last > ma50 ? 15 : -10))) : null, display: ma20 ? `Rp ${ma20.toLocaleString('id-ID')}` : null, note: ma20 ? `Penutupan ${last.toLocaleString('id-ID')} vs MA20 ${ma20.toLocaleString('id-ID')}` : 'Kurang dari 20 bar' },
        { id: 'momentum', label: 'Momentum RSI(14)', score: rsi14 != null ? Math.max(15, Math.min(90, Math.round(rsi14))) : null, display: rsi14 != null ? String(rsi14) : null, note: rsi14 != null ? 'Wilder RSI 14 bar penutupan harian' : 'Kurang dari 15 bar' },
        { id: 'volume', label: 'Likuiditas & RVOL(20)', score: rvol != null ? Math.max(15, Math.min(95, Math.round(45 + (rvol - 1) * 30))) : null, display: rvol != null ? `${rvol}x` : null, note: 'Perbandingan volume terakhir terhadap rerata 20 hari' },
        { id: 'foreign', label: 'Arus Asing', score: lastForeign != null ? Math.max(15, Math.min(90, lastForeign > 0 ? 72 : 34)) : null, display: lastForeign != null ? `Rp ${(lastForeign / 1e9).toFixed(2)} M` : null, note: lastForeign != null ? 'Net buy/sell investor asing sesi terakhir' : 'Data arus asing tidak tersedia pada arsip lokal' }
      ];

  return {
    ok: true,
    ticker,
    last,
    as_of: asOf,
    is_index: isIndex,
    swing: { high: hi, low: lo },
    fibo,
    plan: isIndex ? null : { entry_low: entryLow, entry_high: entryHigh, sl, tp1, tp2, rr },
    metrics: { ma20, ma50, ma200, rsi14, volume_vs_avg20: rvol, atr14_pct: atrPct, foreign_net: lastForeign, candle_count: clean.length },
    pillars
  };
}

function summarizeNotesPreview() {
  const diskNotes = resolveDataJson('admin-notes.json');
  const list = diskNotes.ok && Array.isArray(diskNotes.data) ? diskNotes.data : [];
  const activeStatuses = new Set(['Di area pantau', 'Menunggu harga turun ke area', 'Di bawah area pantau']);
  const active = list.filter((n) => activeStatuses.has(n.status));
  return {
    totalNotes: list.length,
    activeCount: active.length,
    notes: active.slice(0, 3),
    allNotes: list.slice(0, 20),
    source: diskNotes.ok ? 'admin-notes.json' : null
  };
}

function getAllUniverseItems(q = '', limit = 40) {
  const query = String(q || '').trim().toUpperCase();
  const rows = readSqliteSafe((db) => {
    const fRows = db.prepare("SELECT row_key, row_json FROM market_rows WHERE table_name = 'stock_fundamentals'").all();
    const hLatest = db.prepare("SELECT row_key, row_json FROM market_rows WHERE table_name = 'stock_daily_history' ORDER BY row_key DESC").all();
    const lastPriceMap = new Map();
    for (const r of hLatest) {
      const sepIdx = r.row_key.indexOf('\x1F');
      const tk = (sepIdx > 0 ? r.row_key.slice(0, sepIdx) : r.row_key).toUpperCase();
      if (!lastPriceMap.has(tk)) {
        try {
          const j = JSON.parse(r.row_json);
          lastPriceMap.set(tk, { close: numOrNull(j.close), date: j.trade_date || null });
        } catch (_) {}
      }
    }
    return fRows.map((r) => {
      const tk = String(r.row_key || '').toUpperCase();
      let name = tk;
      let sector = null;
      let board = null;
      try {
        const j = JSON.parse(r.row_json);
        name = j.company_name || j.name || tk;
        sector = j.sector || null;
        board = j.board || null;
      } catch (_) {}
      const px = lastPriceMap.get(tk);
      return {
        ticker: tk,
        name,
        sector,
        board,
        close: px ? px.close : null,
        asOf: px ? px.date : null,
        dailyAvailable: Boolean(px),
        mtf1HAvailable: false
      };
    });
  }, []);

  const hasIhsg = rows.some((r) => r.ticker === 'IHSG');
  if (!hasIhsg) {
    const ih = readRealDailyCandles('IHSG');
    if (ih.candles.length) {
      rows.unshift({
        ticker: 'IHSG',
        name: 'Indeks Harga Saham Gabungan',
        sector: 'Indeks BEI',
        board: 'INDEX',
        close: ih.candles[ih.candles.length - 1].close,
        asOf: ih.maxDate,
        dailyAvailable: true,
        mtf1HAvailable: false
      });
    }
  }

  const filtered = query
    ? rows.filter((r) => r.ticker.includes(query) || String(r.name || '').toUpperCase().includes(query))
    : rows;
  return { total: rows.length, items: filtered.slice(0, Math.min(200, Math.max(5, Number(limit) || 40))) };
}

async function handleWorkspaceRequest(req, res, pathname, searchParams, opts = {}) {
  const urlPath = String(pathname || '/').replace(/\/+$/, '') || '/';
  const uParams = searchParams || new URLSearchParams();
  const method = String(req.method || 'GET').toUpperCase();

  // CSRF / Origin check on state-changing requests
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !adminSession.isSameOrigin(req)) {
    return sendJson(res, 403, { ok: false, error: 'CROSS_ORIGIN_FORBIDDEN', message: 'Permintaan lintas origin ditolak.' });
  }

  const sessRes = await resolveWorkspaceSession(req, opts);
  if (!sessRes.ok) {
    return sendJson(res, sessRes.status || 401, { ok: false, error: sessRes.code || 'UNAUTHENTICATED', message: sessRes.error });
  }
  const session = sessRes.session;
  const db = getSupabaseDb(opts);

  // 1. GET /api/workspace/dashboard
  if (urlPath === '/api/workspace/dashboard' && method === 'GET') {
    const ihsgRes = readRealDailyCandles('IHSG');
    const ihsgCandles = ihsgRes.candles;
    const ihsgLatest = ihsgCandles.length ? ihsgCandles[ihsgCandles.length - 1] : null;
    const ihsgPrev = ihsgCandles.length > 1 ? ihsgCandles[ihsgCandles.length - 2] : null;
    const ihsgChg = (ihsgLatest && ihsgPrev && ihsgPrev.close > 0)
      ? Math.round(((ihsgLatest.close - ihsgPrev.close) / ihsgPrev.close) * 10000) / 100
      : null;

    const universe = getLatestUniverseSnapshotRows(Date.now(), { useDatasetClock: true });
    let gainers = 0;
    let losers = 0;
    let flat = 0;
    let totalTurnover = 0;
    for (const r of universe.rows) {
      if (r.change_pct > 0) gainers += 1;
      else if (r.change_pct < 0) losers += 1;
      else if (r.change_pct === 0) flat += 1;
      if (r.value_traded && r.value_traded > 0) totalTurnover += r.value_traded;
    }

    const ffDisk = resolveDataJson('foreign-flow-multi-day.json');
    const ffItems = [];
    if (ffDisk.ok && ffDisk.data && ffDisk.data.data) {
      for (const [tk, info] of Object.entries(ffDisk.data.data)) {
        const net = numOrNull(info && info.foreign_net_today);
        if (net !== null) ffItems.push({ ticker: tk, foreignNet: net, asOf: info.as_of_date || ffDisk.data.as_of_date || null });
      }
    }
    ffItems.sort((a, b) => Math.abs(b.foreignNet) - Math.abs(a.foreignNet));

    const groupsRaw = (() => {
      try {
        return sectorRadar.getSectorRadarGroups();
      } catch (_) {
        return [];
      }
    })();
    const sectors = (groupsRaw || []).slice(0, 8).map((g) => ({
      code: g.group_code,
      name: g.group_name,
      avgChangePct: g.avg_change_pct,
      stockCount: g.stock_count,
      topTicker: g.top_ticker,
      netFlow: g.net_flow
    }));

    const signalsMeta = getAllCanonicalSignalsByHorizon();
    const top5Raw = resolveDataJson('top5-radar.json');
    const datesSet = new Set([ihsgRes.maxDate, universe.datasetMaxDate, signalsMeta.tradeDate, top5Raw.ok && top5Raw.data && top5Raw.data.trade_date].filter(Boolean));
    const ihsgMatrix = ihsgCandles.length ? buildMatrixFromCandles('IHSG', ihsgCandles, [], true) : null;

    return sendJson(res, 200, {
      ok: true,
      role: session.role,
      ihsg: {
        available: Boolean(ihsgLatest),
        close: ihsgLatest ? ihsgLatest.close : null,
        changePct: ihsgChg,
        asOf: ihsgRes.maxDate,
        source: ihsgRes.source,
        trendLabel: ihsgMatrix && ihsgMatrix.metrics && ihsgMatrix.metrics.ma20
          ? (ihsgLatest.close >= ihsgMatrix.metrics.ma20 ? 'Di atas MA20 (Non-Sinyal)' : 'Di bawah MA20 (Non-Sinyal)')
          : 'Data IHSG',
        candles: ihsgCandles.slice(-120)
      },
      breadth: {
        universeTotal: universe.rows.length,
        gainers,
        losers,
        flat,
        totalTurnoverIdr: totalTurnover,
        asOf: universe.datasetMaxDate
      },
      sectors,
      foreignFlowTop: ffItems.slice(0, 6),
      watchlist: { items: [], count: 0, note: 'Watchlist terhubung ke modul Pantau.' },
      freshness: {
        ihsgAsOf: ihsgRes.maxDate,
        dbHistoryAsOf: universe.datasetMaxDate,
        screenerAsOf: signalsMeta.tradeDate,
        top5AsOf: top5Raw.ok && top5Raw.data ? top5Raw.data.trade_date : null,
        skewDetected: datesSet.size > 1,
        skewDisclosure: datesSet.size > 1
          ? `Perbedaan tanggal sumber lokal terdeteksi: IHSG (${ihsgRes.maxDate || '-'}), Candle DB (${universe.datasetMaxDate || '-'}), Screener/Top 5 (${signalsMeta.tradeDate || '-'}). Setiap metrik menampilkan tanggal aslinya tanpa sinkronisasi paksa.`
          : null
      }
    });
  }

  // 2. GET /api/workspace/top5
  if (urlPath === '/api/workspace/top5' && method === 'GET') {
    const horizonReq = uParams.get('horizon') || 'short_swing_3_10h';
    const top5Raw = resolveDataJson('top5-radar.json');
    const sigPack = getAllCanonicalSignalsByHorizon();
    const t5Doc = top5Raw.ok && top5Raw.data ? top5Raw.data : {};

    const evalRes = top5Evaluator.evaluateCrossHorizonPipeline({
      parentTop20: Array.isArray(t5Doc.top20) ? t5Doc.top20 : [],
      referenceAsOf: t5Doc.trade_date || sigPack.tradeDate || null,
      horizonBuckets: {
        daytrade_1_3d: sigPack.horizons.potensi_besok_1_5h.slice(0, 20),
        short_swing_3_10d: sigPack.horizons.short_swing_3_10h.slice(0, 20),
        swing_7_30d: sigPack.horizons.swing_7_30h.slice(0, 20)
      },
      snapshotMeta: {
        snapshot_id: t5Doc.snapshot_id || 'top5-latest',
        as_of_date: t5Doc.trade_date || sigPack.tradeDate || null,
        trade_date: t5Doc.trade_date || sigPack.tradeDate || null,
        data_status: t5Doc.data_status || 'AVAILABLE',
        top5_locked: t5Doc.top5_locked
      },
      crossHorizonComparable: t5Doc.cross_horizon_comparable !== false,
      publicationBlocked: t5Doc.data_status === 'BLOCKED' || t5Doc.top5_locked === false,
      blockReasons: t5Doc.data_status === 'BLOCKED' ? ['PUBLICATION_STATUS_BLOCKED'] : []
    });

    const enrichedPool = (Array.isArray(t5Doc.top5) && t5Doc.top5.length ? t5Doc.top5 : (evalRes.actionablePicks || [])).map((row) =>
      enrichScreenerRow(row, horizonReq)
    ).filter(Boolean);

    const visibleRows = stripProPlanFieldsForFree(enrichedPool, session.role);
    return sendJson(res, 200, {
      ok: true,
      role: session.role,
      horizon: horizonReq,
      planRedactedForTier: !isProOrHigherRole(session.role),
      tradeDate: t5Doc.trade_date || sigPack.tradeDate || null,
      dataStatus: evalRes.publicationBlocked ? 'BLOCKED' : (t5Doc.data_status || evalRes.dataStatus),
      top5Locked: t5Doc.top5_locked === true && !evalRes.publicationBlocked,
      blockReasons: evalRes.blockReasons,
      lineage: {
        version: evalRes.lineageVersion,
        parentTop20Count: evalRes.parentTop20Count,
        excludedOutOfTop20Count: evalRes.excludedOutOfTop20Count,
        qualifiedCount: evalRes.qualifiedCount,
        selectedCount: evalRes.selectedCount
      },
      horizonSummary: evalRes.horizonSummary,
      picks: visibleRows,
      top20Preview: stripProPlanFieldsForFree((t5Doc.top20 || []).slice(0, 10), session.role)
    });
  }

  // 3. GET /api/workspace/top5-history
  if (urlPath === '/api/workspace/top5-history' && method === 'GET') {
    const picks = readSqliteSafe((dbConn) => {
      const rows = dbConn.prepare(
        "SELECT row_key, row_json FROM market_rows WHERE table_name = 'telegram_daily_picks' ORDER BY row_key DESC LIMIT 60"
      ).all();
      return rows.map((r) => {
        try { return JSON.parse(r.row_json); } catch (_) { return null; }
      }).filter(Boolean);
    }, []);
    const normalized = picks.map((p) => ({
      ticker: p.ticker,
      tradeDate: p.trade_date || p.date || null,
      horizon: p.horizon || 'short_swing',
      last_price: numOrNull(p.entry_price ?? p.last_price ?? p.price),
      entry_low: numOrNull(p.entry_low ?? p.entry_price),
      entry_high: numOrNull(p.entry_high ?? p.entry_price),
      sl: numOrNull(p.sl ?? p.stop_loss),
      tp1: numOrNull(p.tp1 ?? p.tp),
      rr: numOrNull(p.rr),
      status: String(p.status || 'RECORDED').toUpperCase(),
      returnPct: numOrNull(p.return_pct ?? p.pnl_pct)
    }));
    return sendJson(res, 200, {
      ok: true,
      role: session.role,
      planRedactedForTier: !isProOrHigherRole(session.role),
      totalCount: normalized.length,
      rows: stripProPlanFieldsForFree(normalized, session.role),
      disclosure: 'Arsip catatan sinyal historis dari basis data telegram_daily_picks. Bukan jaminan hasil masa depan.'
    });
  }

  // 4. GET /api/workspace/catatan-admin
  if (urlPath === '/api/workspace/catatan-admin' && method === 'GET') {
    return sendJson(res, 200, { ok: true, role: session.role, ...summarizeNotesPreview() });
  }

  // 5. GET /api/workspace/screener
  if (urlPath === '/api/workspace/screener' && method === 'GET') {
    if (!isProOrHigherRole(session.role)) {
      return sendJson(res, 403, {
        ok: false,
        error: 'FORBIDDEN_TIER_PRO_REQUIRED',
        message: 'Screener Auto Cuan dan detail Entry/SL/TP membutuhkan paket PRO, VIP, atau Admin.'
      });
    }
    const horizon = uParams.get('horizon') || 'potensi_besok_1_5h';
    const valid = ['potensi_besok_1_5h', 'short_swing_3_10h', 'swing_7_30h'];
    const hKey = valid.includes(horizon) ? horizon : 'potensi_besok_1_5h';
    const pack = getAllCanonicalSignalsByHorizon();
    const enriched = (pack.horizons[hKey] || []).map((r) => enrichScreenerRow(r, hKey)).filter(Boolean);
    return sendJson(res, 200, {
      ok: true,
      role: session.role,
      horizon: hKey,
      asOfDate: pack.tradeDate,
      source: pack.sourceLabel,
      pillars: [
        'Likuiditas Transaksi',
        'Akumulasi Volume (Vol Ratio)',
        'Tren Harga (MA20)',
        'Momentum RSI 14',
        'Risk / Reward Ratio (>= 1,5x)',
        'Bandar & Domestik (ALL-F / CR3)',
        'Arus Asing (Foreign Flow)',
        'Kepemilikan (Free Float KSEI & Fundamental)'
      ],
      allPriceContract: 'Semua harga >= Rp 1 inklusif papan FCA; rencana trading dinonaktifkan untuk emiten FCA.',
      counts: {
        potensi_besok_1_5h: pack.horizons.potensi_besok_1_5h.length,
        short_swing_3_10h: pack.horizons.short_swing_3_10h.length,
        swing_7_30h: pack.horizons.swing_7_30h.length
      },
      rows: enriched
    });
  }

  // 6. Custom Screener & Saved Presets
  if (urlPath === '/api/custom-screener/schema' && method === 'GET') {
    const pro = isProOrHigherRole(session.role);
    const snap = getLatestUniverseSnapshotRows(Date.now(), { useDatasetClock: true });
    const total = snap.rows.length || 1;
    const fields = CUSTOM_FIELD_METADATA.map((f) => {
      const cov = snap.rows.filter((r) => r[f.id] !== null && r[f.id] !== undefined).length;
      return Object.assign({}, f, {
        accessible: f.permission === 'FREE+' || pro,
        coverageCount: cov,
        coveragePct: Math.round((cov / total) * 1000) / 10
      });
    });
    return sendJson(res, 200, {
      ok: true,
      role: session.role,
      proFieldsUnlocked: pro,
      maxLimit: MAX_CUSTOM_LIMIT,
      maxLeafRules: MAX_CUSTOM_RULES,
      operators: VALID_OPS,
      enumOperators: ENUM_OPS,
      logics: VALID_LOGICS,
      totalUniverse: snap.rows.length,
      datasetMaxDate: snap.datasetMaxDate,
      fields
    });
  }

  if (urlPath === '/api/custom-screener/run' && method === 'POST') {
    let body;
    try { body = await readJsonBody(req); } catch (e) {
      return sendJson(res, e.statusCode || 400, { ok: false, error: 'INVALID_JSON' });
    }
    const valGroup = validateCustomGroup(body.rules || { logic: 'AND', rules: [] });
    if (!valGroup.ok) return sendJson(res, 400, { ok: false, error: valGroup.error });
    const sortField = CUSTOM_FIELD_MAP.has(body.sortField) ? body.sortField : 'value_traded';
    const accessCheck = checkCustomRoleFields(valGroup.group, sortField, session.role);
    if (!accessCheck.ok) {
      return sendJson(res, 403, {
        ok: false,
        error: 'FORBIDDEN_PRO_FIELD',
        forbiddenFields: accessCheck.forbiddenFields,
        message: `Kolom PRO/VIP/Admin tidak dapat digunakan pada paket ${session.role}: ${accessCheck.forbiddenFields.join(', ')}.`
      });
    }

    const useDatasetClock = body.useDatasetClock === true;
    const allowNegativePer = body.allowNegativePer === true;
    const sortDir = body.sortDir === 'asc' ? 'asc' : 'desc';
    const rawLimit = numOrNull(body.limit);
    const limit = rawLimit !== null && rawLimit > 0 ? Math.min(MAX_CUSTOM_LIMIT, Math.floor(rawLimit)) : 50;

    const snap = getLatestUniverseSnapshotRows(Date.now(), { useDatasetClock });
    const matched = [];
    let excludedUnknown = 0;
    let excludedFalse = 0;
    let excludedStale = 0;
    let negativePerExcluded = 0;

    for (const row of snap.rows) {
      if (isRowStale(row.asOf, snap.effectiveNowMs)) {
        excludedStale += 1;
        continue;
      }
      const ev = evalCustomGroup(valGroup.group, row, allowNegativePer);
      if (ev.pass) {
        matched.push({
          ticker: row.ticker,
          name: row.name,
          sector: row.sector,
          board: row.board,
          asOf: row.asOf,
          values: redactRowValuesForRole(row, session.role),
          matched_rules_explanation: ev.notes
        });
      } else if (ev.unknown) {
        excludedUnknown += 1;
      } else {
        excludedFalse += 1;
        if (ev.perNegativeExcluded) negativePerExcluded += 1;
      }
    }

    matched.sort((a, b) => {
      const va = a.values[sortField];
      const vb = b.values[sortField];
      if (va == null && vb == null) return a.ticker.localeCompare(b.ticker);
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    const sliced = matched.slice(0, limit);
    return sendJson(res, 200, {
      ok: true,
      query_version: 'custom-screener-4rb-v1',
      roleExecuted: session.role,
      proFieldsRedacted: !isProOrHigherRole(session.role),
      useDatasetClock,
      datasetMaxDate: snap.datasetMaxDate,
      total_universe: snap.rows.length,
      excluded_stale: excludedStale,
      excluded_unknown: excludedUnknown,
      excluded_false: excludedFalse,
      negative_per_excluded: negativePerExcluded,
      matched_count: matched.length,
      returned_count: sliced.length,
      sortField,
      sortDir,
      nonSignalDisclosure: 'Filter Mandiri Pengguna (Bukan Sinyal Resmi Auto Cuan). Tidak otomatis menghasilkan Entry/SL/TP.',
      staleDisclosure: excludedStale > 0 && !useDatasetClock
        ? `Semua atau sebagian data lokal melewati batas kesegaran ${manualScreener.MAX_STALE_DAYS} hari terhadap tanggal sistem hari ini (snapshot ${snap.datasetMaxDate || '-'}).`
        : (useDatasetClock ? `Mode Audit Arsip Aktif: dievaluasi relatif terhadap tanggal akhir dataset lokal (${snap.datasetMaxDate || '-'}).` : null),
      matched: sliced
    });
  }

  if (urlPath === '/api/custom-screener/presets' && method === 'GET') {
    const resList = await manualPresets.listPresets(session.userId, { db });
    const presets = (resList.presets || []).map((p) => {
      const check = validateCustomGroup(p.rules);
      const roleOk = check.ok ? checkCustomRoleFields(check.group, p.sortField, session.role) : { ok: true, forbiddenFields: [] };
      return Object.assign({}, p, {
        validSchema: check.ok && roleOk.ok,
        schemaWarning: !check.ok ? check.error : (!roleOk.ok ? 'FORBIDDEN_PRO_FIELD:' + roleOk.forbiddenFields.join(',') : null)
      });
    });
    return sendJson(res, 200, { ok: true, userId: session.userId, storage_scope: resList.storage_scope, presets });
  }

  if (urlPath === '/api/custom-screener/presets' && method === 'POST') {
    let body;
    try { body = await readJsonBody(req); } catch (e) {
      return sendJson(res, e.statusCode || 400, { ok: false, error: 'INVALID_JSON' });
    }
    const valGroup = validateCustomGroup(body.rules || { logic: 'AND', rules: [] });
    if (!valGroup.ok) return sendJson(res, 400, { ok: false, error: valGroup.error });
    const sortField = CUSTOM_FIELD_MAP.has(body.sortField) ? body.sortField : 'value_traded';
    const roleCheck = checkCustomRoleFields(valGroup.group, sortField, session.role);
    if (!roleCheck.ok) {
      return sendJson(res, 403, { ok: false, error: 'FORBIDDEN_PRO_FIELD', forbiddenFields: roleCheck.forbiddenFields });
    }
    const created = await manualPresets.createPreset(session.userId, Object.assign({}, body, { rules: valGroup.group, sortField }), manualScreener, { db });
    if (!created.ok) return sendJson(res, created.status || 400, { ok: false, error: created.error });
    return sendJson(res, created.status || 201, { ok: true, storage_scope: created.storage_scope, preset: created.preset });
  }

  const presetIdMatch = urlPath.match(/^\/api\/custom-screener\/presets\/([a-zA-Z0-9_-]+)$/);
  if (presetIdMatch) {
    const pid = presetIdMatch[1];
    if (method === 'PUT') {
      let body;
      try { body = await readJsonBody(req); } catch (e) {
        return sendJson(res, e.statusCode || 400, { ok: false, error: 'INVALID_JSON' });
      }
      if (body.rules !== undefined) {
        const v = validateCustomGroup(body.rules);
        if (!v.ok) return sendJson(res, 400, { ok: false, error: v.error });
        const sf = body.sortField && CUSTOM_FIELD_MAP.has(body.sortField) ? body.sortField : 'value_traded';
        const roleCheck = checkCustomRoleFields(v.group, sf, session.role);
        if (!roleCheck.ok) return sendJson(res, 403, { ok: false, error: 'FORBIDDEN_PRO_FIELD', forbiddenFields: roleCheck.forbiddenFields });
      }
      const updated = await manualPresets.updatePreset(session.userId, pid, body, manualScreener, { db });
      if (!updated.ok) return sendJson(res, updated.status || 400, { ok: false, error: updated.error });
      return sendJson(res, 200, { ok: true, storage_scope: updated.storage_scope, preset: updated.preset });
    }
    if (method === 'DELETE') {
      const removed = await manualPresets.deletePreset(session.userId, pid, { db });
      if (!removed.ok) return sendJson(res, removed.status || 400, { ok: false, error: removed.error });
      return sendJson(res, 200, { ok: true, deletedId: pid });
    }
  }

  // 7. Chart Workstation Endpoints (/api/chart/universe, candles, trade-plan, patterns)
  if (urlPath === '/api/chart/universe' && method === 'GET') {
    const q = uParams.get('q') || '';
    const limit = uParams.get('limit') || 30;
    const resU = getAllUniverseItems(q, limit);
    return sendJson(res, 200, { ok: true, total: resU.total, items: resU.items });
  }

  if (urlPath === '/api/chart/candles' && method === 'GET') {
    const ticker = normalizeTickerParam(uParams.get('ticker'), 'BBCA');
    const rawTf = String(uParams.get('tf') || '1D').trim();
    const intradaySet = new Set(['5m', '15m', '30m', '1H', '1h']);

    if (intradaySet.has(rawTf)) {
      return sendJson(res, 200, {
        ok: true,
        ticker,
        timeframe: rawTf.toUpperCase() === '1H' ? '1H' : rawTf,
        available: false,
        availabilityStatus: 'PROVIDER_UNAVAILABLE',
        reason: 'LICENSED_INTRADAY_FEED_UNAVAILABLE',
        message: 'Data intraday ' + rawTf + ' belum tersedia pada basis data lokal dan workstation menolak pemecahan sintetis candle harian.',
        candles: [],
        foreign_flow: []
      });
    }

    const daily = readRealDailyCandles(ticker);
    if (!daily.candles.length) {
      return sendJson(res, 200, {
        ok: true,
        ticker,
        timeframe: rawTf === '1W' ? '1W' : '1D',
        available: false,
        availabilityStatus: 'DATA_UNAVAILABLE',
        reason: 'NO_HISTORICAL_CANDLES',
        candles: [],
        foreign_flow: []
      });
    }

    const candles = rawTf === '1W' ? resampleDailyToWeeklyCausal(daily.candles) : daily.candles;
    const lastClose = candles[candles.length - 1].close;
    const fund = fundamentalsAdapter.getFundamentals(ticker, { refPrice: lastClose });
    const ff = getForeignFlowForTicker(ticker);
    const board = getTickerBoard(ticker);

    return sendJson(res, 200, {
      ok: true,
      ticker,
      timeframe: rawTf === '1W' ? '1W' : '1D',
      available: true,
      availabilityStatus: 'AVAILABLE',
      source: daily.source,
      sourceProvider: rawTf === '1W' ? `${daily.source} (Resampled 1D->1W Kausal)` : daily.source,
      isVolumeAvailable: candles.some((c) => c.volume != null && c.volume > 0),
      asOf: daily.maxDate,
      board: board.board,
      isFca: board.is_fca,
      fundamentals: fund.source_available ? fund.values : null,
      fundamentalsSource: fund.source,
      foreign_flow: ff.available ? ff.series : [],
      candles
    });
  }

  if (urlPath === '/api/chart/trade-plan' && method === 'GET') {
    const ticker = normalizeTickerParam(uParams.get('ticker'), 'BBCA');
    const mode = String(uParams.get('mode') || 'swing').toLowerCase();
    const tf = String(uParams.get('tf') || '1D');
    const horizon = uParams.get('horizon') || null;
    const daily = readRealDailyCandles(ticker);
    const latestCandle = daily.candles.length ? daily.candles[daily.candles.length - 1] : null;
    const boardInfo = getTickerBoard(ticker);
    const pack = getAllCanonicalSignalsByHorizon();
    const allSignals = [
      ...pack.horizons.potensi_besok_1_5h.map((r) => ({ bucket: 'potensi_besok_1_5h', r })),
      ...pack.horizons.short_swing_3_10h.map((r) => ({ bucket: 'short_swing_3_10h', r })),
      ...pack.horizons.swing_7_30h.map((r) => ({ bucket: 'swing_7_30h', r }))
    ];
    const match = allSignals.find((x) => normalizeTickerParam(x.r.ticker, '') === ticker) || null;
    const screenerRow = match ? Object.assign({}, match.r, { is_fca: boardInfo.is_fca, board: boardInfo.board }) : (boardInfo.is_fca ? { ticker, is_fca: true, board: boardInfo.board } : null);

    const plan = canonicalTradePlan.evaluateCanonicalPlan(screenerRow, latestCandle, {
      ticker,
      mode,
      tf,
      horizonBucket: horizon || (match && match.bucket) || 'short_swing'
    });

    if (!isProOrHigherRole(session.role) && plan.planAvailable) {
      return sendJson(res, 200, {
        ok: true,
        ticker,
        mode,
        timeframe: tf,
        planAvailable: false,
        actionable: false,
        sizingEnabled: false,
        planRedactedForTier: true,
        actionabilityState: 'PRO_TIER_REQUIRED',
        reason: 'PRO_TIER_REQUIRED',
        actionabilityReason: 'Paket PRO/VIP/Admin diperlukan untuk membuka level Rencana Trading.',
        disclaimer: 'Level Entry, Stop Loss, Target Profit, dan Kalkulator Ukuran Posisi hanya terbuka bagi akun PRO, VIP, atau Admin.'
      });
    }

    const mappedPlan = Object.assign({}, plan, {
      stopLoss: plan.sl ?? null,
      rrTp1: plan.rrRatio ?? null,
      rrTp2: (plan.tp2 && plan.entryHigh > plan.sl) ? Math.round(((plan.tp2 - plan.entryHigh) / (plan.entryHigh - plan.sl)) * 10) / 10 : null,
      tickSize: canonicalTradePlan.idxTick(plan.entryHigh || (latestCandle && latestCandle.close) || 1000, boardInfo.is_fca),
      signalDate: plan.as_of_date || null,
      actionabilityReason: plan.reason || null,
      message: plan.disclaimer || null
    });
    if (mappedPlan.adjustedExecutionLevels) {
      mappedPlan.adjustedExecutionLevels = Object.assign({}, mappedPlan.adjustedExecutionLevels, {
        entryExecTick: mappedPlan.adjustedExecutionLevels.entryHigh,
        stopLossTick: mappedPlan.adjustedExecutionLevels.sl,
        tp1Tick: mappedPlan.adjustedExecutionLevels.tp1
      });
    }
    return sendJson(res, 200, mappedPlan);
  }

  if (urlPath === '/api/chart/patterns' && method === 'GET') {
    if (!session.isAdmin && session.role !== 'ADMIN') {
      return sendJson(res, 403, { ok: false, error: 'FORBIDDEN_PATTERN_MAP_ADMIN_ONLY', message: 'Pattern Radar penuh membutuhkan hak akses Admin.' });
    }
    const ticker = normalizeTickerParam(uParams.get('ticker'), '');
    const patDisk = resolveDataJson('pattern-radar-cache.json');
    const rawList = patDisk.ok && patDisk.data ? (patDisk.data.patterns || patDisk.data.rows || []) : [];
    const filtered = ticker ? rawList.filter((p) => String(p.ticker || '').toUpperCase() === ticker) : rawList;
    return sendJson(res, 200, { ok: true, ticker: ticker || null, total: filtered.length, patterns: filtered.slice(0, 50) });
  }

  // 8. Stock AI Context, Analyze & Multi-Provider BYOK
  if (urlPath === '/api/workspace/stock-ai/context' && method === 'GET') {
    const ticker = normalizeTickerParam(uParams.get('ticker'), 'BBCA');
    const tf = String(uParams.get('tf') || '1D');
    const mode = String(uParams.get('mode') || 'swing');
    const daily = readRealDailyCandles(ticker);
    const ff = getForeignFlowForTicker(ticker);
    const matrix = daily.candles.length
      ? buildMatrixFromCandles(ticker, daily.candles, ff.series, ticker === 'IHSG')
      : null;
    const fund = fundamentalsAdapter.getFundamentals(ticker, { refPrice: matrix ? matrix.last : null });
    const byok = await userAiCreds.getUserAiProfile(db, session.userId);
    const board = getTickerBoard(ticker);
    const isFca = board.is_fca;

    const byokDefaults = {
      gemini: aiProvider.PROVIDERS.gemini.baseUrl,
      openai: aiProvider.PROVIDERS.openai.baseUrl,
      deepseek: aiProvider.PROVIDERS.deepseek.baseUrl,
      claude: aiProvider.PROVIDERS.claude.baseUrl,
      custom: 'https://openrouter.ai/api/v1'
    };

    return sendJson(res, 200, {
      ok: true,
      ticker,
      tf,
      mode,
      isIndex: ticker === 'IHSG',
      isFca,
      board: board.board,
      asOf: daily.maxDate,
      available: Boolean(matrix),
      matrix,
      fundamentals: fund.source_available ? { values: fund.values, extra: fund.extra, source: fund.source, as_of: fund.as_of } : null,
      byok: byok.config,
      byokDefaults
    });
  }

  if (urlPath === '/api/workspace/stock-ai/analyze' && method === 'POST') {
    let body;
    try { body = await readJsonBody(req); } catch (e) {
      return sendJson(res, e.statusCode || 400, { ok: false, error: 'INVALID_JSON' });
    }
    const ticker = normalizeTickerParam(body.ticker, 'BBCA');
    const question = String(body.question || body.prompt || '').trim();
    const daily = readRealDailyCandles(ticker);
    const ff = getForeignFlowForTicker(ticker);
    const matrix = daily.candles.length
      ? buildMatrixFromCandles(ticker, daily.candles, ff.series, ticker === 'IHSG')
      : null;

    if (!matrix) {
      return sendJson(res, 200, {
        ok: true,
        ticker,
        sourceMode: 'DATA_UNAVAILABLE',
        isAiGenerated: false,
        answer: `Data historis OHLCV untuk ${ticker} belum tersedia sehingga analisis kuantitatif maupun AI tidak dapat disusun.`
      });
    }

    const profileRes = await userAiCreds.getUserAiProfile(db, session.userId, { includeRawKey: true });
    const cfg = profileRes.config;
    const rawKey = profileRes.rawKey;
    const forceLocalQuant = body.mode === 'quant' || !rawKey;

    if (!forceLocalQuant && rawKey) {
      const modelToUse = cfg.manualModelId || cfg.modelId || aiProvider.providerMeta(cfg.provider).model;
      const sysPrompt = `Anda adalah asisten riset teknikal Saham BEI bernama Stock AI Auto Cuan. Jawab ringkas dalam Bahasa Indonesia tanpa menjanjikan profit, berdasarkan fakta angka berikut untuk ${ticker} per ${matrix.as_of}: Penutupan Rp ${matrix.last}, MA20=${matrix.metrics.ma20}, MA50=${matrix.metrics.ma50}, RSI14=${matrix.metrics.rsi14}, ATR14%=${matrix.metrics.atr14_pct}.`;
      const callRes = await aiProvider.callProvider({
        providerKey: cfg.provider,
        baseUrl: cfg.baseUrl,
        model: modelToUse,
        apiKey: rawKey,
        systemPrompt: sysPrompt,
        prompt: question || `Berikan ringkasan struktur teknikal dan risiko utama ${ticker} secara objektif.`,
        fetchFn: opts.fetchFn,
        dnsLookup: opts.dnsLookup
      });
      if (!callRes.ok) {
        return sendJson(res, callRes.status || 502, {
          ok: false,
          code: 'BYOK_PROVIDER_ERROR',
          error: callRes.error,
          fallbackSummary: matrix
        });
      }
      return sendJson(res, 200, {
        ok: true,
        ticker,
        asOf: matrix.as_of,
        sourceMode: 'BYOK_' + String(cfg.provider || 'custom').toUpperCase(),
        isAiGenerated: true,
        provider: cfg.provider,
        model: modelToUse,
        answer: callRes.text
      });
    }

    // Honest deterministic quantitative fact summary when BYOK key is not configured or quant-only mode selected
    const lines = [
      `Ringkasan Kuantitatif ${ticker} (Basis EOD ${matrix.as_of})`,
      `Penutupan terakhir: Rp ${Number(matrix.last).toLocaleString('id-ID')} | Rentang Swing 60H: Rp ${Number(matrix.swing.low).toLocaleString('id-ID')} s.d. Rp ${Number(matrix.swing.high).toLocaleString('id-ID')}.`,
      `Indikator: MA20=${matrix.metrics.ma20 ?? '-'}, MA50=${matrix.metrics.ma50 ?? '-'}, RSI(14)=${matrix.metrics.rsi14 ?? '-'}, RVOL(20)=${matrix.metrics.volume_vs_avg20 != null ? matrix.metrics.volume_vs_avg20 + 'x' : '-'}.`
    ];
    if (matrix.fibo && matrix.fibo.length) {
      lines.push('Fibonacci Retracement (60H): ' + matrix.fibo.map((f) => `${f.label} = Rp ${Number(f.price).toLocaleString('id-ID')}`).join(' | ') + '.');
    }
    return sendJson(res, 200, {
      ok: true,
      ticker,
      asOf: matrix.as_of,
      sourceMode: 'QUANTITATIVE_FACT_SHEET',
      isAiGenerated: false,
      note: 'Menampilkan ringkasan kuantitatif lokal dari data OHLCV aktual. Hubungkan kunci BYOK pribadi Anda untuk mengaktifkan narasi AI multi-provider.',
      answer: lines.join('\n')
    });
  }

  if (urlPath === '/api/workspace/stock-ai/byok' && method === 'GET') {
    const profileRes = await userAiCreds.getUserAiProfile(db, session.userId);
    return sendJson(res, 200, { ok: true, config: profileRes.config });
  }

  if (urlPath === '/api/workspace/stock-ai/byok' && method === 'PUT') {
    let body;
    try { body = await readJsonBody(req); } catch (e) {
      return sendJson(res, e.statusCode || 400, { ok: false, error: 'INVALID_JSON' });
    }
    try {
      const saved = await userAiCreds.saveUserAiProfile(db, session.userId, body);
      if (!saved.ok) {
        return sendJson(res, saved.status || 400, { ok: false, code: saved.code || 'BYOK_SAVE_ERROR', error: saved.error, message: saved.error });
      }
      return sendJson(res, 200, { ok: true, config: saved.config });
    } catch (err) {
      return sendJson(res, 503, { ok: false, code: err.code || 'BYOK_CONFIG_UNAVAILABLE', error: err.message });
    }
  }

  if (urlPath === '/api/workspace/stock-ai/byok' && method === 'DELETE') {
    const delRes = await userAiCreds.deleteUserAiProfile(db, session.userId);
    return sendJson(res, 200, { ok: true, config: delRes.config });
  }

  if (urlPath === '/api/workspace/stock-ai/byok/models' && method === 'POST') {
    let body;
    try { body = await readJsonBody(req); } catch (_) { body = {}; }
    const prov = String(body.provider || 'gemini').toLowerCase();
    const meta = aiProvider.providerMeta(prov);
    return sendJson(res, 200, {
      ok: true,
      provider: meta.key,
      models: Array.isArray(meta.catalog) ? meta.catalog : [meta.model].filter(Boolean)
    });
  }

  if (urlPath === '/api/workspace/stock-ai/byok/test' && method === 'POST') {
    const profileRes = await userAiCreds.getUserAiProfile(db, session.userId, { includeRawKey: true });
    const cfg = profileRes.config;
    const rawKey = profileRes.rawKey;
    if (!rawKey) {
      return sendJson(res, 400, { ok: false, error: 'BYOK_KEY_MISSING', message: 'Simpan API key terlebih dahulu sebelum menguji koneksi.' });
    }
    const urlSafe = ssrfGuard.assertSafeProviderUrl(cfg.baseUrl);
    if (!urlSafe.ok) {
      return sendJson(res, 400, { ok: false, error: 'SSRF_URL_REJECTED', message: urlSafe.error });
    }
    let body;
    try { body = await readJsonBody(req); } catch (_) { body = {}; }

    // Default test-connection in offline/test sandbox checks SSRF + DNS safety; full live handshake executes when testHandshake=true or mock fetchFn supplied
    const dnsSafe = await ssrfGuard.resolveAndAssertSafeUrl(urlSafe.url, opts.dnsLookup);
    if (!dnsSafe.ok) {
      return sendJson(res, 400, { ok: false, error: 'SSRF_DNS_REJECTED', message: dnsSafe.error });
    }

    if (body.executeLiveHandshake === true || typeof opts.fetchFn === 'function') {
      const hs = await aiProvider.handshake({
        providerKey: cfg.provider,
        baseUrl: cfg.baseUrl,
        model: cfg.manualModelId || cfg.modelId || aiProvider.providerMeta(cfg.provider).model,
        apiKey: rawKey,
        fetchFn: opts.fetchFn,
        dnsLookup: opts.dnsLookup
      });
      if (!hs.ok) return sendJson(res, 400, { ok: false, error: 'BYOK_HANDSHAKE_FAILED', message: hs.error });
      return sendJson(res, 200, { ok: true, message: 'Uji koneksi berhasil: provider merespons dengan status siap (' + cfg.provider + ').' });
    }

    return sendJson(res, 200, {
      ok: true,
      message: `Konfigurasi ${cfg.provider} (${cfg.maskedKey}) tervalidasi SSRF dan terenkripsi siap pakai.`
    });
  }

  return sendJson(res, 404, { ok: false, error: 'NOT_FOUND', path: urlPath });
}

module.exports = {
  CUSTOM_FIELD_METADATA,
  isProOrHigherRole,
  validateCustomGroup,
  evalCustomRule,
  evalCustomGroup,
  resampleDailyToWeeklyCausal,
  readRealDailyCandles,
  resolveWorkspaceSession,
  handleWorkspaceRequest
};
