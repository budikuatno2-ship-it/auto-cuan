'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO = path.resolve(__dirname, '..');
const IndEngine = require(path.join(REPO, 'public/js/chart/indicators-engine.js'));

function loadSanitizeSafeNextUrl() {
  const src = fs.readFileSync(path.join(REPO, 'public/js/auth-public.js'), 'utf8');
  const start = src.indexOf('function sanitizeSafeNextUrl(raw)');
  assert.ok(start >= 0, 'sanitizeSafeNextUrl must exist in public/js/auth-public.js');
  const end = src.indexOf('\n  }', start);
  assert.ok(end > start, 'sanitizeSafeNextUrl closing brace must exist');
  const fnSrc = src.slice(start, end + 4);
  const sandbox = {};
  vm.runInNewContext(`${fnSrc}; this.fn = sanitizeSafeNextUrl;`, sandbox);
  return sandbox.fn;
}

test('R6F-01: sanitizeSafeNextUrl permits /analisis-saham & internal chart deep-links and blocks open redirects', () => {
  const sanitize = loadSanitizeSafeNextUrl();
  // Allowed routes with query params & fragments
  assert.equal(sanitize('/analisis-saham'), '/analisis-saham');
  assert.equal(sanitize('/analisis-saham?ticker=BBCA&tf=1W'), '/analisis-saham?ticker=BBCA&tf=1W');
  assert.equal(sanitize('/analisis?ticker=TLKM&tf=1H'), '/analisis?ticker=TLKM&tf=1H');
  assert.equal(sanitize('/app?ticker=BBRI#analisis-saham'), '/app?ticker=BBRI#analisis-saham');
  assert.equal(sanitize('/chart?ticker=UNVR&tf=15m'), '/chart?ticker=UNVR&tf=15m');
  assert.equal(sanitize('/admin-console'), '/admin-console');

  // Open redirect & injection vectors must fail closed to /app
  for (const evil of [
    '',
    'https://evil.example/app',
    'http://127.0.0.1:9999/analisis-saham',
    '//evil.example/analisis-saham',
    '/\\evil.example',
    '/analisis-saham@evil.com',
    'javascript:alert(1)',
    '/analisis-saham%0d%0aSet-Cookie:x=1',
    '/unknown-external-redirect?url=https://evil.example',
    'https://evil.example/analisis-saham'
  ]) {
    assert.equal(sanitize(evil), '/app', `Expected fail-closed /app for ${evil}`);
  }
});

test('R6F-02: Mathematical indicator independent reference parity, warmup, missing-bar safety & extreme values', () => {
  const approx = (a, b, eps = 1e-6) => {
    assert.ok(Number.isFinite(a) && Number.isFinite(b), `Expected finite numbers, got ${a} and ${b}`);
    assert.ok(Math.abs(a - b) <= eps, `Expected ${a} ~= ${b} (diff=${Math.abs(a - b)})`);
  };

  // 1. SMA & EMA independent arithmetic + custom parameter override
  const closes = [100, 110, 120, 130, 140, 150];
  const sma3 = IndEngine.sma(closes, 3);
  assert.deepEqual(sma3, [null, null, 110, 120, 130, 140]);

  const ema3 = IndEngine.ema(closes, 3);
  const k = 2 / (3 + 1);
  const refEma3 = (100 + 110 + 120) / 3;
  const refEma4 = refEma3 * (1 - k) + 130 * k;
  const refEma5 = refEma4 * (1 - k) + 140 * k;
  assert.equal(ema3[0], null);
  assert.equal(ema3[1], null);
  approx(ema3[2], refEma3);
  approx(ema3[3], refEma4);
  approx(ema3[4], refEma5);

  // Missing bar inside series must NOT abort trailing EMA bars or leak NaN
  const gapped = [100, 110, 120, null, 140, 150];
  const emaGapped = IndEngine.ema(gapped, 3);
  assert.equal(emaGapped[3], null);
  assert.ok(Number.isFinite(emaGapped[4]) && Number.isFinite(emaGapped[5]), 'EMA recovers cleanly after missing bar');

  // 2. Wilder RSI exact recursive check + missing-bar NaN guard + extreme spikes
  const up = Array.from({ length: 20 }, (_, i) => 1000 + i * 25);
  const dn = Array.from({ length: 20 }, (_, i) => 2000 - i * 25);
  const flat = Array.from({ length: 20 }, () => 5000);
  assert.equal(IndEngine.rsi(up, 14)[13], null);
  approx(IndEngine.rsi(up, 14)[14], 100);
  approx(IndEngine.rsi(dn, 14)[14], 0);
  approx(IndEngine.rsi(flat, 14)[14], 50);

  const gappedRsi = IndEngine.rsi([100, 102, 101, 103, 105, null, 108, 110, 112], 3);
  assert.equal(gappedRsi[5], null);
  assert.ok(Number.isFinite(gappedRsi[8]), 'RSI must not propagate NaN after missing close');

  // 3. Bollinger exact population stdev
  const bb = IndEngine.bollinger([10, 20, 30, 40], 4, 2);
  const std4 = Math.sqrt((15 * 15 + 5 * 5 + 5 * 5 + 15 * 15) / 4);
  approx(bb.mid[3], 25);
  approx(bb.upper[3], 25 + 2 * std4);
  approx(bb.lower[3], 25 - 2 * std4);

  // 4. Wilder ATR + Missing-bar safety + extreme values (1e8)
  const bars = [];
  for (let i = 0; i < 60; i++) {
    const c = 1e6 + Math.sin(i / 4) * 50000 + i * 1000;
    bars.push({
      time: 1761958800 + Math.floor(i / 6) * 86400 + (i % 6) * 3600,
      open: c - 2000,
      high: c + 8000,
      low: c - 8000,
      close: c,
      volume: 1e7 + i * 10000
    });
  }
  const atrSeries = IndEngine.atr(bars, 14);
  assert.equal(atrSeries[13], null);
  assert.ok(Number.isFinite(atrSeries[14]) && atrSeries[14] > 0);
  const barsWithHole = bars.slice();
  barsWithHole[22] = { time: bars[22].time, open: null, high: null, low: null, close: null, volume: null };
  const atrHole = IndEngine.atr(barsWithHole, 14);
  assert.equal(atrHole[22], null);
  assert.ok(Number.isFinite(atrHole[30]), 'ATR recovers without NaN poisoning after hole');

  // 5. Intraday vs 1D separation & WIB midnight reset
  const res1D = IndEngine.computeAll(bars, { tf: '1D' });
  const res1H = IndEngine.computeAll(bars, { tf: '1H' });
  assert.equal(res1D.series.vwap_intraday.available, false);
  assert.equal(res1D.series.vwap_intraday.reason, 'INTRADAY_ONLY');
  assert.equal(res1H.series.vwap_intraday.available, true);
  assert.ok(res1H.series.vwap_intraday.resetsCount >= 1);

  // 6. computeAll inactive schema consistency & Deferred bandar_par_f honesty
  const minimal = IndEngine.computeAll(bars, { tf: '1D', activeLayers: new Set(['ema20', 'rsi14']) });
  assert.ok(Array.isArray(minimal.series.supertrend.trend));
  assert.ok(Array.isArray(minimal.series.macd.histogram));
  assert.ok(Array.isArray(minimal.series.adx14.adx));
  assert.equal(minimal.series.bandar_par_f.available, false);
  assert.equal(minimal.series.bandar_par_f.reason, 'DEFERRED_REQUIRES_BROKER_FEED');

  // 7. Bandar LPM missing-bar isolation & VPVR bin sum conservation
  const lpmHole = IndEngine.bandarLpm(barsWithHole, 10);
  assert.equal(lpmHole[22], null);
  assert.ok(Number.isFinite(lpmHole[35]), 'bandarLpm recovers without cumulative NaN poisoning');
  const vpvr = IndEngine.computeVpvr(bars.slice(-20), 20, 70);
  assert.ok(vpvr && vpvr.bins.length === 20);
  assert.ok(vpvr.val <= vpvr.poc && vpvr.poc <= vpvr.vah);
  const totalVolBars = bars.slice(-20).reduce((s, b) => s + b.volume, 0);
  const totalVolBins = vpvr.bins.reduce((s, b) => s + b.vol, 0);
  approx(totalVolBins, totalVolBars, 1e-2);
});


