/* Auto Cuan Deterministic Patterns Engine v3 (BR-06: Bar-Close Availability & Immutable S/R First Discovery). */
(function (root, factory) {
  'use strict';
  const tfuRef = typeof require === 'function' ? require('./timeframe-utils.js') : (root && root.ACTimeframeUtils);
  const api = factory(tfuRef);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPatternsEngine = api;
})(typeof window !== 'undefined' ? window : globalThis, function (tfu) {
  'use strict';

  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }

  function closeTimeOf(bar, tf) {
    if (!bar) return null;
    if (bar.closeTime != null) return bar.closeTime;
    if (tfu && typeof bar.time === 'number') {
      return bar.time + (typeof bar.durationSec === 'number' && bar.durationSec > 0 ? bar.durationSec : (tfu.barDurationSeconds(tf) || 3600));
    }
    return bar.time;
  }

  function closeEpochOf(bar, tf) {
    if (!bar) return null;
    if (tfu && tfu.getBarCloseEpochSec) return tfu.getBarCloseEpochSec(bar, tf);
    return typeof bar.closeTime === 'number' ? bar.closeTime : (typeof bar.time === 'number' ? bar.time + 3600 : null);
  }

  const PATTERN_FAMILIES = [
    { id: 'candlestick', name: 'Pola Candlestick (Bar Tertutup)', capability: 'COMPLETE' },
    { id: 'pivots_zigzag', name: 'Swing Pivots & ZigZag Struktural', capability: 'COMPLETE' },
    { id: 'sr_auto', name: 'Support & Resistance Kausal', capability: 'COMPLETE' },
    { id: 'fibonacci_auto', name: 'Fibonacci Retracement & Ekstensi', capability: 'COMPLETE' },
    { id: 'trendline_gap', name: 'Trendline & Gap Sesi BEI', capability: 'COMPLETE' },
    { id: 'divergence', name: 'Divergensi Harga vs RSI', capability: 'COMPLETE' },
    { id: 'smc_bos_choch_fvg_ob', name: 'Smart Money Concepts (BOS/CHoCH/FVG/OB)', capability: 'COMPLETE' },
    { id: 'classical_patterns', name: 'Pola Klasik (Double Top/Bottom, Triangle, Flag/Rectangle)', capability: 'PARTIAL_HNS_WEDGE_DEFERRED' },
    { id: 'abcd_harmonic', name: 'ABCD 4-Titik & Harmonic XABCD 5-Titik', capability: 'COMPLETE_ELLIOTT_DEFERRED' }
  ];

  // Reject unclosed LIVE_FORMING bars for confirmed signals
  function isClosedBar(bar) {
    return !bar || bar.barState !== 'LIVE_FORMING';
  }

  // Causal fractal pivots: pivot at index i is CONFIRMED strictly at close of confirmedAtIndex = i + k
  function detectPivots(bars, k = 3, asOfIndex = null, tf = '1D') {
    const out = [];
    if (!Array.isArray(bars) || bars.length < 2 * k + 1) return out;
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    for (let i = k; i <= maxIdx - k; i++) {
      let isHigh = true, isLow = true;
      for (let j = i - k; j <= i + k; j++) {
        if (j === i) continue;
        if (!isClosedBar(bars[j])) { isHigh = false; isLow = false; break; }
        if (bars[j].high >= bars[i].high) isHigh = false;
        if (bars[j].low <= bars[i].low) isLow = false;
        if (!isHigh && !isLow) break;
      }
      const confBar = bars[i + k];
      const avTime = closeTimeOf(confBar, tf);
      const avEpoch = closeEpochOf(confBar, tf);
      if (isHigh) out.push({ index: i, time: bars[i].time, openTime: confBar.time, price: bars[i].high, type: 'high', confirmedAtIndex: i + k, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED' });
      if (isLow) out.push({ index: i, time: bars[i].time, openTime: confBar.time, price: bars[i].low, type: 'low', confirmedAtIndex: i + k, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED' });
    }
    return out;
  }

  function buildZigZag(pivots) {
    const out = [];
    for (const p of pivots) {
      if (!out.length || out[out.length - 1].type !== p.type) out.push(p);
      else if (p.type === 'high' && p.price > out[out.length - 1].price) out[out.length - 1] = p;
      else if (p.type === 'low' && p.price < out[out.length - 1].price) out[out.length - 1] = p;
    }
    return out;
  }

  function detectCandlesticks(bars, asOfIndex = null, tf = '1D') {
    const out = [];
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    for (let i = 1; i <= maxIdx; i++) {
      const c = bars[i], p = bars[i - 1];
      if (!isClosedBar(c) || !isClosedBar(p)) continue;
      const range = c.high - c.low;
      if (!(range > 0)) continue;
      const body = Math.abs(c.close - c.open);
      const bodyRatio = body / range;
      const uw = c.high - Math.max(c.open, c.close);
      const lw = Math.min(c.open, c.close) - c.low;
      const prevBody = Math.abs(p.close - p.open);
      const avTime = closeTimeOf(c, tf);
      const avEpoch = closeEpochOf(c, tf);

      if (bodyRatio <= 0.1) {
        const score = Math.round((1 - bodyRatio / 0.1) * 35 + 50);
        out.push({ family: 'candlestick', name: 'Doji', direction: 'neutral', index: i, time: c.time, openTime: c.time, price: c.high, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: score, scoreBasis: 'body/range=' + bodyRatio.toFixed(2) });
      } else if (bodyRatio <= 0.35 && lw >= 2 * body && uw <= body) {
        const wickMult = body > 0 ? Math.min(5, lw / body) : 2;
        const score = Math.round(55 + (wickMult - 2) * 12);
        out.push({ family: 'candlestick', name: 'Hammer', direction: 'bullish', index: i, time: c.time, openTime: c.time, price: c.low, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: score, scoreBasis: 'lowerWick/body=' + wickMult.toFixed(2) });
      } else if (bodyRatio <= 0.35 && uw >= 2 * body && lw <= body) {
        const wickMult = body > 0 ? Math.min(5, uw / body) : 2;
        const score = Math.round(55 + (wickMult - 2) * 12);
        out.push({ family: 'candlestick', name: 'Shooting Star', direction: 'bearish', index: i, time: c.time, openTime: c.time, price: c.high, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: score, scoreBasis: 'upperWick/body=' + wickMult.toFixed(2) });
      } else if (prevBody > 0 && p.close < p.open && c.close > c.open && c.close >= p.open && c.open <= p.close && body >= 0.6 * prevBody) {
        const engRatio = Math.min(2.5, body / prevBody);
        const score = Math.round(60 + (engRatio - 0.6) * 18);
        out.push({ family: 'candlestick', name: 'Bullish Engulfing', direction: 'bullish', index: i, time: c.time, openTime: c.time, price: c.low, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: score, scoreBasis: 'engulfRatio=' + engRatio.toFixed(2) });
      } else if (prevBody > 0 && p.close > p.open && c.close < c.open && c.close <= p.open && c.open >= p.close && body >= 0.6 * prevBody) {
        const engRatio = Math.min(2.5, body / prevBody);
        const score = Math.round(60 + (engRatio - 0.6) * 18);
        out.push({ family: 'candlestick', name: 'Bearish Engulfing', direction: 'bearish', index: i, time: c.time, openTime: c.time, price: c.high, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: score, scoreBasis: 'engulfRatio=' + engRatio.toFixed(2) });
      }
    }
    return out;
  }

  // Causal S/R clustering (BR-06): keeps immutable firstDiscovered* separate from point-in-time asOf updates
  function detectSRLevelsCausal(bars, pivots, maxLevels = 4, asOfIndex = null, tf = '1D') {
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    const eligible = pivots.filter((p) => p.confirmedAtIndex <= maxIdx);
    const refPrice = bars[maxIdx]?.close || 0;
    const clusters = [];
    for (const p of eligible) {
      const hit = clusters.find((c) => Math.abs(c.anchorPrice - p.price) / Math.max(1, c.anchorPrice) <= 0.015);
      if (hit) {
        hit.hitsAtAsOf++;
        hit.lastUpdatedIndex = p.confirmedAtIndex;
        hit.lastUpdatedTime = p.availabilityTime;
      } else {
        clusters.push({
          anchorPrice: Math.round(p.price),
          hitsAtAsOf: 1,
          kind: p.price >= refPrice ? 'resistance' : 'support',
          firstDiscoveredIndex: p.confirmedAtIndex,
          firstDiscoveredTime: p.availabilityTime,
          firstDiscoveredEpochSec: p.availabilityEpochSec,
          lastUpdatedIndex: p.confirmedAtIndex,
          lastUpdatedTime: p.availabilityTime
        });
      }
    }
    return clusters
      .sort((a, b) => (b.hitsAtAsOf * 10000 + b.firstDiscoveredIndex) - (a.hitsAtAsOf * 10000 + a.firstDiscoveredIndex))
      .slice(0, maxLevels)
      .map((c) => ({
        family: 'sr_auto',
        name: (c.kind === 'resistance' ? 'Resistance ' : 'Support ') + c.anchorPrice,
        direction: c.kind === 'resistance' ? 'bearish' : 'bullish',
        price: c.anchorPrice,
        hitsAtAsOf: c.hitsAtAsOf,
        hits: c.hitsAtAsOf,
        asOfIndex: maxIdx,
        status: 'CONFIRMED',
        firstDiscoveredIndex: c.firstDiscoveredIndex,
        firstDiscoveredTime: c.firstDiscoveredTime,
        firstDiscoveredEpochSec: c.firstDiscoveredEpochSec,
        lastUpdatedIndex: c.lastUpdatedIndex,
        lastUpdatedTime: c.lastUpdatedTime,
        availabilityIndex: c.firstDiscoveredIndex,
        availabilityTime: c.firstDiscoveredTime,
        availabilityEpochSec: c.firstDiscoveredEpochSec,
        availabilityTimeBasis: 'BAR_CLOSE',
        scoreAtAsOf: Math.min(95, 50 + c.hitsAtAsOf * 12),
        heuristicScore: Math.min(95, 50 + c.hitsAtAsOf * 12)
      }));
  }

  function detectAutoFibonacci(bars, pivots, asOfIndex = null, tf = '1D') {
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    const eligible = pivots.filter((p) => p.confirmedAtIndex <= maxIdx);
    if (eligible.length < 2) return null;
    const last = eligible[eligible.length - 1];
    let prev = null;
    for (let i = eligible.length - 2; i >= 0; i--) {
      if (eligible[i].type !== last.type) { prev = eligible[i]; break; }
    }
    if (!prev) return null;
    const dir = last.type === 'high' ? 'uptrend' : 'downtrend';
    const lo = Math.min(prev.price, last.price);
    const hi = Math.max(prev.price, last.price);
    const span = hi - lo;
    const ratios = [0.236, 0.382, 0.5, 0.618, 0.786];
    return {
      family: 'fibonacci_auto',
      name: 'Fibonacci Auto (' + dir + ')',
      direction: dir === 'uptrend' ? 'bullish' : 'bearish',
      status: 'CONFIRMED',
      openTime: last.openTime,
      availabilityIndex: last.confirmedAtIndex,
      availabilityTime: last.availabilityTime,
      availabilityEpochSec: last.availabilityEpochSec,
      availabilityTimeBasis: 'BAR_CLOSE',
      swing: { from: prev, to: last },
      levels: ratios.map((r) => ({ ratio: r, price: Math.round(dir === 'uptrend' ? hi - span * r : lo + span * r) })),
      heuristicScore: 70
    };
  }

  function detectTrendlineAndGaps(bars, pivots, asOfIndex = null, tf = '1D') {
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    const eligible = pivots.filter((p) => p.confirmedAtIndex <= maxIdx);
    const highs = eligible.filter((p) => p.type === 'high');
    const lows = eligible.filter((p) => p.type === 'low');
    const trendlines = [];
    if (highs.length >= 2) {
      const a = highs[highs.length - 2], b = highs[highs.length - 1];
      trendlines.push({ family: 'trendline_gap', name: 'Trendline Resistance', direction: 'bearish', from: a, to: b, status: 'CONFIRMED', openTime: b.openTime, availabilityIndex: b.confirmedAtIndex, availabilityTime: b.availabilityTime, availabilityEpochSec: b.availabilityEpochSec, availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: 68 });
    }
    if (lows.length >= 2) {
      const a = lows[lows.length - 2], b = lows[lows.length - 1];
      trendlines.push({ family: 'trendline_gap', name: 'Trendline Support', direction: 'bullish', from: a, to: b, status: 'CONFIRMED', openTime: b.openTime, availabilityIndex: b.confirmedAtIndex, availabilityTime: b.availabilityTime, availabilityEpochSec: b.availabilityEpochSec, availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: 68 });
    }
    const gaps = [];
    for (let i = 1; i <= maxIdx; i++) {
      const prev = bars[i - 1], cur = bars[i];
      if (!isClosedBar(cur)) continue;
      const avTime = closeTimeOf(cur, tf);
      const avEpoch = closeEpochOf(cur, tf);
      if (cur.low > prev.high * 1.003) {
        let filledAt = null;
        for (let k = i + 1; k <= maxIdx; k++) if (bars[k].low <= prev.high) { filledAt = k; break; }
        gaps.push({ family: 'trendline_gap', name: 'Gap Up IDX', direction: 'bullish', index: i, time: cur.time, openTime: cur.time, bottom: prev.high, top: cur.low, status: filledAt != null ? 'EXPIRED' : 'CONFIRMED', firstDiscoveredIndex: i, firstDiscoveredTime: avTime, statusUpdatedAtIndex: filledAt ?? i, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: filledAt != null ? 45 : 74 });
      } else if (cur.high < prev.low * 0.997) {
        let filledAt = null;
        for (let k = i + 1; k <= maxIdx; k++) if (bars[k].high >= prev.low) { filledAt = k; break; }
        gaps.push({ family: 'trendline_gap', name: 'Gap Down IDX', direction: 'bearish', index: i, time: cur.time, openTime: cur.time, bottom: cur.high, top: prev.low, status: filledAt != null ? 'EXPIRED' : 'CONFIRMED', firstDiscoveredIndex: i, firstDiscoveredTime: avTime, statusUpdatedAtIndex: filledAt ?? i, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: filledAt != null ? 45 : 74 });
      }
    }
    return { trendlines, gaps: gaps.slice(-8) };
  }

  function detectRsiDivergence(bars, pivots, rsiSeries, asOfIndex = null) {
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    const eligible = pivots.filter((p) => p.confirmedAtIndex <= maxIdx);
    const out = [];
    const lows = eligible.filter((p) => p.type === 'low');
    const highs = eligible.filter((p) => p.type === 'high');
    for (let i = 1; i < lows.length; i++) {
      const a = lows[i - 1], b = lows[i];
      if (b.index - a.index > 60) continue;
      const ra = rsiSeries[a.index], rb = rsiSeries[b.index];
      if (isNum(ra) && isNum(rb) && b.price < a.price && rb > ra) {
        const diffRsi = Math.min(25, rb - ra);
        out.push({ family: 'divergence', name: 'Bullish RSI Divergence', direction: 'bullish', from: a, to: b, index: b.index, time: b.time, openTime: b.openTime, price: b.price, availabilityIndex: b.confirmedAtIndex, availabilityTime: b.availabilityTime, availabilityEpochSec: b.availabilityEpochSec, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: Math.round(62 + diffRsi * 1.2) });
      }
    }
    for (let i = 1; i < highs.length; i++) {
      const a = highs[i - 1], b = highs[i];
      if (b.index - a.index > 60) continue;
      const ra = rsiSeries[a.index], rb = rsiSeries[b.index];
      if (isNum(ra) && isNum(rb) && b.price > a.price && rb < ra) {
        const diffRsi = Math.min(25, ra - rb);
        out.push({ family: 'divergence', name: 'Bearish RSI Divergence', direction: 'bearish', from: a, to: b, index: b.index, time: b.time, openTime: b.openTime, price: b.price, availabilityIndex: b.confirmedAtIndex, availabilityTime: b.availabilityTime, availabilityEpochSec: b.availabilityEpochSec, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: Math.round(62 + diffRsi * 1.2) });
      }
    }
    return out;
  }

  function detectSmc(bars, pivots, asOfIndex = null, tf = '1D') {
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    const structure = [];
    let trend = 'range';
    let lastHigh = null, lastLow = null;
    for (let t = 0; t <= maxIdx; t++) {
      for (const pv of pivots) {
        if (pv.confirmedAtIndex === t) {
          if (pv.type === 'high') lastHigh = pv;
          else lastLow = pv;
        }
      }
      if (!isClosedBar(bars[t])) continue;
      const avTime = closeTimeOf(bars[t], tf);
      const avEpoch = closeEpochOf(bars[t], tf);
      if (lastHigh && bars[t].close > lastHigh.price) {
        const kind = trend === 'down' ? 'CHoCH Bullish' : 'BOS Bullish';
        structure.push({ family: 'smc_bos_choch_fvg_ob', name: kind, direction: 'bullish', index: t, time: bars[t].time, openTime: bars[t].time, price: lastHigh.price, anchorIndex: lastHigh.index, anchorTime: lastHigh.time, availabilityIndex: t, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: trend === 'down' ? 82 : 76 });
        trend = 'up';
        lastHigh = null;
      } else if (lastLow && bars[t].close < lastLow.price) {
        const kind = trend === 'up' ? 'CHoCH Bearish' : 'BOS Bearish';
        structure.push({ family: 'smc_bos_choch_fvg_ob', name: kind, direction: 'bearish', index: t, time: bars[t].time, openTime: bars[t].time, price: lastLow.price, anchorIndex: lastLow.index, anchorTime: lastLow.time, availabilityIndex: t, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: trend === 'up' ? 82 : 76 });
        trend = 'down';
        lastLow = null;
      }
    }

    const fvgs = [];
    for (let i = 2; i <= maxIdx; i++) {
      if (!isClosedBar(bars[i])) continue;
      const c0 = bars[i - 2], c2 = bars[i];
      const avTime = closeTimeOf(c2, tf);
      const avEpoch = closeEpochOf(c2, tf);
      if (c2.low > c0.high) {
        let mitAt = null;
        for (let k = i + 1; k <= maxIdx; k++) if (bars[k].low <= (c2.low + c0.high) / 2) { mitAt = k; break; }
        fvgs.push({ family: 'smc_bos_choch_fvg_ob', name: 'Bullish FVG', direction: 'bullish', index: i, time: c2.time, openTime: c2.time, bottom: c0.high, top: c2.low, status: mitAt != null ? 'EXPIRED' : 'CONFIRMED', firstDiscoveredIndex: i, firstDiscoveredTime: avTime, statusUpdatedAtIndex: mitAt ?? i, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: mitAt != null ? 50 : 75 });
      } else if (c2.high < c0.low) {
        let mitAt = null;
        for (let k = i + 1; k <= maxIdx; k++) if (bars[k].high >= (c0.low + c2.high) / 2) { mitAt = k; break; }
        fvgs.push({ family: 'smc_bos_choch_fvg_ob', name: 'Bearish FVG', direction: 'bearish', index: i, time: c2.time, openTime: c2.time, bottom: c2.high, top: c0.low, status: mitAt != null ? 'EXPIRED' : 'CONFIRMED', firstDiscoveredIndex: i, firstDiscoveredTime: avTime, statusUpdatedAtIndex: mitAt ?? i, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: mitAt != null ? 50 : 75 });
      }
    }

    // Order blocks computed causally with running ATR range up to bar i
    const orderBlocks = [];
    for (let i = 14; i <= maxIdx; i++) {
      if (!isClosedBar(bars[i])) continue;
      let sumR = 0;
      for (let w = i - 14; w < i; w++) sumR += (bars[w].high - bars[w].low);
      const localAvgR = sumR / 14;
      const imp = bars[i];
      if ((imp.high - imp.low) < 1.5 * localAvgR) continue;
      const avTime = closeTimeOf(imp, tf);
      const avEpoch = closeEpochOf(imp, tf);
      if (imp.close > imp.open) {
        for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
          if (bars[j].close < bars[j].open) {
            orderBlocks.push({ family: 'smc_bos_choch_fvg_ob', name: 'Bullish OB', direction: 'bullish', index: j, time: bars[j].time, openTime: imp.time, top: bars[j].open, bottom: bars[j].close, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: 73 });
            break;
          }
        }
      } else if (imp.close < imp.open) {
        for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
          if (bars[j].close > bars[j].open) {
            orderBlocks.push({ family: 'smc_bos_choch_fvg_ob', name: 'Bearish OB', direction: 'bearish', index: j, time: bars[j].time, openTime: imp.time, top: bars[j].close, bottom: bars[j].open, availabilityIndex: i, availabilityTime: avTime, availabilityEpochSec: avEpoch, availabilityTimeBasis: 'BAR_CLOSE', status: 'CONFIRMED', heuristicScore: 73 });
            break;
          }
        }
      }
    }

    return { structure: structure.slice(-8), fvgs: fvgs.slice(-6), orderBlocks: orderBlocks.slice(-4), trend };
  }

  function detectClassical(bars, pivots, asOfIndex = null, tf = '1D') {
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    const eligible = pivots.filter((p) => p.confirmedAtIndex <= maxIdx);
    const out = [];
    const highs = eligible.filter((p) => p.type === 'high');
    const lows = eligible.filter((p) => p.type === 'low');

    if (highs.length >= 2) {
      const h1 = highs[highs.length - 2], h2 = highs[highs.length - 1];
      const relDiff = Math.abs(h1.price - h2.price) / Math.max(1, (h1.price + h2.price) / 2);
      if (h2.index - h1.index >= 4 && relDiff <= 0.035) {
        const valley = lows.filter((l) => l.index > h1.index && l.index < h2.index).sort((a, b) => a.price - b.price)[0];
        if (valley) {
          let confIdx = null, invIdx = null;
          for (let t = h2.confirmedAtIndex; t <= maxIdx; t++) {
            if (!isClosedBar(bars[t])) continue;
            if (bars[t].close < valley.price) { confIdx = t; break; }
            if (bars[t].close > Math.max(h1.price, h2.price) * 1.02) { invIdx = t; break; }
          }
          const st = confIdx !== null ? 'CONFIRMED' : (invIdx !== null ? 'INVALIDATED' : 'CANDIDATE');
          const avIdx = confIdx !== null ? confIdx : (invIdx !== null ? invIdx : h2.confirmedAtIndex);
          out.push({ family: 'classical_patterns', name: 'Double Top', direction: 'bearish', anchors: [h1, valley, h2], neckline: valley.price, status: st, firstDiscoveredIndex: h2.confirmedAtIndex, availabilityIndex: avIdx, openTime: bars[avIdx].time, availabilityTime: closeTimeOf(bars[avIdx], tf), availabilityEpochSec: closeEpochOf(bars[avIdx], tf), availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: st === 'CONFIRMED' ? 80 : 58 });
        }
      }
    }
    if (lows.length >= 2) {
      const l1 = lows[lows.length - 2], l2 = lows[lows.length - 1];
      const relDiff = Math.abs(l1.price - l2.price) / Math.max(1, (l1.price + l2.price) / 2);
      if (l2.index - l1.index >= 4 && relDiff <= 0.035) {
        const peak = highs.filter((h) => h.index > l1.index && h.index < l2.index).sort((a, b) => b.price - a.price)[0];
        if (peak) {
          let confIdx = null, invIdx = null;
          for (let t = l2.confirmedAtIndex; t <= maxIdx; t++) {
            if (!isClosedBar(bars[t])) continue;
            if (bars[t].close > peak.price) { confIdx = t; break; }
            if (bars[t].close < Math.min(l1.price, l2.price) * 0.98) { invIdx = t; break; }
          }
          const st = confIdx !== null ? 'CONFIRMED' : (invIdx !== null ? 'INVALIDATED' : 'CANDIDATE');
          const avIdx = confIdx !== null ? confIdx : (invIdx !== null ? invIdx : l2.confirmedAtIndex);
          out.push({ family: 'classical_patterns', name: 'Double Bottom', direction: 'bullish', anchors: [l1, peak, l2], neckline: peak.price, status: st, firstDiscoveredIndex: l2.confirmedAtIndex, availabilityIndex: avIdx, openTime: bars[avIdx].time, availabilityTime: closeTimeOf(bars[avIdx], tf), availabilityEpochSec: closeEpochOf(bars[avIdx], tf), availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: st === 'CONFIRMED' ? 80 : 58 });
        }
      }
    }
    if (highs.length >= 2 && lows.length >= 2) {
      const hA = highs[highs.length - 2], hB = highs[highs.length - 1];
      const lA = lows[lows.length - 2], lB = lows[lows.length - 1];
      const maxC = Math.max(hB.confirmedAtIndex, lB.confirmedAtIndex);
      if (maxC <= maxIdx && hB.price < hA.price && lB.price > lA.price) {
        out.push({ family: 'classical_patterns', name: 'Symmetrical Triangle', direction: 'neutral', anchors: [hA, lA, hB, lB], status: 'CANDIDATE', availabilityIndex: maxC, openTime: bars[maxC].time, availabilityTime: closeTimeOf(bars[maxC], tf), availabilityEpochSec: closeEpochOf(bars[maxC], tf), availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: 61 });
      }
    }
    return out;
  }

  // Strictly separates 4-point ABCD from 5-point XABCD Harmonic (Bat, Gartley, Butterfly, Crab)
  function detectAbcdAndHarmonics(bars, pivots, asOfIndex = null) {
    const maxIdx = asOfIndex != null ? Math.min(bars.length - 1, asOfIndex) : bars.length - 1;
    const eligible = pivots.filter((p) => p.confirmedAtIndex <= maxIdx);
    const results = [];

    for (let s = 0; s + 3 < eligible.length; s++) {
      const win = eligible.slice(s, s + 4);
      let alt = true;
      for (let q = 1; q < 4; q++) if (win[q].type === win[q - 1].type) alt = false;
      if (!alt) continue;
      const [A, B, C, D] = win;
      const ab = Math.abs(B.price - A.price), bc = Math.abs(C.price - B.price), cd = Math.abs(D.price - C.price);
      if (ab <= 0 || bc <= 0) continue;
      const rBc = bc / ab, rCd = cd / bc;
      if (rBc >= 0.36 && rBc <= 0.89 && rCd >= 1.1 && rCd <= 1.65) {
        results.push({ family: 'abcd_harmonic', name: 'ABCD 4-Titik', direction: A.type === 'high' ? 'bullish' : 'bearish', points: { A, B, C, D }, status: 'CONFIRMED', openTime: D.openTime, availabilityIndex: D.confirmedAtIndex, availabilityTime: D.availabilityTime, availabilityEpochSec: D.availabilityEpochSec, availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: 72 });
      }
    }

    const specs = { Gartley: { b: [0.618, 0.618], d: [0.786, 0.786] }, Bat: { b: [0.382, 0.5], d: [0.886, 0.886] }, Butterfly: { b: [0.786, 0.786], d: [1.272, 1.272] }, Crab: { b: [0.382, 0.618], d: [1.618, 1.618] } };
    const tol = 0.08;
    for (let s = 0; s + 4 < eligible.length; s++) {
      const win = eligible.slice(s, s + 5);
      let alt = true;
      for (let q = 1; q < 5; q++) if (win[q].type === win[q - 1].type) alt = false;
      if (!alt) continue;
      const [X, A, B, C, D] = win;
      const xa = Math.abs(A.price - X.price);
      if (xa <= 0) continue;
      const rB = Math.abs(A.price - B.price) / xa;
      const rD = Math.abs(A.price - D.price) / xa;
      for (const [name, rule] of Object.entries(specs)) {
        if (rB >= rule.b[0] * (1 - tol) && rB <= rule.b[1] * (1 + tol) && rD >= rule.d[0] * (1 - tol) && rD <= rule.d[1] * (1 + tol)) {
          results.push({ family: 'abcd_harmonic', name: 'Harmonic ' + name + ' (XABCD)', direction: X.type === 'low' ? 'bullish' : 'bearish', points: { X, A, B, C, D }, status: 'CONFIRMED', openTime: D.openTime, availabilityIndex: D.confirmedAtIndex, availabilityTime: D.availabilityTime, availabilityEpochSec: D.availabilityEpochSec, availabilityTimeBasis: 'BAR_CLOSE', heuristicScore: 74 });
        }
      }
    }
    return results.slice(-4);
  }

  function analyzeAll(candles, opts = {}) {
    const bars = Array.isArray(candles) ? candles : [];
    const k = opts.k || 3;
    const tf = opts.tf || '1D';
    const asOfIndex = opts.asOfIndex != null ? opts.asOfIndex : null;
    const activeSet = opts.activeFamilies instanceof Set ? opts.activeFamilies : null;
    const rsiSeries = Array.isArray(opts.rsiSeries) ? opts.rsiSeries : [];

    const pivots = detectPivots(bars, k, asOfIndex, tf);
    const zigzag = buildZigZag(pivots);
    const candlestick = detectCandlesticks(bars, asOfIndex, tf);
    const srLevels = detectSRLevelsCausal(bars, pivots, opts.maxSr || 4, asOfIndex, tf);
    const fib = detectAutoFibonacci(bars, pivots, asOfIndex, tf);
    const tg = detectTrendlineAndGaps(bars, pivots, asOfIndex, tf);
    const divergences = detectRsiDivergence(bars, pivots, rsiSeries, asOfIndex);
    const smc = detectSmc(bars, pivots, asOfIndex, tf);
    const classical = detectClassical(bars, pivots, asOfIndex, tf);
    const abcdHarmonic = detectAbcdAndHarmonics(bars, pivots, asOfIndex);

    const allLedger = [
      ...srLevels,
      ...(fib ? [fib] : []),
      ...tg.trendlines,
      ...tg.gaps.slice(-3),
      ...smc.structure,
      ...smc.fvgs.slice(-3),
      ...smc.orderBlocks.slice(-2),
      ...classical,
      ...abcdHarmonic,
      ...divergences,
      ...candlestick.slice(-6)
    ].map((item, idx) => ({ ...item, uid: `${item.family}-${item.name}-${item.availabilityIndex ?? idx}` }));

    const filteredLedger = activeSet
      ? allLedger.filter((x) => activeSet.has(x.family))
      : allLedger;

    filteredLedger.sort((a, b) => (b.availabilityIndex || 0) - (a.availabilityIndex || 0));

    return {
      families: PATTERN_FAMILIES,
      deferred: [
        { id: 'hns_wedge', reason: 'Head & Shoulders serta Rising/Falling Wedge ditandai PARTIAL/DEFERRED sampai kalibrasi simetri bahu selesai.' },
        { id: 'elliott_wave', reason: 'Elliott Wave multi-derajat DEFERRED karena tingkat subjektivitas tinggi.' }
      ],
      backtestReleaseBlockerNote: 'BR-06: Availability berbasis bar-close timestamp dan pemisahan firstDiscovered vs asOf score wajib dipakai oleh Evaluasi Historis.',
      pivots,
      zigzag,
      candlestick,
      srLevels,
      fibonacci: fib,
      trendlines: tg.trendlines,
      gaps: tg.gaps,
      divergences,
      smc,
      classical,
      abcdHarmonic,
      ledger: filteredLedger,
      allLedgerCount: allLedger.length
    };
  }

  return {
    PATTERN_FAMILIES,
    detectPivots,
    buildZigZag,
    detectCandlesticks,
    detectSRLevelsCausal,
    detectAutoFibonacci,
    detectTrendlineAndGaps,
    detectRsiDivergence,
    detectSmc,
    detectClassical,
    detectAbcdAndHarmonics,
    analyzeAll
  };
});
