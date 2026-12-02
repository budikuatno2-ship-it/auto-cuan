'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..');
const REAL_DB_PATH = 'D:\\auto-cuan-data-27nov\\market.sqlite';
const REAL_DATA_DIR = 'D:\\auto-cuan-data-27nov\\data';
const LEDGER_30NOV_PATH = 'D:\\DATA BASE BROKSUM\\FETCH_LEDGER_30NOV2026.csv';
const HAS_REAL_DATA = fs.existsSync(REAL_DB_PATH) && fs.existsSync(REAL_DATA_DIR);

process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'phase5b_e2e_test_secret_32bytes_min_ok';
process.env.ENCRYPTION_SECRET = process.env.ENCRYPTION_SECRET || 'phase5b_e2e_enc_secret_32bytes_min_ok';
if (HAS_REAL_DATA) {
  process.env.AUTO_CUAN_MARKET_DB = REAL_DB_PATH;
  process.env.AUTO_CUAN_DATA_DIR = REAL_DATA_DIR;
}

const adminSession = require('../lib/admin-session');
const gw = require('../lib/workspace-4rb-service');
const intradayFetcher = require('../lib/chart-engine/intraday-fetcher');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function httpRequest(port, urlPath, opts = {}) {
  return new Promise((resolve, reject) => {
    const method = opts.method || 'GET';
    const payload = opts.body != null ? JSON.stringify(opts.body) : null;
    const headers = {
      ...(opts.cookie ? { Cookie: opts.cookie } : {}),
      ...(opts.origin ? { Origin: opts.origin } : {}),
      ...(opts.headers || {})
    };
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const r = http.request({ host: '127.0.0.1', port, path: urlPath, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    r.setTimeout(15000, () => r.destroy(new Error(`HTTP timeout on ${urlPath}`)));
    r.on('error', reject);
    if (payload) r.end(payload); else r.end();
  });
}

async function waitForHttp(port, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await httpRequest(port, '/api/health');
      if (res.status === 200) return;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error('Timed out waiting for isolated local-dev-server on port ' + port);
}

async function callGateway(urlPathWithQs, opts = {}) {
  let status = 200;
  let outBody = null;
  const parsed = new URL(urlPathWithQs, 'http://127.0.0.1:3000');
  const cookie = opts.cookie !== undefined
    ? opts.cookie
    : `${adminSession.SESSION_COOKIE_NAME}=${adminSession.createSessionToken({ userId: 'budi-admin', username: 'budi', isAdmin: true })}`;
  const req = {
    method: opts.method || 'GET',
    url: urlPathWithQs,
    headers: {
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      ...(cookie ? { cookie } : {})
    },
    socket: { remoteAddress: '127.0.0.1' },
    body: opts.body || {}
  };
  const res = {
    statusCode: 200,
    headersSent: false,
    _headers: {},
    setHeader(k, v) { this._headers[String(k).toLowerCase()] = v; },
    status(c) { this.statusCode = c; status = c; return this; },
    json(d) { this.headersSent = true; status = this.statusCode; outBody = d; return this; },
    end(raw) {
      this.headersSent = true;
      status = this.statusCode;
      if (raw && !outBody) {
        try { outBody = JSON.parse(raw); } catch { outBody = raw; }
      }
    }
  };
  await gw.handleWorkspaceRequest(req, res, parsed.pathname, parsed.searchParams, {
    personalStoreDir: opts.personalStoreDir || opts.storageRoot || opts.dataDir,
    storageRoot: opts.storageRoot,
    dataDir: opts.dataDir,
    fetchFn: opts.fetchFn,
    nowMs: opts.nowMs,
    evaluationTimestamp: opts.evaluationTimestamp,
    bypassIntradayCache: opts.bypassIntradayCache
  });
  return { status, body: outBody, raw: JSON.stringify(outBody) };
}

test('5B-01: Live HTTP route rewrites serve app.html on /app and /chart, public routes 200, unknown 404', async () => {
  const port = await getFreePort();
  const isolatedData = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-5b-srv-'));
  const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'local-dev-server.js')], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      NODE_ENV: 'development',
      SESSION_SECRET: process.env.SESSION_SECRET,
      ENCRYPTION_SECRET: process.env.ENCRYPTION_SECRET,
      AUTO_CUAN_MARKET_DB: HAS_REAL_DATA ? REAL_DB_PATH : path.join(isolatedData, 'missing.sqlite'),
      AUTO_CUAN_DATA_DIR: HAS_REAL_DATA ? REAL_DATA_DIR : isolatedData
    },
    stdio: 'ignore'
  });

  try {
    await waitForHttp(port);
    const routes200 = ['/', '/landing', '/masuk', '/daftar', '/reset-password', '/bantuan-publik', '/ketentuan', '/app', '/chart'];
    for (const route of routes200) {
      const res = await httpRequest(port, route);
      assert.equal(res.status, 200, `${route} must return HTTP 200`);
      if (route === '/app' || route === '/chart') {
        assert.match(res.text, /id="acShell"/, `${route} must serve app.html Workspace Shell`);
        assert.doesNotMatch(res.text, /id="page-dashboard"/, `${route} must not regress to legacy index.html`);
      }
    }

    const r404 = await httpRequest(port, '/rute-tidak-terdaftar-5b-test');
    assert.equal(r404.status, 404);

    if (HAS_REAL_DATA) {
      const adminCookie = `${adminSession.SESSION_COOKIE_NAME}=${adminSession.createSessionToken({ userId: 'budi-admin', username: 'budi', isAdmin: true })}`;
      const eod = await httpRequest(port, '/api/market/eod-status');
      assert.equal(eod.status, 200);
      assert.equal(eod.json.data_as_of, '2026-11-27');

      const snap = await httpRequest(port, '/api/landing-snapshot');
      assert.equal(snap.status, 200);
      assert.equal(snap.json.snapshot?.trade_date, '2026-11-26');

      const top5Http = await httpRequest(port, '/api/workspace/top5', { cookie: adminCookie });
      assert.equal(top5Http.status, 200);
      assert.equal(top5Http.json.publicationBlocked, false);
      assert.equal(top5Http.json.dataStatus, 'QUALIFIED');
      assert.equal(top5Http.json.picks.length, 5);
    }
  } finally {
    child.kill('SIGTERM');
    fs.rmSync(isolatedData, { recursive: true, force: true });
  }
});

