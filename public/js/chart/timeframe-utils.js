/* Canonical IDX Timeframe, Timestamp & Session Boundary Normalization (CB-01, BR-02, BR-06, BR-07). */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACTimeframeUtils = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const CANONICAL_TFS = Object.freeze(['5m', '15m', '30m', '1H', '1D', '1W']);
  const INTRADAY_TFS = Object.freeze(['5m', '15m', '30m', '1H']);
  const FCA_SUSPENDED_TICKERS = Object.freeze(['MKNT', 'SBAT', 'TOPS', 'CNTX']);

  const TF_ALIASES = Object.freeze({
    '5m': '5m',
    '15m': '15m',
    '30m': '30m',
    '1h': '1H',
    '60m': '1H',
    '1d': '1D',
    '1w': '1W',
    '1wk': '1W'
  });

  const TF_DURATION_SEC = Object.freeze({
    '5m': 300,
    '15m': 900,
    '30m': 1800,
    '1H': 3600,
    '1D': 86400,
    '1W': 604800
  });

  function normalizeTimeframe(raw) {
    if (raw == null) return null;
    const key = String(raw).trim().toLowerCase();
    return TF_ALIASES[key] || null;
  }

  function isIntradayTf(raw) {
    const canon = normalizeTimeframe(raw);
    return canon ? INTRADAY_TFS.includes(canon) : false;
  }

  function barDurationSeconds(raw) {
    const canon = normalizeTimeframe(raw);
    return canon ? TF_DURATION_SEC[canon] : null;
  }

  function getWibParts(unixSec) {
    const d = new Date(Number(unixSec) * 1000);
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    const map = {};
    for (const p of fmt.formatToParts(d)) map[p.type] = p.value;
    const hh = Number(map.hour);
    const mm = Number(map.minute);
    const ss = Number(map.second);
    return {
      dateStr: `${map.year}-${map.month}-${map.day}`,
      hhmmStr: `${map.hour}:${map.minute}`,
      timeStr: `${map.hour}:${map.minute}:${map.second}`,
      weekday: map.weekday,
      hhmm: hh * 100 + mm,
      hhmmss: hh * 10000 + mm * 100 + ss
    };
  }

  // Official IDX regular market schedule (Mon-Thu vs Fri) + pre-open/pre-close/post-close.
  function classifyIdxSession(unixSec) {
    const p = getWibParts(unixSec);
    if (p.weekday === 'Sat' || p.weekday === 'Sun') {
      return { valid: false, tag: 'NON_TRADING_WEEKEND', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
    }
    const isFri = p.weekday === 'Fri';
    const hhmmss = p.hhmmss;
    if (hhmmss >= 84500 && hhmmss <= 85959) {
      return { valid: true, tag: 'PRE_OPEN', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
    }
    if (!isFri) {
      if (hhmmss >= 90000 && hhmmss <= 120000) return { valid: true, tag: 'SESI_1', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
      if (hhmmss > 120000 && hhmmss < 133000) return { valid: false, tag: 'LUNCH_BREAK', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
      if (hhmmss >= 133000 && hhmmss <= 154959) return { valid: true, tag: 'SESI_2', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
    } else {
      if (hhmmss >= 90000 && hhmmss <= 113000) return { valid: true, tag: 'SESI_1_JUMAT', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
      if (hhmmss > 113000 && hhmmss < 140000) return { valid: false, tag: 'LUNCH_BREAK_JUMAT', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
      if (hhmmss >= 140000 && hhmmss <= 154959) return { valid: true, tag: 'SESI_2', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
    }
    if (hhmmss >= 155000 && hhmmss <= 160159) return { valid: true, tag: 'PRE_CLOSE', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
    if (hhmmss >= 160200 && hhmmss <= 161500) return { valid: true, tag: 'POST_CLOSE', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
    return { valid: false, tag: 'OUT_OF_SESSION', dateStr: p.dateStr, hhmmStr: p.hhmmStr };
  }

  /**
   * BR-02: Native provider boundary classification without fabricating close duration.
   * Separates Friday 1H short session (11:00 -> 1800s), 16:00 WIB auction close boundary (duration unknown),
   * FCA periodic auction ticker boundary, and continuous session overlap vs normal bars.
   */
  function classifyProviderBoundary(unixSec, rawTf, isFca) {
    const tf = normalizeTimeframe(rawTf) || '1H';
    const nativeIntervalSec = barDurationSeconds(tf) || 3600;
    const p = getWibParts(unixSec);
    const ses = classifyIdxSession(unixSec);

    if (tf === '1D' || tf === '1W') {
      return {
        nativeIntervalSec,
        actualDurationSec: nativeIntervalSec,
        durationKnown: true,
        boundaryKind: isFca ? 'FCA_DAILY_AUCTION' : 'DAILY_EOD',
        sessionOverlap: false,
        candleFinality: 'CLOSED_FULL',
        barState: 'CLOSED_FULL',
        isFca: Boolean(isFca),
        sessionTag: ses.tag
      };
    }

    if (isFca) {
      return {
        nativeIntervalSec,
        actualDurationSec: null,
        durationKnown: false,
        boundaryKind: 'FCA_AUCTION_SLOT',
        sessionOverlap: true,
        candleFinality: 'CLOSED_AUCTION_BOUNDARY',
        barState: 'CLOSED_AUCTION_BOUNDARY',
        isFca: true,
        sessionTag: 'FCA_AUCTION'
      };
    }

    // 16:00 WIB bar in Yahoo 1h chart reflects closing/pre-close auction boundary (~15:50..16:15 WIB), not continuous 3600s
    if (p.hhmm >= 1550 && p.hhmm <= 1615) {
      return {
        nativeIntervalSec,
        actualDurationSec: null,
        durationKnown: false,
        boundaryKind: 'AUCTION_CLOSE_BOUNDARY',
        sessionOverlap: true,
        candleFinality: 'CLOSED_AUCTION_BOUNDARY',
        barState: 'CLOSED_AUCTION_BOUNDARY',
        isFca: false,
        sessionTag: ses.tag
      };
    }

    // Friday 11:00 on 1H ends at 11:30 WIB Friday lunch (actualDurationSec = 1800s); 5m/15m/30m at 11:00 fit inside 11:00..11:30
    if (p.weekday === 'Fri' && p.hhmm === 1100 && tf === '1H') {
      return {
        nativeIntervalSec,
        actualDurationSec: 1800,
        durationKnown: true,
        boundaryKind: 'FRIDAY_SESI1_CLOSE_SHORT',
        sessionOverlap: false,
        candleFinality: 'CLOSED_SHORT_SESSION',
        barState: 'CLOSED_SHORT_SESSION',
        isFca: false,
        sessionTag: ses.tag
      };
    }

    // Mon-Thu 12:00 boundary or Fri 11:30 boundary starts/straddles lunch transition if emitted at exact boundary
    if ((!isFca && p.weekday !== 'Fri' && p.hhmm === 1200) || (p.weekday === 'Fri' && p.hhmm === 1130)) {
      return {
        nativeIntervalSec,
        actualDurationSec: null,
        durationKnown: false,
        boundaryKind: 'LUNCH_BOUNDARY',
        sessionOverlap: true,
        candleFinality: 'CLOSED_BOUNDARY',
        barState: 'CLOSED_BOUNDARY',
        isFca: false,
        sessionTag: ses.tag
      };
    }

    // Normal continuous IDX intraday bar where open+nativeInterval falls before lunch or post-close
    const openMin = Math.floor(p.hhmm / 100) * 60 + (p.hhmm % 100);
    const intervalMin = nativeIntervalSec / 60;
    const endMin = openMin + intervalMin;
    const lunchStartMin = p.weekday === 'Fri' ? 11 * 60 + 30 : 12 * 60;
    const closeStartMin = 15 * 60 + 50;
    const straddlesLunch = openMin < lunchStartMin && endMin > lunchStartMin;
    const straddlesClose = openMin < closeStartMin && endMin > closeStartMin;

    if (straddlesLunch || straddlesClose) {
      const cappedMin = Math.min(straddlesLunch ? lunchStartMin : closeStartMin, endMin) - openMin;
      return {
        nativeIntervalSec,
        actualDurationSec: cappedMin > 0 ? cappedMin * 60 : null,
        durationKnown: cappedMin > 0,
        boundaryKind: straddlesLunch ? 'PRE_LUNCH_SHORT' : 'PRE_CLOSE_SHORT',
        sessionOverlap: true,
        candleFinality: 'CLOSED_SHORT_SESSION',
        barState: 'CLOSED_SHORT_SESSION',
        isFca: false,
        sessionTag: ses.tag
      };
    }

    return {
      nativeIntervalSec,
      actualDurationSec: nativeIntervalSec,
      durationKnown: true,
      boundaryKind: 'CONTINUOUS_REGULAR',
      sessionOverlap: false,
      candleFinality: 'CLOSED_FULL',
      barState: 'CLOSED_FULL',
      isFca: false,
      sessionTag: ses.tag
    };
  }

  // Handles Lightweight Charts BusinessDay objects, ISO date strings, and Unix epoch seconds cleanly.
  function normalizeChartTime(t) {
    if (typeof t === 'number' && Number.isFinite(t)) {
      const epochSec = t > 1e12 ? Math.floor(t / 1000) : Math.floor(t);
      const parts = getWibParts(epochSec);
      return { kind: 'unix', epochSec, dateKey: parts.dateStr, key: String(epochSec) };
    }
    if (t && typeof t === 'object' && Number.isFinite(t.year) && Number.isFinite(t.month) && Number.isFinite(t.day)) {
      const m = String(t.month).padStart(2, '0');
      const d = String(t.day).padStart(2, '0');
      const dateKey = `${t.year}-${m}-${d}`;
      const epochSec = Math.floor(Date.parse(dateKey + 'T09:00:00+07:00') / 1000);
      return { kind: 'business_day', epochSec, dateKey, key: dateKey };
    }
    if (typeof t === 'string' && /^\d{4}-\d{2}-\d{2}/.test(t.trim())) {
      const dateKey = t.trim().slice(0, 10);
      const epochSec = Math.floor(Date.parse(dateKey + 'T09:00:00+07:00') / 1000);
      return { kind: 'iso_date', epochSec, dateKey, key: dateKey };
    }
    return null;
  }

  /**
   * BR-06 & BR-07: Compute canonical bar close epoch seconds & timestamp representation.
   * For daily/weekly ISO dates, close occurs at IDX post-close 16:15:00+07:00 on that date (so 11:00 replay does NOT leak EOD!).
   */
  function getBarCloseEpochSec(bar, tf) {
    if (!bar) return null;
    if (typeof bar.closeTime === 'number' && Number.isFinite(bar.closeTime)) {
      return bar.closeTime;
    }
    if (typeof bar.time === 'number' && Number.isFinite(bar.time)) {
      const dur = typeof bar.durationSec === 'number' && bar.durationSec > 0
        ? bar.durationSec
        : (barDurationSeconds(tf) || 3600);
      return bar.time + dur;
    }
    const norm = normalizeChartTime(bar.time);
    if (!norm) return null;
    return Math.floor(Date.parse(norm.dateKey + 'T16:15:00+07:00') / 1000);
  }

  function formatWibTimestamp(t, intraday) {
    const norm = normalizeChartTime(t);
    if (!norm) return '-';
    if (!intraday || norm.kind !== 'unix') return norm.dateKey + ' WIB';
    const p = getWibParts(norm.epochSec);
    return `${p.dateStr} ${p.hhmmStr} WIB`;
  }

  return {
    CANONICAL_TFS,
    INTRADAY_TFS,
    FCA_SUSPENDED_TICKERS,
    normalizeTimeframe,
    isIntradayTf,
    barDurationSeconds,
    getWibParts,
    classifyIdxSession,
    classifyProviderBoundary,
    normalizeChartTime,
    getBarCloseEpochSec,
    formatWibTimestamp
  };
});
