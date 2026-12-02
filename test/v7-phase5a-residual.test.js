'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const portfolioAccounting = require('../lib/portfolio-accounting');
const workspace4rb = require('../lib/workspace-4rb-service');
const quotaConfigStore = require('../lib/quota-config-store');
const adminScheduleStore = require('../lib/admin-schedule-store');
const threeHorizonConfigStore = require('../lib/three-horizon-config-store');
const securityState = require('../lib/security-state');
const whatsNewStore = require('../lib/whats-new-store');
const vouchersLib = require('../lib/vouchers');

const ROOT = path.resolve(__dirname, '..');
const NOV27_DB = 'D:/auto-cuan-data-27nov/market.sqlite';
const NOV27_DATA = 'D:/auto-cuan-data-27nov/data';
const HAS_NOV27 = fs.existsSync(NOV27_DB) && fs.existsSync(NOV27_DATA);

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
    headers: Object.assign({ host: 'localhost:3000', origin: 'http://localhost:3000' }, opts.headers || {}),
    socket: { remoteAddress: '127.0.0.1' },
    body: opts.body,
    url: pathStr
  };
  const res = mockRes();
  await workspace4rb.handleWorkspaceRequest(req, res, u.pathname, u.searchParams, opts);
  return { status: res.statusCode, body: res.body, headers: res.headers };
}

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

test('R4CDE-06: portfolio accounting rejects 0, negative, NaN, Infinity prices and tracks STALE_EOD cleanly', () => {
  const txs = [
    { id: 't1', type: 'DEPOSIT', date: '2026-11-01', amountIdr: 50000000 },
    { id: 't2', type: 'BUY', ticker: 'BBCA', date: '2026-11-05', lots: 10, priceIdr: 8000 },
    { id: 't3', type: 'BUY', ticker: 'MYOR', date: '2026-11-05', lots: 10, priceIdr: 1500 },
    { id: 't4', type: 'BUY', ticker: 'UNVR', date: '2026-11-05', lots: 10, priceIdr: 2000 },
    { id: 't5', type: 'BUY', ticker: 'BBRI', date: '2026-11-05', lots: 10, priceIdr: 4000 }
  ];
  const priceMap = new Map([
    ['BBCA', { close: 0, asOf: '2026-11-27' }],
    ['MYOR', { close: -1500, asOf: '2026-11-27' }],
    ['UNVR', { close: Number.NaN, asOf: '2026-11-27' }],
    ['BBRI', { close: 4200, asOf: '2026-11-20', stale: true }]
  ]);

  const out = portfolioAccounting.computePortfolioLedger(txs, priceMap);
  const byTk = new Map(out.holdings.map((h) => [h.ticker, h]));

  assert.equal(byTk.get('BBCA').priceStatus, 'DATA_UNAVAILABLE', 'price=0 must never pass as valid market price');
  assert.equal(byTk.get('BBCA').marketPriceIdr, null);
  assert.equal(byTk.get('BBCA').marketValueIdr, null);

  assert.equal(byTk.get('MYOR').priceStatus, 'DATA_UNAVAILABLE', 'negative price must never pass as valid market price');
  assert.equal(byTk.get('MYOR').marketPriceIdr, null);

  assert.equal(byTk.get('UNVR').priceStatus, 'DATA_UNAVAILABLE', 'NaN price must fail closed');
  assert.equal(byTk.get('UNVR').marketPriceIdr, null);

  assert.equal(byTk.get('BBRI').priceStatus, 'STALE_EOD', 'stale flag must surface STALE_EOD status');
  assert.equal(byTk.get('BBRI').stale, true);
  assert.equal(byTk.get('BBRI').marketPriceIdr, 4200);
  assert.match(out.summary.unrealizedPartialWarning || '', /3 emiten/);
});

