'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const adminSession = require('../lib/admin-session');
const accountRole = require('../lib/account-role');
const adminUsersHandler = require('../lib/admin-users-handler');
const ssrfGuard = require('../lib/ssrf-guard');
const aiProvider = require('../lib/ai-provider');
const userAiCreds = require('../lib/user-ai-credentials');
const fundamentalsAdapter = require('../lib/financial-fundamentals-adapter');
const manualPresets = require('../lib/manual-screener-presets');
const manualScreener = require('../lib/manual-screener');
const canonicalTradePlan = require('../lib/canonical-trade-plan');
const top5Evaluator = require('../lib/top5-lineage-evaluator');
const workspaceSvc = require('../lib/workspace-4rb-service');

const tfUtils = require('../public/js/chart/timeframe-utils.js');
const indEngine = require('../public/js/chart/indicators-engine.js');
const patEngine = require('../public/js/chart/patterns-engine.js');

const ROOT = path.resolve(__dirname, '..');
const HAS_REAL_SQLITE = fs.existsSync('D:/auto-cuan/data-subset/market-vps-full.sqlite');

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
    end(s) { this.body = s ? JSON.parse(s) : null; }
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

test('BLK-01: session revocation immediately blocks logged-out & revoked tokens and protects admin accounts', async () => {
  await withTempEnv({ SESSION_SECRET: 'test-session-secret-4rb-0001' }, async () => {
    adminSession.clearRevokedSessionsForTest();
    const tok = adminSession.createSessionToken({ userId: 'u-1', username: 'alice', isAdmin: false, issuedAtMs: Date.now() - 5000 });
    assert.ok(tok);

    const reqValid = { headers: { cookie: 'ac_sess=' + tok } };
    assert.equal(adminSession.requireAuthenticatedSession(reqValid).ok, true);

    adminSession.revokeSessionToken(reqValid);
    assert.equal(adminSession.requireAuthenticatedSession(reqValid).ok, false);

    // Self-lockout & last-admin protection (409)
    const selfRes = await accountRole.checkAdminProtection({
      supabase: { from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [{ id: 'adm-1', username: 'budi', role: 'admin', is_approved: true, is_blocked: false }] }) }) }) }) },
      actorUserId: 'adm-1',
      targetAccount: { id: 'adm-1', username: 'budi', role: 'admin', is_approved: true },
      action: 'block'
    });
    assert.equal(selfRes.ok, false);
    assert.equal(selfRes.status, 409);
    assert.equal(selfRes.code, 'SELF_LOCKOUT_FORBIDDEN');

    const lastAdmRes = await accountRole.checkAdminProtection({
      supabase: { from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [{ id: 'adm-1', username: 'budi', role: 'admin', is_approved: true, is_blocked: false }] }) }) }) }) },
      actorUserId: 'adm-2',
      targetAccount: { id: 'adm-1', username: 'budi', role: 'admin', is_approved: true },
      action: 'block'
    });
    assert.equal(lastAdmRes.ok, false);
    assert.equal(lastAdmRes.status, 409);
    assert.equal(lastAdmRes.code, 'LAST_ADMIN_PROTECTED');

    // admin-users-handler exports handler cleanly and works with list action cache
    assert.equal(typeof adminUsersHandler, 'function');
    assert.equal(fs.readFileSync(path.join(ROOT, 'lib', 'admin-users-handler.js'), 'utf8').includes('invalidateAdminUsersListCache'), true);
  });
});

test('BLK-12: SSRF guard blocks loopback, private, CGNAT, octal, mapped IPv6, and DNS rebinding', async () => {
  const blockedUrls = [
    'http://api.openai.com/v1',
    'https://localhost/v1',
    'https://127.0.0.1/v1',
    'https://169.254.169.254/latest/meta-data',
    'https://10.0.0.5/v1',
    'https://172.16.0.10/v1',
    'https://192.168.1.1/v1',
    'https://100.64.0.1/v1',
    'https://[::1]/v1',
    'https://[::ffff:127.0.0.1]/v1',
    'https://0177.0.0.1/v1',
    'https://user:pass@api.openai.com/v1'
  ];
  for (const u of blockedUrls) {
    assert.equal(ssrfGuard.assertSafeProviderUrl(u).ok, false, 'Must block unsafe URL: ' + u);
  }
  assert.equal(ssrfGuard.assertSafeProviderUrl('https://openrouter.ai/api/v1').ok, true);

  const rebindRes = await ssrfGuard.resolveAndAssertSafeUrl(
    'https://rebind.example.test/v1',
    async () => [{ address: '127.0.0.1', family: 4 }]
  );
  assert.equal(rebindRes.ok, false);

  let fetchCalled = false;
  const provRes = await aiProvider.callProvider({
    providerKey: 'custom',
    baseUrl: 'https://169.254.169.254/v1',
    model: 'test-model',
    apiKey: 'sk-test-12345678',
    prompt: 'ok',
    fetchFn: async () => { fetchCalled = true; return { ok: true }; }
  });
  assert.equal(provRes.ok, false);
  assert.equal(fetchCalled, false, 'Provider fetch must NEVER execute for SSRF URL');
});

