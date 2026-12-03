import { BudgetConfig, CashMovement, Product, Transaction } from '../types';
import { parseLocalDate, roundCurrency, safePercent } from './financeHelpers';

export interface BudgetDistributionResult {
  income: number;
  grossSalesDeposits: number;
  salesRefundWithdrawals: number;
  thirdPartyPayouts: number;
  actual: {
    opEx: number;
    profit: number;
    investment: number;
  };
  target: {
    opEx: number;
    profit: number;
    investment: number;
  };
  progressPct: {
    opEx: number;
    profit: number;
    investment: number;
  };
  expenseSurplus: number;
  opExOverrun: number;
  investmentWithdrawals: number;
  remainingProfitAvailable: number;
  totalLiquidity: number;
}

/**
 * Pure, cash-basis budget distribution calculator.
 * - Net own cash income = sales deposits - sales refunds - third-party consignment payouts.
 * - Progress percentages are computed against each bucket's own budget target (never total income).
 * - Guarantees accounting consistency: when expenses% + profit% + investment% == 100 and there are no
 *   overruns exceeding liquidity, actual.investment + remainingProfitAvailable == totalLiquidity.
 */
export const computeBudgetDistribution = (
  cashMovements: CashMovement[],
  config: BudgetConfig,
  periodStart: Date,
  periodEnd: Date,
  accountingCutoffDate?: string
): BudgetDistributionResult => {
  const cutoffMs = accountingCutoffDate ? parseLocalDate(accountingCutoffDate).getTime() : null;
  const startMs = periodStart.getTime();
  const endMs = periodEnd.getTime();

  const relevantMovs = cashMovements.filter(m => {
    const ts = new Date(m.date).getTime();
    if (!Number.isFinite(ts)) return false;
    if (cutoffMs !== null && ts < cutoffMs) return false;
    return ts >= startMs && ts <= endMs;
  });

  const grossSalesDeposits = roundCurrency(
    relevantMovs
      .filter(m => m.type === 'DEPOSIT' && m.category === 'SALES')
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
  );
  const salesRefundWithdrawals = roundCurrency(
    relevantMovs
      .filter(m => m.type === 'WITHDRAWAL' && m.category === 'SALES')
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
  );
  const thirdPartyPayouts = roundCurrency(
    relevantMovs
      .filter(m => m.type === 'WITHDRAWAL' && m.category === 'THIRD_PARTY')
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
  );

  const income = roundCurrency(Math.max(0, grossSalesDeposits - salesRefundWithdrawals - thirdPartyPayouts));

  const rawOpEx = relevantMovs
    .filter(m => m.type === 'EXPENSE')
    .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  const purchaseReversals = relevantMovs
    .filter(
      m =>
        m.type === 'DEPOSIT' &&
        m.category === 'OPERATIONAL' &&
        (m.subCategory === 'PURCHASE_REVERSAL' || m.subCategory === 'Reversión Compra')
    )
    .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  const actualOpEx = roundCurrency(Math.max(0, rawOpEx - purchaseReversals));

  const actualProfitTaken = roundCurrency(
    relevantMovs
      .filter(m => m.type === 'WITHDRAWAL' && m.category === 'PROFIT')
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
  );
  const investmentWithdrawals = roundCurrency(
    relevantMovs
      .filter(m => m.type === 'WITHDRAWAL' && m.subCategory === 'Retiro Inversión')
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
  );

  const targetOpEx = roundCurrency(income * ((config.expensesPercentage || 0) / 100));
  const targetProfit = roundCurrency(income * ((config.profitPercentage || 0) / 100));
  const targetInvestment = roundCurrency(income * ((config.investmentPercentage || 0) / 100));

  const expenseSurplus = roundCurrency(Math.max(0, targetOpEx - actualOpEx));
  const opExOverrun = roundCurrency(Math.max(0, actualOpEx - targetOpEx));
  const profitOverrun = roundCurrency(Math.max(0, actualProfitTaken - targetProfit));

  const totalLiquidity = roundCurrency(
    Math.max(0, income - actualOpEx - actualProfitTaken - investmentWithdrawals)
  );
  const remainingProfitAvailable = roundCurrency(
    Math.max(0, Math.min(targetProfit - actualProfitTaken, totalLiquidity))
  );
  const actualInvestment = roundCurrency(
    Math.max(
      0,
      Math.min(
        targetInvestment + expenseSurplus - opExOverrun - profitOverrun - investmentWithdrawals,
        totalLiquidity - remainingProfitAvailable
      )
    )
  );

  return {
    income,
    grossSalesDeposits,
    salesRefundWithdrawals,
    thirdPartyPayouts,
    actual: {
      opEx: actualOpEx,
      profit: actualProfitTaken,
      investment: actualInvestment,
    },
    target: {
      opEx: targetOpEx,
      profit: targetProfit,
      investment: targetInvestment,
    },
    progressPct: {
      opEx: safePercent(actualOpEx, targetOpEx),
      profit: safePercent(actualProfitTaken, targetProfit),
      investment: safePercent(actualInvestment, targetInvestment),
    },
    expenseSurplus,
    opExOverrun,
    investmentWithdrawals,
    remainingProfitAvailable,
    totalLiquidity,
  };
};

