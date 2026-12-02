'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const canonicalEntitlement = require('./canonical-entitlement');

const ALLOWED_PLAN_SCOPES = Object.freeze([
  'ALL',
  'PREMIUM_1_MONTH',
  'PREMIUM_2_MONTHS',
  'PREMIUM_3_MONTHS',
  'LIFETIME'
]);

const ALLOWED_DISCOUNT_TYPES = Object.freeze([
  'PERCENT',
  'NOMINAL_IDR',
  'TRIAL_FREE',
  'LIFETIME_FREE'
]);

const SUBSCRIPTION_PLANS = Object.freeze([
  { code: 'PREMIUM_1_MONTH', name: 'Premium 1 Bulan', tier: 'PRO', durationMonths: 1, normalPriceIdr: 149000, promoPriceIdr: 99000, badge: 'Populer' },
  { code: 'PREMIUM_2_MONTHS', name: 'Premium 2 Bulan', tier: 'PRO', durationMonths: 2, normalPriceIdr: 279000, promoPriceIdr: 189000, badge: 'Hemat 32%' },
  { code: 'PREMIUM_3_MONTHS', name: 'Premium 3 Bulan', tier: 'VIP', durationMonths: 3, normalPriceIdr: 399000, promoPriceIdr: 269000, badge: 'Akses VIP' },
  { code: 'LIFETIME', name: 'Lifetime', tier: 'VIP', durationMonths: null, normalPriceIdr: 1499000, promoPriceIdr: 999000, badge: 'Sekali Bayar' }
]);

const _storeCache = new Map();

function makeHttpError(status, error, message, extra = {}) {
  const err = new Error(message || error);
  err.status = status;
  err.error = error;
  err.extra = extra;
  return err;
}

function normalizeCode(raw) {
  return String(raw == null ? '' : raw).trim().toUpperCase();
}

function isValidCode(code) {
  return /^[A-Z0-9_-]{4,32}$/.test(code);
}

function parseOptionalIsoDate(val, fieldName) {
  if (val === undefined || val === null || String(val).trim() === '') return null;
  const s = String(val).trim();
  const ms = Date.parse(s);
  if (Number.isNaN(ms)) {
    throw makeHttpError(400, 'INVALID_COUPON_DATE', `Format tanggal ${fieldName} tidak valid (gunakan ISO-8601).`);
  }
  return new Date(ms).toISOString();
}

function normalizeList(raw, lower = false) {
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : String(raw).split(/[\s,;]+/);
  return Array.from(new Set(arr.map((x) => {
    const s = String(x || '').trim();
    return lower ? s.toLowerCase() : s;
  }).filter(Boolean))).slice(0, 50);
}