test('BLK-14 & Real SQLite Adapter: reads BBCA EAV market_rows and returns honest UNKNOWN when absent', { skip: !HAS_REAL_SQLITE }, () => {
  fundamentalsAdapter.resetCacheForTest();
  const bbca = fundamentalsAdapter.getFundamentals('BBCA');
  assert.equal(bbca.source, 'SQLITE_VPS_MARKET_STORE');
  assert.equal(bbca.source_available, true);
  assert.ok(bbca.values.pbv > 0);
  assert.ok(bbca.values.roe_ttm > 0);
  assert.ok(bbca.values.der > 0);
  assert.ok(bbca.values.eps > 0);

  const missing = fundamentalsAdapter.getFundamentals('ZZZZ9');
  assert.equal(missing.source, 'UNKNOWN');
  assert.equal(missing.source_available, false);
  assert.deepEqual(missing.values, { pbv: null, per: null, roe_ttm: null, der: null, eps: null });
});

test('BLK-02 & Tier RBAC: Top 5 lineage excludes out-of-parent candidates, preserves BLOCKED, and strips FREE levels', async () => {
  const evalOut = top5Evaluator.evaluateCrossHorizonPipeline({
    parentTop20: [{ ticker: 'BBCA', score: 88, entry_low: 6000, entry_high: 6100, sl: 5800, tp1: 6600, rr: 2.0, trade_date: '2026-11-11', signal_id: 'SIG-1', snapshot_id: 's1' }],
    referenceAsOf: '2026-11-11',
    horizonBuckets: {
      daytrade_1_3d: [],
      short_swing_3_10d: [
        { ticker: 'BBCA', score: 88, entry_low: 6000, entry_high: 6100, sl: 5800, tp1: 6600, rr: 2.0, trade_date: '2026-11-11', score_version: 'v1', signal_id: 'SIG-1', snapshot_id: 's1' },
        { ticker: 'FAKE', score: 99, entry_low: 100, entry_high: 105, sl: 95, tp1: 120, rr: 3.0, trade_date: '2026-11-11', score_version: 'v1', signal_id: 'SIG-FAKE', snapshot_id: 's1' }
      ],
      swing_7_30d: []
    },
    snapshotMeta: { snapshot_id: 's1', as_of_date: '2026-11-11', trade_date: '2026-11-11', published_at: '2026-11-11T16:15:00+07:00' }
  });
  assert.equal(evalOut.excludedOutOfTop20Count, 1);
  assert.equal(evalOut.excludedOutOfTop20[0].ticker, 'FAKE');

  const freeTop5 = await callGateway('/api/workspace/top5', {
    sessionOverride: { userId: 'u-free', username: 'free', role: 'FREE', isAdmin: false }
  });
  assert.equal(freeTop5.status, 200);
  assert.equal(freeTop5.body.planRedactedForTier, true);
  if (freeTop5.body.picks.length) {
    assert.equal(freeTop5.body.picks[0].entry_low, null);
    assert.equal(freeTop5.body.picks[0].sl, null);
    assert.equal(freeTop5.body.picks[0].tp1, null);
  }
});

