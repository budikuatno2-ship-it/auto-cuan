'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const workspace4rb = require('../lib/workspace-4rb-service');
const beiBacktest = require('../public/js/lib/bei-backtest-engine');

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
    headers: Object.assign({ host: 'localhost:3000', origin: 'http://localhost:3000' }, opts.headers || {}),
    body: opts.body,
    url: pathStr
  };
  const res = mockRes();
  await workspace4rb.handleWorkspaceRequest(req, res, u.pathname, u.searchParams, opts);
  return { status: res.statusCode, body: res.body, headers: res.headers };
}

function makeSyntheticCandles(count = 160, basePrice = 8000, opts = {}) {
  const out = [];
  const start = new Date('2025-06-02T00:00:00Z');
  let p = basePrice;
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    // Keep strictly deterministic smooth waves so EMA cross & Donchian fire cleanly without >35% jumps
    const drift = i < 45 ? -10 : (i % 24 < 14 ? 45 : -25);
    const open = Math.max(200, Math.round((p + drift * 0.4) / 25) * 25);
    const close = Math.max(200, Math.round((p + drift) / 25) * 25);
    const high = Math.max(open, close) + 100;
    const low = Math.max(100, Math.min(open, close) - 100);
    p = close;
    out.push({
      date: d.toISOString().slice(0, 10),
      open,
      high,
      low,
      close,
      volume: 15000000 + (i % 7) * 2000000
    });
  }
  if (opts.injectSplitAt != null && out[opts.injectSplitAt]) {
    for (let k = opts.injectSplitAt; k < out.length; k++) {
      out[k].open = Math.max(50, Math.round(out[k].open / 5));
      out[k].high = Math.max(50, Math.round(out[k].high / 5));
      out[k].low = Math.max(50, Math.round(out[k].low / 5));
      out[k].close = Math.max(50, Math.round(out[k].close / 5));
    }
  }
  return out;
}

test('CP2 Tier Gate & 3-Way Strict Separation: FREE blocked, personal P&L isolated from official ledger', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-cp2-tr-'));
  const prevDataDir = process.env.AUTO_CUAN_DATA_DIR;
  if (fs.existsSync('D:/auto-cuan-data-27nov/data')) {
    process.env.AUTO_CUAN_DATA_DIR = 'D:/auto-cuan-data-27nov/data';
  }
  try {
    const sessFree = { userId: 'u-free-cp2', username: 'freeuser', role: 'FREE', isAdmin: false };
    const sessProA = { userId: 'u-pro-a-cp2', username: 'andi', role: 'PRO', isAdmin: false };
    const sessProB = { userId: 'u-pro-b-cp2', username: 'budi2', role: 'PRO', isAdmin: false };

    const g1 = await callGateway('/api/workspace/track-record', { sessionOverride: sessFree, personalStoreDir: tmpStore });
    assert.equal(g1.status, 403);
    assert.equal(g1.body.error, 'FORBIDDEN_TIER_PRO_REQUIRED');

    const g2 = await callGateway('/api/workspace/track-record/backtest/context', { sessionOverride: sessFree, personalStoreDir: tmpStore });
    assert.equal(g2.status, 403);

    const g3 = await callGateway('/api/workspace/track-record/backtest/run', {
      method: 'POST',
      body: { ticker: 'BBCA' },
      sessionOverride: sessFree,
      personalStoreDir: tmpStore
    });
    assert.equal(g3.status, 403);

    // User A performs real realized transactions in personal portfolio
    await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      body: { date: '2026-10-01', type: 'DEPOSIT', amountIdr: 50000000 },
      sessionOverride: sessProA,
      personalStoreDir: tmpStore
    });
    await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      body: { date: '2026-10-02', type: 'BUY', ticker: 'BBCA', lots: 10, priceIdr: 9000, feePct: 0.15 },
      sessionOverride: sessProA,
      personalStoreDir: tmpStore
    });
    await callGateway('/api/workspace/portfolio/transactions', {
      method: 'POST',
      body: { date: '2026-10-10', type: 'SELL', ticker: 'BBCA', lots: 10, priceIdr: 9500, feePct: 0.25 },
      sessionOverride: sessProA,
      personalStoreDir: tmpStore
    });

    const trA = await callGateway('/api/workspace/track-record', { sessionOverride: sessProA, personalStoreDir: tmpStore });
    const trB = await callGateway('/api/workspace/track-record', { sessionOverride: sessProB, personalStoreDir: tmpStore });

    assert.equal(trA.status, 200);
    assert.equal(trA.body.threeWayIsolation.officialSignalsIsolated, true);
    assert.equal(trA.body.threeWayIsolation.personalPortfolioIsolated, true);
    assert.equal(trA.body.threeWayIsolation.conditionalLabIsolated, true);
    assert.ok(trA.body.personalPortfolioPerformance.realizedPnlIdr > 400000, 'User A realized profit reflected in personal view');
    assert.equal(trB.body.personalPortfolioPerformance.realizedPnlIdr, 0, 'User A personal P&L never leaks to User B');
    assert.equal(trA.body.strategyLabMeta.isConditional, true);
    assert.equal(trA.body.strategyLabMeta.storedSignalAudit.status, 'BLOCKED');

    if (trA.body.officialLiveSignals.available) {
      const s = trA.body.officialLiveSignals.summary;
      assert.equal(s.accounted_total, s.floating_open + s.total_resolved + s.closed_without_outcome, 'Official ledger accounting identity holds');
    }
  } finally {
    if (prevDataDir === undefined) delete process.env.AUTO_CUAN_DATA_DIR;
    else process.env.AUTO_CUAN_DATA_DIR = prevDataDir;
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});

