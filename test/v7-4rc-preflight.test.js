'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const adminSession = require('../lib/admin-session');
const manualScreener = require('../lib/manual-screener');
const canonicalTradePlan = require('../lib/canonical-trade-plan');
const top5Evaluator = require('../lib/top5-lineage-evaluator');
const ssrfGuard = require('../lib/ssrf-guard');
const aiProvider = require('../lib/ai-provider');
const userAiCreds = require('../lib/user-ai-credentials');
const manualPresets = require('../lib/manual-screener-presets');
const intradayFetcher = require('../lib/chart-engine/intraday-fetcher');
const indEngine = require('../public/js/chart/indicators-engine.js');
const workspaceSvc = require('../lib/workspace-4rb-service');

const NOV27_DB = 'D:/auto-cuan-data-27nov/market.sqlite';
const NOV27_DATA = 'D:/auto-cuan-data-27nov/data';
const HAS_NOV27 = fs.existsSync(NOV27_DB) && fs.existsSync(NOV27_DATA);

function withTempEnv(pairs, fn) {
  const backup = {};
  for (const [k, v] of Object.entries(pairs)) {
    backup[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, v] of Object.entries(backup)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    });
}

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(s) {
      if (!s) { this.body = null; return; }
      try { this.body = JSON.parse(s); } catch (_) { this.body = s; }
    }
  };
}

async function callGateway(pathStr, opts = {}) {
  const u = new URL(pathStr, 'http://localhost');
  const req = {
    method: opts.method || 'GET',
    headers: Object.assign({ host: 'localhost:3000' }, opts.headers || {}),
    body: opts.body,
    url: pathStr
  };
  const res = mockRes();
  await workspaceSvc.handleWorkspaceRequest(req, res, u.pathname, u.searchParams, opts);
  return { status: res.statusCode, body: res.body, headers: res.headers };
}

test('R4B-01: indicator input contract, Wilder RMA vs Screener SimpleAvg parity, ATR14_pct unit & zero NaN/Infinity', { skip: !HAS_NOV27 }, async () => {
  await withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, async () => {
    // 1. Both object candles and numeric close arrays produce identical finite values
    const closes = [100, 102, 101, 104, 106, 105, 108, 110, 109, 111, 112, 110, 113, 115, 116, 118, 117, 119, 120, 122, 121];
    const objs = closes.map((c, idx) => ({ time: `2026-10-${String(idx + 1).padStart(2, '0')}`, open: c - 1, high: c + 2, low: c - 2, close: c, volume: 1000 }));
    assert.equal(manualScreener.computeRsi14(objs), manualScreener.computeRsi14(closes));
    assert.equal(manualScreener.computeMa20(objs), manualScreener.computeMa20(closes));
    assert.ok(Number.isFinite(manualScreener.computeRsi14(closes)));
    assert.ok(Number.isFinite(manualScreener.computeMa20(closes)));

    const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };
    const [chartRes, ctxRes] = await Promise.all([
      callGateway('/api/chart/candles?ticker=BBCA&tf=1D', { sessionOverride: proSess }),
      callGateway('/api/workspace/stock-ai/context?ticker=BBCA&tf=1D&mode=swing', { sessionOverride: proSess })
    ]);
    assert.equal(chartRes.status, 200);
    assert.equal(ctxRes.status, 200);

    // Chart indicators-engine Wilder RMA RSI vs Backend Wilder RMA RSI MUST match identically on same 1D series
    const chartInd = indEngine.computeAll(chartRes.body.candles, { tf: '1D', foreignFlowSeries: chartRes.body.foreign_flow || [] });
    const latestChartRsi = [...(Array.isArray(chartInd.series.rsi14) ? chartInd.series.rsi14 : [])].reverse().find((v) => v != null);
    assert.ok(Number.isFinite(latestChartRsi), 'Chart RSI14 must be finite');
    assert.equal(ctxRes.body.matrix.metrics.rsi14, Math.round(latestChartRsi * 100) / 100);
    assert.match(String(ctxRes.body.matrix.metrics.rsi14Method), /WILDER/i);
    assert.ok(Number.isFinite(ctxRes.body.matrix.metrics.ma20));
    assert.ok(Number.isFinite(ctxRes.body.matrix.metrics.atr14_pct) && ctxRes.body.matrix.metrics.atr14_pct > 0 && ctxRes.body.matrix.metrics.atr14_pct < 30, 'ATR14% must be percentage not raw Rupiah');
    assert.equal(JSON.stringify(ctxRes.body).includes('NaN'), false);

    // Build quantitative fact sheet on sparse data: 1 bar -> null cleanly, 5 bars -> null indicators & zero NaN
    assert.equal(workspaceSvc.buildMatrixFromCandles('TEST', [{ time: '2026-11-27', open: 100, high: 102, low: 98, close: 100, volume: 10 }], [], false), null);
    const sparseCandles = Array.from({ length: 5 }, (_, i) => ({ time: `2026-11-2${i + 1}`, open: 100, high: 102, low: 98, close: 100 + i, volume: 100 }));
    const sparseMatrix = workspaceSvc.buildMatrixFromCandles('TEST', sparseCandles, [], false);
    assert.equal(sparseMatrix.metrics.rsi14, null);
    assert.equal(sparseMatrix.metrics.ma20, null);
    assert.equal(JSON.stringify(sparseMatrix).includes('NaN'), false);
  });
});

