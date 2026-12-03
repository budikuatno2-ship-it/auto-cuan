'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const NOV27_DB = 'D:/auto-cuan-data-27nov/market.sqlite';
const NOV27_DATA = 'D:/auto-cuan-data-27nov/data';
const HAS_NOV27 = fs.existsSync(NOV27_DB) && fs.existsSync(NOV27_DATA);

const workspace4rb = require('../lib/workspace-4rb-service');
const kseiStore = require('../lib/ksei-ownership-store');

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { this.body = s ? JSON.parse(s) : null; }
  };
}

async function callGw(pathStr, opts = {}) {
  const u = new URL(pathStr, 'http://localhost');
  const req = {
    method: opts.method || 'GET',
    headers: Object.assign({ host: 'localhost:3000', origin: 'http://localhost:3000' }, opts.headers || {}),
    body: opts.body,
    url: pathStr
  };
  const res = mockRes();
  await workspace4rb.handleWorkspaceRequest(req, res, u.pathname, u.searchParams, opts);
  return { status: res.statusCode, body: res.body, headers: res.headers };
}

test('V75C-01: quota-state preserves upstreamDailyLimit (e.g. 6063) when upstreamUsedToday === 0 on same WIB date', () => {
  const tmpSb = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-qsb-c-'));
  try {
    fs.mkdirSync(path.join(tmpSb, 'lib'), { recursive: true });
    fs.mkdirSync(path.join(tmpSb, 'data'), { recursive: true });
    fs.mkdirSync(path.join(tmpSb, 'config'), { recursive: true });
    for (const f of ['quota-state.js', 'quota-limit.js', 'quota-config-store.js', 'quota-reservation.js']) {
      const srcPath = path.join(ROOT, 'lib', f);
      if (fs.existsSync(srcPath)) fs.copyFileSync(srcPath, path.join(tmpSb, 'lib', f));
    }
    const sbQs = require(path.join(tmpSb, 'lib', 'quota-state.js'));
    const todayWib = sbQs.getWibDateKey();
    fs.writeFileSync(path.join(tmpSb, 'data', 'quota-state.json'), JSON.stringify({
      date: todayWib,
      currentDateWIB: todayWib,
      localUsedToday: 0,
      usedToday: 0,
      upstreamUsedToday: 0,
      upstreamDailyLimit: 6063,
      effectiveDailyLimit: 6063,
      source: 'sync-quota-state',
      lastSyncAt: '2026-12-03T01:00:00Z'
    }));
    const state = sbQs.readState();
    assert.equal(state.upstreamUsedToday, 0);
    assert.equal(state.upstreamDailyLimit, 6063);
    assert.equal(state.effectiveDailyLimit, 6063);
    assert.equal(state.source, 'sync-quota-state');
  } finally {
    fs.rmSync(tmpSb, { recursive: true, force: true });
  }
});

