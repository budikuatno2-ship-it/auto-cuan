'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const passwordCredential = require('../lib/password-credential');
const adminDeviceApproval = require('../lib/admin-device-approval');

async function deriveV65DigestHex(rawText) {
  const { webcrypto } = crypto;
  const buf = await webcrypto.subtle.digest('SHA-256', Buffer.from(String(rawText) + '_autocuan_salt_2024', 'utf8'));
  return Buffer.from(buf).toString('hex');
}

test('CP-A1: auth-public.js uses _autocuan_salt_2024 prehash across login, register, and reset-password', async () => {
  const authJs = fs.readFileSync(path.join(ROOT, 'public/js/auth-public.js'), 'utf8');
  assert.match(authJs, /const PASSWORD_PEPPER\s*=\s*'_autocuan_salt_2024'/);
  assert.match(authJs, /async function sha256HexWithSuffix\(raw,\s*suffix\)/);
  assert.match(authJs, /String\(raw \|\| ''\) \+ String\(suffix \|\| ''\)/);
  assert.match(authJs, /async function hashPassword\(/);
  assert.match(authJs, /return sha256HexWithSuffix\(raw,\s*PASSWORD_PEPPER\)/);
  assert.doesNotMatch(authJs, /sha256Hex\(/);

  // Verify all three auth submission flows use hashPassword(...)
  assert.equal((authJs.match(/hashPassword\(/g) || []).length >= 4, true);

  // Confirm compatibility against both V6.5 k1 scrypt and legacy 64-hex stored credentials
  const clientHash = await deriveV65DigestHex('UjiKompatibilitasV65#2026');
  const k1Stored = passwordCredential.protectClientHash(clientHash);
  assert.equal(passwordCredential.verifyStoredCredential(k1Stored, clientHash).ok, true);
  assert.equal(passwordCredential.verifyStoredCredential(clientHash, clientHash).ok, true);
  assert.equal(passwordCredential.verifyStoredCredential(clientHash, clientHash).needsUpgrade, true);
});

test('CP-A2: register.html and bot-register.js align with _autocuan_salt_2024 client prehash', () => {
  const regHtml = fs.readFileSync(path.join(ROOT, 'public/register.html'), 'utf8');
  const botRegJs = fs.readFileSync(path.join(ROOT, 'api/bot-register.js'), 'utf8');
  assert.match(regHtml, /'_autocuan_salt_2024'/);
  assert.match(botRegJs, /'_autocuan_salt_2024'/);
});

test('CP-A3: auth.html and auth-public.js handle DEVICE_APPROVAL_PENDING polling', () => {
  const authHtml = fs.readFileSync(path.join(ROOT, 'public/auth.html'), 'utf8');
  const authJs = fs.readFileSync(path.join(ROOT, 'public/js/auth-public.js'), 'utf8');
  assert.match(authHtml, /id="loginDeviceApprovalPanel"/);
  assert.match(authHtml, /id="deviceApprovalCountdown"/);
  assert.match(authHtml, /id="cancelDeviceApprovalBtn"/);
  assert.match(authJs, /DEVICE_APPROVAL_PENDING/);
  assert.match(authJs, /\/api\/login-user\?action=device-approval-status&token=/);
});

test('CP-A4: checkDeviceApprovalStatus syncs cross-process Supabase approval when memory store is pending', async () => {
  adminDeviceApproval.clearMemoryStoreForTesting();
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'test-session-secret-0123456789abcdef';

  let dbStatus = 'pending';
  const dbRows = new Map();
  const mockSupabase = {
    from(table) {
      let filterCol = null;
      let filterVal = null;
      const chain = {
        select() { return chain; },
        eq(c, v) { filterCol = c; filterVal = v; return chain; },
        async insert(row) {
          if (table === 'admin_device_approvals') dbRows.set(row.token, Object.assign({}, row));
          return { data: row, error: null };
        },
        async maybeSingle() {
          if (table === 'admin_device_approvals' && filterCol === 'token') {
            const r = dbRows.get(filterVal);
            return { data: r ? Object.assign({}, r, { status: dbStatus }) : null, error: null };
          }
          return { data: null, error: null };
        }
      };
      return chain;
    }
  };

  const created = await adminDeviceApproval.createDeviceApprovalRequest(
    { supabase: mockSupabase, bot: { sendMessage: async () => ({ message_id: 1 }) } },
    { userId: 'u-budi', username: 'budi', deviceId: 'dev_new', userAgent: 'Chrome/130' }
  );

  // Initially pending in both memory and DB
  const headers1 = {};
  const res1 = { setHeader(k, v) { headers1[k] = v; } };
  const poll1 = await adminDeviceApproval.checkDeviceApprovalStatus(created.token, res1, { supabase: mockSupabase });
  assert.equal(poll1.status, 'pending');

  // Simulate another PM2 process (autocuan-verify-bot) approving in Supabase
  dbStatus = 'approved';
  const headers2 = {};
  const res2 = { setHeader(k, v) { headers2[k] = v; } };
  const poll2 = await adminDeviceApproval.checkDeviceApprovalStatus(created.token, res2, { supabase: mockSupabase });
  assert.equal(poll2.status, 'approved');
  assert.equal(poll2.isAdmin, true);
  assert.match(String(headers2['Set-Cookie'] || ''), /ac_sess=/);

  adminDeviceApproval.clearMemoryStoreForTesting();
});
