/* Auto Cuan Audited Indicators Engine v2 (CB-03 & CB-04 Complete Formulas + Configurable Parameters).
 * Preserves exact existing Auto Cuan formulas, honest proxies, null volume handling, and zero lookahead. */
(function (root, factory) {
  'use strict';
  const api = factory(typeof require === 'function' ? require('./timeframe-utils.js') : (root && root.ACTimeframeUtils));
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACIndicatorsEngine = api;
})(typeof window !== 'undefined' ? window : globalThis, function (tfu) {
  'use strict';

  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }

  const INDICATOR_CATALOG = [
    // Level & Area
    { id: 'sr_levels', group: 'Level & Area', name: 'Support & Resistance (S/R)', desc: 'Level swing pivot kausal terkonfirmasi', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { k: 3, maxLevels: 2, color: '#0E6650' } },
    { id: 'trading_plan', group: 'Level & Area', name: 'Visual Trading Plan Resmi', desc: 'Zona Entry, SL, TP1, TP2 resmi dari Screener', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: false, defaultParams: {} },
    // Tren & EMA
    { id: 'ema9', group: 'Tren & EMA', name: 'EMA 9', desc: 'Exponential Moving Average cepat', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 9, color: '#0284C7' } },
    { id: 'ema21', group: 'Tren & EMA', name: 'EMA 21', desc: 'Exponential Moving Average menengah', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 21, color: '#DB2777' } },
    { id: 'ema20', group: 'Tren & EMA', name: 'EMA 20', desc: 'Exponential Moving Average 20 bar', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, color: '#0891B2' } },
    { id: 'ema50', group: 'Tren & EMA', name: 'EMA 50', desc: 'Exponential Moving Average 50 bar', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 50, color: '#EA580C' } },
    { id: 'ma20', group: 'Tren & EMA', name: 'SMA 20', desc: 'Simple Moving Average 20 bar', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, color: '#059669' } },
    { id: 'ma50', group: 'Tren & EMA', name: 'SMA 50', desc: 'Simple Moving Average 50 bar', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 50, color: '#B45309' } },
    { id: 'ma100', group: 'Tren & EMA', name: 'SMA 100', desc: 'Simple Moving Average 100 bar', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 100, color: '#2563EB' } },
    { id: 'ma200', group: 'Tren & EMA', name: 'SMA 200', desc: 'Simple Moving Average 200 bar', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 200, color: '#7C3AED' } },
    { id: 'bollinger', group: 'Tren & EMA', name: 'Bollinger Bands', desc: 'Pita volatilitas Upper/Mid/Lower (SMA + k*SD)', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, mult: 2, color: '#4F46E5' } },
    { id: 'supertrend', group: 'Tren & EMA', name: 'Supertrend', desc: 'Garis tren adaptif berbasis Wilder ATR', pane: 'main', parityClass: 'PROPOSED', isNew: true, configurable: true, defaultParams: { period: 10, mult: 3, color: '#0D9488' } },
    // Volume & Profil
    { id: 'volume_bars', group: 'Volume', name: 'Bar Volume + SMA 20', desc: 'Histogram volume & garis rata-rata SMA (volume null dipertahankan)', pane: 'volume', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, color: '#64748B' } },
    { id: 'vol_avg20', group: 'Volume', name: 'Volume Rata-rata (Garis)', desc: 'Rata-rata bergerak volume periode N', pane: 'volume', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, color: '#475569' } },
    { id: 'vol_profile', group: 'Volume', name: 'Visible-Range Volume Profile (VPVR)', desc: 'Typical-price binning pada rentang bar tampak: POC, VAH & VAL 70% (aproksimasi OHLCV)', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { rows: 24, valueAreaPct: 70, color: '#D97706' } },
    // Osilator & Volatilitas
    { id: 'rsi14', group: 'Osilator', name: 'Wilder RSI', desc: 'Wilder RMA RSI (flat price = 50 sesuai chart-workstation.js)', pane: 'rsi14', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 14, ob: 70, os: 30, color: '#EA580C' } },
    { id: 'macd', group: 'Osilator', name: 'MACD (Line + Signal + Hist)', desc: 'EMA cepat - EMA lambat, garis Signal EMA, dan histogram selisih', pane: 'macd', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { fast: 12, slow: 26, signal: 9, color: '#0284C7' } },
    { id: 'obv', group: 'Osilator', name: 'OBV (On-Balance Volume)', desc: 'Akumulasi volume bertanda arah close', pane: 'obv', parityClass: 'EXISTING_PARITY', configurable: false, defaultParams: { color: '#0D9488' } },
    { id: 'stochastic', group: 'Osilator', name: 'Stochastic (%K / %D)', desc: 'Osilator posisi penutupan terhadap rentang High-Low', pane: 'stochastic', parityClass: 'PROPOSED', isNew: true, configurable: true, defaultParams: { period: 14, kSmooth: 3, dSmooth: 3, color: '#7C3AED' } },
    { id: 'stoch_rsi', group: 'Osilator', name: 'Stochastic RSI (%K / %D)', desc: 'Stochastic atas seri Wilder RSI', pane: 'stoch_rsi', parityClass: 'PROPOSED', isNew: true, configurable: true, defaultParams: { period: 14, stochPeriod: 14, kSmooth: 3, dSmooth: 3, color: '#DB2777' } },
    { id: 'atr14', group: 'Intraday & Volatilitas', name: 'Wilder ATR', desc: 'Average True Range Wilder untuk volatilitas dan risiko', pane: 'atr14', parityClass: 'PROPOSED', isNew: true, configurable: true, defaultParams: { period: 14, color: '#7C3AED' } },
    { id: 'adx14', group: 'Intraday & Volatilitas', name: 'ADX (+DI / -DI)', desc: 'Kekuatan tren ADX beserta komponen +DI dan -DI', pane: 'adx14', parityClass: 'PROPOSED', isNew: true, configurable: true, defaultParams: { period: 14, color: '#0284C7' } },
    { id: 'vwap_intraday', group: 'Intraday & Volatilitas', name: 'Session VWAP (Intraday < 1D)', desc: 'Akumulasi sesi reset harian 09:00 WIB (< 1D saja)', pane: 'main', parityClass: 'PROPOSED', isNew: true, configurable: false, defaultParams: { color: '#D97706' } },
    { id: 'rvol_rolling', group: 'Intraday & Volatilitas', name: 'RVOL Rolling (Exclude Bar Ini)', desc: 'Volume bar dibanding rata-rata N bar sebelumnya', pane: 'rvol', parityClass: 'PROPOSED', isNew: true, configurable: true, defaultParams: { period: 20, color: '#059669' } },
    { id: 'rvol_tod', group: 'Intraday & Volatilitas', name: 'RVOL Time-of-Day Slot WIB', desc: 'Volume terhadap rata-rata jam WIB yang sama (>=10 hari valid)', pane: 'rvol_tod', parityClass: 'PROPOSED', isNew: true, configurable: true, defaultParams: { minDays: 10, targetDays: 20, color: '#0D9488' } },
    // Bandar Metrics (Parity Exact Formulas + Honest Data Guards)
    { id: 'bandar_lpm', group: 'Bandar Metrics', name: 'LPM · Tekanan Candle (Exact Auto Cuan)', desc: 'Proyeksi ruang harga cumLiq OHLCV dari chart-workstation.js (bukan transaksi broker real-time)', pane: 'main', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, color: '#10B981' } },
    { id: 'bandar_cmf', group: 'Bandar Metrics', name: 'Smart Money Flow (CMF)', desc: 'Chaikin Money Flow berbobot volume', pane: 'bandar_cmf', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, color: '#EA580C' } },
    { id: 'bandar_intensity', group: 'Bandar Metrics', name: 'Histogram Intensitas Bandar', desc: 'Rasio volume berbobot dominasi body candle (chart-workstation.js)', pane: 'bandar_intensity', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, color: '#7C3AED' } },
    { id: 'bandar_rotation', group: 'Bandar Metrics', name: 'Histogram Rotasi Volume', desc: 'Rasio omzet terhadap median historis periode N (chart-workstation.js)', pane: 'bandar_rotation', parityClass: 'EXISTING_PARITY', configurable: true, defaultParams: { period: 20, color: '#059669' } },
    { id: 'bandar_foreign', group: 'Bandar Metrics', name: 'Kumulatif Aliran Asing (Actual Series)', desc: 'Hanya aktif bila seri has_data Foreign Flow aktual tersedia', pane: 'bandar_foreign', parityClass: 'EXISTING_PARITY', configurable: false, defaultParams: { color: '#2563EB' } },
    { id: 'bandar_avg_price', group: 'Bandar Metrics', name: 'Proxy VWAP Bergulir (Bukan Rata-rata Broker)', desc: 'Estimasi VWAP OHLCV N bar (bukan harga rata-rata broker KSEI/BEI aktual)', pane: 'main', parityClass: 'PROPOSED', configurable: true, defaultParams: { period: 20, color: '#B45309' } },
    { id: 'bandar_par_f', group: 'Bandar Metrics', name: 'Partisipasi & Korelasi Asing (Par F / Corr F)', desc: 'Membutuhkan feed broker summary produksi harian', pane: 'none', parityClass: 'DEFERRED', configurable: false, defaultParams: {} }
  ];

  function sma(values, period) {
    const p = Math.max(1, Math.floor(Number(period) || 20));
    const out = new Array(values.length).fill(null);
    if (!Array.isArray(values) || values.length < p) return out;
    for (let i = p - 1; i < values.length; i++) {
      let sum = 0, valid = true;
      for (let j = i - p + 1; j <= i; j++) {
        if (!isNum(values[j])) { valid = false; break; }
        sum += values[j];
      }
      out[i] = valid ? sum / p : null;
    }
    return out;
  }

  function ema(values, period) {
    const p = Math.max(1, Math.floor(Number(period) || 20));
    const out = new Array(values.length).fill(null);
    if (!Array.isArray(values) || values.length < p) return out;
    let firstIdx = -1;
    for (let i = 0; i <= values.length - p; i++) {
      if (values.slice(i, i + p).every(isNum)) { firstIdx = i + p - 1; break; }
    }
    if (firstIdx < 0) return out;
    let sum = 0;
    for (let j = firstIdx - p + 1; j <= firstIdx; j++) sum += values[j];
    let prev = sum / p;
    out[firstIdx] = prev;
    const mult = 2 / (p + 1);
    for (let i = firstIdx + 1; i < values.length; i++) {
      if (!isNum(values[i])) {
        out[i] = null;
        continue;
      }
      prev = (values[i] - prev) * mult + prev;
      out[i] = prev;
    }
    return out;
  }

  function bollinger(closes, period = 20, mult = 2) {
    const p = Math.max(2, Math.floor(Number(period) || 20));
    const m = Number(mult) || 2;
    const mid = sma(closes, p);
    const upper = new Array(closes.length).fill(null);
    const lower = new Array(closes.length).fill(null);
    for (let i = p - 1; i < closes.length; i++) {
      if (mid[i] == null) continue;
      let sq = 0;
      for (let j = i - p + 1; j <= i; j++) {
        const d = closes[j] - mid[i];
        sq += d * d;
      }
      const sd = Math.sqrt(sq / p);
      upper[i] = mid[i] + m * sd;
      lower[i] = mid[i] - m * sd;
    }
    return { mid, upper, lower };
  }

  // Exact Auto Cuan convention (chart-workstation.js:557): flat closes => avgGain === 0 && avgLoss === 0 => 50 neutral
  function rsi(closes, period = 14) {
    const p = Math.max(1, Math.floor(Number(period) || 14));
    const out = new Array(closes.length).fill(null);
    if (!Array.isArray(closes) || closes.length < p + 1) return out;
    let firstSeedIdx = -1;
    for (let i = p; i < closes.length; i++) {
      let ok = true;
      for (let j = i - p; j <= i; j++) {
        if (!isNum(closes[j])) { ok = false; break; }
      }
      if (ok) { firstSeedIdx = i; break; }
    }
    if (firstSeedIdx < 0) return out;
    let gains = 0, losses = 0;
    for (let i = firstSeedIdx - p + 1; i <= firstSeedIdx; i++) {
      const d = closes[i] - closes[i - 1];
      if (d > 0) gains += d; else if (d < 0) losses += -d;
    }
    let avgG = gains / p;
    let avgL = losses / p;
    const calc = (g, l) => (g === 0 && l === 0) ? 50 : l === 0 ? 100 : g === 0 ? 0 : 100 - 100 / (1 + g / l);
    out[firstSeedIdx] = calc(avgG, avgL);
    let prevValidClose = closes[firstSeedIdx];
    for (let i = firstSeedIdx + 1; i < closes.length; i++) {
      if (!isNum(closes[i])) {
        out[i] = null;
        continue;
      }
      const d = closes[i] - prevValidClose;
      prevValidClose = closes[i];
      avgG = (avgG * (p - 1) + (d > 0 ? d : 0)) / p;
      avgL = (avgL * (p - 1) + (d < 0 ? -d : 0)) / p;
      out[i] = calc(avgG, avgL);
    }
    return out;
  }

  function macd(closes, fast = 12, slow = 26, sig = 9) {
    const fP = Math.max(2, Math.floor(Number(fast) || 12));
    const sP = Math.max(fP + 1, Math.floor(Number(slow) || 26));
    const sgP = Math.max(2, Math.floor(Number(sig) || 9));
    const n = closes.length;
    const macdLine = new Array(n).fill(null);
    const signalLine = new Array(n).fill(null);
    const histogram = new Array(n).fill(null);
    if (n < sP) return { macd: macdLine, signal: signalLine, histogram };
    const eFast = ema(closes, fP);
    const eSlow = ema(closes, sP);
    const diff = [];
    for (let i = sP - 1; i < n; i++) {
      const v = (eFast[i] != null && eSlow[i] != null) ? (eFast[i] - eSlow[i]) : null;
      macdLine[i] = v;
      if (v != null) diff.push({ i, v });
    }
    const sigRaw = ema(diff.map((x) => x.v), sgP);
    for (let j = 0; j < diff.length; j++) {
      const idx = diff[j].i;
      if (sigRaw[j] != null) {
        signalLine[idx] = sigRaw[j];
        histogram[idx] = diff[j].v - sigRaw[j];
      }
    }
    return { macd: macdLine, signal: signalLine, histogram };
  }

  function obv(candles) {
    const out = new Array(candles.length).fill(null);
    if (!candles.length) return out;
    let acc = 0;
    out[0] = 0;
    for (let i = 1; i < candles.length; i++) {
      const v = candles[i].volume;
      if (!isNum(v)) { out[i] = null; continue; }
      if (candles[i].close > candles[i - 1].close) acc += v;
      else if (candles[i].close < candles[i - 1].close) acc -= v;
      out[i] = acc;
    }
    return out;
  }

  function atr(candles, period = 14) {
    const p = Math.max(1, Math.floor(Number(period) || 14));
    const n = candles.length;
    const out = new Array(n).fill(null);
    if (n < p + 1) return out;
    const tr = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      if (!c || !isNum(c.high) || !isNum(c.low) || !isNum(c.close)) continue;
      if (i === 0 || !isNum(candles[i - 1]?.close)) {
        tr[i] = c.high - c.low;
      } else {
        const pc = candles[i - 1].close;
        tr[i] = Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
      }
    }
    let seedIdx = -1;
    for (let i = p; i < n; i++) {
      let ok = true;
      for (let j = i - p + 1; j <= i; j++) {
        if (!isNum(tr[j])) { ok = false; break; }
      }
      if (ok) { seedIdx = i; break; }
    }
    if (seedIdx < 0) return out;
    let prev = 0;
    for (let i = seedIdx - p + 1; i <= seedIdx; i++) prev += tr[i];
    prev /= p;
    out[seedIdx] = prev;
    for (let i = seedIdx + 1; i < n; i++) {
      if (!isNum(tr[i])) {
        out[i] = null;
        continue;
      }
      prev = (prev * (p - 1) + tr[i]) / p;
      out[i] = prev;
    }
    return out;
  }

  function supertrend(candles, period = 10, mult = 3) {
    const p = Math.max(2, Math.floor(Number(period) || 10));
    const m = Number(mult) || 3;
    const atrArr = atr(candles, p);
    const n = candles.length;
    const line = new Array(n).fill(null);
    const trend = new Array(n).fill(null);
    let fUpper = null, fLower = null, dir = 1;
    for (let i = 0; i < n; i++) {
      if (atrArr[i] == null) continue;
      const hl2 = (candles[i].high + candles[i].low) / 2;
      const bUpper = hl2 + m * atrArr[i];
      const bLower = hl2 - m * atrArr[i];
      if (fUpper === null) {
        fUpper = bUpper;
        fLower = bLower;
        dir = candles[i].close >= hl2 ? 1 : -1;
      } else {
        fUpper = (bUpper < fUpper || candles[i - 1].close > fUpper) ? bUpper : fUpper;
        fLower = (bLower > fLower || candles[i - 1].close < fLower) ? bLower : fLower;
        if (dir === 1 && candles[i].close < fLower) dir = -1;
        else if (dir === -1 && candles[i].close > fUpper) dir = 1;
      }
      line[i] = dir === 1 ? fLower : fUpper;
      trend[i] = dir;
    }
    return { line, trend };
  }

  function stochastic(candles, period = 14, kSmooth = 3, dSmooth = 3) {
    const p = Math.max(2, Math.floor(Number(period) || 14));
    const ks = Math.max(1, Math.floor(Number(kSmooth) || 3));
    const ds = Math.max(1, Math.floor(Number(dSmooth) || 3));
    const n = candles.length;
    const rawK = new Array(n).fill(null);
    for (let i = p - 1; i < n; i++) {
      let lo = Infinity, hi = -Infinity;
      for (let j = i - p + 1; j <= i; j++) {
        if (candles[j].low < lo) lo = candles[j].low;
        if (candles[j].high > hi) hi = candles[j].high;
      }
      rawK[i] = hi > lo ? ((candles[i].close - lo) / (hi - lo)) * 100 : 50;
    }
    const k = sma(rawK, ks);
    const d = sma(k, ds);
    return { k, d };
  }

  function adx(candles, period = 14) {
    const p = Math.max(2, Math.floor(Number(period) || 14));
    const n = candles.length;
    const adxOut = new Array(n).fill(null);
    const pdiOut = new Array(n).fill(null);
    const mdiOut = new Array(n).fill(null);
    if (n < p * 2 + 1) return { adx: adxOut, plusDi: pdiOut, minusDi: mdiOut };
    const tr = new Array(n).fill(0), pdm = new Array(n).fill(0), mdm = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
      const upMove = candles[i].high - candles[i - 1].high;
      const dnMove = candles[i - 1].low - candles[i].low;
      pdm[i] = upMove > dnMove && upMove > 0 ? upMove : 0;
      mdm[i] = dnMove > upMove && dnMove > 0 ? dnMove : 0;
      const pc = candles[i - 1].close;
      tr[i] = Math.max(candles[i].high - candles[i].low, Math.abs(candles[i].high - pc), Math.abs(candles[i].low - pc));
    }
    let sTr = 0, sPdm = 0, sMdm = 0;
    for (let i = 1; i <= p; i++) { sTr += tr[i]; sPdm += pdm[i]; sMdm += mdm[i]; }
    const dxArr = [];
    for (let i = p; i < n; i++) {
      if (i > p) {
        sTr = sTr - sTr / p + tr[i];
        sPdm = sPdm - sPdm / p + pdm[i];
        sMdm = sMdm - sMdm / p + mdm[i];
      }
      const pdi = sTr > 0 ? (100 * sPdm) / sTr : 0;
      const mdi = sTr > 0 ? (100 * sMdm) / sTr : 0;
      pdiOut[i] = pdi;
      mdiOut[i] = mdi;
      const sum = pdi + mdi;
      const dx = sum > 0 ? (100 * Math.abs(pdi - mdi)) / sum : 0;
      dxArr.push({ idx: i, dx });
    }
    if (dxArr.length >= p) {
      let avgDx = 0;
      for (let j = 0; j < p; j++) avgDx += dxArr[j].dx;
      avgDx /= p;
      adxOut[dxArr[p - 1].idx] = avgDx;
      for (let j = p; j < dxArr.length; j++) {
        avgDx = (avgDx * (p - 1) + dxArr[j].dx) / p;
        adxOut[dxArr[j].idx] = avgDx;
      }
    }
    return { adx: adxOut, plusDi: pdiOut, minusDi: mdiOut };
  }

  function stochRsi(closes, rsiPeriod = 14, stochPeriod = 14, kSmooth = 3, dSmooth = 3) {
    const rP = Math.max(2, Math.floor(Number(rsiPeriod) || 14));
    const sP = Math.max(2, Math.floor(Number(stochPeriod) || 14));
    const r = rsi(closes, rP);
    const n = closes.length;
    const rawK = new Array(n).fill(null);
    for (let i = rP + sP - 1; i < n; i++) {
      let lo = Infinity, hi = -Infinity, ok = true;
      for (let j = i - sP + 1; j <= i; j++) {
        if (r[j] == null) { ok = false; break; }
        if (r[j] < lo) lo = r[j];
        if (r[j] > hi) hi = r[j];
      }
      if (ok) rawK[i] = hi > lo ? ((r[i] - lo) / (hi - lo)) * 100 : 50;
    }
    const k = sma(rawK, Math.max(1, Math.floor(Number(kSmooth) || 3)));
    const d = sma(k, Math.max(1, Math.floor(Number(dSmooth) || 3)));
    return { k, d };
  }

  function cmf(candles, period = 20) {
    const p = Math.max(2, Math.floor(Number(period) || 20));
    const out = new Array(candles.length).fill(null);
    if (candles.length < p) return out;
    const mfv = candles.map((c) => {
      if (!isNum(c.volume)) return null;
      const sp = c.high - c.low;
      const clv = sp > 0 ? ((c.close - c.low) - (c.high - c.close)) / sp : 0;
      return clv * c.volume;
    });
    for (let i = p - 1; i < candles.length; i++) {
      let sumMfv = 0, sumVol = 0, valid = true;
      for (let j = i - p + 1; j <= i; j++) {
        if (mfv[j] == null || !isNum(candles[j].volume)) { valid = false; break; }
        sumMfv += mfv[j];
        sumVol += candles[j].volume;
      }
      out[i] = (valid && sumVol > 0) ? sumMfv / sumVol : null;
    }
    return out;
  }

  // Rolling RVOL: strictly compares vol[i] vs mean(vol[i-period .. i-1]) excluding current bar
  function rvolRolling(candles, period = 20) {
    const p = Math.max(2, Math.floor(Number(period) || 20));
    const minValidPrior = Math.max(3, Math.ceil(p * 0.5));
    const out = new Array(candles.length).fill(null);
    for (let i = p; i < candles.length; i++) {
      const curV = candles[i].volume;
      if (!isNum(curV) || !(curV > 0)) continue;
      let sum = 0, cnt = 0;
      for (let j = i - p; j < i; j++) {
        if (isNum(candles[j].volume) && candles[j].volume > 0) { sum += candles[j].volume; cnt++; }
      }
      if (cnt >= minValidPrior && sum > 0) {
        out[i] = Math.round((curV / (sum / cnt)) * 100) / 100;
      }
    }
    return out;
  }

  // Time-of-Day WIB Slot RVOL: compares bar[i] to same WIB HH:MM slot over strictly prior minDays..targetDays valid days
  function rvolTimeOfDay(candles, tf, minDays = 10, targetDays = 20) {
    const intraday = tfu ? tfu.isIntradayTf(tf) : ['5m', '15m', '30m', '1H'].includes(tf);
    if (!intraday) {
      return { available: false, reason: 'INTRADAY_ONLY', values: new Array(candles.length).fill(null) };
    }
    const minD = Math.max(2, Math.floor(Number(minDays) || 10));
    const tgtD = Math.max(minD, Math.floor(Number(targetDays) || 20));
    const out = new Array(candles.length).fill(null);
    const slotHistory = new Map();
    const tradingDaysSeen = new Set();

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const parts = tfu && typeof c.time === 'number' ? tfu.getWibParts(c.time) : null;
      if (!parts) continue;
      tradingDaysSeen.add(parts.dateStr);
      const slot = parts.hhmmStr;
      const arr = slotHistory.get(slot) || [];
      if (arr.length >= minD && isNum(c.volume) && c.volume > 0) {
        const win = arr.slice(-tgtD);
        const mean = win.reduce((a, b) => a + b, 0) / win.length;
        if (mean > 0) out[i] = Math.round((c.volume / mean) * 100) / 100;
      }
      if (isNum(c.volume) && c.volume > 0) {
        arr.push(c.volume);
        slotHistory.set(slot, arr);
      }
    }
    const anyReady = out.some((v) => v != null);
    return {
      available: anyReady,
      reason: anyReady ? null : `INSUFFICIENT_HISTORY (minDays=${minD}, observedDays=${tradingDaysSeen.size})`,
      tradingDaysObserved: tradingDaysSeen.size,
      values: out
    };
  }

  function sessionVwap(candles, tf) {
    const intraday = tfu ? tfu.isIntradayTf(tf) : ['5m', '15m', '30m', '1H'].includes(tf);
    const hasPosVol = candles.some((c) => isNum(c.volume) && c.volume > 0);
    if (!intraday || !hasPosVol) {
      return { available: false, reason: !intraday ? 'INTRADAY_ONLY' : 'NO_POSITIVE_VOLUME_DATA', values: new Array(candles.length).fill(null), resetsCount: 0 };
    }
    const values = new Array(candles.length).fill(null);
    let curDay = null, cumPv = 0, cumVol = 0, resetsCount = 0;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      if (typeof c.time !== 'number') continue;
      const d = tfu ? tfu.getWibParts(c.time).dateStr : new Date(c.time * 1000).toISOString().slice(0, 10);
      if (d !== curDay) {
        if (curDay !== null) resetsCount++;
        curDay = d;
        cumPv = 0;
        cumVol = 0;
      }
      if (isNum(c.volume) && c.volume > 0) {
        const typ = (c.high + c.low + c.close) / 3;
        cumPv += typ * c.volume;
        cumVol += c.volume;
      }
      values[i] = cumVol > 0 ? cumPv / cumVol : null;
    }
    return { available: values.some((v) => v != null), reason: null, values, resetsCount };
  }

  // Exact Auto Cuan formulas ported faithfully from D:\auto-cuan-2\public\chart-workstation.js
  function bandarIntensity(candles, period = 20) {
    const p = Math.max(2, Math.floor(Number(period) || 20));
    const vols = candles.map((c) => (isNum(c.volume) ? c.volume : null));
    const out = new Array(candles.length).fill(null);
    for (let i = 0; i < candles.length; i++) {
      if (vols[i] == null) continue;
      const win = vols.slice(Math.max(0, i - p + 1), i + 1).filter(isNum);
      if (!win.length) continue;
      const avgVol = win.reduce((a, b) => a + b, 0) / win.length;
      if (!(avgVol > 0)) continue;
      const range = candles[i].high - candles[i].low;
      const body = Math.abs(candles[i].close - candles[i].open);
      const bodyRatio = range > 0 ? (body / range) : 0.5;
      const score = Math.max(0, Math.round((vols[i] / avgVol) * (0.4 + 0.6 * bodyRatio) * 100) / 100);
      out[i] = { value: score, color: score >= 2.0 ? '#F59E0B' : (candles[i].close < candles[i].open ? '#B4233C' : '#0D6B4B') };
    }
    return out;
  }

  function bandarRotation(candles, period = 20) {
    const p = Math.max(2, Math.floor(Number(period) || 20));
    const turns = candles.map((c) => (isNum(c.volume) ? c.volume * c.close : null));
    const out = new Array(candles.length).fill(null);
    for (let i = 0; i < candles.length; i++) {
      if (turns[i] == null) continue;
      const win = turns.slice(Math.max(0, i - p + 1), i + 1).filter(isNum).sort((a, b) => a - b);
      if (!win.length) continue;
      const medianT = win[Math.floor(win.length / 2)];
      if (!(medianT > 0)) continue;
      const rr = Math.round((turns[i] / medianT) * 100) / 100;
      const isUp = candles[i].close >= candles[i].open;
      const color = rr >= 1.5 ? (isUp ? '#0D6B4B' : '#B4233C') : (rr >= 1.0 && isUp ? 'rgba(13,107,75,0.55)' : '#D97706');
      out[i] = { value: rr, color };
    }
    return out;
  }

  function bandarLpm(candles, period = 20) {
    const p = Math.max(2, Math.floor(Number(period) || 20));
    const n = candles.length;
    const out = new Array(n).fill(null);
    if (!n) return out;
    let cumLiq = 0;
    const cumArr = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      if (!c || !isNum(c.high) || !isNum(c.low) || !isNum(c.close)) {
        cumArr[i] = cumLiq;
        continue;
      }
      const v = isNum(c.volume) ? c.volume : 0;
      const span = c.high - c.low;
      const mfMult = span > 0 ? ((c.close - c.low) - (c.high - c.close)) / span : 0;
      cumLiq += mfMult * (v * c.close);
      cumArr[i] = cumLiq;
    }
    for (let i = 0; i < n; i++) {
      if (!isNum(candles[i]?.close)) { out[i] = null; continue; }
      const s = Math.max(0, i - p + 1);
      let pSum = 0, pCnt = 0, pMin = Infinity, pMax = -Infinity, cSum = 0, cMin = Infinity, cMax = -Infinity;
      for (let j = s; j <= i; j++) {
        const cj = candles[j];
        if (cj && isNum(cj.close) && isNum(cj.low) && isNum(cj.high)) {
          pSum += cj.close;
          pCnt++;
          if (cj.low < pMin) pMin = cj.low;
          if (cj.high > pMax) pMax = cj.high;
        }
        cSum += cumArr[j];
        if (cumArr[j] < cMin) cMin = cumArr[j];
        if (cumArr[j] > cMax) cMax = cumArr[j];
      }
      if (!pCnt) { out[i] = null; continue; }
      const cnt = i - s + 1;
      const pAvg = pSum / pCnt;
      const cAvg = cSum / cnt;
      const halfPR = Math.max((pMax - pMin) / 2, pAvg * 0.02);
      const cHalfR = (cMax - cMin) / 2;
      let normP = cHalfR > 0 ? (cumArr[i] - cAvg) / cHalfR : 0;
      normP = Math.max(-1.5, Math.min(1.5, normP));
      out[i] = Math.round(pAvg + normP * halfPR * 1.35);
    }
    return out;
  }

  function rollingVwapProxy(candles, period = 20) {
    const p = Math.max(2, Math.floor(Number(period) || 20));
    const out = new Array(candles.length).fill(null);
    for (let i = 0; i < candles.length; i++) {
      const s = Math.max(0, i - p + 1);
      let pv = 0, vol = 0;
      for (let j = s; j <= i; j++) {
        if (!isNum(candles[j].volume) || candles[j].volume <= 0) continue;
        pv += ((candles[j].high + candles[j].low + candles[j].close) / 3) * candles[j].volume;
        vol += candles[j].volume;
      }
      out[i] = vol > 0 ? pv / vol : null;
    }
    return out;
  }

  // Visible-range VPVR using typical-price binning (OHLCV approximation, not tick-by-tick trade tape)
  function computeVpvr(visibleCandles, rows = 24, valueAreaPct = 70) {
    const bars = Array.isArray(visibleCandles) ? visibleCandles : [];
    const rCnt = Math.min(120, Math.max(6, Math.floor(Number(rows) || 24)));
    const vaPct = Math.min(95, Math.max(10, Number(valueAreaPct) || 70));
    if (bars.length < 5) return null;
    let minP = Infinity, maxP = -Infinity, totalVol = 0;
    for (const c of bars) {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (isNum(c.volume) && c.volume > 0) totalVol += c.volume;
    }
    if (!(maxP > minP) || totalVol <= 0) return null;
    const step = (maxP - minP) / rCnt;
    const bins = Array.from({ length: rCnt }, (_, i) => ({
      low: minP + i * step,
      high: minP + (i + 1) * step,
      mid: minP + (i + 0.5) * step,
      vol: 0
    }));
    for (const c of bars) {
      if (!isNum(c.volume) || c.volume <= 0) continue;
      const typ = (c.high + c.low + c.close) / 3;
      const idx = Math.min(rCnt - 1, Math.max(0, Math.floor((typ - minP) / step)));
      bins[idx].vol += c.volume;
    }
    let pocIdx = 0;
    for (let i = 1; i < bins.length; i++) if (bins[i].vol > bins[pocIdx].vol) pocIdx = i;
    const target = totalVol * (vaPct / 100);
    let acc = bins[pocIdx].vol, lo = pocIdx, hi = pocIdx;
    while (acc < target && (lo > 0 || hi < rCnt - 1)) {
      const upV = hi + 1 < rCnt ? bins[hi + 1].vol : -1;
      const dnV = lo - 1 >= 0 ? bins[lo - 1].vol : -1;
      if (upV >= dnV && hi + 1 < rCnt) { hi++; acc += upV; }
      else if (lo - 1 >= 0) { lo--; acc += dnV; }
      else break;
    }
    return {
      poc: Math.round(bins[pocIdx].mid),
      vah: Math.round(bins[hi].high),
      val: Math.round(bins[lo].low),
      bins,
      methodDisclosure: 'Typical-price OHLCV binning pada rentang bar tampak (bukan bid/ask tape aktual).'
    };
  }

  function computeAll(candles, opts = {}) {
    const bars = Array.isArray(candles) ? candles : [];
    const tf = tfu ? (tfu.normalizeTimeframe(opts.tf || '1D') || '1D') : (opts.tf || '1D');
    const custom = opts.paramOverrides || {};
    const paramOf = (id, key, fb) => (custom[id] && custom[id][key] != null ? custom[id][key] : fb);
    const closes = bars.map((b) => b.close);
    const vols = bars.map((b) => (isNum(b.volume) ? b.volume : null));
    const hasPosVol = vols.some((v) => v != null && v > 0);
    const visibleRangeBars = opts.visibleSlice && opts.visibleSlice.length ? opts.visibleSlice : bars.slice(-120);

    // Strictly verify actual Foreign Flow provenance instead of synthetic availability guess!
    const fFlowSeries = Array.isArray(opts.foreignFlowSeries) ? opts.foreignFlowSeries : [];
    const realFlowAvailable = fFlowSeries.some((f) => f && f.has_data === true && isNum(f.cumulative));

    const vwapRes = (!opts.activeLayers || opts.activeLayers.has('vwap_intraday'))
      ? sessionVwap(bars, tf)
      : { available: false, reason: 'SKIPPED_INACTIVE', values: new Array(bars.length).fill(null) };
    const todRes = (!opts.activeLayers || opts.activeLayers.has('rvol_tod'))
      ? rvolTimeOfDay(bars, tf, paramOf('rvol_tod', 'minDays', 10), paramOf('rvol_tod', 'targetDays', 20))
      : { available: false, reason: 'SKIPPED_INACTIVE', values: new Array(bars.length).fill(null) };
    const vpvrRes = (hasPosVol && (!opts.activeLayers || opts.activeLayers.has('vol_profile')))
      ? computeVpvr(visibleRangeBars, paramOf('vol_profile', 'rows', 24), paramOf('vol_profile', 'valueAreaPct', 70))
      : null;
    const want = (id) => !opts.activeLayers || opts.activeLayers.has(id);
    const emptyArr = () => new Array(bars.length).fill(null);

    const series = {
      ema9: want('ema9') ? ema(closes, paramOf('ema9', 'period', 9)) : emptyArr(),
      ema21: want('ema21') ? ema(closes, paramOf('ema21', 'period', 21)) : emptyArr(),
      ema20: ema(closes, paramOf('ema20', 'period', 20)),
      ema50: want('ema50') ? ema(closes, paramOf('ema50', 'period', 50)) : emptyArr(),
      ma20: want('ma20') ? sma(closes, paramOf('ma20', 'period', 20)) : emptyArr(),
      ma50: sma(closes, paramOf('ma50', 'period', 50)),
      ma100: want('ma100') ? sma(closes, paramOf('ma100', 'period', 100)) : emptyArr(),
      ma200: want('ma200') ? sma(closes, paramOf('ma200', 'period', 200)) : emptyArr(),
      bollinger: want('bollinger') ? bollinger(closes, paramOf('bollinger', 'period', 20), paramOf('bollinger', 'mult', 2)) : { upper: emptyArr(), mid: emptyArr(), lower: emptyArr() },
      supertrend: want('supertrend') ? supertrend(bars, paramOf('supertrend', 'period', 10), paramOf('supertrend', 'mult', 3)) : { line: emptyArr(), trend: emptyArr() },
      volume_bars: hasPosVol ? vols : emptyArr(),
      vol_avg20: hasPosVol ? sma(vols, paramOf('vol_avg20', 'period', 20)) : emptyArr(),
      vol_profile: vpvrRes,
      rsi14: rsi(closes, paramOf('rsi14', 'period', 14)),
      macd: want('macd') ? macd(closes, paramOf('macd', 'fast', 12), paramOf('macd', 'slow', 26), paramOf('macd', 'signal', 9)) : { macd: emptyArr(), signal: emptyArr(), histogram: emptyArr() },
      obv: (hasPosVol && want('obv')) ? obv(bars) : emptyArr(),
      stochastic: want('stochastic') ? stochastic(bars, paramOf('stochastic', 'period', 14), paramOf('stochastic', 'kSmooth', 3), paramOf('stochastic', 'dSmooth', 3)) : { k: emptyArr(), d: emptyArr() },
      stoch_rsi: want('stoch_rsi') ? stochRsi(closes, paramOf('stoch_rsi', 'period', 14), paramOf('stoch_rsi', 'stochPeriod', 14), paramOf('stoch_rsi', 'kSmooth', 3), paramOf('stoch_rsi', 'dSmooth', 3)) : { k: emptyArr(), d: emptyArr() },
      atr14: atr(bars, paramOf('atr14', 'period', 14)),
      adx14: want('adx14') ? adx(bars, paramOf('adx14', 'period', 14)) : { adx: emptyArr(), plusDi: emptyArr(), minusDi: emptyArr() },
      vwap_intraday: vwapRes,
      rvol_rolling: (hasPosVol && want('rvol_rolling')) ? rvolRolling(bars, paramOf('rvol_rolling', 'period', 20)) : emptyArr(),
      rvol_tod: todRes,
      bandar_lpm: (hasPosVol && want('bandar_lpm')) ? bandarLpm(bars, paramOf('bandar_lpm', 'period', 20)) : emptyArr(),
      bandar_cmf: (hasPosVol && want('bandar_cmf')) ? cmf(bars, paramOf('bandar_cmf', 'period', 20)) : emptyArr(),
      bandar_intensity: (hasPosVol && want('bandar_intensity')) ? bandarIntensity(bars, paramOf('bandar_intensity', 'period', 20)) : emptyArr(),
      bandar_rotation: (hasPosVol && want('bandar_rotation')) ? bandarRotation(bars, paramOf('bandar_rotation', 'period', 20)) : emptyArr(),
      bandar_avg_price: (hasPosVol && want('bandar_avg_price')) ? rollingVwapProxy(bars, paramOf('bandar_avg_price', 'period', 20)) : emptyArr(),
      bandar_foreign: {
        available: realFlowAvailable,
        reason: realFlowAvailable ? null : (tf === '1D' || tf === '1W' ? 'NO_ACTUAL_FOREIGN_FLOW_SERIES' : 'INTRADAY_NO_FOREIGN_FLOW_SERIES'),
        series: realFlowAvailable ? fFlowSeries : []
      },
      bandar_par_f: { available: false, reason: 'DEFERRED_REQUIRES_BROKER_FEED' }
    };

    return {
      catalog: INDICATOR_CATALOG,
      series,
      isVolumeAvailable: hasPosVol,
      timeframe: tf
    };
  }

  return {
    INDICATOR_CATALOG,
    sma,
    ema,
    bollinger,
    rsi,
    macd,
    obv,
    atr,
    supertrend,
    stochastic,
    adx,
    stochRsi,
    cmf,
    rvolRolling,
    rvolTimeOfDay,
    sessionVwap,
    bandarIntensity,
    bandarRotation,
    bandarLpm,
    rollingVwapProxy,
    computeVpvr,
    computeAll
  };
});
