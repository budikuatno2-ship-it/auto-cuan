'use strict';

/**
 * Shared Anti-SSRF Guard (BLK-12 hardening).
 * Validates provider URLs synchronously for literal bypass vectors
 * (octal/hex/integer IPv4, IPv6 loopback/ULA/link-local, IPv4-mapped ::ffff:*,
 * CGNAT 100.64.0.0/10, .local/.internal/.localhost) and asynchronously via
 * DNS resolution prior to outbound network requests.
 */

const dns = require('node:dns');

function isBlockedIpv4Tuple(a, b, c, d) {
  const nums = [a, b, c, d];
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT RFC 6598
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function parseIpv4Part(token) {
  const s = String(token || '').trim().toLowerCase();
  if (!s) return NaN;
  if (/^0x[0-9a-f]+$/.test(s)) return Number.parseInt(s, 16);
  if (/^0[0-7]+$/.test(s)) return Number.parseInt(s, 8);
  if (/^\d+$/.test(s)) return Number.parseInt(s, 10);
  return NaN;
}

function isBlockedIpv4Literal(host) {
  const s = String(host || '').trim().toLowerCase();
  if (/^(0x[0-9a-f]+|0[0-7]+|\d+)$/.test(s)) {
    const val = parseIpv4Part(s);
    if (!Number.isFinite(val) || val < 0 || val > 0xffffffff) return true;
    return isBlockedIpv4Tuple((val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff);
  }
  const parts = s.split('.');
  if (parts.length === 4 && parts.every((p) => /^(0x[0-9a-f]+|0[0-7]*|\d+)$/i.test(p))) {
    const nums = parts.map(parseIpv4Part);
    if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    return isBlockedIpv4Tuple(nums[0], nums[1], nums[2], nums[3]);
  }
  return false;
}

function extractMappedIpv4FromIpv6(host) {
  const h = String(host || '').toLowerCase();
  if (!h.startsWith('::ffff:') && !h.startsWith('0:0:0:0:0:ffff:')) return null;
  const tail = h.replace(/^(?:0:){5}ffff:|^::ffff:/, '');
  if (tail.includes('.')) {
    const parts = tail.split('.').map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      return parts;
    }
    return [127, 0, 0, 1];
  }
  const hexGroups = tail.split(':').filter(Boolean);
  if (hexGroups.length === 2 && hexGroups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) {
    const hi = Number.parseInt(hexGroups[0], 16);
    const lo = Number.parseInt(hexGroups[1], 16);
    return [(hi >>> 8) & 0xff, hi & 0xff, (lo >>> 8) & 0xff, lo & 0xff];
  }
  if (hexGroups.length === 1 && /^[0-9a-f]{1,8}$/.test(hexGroups[0])) {
    const val = Number.parseInt(hexGroups[0], 16);
    return [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
  }
  return [127, 0, 0, 1];
}

function isBlockedHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  if (host === '::' || host === '::1' || host === '0:0:0:0:0:0:0:1' || host === '0:0:0:0:0:0:0:0') {
    return true;
  }
  const mappedV4 = extractMappedIpv4FromIpv6(host);
  if (mappedV4) {
    return isBlockedIpv4Tuple(mappedV4[0], mappedV4[1], mappedV4[2], mappedV4[3]);
  }
  if (host.includes(':')) {
    const firstWord = host.split(':')[0] || '0';
    if (/^(fc|fd|fe8|fe9|fea|feb)/i.test(firstWord) || host.startsWith('::ffff:')) {
      return true;
    }
  }
  if (isBlockedIpv4Literal(host)) {
    return true;
  }
  return false;
}

function assertSafeProviderUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { ok: false, error: 'URL provider tidak valid.' };
  }
  let parsed;
  try {
    parsed = new URL(String(rawUrl).trim());
  } catch (_) {
    return { ok: false, error: 'URL provider tidak valid.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Provider harus memakai HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL provider tidak boleh memuat kredensial.' };
  }
  if (isBlockedHost(parsed.hostname)) {
    return { ok: false, error: 'Host provider tidak diizinkan.' };
  }
  return { ok: true, url: parsed.toString().replace(/\/$/, ''), parsed };
}

/**
 * Resolve host DNS records and verify every returned IP is globally routable.
 * Rejects DNS rebinding to private/loopback/link-local/CGNAT targets fail-closed.
 */
