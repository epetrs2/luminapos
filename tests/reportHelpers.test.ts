import { describe, it, expect } from 'vitest';
import { computeBudgetDistribution, computeInventoryAudit } from '../utils/reportHelpers';
import { BudgetConfig, CashMovement, Product, Transaction } from '../types';

const defaultConfig: BudgetConfig = {
  expensesPercentage: 50,
  investmentPercentage: 30,
  profitPercentage: 20,
  cycleType: 'MONTHLY',
  cycleLength: 30,
};

const periodStart = new Date(2026, 10, 1, 0, 0, 0, 0);
const periodEnd = new Date(2026, 10, 30, 23, 59, 59, 999);

const mov = (overrides: Partial<CashMovement>): CashMovement => ({
  id: 'm1',
  type: 'DEPOSIT',
  amount: 0,
  description: '',
  date: '2026-11-15T12:00:00.000Z',
  category: 'SALES',
  channel: 'CASH',
  ...overrides,
});

describe('computeBudgetDistribution', () => {
  it('reconciles investment + remaining profit == totalLiquidity to the penny', () => {
    const movements: CashMovement[] = [
      mov({ id: '1', type: 'DEPOSIT', category: 'SALES', amount: 10000 }),
      mov({ id: '2', type: 'EXPENSE', category: 'OPERATIONAL', amount: 3500 }),
      mov({ id: '3', type: 'WITHDRAWAL', category: 'PROFIT', amount: 500 }),
    ];

    const res = computeBudgetDistribution(movements, defaultConfig, periodStart, periodEnd);
    expect(res.income).toBe(10000);
    expect(res.target.opEx).toBe(5000);
    expect(res.target.investment).toBe(3000);
    expect(res.target.profit).toBe(2000);
    expect(res.expenseSurplus).toBe(1500);
    expect(res.actual.investment).toBe(4500);
    expect(res.remainingProfitAvailable).toBe(1500);
    expect(res.totalLiquidity).toBe(6000);
    expect(res.actual.investment + res.remainingProfitAvailable).toBe(res.totalLiquidity);
  });

  it('computes progress bar percentages against each bucket target (not total income)', () => {
    const movements: CashMovement[] = [
      mov({ id: '1', type: 'DEPOSIT', category: 'SALES', amount: 10000 }),
      mov({ id: '2', type: 'EXPENSE', category: 'OPERATIONAL', amount: 4500 }),
    ];

    const res = computeBudgetDistribution(movements, defaultConfig, periodStart, periodEnd);
    expect(res.progressPct.opEx).toBe(90);
  });

  it('subtracts sales refunds AND third-party consignment payouts from net own income', () => {
    const movements: CashMovement[] = [
      mov({ id: '1', type: 'DEPOSIT', category: 'SALES', amount: 10000 }),
      mov({ id: '2', type: 'WITHDRAWAL', category: 'SALES', amount: 500 }),
      mov({ id: '3', type: 'WITHDRAWAL', category: 'THIRD_PARTY', amount: 1500 }),
    ];

    const res = computeBudgetDistribution(movements, defaultConfig, periodStart, periodEnd);
    expect(res.income).toBe(8000);
    expect(res.target.opEx).toBe(4000);
    expect(res.target.investment).toBe(2400);
    expect(res.target.profit).toBe(1600);
  });

  it('handles OpEx and profit overruns cleanly without negative investment', () => {
    const movements: CashMovement[] = [
      mov({ id: '1', type: 'DEPOSIT', category: 'SALES', amount: 1000 }),
      mov({ id: '2', type: 'EXPENSE', category: 'OPERATIONAL', amount: 900 }),
      mov({ id: '3', type: 'WITHDRAWAL', category: 'PROFIT', amount: 300 }),
    ];

    const res = computeBudgetDistribution(movements, defaultConfig, periodStart, periodEnd);
    expect(res.actual.investment).toBe(0);
    expect(res.totalLiquidity).toBe(0);
  });

  it('respects accountingCutoffDate and ignores movements before cutoff', () => {
    const movements: CashMovement[] = [
      mov({ id: '1', type: 'DEPOSIT', category: 'SALES', amount: 5000, date: '2026-11-05T12:00:00.000Z' }),
      mov({ id: '2', type: 'DEPOSIT', category: 'SALES', amount: 2000, date: '2026-11-20T12:00:00.000Z' }),
    ];

    const res = computeBudgetDistribution(movements, defaultConfig, periodStart, periodEnd, '2026-11-15');
    expect(res.income).toBe(2000);
  });

  it('caps remainingProfitAvailable at totalLiquidity when OpEx overrun consumes investment', () => {
    const config63_27_10: BudgetConfig = {
      expensesPercentage: 63,
      profitPercentage: 27,
      investmentPercentage: 10,
      cycleType: 'MONTHLY',
    };
    const movements: CashMovement[] = [
      mov({ id: '1', type: 'DEPOSIT', category: 'SALES', amount: 2383 }),
      mov({ id: '2', type: 'EXPENSE', category: 'OPERATIONAL', amount: 2139 }),
    ];

    const res = computeBudgetDistribution(movements, config63_27_10, periodStart, periodEnd);
    expect(res.totalLiquidity).toBe(244);
    expect(res.actual.investment).toBe(0);
    expect(res.remainingProfitAvailable).toBe(244);
    expect(res.opExOverrun).toBeGreaterThan(0);
  });

  it('reduces actual OpEx when operational purchase reversals exist and tracks Retiro Inversión', () => {
    const movements: CashMovement[] = [
      mov({ id: '1', type: 'DEPOSIT', category: 'SALES', amount: 10000 }),
      mov({ id: '2', type: 'EXPENSE', category: 'OPERATIONAL', amount: 4000 }),
      mov({ id: '3', type: 'DEPOSIT', category: 'OPERATIONAL', subCategory: 'Reversión Compra', amount: 1000 }),
      mov({ id: '4', type: 'WITHDRAWAL', category: 'OTHER', subCategory: 'Retiro Inversión', amount: 500 }),
    ];

    const res = computeBudgetDistribution(movements, defaultConfig, periodStart, periodEnd);
    expect(res.actual.opEx).toBe(3000);
    expect(res.investmentWithdrawals).toBe(500);
    expect(res.totalLiquidity).toBe(6500);
    expect(res.actual.investment).toBe(4500);
  });
});

