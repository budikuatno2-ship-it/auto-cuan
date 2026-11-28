'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const canonicalTradePlan = require('../lib/canonical-trade-plan');
const fundamentalsAdapter = require('../lib/financial-fundamentals-adapter');
const intradayFetcher = require('../lib/chart-engine/intraday-fetcher');
const workspace4rb = require('../lib/workspace-4rb-service');
const workspace4rc = require('../lib/workspace-4rc-service');
const landingSnapshot = require('../api/landing-snapshot');

const ROOT = path.resolve(__dirname, '..');
const HAS_REAL_SQLITE = fs.existsSync('D:/auto-cuan-data-27nov/market.sqlite');

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { this.body = s ? JSON.parse(s) : null; }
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
  await workspace4rb.handleWorkspaceRequest(req, res, u.pathname, u.searchParams, opts);
  return { status: res.statusCode, body: res.body, headers: res.headers };
}

test('R4C-01: canonical trade plan rejects missing metadata, archive status, bad expiry, ticker/horizon mismatch', () => {
  const baseValidRow = {
    ticker: 'BBCA',
    entry_low: 8000,
    entry_high: 8100,
    sl: 7700,
    tp1: 8700,
    trade_date: '2026-11-27',
    session_date: '2026-11-27',
    publication_status: 'FINAL_EOD',
    publication_timestamp: '2026-11-27T16:15:00+07:00',
    available_at: '2026-11-27T16:15:00+07:00',
    horizon_bucket: 'SHORT_2_5D',
    signal_id: 'SIG-BBCA-1',
    snapshot_id: 'snap-20261127',
    readiness: 'READY',
    is_actionable: true
  };
  const validCandle = { time: '2026-11-27', close: 8050 };

  const active = canonicalTradePlan.evaluateCanonicalPlan(baseValidRow, validCandle, { ticker: 'BBCA', expectedHorizon: 'SHORT_2_5D' });
  assert.equal(active.actionable, true);
  assert.equal(active.actionabilityState, 'ACTIVE');

  // Ticker mismatch
  const rMismatch = canonicalTradePlan.evaluateCanonicalPlan(baseValidRow, validCandle, { ticker: 'BBRI' });
  assert.equal(rMismatch.actionable, false);
  assert.equal(rMismatch.reason, 'TICKER_MISMATCH');

  // Archive-only publication status
  const rArchive = canonicalTradePlan.evaluateCanonicalPlan(
    Object.assign({}, baseValidRow, { publication_status: 'ARCHIVE_ONLY' }),
    validCandle,
    { ticker: 'BBCA' }
  );
  assert.equal(rArchive.actionable, false);
  assert.equal(rArchive.planAvailable, false);
  assert.equal(rArchive.actionabilityState, 'ARCHIVE_ONLY');

  // Missing publication timestamp
  const rNoTs = canonicalTradePlan.evaluateCanonicalPlan(
    Object.assign({}, baseValidRow, { publication_timestamp: null, available_at: null }),
    validCandle,
    { ticker: 'BBCA' }
  );
  assert.equal(rNoTs.actionable, false);
  assert.equal(rNoTs.actionabilityState, 'PLAN_UNAVAILABLE');

  // Expired signal
  const rExpired = canonicalTradePlan.evaluateCanonicalPlan(
    Object.assign({}, baseValidRow, { expires_at: '2026-11-26' }),
    validCandle,
    { ticker: 'BBCA' }
  );
  assert.equal(rExpired.actionable, false);
  assert.equal(rExpired.actionabilityState, 'EXPIRED');

  // Missing or mismatched horizon
  const rHorizon = canonicalTradePlan.evaluateCanonicalPlan(
    baseValidRow,
    validCandle,
    { ticker: 'BBCA', expectedHorizon: 'SWING_7_30D' }
  );
  assert.equal(rHorizon.actionable, false);
  assert.equal(rHorizon.actionabilityState, 'NOT_READY');

  // Invalid latest candle date
  const rBadDate = canonicalTradePlan.evaluateCanonicalPlan(baseValidRow, { time: 'invalid-date', close: 8050 }, { ticker: 'BBCA' });
  assert.equal(rBadDate.actionable, false);
  assert.equal(rBadDate.actionabilityState, 'PRICE_UNVERIFIED');
});

