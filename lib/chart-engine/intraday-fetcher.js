'use strict';

/**
 * Intraday Chart Data Adapter (5m / 15m / 30m / 1H) via Yahoo Chart v8.
 * Enforces IDX WIB session boundaries, preserves null volume faithfully,
 * marks bar finality, and fails closed with PROVIDER_UNAVAILABLE instead of
 * fabricating synthetic intraday candles. Zero Stock Arjum quota spend.
 */

const fs = require('node:fs');
const path = require('node:path');

const INTRADAY_SPEC = {
  '5m': { yahooInterval: '5m', yahooRange: '7d', stepSec: 300, minCandles: 10 },
  '15m': { yahooInterval: '15m', yahooRange: '14d', stepSec: 900, minCandles: 10 },
  '30m': { yahooInterval: '30m', yahooRange: '30d', stepSec: 1800, minCandles: 8 },
  '1H': { yahooInterval: '60m', yahooRange: '60d', stepSec: 3600, minCandles: 8 }
};

const INTRADAY_CACHE_TTL_MS = 5 * 60 * 1000;
const memoryCache = new Map();

function normalizeIntradayTf(rawTf) {
  const s = String(rawTf || '').trim();
  if (s === '1h' || s === '1H' || s === '60m') return '1H';
  if (s === '30m') return '30m';
  if (s === '15m') return '15m';
  if (s === '5m') return '5m';
  return null;
}

function getWibParts(epochSec) {
  const wib = new Date((Number(epochSec) + 7 * 3600) * 1000);
  const year = wib.getUTCFullYear();
  const month = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const day = String(wib.getUTCDate()).padStart(2, '0');
  const hour = wib.getUTCHours();
  const minute = wib.getUTCMinutes();
  const dow = wib.getUTCDay();
  return {
    dateStr: `${year}-${month}-${day}`,
    hhmm: hour * 100 + minute,
    dow,
    isFriday: dow === 5,
    isWeekend: dow === 0 || dow === 6
  };
}

function classifyIdxSession(epochSec) {
  const p = getWibParts(epochSec);
  if (p.isWeekend) return { allowed: false, code: 'WEEKEND' };
  if (p.hhmm >= 845 && p.hhmm < 900) return { allowed: true, code: 'PRE_OPEN', wibDate: p.dateStr };
  if (p.isFriday) {
    if (p.hhmm >= 900 && p.hhmm <= 1130) return { allowed: true, code: 'SESI_1', wibDate: p.dateStr };
    if (p.hhmm > 1130 && p.hhmm < 1400) return { allowed: false, code: 'LUNCH_BREAK', wibDate: p.dateStr };
    if (p.hhmm >= 1400 && p.hhmm <= 1549) return { allowed: true, code: 'SESI_2', wibDate: p.dateStr };
  } else {
    if (p.hhmm >= 900 && p.hhmm <= 1200) return { allowed: true, code: 'SESI_1', wibDate: p.dateStr };
    if (p.hhmm > 1200 && p.hhmm < 1330) return { allowed: false, code: 'LUNCH_BREAK', wibDate: p.dateStr };
    if (p.hhmm >= 1330 && p.hhmm <= 1549) return { allowed: true, code: 'SESI_2', wibDate: p.dateStr };
  }
  if (p.hhmm >= 1550 && p.hhmm <= 1615) return { allowed: true, code: 'PRE_CLOSE_POST', wibDate: p.dateStr };
  return { allowed: false, code: 'OUTSIDE_IDX_HOURS', wibDate: p.dateStr };
}

function getCacheFile(cacheDir, ticker, tf) {
  if (!cacheDir) return null;
  const safeTk = String(ticker || '').toUpperCase().replace(/[^A-Z0-9^]/g, '');
  return path.join(cacheDir, `${safeTk}_${tf}.json`);
}

