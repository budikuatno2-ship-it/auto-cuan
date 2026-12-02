'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const workspaceSvc = require('../lib/workspace-4rb-service');
const workspace4rc = require('../lib/workspace-4rc-service');

const NOV27_DB = 'D:/auto-cuan-data-27nov/market.sqlite';
const NOV27_DATA = 'D:/auto-cuan-data-27nov/data';
const HAS_NOV27 = fs.existsSync(NOV27_DB) && fs.existsSync(NOV27_DATA);

function withTempEnv(pairs, fn) {
  const backup = {};
  for (const [k, v] of Object.entries(pairs)) {
    backup[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, v] of Object.entries(backup)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    });
}

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(s) {
      if (!s) { this.body = null; return; }
      try { this.body = JSON.parse(s); } catch (_) { this.body = s; }
    }
  };
}

async function callGateway(pathStr, opts = {}) {
  const u = new URL(pathStr, 'http://localhost');
  const req = {
    method: opts.method || 'GET',
    headers: Object.assign({ host: 'localhost:3000' }, opts.headers || {}),
    body: opts.body,
    url: pathStr
  };
  const res = mockRes();
  await workspaceSvc.handleWorkspaceRequest(req, res, u.pathname, u.searchParams, opts);
  return { status: res.statusCode, body: res.body, headers: res.headers };
}

test('4R-C Modules A, B, C, D: Sektor Hot, Bandarmologi, Sinyal Intelijen & Broker Hunter with RBAC and Nov 27 data', { skip: !HAS_NOV27 }, async () => {
  await withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, async () => {
    const freeSess = { userId: 'u-free', username: 'free', role: 'FREE', isAdmin: false };
    const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };

    // A. Sektor Hot (open to authenticated tiers)
    const sec = await callGateway('/api/workspace/sector-hot', { sessionOverride: freeSess });
    assert.equal(sec.status, 200);
    assert.equal(sec.body.universeCount, 963);
    assert.ok(sec.body.idxSectors.length >= 10);
    assert.ok(sec.body.groupCount >= 5);
    assert.equal(JSON.stringify(sec.body).includes('NaN'), false);

    // B. Bandarmologi (PRO+, explicit 1H=1 Hari Bursa EOD disclosure, non-synthetic unknown ticker)
    const banFree = await callGateway('/api/workspace/bandarmologi?ticker=BBCA&period=1H', { sessionOverride: freeSess });
    assert.equal(banFree.status, 403);
    const banPro = await callGateway('/api/workspace/bandarmologi?ticker=BBCA&period=5H', { sessionOverride: proSess });
    assert.equal(banPro.status, 200);
    assert.equal(banPro.body.available, true);
    assert.equal(banPro.body.period, '5H');
    assert.match(banPro.body.windowUnitNote, /Hari Bursa EOD/i);
    assert.ok(banPro.body.totalAvailableTickers >= 900);
    const banUnknown = await callGateway('/api/workspace/bandarmologi?ticker=ZXYZ&period=1H', { sessionOverride: proSess });
    assert.equal(banUnknown.status, 200);
    assert.equal(banUnknown.body.available, false);

    // C. Sinyal Intelijen (PRO+)
    const intlFree = await callGateway('/api/workspace/sinyal-intelijen', { sessionOverride: freeSess });
    assert.equal(intlFree.status, 403);
    const intlPro = await callGateway('/api/workspace/sinyal-intelijen', { sessionOverride: proSess });
    assert.equal(intlPro.status, 200);
    assert.ok(intlPro.body.totalEvaluated >= 900);
    assert.equal(JSON.stringify(intlPro.body).includes('NaN'), false);

    // D. Broker Hunter (PRO+, all 77 brokers)
    const bhFree = await callGateway('/api/workspace/broker-hunter?broker=AK&period=1d', { sessionOverride: freeSess });
    assert.equal(bhFree.status, 403);
    const bhPro = await callGateway('/api/workspace/broker-hunter?broker=AK&period=7d', { sessionOverride: proSess });
    assert.equal(bhPro.status, 200);
    assert.ok(bhPro.body.brokers.length >= 70);
    assert.ok(Array.isArray(bhPro.body.data.top_accumulated));
  });
});

test('4R-C Module E: Insider 961 KSEI roster, EFR-09 >=20% vs UBO separation, and deduplicated transactions', { skip: !HAS_NOV27 }, async () => {
  await withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, async () => {
    const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };
    assert.equal(workspace4rc.classifyKseiRole(41.1, null, {}).entityRole, 'major_holder_ge20');
    assert.equal(workspace4rc.classifyKseiRole(54.94, null, { isController: true }).entityRole, 'controller');

    const insBbca = await callGateway('/api/workspace/insider?ticker=BBCA&txScope=TICKER', { sessionOverride: proSess });
    assert.equal(insBbca.status, 200);
    assert.equal(insBbca.body.summary.totalIssuersInRoster, 961);
    assert.equal(insBbca.body.kseiAsOf, '2026-10-30');
    // Must never duplicate repeated snapshot pulls across Nov 26/27 for identical actor/date/action
    const keys = new Set();
    for (const tx of insBbca.body.transactions) {
      const k = `${tx.ticker}|${tx.insider_name}|${tx.date}|${tx.action_type}|${tx.shares_before}|${tx.shares_after}`;
      assert.equal(keys.has(k), false, 'Duplicate insider tx detected: ' + k);
      keys.add(k);
    }

    const insEmpty = await callGateway('/api/workspace/insider?ticker=ZXYZ', { sessionOverride: proSess });
    assert.equal(insEmpty.body.networkDataStatus, 'DATA_UNAVAILABLE');
    assert.equal(insEmpty.body.network.network.nodes.length, 0);
  });
});

