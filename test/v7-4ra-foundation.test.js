'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const UI_FILES = [
  'public/landing.html',
  'public/auth.html',
  'public/public-support.html',
  'public/app.html',
  'public/css/tokens.css',
  'public/css/motion.css',
  'public/css/app-shell.css',
  'public/css/landing.css',
  'public/css/auth.css',
  'public/js/icons.js',
  'public/js/motion-controller.js',
  'public/js/sizing-engine.js',
  'public/js/landing.js',
  'public/js/auth-public.js',
  'public/js/app.js',
  'public/css/financial-workspace.css',
  'public/css/chart-workstation.css',
  'public/js/vendor-loader.js',
  'public/js/chart/timeframe-utils.js',
  'public/js/chart/indicators-engine.js',
  'public/js/chart/patterns-engine.js',
  'public/js/chart/drawing-engine.js',
  'public/js/chart/workstation-controller.js',
  'public/js/modules/dashboard-desk.js',
  'public/js/modules/screener-workspace.js',
  'public/js/modules/stock-ai-panel.js'
];

test('4R-A UI files & NOTICE contain zero forbidden strings, zero em-dashes, and zero external CDNs', () => {
  const notice = read('NOTICE');
  assert.doesNotMatch(notice, /\bV7\b/i, 'NOTICE must not mention V7');
  assert.match(notice, /Kaleksanan Barqi Aji Massani/, 'NOTICE must retain Apache-2.0 Sec 4(d) trawangan attribution');
  assert.equal((notice.match(/\u2014/g) || []).length, 0, 'NOTICE must not contain em-dash');

  for (const rel of UI_FILES) {
    const src = read(rel);
    assert.equal((src.match(/\u2014/g) || []).length, 0, rel + ' contains em-dash U+2014');
    assert.doesNotMatch(src, /\bV7\b/i, rel + ' contains forbidden V7 string');
    assert.doesNotMatch(src, /\bSSOT\b/, rel + ' leaks internal SSOT term');
    assert.doesNotMatch(src, /\bKloter\s*3R/i, rel + ' leaks internal Kloter label');
    assert.doesNotMatch(src, /#000000\b/i, rel + ' contains forbidden pure black #000000');

    // Only safe self-links or official Telegram bot URL allowed in UI files (ignoring CSS comment attribution if any)
    const urls = src.match(/https?:\/\/[^\s'"<>)]+/g) || [];
    for (const u of urls) {
      assert.ok(
        u.startsWith('https://t.me/AutoCuanVerificationBot') || u.includes('w3.org/2000/svg'),
        rel + ' contains unexpected external URL: ' + u
      );
    }
  }
});

test('4R-A removes simulator buttons and non-existent Phase 3R prototype endpoints', () => {
  const landingHtml = read('public/landing.html');
  const landingJs = read('public/js/landing.js');
  const authHtml = read('public/auth.html');
  const authJs = read('public/js/auth-public.js');
  const pubSup = read('public/public-support.html');
  const appHtml = read('public/app.html');
  const appJs = read('public/js/app.js');

  assert.match(landingHtml, /\/fonts\/ac-fonts\.css/);
  assert.doesNotMatch(landingHtml, /href="\/bantuan"/);
  assert.match(landingJs, /\/api\/landing-snapshot/);
  assert.match(landingJs, /\/api\/chart\?ticker=BBCA/);
  assert.match(landingJs, /\/api\/sektor/);
  assert.doesNotMatch(landingJs, /\/api\/public\/landing-summary/);

  assert.doesNotMatch(authHtml, /simBotVerifyBtn|simBotResult/);
  assert.match(authHtml, /id="regUsername"/);
  assert.match(authHtml, /id="regEmail"/);
  assert.match(authJs, /\/api\/login-user/);
  assert.match(authJs, /\/api\/register-user/);
  assert.match(authJs, /\/api\/reset-password/);
  assert.doesNotMatch(authJs, /\/api\/auth\/(login|register|session|logout)/);

  assert.doesNotMatch(pubSup, /\/api\/public-support\/inquiry/);

  assert.match(appHtml, /js\/modules\/dashboard-desk\.js/);
  assert.match(appHtml, /js\/modules\/screener-workspace\.js/);
  assert.match(appHtml, /js\/modules\/stock-ai-panel\.js/);
  assert.match(appHtml, /chart-workstation\.css/);
  assert.match(appHtml, /financial-workspace\.css/);
  assert.doesNotMatch(appHtml, /contextLensStrip|reportIssueContextBtn/);
  assert.match(appJs, /\/api\/reset-password/);
  assert.match(appJs, /\/api\/health/);
  assert.match(appJs, /\/api\/market\/eod-status/);
  assert.match(appJs, /\/api\/sector-hot\?action=stocks-search/);
  assert.doesNotMatch(appJs, /\/api\/fixtures\//);
});

test('4R-A & CP-R1 route rewrites serve V7 shells across all public & legacy workspace routes without legacy fallbacks', () => {
  const srv = read('tools/local-dev-server.js');
  const vercel = JSON.parse(read('vercel.json'));
  assert.match(srv, /'\/':\s*'\/landing\.html'/);
  assert.match(srv, /'\/index\.html':\s*'\/landing\.html'/);
  assert.match(srv, /'\/masuk':\s*'\/auth\.html'/);
  assert.match(srv, /'\/login':\s*'\/auth\.html'/);
  assert.match(srv, /'\/daftar':\s*'\/auth\.html'/);
  assert.match(srv, /'\/reset-password':\s*'\/auth\.html'/);
  assert.match(srv, /'\/bantuan-publik':\s*'\/public-support\.html'/);
  assert.match(srv, /'\/app':\s*'\/app\.html'/);
  assert.match(srv, /pathname === '\/register'/);
  assert.match(srv, /has\('token'\)/);
  for (const wsRoute of ['/dashboard', '/screener', '/watchlist', '/portofolio', '/analisis-saham', '/bandarmologi', '/pattern-radar', '/admin', '/admin-console']) {
    assert.ok(new RegExp(`'${wsRoute}':\\s*'\\/app\\.html'`).test(srv), 'local-dev-server must map ' + wsRoute + ' -> /app.html');
    const vr = (vercel.rewrites || []).find((r) => r.source === wsRoute);
    assert.equal(vr && vr.destination, '/app.html', 'vercel.json must map ' + wsRoute + ' -> /app.html');
  }
  assert.equal((vercel.rewrites || []).find((r) => r.source === '/')?.destination, '/landing.html');
  assert.doesNotMatch(srv, /fs\.readFileSync\([^)]*'index\.html'/);

  const authJs = read('public/js/auth-public.js');
  assert.match(authJs, /function sanitizeSafeNextUrl/);
  assert.match(read('public/js/landing.js'), /navigateProtectedFromLanding/);
  assert.match(read('public/js/app.js'), /PATH_ROUTE_MAP/);
});

test('4R-A self-hosted vendors exclude AGPL-3.0 pinets and load expected UMD libraries', () => {
  for (const v of [
    'public/vendor/floating-ui.core.umd.min.js',
    'public/vendor/floating-ui.dom.umd.min.js',
    'public/vendor/tabbable.umd.min.js',
    'public/vendor/focus-trap.umd.min.js',
    'public/vendor/motion-mini.min.js'
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, v)), 'Missing vendor file: ' + v);
  }
  assert.equal(fs.existsSync(path.join(ROOT, 'public/vendor/pinets.min.js')), false);
});

test('ARA-01 regression: local-dev-server never authenticates unauthenticated /app as budi/ADMIN without preview context', async () => {
  const http = require('node:http');
  const net = require('node:net');
  const os = require('node:os');
  const { spawn } = require('node:child_process');

  const port = await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
  });

  const runnerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autocuan-ara01-'));
  const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'local-dev-server.js')], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      PORT: String(port),
      HOST: '127.0.0.1',
      NODE_ENV: 'test',
      AUTO_CUAN_RUNNER_DIR: runnerDir,
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      SESSION_SECRET: 'ara01-regression-secret-0123456789abcdef'
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const postJson = (urlPath, payload, extraHeaders) => new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: urlPath,
      method: 'POST',
      headers: Object.assign({
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        Origin: 'http://127.0.0.1:' + port,
        Referer: 'http://127.0.0.1:' + port + '/app'
      }, extraHeaders || {})
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (_) {}
        resolve({ status: res.statusCode, text, json });
      });
    });
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });

  try {
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch('http://127.0.0.1:' + port + '/app');
        if (r.status === 200) break;
      } catch (_) {}
      await new Promise((r) => setTimeout(r, 150));
    }

    const ses = await postJson('/api/reset-password', { action: 'session-status' });
    assert.equal(Boolean(ses.json && ses.json.success), false, 'session-status must NOT succeed unauthenticated on /app');
    assert.equal(ses.text.includes('budi'), false, 'session-status must NOT expose budi unauthenticated');
    assert.equal(ses.text.includes('admin-budi-id'), false, 'session-status must NOT expose admin-budi-id unauthenticated');

    const prof = await postJson('/api/reset-password', { action: 'account-profile' });
    assert.equal(prof.status, 401, 'account-profile must fail closed 401 without cookie');
    assert.equal(Boolean(prof.json && prof.json.success), false);
    assert.equal(prof.text.includes('budi'), false);

    // Explicit preview context keeps working for legacy preview routes
    const prevSes = await postJson('/api/reset-password', { action: 'session-status' }, {
      Referer: 'http://127.0.0.1:' + port + '/preview/dashboard',
      'X-AutoCuan-Preview': '1'
    });
    assert.equal(prevSes.status, 200);
    assert.equal(prevSes.json && prevSes.json.success, true);
    assert.equal(prevSes.json && prevSes.json.username, 'budi');
  } finally {
    try { child.kill(); } catch (_) {}
    fs.rmSync(runnerDir, { recursive: true, force: true });
  }
});