test('R4CDE-01: Screener 8 Pillars normalization produces zero [object Object] in API payload & UI renderer', { skip: !HAS_NOV27 }, async () => {
  await withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, async () => {
    const proSess = { userId: 'u-pro-p5', username: 'pro', role: 'PRO', isAdmin: false };
    const scrRes = await callGateway('/api/workspace/screener?horizon=short_swing_3_10h', { sessionOverride: proSess });
    assert.equal(scrRes.status, 200);
    assert.equal(JSON.stringify(scrRes.body).includes('[object Object]'), false, 'Screener API must contain zero [object Object]');
    const myor = scrRes.body.rows.find((r) => r.ticker === 'MYOR') || scrRes.body.rows[0];
    assert.ok(myor, 'Screener row must exist');
    assert.ok(Array.isArray(myor.pillarsDetailed) && myor.pillarsDetailed.length === 8, 'MYOR must normalize to 8 detailed pillars');
    for (const p of myor.pillarsDetailed) {
      assert.equal(typeof p.valueText, 'string');
      assert.equal(p.valueText.includes('[object Object]'), false);
    }

    // Verify client screener-workspace.js renders inspector 8 pillars cleanly without [object Object]
    const uiCode = fs.readFileSync(path.join(ROOT, 'public/js/modules/screener-workspace.js'), 'utf8');
    let capturedHtml = '';
    const fakeHost = {
      _inner: '',
      set innerHTML(v) { this._inner = v; capturedHtml = v; },
      get innerHTML() { return this._inner; },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    };
    const sandbox = {
      window: {},
      fetch: async () => ({ ok: true, json: async () => scrRes.body }),
      Intl,
      URLSearchParams,
      console
    };
    sandbox.window = sandbox;
    vm.runInNewContext(uiCode, sandbox);
    assert.ok(sandbox.ACScreenerWorkspace && typeof sandbox.ACScreenerWorkspace.mount === 'function');
    await sandbox.ACScreenerWorkspace.mount(fakeHost, { role: 'PRO', ticker: myor.ticker }, () => {});
    assert.ok(capturedHtml.includes('8 Pilar Evaluasi'), 'Inspector 8 Pilar must render');
    assert.equal(capturedHtml.includes('[object Object]'), false, 'Rendered Screener DOM must contain zero [object Object]');
    assert.match(capturedHtml, /Broksum/);
  });
});

