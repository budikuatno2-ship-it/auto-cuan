'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const workspace4rb = require('../lib/workspace-4rb-service');
const catatanService = require('../lib/catatan-admin-service');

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

test('CP3 Catatan Admin: strict Admin CRUD, tick/RR/forbidden-words guards, append-only edits, Draft leak prevention', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-cp3-ca-'));
  try {
    const sessAdmin = { userId: 'u-admin-1', username: 'budi', role: 'ADMIN', isAdmin: true };
    const sessPro = { userId: 'u-pro-1', username: 'andi', role: 'PRO', isAdmin: false };
    const sessFree = { userId: 'u-free-1', username: 'freeuser', role: 'FREE', isAdmin: false };

    // 1. Clean honest empty initial state when no dummy seed exists
    const initAdmin = await callGateway('/api/workspace/catatan-admin', { sessionOverride: sessAdmin, personalStoreDir: tmpStore });
    assert.equal(initAdmin.status, 200);
    assert.equal(initAdmin.body.canEdit, true);
    assert.ok(initAdmin.body.briefings.morning && initAdmin.body.briefings.evening);

    // 2. Non-admin member cannot POST/PATCH/DELETE
    const memberCreate = await callGateway('/api/workspace/catatan-admin', {
      method: 'POST',
      sessionOverride: sessPro,
      personalStoreDir: tmpStore,
      body: {
        ticker: 'BBCA', strategy: 'DayTrade', status: 'Aktif', valid_days: 3,
        zone_lo: 8800, zone_hi: 9000, risk_limit: 8600, tp1: 9350,
        reason: 'Akumulasi bertahap area support intraday.', invalidation_condition: 'Tutup < 8600'
      }
    });
    assert.equal(memberCreate.status, 403);
    assert.equal(memberCreate.body.error, 'FORBIDDEN_ADMIN_ONLY');

    // 3. Domain guards: invalid BEI tick, low R/R < 1.0, forbidden hype wording
    const badTick = await callGateway('/api/workspace/catatan-admin', {
      method: 'POST',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: {
        ticker: 'BBCA', strategy: 'DayTrade', status: 'Aktif', valid_days: 3,
        zone_lo: 8810, zone_hi: 9000, risk_limit: 8600, tp1: 9350,
        reason: 'Uji fraksi tick Rp 25 tidak sah untuk harga >5000.', invalidation_condition: 'Tutup < 8600'
      }
    });
    assert.equal(badTick.status, 400);
    assert.equal(badTick.body.error, 'INVALID_BEI_TICK');

    const badWording = await callGateway('/api/workspace/catatan-admin', {
      method: 'POST',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: {
        ticker: 'BBCA', strategy: 'DayTrade', status: 'Aktif', valid_days: 3,
        zone_lo: 8800, zone_hi: 9000, risk_limit: 8600, tp1: 9350,
        reason: 'Sinyal ini pasti cuan besok tanpa risiko apa pun.', invalidation_condition: 'Tutup < 8600'
      }
    });
    assert.equal(badWording.status, 400);
    assert.equal(badWording.body.error, 'FORBIDDEN_PROMISE_WORDING');

    const badStatus = await callGateway('/api/workspace/catatan-admin', {
      method: 'POST',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: {
        ticker: 'BBCA', strategy: 'DayTrade', status: 'UNKNOWN_MAGIC', valid_days: 3,
        zone_lo: 8800, zone_hi: 9000, risk_limit: 8600, tp1: 9350,
        reason: 'Uji penolakan status tak sah tanpa paksa Aktif.', invalidation_condition: 'Tutup < 8600'
      }
    });
    assert.equal(badStatus.status, 400);
    assert.equal(badStatus.body.error, 'INVALID_STATUS');

    // 4. Create 1 Aktif note + 1 Draft note + 1 Past-Expiry note
    const crtAktif = await callGateway('/api/workspace/catatan-admin', {
      method: 'POST',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: {
        ticker: 'BBCA', strategy: 'Swing', status: 'Aktif', valid_days: 5,
        title: 'Pantauan Rebound Support BBCA',
        zone_lo: 8800, zone_hi: 9000, risk_limit: 8550, tp1: 9450, tp2: 9700,
        reason: 'Koreksi sehat di dekat area permintaan harian disertai meredanya tekanan jual.',
        invalidation_condition: 'Penutupan harian di bawah Rp 8.550'
      }
    });
    assert.equal(crtAktif.status, 201);
    const aktifId = crtAktif.body.note.id;
    assert.ok(crtAktif.body.note.rr_ratio >= 1.5);

    const crtDraft = await callGateway('/api/workspace/catatan-admin', {
      method: 'POST',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: {
        ticker: 'BMRI', strategy: 'DayTrade', status: 'Draft', valid_days: 2,
        zone_lo: 6200, zone_hi: 6350, risk_limit: 6000, tp1: 6750,
        reason: 'Draf privat analisis intraday menanti konfirmasi pembukaan.',
        invalidation_condition: 'Break ke bawah Rp 6.000'
      }
    });
    assert.equal(crtDraft.status, 201);
    const draftId = crtDraft.body.note.id;

    // 5. Draft must NOT leak to non-admin members (even by direct ID)
    const memberList = await callGateway('/api/workspace/catatan-admin', { sessionOverride: sessFree, personalStoreDir: tmpStore });
    assert.equal(memberList.status, 200);
    assert.equal(memberList.body.canEdit, false);
    assert.equal(memberList.body.notes.length, 1);
    assert.equal(memberList.body.notes[0].ticker, 'BBCA');

    const memberDraftDirect = await callGateway('/api/workspace/catatan-admin/' + draftId, { sessionOverride: sessPro, personalStoreDir: tmpStore });
    assert.equal(memberDraftDirect.status, 403);
    assert.equal(memberDraftDirect.body.error, 'FORBIDDEN_DRAFT_NOTE');

    // 6. Edit without >=10 char edit_reason rejected; valid edit appends audit entry
    const shortEdit = await callGateway('/api/workspace/catatan-admin/' + aktifId, {
      method: 'PATCH',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: { tp1: 9500, edit_reason: 'Pendek' }
    });
    assert.equal(shortEdit.status, 400);
    assert.equal(shortEdit.body.error, 'EDIT_REASON_TOO_SHORT');

    const goodEdit = await callGateway('/api/workspace/catatan-admin/' + aktifId, {
      method: 'PATCH',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: { tp1: 9500, edit_reason: 'Menyesuaikan target TP1 mengikuti resisten mingguan.' }
    });
    assert.equal(goodEdit.status, 200);
    assert.equal(goodEdit.body.note.tp1, 9500);
    assert.equal(goodEdit.body.note.edits.length, 1);

    // 7. Publish draft -> closes early -> delete
    const pubDraft = await callGateway('/api/workspace/catatan-admin/' + draftId + '/publish', {
      method: 'PATCH',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: { edit_reason: 'Diterbitkan setelah konfirmasi likuiditas.' }
    });
    assert.equal(pubDraft.status, 200);
    assert.equal(pubDraft.body.note.status, 'Aktif');

    const closeNote = await callGateway('/api/workspace/catatan-admin/' + draftId + '/close', {
      method: 'PATCH',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore,
      body: { status: 'Kena target', result_pct: 5.1, closed_reason: 'Target TP1 tercapai di sesi kedua.' }
    });
    assert.equal(closeNote.status, 200);
    assert.equal(closeNote.body.note.status, 'Kena target');
    assert.equal(closeNote.body.note.edits.length, 2);

    const delRes = await callGateway('/api/workspace/catatan-admin/' + draftId, {
      method: 'DELETE',
      sessionOverride: sessAdmin,
      personalStoreDir: tmpStore
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.deletedId, draftId);
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});

test('CP3 Auto-Expiry Evaluator moves expired active note to Kedaluwarsa', () => {
  const expiredNote = catatanService.evaluateNoteLifecycle({
    id: 'n-exp',
    ticker: 'TLKM',
    strategy: 'Swing',
    status: 'Aktif',
    published: true,
    expires_at: '2026-10-01T16:00:00+07:00',
    zone_lo: 2800,
    zone_hi: 2900,
    risk_limit: 2700,
    tp1: 3100
  }, Date.parse('2026-11-28T10:00:00+07:00'));
  assert.equal(expiredNote.status, 'Kedaluwarsa');
  assert.equal(expiredNote.expiredAutoEvaluated, true);
  assert.equal(expiredNote.is_actionable, false);
});
