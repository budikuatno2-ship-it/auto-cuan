'use strict';

// Server-side signed-session helper for admin authorization.
//
// Uses ONLY Node's built-in `crypto` (no dependency). Sessions are stateless,
// HMAC-SHA256 signed tokens delivered via an HttpOnly cookie. The token is
// versioned so the format can be rotated later.
//
// SECURITY NOTES:
// - The signing key comes exclusively from process.env.SESSION_SECRET and is
//   never exposed to the client or logged.
// - Missing SESSION_SECRET => no session can be created or verified (fail-closed):
//   admin endpoints will reject with 401. There is NO insecure fallback secret.
// - This module never logs the cookie, token, signature, password, device id,
//   or the secret.

const crypto = require('crypto');
const {
  isTruthyFlag,
  resolveAccountRole,
  isAdminAccount,
  isMissingColumnError
} = require('./account-role');

const SESSION_COOKIE_NAME = 'ac_sess';
const TOKEN_VERSION = 'v1';
// ~10 hours (within the required 8-12h window).
const SESSION_MAX_AGE_SECONDS = 10 * 60 * 60;
const REVOKED_MAP_SYMBOL = Symbol.for('autocuan.revokedSessionTokensV1');
const MAX_REVOKED_ENTRIES = 10000;

function getRevokedStore() {
  if (!globalThis[REVOKED_MAP_SYMBOL]) {
    globalThis[REVOKED_MAP_SYMBOL] = new Map();
  }
  return globalThis[REVOKED_MAP_SYMBOL];
}

function pruneRevokedStore(store, nowSec) {
  for (const [k, expSec] of store.entries()) {
    if (!Number.isFinite(expSec) || expSec <= nowSec) {
      store.delete(k);
    }
    if (store.size <= MAX_REVOKED_ENTRIES) break;
  }
  if (store.size > MAX_REVOKED_ENTRIES) {
    const excess = store.size - MAX_REVOKED_ENTRIES;
    let count = 0;
    for (const k of store.keys()) {
      store.delete(k);
      count += 1;
      if (count >= excess) break;
    }
  }
}

