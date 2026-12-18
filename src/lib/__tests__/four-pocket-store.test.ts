import assert from 'node:assert';
import { computeMonthlyExpenses, INCOME_PHASE_TEMPLATES } from '../four-pocket';

const mockStore = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mockStore.get(k) ?? null,
  setItem: (k: string, v: string) => mockStore.set(k, String(v)),
  removeItem: (k: string) => mockStore.delete(k),
};

async function runTests() {
  const { useFinanceStore } = await import('../../stores/useFinanceStore');

  console.log('Testing 4-Pocket Store Actions (Setup, Pay Cycle, Bills, Rebalance, Sweep)...');

  // Preserve existing BCA balance during setupFourPocketSystem
  useFinanceStore.setState((s) => ({
    wallets: [{ ...s.wallets[0], id: 'w-bca', name: 'Bank BCA', balance: 500_000 }],
    transactions: [],
    savingsGoals: [],
    budgetPlan: null,
    budgetHistory: [],
  }));

  // Test 1: setupFourPocketSystem creates 4 pockets & 2 BCA goals without wiping BCA balance
  const setupRes = useFinanceStore.getState().setupFourPocketSystem();
  assert.strictEqual(setupRes.walletsReady, true);
  assert.strictEqual(setupRes.goalsReady, true);

  let s = useFinanceStore.getState();
  assert.strictEqual(s.wallets.length, 4);
  const bca = s.wallets.find((w) => w.pocket_role === 'locked_savings')!;
  const spay = s.wallets.find((w) => w.pocket_role === 'fixed_bills')!;
  const bni = s.wallets.find((w) => w.pocket_role === 'planned_events')!;
  const gopay = s.wallets.find((w) => w.pocket_role === 'daily_free')!;
  assert.strictEqual(bca.balance, 500_000, 'Existing BCA balance must be preserved');
  assert.strictEqual(bni.minimum_buffer, 100_000);
  assert.strictEqual(gopay.is_default_daily, true);
  assert.strictEqual(s.activeWalletId, gopay.id, 'Active wallet switches off locked BCA to GoPay');
  assert.strictEqual(s.savingsGoals.length, 2);
  console.log('Test 1 Passed: setupFourPocketSystem preserves balances and creates 4 pockets + 2 BCA goals');

  // Test 2: MacBook floor protection rejects under-allocating MacBook (< 1.5jt)
  const tplDec = INCOME_PHASE_TEMPLATES.phase_1_dec;
  const rejectedCycle = s.startNewPayCycle({
    cycleStartDate: '2026-12-16',
    phaseId: 'phase_1_dec',
    salaryAmount: tplDec.salaryAmount,
    bcaAllocation: 2_000_000,
    macbookLockedAllocation: 1_000_000,
    shopeepayAllocation: tplDec.shopeepayAllocation,
    bniAllocation: tplDec.bniAllocation,
    bniBufferReserve: tplDec.bniBufferReserve,
    gopayAllocation: tplDec.gopayAllocation,
    transferAdminFee: tplDec.transferAdminFee,
    fixedItems: tplDec.fixedItems,
    eventBudgets: tplDec.eventBudgets,
  });
  assert.strictEqual(rejectedCycle.ok, false);
  console.log('Test 2 Passed: MacBook Pro M1 Rp 1.500.000/month floor is protected');

  // Test 3: startNewPayCycle distributes funds, logs BI-FAST Rp 2.500 from GoPay, and credits BCA goals
  const cycleRes = s.startNewPayCycle({
    cycleStartDate: '2026-12-16',
    phaseId: 'phase_1_dec',
    salaryAmount: tplDec.salaryAmount,
    bcaAllocation: tplDec.bcaAllocation,
    macbookLockedAllocation: tplDec.macbookLockedAllocation,
    shopeepayAllocation: tplDec.shopeepayAllocation,
    bniAllocation: tplDec.bniAllocation,
    bniBufferReserve: tplDec.bniBufferReserve,
    gopayAllocation: tplDec.gopayAllocation,
    transferAdminFee: tplDec.transferAdminFee,
    fixedItems: tplDec.fixedItems,
    eventBudgets: tplDec.eventBudgets,
  });
  assert.strictEqual(cycleRes.ok, true);

  s = useFinanceStore.getState();
  assert.strictEqual(s.budgetPlan?.cycleStartDate, '2026-12-16');
  assert.strictEqual(s.budgetPlan?.cycleEndDate, '2027-01-15');
  assert.strictEqual(s.wallets.find((w) => w.id === bca.id)!.balance, 2_500_000);
  assert.strictEqual(s.wallets.find((w) => w.id === spay.id)!.balance, 473_000);
  assert.strictEqual(s.wallets.find((w) => w.id === bni.id)!.balance, 2_320_000);
  assert.strictEqual(s.wallets.find((w) => w.id === gopay.id)!.balance, 730_000 - 2_500);

  const macGoal = s.savingsGoals.find((g) => g.goal_kind === 'locked_target')!;
  const efGoal = s.savingsGoals.find((g) => g.goal_kind === 'emergency_fund')!;
  assert.strictEqual(macGoal.current_amount, 1_500_000);
  assert.strictEqual(efGoal.current_amount, 500_000);
  console.log('Test 3 Passed: New 16-15 pay cycle distributes 4 pockets, logs BI-FAST fee, and credits BCA sub-pockets');

  // Test 4: 1-click ShopeePay recurring bill payment
  const claudeBill = s.budgetPlan!.fixedItems.find((f) => f.name.includes('Claude'))!;
  const paidOk = s.payRecurringBill(claudeBill.id);
  assert.strictEqual(paidOk, true);
  s = useFinanceStore.getState();
  assert.strictEqual(s.wallets.find((w) => w.id === spay.id)!.balance, 473_000 - 349_000);
  assert.strictEqual(
    s.budgetPlan!.fixedItems.find((f) => f.id === claudeBill.id)!.isPaid,
    true
  );
  console.log('Test 4 Passed: 1-click payRecurringBill deducts ShopeePay cleanly');

  // Test 5: Event expense & rebalancing (BNI->BNI and GoPay->BNI) never touches MacBook
  assert.strictEqual(s.recordEventExpense('evt-dec-family', 600_000, 'Makan keluarga'), true);
  s = useFinanceStore.getState();
  assert.strictEqual(s.wallets.find((w) => w.id === bni.id)!.balance, 2_320_000 - 600_000);

  // Rebalance 100k from Fancy Date -> Traktir Keluarga
  const reb1 = s.rebalanceEventBudget({
    targetEventId: 'evt-dec-family',
    sourceType: 'bni_event',
    sourceEventId: 'evt-dec-fancy',
    amount: 100_000,
  });
  assert.strictEqual(reb1.ok, true);

  // Rebalance 100k from GoPay -> Fancy Date
  const reb2 = s.rebalanceEventBudget({
    targetEventId: 'evt-dec-fancy',
    sourceType: 'gopay',
    amount: 100_000,
  });
  assert.strictEqual(reb2.ok, true);
  s = useFinanceStore.getState();
  assert.strictEqual(s.wallets.find((w) => w.id === gopay.id)!.balance, 727_500 - 100_000);
  assert.strictEqual(s.wallets.find((w) => w.id === bni.id)!.balance, 1_720_000 + 100_000);
  assert.strictEqual(
    s.savingsGoals.find((g) => g.goal_kind === 'locked_target')!.current_amount,
    1_500_000,
    'MacBook goal must stay untouched during rebalancing'
  );
  console.log('Test 5 Passed: Event expense & BNI/GoPay rebalancing preserve MacBook lock');

  // Test 6: End-of-cycle sweep transfers remaining GoPay + BNI above buffer into BCA Dana Darurat
  const gopayBeforeSweep = s.wallets.find((w) => w.id === gopay.id)!.balance; // 627_500
  const bniBeforeSweep = s.wallets.find((w) => w.id === bni.id)!.balance; // 1_820_000 (buffer 100_000 -> 1_720_000 sweepable)
  const bcaBeforeSweep = s.wallets.find((w) => w.id === bca.id)!.balance; // 2_500_000

  const sweepRes = s.executeEndOfCycleSweep();
  assert.strictEqual(sweepRes.ok, true);
  assert.strictEqual(sweepRes.gopaySwept, gopayBeforeSweep);
  assert.strictEqual(sweepRes.bniSwept, bniBeforeSweep - 100_000);
  assert.strictEqual(sweepRes.totalSwept, gopayBeforeSweep + (bniBeforeSweep - 100_000));

  s = useFinanceStore.getState();
  assert.strictEqual(s.wallets.find((w) => w.id === gopay.id)!.balance, 0);
  assert.strictEqual(s.wallets.find((w) => w.id === bni.id)!.balance, 100_000, 'BNI buffer kept intact');
  assert.strictEqual(s.wallets.find((w) => w.id === bca.id)!.balance, bcaBeforeSweep + sweepRes.totalSwept);
  assert.strictEqual(
    s.savingsGoals.find((g) => g.goal_kind === 'emergency_fund')!.current_amount,
    500_000 + sweepRes.totalSwept
  );
  console.log('Test 6 Passed: End-of-cycle sweep moves idle balances to BCA Dana Darurat while preserving BNI buffer');

  // Test 7: Non-destructive resetMonthlyExpenses zeroes Monthly Expenses without altering balances or transactions
  const txCountBeforeReset = s.transactions.length;
  const gopayBalanceBeforeReset = s.wallets.find((w) => w.id === gopay.id)!.balance;
  const activeCycle = {
    cycleStartDate: s.budgetPlan!.cycleStartDate,
    cycleEndDate: s.budgetPlan!.cycleEndDate,
  };
  const resetTimestamp = new Date(Date.now() + 5_000).toISOString();
  s.resetMonthlyExpenses(resetTimestamp);

  s = useFinanceStore.getState();
  assert.strictEqual(s.expensesResetAt, resetTimestamp);
  assert.strictEqual(s.budgetPlan?.pocketConfig?.expensesResetAt, resetTimestamp);
  assert.strictEqual(s.transactions.length, txCountBeforeReset, 'Reset must not delete transaction history');
  assert.strictEqual(
    s.wallets.find((w) => w.id === gopay.id)!.balance,
    gopayBalanceBeforeReset,
    'Reset must not alter wallet balances'
  );
  assert.strictEqual(
    computeMonthlyExpenses(s.transactions, activeCycle, s.expensesResetAt),
    0,
    'Monthly expenses must read 0 immediately after reset'
  );

  // Backdate earlier test transactions so a real-time reset precedes only the newly added expense
  const oldIso = new Date(Date.now() - 10_000).toISOString();
  useFinanceStore.setState((curr) => ({
    transactions: curr.transactions.map((tx) => ({
      ...tx,
      transaction_date: oldIso,
      created_at: oldIso,
    })),
  }));
  const realResetIso = new Date(Date.now() - 2_000).toISOString();
  s.resetMonthlyExpenses(realResetIso);
  s.updateWallet(gopay.id, { balance: 100_000 });
  s.addTransaction({
    wallet_id: gopay.id,
    type: 'expense',
    category: 'Makan & Minum',
    amount: 35_000,
    note: 'Nasi goreng setelah reset',
  });
  s = useFinanceStore.getState();
  assert.strictEqual(
    computeMonthlyExpenses(s.transactions, activeCycle, s.expensesResetAt),
    35_000,
    'Only expenses created after the reset checkpoint should be summed'
  );
  console.log('Test 7 Passed: resetMonthlyExpenses zeroes expenses safely and tracks post-reset spending');

  // Test 8: Custom cycle start & end dates + in-place edit preservation + invalid range rejection
  const invalidEndRes = s.startNewPayCycle({
    cycleStartDate: '2026-12-20',
    cycleEndDate: '2026-12-10',
    phaseId: 'phase_1_dec',
    salaryAmount: tplDec.salaryAmount,
    bcaAllocation: tplDec.bcaAllocation,
    macbookLockedAllocation: tplDec.macbookLockedAllocation,
    shopeepayAllocation: tplDec.shopeepayAllocation,
    bniAllocation: tplDec.bniAllocation,
    bniBufferReserve: tplDec.bniBufferReserve,
    gopayAllocation: tplDec.gopayAllocation,
    transferAdminFee: tplDec.transferAdminFee,
    fixedItems: tplDec.fixedItems,
    eventBudgets: tplDec.eventBudgets,
    distributeToWallets: false,
  });
  assert.strictEqual(invalidEndRes.ok, false, 'cycleEndDate before cycleStartDate must be rejected');

  const customCycleRes = s.startNewPayCycle({
    cycleStartDate: '2026-12-20',
    cycleEndDate: '2027-01-14',
    phaseId: 'phase_1_dec',
    salaryAmount: tplDec.salaryAmount,
    bcaAllocation: tplDec.bcaAllocation,
    macbookLockedAllocation: tplDec.macbookLockedAllocation,
    shopeepayAllocation: tplDec.shopeepayAllocation,
    bniAllocation: tplDec.bniAllocation,
    bniBufferReserve: tplDec.bniBufferReserve,
    gopayAllocation: tplDec.gopayAllocation,
    transferAdminFee: tplDec.transferAdminFee,
    fixedItems: tplDec.fixedItems,
    eventBudgets: tplDec.eventBudgets,
    distributeToWallets: false,
  });
  assert.strictEqual(customCycleRes.ok, true);
  s = useFinanceStore.getState();
  assert.strictEqual(s.budgetPlan?.cycleStartDate, '2026-12-20');
  assert.strictEqual(s.budgetPlan?.cycleEndDate, '2027-01-14');
  const historyLenBeforeEdit = s.budgetHistory.length;
  const planIdBeforeEdit = s.budgetPlan?.id;

  const editRes = s.startNewPayCycle({
    cycleStartDate: '2026-12-22',
    cycleEndDate: '2027-01-21',
    isEditingCurrent: true,
    phaseId: 'phase_1_dec',
    salaryAmount: tplDec.salaryAmount,
    bcaAllocation: tplDec.bcaAllocation,
    macbookLockedAllocation: tplDec.macbookLockedAllocation,
    shopeepayAllocation: tplDec.shopeepayAllocation,
    bniAllocation: tplDec.bniAllocation,
    bniBufferReserve: tplDec.bniBufferReserve,
    gopayAllocation: tplDec.gopayAllocation,
    transferAdminFee: tplDec.transferAdminFee,
    fixedItems: tplDec.fixedItems,
    eventBudgets: tplDec.eventBudgets,
    distributeToWallets: false,
  });
  assert.strictEqual(editRes.ok, true);
  s = useFinanceStore.getState();
  assert.strictEqual(s.budgetPlan?.id, planIdBeforeEdit, 'Editing current cycle updates in place');
  assert.strictEqual(s.budgetPlan?.cycleStartDate, '2026-12-22');
  assert.strictEqual(s.budgetPlan?.cycleEndDate, '2027-01-21');
  assert.strictEqual(s.budgetHistory.length, historyLenBeforeEdit, 'Editing in place must not archive duplicate history');

  s.saveBudgetPlan({
    salaryAmount: 6_000_000,
    cycleStartDate: '2026-12-25',
    cycleEndDate: '2027-01-20',
    isEditingCurrent: true,
    fixedItems: [],
    rules: s.budgetRules,
  });
  s = useFinanceStore.getState();
  assert.strictEqual(s.budgetPlan?.cycleStartDate, '2026-12-25');
  assert.strictEqual(s.budgetPlan?.cycleEndDate, '2027-01-20');
  console.log('Test 8 Passed: Custom cycle start/end dates & in-place edits work safely');

  console.log('All 4-Pocket Store tests passed successfully!');
}

runTests();