test('R4C-02: TTM computation refuses partial arrays, non-consecutive quarters, YTD double counting, and restatement mismatch', () => {
  // 1. Short 2-element array must NOT become CONSECUTIVE_4Q sum
  const shortTtm = workspace4rc.buildSafeTtmSummary({
    quarterly: {
      periods: ['Q3 2026', 'Q2 2026', 'Q1 2026', 'Q4 2025'],
      income_statement: {
        rows: [{ label: 'Laba Bersih', values: [60, 30] }]
      }
    },
    annual: null
  });
  assert.equal(shortTtm.netIncomeTtm, null);
  assert.equal(shortTtm.ttmMethod, 'UNAVAILABLE');

  // 2. Non-consecutive quarters skip Q4 2025 -> refused for flow sum (ANNUAL_YTD_BRIDGE unavailable without annual)
  const nonConsec = workspace4rc.buildSafeTtmSummary({
    quarterly: {
      periods: ['Q3 2026', 'Q2 2026', 'Q1 2026', 'Q3 2025'],
      income_statement: {
        rows: [{ label: 'Pendapatan Usaha', values: [100, 100, 100, 100] }]
      }
    },
    annual: null
  });
  assert.equal(nonConsec.revenueTtm, null);

  // 3. YTD cumulative decomposition vs annual bridge
  const ytdBridge = workspace4rc.buildSafeTtmSummary({
    quarterly: {
      periods: ['Q2 2026', 'Q1 2026', 'Q2 2025', 'Q1 2025'],
      period_basis: 'YTD_CUMULATIVE',
      currency: 'IDR',
      income_statement: {
        rows: [{ label: 'Laba Bersih', period_basis: 'YTD_CUMULATIVE', values: [250, 110, 200, 90] }]
      }
    },
    annual: {
      periods: ['FY 2025', 'FY 2024'],
      currency: 'IDR',
      income_statement: {
        rows: [{ label: 'Laba Bersih', values: [420, 350] }]
      }
    }
  });
  assert.equal(ytdBridge.ttmMethod, 'ANNUAL_YTD_BRIDGE');
  assert.equal(ytdBridge.netIncomeTtm, 470); // 250 + (420 - 200)

  // 4. Currency incompatibility blocks cross-period Annual+YTD arithmetic
  const mismatchCurr = workspace4rc.buildSafeTtmSummary({
    quarterly: {
      periods: ['Q2 2026', 'Q1 2026', 'Q2 2025', 'Q1 2025'],
      currency: 'USD',
      income_statement: { rows: [{ label: 'Pendapatan Usaha', values: [10, 10, 10, 10] }] }
    },
    annual: {
      periods: ['FY 2025'],
      currency: 'IDR',
      income_statement: { rows: [{ label: 'Pendapatan Usaha', values: [400000] }] }
    }
  });
  assert.equal(mismatchCurr.currencyCompatible, false);
  assert.equal(mismatchCurr.revenueTtm, null);

  // 5. Adapter rejects missing intermediate quarter on EPS TTM while accepting 4 consecutive quarters
  const goodAdapter = fundamentalsAdapter.extractFromRow({
    ticker: 'BBCA',
    financial_statements: {
      quarterly: {
        periods: ['Q3 2026', 'Q2 2026', 'Q1 2026', 'Q4 2025'],
        income_statement: { rows: [{ label: 'Laba per saham dasar (EPS)', values: [50, 40, 30, 20] }] }
      }
    }
  });
  assert.equal(goodAdapter.values.eps, 140);

  const badAdapter = fundamentalsAdapter.extractFromRow({
    ticker: 'TLKM',
    financial_statements: {
      quarterly: {
        periods: ['Q3 2026', 'Q2 2026', 'Q1 2026', 'Q3 2025'],
        income_statement: { rows: [{ label: 'Laba per saham dasar (EPS)', values: [50, 40, 30, 20] }] }
      }
    }
  });
  assert.equal(badAdapter.values.eps, null);
});

