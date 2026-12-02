'use strict';

/**
 * Comprehensive Authentication Recovery & E2E Compatibility Verification Suite
 * Exercises real handler modules against synthetic fixtures modeling all historical
 * V6.5, legacy 64-hex, V7 initial (f8104912), Telegram registration, Password Reset,
 * 3/3 Device Approval cross-process sync, and non-logged-in Public Support 2-way flows.
 */

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const passwordCredential = require(path.join(ROOT, 'lib', 'password-credential'));
const supportService = require(path.join(ROOT, 'lib', 'support-workspace-service'));
const adminDeviceApproval = require(path.join(ROOT, 'lib', 'admin-device-approval'));
const authRecovery = require(path.join(ROOT, 'lib', 'auth-recovery'));

const PEPPER = '_autocuan_salt_2024';

function sha256(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

function makeMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: null,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
    end(val) { if (val !== undefined) this.body = val; return this; }
  };
}

function makeFakeSupabase(state) {
  function filterRows(table, filters) {
    const rows = state[table] || [];
    return rows.filter((row) => filters.every((f) => {
      if (f.type === 'eq') return String(row[f.col] ?? '').toLowerCase() === String(f.val ?? '').toLowerCase();
      if (f.type === 'neq') return row[f.col] !== f.val;
      if (f.type === 'not_null') return row[f.col] != null;
      return true;
    }));
  }

  function makeQuery(table) {
    const filters = [];
    let op = 'select';
    let payload = null;
    let limitN = null;
    const q = {
      select() { return q; },
      eq(col, val) { filters.push({ type: 'eq', col, val }); return q; },
      neq(col, val) { filters.push({ type: 'neq', col, val }); return q; },
      not(col, opName, val) { if (opName === 'is' && val === null) filters.push({ type: 'not_null', col }); return q; },
      limit(n) { limitN = n; return q; },
      update(obj) { op = 'update'; payload = obj; return q; },
      insert(obj) {
        const arr = Array.isArray(obj) ? obj : [obj];
        state[table] = state[table] || [];
        for (const item of arr) {
          const cloned = Object.assign({ created_at: new Date().toISOString() }, item);
          state[table].push(cloned);
        }
        return Promise.resolve({ data: arr, error: null });
      },
      async maybeSingle() {
        if (op === 'update') {
          const matches = filterRows(table, filters);
          for (const m of matches) Object.assign(m, payload);
          return { data: matches[0] || null, error: null };
        }
        const matches = filterRows(table, filters);
        return { data: matches[0] || null, error: null };
      },
      then(resolve, reject) {
        (async () => {
          if (op === 'update') {
            const matches = filterRows(table, filters);
            for (const m of matches) Object.assign(m, payload);
            return { data: matches, error: null };
          }
          let matches = filterRows(table, filters);
          if (limitN != null) matches = matches.slice(0, limitN);
          return { data: matches, error: null };
        })().then(resolve, reject);
      }
    };
    return q;
  }

  return {
    from(table) { return makeQuery(table); },
    async rpc(name, args) {
      if (name === 'create_auth_password_reset_request') {
        const user = (state.app_users || []).find((u) => u.username === args.p_username);
        const tg = user && (state.app_user_telegram_verifications || []).find((v) => v.user_id === user.id);
        if (!user || !tg || !tg.telegram_private_chat_id) {
          return { data: [{ result_code: 'not_found' }], error: null };
        }
        const reqRow = {
          id: crypto.randomUUID(),
          user_id: user.id,
          username: user.username,
          request_ref: args.p_request_ref,
          state: 'pending',
          expires_at: args.p_expires_at,
          reset_token_hash: null,
          reset_expires_at: null,
          telegram_message_id: null,
          telegram_chat_id: null
        };
        state.auth_recovery_requests.push(reqRow);
        return {
          data: [{
            result_code: 'ok',
            request_id: reqRow.id,
            user_id: user.id,
            username: user.username,
            telegram_user_id: tg.telegram_user_id,
            telegram_private_chat_id: tg.telegram_private_chat_id,
            expires_at: reqRow.expires_at
          }],
          error: null
        };
      }
      if (name === 'claim_auth_recovery_webhook_update') {
        if (state.claimedUpdates.has(args.p_update_id)) return { data: [{ claimed: false }], error: null };
        state.claimedUpdates.add(args.p_update_id);
        return { data: [{ claimed: true }], error: null };
      }
      if (name === 'complete_auth_recovery_webhook_update') {
        return { data: [{ ok: true }], error: null };
      }
      if (name === 'approve_auth_password_reset_request_v2') {
        const row = state.auth_recovery_requests.find((r) => r.request_ref === args.p_request_ref && r.state === 'pending');
        if (!row) return { data: [{ result_code: 'not_found' }], error: null };
        row.state = 'approved';
        row.reset_token_hash = args.p_reset_token_hash;
        row.reset_expires_at = args.p_reset_expires_at;
        row.telegram_chat_id = args.p_message_chat_id;
        row.telegram_message_id = args.p_message_id;
        return { data: [{ result_code: 'ok', username: row.username }], error: null };
      }
      if (name === 'consume_auth_password_reset_v2') {
        const row = state.auth_recovery_requests.find((r) => r.reset_token_hash === args.p_reset_token_hash);
        if (!row || row.state !== 'approved' || Date.parse(row.reset_expires_at) < Date.now()) {
          return { data: [{ result_code: 'invalid_or_expired' }], error: null };
        }
        row.state = 'consumed';
        const user = state.app_users.find((u) => u.id === row.user_id);
        if (user) {
          user.password_hash = args.p_new_password_hash;
          user.devices = [];
          user.device_id = 'retired_' + crypto.randomUUID();
        }
        return {
          data: [{
            result_code: 'ok',
            request_id: row.id,
            username: row.username,
            reset_message_chat_id: row.telegram_chat_id,
            reset_message_id: row.telegram_message_id
          }],
          error: null
        };
      }
      return { data: [], error: null };
    }
  };
}

