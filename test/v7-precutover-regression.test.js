'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const workspace4rb = require('../lib/workspace-4rb-service');
const adminWorkspace = require('../lib/admin-workspace-service');
const supportWorkspace = require('../lib/support-workspace-service');

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { this.body = s ? JSON.parse(s) : null; }
  };
}

function createSchemaStrictMockDb() {
  const queries = [];
  const APP_USER_COLS = new Set([
    'id', 'username', 'password_hash', 'device_id', 'user_agent',
    'is_blocked', 'created_at', 'last_login_at', 'is_approved', 'updated_at', 'devices', 'email'
  ]);
  const budiId = 'b9e519bf-c4fa-4c1c-9e78-fce4125aa310';
  const pendingId = '11111111-2222-4333-8444-555555555555';

  function buildChain(table) {
    let selectedCols = '*';
    const filters = {};
    const chain = {
      select(cols) {
        selectedCols = String(cols || '*');
        queries.push({ table, select: selectedCols });
        return chain;
      },
      eq(col, val) { filters[col] = val; return chain; },
      not() { return chain; },
      order() { return chain; },
      limit() { return chain; },
      update() {
        return {
          eq: async () => ({ error: null, data: null })
        };
      },
      async maybeSingle() {
        if (table === 'app_users') {
          const cols = selectedCols.split(',').map((s) => s.trim()).filter(Boolean);
          for (const c of cols) {
            if (c !== '*' && !APP_USER_COLS.has(c)) {
              return {
                error: { code: '42703', message: `column app_users.${c} does not exist` },
                data: null
              };
            }
          }
          if (filters.id === budiId || filters.username === 'budi') {
            return {
              error: null,
              data: { id: budiId, username: 'budi', email: 'budi@autocuan.id', is_blocked: false, is_approved: true }
            };
          }
          if (filters.id === pendingId || filters.username === 'pendinguser') {
            return {
              error: null,
              data: { id: pendingId, username: 'pendinguser', email: 'pending@example.com', is_blocked: false, is_approved: false }
            };
          }
          return { error: null, data: null };
        }
        if (table === 'subscription_payment_settings') {
          return {
            error: null,
            data: { bank_name: 'BCA', account_number: '4231080125', account_holder: 'Budi Kuatno', active: true }
          };
        }
        if (table === 'app_settings') {
          return { error: null, data: null };
        }
        if (table === 'telegram_subscription_links') {
          if (filters.user_id === budiId) {
            return { error: null, data: { telegram_private_chat_id: '6396446903', telegram_user_id: '6396446903' } };
          }
          return { error: null, data: null };
        }
        if (table === 'app_user_telegram_verifications') {
          if (filters.user_id === pendingId) {
            return { error: null, data: { telegram_private_chat_id: '99887766', telegram_user_id: '99887766' } };
          }
          return { error: null, data: null };
        }
        return { error: null, data: null };
      },
      then(resolve) {
        if (table === 'app_users') {
          const cols = selectedCols.split(',').map((s) => s.trim()).filter(Boolean);
          for (const c of cols) {
            if (c !== '*' && !APP_USER_COLS.has(c)) {
              return resolve({
                error: { code: '42703', message: `column app_users.${c} does not exist` },
                data: null
              });
            }
          }
          return resolve({
            error: null,
            data: [
              { id: budiId, username: 'budi', email: 'budi@autocuan.id', is_blocked: false, is_approved: true, created_at: '2026-01-01T00:00:00Z' },
              { id: pendingId, username: 'pendinguser', email: 'pending@example.com', is_blocked: false, is_approved: false, created_at: '2026-12-01T00:00:00Z' }
            ]
          });
        }
        if (table === 'subscription_plans' || table === 'subscription_manual_payments' || table === 'subscription_price_schedules') {
          return resolve({ error: null, data: [] });
        }
        return resolve({ error: null, data: [] });
      }
    };
    return chain;
  }

  return {
    queries,
    db: {
      from: (table) => buildChain(table),
      rpc: async () => ({ error: null, data: { payment_reference: 'PAY-TEST-001', plan_code: 'PREMIUM_1_MONTH', amount_due_idr: 99000, status: 'pending' } })
    },
    budiId,
    pendingId
  };
}

