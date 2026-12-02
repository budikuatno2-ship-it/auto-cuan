'use strict';

/**
 * Per-User Custom Screener Saved Presets Manager (4R-B).
 * Strictly enforces user_id scoping (server signed session uid only).
 * Supports Supabase `user_screener_presets` when DB + schema exist, and
 * falls back honestly to an isolated local JSON store with explicit
 * `storage_scope` reporting so local files are never misrepresented as cloud sync.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const LOCAL_STORE_PATH = path.resolve(__dirname, '..', 'data', 'custom-screener-presets.json');
const MAX_PRESETS_PER_USER = 50;

function readLocalStore(storePath = LOCAL_STORE_PATH) {
  try {
    if (!fs.existsSync(storePath)) return { byUser: {} };
    const doc = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    return doc && typeof doc.byUser === 'object' ? doc : { byUser: {} };
  } catch (_) {
    return { byUser: {} };
  }
}

function writeLocalStore(doc, storePath = LOCAL_STORE_PATH) {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  const tmp = storePath + '.' + process.pid + '.' + crypto.randomUUID() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, storePath);
}

function getSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !String(url).startsWith('http')) return null;
  try {
    const { createClient } = require('@supabase/supabase-js');
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  } catch (_) {
    return null;
  }
}

function sanitizePresetName(name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  if (!clean) return null;
  return clean.slice(0, 80);
}

function normalizePresetRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: String(raw.id || ''),
    userId: String(raw.userId || raw.user_id || ''),
    name: String(raw.name || ''),
    sortField: String(raw.sortField || raw.sort_field || 'value_traded'),
    sortDir: String(raw.sortDir || raw.sort_dir || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc',
    rules: raw.rules || raw.rules_json || { logic: 'AND', rules: [] },
    updatedAt: raw.updatedAt || raw.updated_at || new Date().toISOString()
  };
}

function ensureUserStarterPresets(userId, existingList) {
  if (Array.isArray(existingList) && existingList.length > 0) return existingList;
  const starterId = 'starter-' + crypto.createHash('sha256').update(String(userId) + ':liquid-movers').digest('hex').slice(0, 12);
  return [{
    id: starterId,
    userId: String(userId),
    name: 'Likuid Aktif BEI (>= Rp 20 M)',
    sortField: 'value_traded',
    sortDir: 'desc',
    rules: {
      logic: 'AND',
      rules: [
        { field: 'value_traded', op: 'gte', value: 20000000000 },
        { field: 'price', op: 'gte', value: 50 }
      ]
    },
    updatedAt: new Date().toISOString(),
    isStarter: true
  }];
}

function isProductionEnv() {
  return String(process.env.NODE_ENV || '').trim().toLowerCase() === 'production' ||
    String(process.env.VERCEL_ENV || '').trim().toLowerCase() === 'production';
}

function canUseLocalSandboxStore(opts = {}) {
  if (isProductionEnv()) return false;
  if (opts.allowLocalSandbox === false) return false;
  return Boolean(opts.storePath || process.env.ALLOW_LOCAL_SANDBOX_STORE === '1' || process.env.NODE_ENV !== 'production');
}

async function listPresets(userId, opts = {}) {
  const db = opts.db !== undefined ? opts.db : getSupabaseClient();
  const storePath = opts.storePath || LOCAL_STORE_PATH;
  const uid = String(userId || '');
  if (!uid) return { ok: false, status: 401, error: 'UNAUTHENTICATED' };

  if (db && typeof db.from === 'function') {
    const res = await db
      .from('user_screener_presets')
      .select('id, user_id, name, sort_field, sort_dir, rules_json, updated_at')
      .eq('user_id', uid)
      .order('updated_at', { ascending: false })
      .limit(MAX_PRESETS_PER_USER);
    if (res.error || !Array.isArray(res.data)) {
      return {
        ok: false,
        status: 503,
        error: 'PRESETS_DB_UNAVAILABLE'
      };
    }
    return {
      ok: true,
      storage_scope: 'supabase_user_table',
      presets: res.data.map(normalizePresetRecord)
    };
  }

  if (!canUseLocalSandboxStore(opts)) {
    return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
  }

  const store = readLocalStore(storePath);
  const userBucket = store.byUser[uid];
  let list;
  if (!userBucket) {
    list = ensureUserStarterPresets(uid, []);
    store.byUser[uid] = { initialized: true, deletedStarter: false, items: list };
    writeLocalStore(store, storePath);
  } else {
    list = Array.isArray(userBucket.items) ? userBucket.items : [];
  }
  return {
    ok: true,
    storage_scope: 'local_sandbox_file',
    presets: list.map(normalizePresetRecord)
  };
}

async function createPreset(userId, body, manualScreenerEngine, opts = {}) {
  const db = opts.db !== undefined ? opts.db : getSupabaseClient();
  const storePath = opts.storePath || LOCAL_STORE_PATH;
  const uid = String(userId || '');
  if (!uid) return { ok: false, status: 401, error: 'UNAUTHENTICATED' };

  const name = sanitizePresetName(body && body.name);
  if (!name) return { ok: false, status: 400, error: 'Nama preset wajib diisi (maks 80 karakter).' };

  const rulesInput = (body && body.rules) || { logic: 'AND', rules: [] };
  const valGroup = manualScreenerEngine.validateGroup(rulesInput, 0);
  if (!valGroup.ok) {
    return { ok: false, status: 400, error: 'Aturan filter preset tidak valid: ' + (valGroup.errors || []).join(', ') };
  }
  const sortField = manualScreenerEngine.FIELDS[body && body.sortField] ? body.sortField : 'value_traded';
  const sortDir = String((body && body.sortDir) || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';
  const now = new Date().toISOString();

  if (db && typeof db.from === 'function') {
    const ins = await db.from('user_screener_presets').insert({
      user_id: uid,
      name,
      sort_field: sortField,
      sort_dir: sortDir,
      rules_json: valGroup.group,
      created_at: now,
      updated_at: now
    }).select('id, user_id, name, sort_field, sort_dir, rules_json, updated_at').single();
    if (ins.error || !ins.data) {
      return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
    }
    return {
      ok: true,
      status: 201,
      storage_scope: 'supabase_user_table',
      preset: normalizePresetRecord(ins.data)
    };
  }

  if (!canUseLocalSandboxStore(opts)) {
    return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
  }

  const store = readLocalStore(storePath);
  if (!store.byUser[uid]) store.byUser[uid] = { initialized: true, items: ensureUserStarterPresets(uid, []) };
  const items = store.byUser[uid].items || [];
  if (items.length >= MAX_PRESETS_PER_USER) {
    return { ok: false, status: 400, error: 'Batas maksimum 50 preset per pengguna tercapai.' };
  }
  const preset = {
    id: 'preset-' + crypto.randomUUID(),
    userId: uid,
    name,
    sortField,
    sortDir,
    rules: valGroup.group,
    updatedAt: now
  };
  items.unshift(preset);
  store.byUser[uid].items = items;
  writeLocalStore(store, storePath);
  return {
    ok: true,
    status: 201,
    storage_scope: 'local_sandbox_file',
    preset: normalizePresetRecord(preset)
  };
}

async function updatePreset(userId, presetId, body, manualScreenerEngine, opts = {}) {
  const db = opts.db !== undefined ? opts.db : getSupabaseClient();
  const storePath = opts.storePath || LOCAL_STORE_PATH;
  const uid = String(userId || '');
  const pid = String(presetId || '').trim();
  if (!uid) return { ok: false, status: 401, error: 'UNAUTHENTICATED' };
  if (!pid) return { ok: false, status: 400, error: 'ID preset tidak valid.' };

  const patch = { updated_at: new Date().toISOString() };
  if (body && body.name !== undefined) {
    const cleanName = sanitizePresetName(body.name);
    if (!cleanName) return { ok: false, status: 400, error: 'Nama preset tidak boleh kosong.' };
    patch.name = cleanName;
  }
  if (body && body.rules !== undefined) {
    const valGroup = manualScreenerEngine.validateGroup(body.rules, 0);
    if (!valGroup.ok) return { ok: false, status: 400, error: 'Aturan filter preset tidak valid.' };
    patch.rules_json = valGroup.group;
  }
  if (body && body.sortField !== undefined && manualScreenerEngine.FIELDS[body.sortField]) {
    patch.sort_field = body.sortField;
  }
  if (body && body.sortDir !== undefined) {
    patch.sort_dir = String(body.sortDir).toLowerCase() === 'asc' ? 'asc' : 'desc';
  }

  if (db && typeof db.from === 'function') {
    const check = await db.from('user_screener_presets').select('id, user_id').eq('id', pid).maybeSingle();
    if (check.error) return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
    if (!check.data) return { ok: false, status: 404, error: 'Preset tidak ditemukan.' };
    if (String(check.data.user_id) !== uid) {
      return { ok: false, status: 403, error: 'FORBIDDEN_CROSS_USER_PRESET' };
    }
    const upd = await db.from('user_screener_presets')
      .update(patch)
      .eq('id', pid)
      .eq('user_id', uid)
      .select('id, user_id, name, sort_field, sort_dir, rules_json, updated_at')
      .single();
    if (upd.error || !upd.data) return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
    return { ok: true, status: 200, storage_scope: 'supabase_user_table', preset: normalizePresetRecord(upd.data) };
  }

  if (!canUseLocalSandboxStore(opts)) {
    return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
  }

  const store = readLocalStore(storePath);
  for (const [ownerId, bucket] of Object.entries(store.byUser || {})) {
    const items = (bucket && bucket.items) || [];
    const idx = items.findIndex((p) => String(p.id) === pid);
    if (idx >= 0) {
      if (String(ownerId) !== uid) {
        return { ok: false, status: 403, error: 'FORBIDDEN_CROSS_USER_PRESET' };
      }
      const cur = items[idx];
      const next = Object.assign({}, cur, {
        name: patch.name !== undefined ? patch.name : cur.name,
        sortField: patch.sort_field !== undefined ? patch.sort_field : cur.sortField,
        sortDir: patch.sort_dir !== undefined ? patch.sort_dir : cur.sortDir,
        rules: patch.rules_json !== undefined ? patch.rules_json : cur.rules,
        updatedAt: patch.updated_at
      });
      items[idx] = next;
      writeLocalStore(store, storePath);
      return { ok: true, status: 200, storage_scope: 'local_sandbox_file', preset: normalizePresetRecord(next) };
    }
  }
  return { ok: false, status: 404, error: 'Preset tidak ditemukan.' };
}

async function deletePreset(userId, presetId, opts = {}) {
  const db = opts.db !== undefined ? opts.db : getSupabaseClient();
  const storePath = opts.storePath || LOCAL_STORE_PATH;
  const uid = String(userId || '');
  const pid = String(presetId || '').trim();
  if (!uid) return { ok: false, status: 401, error: 'UNAUTHENTICATED' };
  if (!pid) return { ok: false, status: 400, error: 'ID preset tidak valid.' };

  if (db && typeof db.from === 'function') {
    const check = await db.from('user_screener_presets').select('id, user_id').eq('id', pid).maybeSingle();
    if (check.error) return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
    if (!check.data) return { ok: false, status: 404, error: 'Preset tidak ditemukan.' };
    if (String(check.data.user_id) !== uid) {
      return { ok: false, status: 403, error: 'FORBIDDEN_CROSS_USER_PRESET' };
    }
    const del = await db.from('user_screener_presets').delete().eq('id', pid).eq('user_id', uid);
    if (del.error) return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
    return { ok: true, status: 200, storage_scope: 'supabase_user_table' };
  }

  if (!canUseLocalSandboxStore(opts)) {
    return { ok: false, status: 503, error: 'PRESETS_DB_UNAVAILABLE' };
  }

  const store = readLocalStore(storePath);
  for (const [ownerId, bucket] of Object.entries(store.byUser || {})) {
    const items = (bucket && bucket.items) || [];
    const idx = items.findIndex((p) => String(p.id) === pid);
    if (idx >= 0) {
      if (String(ownerId) !== uid) {
        return { ok: false, status: 403, error: 'FORBIDDEN_CROSS_USER_PRESET' };
      }
      items.splice(idx, 1);
      bucket.deletedStarter = true;
      writeLocalStore(store, storePath);
      return { ok: true, status: 200, storage_scope: 'local_sandbox_file' };
    }
  }
  return { ok: false, status: 404, error: 'Preset tidak ditemukan.' };
}

module.exports = {
  listPresets,
  createPreset,
  updatePreset,
  deletePreset,
  sanitizePresetName
};
