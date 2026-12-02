'use strict';

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const {
  createSessionToken,
  buildSessionCookie,
  buildClearCookie,
  isSameOrigin,
  requireAuthenticatedSession,
  requireActiveAuthenticatedSession,
  revokeSessionToken,
  setSessionRevokedAt,
  parseCookies,
  isProduction
} = require('../lib/admin-session');
const { isAdminAccount, resolveAccountRole } = require('./account-role');
const securityGuard = require('../lib/security-guard');
const telegramVerification = require('../lib/telegram-verification');
const { createVerifyBot } = require('../lib/telegram-verify-bot');
const recovery = require('../lib/auth-recovery');
const adminAccess = require('../lib/admin-access');
const { generateApprovalCode, maskUsername } = require('../lib/free-user-approval');
const passwordCredential = require('./password-credential');
const registerTokenStore = require('./telegram-register-token');
const { readGoogleLinkState } = require('./google-link-state');
const { createRateLimiter, clientAddress } = require('./request-rate-limit');

const GENERIC_CREDENTIAL_ERROR = 'Username atau password salah.';
const MAX_WEBHOOK_BODY_BYTES = 32 * 1024;

// Each call re-arms a fresh reset request and pushes a Telegram confirmation
// push to the target account, with no per-account cooldown of its own — an
// unauthenticated caller could otherwise repeat this against any username to
// harass a linked Telegram account or burn the bot's Telegram API budget.
// Keyed on the requester's address, same pattern as api/register-user.js.
const passwordResetRequestLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 8 });

function getDb() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !url.startsWith('http')) return null;
  try {
    return createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
  } catch (_) {
    return null;
  }
}

function secretsMatch(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    try { crypto.timingSafeEqual(b, b); } catch (_) {}
    return false;
  }
  try { return crypto.timingSafeEqual(a, b); } catch (_) { return false; }
}

function hashesMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) {
    try { crypto.timingSafeEqual(right, right); } catch (_) {}
    return false;
  }
  try { return crypto.timingSafeEqual(left, right); } catch (_) { return false; }
}

function validUsername(value) {
  const username = String(value || '').trim().toLowerCase();
  return username.length >= 2 && username.length <= 30 ? username : null;
}

function validPasswordHash(value) {
  const hash = String(value || '').trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(hash) ? hash : null;
}

function clearSession(res) {
  try { res.setHeader('Set-Cookie', buildClearCookie()); } catch (_) {}
}

// The admin-access browser-binding cookie is deliberately a distinct name,
// shape, and purpose from ac_sess: it never carries any claim of identity or
// admin status, only proves "this poll/consume request came from the same
// browser that created the challenge". It cannot be used anywhere else.
function chalCookieFlags() {
  const flags = ['Path=/', 'HttpOnly', 'SameSite=Strict'];
  if (isProduction()) flags.push('Secure');
  return flags;
}
function buildChalCookie(value) {
  return adminAccess.BINDING_COOKIE_NAME + '=' + value + '; ' + chalCookieFlags().join('; ') +
    '; Max-Age=' + adminAccess.BINDING_COOKIE_MAX_AGE_SECONDS;
}
function buildClearChalCookie() {
  return adminAccess.BINDING_COOKIE_NAME + '=; ' + chalCookieFlags().join('; ') + '; Max-Age=0';
}
function setCookies(res, cookies) {
  try { res.setHeader('Set-Cookie', cookies); } catch (_) {}
}