test('R4B-02: canonical trade plan fail-closed rules and separation from technical reference estimates', () => {
  const validMeta = {
    trade_date: '2026-11-27',
    session_date: '2026-11-27',
    publication_status: 'FINAL_EOD',
    publication_timestamp: '2026-11-27T16:15:00+07:00',
    horizon_bucket: 'SHORT_2_5D',
    signal_id: 'SIG-1',
    snapshot_id: 'snap-1'
  };

  // 1. Missing readiness -> NOT_READY (NEVER ACTIVE!)
  const pMissingReady = canonicalTradePlan.evaluateCanonicalPlan(
    Object.assign({ ticker: 'BBCA', entry_low: 8000, entry_high: 8100, sl: 7700, tp1: 8700, is_actionable: true }, validMeta),
    { time: '2026-11-27', close: 8050 },
    { ticker: 'BBCA' }
  );
  assert.notEqual(pMissingReady.actionabilityState, 'ACTIVE');
  assert.equal(pMissingReady.actionabilityState, 'NOT_READY');

  // 2. is_actionable = false -> INACTIVE
  const pDisallowed = canonicalTradePlan.evaluateCanonicalPlan(
    Object.assign({ ticker: 'BBCA', entry_low: 8000, entry_high: 8100, sl: 7700, tp1: 8700, readiness: 'READY', is_actionable: false }, validMeta),
    { time: '2026-11-27', close: 8050 },
    { ticker: 'BBCA' }
  );
  assert.equal(pDisallowed.actionabilityState, 'INACTIVE');

  // 3. Missing latest candle -> PRICE_UNVERIFIED
  const pNoCandle = canonicalTradePlan.evaluateCanonicalPlan(
    Object.assign({ ticker: 'BBCA', entry_low: 8000, entry_high: 8100, sl: 7700, tp1: 8700, readiness: 'READY', is_actionable: true }, validMeta),
    null,
    { ticker: 'BBCA' }
  );
  assert.equal(pNoCandle.actionabilityState, 'PRICE_UNVERIFIED');

  // 4. Inverted SL >= Entry fixture (Entry 1000, SL 1050, TP1 1200) -> MUST refuse without rewriting SL=995!
  const pInvalidSl = canonicalTradePlan.evaluateCanonicalPlan(
    Object.assign({ ticker: 'BBCA', entry_low: 1000, entry_high: 1000, sl: 1050, tp1: 1200, readiness: 'READY', is_actionable: true }, validMeta),
    { time: '2026-11-27', close: 1000 },
    { ticker: 'BBCA' }
  );
  assert.equal(pInvalidSl.planAvailable, false);
  assert.equal(pInvalidSl.actionabilityState, 'PLAN_UNAVAILABLE');
  assert.equal(pInvalidSl.reason, 'INVALID_PLAN_LEVELS');
  assert.equal(pInvalidSl.levels, undefined);

  // 5. Missing official signal_id / snapshot_id -> PLAN_UNAVAILABLE
  const pNoIds = canonicalTradePlan.evaluateCanonicalPlan(
    { ticker: 'BBCA', entry_low: 8000, entry_high: 8100, sl: 7700, tp1: 8700, trade_date: '2026-11-27', session_date: '2026-11-27', publication_status: 'FINAL_EOD', publication_timestamp: '2026-11-27T16:15:00+07:00', horizon_bucket: 'SHORT_2_5D', readiness: 'READY', is_actionable: true },
    { time: '2026-11-27', close: 8050 },
    { ticker: 'BBCA' }
  );
  assert.equal(pNoIds.actionabilityState, 'PLAN_UNAVAILABLE');

  // 6. Future PIT cutoff -> FUTURE_SIGNAL_PIT_BLOCKED
  const pFuturePit = canonicalTradePlan.evaluateCanonicalPlan(
    { ticker: 'BBCA', entry_low: 8000, entry_high: 8100, sl: 7700, tp1: 8700, trade_date: '2026-11-28', session_date: '2026-11-28', publication_status: 'FINAL_EOD', publication_timestamp: '2026-11-28T16:15:00+07:00', horizon_bucket: 'SHORT_2_5D', signal_id: 'SIG-1', snapshot_id: 'snap-1', readiness: 'READY', is_actionable: true },
    { time: '2026-11-27', close: 8050 },
    { ticker: 'BBCA', referenceAsOf: '2026-11-27' }
  );
  assert.equal(pFuturePit.actionabilityState, 'FUTURE_SIGNAL_PIT_BLOCKED');

  // 7. buildMatrixFromCandles keeps fixed-% reference separated from official SSOT plan
  const matrix = workspaceSvc.buildMatrixFromCandles('BBCA', Array.from({ length: 25 }, (_, i) => ({
    time: `2026-11-${String(i + 1).padStart(2, '0')}`, open: 8000, high: 8100, low: 7900, close: 8000, volume: 100000
  })), [], false);
  assert.equal(matrix.plan, null);
  assert.equal(matrix.technicalReferenceEstimate.isOfficialTradingPlan, false);
  assert.equal(matrix.technicalReferenceEstimate.methodology, 'FIXED_PCT_TECHNICAL_HEURISTIC_NON_OFFICIAL');
});

