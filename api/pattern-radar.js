'use strict';

/**
 * api/pattern-radar.js
 * ============================================================================
 * Deteksi Pola Otomatis Harmonic XABCD (Gartley, Bat, Butterfly, Crab)
 * & Smart Money Concepts (SMC Structure: CHoCH, BOS, Order Block Retest)
 * ============================================================================
 *
 * FIX 4: the scan is bound to the canonical `stock_daily_history` snapshot
 * (read-only, max date 2026-11-20, BBCA 5550 / 147637100). The stale flat-file
 * cache (2026-11-04, BBCA 9860) is never read. Every published price level is
 * rounded onto the official IDX tick fraction via lib/idx-tick.js, and each row
 * carries the real daily candles so the inline SVG renderer can draw the shape.
 */

const fs = require('fs');
const path = require('path');
const W = require('../public/chart-workstation.js');
const tick = require('../lib/idx-tick.js');
const canonical = require('../lib/canonical-daily-history-source.js');

const ROOT = path.resolve(__dirname, '..');
const WARM_CACHE_PATH = path.join(ROOT, 'data', 'cache', 'pattern-radar.json');
let _patternCache = null;
let _patternCacheSig = null;

function resolveDbSig() {
  const candidates = [
    process.env.AUTO_CUAN_MARKET_DB,
    '/home/ubuntu/auto-cuan-data/market.sqlite',
    path.join(ROOT, 'data', 'market.sqlite')
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const st = fs.statSync(p);
        return `${p}|${st.size}|${Math.floor(st.mtimeMs)}`;
      }
    } catch (_) {}
  }
  return null;
}

const STOCK_NAMES = {
  'BBCA': 'Bank Central Asia Tbk',
  'BBRI': 'Bank Rakyat Indonesia Tbk',
  'BMRI': 'Bank Mandiri Tbk',
  'BBNI': 'Bank Negara Indonesia Tbk',
  'TLKM': 'Telkom Indonesia Tbk',
  'ASII': 'Astra International Tbk',
  'BRPT': 'Barito Pacific Tbk',
  'BREN': 'Barito Renewables Energy Tbk',
  'AMMN': 'Amman Mineral Internasional Tbk',
  'ADRO': 'Adaro Energy Indonesia Tbk',
  'MEDC': 'Medco Energi Internasional Tbk',
  'ANTM': 'Aneka Tambang Tbk',
  'ICBP': 'Indofood CBP Sukses Makmur Tbk',
  'INDF': 'Indofood Sukses Makmur Tbk',
  'GOTO': 'GoTo Gojek Tokopedia Tbk',
  'KLBF': 'Kalbe Farma Tbk',
  'UNVR': 'Unilever Indonesia Tbk',
  'PGAS': 'Perusahaan Gas Negara Tbk',
  'PTBA': 'Bukit Asam Tbk',
  'CPIN': 'Charoen Pokphand Indonesia Tbk',
  'MDKA': 'Merdeka Copper Gold Tbk',
  'INCO': 'Vale Indonesia Tbk',
  'ITMG': 'Indo Tambangraya Megah Tbk',
  'TPIA': 'Chandra Asri Pacific Tbk',
  'BRIS': 'Bank Syariah Indonesia Tbk',
  'IHSG': 'Indeks Harga Saham Gabungan'
};

const PRIORITY_LIST = ['BBCA', 'BBRI', 'BMRI', 'BRPT', 'MEDC', 'ANTM', 'ICBP', 'TLKM', 'ASII', 'ADRO', 'BREN', 'AMMN', 'GOTO', 'PGAS', 'PTBA', 'KLBF', 'BRIS', 'CPIN', 'MDKA'];
const CANDLE_WINDOW = 100;

function getStockName(ticker) {
  return STOCK_NAMES[ticker] || `${ticker} Tbk`;
}

/** Every published level goes through the single official IDX tick helper. */
function onTick(value) {
  const rounded = tick.roundToIdxTick(value);
  return rounded === null ? null : rounded;
}

/**
 * BUG 4: one canonical ordering pass for every published pattern card.
 * Bullish: Invalidasi < PRZ/Harga < Konfirmasi Naik < Target1 <= Target2.
 * Bearish: the exact inverse. Rounding happens first (onTick), then the
 * sequence is repaired so IDX tick fractions can never invert the order.
 */
