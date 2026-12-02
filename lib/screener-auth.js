'use strict';

const crypto = require('node:crypto');
const { verifyActiveSession } = require('./admin-session');
const { resolveEntitlements } = require('./entitlements');

function constantTimeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !b.length) return false;
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) {
    try { crypto.timingSafeEqual(right, right); } catch (_) {}
    return false;
  }
  try { return crypto.timingSafeEqual(left, right); } catch (_) { return false; }
}

function hasValidCronSecret(req) {
  const expected = String(process.env.CRON_SECRET || '').trim();
  if (!expected) return false;
  const headers = (req && req.headers) || {};
  const auth = String(headers.authorization || headers.Authorization || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const xCron = String(headers['x-cron-secret'] || '').trim();
  return constantTimeEquals(bearer, expected) || constantTimeEquals(xCron, expected);
}

function createSupabaseAdminClient() {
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

async function resolveScreenerViewer(req) {
  if (hasValidCronSecret(req)) {
    return { ok: true, authenticated: true, approved: true, premium: true, isAdmin: true, viaCron: true };
  }

  const db = createSupabaseAdminClient();
  const auth = await verifyActiveSession(req, {
    supabase: db,
    requireAdmin: false,
    allowUnapproved: false,
    allowMissingConfig: process.env.NODE_ENV !== 'production'
  });

  if (!auth || !auth.ok) {
    return {
      ok: false,
      authenticated: false,
      approved: false,
      premium: false,
      isAdmin: false,
      status: (auth && auth.status) || 401,
      code: (auth && auth.code) || 'UNAUTHENTICATED',
      error: (auth && auth.error) || 'Autentikasi diperlukan.'
    };
  }

  if (auth.user && auth.user.isAdmin === true) {
    return { ok: true, authenticated: true, approved: true, premium: true, isAdmin: true, user: auth.user };
  }

  let premium = false;
  let entitlement = null;
  if (db && auth.account) {
    try {
      entitlement = await resolveEntitlements(auth.user, auth.account, db);
      premium = Boolean(entitlement && entitlement.premium === true);
    } catch (_) {
      // Fail-closed: entitlement DB lookup failure must never grant paid access.
      premium = false;
    }
  } else if (!db && process.env.NODE_ENV !== 'production') {
    const role = String((auth.user && auth.user.role) || '').toLowerCase();
    premium = ['pro', 'vip', 'lifetime', 'admin'].includes(role);
  }

  return {
    ok: true,
    authenticated: true,
    approved: true,
    premium,
    isAdmin: false,
    user: auth.user,
    entitlement
  };
}

function setPrivateNoStoreHeaders(res) {
  if (!res || typeof res.setHeader !== 'function') return;
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Vary', 'Cookie');
}

module.exports = {
  hasValidCronSecret,
  resolveScreenerViewer,
  setPrivateNoStoreHeaders
};