function normalizeYahooIntradayPayload(ticker, tf, data, nowMs = Date.now()) {
  const spec = INTRADAY_SPEC[tf];
  const res = data && data.chart && data.chart.result && data.chart.result[0];
  const meta = res && res.meta;
  const quote = res && res.indicators && res.indicators.quote && res.indicators.quote[0];
  const timestamps = Array.isArray(res && res.timestamp) ? res.timestamp : [];
  if (!res || !quote || !timestamps.length) return { candles: [], rejectedBoundaryCount: 0, meta: meta || null };

  const rawPeriod = Number(meta && meta.currentTradingPeriod && meta.currentTradingPeriod.regular && meta.currentTradingPeriod.regular.end);
  const marketState = String((meta && meta.marketState) || '').toUpperCase();
  const isClosedNow = marketState === 'CLOSED' || marketState === 'POSTPOST';
  const todayWib = getWibParts(Math.floor(nowMs / 1000)).dateStr;
  const candles = [];
  const seen = new Set();
  let rejectedBoundaryCount = 0;
  let nullVolumeCount = 0;

  for (let i = 0; i < timestamps.length; i++) {
    const t = Number(timestamps[i]);
    const o = quote.open && quote.open[i];
    const h = quote.high && quote.high[i];
    const l = quote.low && quote.low[i];
    const c = quote.close && quote.close[i];
    if (!Number.isFinite(t) || o == null || h == null || l == null || c == null) continue;
    if (!Number.isFinite(Number(o)) || !Number.isFinite(Number(h)) || !Number.isFinite(Number(l)) || !Number.isFinite(Number(c))) continue;

    const sess = classifyIdxSession(t);
    if (!sess.allowed) {
      rejectedBoundaryCount += 1;
      continue;
    }
    if (seen.has(t)) continue;
    seen.add(t);

    const rawVol = quote.volume ? quote.volume[i] : null;
    const vol = (rawVol !== null && rawVol !== undefined && Number.isFinite(Number(rawVol))) ? Number(rawVol) : null;
    if (vol === null) nullVolumeCount += 1;

    const barCloseSec = t + spec.stepSec;
    const isFinal = sess.wibDate < todayWib || isClosedNow || (barCloseSec <= Math.floor(nowMs / 1000)) || (Number.isFinite(rawPeriod) && t < rawPeriod && sess.wibDate !== todayWib);
    candles.push({
      time: t,
      wibDate: sess.wibDate,
      sessionTag: sess.code,
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
      volume: vol,
      isFinal: Boolean(isFinal)
    });
  }

  candles.sort((a, b) => a.time - b.time);
  return { candles, rejectedBoundaryCount, nullVolumeCount, meta: meta || null };
}

