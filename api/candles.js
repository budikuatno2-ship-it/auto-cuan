/**
 * Auto-Cuan Candles API — Yahoo Finance OHLCV for chart rendering
 * Returns 1-year daily candles + compact latest metrics.
 * In-memory cache with 5-minute TTL.
 */

var cache = {};
var CACHE_TTL = 5 * 60 * 1000;
var MAX_CACHE_ENTRIES = 500;

function setBoundedCache(key, data) {
  var keys = Object.keys(cache);
  if (keys.length >= MAX_CACHE_ENTRIES) {
    var now = Date.now();
    var oldestKey = keys[0];
    var oldestTime = Infinity;
    var evicted = false;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var entry = cache[k];
      if (entry && (now - entry.timestamp > CACHE_TTL)) {
        delete cache[k];
        evicted = true;
      } else if (entry && entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestKey = k;
      }
    }
    if (!evicted && cache[oldestKey]) {
      delete cache[oldestKey];
    }
  }
  cache[key] = { data: data, timestamp: Date.now() };
}

var t1Policy = require('../lib/chart-t1-policy');
var patternDetector = require('../lib/pattern-abcd').detectAbcdPattern;
var classicPatternDetector = require('../lib/classic-chart-patterns').detectClassicChartPatterns;
var adminSession = require('../lib/admin-session');
var { createRateLimiter, clientAddress } = require('../lib/request-rate-limit');
// S1: perisai terpusat (anti-bot + validasi ticker ketat + header).
var shield = null;
try { shield = require('../lib/security-shield'); } catch (_) { shield = null; }
var c10FileCache = null;
try { c10FileCache = require('../lib/c10-json-file-cache'); } catch (_) { c10FileCache = null; }
var clock = { now: function() { return new Date(); } };
var { isValidIhsgCandle } = require('../lib/ihsg-validation');
var localSubsetStore = require('../lib/local-market-subset-store');
var readCandleSeries = localSubsetStore.readCandleSeries;
var readForeignFlowSeries = localSubsetStore.readForeignFlowSeries || function() { return []; };
// TASK J6: test-only seam. Production always uses the canonical reader above;
// isolated tests may inject a stub so mocked upstream transport is exercised.
var candleReader = readCandleSeries;
var { LAST_PROVEN_TRADING_DATE, evaluateDataGovernance } = require('../lib/data-governance-policy');

// Unauthenticated, and each unique ticker triggers a live Yahoo Finance fetch
// beyond the 5-minute cache. Same reasoning as api/quote.js's limiter: bound
// scripted ticker sweeps that would otherwise hammer the upstream provider.
var candlesLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60 });

// BUG-CAN-01: akses Pattern Map/Classic Patterns adalah hak setiap sesi admin
// yang sah, bukan milik satu username yang di-hardcode. Memeriksa nama personal
// mematikan fitur visualisasi pattern untuk seluruh akun admin lain.
function hasPatternMapAccess(req) {
  var auth = adminSession.requireAdminSession(req);
  return auth.ok === true;
}

/**
 * V5 P0-009 — attach the identity a client needs to verify this payload.
 *
 * Every response now states WHICH ticker/category it describes, WHICH trade
 * date the candles belong to and WHEN the source produced them. The browser
 * guard (`public/chart-state-guard.js`) refuses a snapshot whose identity does
 * not match the ticker it is about to render, so this is what makes a late
 * response for a previously selected ticker provably discardable.
 *
 * Fields are ADDED, never removed, so existing consumers are unaffected.
 *
 * @param {object} payload
 * @param {string} ticker
 * @param {object|null} metadata  t1Policy metadata (`actual_data_date`, ...)
 * @param {string} [category]
 * @returns {object}
 */
function withIdentity(payload, ticker, metadata, category) {
  var body = payload && typeof payload === 'object' ? payload : {};
  var meta = metadata && typeof metadata === 'object' ? metadata : {};
  var tradeDate = meta.actual_data_date || null;
  var actualDate = meta.actual_data_date === undefined ? (body.actual_data_date || null) : meta.actual_data_date;
  return Object.assign({}, body, {
    ticker: ticker,
    category: category || 'CHART',
    ...meta,
    trade_date: tradeDate,
    actual_data_date: actualDate,
    as_of: actualDate,
    source_timestamp: new Date().toISOString()
  });
}