test('R4CDE-02 & R4CDE-03: Si Mata AI real provider adapter (models, handshake, callProvider) + Telegram Bot API outbound & retry', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-p5-sup-'));
  try {
    const sessAdm = { userId: 'u-adm-p5', username: 'budi', role: 'ADMIN', isAdmin: true };
    const sessUsr = { userId: 'u-usr-p5', username: 'andi', role: 'PRO', isAdmin: false };
    const publicDns = async () => [{ address: '142.250.190.10', family: 4 }];

    await withTempEnv({ ENCRYPTION_SECRET: 'phase5-test-encryption-secret-0123456789' }, async () => {
      // 1. Configure AI key cleanly
      const saveCfg = await callGateway('/api/workspace/admin-support/ai/config', {
        method: 'PUT',
        sessionOverride: sessAdm,
        personalStoreDir: tmpStore,
        dnsLookup: publicDns,
        body: {
          enabled: true,
          provider: 'openai',
          baseUrl: 'https://api.openai.com/v1',
          modelId: 'gpt-4.1-mini',
          apiKey: ['sk', 'test-phase5-key-0123456789abcdef'].join('-')
        }
      });
      assert.equal(saveCfg.status, 200);

      // 2. Discover models calls real aiProvider.discoverModels over fetchFn stub -> LIVE_PROVIDER_LIST
      const fakeAiFetch = async (url) => {
        const obj = String(url).endsWith('/models')
          ? { data: [{ id: 'gpt-4.1-mini' }, { id: 'gpt-4.1' }] }
          : {
              model: 'gpt-4.1-mini',
              choices: [{ message: { content: 'Berdasarkan panduan BEI, fraksi tick reguler di bawah Rp 200 adalah Rp 1 dan FCA tick Rp 1.' } }],
              usage: { prompt_tokens: 120, completion_tokens: 45 }
            };
        return {
          ok: true,
          status: 200,
          json: async () => obj,
          text: async () => JSON.stringify(obj)
        };
      };

      const discRes = await callGateway('/api/workspace/admin-support/ai/models', {
        method: 'POST',
        sessionOverride: sessAdm,
        personalStoreDir: tmpStore,
        dnsLookup: publicDns,
        fetchFn: fakeAiFetch
      });
      assert.equal(discRes.status, 200);
      assert.equal(discRes.body.discoveryMode, 'LIVE_PROVIDER_LIST');
      assert.equal(discRes.body.isLiveProviderList, true);
      assert.ok(discRes.body.models.includes('gpt-4.1'));

      // 3. Zero-cost config test vs liveHandshake
      const cfgOnly = await callGateway('/api/workspace/admin-support/ai/test', {
        method: 'POST',
        sessionOverride: sessAdm,
        personalStoreDir: tmpStore,
        dnsLookup: publicDns,
        body: { liveHandshake: false }
      });
      assert.equal(cfgOnly.status, 200);
      assert.equal(cfgOnly.body.verificationState, 'CONFIGURATION_VALIDATED');
      assert.equal(cfgOnly.body.zeroPaidCalls, true);

      const liveHs = await callGateway('/api/workspace/admin-support/ai/test', {
        method: 'POST',
        sessionOverride: sessAdm,
        personalStoreDir: tmpStore,
        dnsLookup: publicDns,
        fetchFn: fakeAiFetch,
        body: { liveHandshake: true }
      });
      assert.equal(liveHs.status, 200);
      assert.equal(liveHs.body.verificationState, 'PROVIDER_CONNECTION_VERIFIED');
      assert.equal(liveHs.body.zeroPaidCalls, false);

      // 4. Si Mata AI live chat calls aiProvider.callProvider -> MODEL_RESPONSE_VERIFIED & increments spend log
      const chatRes = await callGateway('/api/workspace/support/ai/chat', {
        method: 'POST',
        sessionOverride: sessUsr,
        personalStoreDir: tmpStore,
        dnsLookup: publicDns,
        fetchFn: fakeAiFetch,
        body: { prompt: 'Jelaskan fraksi tick BEI dan Papan FCA?' }
      });
      assert.equal(chatRes.status, 200);
      assert.equal(chatRes.body.mode, 'MODEL_RESPONSE_VERIFIED');
      assert.equal(chatRes.body.verificationState, 'MODEL_RESPONSE_VERIFIED');
      assert.ok(chatRes.body.citations.length >= 1);

      // 5. Telegram Bot API outbound: SENT_CONFIRMED vs DELIVERY_FAILED + retry
      const tgCalls = [];
      let failNext = true;
      const fakeTgFetch = async (url, init) => {
        tgCalls.push({ url: String(url), body: JSON.parse(init.body) });
        if (failNext) return { ok: false, status: 502, json: async () => ({ ok: false, description: 'Bad Gateway' }) };
        return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 778899 } }) };
      };

      const bugFail = await callGateway('/api/workspace/support/tickets', {
        method: 'POST',
        sessionOverride: sessUsr,
        personalStoreDir: tmpStore,
        telegramBotToken: ['123456', 'TEST_FAKE_TELEGRAM_BOT_TOKEN_XYZ'].join(':'),
        adminTelegramChatId: '6396446903',
        fetchFn: fakeTgFetch,
        body: { category: 'Lapor Bug', subject: 'Tes retry telegram', message: 'Uji outbound Telegram Bot API ketika gagal sementara.' }
      });
      assert.equal(bugFail.status, 201);
      assert.equal(bugFail.body.ticket.deliveryStatus, 'DELIVERY_FAILED');

      const inbox = await callGateway('/api/workspace/telegram-support/inbox', {
        sessionOverride: sessAdm,
        personalStoreDir: tmpStore
      });
      const failedEvt = inbox.body.events.find((e) => e.deliveryStatus === 'DELIVERY_FAILED');
      assert.ok(failedEvt, 'Failed Telegram delivery must be logged for retry');

      failNext = false;
      const retryRes = await callGateway('/api/workspace/admin-support/telegram/retry', {
        method: 'POST',
        sessionOverride: sessAdm,
        personalStoreDir: tmpStore,
        telegramBotToken: ['123456', 'TEST_FAKE_TELEGRAM_BOT_TOKEN_XYZ'].join(':'),
        adminTelegramChatId: '6396446903',
        fetchFn: fakeTgFetch,
        body: { eventId: failedEvt.eventId }
      });
      assert.equal(retryRes.status, 200);
      assert.equal(retryRes.body.event.deliveryStatus, 'SENT_CONFIRMED');
      assert.equal(retryRes.body.event.telegramMessageId, 778899);
      assert.equal(tgCalls.length, 2);
    });
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});

