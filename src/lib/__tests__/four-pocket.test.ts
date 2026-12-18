import assert from 'node:assert';
import {
  computeCashflowCapsules,
  computeCycleIncome,
  computeDailyPacing,
  computeMonthlyExpenses,
  computeSavingsRoadmap,
  computeSweepPreview,
  formatPayCycleLabel,
  getDailyExpenseWallets,
  getDaysUntilNextPayday,
  getDaysUntilNextPayday16,
  getDefaultDailyWallet,
  getLockedMacbookFloor,
  getNextPayCycle,
  getPayCycleForDate,
  getPhaseTemplateForCycle,
  getPreviousPayCycle,
  getSpendableBalance,
  INCOME_PHASE_TEMPLATES,
  isCycleEndSweepDay,
  isPaydayStartDay,
  MACBOOK_TARGET_AMOUNT,
  pickLatestResetAt,
  resolveSolidWalletColor,
} from '../four-pocket';
import { computePayCycleCategoryBreakdown } from '../finance-analytics';
import type { MonthlyBudgetPlan, SavingsGoal, Transaction, Wallet } from '../../types/database';

console.log('Testing 4-Pocket Pay Cycle, Templates, Pacing & 6-Month Roadmap...');

// Test 1: 16-15 Pay Cycle resolution across Dec->Jan, mid-month, and leap Feb
const dec16 = getPayCycleForDate('2026-12-16');
assert.strictEqual(dec16.cycleStartDate, '2026-12-16');
assert.strictEqual(dec16.cycleEndDate, '2027-01-15');
assert.strictEqual(formatPayCycleLabel(dec16.cycleStartDate, dec16.cycleEndDate), '16 Des – 15 Jan');

const jan10 = getPayCycleForDate('2027-01-10');
assert.strictEqual(jan10.cycleStartDate, '2026-12-16');
assert.strictEqual(jan10.cycleEndDate, '2027-01-15');

const feb2024 = getPayCycleForDate('2024-02-20');
assert.strictEqual(feb2024.cycleStartDate, '2024-02-16');
assert.strictEqual(feb2024.cycleEndDate, '2024-03-15');

const prevFromJan16 = getPreviousPayCycle('2027-01-16');
assert.strictEqual(prevFromJan16.cycleStartDate, '2026-12-16');
assert.strictEqual(prevFromJan16.cycleEndDate, '2027-01-15');

assert.strictEqual(getDaysUntilNextPayday16('2026-12-16'), 31);
assert.strictEqual(getDaysUntilNextPayday16('2027-01-15'), 1);
console.log('Test 1 Passed: 16-15 pay cycle boundaries & countdown days are exact');

// Test 2: All 4 income phase templates balance cleanly with zero Rupiah drift
for (const [key, tpl] of Object.entries(INCOME_PHASE_TEMPLATES)) {
  const pocketSum =
    tpl.bcaAllocation + tpl.shopeepayAllocation + tpl.bniAllocation + tpl.gopayAllocation;
  assert.strictEqual(pocketSum, tpl.salaryAmount, `${key} 4-pocket sum must equal salaryAmount`);
  assert.strictEqual(
    tpl.macbookLockedAllocation + tpl.emergencyFundAllocation,
    tpl.bcaAllocation,
    `${key} BCA sub-pockets must equal bcaAllocation`
  );
  const billsSum = tpl.fixedItems.reduce((s, f) => s + f.amount, 0);
  assert.strictEqual(billsSum, tpl.shopeepayAllocation, `${key} fixed bills must equal ShopeePay`);
  const eventsSum = tpl.eventBudgets.reduce((s, e) => s + e.allocated, 0);
  assert.strictEqual(
    eventsSum + tpl.bniBufferReserve,
    tpl.bniAllocation,
    `${key} BNI events + buffer must equal bniAllocation`
  );
}
assert.strictEqual(getPhaseTemplateForCycle('2026-12-16').phaseId, 'phase_1_dec');
assert.strictEqual(getPhaseTemplateForCycle('2027-01-16').phaseId, 'phase_1_jan');
assert.strictEqual(getPhaseTemplateForCycle('2027-03-16').phaseId, 'phase_2');
assert.strictEqual(getPhaseTemplateForCycle('2027-06-16').phaseId, 'phase_3');
assert.strictEqual(getLockedMacbookFloor('2026-12-16', 0), 1_500_000);
assert.strictEqual(getLockedMacbookFloor('2027-06-16', 9_000_000), 3_000_000);
assert.strictEqual(getLockedMacbookFloor('2027-06-16', 12_000_000), 0);
console.log('Test 2 Passed: Income phase templates & MacBook floor protection verified');

