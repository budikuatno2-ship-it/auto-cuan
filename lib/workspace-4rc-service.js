'use strict';

/**
 * 4R-C Financial Intelligence & Market Research Service (`lib/workspace-4rc-service.js`).
 * Powers Modules A-I exclusively from real Nov 27 VPS snapshot data (market.sqlite +
 * isolated data/ JSON archives). Zero synthetic fallbacks or mocked proxy metrics.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const LATEST_27NOV_DATA_DIR = 'D:/auto-cuan-data-27nov/data';

function getDataDirs() {
  const dirs = [];
  if (process.env.AUTO_CUAN_DATA_DIR) dirs.push(process.env.AUTO_CUAN_DATA_DIR);
  if (process.env.OFFLINE_MIRROR_ROOT) {
    dirs.push(path.join(process.env.OFFLINE_MIRROR_ROOT, 'data'));
  } else if (fs.existsSync(LATEST_27NOV_DATA_DIR)) {
    dirs.push(LATEST_27NOV_DATA_DIR);
  }
  dirs.push(path.join(ROOT_DIR, 'data'));
  return dirs;
}

function readJsonFromDataDirs(relPath) {
  for (const dir of getDataDirs()) {
    const full = path.join(dir, relPath);
    if (fs.existsSync(full)) {
      try {
        return { ok: true, path: full, data: JSON.parse(fs.readFileSync(full, 'utf8')) };
      } catch (_) {}
    }
  }
  const cfgFull = path.join(ROOT_DIR, 'config', path.basename(relPath));
  if (fs.existsSync(cfgFull)) {
    try {
      return { ok: true, path: cfgFull, data: JSON.parse(fs.readFileSync(cfgFull, 'utf8')) };
    } catch (_) {}
  }
  return { ok: false, path: null, data: null };
}

function findSubdirInDataDirs(subName) {
  for (const dir of getDataDirs()) {
    const full = path.join(dir, subName);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string') {
    const cleaned = v.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

let _ownershipCache = null;
function loadOwnershipMap() {
  const res = readJsonFromDataDirs(path.join('insider-network', 'ownership_active.json'));
  if (!res.ok || !Array.isArray(res.data)) {
    return { list: [], byTicker: new Map(), asOf: null };
  }
  const st = fs.statSync(res.path);
  const sig = `${res.path}|${st.size}:${st.mtimeMs}`;
  if (_ownershipCache && _ownershipCache.sig === sig) return _ownershipCache.val;

  const byTicker = new Map();
  let asOf = null;
  for (const item of res.data) {
    if (!item || !item.ticker) continue;
    const tk = String(item.ticker).trim().toUpperCase();
    if (!asOf && item.as_of) asOf = String(item.as_of).slice(0, 10);
    const invs = Array.isArray(item.investors) ? item.investors : [];
    let top1Pct = null;
    for (const inv of invs) {
      const p = numOrNull(inv && inv.percentage);
      if (p !== null && (top1Pct === null || p > top1Pct)) top1Pct = p;
    }
    const enriched = Object.assign({}, item, {
      ticker: tk,
      top1HolderPct: top1Pct,
      investorCount: invs.length
    });
    byTicker.set(tk, enriched);
  }
  const val = { list: Array.from(byTicker.values()), byTicker, asOf };
  _ownershipCache = { sig, val };
  return val;
}

function loadMarketStructureOverrides() {
  const res = readJsonFromDataDirs('market-structure-manual-overrides.json');
  const map = new Map();
  const rows = res.ok && res.data && Array.isArray(res.data.rows) ? res.data.rows : [];
  for (const r of rows) {
    if (!r || !r.ticker) continue;
    map.set(String(r.ticker).trim().toUpperCase(), r);
  }
  return { rows, byTicker: map };
}

function resolveHscStatus(top1Pct, freeFloatPct) {
  if (top1Pct !== null && Number.isFinite(top1Pct)) {
    return top1Pct >= 50 ? 'CONCENTRATED' : 'DISPERSED';
  }
  if (freeFloatPct !== null && Number.isFinite(freeFloatPct)) {
    return freeFloatPct < 15 ? 'CONCENTRATED_EST' : 'DISPERSED_EST';
  }
  return 'UNKNOWN';
}

function normalizeActionType(rawAct) {
  const a = String(rawAct || '').trim().toUpperCase();
  if (!a) return { code: 'UNKNOWN', label: 'Tidak Diketahui' };
  if (a === 'BUY') return { code: 'BUY', label: 'Pembelian' };
  if (a === 'SELL') return { code: 'SELL', label: 'Penjualan' };
  if (a === 'TRANSFER') return { code: 'TRANSFER', label: 'Pengalihan' };
  if (a === 'CAPITAL_REDUCTION') return { code: 'CAPITAL_REDUCTION', label: 'Pengurangan Modal' };
  return { code: a, label: a };
}

function cleanPctStr(val) {
  if (val == null) return null;
  return String(val).replace(/^--+/, '-').trim();
}

function classifyKseiRole(pctRaw, explicitCat, evidenceMeta = {}) {
  const cat = String(explicitCat || '').trim().toLowerCase();
  const pct = numOrNull(pctRaw);
  const isExplicitNonCtrl = Boolean(
    evidenceMeta?.isController === false ||
    /\bnon[-\s_]?pengendali\b/i.test(cat) ||
    /\bbukan\s+pengendali\b/i.test(cat) ||
    /\bnon[-\s_]?controller\b/i.test(cat)
  );
  const hasExplicitControlCat = !isExplicitNonCtrl && /\b(pengendali|controller|beneficial[\s_-]?owner|ubo)\b/i.test(cat);
  const hasExplicitCtrlMeta = !isExplicitNonCtrl && (
    evidenceMeta?.isController === true ||
    Boolean(evidenceMeta?.controlEvidence) ||
    Boolean(evidenceMeta?.uboEvidence)
  );
  const isAffiliate = /\b(afiliasi|affiliate|direksi|komisaris)\b/i.test(cat) || Boolean(evidenceMeta?.isAffiliate);

  let ownershipBracket = 'UNKNOWN';
  let ownershipBracketLabel = 'Persentase Tidak Diketahui';
  if (pct !== null && Number.isFinite(pct) && pct >= 0) {
    if (pct >= 20) {
      ownershipBracket = 'GE_20';
      ownershipBracketLabel = 'Kepemilikan >=20%';
    } else if (pct >= 5) {
      ownershipBracket = 'GE_5_LT_20';
      ownershipBracketLabel = 'Kepemilikan >=5% (5%-19,99%)';
    } else {
      ownershipBracket = 'LT_5';
      ownershipBracketLabel = 'Kepemilikan Tercatat <5%';
    }
  }

  if (hasExplicitCtrlMeta || hasExplicitControlCat) {
    const isUbo = Boolean(evidenceMeta?.uboEvidence) || /\b(beneficial[\s_-]?owner|ubo)\b/i.test(cat);
    const provenance = evidenceMeta?.uboEvidence
      ? 'UBO_EVIDENCE'
      : (evidenceMeta?.controlEvidence ? 'CONTROL_EVIDENCE' : (evidenceMeta?.isController === true ? 'METADATA_FLAG' : 'EXPLICIT_CATEGORY'));
    return {
      entityRole: 'controller',
      isController: true,
      isBeneficialOwner: isUbo,
      isAffiliate,
      provenance,
      ownershipBracket,
      ownershipBracketLabel,
      entityRoleLabel: isUbo ? 'Beneficial Owner / Pengendali Terverifikasi' : 'Pengendali Terverifikasi',
      relationType: 'CONTROLLER_KSEI',
      relationPrefix: isUbo ? 'UBO / Pengendali' : 'Pengendali (Terverifikasi)'
    };
  }

  if (isExplicitNonCtrl) {
    return {
      entityRole: isAffiliate ? 'affiliate_non_controller' : 'non_controller',
      isController: false,
      isBeneficialOwner: false,
      isAffiliate,
      provenance: 'EXPLICIT_NON_CONTROLLER',
      ownershipBracket,
      ownershipBracketLabel,
      entityRoleLabel: `Non-Pengendali (${ownershipBracketLabel})`,
      relationType: ownershipBracket === 'GE_20' ? 'OWNERSHIP_GE_20' : (ownershipBracket === 'GE_5_LT_20' ? 'OWNERSHIP_GE_5' : (ownershipBracket === 'LT_5' ? 'OWNERSHIP_LT_5' : 'OWNERSHIP_UNKNOWN')),
      relationPrefix: `Non-Pengendali · ${ownershipBracketLabel}`
    };
  }

  if (isAffiliate) {
    return {
      entityRole: 'affiliate',
      isController: false,
      isBeneficialOwner: false,
      isAffiliate: true,
      provenance: 'EXPLICIT_AFFILIATE',
      ownershipBracket,
      ownershipBracketLabel,
      entityRoleLabel: `Afiliasi (${ownershipBracketLabel})`,
      relationType: ownershipBracket === 'GE_20' ? 'OWNERSHIP_GE_20' : (ownershipBracket === 'GE_5_LT_20' ? 'OWNERSHIP_GE_5' : 'AFFILIATE_RELATION'),
      relationPrefix: `Afiliasi · ${ownershipBracketLabel}`
    };
  }

  if (ownershipBracket === 'GE_20') {
    return {
      entityRole: 'major_holder_ge20',
      isController: false,
      isBeneficialOwner: false,
      isAffiliate: false,
      provenance: 'PERCENTAGE_ONLY_UNVERIFIED_CONTROL',
      ownershipBracket,
      ownershipBracketLabel,
      entityRoleLabel: 'Kepemilikan >=20% (Non-Pengendali / Belum Ada Bukti UBO)',
      relationType: 'OWNERSHIP_GE_20',
      relationPrefix: 'Kepemilikan >=20%'
    };
  }
  if (ownershipBracket === 'GE_5_LT_20') {
    return {
      entityRole: 'substantial_holder',
      isController: false,
      isBeneficialOwner: false,
      isAffiliate: false,
      provenance: 'PERCENTAGE_BRACKET',
      ownershipBracket,
      ownershipBracketLabel,
      entityRoleLabel: 'Pemegang Saham >=5% (5%-19,99%)',
      relationType: 'OWNERSHIP_GE_5',
      relationPrefix: 'Kepemilikan >=5%'
    };
  }
  if (ownershipBracket === 'LT_5') {
    return {
      entityRole: 'minority_holder',
      isController: false,
      isBeneficialOwner: false,
      isAffiliate: false,
      provenance: 'PERCENTAGE_BRACKET',
      ownershipBracket,
      ownershipBracketLabel,
      entityRoleLabel: 'Kepemilikan Tercatat <5%',
      relationType: 'OWNERSHIP_LT_5',
      relationPrefix: 'Kepemilikan <5%'
    };
  }
  return {
    entityRole: 'unknown_holder',
    isController: false,
    isBeneficialOwner: false,
    isAffiliate: false,
    provenance: 'MISSING_PERCENTAGE_AND_ROLE',
    ownershipBracket: 'UNKNOWN',
    ownershipBracketLabel: 'Persentase Tidak Diketahui',
    entityRoleLabel: 'Pemegang Saham (Status & Porsi Belum Diketahui)',
    relationType: 'OWNERSHIP_UNKNOWN',
    relationPrefix: 'Porsi Belum Diketahui'
  };
}

let _insidersCache = null;
function loadDeduplicatedInsiders(readSqliteSafe) {
  const dbSig = process.env.AUTO_CUAN_MARKET_DB || '';
  const sig = `${getDataDirs().join('|')}|${dbSig}`;
  if (_insidersCache && _insidersCache.sig === sig && (Date.now() - _insidersCache.at < 30000)) {
    return _insidersCache.rows;
  }
  // Iterate ALL snapshot rows across dates and deduplicate by immutable transaction content identity
  // so earlier valid transactions superseded out of a rolling 15-item snapshot window are preserved.
  const allRows = readSqliteSafe((db) => {
    return db.prepare("SELECT row_key, row_json FROM market_rows WHERE table_name = 'arjum_insiders' ORDER BY row_key ASC").all();
  }, []);

  const seenTx = new Map();
  const deduped = [];
  for (const r of allRows) {
    const parts = String(r.row_key || '').trim().split(/\s+/);
    const tk = (parts[0] || '').toUpperCase();
    const snapDate = parts[1] || null;
    if (!tk) continue;
    let parsed = null;
    try { parsed = JSON.parse(r.row_json); } catch (_) { continue; }
    const items = Array.isArray(parsed?.items) ? parsed.items : (Array.isArray(parsed) ? parsed : []);
    for (const raw of items) {
      if (!raw || typeof raw !== 'object') continue;
      const actor = String(raw.name || raw.insider_name || '').trim();
      const dt = String(raw.date || raw.trade_date || '').slice(0, 10);
      const act = normalizeActionType(raw.action_type || raw.action);
      const prevVal = String(raw.previous_value ?? raw.shares_before ?? '').trim();
      const currVal = String(raw.current_value ?? raw.shares_after ?? '').trim();
      const chg = numOrNull(raw.changes ?? raw.shares_change ?? raw.shares);
      const extId = raw.id || raw.tx_id || raw.reference_id || null;
      const key = extId
        ? `${tk}|ID:${String(extId).trim()}`
        : `${tk}|${actor.replace(/\s+/g, ' ').toUpperCase()}|${dt}|${act.code}|${prevVal}|${currVal}|${chg ?? ''}`;
      if (seenTx.has(key)) {
        const existing = seenTx.get(key);
        if (snapDate && (!existing.snapshot_date || snapDate > existing.snapshot_date)) {
          existing.snapshot_date = snapDate;
        }
        continue;
      }
      const entryObj = {
        txId: `TX-${deduped.length + 1}`,
        dedupKey: key,
        ticker: tk,
        insider_name: actor || 'Tidak Tercatat',
        name: actor || 'Tidak Tercatat',
        date: dt || null,
        action_type: act.code,
        actionLabel: act.label,
        nationality: raw.nationality === 'local' ? 'Domestik' : (raw.nationality === 'foreign' ? 'Asing' : (raw.nationality || '—')),
        position: raw.position || raw.role || 'Direksi / Komisaris / Pemegang Saham >=5%',
        broker: raw.broker || null,
        shares_before: numOrNull(prevVal),
        shares_after: numOrNull(currVal),
        shares_change: chg,
        previous_percentage: cleanPctStr(raw.previous_percentage),
        shares_after_percentage: cleanPctStr(raw.current_percentage ?? raw.shares_after_percentage),
        pct_change: cleanPctStr(raw.changes_percentage ?? raw.pct_change),
        snapshot_date: snapDate || null
      };
      seenTx.set(key, entryObj);
      deduped.push(entryObj);
    }
  }
  deduped.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.ticker.localeCompare(b.ticker) || a.txId.localeCompare(b.txId));
  _insidersCache = { sig, at: Date.now(), rows: deduped };
  return deduped;
}

function listAvailableDirTickers(subDirName) {
  const dir = findSubdirInDataDirs(subDirName);
  if (!dir) return [];
  try {
    return fs.readdirSync(dir)
      .filter((f) => /^[A-Z0-9]{1,6}\.json$/.test(f))
      .map((f) => f.replace(/\.json$/, ''))
      .sort();
  } catch (_) {
    return [];
  }
}

function listAvailableBrokers() {
  const dir = findSubdirInDataDirs('broker-hunter-indexes');
  if (!dir) return [];
  try {
    const codes = new Set();
    for (const f of fs.readdirSync(dir)) {
      const m = /^([A-Z0-9]{1,4})-1d\.json$/.exec(f);
      if (m) codes.add(m[1]);
    }
    return Array.from(codes).sort();
  } catch (_) {
    return [];
  }
}

function parseQuarterLabel(label) {
  const m = /^Q([1-4])\s+(\d{4})$/i.exec(String(label || '').trim());
  if (!m) return null;
  return { q: Number(m[1]), year: Number(m[2]) };
}

function isStrictConsecutive4Q(periods) {
  if (!Array.isArray(periods) || periods.length < 4) return false;
  const parsed = periods.slice(0, 4).map(parseQuarterLabel);
  if (parsed.some((p) => !p)) return false;
  for (let i = 0; i < 3; i++) {
    const cur = parsed[i];
    const nxt = parsed[i + 1];
    const expectedYear = cur.q === 1 ? cur.year - 1 : cur.year;
    const expectedQ = cur.q === 1 ? 4 : cur.q - 1;
    if (nxt.year !== expectedYear || nxt.q !== expectedQ) return false;
  }
  return true;
}

function buildSafeTtmSummary(finStmt) {
  const q = finStmt?.quarterly || null;
  const a = finStmt?.annual || null;
  if (!q || !Array.isArray(q.periods) || !q.periods.length) {
    return { ttmMethod: 'UNAVAILABLE', latestPeriod: null, metrics: {} };
  }
  const qPeriods = q.periods;
  const latestParsed = parseQuarterLabel(qPeriods[0]);
  const aPeriods = Array.isArray(a?.periods) ? a.periods : [];
  const qCurrency = String(q.currency || finStmt?.currency || 'IDR').toUpperCase();
  const aCurrency = String(a?.currency || finStmt?.currency || 'IDR').toUpperCase();
  const qUnit = String(q.unit || finStmt?.unit || 'M').toUpperCase();
  const aUnit = String(a?.unit || finStmt?.unit || 'M').toUpperCase();
  const currencyCompatible = qCurrency === aCurrency && qUnit === aUnit;
  const qBasisDefault = String(q.period_basis || q.basis || finStmt?.period_basis || 'STANDALONE').toUpperCase();
  const isRestated = Boolean(q.restated || a?.restated || finStmt?.restated);
  const consecutive4 = isStrictConsecutive4Q(qPeriods);

  let mode = 'UNAVAILABLE';
  let curYtdIdx = [];
  let prevYtdIdx = [];
  let prevFyIdx = -1;

  if (consecutive4) {
    mode = 'CONSECUTIVE_4Q';
  } else if (latestParsed && latestParsed.q >= 1 && latestParsed.q <= 3 && currencyCompatible) {
    const prevYear = latestParsed.year - 1;
    prevFyIdx = aPeriods.findIndex((p) => String(p).trim().toUpperCase() === `FY ${prevYear}`);
    if (prevFyIdx >= 0) {
      let okBridge = true;
      for (let qn = 1; qn <= latestParsed.q; qn++) {
        const ci = qPeriods.findIndex((p) => String(p).trim().toUpperCase() === `Q${qn} ${latestParsed.year}`);
        const pi = qPeriods.findIndex((p) => String(p).trim().toUpperCase() === `Q${qn} ${prevYear}`);
        if (ci < 0 || pi < 0) { okBridge = false; break; }
        curYtdIdx.push(ci);
        prevYtdIdx.push(pi);
      }
      if (okBridge && curYtdIdx.length === latestParsed.q) {
        mode = 'ANNUAL_YTD_BRIDGE';
      }
    }
  }

  const normalizeRowToStandalone = (qRow) => {
    const rowBasis = String(qRow.period_basis || qRow.basis || qBasisDefault).toUpperCase();
    const rawVals = Array.isArray(qRow.values) ? qRow.values.map(numOrNull) : [];
    if (rowBasis !== 'YTD_CUMULATIVE' && rowBasis !== 'CUMULATIVE') {
      return { values: rawVals, basis: 'STANDALONE' };
    }
    // Convert cumulative YTD quarter values cleanly into standalone quarters within the same fiscal year: Q(k) = YTD(k) - YTD(k-1)
    const out = new Array(qPeriods.length).fill(null);
    for (let i = 0; i < qPeriods.length; i++) {
      const p = parseQuarterLabel(qPeriods[i]);
      const v = rawVals[i];
      if (!p || v === null) continue;
      if (p.q === 1) {
        out[i] = v;
      } else {
        const prevIdx = qPeriods.findIndex((lbl) => String(lbl).trim().toUpperCase() === `Q${p.q - 1} ${p.year}`);
        if (prevIdx >= 0 && rawVals[prevIdx] !== null) {
          out[i] = Math.round((v - rawVals[prevIdx]) * 100) / 100;
        }
      }
    }
    return { values: out, basis: 'DECOMPOSED_FROM_YTD' };
  };

  const findRowByKeyword = (rows, kwRe) => (rows || []).find((r) => r && r.type !== 'group' && Array.isArray(r.values) && kwRe.test(String(r.label || '')));
  const calcFlowTtm = (qRow, aRows) => {
    if (!qRow || !Array.isArray(qRow.values)) return null;
    const norm = normalizeRowToStandalone(qRow);
    const sVals = norm.values;
    if (mode === 'CONSECUTIVE_4Q') {
      if (sVals.length < 4 || qPeriods.length < 4) return null;
      const vals = sVals.slice(0, 4);
      if (vals.length !== 4 || vals.some((v) => v === null || !Number.isFinite(v))) return null;
      return Math.round(vals.reduce((s, v) => s + v, 0) * 100) / 100;
    }
    if (mode === 'ANNUAL_YTD_BRIDGE') {
      if (!currencyCompatible) return null;
      const aMatch = (aRows || []).find((r) => r && r.label === qRow.label && Array.isArray(r.values));
      const fyVal = aMatch ? numOrNull(aMatch.values[prevFyIdx]) : null;
      if (fyVal === null) return null;
      const rowBasis = String(qRow.period_basis || qRow.basis || qBasisDefault).toUpperCase();
      if (rowBasis === 'YTD_CUMULATIVE' || rowBasis === 'CUMULATIVE') {
        const curYtdTop = numOrNull(qRow.values[curYtdIdx[curYtdIdx.length - 1]]);
        const prevYtdTop = numOrNull(qRow.values[prevYtdIdx[prevYtdIdx.length - 1]]);
        if (curYtdTop === null || prevYtdTop === null) return null;
        return Math.round((curYtdTop + (fyVal - prevYtdTop)) * 100) / 100;
      }
      const curYtd = curYtdIdx.map((i) => sVals[i]);
      const prevYtd = prevYtdIdx.map((i) => sVals[i]);
      if (curYtd.length !== latestParsed.q || prevYtd.length !== latestParsed.q) return null;
      if (curYtd.some((v) => v === null) || prevYtd.some((v) => v === null)) return null;
      const ttm = curYtd.reduce((s, v) => s + v, 0) + (fyVal - prevYtd.reduce((s, v) => s + v, 0));
      return Math.round(ttm * 100) / 100;
    }
    return null;
  };

  const qIsRows = q.income_statement?.rows || [];
  const aIsRows = a?.income_statement?.rows || [];
  const qCfRows = q.cash_flow?.rows || [];
  const aCfRows = a?.cash_flow?.rows || [];
  const qBsRows = q.balance_sheet?.rows || [];

  const revRow = findRowByKeyword(qIsRows, /pendapatan usaha|pendapatan neto|penjualan/i);
  const netRow = findRowByKeyword(qIsRows, /laba bersih|laba tahun berjalan|laba periode berjalan|entitas induk/i);
  const opCfRow = findRowByKeyword(qCfRows, /aktivitas operasi/i);
  const eqRow = findRowByKeyword(qBsRows, /total ekuitas|jumlah ekuitas|ekuitas yang dapat diatribusikan/i);
  const assetRow = findRowByKeyword(qBsRows, /total aset|jumlah aset/i);

  const revenueTtm = calcFlowTtm(revRow, aIsRows);
  const netIncomeTtm = calcFlowTtm(netRow, aIsRows);
  const operatingCashFlowTtm = calcFlowTtm(opCfRow, aCfRows);
  const hasAnyFlow = revenueTtm !== null || netIncomeTtm !== null || operatingCashFlowTtm !== null;

  return {
    ttmMethod: hasAnyFlow ? mode : 'UNAVAILABLE',
    periodBasis: qBasisDefault,
    currency: qCurrency,
    unit: qUnit,
    currencyCompatible,
    isRestated,
    latestPeriod: qPeriods[0] || null,
    revenueTtm,
    netIncomeTtm,
    operatingCashFlowTtm,
    latestEquity: eqRow && Array.isArray(eqRow.values) ? numOrNull(eqRow.values[0]) : null,
    latestAssets: assetRow && Array.isArray(assetRow.values) ? numOrNull(assetRow.values[0]) : null
  };
}

function normalizeEquityToBillions(rawEquity, ttmEquityM) {
  if (ttmEquityM !== null && Number.isFinite(ttmEquityM)) return Math.round(ttmEquityM * 100) / 100;
  const n = numOrNull(rawEquity);
  if (n === null) return null;
  return Math.abs(n) > 1e7 ? Math.round((n / 1e9) * 100) / 100 : Math.round(n * 100) / 100;
}

async function handleWorkspace4rcRequest(req, res, urlPath, uParams, session, deps) {
  const {
    sendJson,
    isProOrHigherRole,
    normalizeTickerParam,
    readSqliteSafe,
    getLatestUniverseSnapshotRows
  } = deps;

  // A. Sektor Hot
  if (urlPath === '/api/workspace/sector-hot' && req.method === 'GET') {
    const secRes = readJsonFromDataDirs('sector-hot-latest.json');
    const ffRes = readJsonFromDataDirs('foreign-flow-multi-day.json');
    const snap = getLatestUniverseSnapshotRows(Date.now(), { useDatasetClock: true });
    const ffMap = (ffRes.ok && ffRes.data && ffRes.data.data) ? ffRes.data.data : {};

    const sectorMap = new Map();
    for (const r of snap.rows) {
      const sec = r.sector || 'Lainnya';
      if (!sectorMap.has(sec)) sectorMap.set(sec, []);
      sectorMap.get(sec).push({
        ticker: r.ticker,
        name: r.name || r.ticker,
        close: r.price,
        changePct: r.change_pct,
        valueM: r.value_traded != null ? Math.round((r.value_traded / 1e9) * 100) / 100 : null,
        foreignNetToday: r.foreign_net != null ? r.foreign_net : (ffMap[r.ticker]?.foreign_net_today ?? null)
      });
    }

    const idxSectors = Array.from(sectorMap.entries()).map(([sector, members]) => {
      const withChg = members.filter((m) => m.changePct !== null && Number.isFinite(m.changePct));
      const up = withChg.filter((m) => m.changePct > 0).length;
      const totalValueM = members.reduce((s, m) => s + (m.valueM || 0), 0);
      return {
        sector,
        count: members.length,
        up,
        breadthPct: withChg.length ? Math.round((up / withChg.length) * 1000) / 10 : 0,
        totalValueM: Math.round(totalValueM * 10) / 10,
        topMembers: [...members].sort((a, b) => (b.valueM || 0) - (a.valueM || 0)).slice(0, 15)
      };
    }).sort((a, b) => b.totalValueM - a.totalValueM);

    const groups = secRes.ok && secRes.data && Array.isArray(secRes.data.groups) ? secRes.data.groups : [];
    sendJson(res, 200, {
      ok: true,
      asOf: (secRes.ok && secRes.data && secRes.data.trade_date) || snap.datasetMaxDate,
      universeCount: snap.rows.length,
      note: 'Kenaikan harga sektor BUKAN bukti otomatis akumulasi bersih; bandingkan avg_volume_ratio & aliran asing secara terpisah.',
      groupCount: groups.length,
      groups,
      idxSectors
    });
    return true;
  }

  // B. Bandarmologi (PRO+)
  if (urlPath === '/api/workspace/bandarmologi' && req.method === 'GET') {
    if (!isProOrHigherRole(session.role)) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_TIER_PRO_REQUIRED', message: 'Data Bandarmologi membutuhkan paket PRO, VIP, atau Admin.' });
      return true;
    }
    const ticker = normalizeTickerParam(uParams.get('ticker'), 'BBCA');
    const reqPeriod = String(uParams.get('period') || '1H').toUpperCase();
    const validWin = ['1H', '3H', '5H', '10H', '20H'].includes(reqPeriod) ? reqPeriod : '1H';
    const availableTickers = listAvailableDirTickers('broker-accumulation');
    const brkRes = readJsonFromDataDirs(path.join('broker-accumulation', `${ticker}.json`));
    const ffRes = readJsonFromDataDirs('foreign-flow-multi-day.json');
    const ff = (ffRes.ok && ffRes.data && ffRes.data.data) ? (ffRes.data.data[ticker] || null) : null;
    const windowUnitNote = 'Label jendela 1H/3H/5H/10H/20H berarti 1/3/5/10/20 Hari Bursa EOD, bukan timeframe chart intraday 1 jam.';

    if (!brkRes.ok || !brkRes.data || !brkRes.data.latest) {
      sendJson(res, 200, {
        ok: true,
        ticker,
        requestedPeriod: reqPeriod,
        resolvedPeriod: validWin,
        period: validWin,
        periodAvailable: false,
        available: false,
        foreignState: 'MISSING',
        domesticProvenance: { available: false, reason: 'ALL_MISSING', nonDuplicateChecked: true },
        availableTickers: availableTickers.slice(0, 120),
        totalAvailableTickers: availableTickers.length,
        windowUnitNote,
        provenanceNote: 'Riwayat transaksi broker aktual tidak tersedia pada arsip broker EOD untuk emiten ini. Proxy OHLCV tidak pernah disamarkan sebagai transaksi broker nyata.',
        foreignFlowSummary: ff
      });
      return true;
    }

    const doc = brkRes.data;
    const allWins = doc.latest.windows || {};
    const periodAvailable = Boolean(allWins[validWin]);
    const foreignByWindow = ['1H', '3H', '5H', '10H', '20H'].map((wk) => {
      const fWin = allWins[wk]?.foreign || null;
      const aWin = allWins[wk]?.all || null;
      const fBuy = numOrNull(fWin?.total_buy_val);
      const fSell = numOrNull(fWin?.total_sell_val);
      const fNet = numOrNull(fWin?.net_val);
      let winForeignState = 'MISSING';
      if (fWin) {
        if ((fBuy != null && fBuy > 0) || (fSell != null && fSell > 0) || (fNet != null && fNet !== 0)) winForeignState = 'PROVEN_NONZERO';
        else if (fBuy === 0 && fSell === 0) winForeignState = 'ZERO_VALUE';
        else if (Array.isArray(fWin.top_buyers) && fWin.top_buyers.length === 0) winForeignState = 'EMPTY_CONFIRMED';
      } else if (doc.latest.has_foreign === false) {
        winForeignState = String(doc.latest.foreign_status || '').toUpperCase().includes('ERROR') ? 'ERROR' : 'NO_FOREIGN_FLOW_PROVEN';
      }
      return {
        window: wk,
        foreignBuyVal: fBuy,
        foreignSellVal: fSell,
        foreignNetVal: fNet,
        totalBuyVal: numOrNull(aWin?.total_buy_val),
        foreignState: winForeignState
      };
    }).filter((x) => x.foreignNetVal !== null || x.totalBuyVal !== null || x.foreignState !== 'MISSING');

    const resolvedKey = allWins[validWin] ? validWin : (allWins['1H'] ? '1H' : null);
    const win = resolvedKey ? (allWins[resolvedKey] || {}) : {};
    const fWinActive = win.foreign || null;
    const aWinActive = win.all || null;
    const dWinActive = win.domestic || null;

    let foreignState = 'MISSING';
    if (String(doc.latest.foreign_status || '').toUpperCase().includes('ERROR')) {
      foreignState = 'ERROR';
    } else if (doc.latest.has_foreign === false || !fWinActive) {
      foreignState = (fWinActive && Array.isArray(fWinActive.top_buyers) && fWinActive.top_buyers.length === 0)
        ? 'EMPTY_CONFIRMED'
        : 'NO_FOREIGN_FLOW_PROVEN';
    } else {
      const fb = numOrNull(fWinActive.total_buy_val) || 0;
      const fsV = numOrNull(fWinActive.total_sell_val) || 0;
      const fn = numOrNull(fWinActive.net_val) || 0;
      foreignState = (fb > 0 || fsV > 0 || fn !== 0) ? 'PROVEN_NONZERO' : 'ZERO_VALUE';
    }

    // Domestic flow is valid ONLY when derived from compatible ALL & Foreign on same period/unit without duplicate SQLite+JSON addition
    const domReconciled = Boolean(
      dWinActive && aWinActive && fWinActive &&
      aWinActive.target_window === fWinActive.target_window &&
      (dWinActive.net_val == null || Math.abs(Number(dWinActive.net_val) - ((Number(aWinActive.net_val) || 0) - (Number(fWinActive.net_val) || 0))) < 1000)
    );
    const domesticProvenance = {
      available: domReconciled,
      formula: 'D = ALL - Foreign',
      period: resolvedKey,
      nonDuplicateChecked: true,
      reason: domReconciled ? 'COMPATIBLE_ALL_MINUS_FOREIGN' : (!fWinActive ? 'FOREIGN_MISSING_OR_UNRELEASED' : 'INCOMPATIBLE_OR_UNAVAILABLE')
    };

    sendJson(res, 200, {
      ok: true,
      ticker,
      requestedPeriod: reqPeriod,
      resolvedPeriod: resolvedKey || validWin,
      period: resolvedKey || validWin,
      periodAvailable,
      available: true,
      availableTickers: availableTickers.slice(0, 120),
      totalAvailableTickers: availableTickers.length,
      updatedAt: doc.updated_at || null,
      date: doc.latest.date || doc.end_date || null,
      hasForeign: Boolean(doc.latest.has_foreign),
      foreignStatus: doc.latest.foreign_status || null,
      foreignState,
      domesticProvenance,
      bandarVwap: doc.latest.bandar_vwap ?? null,
      tekananBroker: doc.latest.tekanan_broker ?? null,
      consistency: doc.latest.consistency ?? null,
      allWindow: aWinActive,
      foreignWindow: fWinActive,
      domesticWindow: domReconciled ? dWinActive : null,
      foreignByWindow,
      history: Array.isArray(doc.history) ? doc.history : [],
      foreignFlowSummary: ff,
      windowUnitNote,
      provenanceNote: 'Data transaksi broker berasal dari arsip EOD broker-accumulation aktual tanpa penggabungan duplikat SQLite+JSON. Arus Domestik hanya diturunkan bila ALL & Foreign memiliki periode & satuan kompatibel.'
    });
    return true;
  }

  // C. Sinyal Intelijen (PRO+): Full 953-issuer server-side search & pagination
  if (urlPath === '/api/workspace/sinyal-intelijen' && req.method === 'GET') {
    if (!isProOrHigherRole(session.role)) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_TIER_PRO_REQUIRED', message: 'Sinyal Intelijen membutuhkan paket PRO, VIP, atau Admin.' });
      return true;
    }
    const reqPeriod = String(uParams.get('period') || 'latest').toLowerCase().replace(/[^a-z0-9]/g, '');
    const fileName = ['1d', '5d', '7d', '14d', '30d', '60d'].includes(reqPeriod)
      ? `latest_${reqPeriod}.json`
      : 'latest.json';
    const intlRes = readJsonFromDataDirs(path.join('bandarmologi-intel-indexes', fileName));
    if (!intlRes.ok || !intlRes.data) {
      sendJson(res, 503, { ok: false, error: 'INTEL_SNAPSHOT_UNAVAILABLE' });
      return true;
    }
    const snap = getLatestUniverseSnapshotRows(Date.now(), { useDatasetClock: true });
    const rsiByTicker = new Map(snap.rows.map((r) => [r.ticker, r.rsi14]));
    const latest = intlRes.data;
    const rawTickers = Object.values(latest.tickers || {});
    const enrichedSignals = rawTickers.map((t) => {
      const tk = String(t && t.ticker || '').toUpperCase();
      const canonicalRsi = rsiByTicker.has(tk) ? rsiByTicker.get(tk) : numOrNull(t.rsi14);
      return Object.assign({}, t, {
        ticker: tk,
        rsi14: (canonicalRsi !== null && Number.isFinite(canonicalRsi)) ? canonicalRsi : null
      });
    });

    const q = String(uParams.get('q') || '').trim().toUpperCase();
    const cat = String(uParams.get('cat') || 'all').trim();
    const filtered = enrichedSignals.filter((row) => {
      if (cat && cat !== 'all' && !(row.signals && row.signals[cat]?.matched)) return false;
      if (q && !row.ticker.includes(q)) return false;
      return true;
    });
    const page = Math.max(1, Number(uParams.get('page')) || 1);
    const limit = Math.min(250, Math.max(20, Number(uParams.get('limit')) || 120));
    const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;

    sendJson(res, 200, {
      ok: true,
      updatedAt: latest.updated_at || latest.effective_date || latest.date || null,
      range: latest.range || '7d',
      totalEvaluated: latest.total_evaluated || enrichedSignals.length,
      filteredTotal: filtered.length,
      page: safePage,
      limit,
      totalPages,
      summary: latest.summary || {},
      indexes: latest.indexes || {},
      tickerSignals: filtered.slice(offset, offset + limit),
      disclaimer: 'Indikator intelijen bandar memaparkan bukti kuantitatif historis aktual tanpa klaim probabilitas keuntungan.'
    });
    return true;
  }

  // D. Broker Hunter (PRO+)
  if (urlPath === '/api/workspace/broker-hunter' && req.method === 'GET') {
    if (!isProOrHigherRole(session.role)) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_TIER_PRO_REQUIRED', message: 'Broker Hunter membutuhkan paket PRO, VIP, atau Admin.' });
      return true;
    }
    const brokers = listAvailableBrokers();
    const reqBroker = String(uParams.get('broker') || 'AK').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const broker = (brokers.includes(reqBroker) ? reqBroker : (brokers.includes('AK') ? 'AK' : brokers[0])) || 'AK';
    const period = ['1d', '7d', '30d'].includes(uParams.get('period')) ? uParams.get('period') : '1d';
    const bhRes = readJsonFromDataDirs(path.join('broker-hunter-indexes', `${broker}-${period}.json`));

    sendJson(res, 200, {
      ok: true,
      brokers,
      broker,
      period,
      data: bhRes.ok ? bhRes.data : null,
      disclaimer: 'Statistik per kode sekuritas mencakup agregasi nasabah broker terkait dan tidak menyimpulkan satu beneficial owner tunggal.'
    });
    return true;
  }

  // E. Insider & Kepemilikan KSEI (961 real KSEI issuers + deduplicated SQLite arjum_insiders)
  if (urlPath === '/api/workspace/insider' && req.method === 'GET') {
    const tickerParam = normalizeTickerParam(uParams.get('ticker'), 'BBCA');
    const q = String(uParams.get('q') || '').trim().toUpperCase();
    const txScope = String(uParams.get('txScope') || 'TICKER').toUpperCase();
    const txDateFrom = String(uParams.get('txDateFrom') || '').slice(0, 10);
    const txDateTo = String(uParams.get('txDateTo') || '').slice(0, 10);
    const txLimit = Math.min(200, Math.max(20, Number(uParams.get('txLimit')) || 150));
    const txPage = Math.max(1, Number(uParams.get('txPage')) || 1);
    const rosterLimit = Math.min(200, Math.max(20, Number(uParams.get('rosterLimit')) || 80));
    const rosterPage = Math.max(1, Number(uParams.get('rosterPage')) || 1);
    const chgLimit = Math.min(200, Math.max(20, Number(uParams.get('chgLimit')) || 120));
    const chgPage = Math.max(1, Number(uParams.get('chgPage')) || 1);

    const ownership = loadOwnershipMap();
    const allTransactions = loadDeduplicatedInsiders(readSqliteSafe);
    const kseiRow = ownership.byTicker.get(tickerParam) || null;
    const txPool = txScope === 'ALL'
      ? allTransactions
      : allTransactions.filter((x) => x.ticker === tickerParam);

    const matchSearch = (haystack) => !q || String(haystack || '').toUpperCase().includes(q);
    const filteredTransactionsAll = txPool.filter((t) => {
      if (!matchSearch(`${t.ticker} ${t.insider_name} ${t.position} ${t.broker || ''} ${t.actionLabel}`)) return false;
      if (txDateFrom && (!t.date || t.date < txDateFrom)) return false;
      if (txDateTo && (!t.date || t.date > txDateTo)) return false;
      return true;
    });
    const txTotalPages = Math.max(1, Math.ceil(filteredTransactionsAll.length / txLimit));
    const safeTxPage = Math.min(txPage, txTotalPages);
    const filteredTransactions = filteredTransactionsAll.slice((safeTxPage - 1) * txLimit, safeTxPage * txLimit);

    const filteredRosterAll = ownership.list.filter((r) =>
      matchSearch(`${r.ticker} ${r.name || ''} ${r.sector || ''} ${(r.investors || []).map((i) => i.investorName).join(' ')}`)
    );
    const rosterTotalPages = Math.max(1, Math.ceil(filteredRosterAll.length / rosterLimit));
    const safeRosterPage = Math.min(rosterPage, rosterTotalPages);
    const pagedRoster = filteredRosterAll.slice((safeRosterPage - 1) * rosterLimit, safeRosterPage * rosterLimit);

    const nodes = [];
    const edges = [];
    const nodeIds = new Set();
    const pushNode = (n) => {
      if (!n || !n.id || nodeIds.has(n.id)) return;
      nodeIds.add(n.id);
      nodes.push(n);
    };

    if (kseiRow) {
      const emitenNodeId = `EMITEN_${tickerParam}`;
      const invList = Array.isArray(kseiRow.investors) ? kseiRow.investors : [];
      pushNode({
        id: emitenNodeId,
        label: tickerParam,
        fullName: kseiRow.name || tickerParam,
        type: 'emiten',
        entityRole: 'emiten',
        entityRoleLabel: 'Emiten Utama',
        sector: kseiRow.sector || null,
        freeFloat: kseiRow.freeFloat != null ? kseiRow.freeFloat : null
      });

      const exactNames = new Set();
      invList.slice(0, 18).forEach((inv, idx) => {
        const cleanName = String(inv.investorName || '').trim();
        if (!cleanName) return;
        exactNames.add(cleanName.toUpperCase());
        const invNodeId = `INV_${tickerParam}_${idx}`;
        const roleMeta = classifyKseiRole(inv.percentage, inv.category || null, inv);
        pushNode({
          id: invNodeId,
          label: cleanName.length > 26 ? cleanName.slice(0, 24) + '...' : cleanName,
          fullName: cleanName,
          type: 'investor',
          entityRole: roleMeta.entityRole,
          entityRoleLabel: roleMeta.entityRoleLabel,
          investorType: inv.investorType || 'Institusi',
          localForeign: inv.localForeign === 'D' ? 'Domestik' : (inv.localForeign === 'A' ? 'Asing' : (inv.localForeign || '—')),
          domicile: inv.domicile || null,
          percentage: numOrNull(inv.percentage),
          totalHoldingShare: numOrNull(inv.totalHoldingShare),
          change: numOrNull(inv.change)
        });
        edges.push({
          id: `E_${tickerParam}_${idx}`,
          source: invNodeId,
          target: emitenNodeId,
          relationType: roleMeta.relationType,
          relationLabel: inv.percentage != null ? `${roleMeta.relationPrefix}: ${inv.percentage}%` : 'Tercatat KSEI',
          percentage_formatted: inv.percentage != null ? `${inv.percentage}%` : '',
          percentage: numOrNull(inv.percentage) || 0,
          shares: numOrNull(inv.totalHoldingShare) || 0
        });
      });

      // Exact-name cross-emiten matches bounded for crisp non-cluttered graph
      let crossAdded = 0;
      for (const other of ownership.list) {
        if (crossAdded >= 12) break;
        if (other.ticker === tickerParam) continue;
        const matches = (other.investors || []).filter((oi) => exactNames.has(String(oi.investorName || '').trim().toUpperCase()));
        for (const m of matches) {
          const sharedUpper = String(m.investorName || '').trim().toUpperCase();
          const matchedOwnIdx = invList.slice(0, 18).findIndex((i) => String(i.investorName || '').trim().toUpperCase() === sharedUpper);
          if (matchedOwnIdx < 0) continue;
          const otherNodeId = `EMITEN_${other.ticker}`;
          pushNode({
            id: otherNodeId,
            label: other.ticker,
            fullName: other.name || other.ticker,
            type: 'emiten_linked',
            entityRole: 'emiten_linked',
            entityRoleLabel: 'Emiten Terkait Lintas Kepemilikan',
            sector: other.sector || null,
            freeFloat: numOrNull(other.freeFloat)
          });
          edges.push({
            id: `EX_${tickerParam}_${other.ticker}_${matchedOwnIdx}`,
            source: `INV_${tickerParam}_${matchedOwnIdx}`,
            target: otherNodeId,
            relationType: 'CROSS_EMITEN',
            relationLabel: m.percentage != null ? `Lintas ${other.ticker}: ${m.percentage}%` : `Lintas ${other.ticker}`,
            percentage_formatted: m.percentage != null ? `${m.percentage}%` : '',
            percentage: numOrNull(m.percentage) || 0,
            shares: numOrNull(m.totalHoldingShare) || 0
          });
          crossAdded += 1;
          if (crossAdded >= 12) break;
        }
      }

      // Attach top recent deduplicated insider actors on target ticker if <= 6
      const tickerTxs = allTransactions.filter((t) => t.ticker === tickerParam);
      let txNodesAdded = 0;
      for (const tx of tickerTxs) {
        if (txNodesAdded >= 6) break;
        const actorKey = tx.insider_name.toUpperCase();
        if (exactNames.has(actorKey)) continue;
        const actorId = `INS_${tickerParam}_${txNodesAdded}`;
        pushNode({
          id: actorId,
          label: tx.insider_name.length > 26 ? tx.insider_name.slice(0, 24) + '...' : tx.insider_name,
          fullName: tx.insider_name,
          type: 'insider_actor',
          entityRole: 'insider_actor',
          entityRoleLabel: 'Afiliasi / Pelaku Transaksi Insider',
          position: tx.position,
          nationality: tx.nationality
        });
        edges.push({
          id: `ETX_${tickerParam}_${txNodesAdded}`,
          source: actorId,
          target: emitenNodeId,
          relationType: tx.action_type,
          relationLabel: `Insider ${tx.actionLabel}${tx.pct_change ? ' (' + tx.pct_change + ')' : ''}`,
          percentage_formatted: tx.pct_change || '',
          shares: tx.shares_change || 0
        });
        txNodesAdded += 1;
      }
    } else if (filteredTransactions.length) {
      const emitenNodeId = `EMITEN_${tickerParam}`;
      pushNode({
        id: emitenNodeId,
        label: tickerParam,
        fullName: tickerParam,
        type: 'emiten',
        entityRole: 'emiten',
        entityRoleLabel: 'Emiten Utama'
      });
      filteredTransactions.slice(0, 12).forEach((t, idx) => {
        const actorId = `INS_${tickerParam}_${idx}`;
        pushNode({
          id: actorId,
          label: t.insider_name.length > 26 ? t.insider_name.slice(0, 24) + '...' : t.insider_name,
          fullName: t.insider_name,
          type: 'insider_actor',
          entityRole: 'insider_actor',
          entityRoleLabel: 'Afiliasi / Pelaku Transaksi Insider',
          position: t.position,
          nationality: t.nationality
        });
        edges.push({
          id: `ETX_${tickerParam}_${idx}`,
          source: actorId,
          target: emitenNodeId,
          relationType: t.action_type,
          relationLabel: `Insider ${t.actionLabel}${t.pct_change ? ' (' + t.pct_change + ')' : ''}`,
          percentage_formatted: t.pct_change || '',
          shares: t.shares_change || 0
        });
      });
    }

    const ownershipChanges = [];
    for (const r of ownership.list) {
      for (const inv of (r.investors || [])) {
        const chg = numOrNull(inv.change);
        if (inv.hasPrevData && chg !== null && chg !== 0) {
          ownershipChanges.push({
            ticker: r.ticker,
            companyName: r.name,
            investorName: inv.investorName,
            investorType: inv.investorType,
            percentage: numOrNull(inv.percentage),
            changeShares: chg,
            totalHoldingShare: numOrNull(inv.totalHoldingShare)
          });
        }
      }
    }
      ownershipChanges.sort((a, b) => Math.abs(b.changeShares) - Math.abs(a.changeShares));
      const chgTotalPages = Math.max(1, Math.ceil(ownershipChanges.length / chgLimit));
      const safeChgPage = Math.min(chgPage, chgTotalPages);
      const pagedChanges = ownershipChanges.slice((safeChgPage - 1) * chgLimit, safeChgPage * chgLimit);

    const quickTickers = Array.from(new Set([
      tickerParam === 'ZXYZ' ? null : tickerParam,
      'BBCA', 'BBRI', 'BMRI', 'ADRO', 'TLKM', 'ASII', 'BREN', 'TPIA', 'AMMN', 'GOTO', 'ICBP', 'ANTM', 'UNTR'
    ].filter((tk) => tk && (ownership.byTicker.has(tk) || allTransactions.some((t) => t.ticker === tk)))));

    sendJson(res, 200, {
      ok: true,
      ticker: tickerParam,
      kseiAsOf: ownership.asOf || '2026-10-30',
      networkDataStatus: nodes.length > 0 ? 'AVAILABLE' : 'DATA_UNAVAILABLE',
      availableTickers: quickTickers,
      allIssuersCount: ownership.list.length,
      network: { network: { nodes, edges } },
      kseiOwnership: kseiRow,
      ownershipRoster: pagedRoster,
      totalRosterMatches: filteredRosterAll.length,
      rosterPage: safeRosterPage,
      rosterTotalPages,
      rosterLimit,
      transactions: filteredTransactions,
      totalTransactionsMatched: filteredTransactionsAll.length,
      txPage: safeTxPage,
      txTotalPages,
      txLimit,
      allTransactionsCount: allTransactions.length,
      ownershipChanges: pagedChanges,
      ownershipChangesTotal: ownershipChanges.length,
      chgPage: safeChgPage,
      chgTotalPages,
      chgLimit,
      summary: {
        totalIssuersInRoster: ownership.list.length,
        totalTransactionsRecorded: allTransactions.length,
        tickerTransactionsCount: allTransactions.filter((t) => t.ticker === tickerParam).length,
        ownershipChangeAlerts: ownershipChanges.length,
        buyCount: allTransactions.filter((t) => t.action_type === 'BUY').length,
        sellCount: allTransactions.filter((t) => t.action_type === 'SELL').length
      },
      disclaimer: 'Relasi afiliasi & transaksi hanya ditampilkan sesuai catatan KSEI resmi & keterbukaan BEI ter-deduplikasi penuh lintas snapshot SQLite; entitas >=20% tidak otomatis disebut Pengendali/UBO tanpa bukti kendali eksplisit.'
    });
    return true;
  }

  // Helper shared by F (Ranking) and H (Struktur Pasar)
  const buildUniverseGridRows = () => {
    const snap = getLatestUniverseSnapshotRows(Date.now(), { useDatasetClock: true });
    const ownership = loadOwnershipMap();
    const overrides = loadMarketStructureOverrides();
    const rows = snap.rows.map((r) => {
      const own = ownership.byTicker.get(r.ticker) || null;
      const ov = overrides.byTicker.get(r.ticker) || null;
      const kseiFf = own && own.freeFloat != null ? numOrNull(own.freeFloat) : r.free_float_pct;
      const effectiveFf = ov && ov.free_float_pct != null ? numOrNull(ov.free_float_pct) : kseiFf;
      const top1Pct = own ? own.top1HolderPct : null;
      const invCount = own ? own.investorCount : null;
      return {
        ticker: r.ticker,
        name: (own && own.name) || r.name || r.ticker,
        sector: (own && own.sector) || r.sector || 'Lainnya',
        board: (ov && ov.board) || r.board || 'LAINNYA',
        close: r.price,
        changePct: r.change_pct,
        volume: r.volume,
        valueM: r.value_traded != null ? Math.round((r.value_traded / 1e9) * 100) / 100 : null,
        marketCapB: r.market_cap != null ? Math.round((r.market_cap / 1e9) * 100) / 100 : null,
        freeFloatPct: kseiFf,
        effectiveFreeFloatPct: effectiveFf,
        top1HolderPct: top1Pct,
        investorCount: invCount,
        hasBeiOverride: Boolean(ov),
        beiOverride: ov,
        hscStatus: resolveHscStatus(top1Pct, effectiveFf),
        freeFloatSourceTag: ov ? 'BEI Resmi' : (kseiFf != null ? 'Estimasi KSEI' : 'Tidak Tersedia')
      };
    });
    return { rows, ownership, overrides, datasetMaxDate: snap.datasetMaxDate };
  };

  // F. Ranking
  if (urlPath === '/api/workspace/ranking' && req.method === 'GET') {
    const { rows: allRows, ownership, datasetMaxDate } = buildUniverseGridRows();
    const sortBy = ['valueM', 'changePct', 'freeFloatPct', 'investorCount', 'close', 'volume'].includes(uParams.get('sort'))
      ? uParams.get('sort')
      : 'valueM';
    const dir = uParams.get('dir') === 'asc' ? 'asc' : 'desc';
    const q = String(uParams.get('q') || '').trim().toUpperCase();
    const sectorF = String(uParams.get('sector') || '').trim();

    const filtered = allRows.filter((r) => {
      if (sectorF && sectorF !== 'ALL' && String(r.sector) !== sectorF) return false;
      if (q && !r.ticker.includes(q) && !String(r.name || '').toUpperCase().includes(q)) return false;
      return true;
    });

    filtered.sort((a, b) => {
      const va = a[sortBy], vb = b[sortBy];
      if (va == null && vb == null) return a.ticker.localeCompare(b.ticker);
      if (va == null) return 1;
      if (vb == null) return -1;
      return dir === 'asc' ? va - vb : vb - va;
    });

    let lastVal = Symbol('init');
    let lastRank = 1;
    const ranked = filtered.map((r, i) => {
      const v = r[sortBy];
      if (i > 0 && v === lastVal && v != null) return Object.assign({}, r, { rank: lastRank, tied: true });
      lastRank = i + 1;
      lastVal = v;
      return Object.assign({}, r, { rank: lastRank, tied: false });
    });

    const page = Math.max(1, Number(uParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(10, Number(uParams.get('limit')) || 50));
    const offset = (page - 1) * limit;

    sendJson(res, 200, {
      ok: true,
      sortBy,
      dir,
      asOf: datasetMaxDate,
      totalCount: ranked.length,
      page,
      limit,
      kseiAsOf: ownership.asOf || '2026-10-30',
      unitNote: 'Nilai Transaksi (M = Miliar Rp), Volume (lembar), Free Float (%). Missing data dipertahankan sebagai null.',
      rows: ranked.slice(offset, offset + limit)
    });
    return true;
  }

  // G. Financial Institutional Workstation (Full 963 issuers from SQLite stock_fundamentals + safe TTM)
  if (urlPath === '/api/workspace/financial' && req.method === 'GET') {
    const ticker = normalizeTickerParam(uParams.get('ticker'), 'BBCA');
    const row = readSqliteSafe((db) => {
      return db.prepare("SELECT row_json FROM market_rows WHERE table_name = 'stock_fundamentals' AND row_key = ? LIMIT 1").get(ticker);
    }, null);

    if (!row || !row.row_json) {
      sendJson(res, 200, {
        ok: true,
        requestedTicker: ticker,
        fixtureTicker: null,
        exactFixtureAvailable: false,
        dataStatus: 'DATA_UNAVAILABLE',
        unitLabel: 'Miliar Rupiah (Rp M)',
        note: `Data laporan keuangan untuk emiten ${ticker} tidak tersedia pada basis data fundamental BEI saat ini (DATA_UNAVAILABLE). Sistem tidak pernah mengganti data emiten dengan emiten lain.`,
        financial: null
      });
      return true;
    }

    let doc = null;
    try { doc = JSON.parse(row.row_json); } catch (_) { doc = null; }
    const snapRes = readJsonFromDataDirs(path.join('cache', 'financial-snapshots', `${ticker}.json`));
    const snapFund = snapRes.ok && snapRes.data && snapRes.data.snapshot ? snapRes.data.snapshot.fundamental : null;

    const finStmt = (doc && doc.financial_statements) || { quarterly: null, annual: null };
    const ttm = buildSafeTtmSummary(finStmt);
    const equityM = normalizeEquityToBillions(doc?.equity ?? snapFund?.equity, ttm.latestEquity);
    const rawMcap = numOrNull(snapFund?.market_cap ?? doc?.market_cap);
    const marketCapM = rawMcap !== null ? Math.round((rawMcap / 1e9) * 100) / 100 : null;

    const payloadFin = {
      ticker,
      company_name: doc.company_name || doc.name || ticker,
      sector: doc.sector || null,
      fundamental_period: doc.fundamental_period || ttm.latestPeriod || null,
      period_end: doc.period_end || null,
      published_at: doc.published_at || null,
      publication_basis: doc.publication_basis || 'regulatory_deadline_conservative',
      updated_at: (snapFund && snapFund.fundamental_updated_at) || doc.updated_at || null,
      free_float_pct: numOrNull(doc.free_float_pct),
      pbv: numOrNull(snapFund?.pbv ?? doc.pbv),
      bvps: numOrNull(snapFund?.book_value_per_share ?? doc.book_value_per_share ?? doc.bvps),
      equity: equityM,
      market_cap_m: marketCapM,
      ttm,
      quarterly: finStmt.quarterly || null,
      annual: finStmt.annual || null
    };

    sendJson(res, 200, {
      ok: true,
      requestedTicker: ticker,
      fixtureTicker: ticker,
      exactFixtureAvailable: true,
      dataStatus: 'AVAILABLE',
      unitLabel: 'Miliar Rupiah (Rp M)',
      sourceLabel: 'SQLite stock_fundamentals & Snapshot Keuangan BEI',
      note: `Laporan keuangan ${ticker} ternormalisasi ke satuan baku Miliar Rupiah (Rp M). Nilai kosong dipertahankan sebagai '—' (bukan nol). Status terbit: ${payloadFin.publication_basis} (per ${String(payloadFin.published_at || payloadFin.updated_at || '').slice(0, 10) || '-'}).`,
      financial: payloadFin
    });
    return true;
  }

  // H. Struktur Pasar & Free Float (Full 963 universe + 961 KSEI issuers, zero pre-pagination cap)
  if (urlPath === '/api/workspace/market-structure' && req.method === 'GET') {
    const { rows: rawRows, ownership, overrides } = buildUniverseGridRows();
    const byBoard = {};
    const bySector = {};
    const hscSummary = { CONCENTRATED: 0, CONCENTRATED_EST: 0, DISPERSED: 0, DISPERSED_EST: 0, UNKNOWN: 0 };
    const ffBuckets = { below75: 0, b75to15: 0, b15to30: 0, above30: 0, unknown: 0 };

    for (const r of rawRows) {
      byBoard[r.board] = (byBoard[r.board] || 0) + 1;
      hscSummary[r.hscStatus] = (hscSummary[r.hscStatus] || 0) + 1;
      if (r.effectiveFreeFloatPct == null) ffBuckets.unknown += 1;
      else if (r.effectiveFreeFloatPct < 7.5) ffBuckets.below75 += 1;
      else if (r.effectiveFreeFloatPct < 15) ffBuckets.b75to15 += 1;
      else if (r.effectiveFreeFloatPct < 30) ffBuckets.b15to30 += 1;
      else ffBuckets.above30 += 1;

      if (!bySector[r.sector]) bySector[r.sector] = { sector: r.sector, count: 0, totalValM: 0, avgFreeFloatSum: 0, ffCount: 0, below15Count: 0 };
      bySector[r.sector].count += 1;
      bySector[r.sector].totalValM += r.valueM || 0;
      if (r.effectiveFreeFloatPct != null) {
        bySector[r.sector].avgFreeFloatSum += r.effectiveFreeFloatPct;
        bySector[r.sector].ffCount += 1;
        if (r.effectiveFreeFloatPct < 15) bySector[r.sector].below15Count += 1;
      }
    }

    const sectorBreakdown = Object.values(bySector).map((x) => ({
      sector: x.sector,
      count: x.count,
      totalValM: Math.round(x.totalValM * 10) / 10,
      avgFreeFloatPct: x.ffCount ? Math.round((x.avgFreeFloatSum / x.ffCount) * 10) / 10 : null,
      below15Count: x.below15Count
    })).sort((a, b) => b.count - a.count);

    const q = String(uParams.get('q') || '').trim().toUpperCase();
    const sectorF = String(uParams.get('sector') || 'ALL').trim();
    const boardF = String(uParams.get('board') || 'ALL').trim().toUpperCase();
    const hscF = String(uParams.get('hsc') || 'ALL').trim().toUpperCase();
    const ffMin = numOrNull(uParams.get('ffMin'));
    const ffMax = numOrNull(uParams.get('ffMax'));
    const minSh = numOrNull(uParams.get('minShareholders'));

    const filtered = rawRows.filter((r) => {
      if (q && !r.ticker.includes(q) && !String(r.name || '').toUpperCase().includes(q)) return false;
      if (sectorF && sectorF !== 'ALL' && r.sector !== sectorF) return false;
      if (boardF && boardF !== 'ALL' && String(r.board).toUpperCase() !== boardF) return false;
      if (hscF && hscF !== 'ALL') {
        if (hscF === 'CONCENTRATED_ANY' && !r.hscStatus.startsWith('CONCENTRATED')) return false;
        if (hscF !== 'CONCENTRATED_ANY' && r.hscStatus !== hscF) return false;
      }
      if (ffMin !== null && (r.effectiveFreeFloatPct == null || r.effectiveFreeFloatPct < ffMin)) return false;
      if (ffMax !== null && (r.effectiveFreeFloatPct == null || r.effectiveFreeFloatPct > ffMax)) return false;
      if (minSh !== null && (r.investorCount == null || r.investorCount < minSh)) return false;
      return true;
    });

    const sortBy = ['valueM', 'effectiveFreeFloatPct', 'freeFloatPct', 'investorCount', 'marketCapB', 'changePct', 'close', 'ticker'].includes(uParams.get('sort'))
      ? uParams.get('sort')
      : 'valueM';
    const dir = uParams.get('dir') === 'asc' ? 'asc' : 'desc';
    filtered.sort((a, b) => {
      if (sortBy === 'ticker') return dir === 'asc' ? a.ticker.localeCompare(b.ticker) : b.ticker.localeCompare(a.ticker);
      const va = a[sortBy], vb = b[sortBy];
      if (va == null && vb == null) return a.ticker.localeCompare(b.ticker);
      if (va == null) return 1;
      if (vb == null) return -1;
      return dir === 'asc' ? va - vb : vb - va;
    });

    const page = Math.max(1, Number(uParams.get('page')) || 1);
    const limit = Math.min(200, Math.max(10, Number(uParams.get('limit')) || 50));
    const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;

    sendJson(res, 200, {
      ok: true,
      totalIssuers: rawRows.length,
      kseiTotalIssuers: ownership.list.length,
      filteredCount: filtered.length,
      page: safePage,
      limit,
      totalPages,
      sortBy,
      dir,
      kseiAsOf: ownership.asOf || '2026-10-30',
      byBoard,
      hscSummary,
      ffBuckets,
      sectorBreakdown,
      overrides: overrides.rows,
      rows: filtered.slice(offset, offset + limit)
    });
    return true;
  }

  // H2. Struktur Pasar Detail Inspector
  if (urlPath === '/api/workspace/market-structure/detail' && req.method === 'GET') {
    const ticker = normalizeTickerParam(uParams.get('ticker'), '');
    if (!ticker) {
      sendJson(res, 400, { ok: false, error: 'TICKER_REQUIRED' });
      return true;
    }
    const { rows: rawRows, ownership, overrides } = buildUniverseGridRows();
    const row = rawRows.find((r) => r.ticker === ticker);
    if (!row) {
      sendJson(res, 404, { ok: false, error: 'TICKER_NOT_FOUND', message: `Emiten ${ticker} tidak ditemukan di katalog BEI.` });
      return true;
    }
    const ov = overrides.byTicker.get(ticker) || null;
    const kseiRecord = ownership.byTicker.get(ticker) || null;

    sendJson(res, 200, {
      ok: true,
      ticker,
      companyName: row.name,
      sector: row.sector,
      board: row.board,
      close: row.close,
      changePct: row.changePct,
      valueM: row.valueM,
      marketCapB: row.marketCapB,
      investorCount: row.investorCount,
      top1HolderPct: row.top1HolderPct,
      hscStatus: row.hscStatus,
      beiOfficial: ov ? {
        available: true,
        freeFloatPct: ov.free_float_pct,
        source: ov.free_float_source,
        asOf: ov.free_float_as_of,
        marketCapIdr: ov.market_cap,
        board: ov.board || row.board,
        note: ov.note
      } : {
        available: false,
        freeFloatPct: null,
        source: null,
        asOf: null,
        note: 'Belum ada lampiran pengumuman khusus BEI pada daftar override resmi untuk emiten ini.'
      },
      kseiEstimate: {
        available: row.freeFloatPct !== null || Boolean(kseiRecord),
        freeFloatPct: row.freeFloatPct,
        asOf: ownership.asOf || '2026-10-30',
        totalSharesReported: numOrNull(kseiRecord?.float),
        holdersAbove5Pct: (kseiRecord?.investors || []).slice(0, 12),
        note: 'Dihitung dari posisi saldo efek tercatat tanpa warkat laporan KSEI.'
      }
    });
    return true;
  }

  // I. Pattern Radar (ADMIN ONLY)
  if (urlPath === '/api/workspace/pattern-radar' && req.method === 'GET') {
    if (!session.isAdmin && session.role !== 'ADMIN') {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_PATTERN_MAP_ADMIN_ONLY', message: 'Pattern Radar penuh membutuhkan hak akses Admin.' });
      return true;
    }
    const prRes = readJsonFromDataDirs(path.join('cache', 'pattern-radar.json'));
    if (!prRes.ok || !prRes.data) {
      sendJson(res, 503, { ok: false, error: 'PATTERN_RADAR_CACHE_UNAVAILABLE' });
      return true;
    }
    const snap = getLatestUniverseSnapshotRows(Date.now(), { useDatasetClock: true });
    const candleReadySet = new Set(snap.rows.map((r) => r.ticker));
    const rawList = Array.isArray(prRes.data.patterns) ? prRes.data.patterns : (prRes.data.rows || []);

    const mappedAll = rawList.map((p, idx) => {
      const tk = String(p.ticker || '').trim().toUpperCase();
      const rawStatus = String(p.status || '').trim();
      const lifecycleStatus = rawStatus === 'Konfirmasi Reversal'
        ? 'REVERSAL_CONFIRMED_HIST'
        : (rawStatus === 'Terkonfirmasi' || rawStatus === 'CONFIRM' || rawStatus === 'CONFIRMED'
          ? 'CONFIRMED_HIST'
          : (rawStatus === 'INVALIDATED' ? 'INVALIDATED' : 'CANDIDATE_HIST'));
      const dDate = String(p.dataDate || p.as_of || prRes.data.as_of || '').slice(0, 10) || null;
      return {
        patternId: `PAT-${String(idx + 1).padStart(3, '0')}-${tk}-1D`,
        ticker: tk,
        companyName: p.companyName || p.name || tk,
        timeframe: '1D',
        pattern: p.pattern,
        patternFamily: p.patternType || 'smc',
        direction: p.direction || p.bias || 'neutral',
        heuristicScore: numOrNull(p.confidence),
        scoreDisclosure: 'Skor heuristik struktural historis berbasis penutupan candle EOD (bukan probabilitas profit)',
        rawStatusLabel: rawStatus || 'Snapshot Historis',
        lifecycleStatus,
        isHistoricalSnapshot: true,
        isLiveSignal: false,
        availabilityTimeBasis: `SNAPSHOT HISTORIS EOD (${dDate || 'EOD'})`,
        dataDate: dDate,
        currentPrice: numOrNull(p.currentPrice),
        breakout: numOrNull(p.breakout),
        confirmation: numOrNull(p.confirmation ?? p.breakout),
        tp1: numOrNull(p.tp1),
        tp2: numOrNull(p.tp2),
        sl: numOrNull(p.sl),
        invalidation: numOrNull(p.invalidation ?? p.sl),
        prz: p.prz || null,
        badge: p.badge || null,
        hasChartFixture: candleReadySet.has(tk),
        actionable: Boolean(p.actionable)
      };
    });

    const q = String(uParams.get('q') || '').trim().toUpperCase();
    const familyF = String(uParams.get('family') || 'all').toLowerCase();
    const dirF = String(uParams.get('direction') || 'all').toLowerCase();
    const statusF = String(uParams.get('status') || 'ALL').toUpperCase();
    const dateF = String(uParams.get('date') || 'ALL');
    const onlyChart = uParams.get('onlyChartAvailable') === '1';

    const filtered = mappedAll.filter((p) => {
      if (q && !p.ticker.includes(q) && !String(p.companyName).toUpperCase().includes(q) && !String(p.pattern).toUpperCase().includes(q)) return false;
      if (familyF !== 'all' && String(p.patternFamily).toLowerCase() !== familyF) return false;
      if (dirF !== 'all' && String(p.direction).toLowerCase() !== dirF) return false;
      if (statusF !== 'ALL' && p.lifecycleStatus !== statusF) return false;
      if (dateF !== 'ALL' && p.dataDate !== dateF) return false;
      if (onlyChart && !p.hasChartFixture) return false;
      return true;
    });

    const sortBy = String(uParams.get('sort') || 'heuristicScore');
    const dir = uParams.get('dir') === 'asc' ? 'asc' : 'desc';
    filtered.sort((a, b) => {
      if (sortBy === 'ticker' || sortBy === 'dataDate') {
        return dir === 'asc'
          ? String(a[sortBy] || '').localeCompare(String(b[sortBy] || ''))
          : String(b[sortBy] || '').localeCompare(String(a[sortBy] || ''));
      }
      return dir === 'asc'
        ? (a.heuristicScore || 0) - (b.heuristicScore || 0)
        : (b.heuristicScore || 0) - (a.heuristicScore || 0);
    });

    const page = Math.max(1, Number(uParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(10, Number(uParams.get('limit')) || 20));
    const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;
    const dates = Array.from(new Set(mappedAll.map((p) => p.dataDate).filter(Boolean))).sort().reverse();
    const dateLabel = dates.length > 1 ? `${dates[dates.length - 1]} s.d. ${dates[0]}` : (dates[0] || prRes.data.as_of || '-');

    sendJson(res, 200, {
      ok: true,
      totalScanned: prRes.data.total_scanned || mappedAll.length,
      totalPatterns: mappedAll.length,
      filteredCount: filtered.length,
      page: safePage,
      limit,
      totalPages,
      asOf: prRes.data.as_of || dates[0] || null,
      availableDates: dates,
      availableFamilies: Array.from(new Set(mappedAll.map((p) => p.patternFamily))),
      chartReadyCount: mappedAll.filter((p) => p.hasChartFixture).length,
      availabilityDisclosure: `Seluruh entri Pattern Radar berasal dari snapshot EOD historis aktual (${dateLabel}) pada cache/pattern-radar.json dan tidak mewakili sinyal live intraday.`,
      partialOrDeferred: [
        { name: 'Head & Shoulders / Wedge', status: 'PARTIAL' },
        { name: 'Elliott Wave', status: 'DEFERRED' }
      ],
      patterns: filtered.slice(offset, offset + limit)
    });
    return true;
  }

  return false;
}

module.exports = {
  handleWorkspace4rcRequest,
  buildSafeTtmSummary,
  normalizeEquityToBillions,
  classifyKseiRole,
  resolveHscStatus
};