test('V75C-02: ksei-ownership-store preserves controllerOrAffiliate, normalizes Infrastrucures typo, previews & rolls back KSEI and BEI Free Float', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-ksei-c-'));
  try {
    const kseiSample = [
      {
        ticker: 'WMUU',
        name: 'WIDODO MAKMUR UNGGAS Tbk',
        sector: 'Infrastrucures',
        freeFloat: 47.78,
        investors: [
          { investorName: 'WIDODO MAKMUR PERKASA TBK, PT', investorType: 'Corporate', controllerOrAffiliate: 'CONTROLLER', localForeign: 'D', domicile: 'INDONESIA', totalHoldingShare: 5297794328, percentage: 40.94, change: 0, investorSlug: 'widodo-makmur-perkasa-tbk-pt' },
          { investorName: 'YANTI', investorType: 'Individual', controllerOrAffiliate: null, localForeign: 'D', domicile: 'INDONESIA', totalHoldingShare: 482951400, percentage: 3.73, change: 0.19, investorSlug: 'yanti' }
        ]
      }
    ];
    const meta = kseiStore.saveUploadedOwnership(kseiSample, { filename: 'okt.json', asOf: '2026-10-30', uploadedBy: 'budi' }, tmpRoot);
    assert.equal(meta.ticker_count, 1);
    const loaded = kseiStore.loadActiveOwnership(tmpRoot);
    assert.equal(loaded.items[0].sector, 'Infrastructure');
    assert.equal(loaded.items[0].investors[0].controllerOrAffiliate, 'CONTROLLER');
    assert.equal(loaded.items[0].investors[0].isController, true);
    assert.equal(loaded.items[0].investors[0].investorSlug, 'widodo-makmur-perkasa-tbk-pt');

    // BEI Free Float CSV preview + validation
    const csv = 'ticker,free_float_pct,free_float_source\nWMUU,48.10,BEI Peng-001\nBAD999,120,BadRow\nINVALIDTICKER,25,BadTicker';
    const beiPrev = kseiStore.previewBeiFreeFloatOverride(csv, { asOf: '2026-11-30', source: 'BEI Peng-001' }, tmpRoot);
    assert.equal(beiPrev.ticker_count, 1);
    assert.equal(beiPrev.diff_sample[0].beforeFf, 47.78);
    assert.equal(beiPrev.diff_sample[0].afterFf, 48.1);
    assert.equal(beiPrev.diagnostics.invalidTickerCount, 1);
    assert.equal(beiPrev.diagnostics.invalidValueCount, 1);

    const beiApplied = kseiStore.saveBeiFreeFloatOverride(csv, { asOf: '2026-11-30', source: 'BEI Peng-001', uploadedBy: 'budi' }, tmpRoot);
    assert.equal(beiApplied.applied_count, 1);
    const beiMeta = kseiStore.getBeiOverridesMeta(tmpRoot);
    assert.equal(beiMeta.count, 1);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('V75C-03: Real Nov27 Insider entity resolution (WMUU), Financial completeness, Struktur Pasar reconciliation, and Pattern Radar calibrated scores', { skip: !HAS_NOV27 }, async () => {
  const prevDb = process.env.AUTO_CUAN_MARKET_DB;
  const prevData = process.env.AUTO_CUAN_DATA_DIR;
  process.env.AUTO_CUAN_MARKET_DB = NOV27_DB;
  process.env.AUTO_CUAN_DATA_DIR = NOV27_DATA;
  try {
    const admSess = { userId: 'b9e519bf-c4fa-4c1c-9e78-fce4125aa310', username: 'budi', role: 'ADMIN', isAdmin: true };

    const insWmuu = await callGw('/api/workspace/insider?ticker=WMUU&txScope=TICKER', { sessionOverride: admSess });
    assert.equal(insWmuu.status, 200);
    const nodes = insWmuu.body.network.network.nodes;
    const widodoInvestorNodes = nodes.filter((n) => n.type !== 'emiten_linked' && /WIDODO MAKMUR PERKASA/i.test(n.fullName || ''));
    const pendanaanNodes = nodes.filter((n) => /PENDANAAN EFEK INDONESIA/i.test(n.fullName || ''));
    assert.equal(widodoInvestorNodes.length, 1, 'WIDODO MAKMUR PERKASA must not duplicate across KSEI and insider transactions');
    assert.equal(pendanaanNodes.length, 1, 'PENDANAAN EFEK INDONESIA 12 transactions must unify into 1 actor node');
    assert.ok(pendanaanNodes[0].txCount >= 10);
    assert.ok(insWmuu.body.transactions[0].shares_change !== null, 'shares_change must parse raw.changes_value');
    assert.ok(insWmuu.body.ownershipChanges[0].changePctPoints !== undefined, 'KSEI change stored as changePctPoints');

    // Struktur Pasar WMUU reconciliation & zero Infrastrucures typo
    const spWmuu = await callGw('/api/workspace/market-structure/detail?ticker=WMUU', { sessionOverride: admSess });
    assert.equal(spWmuu.status, 200);
    assert.equal(spWmuu.body.kseiEstimate.freeFloatPct, 47.78);
    assert.equal(spWmuu.body.fundamentalSnapshot.freeFloatPct, 48.83);
    assert.equal(spWmuu.body.reconciliation.hasSnapshotDiff, true);

    const spAll = await callGw('/api/workspace/market-structure?limit=20&page=1', { sessionOverride: admSess });
    assert.equal(spAll.status, 200);
    assert.ok(!spAll.body.sectorBreakdown.some((s) => /^Infrastrucures$/i.test(s.sector)), 'Typo Infrastrucures must be normalized');

    // Financial completeness on BBCA & WMUU
    const finWmuu = await callGw('/api/workspace/financial?ticker=WMUU', { sessionOverride: admSess });
    assert.equal(finWmuu.body.financial.completeness.isPartial, true);
    assert.equal(finWmuu.body.financial.equity, null);
    const finBbca = await callGw('/api/workspace/financial?ticker=BBCA', { sessionOverride: admSess });
    assert.equal(finBbca.body.financial.completeness.isBankSector, true);
    assert.equal(finBbca.body.financial.bvps, 2217.82);

    // Pattern Radar score differentiation (no fixed uniform 90 / 94.2 collapse)
    const pr = await callGw('/api/workspace/pattern-radar?page=1&limit=50', { sessionOverride: admSess });
    assert.equal(pr.status, 200);
    const uniqScores = new Set(pr.body.patterns.map((p) => p.heuristicScore));
    assert.ok(uniqScores.size >= 15, `Expected calibrated continuous pattern scores, got ${uniqScores.size}`);
  } finally {
    if (prevDb === undefined) delete process.env.AUTO_CUAN_MARKET_DB; else process.env.AUTO_CUAN_MARKET_DB = prevDb;
    if (prevData === undefined) delete process.env.AUTO_CUAN_DATA_DIR; else process.env.AUTO_CUAN_DATA_DIR = prevData;
  }
});

test('V75C-04: Admin Console Coupon Supabase SSOT fail-closed & heartbeat online session tracking', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-adm-c-'));
  try {
    const sessPro = { userId: 'u-pro-hb', username: 'protracker', role: 'PRO', isAdmin: false };
    const sessAdm = { userId: 'b9e519bf-c4fa-4c1c-9e78-fce4125aa310', username: 'budi', role: 'ADMIN', isAdmin: true };

    const hbRes = await callGw('/api/workspace/heartbeat', {
      method: 'POST',
      sessionOverride: sessPro,
      personalStoreDir: tmpStore,
      body: { page: '/insider', device: 'Chrome · Desktop' }
    });
    assert.equal(hbRes.status, 200);

    // Mock Supabase DB returning real subscription_vouchers row
    const mockDb = {
      rpcCalls: [],
      async rpc(fn, params) {
        this.rpcCalls.push({ fn, params });
        return { error: null, data: { id: 'v-new-1' } };
      },
      from(table) {
        return {
          _filters: {},
          select() { return this; },
          order() { return this; },
          limit: async () => {
            if (table === 'subscription_vouchers') {
              return {
                error: null,
                data: [{
                  id: 'v-1', code_hint: '9X2K', plan_code: 'PREMIUM_1_MONTH', duration_days: 30,
                  max_redemptions: 100, redemption_count: 5, active: true,
                  expires_at: null, created_at: '2026-11-01T00:00:00Z', revoked_at: null
                }]
              };
            }
            if (table === 'app_users') {
              return { error: null, data: [{ id: sessAdm.userId, username: 'budi', email: 'budi@example.com', is_admin: true, is_blocked: false, is_approved: true }] };
            }
            return { error: null, data: [] };
          },
          eq(k, v) { this._filters[k] = v; return this; },
          maybeSingle: async () => {
            if (table === 'app_users') {
              return { error: null, data: { id: sessAdm.userId, username: 'budi', is_admin: true, is_blocked: false, is_approved: true } };
            }
            return { error: null, data: null };
          }
        };
      }
    };

    const adminWorkspace = require('../lib/admin-workspace-service');
    const callAdm = async (p, method = 'GET', body = null) => {
      const res = mockRes();
      await adminWorkspace.handleAdminConsoleRequest(
        { method, headers: { host: 'localhost:3000', origin: 'http://localhost:3000' }, body, url: p },
        res,
        p,
        new URLSearchParams(),
        sessAdm,
        {
          sendJson(r, code, payload) { r.statusCode = code; r.body = payload; },
          readJsonBody: async (r) => r.body || {},
          resolveDataJson: () => ({ ok: false, data: null }),
          db: mockDb,
          opts: { personalStoreDir: tmpStore, customRootDir: tmpStore },
          getLocalPersonalDir: (o) => o.personalStoreDir,
          readJsonStore: (fp, fb) => (fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : fb),
          writeJsonStore: (fp, obj) => { fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, JSON.stringify(obj, null, 2)); },
          isProduction: false
        }
      );
      return { status: res.statusCode, body: res.body };
    };

    const ov = await callAdm('/api/workspace/admin-console/overview', 'GET');
    assert.equal(ov.status, 200);
    assert.equal(ov.body.canonicalAuthorities.coupons, 'supabase:subscription_vouchers');
    assert.equal(ov.body.coupons.length, 1);
    assert.equal(ov.body.coupons[0].codeHint, '9X2K');
    assert.ok(ov.body.summary.onlineCount >= 1, 'onlineCount must read summary.online_now rather than undefined array.length');
    assert.ok(ov.body.data.onlineUsers.rows.some((u) => u.username === 'protracker'));

    // Create voucher in Supabase mode uses HMAC-SHA256 hash & hint
    const prevPepper = process.env.VOUCHER_CODE_PEPPER;
    process.env.VOUCHER_CODE_PEPPER = 'test-pepper-v75c-secret';
    try {
      const cr = await callAdm('/api/workspace/admin-console/action', 'POST', {
        action: 'create_coupon', code: 'TESTVIP2026', planCode: 'PREMIUM_2_MONTHS', maxRedemptions: 25
      });
      assert.equal(cr.status, 200);
      assert.equal(mockDb.rpcCalls[0].fn, 'create_subscription_voucher');
      assert.equal(mockDb.rpcCalls[0].params.p_voucher_code_hint, '2026');
      assert.equal(mockDb.rpcCalls[0].params.p_duration_days, 60);
      assert.equal(
        mockDb.rpcCalls[0].params.p_voucher_code_hash,
        crypto.createHmac('sha256', 'test-pepper-v75c-secret').update('TESTVIP2026', 'utf8').digest('hex')
      );
    } finally {
      if (prevPepper === undefined) delete process.env.VOUCHER_CODE_PEPPER; else process.env.VOUCHER_CODE_PEPPER = prevPepper;
    }
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});

test('V75C-05: UI hygiene & anti-slop contract across V7.5-C modified frontend modules', () => {
  const uiFiles = [
    'public/js/modules/intel-broker-insider.js',
    'public/js/modules/ranking-financial-structure.js',
    'public/js/modules/sector-bandar.js',
    'public/js/modules/admin-console-workspace.js',
    'public/js/app.js'
  ];
  for (const rel of uiFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!src.includes('\u2014'), `${rel} must not contain U+2014 em-dash`);
  }
  const insUi = fs.readFileSync(path.join(ROOT, 'public/js/modules/intel-broker-insider.js'), 'utf8');
  assert.ok(!insUi.includes('>Uji Kosong<'), 'Production Uji Kosong button must stay removed');
});