function tokenDigest(token) {
  return 'sha:' + crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function revokeSessionToken(reqOrToken) {
  try {
    let rawToken = null;
    if (typeof reqOrToken === 'string') {
      rawToken = reqOrToken;
    } else if (reqOrToken && reqOrToken.headers) {
      rawToken = parseCookies(reqOrToken)[SESSION_COOKIE_NAME] || null;
    }
    if (!rawToken) return false;
    const verified = verifySessionToken(rawToken);
    const store = getRevokedStore();
    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = (verified.valid && verified.payload && Number.isFinite(verified.payload.exp))
      ? verified.payload.exp
      : nowSec + SESSION_MAX_AGE_SECONDS;
    if (verified.valid && verified.payload && typeof verified.payload.jti === 'string' && verified.payload.jti) {
      store.set('jti:' + verified.payload.jti, expSec);
    }
    store.set(tokenDigest(rawToken), expSec);
    pruneRevokedStore(store, nowSec);
    return true;
  } catch (_) {
    return false;
  }
}

function isTokenRevoked(rawToken, payload) {
  const store = getRevokedStore();
  if (store.size === 0) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (rawToken) {
    const dKey = tokenDigest(rawToken);
    const dExp = store.get(dKey);
    if (dExp !== undefined) {
      if (dExp > nowSec) return true;
      store.delete(dKey);
    }
  }
  if (payload && typeof payload.jti === 'string' && payload.jti) {
    const jKey = 'jti:' + payload.jti;
    const jExp = store.get(jKey);
    if (jExp !== undefined) {
      if (jExp > nowSec) return true;
      store.delete(jKey);
    }
  }
  return false;
}

function clearRevokedSessionsForTest() {
  getRevokedStore().clear();
}

function isProduction() {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
}

// Returns the configured secret, or null when unset (fail-closed).
function getSessionSecret() {
  const s = process.env.SESSION_SECRET;
  return (typeof s === 'string' && s.length > 0) ? s : null;
}

function b64urlEncode(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecodeToString(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(String(str).replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
}

// Non-reversible representation of a device id (used only as an optional signal).
function hashDeviceId(deviceId) {
  if (!deviceId) return null;
  return crypto.createHash('sha256').update(String(deviceId)).digest('hex').slice(0, 32);
}

function sign(signingInput, secret) {
  return b64urlEncode(crypto.createHmac('sha256', secret).update(signingInput).digest());
}

// Create a signed session token. Returns null when no secret is configured
// (caller must treat this as "no session issued" — fail-closed).
function createSessionToken(input, opts) {
  const secret = getSessionSecret();
  if (!secret) return null;
  const issuedAtMs = (opts && Number.isFinite(opts.issuedAtMs)) ? Math.floor(opts.issuedAtMs) : Date.now();
  const nowSec = Math.floor(issuedAtMs / 1000);
  const maxAge = (opts && opts.maxAgeSeconds) || SESSION_MAX_AGE_SECONDS;
  const payload = {
    uid: String(input.userId),
    un: String(input.username || '').toLowerCase(),
    adm: input.isAdmin === true,
    iat: nowSec,
    iatMs: issuedAtMs,
    exp: nowSec + maxAge,
    jti: crypto.randomBytes(12).toString('hex')
  };
  const dvh = hashDeviceId(input.deviceId);
  if (dvh) payload.dvh = dvh;
  if (input.deviceId) payload.dev = String(input.deviceId);

  const payloadB64 = b64urlEncode(JSON.stringify(payload));
  const signingInput = TOKEN_VERSION + '.' + payloadB64;
  const sig = sign(signingInput, secret);
  return TOKEN_VERSION + '.' + payloadB64 + '.' + sig;
}

// Verify a token. Returns { valid:true, payload } or { valid:false, reason }.
// Reasons are coarse and safe to log server-side; the token itself is never logged.
function verifySessionToken(token) {
  const secret = getSessionSecret();
  if (!secret) return { valid: false, reason: 'no_secret' };
  if (!token || typeof token !== 'string') return { valid: false, reason: 'missing' };

  const parts = token.split('.');
  if (parts.length !== 3) return { valid: false, reason: 'malformed' };
  const [version, payloadB64, sig] = parts;
  if (version !== TOKEN_VERSION) return { valid: false, reason: 'bad_version' };

  const expectedSig = sign(version + '.' + payloadB64, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  // timingSafeEqual requires equal lengths; unequal length => tampered.
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'bad_signature' };
  }

  let payload;
  try {
    payload = JSON.parse(b64urlDecodeToString(payloadB64));
  } catch (e) {
    return { valid: false, reason: 'bad_payload' };
  }

  if (!payload || typeof payload !== 'object') return { valid: false, reason: 'bad_payload' };
  if (typeof payload.uid !== 'string' || payload.uid.length === 0) return { valid: false, reason: 'bad_fields' };
  if (typeof payload.un !== 'string') return { valid: false, reason: 'bad_fields' };
  if (typeof payload.adm !== 'boolean') return { valid: false, reason: 'bad_fields' };
  if (typeof payload.iat !== 'number' || typeof payload.exp !== 'number') return { valid: false, reason: 'bad_fields' };

  const nowSec = Math.floor(Date.now() / 1000);
  // A token may never outlive the server's normal session window. This also
  // rejects structurally valid, signed-but-malformed payloads if the format is
  // ever used by another issuer incorrectly.
  if (!Number.isSafeInteger(payload.iat) || !Number.isSafeInteger(payload.exp) ||
      payload.iat > nowSec + 60 ||
      payload.exp - payload.iat > SESSION_MAX_AGE_SECONDS) {
    return { valid: false, reason: 'bad_times' };
  }
  if (payload.exp <= nowSec) return { valid: false, reason: 'expired' };
  if (payload.exp <= payload.iat) return { valid: false, reason: 'bad_times' };

  return { valid: true, payload };
}

// Parse the Cookie header into a plain object. Never logs the header.
function parseCookies(req) {
  const header = req && req.headers && req.headers.cookie;
  const out = {};
  if (!header || typeof header !== 'string') return out;
  header.split(';').forEach(function (pair) {
    const idx = pair.indexOf('=');
    if (idx < 0) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) out[k] = v;
  });
  return out;
}

function getSession(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  const result = verifySessionToken(token);
  if (!result.valid) return null;
  if (isTokenRevoked(token, result.payload)) return null;
  return result.payload;
}

function getDefaultSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  try {
    const { createClient } = require('@supabase/supabase-js');
    return createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  } catch (_) {
    return null;
  }
}

