'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const workspace4rb = require('../lib/workspace-4rb-service');
const adminWorkspace = require('../lib/admin-workspace-service');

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

test('CP5 Konsol Admin: 11 sub-tabs, 403 member block, last-admin/budi protection, fail-closed security telemetry, CSRF & audit log', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-cp5-adm-'));
  try {
    const sessAdmin = { userId: 'usr-admin-budi', username: 'budi', role: 'ADMIN', isAdmin: true };
    const sessVip = { userId: 'usr-vip-1', username: 'andi', role: 'VIP', isAdmin: false };
    const sessFree = { userId: 'usr-free-1', username: 'freeuser', role: 'FREE', isAdmin: false };

    // 1. Non-admin users strictly blocked (403 FORBIDDEN_ADMIN_ONLY)
    const rVip = await callGateway('/api/workspace/admin-console/overview', { sessionOverride: sessVip, personalStoreDir: tmpStore });
    assert.equal(rVip.status, 403);
    assert.equal(rVip.body.error, 'FORBIDDEN_ADMIN_ONLY');

    const rFreeAction = await callGateway('/api/workspace/admin-console/action', {
      method: 'POST',
      sessionOverride: sessFree,
      personalStoreDir: tmpStore,
      body: { action: 'toggle_maintenance', enabled: true, message: 'Uji coba' }
    });
    assert.equal(rFreeAction.status, 403);
    assert.equal(rFreeAction.body.error, 'FORBIDDEN_ADMIN_ONLY');

    // 2. Cross-origin POST rejected
    const rCsrf = await callGateway('/api/workspace/admin-console/action', {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'https://evil.example' },
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: { action: 'toggle_maintenance', enabled: true, message: 'Maintenance uji' }
    });
    assert.equal(rCsrf.status, 403);

    // 3. Admin overview returns all 11 subTabs & fail-closed security status when no real file
    const rOv = await callGateway('/api/workspace/admin-console/overview', {
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      customRootDir: tmpStore
    });
    assert.equal(rOv.status, 200);
    assert.equal(rOv.body.subTabs.length, 11);
    assert.equal(rOv.body.securityTelemetry.status, 'UNAVAILABLE', 'Fail closed without real security-state.json');

    // 4. Last-admin / self-block guard prevents blocking 'budi'
    const blockBudi = await callGateway('/api/workspace/admin-console/action', {
      method: 'POST',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: { action: 'toggle_user_status', userId: 'usr-admin-budi', reason: 'Mencoba memblokir akun budi utama' }
    });
    assert.equal(blockBudi.status, 400);
    assert.equal(blockBudi.body.error, 'CANNOT_MODIFY_PROTECTED_ADMIN');

    // 5. Blocked admin DB check fails closed
    const mockBlockedDb = {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle: async () => ({ error: null, data: { id: 'usr-admin-budi', username: 'budi', is_admin: true, is_blocked: true, is_approved: true } })
        };
      }
    };
    const dbBlockedRes = await adminWorkspace.verifyActiveAdmin(sessAdmin, mockBlockedDb);
    assert.equal(dbBlockedRes.ok, false);
    assert.equal(dbBlockedRes.error, 'ADMIN_ACCOUNT_INACTIVE');

    // 6. Quota validation rejects reserve > max, accepts valid update & logs audit entry
    const badQuota = await callGateway('/api/workspace/admin-console/action', {
      method: 'POST',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: { action: 'update_quotas', maxQuota: 4000, reserveFloor: 5000, weekdayBackfill: 1000, weekendBackfill: 2000, reserveFloorWeekend: 0 }
    });
    assert.equal(badQuota.status, 400);
    assert.equal(badQuota.body.error, 'INVALID_QUOTA_CONFIG');

    const goodMaint = await callGateway('/api/workspace/admin-console/action', {
      method: 'POST',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: { action: 'toggle_maintenance', enabled: true, message: 'Pemeliharaan EOD terjadwal.' }
    });
    assert.equal(goodMaint.status, 200);
    assert.equal(goodMaint.body.overview.summary.maintenanceEnabled, true);
    assert.equal(goodMaint.body.overview.data.auditLogs[0].action, 'toggle_maintenance');
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});