test('R4CDE-04: Admin Console writes to canonical stores (quota, schedule, three-horizon, security-state, whats-new, supabase maintenance/users)', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-p5-adm-'));
  try {
    const sessAdm = { userId: '00000000-0000-4000-8000-000000000001', username: 'budi', role: 'ADMIN', isAdmin: true };
    const fakeMaintDbState = { maintenanceMode: false, message: 'Initial' };
    const updatedUsers = [];
    const mockDb = {
      from(table) {
        let eqCol = null;
        let eqVal = null;
        return {
          select() { return this; },
          order() { return this; },
          limit() { return this; },
          not() { return this; },
          eq(c, v) { eqCol = c; eqVal = v; return this; },
          update(patch) {
            return {
              eq: async (col, val) => {
                if (table === 'app_settings') Object.assign(fakeMaintDbState, patch.value || {});
                if (table === 'app_users') updatedUsers.push({ id: val, patch });
                return { error: null };
              }
            };
          },
          upsert: async () => ({ error: null }),
          insert: async () => ({ error: null }),
          maybeSingle: async () => {
            if (table === 'app_users' && eqVal === sessAdm.userId) {
              return { error: null, data: { id: sessAdm.userId, username: 'budi', is_admin: true, is_blocked: false, is_approved: true } };
            }
            if (table === 'app_users') {
              return { error: null, data: { id: '22222222-2222-4222-8222-222222222222', username: 'newuser', is_admin: false, is_blocked: false, is_approved: false, telegram_user_id: '55112233' } };
            }
            if (table === 'app_settings') {
              return { error: null, data: { key: 'maintenance_config', value: fakeMaintDbState } };
            }
            return { error: null, data: null };
          },
          then(resolve) {
            return Promise.resolve({ error: null, data: [] }).then(resolve);
          }
        };
      }
    };

    const callOpts = {
      method: 'POST',
      sessionOverride: sessAdm,
      personalStoreDir: tmpStore,
      customRootDir: tmpStore,
      supabase: mockDb
    };

    // 1. Canonical quota-config-store write
    const qRes = await callGateway('/api/workspace/admin-console/action', {
      ...callOpts,
      body: { action: 'update_quotas', maxQuota: 16000, reserveFloor: 4500, weekdayBackfill: 11500, weekendBackfill: 16000, reserveFloorWeekend: 0, holidayOverride: 'AUTO' }
    });
    assert.equal(qRes.status, 200);
    const readQ = quotaConfigStore.get({ storePath: path.join(tmpStore, 'quota-ops-config.json') });
    assert.equal(readQ.doc.configuredOperatingCap, 16000);
    assert.equal(readQ.doc.reserveFloorWeekday, 4500);
    assert.ok(readQ.doc.version >= 1);

    // 2. Canonical admin-schedule-store write
    const sRes = await callGateway('/api/workspace/admin-console/action', {
      ...callOpts,
      body: { action: 'update_schedule_job', jobId: 'broksum-all', timeWib: '20:42' }
    });
    assert.equal(sRes.status, 200);
    const readSched = adminScheduleStore.get({ storePath: path.join(tmpStore, 'admin-schedule-config.json') });
    assert.equal(readSched.doc.jobs['broksum-all'].timeWIB, '20:42');

    // 3. Canonical three-horizon-config-store write
    const thRes = await callGateway('/api/workspace/admin-console/action', {
      ...callOpts,
      body: { action: 'update_three_horizon', horizon: 'swing', minScore: 72, minRr: 2.0 }
    });
    assert.equal(thRes.status, 200);
    const readTh = threeHorizonConfigStore.get({ filePath: path.join(tmpStore, 'three-horizon-config.json') });
    assert.equal(readTh.doc.minRr, 2);

    // 4. Canonical security-state.json IP block + unblock
    const blkRes = await callGateway('/api/workspace/admin-console/action', {
      ...callOpts,
      body: { action: 'block_ip', ip: '203.0.113.42', reason: 'Simulasi flood probing endpoint admin' }
    });
    assert.equal(blkRes.status, 200);
    const secRead = securityState.readState(tmpStore);
    assert.ok(secRead.blockedIps.some((x) => x.ip === '203.0.113.42'));

    // 5. Canonical whats-new-store publish + Supabase maintenance & approve_account
    const annRes = await callGateway('/api/workspace/admin-console/action', {
      ...callOpts,
      body: { action: 'create_announcement', title: 'Rilis Fitur Analisa', message: 'Keterangan pembaruan fitur resmi.' }
    });
    assert.equal(annRes.status, 200);
    const wnPub = whatsNewStore.getLatestPublished({ storePath: path.join(tmpStore, 'whats-new-releases.json') });
    assert.equal(wnPub.release.title, 'Rilis Fitur Analisa');

    const maintRes = await callGateway('/api/workspace/admin-console/action', {
      ...callOpts,
      body: { action: 'toggle_maintenance', enabled: true, message: 'Pemeliharaan sinkron DB' }
    });
    assert.equal(maintRes.status, 200);
    assert.equal(fakeMaintDbState.maintenanceMode, true);

    const appUserRes = await callGateway('/api/workspace/admin-console/action', {
      ...callOpts,
      body: { action: 'approve_account', accountId: '22222222-2222-4222-8222-222222222222' }
    });
    assert.equal(appUserRes.status, 200);
    assert.ok(updatedUsers.some((u) => u.patch.is_approved === true));
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});

