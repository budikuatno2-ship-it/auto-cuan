'use strict';

/**
 * Canonical Trading Plan SSOT Evaluator (R4B-02 Fail-Closed Hardened).
 * Never mutates invalid Stop Loss / TP levels into false ACTIVE plans; enforces
 * explicit readiness, actionability, provenance identity, latest candle check,
 * publication status, point-in-time cutoff, FCA/suspension, and IDX index rules.
 */

const fs = require('node:fs');
const path = require('node:path');

const MIN_RR_THRESHOLD = 1.5;
const STALE_BASIS_DEVIATION_PCT = 25;
const MAX_SIGNAL_AGE_DAYS = 7;
const INACTIVE_LIFECYCLES = new Set([
  'EXPIRED', 'INVALIDATED', 'CLOSED', 'TP1_HIT', 'TP2_HIT', 'SL_HIT', 'SUPERSEDED', 'CANCELLED'
]);
const FCA_SUSPENDED_TICKERS = new Set(['FREN', 'SRIL', 'ENVY', 'POLL', 'BOSS']);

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
  const n = Number(price);
  if (!Number.isFinite(n) || n <= 0) return null;
  const t = idxTick(n, isFca);
  return Math.max(t, Math.round(n / t) * t);
}

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function loadFcaSuspendedSet(rootDir) {
  const suspended = new Set(FCA_SUSPENDED_TICKERS);
  const dirs = [
    process.env.AUTO_CUAN_DATA_DIR,
    rootDir ? path.join(rootDir, 'data') : path.join(__dirname, '..', 'data')
  ].filter(Boolean);
  for (const dir of dirs) {
    const fcaPath = path.join(dir, 'fca-transition-2026-09-28.json');
    try {
      if (fs.existsSync(fcaPath)) {
        const parsed = JSON.parse(fs.readFileSync(fcaPath, 'utf8'));
        for (const tk of (parsed.suspended_as_of_status_date || [])) {
          if (tk) suspended.add(String(tk).trim().toUpperCase());
        }
        break;
      }
    } catch (_) {}
  }
  return suspended;
}

function buildBlockedResponse(base, state, reason, extra = {}) {
  return Object.assign({
    ok: true,
    planAvailable: false,
    actionable: false,
    sizingEnabled: false,
    isOfficialSsot: true,
    planType: 'CANONICAL_SSOT',
    actionabilityState: state,
    actionabilityReason: reason,
    reason
  }, base, extra);
}

const VALID_PUBLICATION_STATUSES = new Set([
  'FINAL_EOD', 'PUBLISHED', 'READY', 'VERIFIED_EOD', 'AVAILABLE'
]);
const ARCHIVE_PUBLICATION_STATUSES = new Set([
  'ARCHIVE_ONLY', 'HISTORICAL', 'HISTORICAL_BEHIND_EOD', 'EXPIRED', 'DRAFT', 'UNPUBLISHED'
]);