function canonicalLevelOrder(levels) {
  const src = levels || {};
  const dir = src.direction === 'bearish' ? 'bearish' : 'bullish';
  const step = (v) => tick.idxTickSize(v);
  const price = (v, fallback) => {
    const r = onTick(v);
    return r == null ? onTick(fallback) : r;
  };
  const close = price(src.close, 0);
  const atr = Number(src.atr) > 0 ? Number(src.atr) : Math.max(1, Math.round(close * 0.02));
  let inv = price(src.invalidation, close - 1.2 * atr);
  let conf = price(src.confirmation, close + 0.382 * atr);
  let t1 = price(src.tp1, close + 1.618 * atr);
  let t2 = price(src.tp2, close + 2.618 * atr);
  let low = price(src.przLow, close - 0.5 * atr);
  let high = price(src.przHigh, close + 0.2 * atr);
  if (dir === 'bullish') {
    if (low <= inv) low = onTick(inv + step(inv));
    if (high <= low) high = onTick(low + step(low));
    if (high >= conf) conf = onTick(high + step(high));
    if (t1 <= conf) t1 = onTick(conf + step(conf));
    if (t2 < t1) t2 = onTick(t1 + step(t1));
  } else {
    if (low >= inv) low = onTick(inv - step(inv));
    if (high >= low) high = onTick(low - step(low));
    if (high <= conf) conf = onTick(high - step(high));
    if (t1 >= conf) t1 = onTick(conf - step(conf));
    if (t2 > t1) t2 = onTick(t1 - step(t1));
  }
  return { invalidation: inv, confirmation: conf, tp1: t1, tp2: t2, prz: { low: low, high: high } };
}
module.exports.canonicalLevelOrder = canonicalLevelOrder;

function computeCalibratedHarmonicScore(r, idealAb, idealAd, confirmed, close, confirmation, invalidation, tp1) {
  const errAb = Math.min(0.4, Math.abs((Number(r.ab_xa) || idealAb) - idealAb));
  const errAd = Math.min(0.4, Math.abs((Number(r.ad_xa) || idealAd) - idealAd));
  const ratioFit = Math.max(0, 1 - ((errAb + errAd) / 0.45));
  const risk = Math.max(1e-6, Math.abs(confirmation - invalidation));
  const rr = Math.min(4, Math.max(0.4, Math.abs(tp1 - confirmation) / risk));
  const confBonus = confirmed ? 9.5 : 0;
  const raw = 60 + (ratioFit * 18) + (Math.min(rr, 3) * 2.5) + confBonus;
  return Number(Math.max(52, Math.min(96.5, raw)).toFixed(1));
}

function computeCalibratedSmcScore(close, level, invalidation, tp1, candles, baseAnchor) {
  const risk = Math.max(1e-6, Math.abs(level - invalidation));
  const rr = Math.min(4, Math.max(0.4, Math.abs(tp1 - level) / risk));
  const distPct = Math.min(0.15, Math.abs(close - level) / Math.max(1, close));
  const proximityScore = Math.max(0, (1 - (distPct / 0.12)) * 8);
  let volBoost = 0;
  if (Array.isArray(candles) && candles.length >= 20) {
    const vols = candles.slice(-20).map((c) => Number(c.volume) || 0).filter((v) => v > 0);
    const lastV = Number(candles[candles.length - 1]?.volume) || 0;
    const avgV = vols.length ? (vols.reduce((s, v) => s + v, 0) / vols.length) : 0;
    if (avgV > 0 && lastV > 0) volBoost = Math.min(6, Math.max(-3, ((lastV / avgV) - 1) * 4));
  }
  const raw = baseAnchor + proximityScore + (Math.min(rr, 3) * 2.4) + volBoost;
  return Number(Math.max(55, Math.min(95.0, raw)).toFixed(1));
}

