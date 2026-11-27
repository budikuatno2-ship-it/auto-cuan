const { createClient } = require('@supabase/supabase-js');
const { requireAdminSession, requireActiveAdminLegacy, isSameOrigin, setSessionRevokedAt } = require('../lib/admin-session');
const telegramNotifier = require('../lib/telegram-notifier');
const telegramVerification = require('../lib/telegram-verification');
const telegramLifecycle = require('../lib/telegram-lifecycle');
const { createVerifyBot } = require('../lib/telegram-verify-bot');
const { computeTelegramAnalytics } = require('../lib/telegram-analytics');
const { generateApprovalCode, maskUsername } = require('../lib/free-user-approval');
const { validatePriceInput, safePrice } = require('../lib/subscription-catalog');
const { isSubscriptionFeatureEnabled, getSubscriptionCapability } = require('../lib/subscription-capability');
const vouchers = require('../lib/vouchers');
const passwordCredential = require('../lib/password-credential');

const CANONICAL_LOGIN_URL = 'https://autocuan.web.id';

const RESERVED_USERNAMES = { budi: true, review: true };

const ADMIN_USERS_LIST_CACHE_TTL_MS = 15 * 1000;
const ADMIN_USERS_LIST_CACHE_MAX = 64;
const adminUsersListCache = new Map();

function normalizeListQueryParams(req) {
  const body = (req && req.body && typeof req.body === 'object') ? req.body : {};
  const query = (req && req.query && typeof req.query === 'object') ? req.query : {};
  const search = String(body.search != null ? body.search : (body.q != null ? body.q : (query.search != null ? query.search : (query.q || ''))))
    .trim()
    .toLowerCase();
  const status = String(body.status != null ? body.status : (query.status || 'all')).trim().toLowerCase() || 'all';
  const role = String(body.role != null ? body.role : (query.role || 'all')).trim().toLowerCase() || 'all';
  const rawPage = body.page != null ? body.page : query.page;
  const rawLimit = body.limit != null ? body.limit : query.limit;
  const rawOffset = body.offset != null ? body.offset : query.offset;
  const hasPagination = rawPage != null || rawLimit != null || rawOffset != null;
  const parsedLimit = Number(rawLimit);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(Math.floor(parsedLimit), 200) : 200;
  const parsedPage = Number(rawPage);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? Math.floor(parsedPage) : 1;
  const parsedOffset = Number(rawOffset);
  const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? Math.floor(parsedOffset) : (page - 1) * limit;
  return {
    search,
    status,
    role,
    hasPagination,
    page,
    limit,
    offset,
    cacheKey: JSON.stringify({ search, status, role, hasPagination, page, limit, offset })
  };
}

function getCachedAdminUsersList(req) {
  const params = normalizeListQueryParams(req);
  const entry = adminUsersListCache.get(params.cacheKey);
  if (!entry) return null;
  if ((Date.now() - entry.cachedAt) > ADMIN_USERS_LIST_CACHE_TTL_MS) {
    adminUsersListCache.delete(params.cacheKey);
    return null;
  }
  try {
    return JSON.parse(JSON.stringify(entry.payload));
  } catch (_) {
    return null;
  }
}

function setCachedAdminUsersList(req, payload) {
  if (!payload || payload.success !== true || !Array.isArray(payload.users)) return;
  const params = normalizeListQueryParams(req);
  if (adminUsersListCache.size >= ADMIN_USERS_LIST_CACHE_MAX) {
    const oldestKey = adminUsersListCache.keys().next().value;
    if (oldestKey !== undefined) adminUsersListCache.delete(oldestKey);
  }
  try {
    adminUsersListCache.set(params.cacheKey, {
      cachedAt: Date.now(),
      payload: JSON.parse(JSON.stringify(payload))
    });
  } catch (_) {}
}

function invalidateAdminUsersListCache() {
  adminUsersListCache.clear();
}

function buildApprovalNotificationMessage(user) {
  return [
    '✅ AKUN DISETUJUI',
    '',
    'Username: ' + maskUsername(user && user.username),
    'Kode: ' + generateApprovalCode(user),
    'Status: Aktif',
    '',
    'Silakan login:',
    CANONICAL_LOGIN_URL
  ].join('\n');
}