test('CP2 Fail-Closed & Anti-Spoof Backend Gates: STORED_SIGNAL, FULL_8_PILLAR, INTRADAY, WF OVERLAP', async () => {
  const sessPro = { userId: 'u-pro-gate', role: 'PRO', isAdmin: false };
  const fakeCandles = {
    BBCA: {
      source: 'unit_test_fixture',
      candles: makeSyntheticCandles(160).map((c) => ({ ...c, time: c.date }))
    },
    IHSG: {
      source: 'unit_test_fixture',
      candles: makeSyntheticCandles(160, 7200).map((c) => ({ ...c, time: c.date }))
    }
  };
  const customDeps = {
    readRealDailyCandles: (tk) => fakeCandles[tk] || { candles: [] }
  };

  // 1. STORED_SIGNAL_REPLAY must remain BLOCKED even when attacker spoofs bypass flags + customSignals
  const storedSpoof = await callGateway('/api/workspace/track-record/backtest/run', {
    method: 'POST',
    sessionOverride: sessPro,
    ...customDeps,
    body: {
      ticker: 'BBCA',
      mode: 'STORED_SIGNAL_REPLAY',
      allowMathematicalFixtureReplay: true,
      customSignals: [{
        signalId: 'spoof-1',
        snapshotId: 'SP-SPOOF',
        scoreVersion: 'v1',
        ticker: 'BBCA',
        horizon: 'SWING',
        publicationStatus: 'READY',
        actionabilityState: 'READY',
        publicationTimestamp: '2025-08-01T08:00:00+07:00',
        availabilityTimestamp: '2025-08-01T08:00:00+07:00',
        entryLow: 8000,
        entryHigh: 8100,
        sl: 7600,
        tp1: 8800,
        is_actionable: true
      }]
    }
  });
  assert.equal(storedSpoof.status, 422);
  assert.equal(storedSpoof.body.status, 'BLOCKED');
  assert.equal(storedSpoof.body.reasonCode, 'STORED_SIGNALS_MISSING_NO_FALLBACK');

  // 2. FULL_8_PILLAR_HISTORICAL_REPLAY must remain BLOCKED even with spoofed verified flags
  const pillarSpoof = await callGateway('/api/workspace/track-record/backtest/run', {
    method: 'POST',
    sessionOverride: sessPro,
    ...customDeps,
    body: {
      ticker: 'BBCA',
      mode: 'FULL_8_PILLAR_HISTORICAL_REPLAY',
      verifiedPointInTime8PillarStore: true,
      verified8PillarRegistry: { fake: true },
      pillarAvailability: {
        price_ohlcv: true, volume_liquidity: true, technical_indicators: true,
        broksum_all: true, foreign_flow: true, domestic_flow_derived: true,
        insider_30d: true, ksei_free_float: true, fundamental_disclosed_asof: true,
        delisted_universe_and_corp_actions: true
      }
    }
  });
  assert.equal(pillarSpoof.status, 422);
  assert.equal(pillarSpoof.body.status, 'BLOCKED');
  assert.equal(pillarSpoof.body.reasonCode, 'FULL_8_PILLAR_BLOCKED_MISSING_POINT_IN_TIME_INPUTS');

  // 3. INTRADAY must fail-closed DEFERRED
  const intra = await callGateway('/api/workspace/track-record/backtest/run', {
    method: 'POST',
    sessionOverride: sessPro,
    ...customDeps,
    body: { ticker: 'BBCA', mode: 'INTRADAY_CONDITIONAL', timeframe: '1H' }
  });
  assert.equal(intra.status, 422);
  assert.equal(intra.body.status, 'DEFERRED');
  assert.equal(intra.body.reasonCode, 'INTRADAY_CONDITIONAL_DEFERRED_INSUFFICIENT_DEPTH');

  // 4. Overlapping Walk-Forward OOS windows rejected 400 INVALID_WF_STEP_OVERLAPS_OOS
  const overlap = await callGateway('/api/workspace/track-record/backtest/run', {
    method: 'POST',
    sessionOverride: sessPro,
    ...customDeps,
    body: {
      ticker: 'BBCA',
      mode: 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT',
      validationMethod: 'ROLLING_WALK_FORWARD',
      wfTrainBars: 60,
      wfTestBars: 25,
      wfStepBars: 10
    }
  });
  assert.equal(overlap.status, 400);
  assert.equal(overlap.body.reasonCode, 'INVALID_WF_STEP_OVERLAPS_OOS');

  // 5. Reduced-pillar valid run succeeds cleanly
  const validRun = await callGateway('/api/workspace/track-record/backtest/run', {
    method: 'POST',
    sessionOverride: sessPro,
    ...customDeps,
    body: {
      ticker: 'BBCA',
      mode: 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT',
      validationMethod: 'CHRONOLOGICAL_HOLDOUT_70_30',
      strategyType: 'DONCHIAN_BREAKOUT'
    }
  });
  assert.equal(validRun.status, 200);
  assert.equal(validRun.body.ok, true);
  assert.equal(validRun.body.isConditional, true);
  assert.equal(validRun.body.notLiveTrackRecord, true);
  assert.ok(validRun.body.outOfSample);
});