test('5B-02: Local DB + 30 Nov fetch ledger integrity, Top 5 lineage parity, and newest Top 5 History ordering', { skip: !HAS_REAL_DATA }, async () => {
  if (fs.existsSync(LEDGER_30NOV_PATH)) {
    const lines = fs.readFileSync(LEDGER_30NOV_PATH, 'utf8').trim().split(/\r?\n/);
    assert.equal(lines.length, 1902, '30 Nov fetch ledger must have header + 1,901 verified rows');
    const errRows = lines.slice(1).filter((l) => !/(?:,ok|,canary_ok),200,/.test(l));
    assert.equal(errRows.length, 0, '30 Nov fetch ledger must have zero failed fetches');
  }

  const db = new DatabaseSync(REAL_DB_PATH, { readOnly: true });
  try {
    const stats = db.prepare("SELECT max(json_extract(row_json,'$.trade_date')) AS maxd FROM market_rows WHERE table_name='stock_daily_history'").get();
    assert.equal(stats.maxd, '2026-11-27');
  } finally {
    db.close();
  }

  process.env.AUTO_CUAN_MARKET_DB = REAL_DB_PATH;
  process.env.AUTO_CUAN_DATA_DIR = REAL_DATA_DIR;

  const [dash, top5Ss, top5Pb, top5Hist] = await Promise.all([
    callGateway('/api/workspace/dashboard'),
    callGateway('/api/workspace/top5?horizon=short_swing_3_10h'),
    callGateway('/api/workspace/top5?horizon=potensi_besok_1_5h'),
    callGateway('/api/workspace/top5-history')
  ]);

  assert.equal(dash.status, 200);
  assert.equal(dash.body.ok, true);
  assert.equal(dash.body.ihsg.available, true);
  assert.equal(dash.body.ihsg.asOf, '2026-11-27');
  assert.equal(dash.body.freshness.skewDetected, true);
  assert.ok(dash.body.breadth.universeTotal >= 900);

  assert.equal(top5Ss.status, 200);
  assert.equal(top5Ss.body.dataStatus, 'QUALIFIED');
  assert.equal(top5Ss.body.publicationBlocked, false);
  assert.equal(top5Ss.body.lineage.parentTop20Count, 20);
  assert.ok(top5Ss.body.lineage.excludedOutOfTop20Count > 0);
  assert.deepEqual(top5Ss.body.picks.map((p) => p.ticker), ['MYOR', 'BBHI', 'WIIM', 'GULA', 'AYAM']);
  assert.deepEqual(top5Pb.body.picks.map((p) => p.ticker), top5Ss.body.picks.map((p) => p.ticker));

  assert.equal(top5Hist.status, 200);
  assert.ok(top5Hist.body.rows.length > 0);
  assert.equal(top5Hist.body.rows[0].tradeDate, '2026-11-27', 'Latest picks from 2026-11-27 must sort ahead of 2026-08-31');
  assert.ok(Number(top5Hist.body.rows[0].entry_high) > 0, 'History rows must extract entry_high cleanly');
  assert.ok(Number(top5Hist.body.rows[0].tp1) > 0);

  for (const res of [dash, top5Ss, top5Hist]) {
    assert.doesNotMatch(res.raw, /\[\s*object\s+Object\s*\]|Invalid Date|\bNaN\b/i);
  }
});