async function resolveAndAssertSafeUrl(rawUrl, lookupFn) {
  const safe = assertSafeProviderUrl(rawUrl);
  if (!safe.ok) return safe;

  const host = safe.parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHost(host)) {
    return { ok: false, error: 'Host provider tidak diizinkan.' };
  }

  const resolver = typeof lookupFn === 'function'
    ? lookupFn
    : ((h) => dns.promises.lookup(h, { all: true }));

  let records;
  try {
    records = await resolver(host, { all: true });
  } catch (_) {
    return { ok: false, error: 'Resolusi DNS host provider gagal.' };
  }

  const list = Array.isArray(records) ? records : (records && records.address ? [records] : []);
  if (!list.length) {
    return { ok: false, error: 'Host provider tidak memiliki alamat IP valid.' };
  }
  const resolvedIps = [];
  for (const rec of list) {
    const addr = String(rec && rec.address || '').trim();
    if (!addr || isBlockedHost(addr)) {
      return { ok: false, error: 'Host provider mengarah ke jaringan privat/terlarang.' };
    }
    resolvedIps.push(addr);
  }
  return { ok: true, url: safe.url, host, resolvedIps };
}

/**
 * Execute an HTTPS JSON/text request against an already-validated public URL:
 * - resolves DNS via resolveAndAssertSafeUrl and rejects private/loopback/CGNAT/link-local IPs
 * - pins the socket connection lookup directly to a validated public IP (prevents DNS rebinding)
 * - blocks HTTP redirects (3xx) fail-closed and enforces bounded timeout.
 */
async function safeHttpsRequest(rawUrl, opts = {}) {
  const safe = await resolveAndAssertSafeUrl(rawUrl, opts.lookupFn);
  if (!safe.ok) {
    return { ok: false, status: 400, error: 'SSRF_BLOCKED', message: safe.error };
  }

  if (typeof opts.fetchFn === 'function') {
    const controller = new AbortController();
    const timeoutMs = Math.max(500, Math.min(20000, Number(opts.timeoutMs) || 8000));
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await opts.fetchFn(safe.url, {
        method: opts.method || 'GET',
        headers: opts.headers || {},
        body: opts.body || undefined,
        redirect: 'manual',
        signal: controller.signal
      });
      if (resp.status >= 300 && resp.status < 400) {
        return { ok: false, status: 403, error: 'REDIRECT_BLOCKED', message: 'Redirect HTTPS diblokir oleh kebijakan anti-SSRF.' };
      }
      const text = typeof resp.text === 'function'
        ? await resp.text()
        : (typeof resp.json === 'function' ? JSON.stringify(await resp.json()) : String(resp.text || ''));
      return { ok: resp.ok, status: resp.status, text, url: safe.url, resolvedIps: safe.resolvedIps };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        error: 'NETWORK_ERROR',
        message: err && err.name === 'AbortError' ? 'Permintaan ke provider AI timeout.' : String(err?.message || err)
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const https = require('node:https');
  const netMod = require('node:net');
  const u = new URL(safe.url);
  const pinnedIp = safe.resolvedIps[0];
  const pinnedFamily = netMod.isIP(pinnedIp) === 6 ? 6 : 4;
  const timeoutMs = Math.max(500, Math.min(20000, Number(opts.timeoutMs) || 8000));

  return new Promise((resolve) => {
    const req = https.request({
      protocol: u.protocol,
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method: opts.method || 'GET',
      headers: opts.headers || {},
      servername: u.hostname,
      timeout: timeoutMs,
      lookup: (_host, _options, cb) => cb(null, pinnedIp, pinnedFamily)
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400) {
        res.resume();
        return resolve({
          ok: false,
          status: 403,
          error: 'REDIRECT_BLOCKED',
          message: 'Redirect HTTPS diblokir oleh kebijakan anti-SSRF.'
        });
      }
      let chunks = '';
      res.setEncoding('utf8');
      res.on('data', (c) => {
        if (chunks.length < 1024 * 512) chunks += c;
      });
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode || 502,
          text: chunks,
          url: safe.url,
          resolvedIps: safe.resolvedIps
        });
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error('ETIMEDOUT'));
    });
    req.on('error', (err) => {
      resolve({
        ok: false,
        status: 502,
        error: 'NETWORK_ERROR',
        message: String(err?.message || err)
      });
    });
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

module.exports = {
  isBlockedIpv4Tuple,
  isBlockedIpv4Literal,
  extractMappedIpv4FromIpv6,
  isBlockedHost,
  assertSafeProviderUrl,
  resolveAndAssertSafeUrl,
  safeHttpsRequest
};
