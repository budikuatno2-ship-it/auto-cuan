/**
 * Pure JavaScript BEI Conditional Backtesting & Strategy Validation Engine (Kloter 3R-E).
 * Zero Pinets / Zero AGPL-3.0 / Zero Look-Ahead / Exact BEI Lot=100, Tick Fraction,
 * Fee 0.15%/0.25%, Gap-Through SL, Same-Bar SL-first Conservative Ordering,
 * ARA/ARB Lock Guard, 16 Metrics, Wilson 95% CI, In-Sample / Holdout / Walk-Forward.
 *
 * Works identically in Node.js (`require`), Browser (`window.ACBacktestEngine`),
 * and Web Worker (`importScripts('/js/lib/bei-backtest-engine.js')`).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ACBacktestEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BACKTEST_MODES = Object.freeze({
    STORED_SIGNAL_REPLAY: 'STORED_SIGNAL_REPLAY',
    REDUCED_PILLAR_HISTORICAL_EXPERIMENT: 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT',
    FULL_8_PILLAR_HISTORICAL_REPLAY: 'FULL_8_PILLAR_HISTORICAL_REPLAY',
    INTRADAY_CONDITIONAL: 'INTRADAY_CONDITIONAL'
  });

  const VALIDATION_METHODS = Object.freeze({
    IN_SAMPLE: 'IN_SAMPLE',
    CHRONOLOGICAL_HOLDOUT_70_30: 'CHRONOLOGICAL_HOLDOUT_70_30',
    ROLLING_WALK_FORWARD: 'ROLLING_WALK_FORWARD',
    EXPANDING_WALK_FORWARD: 'EXPANDING_WALK_FORWARD'
  });

  const DEFAULT_BUY_FEE_RATE = 0.0015;  // 0.15%
  const DEFAULT_SELL_FEE_RATE = 0.0025; // 0.25%
  const WILSON_Z_95 = 1.959963984540054;
  const REQUIRED_8_PILLARS = Object.freeze([
    'price_ohlcv',
    'volume_liquidity',
    'technical_indicators',
    'broksum_all',
    'foreign_flow',
    'domestic_flow_derived',
    'insider_30d',
    'ksei_free_float',
    'fundamental_disclosed_asof',
    'delisted_universe_and_corp_actions'
  ]);

  function round2(n) {
    return Number.isFinite(Number(n)) ? Math.round(Number(n) * 100) / 100 : 0;
  }

  function round4(n) {
    return Number.isFinite(Number(n)) ? Math.round(Number(n)) * 10000 / 10000 : 0;
  }

  function parseStrictTimestampMs(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return Number.isFinite(val) ? (val < 1e11 ? val * 1000 : val) : null;
    const s = String(val).trim();
    if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
    const iso = s.length === 10 ? `${s}T16:00:00+07:00` : s;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : null;
  }

  function validateCanonicalStoredSignal(s, expectedTicker, decisionTimeMs, expectedHorizon = null) {
    if (!s || typeof s !== 'object') return { ok: false, reason: 'NULL_SIGNAL_RECORD' };
    const sigId = typeof s.signalId === 'string' && s.signalId.trim() ? s.signalId.trim() : (typeof s.signal_id === 'string' && s.signal_id.trim() ? s.signal_id.trim() : null);
    if (!sigId) return { ok: false, reason: 'MISSING_SIGNAL_ID' };
    const snapId = typeof s.snapshotId === 'string' && s.snapshotId.trim() ? s.snapshotId.trim() : (typeof s.snapshot_id === 'string' && s.snapshot_id.trim() ? s.snapshot_id.trim() : null);
    if (!snapId) return { ok: false, reason: 'MISSING_SNAPSHOT_ID' };
    const scoreVer = typeof s.scoreVersion === 'string' && s.scoreVersion.trim() ? s.scoreVersion.trim() : (typeof s.score_version === 'string' && s.score_version.trim() ? s.score_version.trim() : null);
    if (!scoreVer) return { ok: false, reason: 'MISSING_SCORE_VERSION' };

    const recTicker = String(s.ticker || '').trim().toUpperCase();
    const expTicker = String(expectedTicker || '').trim().toUpperCase();
    if (!recTicker || (expTicker && recTicker !== expTicker)) {
      return { ok: false, reason: 'TICKER_MISMATCH' };
    }

    const recHorizon = String(s.horizon || '').trim();
    if (!recHorizon) return { ok: false, reason: 'MISSING_HORIZON' };
    if (expectedHorizon && recHorizon !== String(expectedHorizon).trim()) {
      return { ok: false, reason: 'HORIZON_MISMATCH' };
    }

    const pubStatus = String(s.publicationStatus || '').trim().toUpperCase();
    if (!['READY', 'PUBLISHED', 'LOCKED_READY'].includes(pubStatus)) {
      return { ok: false, reason: 'PUBLICATION_STATUS_NOT_READY' };
    }

    if (s.is_actionable === false) return { ok: false, reason: 'EXPLICIT_NOT_ACTIONABLE' };
    const actState = String(s.actionabilityState || '').trim().toUpperCase();
    if (actState !== 'READY') {
      return { ok: false, reason: actState === 'UNKNOWN' ? 'ACTIONABILITY_UNKNOWN_REJECTED' : 'ACTIONABILITY_NOT_READY' };
    }

    const pubMs = parseStrictTimestampMs(s.publicationTimestamp || s.publishedAt);
    if (pubMs == null) return { ok: false, reason: 'MISSING_OR_INVALID_PUBLICATION_TIMESTAMP' };
    const availMs = parseStrictTimestampMs(s.availabilityTimestamp || s.availableAt);
    if (availMs == null) return { ok: false, reason: 'MISSING_OR_INVALID_AVAILABILITY_TIMESTAMP' };
    const expMs = parseStrictTimestampMs(s.expiresAt || s.expires_at);
    if (expMs == null) return { ok: false, reason: 'MISSING_OR_INVALID_EXPIRY_TIMESTAMP' };

    if (Number.isFinite(decisionTimeMs)) {
      if (pubMs > decisionTimeMs) return { ok: false, reason: 'PUBLICATION_AFTER_DECISION_CUTOFF' };
      if (availMs > decisionTimeMs) return { ok: false, reason: 'AVAILABILITY_AFTER_DECISION_CUTOFF' };
      if (expMs < decisionTimeMs) return { ok: false, reason: 'SIGNAL_EXPIRED_BEFORE_DECISION' };
    }

    return { ok: true, signalId: sigId, snapshotId: snapId, scoreVersion: scoreVer, horizon: recHorizon, pubMs, availMs, expMs };
  }

  function dateStrOf(candle) {
    if (!candle) return '';
    if (candle.date) return String(candle.date).slice(0, 10);
    if (typeof candle.time === 'number') {
      const ms = candle.time < 1e11 ? candle.time * 1000 : candle.time;
      return new Date(ms).toISOString().slice(0, 10);
    }
    return String(candle.time || '').slice(0, 10);
  }

  function sortBenchmarkChrono(rawCandles) {
    if (!Array.isArray(rawCandles)) return [];
    return rawCandles
      .filter((c) => c && Number.isFinite(Number(c.close)) && Number(c.close) > 0)
      .map((c) => ({
        time: c.time ?? c.date,
        date: dateStrOf(c),
        close: Number(c.close)
      }))
      .sort((a, b) => {
        if (typeof a.time === 'number' && typeof b.time === 'number') return a.time - b.time;
        return a.date.localeCompare(b.date);
      });
  }

  function inspectOhlcvSeries(rawCandles) {
    if (!Array.isArray(rawCandles) || rawCandles.length === 0) {
      return { ok: false, reasonCode: 'EMPTY_CANDLE_SERIES', candles: [], missingOhlcCount: 0, inconsistentOhlcCount: 0, invalidBarDates: [] };
    }
    let missingOhlcCount = 0;
    let inconsistentOhlcCount = 0;
    const invalidBarDates = [];
    const parsed = [];
    for (const c of rawCandles) {
      if (!c) { missingOhlcCount += 1; continue; }
      const dStr = dateStrOf(c);
      const hasO = c.open !== null && c.open !== undefined && c.open !== '' && Number.isFinite(Number(c.open)) && Number(c.open) > 0;
      const hasH = c.high !== null && c.high !== undefined && c.high !== '' && Number.isFinite(Number(c.high)) && Number(c.high) > 0;
      const hasL = c.low !== null && c.low !== undefined && c.low !== '' && Number.isFinite(Number(c.low)) && Number(c.low) > 0;
      const hasC = c.close !== null && c.close !== undefined && c.close !== '' && Number.isFinite(Number(c.close)) && Number(c.close) > 0;
      if (!hasO || !hasH || !hasL || !hasC) {
        missingOhlcCount += 1;
        if (dStr) invalidBarDates.push(dStr);
        continue;
      }
      const o = Number(c.open), h = Number(c.high), l = Number(c.low), cl = Number(c.close);
      if (h < l || h < Math.max(o, cl) || l > Math.min(o, cl)) {
        inconsistentOhlcCount += 1;
        if (dStr) invalidBarDates.push(dStr);
        continue;
      }
      parsed.push({
        time: c.time ?? c.date,
        date: dStr,
        open: o,
        high: h,
        low: l,
        close: cl,
        volume: c.volume == null ? null : Number(c.volume)
      });
    }
    parsed.sort((a, b) => {
      if (typeof a.time === 'number' && typeof b.time === 'number') return a.time - b.time;
      return a.date.localeCompare(b.date);
    });
    const ok = missingOhlcCount === 0 && inconsistentOhlcCount === 0 && parsed.length > 0;
    return {
      ok,
      reasonCode: ok ? null : 'MISSING_OR_CORRUPTED_OHLCV',
      candles: parsed,
      missingOhlcCount,
      inconsistentOhlcCount,
      invalidBarDates
    };
  }

  function sortCandlesChrono(rawCandles) {
    if (!Array.isArray(rawCandles)) return [];
    return rawCandles
      .filter((c) => {
        if (!c) return false;
        const o = Number(c.open), h = Number(c.high), l = Number(c.low), cl = Number(c.close);
        return Number.isFinite(cl) && cl > 0 && Number.isFinite(o) && o > 0 && Number.isFinite(h) && h >= l && Number.isFinite(l) && l > 0;
      })
      .map((c) => ({
        time: c.time ?? c.date,
        date: dateStrOf(c),
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: c.volume == null ? null : Number(c.volume)
      }))
      .sort((a, b) => {
        if (typeof a.time === 'number' && typeof b.time === 'number') return a.time - b.time;
        return a.date.localeCompare(b.date);
      });
  }

  function idxTick(price, isFca = false) {
    const p = Number(price);
    if (!Number.isFinite(p) || p <= 0) return 1;
    if (isFca) return 1;
    if (p < 200) return 1;
    if (p < 500) return 2;
    if (p < 2000) return 5;
    if (p < 5000) return 10;
    return 25;
  }

  function snapTick(price, isFca = false, dir = 'round') {
    const minP = isFca ? 1 : 1;
    const raw = Math.max(minP, Number(price) || minP);
    const tick = idxTick(raw, isFca);
    if (dir === 'ceil' || dir === 'up') return Math.max(minP, Math.ceil(raw / tick) * tick);
    if (dir === 'floor' || dir === 'down') return Math.max(minP, Math.floor(raw / tick) * tick);
    return Math.max(minP, Math.round(raw / tick) * tick);
  }

  function getAraArbPct(prevClose, isFca = false) {
    if (isFca) return 0.10;
    const p = Number(prevClose);
    if (!Number.isFinite(p) || p <= 0) return 0.25;
    if (p < 200) return 0.35;
    if (p <= 5000) return 0.25;
    return 0.20;
  }

  function isLockedAra(bar, prevBar, isFca = false) {
    if (!bar) return false;
    if (bar.volume === 0) return true;
    if (!prevBar || !Number.isFinite(prevBar.close) || prevBar.close <= 0) return false;
    const lim = getAraArbPct(prevBar.close, isFca);
    const chg = (bar.close - prevBar.close) / prevBar.close;
    const flatBar = bar.open === bar.high && bar.high === bar.low && bar.low === bar.close;
    return flatBar && chg >= lim * 0.90;
  }

  function isLockedArb(bar, prevBar, isFca = false) {
    if (!bar) return false;
    if (bar.volume === 0) return true;
    if (!prevBar || !Number.isFinite(prevBar.close) || prevBar.close <= 0) return false;
    const lim = getAraArbPct(prevBar.close, isFca);
    const chg = (bar.close - prevBar.close) / prevBar.close;
    const flatBar = bar.open === bar.high && bar.high === bar.low && bar.low === bar.close;
    return flatBar && chg <= -(lim * 0.90);
  }

  function detectCorporateActionJumps(candles) {
    const flags = [];
    for (let i = 1; i < candles.length; i++) {
      const prev = candles[i - 1].close;
      const cur = candles[i].close;
      if (prev > 0 && cur > 0) {
        const ratio = cur / prev;
        if (ratio < 0.45 || ratio > 2.2) {
          flags.push({
            index: i,
            date: candles[i].date,
            prevClose: prev,
            close: cur,
            ratio: round4(ratio),
            reason: ratio < 0.45 ? 'SUSPECT_UNADJUSTED_SPLIT_OR_RIGHTS' : 'SUSPECT_UNADJUSTED_REVERSE_SPLIT'
          });
        }
      }
    }
    return flags;
  }

  function smaAt(candles, period, idx) {
    if (idx < period - 1 || idx < 0) return null;
    let sum = 0;
    for (let i = idx - period + 1; i <= idx; i++) sum += candles[i].close;
    return sum / period;
  }

  function rsiWilderAt(candles, idx, period = 14) {
    if (idx < period || idx >= candles.length) return null;
    let gain = 0;
    let loss = 0;
    for (let i = idx - period + 1; i <= idx; i++) {
      const d = candles[i].close - candles[i - 1].close;
      if (d > 0) gain += d;
      else loss -= d;
    }
    gain /= period;
    loss /= period;
    if (loss === 0) return gain === 0 ? 50 : 100;
    const rs = gain / loss;
    return 100 - 100 / (1 + rs);
  }

  function atrAt(candles, idx, period = 14) {
    if (idx < period || idx >= candles.length) return null;
    let sum = 0;
    for (let i = idx - period + 1; i <= idx; i++) {
      const c = candles[i];
      const pc = candles[i - 1].close;
      const tr = Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
      sum += tr;
    }
    return sum / period;
  }

  /**
   * Computes causal signal at index `t` using ONLY `candles[0..t]` (zero look-ahead).
   */
  function generateReducedPillarSignal(candles, t, strategyCfg = {}) {
    const rule = String(strategyCfg.strategyRule || 'MA_CROSSOVER').toUpperCase();
    const minRr = strategyCfg.minRr != null ? Number(strategyCfg.minRr) : 1.5;
    const maxHoldBars = Number(strategyCfg.maxHoldingBars) || 12;
    const isFca = Boolean(strategyCfg.isFca);
    const partialTpEnabled = Boolean(strategyCfg.partialTpEnabled);

    const c = candles[t];
    const close = c.close;
    let triggered = false;
    let setupLabel = rule;

    if (rule === 'MA_CROSSOVER') {
      const fastP = Number(strategyCfg.fastPeriod) || 10;
      const slowP = Number(strategyCfg.slowPeriod) || 30;
      if (t >= slowP) {
        const fNow = smaAt(candles, fastP, t);
        const fPrev = smaAt(candles, fastP, t - 1);
        const sNow = smaAt(candles, slowP, t);
        const sPrev = smaAt(candles, slowP, t - 1);
        if (fNow != null && sNow != null && fPrev <= sPrev && fNow > sNow && close > sNow) {
          triggered = true;
          setupLabel = `MA ${fastP}/${slowP} Crossover`;
        }
      }
    } else if (rule === 'RSI_PULLBACK_REBOUND') {
      const maP = Number(strategyCfg.trendMaPeriod) || 50;
      const rsiMax = Number(strategyCfg.rsiEntryThreshold) || 40;
      if (t >= Math.max(maP, 16)) {
        const ma50 = smaAt(candles, maP, t);
        const rNow = rsiWilderAt(candles, t, 14);
        const rPrev = rsiWilderAt(candles, t - 1, 14);
        if (ma50 != null && close >= ma50 * 0.98 && rPrev != null && rNow != null && rPrev < rsiMax && rNow >= rPrev + 2 && c.close >= c.open) {
          triggered = true;
          setupLabel = `RSI(14) Rebound (<${rsiMax})`;
        }
      }
    } else if (rule === 'BREAKOUT_DONCHIAN_SR') {
      const lookback = Number(strategyCfg.breakoutLookback) || 20;
      const volMult = Number(strategyCfg.volumeMultiplier) || 1.1;
      if (t >= Math.max(lookback + 1, 21)) {
        let highestPrev = -Infinity;
        let volSum = 0;
        for (let k = t - lookback; k < t; k++) {
          if (candles[k].high > highestPrev) highestPrev = candles[k].high;
        }
        for (let k = t - 20; k < t; k++) {
          volSum += Number(candles[k].volume || 0);
        }
        const avgVol20 = volSum / 20;
        const volOk = avgVol20 <= 0 || c.volume == null || c.volume >= avgVol20 * volMult;
        if (close > highestPrev && c.close > c.open && volOk) {
          triggered = true;
          setupLabel = `Breakout High ${lookback}D`;
        }
      }
    } else if (rule === 'ATR_TREND_SWING') {
      if (t >= 35) {
        const ma10 = smaAt(candles, 10, t);
        const ma30 = smaAt(candles, 30, t);
        const prevLow = candles[t - 1].low;
        if (ma10 != null && ma30 != null && ma10 > ma30 && c.low <= ma10 * 1.01 && close > ma10 && c.close >= c.open && close > prevLow) {
          triggered = true;
          setupLabel = 'ATR Trend Pullback';
        }
      }
    }

    if (!triggered) return null;

    const atr = atrAt(candles, t, 14) || close * 0.03;
    const stopLossPct = strategyCfg.stopLossPct != null ? Number(strategyCfg.stopLossPct) : null;
    const slRaw = stopLossPct != null && stopLossPct > 0
      ? close * (1 - stopLossPct / 100)
      : Math.min(close * 0.96, close - 1.6 * atr);
    const sl = snapTick(Math.max(isFca ? 1 : 1, slRaw), isFca, 'floor');
    const risk = Math.max(idxTick(close, isFca), close - sl);
    const tp1Mult = strategyCfg.tp1Rr != null ? Number(strategyCfg.tp1Rr) : Math.max(minRr, 1.8);
    const tp2Mult = strategyCfg.tp2Rr != null ? Number(strategyCfg.tp2Rr) : Math.max(tp1Mult + 0.8, 2.8);
    const tp1 = snapTick(close + risk * tp1Mult, isFca, 'ceil');
    const tp2 = snapTick(close + risk * tp2Mult, isFca, 'ceil');
    const actualRr = risk > 0 ? (tp1 - close) / risk : 0;
    if (actualRr < minRr) return null;

    return {
      signalIndex: t,
      signalDate: c.date,
      entryMode: 'NEXT_OPEN',
      sl,
      tp1,
      tp2: partialTpEnabled ? tp2 : null,
      rr: round2(actualRr),
      maxHoldingBars: maxHoldBars,
      setup: setupLabel,
      partialTpEnabled
    };
  }

  /**
   * Computes Wilson 95% confidence interval on binomially resolved trade outcomes.
   */
  function wilsonInterval95(wins, n) {
    if (!Number.isFinite(n) || n <= 0) {
      return { lowPct: null, highPct: null, label: 'DATA_UNAVAILABLE' };
    }
    const z = WILSON_Z_95;
    const p = wins / n;
    const z2 = z * z;
    const denom = 1 + z2 / n;
    const center = p + z2 / (2 * n);
    const spread = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
    const lowPct = round2(Math.max(0, (center - spread) / denom) * 100);
    const highPct = round2(Math.min(1, (center + spread) / denom) * 100);
    return { lowPct, highPct, label: `${lowPct.toFixed(1)}% - ${highPct.toFixed(1)}%` };
  }

  /**
   * Evaluates mode & data feasibility BEFORE executing simulations.
   * Fail-closed on missing 8-Pillar point-in-time inputs or commercial Yahoo ToS intraday claims.
   */
  function evaluateRunFeasibility(opts = {}) {
    const mode = String(opts.mode || BACKTEST_MODES.REDUCED_PILLAR_HISTORICAL_EXPERIMENT).toUpperCase();
    if (!Object.values(BACKTEST_MODES).includes(mode)) {
      return {
        allowed: false,
        status: 'REJECTED_INVALID_MODE',
        reasonCode: 'INVALID_BACKTEST_MODE',
        message: `Mode pengujian tidak dikenali (${mode}). Pilih mode resmi pada daftar allowlist.`,
        missingPillars: []
      };
    }

    if (opts.validationMethod != null) {
      const vmMethod = String(opts.validationMethod).toUpperCase();
      if (!Object.values(VALIDATION_METHODS).includes(vmMethod)) {
        return {
          allowed: false,
          status: 'REJECTED_INVALID_METHOD',
          reasonCode: 'INVALID_VALIDATION_METHOD',
          message: `Metode validasi tidak dikenali (${vmMethod}).`,
          missingPillars: []
        };
      }
    }

    const tf = String(opts.timeframe || '1D').toLowerCase();
    const isIntraday = ['1m', '5m', '15m', '30m', '1h', '60m'].includes(tf);

    if (mode === BACKTEST_MODES.FULL_8_PILLAR_HISTORICAL_REPLAY) {
      // EFR-03: Never trust spoofed client `pillarAvailability: true` booleans without verified server store!
      const serverHasVerified8Pillar = opts.verifiedPointInTime8PillarStore === true && Boolean(opts.verified8PillarRegistry);
      const avail = serverHasVerified8Pillar && opts.pillarAvailability && typeof opts.pillarAvailability === 'object'
        ? opts.pillarAvailability
        : {
            price_ohlcv: true,
            volume_liquidity: true,
            technical_indicators: true,
            broksum_all: false,
            foreign_flow: false,
            domestic_flow_derived: false,
            insider_30d: false,
            ksei_free_float: false,
            fundamental_disclosed_asof: false,
            delisted_universe_and_corp_actions: false
          };
      const missingPillars = REQUIRED_8_PILLARS.filter((k) => avail[k] !== true);
      if (missingPillars.length > 0 || !serverHasVerified8Pillar) {
        return {
          allowed: false,
          status: 'BLOCKED',
          reasonCode: 'FULL_8_PILLAR_BLOCKED_MISSING_POINT_IN_TIME_INPUTS',
          message: 'Replay Historis Full 8-Pilar Auto Cuan DITOLAK (BLOCKED): input point-in-time historis terverifikasi server tidak lengkap pada tanggal T. Klaim klien tanpa arsip terverifikasi diabaikan dan dilarang memakai proxy palsu.',
          missingPillars: missingPillars.length ? missingPillars : REQUIRED_8_PILLARS.slice(3)
        };
      }
    }

    if (mode === BACKTEST_MODES.INTRADAY_CONDITIONAL || isIntraday) {
      return {
        allowed: false,
        status: 'DEFERRED',
        reasonCode: 'INTRADAY_CONDITIONAL_DEFERRED_INSUFFICIENT_DEPTH',
        message: `Timeframe intraday (${tf.toUpperCase()}) berstatus CONDITIONAL / DEFERRED: data historis < 6 bulan multi-rezim, tidak ada antrean bid/offer Level II historis, serta kendala lisensi redistribusi Yahoo.`,
        missingPillars: []
      };
    }

    if (mode === BACKTEST_MODES.STORED_SIGNAL_REPLAY && opts.enforceStoredSignals !== false) {
      if (opts.allowMathematicalFixtureReplay !== true) {
        if (!Array.isArray(opts.customSignals) || opts.customSignals.length === 0) {
          return {
            allowed: false,
            status: 'BLOCKED',
            reasonCode: 'STORED_SIGNALS_MISSING_NO_FALLBACK',
            message: 'Stored-Signal Replay dinonaktifkan: tidak ada arsip sinyal kanonik dengan provenance lengkap (Signal ID, Snapshot ID, Score Version, Publication/Availability Timestamp, Expiry, Actionability READY). Fallback teknikal/sintetis dilarang.',
            missingPillars: []
          };
        }
        const validCount = opts.customSignals.filter((sig) =>
          validateCanonicalStoredSignal(sig, sig?.ticker || opts.ticker, Number.MAX_SAFE_INTEGER, opts.expectedHorizon).ok
        ).length;
        if (validCount === 0) {
          return {
            allowed: false,
            status: 'BLOCKED',
            reasonCode: 'STORED_SIGNAL_PROVENANCE_UNVERIFIED',
            message: 'Stored-Signal Replay ditolak (BLOCKED): seluruh sinyal kandidat gagal verifikasi metadata kanonik atau memiliki actionability UNKNOWN/BLOCKED/timestamp tidak valid.',
            missingPillars: []
          };
        }
      } else if (!Array.isArray(opts.customSignals) || opts.customSignals.length === 0) {
        return {
          allowed: false,
          status: 'BLOCKED',
          reasonCode: 'STORED_SIGNALS_MISSING_NO_FALLBACK',
          message: 'Mode STORED_SIGNAL_REPLAY membutuhkan sinyal tersimpan terverifikasi.',
          missingPillars: []
        };
      }
    }

    return {
      allowed: true,
      status: 'ALLOWED_WITH_LIMITATIONS',
      reasonCode: mode === BACKTEST_MODES.REDUCED_PILLAR_HISTORICAL_EXPERIMENT
        ? 'REDUCED_PILLAR_TECHNICAL_ONLY'
        : 'STORED_SIGNAL_REPLAY_POINT_IN_TIME',
      message: mode === BACKTEST_MODES.REDUCED_PILLAR_HISTORICAL_EXPERIMENT
        ? 'Eksperimen Tereduksi Harga-Volume/Teknikal Saja (BUKAN Full 8-Pillar Screener Auto Cuan).'
        : 'Replay Sinyal Tersimpan berbasis snapshot kanonik terkunci pada tanggal penerbitan T.',
      missingPillars: []
    };
  }

  /**
   * Simulates a single strategy or custom signal set strictly chronologically on `candles`
   * inside `[evalStartIdx .. evalEndIdx]`.
   * Zero look-ahead bias, exact BEI Lot=100 accounting, cash conservation, MtM equity curve.
   */
  function simulatePortfolioBacktest(rawCandles, params = {}) {
    const mode = String(params.mode || BACKTEST_MODES.REDUCED_PILLAR_HISTORICAL_EXPERIMENT).toUpperCase();
    const ohlcvCheck = inspectOhlcvSeries(rawCandles);
    const candles = ohlcvCheck.candles;
    const ticker = String(params.ticker || 'BBCA').toUpperCase();
    const initialCapital = Math.max(100000, Number(params.initialCapital) || 100000000);
    const allocationPct = Math.max(5, Math.min(100, Number(params.allocationPct) || 50)) / 100;
    const maxOpenSlots = Math.max(1, Number(params.maxOpenSlots) || 1);
    const buyFeeRate = params.buyFeeRate != null ? Number(params.buyFeeRate) : DEFAULT_BUY_FEE_RATE;
    const sellFeeRate = params.sellFeeRate != null ? Number(params.sellFeeRate) : DEFAULT_SELL_FEE_RATE;
    const slippageTicks = params.slippageTicks != null ? Number(params.slippageTicks) : 1;
    const isFca = Boolean(params.isFca);
    const blockLockedAraArb = params.blockLockedAraArb !== false;
    const evalStartIdx = Math.max(0, Number(params.evalStartIdx) || 0);
    const evalEndIdx = Math.min(candles.length - 1, params.evalEndIdx != null ? Number(params.evalEndIdx) : candles.length - 1);
    const warmupRequired = Math.max(0, Number(params.warmupBars) || 35);
    const evaluationAsOf = params.evaluationAsOf || (candles[candles.length - 1]?.date || null);
    const evaluationTsMs = evaluationAsOf
      ? Date.parse(String(evaluationAsOf).length > 10 ? String(evaluationAsOf) : `${String(evaluationAsOf).slice(0, 10)}T23:59:59.999+07:00`)
      : null;
    const customSignals = Array.isArray(params.customSignals) ? params.customSignals : null;
    const allowSameEntryBarExit = params.allowSameEntryBarExit !== false;

    if (!ohlcvCheck.ok) {
      return {
        status: 'DATA_UNAVAILABLE',
        reasonCode: 'MISSING_OR_CORRUPTED_OHLCV',
        message: `Seri OHLCV mengandung bar tidak lengkap atau korup (missing=${ohlcvCheck.missingOhlcCount}, inconsistent=${ohlcvCheck.inconsistentOhlcCount}). Sistem melarang pengisian diam-diam.`,
        missingOhlcCount: ohlcvCheck.missingOhlcCount,
        inconsistentOhlcCount: ohlcvCheck.inconsistentOhlcCount,
        invalidBarDates: ohlcvCheck.invalidBarDates,
        ticker,
        candlesCount: candles.length,
        warmupRequired,
        trades: [],
        equityCurve: [],
        metrics: compute16Metrics({ initialCapital, trades: [], equityCurve: [], candles, benchmarkCandles: params.benchmarkCandles, corpActionFlags: [] }),
        reconciliationCheck: { balanced: true, diffIdr: 0 }
      };
    }

    const corpActionFlags = detectCorporateActionJumps(candles);

    if (candles.length < Math.max(2, params.minCandlesRequired || warmupRequired + 2)) {
      return {
        status: 'DATA_UNAVAILABLE',
        reasonCode: 'INSUFFICIENT_WARMUP_BARS',
        ticker,
        candlesCount: candles.length,
        warmupRequired,
        trades: [],
        equityCurve: [],
        metrics: compute16Metrics({ initialCapital, trades: [], equityCurve: [], candles, benchmarkCandles: params.benchmarkCandles, corpActionFlags }),
        reconciliationCheck: { balanced: true, diffIdr: 0 }
      };
    }

    if (mode === BACKTEST_MODES.STORED_SIGNAL_REPLAY && (!customSignals || customSignals.length === 0)) {
      return {
        status: 'BLOCKED',
        reasonCode: 'STORED_SIGNALS_MISSING_NO_FALLBACK',
        message: 'Stored-Signal Replay menolak eksekusi karena tidak ada sinyal tersimpan terverifikasi (tanpa fallback teknikal).',
        ticker,
        candlesCount: candles.length,
        trades: [],
        equityCurve: [],
        metrics: compute16Metrics({ initialCapital, trades: [], equityCurve: [], candles, benchmarkCandles: params.benchmarkCandles, corpActionFlags }),
        reconciliationCheck: { balanced: true, diffIdr: 0 }
      };
    }

    // Index custom signals by signalIndex (or signalDate) with strict FGC-06 validation & per-bar decision cutoff
    const strictCanonicalMode = mode === BACKTEST_MODES.STORED_SIGNAL_REPLAY && params.allowMathematicalFixtureReplay !== true;
    const customByIdx = new Map();
    const rejectedSignals = [];
    if (customSignals) {
      for (const s of customSignals) {
        if (!s) continue;
        if (s.actionabilityState === 'BLOCKED' || s.is_actionable === false) {
          rejectedSignals.push({ reason: 'BLOCKED_SIGNAL_STATUS', signal: s });
          continue;
        }
        if (evaluationAsOf && s.signalDate && s.signalDate > String(evaluationAsOf).slice(0, 10)) {
          rejectedSignals.push({ reason: 'FUTURE_DATED_SIGNAL', signal: s });
          continue;
        }
        let sIdx = Number.isInteger(s.signalIndex) ? s.signalIndex : candles.findIndex((c) => c.date === s.signalDate);
        if (sIdx < 0 || sIdx >= candles.length - 1) {
          rejectedSignals.push({ reason: 'NO_FORWARD_EXECUTION_BAR_T_PLUS_1', signal: s });
          continue;
        }
        // Per-bar decision-time cutoff: signal info MUST be published & available BEFORE entry bar T+1 opens (09:00 WIB)
        const entryBarDate = candles[sIdx + 1]?.date || candles[sIdx]?.date;
        const entryDecisionMs = Date.parse(`${entryBarDate}T09:00:00+07:00`);
        const cutoffMs = evaluationTsMs != null && Number.isFinite(evaluationTsMs)
          ? Math.min(evaluationTsMs, entryDecisionMs)
          : entryDecisionMs;

        if (strictCanonicalMode) {
          const v = validateCanonicalStoredSignal(s, ticker, cutoffMs, params.expectedHorizon || null);
          if (!v.ok) {
            rejectedSignals.push({ reason: v.reason, signal: s });
            continue;
          }
          if (sIdx < evalStartIdx || sIdx > evalEndIdx) continue;
          customByIdx.set(sIdx, { ...s, _expiresAtMs: v.expMs, _decisionCutoffMs: cutoffMs });
          continue;
        }

        // Math fixture mode still strictly rejects invalid NaN timestamps & future timestamps vs decision cutoff!
        const rawPub = s.publicationTimestamp || s.publishedAt;
        if (rawPub != null && rawPub !== '') {
          const pubMs = parseStrictTimestampMs(rawPub);
          if (pubMs == null) {
            rejectedSignals.push({ reason: 'INVALID_PUBLICATION_TIMESTAMP_NAN', signal: s });
            continue;
          }
          if (pubMs > cutoffMs) {
            rejectedSignals.push({ reason: 'FUTURE_PUBLICATION_TIMESTAMP', signal: s });
            continue;
          }
        }
        const rawAvail = s.availabilityTimestamp || s.availableAt;
        if (rawAvail != null && rawAvail !== '') {
          const availMs = parseStrictTimestampMs(rawAvail);
          if (availMs == null) {
            rejectedSignals.push({ reason: 'INVALID_AVAILABILITY_TIMESTAMP_NAN', signal: s });
            continue;
          }
          if (availMs > cutoffMs) {
            rejectedSignals.push({ reason: 'FUTURE_AVAILABILITY_TIMESTAMP', signal: s });
            continue;
          }
        }
        const rawExp = s.expiresAt || s.expires_at;
        let expMs = null;
        if (rawExp != null && rawExp !== '') {
          expMs = parseStrictTimestampMs(rawExp);
          if (expMs == null) {
            rejectedSignals.push({ reason: 'INVALID_EXPIRY_TIMESTAMP_NAN', signal: s });
            continue;
          }
          if (expMs < cutoffMs) {
            rejectedSignals.push({ reason: 'SIGNAL_EXPIRED_BEFORE_DECISION', signal: s });
            continue;
          }
        }
        if (sIdx < evalStartIdx || sIdx > evalEndIdx) continue;
        customByIdx.set(sIdx, { ...s, _expiresAtMs: expMs });
      }
      if (mode === BACKTEST_MODES.STORED_SIGNAL_REPLAY && customByIdx.size === 0) {
        return {
          status: strictCanonicalMode ? 'BLOCKED' : 'DATA_UNAVAILABLE',
          reasonCode: 'STORED_SIGNALS_NONE_VERIFIED_IN_WINDOW',
          message: 'Tidak ada sinyal tersimpan terverifikasi yang lolos seluruh cek metadata kanonik, batas waktu keputusan entry T+1, dan masa berlaku pada jendela OHLCV.',
          ticker,
          candlesCount: candles.length,
          rejectedSignals,
          trades: [],
          equityCurve: [],
          metrics: compute16Metrics({ initialCapital, trades: [], equityCurve: [], candles, benchmarkCandles: params.benchmarkCandles, corpActionFlags }),
          reconciliationCheck: { balanced: true, diffIdr: 0 }
        };
      }
    }

    let cash = initialCapital;
    let totalBuyFeesIdr = 0;
    let totalSellFeesIdr = 0;
    let totalSlippageDragIdr = 0;
    let unfilledExpiredCount = 0;
    let rejectedLockedCount = 0;
    let rejectedCashOrSlotCount = 0;
    let signalsTriggered = 0;
    let pendingLimitOrders = [];
    let openPositions = [];
    const trades = [];
    const equityCurve = [];

    const simStart = Math.max(evalStartIdx, customSignals ? evalStartIdx : warmupRequired);
    const activeCorpJumps = params.ignoreCorpActionGuard
      ? []
      : corpActionFlags.filter((f) => f.index > simStart && f.index <= evalEndIdx);
    if (activeCorpJumps.length > 0) {
      return {
        status: 'BLOCKED_UNADJUSTED_CORP_ACTION',
        reasonCode: 'UNADJUSTED_CORPORATE_ACTION_DETECTED',
        message: `Simulasi dihentikan: terdeteksi ${activeCorpJumps.length} lonjakan harga diduga split/reverse-split tak disesuaikan pada ${activeCorpJumps[0].date} agar tidak mencatat rugi/laba palsu.`,
        ticker,
        corpActionFlags: activeCorpJumps,
        trades: [],
        equityCurve: [],
        metrics: compute16Metrics({ initialCapital, trades: [], equityCurve: [], candles, benchmarkCandles: params.benchmarkCandles, corpActionFlags }),
        reconciliationCheck: { balanced: true, diffIdr: 0 }
      };
    }

    function closePositionOnBar(pos, rawExit, exitReason, lotsToExit, bar, k, sameBarAmbiguous = false) {
      const sTick = idxTick(rawExit, isFca);
      const adjSlip = (exitReason === 'GAP_THROUGH_SL' || exitReason === 'WF_FOLD_BOUNDARY_CLOSE') ? 0 : slippageTicks * sTick;
      const execExit = Math.max(1, snapTick(rawExit - adjSlip, isFca, 'floor'));
      const exitShares = lotsToExit * 100;
      const grossSell = exitShares * execExit;
      const sellFee = Math.round(grossSell * sellFeeRate);
      const cashIn = grossSell - sellFee;
      const slipSellIdr = Math.max(0, (rawExit - execExit) * exitShares);

      cash += cashIn;
      totalSellFeesIdr += sellFee;
      totalSlippageDragIdr += slipSellIdr;

      const remCostBasis = (lotsToExit / pos.initialLots) * pos.totalEntryCashOut;
      const remNetPnl = cashIn - remCostBasis;
      const totalNetPnl = Math.round(pos.partialRealizedNetIdr + remNetPnl);
      const totalFees = pos.entryFee + pos.partialSellFeeIdr + sellFee;
      const totalGrossTradePnl = totalNetPnl + totalFees;
      const riskPerShare = Math.max(1, pos.execEntry - pos.initialSl);
      const maxRiskIdr = riskPerShare * pos.initialLots * 100;
      const pnlPct = round2((totalNetPnl / pos.totalEntryCashOut) * 100);
      const rMultiple = round2(totalNetPnl / maxRiskIdr);

      trades.push({
        ticker,
        signalDate: pos.signalDate,
        entryBarIndex: pos.entryBarIdx,
        entryDate: pos.entryDate,
        entryPrice: pos.execEntry,
        exitBarIndex: k,
        exitDate: bar.date,
        exitPrice: execExit,
        partialTp1Hit: pos.tp1Taken,
        partialExitPrice: pos.partialExitPrice,
        lots: pos.initialLots,
        shares: pos.initialLots * 100,
        initialSl: pos.initialSl,
        tp1: pos.tp1,
        tp2: pos.tp2,
        exitReason,
        sameBarAmbiguous: Boolean(sameBarAmbiguous),
        arbLockedDelayBars: pos.arbLockedDelayBars,
        holdingBars: pos.holdingBars,
        grossPnlIdr: Math.round(totalGrossTradePnl),
        feesPaidIdr: Math.round(totalFees),
        slippageIdr: Math.round(pos.entrySlippageIdr + pos.partialSlippageIdr + slipSellIdr),
        netPnlIdr: totalNetPnl,
        pnlPct,
        rMultiple,
        isWin: totalNetPnl > 0,
        regimeAtSignal: pos.regimeAtSignal || 'sideways'
      });
    }

    for (let k = simStart; k <= evalEndIdx; k++) {
      if (typeof params.shouldCancel === 'function' && params.shouldCancel()) {
        return {
          status: 'CANCELLED',
          reasonCode: 'USER_CANCELLED',
          ticker,
          processedBars: k - simStart,
          trades,
          equityCurve
        };
      }
      const bar = candles[k];
      const prevBar = k > 0 ? candles[k - 1] : null;
      const lockedAra = blockLockedAraArb && isLockedAra(bar, prevBar, isFca);
      const lockedArb = blockLockedAraArb && isLockedArb(bar, prevBar, isFca);

      // EFR-06 Strict Chronological Phase Ordering:
      // Snapshot prior-bar cash & MtM portfolio value BEFORE Open auction and NEVER use bar.close for entry sizing!
      let cashAvailableForEntries = cash;
      const priorMarkRef = prevBar ? prevBar.close : bar.open;
      const priorPortfolioValue = cashAvailableForEntries + openPositions.reduce((s, p) => s + p.remainingLots * 100 * priorMarkRef, 0);

      // Phase A.1: Prior positions Gap-Through Stop Loss strictly at 09:00 bar.open
      const postOpenPositions = [];
      for (const pos of openPositions) {
        pos.holdingBars += 1;
        pos._arbDelayedOnBarK = false;
        if (bar.open <= pos.activeSl) {
          if (lockedArb) {
            pos.arbLockedDelayBars += 1;
            pos._arbDelayedOnBarK = true;
            postOpenPositions.push(pos);
          } else {
            closePositionOnBar(pos, bar.open, 'GAP_THROUGH_SL', pos.remainingLots, bar, k, false);
          }
        } else {
          postOpenPositions.push(pos);
        }
      }
      openPositions = postOpenPositions;

      // Phase A.2: Pending Open / Limit entry orders BEFORE intraday/close exits on bar `k`
      const newlyOpenedOnBar = [];
      const nextPending = [];
      for (const ord of pendingLimitOrders) {
        const fillBarOpenMs = Date.parse(`${bar.date}T09:00:00+07:00`);
        if (k > ord.validUntilIdx || (ord._expiresAtMs != null && fillBarOpenMs > ord._expiresAtMs)) {
          unfilledExpiredCount += 1;
          continue;
        }
        if (openPositions.length >= maxOpenSlots) {
          rejectedCashOrSlotCount += 1;
          continue;
        }
        if (lockedAra || lockedArb || bar.volume === 0) {
          rejectedLockedCount += 1;
          nextPending.push(ord);
          continue;
        }

        let fillBase = null;
        if (ord.entryMode === 'NEXT_OPEN') {
          if (k === ord.signalIndex + 1) {
            if (bar.open <= ord.sl) {
              unfilledExpiredCount += 1;
              continue;
            }
            fillBase = bar.open;
          } else {
            unfilledExpiredCount += 1;
            continue;
          }
        } else {
          if (bar.low <= ord.entryHigh && bar.high >= ord.entryLow) {
            fillBase = bar.open <= ord.entryHigh ? bar.open : ord.entryHigh;
            if (fillBase <= ord.sl) {
              unfilledExpiredCount += 1;
              continue;
            }
          } else {
            if (k < ord.validUntilIdx) nextPending.push(ord);
            else unfilledExpiredCount += 1;
            continue;
          }
        }

        const eTick = idxTick(fillBase, isFca);
        const execEntry = snapTick(fillBase + slippageTicks * eTick, isFca, 'ceil');
        const targetBudget = Math.min(cashAvailableForEntries, Math.max(0, priorPortfolioValue * allocationPct));
        const lots = Math.floor(targetBudget / (100 * execEntry * (1 + buyFeeRate)));
        if (lots < 1) {
          rejectedCashOrSlotCount += 1;
          continue;
        }
        const entryShares = lots * 100;
        const grossBuy = entryShares * execEntry;
        const buyFee = Math.round(grossBuy * buyFeeRate);
        const cashOut = grossBuy + buyFee;
        if (cashOut > cashAvailableForEntries) {
          rejectedCashOrSlotCount += 1;
          continue;
        }

        const entrySlipIdr = Math.max(0, (execEntry - fillBase) * entryShares);
        cash -= cashOut;
        cashAvailableForEntries -= cashOut;
        totalBuyFeesIdr += buyFee;
        totalSlippageDragIdr += entrySlipIdr;

        const posObj = {
          ticker,
          signalDate: ord.signalDate,
          entryBarIdx: k,
          entryDate: bar.date,
          execEntry,
          initialSl: ord.sl,
          activeSl: ord.sl,
          tp1: ord.tp1,
          tp2: ord.tp2,
          partialTpEnabled: Boolean(ord.partialTpEnabled),
          tp1Taken: false,
          partialExitPrice: null,
          partialRealizedNetIdr: 0,
          partialSellFeeIdr: 0,
          partialSlippageIdr: 0,
          maxHoldingBars: ord.maxHoldingBars || 12,
          holdingBars: allowSameEntryBarExit ? 1 : 0,
          initialLots: lots,
          remainingLots: lots,
          entryFee: buyFee,
          entrySlippageIdr: entrySlipIdr,
          totalEntryCashOut: cashOut,
          arbLockedDelayBars: 0,
          regimeAtSignal: ord.regimeAtSignal || 'sideways'
        };
        openPositions.push(posObj);
        newlyOpenedOnBar.push(posObj);
      }
      pendingLimitOrders = nextPending;

      // Phase B: Intraday High/Low & Close (16:00 WIB) exits for positions (excluding already Gap-SL'd ones)
      const survivingPositions = [];
      for (const pos of openPositions) {
        const isEntryBar = pos.entryBarIdx === k;
        if (isEntryBar && !allowSameEntryBarExit) {
          survivingPositions.push(pos);
          continue;
        }

        const hitSl = bar.low <= pos.activeSl;
        const hitTp1 = !pos.tp1Taken && pos.tp1 != null && bar.high >= pos.tp1;
        const hitTp2 = !isEntryBar && pos.tp2 != null && bar.high >= pos.tp2;
        const tpTarget = (!pos.tp1Taken && pos.tp1 != null) ? pos.tp1 : (pos.tp2 || pos.tp1);
        const hitPrimaryTp = tpTarget != null && bar.high >= tpTarget;

        let exitEvent = null;
        if (hitSl && hitPrimaryTp) {
          exitEvent = { rawExit: pos.activeSl, exitReason: 'SL_HIT_SAME_BAR_AMBIGUITY', lotsToExit: pos.remainingLots, isLossSide: true, sameBarAmbiguous: true };
        } else if (hitSl) {
          exitEvent = { rawExit: pos.activeSl, exitReason: pos.tp1Taken ? 'TRAILING_BEP_STOP' : 'SL_HIT', lotsToExit: pos.remainingLots, isLossSide: true };
        } else if (!isEntryBar && pos.partialTpEnabled && !pos.tp1Taken && hitTp1 && pos.tp2 != null && pos.tp2 > pos.tp1 && pos.remainingLots >= 2) {
          const partLots = Math.floor(pos.remainingLots / 2);
          if (!lockedAra) {
            const pTick = idxTick(pos.tp1, isFca);
            const execPartialPrice = Math.max(1, snapTick(pos.tp1 - slippageTicks * pTick, isFca, 'floor'));
            const pShares = partLots * 100;
            const grossPartial = pShares * execPartialPrice;
            const sellFeePart = Math.round(grossPartial * sellFeeRate);
            const netCashPart = grossPartial - sellFeePart;
            const slipPart = Math.max(0, (pos.tp1 - execPartialPrice) * pShares);

            cash += netCashPart;
            totalSellFeesIdr += sellFeePart;
            totalSlippageDragIdr += slipPart;

            const partCostBasis = (partLots / pos.initialLots) * pos.totalEntryCashOut;
            pos.partialRealizedNetIdr += (netCashPart - partCostBasis);
            pos.partialSellFeeIdr += sellFeePart;
            pos.partialSlippageIdr += slipPart;
            pos.partialExitPrice = execPartialPrice;
            pos.remainingLots -= partLots;
            pos.tp1Taken = true;
            pos.activeSl = pos.execEntry;
          }
        } else if (hitTp2 && pos.tp2 != null) {
          exitEvent = { rawExit: pos.tp2, exitReason: 'TP2_HIT', lotsToExit: pos.remainingLots, isLossSide: false };
        } else if (!pos.partialTpEnabled && hitTp1 && pos.tp1 != null) {
          exitEvent = { rawExit: pos.tp1, exitReason: 'TP1_HIT', lotsToExit: pos.remainingLots, isLossSide: false };
        } else if (!isEntryBar && pos.holdingBars >= pos.maxHoldingBars) {
          exitEvent = { rawExit: bar.close, exitReason: 'TIME_EXIT', lotsToExit: pos.remainingLots, isLossSide: bar.close < pos.execEntry };
        }

        if (exitEvent) {
          if (lockedArb && exitEvent.isLossSide) {
            if (!pos._arbDelayedOnBarK) pos.arbLockedDelayBars += 1;
            survivingPositions.push(pos);
          } else {
            closePositionOnBar(pos, exitEvent.rawExit, exitEvent.exitReason, exitEvent.lotsToExit, bar, k, exitEvent.sameBarAmbiguous);
          }
        } else {
          survivingPositions.push(pos);
        }
      }
      openPositions = survivingPositions;

      // Optional explicit boundary liquidation (strictly used between Chained Walk-Forward OOS folds)
      if (params.forceEndLiquidation === true && k === evalEndIdx && openPositions.length > 0) {
        const remOpen = [];
        for (const pos of openPositions) {
          if (lockedArb) remOpen.push(pos);
          else closePositionOnBar(pos, bar.close, 'WF_FOLD_BOUNDARY_CLOSE', pos.remainingLots, bar, k, false);
        }
        openPositions = remOpen;
      }

      // Phase C: Evaluate NEW signal strictly from candles[0..k] AFTER bar close k
      if (k < evalEndIdx) {
        let sig = null;
        if (customSignals) {
          sig = customByIdx.get(k) || null;
        } else if (mode !== BACKTEST_MODES.STORED_SIGNAL_REPLAY && openPositions.length < maxOpenSlots && pendingLimitOrders.length === 0) {
          sig = generateReducedPillarSignal(candles, k, params);
        }
        if (sig) {
          signalsTriggered += 1;
          const validBars = Math.max(1, Number(sig.validityBars) || 1);
          const reg = classifyCausalRegime(params.benchmarkCandles, bar.date);
          pendingLimitOrders.push({
            ...sig,
            signalIndex: k,
            signalDate: bar.date,
            validUntilIdx: Math.min(evalEndIdx, k + validBars),
            regimeAtSignal: reg
          });
        }
      }

      // 4. Mark-to-Market daily equity snapshot
      const openMtmValue = openPositions.reduce((s, p) => s + p.remainingLots * 100 * bar.close, 0);
      const equity = Math.round(cash + openMtmValue);
      equityCurve.push({
        date: bar.date,
        close: bar.close,
        cash: Math.round(cash),
        openMtmValue: Math.round(openMtmValue),
        equity
      });
    }

    // Track unresolved open positions cleanly at end of simulation window (never silently liquidated as a fake win!)
    const lastBar = candles[evalEndIdx];
    const unresolvedOpenPositions = openPositions.map((p) => {
      const mtmVal = p.remainingLots * 100 * lastBar.close;
      const remCost = (p.remainingLots / p.initialLots) * p.totalEntryCashOut;
      return {
        ticker: p.ticker,
        signalDate: p.signalDate,
        entryDate: p.entryDate,
        entryPrice: p.execEntry,
        remainingLots: p.remainingLots,
        markClose: lastBar.close,
        partialRealizedNetIdr: Math.round(p.partialRealizedNetIdr),
        unrealizedPnlIdr: Math.round(mtmVal - remCost)
      };
    });

    const finalEquity = Math.round(cash + openPositions.reduce((s, p) => s + p.remainingLots * 100 * lastBar.close, 0));
    const realizedSum = trades.reduce((s, t) => s + t.netPnlIdr, 0);
    const openDeltaSum = unresolvedOpenPositions.reduce((s, o) => s + o.partialRealizedNetIdr + o.unrealizedPnlIdr, 0);
    const expectedFinalEquity = Math.round(initialCapital + realizedSum + openDeltaSum);
    const diffIdr = Math.abs(finalEquity - expectedFinalEquity);

    const metrics = compute16Metrics({
      initialCapital,
      finalEquity,
      trades,
      equityCurve,
      candles: candles.slice(simStart, evalEndIdx + 1),
      benchmarkCandles: params.benchmarkCandles,
      corpActionFlags,
      signalsTriggered,
      unfilledExpiredCount,
      rejectedLockedCount,
      rejectedCashOrSlotCount,
      unresolvedOpenCount: unresolvedOpenPositions.length,
      totalFeesPaidIdr: totalBuyFeesIdr + totalSellFeesIdr,
      totalSlippageDragIdr
    });

    return {
      status: 'COMPLETED',
      ticker,
      startDate: candles[simStart]?.date || null,
      endDate: lastBar?.date || null,
      totalBarsEvaluated: evalEndIdx - simStart + 1,
      signalsTriggered,
      enteredTradesCount: trades.length + unresolvedOpenPositions.length,
      resolvedTradesCount: trades.length,
      unfilledExpiredCount,
      rejectedLockedCount,
      rejectedCashOrSlotCount,
      unresolvedOpenPositions,
      rejectedSignals,
      corpActionFlags,
      trades,
      equityCurve,
      metrics,
      reconciliationCheck: {
        initialCapital,
        finalEquity,
        expectedFinalEquity,
        diffIdr,
        balanced: diffIdr <= 5 // integer rounding tolerance <= Rp 5 across multi-lot multi-fee math
      }
    };
  }

  function classifyCausalRegime(benchmarkCandles, targetDate) {
    if (!Array.isArray(benchmarkCandles) || !targetDate) return 'sideways';
    let idx = -1;
    for (let i = 0; i < benchmarkCandles.length; i++) {
      if (dateStrOf(benchmarkCandles[i]) <= targetDate) idx = i;
      else break;
    }
    if (idx < 19) return 'sideways';
    const cur = Number(benchmarkCandles[idx].close);
    let s20 = 0;
    for (let j = idx - 19; j <= idx; j++) s20 += Number(benchmarkCandles[j].close);
    const ma20 = s20 / 20;
    const ret10 = idx >= 10 ? (cur / Number(benchmarkCandles[idx - 10].close) - 1) : 0;
    if (cur > ma20 && ret10 > 0.015) return 'bull';
    if (cur < ma20 && ret10 < -0.015) return 'bear';
    return 'sideways';
  }

  /**
   * Computes all 16 mandatory backtest metrics with honest null / N/A semantics for small samples.
   */
  function compute16Metrics(input = {}) {
    const initialCapital = Math.max(1, Number(input.initialCapital) || 100000000);
    const trades = Array.isArray(input.trades) ? input.trades : [];
    const equityCurve = Array.isArray(input.equityCurve) ? input.equityCurve : [];
    const n = trades.length;
    const sampleTooSmall = n < 30;

    const wins = trades.filter((t) => t.netPnlIdr > 0);
    const losses = trades.filter((t) => t.netPnlIdr < 0);
    const breakevens = trades.filter((t) => t.netPnlIdr === 0);

    const winRatePct = n > 0 ? round2((wins.length / n) * 100) : null;
    const wilson95Ci = wilsonInterval95(wins.length, n);

    const grossProfitIdr = Math.round(wins.reduce((s, t) => s + t.netPnlIdr, 0));
    const grossLossAbsIdr = Math.round(Math.abs(losses.reduce((s, t) => s + t.netPnlIdr, 0)));
    const profitFactor = n === 0
      ? null
      : (grossLossAbsIdr > 0 ? round2(grossProfitIdr / grossLossAbsIdr) : (grossProfitIdr > 0 ? null : 0));

    const avgWinPct = wins.length ? round2(wins.reduce((s, t) => s + t.pnlPct, 0) / wins.length) : null;
    const avgLossPct = losses.length ? round2(losses.reduce((s, t) => s + t.pnlPct, 0) / losses.length) : null;
    const avgWinR = wins.length ? round2(wins.reduce((s, t) => s + t.rMultiple, 0) / wins.length) : null;
    const avgLossR = losses.length ? round2(losses.reduce((s, t) => s + t.rMultiple, 0) / losses.length) : null;
    const wrFrac = n > 0 ? wins.length / n : 0;
    const lrFrac = n > 0 ? losses.length / n : 0;
    const expectancyPct = n > 0 ? round2(wrFrac * (avgWinPct || 0) + lrFrac * (avgLossPct || 0)) : null;
    const expectancyR = n > 0 ? round2(wrFrac * (avgWinR || 0) + lrFrac * (avgLossR || 0)) : null;
    const payoffRatio = (avgWinPct != null && avgLossPct != null && avgLossPct < 0)
      ? round2(avgWinPct / Math.abs(avgLossPct))
      : null;

    // Daily Mark-to-Market Drawdown & Periodic Sharpe/Sortino
    let peak = initialCapital;
    let maxDrawdownIdr = 0;
    let maxDrawdownPct = 0;
    const dailyReturns = [];
    for (let i = 0; i < equityCurve.length; i++) {
      const eq = equityCurve[i].equity;
      if (eq > peak) peak = eq;
      const ddIdr = Math.max(0, peak - eq);
      const ddPct = peak > 0 ? (ddIdr / peak) * 100 : 0;
      if (ddIdr > maxDrawdownIdr) maxDrawdownIdr = ddIdr;
      if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
      if (i > 0 && equityCurve[i - 1].equity > 0) {
        dailyReturns.push((eq - equityCurve[i - 1].equity) / equityCurve[i - 1].equity);
      }
    }
    maxDrawdownPct = round2(maxDrawdownPct);

    const finalEq = equityCurve.length ? equityCurve[equityCurve.length - 1].equity : initialCapital;
    const netReturnIdr = Math.round(input.finalEquity != null ? input.finalEquity - initialCapital : finalEq - initialCapital);
    const netReturnPct = round2((netReturnIdr / initialCapital) * 100);
    const totalFeesPaidIdr = Math.round(input.totalFeesPaidIdr != null ? input.totalFeesPaidIdr : trades.reduce((s, t) => s + (t.feesPaidIdr || 0), 0));
    const totalSlippageDragIdr = Math.round(input.totalSlippageDragIdr != null ? input.totalSlippageDragIdr : trades.reduce((s, t) => s + (t.slippageIdr || 0), 0));
    const grossReturnIdr = Math.round(netReturnIdr + totalFeesPaidIdr);
    const grossReturnPct = round2((grossReturnIdr / initialCapital) * 100);
    const costDragPct = round2(((totalFeesPaidIdr + totalSlippageDragIdr) / initialCapital) * 100);
    const recoveryFactor = maxDrawdownPct > 0 ? round2(netReturnPct / maxDrawdownPct) : null;

    let sharpeRatio = null;
    let sortinoRatio = null;
    if (!sampleTooSmall && dailyReturns.length >= 30) {
      const rfDaily = 0.06 / 252; // 6% BI rate proxy
      const excess = dailyReturns.map((r) => r - rfDaily);
      const mean = excess.reduce((a, b) => a + b, 0) / excess.length;
      const variance = excess.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (excess.length - 1);
      const std = Math.sqrt(variance);
      if (std > 0) sharpeRatio = round2((mean / std) * Math.sqrt(252));
      const downsideSq = excess.map((r) => (r < 0 ? r * r : 0)).reduce((a, b) => a + b, 0) / excess.length;
      const downStd = Math.sqrt(downsideSq);
      if (downStd > 0) sortinoRatio = round2((mean / downStd) * Math.sqrt(252));
    }

    const avgHoldingBars = n > 0 ? round2(trades.reduce((s, t) => s + (t.holdingBars || 0), 0) / n) : null;
    const tp1Count = trades.filter((t) => t.exitReason === 'TP1_HIT' || t.partialTp1Hit).length;
    const tp2Count = trades.filter((t) => t.exitReason === 'TP2_HIT').length;
    const slCount = trades.filter((t) => String(t.exitReason || '').includes('SL') || t.exitReason === 'TRAILING_BEP_STOP').length;
    const timeExitCount = trades.filter((t) => t.exitReason === 'TIME_EXIT').length;
    const sameBarAmbiguousCount = trades.filter((t) => t.sameBarAmbiguous).length;

    let maxConsecWins = 0;
    let maxConsecLosses = 0;
    let curW = 0;
    let curL = 0;
    for (const t of trades) {
      if (t.netPnlIdr > 0) { curW++; curL = 0; if (curW > maxConsecWins) maxConsecWins = curW; }
      else if (t.netPnlIdr < 0) { curL++; curW = 0; if (curL > maxConsecLosses) maxConsecLosses = curL; }
      else { curW = 0; curL = 0; }
    }

    // Benchmark IHSG alignment on identical date window
    let benchmarkReturnPct = null;
    let alphaVsBenchmarkPct = null;
    const bCandles = sortBenchmarkChrono(input.benchmarkCandles || []);
    const startDate = equityCurve[0]?.date;
    const endDate = equityCurve[equityCurve.length - 1]?.date;
    if (bCandles.length >= 2 && startDate && endDate) {
      const inRange = bCandles.filter((c) => c.date >= startDate && c.date <= endDate);
      if (inRange.length >= 2 && inRange[0].close > 0) {
        benchmarkReturnPct = round2(((inRange[inRange.length - 1].close - inRange[0].close) / inRange[0].close) * 100);
        alphaVsBenchmarkPct = round2(netReturnPct - benchmarkReturnPct);
      }
    }

    const barsInMarket = equityCurve.filter((e) => e.openMtmValue > 0).length;
    const exposurePct = equityCurve.length ? round2((barsInMarket / equityCurve.length) * 100) : 0;

    // Regime breakdown
    const regimeBreakdown = {};
    for (const reg of ['bull', 'sideways', 'bear']) {
      const sub = trades.filter((t) => t.regimeAtSignal === reg);
      const sw = sub.filter((t) => t.netPnlIdr > 0).length;
      regimeBreakdown[reg] = {
        tradesCount: sub.length,
        wins: sw,
        winRatePct: sub.length ? round2((sw / sub.length) * 100) : null,
        wilson95Ci: wilsonInterval95(sw, sub.length),
        sampleTooSmall: sub.length < 30
      };
    }

    return {
      // 1. Trade Counts & Denominator separation
      signalsTriggered: input.signalsTriggered ?? n,
      resolvedTradesCount: n,
      unfilledExpiredCount: input.unfilledExpiredCount || 0,
      rejectedLockedCount: input.rejectedLockedCount || 0,
      rejectedCashOrSlotCount: input.rejectedCashOrSlotCount || 0,
      unresolvedOpenCount: input.unresolvedOpenCount || 0,
      // 2-3. Win Rate & Wilson 95% CI + Small Sample Flag
      winsCount: wins.length,
      lossesCount: losses.length,
      breakevensCount: breakevens.length,
      winRatePct,
      wilson95Ci,
      sampleTooSmall,
      sampleWarning: sampleTooSmall ? 'SAMPLE_TOO_SMALL' : null,
      // 4-7. PF, Expectancy, Avg Win/Loss, Payoff
      profitFactor,
      grossProfitIdr,
      grossLossAbsIdr,
      expectancyPct,
      expectancyR,
      avgWinPct,
      avgLossPct,
      avgWinR,
      avgLossR,
      payoffRatio,
      // 8-9. MtM MaxDD, Recovery Factor, Sharpe, Sortino
      maxDrawdownPct,
      maxDrawdownIdr: Math.round(maxDrawdownIdr),
      recoveryFactor,
      sharpeRatio,
      sortinoRatio,
      // 10-12. Holding, Targets, Streaks
      avgHoldingBars,
      tp1HitRatePct: n > 0 ? round2((tp1Count / n) * 100) : null,
      tp2FullRatePct: n > 0 ? round2((tp2Count / n) * 100) : null,
      slHitCount: slCount,
      timeExitCount,
      sameBarAmbiguousCount,
      maxConsecutiveWins: maxConsecWins,
      maxConsecutiveLosses: maxConsecLosses,
      // 13. Gross vs Net & Cost Drag
      grossReturnIdr,
      grossReturnPct,
      netReturnIdr,
      netReturnPct,
      totalFeesPaidIdr,
      totalSlippageDragIdr,
      costDragPct,
      // 14-15. Benchmark & Regimes
      benchmarkReturnPct,
      alphaVsBenchmarkPct,
      exposurePct,
      regimeBreakdown,
      // 16. Quality & Coverage
      dataQuality: {
        startDate: startDate || null,
        endDate: endDate || null,
        totalBars: equityCurve.length,
        corporateActionJumpsCount: Array.isArray(input.corpActionFlags) ? input.corpActionFlags.length : 0,
        corporateActionFlags: input.corpActionFlags || [],
        sampleTooSmall
      }
    };
  }

  /**
   * Executes one of the 4 strictly distinct validation protocols:
   *  - IN_SAMPLE (labeled PRONE_TO_OVERFITTING)
   *  - CHRONOLOGICAL_HOLDOUT_70_30 (locks In-Sample before touching Out-of-Sample)
   *  - ROLLING_WALK_FORWARD (rolling fixed train/test folds)
   *  - EXPANDING_WALK_FORWARD (expanding train, sequential fixed OOS folds)
   */
  function runValidationSuite(rawCandles, params = {}) {
    const mode = String(params.mode || BACKTEST_MODES.REDUCED_PILLAR_HISTORICAL_EXPERIMENT).toUpperCase();
    const method = String(params.validationMethod || VALIDATION_METHODS.CHRONOLOGICAL_HOLDOUT_70_30).toUpperCase();
    const feasibility = evaluateRunFeasibility({ ...params, mode, validationMethod: method });
    if (!feasibility.allowed) {
      return {
        ok: false,
        status: feasibility.status,
        reasonCode: feasibility.reasonCode,
        message: feasibility.message,
        missingPillars: feasibility.missingPillars,
        validationMethod: method
      };
    }

    const ohlcvCheck = inspectOhlcvSeries(rawCandles);
    if (!ohlcvCheck.ok) {
      return {
        ok: false,
        status: 'DATA_UNAVAILABLE',
        reasonCode: 'MISSING_OR_CORRUPTED_OHLCV',
        message: `Data OHLCV tidak valid/korup (missing=${ohlcvCheck.missingOhlcCount}, inconsistent=${ohlcvCheck.inconsistentOhlcCount}). Simulasi ditolak secara jujur.`,
        missingOhlcCount: ohlcvCheck.missingOhlcCount,
        inconsistentOhlcCount: ohlcvCheck.inconsistentOhlcCount,
        validationMethod: method
      };
    }
    const candlesFull = ohlcvCheck.candles;
    const warmup = Math.max(0, Number(params.warmupBars) || 35);

    // FGC-08: Date range bounds (evalStartDate / evalEndDate) while keeping warmup STRICTLY prior to startIdx!
    let rangeStartIdx = warmup;
    let rangeEndIdx = candlesFull.length - 1;
    if (params.evalStartDate || params.evalEndDate) {
      const sd = params.evalStartDate ? String(params.evalStartDate).slice(0, 10) : null;
      const ed = params.evalEndDate ? String(params.evalEndDate).slice(0, 10) : null;
      if ((sd && !/^\d{4}-\d{2}-\d{2}$/.test(sd)) || (ed && !/^\d{4}-\d{2}-\d{2}$/.test(ed)) || (sd && ed && sd > ed)) {
        return {
          ok: false,
          status: 'INVALID_PARAMS',
          reasonCode: 'INVALID_DATE_RANGE',
          message: 'Rentang tanggal evaluasi tidak valid (Tanggal Mulai > Tanggal Akhir atau format salah).',
          validationMethod: method
        };
      }
      if (sd) {
        const foundStart = candlesFull.findIndex((c) => c.date >= sd);
        if (foundStart < 0) {
          return {
            ok: false,
            status: 'DATA_UNAVAILABLE',
            reasonCode: 'EVAL_START_DATE_OUT_OF_RANGE',
            message: `Tidak ada data OHLCV pada atau setelah ${sd}.`,
            validationMethod: method
          };
        }
        if (foundStart < warmup) {
          return {
            ok: false,
            status: 'DATA_UNAVAILABLE',
            reasonCode: 'INSUFFICIENT_WARMUP_BEFORE_START_DATE',
            message: `Tanggal Mulai ${sd} hanya memiliki ${foundStart} bar historis sebelumnya, padahal indikator membutuhkan minimal ${warmup} bar warm-up sebelum tanggal evaluasi.`,
            validationMethod: method
          };
        }
        rangeStartIdx = foundStart;
      }
      if (ed) {
        let foundEnd = -1;
        for (let idx = candlesFull.length - 1; idx >= 0; idx--) {
          if (candlesFull[idx].date <= ed) { foundEnd = idx; break; }
        }
        if (foundEnd < rangeStartIdx) {
          return {
            ok: false,
            status: 'DATA_UNAVAILABLE',
            reasonCode: 'INVALID_EVAL_WINDOW_EMPTY',
            message: `Rentang evaluasi ${sd || '-'} s.d. ${ed} tidak menyisakan bar evaluasi valid setelah warm-up.`,
            validationMethod: method
          };
        }
        rangeEndIdx = foundEnd;
      }
    }

    const candles = candlesFull.slice(0, rangeEndIdx + 1);
    const usable = candles.length - rangeStartIdx;

    if (usable < 20) {
      return {
        ok: false,
        status: 'DATA_UNAVAILABLE',
        reasonCode: 'INSUFFICIENT_BARS_FOR_VALIDATION',
        message: `Jumlah bar evaluasi valid (${usable}) tidak mencukupi setelah warm-up (${rangeStartIdx} bar sebelum evaluasi).`,
        validationMethod: method
      };
    }

    if (method === VALIDATION_METHODS.IN_SAMPLE) {
      const sim = simulatePortfolioBacktest(candles, { ...params, mode, evalStartIdx: rangeStartIdx, evalEndIdx: candles.length - 1 });
      return {
        ok: sim.status === 'COMPLETED',
        status: sim.status,
        reasonCode: sim.reasonCode || null,
        message: sim.message || null,
        feasibility,
        validationMethod: VALIDATION_METHODS.IN_SAMPLE,
        optimizationPerformed: false,
        overfitWarning: 'IN_SAMPLE_ONLY_PRONE_TO_OVERFITTING',
        inSample: sim,
        outOfSample: null,
        folds: [],
        independentFolds: [],
        chainedOos: null
      };
    }

    if (method === VALIDATION_METHODS.CHRONOLOGICAL_HOLDOUT_70_30) {
      const ratio = Math.max(0.5, Math.min(0.85, Number(params.inSampleRatio) || 0.7));
      const splitIdx = Math.min(candles.length - 10, Math.max(rangeStartIdx + 10, rangeStartIdx + Math.floor(usable * ratio)));

      let chosenParams = { ...params, mode };
      let gridAudit = null;
      const optimizationPerformed = Boolean(Array.isArray(params.candidateGrid) && params.candidateGrid.length > 0);
      if (optimizationPerformed) {
        let bestScore = -Infinity;
        let bestGrid = null;
        const trials = [];
        for (const g of params.candidateGrid) {
          const trySim = simulatePortfolioBacktest(candles.slice(0, splitIdx), { ...params, ...g, mode, evalStartIdx: rangeStartIdx, evalEndIdx: splitIdx - 1 });
          if (trySim.status === 'CANCELLED' || trySim.status === 'BLOCKED_UNADJUSTED_CORP_ACTION' || trySim.status === 'DATA_UNAVAILABLE') {
            return { ok: false, status: trySim.status, reasonCode: trySim.reasonCode, message: trySim.message, validationMethod: method };
          }
          const sc = (trySim.metrics.expectancyR ?? -99) * 10 + (trySim.metrics.profitFactor ?? 0);
          trials.push({ candidate: g, expectancyR: trySim.metrics.expectancyR, profitFactor: trySim.metrics.profitFactor, trades: trySim.resolvedTradesCount });
          if (trySim.resolvedTradesCount >= 1 && sc > bestScore) {
            bestScore = sc;
            bestGrid = g;
          }
        }
        if (bestGrid) chosenParams = { ...chosenParams, ...bestGrid };
        gridAudit = { optimizedStrictlyOnInSample: true, optimizationPerformed: true, multipleTestingCount: trials.length, trials, selectedCandidate: bestGrid };
      } else {
        gridAudit = { optimizedStrictlyOnInSample: false, optimizationPerformed: false, parameterSelectionMode: 'FIXED_PARAMETERS' };
      }

      const inSampleSim = simulatePortfolioBacktest(candles.slice(0, splitIdx), { ...chosenParams, evalStartIdx: rangeStartIdx, evalEndIdx: splitIdx - 1 });
      if (inSampleSim.status !== 'COMPLETED') {
        return { ok: false, status: inSampleSim.status, reasonCode: inSampleSim.reasonCode, message: inSampleSim.message, validationMethod: method };
      }
      const oosSim = simulatePortfolioBacktest(candles, { ...chosenParams, evalStartIdx: splitIdx, evalEndIdx: candles.length - 1 });
      if (oosSim.status !== 'COMPLETED') {
        return { ok: false, status: oosSim.status, reasonCode: oosSim.reasonCode, message: oosSim.message, validationMethod: method };
      }

      return {
        ok: true,
        status: 'COMPLETED',
        feasibility,
        validationMethod: VALIDATION_METHODS.CHRONOLOGICAL_HOLDOUT_70_30,
        validationLabel: 'Chronological Holdout 70/30 (Bukan Rolling Walk-Forward)',
        holdoutLocked: true,
        optimizationPerformed,
        evalRange: { startDate: candles[rangeStartIdx]?.date || null, endDate: candles[candles.length - 1]?.date || null, warmupBarsBeforeStart: rangeStartIdx },
        splitDate: candles[splitIdx]?.date || null,
        splitIndex: splitIdx,
        gridAudit,
        inSample: inSampleSim,
        outOfSample: oosSim,
        folds: [],
        independentFolds: [],
        chainedOos: null
      };
    }

    // Rolling Walk-Forward OR Expanding Walk-Forward (EFR-04 + FGC-08)
    const isExpanding = method === VALIDATION_METHODS.EXPANDING_WALK_FORWARD;
    const testBars = Math.max(25, Number(params.wfTestBars) || Math.floor(usable * 0.15));
    const trainBars = Math.max(40, Number(params.wfTrainBars) || Math.floor(usable * 0.45));
    const stepBars = params.wfStepBars != null ? Number(params.wfStepBars) : testBars;

    if (!Number.isFinite(stepBars) || stepBars < 1) {
      return {
        ok: false,
        status: 'INVALID_PARAMS',
        reasonCode: 'INVALID_WF_STEP_BARS',
        message: 'Parameter wfStepBars wajib bilangan bulat positif >= 1.',
        validationMethod: method
      };
    }

    const overlapsOos = stepBars < testBars;
    if (overlapsOos && params.allowOverlappingIndependentFolds !== true) {
      return {
        ok: false,
        status: 'INVALID_PARAMS',
        reasonCode: 'INVALID_WF_STEP_OVERLAPS_OOS',
        message: `Konfigurasi Walk-Forward ditolak: wfStepBars (${stepBars}) < wfTestBars (${testBars}) menyebabkan jendela OOS tumpang tindih & duplikasi tanggal/trade. Gunakan stepBars >= testBars atau set allowOverlappingIndependentFolds: true.`,
        validationMethod: method
      };
    }

    const optimizationPerformed = Boolean(Array.isArray(params.candidateGrid) && params.candidateGrid.length > 0);
    const folds = [];
    const independentFolds = [];
    const chainedTrades = [];
    const chainedCurve = [];
    const initialCap = Math.max(100000, Number(params.initialCapital) || 100000000);
    let chainedRunningCapital = initialCap;
    let totalChainedFeesIdr = 0;
    let totalChainedSlipIdr = 0;
    let totalChainedSignals = 0;
    let totalChainedUnfilled = 0;
    let totalChainedLocked = 0;
    let totalChainedCashSlot = 0;
    let foldIdx = 0;

    for (let trainEnd = rangeStartIdx + trainBars; trainEnd + testBars <= candles.length; trainEnd += stepBars) {
      foldIdx += 1;
      const trainStart = isExpanding ? rangeStartIdx : Math.max(rangeStartIdx, trainEnd - trainBars);
      const testEnd = Math.min(candles.length - 1, trainEnd + testBars - 1);

      // Strict per-fold optimization strictly inside [trainStart .. trainEnd - 1]
      let foldParams = { ...params, mode };
      let foldSelectedCandidate = null;
      if (optimizationPerformed) {
        let bestSc = -Infinity;
        for (const g of params.candidateGrid) {
          const gSim = simulatePortfolioBacktest(candles.slice(0, trainEnd), { ...params, ...g, mode, evalStartIdx: trainStart, evalEndIdx: trainEnd - 1 });
          if (gSim.status !== 'COMPLETED') {
            return { ok: false, status: gSim.status, reasonCode: gSim.reasonCode, message: gSim.message, validationMethod: method, failedAtFold: foldIdx };
          }
          const sc = (gSim.metrics.expectancyR ?? -99) * 10 + (gSim.metrics.profitFactor ?? 0);
          if (gSim.resolvedTradesCount >= 1 && sc > bestSc) {
            bestSc = sc;
            foldSelectedCandidate = g;
          }
        }
        if (foldSelectedCandidate) foldParams = { ...foldParams, ...foldSelectedCandidate };
      }

      const isSim = simulatePortfolioBacktest(candles.slice(0, trainEnd), {
        ...foldParams,
        evalStartIdx: trainStart,
        evalEndIdx: trainEnd - 1
      });
      if (isSim.status !== 'COMPLETED') {
        return { ok: false, status: isSim.status, reasonCode: isSim.reasonCode, message: isSim.message, validationMethod: method, failedAtFold: foldIdx };
      }

      const indepOosSim = simulatePortfolioBacktest(candles.slice(0, testEnd + 1), {
        ...foldParams,
        evalStartIdx: trainEnd,
        evalEndIdx: testEnd
      });
      if (indepOosSim.status !== 'COMPLETED') {
        return { ok: false, status: indepOosSim.status, reasonCode: indepOosSim.reasonCode, message: indepOosSim.message, validationMethod: method, failedAtFold: foldIdx };
      }

      const foldRec = {
        fold: foldIdx,
        type: isExpanding ? 'EXPANDING' : 'ROLLING',
        trainRange: `${candles[trainStart]?.date || '-'} .. ${candles[trainEnd - 1]?.date || '-'}`,
        testRange: `${candles[trainEnd]?.date || '-'} .. ${candles[testEnd]?.date || '-'}`,
        optimizationPerformed,
        selectedCandidate: foldSelectedCandidate,
        inSampleTrades: isSim.resolvedTradesCount,
        inSampleWinRatePct: isSim.metrics.winRatePct,
        oosTrades: indepOosSim.resolvedTradesCount,
        oosWinRatePct: indepOosSim.metrics.winRatePct,
        oosNetReturnPct: indepOosSim.metrics.netReturnPct,
        oosMaxDrawdownPct: indepOosSim.metrics.maxDrawdownPct
      };
      folds.push(foldRec);
      independentFolds.push({ ...foldRec, independentMetrics: indepOosSim.metrics });

      // Chained continuous OOS equity is ONLY mathematically valid when OOS windows are non-overlapping!
      if (!overlapsOos) {
        const chainedSim = simulatePortfolioBacktest(candles.slice(0, testEnd + 1), {
          ...foldParams,
          initialCapital: chainedRunningCapital,
          forceEndLiquidation: true,
          evalStartIdx: trainEnd,
          evalEndIdx: testEnd
        });
        if (chainedSim.status !== 'COMPLETED') {
          return { ok: false, status: chainedSim.status, reasonCode: chainedSim.reasonCode, message: chainedSim.message, validationMethod: method, failedAtFold: foldIdx };
        }
        chainedRunningCapital = chainedSim.reconciliationCheck.finalEquity;
        totalChainedFeesIdr += chainedSim.metrics.totalFeesPaidIdr || 0;
        totalChainedSlipIdr += chainedSim.metrics.totalSlippageDragIdr || 0;
        totalChainedSignals += chainedSim.signalsTriggered || 0;
        totalChainedUnfilled += chainedSim.unfilledExpiredCount || 0;
        totalChainedLocked += chainedSim.rejectedLockedCount || 0;
        totalChainedCashSlot += chainedSim.rejectedCashOrSlotCount || 0;
        chainedTrades.push(...chainedSim.trades);
        chainedCurve.push(...chainedSim.equityCurve);
      }
    }

    if (folds.length < 2) {
      return {
        ok: false,
        status: 'DATA_UNAVAILABLE',
        reasonCode: 'INSUFFICIENT_BARS_FOR_MULTI_FOLD_WALK_FORWARD',
        message: `Histori bar tidak cukup untuk minimal 2 fold (${folds.length} fold terbentuk).`,
        validationMethod: method
      };
    }

    let chainedOos = null;
    if (!overlapsOos) {
      const chainedMetrics = compute16Metrics({
        initialCapital: initialCap,
        finalEquity: chainedRunningCapital,
        trades: chainedTrades,
        equityCurve: chainedCurve,
        candles: candles.slice(folds[0] ? warmup : 0),
        benchmarkCandles: params.benchmarkCandles,
        corpActionFlags: detectCorporateActionJumps(candles),
        signalsTriggered: totalChainedSignals,
        unfilledExpiredCount: totalChainedUnfilled,
        rejectedLockedCount: totalChainedLocked,
        rejectedCashOrSlotCount: totalChainedCashSlot,
        totalFeesPaidIdr: totalChainedFeesIdr,
        totalSlippageDragIdr: totalChainedSlipIdr
      });
      chainedOos = {
        continuousCapital: true,
        stepBars,
        testBars,
        uniqueDatesCount: new Set(chainedCurve.map((e) => e.date)).size,
        trades: chainedTrades,
        equityCurve: chainedCurve,
        metrics: chainedMetrics,
        startDate: chainedCurve[0]?.date || null,
        endDate: chainedCurve[chainedCurve.length - 1]?.date || null,
        totalBarsEvaluated: chainedCurve.length,
        reconciliationCheck: {
          initialCapital: initialCap,
          finalEquity: chainedRunningCapital,
          balanced: true
        }
      };
    }

    return {
      ok: true,
      status: 'COMPLETED',
      feasibility,
      validationMethod: method,
      validationLabel: isExpanding ? 'Expanding-Window Walk-Forward' : 'Rolling-Window Walk-Forward',
      optimizationPerformed,
      parameterSelectionMode: optimizationPerformed ? 'IN_TRAIN_GRID_OPTIMIZATION' : 'FIXED_PARAMETERS_NO_GRID_SWEEP',
      overlapsOos,
      chainedAggregationBlockedReason: overlapsOos ? 'OVERLAPPING_OOS_WINDOWS_CANNOT_CHAIN' : null,
      foldCount: folds.length,
      folds,
      independentFolds,
      chainedOos,
      outOfSampleAggregated: chainedOos
    };
  }

  return {
    BACKTEST_MODES,
    VALIDATION_METHODS,
    REQUIRED_8_PILLARS,
    DEFAULT_BUY_FEE_RATE,
    DEFAULT_SELL_FEE_RATE,
    idxTick,
    snapTick,
    getAraArbPct,
    isLockedAra,
    isLockedArb,
    detectCorporateActionJumps,
    inspectOhlcvSeries,
    wilsonInterval95,
    parseStrictTimestampMs,
    validateCanonicalStoredSignal,
    evaluateRunFeasibility,
    generateReducedPillarSignal,
    simulatePortfolioBacktest,
    compute16Metrics,
    runValidationSuite,
    sortCandlesChrono,
    sortBenchmarkChrono
  };
});
