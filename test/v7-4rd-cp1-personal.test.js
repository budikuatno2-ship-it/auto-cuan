'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const portfolioAccounting = require('../lib/portfolio-accounting');
const workspace4rb = require('../lib/workspace-4rb-service');
const workspace4rCde = require('../lib/workspace-4r-cde-service');

const HAS_REAL_SQLITE = fs.existsSync('D:/auto-cuan-data-27nov/market.sqlite');

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { this.body = s ? JSON.parse(s) : null; }
  };
}

async function callGateway(pathStr, opts = {}) {
  const u = new URL(pathStr, 'http://localhost');
  const req = {
    method: opts.method || 'GET',
    headers: Object.assign({ host: 'localhost:3000', origin: 'http://localhost:3000' }, opts.headers || {}),
    body: opts.body,
    url: pathStr
  };
  const res = mockRes();
  await workspace4rb.handleWorkspaceRequest(req, res, u.pathname, u.searchParams, opts);
  return { status: res.statusCode, body: res.body, headers: res.headers };
}

test('CP1 Watchlist: FREE 403 gate, multi-list, real EOD prices, DATA_UNAVAILABLE, and cross-user isolation', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-cp1-wl-'));
  try {
    const sessFree = { userId: 'u-free-1', username: 'freeuser', role: 'FREE', isAdmin: false };
    const sessProA = { userId: 'u-pro-a', username: 'andi', role: 'PRO', isAdmin: false };
    const sessVipB = { userId: 'u-vip-b', username: 'budi2', role: 'VIP', isAdmin: false };

    // 1. FREE blocked 403
    const freeRes = await callGateway('/api/workspace/watchlist', { sessionOverride: sessFree, personalStoreDir: tmpStore });
    assert.equal(freeRes.status, 403);
    assert.equal(freeRes.body.error, 'FORBIDDEN_TIER_PRO_REQUIRED');

    // 2. PRO A creates list & adds BBCA + unpriced ZXYZ
    const crt = await callGateway('/api/workspace/watchlist/lists', {
      method: 'POST',
      body: { name: 'Pantau Swing' },
      sessionOverride: sessProA,
      personalStoreDir: tmpStore
    });
    assert.equal(crt.status, 201);
    const listId = crt.body.list.id;

    const addBbca = await callGateway('/api/workspace/watchlist/items', {
      method: 'POST',
      body: { listId, ticker: 'BBCA', targetPrice: 9500, notes: 'Pantau area beli' },
      sessionOverride: sessProA,
      personalStoreDir: tmpStore
    });
    assert.equal(addBbca.status, 201);

    await callGateway('/api/workspace/watchlist/items', {
      method: 'POST',
      body: { listId, ticker: 'ZXYZ', targetPrice: 500, notes: 'Simbol tidak tercatat' },
      sessionOverride: sessProA,
      personalStoreDir: tmpStore
    });

    const getA = await callGateway('/api/workspace/watchlist', { sessionOverride: sessProA, personalStoreDir: tmpStore });
    assert.equal(getA.status, 200);
    const swingList = getA.body.lists.find((l) => l.id === listId);
    const itemZ = swingList.items.find((x) => x.ticker === 'ZXYZ');
    assert.equal(itemZ.lastPrice, null);
    assert.equal(itemZ.priceStatus, 'DATA_UNAVAILABLE');

    if (HAS_REAL_SQLITE) {
      const itemBbca = swingList.items.find((x) => x.ticker === 'BBCA');
      assert.equal(itemBbca.priceStatus, 'EOD_AVAILABLE');
      assert.ok(itemBbca.lastPrice > 1000);
    }

    // 3. Cross-user VIP B blocked 403 when mutating or deleting PRO A's list
    const crossAdd = await callGateway('/api/workspace/watchlist/items', {
      method: 'POST',
      body: { listId, ticker: 'TLKM' },
      sessionOverride: sessVipB,
      personalStoreDir: tmpStore
    });
    assert.equal(crossAdd.status, 403);
    assert.equal(crossAdd.body.error, 'FORBIDDEN_CROSS_USER');

    const crossDel = await callGateway(`/api/workspace/watchlist/items/${listId}/BBCA`, {
      method: 'DELETE',
      sessionOverride: sessVipB,
      personalStoreDir: tmpStore
    });
    assert.equal(crossDel.status, 403);
    assert.equal(crossDel.body.error, 'FORBIDDEN_CROSS_USER');

    // 4. Dashboard reflects User A's personal watchlist only
    const dashA = await callGateway('/api/workspace/dashboard', { sessionOverride: sessProA, personalStoreDir: tmpStore });
    assert.equal(dashA.status, 200);
    assert.equal(dashA.body.watchlist.isPersonalWatchlist, true);
    assert.ok(dashA.body.watchlist.items.some((x) => x.ticker === 'BBCA'));

    const dashB = await callGateway('/api/workspace/dashboard', { sessionOverride: sessVipB, personalStoreDir: tmpStore });
    assert.equal(dashB.status, 200);
    assert.equal(dashB.body.watchlist.items.some((x) => x.ticker === 'BBCA'), false);
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});