async function fetchIntradayCandles(ticker, rawTf, opts = {}) {
  const tf = normalizeIntradayTf(rawTf);
  const spec = tf ? INTRADAY_SPEC[tf] : null;
  const cleanTk = String(ticker || '').trim().toUpperCase().replace(/[^A-Z0-9^]/g, '');
  if (!spec || !cleanTk) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_TIMEFRAME',
      availabilityStatus: 'INVALID_TIMEFRAME',
      message: `Timeframe intraday tidak valid: ${rawTf}.`
    };
  }

  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const symbol = (cleanTk === 'IHSG' || cleanTk === '^JKSE') ? '^JKSE' : `${cleanTk}.JK`;
  const memKey = `${cleanTk}|${tf}`;
  const useCache = typeof opts.fetchFn !== 'function' && opts.bypassCache !== true;
  const allowDiskArchive = opts.bypassCache !== true && (typeof opts.fetchFn !== 'function' ? opts.allowArchiveCache !== false : opts.allowArchiveCache === true);

  let staleArchiveFallback = null;
  if (useCache) {
    const hit = memoryCache.get(memKey);
    if (hit && (nowMs - hit.fetchedAt) < INTRADAY_CACHE_TTL_MS) {
      return Object.assign({}, hit.payload, { cacheHit: 'memory' });
    }
  }
  if (useCache || allowDiskArchive) {
    const cFile = getCacheFile(opts.cacheDir, cleanTk, tf);
    if (cFile && fs.existsSync(cFile)) {
      try {
        const disk = JSON.parse(fs.readFileSync(cFile, 'utf8'));
        if (disk && Array.isArray(disk.candles) && disk.candles.length >= spec.minCandles) {
          const ageMs = nowMs - Number(disk.fetchedAtMs || 0);
          if (useCache && ageMs >= 0 && ageMs < INTRADAY_CACHE_TTL_MS * 6) {
            return Object.assign({}, disk, { cacheHit: 'disk', isLiveFeed: true });
          }
          if (allowDiskArchive) {
            staleArchiveFallback = Object.assign({}, disk, {
              ok: true,
              availabilityStatus: 'CACHED_HISTORICAL',
              isLiveFeed: false,
              isHistoricalCache: true,
              cacheHit: 'disk_archive'
            });
          }
        }
      } catch (_) {}
    }
  }

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${encodeURIComponent(spec.yahooInterval)}&range=${encodeURIComponent(spec.yahooRange)}&includePrePost=false`;
  const fetchFn = typeof opts.fetchFn === 'function' ? opts.fetchFn : global.fetch;
  if (typeof fetchFn !== 'function') {
    if (staleArchiveFallback) return staleArchiveFallback;
    return {
      ok: false,
      status: 503,
      error: 'PROVIDER_UNAVAILABLE',
      availabilityStatus: 'PROVIDER_UNAVAILABLE',
      ticker: cleanTk,
      tf,
      message: `Feed intraday ${tf} tidak tersedia (fetch transport tidak aktif). Tidak membuat bar sintetis.`
    };
  }

  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = Math.max(1000, Math.min(15000, Number(opts.timeoutMs) || 6000));
  const timer = ac ? setTimeout(() => ac.abort(), timeoutMs) : null;

  try {
    const resp = await fetchFn(url, {
      method: 'GET',
      signal: ac ? ac.signal : undefined,
      headers: { 'User-Agent': 'AutoCuan-Intraday/1.0' }
    });
    if (!resp || !resp.ok) {
      if (staleArchiveFallback) return staleArchiveFallback;
      return {
        ok: false,
        status: 503,
        error: 'PROVIDER_UNAVAILABLE',
        availabilityStatus: 'PROVIDER_UNAVAILABLE',
        ticker: cleanTk,
        tf,
        message: `Feed intraday ${tf} dari Yahoo Finance tidak merespons (HTTP ${resp ? resp.status : 'ERR'}). Tidak membuat bar sintetis.`
      };
    }

    const json = await resp.json();
    const norm = normalizeYahooIntradayPayload(cleanTk, tf, json, nowMs);
    if (!norm.candles.length) {
      if (staleArchiveFallback) return staleArchiveFallback;
      return {
        ok: false,
        status: 503,
        error: 'PROVIDER_UNAVAILABLE',
        availabilityStatus: 'PROVIDER_UNAVAILABLE',
        ticker: cleanTk,
        tf,
        message: `Feed intraday ${tf} tidak mengembalikan bar sesi BEI yang valid.`
      };
    }

    const last = norm.candles[norm.candles.length - 1];
    const payload = {
      ok: true,
      ticker: cleanTk,
      symbol,
      tf,
      timeframe: tf,
      provider: 'yahoo_chart_v8_intraday',
      availabilityStatus: 'AVAILABLE',
      candleCount: norm.candles.length,
      minTime: norm.candles[0].time,
      maxTime: last.time,
      maxDate: last.wibDate,
      lastBarFinal: last.isFinal,
      nullVolumeCount: norm.nullVolumeCount,
      rejectedBoundaryCount: norm.rejectedBoundaryCount,
      fetchedAtMs: nowMs,
      fetchedAtIso: new Date(nowMs).toISOString(),
      cacheHit: 'live',
      licensingDisclosure: 'RELEASE_DEPENDENCY: Data intraday menggunakan Yahoo Finance Chart v8 unauthenticated feed; hak distribusi komersial harus diverifikasi sebelum rilis publik berbayar. Intraday Backtesting tetap ditunda ke V8.',
      candles: norm.candles
    };

    if (useCache) {
      memoryCache.set(memKey, { fetchedAt: nowMs, payload });
      const cFile = getCacheFile(opts.cacheDir, cleanTk, tf);
      if (cFile) {
        try {
          fs.mkdirSync(path.dirname(cFile), { recursive: true });
          fs.writeFileSync(cFile, JSON.stringify(payload), 'utf8');
        } catch (_) {}
      }
    }
    return payload;
  } catch (err) {
    if (staleArchiveFallback) return staleArchiveFallback;
    return {
      ok: false,
      status: 503,
      error: 'PROVIDER_UNAVAILABLE',
      availabilityStatus: 'PROVIDER_UNAVAILABLE',
      ticker: cleanTk,
      tf,
      message: `Feed intraday ${tf} gagal dimuat (${err && err.name === 'AbortError' ? 'timeout' : String(err?.message || err)}). Tidak membuat bar sintetis.`
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

module.exports = {
  INTRADAY_SPEC,
  normalizeIntradayTf,
  classifyIdxSession,
  normalizeYahooIntradayPayload,
  fetchIntradayCandles
};