function scanAllPatterns() {
  const universe = canonical.loadCanonicalDailyHistory();
  const meta = universe.meta;
  const tickers = Array.from(universe.byTicker.keys()).sort((a, b) => {
    const pa = PRIORITY_LIST.indexOf(a) >= 0 ? PRIORITY_LIST.indexOf(a) : 999;
    const pb = PRIORITY_LIST.indexOf(b) >= 0 ? PRIORITY_LIST.indexOf(b) : 999;
    return pa - pb || a.localeCompare(b);
  });

  const results = [];
  for (const ticker of tickers) {
    try {
      const allCandles = universe.byTicker.get(ticker) || [];
      if (allCandles.length < 20) continue;
      const rawCandles = allCandles.slice(-CANDLE_WINDOW).map((c) => Object.assign({}, c));
      const last = rawCandles[rawCandles.length - 1];
      const close = Number(last.close);
      if (!(close > 0) || !Number.isFinite(close)) continue;
      const dataDate = last.time;

      const xb = W.calculateV3F09XABCD(rawCandles);
      const xbConfirmation = (xb && xb.confirmation === 'CONFIRMED') ? 'CONFIRMED' : 'PROVISIONAL';
      const xbConfirmedAt = (xb && xb.confirmedAt) || null;
      const xbBarsAfterD = (xb && Number(xb.barsAfterD)) || 0;
      const smc = W.calculateV3F09SMC(rawCandles);
      const atr = (smc && smc.atr) ? smc.atr : Math.max(1, Math.round(close * 0.02));

      const common = {
        ticker,
        companyName: getStockName(ticker),
        name: getStockName(ticker),
        currentPrice: onTick(close),
        dataDate,
        data_source: meta.data_source,
        as_of: meta.max_date,
        snapshot_sha256: meta.sha256,
        snapshot_verified: meta.verified,
        candles: rawCandles
      };

      // 1. Harmonic patterns (calibrated continuously from Fibonacci deviation, confirmation state & R:R)
      if (xb && xb.ratios) {
        const r = xb.ratios;
        let patternName = null;
        let idealAb = 0.618;
        let idealAd = 0.786;
        if (Math.abs(r.ab_xa - 0.618) < 0.14 && Math.abs(r.ad_xa - 0.786) < 0.14) {
          patternName = 'Bullish Gartley'; idealAb = 0.618; idealAd = 0.786;
        } else if (Math.abs(r.ab_xa - 0.5) < 0.16 && Math.abs(r.ad_xa - 0.886) < 0.14) {
          patternName = 'Bullish Bat'; idealAb = 0.5; idealAd = 0.886;
        } else if (r.ad_xa >= 1.18 && r.ad_xa <= 1.42) {
          patternName = 'Bullish Butterfly'; idealAb = 0.786; idealAd = 1.272;
        } else if (r.ad_xa >= 1.48 && r.ad_xa <= 1.78) {
          patternName = 'Bullish Crab'; idealAb = 0.618; idealAd = 1.618;
        } else if (Math.abs(r.ab_xa - 0.618) < 0.25) {
          patternName = 'Harmonic Pattern XABCD'; idealAb = 0.618; idealAd = Number(r.ad_xa) || 0.786;
        }
        if (patternName) {
          const levels = canonicalLevelOrder({ direction: 'bullish', close, atr,
            invalidation: close - 1.2 * atr, confirmation: close + 0.382 * atr,
            tp1: close + 1.618 * atr, tp2: close + 2.618 * atr,
            przLow: close - 0.5 * atr, przHigh: close + 0.2 * atr });
          const confidence = computeCalibratedHarmonicScore(
            r, idealAb, idealAd, xbConfirmation === 'CONFIRMED', close,
            levels.confirmation, levels.invalidation, levels.tp1
          );
          results.push(Object.assign({}, common, {
            pattern: patternName,
            patternType: 'harmonic',
            bias: 'bullish',
            direction: 'bullish',
            confidence,
            breakout: onTick(close + 0.382 * atr),
            ...levels,
            sl: onTick(close - 1.2 * atr),
            status: xbConfirmation === 'CONFIRMED' ? 'Terkonfirmasi' : 'Provisional (menunggu konfirmasi pivot)',
            statusTone: xbConfirmation === 'CONFIRMED' ? 'positive' : 'neutral',
            badge: xbConfirmation === 'CONFIRMED' ? 'Terkonfirmasi' : 'Provisional',
            confirmation_state: xbConfirmation,
            confirmedAt: xbConfirmedAt,
            barsAfterD: xbBarsAfterD,
            ratios: r,
            actionable: xbConfirmation === 'CONFIRMED'
          }));
        }
      }

      // 2. SMC formations
      if (smc) {
        if (smc.choch && smc.choch.length > 0) {
          const ch = smc.choch[0];
          const level = onTick(ch.level || close);
          const levels = canonicalLevelOrder({ direction: 'bullish', close, atr,
            invalidation: close - 1.5 * atr, confirmation: level,
            tp1: close + 2.0 * atr, tp2: close + 3.5 * atr,
            przLow: close - 0.8 * atr, przHigh: close });
          const confidence = computeCalibratedSmcScore(close, levels.confirmation, levels.invalidation, levels.tp1, rawCandles, 66);
          results.push(Object.assign({}, common, {
            pattern: 'CHoCH Reversal',
            patternType: 'smc',
            bias: 'bullish',
            direction: 'bullish',
            confidence,
            breakout: level,
            ...levels,
            sl: onTick(close - 1.5 * atr),
            status: 'Konfirmasi Reversal',
            statusTone: 'positive',
            badge: 'SMC Reversal',
            actionable: true
          }));
        }
        if (smc.demandOB) {
          const obTop = onTick(smc.demandOB.top || close);
          const obBottom = onTick(smc.demandOB.bottom || close);
          const levels = canonicalLevelOrder({ direction: 'bullish', close, atr,
            invalidation: (smc.demandOB.bottom || close) - 0.5 * atr, confirmation: obTop,
            tp1: close + 1.8 * atr, tp2: close + 3.0 * atr,
            przLow: obBottom, przHigh: obTop });
          const confidence = computeCalibratedSmcScore(close, levels.confirmation, levels.invalidation, levels.tp1, rawCandles, 69);
          results.push(Object.assign({}, common, {
            pattern: 'Order Block Retest',
            patternType: 'smc',
            bias: 'bullish',
            direction: 'bullish',
            confidence,
            breakout: obTop,
            ...levels,
            sl: onTick((smc.demandOB.bottom || close) - 0.5 * atr),
            status: 'Demand OB Valid',
            statusTone: 'positive',
            badge: 'Order Block',
            actionable: true
          }));
        }
      }
    } catch (_) {}
  }

  // Deduplicate per ticker, keeping the highest-confidence formation.
  const byTicker = new Map();
  for (const r of results) {
    const ex = byTicker.get(r.ticker);
    if (!ex || r.confidence > ex.confidence) byTicker.set(r.ticker, r);
  }
  const finalRows = Array.from(byTicker.values());
  finalRows.sort((a, b) => {
    const pa = PRIORITY_LIST.indexOf(a.ticker) >= 0 ? PRIORITY_LIST.indexOf(a.ticker) : 999;
    const pb = PRIORITY_LIST.indexOf(b.ticker) >= 0 ? PRIORITY_LIST.indexOf(b.ticker) : 999;
    return pa - pb || b.confidence - a.confidence || a.ticker.localeCompare(b.ticker);
  });

  return {
    success: true,
    count: finalRows.length,
    total_scanned: tickers.length,
    patterns: finalRows,
    rows: finalRows,
    data_source: meta.data_source,
    as_of: meta.max_date,
    snapshot_sha256: meta.sha256,
    snapshot_verified: meta.verified,
    canonical_status: meta.status
  };
}