test('Pre-cutover DB compatibility: subscription_payment_settings priority + zero app_users.is_admin/telegram_user_id queries', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-precutover-reg-'));
  const prevPepper = process.env.VOUCHER_CODE_PEPPER;
  delete process.env.VOUCHER_CODE_PEPPER;

  try {
    const mock = createSchemaStrictMockDb();
    const sessBudi = { userId: mock.budiId, username: 'budi', role: 'ADMIN', isAdmin: true };

    // 1. Admin active check tolerates pre-migration app_users without role/is_admin columns
    const activeCheck = await adminWorkspace.verifyActiveAdmin(sessBudi, mock.db);
    assert.equal(activeCheck.ok, true);

    // 2. Admin console overview + approve_account never query app_users.is_admin or app_users.telegram_user_id
    const reqOv = { method: 'GET', headers: { host: 'localhost:3000' }, url: '/api/workspace/admin-console/overview' };
    const resOv = mockRes();
    await workspace4rb.handleWorkspaceRequest(reqOv, resOv, '/api/workspace/admin-console/overview', new URLSearchParams(), {
      sessionOverride: sessBudi,
      dbOverride: mock.db,
      supabase: mock.db,
      personalStoreDir: tmpStore,
      customRootDir: tmpStore
    });
    assert.equal(resOv.statusCode, 200);
    const adminRow = resOv.body.data.users.find((u) => u.username === 'budi');
    assert.equal(adminRow.isAdmin, true);

    const reqApp = {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'approve_account', accountId: mock.pendingId },
      url: '/api/workspace/admin-console/action'
    };
    const resApp = mockRes();
    await workspace4rb.handleWorkspaceRequest(reqApp, resApp, '/api/workspace/admin-console/action', new URLSearchParams(), {
      sessionOverride: sessBudi,
      dbOverride: mock.db,
      supabase: mock.db,
      personalStoreDir: tmpStore,
      customRootDir: tmpStore
    });
    assert.equal(resApp.statusCode, 200);

    // 3. Support workspace resolves Telegram chat ID from telegram_subscription_links / verifications without app_users.telegram_user_id
    const resolvedBudiChat = await supportWorkspace.resolveUserTelegramChatId({ userId: mock.budiId }, { db: mock.db });
    assert.equal(resolvedBudiChat, '6396446903');
    const resolvedPendingChat = await supportWorkspace.resolveUserTelegramChatId({ userId: mock.pendingId }, { db: mock.db });
    assert.equal(resolvedPendingChat, '99887766');

    const badAppUserQueries = mock.queries.filter(
      (q) => q.table === 'app_users' && (/\bis_admin\b/.test(q.select) || /\btelegram_user_id\b/.test(q.select))
    );
    assert.deepEqual(badAppUserQueries, [], 'No query may select non-existent app_users.is_admin or app_users.telegram_user_id');

    // 4. Subscription endpoint exposes canonical subscription_payment_settings bankTransfer + voucherAvailable=false without VOUCHER_CODE_PEPPER
    const reqSub = { method: 'GET', headers: { host: 'localhost:3000' }, url: '/api/workspace/subscription' };
    const resSub = mockRes();
    await workspace4rb.handleWorkspaceRequest(reqSub, resSub, '/api/workspace/subscription', new URLSearchParams(), {
      sessionOverride: sessBudi,
      dbOverride: mock.db,
      supabase: mock.db,
      personalStoreDir: tmpStore
    });
    assert.equal(resSub.statusCode, 200);
    assert.equal(resSub.body.paymentTransport, 'supabase_manual_transfer');
    assert.equal(resSub.body.voucherAvailable, false);
    assert.deepEqual(resSub.body.bankTransfer, {
      bank_name: 'BCA',
      account_number: '4231080125',
      account_holder: 'Budi Kuatno'
    });

    // 5. Legacy 11-char production VOUCHER_CODE_PEPPER compatibility + <8 fail-closed check
    const vouchers = require('../lib/vouchers');
    const subCap = require('../lib/subscription-capability');
    process.env.VOUCHER_CODE_PEPPER = '11charpeppe';
    assert.match(vouchers.voucherCodeHash('AC-ABCD23456789'), /^[a-f0-9]{64}$/);
    assert.equal(subCap.hasVoucherAdminConfiguration({ TELEGRAM_VERIFY_BOT_TOKEN: '1234567890:abcdefg', VOUCHER_CODE_PEPPER: '11charpeppe' }), true);
    process.env.VOUCHER_CODE_PEPPER = 'short';
    assert.throws(() => vouchers.voucherCodeHash('AC-ABCD23456789'), /voucher unavailable/);
    assert.equal(subCap.hasVoucherAdminConfiguration({ TELEGRAM_VERIFY_BOT_TOKEN: '1234567890:abcdefg', VOUCHER_CODE_PEPPER: 'short' }), false);

    // 6. Strict fail-closed verifyActiveAdmin checks (DB error, thrown error, missing account, revoked role)
    const errDb = { from: () => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ error: { message: 'timeout' }, data: null }) }) };
    const rErr = await adminWorkspace.verifyActiveAdmin(sessBudi, errDb);
    assert.equal(rErr.ok, false);
    assert.equal(rErr.status, 503);

    const throwDb = { from: () => { throw new Error('conn reset'); } };
    const rThrow = await adminWorkspace.verifyActiveAdmin(sessBudi, throwDb);
    assert.equal(rThrow.ok, false);
    assert.equal(rThrow.status, 503);

    const missingDb = { from: () => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ error: null, data: null }) }) };
    const rMiss = await adminWorkspace.verifyActiveAdmin(sessBudi, missingDb);
    assert.equal(rMiss.ok, false);
    assert.equal(rMiss.error, 'ADMIN_ACCOUNT_MISSING');

    const revokedDb = { from: () => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ error: null, data: { id: mock.budiId, username: 'budi', role: 'member', is_blocked: false, is_approved: true } }) }) };
    const rRev = await adminWorkspace.verifyActiveAdmin(sessBudi, revokedDb);
    assert.equal(rRev.ok, false);
    assert.equal(rRev.error, 'FORBIDDEN_ADMIN_ONLY');
  } finally {
    if (prevPepper !== undefined) process.env.VOUCHER_CODE_PEPPER = prevPepper;
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});