test('CP1 Portfolio Accounting: 1 lot=100, commission, partial sell, SPLIT, dividend, anti-oversell & cross-user 403', async () => {
  // Deterministic engine unit assertions
  const pxMap = new Map([['BBCA', { close: 9000, asOf: '2026-11-27' }]]);
  const led = portfolioAccounting.computePortfolioLedger([
    { id: '1', date: '2026-11-01', type: 'DEPOSIT', amountIdr: 50000000 },
    { id: '2', date: '2026-11-02', type: 'BUY', ticker: 'BBCA', lots: 10, priceIdr: 8000, feePct: 0.15 },
    { id: '3', date: '2026-11-03', type: 'SPLIT', ticker: 'BBCA', splitRatio: 2 },
    { id: '4', date: '2026-11-04', type: 'SELL', ticker: 'BBCA', lots: 10, priceIdr: 4500, feePct: 0.25 },
    { id: '5', date: '2026-11-05', type: 'DIVIDEND', ticker: 'BBCA', amountIdr: 120000 }
  ], pxMap);

  assert.equal(led.validationErrors.length, 0);
  // Deposit 50M, Buy 10 lot * 100 * 8000 = 8,000,000 + fee 12,000 = 8,012,000.
  // Split 2x -> 2000 shares @ avgCost 4006/share.
  // Sell 10 lot (1000 shares) @ 4500 = 4,500,000 - 0.25% fee (11,250) = 4,488,750.
  // Sold cost basis = 1000 * 4006 = 4,006,000 => Realized P&L = 482,750.
  assert.equal(led.summary.realizedPnlNetIdr, 482750);
  assert.equal(led.summary.dividendsReceivedIdr, 120000);
  assert.equal(led.holdings[0].shares, 1000);
  assert.equal(led.holdings[0].lots, 10);

  // Gateway API guards & isolation
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-cp1-pf-'));
  try {
    const sessFree = { userId: 'u-free', username: 'free', role: 'FREE', isAdmin: false };
    const sessA = { userId: 'u-a', username: 'a', role: 'PRO', isAdmin: false };
    const sessB = { userId: 'u-b', username: 'b', role: 'VIP', isAdmin: false };

    const pfFree = await callGateway('/api/workspace/portfolio', { sessionOverride: sessFree, personalStoreDir: tmpStore });
    assert.equal(pfFree.status, 403);

    const dep = await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      body: { type: 'DEPOSIT', date: '2026-11-10', amountIdr: 10000000 },
      sessionOverride: sessA,
      personalStoreDir: tmpStore
    });
    assert.equal(dep.status, 201);
    const txId = dep.body.tx.id;

    // Insufficient cash buy blocked
    const bigBuy = await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      body: { type: 'BUY', date: '2026-11-11', ticker: 'BBCA', lots: 50, priceIdr: 8000 },
      sessionOverride: sessA,
      personalStoreDir: tmpStore
    });
    assert.equal(bigBuy.status, 400);
    assert.equal(bigBuy.body.error, 'INSUFFICIENT_CASH_FOR_BUY');

    // Valid buy then oversell blocked
    const okBuy = await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      body: { type: 'BUY', date: '2026-11-11', ticker: 'BBCA', lots: 5, priceIdr: 8000 },
      sessionOverride: sessA,
      personalStoreDir: tmpStore
    });
    assert.equal(okBuy.status, 201);

    const overSell = await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      body: { type: 'SELL', date: '2026-11-12', ticker: 'BBCA', lots: 6, priceIdr: 8200 },
      sessionOverride: sessA,
      personalStoreDir: tmpStore
    });
    assert.equal(overSell.status, 400);
    assert.equal(overSell.body.error, 'OVERSELL_EXCEEDS_HOLDING');

    // Cross-user delete blocked 403
    const crossDel = await callGateway(`/api/workspace/portfolio/transactions/${txId}`, {
      method: 'DELETE',
      sessionOverride: sessB,
      personalStoreDir: tmpStore
    });
    assert.equal(crossDel.status, 403);
    assert.equal(crossDel.body.error, 'FORBIDDEN_CROSS_USER');

    // Plan validation rejects sl >= entry
    const badPlan = await callGateway('/api/workspace/portfolio/plans', {
      method: 'POST',
      body: { ticker: 'BBCA', entryPriceIdr: 8000, stopLossIdr: 8100, lots: 5 },
      sessionOverride: sessA,
      personalStoreDir: tmpStore
    });
    assert.equal(badPlan.status, 400);
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});