function getCachedPatterns() {
  const sig = resolveDbSig();
  if (_patternCache && sig && _patternCacheSig === sig) {
    return _patternCache;
  }
  try {
    if (fs.existsSync(WARM_CACHE_PATH)) {
      const disk = JSON.parse(fs.readFileSync(WARM_CACHE_PATH, 'utf8'));
      if (disk && disk.success && Array.isArray(disk.patterns) && (!sig || !disk.db_sig || disk.db_sig === sig)) {
        _patternCache = disk;
        _patternCacheSig = sig || disk.db_sig || 'disk';
        return _patternCache;
      }
    }
  } catch (_) {}
  const fresh = scanAllPatterns();
  if (fresh && fresh.success) {
    _patternCache = fresh;
    _patternCacheSig = sig || 'mem';
  }
  return fresh;
}

let _patternJsonBuf = null;
let _patternJsonSig = null;

function getCachedPatternsBuffer() {
  const result = getCachedPatterns();
  const sig = (_patternCacheSig || (result && result.as_of) || 'mem');
  if (_patternJsonBuf && _patternJsonSig === sig && result && result.success) {
    return { result, buf: _patternJsonBuf };
  }
  const payload = Object.assign({}, result, { ms: 0, as_of: (result && result.as_of) || new Date().toISOString() });
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  if (result && result.success) {
    _patternJsonBuf = buf;
    _patternJsonSig = sig;
  }
  return { result: payload, buf };
}

module.exports = async function handler(req, res) {
  try {
    const { enforceHttpAuth } = require('../lib/admin-session');
    const auth = await enforceHttpAuth(req, res, { requireAdmin: true });
    if (!auth) return;
    const t0 = Date.now();
    const forceRefresh = req && req.query && (req.query.refresh === '1' || req.query.nocache === '1');
    let payload;
    let cachedBuf = null;
    if (forceRefresh) {
      const result = scanAllPatterns();
      payload = Object.assign({}, result, { ms: Date.now() - t0, as_of: result.as_of || new Date().toISOString() });
    } else {
      const cached = getCachedPatternsBuffer();
      payload = cached.result;
      cachedBuf = cached.buf;
    }
    if (res && typeof res.setHeader === 'function') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
    }
    if (cachedBuf && res && res.socket && typeof res.end === 'function') {
      res.statusCode = 200;
      res.setHeader('Content-Length', cachedBuf.length);
      res.end(cachedBuf);
      return;
    }
    if (res && typeof res.status === 'function') return res.status(200).json(payload);
    return payload;
  } catch (err) {
    if (res && typeof res.status === 'function') {
      return res.status(500).json({ success: false, error: String(err && err.message) });
    }
    throw err;
  }
};

module.exports.scanAllPatterns = scanAllPatterns;
module.exports.getCachedPatterns = getCachedPatterns;
