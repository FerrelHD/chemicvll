import assert from 'node:assert';
import { useFinanceStore } from '../../stores/useFinanceStore';

console.log('Testing Savings Goals Store Actions...');

// Test 1: Invalid goal rejected
const badGoal = useFinanceStore.getState().addSavingsGoal({
  title: '  ',
  target_amount: 0,
  current_amount: 0,
  target_date: null,
});
assert.strictEqual(badGoal, false, 'Empty title / zero target must fail');

// Test 2: Add valid savings goal
const okGoal = useFinanceStore.getState().addSavingsGoal({
  title: 'Dana Darurat',
  target_amount: 10_000_000,
  current_amount: 2_000_000,
  target_date: '2027-06-01',
  color: '#FF6B00',
});
assert.strictEqual(okGoal, true);
const goals = useFinanceStore.getState().savingsGoals;
assert.strictEqual(goals.length, 1);
const goalId = goals[0].id;
assert.strictEqual(goals[0].title, 'Dana Darurat');
assert.strictEqual(goals[0].current_amount, 2_000_000);
console.log('Test 1 Passed: Goal creation validates input cleanly');

// Test 3: Contribute with wallet deduction updates wallet & records Tabungan expense
useFinanceStore.setState((s) => ({
  wallets: [
    {
      ...s.wallets[0],
      id: 'w-bca',
      balance: 5_000_000,
    },
  ],
  activeWalletId: 'w-bca',
  transactions: [],
}));

const badContrib = useFinanceStore.getState().contributeSavingsGoal(goalId, -500);
assert.strictEqual(badContrib, false, 'Negative contribution must fail');

const walletContrib = useFinanceStore.getState().contributeSavingsGoal(goalId, 1_500_000, {
  deductWalletId: 'w-bca',
});
assert.strictEqual(walletContrib, true);

let state = useFinanceStore.getState();
assert.strictEqual(state.savingsGoals[0].current_amount, 3_500_000);
assert.strictEqual(state.wallets[0].balance, 3_500_000);
assert.strictEqual(state.transactions.length, 1);
assert.strictEqual(state.transactions[0].category, 'Tabungan');
assert.strictEqual(state.transactions[0].amount, 1_500_000);
console.log('Test 2 Passed: Wallet-linked contribution deducts wallet and records Tabungan tx');

// Test 4: Manual contribution without wallet deduction leaves wallet/tx untouched
const manualContrib = useFinanceStore.getState().contributeSavingsGoal(goalId, 500_000);
assert.strictEqual(manualContrib, true);
state = useFinanceStore.getState();
assert.strictEqual(state.savingsGoals[0].current_amount, 4_000_000);
assert.strictEqual(state.wallets[0].balance, 3_500_000);
assert.strictEqual(state.transactions.length, 1);
console.log('Test 3 Passed: Manual contribution updates progress without touching wallet balance');

// Test 5: Delete savings goal removes from state
useFinanceStore.getState().deleteSavingsGoal(goalId);
assert.strictEqual(useFinanceStore.getState().savingsGoals.length, 0);
console.log('Test 4 Passed: Delete savings goal works');

console.log('All Savings Goals tests passed successfully!');
