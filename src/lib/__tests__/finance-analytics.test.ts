import assert from 'node:assert';
import { computeCategoryBreakdown } from '../finance-analytics';
import type { Transaction } from '../../types/database';

console.log('Testing Category Spending Breakdown Engine...');

const baseTx = (overrides: Partial<Transaction>): Transaction => ({
  id: `tx-${Math.random()}`,
  wallet_id: 'w-bca',
  to_wallet_id: null,
  project_id: null,
  type: 'expense',
  category: 'Makan & Minum',
  amount: 50_000,
  note: null,
  transaction_date: '2026-12-05T10:00:00.000Z',
  ...overrides,
});

// Test 1: Empty transactions
const empty = computeCategoryBreakdown([], '2026-12-07');
assert.strictEqual(empty.monthKey, '2026-12');
assert.strictEqual(empty.prevMonthKey, '2026-11');
assert.strictEqual(empty.totalExpense, 0);
assert.strictEqual(empty.prevTotalExpense, 0);
assert.strictEqual(empty.totalDeltaPct, null);
assert.strictEqual(empty.categories.length, 0);
console.log('Test 1 Passed: Empty transactions handled cleanly');

// Test 2: Excludes income and transfers, strips Pos Fix prefix, sorts descending
const sample: Transaction[] = [
  baseTx({ id: '1', type: 'income', category: 'Gaji', amount: 10_000_000 }),
  baseTx({ id: '2', type: 'transfer', to_wallet_id: 'w-gopay', category: 'Transfer', amount: 500_000 }),
  baseTx({ id: '3', category: 'Makan & Minum', amount: 150_000 }),
  baseTx({ id: '4', category: 'Makan & Minum', amount: 50_000 }),
  baseTx({ id: '5', category: 'Transportasi', amount: 100_000 }),
  baseTx({ id: '6', category: 'Pos Fix: Kos', amount: 500_000 }),
  // Previous month (November 2026)
  baseTx({
    id: '7',
    category: 'Makan & Minum',
    amount: 100_000,
    transaction_date: '2026-11-15T10:00:00.000Z',
  }),
  baseTx({
    id: '8',
    category: 'Kos',
    amount: 500_000,
    transaction_date: '2026-11-02T10:00:00.000Z',
  }),
];

const res = computeCategoryBreakdown(sample, '2026-12-07');
assert.strictEqual(res.totalExpense, 800_000);
assert.strictEqual(res.prevTotalExpense, 600_000);
assert.strictEqual(res.categories.length, 3);

assert.strictEqual(res.categories[0].category, 'Kos');
assert.strictEqual(res.categories[0].amount, 500_000);
assert.strictEqual(res.categories[0].deltaPct, 0);

assert.strictEqual(res.categories[1].category, 'Makan & Minum');
assert.strictEqual(res.categories[1].amount, 200_000);
assert.strictEqual(res.categories[1].txCount, 2);
assert.strictEqual(res.categories[1].sharePct, 25);
assert.strictEqual(res.categories[1].deltaPct, 100);

assert.strictEqual(res.categories[2].category, 'Transportasi');
assert.strictEqual(res.categories[2].amount, 100_000);
assert.strictEqual(res.categories[2].deltaPct, null);
console.log('Test 2 Passed: Excludes income/transfer, sorts, and computes MoM deltas accurately');

// Test 3: Year boundary previous month (Jan -> Dec)
const janRes = computeCategoryBreakdown(
  [
    baseTx({ id: 'j1', amount: 100_000, transaction_date: '2027-01-10' }),
    baseTx({ id: 'd1', amount: 200_000, transaction_date: '2026-12-20' }),
  ],
  '2027-01-15'
);
assert.strictEqual(janRes.monthKey, '2027-01');
assert.strictEqual(janRes.prevMonthKey, '2026-12');
assert.strictEqual(janRes.totalDeltaPct, -50);
console.log('Test 3 Passed: January -> December year rollover handled accurately');

console.log('All Category Spending Breakdown tests passed successfully!');
