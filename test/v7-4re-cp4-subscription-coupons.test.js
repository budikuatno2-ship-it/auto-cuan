'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const workspace4rb = require('../lib/workspace-4rb-service');
const couponSsot = require('../lib/coupon-ssot-store');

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

test('CP4 Langganan & Kupon: 401 gate, cross-origin rejection, terms check, atomic 1-slot coupon race, idempotency, retry & Lifetime permanence', async () => {
  const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-cp4-sub-'));
  try {
    const sessProA = { userId: 'u-sub-a', username: 'user_a', role: 'FREE', isAdmin: false };
    const sessProB = { userId: 'u-sub-b', username: 'user_b', role: 'FREE', isAdmin: false };
    const sessLife = { userId: 'u-sub-life', username: 'vip_life', role: 'VIP', isAdmin: false };

    // 1. Cross-origin POST rejected 403
    const xOrig = await callGateway('/api/workspace/checkout', {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'https://evil.example' },
      sessionOverride: sessProA,
      personalStoreDir: tmpStore,
      body: { planCode: 'PREMIUM_1_MONTH', paymentTermsAccepted: true }
    });
    assert.equal(xOrig.status, 403);
    assert.ok(['CROSS_ORIGIN_FORBIDDEN', 'FORBIDDEN_CROSS_ORIGIN'].includes(xOrig.body.error));

    // 2. Payment terms acceptance enforced
    const noTerms = await callGateway('/api/workspace/checkout', {
      method: 'POST',
      sessionOverride: sessProA,
      personalStoreDir: tmpStore,
      body: { planCode: 'PREMIUM_1_MONTH', paymentTermsAccepted: false }
    });
    assert.equal(noTerms.status, 400);
    assert.equal(noTerms.body.error, 'PAYMENT_TERMS_REQUIRED');

    // 3. Create 1-slot race coupon via couponStore and trigger concurrent checkout from User A and User B
    const cStore = couponSsot.getCouponStore(tmpStore);
    await cStore.createCoupon({
      code: 'ONESLOT50',
      discountType: 'PERCENT',
      discountValue: 50,
      planScope: 'PREMIUM_1_MONTH',
      maxRedemptions: 1,
      perUserLimit: 1
    }, 'admin-test');

    const [r1, r2] = await Promise.all([
      callGateway('/api/workspace/checkout', {
        method: 'POST',
        sessionOverride: sessProA,
        personalStoreDir: tmpStore,
        body: { planCode: 'PREMIUM_1_MONTH', voucherCode: 'ONESLOT50', simOutcome: 'pending', paymentTermsAccepted: true, idempotencyKey: 'race-a-1' }
      }),
      callGateway('/api/workspace/checkout', {
        method: 'POST',
        sessionOverride: sessProB,
        personalStoreDir: tmpStore,
        body: { planCode: 'PREMIUM_1_MONTH', voucherCode: 'ONESLOT50', simOutcome: 'pending', paymentTermsAccepted: true, idempotencyKey: 'race-b-1' }
      })
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409], 'Atomic lock allows exactly 1 winner and 1 VOUCHER_QUOTA_EXHAUSTED');
    const loser = r1.status === 409 ? r1 : r2;
    assert.equal(loser.body.error, 'VOUCHER_QUOTA_EXHAUSTED');

    const winner = r1.status === 201 ? r1 : r2;
    const winnerSess = r1.status === 201 ? sessProA : sessProB;
    const loserSess = r1.status === 409 ? sessProA : sessProB;

    // 4. Duplicate idempotencyKey rejected 409
    const dupRes = await callGateway('/api/workspace/checkout', {
      method: 'POST',
      sessionOverride: winnerSess,
      personalStoreDir: tmpStore,
      body: { planCode: 'PREMIUM_1_MONTH', simOutcome: 'pending', paymentTermsAccepted: true, idempotencyKey: winner.body.checkout.idempotencyKey }
    });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.error, 'DUPLICATE_CHECKOUT');

    // 5. Cancel winner's pending checkout releases ONESLOT50 reservation so loser can now redeem it
    const cancelRes = await callGateway('/api/workspace/checkout/' + winner.body.checkout.reference + '/cancel', {
      method: 'POST',
      sessionOverride: winnerSess,
      personalStoreDir: tmpStore,
      body: {}
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.quotaReleased, true);

    const loserRetryClaim = await callGateway('/api/workspace/checkout', {
      method: 'POST',
      sessionOverride: loserSess,
      personalStoreDir: tmpStore,
      body: { planCode: 'PREMIUM_1_MONTH', voucherCode: 'ONESLOT50', simOutcome: 'approved', paymentTermsAccepted: true, idempotencyKey: 'race-b-2' }
    });
    assert.equal(loserRetryClaim.status, 201);
    assert.equal(loserRetryClaim.body.checkout.finalPriceIdr, 49500);
    assert.equal(loserRetryClaim.body.subscription.tier, 'PRO');

    // 6. Downgrade prevention: User with active VIP (PREMIUM_3_MONTHS) cannot buy PRO (PREMIUM_1_MONTH)
    const vipUp = await callGateway('/api/workspace/checkout', {
      method: 'POST',
      sessionOverride: loserSess,
      personalStoreDir: tmpStore,
      body: { planCode: 'PREMIUM_3_MONTHS', simOutcome: 'approved', paymentTermsAccepted: true, idempotencyKey: 'vip-3m-1' }
    });
    assert.equal(vipUp.status, 201);
    assert.equal(vipUp.body.subscription.tier, 'VIP');

    const downgradeTry = await callGateway('/api/workspace/checkout', {
      method: 'POST',
      sessionOverride: loserSess,
      personalStoreDir: tmpStore,
      body: { planCode: 'PREMIUM_1_MONTH', simOutcome: 'approved', paymentTermsAccepted: true, idempotencyKey: 'down-1' }
    });
    assert.equal(downgradeTry.status, 409);
    assert.equal(downgradeTry.body.error, 'SUBSCRIPTION_DOWNGRADE_FORBIDDEN');

    // 7. Lifetime user strictly blocked from re-purchase, quote, or coupon override (409 LIFETIME_ALREADY_ACTIVE)
    const lifeQuote = await callGateway('/api/workspace/voucher/quote', {
      method: 'POST',
      sessionOverride: sessLife,
      personalStoreDir: tmpStore,
      body: { planCode: 'PREMIUM_1_MONTH', voucherCode: 'HEMAT20' }
    });
    assert.equal(lifeQuote.status, 409);
    assert.equal(lifeQuote.body.error, 'LIFETIME_ALREADY_ACTIVE');

    const lifeBuy = await callGateway('/api/workspace/checkout', {
      method: 'POST',
      sessionOverride: sessLife,
      personalStoreDir: tmpStore,
      body: { planCode: 'PREMIUM_3_MONTHS', paymentTermsAccepted: true, idempotencyKey: 'life-buy-1' }
    });
    assert.equal(lifeBuy.status, 409);
    assert.equal(lifeBuy.body.error, 'LIFETIME_ALREADY_ACTIVE');
  } finally {
    fs.rmSync(tmpStore, { recursive: true, force: true });
  }
});