test('4R-C Module F & H: Ranking tie handling and Struktur Pasar full 963 pagination + BEI vs KSEI + HSC', { skip: !HAS_NOV27 }, async () => {
  await withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, async () => {
    const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };
    const rk = await callGateway('/api/workspace/ranking?sort=valueM&dir=desc&page=1&limit=50', { sessionOverride: proSess });
    assert.equal(rk.status, 200);
    assert.equal(rk.body.totalCount, 963);
    assert.equal(rk.body.rows.length, 50);

    // Zero .slice(0,80) cap: limit=100 must return full 100 rows cleanly
    const sp100 = await callGateway('/api/workspace/market-structure?limit=100&page=1', { sessionOverride: proSess });
    assert.equal(sp100.status, 200);
    assert.equal(sp100.body.totalIssuers, 963);
    assert.equal(sp100.body.kseiTotalIssuers, 961);
    assert.equal(sp100.body.rows.length, 100);

    // BEI Official override vs KSEI Estimate detail check
    const detMsky = await callGateway('/api/workspace/market-structure/detail?ticker=MSKY', { sessionOverride: proSess });
    assert.equal(detMsky.status, 200);
    assert.equal(detMsky.body.beiOfficial.available, true);
    assert.ok(detMsky.body.kseiEstimate.available);

    const detUnknown = await callGateway('/api/workspace/market-structure/detail?ticker=ZZZZ9', { sessionOverride: proSess });
    assert.equal(detUnknown.status, 404);
  });
});

test('4R-C Module G: Financial normalized equity Miliar Rp, safe TTM CONSECUTIVE_4Q vs TLKM ANNUAL_YTD_BRIDGE, zero substitute', { skip: !HAS_NOV27 }, async () => {
  await withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, async () => {
    const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };

    const finBbca = await callGateway('/api/workspace/financial?ticker=BBCA', { sessionOverride: proSess });
    assert.equal(finBbca.status, 200);
    assert.equal(finBbca.body.dataStatus, 'AVAILABLE');
    assert.equal(finBbca.body.financial.ttm.ttmMethod, 'CONSECUTIVE_4Q');
    // Equity must be in Miliar Rp (~270,000 M), NOT raw Rupiah (270,667,746,000,000 M)
    assert.ok(finBbca.body.financial.equity > 100000 && finBbca.body.financial.equity < 1000000);
    assert.ok(Math.abs(finBbca.body.financial.ttm.revenueTtm - (25173.14 + 24592.25 + 24927.18 + 24671.5)) < 0.05);

    // TLKM misses Q4 2025 in quarterly arrays, so safe TTM bridges FY 2025 - H1 2025 + H1 2026 = 149616
    const finTlkm = await callGateway('/api/workspace/financial?ticker=TLKM', { sessionOverride: proSess });
    assert.equal(finTlkm.status, 200);
    assert.equal(finTlkm.body.financial.ttm.ttmMethod, 'ANNUAL_YTD_BRIDGE');
    assert.equal(finTlkm.body.financial.ttm.revenueTtm, 149616);

    const finMiss = await callGateway('/api/workspace/financial?ticker=ZZZZ9', { sessionOverride: proSess });
    assert.equal(finMiss.body.dataStatus, 'DATA_UNAVAILABLE');
    assert.equal(finMiss.body.financial, null);
  });
});

test('4R-C Module I: Pattern Radar strictly ADMIN-only (403 non-admin) and real 963 historical EOD snapshots', { skip: !HAS_NOV27 }, async () => {
  await withTempEnv({ AUTO_CUAN_MARKET_DB: NOV27_DB, AUTO_CUAN_DATA_DIR: NOV27_DATA }, async () => {
    const freeSess = { userId: 'u-free', username: 'free', role: 'FREE', isAdmin: false };
    const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };
    const admSess = { userId: 'u-adm', username: 'budi', role: 'ADMIN', isAdmin: true };

    assert.equal((await callGateway('/api/workspace/pattern-radar', { sessionOverride: freeSess })).status, 403);
    assert.equal((await callGateway('/api/workspace/pattern-radar', { sessionOverride: proSess })).status, 403);

    const prAdm = await callGateway('/api/workspace/pattern-radar?page=1&limit=20', { sessionOverride: admSess });
    assert.equal(prAdm.status, 200);
    assert.equal(prAdm.body.totalScanned, 963);
    assert.equal(prAdm.body.patterns.length, 20);
    assert.equal(prAdm.body.patterns[0].isHistoricalSnapshot, true);
    assert.equal(prAdm.body.patterns[0].isLiveSignal, false);
    assert.equal(prAdm.body.patterns[0].hasChartFixture, true);
  });
});