async function sendApprovalNotification(user) {
  if (process.env.TELEGRAM_APPROVAL_NOTIFICATIONS_ENABLED !== '1') {
    return { status: 'skipped', reason: 'approval_notifications_disabled' };
  }

  // Approval announcements MUST target a dedicated approval chat and must never
  // fall back to the operational recommendation/monitor chat (TELEGRAM_CHAT_ID).
  // If the dedicated chat is not configured, skip WITHOUT calling the notifier so
  // the notifier's own TELEGRAM_CHAT_ID fallback can never be reached.
  var approvalChatId = process.env.TELEGRAM_APPROVAL_CHAT_ID;
  if (!approvalChatId || String(approvalChatId).trim() === '') {
    return { status: 'skipped', reason: 'missing_approval_chat_id' };
  }

  try {
    var result = await telegramNotifier.sendTelegramMessage(
      buildApprovalNotificationMessage(user),
      { chat_id: String(approvalChatId).trim() }
    );
    if (result && result.sent === true) {
      return { status: 'sent' };
    }
    if (result && result.skipped === true) {
      return { status: 'skipped', reason: 'telegram_disabled_or_misconfigured' };
    }
    return { status: 'failed' };
  } catch (e) {
    console.error('admin-users approval notification failed');
    return { status: 'failed' };
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    // Authorization is derived from the server-signed session ONLY. Any `adminName`
    // supplied in the request body is intentionally ignored.
    if (!isSameOrigin(req)) {
      return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
    }
    const auth = requireAdminSession(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ success: false, error: auth.error });
    }

    const { action, username } = req.body || {};

    // Catalog authority is intentionally narrower than legacy admin actions:
    // the protected budi identity must be present in the signed session.
    const catalogActions = ['subscription_plan_list', 'subscription_plan_price_preview', 'subscription_plan_price_publish', 'subscription_plan_promo_enable', 'subscription_plan_promo_disable', 'subscription_plan_price_history'];
    const voucherActions = ['voucher_admin_create', 'voucher_admin_revoke', 'voucher_admin_list'];
    const protectedSubscriptionActions = catalogActions.concat(voucherActions);
    // Keep the original catalog gate explicit; vouchers extend, not weaken, it.
    if (catalogActions.indexOf(action) >= 0 && !isSubscriptionFeatureEnabled()) {
      return res.status(503).json({ success: false, error: 'Fitur langganan belum tersedia.' });
    }
    if (protectedSubscriptionActions.indexOf(action) >= 0 && !isSubscriptionFeatureEnabled()) {
      return res.status(503).json({ success: false, error: 'Fitur langganan belum tersedia.' });
    }
    if (protectedSubscriptionActions.indexOf(action) >= 0 && String(auth.session.un || '').toLowerCase() !== 'budi') {
      return res.status(403).json({ success: false, error: 'Akses katalog ditolak.' });
    }

    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      return res.status(500).json({ success: false, error: 'Database belum dikonfigurasi.' });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const activeAuth = await requireActiveAdminLegacy(req, supabase);
    if (!activeAuth.ok) {
      return res.status(activeAuth.status || 403).json({ success: false, error: activeAuth.error || 'Akses admin ditolak.' });
    }

    if (action === 'list') {
      const listCached = getCachedAdminUsersList(req);
      if (listCached) return res.status(200).json(listCached);
    }

    if (protectedSubscriptionActions.indexOf(action) >= 0) {
      const capability = await getSubscriptionCapability(supabase);
      if (!capability.ready) return res.status(503).json({ success: false, error: 'Fitur langganan belum tersedia.' });
    }

    // This is server-only protection for the separate Telegram admin bot that
    // will be configured later. No voucher controls are rendered in web admin.
    if (voucherActions.indexOf(action) >= 0) {
      if (action === 'voucher_admin_list') {
        const listed=await supabase.from('subscription_vouchers').select('id,code_hint,plan_code,duration_days,max_redemptions,redemption_count,active,expires_at,created_at,revoked_at').order('created_at',{ascending:false}).limit(100);
        if (listed.error) return res.status(503).json({success:false,error:'Voucher tidak tersedia.'});
        return res.status(200).json({success:true,vouchers:listed.data||[]});
      }
      const code=vouchers.normalizeVoucherCode(req.body&&req.body.voucher_code); let hash;
      try { hash=vouchers.voucherCodeHash(code); } catch (_) { return res.status(400).json({success:false,error:'Voucher tidak valid.'}); }
      const result=await supabase.rpc(action==='voucher_admin_create'?'create_subscription_voucher':'revoke_subscription_voucher',{p_voucher_code_hash:hash,p_voucher_code_hint:code.slice(-4),p_plan_code:req.body&&req.body.plan_code,p_duration_days:req.body&&req.body.duration_days,p_max_redemptions:req.body&&req.body.max_redemptions,p_actor_user_id:auth.session.uid});
      if(result.error) return res.status(409).json({success:false,error:'Voucher tidak dapat diproses.'});
      return res.status(200).json({success:true,voucher:result.data});
    }

    if (action === 'subscription_plan_list' || action === 'subscription_plan_price_history') {
      const planCode = req.body && typeof req.body.plan_code === 'string' ? req.body.plan_code.trim() : null;
      let query = supabase.from('subscription_plans').select('code, display_name, kind, duration_months, active, created_at, subscription_plan_prices(normal_price_idr,promo_price_idr,promo_enabled,promo_starts_at,promo_ends_at,active,price_version,created_at,created_by_user_id,change_reason)').order('sort_order');
      if (planCode) query = query.eq('code', planCode);
      const result = await query;
      if (result.error) { console.error('catalog list error'); return res.status(500).json({ success: false, error: 'Katalog tidak dapat dimuat.' }); }
      const plans = (result.data || []).map(function (plan) { const prices = (plan.subscription_plan_prices || []).slice().sort(function(a,b) { return b.price_version - a.price_version; }); const current = prices.filter(function(p) { return p.active; })[0] || null; return { code: plan.code, display_name: plan.display_name, kind: plan.kind, duration_months: plan.duration_months, active: plan.active === true, created_at: plan.created_at, current_price: current ? safePrice(current) : null, history: prices.slice(0, 10).map(safePrice) }; });
      return res.status(200).json({ success: true, plans: plans });
    }
    if (action === 'subscription_plan_price_preview') {
      try { const value = validatePriceInput(req.body); return res.status(200).json({ success: true, preview: Object.assign({}, value, { currency: 'IDR', effective_price_idr: value.promo_enabled ? value.promo_price_idr : value.normal_price_idr }) }); }
      catch (e) { return res.status(400).json({ success: false, error: e.message }); }
    }
    if (action === 'subscription_plan_price_publish' || action === 'subscription_plan_promo_enable' || action === 'subscription_plan_promo_disable') {
      const code = req.body && typeof req.body.plan_code === 'string' ? req.body.plan_code.trim() : '';
      if (!/^(PREMIUM_1_MONTH|PREMIUM_2_MONTHS|PREMIUM_3_MONTHS|LIFETIME)$/.test(code)) return res.status(400).json({ success: false, error: 'Paket tidak valid.' });
      let value;
      try { value = validatePriceInput(req.body); } catch (e) { return res.status(400).json({ success: false, error: e.message }); }
      const submissionId = req.body && typeof req.body.submission_id === 'string' && /^[a-zA-Z0-9_-]{16,80}$/.test(req.body.submission_id) ? req.body.submission_id : null;
      if (!submissionId) return res.status(400).json({ success: false, error: 'Permintaan publikasi tidak valid.' });
      const result = await supabase.rpc('publish_subscription_plan_price', { p_plan_code: code, p_normal_price_idr: value.normal_price_idr, p_promo_price_idr: value.promo_price_idr, p_promo_enabled: value.promo_enabled, p_promo_starts_at: value.promo_starts_at, p_promo_ends_at: value.promo_ends_at, p_actor_user_id: auth.session.uid, p_change_reason: value.change_reason, p_submission_id: submissionId });
      if (result.error) { console.error('catalog publish error'); return res.status(400).json({ success: false, error: 'Publikasi harga ditolak.' }); }
      return res.status(200).json({ success: true, publication: result.data && result.data[0] ? result.data[0] : result.data, message: 'Versi harga berhasil dipublikasikan.' });
    }

    // === LIST USERS ===
    if (action === 'list') {
      const { data, error } = await supabase
        .from('app_users')
        .select('id, username, device_id, devices, user_agent, is_blocked, is_approved, created_at, last_login_at')
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) {
        console.error('admin-users list error:', error);
        return res.status(500).json({ success: false, error: 'Gagal memuat daftar user: ' + error.message });
      }

      const users = data || [];

      // Merge Telegram verification status (best-effort). We read the whole
      // verification set and join in memory (no `.in()` needed) so this degrades
      // gracefully when the table is empty or unavailable.
      let verifications = [];
      try {
        const vres = await supabase
          .from('app_user_telegram_verifications')
          .select('user_id, telegram_user_id, telegram_verified_at, telegram_private_chat_id, channel_joined_at')
          .limit(1000);
        if (vres && !vres.error && Array.isArray(vres.data)) verifications = vres.data;
      } catch (e) { /* verification status is optional for the list */ }

      const byUserId = {};
      verifications.forEach(function (v) { if (v && v.user_id != null) byUserId[String(v.user_id)] = v; });

      const enriched = users.map(function (u) {
        const v = byUserId[String(u.id)] || null;
        const verified = !!(v && v.telegram_verified_at);
        const joined = !!(v && v.channel_joined_at);
        let telegramStatus = 'unverified';
        if (joined) telegramStatus = 'joined';
        else if (verified) telegramStatus = 'verified';
        return Object.assign({}, u, {
          telegram_verified_at: v ? v.telegram_verified_at : null,
          telegram_user_id: v ? v.telegram_user_id : null,
          telegram_private_chat_id: v ? v.telegram_private_chat_id : null,
          channel_joined_at: v ? v.channel_joined_at : null,
          telegram_status: telegramStatus
        });
      });

      const listPayload = { success: true, users: enriched };
      setCachedAdminUsersList(req, listPayload);
      return res.status(200).json(listPayload);
    }

    // === BLOCK USER ===
    if (action === 'block') {
      if (!username) {
        return res.status(400).json({ success: false, error: 'Username diperlukan.' });
      }

      const targetUser = String(username).trim().toLowerCase();

      // Cannot block budi
      if (targetUser === 'budi') {
        return res.status(400).json({ success: false, error: 'Tidak dapat memblokir admin.' });
      }

      const { error } = await supabase
        .from('app_users')
        .update({ is_blocked: true })
        .eq('username', targetUser);

      if (error) {
        console.error('admin-users block error:', error);
        return res.status(500).json({ success: false, error: 'Gagal memblokir user: ' + error.message });
      }

      // Stamp session revocation cross-process if user id is resolvable
      try {
        const foundBlocked = await supabase.from('app_users').select('id').eq('username', targetUser).maybeSingle();
        if (foundBlocked && foundBlocked.data && foundBlocked.data.id) {
          await setSessionRevokedAt(supabase, foundBlocked.data.id);
        }
      } catch (_) {}

      invalidateAdminUsersListCache();
      return res.status(200).json({ success: true, message: 'User ' + targetUser + ' berhasil diblokir.' });
    }

    // === UNBLOCK USER ===
    if (action === 'unblock') {
      if (!username) {
        return res.status(400).json({ success: false, error: 'Username diperlukan.' });
      }

      const targetUser = String(username).trim().toLowerCase();

      const { error } = await supabase
        .from('app_users')
        .update({ is_blocked: false })
        .eq('username', targetUser);

      if (error) {
        console.error('admin-users unblock error:', error);
        return res.status(500).json({ success: false, error: 'Gagal unblock user: ' + error.message });
      }

      invalidateAdminUsersListCache();
      return res.status(200).json({ success: true, message: 'User ' + targetUser + ' berhasil di-unblock.' });
    }

    // === RESET PASSWORD ===
    if (action === 'reset_password') {
      const { newPasswordHash } = req.body || {};

      if (!username) {
        return res.status(400).json({ success: false, error: 'Username diperlukan.' });
      }

      if (!newPasswordHash) {
        return res.status(400).json({ success: false, error: 'Password hash diperlukan.' });
      }

      // The body must carry a CLIENT hash (64 hex). Anything else — a malformed
      // value, or an already-protected `k1...` stored shape — is refused rather
      // than written: a row that can never verify would lock the account out
      // with no error anywhere.
      const clientPasswordHash = passwordCredential.normalizeClientHash(newPasswordHash);
      if (!clientPasswordHash) {
        return res.status(400).json({ success: false, error: 'Password hash tidak valid.' });
      }

      const targetUser = String(username).trim().toLowerCase();

      // Cannot reset budi password
      if (targetUser === 'budi') {
        return res.status(400).json({ success: false, error: 'Tidak dapat mereset password admin.' });
      }

      // Find user
      const { data: user, error: findError } = await supabase
        .from('app_users')
        .select('id')
        .eq('username', targetUser)
        .maybeSingle();

      if (findError) {
        console.error('admin-users reset_password find error:', findError);
        return res.status(500).json({ success: false, error: 'Gagal mencari user.' });
      }

      if (!user) {
        return res.status(400).json({ success: false, error: 'Username tidak ditemukan.' });
      }

      // Store the PROTECTED credential (random salt + scrypt), exactly like
      // every other write path: api/register-user.js:147, api/login-user.js:428
      // and lib/reset-password-legacy-handler.js:252. Writing the raw client
      // hash left the row in the legacy shape that
      // lib/password-credential.js exists to eliminate — one that can be
      // replayed straight back as a login hash — until the user's next login
      // happened to upgrade it.
      let protectedPasswordHash;
      try {
        protectedPasswordHash = passwordCredential.protectClientHash(clientPasswordHash);
      } catch (e) {
        return res.status(400).json({ success: false, error: 'Password hash tidak valid.' });
      }

      const { error: updateError } = await supabase
        .from('app_users')
        .update({ password_hash: protectedPasswordHash })
        .eq('id', user.id);

      if (updateError) {
        console.error('admin-users reset_password update error:', updateError);
        return res.status(500).json({ success: false, error: 'Gagal mereset password: ' + updateError.message });
      }

      try { await setSessionRevokedAt(supabase, user.id); } catch (_) {}

      invalidateAdminUsersListCache();
      return res.status(200).json({ success: true, message: 'Password user ' + targetUser + ' berhasil direset.' });
    }

    // === RESET DEVICES ===
    if (action === 'reset_devices') {
      if (!username) {
        return res.status(400).json({ success: false, error: 'Username diperlukan.' });
      }

      const targetUser = String(username).trim().toLowerCase();

      // Cannot reset budi devices
      if (targetUser === 'budi') {
        return res.status(400).json({ success: false, error: 'Tidak dapat reset perangkat admin.' });
      }

      // Only update devices to empty array — do NOT touch is_approved, is_blocked, or password
      const { error } = await supabase
        .from('app_users')
        .update({ devices: [] })
        .eq('username', targetUser);

      if (error) {
        console.error('admin-users reset_devices error:', error);
        return res.status(500).json({ success: false, error: 'Gagal reset perangkat: ' + error.message });
      }

      invalidateAdminUsersListCache();
      return res.status(200).json({ success: true, message: 'Perangkat user ' + targetUser + ' berhasil di-reset. User dapat login dari perangkat baru.' });
    }

    // === REMOVE SPECIFIC DEVICE ===
    if (action === 'remove_device') {
      const targetUser = String(username || auth.session.un || '').trim().toLowerCase();
      const deviceIdToRemove = String(req.body && (req.body.deviceId || req.body.device_id) || '').trim();

      if (!targetUser || !deviceIdToRemove) {
        return res.status(400).json({ success: false, error: 'Username dan Device ID diperlukan.' });
      }

      const { data: user, error: findError } = await supabase
        .from('app_users')
        .select('id, username, devices, device_id')
        .eq('username', targetUser)
        .maybeSingle();

      if (findError || !user) {
        return res.status(404).json({ success: false, error: 'User tidak ditemukan.' });
      }

      const currentDevices = Array.isArray(user.devices) ? user.devices : [];
      const updatedDevices = currentDevices.filter(d => d !== deviceIdToRemove);

      const updatePayload = { devices: updatedDevices };
      if (user.device_id === deviceIdToRemove) {
        updatePayload.device_id = updatedDevices[0] || null;
      }

      const { error: updateError } = await supabase
        .from('app_users')
        .update(updatePayload)
        .eq('id', user.id);

      if (updateError) {
        return res.status(500).json({ success: false, error: 'Gagal menghapus perangkat: ' + updateError.message });
      }
      invalidateAdminUsersListCache();

      return res.status(200).json({
        success: true,
        message: 'Perangkat berhasil dihapus.',
        username: targetUser,
        remaining_devices: updatedDevices
      });
    }

    // === LIST ADMIN DEVICES ===
    if (action === 'list_admin_devices') {
      const { data: user, error: findError } = await supabase
        .from('app_users')
        .select('id, username, devices, device_id, last_login_at, user_agent')
        .eq('username', 'budi')
        .maybeSingle();

      if (findError || !user) {
        return res.status(404).json({ success: false, error: 'Admin budi tidak ditemukan.' });
      }

      return res.status(200).json({
        success: true,
        user: {
          id: user.id,
          username: user.username,
          devices: Array.isArray(user.devices) ? user.devices : [],
          device_id: user.device_id,
          last_login_at: user.last_login_at,
          user_agent: user.user_agent
        },
        devices: Array.isArray(user.devices) ? user.devices : [],
        current_device_id: (auth.session && auth.session.dev) || user.device_id || null,
        last_login_at: user.last_login_at,
        user_agent: user.user_agent
      });
    }

    // === APPROVE USER (approval-gated) ===
    // A pending account may be approved ONLY when its Telegram identity is bound
    // and verified, a private chat is known, it is not blocked, and it is not a
    // reserved account. Existing already-approved accounts (including budi) are
    // left untouched. On a genuine false->true transition we create + deliver a
    // dynamic single-use channel invite; a delivery failure NEVER rolls back the
    // approval (it is persisted as retryable and surfaced as a warning).
    if (action === 'approve') {
      if (!username) {
        return res.status(400).json({ success: false, error: 'Username diperlukan.' });
      }

      const targetUser = String(username).trim().toLowerCase();

      // Load the account and its verification snapshot to gate the approval.
      const { data: acct, error: acctErr } = await supabase
        .from('app_users')
        .select('id, username, is_blocked, is_approved')
        .eq('username', targetUser)
        .maybeSingle();

      if (acctErr) {
        console.error('admin-users approve lookup error:', acctErr);
        return res.status(500).json({ success: false, error: 'Gagal approve user.' });
      }
      if (!acct) {
        return res.status(400).json({ success: false, error: 'Username tidak ditemukan.' });
      }

      // Already approved -> idempotent no-op. Existing approved accounts (including
      // budi/review) are left completely untouched: no transition, no notification.
      if (acct.is_approved !== false) {
        return res.status(200).json({
          success: true,
          approval_transitioned: false,
          message: 'Tidak ada perubahan status approval.',
          approval_notification: { status: 'skipped', reason: 'no_approval_transition' }
        });
      }
      // A still-pending reserved account never enters the approval gate.
      if (RESERVED_USERNAMES[targetUser]) {
        return res.status(400).json({ success: false, error: 'Akun ini tidak melewati alur approval.' });
      }
      if (acct.is_blocked === true) {
        return res.status(400).json({ success: false, error: 'Akun sedang diblokir dan tidak bisa di-approve.' });
      }

      let verification = null;
      try {
        const vres = await supabase
          .from('app_user_telegram_verifications')
          .select('user_id, telegram_user_id, telegram_verified_at, telegram_private_chat_id')
          .eq('user_id', acct.id)
          .maybeSingle();
        if (vres && !vres.error) verification = vres.data;
      } catch (e) { verification = null; }

      const isVerified = !!(verification && verification.telegram_verified_at &&
        verification.telegram_user_id != null && verification.telegram_private_chat_id != null);
      if (!isVerified) {
        return res.status(400).json({
          success: false,
          approval_transitioned: false,
          eligibility: 'not_verified',
          error: 'User belum memverifikasi Telegram. Approve hanya untuk akun yang sudah Terverifikasi.'
        });
      }

      // The status predicate makes the update itself the idempotency gate. Only
      // the request that actually changes false -> true receives a row back and
      // is allowed to notify / deliver the invite.
      const { data: transitionedUser, error } = await supabase
        .from('app_users')
        .update({ is_approved: true })
        .eq('username', targetUser)
        .eq('is_approved', false)
        .select('id, username, created_at')
        .maybeSingle();

      if (error) {
        console.error('admin-users approve error:', error);
        return res.status(500).json({ success: false, error: 'Gagal approve user: ' + error.message });
      }

      if (!transitionedUser) {
        return res.status(200).json({
          success: true,
          approval_transitioned: false,
          message: 'Tidak ada perubahan status approval.',
          approval_notification: { status: 'skipped', reason: 'no_approval_transition' }
        });
      }

      // Legacy approval announcement (dedicated approval chat; unchanged).
      const approvalNotification = await sendApprovalNotification(transitionedUser);

      // Stage 3: create + deliver the dynamic single-use channel invite. Fully
      // guarded — the account stays approved even if delivery fails.
      let inviteDelivery = { status: 'skipped' };
      try {
        inviteDelivery = await telegramVerification.deliverApprovalInvite(
          { supabase: supabase, bot: createVerifyBot() },
          transitionedUser.id
        );
      } catch (e) {
        inviteDelivery = { status: 'error', warning: 'invite_delivery_exception' };
      }

      const inviteOk = inviteDelivery && inviteDelivery.status === 'sent';
      const response = {
        success: true,
        approval_transitioned: true,
        message: 'User ' + targetUser + ' berhasil di-approve.',
        approval_notification: approvalNotification,
        invite_delivery: { status: inviteDelivery ? inviteDelivery.status : 'unknown' }
      };
      if (!inviteOk) {
        response.warning = 'Akun sudah di-approve, tetapi pengiriman link channel belum berhasil. Gunakan "Kirim Ulang Invite" untuk mencoba lagi.';
        response.invite_delivery.retryable = true;
      }
      invalidateAdminUsersListCache();
      return res.status(200).json(response);
    }

    // === RETRY INVITE DELIVERY ===
    // Safe retry for an approved+verified account whose invite delivery failed.
    if (action === 'retry_invite') {
      if (!username) {
        return res.status(400).json({ success: false, error: 'Username diperlukan.' });
      }
      const targetUser = String(username).trim().toLowerCase();
      if (RESERVED_USERNAMES[targetUser]) {
        return res.status(400).json({ success: false, error: 'Akun ini tidak memiliki alur invite.' });
      }

      const { data: acct, error: acctErr } = await supabase
        .from('app_users')
        .select('id, username, is_approved, is_blocked')
        .eq('username', targetUser)
        .maybeSingle();
      if (acctErr) {
        console.error('admin-users retry_invite lookup error:', acctErr);
        return res.status(500).json({ success: false, error: 'Gagal mengirim ulang invite.' });
      }
      if (!acct) {
        return res.status(400).json({ success: false, error: 'Username tidak ditemukan.' });
      }
      if (acct.is_approved !== true || acct.is_blocked === true) {
        return res.status(400).json({ success: false, error: 'Invite hanya bisa dikirim untuk akun yang sudah disetujui dan tidak diblokir.' });
      }

      let inviteDelivery = { status: 'skipped' };
      try {
        inviteDelivery = await telegramVerification.deliverApprovalInvite(
          { supabase: supabase, bot: createVerifyBot() },
          acct.id
        );
      } catch (e) {
        inviteDelivery = { status: 'error', warning: 'invite_delivery_exception' };
      }

      const inviteOk = inviteDelivery && inviteDelivery.status === 'sent';
      return res.status(200).json({
        success: true,
        invite_delivery: { status: inviteDelivery ? inviteDelivery.status : 'unknown', retryable: !inviteOk },
        message: inviteOk ? 'Link channel berhasil dikirim ulang.' : 'Pengiriman link channel belum berhasil. Coba lagi nanti.'
      });
    }

    // === REJECT USER (set is_approved to false) ===
    if (action === 'reject') {
      if (!username) {
        return res.status(400).json({ success: false, error: 'Username diperlukan.' });
      }

      const targetUser = String(username).trim().toLowerCase();

      // Cannot reject budi
      if (targetUser === 'budi') {
        return res.status(400).json({ success: false, error: 'Tidak dapat reject admin.' });
      }

      const { error } = await supabase
        .from('app_users')
        .update({ is_approved: false })
        .eq('username', targetUser);

      if (error) {
        console.error('admin-users reject error:', error);
        return res.status(500).json({ success: false, error: 'Gagal reject user: ' + error.message });
      }

      invalidateAdminUsersListCache();
      return res.status(200).json({ success: true, message: 'User ' + targetUser + ' berhasil di-reject.' });
    }

    // === TELEGRAM MEMBER ANALYTICS ===
    // Compact, server-derived lifecycle counts for the Admin User Approval page,
    // with optional From/To (registration date) filters. Every number comes from
    // live DB rows via lib/telegram-analytics (nothing hardcoded). Reserved
    // system accounts (budi/review) are excluded. Unknown historical join dates
    // are surfaced via joinDateUnknown and never invented.
    if (action === 'analytics') {
      const from = (req.body && req.body.from) ? String(req.body.from) : null;
      const to = (req.body && req.body.to) ? String(req.body.to) : null;

      const { data: usersData, error: usersErr } = await supabase
        .from('app_users')
        .select('id, username, is_approved, is_blocked, created_at')
        .limit(10000);
      if (usersErr) {
        console.error('admin-users analytics users error:', usersErr);
        return res.status(500).json({ success: false, error: 'Gagal memuat analytics.' });
      }

      let verifications = [];
      try {
        const vres = await supabase
          .from('app_user_telegram_verifications')
          .select('user_id, telegram_verified_at, telegram_private_chat_id, channel_joined_at, review_requested_at, review_submitted_at, review_score')
          .limit(10000);
        if (vres && !vres.error && Array.isArray(vres.data)) verifications = vres.data;
      } catch (e) { /* analytics degrades gracefully without verification rows */ }

      const analytics = computeTelegramAnalytics(usersData || [], verifications, {
        from: from,
        to: to,
        now: new Date().toISOString()
      });
      return res.status(200).json({ success: true, analytics: analytics });
    }

    // === LEGACY CHANNEL ANNOUNCEMENT (manual, admin-triggered) ===
    // Prepares/sends ONE generic channel announcement with a safe deep-link
    // button. It never mass-tags users. Double submission is blocked by a
    // service-role single-row guard. Without an explicit confirm flag it reports
    // readiness only (dry-run) so a stray request never posts.
    if (action === 'legacy_channel_announcement') {
      const confirm = !!(req.body && req.body.confirm === true);
      let announcement;
      try {
        announcement = await telegramLifecycle.sendLegacyChannelAnnouncement(
          { supabase: supabase, bot: createVerifyBot() },
          { dryRun: !confirm }
        );
      } catch (e) {
        announcement = { status: 'error', reason: 'announcement_exception' };
      }
      return res.status(200).json({ success: true, announcement: announcement });
    }

    // Unknown action
    return res.status(400).json({ success: false, error: 'Action tidak dikenal: ' + action });

  } catch (e) {
    console.error('admin-users exception:', e);
    return res.status(500).json({ success: false, error: 'Server error: ' + e.message });
  }
};