async function fetchAccountForSession(req, supabase, uid) {
  if (req && req._acAccountLookupCache && req._acAccountLookupCache.has(String(uid))) {
    return req._acAccountLookupCache.get(String(uid));
  }

  const runLookup = async () => {
    let res = await supabase
      .from('app_users')
      .select('id, username, role, is_blocked, is_approved, session_revoked_at')
      .eq('id', uid)
      .maybeSingle();
    if (res && res.error && isMissingColumnError(res.error)) {
      res = await supabase
        .from('app_users')
        .select('id, username, is_blocked, is_approved')
        .eq('id', uid)
        .maybeSingle();
    }
    return res;
  };

  const promise = runLookup();
  if (req && typeof req === 'object') {
    if (!req._acAccountLookupCache) req._acAccountLookupCache = new Map();
    req._acAccountLookupCache.set(String(uid), promise);
  }
  return promise;
}

async function verifyActiveSession(req, supabaseOrOpts, maybeOpts) {
  let supabase = supabaseOrOpts;
  let opts = maybeOpts || {};
  if (supabaseOrOpts && typeof supabaseOrOpts.from !== 'function') {
    opts = supabaseOrOpts;
    supabase = opts.supabase || null;
  }

  const requireAdmin = opts.requireAdmin === true;
  const allowUnapproved = opts.allowUnapproved !== false && !requireAdmin;
  const allowMissingConfig = opts.allowMissingConfig === true && process.env.NODE_ENV !== 'production';

  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  const verified = verifySessionToken(token);
  if (!verified.valid) {
    return {
      ok: false,
      status: 401,
      code: 'SESSION_INVALID',
      error: 'Autentikasi diperlukan.'
    };
  }
  const session = verified.payload;
  if (isTokenRevoked(token, session)) {
    return {
      ok: false,
      status: 401,
      code: 'SESSION_REVOKED',
      error: 'Sesi telah dicabut. Silakan masuk kembali.'
    };
  }
  if (requireAdmin && session.adm !== true) {
    return { ok: false, status: 403, code: 'ADMIN_REQUIRED', error: 'Akses admin ditolak.' };
  }

  const db = supabase || getDefaultSupabaseClient();
  if (!db || typeof db.from !== 'function') {
    if (allowMissingConfig && !process.env.SUPABASE_URL && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const fallbackRole = session.adm === true ? 'admin' : 'member';
      return {
        ok: true,
        session,
        user: { id: String(session.uid), username: String(session.un || '').toLowerCase(), role: fallbackRole, isAdmin: session.adm === true },
        account: null
      };
    }
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      error: 'Layanan verifikasi sesi sedang tidak tersedia.'
    };
  }

  let dbRes;
  try {
    dbRes = await fetchAccountForSession(req, db, session.uid);
  } catch (_) {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      error: 'Layanan verifikasi sesi sedang tidak tersedia.'
    };
  }

  if (!dbRes || dbRes.error) {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      error: 'Layanan verifikasi sesi sedang tidak tersedia.'
    };
  }

  const account = dbRes.data;
  if (!account) {
    return { ok: false, status: 401, code: 'SESSION_INVALID', error: 'Sesi tidak valid.' };
  }

  const signedUn = String(session.un || '').trim().toLowerCase();
  const storedUn = String(account.username || '').trim().toLowerCase();
  if (!signedUn || storedUn !== signedUn) {
    return { ok: false, status: 401, code: 'SESSION_MISMATCH', error: 'Sesi tidak valid.' };
  }

  if (isTruthyFlag(account.is_blocked)) {
    revokeSessionToken(token);
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_BLOCKED',
      error: 'Akun sedang diblokir.',
      account
    };
  }

  if (account.session_revoked_at) {
    const revokedMs = Date.parse(account.session_revoked_at);
    const issuedMs = Number.isFinite(session.iatMs) ? session.iatMs : (session.iat * 1000);
    if (Number.isFinite(revokedMs) && issuedMs <= revokedMs) {
      return {
        ok: false,
        status: 401,
        code: 'SESSION_REVOKED',
        error: 'Sesi telah dicabut. Silakan masuk kembali.'
      };
    }
  }

  if (!allowUnapproved && account.is_approved !== true) {
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_NOT_APPROVED',
      error: 'Akun belum di-approve admin.',
      account
    };
  }

  const resolvedRole = resolveAccountRole(account);
  const adminOk = isAdminAccount(account);
  if (requireAdmin && (!adminOk || session.adm !== true)) {
    return { ok: false, status: 403, code: 'ADMIN_REQUIRED', error: 'Akses admin ditolak.' };
  }

  return {
    ok: true,
    session,
    user: {
      id: String(account.id),
      username: storedUn,
      role: resolvedRole,
      isAdmin: adminOk && session.adm === true
    },
    account
  };
}