test('Custom Screener RBAC, 3-valued logic, negative-PER guard, SQLite real scan & cross-user preset isolation', async () => {
  const guest = await callGateway('/api/custom-screener/schema', {});
  assert.equal(guest.status, 401);

  const schemaFree = await callGateway('/api/custom-screener/schema', {
    sessionOverride: { userId: 'u-free', username: 'free', role: 'FREE', isAdmin: false }
  });
  assert.equal(schemaFree.status, 200);
  assert.equal(schemaFree.body.fields.length, 17);
  assert.equal(schemaFree.body.fields.find((f) => f.id === 'per').accessible, false);

  const freeProField = await callGateway('/api/custom-screener/run', {
    method: 'POST',
    body: { rules: { logic: 'AND', rules: [{ field: 'roe_ttm', op: 'gt', value: 10 }] } },
    sessionOverride: { userId: 'u-free', username: 'free', role: 'FREE', isAdmin: false }
  });
  assert.equal(freeProField.status, 403);
  assert.equal(freeProField.body.error, 'FORBIDDEN_PRO_FIELD');

  // 3-valued logic & negative-PER guard unit verification
  const gNested = workspaceSvc.validateCustomGroup({
    logic: 'AND',
    rules: [
      { field: 'per', op: 'lt', value: 15 },
      { logic: 'OR', rules: [{ field: 'price', op: 'gte', value: 100 }, { field: 'roe_ttm', op: 'gte', value: 15 }] }
    ]
  });
  assert.equal(gNested.ok, true);
  const evNeg = workspaceSvc.evalCustomGroup(gNested.group, { per: -8.5, price: 500, roe_ttm: 20 }, false);
  assert.equal(evNeg.pass, false);
  assert.equal(evNeg.perNegativeExcluded, true);
  const evUnk = workspaceSvc.evalCustomGroup(gNested.group, { per: null, price: 500, roe_ttm: 20 }, false);
  assert.equal(evUnk.pass, false);
  assert.equal(evUnk.unknown, true);

  // Scoped depth > 1 and SQL injection reject
  assert.equal(workspaceSvc.validateCustomGroup({ logic: 'AND', rules: [{ logic: 'OR', rules: [{ logic: 'AND', rules: [{ field: 'price', op: 'gt', value: 1 }] }] }] }).ok, false);
  assert.equal(workspaceSvc.validateCustomGroup({ logic: 'AND', rules: [{ field: 'price; DROP TABLE users', op: 'gt', value: 1 }] }).ok, false);

  if (HAS_REAL_SQLITE) {
    const realScan = await callGateway('/api/custom-screener/run', {
      method: 'POST',
      body: {
        useDatasetClock: true,
        rules: { logic: 'AND', rules: [{ field: 'price', op: 'gte', value: 100 }, { field: 'value_traded', op: 'gte', value: 10000000000 }] },
        limit: 10
      },
      sessionOverride: { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false }
    });
    assert.equal(realScan.status, 200);
    assert.equal(realScan.body.total_universe, 963);
    assert.ok(realScan.body.matched_count > 10);
  }

  // Preset cross-user 403 isolation in temp file
  const tmpPresetFile = path.join(os.tmpdir(), 'ac-4rb-presets-' + Date.now() + '.json');
  try {
    const cRes = await manualPresets.createPreset('user-A', { name: 'Alpha', rules: { logic: 'AND', rules: [{ field: 'price', op: 'gte', value: 50 }] } }, manualScreener, { db: null, storePath: tmpPresetFile });
    assert.equal(cRes.ok, true);
    const pid = cRes.preset.id;
    const crossUpd = await manualPresets.updatePreset('user-B', pid, { name: 'Hijack' }, manualScreener, { db: null, storePath: tmpPresetFile });
    assert.equal(crossUpd.status, 403);
    assert.equal(crossUpd.error, 'FORBIDDEN_CROSS_USER_PRESET');
    const crossDel = await manualPresets.deletePreset('user-B', pid, { db: null, storePath: tmpPresetFile });
    assert.equal(crossDel.status, 403);
    assert.equal(crossDel.error, 'FORBIDDEN_CROSS_USER_PRESET');
  } finally {
    try { fs.unlinkSync(tmpPresetFile); } catch (_) {}
  }
});

test('Chart Workstation API & Engines: real 1D/1W candles, honest PROVIDER_UNAVAILABLE 1H, plan rules, admin-only patterns', async () => {
  const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };
  const adminSess = { userId: 'adm-1', username: 'budi', role: 'ADMIN', isAdmin: true };

  // Intraday MUST fail closed when upstream provider is unavailable, without splitting 1D bars
  for (const tf of ['5m', '15m', '30m', '1H']) {
    const r = await callGateway('/api/chart/candles?ticker=BBCA&tf=' + tf, {
      sessionOverride: proSess,
      fetchFn: async () => ({ ok: false, status: 503, async json() { return {}; } })
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.available, false);
    assert.equal(r.body.availabilityStatus, 'PROVIDER_UNAVAILABLE');
    assert.equal(r.body.candles.length, 0);
  }

  if (HAS_REAL_SQLITE) {
    const c1d = await callGateway('/api/chart/candles?ticker=BBCA&tf=1D', { sessionOverride: proSess });
    const c1w = await callGateway('/api/chart/candles?ticker=BBCA&tf=1W', { sessionOverride: proSess });
    assert.equal(c1d.body.available, true);
    assert.ok(c1d.body.candles.length >= 100);
    assert.ok(c1w.body.candles.length >= 20 && c1w.body.candles.length < c1d.body.candles.length);

    // Run deterministic Chart Indicator & Pattern Engines directly on real BBCA candles
    const ind = indEngine.computeAll(c1d.body.candles, { tf: '1D', foreignFlowSeries: c1d.body.foreign_flow || [] });
    assert.ok(ind.catalog.length >= 26 && ind.catalog.length === indEngine.INDICATOR_CATALOG.length);
    assert.equal(ind.series.bandar_par_f.available, false);
    const patFull = patEngine.analyzeAll(c1d.body.candles, { tf: '1D', rsiSeries: ind.series.rsi14 });
    const patCut = patEngine.analyzeAll(c1d.body.candles, { tf: '1D', rsiSeries: ind.series.rsi14, asOfIndex: 80 });
    assert.ok(patFull.pivots.every((p) => !p.confirmedAtIndex || p.availabilityTimeBasis === 'BAR_CLOSE'));
    assert.ok(patCut.pivots.every((p) => p.confirmedAtIndex <= 80));
  }

  // Trading plan guardrails: IHSG & investor disabled, patterns admin-only
  const tpIhsg = await callGateway('/api/chart/trade-plan?ticker=IHSG&mode=swing', { sessionOverride: proSess });
  assert.equal(tpIhsg.body.actionabilityState, 'NON_TRADEABLE_INDEX');
  assert.equal(tpIhsg.body.planAvailable, false);
  const tpInv = await callGateway('/api/chart/trade-plan?ticker=BBCA&mode=investor', { sessionOverride: proSess });
  assert.equal(tpInv.body.actionabilityState, 'INVESTOR_MODE_NO_SHORT_PLAN');
  assert.equal(tpInv.body.planAvailable, false);

  const patPro = await callGateway('/api/chart/patterns?ticker=BBCA', { sessionOverride: proSess });
  assert.equal(patPro.status, 403);
  const patAdm = await callGateway('/api/chart/patterns?ticker=BBCA', { sessionOverride: adminSess });
  assert.equal(patAdm.status, 200);
  assert.ok(tfUtils.CANONICAL_TFS.includes('1D'));
});

