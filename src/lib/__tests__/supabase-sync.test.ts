import assert from 'node:assert';

console.log('Testing Supabase Sync Echo Suppression, Selective Diffing & Silent Pull...');

// Mock localStorage before importing stores/sync
const mockStorage = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (key: string) => mockStorage.get(key) ?? null,
  setItem: (key: string, value: string) => mockStorage.set(key, String(value)),
  removeItem: (key: string) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

async function runTests() {
  const {
    REALTIME_ECHO_SUPPRESS_MS,
    shouldSuppressRealtimePull,
    getChangedFinanceTables,
    getChangedNotesTables,
    pullFromCloud,
    useSyncStore,
    markSynced,
    unsyncedOnly,
    MAX_AUTO_RETRIES,
    getRetryDelayMs,
    isAuthSessionError,
    shouldTriggerForegroundPull,
  } = await import('../supabase-sync');
  const { formatOwnerAuthReason } = await import('../supabase/client');

  // Row-level diff: only rows with a new reference are pushed incrementally
  const a = { id: 'a' };
  const b = { id: 'b' };
  markSynced([a, b]);
  const bEdited = { ...b, title: 'edited' };
  assert.deepStrictEqual(unsyncedOnly([a, bEdited], false), [bEdited], 'Only edited row is pushed');
  assert.deepStrictEqual(unsyncedOnly([a, bEdited], true), [a, bEdited], 'Force push sends every row');

  // Test 1: shouldSuppressRealtimePull guards
  assert.strictEqual(
    shouldSuppressRealtimePull({
      isSyncingDown: true,
      isPushing: false,
      hasPendingPush: false,
      lastPushFinishedAt: 0,
      now: 10000,
    }),
    true,
    'Must suppress realtime pull while syncing down'
  );
  assert.strictEqual(
    shouldSuppressRealtimePull({
      isSyncingDown: false,
      isPushing: true,
      hasPendingPush: false,
      lastPushFinishedAt: 0,
      now: 10000,
    }),
    true,
    'Must suppress realtime pull while pushing'
  );
  assert.strictEqual(
    shouldSuppressRealtimePull({
      isSyncingDown: false,
      isPushing: false,
      hasPendingPush: true,
      lastPushFinishedAt: 0,
      now: 10000,
    }),
    true,
    'Must suppress realtime pull while a debounced push is pending'
  );
  assert.strictEqual(
    shouldSuppressRealtimePull({
      isSyncingDown: false,
      isPushing: false,
      hasPendingPush: false,
      lastPushFinishedAt: 10000,
      now: 10000 + REALTIME_ECHO_SUPPRESS_MS - 1,
    }),
    true,
    'Must suppress realtime self-echo inside suppression window'
  );
  assert.strictEqual(
    shouldSuppressRealtimePull({
      isSyncingDown: false,
      isPushing: false,
      hasPendingPush: false,
      lastPushFinishedAt: 10000,
      now: 10000 + REALTIME_ECHO_SUPPRESS_MS,
    }),
    false,
    'Must allow realtime pull once suppression window expires'
  );
  assert.strictEqual(
    shouldSuppressRealtimePull({
      isSyncingDown: false,
      isPushing: false,
      hasPendingPush: false,
      lastPushFinishedAt: 0,
      now: 10000,
    }),
    false,
    'Must allow realtime pull when idle with no prior push'
  );
  console.log('Test 1 Passed: shouldSuppressRealtimePull handles all guards accurately');

  // Test 2: getChangedFinanceTables ignores UI-only state and detects changed slices
  const baseFinance = {
    wallets: [{ id: 'w1' }],
    transactions: [{ id: 't1' }],
    subscriptions: [{ id: 's1' }],
    budgetPlan: { id: 'b1' },
    budgetHistory: [{ id: 'bh1' }],
    debts: [{ id: 'd1' }],
  };
  assert.deepStrictEqual(
    getChangedFinanceTables(baseFinance, { ...baseFinance }),
    [],
    'Unchanged finance data slices (e.g. UI-only toggles) must return empty array'
  );
  assert.deepStrictEqual(
    getChangedFinanceTables(
      { ...baseFinance, wallets: [{ id: 'w1' }], transactions: [{ id: 't1' }] },
      baseFinance
    ),
    ['wallets', 'transactions'],
    'Changed wallets and transactions must be detected selectively'
  );
  assert.deepStrictEqual(
    getChangedFinanceTables(
      { ...baseFinance, budgetPlan: { id: 'b2' } },
      baseFinance
    ),
    ['budget_plans'],
    'Changed budgetPlan must flag budget_plans'
  );
  assert.deepStrictEqual(
    getChangedFinanceTables(
      { ...baseFinance, budgetHistory: [{ id: 'bh2' }] },
      baseFinance
    ),
    ['budget_plans'],
    'Changed budgetHistory must flag budget_plans'
  );
  assert.deepStrictEqual(
    getChangedFinanceTables(
      { ...baseFinance, subscriptions: [], debts: [], savingsGoals: [] },
      baseFinance
    ),
    ['subscriptions', 'debt_trackers', 'savings_goals'],
    'Changed subscriptions, debts, and savingsGoals must flag their respective tables'
  );
  console.log('Test 2 Passed: getChangedFinanceTables ignores UI state and diffs slices accurately');

  // Test 3: getChangedNotesTables selective diffing
  const baseNotes = {
    notes: [{ id: 'n1' }],
    contentIdeas: [{ id: 'c1' }],
  };
  assert.deepStrictEqual(getChangedNotesTables(baseNotes, { ...baseNotes }), []);
  assert.deepStrictEqual(
    getChangedNotesTables({ ...baseNotes, notes: [] }, baseNotes),
    ['notes']
  );
  assert.deepStrictEqual(
    getChangedNotesTables({ ...baseNotes, contentIdeas: [] }, baseNotes),
    ['content_ideas']
  );
  console.log('Test 3 Passed: getChangedNotesTables detects notes vs contentIdeas independently');

  // Test 4: pullFromCloud({ silent: true }) handles missing Supabase env cleanly
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  try {
    const ok = await pullFromCloud({ silent: true });
    assert.strictEqual(ok, false);
    assert.strictEqual(useSyncStore.getState().status, 'offline');
  } finally {
    if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevAnon !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
    if (prevPub !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
  }
  console.log('Test 4 Passed: pullFromCloud({ silent: true }) handles missing Supabase config cleanly');

  // Test 5: isAuthSessionError and getRetryDelayMs helpers
  assert.strictEqual(MAX_AUTO_RETRIES, 2);
  assert.strictEqual(getRetryDelayMs(0), 2000);
  assert.strictEqual(getRetryDelayMs(1), 5000);
  assert.strictEqual(getRetryDelayMs(2), 5000);

  assert.strictEqual(isAuthSessionError({ status: 401, message: 'Unauthorized' }), true);
  assert.strictEqual(isAuthSessionError({ code: 'PGRST301', message: 'JWT expired' }), true);
  assert.strictEqual(isAuthSessionError({ message: 'Invalid JWT token' }), true);
  assert.strictEqual(isAuthSessionError({ message: 'User not authenticated' }), true);
  assert.strictEqual(isAuthSessionError({ code: '23505', message: 'duplicate key' }), false);
  assert.strictEqual(isAuthSessionError(null), false);
  console.log('Test 5 Passed: isAuthSessionError and getRetryDelayMs work accurately');

  // Test 6: shouldTriggerForegroundPull bypasses cooldown when offline and respects guards
  assert.strictEqual(
    shouldTriggerForegroundPull({
      isVisible: true,
      isOnline: true,
      hasPendingPush: false,
      isSyncingDown: false,
      isPushing: false,
      currentStatus: 'synced',
      lastVisibilityPullAt: 10000,
      now: 15000,
      cooldownMs: 60000,
    }),
    false,
    'Synced state inside cooldown window must skip pull'
  );
  assert.strictEqual(
    shouldTriggerForegroundPull({
      isVisible: true,
      isOnline: true,
      hasPendingPush: false,
      isSyncingDown: false,
      isPushing: false,
      currentStatus: 'offline',
      lastVisibilityPullAt: 10000,
      now: 15000,
      cooldownMs: 60000,
    }),
    true,
    'Offline state must bypass cooldown to self-heal immediately on tab focus'
  );
  assert.strictEqual(
    shouldTriggerForegroundPull({
      isVisible: true,
      isOnline: false,
      hasPendingPush: false,
      isSyncingDown: false,
      isPushing: false,
      currentStatus: 'offline',
      lastVisibilityPullAt: 0,
      now: 90000,
    }),
    false,
    'Must not pull while browser reports offline'
  );
  assert.strictEqual(
    shouldTriggerForegroundPull({
      isVisible: false,
      isOnline: true,
      hasPendingPush: false,
      isSyncingDown: false,
      isPushing: false,
      currentStatus: 'offline',
      lastVisibilityPullAt: 0,
      now: 90000,
    }),
    false,
    'Must not pull while tab is hidden'
  );
  console.log('Test 6 Passed: shouldTriggerForegroundPull handles cooldown bypass & guards accurately');

  // Test 7: formatOwnerAuthReason returns safe actionable Indonesian diagnostics
  assert.ok(formatOwnerAuthReason('missing_owner_env').includes('SUPABASE_OWNER_EMAIL'));
  assert.ok(formatOwnerAuthReason('email_not_confirmed').includes('Confirmed'));
  assert.ok(formatOwnerAuthReason('invalid_credentials').includes('tidak cocok'));
  assert.ok(formatOwnerAuthReason('missing_supabase_env').includes('NEXT_PUBLIC_SUPABASE'));
  assert.ok(formatOwnerAuthReason(null).includes('Gagal sign-in'));
  console.log('Test 7 Passed: formatOwnerAuthReason maps all failure reasons safely');

  console.log('All Supabase Sync tests passed successfully!');
}

runTests();
