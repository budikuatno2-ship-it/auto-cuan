'use strict';

/**
 * Authoritative Top 20 -> Three-Horizon -> Top 5 Lineage Evaluator (BLK-02 / 4R-B).
 *
 * Fail-closed invariants:
 *  1. Single authoritative parent Top 20 universe (<= 20 unique tickers).
 *  2. Out-of-Top-20 entries are rejected before ranking (`OUT_OF_PARENT_TOP20_UNIVERSE`).
 *  3. Preserves { ticker, signalId, snapshotId, parentSnapshotId, lineageRelation, horizon, scoreVersion }
 *     without inheriting timestamps/versions blindly across unrelated snapshots.
 *  4. Enforces publication metadata completeness, PIT cutoffs (publicationTimestamp <= evaluationTimestamp),
 *     non-future signal dates (ageDays >= 0), and unambiguous actionability BEFORE slice(0, 5).
 *  5. Never pads or forces 5 picks when fewer than 5 qualify.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const READY_STATUSES = new Set(['READY', 'ACTIVE', 'FINAL']);

function normTicker(raw) {
  return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9^]/g, '');
}

function computeAgeDays(signalAsOf, referenceAsOf) {
  if (!signalAsOf || !referenceAsOf) return null;
  const tSig = Date.parse(signalAsOf);
  const tRef = Date.parse(referenceAsOf);
  if (!Number.isFinite(tSig) || !Number.isFinite(tRef)) return null;
  return Math.round(((tRef - tSig) / DAY_MS) * 100) / 100;
}

function resolveEvalCutoffMs(referenceAsOf, explicitEvalTs) {
  if (explicitEvalTs != null && String(explicitEvalTs).trim() !== '') {
    const ms = Date.parse(String(explicitEvalTs));
    if (Number.isFinite(ms)) return ms;
  }
  if (referenceAsOf != null && /^\d{4}-\d{2}-\d{2}/.test(String(referenceAsOf))) {
    const raw = String(referenceAsOf).trim();
    const ms = raw.length > 10 ? Date.parse(raw) : Date.parse(`${raw.slice(0, 10)}T23:59:59.999+07:00`);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

function validatePublicationMetadata(meta, prefix, blockReasons, evalCutoffMs = null) {
  const m = meta && typeof meta === 'object' ? meta : {};
  const rawStatus = String(m.data_status ?? m.dataStatus ?? '').trim().toUpperCase();
  if (!rawStatus) {
    blockReasons.push(`${prefix}_PUBLICATION_STATUS_MISSING`);
  } else if (rawStatus === 'BLOCKED') {
    blockReasons.push(`${prefix}_DATA_STATUS_BLOCKED`);
  } else if (!READY_STATUSES.has(rawStatus)) {
    blockReasons.push(`${prefix}_PUBLICATION_STATUS_${rawStatus}`);
  }

  const eodComplete = m.eod_complete !== undefined ? m.eod_complete : m.eodComplete;
  if (eodComplete !== true) {
    blockReasons.push(eodComplete === false ? `${prefix}_EOD_INCOMPLETE` : `${prefix}_EOD_COMPLETENESS_MISSING`);
  }

  const top5Locked = m.top5_locked !== undefined ? m.top5_locked : m.top5Locked;
  if (top5Locked !== true) {
    blockReasons.push(top5Locked === false ? `${prefix}_LOCK_INACTIVE` : `${prefix}_LOCK_MISSING`);
  }

  if (m.snapshot_superseded === true || m.superseded === true) {
    blockReasons.push(`${prefix}_SNAPSHOT_SUPERSEDED`);
  }

  if (m.readiness != null && String(m.readiness).trim().toUpperCase() !== 'READY') {
    blockReasons.push(`${prefix}_READINESS_${String(m.readiness).trim().toUpperCase()}`);
  }

  const availability = String(m.availability ?? '').trim().toUpperCase();
  if (m.available === false || m.is_available === false || m.is_eod_final === false || (availability && availability !== 'AVAILABLE' && availability !== 'READY')) {
    blockReasons.push(`${prefix}_AVAILABILITY_INCOMPLETE`);
  }

  const pubTs = m.publicationTimestamp ?? m.publication_timestamp ?? m.publishedAt ?? m.published_at ?? m.locked_at ?? m.lockedAt ?? null;
  const effectiveCutoff = evalCutoffMs != null ? evalCutoffMs : m._evalCutoffMs;
  if (pubTs == null || String(pubTs).trim() === '') {
    blockReasons.push(`${prefix}_PUBLICATION_TIMESTAMP_MISSING`);
  } else if (!Number.isFinite(Date.parse(String(pubTs)))) {
    blockReasons.push(`${prefix}_PUBLICATION_TIMESTAMP_INVALID`);
  } else if (effectiveCutoff != null && Date.parse(String(pubTs)) > effectiveCutoff) {
    blockReasons.push(`${prefix}_FUTURE_PUBLICATION_TIMESTAMP`);
  }

  const availTs = m.availabilityTimestamp ?? m.availability_timestamp ?? m.availableAt ?? m.available_at ?? null;
  if (availTs != null && String(availTs).trim() !== '') {
    if (!Number.isFinite(Date.parse(String(availTs)))) {
      blockReasons.push(`${prefix}_AVAILABILITY_TIMESTAMP_INVALID`);
    } else if (effectiveCutoff != null && Date.parse(String(availTs)) > effectiveCutoff) {
      blockReasons.push(`${prefix}_FUTURE_AVAILABILITY_TIMESTAMP`);
    }
  }
}

function hasProvenCanonicalSnapshotLink(parentSnapId, candSnapId, horizonKey, row, bMeta, canonicalSnapshotLinks) {
  if (!parentSnapId || !candSnapId) return { proven: false, reason: 'MISSING_SNAPSHOT_FOR_LINEAGE_CHECK', relation: 'UNPROVEN' };

  const rowDeclaredParent = row.parent_snapshot_id || row.parentSnapshotId || null;
  if (rowDeclaredParent && rowDeclaredParent !== parentSnapId) {
    return { proven: false, reason: 'PARENT_SNAPSHOT_MISMATCH', relation: 'MISMATCH' };
  }
  if (candSnapId === parentSnapId) {
    return { proven: true, reason: null, relation: 'SAME_SNAPSHOT' };
  }

  const bucketDeclaredParent = bMeta?.parent_snapshot_id || bMeta?.parentSnapshotId || null;
  if (bucketDeclaredParent && bucketDeclaredParent !== parentSnapId) {
    return { proven: false, reason: 'BUCKET_PARENT_SNAPSHOT_MISMATCH', relation: 'MISMATCH' };
  }

  if (row.canonical_lineage_verified === false || row.canonicalLineageVerified === false || row.lineage_verified === false || row.lineageVerified === false || row.unproven_lineage === true) {
    return { proven: false, reason: 'CANDIDATE_SNAPSHOT_LINEAGE_MARKED_UNVERIFIED', relation: 'UNPROVEN' };
  }

  if (Array.isArray(canonicalSnapshotLinks)) {
    const matched = canonicalSnapshotLinks.find((link) => {
      if (!link || typeof link !== 'object') return false;
      const lp = link.parentSnapshotId || link.parent_snapshot_id || null;
      const lc = link.childSnapshotId || link.child_snapshot_id || link.snapshotId || link.snapshot_id || null;
      const lh = link.horizon || link.horizonKey || null;
      const verifiedOk = link.verified !== false && link.canonical !== false;
      return verifiedOk && lp === parentSnapId && lc === candSnapId && (!lh || lh === horizonKey);
    });
    if (matched) return { proven: true, reason: null, relation: 'PROVEN_CANONICAL_CROSS_HORIZON' };
  } else if (canonicalSnapshotLinks && typeof canonicalSnapshotLinks === 'object') {
    const byChild = canonicalSnapshotLinks[candSnapId];
    const byParent = canonicalSnapshotLinks[parentSnapId];
    if (byChild === parentSnapId) return { proven: true, reason: null, relation: 'PROVEN_CANONICAL_CROSS_HORIZON' };
    if (byChild && typeof byChild === 'object' && !Array.isArray(byChild)) {
      const lp = byChild.parentSnapshotId || byChild.parent_snapshot_id;
      if (lp === parentSnapId && byChild.verified !== false && byChild.canonical !== false && (!byChild.horizon || byChild.horizon === horizonKey)) {
        return { proven: true, reason: null, relation: 'PROVEN_CANONICAL_CROSS_HORIZON' };
      }
    }
    if (Array.isArray(byParent) && byParent.includes(candSnapId)) {
      return { proven: true, reason: null, relation: 'PROVEN_CANONICAL_CROSS_HORIZON' };
    }
  }

  const linkedParent = rowDeclaredParent || bucketDeclaredParent;
  const hasExplicitVerification = (
    row.canonical_lineage_verified === true ||
    row.canonicalLineageVerified === true ||
    row.lineage_verified === true ||
    row.lineageVerified === true ||
    row.canonical_cross_horizon_link === true ||
    bMeta?.canonical_lineage_verified === true ||
    bMeta?.canonicalLineageVerified === true ||
    bMeta?.canonical_cross_horizon_link === true
  );
  if (linkedParent === parentSnapId && hasExplicitVerification) {
    return { proven: true, reason: null, relation: 'PROVEN_CANONICAL_CROSS_HORIZON' };
  }

  return { proven: false, reason: 'CANDIDATE_SNAPSHOT_DIFFERS_WITHOUT_PROVEN_LINEAGE', relation: 'UNPROVEN' };
}

function checkRowEligibility(row, horizonKey, cfg = {}) {
  const ticker = normTicker(row?.ticker);
  const reasons = [];
  const signalId = row?.signal_id || row?.signalId || null;
  const snapshotId = row?.snapshot_id || row?.snapshotId || null;
  const scoreVersion = row?.score_version || row?.scoreVersion || null;

  if (!ticker) reasons.push('MISSING_TICKER');
  if (!signalId) reasons.push('MISSING_SIGNAL_ID');
  if (!snapshotId) reasons.push('MISSING_SNAPSHOT_ID');
  if (!scoreVersion) reasons.push('MISSING_SCORE_VERSION');

  const rowDataStatus = String(row?.data_status || row?.dataStatus || '').trim().toUpperCase();
  if (rowDataStatus === 'BLOCKED') {
    reasons.push('SNAPSHOT_DATA_BLOCKED');
  } else if (rowDataStatus && !READY_STATUSES.has(rowDataStatus)) {
    reasons.push(`ROW_DATA_STATUS_${rowDataStatus}`);
  }
  if (row?.eod_complete === false) reasons.push('EOD_INCOMPLETE');
  if (row?.top5_locked === false) reasons.push('TOP5_LOCK_INACTIVE');

  const actValues = [
    typeof row?.is_actionable === 'boolean' ? row.is_actionable : null,
    typeof row?.canonicalActionable === 'boolean' ? row.canonicalActionable : null,
    typeof row?.actionable === 'boolean' ? row.actionable : null
  ].filter((v) => v !== null);

  if (row?.is_actionable === false) reasons.push('IS_ACTIONABLE_FALSE');
  if (actValues.length === 0) {
    reasons.push('MISSING_ACTIONABILITY_STATUS');
  } else {
    const anyTrue = actValues.some((v) => v === true);
    const anyFalse = actValues.some((v) => v === false);
    if (anyTrue && anyFalse) reasons.push('CONFLICTING_ACTIONABILITY_FLAGS');
    if (anyFalse && (row?.canonicalReason || row?.block_reason || row?.is_actionable !== false)) {
      reasons.push(row?.canonicalReason || row?.block_reason || 'CANONICAL_NOT_ACTIONABLE');
    }
  }

  if (row?.readiness != null) {
    const rd = String(row.readiness).trim().toUpperCase();
    if (rd !== 'READY') {
      reasons.push(`READINESS_${rd || 'UNKNOWN'}`);
      if (actValues.some((v) => v === true)) reasons.push('CONFLICTING_ACTIONABILITY_FLAGS');
    }
  }

  const score = Number(row?.comparable_score ?? row?.normalized_score ?? row?.score);
  const minScore = cfg.minScore != null ? Number(cfg.minScore) : null;
  if (row?.score == null && row?.normalized_score == null && row?.comparable_score == null) {
    reasons.push('MISSING_SCORE');
  } else if (!Number.isFinite(score)) {
    reasons.push('MISSING_SCORE');
  } else if (minScore != null && score < minScore) {
    reasons.push(`SCORE_BELOW_MIN_${minScore}`);
  }

  const rawRr = row?.canonicalPlan?.rrRatio ?? row?.rr_ratio ?? row?.rr;
  const rr = rawRr != null ? Number(rawRr) : NaN;
  const minRr = cfg.minRr != null ? Number(cfg.minRr) : null;
  if (minRr != null && (!Number.isFinite(rr) || rr < minRr)) {
    reasons.push(`RR_BELOW_MIN_${minRr}`);
  }

  const sigDate = row?.as_of_date || row?.as_of || row?.signal_date || row?.date || row?.trade_date || null;
  if (cfg.referenceAsOf) {
    const ageDays = computeAgeDays(sigDate, cfg.referenceAsOf);
    if (ageDays == null) {
      reasons.push('MISSING_SIGNAL_DATE');
    } else if (ageDays < 0) {
      reasons.push(`FUTURE_DATED_SIGNAL_${sigDate}_GT_${cfg.referenceAsOf}`);
    } else if (cfg.maxAgeDays != null && ageDays > Number(cfg.maxAgeDays)) {
      reasons.push(`STALE_SIGNAL_AGE_${ageDays}D_GT_${cfg.maxAgeDays}D`);
    }

    if (row?.component_freshness && typeof row.component_freshness === 'object') {
      for (const [compKey, compVal] of Object.entries(row.component_freshness)) {
        if (compVal && compVal.as_of) {
          const compAge = computeAgeDays(compVal.as_of, cfg.referenceAsOf);
          if (compAge != null && compAge < 0) {
            reasons.push(`FUTURE_DATED_COMPONENT_${String(compKey).toUpperCase()}`);
          }
        }
        const compPub = compVal?.publicationTimestamp || compVal?.published_at || compVal?.availabilityTimestamp || compVal?.available_at || null;
        if (compPub && cfg.evalCutoffMs != null) {
          const cMs = Date.parse(String(compPub));
          if (Number.isFinite(cMs) && cMs > cfg.evalCutoffMs) {
            reasons.push(`FUTURE_PUBLICATION_COMPONENT_${String(compKey).toUpperCase()}`);
          }
        }
      }
    }
  }

  if (cfg.evalCutoffMs != null) {
    const rowPubTs = row?.publicationTimestamp ?? row?.publication_timestamp ?? row?.publishedAt ?? row?.published_at ?? null;
    if (rowPubTs != null && String(rowPubTs).trim() !== '') {
      const rpMs = Date.parse(String(rowPubTs));
      if (!Number.isFinite(rpMs) || rpMs > cfg.evalCutoffMs) reasons.push('FUTURE_PUBLICATION_TIMESTAMP_ROW');
    }
    const rowAvailTs = row?.availabilityTimestamp ?? row?.availability_timestamp ?? row?.availableAt ?? row?.available_at ?? null;
    if (rowAvailTs != null && String(rowAvailTs).trim() !== '') {
      const raMs = Date.parse(String(rowAvailTs));
      if (!Number.isFinite(raMs) || raMs > cfg.evalCutoffMs) reasons.push('FUTURE_AVAILABILITY_TIMESTAMP_ROW');
    }
    const rowExpiry = row?.expires_at ?? row?.expiresAt ?? null;
    if (rowExpiry != null && String(rowExpiry).trim() !== '') {
      const exMs = Date.parse(String(rowExpiry));
      if (Number.isFinite(exMs) && cfg.evalCutoffMs > exMs) reasons.push('EXPIRED_SIGNAL');
    }
  }

  if (cfg.lineageProven === false) {
    reasons.push(cfg.lineageReason || 'CANDIDATE_SNAPSHOT_DIFFERS_WITHOUT_PROVEN_LINEAGE');
  }

  return {
    ticker,
    signalId,
    snapshotId,
    horizon: horizonKey,
    scoreVersion,
    score: Number.isFinite(score) ? score : null,
    rrRatio: Number.isFinite(rr) ? rr : null,
    qualified: reasons.length === 0,
    rejectionReasons: Array.from(new Set(reasons))
  };
}

function evaluateCrossHorizonPipeline(input = {}) {
  const rawTop20 = Array.isArray(input.parentTop20) ? input.parentTop20 : [];
  const horizonBuckets = input.horizonBuckets && typeof input.horizonBuckets === 'object' ? input.horizonBuckets : {};
  const horizonOrder = Array.isArray(input.horizonOrder) ? input.horizonOrder : Object.keys(horizonBuckets);
  const horizonConfigs = input.horizonConfigs && typeof input.horizonConfigs === 'object' ? input.horizonConfigs : {};
  const snapshotMeta = input.snapshotMeta && typeof input.snapshotMeta === 'object' ? input.snapshotMeta : {};
  const referenceAsOf = input.referenceAsOf || snapshotMeta.as_of_date || null;
  const explicitEvalTs = input.evaluationTimestamp ?? snapshotMeta.evaluationTimestamp ?? snapshotMeta.evaluation_timestamp ?? null;
  const evalCutoffMs = resolveEvalCutoffMs(referenceAsOf, explicitEvalTs);
  const maxAgeDaysDefault = input.maxAgeDays != null ? Number(input.maxAgeDays) : null;
  const canonicalSnapshotLinks = input.canonicalSnapshotLinks || null;

  const blockReasons = [];
  validatePublicationMetadata(snapshotMeta, 'PARENT_TOP20', blockReasons, evalCutoffMs);

  const parentMap = new Map();
  const duplicateTop20Dropped = [];
  const overflowTop20Dropped = [];

  for (const rawRow of rawTop20) {
    const tk = normTicker(rawRow?.ticker);
    if (!tk) continue;
    if (parentMap.has(tk)) { duplicateTop20Dropped.push(tk); continue; }
    if (parentMap.size >= 20) { overflowTop20Dropped.push(tk); continue; }
    parentMap.set(tk, { ...rawRow, ticker: tk });
  }
  if (overflowTop20Dropped.length > 0) blockReasons.push('PARENT_TOP20_EXCEEDED_20_TRUNCATED');

  const excludedOutOfTop20 = [];
  const evaluatedEntries = [];
  const horizonSummary = [];
  const versionsSeen = new Set();
  const scalesSeen = new Set();
  const explicitContracts = new Set();
  const horizonsWithRows = new Set();
  let hasUnversionedBucketRow = false;

  for (const hKey of horizonOrder) {
    const bucket = horizonBuckets[hKey] || {};
    const bucketRows = Array.isArray(bucket.rows) ? bucket.rows : (Array.isArray(bucket) ? bucket : []);
    if (bucketRows.length > 0) horizonsWithRows.add(hKey);
    const bMeta = bucket.meta && typeof bucket.meta === 'object' ? bucket.meta : {};

    if (Object.keys(bMeta).length > 0) {
      validatePublicationMetadata(bMeta, `HORIZON_${String(hKey).toUpperCase()}`, blockReasons, evalCutoffMs);
    }

    const hCfgBase = {
      requireCanonicalPlan: input.requireCanonicalPlan !== false,
      referenceAsOf,
      evalCutoffMs,
      maxAgeDays: horizonConfigs[hKey]?.maxAgeDays !== undefined ? horizonConfigs[hKey].maxAgeDays : maxAgeDaysDefault,
      minScore: horizonConfigs[hKey]?.minScore ?? null,
      minRr: horizonConfigs[hKey]?.minRr ?? null
    };

    let inParentCount = 0;
    let qualifiedInBucket = 0;
    let outOfParentInBucket = 0;

    for (const row of bucketRows) {
      const tk = normTicker(row?.ticker);
      if (!tk) continue;
      if (!row.score_version && !row.scoreVersion) hasUnversionedBucketRow = true;

      if (!parentMap.has(tk)) {
        outOfParentInBucket++;
        excludedOutOfTop20.push({
          ticker: tk,
          horizon: hKey,
          signalId: row.signal_id || row.signalId || null,
          snapshotId: row.snapshot_id || row.snapshotId || null,
          reason: 'OUT_OF_PARENT_TOP20_UNIVERSE'
        });
        continue;
      }

      inParentCount++;
      const parentRow = parentMap.get(tk);
      const parentSnapId = parentRow.snapshot_id || parentRow.snapshotId || snapshotMeta.snapshot_id || null;
      const candSnapId = row.snapshot_id || row.snapshotId || bMeta.snapshot_id || bMeta.snapshotId || null;
      const candScoreVersion = row.score_version || row.scoreVersion || bMeta.score_version || bMeta.scoreVersion || null;
      const candScoreScale = row.score_scale || row.scoreScale || bMeta.score_scale || bMeta.scoreScale || 'legacy-uncalibrated';

      const lineageCheck = hasProvenCanonicalSnapshotLink(parentSnapId, candSnapId, hKey, row, bMeta, canonicalSnapshotLinks);

      if (candScoreVersion) versionsSeen.add(String(candScoreVersion));
      scalesSeen.add(String(candScoreScale));
      if (row.cross_horizon_comparable !== undefined) explicitContracts.add(Boolean(row.cross_horizon_comparable));
      else if (bMeta.cross_horizon_comparable !== undefined) explicitContracts.add(Boolean(bMeta.cross_horizon_comparable));
      else explicitContracts.add(false);

      const ev = checkRowEligibility(
        {
          ...row,
          ticker: tk,
          snapshot_id: candSnapId,
          parent_snapshot_id: parentSnapId,
          score_version: candScoreVersion,
          score_scale: candScoreScale
        },
        hKey,
        {
          ...hCfgBase,
          lineageProven: lineageCheck.proven,
          lineageReason: lineageCheck.reason
        }
      );
      if (ev.qualified) qualifiedInBucket++;

      evaluatedEntries.push({
        ...row,
        ticker: tk,
        signal_id: ev.signalId,
        snapshot_id: ev.snapshotId,
        parent_snapshot_id: parentSnapId,
        lineage_relation: lineageCheck.relation,
        horizon_bucket: hKey,
        horizon_label: horizonConfigs[hKey]?.label || row.horizon_label || hKey,
        score_version: ev.scoreVersion,
        score_scale: candScoreScale,
        comparable_score: ev.score,
        qualified: ev.qualified,
        rejection_reasons: ev.rejectionReasons
      });
    }

    horizonSummary.push({
      horizon: hKey,
      label: horizonConfigs[hKey]?.label || hKey,
      rawCount: bucketRows.length,
      inParentCount,
      outOfParentExcludedCount: outOfParentInBucket,
      qualifiedCount: qualifiedInBucket,
      rejectedCount: inParentCount - qualifiedInBucket
    });
  }

  const hasExplicitDisagreement = explicitContracts.has(false);
  const isCrossHorizonMultiBucket = horizonsWithRows.size > 1;
  const versionOrScaleMismatch = versionsSeen.size > 1 || scalesSeen.size > 1 || hasUnversionedBucketRow;
  const hasIncompatibleScales = isCrossHorizonMultiBucket && (
    input.crossHorizonComparable === false || hasExplicitDisagreement || versionOrScaleMismatch
  );
  if (hasIncompatibleScales) blockReasons.push('SCORE_SCALE_INCOMPATIBLE_ACROSS_HORIZONS');

  const bestByTicker = new Map();
  for (const item of evaluatedEntries) {
    const existing = bestByTicker.get(item.ticker);
    if (!existing) { bestByTicker.set(item.ticker, item); continue; }
    if (item.qualified && !existing.qualified) { bestByTicker.set(item.ticker, item); continue; }
    if (item.qualified === existing.qualified) {
      const sNew = Number(item.comparable_score ?? -Infinity);
      const sOld = Number(existing.comparable_score ?? -Infinity);
      if (sNew > sOld) bestByTicker.set(item.ticker, item);
    }
  }

  for (const [tk, parentRow] of parentMap.entries()) {
    if (!bestByTicker.has(tk)) {
      const ev = checkRowEligibility(parentRow, 'parent_top20', {
        requireCanonicalPlan: input.requireCanonicalPlan !== false,
        referenceAsOf,
        evalCutoffMs,
        maxAgeDays: maxAgeDaysDefault,
        lineageProven: true
      });
      bestByTicker.set(tk, {
        ...parentRow,
        ticker: tk,
        signal_id: ev.signalId,
        snapshot_id: ev.snapshotId,
        parent_snapshot_id: parentRow.snapshot_id || parentRow.snapshotId || snapshotMeta.snapshot_id || null,
        lineage_relation: 'PARENT_ONLY_UNBUCKETED',
        horizon_bucket: 'parent_top20',
        horizon_label: 'Parent Top 20 (Unbucketed)',
        score_version: ev.scoreVersion,
        comparable_score: ev.score,
        qualified: false,
        rejection_reasons: Array.from(new Set([...ev.rejectionReasons, 'NOT_IN_ACTIVE_HORIZON_BUCKET']))
      });
    }
  }

  const deduplicatedCandidates = Array.from(bestByTicker.values());
  const publicationBlocked = blockReasons.length > 0;

  const qualifiedCandidates = publicationBlocked ? [] : deduplicatedCandidates.filter((c) => c.qualified === true);
  qualifiedCandidates.sort((a, b) => {
    const scoreDiff = Number(b.comparable_score ?? 0) - Number(a.comparable_score ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    const rrDiff = Number(b.canonicalPlan?.rrRatio ?? b.rr_ratio ?? b.rr ?? 0) - Number(a.canonicalPlan?.rrRatio ?? a.rr_ratio ?? a.rr ?? 0);
    if (rrDiff !== 0) return rrDiff;
    return String(a.ticker).localeCompare(String(b.ticker));
  });

  const selectedPicks = qualifiedCandidates.slice(0, 5);
  const selectedTickers = new Set(selectedPicks.map((x) => x.ticker));
  const nonActionableCandidates = deduplicatedCandidates.filter((c) => !selectedTickers.has(c.ticker));

  const formatPick = (row, rankIdx = null) => ({
    ...row,
    rank: rankIdx,
    ticker: row.ticker,
    signalId: row.signal_id || null,
    snapshotId: row.snapshot_id || null,
    parentSnapshotId: row.parent_snapshot_id || null,
    lineageRelation: row.lineage_relation || null,
    horizon: row.horizon_bucket,
    scoreVersion: row.score_version || null,
    lineageMeta: {
      ticker: row.ticker,
      signalId: row.signal_id || null,
      snapshotId: row.snapshot_id || null,
      parentSnapshotId: row.parent_snapshot_id || null,
      lineageRelation: row.lineage_relation || null,
      horizon: row.horizon_bucket,
      scoreVersion: row.score_version || null,
      parentUniverseVerified: parentMap.has(row.ticker)
    }
  });

  const uniqueBlockReasons = Array.from(new Set(blockReasons));
  const dataStatus = publicationBlocked ? 'BLOCKED' : (selectedPicks.length > 0 ? 'QUALIFIED' : 'EMPTY_NO_QUALIFIED_SIGNALS');

  return {
    lineageVersion: 'fe01-parent-top20-fail-closed/v2.0',
    parentTop20Count: parentMap.size,
    crossHorizonPoolCount: deduplicatedCandidates.length,
    deduplicatedCount: deduplicatedCandidates.length,
    qualifiedCount: qualifiedCandidates.length,
    selectedCount: selectedPicks.length,
    excludedOutOfTop20Count: excludedOutOfTop20.length,
    excludedOutOfTop20,
    duplicateTop20DroppedCount: duplicateTop20Dropped.length,
    overflowTop20DroppedCount: overflowTop20Dropped.length,
    crossHorizonComparable: !hasIncompatibleScales,
    publicationBlocked,
    dataStatus,
    blockReasons: uniqueBlockReasons,
    horizonSummary,
    actionablePicks: selectedPicks.map((r, i) => formatPick(r, i + 1)),
    nonActionableCandidates: nonActionableCandidates.map((r) => formatPick(r, null)),
    deduplicatedTickers: deduplicatedCandidates.map((r) => r.ticker)
  };
}

module.exports = {
  evaluateCrossHorizonPipeline,
  computeAgeDays,
  checkRowEligibility
};
