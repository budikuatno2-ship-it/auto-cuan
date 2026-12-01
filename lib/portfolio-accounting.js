'use strict';

const LOT_SIZE = 100;
const DEFAULT_BUY_FEE_PCT = 0.15;
const DEFAULT_SELL_FEE_PCT = 0.25;

function num(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean' || typeof v === 'object') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round2(v) {
  return Math.round(Number(v || 0) * 100) / 100;
}

/**
 * Deterministic BEI Portfolio Accounting Engine (1 lot = 100 shares).
 * Strictly separates realizedPnlNetIdr, unrealizedPnlIdr, dividendsReceivedIdr,
 * totalFeesPaidIdr, corporate action SPLIT, and cash RDL movements.
 * Fails closed to DATA_UNAVAILABLE when verified EOD prices are absent.
 */
function computePortfolioLedger(transactions, priceLookupMap, opts = {}) {
  const txs = Array.isArray(transactions)
    ? transactions
        .map((tx, idx) => ({ tx, idx }))
        .sort((a, b) => {
          const dateCmp = String(a.tx?.date || '').localeCompare(String(b.tx?.date || ''));
          if (dateCmp !== 0) return dateCmp;
          const ca = a.tx?.createdAt ? Date.parse(a.tx.createdAt) : NaN;
          const cb = b.tx?.createdAt ? Date.parse(b.tx.createdAt) : NaN;
          if (Number.isFinite(ca) && Number.isFinite(cb) && ca !== cb) return ca - cb;
          return a.idx - b.idx;
        })
        .map((entry) => entry.tx)
    : [];

  let cashIdr = 0;
  let totalDepositsIdr = 0;
  let totalWithdrawalsIdr = 0;
  let totalDividendsIdr = 0;
  let totalFeesPaidIdr = 0;
  let realizedPnlNetIdr = 0;

  const positions = new Map();
  const closedPositions = [];
  const ledgerRows = [];
  const validationErrors = [];

  for (const rawTx of txs) {
    const type = String(rawTx.type || '').toUpperCase();
    const tk = rawTx.ticker ? String(rawTx.ticker).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : null;

    if (type === 'DEPOSIT') {
      const amt = num(rawTx.amountIdr);
      if (amt == null || amt <= 0) {
        validationErrors.push({ id: rawTx.id, error: 'INVALID_DEPOSIT_AMOUNT' });
        continue;
      }
      cashIdr += amt;
      totalDepositsIdr += amt;
      ledgerRows.push({ ...rawTx, type, cashDeltaIdr: round2(amt), realizedPnlDeltaIdr: 0, feeIdr: 0 });
      continue;
    }

    if (type === 'WITHDRAW') {
      const amt = num(rawTx.amountIdr);
      if (amt == null || amt <= 0 || amt > cashIdr + 0.01) {
        validationErrors.push({ id: rawTx.id, error: amt > cashIdr + 0.01 ? 'INSUFFICIENT_CASH_FOR_WITHDRAWAL' : 'INVALID_WITHDRAW_AMOUNT' });
        continue;
      }
      cashIdr -= amt;
      totalWithdrawalsIdr += amt;
      ledgerRows.push({ ...rawTx, type, cashDeltaIdr: round2(-amt), realizedPnlDeltaIdr: 0, feeIdr: 0 });
      continue;
    }

    if (type === 'DIVIDEND') {
      const amt = num(rawTx.amountIdr);
      if (!tk || amt == null || amt <= 0) {
        validationErrors.push({ id: rawTx.id, error: 'INVALID_DIVIDEND_INPUT' });
        continue;
      }
      cashIdr += amt;
      totalDividendsIdr += amt;
      ledgerRows.push({ ...rawTx, ticker: tk, type, cashDeltaIdr: round2(amt), realizedPnlDeltaIdr: 0, feeIdr: 0 });
      continue;
    }

    if (type === 'SPLIT') {
      const ratio = num(rawTx.splitRatio);
      if (!tk || ratio == null || ratio <= 0) {
        validationErrors.push({ id: rawTx.id, error: 'INVALID_SPLIT_RATIO' });
        continue;
      }
      const pos = positions.get(tk);
      if (pos && pos.shares > 0) {
        pos.shares = Math.round(pos.shares * ratio);
        pos.avgCostPerShare = pos.shares > 0 ? pos.totalCostIdr / pos.shares : 0;
        pos.lastTxDate = rawTx.date || pos.lastTxDate;
      }
      ledgerRows.push({ ...rawTx, ticker: tk, type, cashDeltaIdr: 0, realizedPnlDeltaIdr: 0, feeIdr: 0 });
      continue;
    }

    if (type === 'BUY') {
      const lots = num(rawTx.lots);
      const price = num(rawTx.priceIdr);
      const feePct = num(rawTx.feePct) != null ? num(rawTx.feePct) : DEFAULT_BUY_FEE_PCT;
      if (!tk || lots == null || lots <= 0 || !Number.isInteger(lots) || price == null || price <= 0 || feePct < 0) {
        validationErrors.push({ id: rawTx.id, error: 'INVALID_BUY_INPUT' });
        continue;
      }
      const shares = lots * LOT_SIZE;
      const gross = shares * price;
      const feeIdr = round2(gross * (feePct / 100));
      const totalDebit = gross + feeIdr;
      if (totalDebit > cashIdr + 0.01) {
        validationErrors.push({ id: rawTx.id, error: 'INSUFFICIENT_CASH_FOR_BUY' });
        continue;
      }
      cashIdr -= totalDebit;
      totalFeesPaidIdr += feeIdr;

      const cur = positions.get(tk) || {
        ticker: tk,
        shares: 0,
        totalCostIdr: 0,
        avgCostPerShare: 0,
        realizedPnlIdr: 0,
        firstBuyDate: rawTx.date || null,
        lastTxDate: rawTx.date || null
      };
      cur.shares += shares;
      cur.totalCostIdr += totalDebit;
      cur.avgCostPerShare = cur.shares > 0 ? cur.totalCostIdr / cur.shares : 0;
      cur.lastTxDate = rawTx.date || cur.lastTxDate;
      positions.set(tk, cur);

      ledgerRows.push({ ...rawTx, ticker: tk, type, shares, grossIdr: round2(gross), feeIdr, cashDeltaIdr: round2(-totalDebit), realizedPnlDeltaIdr: 0 });
      continue;
    }

    if (type === 'SELL') {
      const lots = num(rawTx.lots);
      const price = num(rawTx.priceIdr);
      const feePct = num(rawTx.feePct) != null ? num(rawTx.feePct) : DEFAULT_SELL_FEE_PCT;
      if (!tk || lots == null || lots <= 0 || !Number.isInteger(lots) || price == null || price <= 0 || feePct < 0) {
        validationErrors.push({ id: rawTx.id, error: 'INVALID_SELL_INPUT' });
        continue;
      }
      const shares = lots * LOT_SIZE;
      const cur = positions.get(tk);
      if (!cur || shares > cur.shares) {
        validationErrors.push({ id: rawTx.id, error: 'OVERSELL_EXCEEDS_HOLDING' });
        continue;
      }
      const gross = shares * price;
      const feeIdr = round2(gross * (feePct / 100));
      const netProceeds = gross - feeIdr;
      const soldCostBasis = cur.avgCostPerShare * shares;
      const tradeRealized = round2(netProceeds - soldCostBasis);

      cashIdr += netProceeds;
      totalFeesPaidIdr += feeIdr;
      realizedPnlNetIdr += tradeRealized;

      cur.shares -= shares;
      cur.totalCostIdr = Math.max(0, cur.totalCostIdr - soldCostBasis);
      cur.realizedPnlIdr += tradeRealized;
      cur.lastTxDate = rawTx.date || cur.lastTxDate;

      if (cur.shares === 0) {
        closedPositions.push({
          ticker: tk,
          openedDate: cur.firstBuyDate,
          closedDate: rawTx.date || null,
          realizedPnlIdr: round2(cur.realizedPnlIdr),
          status: 'CLOSED'
        });
        positions.delete(tk);
      } else {
        cur.avgCostPerShare = cur.totalCostIdr / cur.shares;
        positions.set(tk, cur);
      }

      ledgerRows.push({ ...rawTx, ticker: tk, type, shares, grossIdr: round2(gross), feeIdr, cashDeltaIdr: round2(netProceeds), realizedPnlDeltaIdr: tradeRealized });
    }
  }

  let totalCostOpenIdr = 0;
  let totalMarketValuePricedIdr = 0;
  let unrealizedPnlPricedIdr = 0;
  let pricedHoldingsCount = 0;
  let missingPriceHoldingsCount = 0;

  const holdings = Array.from(positions.values()).map((pos) => {
    const pxInfo = priceLookupMap && typeof priceLookupMap.get === 'function' ? priceLookupMap.get(pos.ticker) : null;
    const rawPx = pxInfo != null && typeof pxInfo === 'object'
      ? (pxInfo.close ?? pxInfo.price ?? pxInfo.last_price)
      : pxInfo;
    const parsedPx = num(rawPx);
    // Hanya harga penutupan positif berhingga (> 0) yang sah sebagai nilai pasar.
    // Nilai 0, negatif, NaN, atau null diperlakukan fail-closed sebagai DATA_UNAVAILABLE.
    const mktPrice = parsedPx !== null && Number.isFinite(parsedPx) && parsedPx > 0 ? parsedPx : null;
    const isStalePrice = mktPrice !== null && Boolean(pxInfo && typeof pxInfo === 'object' && pxInfo.stale === true);
    const costBasis = round2(pos.totalCostIdr);
    totalCostOpenIdr += costBasis;
    const mktValue = mktPrice != null ? round2(pos.shares * mktPrice) : null;
    const unrPnl = mktValue != null ? round2(mktValue - costBasis) : null;
    const unrPct = (unrPnl != null && costBasis > 0) ? round2((unrPnl / costBasis) * 100) : null;
    if (mktValue != null) {
      totalMarketValuePricedIdr += mktValue;
      unrealizedPnlPricedIdr += unrPnl;
      pricedHoldingsCount++;
    } else {
      missingPriceHoldingsCount++;
    }

    return {
      ticker: pos.ticker,
      lots: Math.floor(pos.shares / LOT_SIZE),
      shares: pos.shares,
      avgCostIdr: round2(pos.avgCostPerShare),
      costBasisIdr: costBasis,
      marketPriceIdr: mktPrice,
      priceDate: (pxInfo && typeof pxInfo === 'object' && pxInfo.asOf) || null,
      priceStatus: mktPrice == null ? 'DATA_UNAVAILABLE' : (isStalePrice ? 'STALE_EOD' : 'EOD_AVAILABLE'),
      stale: isStalePrice,
      marketValueIdr: mktValue,
      unrealizedPnlIdr: unrPnl,
      unrealizedPnlPct: unrPct,
      realizedPnlToDateIdr: round2(pos.realizedPnlIdr),
      firstBuyDate: pos.firstBuyDate,
      lastTxDate: pos.lastTxDate
    };
  });

  const pricedEquityIdr = round2(cashIdr + totalMarketValuePricedIdr);
  const holdingsWithWeight = holdings.map((h) => ({
    ...h,
    allocationPct: (h.marketValueIdr != null && pricedEquityIdr > 0) ? round2((h.marketValueIdr / pricedEquityIdr) * 100) : null
  }));

  return {
    simulationOnly: Boolean(opts.simulationOnly),
    basisLabel: opts.basisLabel || 'Basis Harga Penutupan EOD BEI',
    lotSizeShares: LOT_SIZE,
    summary: {
      cashIdr: round2(cashIdr),
      totalDepositsIdr: round2(totalDepositsIdr),
      totalWithdrawalsIdr: round2(totalWithdrawalsIdr),
      openPositionsCount: holdingsWithWeight.length,
      closedPositionsCount: closedPositions.length,
      totalCostOpenIdr: round2(totalCostOpenIdr),
      totalMarketValuePricedIdr: round2(totalMarketValuePricedIdr),
      totalEquityPricedIdr: pricedEquityIdr,
      unrealizedPnlIdr: missingPriceHoldingsCount > 0 && pricedHoldingsCount === 0 ? null : round2(unrealizedPnlPricedIdr),
      unrealizedPartialWarning: missingPriceHoldingsCount > 0 ? `${missingPriceHoldingsCount} emiten belum memiliki harga pasar terverifikasi (DATA_UNAVAILABLE).` : null,
      realizedPnlNetIdr: round2(realizedPnlNetIdr),
      dividendsReceivedIdr: round2(totalDividendsIdr),
      totalFeesPaidIdr: round2(totalFeesPaidIdr)
    },
    holdings: holdingsWithWeight,
    closedPositions,
    ledger: ledgerRows.reverse(),
    validationErrors
  };
}

module.exports = {
  LOT_SIZE,
  DEFAULT_BUY_FEE_PCT,
  DEFAULT_SELL_FEE_PCT,
  computePortfolioLedger
};