function normalizeCouponInput(input, existing = null) {
  const code = existing ? existing.code : normalizeCode(input.code);
  if (!isValidCode(code)) {
    throw makeHttpError(400, 'INVALID_COUPON_CODE', 'Kode kupon wajib 4-32 karakter huruf besar, angka, garis bawah, atau tanda hubung.');
  }

  let discountType = input.discountType != null
    ? String(input.discountType).trim().toUpperCase()
    : (existing ? existing.discountType : 'PERCENT');

  let inferredPct = null;
  if (discountType === 'PERCENT_30') { discountType = 'PERCENT'; inferredPct = 30; }
  else if (discountType === 'PERCENT_50') { discountType = 'PERCENT'; inferredPct = 50; }
  else if (discountType === 'PERCENT_100') { discountType = 'PERCENT'; inferredPct = 100; }
  else if (discountType === 'LIFETIME') { discountType = 'LIFETIME_FREE'; }

  if (!ALLOWED_DISCOUNT_TYPES.includes(discountType)) {
    throw makeHttpError(400, 'INVALID_DISCOUNT_TYPE', `Tipe diskon tidak valid. Pilih salah satu: ${ALLOWED_DISCOUNT_TYPES.join(', ')}.`);
  }

  let discountValue;
  if (discountType === 'PERCENT') {
    const rawVal = inferredPct !== null
      ? inferredPct
      : (input.discountValue !== undefined ? input.discountValue : (input.discountPct !== undefined ? input.discountPct : existing?.discountValue));
    const num = Number(rawVal);
    if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1 || num > 100) {
      throw makeHttpError(400, 'INVALID_COUPON_INPUT', 'Diskon persentase wajib bilangan bulat antara 1% sampai 100%.');
    }
    discountValue = num;
  } else if (discountType === 'NOMINAL_IDR') {
    const rawVal = input.discountValue !== undefined ? input.discountValue : existing?.discountValue;
    const num = Number(rawVal);
    if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1000 || num > 5000000) {
      throw makeHttpError(400, 'INVALID_COUPON_INPUT', 'Potongan nominal rupiah wajib antara Rp 1.000 sampai Rp 5.000.000.');
    }
    discountValue = num;
  } else if (discountType === 'TRIAL_FREE') {
    const rawVal = input.discountValue !== undefined ? input.discountValue : (input.trialDays !== undefined ? input.trialDays : (existing?.discountValue ?? 14));
    const num = Number(rawVal);
    if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1 || num > 30) {
      throw makeHttpError(400, 'INVALID_COUPON_INPUT', 'Durasi voucher trial gratis wajib 1 sampai 30 hari.');
    }
    discountValue = num;
  } else {
    discountValue = 100;
  }

  const planScope = input.planScope !== undefined
    ? String(input.planScope || '').trim().toUpperCase()
    : (existing ? existing.planScope : (discountType === 'LIFETIME_FREE' ? 'LIFETIME' : 'ALL'));

  if (!ALLOWED_PLAN_SCOPES.includes(planScope)) {
    throw makeHttpError(400, 'INVALID_PLAN_SCOPE', `Cakupan paket tidak valid. Pilihan resmi: ${ALLOWED_PLAN_SCOPES.join(', ')}.`);
  }
  if (discountType === 'LIFETIME_FREE' && planScope !== 'LIFETIME') {
    throw makeHttpError(400, 'INVALID_PLAN_SCOPE', 'Voucher akses Lifetime Gratis hanya boleh berlaku untuk paket LIFETIME.');
  }
  if (discountType === 'TRIAL_FREE' && planScope === 'LIFETIME') {
    throw makeHttpError(400, 'INVALID_PLAN_SCOPE', 'Voucher Trial Gratis tidak dapat dipetakan ke paket LIFETIME.');
  }

  const unlimited = input.unlimited !== undefined ? Boolean(input.unlimited) : (existing ? Boolean(existing.unlimited) : false);
  let maxRedemptions = null;
  if (!unlimited) {
    const rawMax = input.maxRedemptions !== undefined
      ? input.maxRedemptions
      : (input.maxUse !== undefined ? input.maxUse : (existing ? existing.maxRedemptions : 50));
    const numMax = Number(rawMax);
    if (!Number.isFinite(numMax) || !Number.isInteger(numMax) || numMax < 1 || numMax > 100000) {
      throw makeHttpError(400, 'INVALID_MAX_REDEMPTIONS', 'Kuota total pemakaian wajib bilangan bulat antara 1 sampai 100.000.');
    }
    maxRedemptions = numMax;
  }

  const perUserLimit = Number(input.perUserLimit !== undefined ? input.perUserLimit : (existing ? existing.perUserLimit : 1));
  if (!Number.isFinite(perUserLimit) || !Number.isInteger(perUserLimit) || perUserLimit < 1 || perUserLimit > 1000) {
    throw makeHttpError(400, 'INVALID_PER_USER_LIMIT', 'Batas pemakaian per pengguna wajib bilangan bulat minimal 1.');
  }

  const startsAt = input.startsAt !== undefined ? parseOptionalIsoDate(input.startsAt, 'mulai') : (existing ? existing.startsAt : null);
  const expiresAt = input.expiresAt !== undefined ? parseOptionalIsoDate(input.expiresAt, 'kedaluwarsa') : (existing ? existing.expiresAt : null);
  if (startsAt && expiresAt && Date.parse(expiresAt) <= Date.parse(startsAt)) {
    throw makeHttpError(400, 'INVALID_DATE_RANGE', 'Tanggal kedaluwarsa harus lebih akhir daripada tanggal mulai.');
  }

  const active = input.active !== undefined ? Boolean(input.active) : (existing ? Boolean(existing.active) : true);
  const defaultLabel = discountType === 'PERCENT'
    ? `Diskon ${discountValue}%`
    : (discountType === 'NOMINAL_IDR'
      ? `Potongan Rp ${discountValue.toLocaleString('id-ID')}`
      : (discountType === 'TRIAL_FREE' ? `Gratis Trial ${discountValue} Hari` : 'Gratis Paket Lifetime'));

  return {
    code,
    label: String(input.label !== undefined ? input.label : (existing?.label || defaultLabel)).trim().slice(0, 100) || defaultLabel,
    description: String(input.description !== undefined ? input.description : (existing?.description || '')).trim().slice(0, 240),
    discountType,
    discountValue,
    discountPct: discountType === 'PERCENT' ? discountValue : (discountType === 'LIFETIME_FREE' || discountType === 'TRIAL_FREE' ? 100 : null),
    planScope,
    unlimited,
    maxRedemptions,
    perUserLimit,
    startsAt,
    expiresAt,
    active,
    revokedAt: active ? null : (existing?.revokedAt || new Date().toISOString()),
    allowedEmails: input.allowedEmails !== undefined ? normalizeList(input.allowedEmails, true) : [...(existing?.allowedEmails || [])],
    allowedUserIds: input.allowedUserIds !== undefined ? normalizeList(input.allowedUserIds, false) : [...(existing?.allowedUserIds || [])]
  };
}

