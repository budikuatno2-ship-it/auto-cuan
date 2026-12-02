'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const adminSession = require('./admin-session');
const accountTerms = require('./account-terms');
const userAiCreds = require('./user-ai-credentials');
const entitlements = require('./entitlements');
const portfolioAccounting = require('./portfolio-accounting');
const MoneyFormulas = require('../public/money-sheet-formulas');
const trackRecordLiveLedger = require('./track-record-live-ledger');
const apiTrackRecord = require('../api/track-record');
const beiBacktest = require('../public/js/lib/bei-backtest-engine');
const catatanAdminService = require('./catatan-admin-service');
const canonicalEntitlement = require('./canonical-entitlement');
const couponSsot = require('./coupon-ssot-store');
const accountTermsLib = require('./account-terms');
const vouchersLib = require('./vouchers');
const adminWorkspaceService = require('./admin-workspace-service');
const supportWorkspace = require('./support-workspace-service');

const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' ||
  process.env.VERCEL_ENV === 'production' ||
  process.env.pm_id != null;

function getLocalPersonalDir(opts = {}) {
  if (opts.personalStoreDir) return opts.personalStoreDir;
  if (process.env.AUTO_CUAN_PERSONAL_STORE_DIR) return process.env.AUTO_CUAN_PERSONAL_STORE_DIR;
  return path.join(os.tmpdir(), 'autocuan-workspace-personal-dev');
}

function readJsonStore(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return raw && typeof raw === 'object' ? raw : fallback;
  } catch (_) {
    return fallback;
  }
}

function writeJsonStore(filePath, obj) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2), 'utf8');
}

function buildPriceMap(getLatestUniverseSnapshotRows, opts = {}) {
  if (opts.priceMap && typeof opts.priceMap.get === 'function') return opts.priceMap;
  const out = new Map();
  try {
    const snap = getLatestUniverseSnapshotRows(Date.now(), { useDatasetClock: true });
    for (const r of (snap.rows || [])) {
      const tk = String(r.ticker || '').trim().toUpperCase();
      if (!tk) continue;
      out.set(tk, {
        ticker: tk,
        name: r.name || tk,
        sector: r.sector || '-',
        close: r.price != null && Number.isFinite(Number(r.price)) ? Number(r.price) : null,
        changePct: r.change_pct != null && Number.isFinite(Number(r.change_pct)) ? Number(r.change_pct) : null,
        valueM: r.value_traded != null && Number.isFinite(Number(r.value_traded)) ? Math.round((Number(r.value_traded) / 1e9) * 100) / 100 : null,
        asOf: r.asOf || snap.datasetMaxDate || null
      });
    }
  } catch (_) {}
  return out;
}

/* Safe deterministic money-management formula evaluator using production whitelist grammar (zero eval). */
function evalSafeMoneyFormula(expr, rowValues) {
  if (typeof expr !== 'string' || !expr.trim().startsWith('=')) {
    const n = Number(expr);
    if (!Number.isFinite(n)) return { ok: false, error: 'INVALID_NUMERIC_VALUE' };
    return { ok: true, value: Math.max(0, Math.round(n)) };
  }
  const s = expr.trim();
  const rows = rowValues.map((v, idx) => ({
    id: `r${idx + 1}`,
    type: 'expense',
    category: 'Sheet',
    label: `D${idx + 1}`,
    amount: Math.max(0, Math.round(Number(v) || 0)),
    note: ''
  }));
  const targetIdx = rows.length;
  rows.push({
    id: `r${targetIdx + 1}`,
    type: 'expense',
    category: 'Sheet',
    label: `D${targetIdx + 1}`,
    amount: 0,
    formula: s,
    note: ''
  });
  try {
    MoneyFormulas.calculate(rows, 1e12);
    return { ok: true, value: rows[targetIdx].amount };
  } catch (err) {
    return { ok: false, error: err.message || 'FORMULA_INVALID' };
  }
}

function defaultWatchlistsForUser(userId) {
  return {
    lists: [{ id: `wl-main-${userId}`, name: 'Watchlist Utama', createdAt: new Date().toISOString(), items: [] }],
    activeListId: `wl-main-${userId}`
  };
}

async function loadWatchlistsState(session, db, opts) {
  const userId = String(session.userId || '').trim();
  if (!db) {
    if (IS_PRODUCTION && !opts.personalStoreDir) {
      return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Penyimpanan Watchlist belum dikonfigurasi pada runtime produksi.' };
    }
    const storePath = path.join(getLocalPersonalDir(opts), 'user-watchlists.json');
    const doc = readJsonStore(storePath, { byUser: {} });
    if (!doc.byUser[userId]) {
      doc.byUser[userId] = defaultWatchlistsForUser(userId);
      writeJsonStore(storePath, doc);
    }
    return {
      ok: true,
      storageMode: 'local_dev_store',
      userWl: doc.byUser[userId],
      doc,
      save: async (nextUserWl) => {
        doc.byUser[userId] = nextUserWl;
        writeJsonStore(storePath, doc);
      },
      findListOwnerOther: (listId) => Object.entries(doc.byUser).some(([uid, u]) => uid !== userId && (u.lists || []).some((l) => l.id === listId))
    };
  }

  // Supabase backend: read app_user_portfolio_state.state.watchlists + merge app_user_watchlists rows
  try {
    const [pfRes, wlRes] = await Promise.all([
      db.from('app_user_portfolio_state').select('state, updated_at').eq('user_id', userId).maybeSingle(),
      db.from('app_user_watchlists').select('id, ticker, notes, created_at, updated_at').eq('user_id', userId).order('created_at', { ascending: false })
    ]);
    if (pfRes?.error && wlRes?.error) {
      return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Database Watchlist belum siap.' };
    }
    const pfState = (pfRes && pfRes.data && pfRes.data.state && typeof pfRes.data.state === 'object') ? { ...pfRes.data.state } : {};
    let userWl = pfState.watchlists && Array.isArray(pfState.watchlists.lists)
      ? pfState.watchlists
      : defaultWatchlistsForUser(userId);

    // Ensure items present in legacy app_user_watchlists table appear in main list
    if (wlRes && !wlRes.error && Array.isArray(wlRes.data) && wlRes.data.length) {
      const mainList = userWl.lists[0];
      const known = new Set(userWl.lists.flatMap((l) => (l.items || []).map((x) => x.ticker)));
      for (const row of wlRes.data) {
        const tk = String(row.ticker || '').toUpperCase();
        if (tk && !known.has(tk)) {
          mainList.items.push({ ticker: tk, targetPrice: null, notes: row.notes || '', addedAt: row.created_at || new Date().toISOString() });
        }
      }
    }

    return {
      ok: true,
      storageMode: 'supabase',
      userWl,
      doc: null,
      save: async (nextUserWl, syncOp) => {
        const nextState = { ...pfState, watchlists: nextUserWl };
        const nowIso = new Date().toISOString();
        if (pfRes && pfRes.data) {
          await db.from('app_user_portfolio_state').update({ state: nextState, updated_at: nowIso }).eq('user_id', userId);
        } else {
          await db.from('app_user_portfolio_state').insert({ user_id: userId, state: nextState, updated_at: nowIso });
        }
        if (syncOp && syncOp.type === 'upsert') {
          try {
            await db.from('app_user_watchlists').upsert({
              user_id: userId,
              ticker: syncOp.ticker,
              notes: syncOp.notes || null,
              updated_at: nowIso
            }, { onConflict: 'user_id,ticker' });
          } catch (_) {}
        } else if (syncOp && syncOp.type === 'delete') {
          try {
            await db.from('app_user_watchlists').delete().eq('user_id', userId).eq('ticker', syncOp.ticker);
          } catch (_) {}
        }
      },
      findListOwnerOther: () => false
    };
  } catch (_) {
    return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Gagal terhubung ke database Watchlist.' };
  }
}

async function loadPortfolioRecord(session, db, opts) {
  const userId = String(session.userId || '').trim();
  if (!db) {
    if (IS_PRODUCTION && !opts.personalStoreDir) {
      return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Penyimpanan Portofolio belum dikonfigurasi pada runtime produksi.' };
    }
    const storePath = path.join(getLocalPersonalDir(opts), 'user-portfolios.json');
    const doc = readJsonStore(storePath, { byUser: {} });
    if (!doc.byUser[userId]) {
      doc.byUser[userId] = { transactions: [], plans: [] };
      writeJsonStore(storePath, doc);
    }
    return {
      ok: true,
      storageMode: 'local_dev_store',
      rec: doc.byUser[userId],
      updatedAt: null,
      save: async (nextRec) => {
        doc.byUser[userId] = nextRec;
        writeJsonStore(storePath, doc);
      },
      findTxOwnerOther: (txId) => Object.entries(doc.byUser).some(([uid, u]) => uid !== userId && (u.transactions || []).some((t) => t.id === txId))
    };
  }

  try {
    const res = await db.from('app_user_portfolio_state').select('state, updated_at').eq('user_id', userId).maybeSingle();
    if (res.error) return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Database Portofolio belum siap.' };
    const st = (res.data && res.data.state && typeof res.data.state === 'object') ? { ...res.data.state } : {};
    const rec = {
      transactions: Array.isArray(st.ledgerTransactions) ? st.ledgerTransactions : [],
      plans: Array.isArray(st.plans) ? st.plans : []
    };
    return {
      ok: true,
      storageMode: 'supabase',
      rec,
      updatedAt: res.data?.updated_at || null,
      save: async (nextRec) => {
        const nextState = { ...st, version: 1, ledgerTransactions: nextRec.transactions, plans: nextRec.plans };
        const nowIso = new Date().toISOString();
        if (res.data) {
          await db.from('app_user_portfolio_state').update({ state: nextState, updated_at: nowIso }).eq('user_id', userId);
        } else {
          await db.from('app_user_portfolio_state').insert({ user_id: userId, state: nextState, updated_at: nowIso });
        }
      },
      findTxOwnerOther: () => false
    };
  } catch (_) {
    return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Gagal terhubung ke database Portofolio.' };
  }
}