test('R6F-05: Direct API endpoints (/api/pattern-radar, /api/bandarmologi, /api/intel, /api/backtest, /api/fast-bundle) block guest/non-admin fail-closed', async () => {
  const prevSecret = process.env.SESSION_SECRET;
  const prevEnv = process.env.NODE_ENV;
  process.env.SESSION_SECRET = 'test_r6f05_direct_api_auth_secret_32bytes_min';
  process.env.NODE_ENV = 'development';
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    const adminSession = require('../lib/admin-session');
    const proTok = adminSession.createSessionToken({ userId: 'u1', username: 'pro1', role: 'PRO', isAdmin: false, is_approved: true });
    const admTok = adminSession.createSessionToken({ userId: 'budi', username: 'budi', role: 'ADMIN', isAdmin: true, is_approved: true });
    function mockRes() {
      return { statusCode: 200, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { this.body = JSON.stringify(o); return this; }, end(b) { this.body = String(b || ''); } };
    }
    const pr = require('../api/pattern-radar');
    const rGuest = mockRes();
    await pr({ headers: {}, url: '/api/pattern-radar' }, rGuest);
    assert.equal(rGuest.statusCode, 401);

    const rPro = mockRes();
    await pr({ headers: { cookie: `${adminSession.SESSION_COOKIE_NAME}=${proTok}` }, url: '/api/pattern-radar' }, rPro);
    assert.equal(rPro.statusCode, 403);

    for (const rel of ['../api/bandarmologi', '../api/intel', '../api/backtest', '../api/fast-bundle']) {
      const h = require(rel);
      const rg = mockRes();
      await h({ headers: {}, url: '/' }, rg);
      assert.equal(rg.statusCode, 401, `${rel} must block guest with 401`);
    }

    const ldsSrc = fs.readFileSync(path.join(REPO, 'tools', 'local-dev-server.js'), 'utf8');
    assert.ok(!/if\s*\(\s*endpointName\s*===\s*'bandarmologi'\s*\)/.test(ldsSrc), 'local-dev-server must not bypass api/bandarmologi.js auth gate');

    const rAdm = mockRes();
    await pr({ headers: { cookie: `${adminSession.SESSION_COOKIE_NAME}=${admTok}` }, url: '/api/pattern-radar' }, rAdm);
    assert.equal(rAdm.statusCode, 200);
  } finally {
    if (prevSecret !== undefined) process.env.SESSION_SECRET = prevSecret; else delete process.env.SESSION_SECRET;
    if (prevEnv !== undefined) process.env.NODE_ENV = prevEnv; else delete process.env.NODE_ENV;
  }
});