test('5B-03: Screener 8 pillars, Custom Screener SQLite scan & preset CRUD, Chart 1D/1W/Intraday & Trade Plan', { skip: !HAS_REAL_DATA }, async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-5b-scr-'));
  try {
    const scr = await callGateway('/api/workspace/screener?horizon=short_swing_3_10h', { storageRoot: tmpDir, dataDir: tmpDir });
    assert.equal(scr.status, 200);
    const myor = scr.body.rows.find((r) => r.ticker === 'MYOR');
    assert.ok(myor, 'MYOR must be present in short_swing screener');
    assert.equal(myor.pillarsDetailed.length, 8);
    assert.doesNotMatch(scr.raw, /\[\s*object\s+Object\s*\]|\bNaN\b/);

    const csRun = await callGateway('/api/custom-screener/run', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: {
        useDatasetClock: true,
        allowNegativePer: false,
        rules: { logic: 'AND', rules: [{ field: 'price', op: 'gte', value: 1000 }, { field: 'per', op: 'gt', value: 0 }] },
        limit: 15
      }
    });
    assert.equal(csRun.status, 200);
    assert.ok(csRun.body.matched_count > 0);
    assert.ok(csRun.body.matched.every((r) => r.values.per > 0));

    const pCreate = await callGateway('/api/custom-screener/presets', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { name: 'Value LQ45 Check', rules: { logic: 'AND', rules: [{ field: 'price', op: 'gte', value: 1000 }] }, sortField: 'value_traded', sortDir: 'desc' }
    });
    assert.equal(pCreate.status, 201);
    const pid = pCreate.body.preset.id;
    const pUpd = await callGateway(`/api/custom-screener/presets/${pid}`, {
      method: 'PUT',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { name: 'Value LQ45 Updated' }
    });
    assert.equal(pUpd.status, 200);
    const pDel = await callGateway(`/api/custom-screener/presets/${pid}`, { method: 'DELETE', storageRoot: tmpDir, dataDir: tmpDir });
    assert.equal(pDel.status, 200);

    const [c1d, c1w, cMissing, tpMyor] = await Promise.all([
      callGateway('/api/chart/candles?ticker=MYOR&tf=1D', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/chart/candles?ticker=MYOR&tf=1W', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/chart/candles?ticker=ZZZZ9&tf=1D', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/chart/trade-plan?ticker=MYOR&mode=swing&tf=1D', { storageRoot: tmpDir, dataDir: tmpDir })
    ]);
    assert.equal(c1d.body.availabilityStatus, 'AVAILABLE');
    assert.equal(c1d.body.asOf, '2026-11-27');
    assert.equal(c1w.body.availabilityStatus, 'AVAILABLE');
    assert.ok(c1w.body.candles.length < c1d.body.candles.length);
    assert.equal(cMissing.body.availabilityStatus, 'DATA_UNAVAILABLE');
    assert.equal(cMissing.body.candles.length, 0);

    assert.equal(tpMyor.body.actionabilityState, 'ACTIVE');
    assert.equal(tpMyor.body.tickSize, 5);
    assert.equal(tpMyor.body.stopLoss % 5, 0);
    assert.ok(tpMyor.body.rrTp1 >= 1.5);

    const failIntra = await intradayFetcher.fetchIntradayCandles('MYOR', '1H', {
      bypassCache: true,
      cacheDir: path.join(tmpDir, 'intra'),
      fetchFn: async () => { throw new Error('OFFLINE_NO_NETWORK'); }
    });
    assert.equal(failIntra.ok, false);
    assert.equal(failIntra.availabilityStatus, 'PROVIDER_UNAVAILABLE');
    assert.deepEqual(failIntra.candles, undefined);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('5B-04: Market Research, ALL-Foreign parity, Causal Backtest & Full Stateful Workspace CRUD', { skip: !HAS_REAL_DATA }, async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-5b-crud-'));
  try {
    const [sek, bnd, int, brk, ins, rnk, fin, mkt, pat] = await Promise.all([
      callGateway('/api/workspace/sector-hot', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/workspace/bandarmologi?ticker=BBCA&period=1H', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/workspace/sinyal-intelijen', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/workspace/broker-hunter', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/workspace/insider', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/workspace/ranking', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/workspace/financial?ticker=MYOR', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/workspace/market-structure?ticker=BBCA', { storageRoot: tmpDir, dataDir: tmpDir }),
      callGateway('/api/workspace/pattern-radar', { storageRoot: tmpDir, dataDir: tmpDir })
    ]);
    for (const r of [sek, bnd, int, brk, ins, rnk, fin, mkt, pat]) {
      assert.equal(r.status, 200);
      assert.equal(r.body.ok, true);
      assert.doesNotMatch(r.raw, /\[\s*object\s+Object\s*\]|Invalid Date|\bNaN\b/i);
    }
    assert.equal(bnd.body.domesticProvenance.formula, 'D = ALL - Foreign');
    assert.equal(
      bnd.body.allWindow.net_val - bnd.body.foreignWindow.net_val,
      bnd.body.domesticWindow.net_val,
      'Domestic net value must equal ALL minus Foreign identically'
    );

    const bt = await callGateway('/api/workspace/track-record/backtest/run', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { ticker: 'BBCA', validationMethod: 'CHRONOLOGICAL_HOLDOUT_70_30', strategyType: 'EMA_CROSS_MOMENTUM', initialCapital: 100000000, riskPerTradePct: 1, minRr: 1.5, maxHoldBars: 10, atrSlMult: 1.5 }
    });
    assert.equal(bt.status, 200);
    assert.equal(bt.body.holdoutLocked, true);
    assert.equal(bt.body.isConditional, true);
    assert.doesNotMatch(bt.raw, /\bNaN\b|Infinity/);

    const wlAdd = await callGateway('/api/workspace/watchlist/items', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { ticker: 'MYOR', targetPrice: 1700, notes: 'Pantau E2E' }
    });
    assert.equal(wlAdd.status, 201);
    const wlGet = await callGateway('/api/workspace/watchlist', { storageRoot: tmpDir, dataDir: tmpDir });
    assert.equal(wlGet.body.lists[0].items[0].lastPrice, 1520);

    const dep = await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { type: 'DEPOSIT', amountIdr: 50000000, date: '2026-11-26', note: 'Modal E2E' }
    });
    assert.equal(dep.status, 201);
    const buy = await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { type: 'BUY', ticker: 'MYOR', lots: 10, priceIdr: 1500, date: '2026-11-26', note: 'Beli MYOR' }
    });
    assert.equal(buy.status, 201);
    const badBuy = await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { type: 'BUY', ticker: 'MYOR', lots: 10, priceIdr: 0, date: '2026-11-26' }
    });
    assert.equal(badBuy.status, 400);

    const pf = await callGateway('/api/workspace/portfolio', { storageRoot: tmpDir, dataDir: tmpDir });
    assert.equal(pf.status, 200);
    assert.equal(pf.body.holdings[0].ticker, 'MYOR');
    assert.equal(pf.body.holdings[0].marketPriceIdr, 1520);
    assert.equal(pf.body.holdings[0].priceStatus, 'EOD_AVAILABLE');

    const pfAccounting = require('../lib/portfolio-accounting');
    const sameDayCheck = pfAccounting.computePortfolioLedger([
      { id: 'tx-ffffffff', date: '2026-11-26', type: 'DEPOSIT', amountIdr: 50000000 },
      { id: 'tx-00000001', date: '2026-11-26', type: 'BUY', ticker: 'MYOR', lots: 10, priceIdr: 1500 }
    ], new Map([['MYOR', { price: 1520, stale: false, asOf: '2026-11-27' }]]));
    assert.deepEqual(sameDayCheck.validationErrors, [], 'Same-day DEPOSIT + BUY must preserve execution order regardless of random tx id');

    const mm = await callGateway('/api/workspace/money-management', {
      method: 'PUT',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { incomeSalary: 20000000, tradingCapitalAllocation: 50000000, customRows: [{ id: 'r1', label: 'Dana Darurat', rawValue: '=20000000*0.1' }] }
    });
    assert.equal(mm.status, 200);
    assert.equal(mm.body.record.customRows[0].evaluated, 2000000);

    const caPromise = await callGateway('/api/workspace/catatan-admin', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { ticker: 'MYOR', strategy: 'Swing', zone_lo: 1520, zone_hi: 1545, tp1: 1680, risk_limit: 1460, reason: 'Pasti cuan besar besok pagi', invalidation_condition: 'Tutup < 1460' }
    });
    assert.equal(caPromise.status, 400);
    assert.equal(caPromise.body.error, 'FORBIDDEN_PROMISE_WORDING');

    const caOk = await callGateway('/api/workspace/catatan-admin', {
      method: 'POST',
      storageRoot: tmpDir,
      dataDir: tmpDir,
      body: { ticker: 'MYOR', strategy: 'Swing', zone_lo: 1520, zone_hi: 1545, tp1: 1680, risk_limit: 1460, status: 'Aktif', reason: 'Akumulasi terkonfirmasi dan tren positif', invalidation_condition: 'Tutup di bawah 1460' }
    });
    assert.equal(caOk.status, 201);

    const [supTk, supAi] = await Promise.all([
      callGateway('/api/workspace/support/tickets', {
        method: 'POST',
        storageRoot: tmpDir,
        dataDir: tmpDir,
        body: { subject: 'Bantuan Screener', category: 'TEKNIS', message: 'Bagaimana membaca 8 pilar?' }
      }),
      callGateway('/api/workspace/support/ai/chat', {
        method: 'POST',
        storageRoot: tmpDir,
        dataDir: tmpDir,
        body: { prompt: 'Jelaskan disiplin Stop Loss dan posisi BEI' }
      })
    ]);
    assert.equal(supTk.status, 201);
    assert.equal(supAi.status, 200);
    assert.equal(supAi.body.mode, 'LOCAL_KB_ONLY');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