async function handleVerifyWebhook(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  const expected = process.env.TELEGRAM_VERIFY_WEBHOOK_SECRET;
  const provided = req.headers && req.headers['x-telegram-bot-api-secret-token'];
  if (!expected || !secretsMatch(provided, expected)) {
    return res.status(401).json({ ok: false });
  }

  const contentLength = Number(req.headers && req.headers['content-length'] || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BODY_BYTES) {
    return res.status(413).json({ ok: false });
  }

  const update = req.body || {};
  try {
    if (JSON.stringify(update).length > MAX_WEBHOOK_BODY_BYTES) {
      return res.status(413).json({ ok: false });
    }
  } catch (_) {
    return res.status(400).json({ ok: false });
  }

  if (!Number.isSafeInteger(update.update_id)) {
    return res.status(200).json({ ok: true, ignored: true });
  }

  const db = getDb();
  if (!db) return res.status(200).json({ ok: true });

  try {
    const bot = createVerifyBot();
    const recoveryResult = await recovery.handleRecoveryUpdate(update, {
      db: db,
      bot: bot,
      baseUrl: process.env.AUTH_RECOVERY_BASE_URL || 'https://autocuan.web.id'
    });

    if (recoveryResult && recoveryResult.handled) {
      return res.status(200).json({ ok: true, outcome: recoveryResult.outcome });
    }

    const adminAccessResult = await adminAccess.handleAdminAccessUpdate(update, { db: db, bot: bot });
    if (adminAccessResult && adminAccessResult.handled) {
      return res.status(200).json({ ok: true, outcome: adminAccessResult.outcome });
    }

    const result = await telegramVerification.processWebhookUpdate(update, {
      supabase: db,
      bot: bot,
      // Lets the deep-link registration CTA mint a one-time form token so the
      // member never has to copy a code from the website.
      registerTokenStore: registerTokenStore
    });
    return res.status(200).json({ ok: true, outcome: result && result.outcome });
  } catch (_) {
    return res.status(200).json({ ok: true, outcome: 'safe_failure' });
  }
}

async function sessionStatus(req, res, db) {
  res.setHeader('Cache-Control', 'private, no-store');
  const auth = await requireActiveAuthenticatedSession(req, db, { allowUnapproved: true });
  if (!auth.ok) {
    if (auth.status === 503) {
      return res.status(503).json({ success: false, code: auth.code || 'AUTH_DB_UNAVAILABLE', error: 'Status sesi belum tersedia.' });
    }
    clearSession(res);
    return res.status(auth.status || 401).json({ success: false, code: auth.code || 'SESSION_INVALID', error: auth.error || 'Sesi tidak valid.' });
  }

  let account = auth.account;
  if (!account) {
    clearSession(res);
    return res.status(401).json({ success: false, error: 'Sesi tidak valid.' });
  }

  const emailRes = await db
    .from('app_users')
    .select('email')
    .eq('id', account.id)
    .maybeSingle();
  if (emailRes && !emailRes.error && emailRes.data) {
    account = Object.assign({}, account, { email: emailRes.data.email });
  }

  const databaseUsername = String(account.username || '').trim().toLowerCase();
  if (databaseUsername !== 'review' && account.is_approved !== true) {
    clearSession(res);
    return res.status(403).json({ success: false, error: 'Akun belum di-approve admin.' });
  }

  const googleLink = await readGoogleLinkState(db, account);
  const resolvedRole = resolveAccountRole(account);
  const adminFlag = auth.session.adm === true && isAdminAccount(account);
  return res.status(200).json({
    success: true,
    userId: String(account.id),
    username: databaseUsername,
    role: resolvedRole,
    isAdmin: adminFlag,
    isReview: databaseUsername === 'review',
    google_link_state: googleLink.state,
    google_linked: googleLink.linked,
    google_link_required: googleLink.required,
    email_required: googleLink.required
  });
}

async function resolveRecoveryUsername(db, identifier) {
  const raw = String(identifier || '').trim().toLowerCase();
  if (!raw) return null;
  if (raw.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw) || raw.length > 100) return null;
    try {
      const { data } = await db.from('app_users').select('username').eq('email', raw).maybeSingle();
      return data && data.username ? String(data.username).trim().toLowerCase() : null;
    } catch (_) {
      return null;
    }
  }
  return validUsername(raw);
}

