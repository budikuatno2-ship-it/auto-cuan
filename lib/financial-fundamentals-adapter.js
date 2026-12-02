'use strict';

/**
 * lib/financial-fundamentals-adapter.js
 * ============================================================================
 * M-P1a Defect B — canonical financial adapter for the Manual Screener.
 *
 * DEFECT: lib/manual-screener.js read PBV/PER/ROE_TTM/DER/EPS from
 * data/fundamentals/<TICKER>.json, which is NOT a canonical source for this
 * repository (fundamentals live in the VPS SQLite store / the financial
 * snapshot pipeline).
 *
 * FIX: read from canonical sources in strict precedence:
 *   1. VPS market SQLite store (lib/vps-market-store.js pattern, READ-ONLY,
 *      table stock_fundamentals) when the DB file is locally available.
 *   2. The financial snapshot pipeline's persisted per-ticker snapshot
 *      (data/financial-snapshots/<TICKER>.json, produced by
 *      lib/financial-snapshot.js buildFinancialSnapshot consumers).
 *   3. Neither available -> every value null, source 'UNKNOWN', as_of null.
 *
 * NEVER fabricates a value (and never fabricates 0). Only values physically
 * present in the canonical row (or its financial_statements JSON) are
 * returned. Each call cites which source was used so callers can attach a
 * per-ticker values_source field.
 * ============================================================================
 */

const fs = require('node:fs');
const path = require('node:path');

const SOURCE_SQLITE = 'SQLITE_VPS_MARKET_STORE';
const SOURCE_SNAPSHOT = 'FINANCIAL_SNAPSHOT_PIPELINE';
const SOURCE_UNKNOWN = 'UNKNOWN';

let _sqliteHandle = null;   // { db, path, stamp } | null
let _sqliteProbed = false;  // probe once unless DB/WAL stamp changes

function getDbStamp(p) {
  try {
    const st = fs.statSync(p);
    let wal = 'nowal';
    try {
      const wst = fs.statSync(p + '-wal');
      wal = `${wst.ino}:${wst.size}:${wst.mtimeMs}`;
    } catch (_) {}
    return `${st.ino}:${st.size}:${st.mtimeMs}|${wal}`;
  } catch (_) {
    return null;
  }
}

