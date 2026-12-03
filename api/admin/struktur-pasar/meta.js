'use strict';

/**
 * api/admin/struktur-pasar/meta.js
 * Returns active KSEI / Struktur Pasar dataset metadata for Admin Console.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const adminSession = require('../../../lib/admin-session');
const kseiStore = require('../../../lib/ksei-ownership-store');

function json(res, code, body) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(code).json(body);
  }
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  return res.end(JSON.stringify(body));
}

module.exports = async function handler(req, res) {
  try { res.setHeader('Cache-Control', 'private, no-store'); } catch (_) {}

  const auth = adminSession.requireAdminSession(req);
  if (!auth.ok) {
    return json(res, auth.status || 403, { success: false, error: auth.error || 'Akses admin ditolak.' });
  }
  if (typeof adminSession.requireActiveAdminLegacy === 'function') {
    const active = await adminSession.requireActiveAdminLegacy(req);
    if (!active.ok) {
      return json(res, active.status || 403, { success: false, error: active.error || 'Akses admin ditolak.' });
    }
  }
  if (req.method !== 'GET') {
    return json(res, 405, { success: false, error: 'Method not allowed' });
  }

  const storeRoot = process.env.AUTO_CUAN_OWNERSHIP_ROOT || (process.env.AUTO_CUAN_DATA_DIR ? path.dirname(process.env.AUTO_CUAN_DATA_DIR) : ROOT);
  const meta = kseiStore.getActiveOwnershipMeta(storeRoot);
  const kseiBackups = kseiStore.listOwnershipBackups(storeRoot);
  const beiOverrides = kseiStore.getBeiOverridesMeta(storeRoot);

  return json(res, 200, {
    success: true,
    meta: Object.assign({}, meta, { backups_count: kseiBackups.length, backups: kseiBackups }),
    beiOverrides
  });
};