// Test 3: Wallet filtering (BCA hidden, GoPay default, BNI spendable buffer)
const wallets: Wallet[] = [
  { id: 'w-bca', name: 'Bank BCA', type: 'bank', balance: 2_000_000, color: '#3D6B99', pocket_role: 'locked_savings' },
  { id: 'w-spay', name: 'ShopeePay', type: 'ewallet', balance: 473_000, color: '#B86B46', pocket_role: 'fixed_bills' },
  { id: 'w-bni', name: 'Bank BNI', type: 'bank', balance: 1_100_000, color: '#6E659E', pocket_role: 'planned_events', minimum_buffer: 100_000 },
  { id: 'w-gopay', name: 'GoPay', type: 'ewallet', balance: 700_000, color: '#478266', pocket_role: 'daily_free', is_default_daily: true },
];

const dailyOptions = getDailyExpenseWallets(wallets);
assert.strictEqual(dailyOptions.some((w) => w.id === 'w-bca'), false);
assert.strictEqual(dailyOptions.length, 3);
assert.strictEqual(getDefaultDailyWallet(wallets, 'w-bca')?.id, 'w-gopay');
assert.strictEqual(getSpendableBalance(wallets[0]), 0);
assert.strictEqual(getSpendableBalance(wallets[2]), 1_000_000);
console.log('Test 3 Passed: BCA hidden from daily expenses, GoPay default, BNI buffer respected');

// Test 4: Daily Safe-to-Spend & Weekly Pacing colors (Green / Yellow / Red)
const activePlan: MonthlyBudgetPlan = {
  id: 'b-dec',
  cycleStartDate: '2026-12-16',
  cycleEndDate: '2027-01-15',
  salaryAmount: 5_523_000,
  fixedItems: INCOME_PHASE_TEMPLATES.phase_1_dec.fixedItems,
  rules: [],
  pocketConfig: {
    phaseId: 'phase_1_dec',
    phaseLabel: 'Fase 1 · Des 2026',
    bcaAllocation: 2_000_000,
    macbookLockedAllocation: 1_500_000,
    emergencyFundAllocation: 500_000,
    shopeepayAllocation: 473_000,
    bniAllocation: 2_320_000,
    bniBufferReserve: 100_000,
    gopayAllocation: 730_000,
    transferAdminFee: 2_500,
    eventBudgets: INCOME_PHASE_TEMPLATES.phase_1_dec.eventBudgets,
  },
  created_at: '2026-12-16T00:00:00Z',
  updated_at: '2026-12-16T00:00:00Z',
};