describe('computeInventoryAudit', () => {
  const makeProd = (overrides: Partial<Product>): Product => ({
    id: 'p1',
    name: 'Jocoque',
    sku: 'JOC-1',
    category: 'Lácteos',
    price: 100,
    cost: 40,
    stock: 10,
    taxRate: 0,
    hasVariants: false,
    ...overrides,
  });

  it('includes legacy products with undefined isActive, excludes explicit false, and clamps negative stock', () => {
    const products: Product[] = [
      makeProd({ id: 'p1', stock: 10, cost: 40, price: 100, isActive: undefined }),
      makeProd({ id: 'p2', stock: -5, cost: 50, price: 120, isActive: true }),
      makeProd({ id: 'p3', stock: 20, cost: 30, price: 80, isActive: false }),
      makeProd({ id: 's1', name: 'Envase 500g', type: 'SUPPLY', stock: 50, cost: 5, price: 0, isActive: true }),
    ];

    const tx: Transaction = {
      id: '1001',
      date: '2026-11-25T12:00:00.000Z',
      subtotal: 600,
      taxAmount: 0,
      discount: 0,
      shipping: 0,
      total: 600,
      items: [{ ...products[0], quantity: 6 }],
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      amountPaid: 600,
      status: 'completed',
      excludeFromReports: true,
    };

    const res = computeInventoryAudit(products, [tx], new Date('2026-11-29T12:00:00.000Z'));
    expect(res.totalStockValue).toBe(650);
    expect(res.totalPotentialRevenue).toBe(1000);
    expect(res.deadStockCount).toBe(1);
    expect(res.items.find(i => i.id === 'p1')?.sold30Days).toBe(0);
    expect(res.items.find(i => i.id === 'p3')).toBeUndefined();
  });
});
