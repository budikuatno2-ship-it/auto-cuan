'use strict';

/**
 * api/admin/struktur-pasar/upload.js
 * Admin-only, same-origin CSRF-checked endpoint to upload updated KSEI
 * Struktur Pasar JSON releases (up to 15 MB), create backup, and invalidate
 * live Struktur Pasar & Insider Network caches.
 */

const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const adminSession = require('../../../lib/admin-session');
const kseiStore = require('../../../lib/ksei-ownership-store');

function triggerPostUploadRefresh() {
  try {
    const strukturPasar = require('../../struktur-pasar');
    if (typeof strukturPasar.invalidateCache === 'function') strukturPasar.invalidateCache();
  } catch (_) {}
  try {
    const caches = require('../../../lib/in-memory-ttl-cache');
    if (caches.hotMarketStructureCache) caches.hotMarketStructureCache.clear();
    if (caches.hotSectorCache) caches.hotSectorCache.clear();
  } catch (_) {}
  if (process.env.NODE_ENV === 'test' || process.env.AUTO_CUAN_SKIP_BG_REFRESH === '1' || process.platform === 'win32') return false;
  try {
    const cmd = 'node tools/regenerate-local-snapshots.js && node tools/prewarm-daily-cache.js';
    const child = spawn('sh', ['-c', cmd], {
      cwd: ROOT,
      detached: true,
      stdio: 'ignore',
      env: process.env
    });
    if (child && typeof child.on === 'function') {
      child.on('error', () => {});
    }
    if (child && typeof child.unref === 'function') child.unref();
    return true;
  } catch (_) {
    return false;
  }
}

function json(res, code, body) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(code).json(body);
  }
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  return res.end(JSON.stringify(body));
}

const storeQueues = new Map();
function withStoreLock(storeRoot, fn) {
  const key = String(storeRoot || 'default');
  const prev = storeQueues.get(key) || Promise.resolve();
  const next = prev.then(() => fn(), () => fn());
  storeQueues.set(key, next.catch(() => {}));
  return next;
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
  if (!adminSession.isSameOrigin(req)) {
    return json(res, 403, { success: false, error: 'Permintaan lintas origin ditolak.' });
  }
  if (req.method !== 'POST') {
    return json(res, 405, { success: false, error: 'Method not allowed' });
  }

  const body = req.body;
  if (!body || (typeof body === 'string' && !body.trim())) {
    return json(res, 400, { success: false, error: 'Payload JSON tidak boleh kosong.' });
  }

  try {
    const storeRoot = process.env.AUTO_CUAN_OWNERSHIP_ROOT || (process.env.AUTO_CUAN_DATA_DIR ? path.dirname(process.env.AUTO_CUAN_DATA_DIR) : ROOT);
    const isObj = body && typeof body === 'object' && !Array.isArray(body);
    const action = isObj && body.action ? String(body.action).trim().toLowerCase() : 'apply';
    const sourceType = isObj && body.sourceType ? String(body.sourceType).trim().toLowerCase() : 'ksei_json';
    const rawPayload = (isObj && body.payload !== undefined) ? body.payload : body;
    const filename = (isObj && body.filename) ? String(body.filename) : (sourceType === 'bei_free_float' ? 'bei_free_float_upload.json' : 'ksei_upload.json');
    const asOf = (isObj && (body.as_of || body.asOf)) ? String(body.as_of || body.asOf).trim() : null;
    const source = (isObj && body.source) ? String(body.source).trim() : null;
    const uploadedBy = (auth.session && auth.session.un) || 'admin';

    if (sourceType === 'bei_free_float') {
      if (action === 'preview') {
        const preview = kseiStore.previewBeiFreeFloatOverride(rawPayload, { asOf, source }, storeRoot);
        return json(res, 200, { success: true, preview });
      }
      if (action === 'rollback') {
        const result = await withStoreLock(storeRoot, () => kseiStore.rollbackBeiFreeFloatOverride(body.backupFilename, { uploadedBy }, storeRoot));
        return json(res, 200, { success: true, message: `Rollback Override BEI berhasil (${result.restored_count} emiten).`, meta: result });
      }
      const meta = await withStoreLock(storeRoot, () => kseiStore.saveBeiFreeFloatOverride(rawPayload, { filename, asOf, source, uploadedBy }, storeRoot));
      const snapshotRefreshTriggered = triggerPostUploadRefresh();
      return json(res, 200, {
        success: true,
        message: `Lampiran Free Float BEI berhasil diperbarui (${meta.applied_count} emiten diperbarui, total ${meta.total_override_count}).`,
        snapshot_refresh_triggered: snapshotRefreshTriggered,
        meta
      });
    }

    if (action === 'preview') {
      const preview = kseiStore.previewOwnershipUpload(rawPayload, { asOf, source }, storeRoot);
      return json(res, 200, { success: true, preview });
    }
    if (action === 'rollback') {
      const meta = await withStoreLock(storeRoot, () => kseiStore.rollbackOwnershipUpload(body.backupFilename, { asOf, uploadedBy }, storeRoot));
      const snapshotRefreshTriggered = triggerPostUploadRefresh();
      return json(res, 200, {
        success: true,
        message: `Rollback data KSEI berhasil (${meta.ticker_count} emiten dipulihkan).`,
        snapshot_refresh_triggered: snapshotRefreshTriggered,
        meta
      });
    }

    const meta = await withStoreLock(storeRoot, () => kseiStore.saveUploadedOwnership(rawPayload, {
      filename,
      asOf,
      source,
      uploadedBy
    }, storeRoot));
    const snapshotRefreshTriggered = triggerPostUploadRefresh();

    return json(res, 200, {
      success: true,
      message: 'Data Struktur Pasar KSEI berhasil diperbarui (' + meta.ticker_count + ' emiten).',
      snapshot_refresh_triggered: snapshotRefreshTriggered,
      meta
    });
  } catch (err) {
    return json(res, 400, {
      success: false,
      error: (err && err.message) ? err.message : 'Gagal memproses file JSON KSEI.'
    });
  }
};