test('R4C-03: KSEI Non-Pengendali and missing percentage never falsely classified as Pengendali/controller', () => {
  // Backend helper signature: classifyKseiRole(pct, category, evidenceMeta)
  const rNonCtrl = workspace4rc.classifyKseiRole(1.5, 'Non-Pengendali', { investorName: 'PT Publik' });
  assert.equal(rNonCtrl.entityRole, 'non_controller');
  assert.equal(rNonCtrl.ownershipBracket, 'LT_5');
  assert.equal(rNonCtrl.isController, false);

  const rMissingPct = workspace4rc.classifyKseiRole(null, '', { investorName: 'Entitas Tanpa Pct' });
  assert.equal(rMissingPct.entityRole, 'unknown_holder');
  assert.equal(rMissingPct.ownershipBracket, 'UNKNOWN');
  assert.equal(rMissingPct.isController, false);

  const rCtrl = workspace4rc.classifyKseiRole(54.9, 'Pengendali', { investorName: 'PT Pengendali Utama' });
  assert.equal(rCtrl.entityRole, 'controller');
  assert.equal(rCtrl.isController, true);

  // Frontend UI module check
  const insSrc = fs.readFileSync(path.join(ROOT, 'public/js/modules/intel-broker-insider.js'), 'utf8');
  assert.match(insSrc, /non\[-\\s_\]\?pengendali/i);
  assert.match(insSrc, /unknown_holder/);
});

test('R4C-04 & R4C-05 & R4C-10: Real SQLite Bandarmologi foreignState, full Insider dedup across snapshots, and paginated Sinyal Intelijen', async () => {
  if (!HAS_REAL_SQLITE) return;
  const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };

  // R4C-04: Bandarmologi explicit foreignState & domesticProvenance
  const banBbca = await callGateway('/api/workspace/bandarmologi?ticker=BBCA&period=1H', { sessionOverride: proSess });
  assert.equal(banBbca.status, 200);
  assert.equal(banBbca.body.available, true);
  assert.ok(['PROVEN_NONZERO', 'ZERO_VALUE', 'EMPTY_CONFIRMED', 'NO_FOREIGN_FLOW_PROVEN', 'MISSING', 'ERROR'].includes(banBbca.body.foreignState));
  assert.equal(typeof banBbca.body.domesticProvenance?.nonDuplicateChecked, 'boolean');

  const banMissing = await callGateway('/api/workspace/bandarmologi?ticker=ZZZZ&period=1H', { sessionOverride: proSess });
  assert.equal(banMissing.status, 200);
  assert.equal(banMissing.body.available, false);

  // R4C-05: All arjum_insiders snapshots scanned & deduplicated (> 11,444 latest-only)
  const insAll = await callGateway('/api/workspace/insider?ticker=BBCA&txScope=ALL&txPage=1&txLimit=50', { sessionOverride: proSess });
  assert.equal(insAll.status, 200);
  assert.ok(insAll.body.allTransactionsCount >= 12000, `Expected >= 12000 deduplicated insider tx across snapshots, got ${insAll.body.allTransactionsCount}`);
  assert.equal(insAll.body.txPage, 1);
  assert.ok(insAll.body.txTotalPages > 200);
  assert.ok(insAll.body.rosterTotalPages > 10);

  // R4C-10: Full 953-issuer server-side pagination & query on Sinyal Intelijen
  const intlP2 = await callGateway('/api/workspace/sinyal-intelijen?page=2&limit=100', { sessionOverride: proSess });
  assert.equal(intlP2.status, 200);
  assert.equal(intlP2.body.page, 2);
  assert.ok(intlP2.body.filteredTotal >= 900);
  assert.ok(intlP2.body.totalPages >= 9);
  assert.equal(intlP2.body.tickerSignals.length, 100);

  const intlSearch = await callGateway('/api/workspace/sinyal-intelijen?q=BBCA', { sessionOverride: proSess });
  assert.equal(intlSearch.status, 200);
  assert.ok(intlSearch.body.tickerSignals.some((x) => x.ticker === 'BBCA'));
});