function responseForRequest(data, req) {
  if (!data || typeof data !== 'object' || hasPatternMapAccess(req)) return data;
  var publicData = Object.assign({}, data);
  delete publicData.patternMap;
  delete publicData.pattern_map_meta;
  delete publicData.classicPatterns;
  delete publicData.classic_pattern_meta;
  return publicData;
}

async function filterResponseForRequestAsync(data, req) {
  var out = responseForRequest(data, req);
  if (!out || typeof out !== 'object' || !hasPatternMapAccess(req)) return out;
  if (adminSession && typeof adminSession.requireActiveAdminLegacy === 'function') {
    var active = await adminSession.requireActiveAdminLegacy(req);
    if (!active || !active.ok) {
      var stripped = Object.assign({}, out);
      delete stripped.patternMap;
      delete stripped.pattern_map_meta;
      delete stripped.classicPatterns;
      delete stripped.classic_pattern_meta;
      return stripped;
    }
  }
  return out;
}

function c10EtagFor(data) {
  try {
    var str = JSON.stringify(data);
    var h = 0;
    for (var i = 0; i < str.length; i++) { h = ((h << 5) - h + str.charCodeAt(i)) | 0; }
    return 'W/"c' + (str.length) + '-' + (h >>> 0).toString(16) + '"';
  } catch (_) { return null; }
}
function c10Maybe304(req, res, data) {
  try {
    var etag = c10EtagFor(data);
    if (etag && res && typeof res.setHeader === 'function') res.setHeader('ETag', etag);
    var inm = req && req.headers && (req.headers['if-none-match'] || req.headers['If-None-Match']);
    if (inm && etag && String(inm).split(',').map(function (x) { return x.trim(); }).indexOf(etag) >= 0) {
      if (res && typeof res.status === 'function') { res.status(304); res.end(); }
      return true;
    }
  } catch (_) {}
  return false;
}
function setPrivateResponseHeaders(res) {
  if (!res || typeof res.setHeader !== 'function') return;
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vary', 'Cookie');
}