function marketDbPath() {
  if (process.env.AUTO_CUAN_MARKET_DB) return process.env.AUTO_CUAN_MARKET_DB;
  if (process.platform !== 'win32' && fs.existsSync('/home/ubuntu/auto-cuan-data/market.sqlite')) {
    return '/home/ubuntu/auto-cuan-data/market.sqlite';
  }
  const localCandidates = [
    path.join(__dirname, '..', 'data', 'market.sqlite'),
    path.join(__dirname, '..', 'data', 'market-subset.sqlite'),
    path.join(__dirname, '..', 'data-subset', 'market-vps-full.sqlite')
  ];
  if (!process.env.OFFLINE_MIRROR_ROOT) {
    localCandidates.push(
      'D:/auto-cuan-data-27nov/market.sqlite',
      'D:/auto-cuan/data-subset/market-vps-full.sqlite',
      'D:/auto-cuan/data-subset/market-subset.sqlite',
      'D:\\Auto-Cuan\\data-subset\\market-vps-full.sqlite'
    );
  }
  for (const cand of localCandidates) {
    try {
      if (cand && fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    } catch (_) {}
  }
  return path.join(require('node:os').tmpdir(), 'auto-cuan-probe-nonexistent', 'market.sqlite');
}

/**
 * Open the VPS market store READ-ONLY when the DB file is locally available.
 * Returns { db, path } or null. Never creates the file, never writes.
 */
function openStoreReadOnly() {
  const p = marketDbPath();
  if (_sqliteHandle && _sqliteHandle.path === p) {
    const current = getDbStamp(p);
    if (current && current === _sqliteHandle.stamp) return _sqliteHandle;
    try { _sqliteHandle.db.close(); } catch (_) {}
    _sqliteHandle = null;
    _sqliteProbed = false;
  }
  if (_sqliteProbed) return _sqliteHandle;
  _sqliteProbed = true;
  try {
    if (!p || !fs.existsSync(p) || !fs.statSync(p).isFile()) {
      _sqliteHandle = null;
      return _sqliteHandle;
    }
    // node:sqlite is available on Node >= 22.13; fail closed otherwise.
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(p, { readOnly: true });
    try { db.exec('PRAGMA busy_timeout=15000;'); } catch (_) {}
    _sqliteHandle = { db, path: p, stamp: getDbStamp(p) };
  } catch (_) {
    _sqliteHandle = null;
  }
  return _sqliteHandle;
}

/** Test seam: reset the cached probe (used by tests). */
function resetCacheForTest() {
  if (_sqliteHandle && _sqliteHandle.db) {
    try { _sqliteHandle.db.close(); } catch (_) {}
  }
  _sqliteProbed = false;
  _sqliteHandle = null;
}

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Pick the first finite number among candidate keys of a row object. */
function pick(row, keys) {
  if (!row) return null;
  for (const k of keys) {
    const v = numOrNull(row[k]);
    if (v !== null) return v;
  }
  return null;
}

function round2(v) {
  return v !== null && Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}

/**
 * Extract fundamentals from one canonical row (SQLite row or snapshot doc).
 * Supports both flat ratio columns and nested 8Q structured tables in
 * financial_statements.quarterly.{income_statement,balance_sheet}.
 * Only physically-present values are computed/returned; anything absent stays null.
 */
function extractFromRow(row, refPrice) {
  if (!row) return { values: emptyValues(), extra: {}, as_of: null };
  const values = {
    pbv: pick(row, ['pbv', 'price_to_book', 'pbv_ratio']),
    per: pick(row, ['per', 'pe', 'pe_ratio', 'price_to_earnings']),
    roe_ttm: pick(row, ['roe_ttm', 'roe', 'return_on_equity']),
    der: pick(row, ['der', 'debt_to_equity', 'debt_equity_ratio']),
    eps: pick(row, ['eps', 'earning_per_share', 'earnings_per_share']),
  };
  let stmt = row.financial_statements;
  if (typeof stmt === 'string') {
    try { stmt = JSON.parse(stmt); } catch (_) { stmt = null; }
  }
  if (stmt && typeof stmt === 'object') {
    const q = stmt.quarterly;
    if (Array.isArray(q) || Array.isArray(stmt.annual)) {
      const latest = (Array.isArray(q) && q[0]) || (Array.isArray(stmt.annual) && stmt.annual[0]) || null;
      if (latest) {
        for (const f of Object.keys(values)) {
          if (values[f] === null) values[f] = pick(latest, [f, f === 'roe_ttm' ? 'roe' : f]);
        }
      }
    } else if (q && typeof q === 'object') {
      const isRows = q.income_statement && Array.isArray(q.income_statement.rows) ? q.income_statement.rows : [];
      const bsRows = q.balance_sheet && Array.isArray(q.balance_sheet.rows) ? q.balance_sheet.rows : [];
      const findRow = (list, needle) => list.find((r) =>
        r && Array.isArray(r.values) && String(r.label || '').toLowerCase().includes(needle)
      );
      const epsRow = findRow(isRows, '(eps)');
      const netRow = findRow(isRows, 'laba bersih');
      const eqRow = findRow(bsRows, 'total ekuitas');
      const liabRow = findRow(bsRows, 'total liabilitas');

      const parseQuarter = (lbl) => {
        const m = /^Q([1-4])\s+(\d{4})$/i.exec(String(lbl || '').trim());
        return m ? { q: Number(m[1]), year: Number(m[2]) } : null;
      };
      const isStrict4Q = (periods) => {
        if (!Array.isArray(periods) || periods.length < 4) return false;
        const ps = periods.slice(0, 4).map(parseQuarter);
        if (ps.some((p) => !p)) return false;
        for (let i = 0; i < 3; i++) {
          const expY = ps[i].q === 1 ? ps[i].year - 1 : ps[i].year;
          const expQ = ps[i].q === 1 ? 4 : ps[i].q - 1;
          if (ps[i + 1].year !== expY || ps[i + 1].q !== expQ) return false;
        }
        return true;
      };
      const qPeriods = Array.isArray(q.periods) ? q.periods : [];
      const strict4 = qPeriods.length === 0 || isStrict4Q(qPeriods);

      const rawEps4 = (Array.isArray(epsRow && epsRow.values) && epsRow.values.length >= 4)
        ? epsRow.values.slice(0, 4).map(numOrNull)
        : [];
      const rawNet4 = (Array.isArray(netRow && netRow.values) && netRow.values.length >= 4)
        ? netRow.values.slice(0, 4).map(numOrNull)
        : [];
      const epsAllValid = strict4 && rawEps4.length === 4 && rawEps4.every((v) => v !== null);
      const netAllValid = strict4 && rawNet4.length === 4 && rawNet4.every((v) => v !== null);
      const latestEq = numOrNull(eqRow && eqRow.values && eqRow.values[0]) ?? numOrNull(row.equity);
      const latestLiab = numOrNull(liabRow && liabRow.values && liabRow.values[0]);

      if (values.eps === null && epsAllValid) {
        values.eps = round2(rawEps4.reduce((a, b) => a + b, 0));
      }
      if (values.roe_ttm === null && netAllValid && latestEq !== null && latestEq > 0) {
        const netTtm = rawNet4.reduce((a, b) => a + b, 0);
        values.roe_ttm = round2((netTtm / latestEq) * 100);
      }
      if (values.der === null && latestLiab !== null && latestEq !== null && latestEq > 0) {
        values.der = round2(latestLiab / latestEq);
      }
    }
  }
  const px = numOrNull(refPrice);
  const bvps = pick(row, ['bvps', 'book_value_per_share']);
  if (values.pbv === null && px !== null && px > 0 && bvps !== null && bvps > 0) {
    values.pbv = round2(px / bvps);
  }
  if (values.per === null && px !== null && px > 0 && values.eps !== null && values.eps > 0) {
    values.per = round2(px / values.eps);
  }

  const hscFlag = row.hsc_flag === true ? 'HSC' : (row.hsc_flag === false ? 'NON_HSC' : null);
  const extra = {
    market_cap: pick(row, ['market_cap']),
    free_float_pct: pick(row, ['free_float_pct']),
    hsc_status: hscFlag,
    company_name: row.company_name || row.name || null,
    sector: row.sector || null,
    equity: numOrNull(row.equity),
    bvps,
    shares_outstanding: numOrNull(row.shares_outstanding),
    fundamental_period: row.fundamental_period || null,
    published_at: row.published_at || null
  };
  const asOf = row.updated_at || row.fundamental_updated_at || row.fundamental_period ||
    row.market_cap_as_of || row.as_of || null;
  return { values, extra, as_of: asOf ? String(asOf) : null };
}

function emptyValues() {
  return { pbv: null, per: null, roe_ttm: null, der: null, eps: null };
}

function unknownResult() {
  return {
    values: emptyValues(),
    source: SOURCE_UNKNOWN,
    as_of: null,
    source_available: false,
  };
}

/**
 * Resolve fundamentals for one ticker from canonical sources.
 * @param {string} ticker
 * @param {object} [injections] test seams:
 *   sqliteRow(ticker) -> row | null | undefined (skip sqlite when undefined)
 *   snapshotDoc(ticker) -> doc | null | undefined (skip snapshot when undefined)
 * @returns {{ values:{pbv,per,roe_ttm,der,eps}, source:string, as_of:string|null,
 *             source_available:boolean }}
 */
function readSqliteFundamentalRow(db, ticker) {
  // Canonical production EAV store (BLK-14 fix: market_rows instead of missing stock_fundamentals table)
  try {
    const eav = db.prepare(
      'SELECT row_json, updated_at FROM market_rows WHERE table_name = ? AND row_key = ? LIMIT 1'
    ).get('stock_fundamentals', ticker);
    if (eav && eav.row_json) {
      const parsed = JSON.parse(eav.row_json);
      if (parsed && typeof parsed === 'object') {
        if (!parsed.updated_at && eav.updated_at) parsed.updated_at = eav.updated_at;
        return parsed;
      }
    }
  } catch (_) {}

  // Legacy flat-table fallback for isolated test DBs creating stock_fundamentals directly
  try {
    const row = db.prepare(
      'SELECT * FROM stock_fundamentals WHERE ticker = ? LIMIT 1'
    ).get(ticker);
    if (row) return row;
  } catch (_) {}
  return null;
}

function getFundamentals(ticker, injections) {
  const t = String(ticker || '').toUpperCase();
  const inj = injections || {};
  const refPrice = inj.refPrice != null ? inj.refPrice : null;

  // 1. VPS market SQLite store (read-only)
  const handle = openStoreReadOnly();
  if (handle) {
    try {
      const row = readSqliteFundamentalRow(handle.db, t);
      if (row) {
        const ex = extractFromRow(row, refPrice);
        return {
          values: ex.values,
          extra: ex.extra,
          source: SOURCE_SQLITE,
          as_of: ex.as_of,
          source_available: true,
        };
      }
    } catch (_) {
      // fall through to the snapshot pipeline
    }
  }

  // 2. financial snapshot pipeline (persisted per-ticker snapshot)
  try {
    const snapPath = path.join(__dirname, '..', 'data', 'financial-snapshots', t + '.json');
    if (fs.existsSync(snapPath)) {
      const doc = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
      const row = doc && doc.fundamental ? Object.assign({}, doc.fundamental, { updated_at: doc.fundamental.fundamental_updated_at }) : doc;
      const ex = extractFromRow(row, refPrice);
      if (Object.values(ex.values).some((v) => v !== null)) {
        return {
          values: ex.values,
          extra: ex.extra,
          source: SOURCE_SNAPSHOT,
          as_of: ex.as_of,
          source_available: true,
        };
      }
    }
  } catch (_) {
    // unreadable snapshot -> fall through to UNKNOWN
  }

  // 3. neither canonical source has the ticker -> honest UNKNOWN, never 0
  return unknownResult();
}

function getBulkFundamentalsMap() {
  const out = new Map();
  const handle = openStoreReadOnly();
  if (!handle) return out;
  try {
    const rows = handle.db.prepare(
      'SELECT row_key, row_json, updated_at FROM market_rows WHERE table_name = ?'
    ).all('stock_fundamentals');
    for (const r of rows) {
      try {
        const parsed = JSON.parse(r.row_json);
        if (!parsed.updated_at && r.updated_at) parsed.updated_at = r.updated_at;
        out.set(String(r.row_key || parsed.ticker || '').toUpperCase(), parsed);
      } catch (_) {}
    }
  } catch (_) {
    try {
      const flat = handle.db.prepare('SELECT * FROM stock_fundamentals').all();
      for (const r of flat) {
        if (r && r.ticker) out.set(String(r.ticker).toUpperCase(), r);
      }
    } catch (_) {}
  }
  return out;
}

module.exports = {
  SOURCE_SQLITE,
  SOURCE_SNAPSHOT,
  SOURCE_UNKNOWN,
  getFundamentals,
  getBulkFundamentalsMap,
  extractFromRow,
  openStoreReadOnly,
  resetCacheForTest,
  marketDbPath
};
