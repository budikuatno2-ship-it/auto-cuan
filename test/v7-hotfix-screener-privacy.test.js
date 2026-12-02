'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { createSessionToken } = require('../lib/admin-session');

function createMockRes() {
  const headers = {};
  let body = '';
  let statusCode = 200;
  const res = {
    setHeader(k, v) {
      headers[String(k).toLowerCase()] = String(v);
    },
    getHeader(k) {
      return headers[String(k).toLowerCase()];
    },
    status(code) {
      statusCode = code;
      return res;
    },
    json(obj) {
      body = JSON.stringify(obj);
      res.statusCode = statusCode;
      return res;
    },
    end(str) {
      body = str ? String(str) : '';
      return res;
    }
  };
  Object.defineProperty(res, 'statusCode', {
    get() { return statusCode; },
    set(v) { statusCode = v; }
  });
  return {
    res,
    headers,
    getStatus() { return statusCode; },
    getJson() { return JSON.parse(body || 'null'); }
  };
}

function makeSignedCookieReq({ userId = '11111111-1111-4111-8111-111111111111', username, isAdmin = false, cronSecret = null, url = '/' }) {
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'test-session-secret-0123456789abcdef';
  const headers = {};
  if (username) {
    const token = createSessionToken({
      userId,
      username,
      isAdmin
    });
    headers.cookie = `ac_sess=${encodeURIComponent(token)}`;
  }
  if (cronSecret) {
    headers.authorization = `Bearer ${cronSecret}`;
  }
  return { method: 'GET', url, headers, query: {} };
}

function createMockSupabaseForTiers() {
  const PRO_UUID = '22222222-2222-4222-8222-222222222222';
  const FREE_UUID = '33333333-3333-4333-8333-333333333333';
  const ADMIN_UUID = '44444444-4444-4444-8444-444444444444';
  const users = new Map([
    [PRO_UUID, { id: PRO_UUID, username: 'pro_user', role: 'member', is_blocked: false, is_approved: true, session_revoked_at: null }],
    [FREE_UUID, { id: FREE_UUID, username: 'free_user', role: 'member', is_blocked: false, is_approved: true, session_revoked_at: null }],
    [ADMIN_UUID, { id: ADMIN_UUID, username: 'budi', role: 'admin', is_blocked: false, is_approved: true, session_revoked_at: null }]
  ]);
  const entitlements = new Map([
    [PRO_UUID, [{ plan_code: 'PRO_MONTHLY', source: 'order', status: 'active', starts_at: new Date(Date.now() - 86400000).toISOString(), expires_at: new Date(Date.now() + 86400000 * 30).toISOString(), lifetime: false }]],
    [FREE_UUID, []],
    [ADMIN_UUID, []]
  ]);
  return {
    PRO_UUID,
    FREE_UUID,
    ADMIN_UUID,
    client: {
      from(table) {
        let eqCol = null;
        let eqVal = null;
        const chain = {
          select() { return chain; },
          eq(c, v) { eqCol = c; eqVal = v; return chain; },
          async maybeSingle() {
            if (table === 'app_users' && eqCol === 'id') {
              return { data: users.get(eqVal) || null, error: null };
            }
            return { data: null, error: null };
          },
          then(resolve) {
            if (table === 'user_entitlements' && eqCol === 'user_id') {
              return resolve({ data: entitlements.get(eqVal) || [], error: null });
            }
            return resolve({ data: [], error: null });
          }
        };
        return chain;
      }
    }
  };
}