async function requireActiveAuthenticatedSession(req, supabase, opts) {
  return verifyActiveSession(req, Object.assign({}, opts || {}, { supabase, requireAdmin: false }));
}

async function requireActiveAdminSession(req, supabase, opts) {
  return verifyActiveSession(req, Object.assign({}, opts || {}, { supabase, requireAdmin: true, allowUnapproved: false }));
}

function resolveSupabaseFromEnv() {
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

/**
 * Drop-in active session + DB account check for legacy admin routes that keep
 * synchronous requireAdminSession(req) for contract compatibility.
 */
async function requireActiveAdminLegacy(req, supabaseOpt, opts) {
  const db = supabaseOpt !== undefined ? supabaseOpt : resolveSupabaseFromEnv();
  return requireActiveAdminSession(req, db, Object.assign({ allowMissingConfig: true }, opts || {}));
}

async function requireActiveUserLegacy(req, supabaseOpt, opts) {
  const db = supabaseOpt !== undefined ? supabaseOpt : resolveSupabaseFromEnv();
  return requireActiveAuthenticatedSession(req, db, Object.assign({ allowMissingConfig: true, allowUnapproved: false }, opts || {}));
}

async function setSessionRevokedAt(supabase, userId, isoTimestamp) {
  if (!supabase || typeof supabase.from !== 'function' || !userId) return { ok: false };
  const stamp = isoTimestamp || new Date().toISOString();
  const res = await supabase
    .from('app_users')
    .update({ session_revoked_at: stamp })
    .eq('id', userId);
  if (res && res.error && isMissingColumnError(res.error)) {
    return { ok: true, skippedPreMigrationColumn: true };
  }
  return { ok: !(res && res.error), error: res && res.error ? res.error : null, timestamp: stamp };
}

// Require any authenticated session. Returns { ok, session } or { ok:false, status, error }.
function requireAuthenticatedSession(req) {
  const session = getSession(req);
  if (!session) return { ok: false, status: 401, error: 'Autentikasi diperlukan.' };
  return { ok: true, session };
}

// Require a session whose server-signed admin flag is true.
function requireAdminSession(req) {
  const session = getSession(req);
  if (!session) return { ok: false, status: 401, error: 'Autentikasi diperlukan.' };
  if (session.adm !== true) return { ok: false, status: 403, error: 'Akses admin ditolak.' };
  return { ok: true, session };
}

// Same-origin protection for state-changing requests. Rejects only when an
// Origin/Referer is present AND its host differs from the request Host. When
// neither header is available we do not block (SameSite=Strict still applies).
function isSameOrigin(req) {
  const headers = (req && req.headers) || {};
  const host = headers.host;
  if (!host) return true; // cannot determine; rely on SameSite cookie
  const candidate = headers.origin || headers.referer || headers.referrer;
  if (!candidate) return true; // no cross-origin signal; rely on SameSite cookie
  try {
    const u = new URL(candidate);
    return u.host === host;
  } catch (e) {
    return false; // malformed origin/referer on a state-changing request => reject
  }
}

function cookieFlags() {
  const flags = ['Path=/', 'HttpOnly', 'SameSite=Strict'];
  if (isProduction()) flags.push('Secure');
  return flags;
}

// Build the Set-Cookie value carrying the session token.
function buildSessionCookie(token, opts) {
  const maxAge = (opts && opts.maxAgeSeconds) || SESSION_MAX_AGE_SECONDS;
  return SESSION_COOKIE_NAME + '=' + token + '; ' + cookieFlags().join('; ') + '; Max-Age=' + maxAge;
}

// Build the Set-Cookie value that clears the session (Max-Age=0).
function buildClearCookie() {
  return SESSION_COOKIE_NAME + '=; ' + cookieFlags().join('; ') + '; Max-Age=0';
}

module.exports = {
  SESSION_COOKIE_NAME,
  TOKEN_VERSION,
  SESSION_MAX_AGE_SECONDS,
  isProduction,
  getSessionSecret,
  hashDeviceId,
  createSessionToken,
  verifySessionToken,
  parseCookies,
  getSession,
  requireAuthenticatedSession,
  requireAdminSession,
  verifyActiveSession,
  requireActiveAuthenticatedSession,
  requireActiveAdminSession,
  requireActiveAdminLegacy,
  requireActiveUserLegacy,
  revokeSessionToken,
  clearRevokedSessionsForTest,
  setSessionRevokedAt,
  isSameOrigin,
  buildSessionCookie,
  buildClearCookie
};

// Restricted, purpose-bound session for pending-account subscription onboarding.
// It deliberately has a different cookie name, payload shape, and HMAC domain
// from ac_sess, so it can never be accepted by normal application authorization.
const ONBOARDING_COOKIE_NAME = 'ac_onboard';
const ONBOARDING_PURPOSE = 'subscription_onboarding';
const ONBOARDING_MAX_AGE_SECONDS = 15 * 60;
function onboardingSign(input, secret) { return b64urlEncode(crypto.createHmac('sha256', secret).update('ac-onboarding-v1.' + input).digest()); }
function createOnboardingSessionToken(input, opts) {
  const secret = getSessionSecret(); if (!secret) return null;
  const now = Math.floor(Date.now() / 1000), maxAge = (opts && opts.maxAgeSeconds) || ONBOARDING_MAX_AGE_SECONDS;
  const payload = { uid: String(input.userId), un: String(input.username || '').toLowerCase(), typ: ONBOARDING_PURPOSE, iat: now, exp: now + maxAge };
  const encoded = b64urlEncode(JSON.stringify(payload));
  return 'ob1.' + encoded + '.' + onboardingSign('ob1.' + encoded, secret);
}
function verifyOnboardingSessionToken(token) {
  const secret = getSessionSecret(); if (!secret || typeof token !== 'string') return { valid:false };
  const parts=token.split('.'); if(parts.length!==3 || parts[0]!=='ob1') return { valid:false };
  const expected=onboardingSign(parts[0]+'.'+parts[1],secret), a=Buffer.from(parts[2]), b=Buffer.from(expected);
  if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return { valid:false };
  let p; try { p=JSON.parse(b64urlDecodeToString(parts[1])); } catch (_) { return {valid:false}; }
  const now=Math.floor(Date.now()/1000);
  if(!p || p.typ!==ONBOARDING_PURPOSE || typeof p.uid!=='string' || typeof p.un!=='string' || !Number.isSafeInteger(p.iat) || !Number.isSafeInteger(p.exp) || p.exp<=p.iat || p.exp-p.iat>ONBOARDING_MAX_AGE_SECONDS || p.iat>now+60 || p.exp<=now) return {valid:false};
  return {valid:true,payload:p};
}
function getOnboardingSession(req) { const r=verifyOnboardingSessionToken(parseCookies(req)[ONBOARDING_COOKIE_NAME]); return r.valid?r.payload:null; }
function buildOnboardingCookie(token) { return ONBOARDING_COOKIE_NAME+'='+token+'; '+cookieFlags().join('; ')+'; Max-Age='+ONBOARDING_MAX_AGE_SECONDS; }
function buildClearOnboardingCookie() { return ONBOARDING_COOKIE_NAME+'=; '+cookieFlags().join('; ')+'; Max-Age=0'; }
module.exports.ONBOARDING_COOKIE_NAME=ONBOARDING_COOKIE_NAME;
module.exports.ONBOARDING_PURPOSE=ONBOARDING_PURPOSE;
module.exports.ONBOARDING_MAX_AGE_SECONDS=ONBOARDING_MAX_AGE_SECONDS;
module.exports.createOnboardingSessionToken=createOnboardingSessionToken;
module.exports.verifyOnboardingSessionToken=verifyOnboardingSessionToken;
module.exports.getOnboardingSession=getOnboardingSession;
module.exports.buildOnboardingCookie=buildOnboardingCookie;
/** Enforce fail-closed HTTP session/admin check for direct API handlers. */
async function enforceHttpAuth(req, res, opts = {}) {
  const auth = await verifyActiveSession(req, {
    requireAdmin: opts.requireAdmin === true,
    allowUnapproved: opts.allowUnapproved === true,
    allowMissingConfig: true
  });
  if (auth && auth.ok) return auth;
  const code = (auth && auth.status) || 401;
  const body = JSON.stringify({ success: false, code: (auth && auth.code) || 'UNAUTHENTICATED', error: (auth && auth.error) || 'Autentikasi diperlukan.' });
  if (res) {
    res.statusCode = code;
    if (typeof res.setHeader === 'function') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    }
    if (typeof res.end === 'function') res.end(body);
  }
  return null;
}

module.exports.enforceHttpAuth=enforceHttpAuth;
module.exports.buildClearOnboardingCookie=buildClearOnboardingCookie;