module.exports = async function handler(req, res) {
  setPrivateResponseHeaders(res);
  try { if (shield) shield.applyShieldHeaders(res, { api: true }); } catch (_) {}
  // S1: anti-bot berlapis (sliding-window + deteksi scraper) sebelum limiter lama.
  // Sesi yang sah (cookie ac_sess valid) dikecualikan dari heuristik sapu ticker
  // agar verifikasi live D1 tidak kena 429 saat memuat chart multi-ticker.
  // Limiter lama per-IP tetap berlaku untuk semua pemanggil (termasuk sesi sah)
  // agar satu klien tidak bisa membanjiri upstream Yahoo tanpa batas.
  var sHasSession = false;
  try {
    if (shield) {
      var sIp = shield.clientIpFromReq(req);
      var sUa = (req.headers && (req.headers['user-agent'] || req.headers['User-Agent'])) || '';
      try { sHasSession = adminSession.requireAuthenticatedSession(req).ok === true; } catch (_) { sHasSession = false; }
      var sChk = shield.dataCheck(sIp, { hasSession: sHasSession, userAgent: String(sUa) });
      if (sChk.limited) {
        try { res.setHeader('Retry-After', String(sChk.retryAfterSeconds || 60)); } catch (_) {}
        return res.status(429).json({ error: 'Too many requests. Please slow down.' });
      }
    }
  } catch (_) {}
  if (!sHasSession && !candlesLimiter.check(clientAddress(req))) {
    return res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }
  try {
    var ticker = null;
    var reqRange = null;

    if (req.method === 'GET') {
      ticker = req.query && req.query.ticker;
      reqRange = req.query && req.query.range;
    } else if (req.method === 'POST') {
      var body = req.body || {};
      ticker = body.ticker;
      reqRange = body.range;
    } else {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    if (!ticker) {
      return res.status(400).json({ error: 'Parameter ticker wajib diisi.' });
    }

    // S1: validasi ketat terpusat — tolak traversal/command-injection/XSS dulu
    // (pesan generik, tanpa gema payload), lalu izinkan pola lama + pola S1.
    try {
      // Canonicalize only the supported Yahoo index alias before strict validation.
      if (typeof ticker === 'string' && ticker.trim().toUpperCase() === '^JKSE') ticker = 'IHSG';
      if (shield) {
        var sVal = shield.validateTicker(ticker);
        if (!sVal.ok) {
          return res.status(400).json({ success: false, error: 'Format ticker tidak valid.' });
        }
        // Pola S1 ketat (4 huruf/IHSG) diterima langsung; pola lama (LQ45/IDX30)
        // tetap didukung untuk kompatibilitas benchmark BEI.
        if (sVal.clean === 'IHSG' || /^[A-Z]{4}$/.test(sVal.clean)) {
          ticker = sVal.clean;
        } else {
          ticker = String(ticker).toUpperCase().trim().replace(/\.JK$/i, '');
          if (ticker === 'JKSE' || ticker === 'JCI' || ticker === 'COMPOSITE') ticker = 'IHSG';
          if (!/^[A-Z0-9]{3,6}$/.test(ticker)) {
            return res.status(400).json({ success: false, error: 'Format ticker tidak valid.' });
          }
        }
      } else {
        ticker = String(ticker).toUpperCase().trim().replace(/\.JK$/i, '');
        // Normalize IHSG aliases
        if (ticker === 'JKSE' || ticker === 'JCI' || ticker === 'COMPOSITE') ticker = 'IHSG';
        // BUG-CAN-03: simbol benchmark resmi BEI memuat angka (LQ45, IDX30, ^JKSE),
        // sehingga pola huruf-saja menolak instrumen perbandingan utama bursa.
        if (!/^[A-Z0-9]{3,6}$/.test(ticker)) {
          return res.status(400).json({ success: false, error: 'Format ticker tidak valid.' });
        }
      }
    } catch (_) {
      return res.status(400).json({ success: false, error: 'Format ticker tidak valid.' });
    }
    // S1: catat hit data untuk deteksi sapu ticker bot.
    try {
      if (shield) {
        var sIp2 = shield.clientIpFromReq(req);
        var sUa2 = (req.headers && (req.headers['user-agent'] || req.headers['User-Agent'])) || '';
        shield.dataRecordHit(sIp2, ticker, { userAgent: String(sUa2) });
      }
    } catch (_) {}

    var validRanges = ['1y', '2y', '3y', '5y', 'max'];
    var cleanRange = (typeof reqRange === 'string' && validRanges.indexOf(reqRange.toLowerCase().trim()) >= 0)
      ? reqRange.toLowerCase().trim()
      : '5y';
    var asOf = (req.query && req.query.as_of) || (req.body && req.body.as_of) || null;
    if (asOf && !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return res.status(400).json({ success: false, error: 'Invalid as_of' });
    var localSeries = candleReader(ticker, { asOf: asOf });
    var foreignFlow = [];
    try {
      if (localSeries && localSeries.source === 'sqlite_market_rows' && ticker !== 'IHSG') {
        foreignFlow = readForeignFlowSeries(ticker, { asOf: asOf });
      }
    } catch (_) { foreignFlow = []; }
    var ffSig = foreignFlow.length ? ('_' + foreignFlow.length + '_' + foreignFlow[foreignFlow.length - 1].time) : '_0';
    var localRevision = require('node:crypto').createHash('sha256').update(JSON.stringify(localSeries) + ffSig).digest('hex');
    var cacheKey = ticker + '_' + cleanRange + '_' + (asOf || '') + '_' + ((req.query && req.query.interval) || '1d') + '_' + localRevision;

    var cached = cache[cacheKey];
    var requestJakartaToday = t1Policy.formatJakartaDate(clock.now());
    if (cached && cached.data && cached.data.jakarta_today === requestJakartaToday && (Date.now() - cached.timestamp < CACHE_TTL)) {
      var c10out = await filterResponseForRequestAsync(cached.data, req);
      if (c10Maybe304(req, res, c10out)) return;
      return res.status(200).json(c10out);
    }

    var candles = [];
    var cutoff = null;
    var candleSource = 'Data Historis T-1';

    // Canonical SQLite wins even for short histories. No current-day or future
    // bars are reintroduced when T-1 filtering empties the local series.
    if (localSeries.source) {
      cutoff = t1Policy.retainCompletedCandles(localSeries.candles, clock.now(), {
        allowTodayAfterClose: localSeries.source === 'sqlite_market_rows'
      });
      candles = cutoff.candles;
      candleSource = localSeries.source === 'sqlite_market_rows' ? localSeries.source : 'Data Historis T-1';
    }

    // 2. Fallback to Yahoo Finance if candles not resolved from disk
    if ((!candles || candles.length === 0) && !localSeries.source) {
      if (ticker === 'IHSG') {
        candleSource = 'fallback';
      }
      var symbol;
      if (ticker === 'IHSG') {
        symbol = '%5EJKSE'; // ^JKSE (URL-encoded)
      } else {
        symbol = ticker + '.JK';
      }
      var url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + symbol + '?range=' + cleanRange + '&interval=1d';

      var controller = new AbortController();
      var timeout = setTimeout(function() { controller.abort(); }, 10000);

      var response;
      try {
        response = await fetch(url, {
          method: 'GET',
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: controller.signal
        });
      } catch (fetchErr) {
        clearTimeout(timeout);
        // CANONICAL CONTRACT (V6 W1 / R1): a THROWN upstream transport error is a
        // 502 with an explicit error code — distinct from "data genuinely absent"
        // (200 + data_status:unavailable below). The two conditions must never be
        // conflated: a transport failure is an infrastructure fault, an absent bar
        // is an honest empty answer.
        return res.status(502).json(withIdentity({ success: false, ticker: ticker, error: 'Gagal mengambil data.', error_code: 'UPSTREAM_TRANSPORT_ERROR', data_status: 'unavailable' }, ticker, null, 'CHART'));
      }
      clearTimeout(timeout);

      if (!response.ok) {
        return res.status(502).json(withIdentity({ success: false, ticker: ticker, error: 'HTTP ' + response.status, error_code: 'UPSTREAM_HTTP_ERROR', data_status: 'unavailable' }, ticker, null, 'CHART'));
      }

      var json;
      try { json = await response.json(); } catch (e) {
        return res.status(502).json(withIdentity({ success: false, ticker: ticker, error: 'Gagal parsing.', error_code: 'UPSTREAM_PARSE_ERROR', data_status: 'unavailable' }, ticker, null, 'CHART'));
      }

      var chartResult = json && json.chart && json.chart.result && json.chart.result[0];
      if (!chartResult || !chartResult.timestamp) {
        // Genuinely absent data: 200 + data_status:unavailable (NOT a 502).
        return res.status(200).json(withIdentity({ success: false, ticker: ticker, error: 'Data tidak ditemukan.', data_status: 'unavailable' }, ticker, t1Policy.buildMetadata(null, clock.now()), 'CHART'));
      }

      var timestamps = chartResult.timestamp || [];
      var indicators = chartResult.indicators && chartResult.indicators.quote && chartResult.indicators.quote[0];
      if (!indicators) {
        // Genuinely absent data: 200 + data_status:unavailable (NOT a 502).
        return res.status(200).json(withIdentity({ success: false, ticker: ticker, error: 'OHLCV kosong.', data_status: 'unavailable' }, ticker, t1Policy.buildMetadata(null, clock.now()), 'CHART'));
      }

      var opens = indicators.open || [];
      var highs = indicators.high || [];
      var lows = indicators.low || [];
      var closes = indicators.close || [];
      var volumes = indicators.volume || [];

      for (var i = 0; i < timestamps.length; i++) {
        var c = closes[i], o = opens[i], h = highs[i], l = lows[i], v = volumes[i];
        // Skip candles that are incomplete, null, or have zero/negative price (e.g. unfinalized day close)
        if (c == null || o == null || h == null || l == null) continue;
        var timestampSeconds = t1Policy.normalizeUnixTimestampSeconds(timestamps[i]);
        var candleDate = timestampSeconds == null ? null : t1Policy.formatJakartaDate(new Date(timestampSeconds * 1000));
        // BUG-CAN-02: setiap field OHLC harus finite; nilai nol/negatif dan high < low
        // ditolak agar tidak ada candle rusak yang masuk ke indikator.
        var oNum = Number(o), hNum = Number(h), lNum = Number(l), cNum = Number(c);
        if (candleDate &&
            Number.isFinite(oNum) && oNum > 0 &&
            Number.isFinite(hNum) && hNum > 0 &&
            Number.isFinite(lNum) && lNum >= 0 &&
            Number.isFinite(cNum) && cNum > 0 &&
            hNum >= lNum) {
          var pO = oNum;
          var pH = hNum;
          var pL = lNum;
          var pC = cNum;
          if (ticker === 'IHSG' && !isValidIhsgCandle({ date: candleDate, close: pC })) {
            continue;
          }
          candles.push({
            time: candleDate,
            open: pO,
            high: pH,
            low: pL,
            close: pC,
            volume: v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null
          });
        }
      }

      if (asOf) candles = candles.filter(function(c) { return c.time <= asOf; });
      cutoff = t1Policy.retainCompletedCandles(candles, clock.now());
      candles = cutoff.candles;
    }

    if (candles.length === 0) {
      return res.status(200).json(withIdentity({
        success: false,
        ticker: ticker,
        data_status: 'unavailable',
        error: 'Tidak ada candle harian selesai sebelum tanggal Jakarta hari ini.'
      }, ticker, cutoff && cutoff.metadata, 'CHART'));
    }

    // IHSG volume scale normalization (flat-file shares ~35B vs Yahoo lots ~280M)
    if (ticker === 'IHSG' && candles.length > 0) {
      var hasLargeVol = candles.some(function(c) { return c.volume != null && Number(c.volume) >= 5e9; });
      if (hasLargeVol) {
        candles = candles.map(function(c) {
          if (c.volume != null && Number(c.volume) > 0 && Number(c.volume) < 2e9) {
            return Object.assign({}, c, { volume: Math.round(Number(c.volume) * 100) });
          }
          return c;
        });
      }
    }

    // Calculate latest metrics
    var closePrices = candles.map(function(c) { return c.close; });
    var volumeArr = candles.map(function(c) { return c.volume; });
    var latest = candles[candles.length - 1];

    var result = Object.assign(withIdentity({
      success: true,
      ticker: ticker,
      source: candleSource,
      totalCandles: candles.length,
      latest: {
        date: latest.time,
        last: latest.close,
        open: latest.open,
        high: latest.high,
        low: latest.low,
        volume: latest.volume,
        ...(latest.provenance ? { provenance: latest.provenance } : {})
      },
      metrics: {
        ma20: calcMA(closePrices, 20),
        ma50: calcMA(closePrices, 50),
        ma100: calcMA(closePrices, 100),
        ma200: calcMA(closePrices, 200),
        rsi14: calcRSI(closePrices, 14),
        volumeAvg20: calcMA(volumeArr, 20) != null ? Math.round(calcMA(volumeArr, 20)) : null,
        volumeVsAvg20: calcVolumeRatio(volumeArr, latest.volume, 20)
      },
      candles: candles,
      foreignFlow: foreignFlow,
      data_governance: evaluateDataGovernance(cutoff && cutoff.metadata && cutoff.metadata.actual_data_date, clock.now())
    }, ticker, cutoff && cutoff.metadata, 'CHART'), cutoff.metadata);

    // Geometry consumes only the finalized candle array above. Its failure is
    // isolated so Technical Chart retains the normal successful response.
    try {
      var patternResult = patternDetector(candles, { ticker: ticker, dataDate: cutoff.metadata.actual_data_date });
      result.patternMap = patternResult.candidate || null;
      result.pattern_map_meta = {
        engine: 'abcd-t1-v1', status: patternResult.candidate ? 'found' : 'none',
        reason: String(patternResult.reason || 'no_pattern').slice(0, 64)
      };
    } catch (detectorError) {
      result.patternMap = null;
      result.pattern_map_meta = { engine: 'abcd-t1-v1', status: 'none', reason: 'detector_error' };
    }

    // Classic formations are separate from ABCD geometry. They provide
    // context/ranking only and deliberately do not fabricate Pattern Map lines.
    try {
      var classicResult = classicPatternDetector(candles.slice(-90), { ticker: ticker, dataDate: cutoff.metadata.actual_data_date });
      result.classicPatterns = classicResult.patterns || [];
      result.classic_pattern_meta = {
        engine: classicResult.rule_version || 'classic-chart-patterns-v1',
        status: result.classicPatterns.length ? 'found' : 'none',
        count: result.classicPatterns.length,
        score_adjustment: classicResult.score_adjustment || 0,
        diagnostics: classicResult.diagnostics || []
      };
    } catch (classicError) {
      result.classicPatterns = [];
      result.classic_pattern_meta = { engine:'classic-chart-patterns-v1', status:'none', count:0, score_adjustment:0, diagnostics:['detector_error'] };
    }

    // Cache the complete deterministic result once, then apply the signed-session
    // response policy per request. This prevents a guest/non-admin cache hit from
    // receiving Pattern geometry while keeping Technical Chart caching unchanged.
    setBoundedCache(cacheKey, result);
    var outPayload = await filterResponseForRequestAsync(result, req);
    return res.status(200).json(outPayload);

  } catch (err) {
    console.error('candles error:', err);
    return res.status(500).json({ success: false, ticker: 'unknown', error: 'Kesalahan internal.' });
  }
};

module.exports.__test = {
  clock: clock,
  clearCache: function() { cache = {}; },
  setCandleReader: function(reader) { candleReader = typeof reader === 'function' ? reader : readCandleSeries; },
  setPatternDetector: function(detector) { patternDetector = detector; },
  resetPatternDetector: function() { patternDetector = require('../lib/pattern-abcd').detectAbcdPattern; },
  setClassicPatternDetector: function(detector) { classicPatternDetector = detector; },
  resetClassicPatternDetector: function() { classicPatternDetector = require('../lib/classic-chart-patterns').detectClassicChartPatterns; },
  hasPatternMapAccess: hasPatternMapAccess,
  responseForRequest: responseForRequest,
  // V5 P0-009: exposed so a unit test can prove every response carries the
  // identity (ticker / category / trade_date / source_timestamp) a client needs
  // to reject a late response for a previously selected ticker.
  withIdentity: withIdentity,
  calcMA: calcMA,
  calcRSI: calcRSI,
  calcVolumeRatio: calcVolumeRatio,
  LAST_PROVEN_TRADING_DATE: LAST_PROVEN_TRADING_DATE,
  evaluateDataGovernance: evaluateDataGovernance
};

function calcMA(prices, period) {
  if (!prices || prices.length < period || !period || period <= 0) return null;
  var slice = prices.slice(prices.length - period);
  var sum = 0;
  for (var i = 0; i < slice.length; i++) {
    var raw = slice[i];
    if (raw == null || raw === '') return null;
    var p = Number(raw);
    if (!Number.isFinite(p)) return null;
    sum += p;
  }
  var ma = sum / period;
  return Number.isFinite(ma) ? Math.round(ma * 100) / 100 : null;
}

// FIX-19: Wilder's Smoothing (RMA) — exact TradingView / `lib/daily-rsi` parity.
// The previous SMA-over-window version drifted 3-5 points from the canonical
// reference used by the daily market-context layer.
function calcRSI(closes, period) {
  var p = Number(period);
  if (!Array.isArray(closes) || !Number.isFinite(p) || p <= 0) return null;
  if (closes.length < p + 1) return null;

  var values = new Array(closes.length);
  for (var i = 0; i < closes.length; i++) {
    var raw = closes[i];
    if (raw == null || raw === '') return null;
    var num = Number(raw);
    if (!Number.isFinite(num)) return null;
    values[i] = num;
  }

  var gains = [];
  var losses = [];
  for (var j = 1; j < values.length; j++) {
    var delta = values[j] - values[j - 1];
    gains.push(Math.max(delta, 0));
    losses.push(Math.max(-delta, 0));
  }

  var avgGain = 0;
  var avgLoss = 0;
  for (var k = 0; k < p; k++) {
    avgGain += gains[k];
    avgLoss += losses[k];
  }
  avgGain /= p;
  avgLoss /= p;

  for (var m = p; m < gains.length; m++) {
    avgGain = (avgGain * (p - 1) + gains[m]) / p;
    avgLoss = (avgLoss * (p - 1) + losses[m]) / p;
  }

  if (!Number.isFinite(avgGain) || !Number.isFinite(avgLoss)) return null;
  if (avgGain === 0 && avgLoss === 0) return 50;
  if (avgLoss === 0) return 100;
  if (avgGain === 0) return 0;
  var rs = avgGain / avgLoss;
  if (!Number.isFinite(rs)) return 100;
  var rsi = 100 - (100 / (1 + rs));
  return Number.isFinite(rsi) ? Math.round(rsi * 100) / 100 : null;
}

// Volume ratio vs the trailing `period`-bar average. The averaging window is
// defined by test/chart-t1-candles.test.js (the SSOT for this endpoint): the
// reported volumeAvg20 includes the latest bar, and volumeVsAvg20 is that same
// latest volume divided by it. Unknown or unavailable inputs remain null.
function calcVolumeRatio(volumeArr, latestVol, period) {
  if (!Array.isArray(volumeArr) || !Number.isInteger(period) || period <= 0 || volumeArr.length < period) return null;
  if (latestVol == null || latestVol === '' || volumeArr.slice(-period).some(function(v) { return v == null || v === ''; })) return null;
  var avg = calcMA(volumeArr, period);
  if (avg == null || avg <= 0 || !Number.isFinite(avg)) return null;
  var vol = Number(latestVol);
  if (!Number.isFinite(vol) || vol < 0) return null;
  var ratio = vol / avg;
  return Number.isFinite(ratio) ? Math.round(ratio * 100) / 100 : null;
}