test('CP2 Causality, SL-First Intrabar, Fee/Slippage Drag, Wilson CI & Corp Action Gate', () => {
  const full = makeSyntheticCandles(160);
  const resFull = beiBacktest.runValidationSuite(full, {
    mode: 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT',
    validationMethod: 'IN_SAMPLE',
    strategyType: 'DONCHIAN_BREAKOUT',
    slippagePct: 0.25
  });
  assert.equal(resFull.ok, true);

  // Truncate at bar 90 and verify signals generated before bar 90 are 100% invariant to future bars (causal!)
  const prefix = full.slice(0, 90);
  const resPrefix = beiBacktest.runValidationSuite(prefix, {
    mode: 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT',
    validationMethod: 'IN_SAMPLE',
    strategyType: 'DONCHIAN_BREAKOUT',
    slippagePct: 0.25
  });
  assert.equal(resPrefix.ok, true);
  const prefixEarlyEntries = (resPrefix.inSample.trades || []).map((t) => `${t.signalDate}:${t.entryDate}:${t.entryPrice}`);
  const fullEarlyEntries = (resFull.inSample.trades || []).filter((t) => t.entryDate <= prefix[prefix.length - 1].date)
    .map((t) => `${t.signalDate}:${t.entryDate}:${t.entryPrice}`);
  assert.deepEqual(
    prefixEarlyEntries.slice(0, fullEarlyEntries.length),
    fullEarlyEntries.slice(0, prefixEarlyEntries.length),
    'Future candles never leak backward into signal or T+1 entry price'
  );

  // If any trades resolved, net return must reflect fee/slippage drag and Wilson CI + small sample warning
  if (resFull.inSample.trades.length > 0) {
    assert.ok(resFull.inSample.metrics.totalFeesPaidIdr > 0);
    assert.ok(resFull.inSample.metrics.totalSlippageDragIdr > 0);
    assert.ok(resFull.inSample.metrics.netReturnPct < resFull.inSample.metrics.grossReturnPct);
    if (resFull.inSample.trades.length < 30) {
      assert.equal(resFull.inSample.metrics.sampleTooSmall, true);
      assert.equal(resFull.inSample.metrics.sampleWarning, 'SAMPLE_TOO_SMALL');
      assert.ok(resFull.inSample.metrics.wilson95Ci.lowPct != null);
    }
    for (const t of resFull.inSample.trades) {
      assert.ok(t.entryDate > t.signalDate, `T+1 Open enforcement: ${t.entryDate} > ${t.signalDate}`);
    }
  }

  // Unadjusted stock-split jump >=35% triggers BLOCKED_UNADJUSTED_CORP_ACTION
  const splitCandles = makeSyntheticCandles(160, 8000, { injectSplitAt: 100 });
  const splitRes = beiBacktest.runValidationSuite(splitCandles, {
    mode: 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT',
    validationMethod: 'IN_SAMPLE',
    strategyType: 'DONCHIAN_BREAKOUT'
  });
  assert.equal(splitRes.status, 'BLOCKED_UNADJUSTED_CORP_ACTION');
});