function isUserTargeted(coupon) {
  return (Array.isArray(coupon.allowedEmails) && coupon.allowedEmails.length > 0) ||
    (Array.isArray(coupon.allowedUserIds) && coupon.allowedUserIds.length > 0);
}

function userMatchesTarget(coupon, user) {
  if (!isUserTargeted(coupon)) return true;
  if (!user) return false;
  const uid = String(user.id || '').trim();
  const uem = String(user.email || '').trim().toLowerCase();
  return (coupon.allowedUserIds || []).includes(uid) || (coupon.allowedEmails || []).includes(uem);
}

function computeEffectiveStatus(coupon, nowMs = Date.now()) {
  if (!coupon.active || coupon.revokedAt) return 'NONAKTIF';
  if (coupon.startsAt && nowMs < Date.parse(coupon.startsAt)) return 'BELUM_MULAI';
  if (coupon.expiresAt && nowMs > Date.parse(coupon.expiresAt)) return 'KEDALUWARSA';
  const committed = Number(coupon.usedCount || 0) + Number(coupon.reservedCount || 0);
  if (!coupon.unlimited && Number.isFinite(coupon.maxRedemptions) && committed >= coupon.maxRedemptions) {
    return 'KUOTA_HABIS';
  }
  return 'AKTIF';
}

function enrichCouponView(coupon, nowMs = Date.now()) {
  const usedCount = Number(coupon.usedCount || 0);
  const reservedCount = Number(coupon.reservedCount || 0);
  const remaining = coupon.unlimited || coupon.maxRedemptions == null
    ? null
    : Math.max(0, coupon.maxRedemptions - usedCount - reservedCount);
  return {
    ...coupon,
    used: usedCount,
    reservedCount,
    remaining,
    isPrivateTarget: isUserTargeted(coupon),
    effectiveStatus: computeEffectiveStatus(coupon, nowMs)
  };
}

function computeDiscountPricing(coupon, plan) {
  const basePriceIdr = Number(plan.promoPriceIdr || plan.normalPriceIdr || 0);
  let discountAmountIdr = 0;
  let finalPriceIdr = basePriceIdr;
  let trialDays = null;

  if (coupon.discountType === 'PERCENT') {
    discountAmountIdr = Math.round(basePriceIdr * (coupon.discountValue / 100));
    finalPriceIdr = Math.max(0, basePriceIdr - discountAmountIdr);
  } else if (coupon.discountType === 'NOMINAL_IDR') {
    discountAmountIdr = Math.min(basePriceIdr, Math.round(coupon.discountValue));
    finalPriceIdr = Math.max(0, basePriceIdr - discountAmountIdr);
  } else if (coupon.discountType === 'TRIAL_FREE' || coupon.discountType === 'LIFETIME_FREE') {
    discountAmountIdr = basePriceIdr;
    finalPriceIdr = 0;
    if (coupon.discountType === 'TRIAL_FREE') trialDays = coupon.discountValue;
  }

  return {
    basePriceIdr,
    discountAmountIdr,
    finalPriceIdr,
    trialDays,
    couponSnapshot: {
      code: coupon.code,
      label: coupon.label,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountAmountIdr,
      basePriceIdr,
      finalPriceIdr,
      trialDays,
      planScope: coupon.planScope,
      couponVersion: coupon.couponVersion || 1,
      capturedAt: new Date().toISOString()
    }
  };
}