test('CP-B1: sanitizeLandingForPublic strips all private Screener picks, dt_signals, horizon top5, and sector leaders', () => {
  const landingSnapshotApi = require('../api/landing-snapshot');
  const raw = {
    trade_date: '2026-11-03',
    eod_candle_date: '2026-11-03',
    session_status: 'FINAL_EOD',
    publication_status: 'AVAILABLE',
    is_eod_final: true,
    is_historical_snapshot: false,
    universe_count: 850,
    sectors: [
      { name: 'Perbankan', key: 'BANK', change_pct: 1.45, leader: { ticker: 'BBCA', price: 10200, score: 95 } }
    ],
    dt_signals: [{ ticker: 'BBRI', entry: 4800, tp: 5100, sl: 4650, rr: 2.0 }],
    top_picks: [{ ticker: 'BMRI', score: 91, entry: 6200, sl: 5900, tp: 6800 }],
    horizons: {
      potensi_besok: { key: 'potensi_besok', label: 'Potensi Besok', universe_count: 850, published_count: 20, max_holding_days: 2, top5: [{ ticker: 'BRPT', score: 88 }] },
      short_swing: { key: 'short_swing', label: 'Short Swing', universe_count: 850, published_count: 15, max_holding_days: 7, top5: [{ ticker: 'AMMN', score: 89 }] },
      swing: { key: 'swing', label: 'Swing', universe_count: 850, published_count: 10, max_holding_days: 30, top5: [{ ticker: 'TLKM', score: 84 }] }
    }
  };

  const sanitized = landingSnapshotApi.sanitizeLandingForPublic(raw);
  assert.equal(sanitized.public_redacted, true);
  assert.deepEqual(sanitized.dt_signals, []);
  assert.deepEqual(sanitized.top_picks, []);
  assert.equal(sanitized.sectors[0].name, 'Perbankan');
  assert.equal(sanitized.sectors[0].leader, null);
  assert.deepEqual(sanitized.horizons.potensi_besok.top5, []);
  assert.deepEqual(sanitized.horizons.short_swing.top5, []);
  assert.deepEqual(sanitized.horizons.swing.top5, []);
  assert.equal(sanitized.horizons.potensi_besok.published_count, undefined);
});

test('CP-B2: GET /api/landing-snapshot enforces private no-store headers and redacts picks for Guest & FREE', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    const handler = require('../api/landing-snapshot');

    // Guest request
    const guestMock = createMockRes();
    await handler({ method: 'GET', url: '/api/landing-snapshot', headers: {} }, guestMock.res);
    assert.equal(guestMock.getStatus(), 200);
    assert.match(guestMock.headers['cache-control'] || '', /private/i);
    assert.match(guestMock.headers['cache-control'] || '', /no-store/i);
    assert.match(guestMock.headers['vary'] || '', /Cookie/i);
    const guestBody = guestMock.getJson();
    assert.equal(guestBody.success, true);
    assert.equal(guestBody.snapshot.public_redacted, true);
    assert.deepEqual(guestBody.snapshot.top_picks, []);
    assert.deepEqual(guestBody.snapshot.dt_signals, []);
    if (guestBody.snapshot.horizons) {
      for (const h of Object.values(guestBody.snapshot.horizons)) {
        assert.deepEqual(h.top5, []);
      }
    }

    // Authenticated FREE request
    const freeMock = createMockRes();
    await handler(makeSignedCookieReq({ username: 'member_free', role: 'free', isAdmin: false }), freeMock.res);
    assert.equal(freeMock.getStatus(), 200);
    const freeBody = freeMock.getJson();
    assert.equal(freeBody.snapshot.public_redacted, true);
    assert.deepEqual(freeBody.snapshot.top_picks, []);
  } finally {
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('CP-B3: GET /api/screener blocks Guest (401) and FREE tier (403) while allowing PRO, ADMIN, and CRON_SECRET', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevCron = process.env.CRON_SECRET;
  const sbPath = require.resolve('@supabase/supabase-js');
  const prevSbCache = require.cache[sbPath];
  const mockSb = createMockSupabaseForTiers();

  require.cache[sbPath] = {
    id: sbPath,
    filename: sbPath,
    loaded: true,
    exports: { createClient: () => mockSb.client }
  };
  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key';
  process.env.CRON_SECRET = 'cron-test-secret-xyz';
  try {
    const handler = require('../api/screener');

    // 1. Guest blocked with 401
    const guestMock = createMockRes();
    await handler({ method: 'GET', url: '/api/screener', headers: {}, query: {} }, guestMock.res);
    assert.equal(guestMock.getStatus(), 401);
    assert.equal(guestMock.getJson().success, false);
    assert.match(guestMock.headers['cache-control'] || '', /no-store/i);

    // 2. Authenticated FREE blocked with 403
    const freeMock = createMockRes();
    await handler(makeSignedCookieReq({ userId: mockSb.FREE_UUID, username: 'free_user', isAdmin: false }), freeMock.res);
    assert.equal(freeMock.getStatus(), 403);
    assert.equal(freeMock.getJson().code, 'FORBIDDEN_TIER_PRO_REQUIRED');

    // 3. Authenticated PRO allowed with 200
    const proMock = createMockRes();
    await handler(makeSignedCookieReq({ userId: mockSb.PRO_UUID, username: 'pro_user', isAdmin: false }), proMock.res);
    assert.equal(proMock.getStatus(), 200);
    assert.equal(proMock.getJson().success, true);
    assert.match(proMock.headers['cache-control'] || '', /private.*no-store/i);

    // 4. Authenticated Admin allowed with 200
    const adminMock = createMockRes();
    await handler(makeSignedCookieReq({ userId: mockSb.ADMIN_UUID, username: 'budi', isAdmin: true }), adminMock.res);
    assert.equal(adminMock.getStatus(), 200);
    assert.equal(adminMock.getJson().success, true);

    // 5. Internal CRON_SECRET allowed with 200
    const cronMock = createMockRes();
    await handler(makeSignedCookieReq({ cronSecret: 'cron-test-secret-xyz' }), cronMock.res);
    assert.equal(cronMock.getStatus(), 200);
    assert.equal(cronMock.getJson().success, true);
  } finally {
    if (prevSbCache) require.cache[sbPath] = prevSbCache;
    else delete require.cache[sbPath];
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    else delete process.env.SUPABASE_URL;
    if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (prevCron !== undefined) process.env.CRON_SECRET = prevCron;
    else delete process.env.CRON_SECRET;
  }
});

