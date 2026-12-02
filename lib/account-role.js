'use strict';

// Canonical role & bootstrap resolution for app_users (backwards-compatible with
// pre-migration schemas that do not yet carry app_users.role).

const VALID_ROLES = Object.freeze(['member', 'admin']);

function isTruthyFlag(val) {
  return val === true || val === 1 || val === '1' || val === 'true';
}

function getBootstrapAdminUsernames() {
  const raw = process.env.BOOTSTRAP_ADMIN_USERNAMES;
  const list = (raw != null && String(raw).trim() !== '')
    ? String(raw).split(',')
    : ['budi'];
  return new Set(
    list.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
  );
}

function hasExplicitRoleColumn(account) {
  if (!account || typeof account !== 'object') return false;
  if (!Object.prototype.hasOwnProperty.call(account, 'role')) return false;
  const raw = String(account.role || '').trim().toLowerCase();
  return raw === 'admin' || raw === 'member';
}

function resolveAccountRole(account) {
  if (!account || typeof account !== 'object') return 'member';
  if (hasExplicitRoleColumn(account)) {
    return String(account.role).trim().toLowerCase();
  }
  const username = String(account.username || '').trim().toLowerCase();
  if (username && getBootstrapAdminUsernames().has(username)) {
    return 'admin';
  }
  return 'member';
}

function isAdminAccount(account) {
  if (!account || typeof account !== 'object') return false;
  if (isTruthyFlag(account.is_blocked)) return false;
  if (Object.prototype.hasOwnProperty.call(account, 'is_approved') && account.is_approved === false) {
    return false;
  }
  return resolveAccountRole(account) === 'admin';
}

function isMissingColumnError(err) {
  if (!err) return false;
  const code = String(err.code || '').trim();
  const msg = String(err.message || err.details || err.hint || '').toLowerCase();
  if (code === '42703' || code === 'PGRST204') return true;
  if (msg.includes('column') && (msg.includes('does not exist') || msg.includes('schema cache'))) {
    return true;
  }
  return false;
}

async function listActiveAdmins(supabase) {
  if (!supabase || typeof supabase.from !== 'function') {
    return { ok: false, status: 503, error: 'Database belum dikonfigurasi.', admins: [] };
  }

  let res = await supabase
    .from('app_users')
    .select('id, username, role, is_blocked, is_approved')
    .eq('is_approved', true)
    .limit(500);

  if (res && res.error && isMissingColumnError(res.error)) {
    res = await supabase
      .from('app_users')
      .select('id, username, is_blocked, is_approved')
      .eq('is_approved', true)
      .limit(500);
  }

  if (!res || res.error) {
    return { ok: false, status: 503, error: 'Gagal memverifikasi daftar admin.', admins: [] };
  }

  const admins = (res.data || []).filter((row) => isAdminAccount(row));
  return { ok: true, admins };
}

async function checkAdminProtection({ supabase, actorUserId, targetAccount, action }) {
  if (!targetAccount || !targetAccount.id) {
    return { ok: false, status: 404, code: 'USER_NOT_FOUND', error: 'User tidak ditemukan.' };
  }

  const normalizedAction = String(action || '').trim().toLowerCase();
  const actorIdStr = actorUserId != null ? String(actorUserId) : '';
  const targetIdStr = String(targetAccount.id);

  if (actorIdStr && actorIdStr === targetIdStr) {
    return {
      ok: false,
      status: 409,
      code: 'SELF_LOCKOUT_FORBIDDEN',
      error: 'Tidak dapat menonaktifkan atau menurunkan peran akun admin yang sedang aktif Anda gunakan.'
    };
  }

  if (isAdminAccount(targetAccount)) {
    if (normalizedAction === 'reset_password') {
      return { ok: false, status: 403, code: 'ADMIN_PROTECTED', error: 'Tidak dapat mereset password admin.' };
    }
    if (normalizedAction === 'reset_devices') {
      return { ok: false, status: 403, code: 'ADMIN_PROTECTED', error: 'Tidak dapat reset perangkat admin.' };
    }
    const adminCheck = await listActiveAdmins(supabase);
    if (!adminCheck.ok) {
      return {
        ok: false,
        status: adminCheck.status || 503,
        code: 'ADMIN_CHECK_UNAVAILABLE',
        error: adminCheck.error
      };
    }
    const remainingOtherAdmins = adminCheck.admins.filter(
      (adm) => String(adm.id) !== targetIdStr
    );
    if (remainingOtherAdmins.length < 1) {
      return {
        ok: false,
        status: 409,
        code: 'LAST_ADMIN_PROTECTED',
        error: 'Tidak dapat menonaktifkan atau menolak admin aktif terakhir.'
      };
    }
  }

  return { ok: true };
}

module.exports = {
  VALID_ROLES,
  isTruthyFlag,
  getBootstrapAdminUsernames,
  hasExplicitRoleColumn,
  resolveAccountRole,
  isAdminAccount,
  isMissingColumnError,
  listActiveAdmins,
  checkAdminProtection
};