function buildInitialCouponSeed() {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    coupons: [
      {
        code: 'HEMAT20',
        label: 'Diskon Lokal 20%',
        description: 'Potongan 20% untuk checkout paket berbayar di lingkungan pengujian lokal.',
        discountType: 'PERCENT',
        discountValue: 20,
        discountPct: 20,
        planScope: 'ALL',
        unlimited: false,
        maxRedemptions: 200,
        perUserLimit: 10,
        usedCount: 0,
        reservedCount: 0,
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2027-12-31T23:59:59.000Z',
        active: true,
        revokedAt: null,
        allowedEmails: [],
        allowedUserIds: [],
        couponVersion: 1,
        createdBy: 'local-catalog',
        createdAt: now,
        updatedAt: now
      }
    ],
    redemptions: []
  };
}

function createCouponStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const filePath = path.join(dataDir, 'workspace-coupons-store.json');
  const tmpPath = path.join(dataDir, `workspace-coupons-store.tmp.${process.pid}.json`);
  const journalPath = path.join(dataDir, 'workspace-checkout-journal.json');
  const journalTmpPath = path.join(dataDir, `workspace-checkout-journal.tmp.${process.pid}.json`);
  let lockChain = Promise.resolve();
  const rateLimitMap = new Map();

  function withLock(fn) {
    const next = lockChain.then(() => fn());
    lockChain = next.catch(() => {});
    return next;
  }

  function ensureStoreSync() {
    if (!fs.existsSync(filePath)) {
      const seed = buildInitialCouponSeed();
      fs.writeFileSync(filePath, JSON.stringify(seed, null, 2), 'utf8');
      return seed;
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed.coupons)) parsed.coupons = [];
    if (!Array.isArray(parsed.redemptions)) parsed.redemptions = [];
    return parsed;
  }

  function saveStoreSync(doc) {
    doc.updatedAt = new Date().toISOString();
    const payload = JSON.stringify(doc, null, 2);
    try {
      fs.writeFileSync(tmpPath, payload, 'utf8');
      fs.renameSync(tmpPath, filePath);
    } catch (_) {
      fs.writeFileSync(filePath, payload, 'utf8');
    }
  }

  function readJournalSync() {
    if (!fs.existsSync(journalPath)) return { entries: [] };
    try {
      const d = JSON.parse(fs.readFileSync(journalPath, 'utf8'));
      return { entries: Array.isArray(d.entries) ? d.entries : [] };
    } catch (_) {
      return { entries: [] };
    }
  }

  function writeJournalSync(doc) {
    const payload = JSON.stringify(doc, null, 2);
    try {
      fs.writeFileSync(journalTmpPath, payload, 'utf8');
      fs.renameSync(journalTmpPath, journalPath);
    } catch (_) {
      fs.writeFileSync(journalPath, payload, 'utf8');
    }
  }

  function checkAndRecordRateLimit(userId, failedProbe = false) {
    const key = String(userId || 'anon');
    const now = Date.now();
    const bucket = (rateLimitMap.get(key) || []).filter((ts) => now - ts < 15000);
    if (bucket.length >= 12) {
      throw makeHttpError(429, 'COUPON_RATE_LIMITED', 'Terlalu banyak percobaan kupon gagal. Silakan tunggu sebentar.');
    }
    if (failedProbe) {
      bucket.push(now);
      rateLimitMap.set(key, bucket);
    }
  }

  function validateCouponEligibility(store, rawCode, plan, user, userSubscription, opts = {}) {
    const nowMs = opts.nowMs || Date.now();
    checkAndRecordRateLimit(user?.id, false);
    const code = normalizeCode(rawCode);
    const coupon = store.coupons.find((c) => c.code === code);
    if (!coupon || !userMatchesTarget(coupon, user)) {
      checkAndRecordRateLimit(user?.id, true);
      throw makeHttpError(400, 'INVALID_VOUCHER', 'Kode kupon tidak ditemukan atau tidak tersedia untuk akun ini.');
    }
    if (!coupon.active || coupon.revokedAt) {
      throw makeHttpError(400, 'VOUCHER_INACTIVE', 'Kode kupon sedang nonaktif atau dicabut.');
    }
    if (coupon.startsAt && nowMs < Date.parse(coupon.startsAt)) {
      throw makeHttpError(400, 'VOUCHER_NOT_STARTED', 'Kode kupon belum memasuki masa berlaku.');
    }
    if (coupon.expiresAt && nowMs > Date.parse(coupon.expiresAt)) {
      throw makeHttpError(400, 'VOUCHER_EXPIRED', 'Masa berlaku kode kupon sudah habis.');
    }
    if (coupon.planScope !== 'ALL' && coupon.planScope !== plan.code) {
      throw makeHttpError(400, 'VOUCHER_PLAN_MISMATCH', `Kupon ${coupon.code} hanya berlaku untuk paket ${coupon.planScope}.`);
    }
    if (coupon.discountType === 'LIFETIME_FREE' && plan.code !== 'LIFETIME') {
      throw makeHttpError(400, 'VOUCHER_PLAN_MISMATCH', 'Kupon Lifetime Gratis hanya untuk paket LIFETIME.');
    }

    const pricingPreview = computeDiscountPricing(coupon, plan);
    canonicalEntitlement.validateCheckoutEntitlementEligibility(userSubscription, plan, pricingPreview.couponSnapshot, nowMs);

    const committed = Number(coupon.usedCount || 0) + Number(coupon.reservedCount || 0);
    if (!coupon.unlimited && Number.isFinite(coupon.maxRedemptions) && committed >= coupon.maxRedemptions) {
      throw makeHttpError(409, 'VOUCHER_QUOTA_EXHAUSTED', `Kuota kupon ${coupon.code} sudah habis.`);
    }

    const userCommitted = store.redemptions.filter((r) =>
      r.code === coupon.code &&
      r.userId === user.id &&
      (r.status === 'CONSUMED' || r.status === 'RESERVED_PENDING')
    ).length;
    if (userCommitted >= Number(coupon.perUserLimit || 1)) {
      throw makeHttpError(409, 'VOUCHER_USER_LIMIT_EXCEEDED', `Batas pemakaian kupon ${coupon.code} per pengguna tercapai.`);
    }
    return coupon;
  }

  return {
    filePath,
    journalPath,

    listAllForAdmin() {
      const store = ensureStoreSync();
      return store.coupons.map((c) => enrichCouponView(c));
    },

    listPublicPromosForUser(user) {
      const store = ensureStoreSync();
      const nowMs = Date.now();
      return store.coupons
        .filter((c) => computeEffectiveStatus(c, nowMs) === 'AKTIF')
        .filter((c) => !isUserTargeted(c) || userMatchesTarget(c, user))
        .map((c) => ({
          code: c.code,
          label: c.label,
          description: c.description,
          discountType: c.discountType,
          discountValue: c.discountValue,
          planScope: c.planScope,
          expiresAt: c.expiresAt,
          remaining: c.unlimited || c.maxRedemptions == null ? null : Math.max(0, c.maxRedemptions - Number(c.usedCount || 0) - Number(c.reservedCount || 0))
        }));
    },

    async createCoupon(input, actorName = 'admin') {
      return withLock(() => {
        const store = ensureStoreSync();
        const normalized = normalizeCouponInput(input, null);
        if (store.coupons.some((c) => c.code === normalized.code)) {
          throw makeHttpError(409, 'DUPLICATE_COUPON_CODE', `Kode kupon ${normalized.code} sudah terdaftar.`);
        }
        const now = new Date().toISOString();
        const rec = { ...normalized, usedCount: 0, reservedCount: 0, couponVersion: 1, createdBy: actorName, createdAt: now, updatedAt: now };
        store.coupons.unshift(rec);
        saveStoreSync(store);
        return enrichCouponView(rec);
      });
    },

    async toggleCoupon(rawCode, desiredActive, actorName = 'admin') {
      return withLock(() => {
        const store = ensureStoreSync();
        const code = normalizeCode(rawCode);
        const cpn = store.coupons.find((c) => c.code === code);
        if (!cpn) throw makeHttpError(404, 'COUPON_NOT_FOUND', 'Kupon tidak ditemukan.');
        const nextActive = typeof desiredActive === 'boolean' ? desiredActive : !Boolean(cpn.active);
        const now = new Date().toISOString();
        cpn.active = nextActive;
        cpn.revokedAt = nextActive ? null : now;
        cpn.updatedBy = actorName;
        cpn.updatedAt = now;
        saveStoreSync(store);
        return enrichCouponView(cpn);
      });
    },

    quoteVoucher({ code, plan, user, userSubscription }) {
      const store = ensureStoreSync();
      const coupon = validateCouponEligibility(store, code, plan, user, userSubscription);
      return { coupon: enrichCouponView(coupon), ...computeDiscountPricing(coupon, plan) };
    },

    async commitCheckout({ code, plan, user, userSubscription, checkoutRef, simOutcome, onPersistCheckout }) {
      return withLock(async () => {
        const store = ensureStoreSync();
        const vCode = normalizeCode(code);
        let coupon = null;
        let pricing = {
          basePriceIdr: Number(plan.promoPriceIdr || plan.normalPriceIdr || 0),
          discountAmountIdr: 0,
          finalPriceIdr: Number(plan.promoPriceIdr || plan.normalPriceIdr || 0),
          trialDays: null,
          couponSnapshot: null
        };
        if (vCode) {
          coupon = validateCouponEligibility(store, vCode, plan, user, userSubscription);
          pricing = computeDiscountPricing(coupon, plan);
        } else {
          canonicalEntitlement.validateCheckoutEntitlementEligibility(userSubscription, plan, null);
        }

        const txId = 'tx-' + crypto.randomBytes(4).toString('hex');
        const journal = readJournalSync();
        journal.entries.unshift({ txId, checkoutRef, status: 'PREPARED', createdAt: new Date().toISOString() });
        writeJournalSync({ entries: journal.entries.slice(0, 60) });

        try {
          const result = await onPersistCheckout(pricing, coupon);
          if (coupon) {
            const now = new Date().toISOString();
            let rStatus = 'RELEASED_FAILED';
            if (simOutcome === 'approved') {
              coupon.usedCount = Number(coupon.usedCount || 0) + 1;
              rStatus = 'CONSUMED';
            } else if (simOutcome === 'pending') {
              coupon.reservedCount = Number(coupon.reservedCount || 0) + 1;
              rStatus = 'RESERVED_PENDING';
            } else if (simOutcome === 'expired') {
              rStatus = 'RELEASED_EXPIRED';
            }
            store.redemptions.unshift({
              id: 'red-' + crypto.randomBytes(4).toString('hex'),
              checkoutRef,
              code: coupon.code,
              userId: user.id,
              planCode: plan.code,
              status: rStatus,
              snapshot: pricing.couponSnapshot,
              at: now
            });
            coupon.updatedAt = now;
            saveStoreSync(store);
          }
          const j2 = readJournalSync();
          const hit = j2.entries.find((e) => e.txId === txId);
          if (hit) hit.status = 'COMMITTED';
          writeJournalSync(j2);
          return result;
        } catch (err) {
          const j2 = readJournalSync();
          const hit = j2.entries.find((e) => e.txId === txId);
          if (hit) hit.status = 'ROLLED_BACK';
          writeJournalSync(j2);
          throw err;
        }
      });
    },

    async transitionCheckout({ checkoutRef, newOutcome, onTransition }) {
      return withLock(async () => {
        const store = ensureStoreSync();
        const txRes = await onTransition({ store, computeDiscountPricing, validateCouponEligibility });
        if (txRes && txRes.couponCode) {
          const coupon = store.coupons.find((c) => c.code === txRes.couponCode);
          const red = store.redemptions.find((r) => r.checkoutRef === checkoutRef && r.code === txRes.couponCode);
          if (coupon && red && red.status === 'RESERVED_PENDING') {
            coupon.reservedCount = Math.max(0, Number(coupon.reservedCount || 0) - 1);
            if (newOutcome === 'approved') {
              coupon.usedCount = Number(coupon.usedCount || 0) + 1;
              red.status = 'CONSUMED';
            } else if (newOutcome === 'cancelled') {
              red.status = 'RELEASED_CANCELLED';
            } else {
              red.status = 'RELEASED_EXPIRED';
            }
            coupon.updatedAt = new Date().toISOString();
            saveStoreSync(store);
          }
        }
        return txRes;
      });
    }
  };
}

function getCouponStore(dataDir) {
  const resolved = path.resolve(dataDir);
  if (!_storeCache.has(resolved)) {
    _storeCache.set(resolved, createCouponStore(resolved));
  }
  return _storeCache.get(resolved);
}

module.exports = {
  SUBSCRIPTION_PLANS,
  ALLOWED_PLAN_SCOPES,
  ALLOWED_DISCOUNT_TYPES,
  makeHttpError,
  createCouponStore,
  getCouponStore,
  computeDiscountPricing
};