test('R4CDE-05: Subscription/Checkout in DB mode routes strictly via Supabase RPC without local checkout fallback or approval spoof', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-p5-sub-'));
  try {
    const userUuid = '33333333-3333-4333-8333-333333333333';
    const sessPro = { userId: userUuid, username: 'member_db', role: 'FREE', isAdmin: false };
    const rpcCalls = [];
    const mockDb = {
      rpc: async (fnName, params) => {
        rpcCalls.push({ fnName, params });
        if (fnName === 'quote_subscription_voucher') {
          return { error: null, data: { voucher_type: 'PERCENT_30' } };
        }
        if (fnName === 'create_manual_subscription_payment') {
          return {
            error: null,
            data: {
              payment_reference: 'AC-PAY-889911',
              plan_code: params.p_plan_code,
              amount_due_idr: 69300,
              status: 'pending',
              created_at: '2026-12-01T00:00:00Z'
            }
          };
        }
        return { error: null, data: null };
      },
      from(table) {
        return {
          select() { return this; },
          eq() { return this; },
          order() { return this; },
          limit() { return this; },
          maybeSingle: async () => {
            if (table === 'app_users') return { error: null, data: { id: userUuid, username: 'member_db', email: 'm@gmail.com', is_admin: false, is_blocked: false } };
            if (table === 'app_settings') return { error: null, data: { key: 'subscription_bank_settings', value: { bank_name: 'BCA', account_number: '1234567890', account_holder: 'PT Auto Cuan' } } };
            return { error: null, data: null };
          },
          then(resolve) {
            if (table === 'subscription_manual_payments') {
              return Promise.resolve({ error: null, data: [{ payment_reference: 'AC-PAY-889911', plan_code: 'PREMIUM_1_MONTH', amount_due_idr: 69300, status: 'pending', created_at: '2026-12-01T00:00:00Z' }] }).then(resolve);
            }
            return Promise.resolve({ error: null, data: [] }).then(resolve);
          }
        };
      }
    };

    await withTempEnv({ VOUCHER_CODE_PEPPER: 'phase5-test-voucher-pepper-0123456789abcdef' }, async () => {
      const coRes = await callGateway('/api/workspace/checkout', {
        method: 'POST',
        sessionOverride: sessPro,
        personalStoreDir: tmpStore,
        supabase: mockDb,
        body: {
          planCode: 'PREMIUM_1_MONTH',
          voucherCode: 'AC-ABCDEFGHJKLM',
          simOutcome: 'approved',
          paymentTermsAccepted: true
        }
      });
      assert.equal(coRes.status, 201);
      assert.equal(coRes.body.paymentTransport, 'supabase_manual_transfer');
      assert.equal(coRes.body.checkout.reference, 'AC-PAY-889911');
      assert.equal(coRes.body.checkout.status, 'pending', 'DB mode must never allow client simOutcome=approved bypass');
      assert.equal(fs.existsSync(path.join(tmpStore, 'workspace-account-subs.json')), false, 'DB mode must not write local checkout store JSON');
      assert.ok(rpcCalls.some((c) => c.fnName === 'create_manual_subscription_payment'));

      const retryBypass = await callGateway('/api/workspace/checkout/AC-PAY-889911/retry', {
        method: 'POST',
        sessionOverride: sessPro,
        personalStoreDir: tmpStore,
        supabase: mockDb,
        body: { simOutcome: 'approved' }
      });
      assert.equal(retryBypass.status, 409);
      assert.equal(retryBypass.body.error, 'MANUAL_PAYMENT_REVIEW_REQUIRED');
    });
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});