test('CP1 Kelola Keuangan & Pusat Akun: formula whitelist blocks eval, links heat per user, and validates email/prefs', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-cp1-mm-'));
  const tmpByok = path.join(tmpStore, 'byok.json');
  try {
    const sessFree = { userId: 'u-free-mm', username: 'freemm', role: 'FREE', isAdmin: false };
    const sessPro = { userId: 'u-pro-mm', username: 'promm', role: 'PRO', isAdmin: false };

    // Plan heat created for PRO user stays isolated from FREE user
    await callGateway('/api/workspace/portfolio/plans', {
      method: 'POST',
      body: { ticker: 'BBCA', entryPriceIdr: 9000, stopLossIdr: 8500, tp1Idr: 10000, lots: 10 },
      sessionOverride: sessPro,
      personalStoreDir: tmpStore
    });

    const mmPro = await callGateway('/api/workspace/money-management', { sessionOverride: sessPro, personalStoreDir: tmpStore });
    assert.equal(mmPro.status, 200);
    assert.equal(mmPro.body.linkedPortfolio.openPlansHeatIdr, 500000); // (9000 - 8500) * 10 * 100

    const mmFree = await callGateway('/api/workspace/money-management', { sessionOverride: sessFree, personalStoreDir: tmpStore });
    assert.equal(mmFree.status, 200);
    assert.equal(mmFree.body.linkedPortfolio.openPlansHeatIdr, 0);

    // Safe formula SUM works
    const saveOk = await callGateway('/api/workspace/money-management', {
      method: 'PUT',
      body: {
        incomeSalary: 12000000,
        customRows: [
          { id: 'r1', label: 'Pos 1', rawValue: '100000' },
          { id: 'r2', label: 'Pos 2', rawValue: '50000' },
          { id: 'r3', label: 'Total', rawValue: '=SUM(D1:D2)' }
        ]
      },
      sessionOverride: sessFree,
      personalStoreDir: tmpStore
    });
    assert.equal(saveOk.status, 200);
    assert.equal(saveOk.body.record.customRows[2].evaluated, 150000);

    // Injection attempt rejected
    for (const evil of ["=process.exit(1)", "=require('child_process')", "=global.fetch()"]) {
      const badF = await callGateway('/api/workspace/money-management', {
        method: 'PUT',
        body: { customRows: [{ id: 'r1', label: 'Bad', rawValue: evil }] },
        sessionOverride: sessFree,
        personalStoreDir: tmpStore
      });
      assert.equal(badF.status, 400);
      assert.equal(badF.body.error, 'INVALID_FORMULA');
    }

    // Pusat Akun profile + prefs + email
    const acc = await callGateway('/api/workspace/account', { sessionOverride: sessPro, personalStoreDir: tmpStore, byokStorePath: tmpByok });
    assert.equal(acc.status, 200);
    assert.equal(acc.body.userByokSummary.separatedFromAdminSiMata, true);

    const updPref = await callGateway('/api/workspace/account/preferences', {
      method: 'PUT',
      body: { defaultTimeframe: '1W', riskProfile: 'CONSERVATIVE' },
      sessionOverride: sessPro,
      personalStoreDir: tmpStore,
      byokStorePath: tmpByok
    });
    assert.equal(updPref.status, 200);
    assert.equal(updPref.body.preferences.defaultTimeframe, '1W');

    const badEmail = await callGateway('/api/workspace/account/email', {
      method: 'PUT',
      body: { email: 'not-an-email' },
      sessionOverride: sessPro,
      personalStoreDir: tmpStore,
      byokStorePath: tmpByok
    });
    assert.equal(badEmail.status, 400);
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});