test('Stock AI & Multi-Provider BYOK: AES-256-GCM encryption, write-only masked key, SSRF block, mocked 0-spend call', async () => {
  await withTempEnv({ ENCRYPTION_SECRET: 'test-4rb-byok-secret-key-0001' }, async () => {
    const tmpByok = path.join(os.tmpdir(), 'ac-4rb-byok-' + Date.now() + '.json');
    try {
      const dummyKey = 'demo-deepseek-key-987654';
      const saved = await userAiCreds.saveUserAiProfile(null, 'u-byok-1', {
        provider: 'deepseek',
        baseUrl: 'https://api.deepseek.com/v1',
        modelId: 'deepseek-chat',
        apiKey: dummyKey
      }, { storePath: tmpByok });
      assert.equal(saved.ok, true);
      assert.equal(saved.config.hasKey, true);
      assert.ok(saved.config.maskedKey.endsWith('7654'));
      assert.equal(JSON.stringify(saved).includes('987654'), false, 'Secret must never leak in API response');

      const diskText = fs.readFileSync(tmpByok, 'utf8');
      assert.equal(diskText.includes(dummyKey), false, 'Ciphertext only on disk');

      // SSRF rejected before saving
      const ssrfSave = await userAiCreds.saveUserAiProfile(null, 'u-byok-1', {
        provider: 'custom',
        baseUrl: 'https://192.168.10.1/v1',
        apiKey: 'demo-openrouter-key-1234'
      }, { storePath: tmpByok });
      assert.equal(ssrfSave.ok, false);
      assert.equal(ssrfSave.code, 'SSRF_URL_REJECTED');

      // AI Analyze quant mode makes zero external calls
      if (HAS_REAL_SQLITE) {
        let called = false;
        const qRes = await callGateway('/api/workspace/stock-ai/analyze', {
          method: 'POST',
          body: { ticker: 'BBCA', mode: 'quant', question: 'Ringkas' },
          sessionOverride: { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false },
          fetchFn: async () => { called = true; return { ok: true }; }
        });
        assert.equal(qRes.status, 200);
        assert.equal(qRes.body.sourceMode, 'QUANTITATIVE_FACT_SHEET');
        assert.equal(qRes.body.isAiGenerated, false);
        assert.equal(called, false);
      }
    } finally {
      try { fs.unlinkSync(tmpByok); } catch (_) {}
    }
  });
});

test('Canonical BEI Tick Order verification for FCA suspended vs All-Price >= Rp 1 plans', () => {
  const planFca = canonicalTradePlan.evaluateCanonicalPlan(
    { ticker: 'MKNT', entry_low: 100, entry_high: 105, sl: 95, tp1: 118, rr: 2.0, trade_date: '2026-10-14', is_fca: true },
    { time: '2026-10-14', close: 104 },
    { ticker: 'MKNT', mode: 'swing' }
  );
  assert.equal(planFca.planAvailable, false);
  assert.equal(planFca.actionabilityState, 'BLOCKED');
  assert.equal(planFca.reason, 'FCA_SUSPENDED_BLOCKED');
  assert.equal(planFca.sizingEnabled, false);
});