test('R4B-03: Top 5 Nov 27 cross-horizon lineage & complete recursive FREE redaction across endpoints', { skip: !HAS_NOV27 }, async () => {
  await withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, async () => {
    const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };
    const freeSess = { userId: 'u-free', username: 'free', role: 'FREE', isAdmin: false };

    const [top5ProDayTab, top5ProAll, top5Free, tpFree, ctxFree, qaFree] = await Promise.all([
      callGateway('/api/workspace/top5?horizon=daytrade', { sessionOverride: proSess }),
      callGateway('/api/workspace/top5?horizon=all', { sessionOverride: proSess }),
      callGateway('/api/workspace/top5', { sessionOverride: freeSess }),
      callGateway('/api/chart/trade-plan?ticker=MYOR&mode=swing', { sessionOverride: freeSess }),
      callGateway('/api/workspace/stock-ai/context?ticker=MYOR&tf=1D&mode=swing', { sessionOverride: freeSess }),
      callGateway('/api/workspace/stock-ai/analyze', {
        method: 'POST',
        body: { ticker: 'MYOR', mode: 'quant', question: 'Ringkas' },
        sessionOverride: freeSess,
        fetchFn: async () => { throw new Error('must not call network'); }
      })
    ]);

    assert.equal(top5ProAll.status, 200);
    assert.ok(top5ProAll.body.top20Preview.length <= 20 && top5ProAll.body.top20Preview.length >= 5);
    assert.ok(top5ProAll.body.picks.length <= 5);
    const parentSet = new Set(top5ProAll.body.top20Preview.map((x) => x.ticker));
    for (const p of top5ProAll.body.picks) {
      assert.equal(parentSet.has(p.ticker), true, `${p.ticker} must come from Parent Top 20`);
      assert.ok(p.originHorizon && ['daytrade', 'short_swing', 'swing'].includes(p.originHorizon));
      // Even when viewing daytrade tab, non-daytrade candidate keeps its original originHorizon
      const matchTab = top5ProDayTab.body.picks.find((x) => x.ticker === p.ticker);
      if (matchTab) assert.equal(matchTab.originHorizon, p.originHorizon);
    }

    // Complete recursive FREE redaction including entryLow/entryHigh & technicalReferenceEstimate
    assert.equal(top5Free.body.planRedactedForTier, true);
    for (const field of ['entry_low', 'entry_high', 'entryLow', 'entryHigh', 'sl', 'stopLoss', 'tp1', 'tp2', 'rr_tp1', 'rrTp1']) {
      if (top5Free.body.picks.length) assert.equal(top5Free.body.picks[0][field] ?? null, null);
    }
    assert.equal(tpFree.body.planRedactedForTier, true);
    assert.equal(tpFree.body.entry_low ?? null, null);
    assert.equal(tpFree.body.entryLow ?? null, null);
    assert.equal(tpFree.body.sl ?? null, null);
    assert.equal(ctxFree.body.matrix.technicalReferenceEstimate, null);
    assert.equal(ctxFree.body.tradePlan ?? null, null);
    assert.equal(qaFree.body.matrix ?? null, null);
    assert.equal(qaFree.body.entry_low ?? null, null);
    assert.equal(qaFree.body.entryLow ?? null, null);
    assert.equal(qaFree.body.sl ?? null, null);
  });
});