async function loadMoneyRecord(session, db, opts, month) {
  const userId = String(session.userId || '').trim();
  const defaultRec = {
    month,
    incomeSalary: 0,
    incomeSide: 0,
    incomeOther: 0,
    expenseNecessities: 0,
    expenseWants: 0,
    savingsEmergency: 0,
    tradingCapitalAllocation: 0,
    financialGoalLabel: 'Dana Cadangan & Modal Riset',
    financialGoalTargetIdr: 0,
    customRows: [
      { id: 'r1', label: 'Biaya Data & Riset', rawValue: '0', evaluated: 0 },
      { id: 'r2', label: 'Cadangan Fee & Meterai', rawValue: '0', evaluated: 0 },
      { id: 'r3', label: 'Total Biaya Operasional (=SUM(D1:D2))', rawValue: '=SUM(D1:D2)', evaluated: 0 }
    ],
    notes: ''
  };

  if (!db) {
    if (IS_PRODUCTION && !opts.personalStoreDir) {
      return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Database Kelola Keuangan belum tersedia pada produksi.' };
    }
    const mmPath = path.join(getLocalPersonalDir(opts), 'user-money-management.json');
    const doc = readJsonStore(mmPath, { byUser: {} });
    if (!doc.byUser[userId]) {
      doc.byUser[userId] = { ...defaultRec };
      writeJsonStore(mmPath, doc);
    }
    return {
      ok: true,
      storageMode: 'local_dev_store',
      record: { ...defaultRec, ...doc.byUser[userId], month },
      save: async (nextRec) => {
        doc.byUser[userId] = nextRec;
        writeJsonStore(mmPath, doc);
      }
    };
  }

  try {
    const res = await db.from('user_personal_cashflow').select('*').eq('user_id', userId).eq('month', month).maybeSingle();
    if (res.error) return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Gagal membaca catatan kas dari database.' };
    const row = res.data || {};
    const sd = (row.sheet_data && typeof row.sheet_data === 'object') ? row.sheet_data : {};
    const record = {
      month,
      incomeSalary: Number(row.income_salary) || 0,
      incomeSide: Number(row.income_side) || 0,
      incomeOther: Number(row.income_other) || 0,
      expenseNecessities: Number(row.expense_necessities) || 0,
      expenseWants: Number(row.expense_wants) || 0,
      savingsEmergency: Number(row.savings_emergency) || 0,
      tradingCapitalAllocation: Number(row.trading_capital_allocation) || 0,
      financialGoalLabel: sd.financialGoalLabel || defaultRec.financialGoalLabel,
      financialGoalTargetIdr: Number(sd.financialGoalTargetIdr) || 0,
      customRows: Array.isArray(sd.customRows) && sd.customRows.length ? sd.customRows : defaultRec.customRows,
      notes: String(row.notes || '')
    };
    return {
      ok: true,
      storageMode: 'supabase',
      record,
      save: async (nextRec) => {
        await db.from('user_personal_cashflow').upsert({
          user_id: userId,
          month,
          income_salary: nextRec.incomeSalary,
          income_side: nextRec.incomeSide,
          income_other: nextRec.incomeOther || 0,
          expense_necessities: nextRec.expenseNecessities,
          expense_wants: nextRec.expenseWants,
          savings_emergency: nextRec.savingsEmergency,
          trading_capital_allocation: nextRec.tradingCapitalAllocation,
          notes: String(nextRec.notes || '').slice(0, 500),
          sheet_data: {
            financialGoalLabel: nextRec.financialGoalLabel,
            financialGoalTargetIdr: nextRec.financialGoalTargetIdr,
            customRows: nextRec.customRows
          },
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,month' });
      }
    };
  } catch (_) {
    return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Koneksi database Kelola Keuangan terputus.' };
  }
}

async function loadAccountPrefs(session, db, opts) {
  const userId = String(session.userId || '').trim();
  const defaults = { defaultTimeframe: '1D', riskProfile: 'MEDIUM', notifyEmail: true, notifyTelegram: false };
  if (!db) {
    if (IS_PRODUCTION && !opts.personalStoreDir) return { prefs: defaults, email: null, storageMode: 'unavailable' };
    const accPath = path.join(getLocalPersonalDir(opts), 'user-account-prefs.json');
    const doc = readJsonStore(accPath, { byUser: {} });
    const rec = doc.byUser[userId] || { prefs: defaults, email: session.email || null };
    return {
      prefs: { ...defaults, ...(rec.prefs || {}) },
      email: rec.email || session.email || null,
      storageMode: 'local_dev_store',
      save: async (patch) => {
        doc.byUser[userId] = { ...rec, ...patch, updatedAt: new Date().toISOString() };
        writeJsonStore(accPath, doc);
      }
    };
  }
  try {
    const pfRes = await db.from('app_user_portfolio_state').select('state').eq('user_id', userId).maybeSingle();
    const st = (pfRes && pfRes.data && pfRes.data.state && typeof pfRes.data.state === 'object') ? { ...pfRes.data.state } : {};
    return {
      prefs: { ...defaults, ...(st.preferences || {}) },
      email: null,
      storageMode: 'supabase',
      save: async (patch) => {
        const nowIso = new Date().toISOString();
        if (patch.email) {
          await db.from('app_users').update({ email: patch.email }).eq('id', userId);
        }
        if (patch.prefs) {
          const nextState = { ...st, preferences: patch.prefs };
          if (pfRes && pfRes.data) {
            await db.from('app_user_portfolio_state').update({ state: nextState, updated_at: nowIso }).eq('user_id', userId);
          } else {
            await db.from('app_user_portfolio_state').insert({ user_id: userId, state: nextState, updated_at: nowIso });
          }
        }
      }
    };
  } catch (_) {
    return { prefs: defaults, email: null, storageMode: 'supabase' };
  }
}

async function getUserWatchlistSummaryForDashboard(session, db, deps = {}) {
  const { getLatestUniverseSnapshotRows, isProOrHigherRole, opts = {} } = deps;
  if (!session || !isProOrHigherRole || !isProOrHigherRole(session.role)) {
    return { items: [], count: 0, isPersonalWatchlist: false, note: 'Watchlist Pribadi aktif pada paket PRO/VIP/Admin.' };
  }
  const store = await loadWatchlistsState(session, db, opts);
  if (!store.ok) {
    return { items: [], count: 0, isPersonalWatchlist: false, note: 'Watchlist terhubung ke modul Pantau.' };
  }
  const priceMap = buildPriceMap(getLatestUniverseSnapshotRows, opts);
  const active = store.userWl.lists.find((l) => l.id === store.userWl.activeListId) || store.userWl.lists[0];
  const items = (active?.items || []).map((it) => {
    const p = priceMap.get(it.ticker);
    return {
      ticker: it.ticker,
      listName: active.name,
      targetPrice: it.targetPrice ?? null,
      notes: it.notes || '',
      close: p ? p.close : null,
      changePct: p ? p.changePct : null,
      valueM: p ? p.valueM : null,
      asOf: p ? p.asOf : null,
      priceStatus: p && p.close != null ? 'EOD_AVAILABLE' : 'DATA_UNAVAILABLE'
    };
  });
  return {
    isPersonalWatchlist: true,
    storageMode: store.storageMode,
    listName: active?.name || 'Watchlist Utama',
    count: items.length,
    items
  };
}

async function handleWorkspace4rCdeRequest(req, res, urlPath, uParams, session, deps) {
  const {
    sendJson,
    readJsonBody,
    isProOrHigherRole,
    getLatestUniverseSnapshotRows,
    db,
    opts = {}
  } = deps;
  const method = String(req.method || 'GET').toUpperCase();

  // ==================== CP1 A: WATCHLIST PERSONAL ====================
  if (urlPath.startsWith('/api/workspace/watchlist')) {
    if (!isProOrHigherRole(session.role)) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_TIER_PRO_REQUIRED', message: 'Watchlist Personal memerlukan paket PRO, VIP, atau Admin.' });
      return true;
    }
    const store = await loadWatchlistsState(session, db, opts);
    if (!store.ok) {
      sendJson(res, store.status || 503, { ok: false, error: store.error, message: store.message });
      return true;
    }
    const priceMap = buildPriceMap(getLatestUniverseSnapshotRows, opts);

    if (urlPath === '/api/workspace/watchlist' && method === 'GET') {
      const lists = store.userWl.lists.map((l) => ({
        ...l,
        items: (l.items || []).map((it) => {
          const p = priceMap.get(it.ticker);
          return {
            ...it,
            name: p?.name || it.ticker,
            sector: p?.sector || '-',
            lastPrice: p && p.close != null ? p.close : null,
            changePct: p ? p.changePct : null,
            priceDate: p ? p.asOf : null,
            priceStatus: p && p.close != null ? 'EOD_AVAILABLE' : 'DATA_UNAVAILABLE'
          };
        })
      }));
      sendJson(res, 200, {
        ok: true,
        userId: session.userId,
        storageMode: store.storageMode,
        activeListId: store.userWl.activeListId,
        lists
      });
      return true;
    }

    if (urlPath === '/api/workspace/watchlist/lists' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (e) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const name = String(body.name || '').trim().slice(0, 60);
      if (!name) {
        sendJson(res, 400, { ok: false, error: 'NAME_REQUIRED', message: 'Nama daftar pantau wajib diisi.' });
        return true;
      }
      const newList = { id: 'wl-' + crypto.randomBytes(4).toString('hex'), name, createdAt: new Date().toISOString(), items: [] };
      store.userWl.lists.push(newList);
      store.userWl.activeListId = newList.id;
      await store.save(store.userWl);
      sendJson(res, 201, { ok: true, list: newList, storageMode: store.storageMode });
      return true;
    }

    if (urlPath === '/api/workspace/watchlist/items' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (e) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const listId = String(body.listId || store.userWl.activeListId);
      const list = store.userWl.lists.find((l) => l.id === listId);
      if (!list) {
        const ownedOther = store.findListOwnerOther(listId);
        sendJson(res, ownedOther ? 403 : 404, { ok: false, error: ownedOther ? 'FORBIDDEN_CROSS_USER' : 'LIST_NOT_FOUND' });
        return true;
      }
      const tk = String(body.ticker || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!/^[A-Z0-9]{4,6}$/.test(tk)) {
        sendJson(res, 400, { ok: false, error: 'INVALID_TICKER', message: 'Kode saham harus 4 hingga 6 karakter alfanumerik.' });
        return true;
      }
      const targetPrice = body.targetPrice != null && body.targetPrice !== '' ? Number(body.targetPrice) : null;
      if (targetPrice != null && (!Number.isFinite(targetPrice) || targetPrice <= 0)) {
        sendJson(res, 400, { ok: false, error: 'INVALID_TARGET_PRICE', message: 'Harga target pantau harus positif.' });
        return true;
      }
      const notes = String(body.notes || '').trim().slice(0, 240);
      const existing = list.items.find((x) => x.ticker === tk);
      if (existing) {
        existing.targetPrice = targetPrice;
        existing.notes = notes;
        existing.updatedAt = new Date().toISOString();
      } else {
        list.items.unshift({ ticker: tk, targetPrice, notes, addedAt: new Date().toISOString() });
      }
      store.userWl.activeListId = list.id;
      await store.save(store.userWl, { type: 'upsert', ticker: tk, notes });
      sendJson(res, 201, { ok: true, listId: list.id, item: existing || list.items[0], storageMode: store.storageMode });
      return true;
    }

    const delItemMatch = urlPath.match(/^\/api\/workspace\/watchlist\/items\/([a-zA-Z0-9_-]+)\/([A-Za-z0-9]+)$/);
    if (delItemMatch && method === 'DELETE') {
      const listId = delItemMatch[1];
      const tk = delItemMatch[2].toUpperCase();
      const list = store.userWl.lists.find((l) => l.id === listId);
      if (!list) {
        const ownedOther = store.findListOwnerOther(listId);
        sendJson(res, ownedOther ? 403 : 404, { ok: false, error: ownedOther ? 'FORBIDDEN_CROSS_USER' : 'LIST_NOT_FOUND' });
        return true;
      }
      const idx = list.items.findIndex((i) => i.ticker === tk);
      if (idx < 0) {
        sendJson(res, 404, { ok: false, error: 'ITEM_NOT_FOUND' });
        return true;
      }
      const removed = list.items.splice(idx, 1)[0];
      await store.save(store.userWl, { type: 'delete', ticker: tk });
      sendJson(res, 200, { ok: true, removed, storageMode: store.storageMode });
      return true;
    }
  }

  // ==================== CP1 B: PORTFOLIO WORKSTATION ====================
  if (urlPath.startsWith('/api/workspace/portfolio')) {
    if (!isProOrHigherRole(session.role)) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_TIER_PRO_REQUIRED', message: 'Portfolio Workstation memerlukan paket PRO, VIP, atau Admin.' });
      return true;
    }
    const store = await loadPortfolioRecord(session, db, opts);
    if (!store.ok) {
      sendJson(res, store.status || 503, { ok: false, error: store.error, message: store.message });
      return true;
    }
    const priceMap = buildPriceMap(getLatestUniverseSnapshotRows, opts);

    if (urlPath === '/api/workspace/portfolio' && method === 'GET') {
      const computed = portfolioAccounting.computePortfolioLedger(store.rec.transactions, priceMap);
      sendJson(res, 200, {
        ok: true,
        userId: session.userId,
        storageMode: store.storageMode,
        ...computed,
        plans: store.rec.plans || []
      });
      return true;
    }

    if (urlPath === '/api/workspace/portfolio/transactions' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (e) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const type = String(body.type || '').toUpperCase();
      if (!['BUY', 'SELL', 'DEPOSIT', 'WITHDRAW', 'DIVIDEND', 'SPLIT'].includes(type)) {
        sendJson(res, 400, { ok: false, error: 'INVALID_TX_TYPE', message: 'Jenis transaksi tidak didukung.' });
        return true;
      }
      const tx = {
        id: 'tx-' + crypto.randomBytes(4).toString('hex'),
        createdAt: new Date().toISOString(),
        date: String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        type,
        ticker: body.ticker ? String(body.ticker).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : undefined,
        lots: body.lots != null && body.lots !== '' ? Number(body.lots) : undefined,
        priceIdr: body.priceIdr != null && body.priceIdr !== '' ? Number(body.priceIdr) : undefined,
        feePct: body.feePct != null && body.feePct !== '' ? Number(body.feePct) : undefined,
        amountIdr: body.amountIdr != null && body.amountIdr !== '' ? Number(body.amountIdr) : undefined,
        splitRatio: body.splitRatio != null && body.splitRatio !== '' ? Number(body.splitRatio) : undefined,
        note: String(body.note || '').trim().slice(0, 160)
      };
      const candidateTxs = [...store.rec.transactions, tx];
      const sim = portfolioAccounting.computePortfolioLedger(candidateTxs, priceMap);
      const lastErr = sim.validationErrors.find((e) => e.id === tx.id);
      if (lastErr) {
        const errMsgMap = {
          INSUFFICIENT_CASH_FOR_BUY: 'Kas RDL tidak mencukupi untuk pembelian beserta fee.',
          INSUFFICIENT_CASH_FOR_WITHDRAWAL: 'Saldo kas RDL tidak mencukupi untuk penarikan.',
          OVERSELL_EXCEEDS_HOLDING: 'Jumlah lot jual melebihi posisi kepemilikan aktif.',
          INVALID_BUY_INPUT: 'Data beli tidak valid (lot harus bilangan bulat >= 1 dan harga > 0).',
          INVALID_SELL_INPUT: 'Data jual tidak valid (lot harus bilangan bulat >= 1 dan harga > 0).'
        };
        sendJson(res, 400, { ok: false, error: lastErr.error, message: errMsgMap[lastErr.error] || 'Transaksi ditolak oleh validator akuntansi portofolio.' });
        return true;
      }
      store.rec.transactions.push(tx);
      await store.save(store.rec);
      sendJson(res, 201, { ok: true, tx, portfolio: sim, storageMode: store.storageMode });
      return true;
    }

    const delTxMatch = urlPath.match(/^\/api\/workspace\/portfolio\/transactions\/([a-zA-Z0-9_-]+)$/);
    if (delTxMatch && method === 'DELETE') {
      const txId = delTxMatch[1];
      const idx = store.rec.transactions.findIndex((t) => t.id === txId);
      if (idx < 0) {
        const ownedOther = store.findTxOwnerOther(txId);
        sendJson(res, ownedOther ? 403 : 404, { ok: false, error: ownedOther ? 'FORBIDDEN_CROSS_USER' : 'TX_NOT_FOUND' });
        return true;
      }
      store.rec.transactions.splice(idx, 1);
      await store.save(store.rec);
      sendJson(res, 200, { ok: true, portfolio: portfolioAccounting.computePortfolioLedger(store.rec.transactions, priceMap), storageMode: store.storageMode });
      return true;
    }

    if (urlPath === '/api/workspace/portfolio/plans' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (e) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const tk = String(body.ticker || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      const entry = Number(body.entryPriceIdr);
      const sl = Number(body.stopLossIdr);
      const tp1 = body.tp1Idr != null && body.tp1Idr !== '' ? Number(body.tp1Idr) : null;
      const lots = Math.max(1, Math.floor(Number(body.lots) || 1));
      if (!/^[A-Z0-9]{4,6}$/.test(tk) || !Number.isFinite(entry) || entry <= 0 || !Number.isFinite(sl) || sl <= 0 || sl >= entry) {
        sendJson(res, 400, { ok: false, error: 'INVALID_PLAN_LEVELS', message: 'Kode emiten, harga beli, dan Stop Loss wajib valid (Stop Loss < Harga Beli).' });
        return true;
      }
      if (tp1 !== null && (!Number.isFinite(tp1) || tp1 <= entry)) {
        sendJson(res, 400, { ok: false, error: 'INVALID_PLAN_TP1', message: 'Target 1 wajib lebih tinggi dari Harga Beli.' });
        return true;
      }
      const plan = {
        id: 'plan-' + crypto.randomBytes(4).toString('hex'),
        ticker: tk,
        entryPriceIdr: entry,
        stopLossIdr: sl,
        tp1Idr: tp1,
        lots,
        note: String(body.note || '').trim().slice(0, 140),
        createdAt: new Date().toISOString()
      };
      store.rec.plans = store.rec.plans || [];
      store.rec.plans.unshift(plan);
      await store.save(store.rec);
      sendJson(res, 201, { ok: true, plan, storageMode: store.storageMode });
      return true;
    }

    const delPlanMatch = urlPath.match(/^\/api\/workspace\/portfolio\/plans\/([a-zA-Z0-9_-]+)$/);
    if (delPlanMatch && method === 'DELETE') {
      const pid = delPlanMatch[1];
      const idx = (store.rec.plans || []).findIndex((p) => p.id === pid);
      if (idx < 0) {
        sendJson(res, 404, { ok: false, error: 'PLAN_NOT_FOUND' });
        return true;
      }
      const removed = store.rec.plans.splice(idx, 1)[0];
      await store.save(store.rec);
      sendJson(res, 200, { ok: true, removed });
      return true;
    }
  }

  // ==================== CP1 C: KELOLA KEUANGAN ====================
  if (urlPath === '/api/workspace/money-management') {
    const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const reqMonth = String(uParams.get('month') || nowWib.toISOString().slice(0, 7)).trim();
    const month = /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(reqMonth) ? reqMonth : nowWib.toISOString().slice(0, 7);

    const mmStore = await loadMoneyRecord(session, db, opts, month);
    if (!mmStore.ok) {
      sendJson(res, mmStore.status || 503, { ok: false, error: mmStore.error, message: mmStore.message });
      return true;
    }
    const pfStore = await loadPortfolioRecord(session, db, opts);
    const plans = (pfStore.ok && pfStore.rec && Array.isArray(pfStore.rec.plans)) ? pfStore.rec.plans : [];
    const openPlansHeatIdr = plans.reduce((sum, pl) => sum + Math.max(0, (Number(pl.entryPriceIdr) - Number(pl.stopLossIdr)) * Number(pl.lots || 0) * 100), 0);

    if (method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        userId: session.userId,
        storageMode: mmStore.storageMode,
        record: mmStore.record,
        linkedPortfolio: { openPlansHeatIdr, plansCount: plans.length }
      });
      return true;
    }

    if (method === 'PUT') {
      let body;
      try { body = await readJsonBody(req); } catch (e) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const cur = { ...mmStore.record };
      const numFields = ['incomeSalary', 'incomeSide', 'incomeOther', 'expenseNecessities', 'expenseWants', 'savingsEmergency', 'tradingCapitalAllocation', 'financialGoalTargetIdr'];
      for (const k of numFields) {
        if (body[k] != null) cur[k] = Math.max(0, Math.round(Number(body[k]) || 0));
      }
      if (body.financialGoalLabel != null) cur.financialGoalLabel = String(body.financialGoalLabel).trim().slice(0, 80);
      if (body.notes != null) cur.notes = String(body.notes).trim().slice(0, 500);
      if (Array.isArray(body.customRows)) {
        const sliceRows = body.customRows.slice(0, 24);
        const baseVals = sliceRows.map((r) => (typeof r.rawValue === 'string' && r.rawValue.trim().startsWith('=') ? 0 : Math.max(0, Math.round(Number(r.rawValue) || 0))));
        const evaluatedRows = [];
        for (let idx = 0; idx < sliceRows.length; idx++) {
          const r = sliceRows[idx] || {};
          const raw = String(r.rawValue ?? '0').trim().slice(0, 120);
          const ev = evalSafeMoneyFormula(raw, baseVals);
          if (!ev.ok) {
            sendJson(res, 400, { ok: false, error: 'INVALID_FORMULA', message: ev.error });
            return true;
          }
          baseVals[idx] = ev.value;
          evaluatedRows.push({
            id: String(r.id || `r${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, ''),
            label: String(r.label || `Baris D${idx + 1}`).trim().slice(0, 80),
            rawValue: raw,
            evaluated: Math.round(ev.value)
          });
        }
        cur.customRows = evaluatedRows;
      }
      await mmStore.save(cur);
      sendJson(res, 200, { ok: true, record: cur, storageMode: mmStore.storageMode });
      return true;
    }
  }

  // ==================== CP1 D: PUSAT AKUN ====================
  if (urlPath.startsWith('/api/workspace/account')) {
    const accStore = await loadAccountPrefs(session, db, opts);
    const byokRes = await userAiCreds.getUserAiProfile(db, session.userId, { includeRawKey: false, storePath: opts.byokStorePath });
    const byokCfg = (byokRes && byokRes.config) || { hasKey: false, maskedKey: null, provider: null };

    if (urlPath === '/api/workspace/account' && method === 'GET') {
      let profile = {
        userId: session.userId,
        username: session.username,
        email: accStore.email || session.email || null,
        role: session.role,
        approvalStatus: 'approved',
        telegramLinked: false,
        telegramHandle: null,
        telegramVerifiedAt: null,
        terms: accountTerms.publicTermsMetadata(),
        termsAccepted: null,
        subscription: {
          tier: session.role,
          activePlanCode: session.role === 'VIP' ? 'LIFETIME_OR_VIP' : (session.role === 'PRO' ? 'PRO_ACTIVE' : 'FREE'),
          status: ['PRO', 'VIP', 'ADMIN'].includes(session.role) ? 'active' : 'free',
          lifetime: false
        }
      };

      if (db) {
        try {
          const [uRes, tgRes, tmRes] = await Promise.all([
            db.from('app_users').select('id, username, email, role, is_approved, is_blocked, created_at, last_login_at').eq('id', session.userId).maybeSingle(),
            db.from('app_user_telegram_verifications').select('telegram_user_id, telegram_verified_at, channel_joined_at').eq('user_id', session.userId).maybeSingle(),
            db.from('account_terms_acceptances').select('terms_version, acceptance_source, accepted_at').eq('user_id', session.userId).order('accepted_at', { ascending: false }).limit(1)
          ]);
          if (uRes && uRes.data) {
            profile.username = String(uRes.data.username || session.username).toLowerCase();
            profile.email = uRes.data.email || profile.email;
            profile.approvalStatus = uRes.data.is_approved === true ? 'approved' : 'pending';
            profile.createdAt = uRes.data.created_at || null;
            profile.lastLoginAt = uRes.data.last_login_at || null;
          }
          if (tgRes && tgRes.data && tgRes.data.telegram_verified_at) {
            profile.telegramLinked = true;
            profile.telegramUserId = String(tgRes.data.telegram_user_id || '');
            profile.telegramVerifiedAt = tgRes.data.telegram_verified_at;
          }
          if (tmRes && Array.isArray(tmRes.data) && tmRes.data[0]) {
            profile.termsAccepted = tmRes.data[0];
          }
          try {
            const ent = await entitlements.resolveEntitlements(
              { id: session.userId, username: profile.username, role: session.role, isAdmin: session.isAdmin === true },
              uRes?.data || null,
              db
            );
            if (ent) {
              profile.subscription = {
                tier: String(ent.access_level || session.role).toUpperCase(),
                activePlanCode: ent.current_plan || (session.role === 'ADMIN' ? 'ADMIN' : 'FREE'),
                status: ent.entitlement_status || 'none',
                expiresAt: ent.expires_at || null,
                lifetime: ent.lifetime_state === 'active' || ent.lifetime_state === 'lifetime'
              };
            }
          } catch (_) {}
        } catch (_) {}
      }

      sendJson(res, 200, {
        ok: true,
        storageMode: accStore.storageMode,
        profile,
        preferences: accStore.prefs,
        sessions: [
          {
            sidPreview: String(session.userId || 'sess').slice(0, 8) + '...',
            device: String(req.headers?.['user-agent'] || 'Peramban Aktif').slice(0, 64),
            lastActiveAt: new Date().toISOString(),
            current: true
          }
        ],
        subscription: profile.subscription,
        userByokSummary: {
          hasKey: Boolean(byokCfg.hasKey),
          maskedKey: byokCfg.maskedKey || null,
          provider: byokCfg.provider || null,
          separatedFromAdminSiMata: true
        }
      });
      return true;
    }

    if (urlPath === '/api/workspace/account/preferences' && method === 'PUT') {
      let body;
      try { body = await readJsonBody(req); } catch (e) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const nextPrefs = {
        defaultTimeframe: ['1D', '1W', '15m', '1H'].includes(String(body.defaultTimeframe)) ? String(body.defaultTimeframe) : accStore.prefs.defaultTimeframe,
        riskProfile: ['CONSERVATIVE', 'MEDIUM', 'AGGRESSIVE'].includes(String(body.riskProfile)) ? String(body.riskProfile) : accStore.prefs.riskProfile,
        notifyEmail: body.notifyEmail !== undefined ? Boolean(body.notifyEmail) : accStore.prefs.notifyEmail,
        notifyTelegram: body.notifyTelegram !== undefined ? Boolean(body.notifyTelegram) : accStore.prefs.notifyTelegram,
        updatedAt: new Date().toISOString()
      };
      if (typeof accStore.save === 'function') await accStore.save({ prefs: nextPrefs });
      sendJson(res, 200, { ok: true, preferences: nextPrefs, storageMode: accStore.storageMode });
      return true;
    }

    if (urlPath === '/api/workspace/account/email' && method === 'PUT') {
      let body;
      try { body = await readJsonBody(req); } catch (e) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const cleanEmail = String(body.email || '').trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        sendJson(res, 400, { ok: false, error: 'INVALID_EMAIL', message: 'Format alamat email tidak valid.' });
        return true;
      }
      if (IS_PRODUCTION && !db) {
        sendJson(res, 503, { ok: false, error: 'STORAGE_UNAVAILABLE', message: 'Database akun belum tersedia.' });
        return true;
      }
      if (typeof accStore.save === 'function') await accStore.save({ email: cleanEmail });
      sendJson(res, 200, { ok: true, email: cleanEmail, storageMode: accStore.storageMode });
      return true;
    }

    if (urlPath === '/api/workspace/account/sessions/revoke-others' && method === 'POST') {
      if (db && typeof adminSession.setSessionRevokedAt === 'function') {
        try {
          await adminSession.setSessionRevokedAt(db, session.userId);
        } catch (_) {}
      }
      sendJson(res, 200, { ok: true, revokedBeforeIso: new Date().toISOString(), message: 'Penanda pencabutan sesi perangkat lain tercatat.' });
      return true;
    }
  }

  // ==================== CP2: TRACK RECORD (3-WAY SEPARATION) & STRATEGY LAB ====================
  if (urlPath.startsWith('/api/workspace/track-record')) {
    if (!isProOrHigherRole(session.role)) {
      sendJson(res, 403, {
        ok: false,
        error: 'FORBIDDEN_TIER_PRO_REQUIRED',
        message: 'Track Record Resmi & Strategy Lab memerlukan paket PRO, VIP, atau Admin.'
      });
      return true;
    }

    const resolveDataJsonFn = typeof opts.resolveDataJson === 'function'
      ? opts.resolveDataJson
      : deps.resolveDataJson;
    const readCandlesFn = typeof opts.readRealDailyCandles === 'function'
      ? opts.readRealDailyCandles
      : deps.readRealDailyCandles;
    const normalizeTkFn = typeof opts.normalizeTickerParam === 'function'
      ? opts.normalizeTickerParam
      : (deps.normalizeTickerParam || ((v, fb = 'BBCA') => {
          const clean = String(v || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
          return clean || fb;
        }));

    /** Converts backend 1D OHLCV bars (`time`) into beiBacktest canonical format (`date`). */
    function toBacktestCandles(rawSeries) {
      const list = Array.isArray(rawSeries?.candles) ? rawSeries.candles : (Array.isArray(rawSeries) ? rawSeries : []);
      return list
        .map((c) => ({
          date: String(c.date || c.time || '').slice(0, 10),
          open: Number(c.open),
          high: Number(c.high),
          low: Number(c.low),
          close: Number(c.close),
          volume: c.volume != null && Number.isFinite(Number(c.volume)) ? Number(c.volume) : 0
        }))
        .filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.date) && c.close > 0);
    }

    /** Audits existing local snapshot archives against canonical Stored-Signal Replay rules (fail-closed). */
    function buildStoredSignalAudit() {
      const top5Res = typeof resolveDataJsonFn === 'function' ? resolveDataJsonFn('top5-radar.json') : { ok: false };
      const top5Rows = Array.isArray(top5Res?.data?.top5) ? top5Res.data.top5 : [];
      let checked = 0;
      let validCanonical = 0;
      const missingFields = new Set();
      for (const row of top5Rows) {
        checked += 1;
        const candidate = {
          signalId: row.signal_id || row.snapshot_id ? `${row.snapshot_id || 'snap'}-${row.ticker || ''}` : '',
          snapshotId: row.snapshot_id,
          scoreVersion: row.score_version,
          ticker: row.ticker,
          horizon: row.horizon || 'POTENSI_BESOK',
          publicationStatus: row.publication_blocked ? 'BLOCKED' : (row.snapshot_id ? 'READY' : ''),
          actionabilityState: row.actionability_state || (row.actionable === true ? 'READY' : 'UNKNOWN'),
          publicationTimestamp: top5Res?.data?.generated_at || null,
          availabilityTimestamp: row.availability_timestamp || null,
          entryLow: row.entry1 ?? row.entry_low,
          entryHigh: row.entry2 ?? row.entry_high,
          sl: row.sl,
          tp1: row.tp1,
          is_actionable: row.actionable === true
        };
        const v = beiBacktest.validateCanonicalStoredSignal(candidate, row.ticker, Number.MAX_SAFE_INTEGER, candidate.horizon);
        if (v.ok) validCanonical += 1;
        else if (v.reason) missingFields.add(v.reason);
      }
      const uniqueDates = new Set(top5Rows.map((r) => r.session_date || r.as_of).filter(Boolean));
      const multiRegimeReady = validCanonical >= 30 && uniqueDates.size >= 20;
      return {
        checkedRows: checked,
        validCanonicalRows: validCanonical,
        distinctSnapshotDates: uniqueDates.size,
        multiRegimeReady,
        status: multiRegimeReady ? 'READY' : 'BLOCKED',
        reasonCode: 'STORED_SIGNALS_MISSING_NO_FALLBACK',
        sampleRejectionReasons: Array.from(missingFields).slice(0, 6),
        note: 'Arsip snapshot disk hanya menyimpan tanggal tunggal terbaru tanpa riwayat availabilityTimestamp multi-rezim pre-entry. Stored-Signal Replay dikunci BLOCKED secara fail-closed (tidak ada fallback teknikal).'
      };
    }

    const VALIDITY_HAZARDS_AUDIT = [
      { id: 'SURVIVORSHIP', label: 'Survivorship Bias (Universe Aktif SQLite)', status: 'MITIGATED_DISCLOSED', detail: 'Data 963+ emiten berasal dari DB aktif tanpa arsip lengkap emiten delisted pra-2025; diungkapkan eksplisit pada laporan & mode.' },
      { id: 'LOOKAHEAD', label: 'Look-Ahead Bias (Bar T -> Open T+1)', status: 'ENFORCED_CAUSAL', detail: 'Sinyal dievaluasi dari close bar T yang sudah tutup; eksekusi masuk paling cepat pada Open bar T+1.' },
      { id: 'SAME_BAR_OHLC', label: 'Urutan Intrabar High/Low', status: 'ENFORCED_CONSERVATIVE', detail: 'Jika High menyentuh TP dan Low menyentuh SL pada bar harian sama, engine memaksa exit SL lebih dulu.' },
      { id: 'UNADJUSTED_CORP_ACTION', label: 'Deteksi Stock Split / Corp Action', status: 'ENFORCED_GATE', detail: 'Lompatan close-to-close >= 35% tanpa penyesuaian otomatis memicu BLOCKED_UNADJUSTED_CORP_ACTION (kecuali ACK eksplisit).' },
      { id: 'EXPLICIT_SLIPPAGE_FEE', label: 'Biaya Transaksi & Slippage BEI', status: 'ENFORCED_CAUSAL', detail: 'Fee beli 0.15%, fee jual 0.25% (termasuk PPh final), dan slippage per sisi dipotong langsung dari ekuitas & P&L.' },
      { id: 'POINT_IN_TIME_8_PILLAR', label: 'Replay 8-Pilar Point-in-Time Historis', status: 'BLOCKED_FAIL_CLOSED', detail: 'Full 8-Pilar diblokir (BLOCKED) jika arsip Broksum/KSEI/Insider historis tanggal T tidak tersedia lengkap di server.' },
      { id: 'STORED_SIGNAL_VS_REDUCED', label: 'Pemisahan Stored-Signal vs Reduced Technical', status: 'ENFORCED_STRICT', detail: 'Stored-Signal Replay menolak fallback ke strategi teknikal; klaim client tanpa snapshot kanonik terverifikasi ditolak 422.' },
      { id: 'WALK_FORWARD_PURGED', label: 'Validasi Walk-Forward Non-Overlapping', status: 'ENFORCED_GATE', detail: 'Menolak wfStepBars < wfTestBars secara default (INVALID_WF_STEP_OVERLAPS_OOS) agar OOS tidak dihitung ganda.' },
      { id: 'WILSON_SMALL_SAMPLE', label: 'Confidence Interval Wilson 95% (<30 Trade)', status: 'ENFORCED_REPORTED', detail: 'Jumlah trade < 30 menandai SAMPLE_TOO_SMALL dan menyertakan rentang Wilson 95% agar win-rate tidak menyesatkan.' },
      { id: 'WARMUP_LEADING_INDICATORS', label: 'Pemisahan Warm-Up Indikator Sebelum Eval', status: 'ENFORCED_CAUSAL', detail: 'Minimal 35 bar historis sebelum tanggal awal evaluasi dipakai khusus warm-up SMA/EMA/ATR/RSI.' },
      { id: 'LOT_BEI_ROUNDING', label: 'Aturan Lot BEI (100 lbr) & Tick Fraksi Harga', status: 'ENFORCED_CAUSAL', detail: 'Sizing turun bulat ke kelipatan 100 lembar dan pembulatan SL/TP mengikuti fraksi tick resmi BEI (Rp 1..Rp 25).' },
      { id: 'MTM_EQUITY_VS_CLOSED_TRADE', label: 'Kurva Ekuitas Mark-to-Market Harian', status: 'ENFORCED_CAUSAL', detail: 'Max Drawdown menghitung floating loss harian mark-to-market, bukan hanya titik close trade.' },
      { id: 'BENCHMARK_ALPHA', label: 'Perbandingan Sejajar Terhadap IHSG', status: 'ENFORCED_REPORTED', detail: 'Setiap run membandingkan return bersih strategi melawan pergerakan indeks IHSG pada rentang tanggal yang identik.' },
      { id: 'REGIME_SHIFT', label: 'Pemecahan Rezim Pasar (Bull / Sideways / Bear)', status: 'ENFORCED_REPORTED', detail: 'Performa dipecah per rezim arah tren untuk mendeteksi strategi yang hanya bekerja di satu siklus pasar.' },
      { id: 'MULTIPLE_TESTING_FDR', label: 'Audit Seleksi Kandidat Parameter In-Sample', status: 'ENFORCED_REPORTED', detail: 'Optimasi grid hanya diizinkan pada data In-Sample terkunci dengan pencatatan jumlah uji coba.' },
      { id: 'HOLDING_EXPOSURE', label: 'Time Exposure & Time-Exit Disiplin', status: 'ENFORCED_CAUSAL', detail: 'Posisi yang tidak menyentuh TP/SL hingga batas hari bursa keluar otomatis di Close hari terakhir horizon.' },
      { id: 'INTRADAY_LICENSE_DEPTH', label: 'Kendala Kedalaman & Lisensi Data Intraday', status: 'DEFERRED_FAIL_CLOSED', detail: 'Simulasi 5m/15m/1H dikunci DEFERRED karena riwayat kurang dari 6 bulan multi-rezim dan keterbatasan antrean Level II.' },
      { id: 'ILLIQUIDITY_ARA_ARB', label: 'Pembatasan Nilai Transaksi Harian & Gap Open', status: 'ENFORCED_REPORTED', detail: 'Order limit yang tidak tercapai oleh Open/Low T+1 dicatat sebagai unfilledExpired, bukan asumsi fill sempurna.' },
      { id: 'OVERFLOW_UNBOUNDED_FIRES', label: 'Batas Eksposur Kas & Slot Simultan', status: 'ENFORCED_CAUSAL', detail: 'Penolakan entri baru jika kas tidak mencukupi dicatat eksplisit dalam rejectedCashOrSlotCount.' },
      { id: 'THREE_WAY_ISOLATION', label: 'Pemisahan 3 Pilar Track Record (Resmi vs Pribadi vs Lab)', status: 'ENFORCED_ARCHITECTURAL', detail: 'Data sinyal resmi, P&L portofolio pengguna, dan eksperimen Strategy Lab tidak pernah dicampur dalam satu metrik.' }
    ];

    if (urlPath === '/api/workspace/track-record' && method === 'GET') {
      const liveResolved = typeof resolveDataJsonFn === 'function' ? resolveDataJsonFn('live-signal-ledger.json') : { ok: false };
      const ledgerLoad = liveResolved.ok && liveResolved.path
        ? trackRecordLiveLedger.loadLiveLedger(liveResolved.path)
        : trackRecordLiveLedger.loadLiveLedger();

      const liveAgg = ledgerLoad.success
        ? trackRecordLiveLedger.buildLiveTrackRecord(ledgerLoad.data, { costSides: 1 })
        : {
            success: false,
            error: ledgerLoad.error || 'LIVE_LEDGER_UNAVAILABLE',
            source: 'live_signals_ledger',
            summary: {
              total_signals: 0,
              waiting: 0,
              entered: 0,
              tp1_hits: 0,
              tp2_hits: 0,
              sl_hits: 0,
              total_resolved: 0,
              win_rate_on_resolved_pct: null,
              floating_open: 0
            },
            signals: []
          };

      let baselineStats = null;
      try {
        const base = await apiTrackRecord.buildTrackRecordPayload({ days: 30, limit: 150 });
        if (base && base.data) {
          baselineStats = {
            source: 'api/track-record',
            disclaimer: 'Metrik pembanding dari telegram_daily_picks (bukan performa pribadi pengguna maupun hasil backtest lab).',
            totalSignals: base.data.totalSignals ?? null,
            resolvedSignals: base.data.resolvedSignals ?? null,
            winRateTp1Pct: base.data.winRateTp1Pct ?? null,
            note: base.data.note || null
          };
        }
      } catch (_) {
        baselineStats = null;
      }

      const portfolioStore = await loadPortfolioRecord(session, db, opts);
      const priceMap = buildPriceMap(getLatestUniverseSnapshotRows, opts);
      const personalSummary = portfolioStore.ok
        ? portfolioAccounting.computePortfolioLedger(portfolioStore.rec.transactions, priceMap)
        : null;

      sendJson(res, 200, {
        ok: true,
        threeWayIsolation: {
          officialSignalsIsolated: true,
          personalPortfolioIsolated: true,
          conditionalLabIsolated: true
        },
        officialLiveSignals: {
          title: 'Track Record Resmi Sinyal Auto Cuan',
          subtitle: 'Dihitung dari ledger persisten live-signal-ledger (entri vs TP/SL selesai; posisi WAITING/ENTERED dipisah sebagai floating terbuka).',
          available: Boolean(liveAgg.success),
          error: liveAgg.error || null,
          snapshotId: liveAgg.snapshot_id || null,
          holdingHorizon: liveAgg.holding_horizon || null,
          costModel: liveAgg.cost_model || null,
          summary: liveAgg.summary,
          sampleWarning: (liveAgg.summary?.total_resolved || 0) < 30 ? 'SAMPLE_TOO_SMALL' : null,
          signals: Array.isArray(liveAgg.signals) ? liveAgg.signals.slice(0, 120) : [],
          baselineReference: baselineStats
        },
        personalPortfolioPerformance: personalSummary && personalSummary.summary
          ? {
              title: 'Performa Realized & Unrealized Portofolio Pribadi',
              subtitle: 'Terikat ke akun pribadi Anda dari riwayat transaksi BUY/SELL/DIVIDEND/SPLIT.',
              cashBalanceIdr: personalSummary.summary.cashIdr,
              totalEquityIdr: personalSummary.summary.totalEquityPricedIdr,
              totalCostBasisIdr: personalSummary.summary.totalCostOpenIdr,
              unrealizedPnlIdr: personalSummary.summary.unrealizedPnlIdr,
              unrealizedPartialWarning: personalSummary.summary.unrealizedPartialWarning || null,
              realizedPnlIdr: personalSummary.summary.realizedPnlNetIdr,
              totalDividendsIdr: personalSummary.summary.dividendsReceivedIdr,
              totalFeesPaidIdr: personalSummary.summary.totalFeesPaidIdr,
              holdingsCount: (personalSummary.holdings || []).length,
              openHoldings: personalSummary.holdings || [],
              recentClosedTrades: (personalSummary.closedPositions || []).slice(0, 15)
            }
          : {
              title: 'Performa Realized & Unrealized Portofolio Pribadi',
              available: false,
              error: portfolioStore.error || 'PORTFOLIO_UNAVAILABLE'
            },
        strategyLabMeta: {
          title: 'Strategy Lab & Backtest Simulator (Conditional)',
          isConditional: true,
          route: 'track-record',
          subTabDefault: 'official',
          storedSignalAudit: buildStoredSignalAudit()
        }
      });
      return true;
    }

    if (urlPath === '/api/workspace/track-record/backtest/context' && method === 'GET') {
      const requestedTk = normalizeTkFn(uParams.get('ticker'), 'BBCA');
      const coreTickers = ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII', 'ADRO'];
      const tickerList = coreTickers.includes(requestedTk) ? coreTickers : [requestedTk, ...coreTickers];

      const tickersData = {};
      for (const tk of tickerList) {
        const resCandles = typeof readCandlesFn === 'function' ? readCandlesFn(tk) : { candles: [] };
        const norm = toBacktestCandles(resCandles);
        if (norm.length > 0) {
          tickersData[tk] = {
            ticker: tk,
            timeframe: '1D',
            source: resCandles.source || 'sqlite_market_rows',
            isRealData: true,
            isConditional: true,
            candlesCount: norm.length,
            startDate: norm[0].date,
            endDate: norm[norm.length - 1].date,
            candles: norm
          };
        }
      }

      const ihsgRaw = typeof readCandlesFn === 'function' ? readCandlesFn('IHSG') : { candles: [] };
      const ihsgCandles = toBacktestCandles(ihsgRaw);

      let intradaySample = { available: false, ticker: 'BBCA', timeframe: '1H', bars: 0, status: 'DEFERRED' };
      try {
        const icRes = typeof resolveDataJsonFn === 'function' ? resolveDataJsonFn(path.join('intraday-cache', 'BBCA_1H.json')) : { ok: false };
        if (icRes.ok && icRes.data) {
          const arr = Array.isArray(icRes.data) ? icRes.data : (icRes.data.candles || []);
          intradaySample = {
            available: arr.length > 0,
            ticker: 'BBCA',
            timeframe: '1H',
            bars: arr.length,
            status: 'DEFERRED',
            reasonCode: 'INTRADAY_CONDITIONAL_DEFERRED_INSUFFICIENT_DEPTH'
          };
        }
      } catch (_) {}

      sendJson(res, 200, {
        ok: true,
        activeTicker: tickersData[requestedTk] ? requestedTk : (Object.keys(tickersData)[0] || 'BBCA'),
        availableTickers: Object.keys(tickersData),
        tickersData,
        benchmark: {
          ticker: 'IHSG',
          source: ihsgRaw.source || 'daily_candles_ihsg_json',
          candlesCount: ihsgCandles.length,
          candles: ihsgCandles
        },
        intradaySample,
        modes: [
          {
            id: beiBacktest.BACKTEST_MODES.REDUCED_PILLAR_HISTORICAL_EXPERIMENT,
            label: 'Eksperimen Teknikal / Harga-Volume (1D SQLite Nyata)',
            executable: true,
            badge: 'CONDITIONAL EXPERIMENT'
          },
          {
            id: beiBacktest.BACKTEST_MODES.STORED_SIGNAL_REPLAY,
            label: 'Stored-Signal Replay (Arsip Sinyal Kanonik)',
            executable: false,
            badge: 'BLOCKED'
          },
          {
            id: beiBacktest.BACKTEST_MODES.FULL_8_PILLAR_HISTORICAL_REPLAY,
            label: 'Full 8-Pillar Auto Cuan Historical Replay',
            executable: false,
            badge: 'BLOCKED'
          },
          {
            id: beiBacktest.BACKTEST_MODES.INTRADAY_CONDITIONAL,
            label: 'Intraday Strategy (1H / 5m)',
            executable: false,
            badge: 'DEFERRED'
          }
        ],
        validationMethods: [
          { id: beiBacktest.VALIDATION_METHODS.CHRONOLOGICAL_HOLDOUT_70_30, label: 'Chronological Holdout 70/30' },
          { id: beiBacktest.VALIDATION_METHODS.ROLLING_WALK_FORWARD, label: 'Rolling Walk-Forward (OOS Non-Overlapping)' },
          { id: beiBacktest.VALIDATION_METHODS.EXPANDING_WALK_FORWARD, label: 'Expanding Walk-Forward (OOS Non-Overlapping)' },
          { id: beiBacktest.VALIDATION_METHODS.IN_SAMPLE, label: 'In-Sample Saja (Prone to Overfit)' }
        ],
        storedSignalAudit: buildStoredSignalAudit(),
        validityHazards: VALIDITY_HAZARDS_AUDIT
      });
      return true;
    }

    if (urlPath === '/api/workspace/track-record/backtest/run' && method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (_) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON', message: 'Payload JSON backtest tidak valid.' });
        return true;
      }

      const tk = normalizeTkFn(body.ticker, 'BBCA');
      const resCandles = typeof readCandlesFn === 'function' ? readCandlesFn(tk) : { candles: [] };
      const candles = toBacktestCandles(resCandles);
      if (!candles.length) {
        sendJson(res, 404, {
          ok: false,
          status: 'DATA_UNAVAILABLE',
          error: 'TICKER_CANDLES_NOT_FOUND',
          message: `Data candle harian nyata untuk ${tk} tidak ditemukan pada basis data pasar.`
        });
        return true;
      }

      const ihsgCandles = toBacktestCandles(typeof readCandlesFn === 'function' ? readCandlesFn('IHSG') : { candles: [] });

      // Security gate: strip ALL client-spoofed PIT/bypass flags so client can never override BLOCKED gates.
      const sanitizedParams = {
        ...body,
        ticker: tk,
        benchmarkCandles: ihsgCandles,
        verifiedPointInTime8PillarStore: false,
        verified8PillarRegistry: null,
        pillarAvailability: null,
        allowMathematicalFixtureReplay: false,
        customSignals: null,
        enforceStoredSignals: true
      };

      const simResult = beiBacktest.runValidationSuite(candles, sanitizedParams);
      const httpStatus = simResult.ok
        ? 200
        : (['BLOCKED', 'DEFERRED', 'BLOCKED_UNADJUSTED_CORP_ACTION'].includes(simResult.status) ? 422 : 400);

      sendJson(res, httpStatus, {
        ...simResult,
        ticker: tk,
        dataSource: resCandles.source || 'sqlite_market_rows',
        candlesCount: candles.length,
        isConditional: true,
        notLiveTrackRecord: true,
        threeWayIsolationNotice: 'Hasil simulasi ini bersifat CONDITIONAL (Harga-Volume 1D SQLite) dan terpisah dari Track Record Sinyal Resmi maupun Portofolio Pribadi.'
      });
      return true;
    }
  }

  // ==================== CP3: CATATAN ADMIN & BRIEFINGS ====================
  if (urlPath.startsWith('/api/workspace/catatan-admin')) {
    const resolveDataJsonFn = typeof opts.resolveDataJson === 'function' ? opts.resolveDataJson : deps.resolveDataJson;
    const priceMap = buildPriceMap(getLatestUniverseSnapshotRows, opts);
    const handledCa = await catatanAdminService.handleCatatanAdminRequest(req, res, urlPath, uParams, session, {
      sendJson,
      readJsonBody,
      priceMap,
      resolveDataJson: resolveDataJsonFn,
      db,
      opts,
      getLocalPersonalDir,
      readJsonStore,
      writeJsonStore,
      isProduction: IS_PRODUCTION
    });
    if (handledCa) return true;
  }

  // ==================== CP4: LANGGANAN, CHECKOUT, KUPON & LIFETIME ====================
  if (urlPath === '/api/workspace/subscription' || urlPath === '/api/workspace/voucher/quote' || urlPath.startsWith('/api/workspace/checkout')) {
    if (!session || !session.userId) {
      sendJson(res, 401, { ok: false, error: 'UNAUTHORIZED', message: 'Masuk terlebih dahulu untuk mengakses langganan.' });
      return true;
    }
    if (method !== 'GET' && adminSession && typeof adminSession.isSameOrigin === 'function' && !adminSession.isSameOrigin(req)) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_CROSS_ORIGIN', message: 'Permintaan lintas origin ditolak.' });
      return true;
    }
    if (!db && IS_PRODUCTION && !opts.personalStoreDir) {
      sendJson(res, 503, { ok: false, error: 'STORAGE_UNAVAILABLE', message: 'Layanan langganan & pembayaran membutuhkan database Supabase.' });
      return true;
    }

    const userId = String(session.userId);
    const storeDir = getLocalPersonalDir(opts);
    const cStore = couponSsot.getCouponStore(storeDir);
    const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    async function loadPlansCatalog() {
      if (db) {
        try {
          const cat = await db.from('subscription_plans').select('code, display_name, duration_months, active, subscription_plan_prices(normal_price_idr, promo_price_idr, promo_enabled, active, price_version)').eq('active', true);
          if (!cat.error && Array.isArray(cat.data) && cat.data.length > 0) {
            return cat.data.map((p) => {
              const activeP = (p.subscription_plan_prices || []).filter((pr) => pr.active).sort((a, b) => b.price_version - a.price_version)[0];
              const fb = couponSsot.SUBSCRIPTION_PLANS.find((x) => x.code === p.code) || {};
              return {
                code: p.code,
                name: p.display_name || fb.name || p.code,
                tier: p.code === 'LIFETIME' || p.code === 'PREMIUM_3_MONTHS' ? 'VIP' : 'PRO',
                durationMonths: p.duration_months != null ? p.duration_months : fb.durationMonths,
                normalPriceIdr: activeP?.normal_price_idr || fb.normalPriceIdr || 0,
                promoPriceIdr: activeP?.promo_enabled && activeP?.promo_price_idr ? activeP.promo_price_idr : (activeP?.normal_price_idr || fb.promoPriceIdr || 0),
                badge: fb.badge || 'Resmi'
              };
            });
          }
        } catch (_) {}
      }
      return couponSsot.SUBSCRIPTION_PLANS;
    }

    async function resolveBankTransferConfig() {
      if (db) {
        try {
          const sps = await db
            .from('subscription_payment_settings')
            .select('bank_name, account_number, account_holder, active')
            .eq('singleton_key', 'bank_transfer')
            .eq('active', true)
            .maybeSingle();
          if (sps && !sps.error && sps.data && sps.data.account_number) {
            return {
              bank_name: String(sps.data.bank_name || ''),
              account_number: String(sps.data.account_number || ''),
              account_holder: String(sps.data.account_holder || '')
            };
          }
        } catch (_) {}
        try {
          const bankQ = await db.from('app_settings').select('value').eq('key', 'subscription_bank_settings').maybeSingle();
          if (bankQ && !bankQ.error && bankQ.data && bankQ.data.value && bankQ.data.value.account_number) {
            return bankQ.data.value;
          }
        } catch (_) {}
      }
      const bName = String(process.env.SUBSCRIPTION_BANK_NAME || '').trim();
      const bNum = String(process.env.SUBSCRIPTION_BANK_ACCOUNT || '').trim();
      const bHolder = String(process.env.SUBSCRIPTION_BANK_HOLDER || '').trim();
      if (bName && bNum && bHolder) return { bank_name: bName, account_number: bNum, account_holder: bHolder };
      return null;
    }

    async function loadAuthoritativeDbSubState() {
      let uRes = await db.from('app_users').select('id, username, email, role, is_blocked').eq('id', userId).maybeSingle();
      if (uRes && uRes.error && /column|does not exist|schema cache/i.test(String(uRes.error.message || ''))) {
        uRes = await db.from('app_users').select('id, username, email, is_blocked').eq('id', userId).maybeSingle();
      }
      if (uRes?.error) return { ok: false, status: 503, error: 'DB_QUERY_FAILED', message: 'Gagal memuat status akun langganan dari Supabase.' };
      const uRow = uRes?.data || { id: userId, username: session.username || '', email: '' };
      const ent = await entitlements.resolveEntitlements({ id: userId, username: uRow.username, role: session.role, isAdmin: session.isAdmin === true }, uRow, db);
      const subObj = {
        tier: ent.access_level === 'admin' ? 'ADMIN' : (ent.lifetime_state === 'active' || ent.lifetime_state === 'lifetime' ? 'VIP' : (ent.premium ? 'PRO' : 'FREE')),
        activePlanCode: ent.current_plan || 'FREE',
        status: String(ent.entitlement_status || 'none').toUpperCase(),
        lifetime: ent.lifetime_state === 'active' || ent.lifetime_state === 'lifetime',
        expiresAt: ent.expires_at || null
      };
      let checkouts = [];
      try {
        const payRes = await db
          .from('subscription_manual_payments')
          .select('payment_reference, plan_code, amount_due_idr, discount_percent, voucher_code_hint, status, created_at, expires_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(30);
        if (!payRes?.error && Array.isArray(payRes.data)) {
          checkouts = payRes.data.map((r) => ({
            reference: r.payment_reference,
            planCode: r.plan_code,
            planName: (couponSsot.SUBSCRIPTION_PLANS.find((x) => x.code === r.plan_code) || {}).name || r.plan_code,
            finalPriceIdr: Number(r.amount_due_idr || 0),
            voucherCode: r.voucher_code_hint ? ('••••' + r.voucher_code_hint) : null,
            couponSnapshot: r.voucher_code_hint ? { code: '••••' + r.voucher_code_hint, discountAmountIdr: r.discount_percent ? Number(r.discount_percent) : 0 } : null,
            status: String(r.status || 'pending').toLowerCase(),
            paymentTransport: 'supabase_manual_transfer',
            createdAt: r.created_at,
            expiresAt: r.expires_at || null
          }));
        }
      } catch (_) {}
      return { ok: true, userObj: { id: userId, username: uRow.username || '', email: uRow.email || '' }, subscription: subObj, checkouts };
    }

    async function loadSubAccountState() {
      const accPath = path.join(storeDir, 'workspace-account-subs.json');
      const doc = readJsonStore(accPath, { byUser: {} });
      if (!doc.byUser[userId]) {
        const initTier = String(session.role || 'FREE').toUpperCase();
        doc.byUser[userId] = {
          subscription: {
            tier: initTier,
            activePlanCode: initTier === 'VIP' ? 'LIFETIME' : (initTier === 'PRO' ? 'PREMIUM_1_MONTH' : 'FREE'),
            status: 'ACTIVE',
            lifetime: initTier === 'VIP',
            expiresAt: initTier === 'PRO' ? new Date(Date.now() + 30 * 86400000).toISOString() : null
          },
          checkouts: []
        };
      }
      const userObj = { id: userId, username: session.username || '', email: doc.byUser[userId]?.email || '' };
      return {
        accPath,
        doc,
        acc: doc.byUser[userId],
        userObj,
        save: () => writeJsonStore(accPath, doc)
      };
    }

    if (urlPath === '/api/workspace/subscription' && method === 'GET') {
      const plans = await loadPlansCatalog();
      if (db) {
        const dbSt = await loadAuthoritativeDbSubState();
        if (!dbSt.ok) {
          sendJson(res, dbSt.status || 503, { ok: false, error: dbSt.error, message: dbSt.message });
          return true;
        }
        const effectiveTier = canonicalEntitlement.resolveEffectiveTier(dbSt.subscription);
        const bankTransfer = await resolveBankTransferConfig();
        sendJson(res, 200, {
          ok: true,
          paymentTransport: 'supabase_manual_transfer',
          authoritativeSource: 'supabase',
          termsVersion: accountTermsLib.CURRENT_TERMS_VERSION,
          voucherAvailable: Boolean(process.env.VOUCHER_CODE_PEPPER),
          bankTransfer,
          plans,
          subscription: {
            ...dbSt.subscription,
            effectiveTier,
            lifetimeProtected: canonicalEntitlement.isLifetimeActive(dbSt.subscription)
          },
          availablePromos: [],
          checkouts: dbSt.checkouts
        });
        return true;
      }
      const state = await loadSubAccountState();
      const effectiveTier = canonicalEntitlement.resolveEffectiveTier(state.acc.subscription);
      sendJson(res, 200, {
        ok: true,
        paymentTransport: 'isolated_local_checkout_store',
        authoritativeSource: 'isolated_local_dev_store',
        termsVersion: accountTermsLib.CURRENT_TERMS_VERSION,
        plans,
        subscription: {
          ...state.acc.subscription,
          effectiveTier,
          lifetimeProtected: canonicalEntitlement.isLifetimeActive(state.acc.subscription)
        },
        availablePromos: cStore.listPublicPromosForUser(state.userObj),
        checkouts: (state.acc.checkouts || []).slice(0, 30)
      });
      return true;
    }

    if (urlPath === '/api/workspace/voucher/quote' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (_) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const plans = await loadPlansCatalog();
      const planCode = String(body.planCode || '').trim().toUpperCase();
      const plan = plans.find((p) => p.code === planCode);
      if (!plan) {
        sendJson(res, 400, { ok: false, error: 'INVALID_PLAN_CODE', message: 'Kode paket langganan tidak dikenali.' });
        return true;
      }
      if (db) {
        const dbSt = await loadAuthoritativeDbSubState();
        if (!dbSt.ok) {
          sendJson(res, dbSt.status || 503, { ok: false, error: dbSt.error, message: dbSt.message });
          return true;
        }
        try {
          canonicalEntitlement.validateCheckoutEntitlementEligibility(dbSt.subscription, plan, null);
        } catch (eligErr) {
          sendJson(res, eligErr.status || 409, { ok: false, error: eligErr.error, message: eligErr.message });
          return true;
        }
        if (!process.env.VOUCHER_CODE_PEPPER) {
          sendJson(res, 503, { ok: false, error: 'VOUCHER_UNAVAILABLE', message: 'Konfigurasi verifikasi voucher belum aktif pada server.' });
          return true;
        }
        let hash;
        try {
          hash = vouchersLib.voucherCodeHash(body.voucherCode);
        } catch (_) {
          sendJson(res, 400, { ok: false, error: 'INVALID_COUPON_CODE', message: 'Format kode voucher tidak valid.' });
          return true;
        }
        const q = await db.rpc('quote_subscription_voucher', { p_user_id: userId, p_voucher_code_hash: hash, p_redemption_idempotency_key: null });
        if (q.error || !q.data) {
          sendJson(res, 409, { ok: false, error: 'VOUCHER_REJECTED', message: q.error?.message || 'Voucher tidak valid atau sudah habis.' });
          return true;
        }
        const vType = String(q.data.voucher_type || '');
        const pct = vType === 'PERCENT_50' ? 50 : (vType === 'PERCENT_30' ? 30 : 0);
        const basePriceIdr = Number(plan.promoPriceIdr || plan.normalPriceIdr || 0);
        const discountAmountIdr = pct > 0 ? Math.round((basePriceIdr * pct) / 100) : 0;
        sendJson(res, 200, {
          ok: true,
          planCode: plan.code,
          source: 'supabase_rpc',
          coupon: { code: String(body.voucherCode || '').trim().toUpperCase(), label: vType },
          basePriceIdr,
          discountAmountIdr,
          finalPriceIdr: Math.max(0, basePriceIdr - discountAmountIdr),
          quote: q.data
        });
        return true;
      }
      const state = await loadSubAccountState();
      try {
        const quoted = cStore.quoteVoucher({
          code: body.voucherCode,
          plan,
          user: state.userObj,
          userSubscription: state.acc.subscription
        });
        sendJson(res, 200, { ok: true, planCode: plan.code, ...quoted });
      } catch (err) {
        sendJson(res, err.status || 400, { ok: false, error: err.error || 'VOUCHER_REJECTED', message: err.message });
      }
      return true;
    }

    if (urlPath === '/api/workspace/checkout' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (_) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const termsCheck = accountTermsLib.paymentAcceptance({
        paymentTermsAccepted: body.paymentTermsAccepted !== undefined ? body.paymentTermsAccepted : body.termsAccepted,
        termsVersion: body.termsVersion || accountTermsLib.CURRENT_TERMS_VERSION
      });
      if (!termsCheck.ok) {
        sendJson(res, 400, { ok: false, error: 'PAYMENT_TERMS_REQUIRED', message: 'Anda wajib menyetujui syarat & ketentuan pembayaran sebelum membuat invoice.' });
        return true;
      }
      const plans = await loadPlansCatalog();
      const planCode = String(body.planCode || '').trim().toUpperCase();
      const plan = plans.find((p) => p.code === planCode);
      if (!plan) {
        sendJson(res, 400, { ok: false, error: 'INVALID_PLAN_CODE', message: 'Paket tidak valid.' });
        return true;
      }

      if (db) {
        const dbSt = await loadAuthoritativeDbSubState();
        if (!dbSt.ok) {
          sendJson(res, dbSt.status || 503, { ok: false, error: dbSt.error, message: dbSt.message });
          return true;
        }
        try {
          canonicalEntitlement.validateCheckoutEntitlementEligibility(dbSt.subscription, plan, null);
        } catch (eligErr) {
          sendJson(res, eligErr.status || 409, { ok: false, error: eligErr.error, message: eligErr.message });
          return true;
        }
        const bankVal = await resolveBankTransferConfig();
        if (!bankVal || !bankVal.account_number) {
          sendJson(res, 503, { ok: false, error: 'BANK_CONFIG_MISSING', message: 'Rekening transfer manual belum tersedia.' });
          return true;
        }
        const rawVoucher = String(body.voucherCode || '').trim().toUpperCase();
        let voucherHash = null;
        if (rawVoucher) {
          if (!process.env.VOUCHER_CODE_PEPPER) {
            sendJson(res, 503, { ok: false, error: 'VOUCHER_UNAVAILABLE', message: 'Verifikasi voucher belum tersedia.' });
            return true;
          }
          try { voucherHash = vouchersLib.voucherCodeHash(rawVoucher); }
          catch (_) {
            sendJson(res, 400, { ok: false, error: 'INVALID_COUPON_CODE', message: 'Kode voucher tidak valid.' });
            return true;
          }
          const q = await db.rpc('quote_subscription_voucher', { p_user_id: userId, p_voucher_code_hash: voucherHash, p_redemption_idempotency_key: null });
          if (q.error || !q.data) {
            sendJson(res, 409, { ok: false, error: 'VOUCHER_REJECTED', message: 'Voucher tidak dapat digunakan.' });
            return true;
          }
          const vType = String(q.data.voucher_type || '');
          if (vType !== 'PERCENT_30' && vType !== 'PERCENT_50') {
            sendJson(res, 409, { ok: false, error: 'DIRECT_VOUCHER', message: 'Voucher ini mengaktifkan akses langsung (non-diskon). Gunakan menu klaim voucher.' });
            return true;
          }
        }
        const idemKey = UUID_V4_RE.test(String(body.idempotencyKey || '')) ? String(body.idempotencyKey) : crypto.randomUUID();
        const made = await db.rpc('create_manual_subscription_payment', {
          p_user_id: userId,
          p_plan_code: plan.code,
          p_voucher_code_hash: voucherHash,
          p_request_idempotency_key: idemKey
        });
        if (made.error || !made.data) {
          sendJson(res, 409, { ok: false, error: 'CHECKOUT_FAILED', message: made.error?.message || 'Permintaan pembayaran tidak dapat dibuat pada Supabase.' });
          return true;
        }
        const pData = made.data;
        sendJson(res, 201, {
          ok: true,
          paymentTransport: 'supabase_manual_transfer',
          authoritativeSource: 'supabase',
          checkout: {
            reference: pData.payment_reference,
            planCode: pData.plan_code || plan.code,
            planName: plan.name,
            basePriceIdr: Number(plan.promoPriceIdr || plan.normalPriceIdr || 0),
            finalPriceIdr: Number(pData.amount_due_idr || 0),
            status: String(pData.status || 'pending').toLowerCase(),
            paymentTransport: 'supabase_manual_transfer',
            idempotencyKey: idemKey,
            createdAt: pData.created_at || new Date().toISOString()
          },
          bank: bankVal,
          subscription: dbSt.subscription
        });
        return true;
      }

      const state = await loadSubAccountState();
      const idemKey = String(body.idempotencyKey || '').trim();
      if (idemKey && state.acc.checkouts.some((c) => c.idempotencyKey === idemKey)) {
        sendJson(res, 409, { ok: false, error: 'DUPLICATE_CHECKOUT', message: 'Permintaan checkout duplikat ditolak (idempotency guard).' });
        return true;
      }

      const simOutcome = ['pending', 'approved', 'failed', 'expired'].includes(body.simOutcome) ? body.simOutcome : 'pending';
      const checkoutRef = 'INV-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      try {
        const result = await cStore.commitCheckout({
          code: body.voucherCode,
          plan,
          user: state.userObj,
          userSubscription: state.acc.subscription,
          checkoutRef,
          simOutcome,
          onPersistCheckout: async (pricing, coupon) => {
            const co = {
              reference: checkoutRef,
              planCode: plan.code,
              planName: plan.name,
              basePriceIdr: pricing.basePriceIdr,
              discountAmountIdr: pricing.discountAmountIdr,
              finalPriceIdr: pricing.finalPriceIdr,
              voucherCode: coupon ? coupon.code : null,
              couponSnapshot: pricing.couponSnapshot || null,
              status: simOutcome,
              paymentTransport: 'isolated_local_checkout_store',
              idempotencyKey: idemKey || null,
              createdAt: new Date().toISOString()
            };
            state.acc.checkouts.unshift(co);
            if (simOutcome === 'approved') {
              state.acc.subscription = canonicalEntitlement.computeSubscriptionActivation(
                state.acc.subscription,
                plan,
                pricing.couponSnapshot
              );
            }
            state.save();
            return { checkout: co, subscription: state.acc.subscription };
          }
        });
        sendJson(res, 201, { ok: true, ...result });
      } catch (err) {
        sendJson(res, err.status || 400, { ok: false, error: err.error || 'CHECKOUT_FAILED', message: err.message });
      }
      return true;
    }

    const coActionMatch = urlPath.match(/^\/api\/workspace\/checkout\/([A-Za-z0-9_-]+)\/(cancel|retry)$/);
    if (coActionMatch && method === 'POST') {
      if (db) {
        sendJson(res, 409, {
          ok: false,
          error: 'MANUAL_PAYMENT_REVIEW_REQUIRED',
          message: 'Dalam mode Supabase, konfirmasi dan perubahan status transfer manual dikelola eksklusif melalui bukti transfer & tinjauan Admin resmi.'
        });
        return true;
      }
      const ref = coActionMatch[1];
      const act = coActionMatch[2];
      let body;
      try { body = await readJsonBody(req); } catch (_) {
        body = {};
      }
      const state = await loadSubAccountState();
      const targetCo = state.acc.checkouts.find((c) => c.reference === ref);
      if (!targetCo) {
        sendJson(res, 404, { ok: false, error: 'CHECKOUT_NOT_FOUND', message: 'Invoice checkout tidak ditemukan pada akun ini.' });
        return true;
      }

      if (act === 'cancel') {
        if (targetCo.status !== 'pending') {
          sendJson(res, 409, { ok: false, error: 'INVALID_CHECKOUT_STATE', message: `Hanya invoice PENDING yang dapat dibatalkan (status saat ini: ${targetCo.status}).` });
          return true;
        }
        try {
          const out = await cStore.transitionCheckout({
            checkoutRef: ref,
            newOutcome: 'cancelled',
            onTransition: async () => {
              targetCo.status = 'cancelled';
              targetCo.cancelledAt = new Date().toISOString();
              state.save();
              return { couponCode: targetCo.voucherCode, quotaReleased: Boolean(targetCo.voucherCode), checkout: targetCo };
            }
          });
          sendJson(res, 200, { ok: true, ...out, subscription: state.acc.subscription });
        } catch (err) {
          sendJson(res, err.status || 400, { ok: false, error: err.error, message: err.message });
        }
        return true;
      }

      if (act === 'retry') {
        const plans = await loadPlansCatalog();
        const plan = plans.find((p) => p.code === targetCo.planCode);
        if (!plan) {
          sendJson(res, 400, { ok: false, error: 'INVALID_PLAN_CODE' });
          return true;
        }
        if (targetCo.status === 'pending') {
          const desired = ['approved', 'failed', 'expired'].includes(body.simOutcome) ? body.simOutcome : 'approved';
          try {
            const settled = await cStore.transitionCheckout({
              checkoutRef: ref,
              newOutcome: desired,
              onTransition: async () => {
                canonicalEntitlement.validateCheckoutEntitlementEligibility(state.acc.subscription, plan, targetCo.couponSnapshot);
                targetCo.status = desired;
                targetCo.settledAt = new Date().toISOString();
                if (desired === 'approved') {
                  state.acc.subscription = canonicalEntitlement.computeSubscriptionActivation(state.acc.subscription, plan, targetCo.couponSnapshot);
                }
                state.save();
                return { couponCode: targetCo.voucherCode, checkout: targetCo };
              }
            });
            sendJson(res, 200, { ok: true, settledPending: true, ...settled, subscription: state.acc.subscription });
          } catch (err) {
            sendJson(res, err.status || 400, { ok: false, error: err.error, message: err.message });
          }
          return true;
        }
        if (!['failed', 'expired', 'cancelled'].includes(targetCo.status)) {
          sendJson(res, 409, { ok: false, error: 'CANNOT_RETRY_APPROVED', message: 'Invoice yang sudah disetujui tidak perlu diulang.' });
          return true;
        }
        const newRef = 'INV-' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const desired = ['pending', 'approved', 'failed', 'expired'].includes(body.simOutcome) ? body.simOutcome : 'approved';
        try {
          const retried = await cStore.commitCheckout({
            code: targetCo.voucherCode,
            plan,
            user: state.userObj,
            userSubscription: state.acc.subscription,
            checkoutRef: newRef,
            simOutcome: desired,
            onPersistCheckout: async (pricing, coupon) => {
              const nextCo = {
                reference: newRef,
                retryOf: targetCo.reference,
                planCode: plan.code,
                planName: plan.name,
                basePriceIdr: pricing.basePriceIdr,
                discountAmountIdr: pricing.discountAmountIdr,
                finalPriceIdr: pricing.finalPriceIdr,
                voucherCode: coupon ? coupon.code : null,
                couponSnapshot: pricing.couponSnapshot || null,
                status: desired,
                createdAt: new Date().toISOString()
              };
              state.acc.checkouts.unshift(nextCo);
              if (desired === 'approved') {
                state.acc.subscription = canonicalEntitlement.computeSubscriptionActivation(state.acc.subscription, plan, pricing.couponSnapshot);
              }
              state.save();
              return { checkout: nextCo, subscription: state.acc.subscription };
            }
          });
          sendJson(res, 201, { ok: true, ...retried });
        } catch (err) {
          sendJson(res, err.status || 400, { ok: false, error: err.error, message: err.message });
        }
        return true;
      }
    }
  }

  // ==================== CP5: KONSOL ADMIN COMPLETE (11 SUB-PAGES) ====================
  if (urlPath.startsWith('/api/workspace/admin-console')) {
    const resolveDataJsonFn = typeof opts.resolveDataJson === 'function' ? opts.resolveDataJson : deps.resolveDataJson;
    const handledAdm = await adminWorkspaceService.handleAdminConsoleRequest(req, res, urlPath, uParams, session, {
      sendJson,
      readJsonBody,
      resolveDataJson: resolveDataJsonFn,
      db,
      opts,
      getLocalPersonalDir,
      readJsonStore,
      writeJsonStore,
      isProduction: IS_PRODUCTION
    });
    if (handledAdm) return true;
  }

  // ==================== CP6-CP9: SI MATA AI, SUPPORT INBOX & TELEGRAM TWO-WAY ====================
  if (
    urlPath.startsWith('/api/workspace/support') ||
    urlPath.startsWith('/api/workspace/admin-support') ||
    urlPath.startsWith('/api/workspace/telegram-support')
  ) {
    const handledSup = await supportWorkspace.handleSupportWorkspaceRequest(req, res, urlPath, uParams, session, {
      sendJson,
      readJsonBody,
      opts,
      getLocalPersonalDir,
      readJsonStore,
      writeJsonStore,
      db
    });
    if (handledSup) return true;
  }

  return false;
}

module.exports = {
  handleWorkspace4rCdeRequest,
  getUserWatchlistSummaryForDashboard,
  evalSafeMoneyFormula
};