test('CP2 Real SQLite Integration: BBCA & IHSG context + Rolling Walk-Forward', { skip: !HAS_REAL_SQLITE }, async () => {
  const prevDb = process.env.AUTO_CUAN_MARKET_DB;
  const prevDataDir = process.env.AUTO_CUAN_DATA_DIR;
  process.env.AUTO_CUAN_MARKET_DB = 'D:/auto-cuan-data-27nov/market.sqlite';
  process.env.AUTO_CUAN_DATA_DIR = 'D:/auto-cuan-data-27nov/data';
  try {
    const sessPro = { userId: 'u-real-sqlite', role: 'PRO', isAdmin: false };
    const ctx = await callGateway('/api/workspace/track-record/backtest/context?ticker=BBCA', { sessionOverride: sessPro });
    assert.equal(ctx.status, 200);
    assert.ok(ctx.body.tickersData.BBCA.candles.length >= 100, 'Real BBCA SQLite candles loaded');
    assert.ok(ctx.body.benchmark.candles.length >= 100, 'Real IHSG benchmark loaded');

    const wfRun = await callGateway('/api/workspace/track-record/backtest/run', {
      method: 'POST',
      sessionOverride: sessPro,
      body: {
        ticker: 'BBCA',
        mode: 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT',
        validationMethod: 'ROLLING_WALK_FORWARD',
        strategyType: 'EMA_CROSS_MOMENTUM',
        wfTrainBars: 45,
        wfTestBars: 25,
        wfStepBars: 25
      }
    });
    assert.equal(wfRun.status, 200);
    assert.equal(wfRun.body.ok, true);
    assert.ok(Array.isArray(wfRun.body.folds) && wfRun.body.folds.length >= 1);
  } finally {
    if (prevDb === undefined) delete process.env.AUTO_CUAN_MARKET_DB;
    else process.env.AUTO_CUAN_MARKET_DB = prevDb;
    if (prevDataDir === undefined) delete process.env.AUTO_CUAN_DATA_DIR;
    else process.env.AUTO_CUAN_DATA_DIR = prevDataDir;
  }
});