test('R4B-04 & R4B-05: BYOK live discovery & live handshake (mocked), SSRF socket IP & redirect blocking', async () => {
  const secret = 'test-byok-secret-0123456789abcdef';
  const tmpByok = path.join(os.tmpdir(), 'ac-4rc-byok-' + Date.now() + '.json');

  await withTempEnv({ ENCRYPTION_SECRET: secret, SESSION_SECRET: 'test-sess-secret-4rc', NODE_ENV: 'test' }, async () => {
    try {
      const proSess = { userId: 'u-pro-byok', username: 'probyok', role: 'PRO', isAdmin: false };
      await userAiCreds.saveUserAiProfile(null, proSess.userId, {
        provider: 'deepseek',
        baseUrl: 'https://api.deepseek.com/v1',
        modelId: 'deepseek-chat',
        apiKey: 'demo-key-deepseek-123456'
      }, { storePath: tmpByok });

      // 1. discoverModels fetches live /models via mocked transport (zero real network)
      const modRes = await aiProvider.discoverModels({
        providerKey: 'deepseek',
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: 'demo-key-deepseek-123456',
        resolveFn: async () => [{ address: '1.1.1.1', family: 4 }],
        fetchFn: async (url) => {
          assert.match(String(url), /\/models$/);
          return { ok: true, status: 200, text: JSON.stringify({ data: [{ id: 'deepseek-chat' }, { id: 'deepseek-reasoner' }] }) };
        }
      });
      assert.equal(modRes.ok, true);
      assert.equal(modRes.discoveryMode, 'LIVE_PROVIDER_LIST');
      assert.deepEqual(modRes.models, ['deepseek-chat', 'deepseek-reasoner']);

      // 2. Test Connection rejects executeLiveHandshake=false instead of claiming connected on DNS-only
      const dnsOnly = await callGateway('/api/workspace/stock-ai/byok/test', {
        method: 'POST',
        body: { executeLiveHandshake: false },
        sessionOverride: proSess,
        byokStorePath: tmpByok
      });
      assert.equal(dnsOnly.status, 400);
      assert.equal(dnsOnly.body.error, 'LIVE_HANDSHAKE_REQUIRED');

      // 3. Test Connection succeeds only on live mocked handshake
      const liveTest = await callGateway('/api/workspace/stock-ai/byok/test', {
        method: 'POST',
        body: { executeLiveHandshake: true, testMode: 'live' },
        sessionOverride: proSess,
        byokStorePath: tmpByok,
        dnsLookup: async () => [{ address: '1.1.1.1', family: 4 }],
        fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'OK' } }] }) })
      });
      assert.equal(liveTest.status, 200);
      assert.equal(liveTest.body.liveHandshakeOk, true);

      // 4. SSRF DNS rebinding & HTTPS 3xx redirect block via safeHttpsRequest
      const ssrfBlocked = await ssrfGuard.safeHttpsRequest('https://evil.example.test/v1', {
        lookupFn: async () => [{ address: '10.20.30.40', family: 4 }]
      });
      assert.equal(ssrfBlocked.ok, false);
      assert.equal(ssrfBlocked.error, 'SSRF_BLOCKED');

      const redirectBlocked = await ssrfGuard.safeHttpsRequest('https://redirect.example.test/v1', {
        lookupFn: async () => [{ address: '1.1.1.1', family: 4 }],
        fetchFn: async () => ({ status: 302, ok: false, text: async () => '' })
      });
      assert.equal(redirectBlocked.ok, false);
      assert.equal(redirectBlocked.error, 'REDIRECT_BLOCKED');

      // 5. Direct loopback IP blocked at URL validation gate
      const directLoopback = await ssrfGuard.safeHttpsRequest('https://127.0.0.1:443/v1');
      assert.equal(directLoopback.ok, false);
      assert.equal(directLoopback.error, 'SSRF_BLOCKED');
    } finally {
      try { fs.unlinkSync(tmpByok); } catch (_) {}
    }
  });
});

