'use strict';

/**
 * Canonical Trading Plan & IDX Tick Normalization Adapter (4R-B).
 * Single shared authority used across Dashboard Top 5, Screener, Chart Workstation, and Stock AI.
 */

const MIN_RR_THRESHOLD = 1.5;
const STALE_BASIS_DEVIATION_PCT = 25;
const MAX_SIGNAL_AGE_DAYS = 7;
const INACTIVE_LIFECYCLES = new Set([
  'EXPIRED', 'INVALIDATED', 'CLOSED', 'TP1_HIT', 'TP2_HIT', 'SL_HIT', 'SUPERSEDED', 'CANCELLED'
]);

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

function snapTick(price, isFca = false) {
  const t = idxTick(price, isFca);
  return Math.max(t, Math.round(Number(price) / t) * t);
}

function computeAdjustedLevels(entryLowRaw, entryHighRaw, slRaw, tp1Raw, tp2Raw, lastClose, isFca = false) {
  let entryLow = snapTick(entryLowRaw, isFca);
  let entryHigh = snapTick(entryHighRaw, isFca);
  if (entryLow > entryHigh) { const t = entryLow; entryLow = entryHigh; entryHigh = t; }
  let sl = snapTick(slRaw, isFca);
  if (sl >= entryLow) {
    const step = idxTick(entryLow, isFca);
    sl = Math.max(1, snapTick(entryLow - step, isFca));
  }
  const entryRef = (entryLow + entryHigh) / 2;
  const riskPerShare = Math.max(1, entryRef - sl);
  let tp1 = snapTick(tp1Raw, isFca);
  let tp2 = snapTick(tp2Raw, isFca);
  const rrRatio = Math.round(((tp1 - entryRef) / riskPerShare) * 100) / 100;
  const maxSlippagePct = Number.isFinite(lastClose) && lastClose > 0
    ? Math.round(((entryHigh - entryLow) / Math.max(1, entryLow)) * 10000) / 100
    : null;
  return { entryLow, entryHigh, sl, tp1, tp2, rrRatio, maxSlippagePct };
}