async function runTests() {
  const results = [];
  function record(id, category, fn) {
    return Promise.resolve()
      .then(fn)
      .then(() => {
        results.push({ id, category, status: 'PASS' });
      })
      .catch((err) => {
        results.push({ id, category, status: 'FAIL', detail: err.message });
        throw err;
      });
  }

  process.env.SUPABASE_URL = 'https://synthetic.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-service-key-not-real';
  process.env.SESSION_SECRET = 'synthetic-session-secret-0123456789abcdef0123456789abcdef';
  process.env.TELEGRAM_VERIFY_CODE_SECRET = 'synthetic-verify-code-secret-0123456789abcdef';
  process.env.TELEGRAM_VERIFY_BOT_TOKEN = '123456789:synthetic_verify_bot_token_placeholder';
  process.env.NODE_ENV = 'test';

  const pwBudi = 'SintetikBudi!2026';
  const pwLegacy = 'LegacyAgus!2026';
  const pwPre960 = 'Pre960User!2026';
  const pwMember = 'MemberGmail!2026';
  const pwNewReset = 'ResetBaru!2026';

  const dbState = {
    claimedUpdates: new Set(),
    app_users: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        username: 'budi',
        email: 'admin.sintetik@gmail.com',
        role: 'admin',
        is_approved: true,
        is_blocked: false,
        password_hash: passwordCredential.protectClientHash(sha256(pwBudi + PEPPER)),
        devices: ['dev-1', 'dev-2', 'dev-3'],
        device_id: 'dev-1',
        created_at: '2026-06-07T10:34:18Z'
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        username: 'candra prawira',
        email: null,
        role: 'member',
        is_approved: true,
        is_blocked: false,
        password_hash: sha256(pwLegacy + PEPPER), // historical 64-hex unsalted scrypt
        devices: [],
        device_id: 'dev-legacy',
        created_at: '2026-07-20T08:31:24Z'
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        username: 'pre960user',
        email: 'pre960.sintetik@gmail.com',
        role: 'member',
        is_approved: true,
        is_blocked: false,
        // Registered on V7 initial f8104912 (raw SHA-256 wrapped in k1 without pepper)
        password_hash: passwordCredential.protectClientHash(sha256(pwPre960)),
        devices: [],
        device_id: 'dev-pre960',
        created_at: '2026-12-02T07:30:00Z'
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        username: 'pendinguser',
        email: 'pending.sintetik@gmail.com',
        role: 'member',
        is_approved: false,
        is_blocked: false,
        password_hash: passwordCredential.protectClientHash(sha256(pwMember + PEPPER)),
        devices: [],
        device_id: 'dev-pend',
        created_at: '2026-11-02T04:00:20Z'
      },
      {
        id: '55555555-5555-4555-8555-555555555555',
        username: 'blockeduser',
        email: 'blocked.sintetik@gmail.com',
        role: 'member',
        is_approved: true,
        is_blocked: true,
        password_hash: passwordCredential.protectClientHash(sha256(pwMember + PEPPER)),
        devices: [],
        device_id: 'dev-blk',
        created_at: '2026-11-02T04:00:20Z'
      }
    ],
    app_user_telegram_verifications: [
      {
        user_id: '11111111-1111-4111-8111-111111111111',
        telegram_user_id: 900001,
        telegram_private_chat_id: 900001
      },
      {
        user_id: '33333333-3333-4333-8333-333333333333',
        telegram_user_id: 900003,
        telegram_private_chat_id: 900003
      }
    ],
    admin_device_approvals: [],
    auth_recovery_requests: []
  };

  const fakeDb = makeFakeSupabase(dbState);
  const supabasePath = require.resolve('@supabase/supabase-js');
  const origSupabase = require(supabasePath);
  require.cache[supabasePath].exports = Object.assign({}, origSupabase, {
    createClient() { return fakeDb; }
  });
  // Reload handlers with mocked supabase
  delete require.cache[require.resolve(path.join(ROOT, 'api', 'login-user'))];
  delete require.cache[require.resolve(path.join(ROOT, 'lib', 'reset-password-legacy-handler'))];
  delete require.cache[require.resolve(path.join(ROOT, 'api', 'reset-password'))];
  const loginHandler = require(path.join(ROOT, 'api', 'login-user'));
  const resetHandler = require(path.join(ROOT, 'api', 'reset-password'));

  function postReq(body, ip = '10.0.0.10') {
    return {
      method: 'POST',
      headers: {
        host: 'autocuan.web.id',
        origin: 'https://autocuan.web.id',
        'x-forwarded-for': ip
      },
      socket: { remoteAddress: ip },
      body,
      query: {}
    };
  }

  await record('COMPAT-01-V65-K1-ADMIN-USERNAME', 'Credential Compat', async () => {
    const res = makeMockRes();
    await loginHandler(postReq({
      username: 'budi',
      passwordHash: sha256(pwBudi + PEPPER),
      deviceId: 'dev-1',
      userAgent: 'Chrome Windows'
    }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.isAdmin, true);
    assert.ok(String(res.headers['set-cookie'] || '').includes('ac_sess='));
  });

  await record('COMPAT-02-V65-K1-ADMIN-GMAIL', 'Credential Compat', async () => {
    const res = makeMockRes();
    await loginHandler(postReq({
      username: 'admin.sintetik@gmail.com',
      passwordHash: sha256(pwBudi + PEPPER),
      deviceId: 'dev-2',
      userAgent: 'Chrome Windows'
    }, '10.0.0.11'), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.isAdmin, true);
  });

  await record('COMPAT-03-LEGACY-64HEX-SPACE-AND-CAS-UPGRADE', 'Credential Compat', async () => {
    const row = dbState.app_users.find((u) => u.username === 'candra prawira');
    assert.equal(passwordCredential.isProtectedCredential(row.password_hash), false);
    const res = makeMockRes();
    await loginHandler(postReq({
      username: 'candra prawira',
      passwordHash: sha256(pwLegacy + PEPPER),
      deviceId: 'dev-legacy',
      userAgent: 'Mobile'
    }, '10.0.0.12'), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(passwordCredential.isProtectedCredential(row.password_hash), true);
  });

  await record('COMPAT-04-PRE960-UNPEPPERED-UPGRADE', 'Credential Compat', async () => {
    const res = makeMockRes();
    await loginHandler(postReq({
      username: 'pre960.sintetik@gmail.com',
      passwordHash: sha256(pwPre960 + PEPPER),
      fallbackPasswordHash: sha256(pwPre960),
      deviceId: 'dev-pre960',
      userAgent: 'Chrome'
    }, '10.0.0.13'), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    const row = dbState.app_users.find((u) => u.username === 'pre960user');
    assert.equal(passwordCredential.verifyStoredCredential(row.password_hash, sha256(pwPre960 + PEPPER)).ok, true);
  });

  await record('AUTH-05-WRONG-PASSWORD-REJECTED', 'Login', async () => {
    const res = makeMockRes();
    await loginHandler(postReq({
      username: 'budi',
      passwordHash: sha256('WrongPass!123' + PEPPER),
      deviceId: 'dev-1',
      userAgent: 'Chrome'
    }, '10.0.0.14'), res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
  });

  await record('AUTH-06-GMAIL-MEMBER-REQUIRES-GMAIL', 'Login', async () => {
    const res = makeMockRes();
    await loginHandler(postReq({
      username: 'pendinguser',
      passwordHash: sha256(pwMember + PEPPER),
      deviceId: 'dev-pend',
      userAgent: 'Chrome'
    }, '10.0.0.15'), res);
    assert.equal(res.statusCode, 400);
  });

  await record('AUTH-07-PENDING-USER-GATE', 'Login', async () => {
    const res = makeMockRes();
    await loginHandler(postReq({
      username: 'pending.sintetik@gmail.com',
      passwordHash: sha256(pwMember + PEPPER),
      deviceId: 'dev-pend',
      userAgent: 'Chrome'
    }, '10.0.0.16'), res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.approval_status, 'pending');
    assert.match(res.body.approval_code, /^AC-[A-F0-9]{6}$/);
  });

  await record('AUTH-08-BLOCKED-USER-GATE', 'Login', async () => {
    const res = makeMockRes();
    await loginHandler(postReq({
      username: 'blocked.sintetik@gmail.com',
      passwordHash: sha256(pwMember + PEPPER),
      deviceId: 'dev-blk',
      userAgent: 'Chrome'
    }, '10.0.0.17'), res);
    assert.equal(res.statusCode, 403);
    assert.ok(String(res.body.error || '').toLowerCase().includes('diblokir'));
  });

  await record('DEV-09-ADMIN-3OF3-CROSS-PROCESS-APPROVAL', 'Device Approval', async () => {
    const sentMessages = [];
    const fakeBot = {
      async sendMessage(chatId, text, opts) { sentMessages.push({ chatId, text, opts }); return { message_id: 777 }; },
      async answerCallbackQuery() { return true; },
      async editMessageText() { return true; }
    };
    const created = await adminDeviceApproval.createDeviceApprovalRequest(
      { supabase: fakeDb, bot: fakeBot },
      { userId: '11111111-1111-4111-8111-111111111111', username: 'budi', deviceId: 'dev-4-new', userAgent: 'Chrome Linux' }
    );
    assert.ok(created.token);
    assert.equal(dbState.admin_device_approvals.length, 1);

    // Simulate separate PM2 verify-bot process (clear in-memory cache first!)
    adminDeviceApproval.clearMemoryStoreForTesting();
    const approveCb = {
      id: 'cq-1',
      data: 'dev_appr_' + created.token,
      from: { id: 900001 },
      message: { message_id: 777, chat: { id: 900001 } }
    };
    const outcome = await adminDeviceApproval.handleDeviceApprovalCallback(approveCb, { supabase: fakeDb, bot: fakeBot });
    assert.equal(outcome, 'device_approval_approved');

    // Simulate separate PM2 web process polling (clear memory again!)
    adminDeviceApproval.clearMemoryStoreForTesting();
    const pollRes = makeMockRes();
    const status = await adminDeviceApproval.checkDeviceApprovalStatus(created.token, pollRes, { supabase: fakeDb });
    assert.equal(status.status, 'approved');
    assert.ok(String(pollRes.headers['set-cookie'] || '').includes('ac_sess='));
    const budiRow = dbState.app_users.find((u) => u.username === 'budi');
    assert.equal(budiRow.devices.length, 3);
    assert.equal(budiRow.devices.includes('dev-4-new'), true);
    assert.equal(budiRow.devices.includes('dev-1'), false);
  });

  await record('RESET-10-GMAIL-REQUEST-TELEGRAM-APPROVE-CONSUME', 'Reset Password', async () => {
    const sentTelegram = [];
    const origFetch = global.fetch;
    global.fetch = async (url, init) => {
      if (String(url).includes('api.telegram.org/bot')) {
        const body = JSON.parse(init.body || '{}');
        sentTelegram.push({ url, body });
        return { ok: true, json: async () => ({ ok: true, result: { message_id: 901 } }) };
      }
      return origFetch(url, init);
    };
    try {
      const reqRes = makeMockRes();
      await resetHandler(postReq({ action: 'request-password-reset', username: 'pre960.sintetik@gmail.com' }, '10.0.0.20'), reqRes);
      assert.equal(reqRes.statusCode, 200);
      assert.equal(reqRes.body.success, true);
      assert.equal(sentTelegram.length, 1);

      const cbData = sentTelegram[0].body.reply_markup.inline_keyboard[0][0].callback_data;
      let capturedUrl = '';
      const fakeBot = {
        async answerCallbackQuery() { return true; },
        async editMessageText(_c, _m, text) {
          const m = text.match(/https:\/\/[^\s]+/);
          if (m) capturedUrl = m[0];
          return true;
        },
        async sendMessage(_c, text) {
          const m = text.match(/https:\/\/[^\s]+/);
          if (m) capturedUrl = m[0];
          return { message_id: 902 };
        }
      };
      const whRes = await authRecovery.handleRecoveryUpdate({
        update_id: 999001,
        callback_query: {
          id: 'cq-rec-1',
          data: cbData,
          from: { id: 900003 },
          message: { message_id: 901, chat: { id: 900003 } }
        }
      }, { db: fakeDb, bot: fakeBot, baseUrl: 'https://autocuan.web.id' });
      assert.equal(whRes.outcome, 'reset_approved');
      assert.ok(capturedUrl.includes('https://autocuan.web.id/?reset_token='));
      const tok = new URL(capturedUrl).searchParams.get('reset_token');

      const compRes = makeMockRes();
      await resetHandler(postReq({
        action: 'complete-password-reset',
        resetToken: tok,
        newPasswordHash: sha256(pwNewReset + PEPPER)
      }, '10.0.0.20'), compRes);
      assert.equal(compRes.statusCode, 200);
      assert.equal(compRes.body.success, true);

      // Single-use replay must fail
      const replayRes = makeMockRes();
      await resetHandler(postReq({
        action: 'complete-password-reset',
        resetToken: tok,
        newPasswordHash: sha256('Another!2026' + PEPPER)
      }, '10.0.0.20'), replayRes);
      assert.equal(replayRes.statusCode, 400);

      // Old password rejected, new password accepted
      const oldLoginRes = makeMockRes();
      await loginHandler(postReq({
        username: 'pre960.sintetik@gmail.com',
        passwordHash: sha256(pwPre960 + PEPPER),
        fallbackPasswordHash: sha256(pwPre960),
        deviceId: 'dev-after-reset',
        userAgent: 'Chrome'
      }, '10.0.0.21'), oldLoginRes);
      assert.equal(oldLoginRes.statusCode, 400);

      const newLoginRes = makeMockRes();
      await loginHandler(postReq({
        username: 'pre960.sintetik@gmail.com',
        passwordHash: sha256(pwNewReset + PEPPER),
        deviceId: 'dev-after-reset',
        userAgent: 'Chrome'
      }, '10.0.0.22'), newLoginRes);
      assert.equal(newLoginRes.statusCode, 200);
      assert.equal(newLoginRes.body.success, true);
    } finally {
      global.fetch = origFetch;
    }
  });

  await record('SUP-11-PUBLIC-SUPPORT-TWO-WAY-NO-LOGIN', 'Public Support', async () => {
    const tmpDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ac-pub-sup-'));
    try {
      const jsonCache = new Map();
      const deps = {
        sendJson(res, status, obj) { res.statusCode = status; res.body = obj; },
        readJsonBody: async (req) => req.body,
        opts: { dataDir: tmpDir },
        getLocalPersonalDir: () => tmpDir,
        readJsonStore(fp, fallback) { return jsonCache.has(fp) ? JSON.parse(jsonCache.get(fp)) : fallback; },
        writeJsonStore(fp, doc) { jsonCache.set(fp, JSON.stringify(doc)); }
      };
      const rCreate = makeMockRes();
      await supportService.handlePreAuthSupportRoutes(
        postReq({ email: 'tamu.bantuan@gmail.com', topic: 'Kendala Masuk Akun', message: 'Saya tidak bisa masuk walau sandi benar.', antiSpamAnswer: 9 }),
        rCreate,
        '/api/workspace/public-support/inquiry',
        deps
      );
      assert.equal(rCreate.statusCode, 201);
      const refId = rCreate.body.reference_id;
      assert.match(refId, /^PUB-[A-F0-9]{6}$/);

      // Admin replies
      const rAdmin = makeMockRes();
      await supportService.handleSupportWorkspaceRequest(
        postReq({ status: 'Diproses', replyBody: 'Silakan gunakan Reset Sandi via Telegram bot resmi.' }),
        rAdmin,
        '/api/workspace/admin-support/public-inquiries/' + refId + '/reply',
        new URLSearchParams(),
        { userId: '11111111-1111-4111-8111-111111111111', username: 'budi', role: 'ADMIN', isAdmin: true },
        deps
      );
      assert.equal(rAdmin.statusCode, 200);

      // Guest checks status WITHOUT login (wrong email denied, matching email sees Admin reply)
      const rWrongEmail = makeMockRes();
      await supportService.handlePreAuthSupportRoutes(
        postReq({ referenceId: refId, email: 'oranglain@gmail.com' }),
        rWrongEmail,
        '/api/workspace/public-support/status',
        deps
      );
      assert.equal(rWrongEmail.statusCode, 404);

      const rGuestLookup = makeMockRes();
      await supportService.handlePreAuthSupportRoutes(
        postReq({ referenceId: refId, email: 'tamu.bantuan@gmail.com' }),
        rGuestLookup,
        '/api/workspace/public-support/status',
        deps
      );
      assert.equal(rGuestLookup.statusCode, 200);
      assert.equal(rGuestLookup.body.inquiry.replies.length, 1);
      assert.ok(rGuestLookup.body.inquiry.replies[0].body.includes('Reset Sandi'));

      // Guest follow-up reply without login
      const rFollow = makeMockRes();
      await supportService.handlePreAuthSupportRoutes(
        postReq({ referenceId: refId, email: 'tamu.bantuan@gmail.com', message: 'Terima kasih Admin, sudah berhasil.' }),
        rFollow,
        '/api/workspace/public-support/reply',
        deps
      );
      assert.equal(rFollow.statusCode, 200);
      assert.equal(rFollow.body.inquiry.replies.length, 2);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await record('ROUTE-12-RESET-TOKEN-REDIRECT-SERVER', 'Recovery Routing', async () => {
    const port = 3499;
    const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'local-dev-server.js')], {
      env: Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'production' }),
      stdio: 'ignore'
    });
    try {
      await new Promise((r) => setTimeout(r, 900));
      const resp = await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:${port}/?reset_token=AbcDef1234567890_AbcDef1234567890`, (res) => {
          res.resume();
          resolve({ status: res.statusCode, location: res.headers.location, cc: res.headers['cache-control'] });
        }).on('error', reject);
      });
      assert.equal(resp.status, 302);
      assert.equal(resp.location, '/reset-password?reset_token=AbcDef1234567890_AbcDef1234567890');
    } finally {
      child.kill();
    }
  });

  console.log(JSON.stringify({ total: results.length, passed: results.filter((r) => r.status === 'PASS').length, results }, null, 2));
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