test('R4B-05 & R4B-06: Production fail-closed auth & sandbox bans, plus legacy admin active-account checks', async () => {
  await withTempEnv({
    SESSION_SECRET: 'test-sess-sec-4rc-prod',
    ENCRYPTION_SECRET: 'test-enc-sec-4rc-prod',
    NODE_ENV: 'production',
    VERCEL_ENV: 'production',
    SUPABASE_URL: undefined,
    SUPABASE_SERVICE_ROLE_KEY: undefined
  }, async () => {
    // 1. Signed cookie fallback must fail-closed (503) in production when Supabase is unavailable
    const tok = adminSession.createSessionToken({ userId: 'u-1', username: 'pro', isAdmin: false });
    const resProdSess = await workspaceSvc.resolveWorkspaceSession({ headers: { cookie: 'ac_sess=' + tok } });
    assert.equal(resProdSess.ok, false);
    assert.equal(resProdSess.status, 503);
    assert.equal(resProdSess.code, 'AUTH_DB_UNAVAILABLE');

    // 2. Legacy admin check fails closed in production if DB absent
    const resLegacyAdm = await adminSession.requireActiveAdminLegacy({ headers: { cookie: 'ac_sess=' + adminSession.createSessionToken({ userId: 'adm', username: 'budi', isAdmin: true }) } });
    assert.equal(resLegacyAdm.ok, false);
    assert.equal(resLegacyAdm.status, 503);

      // 3. Preset & BYOK storage MUST NOT fall back to local_sandbox_file in production
      const presetProd = await manualPresets.listPresets('u-1', { db: null });
      assert.equal(presetProd.ok, false);
      assert.equal(presetProd.status, 503);

      const byokProd = await userAiCreds.getUserAiProfile(null, 'u-1');
      assert.equal(byokProd.ok, false);
      assert.equal(byokProd.status, 503);
  });

  // 4. Downgraded / blocked / revoked admin session rejected by requireActiveAdminLegacy
  await withTempEnv({ SESSION_SECRET: 'test-sess-sec-4rc-leg', NODE_ENV: 'test' }, async () => {
    const admTok = adminSession.createSessionToken({ userId: 'adm-1', username: 'budi', isAdmin: true, issuedAtMs: Date.now() - 10000 });
    const blockedDb = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: 'adm-1', username: 'budi', is_blocked: false, is_approved: true, role: 'member', session_revoked_at: null }, error: null })
          })
        })
      })
    };
    const resDowngraded = await adminSession.requireActiveAdminLegacy({ headers: { cookie: 'ac_sess=' + admTok } }, blockedDb);
    assert.equal(resDowngraded.ok, false);
    assert.equal(resDowngraded.status, 403);

    const revokedDb = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: 'adm-1', username: 'budi', is_blocked: false, is_approved: true, role: 'admin', session_revoked_at: new Date().toISOString() }, error: null })
          })
        })
      })
    };
    const resRevoked = await adminSession.requireActiveAdminLegacy({ headers: { cookie: 'ac_sess=' + admTok } }, revokedDb);
    assert.equal(resRevoked.ok, false);
    assert.equal(resRevoked.status, 401);
  });
});