function evaluateCanonicalPlan(row, latest1DCandle, opts = {}) {
  const ticker = String(opts.ticker || row?.ticker || '').trim().toUpperCase().replace(/[^A-Z0-9^]/g, '');
  const tf = String(opts.tf || '1D').trim() || '1D';
  const mode = String(opts.mode || 'swing').trim().toLowerCase();
  const fcaSet = opts.fcaSuspendedSet instanceof Set ? opts.fcaSuspendedSet : new Set(['MKNT', 'SBAT', 'TOPS', 'CNTX']);
  const isFcaSuspended = fcaSet.has(ticker);

  if (ticker === 'IHSG' || ticker === '^JKSE') {
    return {
      ok: true,
      ticker,
      mode,
      timeframe: tf,
      planAvailable: false,
      actionable: false,
      sizingEnabled: false,
      isOfficialSsot: true,
      planType: 'CANONICAL_SSOT',
      actionabilityState: 'NON_TRADEABLE_INDEX',
      reason: 'INDEX_NON_TRADEABLE',
      lifecycleTag: 'INDEKS',
      isFcaSuspended: false,
      disclaimer: 'Indeks acuan (^JKSE) tidak memiliki sinyal BUY/SELL atau Rencana Trading.'
    };
  }

  if (isFcaSuspended) {
    return {
      ok: true,
      ticker,
      mode,
      timeframe: tf,
      planAvailable: false,
      actionable: false,
      sizingEnabled: false,
      isFca: true,
      isFcaSuspended: true,
      isOfficialSsot: true,
      planType: 'CANONICAL_SSOT',
      actionabilityState: 'BLOCKED',
      reason: 'FCA_SUSPENDED_BLOCKED',
      lifecycleTag: 'BLOCKED',
      disclaimer: 'Emiten berstatus suspensi / pantauan khusus tidak diizinkan untuk rencana entri baru.'
    };
  }

  if (mode === 'investor') {
    return {
      ok: true,
      ticker,
      mode,
      timeframe: tf,
      planAvailable: false,
      actionable: false,
      sizingEnabled: false,
      isOfficialSsot: true,
      planType: 'CANONICAL_SSOT',
      actionabilityState: 'INVESTOR_MODE_NO_SHORT_PLAN',
      reason: 'INVESTOR_MODE_NO_SHORT_PLAN',
      lifecycleTag: 'INVESTOR',
      isFcaSuspended: false,
      disclaimer: 'Mode Investor mengevaluasi fundamental & akumulasi jangka panjang tanpa Rencana Trading jangka pendek.'
    };
  }

  if (!row) {
    return {
      ok: true,
      ticker,
      mode,
      timeframe: tf,
      planAvailable: false,
      actionable: false,
      sizingEnabled: false,
      isOfficialSsot: true,
      planType: 'CANONICAL_SSOT',
      actionabilityState: 'PLAN_UNAVAILABLE',
      reason: 'NO_OFFICIAL_SCREENER_PLAN',
      lifecycleTag: 'NON-SINYAL',
      disclaimer: 'Emiten ini tidak berada dalam sinyal Screener Auto Cuan terbaru.'
    };
  }

  const rawEntryLow = Number(row.entry_low ?? row.entry2 ?? row.last_price ?? row.close);
  const rawEntryHigh = Number(row.entry_high ?? row.entry1 ?? row.max_entry ?? row.last_price ?? row.close);
  const rawSl = Number(row.sl ?? row.stop_loss);
  const rawTp1 = Number(row.tp1);
  const rawTp2 = Number(row.tp2 ?? rawTp1);

  if (![rawEntryLow, rawEntryHigh, rawSl, rawTp1].every((v) => Number.isFinite(v) && v > 0)) {
    return {
      ok: true,
      ticker,
      mode,
      timeframe: tf,
      planAvailable: false,
      actionable: false,
      sizingEnabled: false,
      isOfficialSsot: true,
      planType: 'CANONICAL_SSOT',
      actionabilityState: 'PLAN_UNAVAILABLE',
      reason: 'INCOMPLETE_LEVELS',
      lifecycleTag: 'TIDAK LENGKAP',
      disclaimer: 'Level Entry, SL, atau TP tidak lengkap atau bernilai null pada data sumber.'
    };
  }

  const isFca = row.is_fca === true || row.board === 'FCA';
  const rawSnapshotLevels = {
    entryLow: Math.min(rawEntryLow, rawEntryHigh),
    entryHigh: Math.max(rawEntryLow, rawEntryHigh),
    sl: rawSl,
    tp1: rawTp1,
    tp2: Number.isFinite(rawTp2) && rawTp2 > 0 ? rawTp2 : rawTp1,
    rrRatio: Number(row.rr || row.risk_reward || 0)
  };

  const marketClose = latest1DCandle ? Number(latest1DCandle.close) : null;
  const marketDate = latest1DCandle ? String(latest1DCandle.time || latest1DCandle.trade_date || '') : null;
  const adjustedExecutionLevels = computeAdjustedLevels(
    rawSnapshotLevels.entryLow,
    rawSnapshotLevels.entryHigh,
    rawSnapshotLevels.sl,
    rawSnapshotLevels.tp1,
    rawSnapshotLevels.tp2,
    marketClose,
    isFca
  );

  const signalDate = String(row.trade_date || row.as_of_date || row.as_of || row.date || row.session_date || '').slice(0, 10) || null;
  const lifecycleStatus = String(row.lifecycle_status || row.lifecycle || (row.signal_age_status || 'BARU')).toUpperCase();
  const readiness = String(row.canonical_readiness || row.readiness_status || row.readiness || row.status || '').toUpperCase();
  const publicationBlocked = Boolean(opts.publicationBlocked || row.data_status === 'BLOCKED' || row.snapshot_superseded === true || row.top5_locked === false);

  let basisDeviationPct = null;
  if (marketClose != null && rawSnapshotLevels.entryHigh > 0) {
    basisDeviationPct = Math.round((Math.abs(rawSnapshotLevels.entryHigh - marketClose) / marketClose) * 1000) / 10;
  }

  let signalAgeDays = null;
  if (signalDate && marketDate && /^\d{4}-\d{2}-\d{2}/.test(marketDate)) {
    const tSig = Date.parse(signalDate);
    const tMkt = Date.parse(marketDate.slice(0, 10));
    if (Number.isFinite(tSig) && Number.isFinite(tMkt)) {
      signalAgeDays = Math.round((tMkt - tSig) / (24 * 60 * 60 * 1000));
    }
  }

  let state = 'ACTIVE';
  let reason = 'OK';
  if (publicationBlocked) {
    state = 'BLOCKED';
    reason = opts.blockReason || 'PUBLICATION_BLOCKED';
  } else if (INACTIVE_LIFECYCLES.has(lifecycleStatus)) {
    state = lifecycleStatus.includes('INVALID') || lifecycleStatus === 'SL_HIT' ? 'INVALIDATED' : 'HISTORICAL';
    reason = `LIFECYCLE_${lifecycleStatus}`;
  } else if (readiness && readiness !== 'READY') {
    state = 'NOT_READY';
    reason = row.verdict_reason || `READINESS_${readiness}`;
  } else if (basisDeviationPct != null && basisDeviationPct > STALE_BASIS_DEVIATION_PCT) {
    state = 'BASIS_MISMATCH';
    reason = `PRICE_BASIS_DEVIATION_${basisDeviationPct}PCT_GT_${STALE_BASIS_DEVIATION_PCT}PCT`;
  } else if (signalAgeDays != null && signalAgeDays < 0) {
    state = 'STALE';
    reason = `FUTURE_SIGNAL_DATE_${signalDate}_GT_${marketDate}`;
  } else if (signalAgeDays != null && signalAgeDays > MAX_SIGNAL_AGE_DAYS) {
    state = 'STALE';
    reason = `SIGNAL_AGE_${signalAgeDays}D_GT_${MAX_SIGNAL_AGE_DAYS}D`;
  } else if (marketClose != null && marketClose <= adjustedExecutionLevels.sl) {
    state = 'INVALIDATED';
    reason = 'CLOSE_BELOW_STOP_LOSS';
  } else if (adjustedExecutionLevels.rrRatio < MIN_RR_THRESHOLD) {
    state = 'NOT_READY';
    reason = `RR_BELOW_${MIN_RR_THRESHOLD}`;
  }

  const actionable = state === 'ACTIVE';
  const signalId = row.signal_id || row.signalId || (row.snapshot_id ? `${row.snapshot_id}:${ticker}:${opts.horizonBucket || 'short_swing'}` : `SIG-${signalDate || 'EOD'}-${ticker}`);

  return {
    ok: true,
    ticker,
    mode,
    timeframe: tf,
    signalId,
    snapshotId: row.snapshot_id || row.snapshotId || null,
    horizon: opts.horizonBucket || row.horizon || 'short_swing',
    source: opts.sourceLabel || row.monitor_source || 'canonical_screener',
    as_of_date: signalDate,
    latestMarketDate: marketDate,
    latestMarketClose: marketClose,
    basisDeviationPct,
    signalAgeDays,
    score: row.score ?? row.daytrade_score ?? null,
    readiness: readiness || null,
    lifecycleTag: row.signal_age_label || row.signal_age_status || (actionable ? 'AKTIF' : state),
    planAvailable: true,
    isOfficialSsot: true,
    planType: 'CANONICAL_SSOT',
    actionabilityState: state,
    actionable,
    sizingEnabled: actionable,
    reason,
    isFca,
    isFcaSuspended: false,
    rawSnapshotLevels,
    adjustedExecutionLevels,
    entryLow: adjustedExecutionLevels.entryLow,
    entryHigh: adjustedExecutionLevels.entryHigh,
    sl: adjustedExecutionLevels.sl,
    tp1: adjustedExecutionLevels.tp1,
    tp2: adjustedExecutionLevels.tp2,
    rrRatio: adjustedExecutionLevels.rrRatio,
    maxSlippagePct: adjustedExecutionLevels.maxSlippagePct,
    disclaimer: actionable
      ? 'Rencana Trading resmi Auto Cuan siap dipantau sesuai batas entri & Stop Loss.'
      : `Status ${state} (${reason}). Kalkulator posisi dinonaktifkan untuk level usang/tertahan.`
  };
}

module.exports = {
  MIN_RR_THRESHOLD,
  STALE_BASIS_DEVIATION_PCT,
  idxTick,
  snapTick,
  computeAdjustedLevels,
  evaluateCanonicalPlan
};