test('R4C-06: landing-snapshot refuses missing readiness or missing entry without lastPrice substitution', () => {
  const res = landingSnapshot.buildThreeHorizonLanding({
    trade_date: '2026-11-27',
    publication_status: 'FINAL_EOD',
    horizons: {
      potensi_besok: {
        top20: [
          { ticker: 'FAKE1', close: 1500, sl: 1400, tp1: 1700 }, // missing status & entry -> must NOT activate!
          { ticker: 'FAKE2', close: 1500, entry_low: 1500, entry_high: 1500, sl: 1400, tp1: 1700, status: 'UNKNOWN' }
        ]
      }
    }
  }, { publication_status: 'FINAL_EOD' }, '2026-11-27');

  assert.equal(res.dt_signals[0].plan_active, false);
  assert.equal(res.dt_signals[0].entry, null);
  assert.equal(res.dt_signals[0].signal_type, 'NOT_READY');
  assert.equal(res.dt_signals[1].plan_active, false);
  assert.equal(res.dt_signals[1].signal_type, 'NOT_READY');
});

test('R4C-08: historical intraday cache fallback preserves isLiveFeed=false and context never substitutes 1D matrix', async () => {
  // Verify archived cache usage when upstream fails
  const cachedRes = await intradayFetcher.fetchIntradayCandles('BBCA', '1H', {
    cacheDir: 'D:/auto-cuan-data-27nov/data/intraday-cache',
    allowArchiveCache: true,
    fetchFn: async () => { throw new Error('OFFLINE_UPSTREAM'); }
  });
  if (fs.existsSync('D:/auto-cuan-data-27nov/data/intraday-cache/BBCA_1H.json')) {
    assert.equal(cachedRes.ok, true);
    assert.equal(cachedRes.availabilityStatus, 'CACHED_HISTORICAL');
    assert.equal(cachedRes.isLiveFeed, false);
    assert.equal(cachedRes.isHistoricalCache, true);
    assert.equal(cachedRes.cacheHit, 'disk_archive');
    assert.ok(cachedRes.candles.length >= 100);
  }

  // Verify Stock AI context returns matrix=null instead of falling back to 1D when intraday unavailable
  const proSess = { userId: 'u-pro', username: 'pro', role: 'PRO', isAdmin: false };
  const ctxRes = await callGateway('/api/workspace/stock-ai/context?ticker=ZZZZ&tf=15m', {
    sessionOverride: proSess,
    fetchFn: async () => ({ ok: false, status: 503, async json() { return {}; } })
  });
  assert.equal(ctxRes.status, 200);
  assert.equal(ctxRes.body.matrix, null);
  assert.equal(ctxRes.body.matrixFallbackReason, 'INTRADAY_15m_UNAVAILABLE');
});

test('R4C-09: Supabase migration proposals have valid UP/DOWN DDL static hygiene (live execution NOT TESTED without PG)', () => {
  const dir = path.join(ROOT, 'supabase/proposals');
  const ups = [
    '20261127_blk01_session_revocation_and_roles.sql',
    '20261127_custom_screener_presets.sql',
    '20261127_user_ai_multi_provider_byok.sql'
  ];
  for (const up of ups) {
    const down = up.replace(/\.sql$/, '.down.sql');
    assert.ok(fs.existsSync(path.join(dir, up)), `Missing UP script ${up}`);
    assert.ok(fs.existsSync(path.join(dir, down)), `Missing DOWN script ${down}`);
    const upSql = fs.readFileSync(path.join(dir, up), 'utf8');
    const downSql = fs.readFileSync(path.join(dir, down), 'utf8');
    assert.match(upSql, /\bBEGIN;/);
    assert.match(upSql, /\bCOMMIT;/);
    assert.match(upSql, /\bIF\s+(NOT\s+)?EXISTS\b/i);
    assert.match(downSql, /\bBEGIN;/);
    assert.match(downSql, /\bCOMMIT;/);
    assert.match(downSql, /\bIF\s+EXISTS\b/i);
    assert.doesNotMatch(upSql, /\bTRUNCATE\b|\bDROP\s+DATABASE\b/i);
  }
});
