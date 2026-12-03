'use strict';

/**
 * lib/ksei-ownership-store.js
 * ============================================================================
 * Durable owner-uploadable KSEI / Struktur Pasar JSON store.
 *
 * Allows Admin Console (Admin only, CSRF-checked) to upload updated KSEI
 * monthly JSON releases (e.g. 30 Okt 2026) safely:
 *   - Size guard up to 15 MB
 *   - Validates & normalizes multiple JSON shapes (issuer list, wrapped rows,
 *     or flat KSEI shareholder rows)
 *   - Creates timestamped backup under data/insider-network/backups/ before overwrite
 *   - Atomic write (tmp + renameSync) to ownership_active.json + ksei-active-meta.json
 *   - Falls back cleanly to ownership_30sep2026.json when no upload has replaced it
 * ============================================================================
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const DEFAULT_ROOT = path.resolve(__dirname, '..');

function insiderDir(rootDir) {
  return path.join(rootDir || DEFAULT_ROOT, 'data', 'insider-network');
}

function activeFilePath(rootDir) {
  return path.join(insiderDir(rootDir), 'ownership_active.json');
}

function legacySepFilePath(rootDir) {
  return path.join(insiderDir(rootDir), 'ownership_30sep2026.json');
}

function metaFilePath(rootDir) {
  return path.join(insiderDir(rootDir), 'ksei-active-meta.json');
}

function parseLocaleNum(val) {
  if (val == null || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  let s = String(val).trim().replace(/%/g, '').replace(/\s+/g, '');
  if (!s || s === '-' || s === '—') return null;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+,\d+$/.test(s)) {
    s = s.replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    s = s.replace(/,/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function atomicWriteRaw(filePath, raw) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = filePath + '.' + process.pid + '.' + crypto.randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, raw, 'utf8');
    fs.renameSync(tmp, filePath);
    return crypto.createHash('sha256').update(raw).digest('hex');
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch (_) {}
  }
}

function atomicWriteJson(filePath, data) {
  return atomicWriteRaw(filePath, JSON.stringify(data, null, 2) + '\n');
}

function normalizeSectorName(rawSector) {
  const s = String(rawSector || '').trim();
  if (!s) return 'Umum';
  if (/^infrastrucures$/i.test(s) || /^infrastrucure$/i.test(s)) return 'Infrastructure';
  return s;
}

function normalizeControllerOrAffiliate(raw) {
  const v = String(raw || '').trim().toUpperCase();
  if (!v) return null;
  if (v === 'CONTROLLER' || v === 'PENGENDALI') return 'CONTROLLER';
  if (v === 'AFFILIATE' || v === 'AFILIASI') return 'AFFILIATE';
  if (v === 'NON_CONTROLLER' || v === 'NON-CONTROLLER' || v === 'NON_PENGENDALI') return 'NON_CONTROLLER';
  return v;
}

function normalizeInvestor(inv) {
  if (!inv || typeof inv !== 'object') return null;
  const investorName = String(
    inv.investorName || inv.investor_name || inv.name || inv.nama || inv.pemegang_saham || inv.holder || ''
  ).trim();
  if (!investorName) return null;
  const investorType = String(inv.investorType || inv.investor_type || inv.type || inv.jenis || inv.kategori || '').trim() || 'LAINNYA';
  const lfRaw = String(inv.localForeign || inv.local_foreign || inv.origin || inv.status || '').trim().toUpperCase();
  const localForeign = (lfRaw === 'F' || lfRaw === 'FOREIGN' || lfRaw === 'ASING' || lfRaw === 'A') ? 'F'
    : ((lfRaw === 'D' || lfRaw === 'DOMESTIK' || lfRaw === 'DOMESTIC') ? 'D'
      : ((lfRaw === 'L' || lfRaw === 'LOCAL' || lfRaw === 'LOKAL') ? 'L' : (lfRaw || 'L')));
  const totalHoldingShare = parseLocaleNum(
    inv.totalHoldingShare != null ? inv.totalHoldingShare
      : (inv.total_holding_shares != null ? inv.total_holding_shares : (inv.shares != null ? inv.shares : inv.jumlah_saham))
  );
  const percentage = parseLocaleNum(
    inv.percentage != null ? inv.percentage
      : (inv.pct != null ? inv.pct : (inv.persentase != null ? inv.persentase : inv.porsi))
  );
  const change = parseLocaleNum(inv.change != null ? inv.change : inv.perubahan);
  const controllerOrAffiliate = normalizeControllerOrAffiliate(
    inv.controllerOrAffiliate ?? inv.controller_or_affiliate ?? inv.status_pengendali
  );
  const investorSlug = inv.investorSlug || inv.investor_slug || null;
  const category = inv.category || inv.kategori || null;
  return {
    investorName,
    investorType,
    controllerOrAffiliate,
    isController: inv.isController === true ? true : (inv.isController === false ? false : (controllerOrAffiliate === 'CONTROLLER' ? true : undefined)),
    isAffiliate: inv.isAffiliate === true ? true : (controllerOrAffiliate === 'AFFILIATE' ? true : undefined),
    controlEvidence: inv.controlEvidence || (controllerOrAffiliate === 'CONTROLLER' ? 'KSEI_CONTROLLER_FLAG' : undefined),
    uboEvidence: inv.uboEvidence || undefined,
    category: category ? String(category).trim() : undefined,
    investorSlug: investorSlug ? String(investorSlug).trim() : null,
    localForeign,
    domicile: String(inv.domicile || inv.domisili || '').trim(),
    totalHoldingShare: totalHoldingShare != null ? Math.round(totalHoldingShare) : 0,
    percentage: percentage != null ? Number(percentage.toFixed(4)) : null,
    hasPrevData: inv.hasPrevData != null ? Boolean(inv.hasPrevData) : true,
    change: change != null ? change : 0
  };
}

function normalizeOwnershipPayload(rawPayload, opts = {}) {
  let rootObj = rawPayload;
  if (typeof rootObj === 'string') {
    if (Buffer.byteLength(rootObj, 'utf8') > MAX_UPLOAD_BYTES) {
      throw new Error('Ukuran file JSON melebihi batas maksimal 15 MB.');
    }
    try {
      rootObj = JSON.parse(rootObj);
    } catch (_) {
      throw new Error('File bukan JSON yang valid.');
    }
  }
  if (!rootObj || typeof rootObj !== 'object') {
    throw new Error('Struktur JSON kosong atau tidak dikenali.');
  }

  let asOf = opts.asOf || null;
  let source = opts.source || null;
  let rawItems = null;

  if (Array.isArray(rootObj)) {
    rawItems = rootObj;
  } else {
    asOf = asOf || rootObj.as_of || rootObj.asOf || rootObj.tanggal || rootObj.release_date || null;
    source = source || rootObj.source || rootObj.sumber || null;
    rawItems = rootObj.rows || rootObj.data || rootObj.emitens || rootObj.items || rootObj.records || rootObj.ownership;
  }

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('JSON harus berisi array emiten/pemegang saham yang tidak kosong.');
  }

  const byTicker = new Map();
  let shareholderRows = 0;
  const duplicateTickers = [];
  const seenTickersCount = new Map();
  const invalidTickers = [];
  const invalidValues = [];

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const rawTicker = entry.ticker || entry.kode || entry.kode_efek || entry.code || entry.emiten || entry.stock_code;
    const ticker = String(rawTicker || '').trim().toUpperCase().replace(/\.JK$/i, '');
    if (!/^[A-Z0-9]{3,6}$/.test(ticker)) {
      if (rawTicker != null && String(rawTicker).trim()) invalidTickers.push(String(rawTicker).trim().slice(0, 20));
      continue;
    }
    seenTickersCount.set(ticker, (seenTickersCount.get(ticker) || 0) + 1);
    if (seenTickersCount.get(ticker) === 2 && Array.isArray(entry.investors || entry.shareholders)) {
      duplicateTickers.push(ticker);
    }

    const invListRaw = Array.isArray(entry.investors) ? entry.investors
      : (Array.isArray(entry.shareholders) ? entry.shareholders
        : (Array.isArray(entry.holders) ? entry.holders
          : (Array.isArray(entry.pemegang_saham) ? entry.pemegang_saham : null)));

    if (!byTicker.has(ticker)) {
      const ffRaw = parseLocaleNum(
        entry.freeFloat != null ? entry.freeFloat
          : (entry.free_float_pct != null ? entry.free_float_pct : (entry.freeFloatKsei != null ? entry.freeFloatKsei : entry.free_float))
      );
      if (ffRaw != null && (ffRaw < 0 || ffRaw > 100)) {
        invalidValues.push({ ticker, field: 'freeFloat', value: ffRaw });
      }
      const ffIdxRaw = parseLocaleNum(entry.freeFloatIdx != null ? entry.freeFloatIdx : ffRaw);
      const safeFf = (ffRaw != null && ffRaw >= 0 && ffRaw <= 100) ? Number(ffRaw.toFixed(2)) : null;
      const safeFfIdx = (ffIdxRaw != null && ffIdxRaw >= 0 && ffIdxRaw <= 100) ? Number(ffIdxRaw.toFixed(2)) : safeFf;
      byTicker.set(ticker, {
        ticker,
        name: String(entry.name || entry.company_name || entry.nama_emiten || ('PT ' + ticker + ' Tbk')).trim(),
        sector: normalizeSectorName(entry.sector || entry.sektor),
        freeFloat: safeFf,
        freeFloatKsei: safeFf,
        freeFloatIdx: safeFfIdx,
        hsc_flag: entry.hsc_flag === true ? true : (entry.hsc_flag === false ? false : null),
        hsc_source: entry.hsc_source || null,
        hsc_as_of: entry.hsc_as_of || (asOf && entry.hsc_flag != null ? asOf : null),
        as_of: entry.as_of || asOf || null,
        investors: []
      });
    }

    const bucket = byTicker.get(ticker);
    if (invListRaw) {
      for (const inv of invListRaw) {
        const norm = normalizeInvestor(inv);
        if (norm) {
          if (norm.percentage != null && (norm.percentage < 0 || norm.percentage > 100)) {
            invalidValues.push({ ticker, field: 'investor.percentage', investor: norm.investorName, value: norm.percentage });
          }
          bucket.investors.push(norm);
          shareholderRows++;
        }
      }
    } else if (entry.investorName || entry.investor_name || entry.pemegang_saham || entry.holder || entry.nama_pemegang_saham) {
      const norm = normalizeInvestor({
        investorName: entry.investorName || entry.investor_name || entry.pemegang_saham || entry.holder || entry.nama_pemegang_saham,
        investorType: entry.investorType || entry.investor_type || entry.type || entry.jenis,
        controllerOrAffiliate: entry.controllerOrAffiliate || entry.controller_or_affiliate,
        investorSlug: entry.investorSlug || entry.investor_slug,
        localForeign: entry.localForeign || entry.local_foreign || entry.status,
        domicile: entry.domicile || entry.domisili,
        totalHoldingShare: entry.totalHoldingShare || entry.total_holding_shares || entry.shares || entry.jumlah_saham,
        percentage: entry.percentage || entry.pct || entry.persentase,
        change: entry.change
      });
      if (norm) {
        if (norm.percentage != null && (norm.percentage < 0 || norm.percentage > 100)) {
          invalidValues.push({ ticker, field: 'investor.percentage', investor: norm.investorName, value: norm.percentage });
        }
        bucket.investors.push(norm);
        shareholderRows++;
      }
    }
  }

  if (asOf != null && String(asOf).trim()) {
    const asOfStr = String(asOf).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfStr) || Number.isNaN(Date.parse(asOfStr + 'T00:00:00Z'))) {
      throw new Error('Format tanggal as_of tidak valid (gunakan YYYY-MM-DD).');
    }
    asOf = asOfStr;
  }

  const normalized = [...byTicker.values()].filter((it) => it.freeFloat != null || it.investors.length > 0);
  if (normalized.length === 0) {
    throw new Error('Tidak ditemukan data kepemilikan atau free float IDX yang valid dalam JSON.');
  }

  for (const item of normalized) {
    item.investors.sort((a, b) => (b.percentage || 0) - (a.percentage || 0) || (b.totalHoldingShare || 0) - (a.totalHoldingShare || 0));
  }

  return {
    items: normalized,
    tickerCount: normalized.length,
    shareholderRows,
    asOf: asOf || new Date().toISOString().slice(0, 10),
    source: source || 'KSEI Kepemilikan Efek (Upload Admin)',
    diagnostics: {
      duplicateTickers: duplicateTickers.slice(0, 50),
      duplicateCount: duplicateTickers.length,
      invalidTickers: invalidTickers.slice(0, 50),
      invalidTickerCount: invalidTickers.length,
      invalidValues: invalidValues.slice(0, 50),
      invalidValueCount: invalidValues.length
    }
  };
}

function getActiveOwnershipMeta(rootDir = DEFAULT_ROOT) {
  const mPath = metaFilePath(rootDir);
  if (fs.existsSync(mPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(mPath, 'utf8'));
      if (m && typeof m === 'object') return m;
    } catch (_) {}
  }

  const actPath = activeFilePath(rootDir);
  if (fs.existsSync(actPath)) {
    try {
      const raw = fs.readFileSync(actPath, 'utf8');
      const items = JSON.parse(raw);
      if (Array.isArray(items) && items.length > 0) {
        const rows = items.reduce((s, it) => s + (Array.isArray(it && it.investors) ? it.investors.length : 0), 0);
        const asOf = items[0]?.as_of || null;
        return {
          active_file: 'ownership_active.json',
          as_of: asOf,
          source: 'KSEI Kepemilikan Efek (Aktif)',
          ticker_count: items.length,
          shareholder_rows: rows,
          sha256: crypto.createHash('sha256').update(raw).digest('hex'),
          uploaded_at: fs.statSync(actPath).mtime.toISOString(),
          uploaded_by: 'system'
        };
      }
    } catch (_) {}
  }

  const sepPath = legacySepFilePath(rootDir);
  if (fs.existsSync(sepPath)) {
    try {
      const raw = fs.readFileSync(sepPath, 'utf8');
      const items = JSON.parse(raw);
      const count = Array.isArray(items) ? items.length : 0;
      const rows = Array.isArray(items)
        ? items.reduce((s, it) => s + (Array.isArray(it && it.investors) ? it.investors.length : 0), 0)
        : 0;
      return {
        active_file: 'ownership_30sep2026.json',
        as_of: '2026-09-30',
        source: 'KSEI 30 Sep 2026 (Baseline)',
        ticker_count: count,
        shareholder_rows: rows,
        sha256: crypto.createHash('sha256').update(raw).digest('hex'),
        uploaded_at: null,
        uploaded_by: 'baseline'
      };
    } catch (_) {}
  }

  return {
    active_file: null,
    as_of: null,
    source: null,
    ticker_count: 0,
    shareholder_rows: 0,
    sha256: null,
    uploaded_at: null,
    uploaded_by: null
  };
}

function loadActiveOwnership(rootDir = DEFAULT_ROOT) {
  const actPath = activeFilePath(rootDir);
  if (fs.existsSync(actPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(actPath, 'utf8'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { items: parsed, meta: getActiveOwnershipMeta(rootDir) };
      }
    } catch (_) {}
  }
  const sepPath = legacySepFilePath(rootDir);
  if (fs.existsSync(sepPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(sepPath, 'utf8'));
      if (Array.isArray(parsed)) {
        return { items: parsed, meta: getActiveOwnershipMeta(rootDir) };
      }
    } catch (_) {}
  }
  return { items: [], meta: getActiveOwnershipMeta(rootDir) };
}

function saveUploadedOwnership(rawPayload, opts = {}, rootDir = DEFAULT_ROOT) {
  const normalized = normalizeOwnershipPayload(rawPayload, {
    asOf: opts.asOf || opts.as_of,
    source: opts.source
  });

  const dir = insiderDir(rootDir);
  const backupsDir = path.join(dir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const currentActive = activeFilePath(rootDir);
  let backupPath = null;
  if (fs.existsSync(currentActive)) {
    backupPath = path.join(backupsDir, 'ownership_active_' + stamp + '.json');
    fs.copyFileSync(currentActive, backupPath);
  }

  const sha256 = atomicWriteJson(currentActive, normalized.items);
  const meta = {
    active_file: 'ownership_active.json',
    filename: opts.filename ? String(opts.filename).slice(0, 140) : 'ksei_upload.json',
    as_of: normalized.asOf,
    source: normalized.source,
    ticker_count: normalized.tickerCount,
    shareholder_rows: normalized.shareholderRows,
    sha256,
    uploaded_at: new Date().toISOString(),
    uploaded_by: String(opts.uploadedBy || 'admin')
  };
  try {
    atomicWriteJson(metaFilePath(rootDir), meta);
  } catch (err) {
    if (backupPath && fs.existsSync(backupPath)) {
      try { atomicWriteRaw(currentActive, fs.readFileSync(backupPath, 'utf8')); } catch (_) {}
    }
    throw err;
  }

  // Also sync baseline cache invalidation in consumers when running inside app
  if (rootDir === DEFAULT_ROOT) {
    try {
      const sp = require('../api/struktur-pasar');
      if (typeof sp.invalidateCache === 'function') sp.invalidateCache();
    } catch (_) {}
    try {
      const ins = require('./insider-network-service');
      if (typeof ins.invalidateSep2026Cache === 'function') ins.invalidateSep2026Cache();
    } catch (_) {}
  }

  return meta;
}

function previewOwnershipUpload(rawPayload, opts = {}, rootDir = DEFAULT_ROOT) {
  const normalized = normalizeOwnershipPayload(rawPayload, {
    asOf: opts.asOf || opts.as_of,
    source: opts.source
  });
  const current = loadActiveOwnership(rootDir);
  const prevByTicker = new Map((current.items || []).map((x) => [x.ticker, x]));
  const diffRows = [];
  let changedFreeFloatCount = 0;
  let newTickersCount = 0;

  for (const item of normalized.items) {
    const prev = prevByTicker.get(item.ticker);
    if (!prev) {
      newTickersCount++;
      if (diffRows.length < 25) {
        diffRows.push({ ticker: item.ticker, status: 'BARU', beforeFf: null, afterFf: item.freeFloat, deltaFf: null, sector: item.sector });
      }
      continue;
    }
    const prevFf = prev.freeFloat != null ? Number(prev.freeFloat) : null;
    const nextFf = item.freeFloat != null ? Number(item.freeFloat) : null;
    if (prevFf !== nextFf && (prevFf != null || nextFf != null)) {
      changedFreeFloatCount++;
      const delta = (prevFf != null && nextFf != null) ? Number((nextFf - prevFf).toFixed(2)) : null;
      if (diffRows.length < 25) {
        diffRows.push({ ticker: item.ticker, status: 'BERUBAH', beforeFf: prevFf, afterFf: nextFf, deltaFf: delta, sector: item.sector });
      }
    }
  }

  const nextTickers = new Set(normalized.items.map((x) => x.ticker));
  const missingTickers = (current.items || []).filter((x) => !nextTickers.has(x.ticker)).map((x) => x.ticker);

  return {
    as_of: normalized.asOf,
    source: normalized.source,
    ticker_count: normalized.tickerCount,
    shareholder_rows: normalized.shareholderRows,
    previous_ticker_count: (current.items || []).length,
    new_tickers_count: newTickersCount,
    changed_free_float_count: changedFreeFloatCount,
    missing_tickers_count: missingTickers.length,
    missing_tickers: missingTickers.slice(0, 60),
    diff_sample: diffRows,
    diagnostics: normalized.diagnostics || { duplicateTickers: [], duplicateCount: 0, invalidTickers: [], invalidTickerCount: 0, invalidValues: [], invalidValueCount: 0 }
  };
}

function listOwnershipBackups(rootDir = DEFAULT_ROOT) {
  const backupsDir = path.join(insiderDir(rootDir), 'backups');
  if (!fs.existsSync(backupsDir)) return [];
  try {
    return fs.readdirSync(backupsDir)
      .filter((f) => f.startsWith('ownership_active_') && f.endsWith('.json') && !f.includes('..'))
      .sort()
      .reverse()
      .slice(0, 20)
      .map((f) => {
        const st = fs.statSync(path.join(backupsDir, f));
        return { filename: f, sizeBytes: st.size, createdAt: st.mtime.toISOString() };
      });
  } catch (_) {
    return [];
  }
}

function rollbackOwnershipUpload(backupFilename, opts = {}, rootDir = DEFAULT_ROOT) {
  const safeName = path.basename(String(backupFilename || '').trim());
  if (!safeName || !safeName.startsWith('ownership_active_') || !safeName.endsWith('.json')) {
    throw new Error('Nama file backup KSEI tidak valid.');
  }
  const dir = insiderDir(rootDir);
  const backupsDir = path.join(dir, 'backups');
  const targetBackup = path.join(backupsDir, safeName);
  if (!fs.existsSync(targetBackup)) {
    throw new Error('File backup tidak ditemukan.');
  }
  const raw = fs.readFileSync(targetBackup, 'utf8');
  const normalized = normalizeOwnershipPayload(raw, {
    asOf: opts.asOf || null,
    source: `Rollback KSEI (${safeName})`
  });

  const currentActive = activeFilePath(rootDir);
  if (fs.existsSync(currentActive)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(currentActive, path.join(backupsDir, 'ownership_active_prerollback_' + stamp + '.json'));
  }

  const sha256 = atomicWriteRaw(currentActive, raw);
  const meta = {
    active_file: 'ownership_active.json',
    filename: `rollback:${safeName}`,
    as_of: opts.asOf || normalized.asOf,
    source: `Rollback KSEI (${safeName})`,
    ticker_count: normalized.tickerCount,
    shareholder_rows: normalized.shareholderRows,
    sha256,
    uploaded_at: new Date().toISOString(),
    uploaded_by: String(opts.uploadedBy || 'admin')
  };
  atomicWriteJson(metaFilePath(rootDir), meta);

  if (rootDir === DEFAULT_ROOT) {
    try {
      const sp = require('../api/struktur-pasar');
      if (typeof sp.invalidateCache === 'function') sp.invalidateCache();
    } catch (_) {}
    try {
      const ins = require('./insider-network-service');
      if (typeof ins.invalidateSep2026Cache === 'function') ins.invalidateSep2026Cache();
    } catch (_) {}
  }

  return meta;
}

function beiOverridesPath(rootDir = DEFAULT_ROOT) {
  return path.join(rootDir || DEFAULT_ROOT, 'data', 'market-structure-manual-overrides.json');
}

function loadBeiOverridesDoc(rootDir = DEFAULT_ROOT) {
  const fp = beiOverridesPath(rootDir);
  if (!fs.existsSync(fp)) return { rows: [], updated_at: null, source: null };
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (parsed && Array.isArray(parsed.rows)) return parsed;
    if (Array.isArray(parsed)) return { rows: parsed, updated_at: null, source: null };
  } catch (_) {}
  return { rows: [], updated_at: null, source: null };
}

function parseBeiFreeFloatPayload(rawInput, opts = {}) {
  let rowsIn = [];
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) throw new Error('Lampiran Free Float BEI kosong.');
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      const parsed = JSON.parse(trimmed);
      rowsIn = Array.isArray(parsed) ? parsed : (parsed.rows || parsed.data || parsed.items || []);
    } else {
      const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) throw new Error('CSV Lampiran BEI minimal memiliki header dan 1 baris data.');
      const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
      const splitCsv = (line) => {
        const out = [];
        let cur = '';
        let inQ = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') { inQ = !inQ; continue; }
          if (ch === delim && !inQ) { out.push(cur.trim()); cur = ''; continue; }
          cur += ch;
        }
        out.push(cur.trim());
        return out;
      };
      const hdrs = splitCsv(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
      for (let i = 1; i < lines.length; i++) {
        const cols = splitCsv(lines[i]);
        const obj = {};
        hdrs.forEach((h, idx) => { obj[h] = cols[idx] != null ? cols[idx] : ''; });
        rowsIn.push(obj);
      }
    }
  } else if (Array.isArray(rawInput)) {
    rowsIn = rawInput;
  } else if (rawInput && typeof rawInput === 'object') {
    if (typeof rawInput.csvText === 'string') return parseBeiFreeFloatPayload(rawInput.csvText, opts);
    rowsIn = rawInput.rows || rawInput.data || rawInput.items || (rawInput.ticker ? [rawInput] : []);
  }

  if (!Array.isArray(rowsIn) || !rowsIn.length) {
    throw new Error('Tidak ada baris emiten Free Float BEI yang dapat dibaca.');
  }

  const defaultAsOf = opts.asOf || opts.as_of || new Date().toISOString().slice(0, 10);
  const defaultSource = opts.source || 'Pengumuman Resmi BEI';
  const duplicateTickers = [];
  const invalidTickers = [];
  const invalidValues = [];
  const byTicker = new Map();

  for (const r of rowsIn) {
    if (!r || typeof r !== 'object') continue;
    const rawTk = r.ticker || r.kode || r.kode_efek || r.code || r.emiten || r.stock_code;
    const tk = String(rawTk || '').trim().toUpperCase().replace(/\.JK$/i, '');
    if (!/^[A-Z0-9]{3,6}$/.test(tk)) {
      if (rawTk) invalidTickers.push(String(rawTk).slice(0, 20));
      continue;
    }
    if (byTicker.has(tk)) duplicateTickers.push(tk);
    const ffPct = parseLocaleNum(r.free_float_pct ?? r.freeFloatPct ?? r.freeFloat ?? r.free_float ?? r.persen ?? r.ff_pct);
    if (ffPct === null || ffPct < 0 || ffPct > 100) {
      invalidValues.push({ ticker: tk, field: 'free_float_pct', value: r.free_float_pct ?? r.freeFloat ?? null });
      continue;
    }
    const rowAsOf = String(r.free_float_as_of || r.as_of || r.asOf || defaultAsOf).slice(0, 10);
    const rowSrc = String(r.free_float_source || r.source || r.nomor_pengumuman || defaultSource).trim().slice(0, 140);
    const board = r.board || r.papan ? String(r.board || r.papan).trim().toUpperCase() : null;
    byTicker.set(tk, {
      ticker: tk,
      free_float_pct: Number(ffPct.toFixed(2)),
      free_float_source: rowSrc || defaultSource,
      free_float_as_of: rowAsOf || defaultAsOf,
      board: board || undefined,
      note: r.note || r.catatan ? String(r.note || r.catatan).trim().slice(0, 220) : undefined
    });
  }

  const rows = [...byTicker.values()];
  if (!rows.length) {
    throw new Error('Tidak ada entri Free Float BEI yang valid (kode emiten 4 huruf dan persentase 0-100%).');
  }

  return {
    rows,
    asOf: defaultAsOf,
    source: defaultSource,
    diagnostics: {
      duplicateTickers: [...new Set(duplicateTickers)],
      duplicateCount: new Set(duplicateTickers).size,
      invalidTickers: invalidTickers.slice(0, 50),
      invalidTickerCount: invalidTickers.length,
      invalidValues: invalidValues.slice(0, 50),
      invalidValueCount: invalidValues.length
    }
  };
}

function previewBeiFreeFloatOverride(rawInput, opts = {}, rootDir = DEFAULT_ROOT) {
  const parsed = parseBeiFreeFloatPayload(rawInput, opts);
  const existingDoc = loadBeiOverridesDoc(rootDir);
  const prevMap = new Map((existingDoc.rows || []).map((r) => [String(r.ticker || '').toUpperCase(), r]));
  const ksei = loadActiveOwnership(rootDir);
  const kseiMap = new Map((ksei.items || []).map((r) => [r.ticker, r]));

  const diffSample = parsed.rows.slice(0, 30).map((r) => {
    const prev = prevMap.get(r.ticker);
    const kseiRow = kseiMap.get(r.ticker);
    const beforeFf = prev ? Number(prev.free_float_pct) : (kseiRow && kseiRow.freeFloat != null ? Number(kseiRow.freeFloat) : null);
    return {
      ticker: r.ticker,
      status: prev ? 'UPDATE_OVERRIDE_BEI' : 'OVERRIDE_BEI_BARU',
      beforeFf,
      beforeSource: prev ? 'BEI Override' : (kseiRow ? 'Estimasi KSEI' : '-'),
      afterFf: r.free_float_pct,
      deltaFf: beforeFf != null ? Number((r.free_float_pct - beforeFf).toFixed(2)) : null,
      source: r.free_float_source,
      asOf: r.free_float_as_of
    };
  });

  return {
    source_type: 'bei_free_float',
    as_of: parsed.asOf,
    source: parsed.source,
    ticker_count: parsed.rows.length,
    existing_override_count: (existingDoc.rows || []).length,
    diff_sample: diffSample,
    diagnostics: parsed.diagnostics
  };
}

function saveBeiFreeFloatOverride(rawInput, opts = {}, rootDir = DEFAULT_ROOT) {
  const parsed = parseBeiFreeFloatPayload(rawInput, opts);
  const targetPath = beiOverridesPath(rootDir);
  const backupsDir = path.join(insiderDir(rootDir), 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const existingDoc = loadBeiOverridesDoc(rootDir);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  if (fs.existsSync(targetPath)) {
    fs.copyFileSync(targetPath, path.join(backupsDir, 'bei_override_' + stamp + '.json'));
  }

  const mergedMap = new Map((existingDoc.rows || []).map((r) => [String(r.ticker || '').toUpperCase(), r]));
  for (const r of parsed.rows) mergedMap.set(r.ticker, r);

  const nextDoc = {
    version: 'v7.5-c',
    updated_at: new Date().toISOString(),
    updated_by: String(opts.uploadedBy || 'admin'),
    source: parsed.source,
    as_of: parsed.asOf,
    rows: Array.from(mergedMap.values()).sort((a, b) => a.ticker.localeCompare(b.ticker))
  };
  const sha256 = atomicWriteJson(targetPath, nextDoc);
  return {
    source_type: 'bei_free_float',
    as_of: parsed.asOf,
    source: parsed.source,
    applied_count: parsed.rows.length,
    total_override_count: nextDoc.rows.length,
    sha256,
    updated_at: nextDoc.updated_at,
    uploaded_by: nextDoc.updated_by
  };
}

function getBeiOverridesMeta(rootDir = DEFAULT_ROOT) {
  const doc = loadBeiOverridesDoc(rootDir);
  const backupsDir = path.join(insiderDir(rootDir), 'backups');
  let backups = [];
  if (fs.existsSync(backupsDir)) {
    try {
      backups = fs.readdirSync(backupsDir)
        .filter((f) => f.startsWith('bei_override_') && f.endsWith('.json') && !f.includes('..'))
        .sort()
        .reverse()
        .slice(0, 20)
        .map((f) => {
          const st = fs.statSync(path.join(backupsDir, f));
          return { filename: f, sizeBytes: st.size, createdAt: st.mtime.toISOString() };
        });
    } catch (_) {}
  }
  return {
    count: (doc.rows || []).length,
    updated_at: doc.updated_at || null,
    source: doc.source || null,
    as_of: doc.as_of || null,
    rows_preview: (doc.rows || []).slice(0, 15),
    backups
  };
}

function rollbackBeiFreeFloatOverride(backupFilename, opts = {}, rootDir = DEFAULT_ROOT) {
  const safeName = path.basename(String(backupFilename || '').trim());
  if (!safeName || !safeName.startsWith('bei_override_') || !safeName.endsWith('.json')) {
    throw new Error('Nama file backup override BEI tidak valid.');
  }
  const backupsDir = path.join(insiderDir(rootDir), 'backups');
  const targetBackup = path.join(backupsDir, safeName);
  if (!fs.existsSync(targetBackup)) {
    throw new Error('File backup override BEI tidak ditemukan.');
  }
  const raw = fs.readFileSync(targetBackup, 'utf8');
  const parsed = JSON.parse(raw);
  const rows = Array.isArray(parsed?.rows) ? parsed.rows : (Array.isArray(parsed) ? parsed : []);
  const currentPath = beiOverridesPath(rootDir);
  if (fs.existsSync(currentPath)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(currentPath, path.join(backupsDir, 'bei_override_prerollback_' + stamp + '.json'));
  }
  const nextDoc = {
    version: parsed?.version || 'v7.5-c',
    updated_at: new Date().toISOString(),
    updated_by: String(opts.uploadedBy || 'admin'),
    source: `Rollback BEI (${safeName})`,
    as_of: parsed?.as_of || null,
    rows
  };
  const sha256 = atomicWriteJson(currentPath, nextDoc);
  return { source_type: 'bei_free_float', restored_count: rows.length, sha256, backup: safeName };
}

module.exports = {
  MAX_UPLOAD_BYTES,
  normalizeSectorName,
  normalizeOwnershipPayload,
  previewOwnershipUpload,
  listOwnershipBackups,
  rollbackOwnershipUpload,
  getActiveOwnershipMeta,
  loadActiveOwnership,
  saveUploadedOwnership,
  parseBeiFreeFloatPayload,
  previewBeiFreeFloatOverride,
  saveBeiFreeFloatOverride,
  getBeiOverridesMeta,
  rollbackBeiFreeFloatOverride
};