function evaluateCanonicalPlan(row, latest1DCandle, opts = {}) {
  const ticker = String(opts.ticker || row?.ticker || '').trim().toUpperCase().replace(/[^A-Z0-9^]/g, '');
  const tf = String(opts.tf || '1D').trim() || '1D';
  const mode = String(opts.mode || 'swing').trim().toLowerCase();
  const fcaSet = opts.fcaSuspendedSet || FCA_SUSPENDED_TICKERS;
  const isFcaSuspended = fcaSet.has(ticker) || Boolean(row && (row.is_fca || row.isFca)) || opts.isFca === true;
  const base = { ticker, mode, timeframe: tf };

  if (!ticker) {
    return buildBlockedResponse(base, 'PLAN_UNAVAILABLE', 'Kode emiten tidak valid atau kosong (fail-closed).', {
      reason: 'MISSING_TICKER',
      lifecycleTag: 'UNKNOWN',
      isFcaSuspended: false
    });
  }

  if (ticker === 'IHSG' || ticker === '^JKSE') {
    return buildBlockedResponse(base, 'NON_TRADEABLE_INDEX', 'Indeks acuan (^JKSE) tidak memiliki Rencana Trading BUY/SELL.', {
      lifecycleTag: 'INDEKS',
      isFcaSuspended: false,
      disclaimer: 'Indeks acuan (^JKSE) tidak memiliki sinyal BUY/SELL atau Rencana Trading.'
    });
  }

  if (isFcaSuspended) {
    return buildBlockedResponse(base, 'BLOCKED', 'Emiten berstatus suspensi / pantauan khusus tidak diizinkan untuk rencana entri baru.', {
      reason: 'FCA_SUSPENDED_BLOCKED',
      lifecycleTag: 'BLOCKED',
      isFca: true,
      isFcaSuspended: true
    });
  }

  if (mode === 'investor') {
    return buildBlockedResponse(base, 'INVESTOR_MODE_NO_SHORT_PLAN', 'Mode Investor memprioritaskan valuasi kuartalan dan tren 1D/1W tanpa target scalping pendek.', {
      lifecycleTag: String(row?.lifecycle_status || row?.signal_state || 'UNKNOWN').toUpperCase(),
      isFcaSuspended: false
    });
  }

  if (!row || typeof row !== 'object') {
    return buildBlockedResponse(base, 'PLAN_UNAVAILABLE', `Tidak ada Rencana Trading Screener resmi untuk emiten ${ticker}.`, {
      lifecycleTag: 'UNKNOWN',
      isFcaSuspended: false
    });
  }

  const rowTicker = row.ticker ? String(row.ticker).trim().toUpperCase().replace(/[^A-Z0-9^]/g, '') : '';
  if (rowTicker && rowTicker !== ticker) {
    return buildBlockedResponse(base, 'PLAN_UNAVAILABLE', `Ketidaksesuaian ticker sinyal (${rowTicker} != ${ticker}) ditolak secara fail-closed.`, {
      reason: 'TICKER_MISMATCH',
      lifecycleTag: 'UNKNOWN',
      isFcaSuspended: false
    });
  }

  const entryLow = numOrNull(row.entry_low != null ? row.entry_low : row.entryLow);
  const entryHigh = numOrNull(row.entry_high != null ? row.entry_high : (row.entryHigh != null ? row.entryHigh : row.max_entry));
  const stopLoss = numOrNull(row.sl != null ? row.sl : (row.stop_loss != null ? row.stop_loss : row.stopLoss));
  const tp1 = numOrNull(row.tp1 != null ? row.tp1 : row.tp);
  const tp2 = numOrNull(row.tp2);
  const isFca = Boolean(row.is_fca || row.isFca);

  const signalId = row.signal_id || row.signalId || (row.snapshot_id && row.row_content_digest
    ? `${row.snapshot_id}:${String(row.row_content_digest).slice(0, 12)}`
    : null);
  const snapshotId = row.snapshot_id || row.snapshotId || null;
  const lifecycleTag = String(row.lifecycle_status || row.signal_state || 'UNKNOWN').toUpperCase();
  const signalDate = row.as_of || row.trade_date || row.session_date || null;
  const sessionDate = row.session_date || row.trade_date || null;
  const rawPubStatus = opts.publicationStatus != null ? opts.publicationStatus : (row.publication_status != null ? row.publication_status : row.data_status);
  const publicationStatus = String(rawPubStatus || '').trim().toUpperCase() || null;
  const publicationTs = opts.publicationTimestamp || row.publication_timestamp || row.publicationTimestamp || row.published_at || row.publishedAt || null;
  const availabilityTs = opts.availabilityTimestamp || row.available_at || row.availability_timestamp || row.availabilityTimestamp || publicationTs || null;
  const rawExpiry = opts.expiresAt != null ? opts.expiresAt : (row.expires_at != null ? row.expires_at : (row.valid_until != null ? row.valid_until : null));
  const resolvedHorizon = opts.matchedBucket || opts.horizonBucket || row.horizon_bucket || row.horizon_key || row.holding_horizon || row.horizon_label || null;

  const provenance = {
    source: opts.sourceLabel || row.source || 'canonical-trade-plan',
    signalId,
    snapshotId,
    rowContentDigest: row.row_content_digest || null,
    signalDate,
    sessionDate,
    publicationStatus,
    publishedAt: publicationTs,
    availableAt: availabilityTs,
    expiresAt: rawExpiry,
    horizon: resolvedHorizon
  };

  // Never auto-adjust SL/TP when geometric level ordering is invalid
  if (
    entryLow === null || entryHigh === null || stopLoss === null || tp1 === null ||
    entryLow <= 0 || entryHigh < entryLow || stopLoss <= 0 || stopLoss >= entryLow || tp1 <= entryHigh ||
    (tp2 !== null && tp2 < tp1)
  ) {
    return buildBlockedResponse(base, 'PLAN_UNAVAILABLE', 'Level harga Trading Plan tidak valid atau terbalik (SL >= Entry atau TP1 <= Entry).', {
      reason: 'INVALID_PLAN_LEVELS',
      signalId,
      snapshotId,
      lifecycleTag,
      provenance
    });
  }

  const tickSize = numOrNull(row.tick_size) || idxTick(entryHigh, isFca);
  const riskAtMax = entryHigh - stopLoss;
  const rrTp1 = riskAtMax > 0 ? Math.round(((tp1 - entryHigh) / riskAtMax) * 100) / 100 : null;
  const rrTp2 = (tp2 !== null && riskAtMax > 0 && tp2 > entryHigh)
    ? Math.round(((tp2 - entryHigh) / riskAtMax) * 100) / 100
    : null;

  const latestMarketClose = latest1DCandle ? numOrNull(latest1DCandle.close) : null;
  const rawLatestDate = latest1DCandle && (latest1DCandle.time || latest1DCandle.date)
    ? String(latest1DCandle.time || latest1DCandle.date).slice(0, 10)
    : null;
  const hasValidCandleDate = Boolean(rawLatestDate && /^\d{4}-\d{2}-\d{2}$/.test(rawLatestDate) && Number.isFinite(Date.parse(rawLatestDate)));
  const latestMarketDate = hasValidCandleDate ? rawLatestDate : null;

  const priceBasis = {
    latestMarketClose,
    latestMarketDate,
    basisDeviationPct: (latestMarketClose && latestMarketClose > 0 && entryHigh > 0)
      ? Math.round((Math.abs(entryHigh - latestMarketClose) / latestMarketClose) * 1000) / 10
      : null
  };

  const hasValidSignalDate = Boolean(signalDate && /^\d{4}-\d{2}-\d{2}$/.test(String(signalDate).slice(0, 10)) && Number.isFinite(Date.parse(String(signalDate).slice(0, 10))));
  const hasValidSessionDate = Boolean(sessionDate && /^\d{4}-\d{2}-\d{2}$/.test(String(sessionDate).slice(0, 10)) && Number.isFinite(Date.parse(String(sessionDate).slice(0, 10))));
  const hasBasisMismatch = Boolean(priceBasis.basisDeviationPct !== null && priceBasis.basisDeviationPct >= STALE_BASIS_DEVIATION_PCT);
  const ageDays = (hasValidSignalDate && latestMarketDate)
    ? Math.round((Date.parse(latestMarketDate) - Date.parse(String(signalDate).slice(0, 10))) / 86400000)
    : null;
  const isDateAgedOut = Boolean(ageDays !== null && Math.abs(ageDays) > MAX_SIGNAL_AGE_DAYS);
  const cutoffDate = opts.referenceAsOf ? String(opts.referenceAsOf).slice(0, 10) : null;
  const pubMs = publicationTs ? Date.parse(publicationTs) : NaN;
  const hasValidPubTs = Boolean(publicationTs && Number.isFinite(pubMs));
  const availMs = availabilityTs ? Date.parse(availabilityTs) : NaN;
  const hasValidAvailTs = Boolean(!availabilityTs || Number.isFinite(availMs));

  const expStr = rawExpiry != null ? String(rawExpiry).trim() : '';
  const expMs = expStr ? (/^\d{4}-\d{2}-\d{2}$/.test(expStr) ? Date.parse(expStr + 'T23:59:59+07:00') : Date.parse(expStr)) : NaN;
  const hasInvalidExpiry = Boolean(expStr && !Number.isFinite(expMs));
  const refTimeMs = Number.isFinite(opts.evalCutoffMs)
    ? opts.evalCutoffMs
    : (Number.isFinite(opts.nowMs)
      ? opts.nowMs
      : (latestMarketDate ? Date.parse(latestMarketDate + 'T16:15:00+07:00') : Date.now()));
  const isExpired = Boolean(expStr && (hasInvalidExpiry || expMs < refTimeMs));

  const isFuturePitSignal = Boolean(
    (cutoffDate && hasValidSignalDate && String(signalDate).slice(0, 10) > cutoffDate) ||
    (opts.evalCutoffMs != null && hasValidPubTs && pubMs > opts.evalCutoffMs) ||
    (opts.evalCutoffMs != null && availabilityTs && Number.isFinite(availMs) && availMs > opts.evalCutoffMs)
  );
  const readinessUpper = String(row.readiness || '').trim().toUpperCase();
  const isStale = Boolean(
    !hasValidSignalDate ||
    !hasValidSessionDate ||
    (String(signalDate).slice(0, 10) !== String(sessionDate).slice(0, 10)) ||
    isDateAgedOut ||
    readinessUpper === 'NOT_READY'
  );

  const publicationBlocked = Boolean(
    opts.publicationBlocked === true ||
    publicationStatus === 'BLOCKED' ||
    row.eod_complete === false ||
    row.top5_locked === false ||
    row.snapshot_superseded === true
  );
  const isArchiveOnly = Boolean(publicationStatus && ARCHIVE_PUBLICATION_STATUSES.has(publicationStatus));
  const hasValidPublicationStatus = Boolean(publicationStatus && VALID_PUBLICATION_STATUSES.has(publicationStatus));
  const canonicalDisallowed = row.is_actionable === false || row.actionable === false;
  const hasExplicitActionability = row.is_actionable === true || row.actionable === true;
  const missingHorizon = !resolvedHorizon || (opts.expectedHorizon && String(resolvedHorizon) !== String(opts.expectedHorizon));
  const missingIdentity = !signalId || !snapshotId;

  let actionabilityState = 'ACTIVE';
  let actionabilityReason = 'Rencana memenuhi kontrak sesi aktif dan siap dihitung.';

  if (publicationBlocked) {
    actionabilityState = 'BLOCKED';
    actionabilityReason = opts.blockReason || row.blocked_reason || row.status_reason || 'Publikasi sinyal diblokir oleh engine canonical.';
  } else if (isArchiveOnly) {
    actionabilityState = 'ARCHIVE_ONLY';
    actionabilityReason = `Status publikasi canonical adalah ${publicationStatus} (arsip historis, bukan rencana aktif).`;
  } else if (isFuturePitSignal) {
    actionabilityState = 'FUTURE_SIGNAL_PIT_BLOCKED';
    actionabilityReason = `Sinyal (${signalDate || publicationTs}) melampaui batas Point-in-Time (${cutoffDate || opts.evalCutoffMs}).`;
  } else if (isExpired) {
    actionabilityState = 'EXPIRED';
    actionabilityReason = `Masa berlaku rencana trading (${expStr}) telah terlewati atau tidak valid.`;
  } else if (INACTIVE_LIFECYCLES.has(lifecycleTag)) {
    actionabilityState = lifecycleTag;
    actionabilityReason = `Siklus sinyal sudah berstatus ${lifecycleTag}, bukan setup aktif.`;
  } else if (canonicalDisallowed) {
    actionabilityState = readinessUpper === 'NOT_READY' ? 'NOT_READY' : 'INACTIVE';
    actionabilityReason = row.status_reason || 'Engine canonical menetapkan is_actionable = false (fail-closed).';
  } else if (!hasValidPublicationStatus) {
    actionabilityState = 'NOT_READY';
    actionabilityReason = `Status publikasi canonical tidak tersedia atau tidak valid (${publicationStatus || 'MISSING'}).`;
  } else if (missingIdentity) {
    actionabilityState = 'PLAN_UNAVAILABLE';
    actionabilityReason = 'Identitas canonical signal_id atau snapshot_id tidak lengkap (fail-closed).';
  } else if (!hasValidPubTs || !hasValidAvailTs) {
    actionabilityState = 'PLAN_UNAVAILABLE';
    actionabilityReason = 'Timestamp publikasi atau ketersediaan sinyal canonical tidak tersedia atau tidak valid (fail-closed).';
  } else if (!hasExplicitActionability) {
    actionabilityState = 'NOT_READY';
    actionabilityReason = 'Atribut actionability canonical belum tersedia atau tidak bernilai true (fail-closed).';
  } else if (readinessUpper !== 'READY') {
    actionabilityState = 'NOT_READY';
    actionabilityReason = `Status kesiapan canonical adalah ${row.readiness || 'MISSING'}, bukan READY (fail-closed).`;
  } else if (missingHorizon) {
    actionabilityState = 'NOT_READY';
    actionabilityReason = 'Metadata horizon rencana canonical tidak tersedia atau tidak cocok (fail-closed).';
  } else if (latestMarketClose === null || !hasValidCandleDate) {
    actionabilityState = 'PRICE_UNVERIFIED';
    actionabilityReason = 'Candle harian (1D) terkini atau tanggal candle tidak valid; keaktifan rencana tidak dapat diverifikasi (fail-closed).';
  } else if (hasBasisMismatch) {
    actionabilityState = 'BASIS_MISMATCH';
    actionabilityReason = `Penutupan ${latestMarketDate || '-'} (Rp ${latestMarketClose}) berbeda ${priceBasis.basisDeviationPct}% dari level sinyal (Rp ${entryHigh}).`;
  } else if (isStale) {
    actionabilityState = 'STALE';
    actionabilityReason = row.status_reason || `Tanggal sinyal (${signalDate || '-'}) tidak segar atau tidak cocok dengan tanggal sesi (${sessionDate || '-'}).`;
  } else if (latestMarketClose <= stopLoss) {
    actionabilityState = 'INVALIDATED';
    actionabilityReason = `Harga penutupan terakhir (Rp ${latestMarketClose}) menyentuh atau menembus Stop Loss (Rp ${stopLoss}).`;
  } else if (rrTp1 === null || rrTp1 < MIN_RR_THRESHOLD) {
    actionabilityState = 'NOT_READY';
    actionabilityReason = `Rasio R:R (${rrTp1 ?? '-'}x) di bawah batas minimum ${MIN_RR_THRESHOLD}x.`;
  }

  const actionable = actionabilityState === 'ACTIVE';
  const planAvailable = !missingIdentity && !publicationBlocked && !isArchiveOnly;
  const adjustedExecutionLevels = {
    entryExecTick: snapTick(entryHigh, isFca),
    stopLossTick: snapTick(stopLoss, isFca),
    tp1Tick: snapTick(tp1, isFca),
    tp2Tick: tp2 !== null && tp2 > 0 ? snapTick(tp2, isFca) : null,
    methodology: 'Pembulatan fraksi harga BEI terpisah dari level mentah SSOT (level canonical tidak diubah).'
  };

  return {
    ok: true,
    planAvailable,
    actionable,
    sizingEnabled: actionable,
    actionabilityState,
    actionabilityReason,
    lifecycleTag,
    publicationStatus,
    provenance,
    priceBasis,
    latestMarketClose,
    latestMarketDate,
    basisDeviationPct: priceBasis.basisDeviationPct,
    adjustedExecutionLevels,
    planType: 'CANONICAL_SSOT',
    isOfficialSsot: true,
    ticker,
    mode,
    timeframe: tf,
    horizonBucket: opts.matchedBucket || row.horizon_bucket || row.horizon_key || null,
    horizon: row.holding_horizon || row.horizon_label || null,
    signalId,
    snapshotId,
    rowContentDigest: row.row_content_digest || null,
    signalDate,
    sessionDate,
    scoreVersion: row.score_version || null,
    score: numOrNull(row.score),
    source: provenance.source,
    freshness: {
      readiness: row.readiness || null,
      isStale,
      ageDays,
      statusReason: row.status_reason || null,
      components: row.component_freshness || null
    },
    horizonMismatchWarning: ['5m', '15m', '30m', '1H', '1h'].includes(tf)
      ? `Rencana Harian/Swing SSOT (${row.holding_horizon || 'EOD'}) ditampilkan di atas chart intraday ${tf}. Level Entry/SL/TP identik dengan Screener.`
      : null,
    tickSize,
    isFca,
    isFcaSuspended: false,
    entryLow,
    entryHigh,
    entryMid: Math.round((entryLow + entryHigh) / 2),
    maxEntry: numOrNull(row.max_entry) || entryHigh,
    stopLoss,
    invalidationPrice: Math.max(1, stopLoss - tickSize),
    tp1,
    tp2,
    rrReported: numOrNull(row.rr) ?? rrTp1,
    rrTp1,
    rrTp2,
    maxHoldingLabel: row.holding_horizon || (row.holding_days_min && row.holding_days_max ? `${row.holding_days_min}-${row.holding_days_max} Hari` : null),
    disclaimer: 'Stop loss bukan jaminan kerugian maksimum pada kondisi gap-down, ARA/ARB, atau suspensi bursa.'
  };
}

module.exports = {
  MIN_RR_THRESHOLD,
  STALE_BASIS_DEVIATION_PCT,
  MAX_SIGNAL_AGE_DAYS,
  loadFcaSuspendedSet,
  idxTick,
  snapTick,
  evaluateCanonicalPlan
};