const baseDailyTx: Transaction[] = [
  { id: 'tx-fee', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Biaya Admin BI-FAST', amount: 2_500, note: 'BI-FAST', transaction_date: '2026-12-16' },
  { id: 'tx-fuel', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Transportasi', amount: 50_000, note: 'Pertamax', transaction_date: '2026-12-17' },
];
const pacingGreen = computeDailyPacing(wallets[3], activePlan, baseDailyTx, '2026-12-17');
assert.strictEqual(pacingGreen.daysToPayday16, 30);
assert.strictEqual(pacingGreen.safeToSpendPerDay, Math.floor(700_000 / 30));
assert.strictEqual(pacingGreen.weeklySpent, 50_000); // BI-FAST excluded
assert.strictEqual(pacingGreen.status, 'green');

const yellowTx: Transaction[] = [
  ...baseDailyTx,
  { id: 'tx-w1', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 90_000, note: 'Kopi', transaction_date: '2026-12-18' },
];
const pacingYellow = computeDailyPacing(wallets[3], activePlan, yellowTx, '2026-12-18');
assert.strictEqual(pacingYellow.status, 'yellow');

const redTx: Transaction[] = [
  ...yellowTx,
  { id: 'tx-w2', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Belanja', amount: 100_000, note: 'Over', transaction_date: '2026-12-19' },
];
const pacingRed = computeDailyPacing(wallets[3], activePlan, redTx, '2026-12-19');
assert.strictEqual(pacingRed.status, 'red');
console.log('Test 4 Passed: Daily Safe-to-Spend & Green/Yellow/Red pacing thresholds accurate');

// Test 5: End-of-cycle sweep preview protects BNI minimum_buffer
const sweep = computeSweepPreview(wallets, activePlan);
assert.strictEqual(sweep.gopaySweepable, 700_000);
assert.strictEqual(sweep.bniSweepable, 1_000_000);
assert.strictEqual(sweep.bniBufferKept, 100_000);
assert.strictEqual(sweep.totalSweepable, 1_700_000);
assert.strictEqual(sweep.hasTargets, true);
console.log('Test 5 Passed: End-of-cycle sweep preserves BNI buffer accurately');

// Test 6: 6-Month Roadmap reaches Rp 12.000.000 MacBook in Jun 2027 & reflects sweeps
const goals: SavingsGoal[] = [
  { id: 'g-mac', title: 'MacBook Pro M1', target_amount: 12_000_000, current_amount: 1_500_000, target_date: '2027-06-16', wallet_id: 'w-bca', goal_kind: 'locked_target', monthly_locked_amount: 1_500_000, is_allocation_locked: true },
  { id: 'g-ef', title: 'Dana Darurat', target_amount: 10_000_000, current_amount: 750_000, target_date: '2027-06-16', wallet_id: 'w-bca', goal_kind: 'emergency_fund' },
];
// Extra manual deposit of 250k on Dana Darurat (750k vs 500k plan) should reflect immediately
const roadmap = computeSavingsRoadmap(goals, activePlan, []);
assert.strictEqual(roadmap.rows.length, 7);
assert.strictEqual(roadmap.projectedMacbookJun2027, MACBOOK_TARGET_AMOUNT);
assert.strictEqual(roadmap.macbookOnTrack, true);
assert.strictEqual(roadmap.rows[0].emergencyContribution, 750_000);
console.log('Test 6 Passed: 6-Month Roadmap reaches 12jt MacBook target & reflects extra savings');

// Test 7: Pay Cycle 16-15 Category Breakdown spans Dec-Jan cleanly
const cycleTx: Transaction[] = [
  { id: 'c1', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 80_000, note: 'Dec', transaction_date: '2026-12-20' },
  { id: 'c2', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 20_000, note: 'Jan', transaction_date: '2027-01-05' },
  { id: 'c3', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 50_000, note: 'Prev cycle', transaction_date: '2026-11-25' },
];
const cycleBreakdown = computePayCycleCategoryBreakdown(cycleTx, '2027-01-10', activePlan);
assert.strictEqual(cycleBreakdown.monthKey, '16 Des – 15 Jan');
assert.strictEqual(cycleBreakdown.prevMonthKey, '16 Nov – 15 Des');
assert.strictEqual(cycleBreakdown.totalExpense, 100_000);
assert.strictEqual(cycleBreakdown.prevTotalExpense, 50_000);
assert.strictEqual(cycleBreakdown.totalDeltaPct, 100);
console.log('Test 7 Passed: Pay cycle category breakdown aggregates 16-15 across Dec/Jan boundary');

// Test 8: resolveSolidWalletColor maps legacy neon hexes to solid matte colors
assert.strictEqual(resolveSolidWalletColor({ name: 'Bank BCA', color: '#0066CC', pocket_role: 'locked_savings' }), '#1E2A38');
assert.strictEqual(resolveSolidWalletColor({ name: 'BNI', color: '#EA580C', pocket_role: 'planned_events' }), '#262436');
assert.strictEqual(resolveSolidWalletColor({ name: 'ShopeePay', color: '#FF6B00', pocket_role: 'fixed_bills' }), '#342620');
assert.strictEqual(resolveSolidWalletColor({ name: 'GoPay', color: '#10B981', pocket_role: 'daily_free' }), '#1E2D26');
assert.strictEqual(resolveSolidWalletColor({ name: 'Custom', color: '#1E2A38', pocket_role: null }), '#1E2A38');
console.log('Test 8 Passed: resolveSolidWalletColor eliminates legacy neon colors');

// Test 9: computeMonthlyExpenses & pickLatestResetAt
const expCycle = { cycleStartDate: '2026-12-16', cycleEndDate: '2027-01-15' };
const expTx: Transaction[] = [
  { id: 'e0', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan', amount: 15_000, note: 'Prev cycle', transaction_date: '2026-12-15T10:00:00.000Z' },
  { id: 'e1', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan', amount: 40_000, note: 'Before reset', transaction_date: '2026-12-16T08:00:00.000Z' },
  { id: 'e2', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Kopi', amount: 25_000, note: 'After reset', transaction_date: '2026-12-17T09:00:00.000Z' },
  { id: 'e3', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'income', category: 'Gaji', amount: 5_000_000, note: 'Income ignored', transaction_date: '2026-12-17T09:00:00.000Z' },
];
assert.strictEqual(computeMonthlyExpenses(expTx, expCycle, null), 65_000);
assert.strictEqual(computeMonthlyExpenses(expTx, expCycle, '2026-12-16T12:00:00.000Z'), 25_000);
// Stale reset from previous cycle must be ignored in the active cycle
assert.strictEqual(computeMonthlyExpenses(expTx, expCycle, '2026-11-20T12:00:00.000Z'), 65_000);
assert.strictEqual(
  pickLatestResetAt('2026-12-16T10:00:00.000Z', '2026-12-17T10:00:00.000Z'),
  '2026-12-17T10:00:00.000Z'
);
assert.strictEqual(pickLatestResetAt(null, null), null);
console.log('Test 9 Passed: computeMonthlyExpenses scopes by cycle & non-destructive reset timestamp');

// Test 10: computeCycleIncome, computeCashflowCapsules (weekly/monthly), and reset-aware Category Breakdown
const alignedCycle = { cycleStartDate: '2026-12-16', cycleEndDate: '2027-01-15' };
const alignedTx: Transaction[] = [
  // Previous cycle (16 Nov - 15 Des 2026)
  { id: 'a0', wallet_id: 'w-bca', to_wallet_id: null, project_id: null, type: 'income', category: 'Gajian', amount: 5_000_000, note: 'Nov salary', transaction_date: '2026-11-16T09:00:00.000Z' },
  { id: 'a1', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 200_000, note: 'Nov spend', transaction_date: '2026-11-20T09:00:00.000Z' },
  // Current cycle pre-reset
  { id: 'a2', wallet_id: 'w-bca', to_wallet_id: null, project_id: null, type: 'income', category: 'Gajian', amount: 5_523_000, note: 'Dec salary', transaction_date: '2026-12-16T08:00:00.000Z' },
  { id: 'a3', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 50_000, note: 'Pre-reset breakfast', transaction_date: '2026-12-16T09:00:00.000Z' },
  // Internal transfer (must never count as income or expense)
  { id: 'a4', wallet_id: 'w-gopay', to_wallet_id: 'w-bca', project_id: null, type: 'transfer', category: 'Sweep', amount: 300_000, note: 'Transfer', transaction_date: '2026-12-17T10:00:00.000Z' },
  // Current cycle post-reset (Week 1 and Week 2)
  { id: 'a5', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 75_000, note: 'Post-reset lunch', transaction_date: '2026-12-17T12:00:00.000Z' },
  { id: 'a6', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Transportasi', amount: 25_000, note: 'Week 2', transaction_date: '2026-12-25T12:00:00.000Z' },
];
const resetCheckpoint = '2026-12-16T12:00:00.000Z';

assert.strictEqual(computeCycleIncome(alignedTx, alignedCycle), 5_523_000);

const weeklyCaps = computeCashflowCapsules(alignedTx, alignedCycle, 'weekly', resetCheckpoint);
assert.strictEqual(weeklyCaps.length, 4);
assert.strictEqual(weeklyCaps.reduce((s, b) => s + b.inAmount, 0), 5_523_000);
assert.strictEqual(weeklyCaps.reduce((s, b) => s + b.outAmount, 0), 100_000);
assert.strictEqual(weeklyCaps[0].outAmount, 75_000);
assert.strictEqual(weeklyCaps[1].outAmount, 25_000);
for (const bar of weeklyCaps) {
  assert.ok(bar.inVal + bar.outVal <= 100, 'Stacked bar height must not exceed 100%');
}

const monthlyCaps = computeCashflowCapsules(alignedTx, alignedCycle, 'monthly', resetCheckpoint);
assert.strictEqual(monthlyCaps.length, 4);
assert.strictEqual(monthlyCaps[2].label, 'Nov');
assert.strictEqual(monthlyCaps[2].inAmount, 5_000_000);
assert.strictEqual(monthlyCaps[2].outAmount, 200_000); // Previous cycle unaffected by current reset
assert.strictEqual(monthlyCaps[3].label, 'Des');
assert.strictEqual(monthlyCaps[3].inAmount, 5_523_000);
assert.strictEqual(monthlyCaps[3].outAmount, 100_000); // Current cycle reflects reset

const resetBreakdown = computePayCycleCategoryBreakdown(alignedTx, '2026-12-25', activePlan, resetCheckpoint);
assert.strictEqual(resetBreakdown.totalExpense, 100_000);
assert.strictEqual(resetBreakdown.prevTotalExpense, 200_000);
console.log('Test 10 Passed: Cycle income, Weekly/Monthly capsules & Category Breakdown are aligned with reset');

// Test 11: Custom pay cycles (25th anchor, 1st anchor, 31st Feb clamping, non-1-month custom window)
const dec25 = getPayCycleForDate('2026-12-28', 25);
assert.strictEqual(dec25.cycleStartDate, '2026-12-25');
assert.strictEqual(dec25.cycleEndDate, '2027-01-24');
assert.strictEqual(getDaysUntilNextPayday('2027-01-10', 25), 15);

const prev25 = getPreviousPayCycle('2026-12-25', 25);
assert.strictEqual(prev25.cycleStartDate, '2026-11-25');
assert.strictEqual(prev25.cycleEndDate, '2026-12-24');

const next25 = getNextPayCycle('2026-12-25', 25);
assert.strictEqual(next25.cycleStartDate, '2027-01-25');
assert.strictEqual(next25.cycleEndDate, '2027-02-24');

const jan31 = getPayCycleForDate('2027-02-10', 31);
assert.strictEqual(jan31.cycleStartDate, '2027-01-31');
assert.strictEqual(jan31.cycleEndDate, '2027-02-27');
const feb28 = getNextPayCycle('2027-01-31', 31);
assert.strictEqual(feb28.cycleStartDate, '2027-02-28');
assert.strictEqual(feb28.cycleEndDate, '2027-03-30');

const customPlan: MonthlyBudgetPlan = {
  ...activePlan,
  id: 'b-custom-20',
  cycleStartDate: '2026-12-20',
  cycleEndDate: '2027-01-14',
};
assert.strictEqual(isPaydayStartDay('2026-12-20', customPlan), true);
assert.strictEqual(isPaydayStartDay('2027-01-15', customPlan), true);
assert.strictEqual(isPaydayStartDay('2026-12-16', customPlan), false);
assert.strictEqual(isCycleEndSweepDay('2027-01-14', customPlan), true);
assert.strictEqual(isCycleEndSweepDay('2027-01-15', customPlan), false);

const custom25Plan: MonthlyBudgetPlan = {
  ...activePlan,
  id: 'b-custom-25',
  cycleStartDate: '2026-12-25',
  cycleEndDate: '2027-01-24',
};
const pacing25 = computeDailyPacing(wallets[3], custom25Plan, baseDailyTx, '2027-01-10');
assert.strictEqual(pacing25.daysToNextPayday, 15);
assert.strictEqual(pacing25.nextPaydayDate, '2027-01-25');

const customTx: Transaction[] = [
  { id: 'cx0', wallet_id: 'w-bca', to_wallet_id: null, project_id: null, type: 'income', category: 'Gajian', amount: 5_000_000, note: 'Nov25', transaction_date: '2026-11-26' },
  { id: 'cx1', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 120_000, note: 'Nov25 spend', transaction_date: '2026-12-01' },
  { id: 'cx2', wallet_id: 'w-gopay', to_wallet_id: null, project_id: null, type: 'expense', category: 'Makan & Minum', amount: 80_000, note: 'Dec25 spend', transaction_date: '2027-01-02' },
];
const customCaps = computeCashflowCapsules(customTx, custom25Plan, 'monthly', null);
assert.strictEqual(customCaps[2].inAmount, 5_000_000);
assert.strictEqual(customCaps[2].outAmount, 120_000);
assert.strictEqual(customCaps[3].outAmount, 80_000);

const customBreakdown = computePayCycleCategoryBreakdown(customTx, '2027-01-02', custom25Plan);
assert.strictEqual(customBreakdown.monthKey, '25 Des – 24 Jan');
assert.strictEqual(customBreakdown.prevMonthKey, '25 Nov – 24 Des');
assert.strictEqual(customBreakdown.totalExpense, 80_000);
assert.strictEqual(customBreakdown.prevTotalExpense, 120_000);

const customRoadmap = computeSavingsRoadmap(goals, custom25Plan, []);
assert.strictEqual(customRoadmap.rows[0].status, 'current');
assert.strictEqual(customRoadmap.rows[0].cycleStartDate, '2026-12-25');
assert.strictEqual(customRoadmap.rows[1].cycleStartDate, '2027-01-25');
console.log('Test 11 Passed: Custom payday anchor, custom end date, pacing, capsules & roadmap verified');

console.log('All 4-Pocket Engine tests passed successfully!');