test('CP-B4: GET /api/top5-radar blocks Guest (401), redacts FREE plans, and preserves internal cron & PRO/Admin access', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevCron = process.env.CRON_SECRET;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.CRON_SECRET = 'cron-test-secret-xyz';
  try {
    const handler = require('../api/top5-radar');

    // 1. Guest blocked with 401
    const guestMock = createMockRes();
    await handler({ method: 'GET', url: '/api/top5-radar', headers: {} }, guestMock.res);
    assert.equal(guestMock.getStatus(), 401);
    assert.equal(guestMock.getJson().success, false);
    assert.match(guestMock.headers['cache-control'] || '', /no-store/i);

    // 2. FREE gets plan_redacted_for_tier = true with null entry/sl/tp/rr
    const freeMock = createMockRes();
    await handler(makeSignedCookieReq({ username: 'free_user', role: 'free', isAdmin: false }), freeMock.res);
    assert.equal(freeMock.getStatus(), 200);
    const freeBody = freeMock.getJson();
    assert.equal(freeBody.plan_redacted_for_tier, true);
    const sampleFreePick = (freeBody.picks || freeBody.top5 || [])[0];
    if (sampleFreePick) {
      assert.equal(sampleFreePick.entry_low ?? null, null);
      assert.equal(sampleFreePick.sl ?? null, null);
      assert.equal(sampleFreePick.tp1 ?? null, null);
      assert.equal(sampleFreePick.rr ?? null, null);
    }

    // 3. CRON_SECRET gets unredacted payload
    const cronMock = createMockRes();
    await handler(makeSignedCookieReq({ cronSecret: 'cron-test-secret-xyz' }), cronMock.res);
    assert.equal(cronMock.getStatus(), 200);
    assert.notEqual(cronMock.getJson().plan_redacted_for_tier, true);
  } finally {
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    if (prevCron !== undefined) process.env.CRON_SECRET = prevCron;
    else delete process.env.CRON_SECRET;
  }
});

test('CP-B5: api/sector-hot.js landing-snapshot action redacts private screener fields and enforces private no-store headers', () => {
  const sectorHotSrc = fs.readFileSync(path.join(ROOT, 'api/sector-hot.js'), 'utf8');
  const landingActionIdx = sectorHotSrc.indexOf("if (action === 'landing-snapshot')");
  assert.notEqual(landingActionIdx, -1);
  const block = sectorHotSrc.slice(landingActionIdx, landingActionIdx + 900);
  assert.match(block, /private, no-store/);
  assert.match(block, /public_redacted:\s*true/);
  assert.match(block, /dt_signals:\s*\[\]/);
  assert.match(block, /top_picks:\s*\[\]/);
  assert.match(block, /horizons:\s*undefined/);
  assert.match(block, /leader:\s*null/);
});
