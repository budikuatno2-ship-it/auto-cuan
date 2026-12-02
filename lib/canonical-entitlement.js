'use strict';

/**
 * Canonical Subscription Entitlement Guard & Activation Engine.
 * Enforces tier ranking (FREE < PRO < VIP < ADMIN), active Lifetime immutability,
 * non-downgrade protection, and effective session role resolution.
 */

const TIER_RANK = Object.freeze({
  FREE: 0,
  PRO: 1,
  VIP: 2,
  ADMIN: 3
});

function makeEntitlementError(status, error, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  err.error = error;
  err.extra = extra;
  return err;
}

function isLifetimeActive(sub) {
  if (!sub || typeof sub !== 'object') return false;
  return sub.lifetime === true || String(sub.activePlanCode || '').trim().toUpperCase() === 'LIFETIME';
}

function isSubscriptionExpired(sub, nowMs = Date.now()) {
  if (!sub || typeof sub !== 'object') return true;
  if (isLifetimeActive(sub)) return false;
  const tier = String(sub.tier || 'FREE').trim().toUpperCase();
  if (tier === 'FREE') return false;
  if (!sub.expiresAt) return false;
  const expMs = Date.parse(sub.expiresAt);
  if (!Number.isFinite(expMs)) return false;
  return expMs <= nowMs;
}

function resolveEffectiveTier(sub, nowMs = Date.now()) {
  if (isLifetimeActive(sub)) return 'VIP';
  if (!sub || typeof sub !== 'object') return 'FREE';
  const rawTier = String(sub.tier || 'FREE').trim().toUpperCase();
  if (TIER_RANK[rawTier] == null) return 'FREE';
  if (rawTier === 'FREE') return 'FREE';
  if (isSubscriptionExpired(sub, nowMs)) return 'FREE';
  return rawTier;
}

function validateCheckoutEntitlementEligibility(currentSub, plan, couponSnapshot = null, nowMs = Date.now()) {
  const prev = currentSub && typeof currentSub === 'object' ? currentSub : {};
  if (isLifetimeActive(prev)) {
    throw makeEntitlementError(
      409,
      'LIFETIME_ALREADY_ACTIVE',
      'Akun sudah memiliki paket Lifetime aktif dan dilindungi dari pembelian ulang, perubahan durasi, atau downgrade (berlaku dengan maupun tanpa kupon).'
    );
  }

  const currentTier = resolveEffectiveTier(prev, nowMs);
  const currentRank = TIER_RANK[currentTier] ?? 0;

  if (couponSnapshot && couponSnapshot.discountType === 'TRIAL_FREE' && currentRank >= TIER_RANK.PRO) {
    throw makeEntitlementError(
      409,
      'ACTIVE_PAID_SUBSCRIPTION_NO_TRIAL',
      `Akun sudah memiliki paket ${currentTier} aktif; kupon trial gratis tidak dapat menimpa langganan aktif.`
    );
  }

  const targetTier = plan && (plan.code === 'LIFETIME' || couponSnapshot?.discountType === 'LIFETIME_FREE')
    ? 'VIP'
    : String(plan?.tier || 'PRO').trim().toUpperCase();
  const targetRank = TIER_RANK[targetTier] ?? 1;

  if (targetRank < currentRank) {
    throw makeEntitlementError(
      409,
      'SUBSCRIPTION_DOWNGRADE_FORBIDDEN',
      `Tidak dapat menurunkan tier aktif (${currentTier}) ke paket ${targetTier} saat langganan lebih tinggi masih aktif.`
    );
  }
}

function computeSubscriptionActivation(prevSub, plan, couponSnapshot, nowMs = Date.now()) {
  validateCheckoutEntitlementEligibility(prevSub, plan, couponSnapshot, nowMs);

  const prev = prevSub && typeof prevSub === 'object' ? prevSub : {};
  const prevExpMs = prev.expiresAt ? Date.parse(prev.expiresAt) : 0;
  const startMs = Number.isFinite(prevExpMs) && prevExpMs > nowMs ? prevExpMs : nowMs;

  if (couponSnapshot && couponSnapshot.discountType === 'TRIAL_FREE') {
    const days = Number(couponSnapshot.trialDays || couponSnapshot.discountValue || 14);
    const expiresAt = new Date(startMs + days * 24 * 60 * 60 * 1000).toISOString();
    return {
      tier: 'PRO',
      activePlanCode: plan.code,
      status: 'ACTIVE',
      lifetime: false,
      trialState: 'trial_active',
      expiresAt,
      updatedAt: new Date(nowMs).toISOString()
    };
  }

  if (plan.code === 'LIFETIME' || (couponSnapshot && couponSnapshot.discountType === 'LIFETIME_FREE')) {
    return {
      tier: 'VIP',
      activePlanCode: 'LIFETIME',
      status: 'ACTIVE',
      lifetime: true,
      trialState: 'converted',
      expiresAt: null,
      updatedAt: new Date(nowMs).toISOString()
    };
  }

  const days = Number(plan.durationMonths || 1) * 30;
  const expiresAt = new Date(startMs + days * 24 * 60 * 60 * 1000).toISOString();
  const nextTier = String(plan.tier || 'PRO').trim().toUpperCase();
  return {
    tier: nextTier,
    activePlanCode: plan.code,
    status: 'ACTIVE',
    lifetime: false,
    trialState: 'converted',
    expiresAt,
    updatedAt: new Date(nowMs).toISOString()
  };
}

module.exports = {
  TIER_RANK,
  makeEntitlementError,
  isLifetimeActive,
  isSubscriptionExpired,
  resolveEffectiveTier,
  validateCheckoutEntitlementEligibility,
  computeSubscriptionActivation
};