async function requestPasswordReset(req, res, db) {
  if (!passwordResetRequestLimiter.check(clientAddress(req))) {
    // Deliberately identical to the generic success branch below: it says
    // nothing about whether any username exists or was actually rate limited.
    return res.status(200).json({
      success: true,
      message: 'Jika akun terhubung ke Telegram, permintaan konfirmasi akan dikirim.',
      telegram_bot_url: recovery.BOT_URL
    });
  }

  const rawIdentifier = (req.body && (req.body.username || req.body.identifier)) || '';
  const username = await resolveRecoveryUsername(db, rawIdentifier);
  if (!username) {
    return res.status(200).json({
      success: true,
      message: 'Jika akun terhubung ke Telegram, permintaan konfirmasi akan dikirim.',
      telegram_bot_url: recovery.BOT_URL
    });
  }

  try {
    const bot = createVerifyBot();
    await recovery.createPasswordResetRequest(db, bot, username);
  } catch (_) {
    return res.status(200).json({
      success: false,
      error: 'Pemulihan password sementara belum tersedia.'
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Jika akun terhubung ke Telegram, permintaan konfirmasi akan dikirim.',
    telegram_bot_url: recovery.BOT_URL
  });
}

async function completePasswordReset(req, res, db) {
  const resetTokenHash = recovery.hashResetToken(req.body && req.body.resetToken);
  const newPasswordHash = validPasswordHash(req.body && req.body.newPasswordHash);
  if (!resetTokenHash || !newPasswordHash) {
    return res.status(400).json({
      success: false,
      error: 'Tautan reset tidak valid atau password baru tidak memenuhi ketentuan.'
    });
  }

  const result = await db.rpc('consume_auth_password_reset_v2', {
    p_reset_token_hash: resetTokenHash,
    p_new_password_hash: passwordCredential.protectClientHash(newPasswordHash)
  });

  if (result.error) {
    return res.status(200).json({ success: false, error: 'Reset password sementara belum tersedia.' });
  }

  const row = Array.isArray(result.data) ? result.data[0] : result.data;
  if (!row || row.result_code !== 'ok') {
    return res.status(400).json({
      success: false,
      error: 'Tautan reset tidak valid, sudah dipakai, atau sudah kedaluwarsa.'
    });
  }

  let telegramNotice = { updated: false, fallbackSent: false };
  try {
    telegramNotice = await recovery.notifyPasswordResetCompleted(
      createVerifyBot(),
      row.reset_message_chat_id,
      row.reset_message_id,
      row.username
    );
  } catch (_) {}

  if (telegramNotice.updated || telegramNotice.fallbackSent) {
    try {
      await db
        .from('auth_recovery_requests')
        .update({ telegram_completion_notified_at: new Date().toISOString() })
        .eq('id', row.request_id);
    } catch (_) {}
  }

  clearSession(res);
  return res.status(200).json({
    success: true,
    username: row.username,
    telegram_confirmation_updated: telegramNotice.updated === true,
    message: 'Password berhasil diperbarui. Silakan login menggunakan password baru.'
  });
}

// Only trust Vercel's own forwarded-for header for this feature: it is
// overwritten by the platform edge on every hop, so a client cannot choose
// its own value. Any other header in getClientIp()'s wider fallback chain
// (x-real-ip, a generic x-forwarded-for) is not demonstrably trustworthy
// off Vercel, and this signal is rate-limiting/DB-hygiene input only — never
// authorization — so when it is not available we simply omit the per-IP
// layer rather than rate-limit against a spoofable value.
function trustedRateLimitIp(req) {
  const header = req && req.headers && req.headers['x-vercel-forwarded-for'];
  const first = String(header || '').split(',')[0];
  return securityGuard.normalizeIp(first);
}

// Public entry from the maintenance screen. Anyone can call this (there is no
// account to authenticate yet). It only ever creates a DORMANT, browser-bound
// challenge and returns a Telegram deep link — it never sends a Telegram
// message itself, so an anonymous caller cannot cause a notification. A
// message is only ever sent once the admin's own verified Telegram account
// opens that link (see lib/admin-access.js#activateFromDeepLink, driven by
// the webhook). This function never grants access by itself.
async function adminAccessRequest(req, res, db) {
  const context = String(req.body && req.body.context || '').slice(0, 200);
  // Rate-limiting/DB-hygiene key only, hashed before it ever reaches SQL
  // (lib/admin-access.js#hashIp). See trustedRateLimitIp() above.
  const ip = trustedRateLimitIp(req);
  let result;
  try {
    result = await adminAccess.requestAccess(db, { context: context, ip: ip });
  } catch (_) {
    return res.status(200).json({ success: false, error: 'Permintaan akses sementara tidak tersedia.' });
  }

  if (!result || !result.eligible) {
    if (result && (result.reason === 'throttled' || result.reason === 'ip_throttled' || result.reason === 'rate_limited')) {
      return res.status(200).json({ success: false, error: 'Tunggu beberapa saat sebelum mencoba lagi.' });
    }
    return res.status(200).json({ success: false, error: 'Permintaan akses sementara tidak tersedia.' });
  }

  setCookies(res, [buildChalCookie(result.browserBinding)]);
  return res.status(200).json({
    success: true,
    requestRef: result.requestRef,
    expiresAt: result.expiresAt,
    deepLink: result.deepLink
  });
}

// Browser poll. Atomically consumes an approved challenge and issues the
// real admin session in the same request — this is the only place ac_sess is
// ever set from this flow, and only after the server-side RPC confirms the
// challenge was approved by the bound admin's own Telegram account.
async function adminAccessPoll(req, res, db) {
  const requestRef = String(req.body && req.body.requestRef || '').trim();
  const cookies = parseCookies(req);
  const browserBinding = cookies[adminAccess.BINDING_COOKIE_NAME];

  let row;
  try {
    row = await adminAccess.consumeAccess(db, requestRef, browserBinding);
  } catch (_) {
    return res.status(200).json({ success: false, state: 'expired', error: 'Permintaan tidak ditemukan.' });
  }

  const code = (row && row.result_code) || 'not_found';

  if (code === 'pending') {
    return res.status(200).json({ success: true, state: 'pending', expiresAt: row.expires_at });
  }

  if (code === 'ok') {
    const token = createSessionToken({ userId: row.user_id, username: row.username, isAdmin: true });
    if (!token) {
      return res.status(200).json({ success: false, state: 'expired', error: 'Sesi belum tersedia.' });
    }
    setCookies(res, [buildSessionCookie(token), buildClearChalCookie()]);
    // Best-effort only: the challenge is already 'consumed' server-side, so a
    // failed or delayed deletion cannot revalidate it or enable a replay.
    adminAccess.cleanupMessage(createVerifyBot(), row.telegram_chat_id, row.telegram_message_id).catch(function () {});
    return res.status(200).json({ success: true, state: 'approved' });
  }

  if (code === 'denied') {
    return res.status(200).json({ success: false, state: 'denied', error: 'Permintaan ditolak dari Telegram.' });
  }

  return res.status(200).json({ success: false, state: 'expired', error: 'Permintaan sudah tidak berlaku.' });
}

module.exports = async function handler(req, res) {
  const queryAction = req.query && req.query.action;
  if (queryAction === 'telegram-verify-webhook-v3') {
    return handleVerifyWebhook(req, res);
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!isSameOrigin(req)) {
    return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
  }

  const action = String(req.body && req.body.action || '').trim();

  if (action === 'logout') {
    revokeSessionToken(req);
    clearSession(res);
    return res.status(200).json({ success: true });
  }

  const db = getDb();
  if (action !== 'session-status' && !db) {
    return res.status(503).json({ success: false, error: 'Layanan akun belum tersedia.' });
  }

  if (action === 'revoke-all-sessions') {
    const auth = await requireActiveAuthenticatedSession(req, db, { allowUnapproved: true });
    if (!auth.ok) {
      return res.status(auth.status || 401).json({ success: false, error: auth.error || 'Sesi tidak valid.' });
    }
    const revoked = await setSessionRevokedAt(db, auth.user.id);
    if (!revoked.ok) {
      return res.status(503).json({ success: false, error: 'Gagal mencabut seluruh sesi.' });
    }
    try {
      await db.from('app_users').update({ devices: [] }).eq('id', auth.user.id);
    } catch (_) {}
    revokeSessionToken(req);
    clearSession(res);
    return res.status(200).json({
      success: true,
      revoked_at: revoked.timestamp || new Date().toISOString(),
      message: 'Semua sesi perangkat telah dicabut.'
    });
  }

  try {
    if (action === 'session-status') return await sessionStatus(req, res, db);
    if (action === 'request-password-reset') return await requestPasswordReset(req, res, db);
    if (action === 'complete-password-reset') return await completePasswordReset(req, res, db);
    if (action === 'admin-access-request') return await adminAccessRequest(req, res, db);
    if (action === 'admin-access-poll') return await adminAccessPoll(req, res, db);

    return res.status(400).json({
      success: false,
      error: 'Gunakan alur pemulihan password melalui Telegram.'
    });
  } catch (_) {
    return res.status(500).json({ success: false, error: 'Terjadi gangguan pada layanan akun.' });
  }
};

module.exports.__test = {
  secretsMatch,
  hashesMatch,
  validUsername,
  validPasswordHash
};
