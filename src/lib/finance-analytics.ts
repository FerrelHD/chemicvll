import { MonthlyBudgetPlan, Transaction } from '@/types/database';
import { isFixedPaymentCategory, toLocalDateKey } from '@/lib/budget-utils';
import {
  formatPayCycleLabel,
  getPayCycleForDate,
  getPreviousPayCycle,
  isExpenseIncludedInCycle,
} from '@/lib/four-pocket';

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  prevAmount: number;
  sharePct: number;
  deltaPct: number | null;
  txCount: number;
}

export interface CategoryBreakdownResult {
  monthKey: string;
  prevMonthKey: string;
  totalExpense: number;
  prevTotalExpense: number;
  totalDeltaPct: number | null;
  categories: CategoryBreakdownItem[];
}

function getPrevMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const prevYear = m === 1 ? y - 1 : y;
  const prevMonth = m === 1 ? 12 : m - 1;
  return `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
}

function normalizeExpenseCategory(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Lainnya';
  if (isFixedPaymentCategory(trimmed)) {
    const stripped = trimmed.replace(/^pos\s*fix:\s*/i, '').trim();
    return stripped || 'Pos Fix';
  }
  return trimmed;
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

/**
 * Aggregates current-month expense categories against the previous calendar month.
 * Strictly excludes income and internal wallet transfers to avoid double-counting.
 */
export function computeCategoryBreakdown(
  transactions: Transaction[],
  referenceDate?: Date | string
): CategoryBreakdownResult {
  const monthKey = toLocalDateKey(referenceDate).slice(0, 7);
  const prevMonthKey = getPrevMonthKey(monthKey);

  const currentMap = new Map<string, { amount: number; count: number }>();
  const prevMap = new Map<string, number>();

  let totalExpense = 0;
  let prevTotalExpense = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const amount = Math.max(0, Number(tx.amount) || 0);
    if (amount === 0) continue;

    const txMonthKey = toLocalDateKey(tx.transaction_date).slice(0, 7);
    const category = normalizeExpenseCategory(tx.category);

    if (txMonthKey === monthKey) {
      totalExpense += amount;
      const existing = currentMap.get(category) || { amount: 0, count: 0 };
      currentMap.set(category, {
        amount: existing.amount + amount,
        count: existing.count + 1,
      });
    } else if (txMonthKey === prevMonthKey) {
      prevTotalExpense += amount;
      prevMap.set(category, (prevMap.get(category) || 0) + amount);
    }
  }

  const categories: CategoryBreakdownItem[] = Array.from(currentMap.entries())
    .map(([category, { amount, count }]) => {
      const prevAmount = prevMap.get(category) || 0;
      const sharePct =
        totalExpense > 0 ? Number(((amount / totalExpense) * 100).toFixed(1)) : 0;
      return {
        category,
        amount,
        prevAmount,
        sharePct,
        deltaPct: computeDeltaPct(amount, prevAmount),
        txCount: count,
      };
    })
    .sort((a, b) => b.amount - a.amount || b.txCount - a.txCount);

  return {
    monthKey,
    prevMonthKey,
    totalExpense,
    prevTotalExpense,
    totalDeltaPct: computeDeltaPct(totalExpense, prevTotalExpense),
    categories,
  };
}

/**
 * Aggregates expense categories across the active 16th-to-15th pay cycle
 * compared against the immediately preceding 16th-to-15th pay cycle.
 */
export function computePayCycleCategoryBreakdown(
  transactions: Transaction[],
  referenceDate?: Date | string,
  activePlan?: MonthlyBudgetPlan | null,
  expensesResetAt?: string | null
): CategoryBreakdownResult {
  const currentCycle = activePlan
    ? {
        cycleStartDate: activePlan.cycleStartDate,
        cycleEndDate: activePlan.cycleEndDate,
      }
    : getPayCycleForDate(referenceDate);
  const prevCycle = getPreviousPayCycle(currentCycle.cycleStartDate);

  const monthKey = formatPayCycleLabel(currentCycle.cycleStartDate, currentCycle.cycleEndDate);
  const prevMonthKey = formatPayCycleLabel(prevCycle.cycleStartDate, prevCycle.cycleEndDate);

  const currentMap = new Map<string, { amount: number; count: number }>();
  const prevMap = new Map<string, number>();

  let totalExpense = 0;
  let prevTotalExpense = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const amount = Math.max(0, Number(tx.amount) || 0);
    if (amount === 0) continue;

    const txKey = toLocalDateKey(tx.transaction_date);
    const category = normalizeExpenseCategory(tx.category);

    if (isExpenseIncludedInCycle(tx, currentCycle, expensesResetAt)) {
      totalExpense += amount;
      const existing = currentMap.get(category) || { amount: 0, count: 0 };
      currentMap.set(category, {
        amount: existing.amount + amount,
        count: existing.count + 1,
      });
    } else if (txKey >= prevCycle.cycleStartDate && txKey <= prevCycle.cycleEndDate) {
      prevTotalExpense += amount;
      prevMap.set(category, (prevMap.get(category) || 0) + amount);
    }
  }

  const categories: CategoryBreakdownItem[] = Array.from(currentMap.entries())
    .map(([category, { amount, count }]) => {
      const prevAmount = prevMap.get(category) || 0;
      const sharePct =
        totalExpense > 0 ? Number(((amount / totalExpense) * 100).toFixed(1)) : 0;
      return {
        category,
        amount,
        prevAmount,
        sharePct,
        deltaPct: computeDeltaPct(amount, prevAmount),
        txCount: count,
      };
    })
    .sort((a, b) => b.amount - a.amount || b.txCount - a.txCount);

  return {
    monthKey,
    prevMonthKey,
    totalExpense,
    prevTotalExpense,
    totalDeltaPct: computeDeltaPct(totalExpense, prevTotalExpense),
    categories,
  };
}