export interface InventoryAuditItem {
  id: string;
  name: string;
  category: string;
  type: 'PRODUCT' | 'SERVICE' | 'SUPPLY';
  stock: number;
  sold30Days: number;
  daysRemaining: number;
  stockPotential: number;
}

export interface InventoryAuditResult {
  totalStockValue: number;
  totalPotentialRevenue: number;
  criticalCount: number;
  deadStockCount: number;
  items: InventoryAuditItem[];
}

/**
 * Pure inventory valuation & 30-day velocity audit.
 * - Includes legacy products where isActive is undefined (only skips explicit isActive === false).
 * - Clamps negative stock to 0 when computing cost/revenue valuation.
 * - Excludes cancelled, returned, and excludeFromReports transactions from 30d velocity.
 * - Excludes internal SUPPLY items from sellable critical/dead-stock alerts.
 */
export const computeInventoryAudit = (
  products: Product[],
  transactions: Transaction[],
  now: Date = new Date()
): InventoryAuditResult => {
  let totalStockValue = 0;
  let totalPotentialRevenue = 0;
  let criticalCount = 0;
  let deadStockCount = 0;
  const items: InventoryAuditItem[] = [];

  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 30);
  const thirtyDaysAgoMs = thirtyDaysAgo.getTime();

  const soldByProduct = new Map<string, number>();
  transactions.forEach(t => {
    if (t.status === 'cancelled' || t.status === 'returned' || t.excludeFromReports) return;
    const txMs = new Date(t.date).getTime();
    if (!Number.isFinite(txMs) || txMs < thirtyDaysAgoMs) return;
    t.items.forEach(it => {
      soldByProduct.set(it.id, (soldByProduct.get(it.id) || 0) + (Number(it.quantity) || 0));
    });
  });

  products.forEach(p => {
    if (p.isActive === false) return;

    let rawStock = Number(p.stock) || 0;
    let positiveStock = Math.max(0, rawStock);
    let value = (Number(p.cost) || 0) * positiveStock;
    let revenue = (Number(p.price) || 0) * positiveStock;

    if (p.hasVariants && p.variants && p.variants.length > 0) {
      rawStock = p.variants.reduce((acc, v) => acc + (Number(v.stock) || 0), 0);
      positiveStock = p.variants.reduce((acc, v) => acc + Math.max(0, Number(v.stock) || 0), 0);
      value = (Number(p.cost) || 0) * positiveStock;
      revenue = p.variants.reduce(
        (acc, v) => acc + (Number(v.price) || 0) * Math.max(0, Number(v.stock) || 0),
        0
      );
    }

    totalStockValue = roundCurrency(totalStockValue + value);
    totalPotentialRevenue = roundCurrency(totalPotentialRevenue + revenue);

    const sold30Days = soldByProduct.get(p.id) || 0;
    const daysRemaining = sold30Days > 0 ? positiveStock / (sold30Days / 30) : 999;

    const prodType = p.type || 'PRODUCT';
    if (prodType !== 'SUPPLY') {
      if (positiveStock > 0 && daysRemaining < 7) criticalCount += 1;
      if (positiveStock > 0 && sold30Days === 0) deadStockCount += 1;
    }

    items.push({
      id: p.id,
      name: p.name,
      category: p.category || 'General',
      type: prodType,
      stock: rawStock,
      sold30Days,
      daysRemaining,
      stockPotential: roundCurrency(revenue),
    });
  });

  return {
    totalStockValue,
    totalPotentialRevenue,
    criticalCount,
    deadStockCount,
    items,
  };
};