test('R4B-08: Intraday 5m/15m/30m/1H IDX session hours, finality, null volume preserved & zero synthetic bars', async () => {
  // Friday 2026-11-27 WIB bars: 09:30 UTC+7 = 02:30Z (Session 1), 12:00 UTC+7 = 05:00Z (Fri lunch -> MUST exclude), 14:30 UTC+7 = 07:30Z (Session 2)
  const tS1 = Math.floor(Date.parse('2026-11-27T02:30:00Z') / 1000);
  const tFriLunch = Math.floor(Date.parse('2026-11-27T05:00:00Z') / 1000);
  const tS2 = Math.floor(Date.parse('2026-11-27T07:30:00Z') / 1000);
  const nowAfterS2 = Date.parse('2026-11-27T08:00:00Z'); // 15:00 WIB

  for (const tf of ['5m', '15m', '30m', '1H']) {
    const out = await intradayFetcher.fetchIntradayCandles('BBCA', tf, {
      bypassCache: true,
      nowMs: nowAfterS2,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          chart: {
            result: [{
              meta: { currency: 'IDR', exchangeName: 'JKT', regularMarketTime: tS2 },
              timestamp: [tS1, tFriLunch, tS2],
              indicators: {
                quote: [{
                  open: [8000, 8010, 8025],
                  high: [8050, 8015, 8075],
                  low: [7975, 8005, 8000],
                  close: [8025, 8010, 8050],
                  volume: [1250000, 500, null] // Null volume MUST stay null, never 0
                }]
              }
            }]
          }
        })
      })
    });
    assert.equal(out.ok, true);
    assert.equal(out.timeframe, tf);
    assert.equal(out.candles.length, 2, 'Friday 12:00 WIB lunch bar must be excluded');
    assert.equal(out.candles[0].volume, 1250000);
    assert.equal(out.candles[1].volume, null, 'Null volume must NOT be coerced to 0');
    assert.match(out.licensingDisclosure, /RELEASE_DEPENDENCY/);
  }
});

test('R4B-07 & R4B-10: Nov 27 freshness & Screener getLatestUniverseSnapshotRows fingerprint cache latency', { skip: !HAS_NOV27 }, () => {
  return withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, () => {
    const t0 = performance.now();
    const first = workspaceSvc.getLatestUniverseSnapshotRows(Date.now(), { bypassCache: true });
    const coldMs = performance.now() - t0;

    const t1 = performance.now();
    const second = workspaceSvc.getLatestUniverseSnapshotRows();
    const warmMs = performance.now() - t1;

    assert.equal(first.datasetMaxDate, '2026-11-27');
    assert.equal(first.rows.length, 963);
    assert.equal(second.rows.length, 963);
    assert.ok(warmMs <= 50, `Expected warm cached read <= 50ms, got ${warmMs.toFixed(1)}ms`);
    assert.ok(coldMs < 5000, `Expected cold Nov 27 build < 5000ms, got ${coldMs.toFixed(1)}ms (cold=${coldMs.toFixed(1)}ms, warm=${warmMs.toFixed(1)}ms)`);
  });
});
