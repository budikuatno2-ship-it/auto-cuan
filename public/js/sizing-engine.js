/* BEI Post-Cost Position Sizing Engine: slip on valid IDX tick first, apply configurable fee on execution price. */
(function (root) {
  'use strict';

  function idxTickSize(price, isFca) {
    if (isFca) return 1;
    const p = Number(price);
    if (!Number.isFinite(p) || p <= 0) return 1;
    if (p < 200) return 1;
    if (p < 500) return 2;
    if (p < 2000) return 5;
    if (p < 5000) return 10;
    return 25;
  }

  function roundToIdxTick(price, isFca, mode) {
    const p = Math.max(1, Number(price) || 0);
    if (isFca) return Math.max(1, Math.round(p));
    const tick = idxTickSize(p, false);
    const fn = mode === 'ceil' ? Math.ceil : mode === 'floor' ? Math.floor : Math.round;
    return Math.max(1, fn(p / tick) * tick);
  }

  function stepUpIdxTick(startPx, steps, isFca) {
    let px = roundToIdxTick(startPx, isFca, 'round');
    const n = Math.max(0, Math.floor(Number(steps) || 0));
    for (let i = 0; i < n; i++) px += idxTickSize(px, isFca);
    return px;
  }

  function stepDownIdxTick(startPx, steps, isFca) {
    let px = roundToIdxTick(startPx, isFca, 'round');
    const n = Math.max(0, Math.floor(Number(steps) || 0));
    for (let i = 0; i < n; i++) {
      const probeBelow = Math.max(1, px - 1);
      const stepTick = isFca ? 1 : idxTickSize(probeBelow, false);
      px = Math.max(1, px - stepTick);
    }
    return px;
  }

  function computePostCostSizing(input) {
    const modal = Math.max(0, Number(input.modalIdr) || 0);
    const riskPct = Math.max(0, Number(input.riskPct) || 0);
    const isFca = Boolean(input.isFca);
    const entryRaw = Number(input.entryPrice) || 0;
    const slRaw = Number(input.stopLossPrice) || 0;
    const tpRaw = Number(input.takeProfitPrice) || 0;
    const buyFeeRate = Math.max(0, Number(input.buyFeePct ?? 0.15) / 100);
    const sellFeeRate = Math.max(0, Number(input.sellFeePct ?? 0.25) / 100);
    const slipBuyTicks = Math.max(0, Math.floor(Number(input.slipBuyTicks ?? 1)));
    const slipSellTicks = Math.max(0, Math.floor(Number(input.slipSellTicks ?? 1)));
    const availableCashIdr = input.availableCashIdr != null ? Math.max(0, Number(input.availableCashIdr)) : modal;
    const maxHeatPct = input.maxHeatPct != null ? Math.max(0, Number(input.maxHeatPct)) : 6;
    const openHeatIdr = Math.max(0, Number(input.existingOpenHeatIdr) || 0);
    const adtv20Shares = input.adtv20Shares != null && Number(input.adtv20Shares) > 0 ? Number(input.adtv20Shares) : null;
    const maxParticipation = input.maxParticipationRatio != null ? Number(input.maxParticipationRatio) : 0.05;

    if (entryRaw <= 0 || slRaw <= 0) {
      return { valid: false, reason: 'Harga Entry dan Stop Loss harus lebih besar dari Rp 0.' };
    }

    const entryTick = roundToIdxTick(entryRaw, isFca, 'round');
    const slTick = roundToIdxTick(slRaw, isFca, 'round');
    if (slTick >= entryTick) {
      return { valid: false, reason: 'Stop Loss harus lebih rendah daripada Harga Entry pada rencana beli.' };
    }

    const entryExecPx = stepUpIdxTick(entryTick, slipBuyTicks, isFca);
    const slExecPx = stepDownIdxTick(slTick, slipSellTicks, isFca);

    const entryAfterFee = entryExecPx * (1 + buyFeeRate);
    const slAfterFee = slExecPx * (1 - sellFeeRate);
    const riskPerShareNet = entryAfterFee - slAfterFee;

    if (riskPerShareNet <= 0) {
      return { valid: false, reason: 'Selisih risiko pasca-biaya tidak positif.' };
    }

    const nominalRiskBudgetIdr = modal * (riskPct / 100);
    const maxHeatIdr = modal * (maxHeatPct / 100);
    const remainingHeatIdr = Math.max(0, maxHeatIdr - openHeatIdr);

    const lotsRisk = Math.floor(nominalRiskBudgetIdr / (100 * riskPerShareNet));
    const lotsCash = Math.floor(availableCashIdr / (100 * entryAfterFee));
    const lotsHeatCap = Math.floor(remainingHeatIdr / (100 * riskPerShareNet));
    const lotsLiquidityCap = adtv20Shares !== null ? Math.floor((adtv20Shares * maxParticipation) / 100) : Infinity;

    const recommendedLots = Math.max(0, Math.min(lotsRisk, lotsCash, lotsHeatCap, lotsLiquidityCap));
    const estimatedBuyValueIdr = recommendedLots * 100 * entryAfterFee;
    const estimatedStopLossRiskIdr = recommendedLots * 100 * riskPerShareNet;

    let constraint = 'Budget Risiko';
    if (recommendedLots === lotsCash && lotsCash < lotsRisk) constraint = 'Kas Tersedia';
    else if (recommendedLots === lotsLiquidityCap && lotsLiquidityCap < lotsRisk) constraint = 'Batas Likuiditas ADTV (5%)';
    else if (recommendedLots === lotsHeatCap && lotsHeatCap < lotsRisk) constraint = 'Sisa Heat Portofolio';
    if (recommendedLots === 0 && lotsCash === 0) constraint = 'Kas < Nilai 1 Lot';

    const tpTick = tpRaw > entryTick ? roundToIdxTick(tpRaw, isFca, 'round') : null;
    const rawRisk = entryTick - slTick;
    const rrRaw = tpTick && rawRisk > 0 ? (tpTick - entryTick) / rawRisk : null;
    const tpNetPerShare = tpTick ? (tpTick * (1 - sellFeeRate)) : null;
    const rrNet = tpNetPerShare && tpNetPerShare > entryAfterFee
      ? (tpNetPerShare - entryAfterFee) / riskPerShareNet
      : null;

    return {
      valid: true,
      isFca,
      entryTick,
      slTick,
      tpTick,
      entryTickSize: idxTickSize(entryTick, isFca),
      entryExecPx,
      slExecPx,
      entryAfterFee,
      slAfterFee,
      riskPerShareNet,
      nominalRiskBudgetIdr,
      lotsRisk,
      lotsCash,
      lotsHeatCap,
      lotsLiquidityCap: Number.isFinite(lotsLiquidityCap) ? lotsLiquidityCap : null,
      recommendedLots,
      sharesCount: recommendedLots * 100,
      estimatedBuyValueIdr,
      estimatedStopLossRiskIdr,
      constraint,
      rrRaw,
      rrNet,
      riskCaveat: 'Perkiraan risiko saat pasar normal. Gap turun saat pembukaan, antrean ARB, atau status FCA dapat melebihi batas kerugian awal.'
    };
  }

  root.ACSizing = { idxTickSize, roundToIdxTick, stepUpIdxTick, stepDownIdxTick, computePostCostSizing };
})(window);
