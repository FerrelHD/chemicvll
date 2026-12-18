import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  Wallet,
  Transaction,
  Subscription,
  BudgetSplitRule,
  FixedAllocation,
  MonthlyBudgetPlan,
  DebtTracker,
  SavingsGoal,
  IncomePhaseId,
  EventBudgetItem,
  PocketCycleConfig,
  RebalanceLogItem,
  CycleSweepRecord,
} from '@/types/database';
import { deleteFromCloud } from '@/lib/supabase-delete';
import {
  computePaydayCycle,
  getReversibleCycleTransactionIds,
  isFixedPaymentCategory,
  parseFixedPaymentCategory,
  toLocalDateKey,
} from '@/lib/budget-utils';
import {
  computeSweepPreview,
  DEFAULT_BNI_BUFFER,
  getDefaultDailyWallet,
  getLockedMacbookFloor,
  getPhaseTemplateById,
  getWalletByRole,
  MACBOOK_TARGET_AMOUNT,
} from '@/lib/four-pocket';

function syncFinanceChangesNow(): void {
  if (typeof window === 'undefined') return;
  void import('@/lib/supabase-sync').then(({ pushAllToCloud }) => pushAllToCloud());
}

export const DEFAULT_BUDGET_RULES: BudgetSplitRule[] = [
  {
    id: 'rule-needs',
    name: 'Kebutuhan & Makan',
    percentage: 45,
    categories: ['Makan & Minum', 'Transportasi', 'Tagihan'],
    color: '#FF6B00',
  },
  {
    id: 'rule-savings',
    name: 'Tabungan & Investasi',
    percentage: 30,
    categories: ['Tabungan', 'Investasi'],
    color: '#10B981',
    isSavings: true,
  },
  {
    id: 'rule-lifestyle',
    name: 'Lifestyle & Tech',
    percentage: 15,
    categories: ['Belanja', 'Dev / Tech'],
    color: '#7C3AED',
  },
  {
    id: 'rule-reserve',
    name: 'Dana Cadangan',
    percentage: 10,
    categories: ['Lainnya', 'Umum'],
    color: '#3B82F6',
  },
];

export interface SaveBudgetPlanInput {
  salaryAmount: number;
  cycleStartDate: string;
  cycleEndDate?: string;
  isEditingCurrent?: boolean;
  fixedItems: FixedAllocation[];
  rules: BudgetSplitRule[];
  logIncomeToWalletId?: string | null;
  pocketConfig?: PocketCycleConfig | null;
}

export interface StartNewPayCycleInput {
  cycleStartDate: string;
  cycleEndDate?: string;
  isEditingCurrent?: boolean;
  phaseId: IncomePhaseId;
  salaryAmount: number;
  bcaAllocation: number;
  macbookLockedAllocation: number;
  shopeepayAllocation: number;
  bniAllocation: number;
  bniBufferReserve: number;
  gopayAllocation: number;
  transferAdminFee: number;
  fixedItems: FixedAllocation[];
  eventBudgets: EventBudgetItem[];
  distributeToWallets?: boolean;
}

export interface RebalanceEventInput {
  targetEventId: string;
  sourceType: 'bni_event' | 'gopay';
  sourceEventId?: string;
  amount: number;
}

interface FinanceState {
  wallets: Wallet[];
  activeWalletId: string;
  transactions: Transaction[];
  subscriptions: Subscription[];
  debts: DebtTracker[];
  savingsGoals: SavingsGoal[];
  budgetPlan: MonthlyBudgetPlan | null;
  budgetRules: BudgetSplitRule[];
  budgetHistory: MonthlyBudgetPlan[];
  expensesResetAt: string | null;
  isPrivacyMode: boolean;
  togglePrivacyMode: () => void;
  setPrivacyMode: (val: boolean) => void;
  setActiveWalletId: (id: string) => void;
  addWallet: (wallet: Omit<Wallet, 'id' | 'created_at'>) => void;
  updateWallet: (id: string, updates: Partial<Wallet>) => void;
  deleteWallet: (id: string) => void;
  addTransaction: (data: {
    wallet_id: string;
    to_wallet_id?: string | null;
    type: 'income' | 'expense' | 'transfer';
    category: string;
    amount: number;
    note?: string | null;
  }) => boolean;
  deleteTransaction: (id: string) => void;
  addSubscription: (sub: Omit<Subscription, 'id' | 'created_at'>) => void;
  deleteSubscription: (id: string) => void;
  addDebt: (debt: Omit<DebtTracker, 'id' | 'created_at'>) => void;
  settleDebt: (id: string, creditWalletId?: string | null) => void;
  deleteDebt: (id: string) => void;
  addSavingsGoal: (goal: Omit<SavingsGoal, 'id' | 'created_at' | 'updated_at'>) => boolean;
  contributeSavingsGoal: (
    id: string,
    amount: number,
    options?: { deductWalletId?: string | null }
  ) => boolean;
  deleteSavingsGoal: (id: string) => void;
  saveBudgetPlan: (input: SaveBudgetPlanInput) => void;
  updateBudgetRules: (rules: BudgetSplitRule[]) => void;
  toggleFixedItemPaid: (fixedId: string, deductWalletId?: string | null) => void;
  resetBudgetPlan: (options?: { revertTransactions?: boolean }) => void;
  resetMonthlyExpenses: (resetAt?: string) => void;
  setupFourPocketSystem: () => { walletsReady: boolean; goalsReady: boolean };
  startNewPayCycle: (input: StartNewPayCycleInput) => { ok: boolean; error?: string };
  payRecurringBill: (fixedId: string) => boolean;
  recordEventExpense: (eventId: string, amount: number, note?: string) => boolean;
  rebalanceEventBudget: (input: RebalanceEventInput) => { ok: boolean; error?: string };
  executeEndOfCycleSweep: () => {
    ok: boolean;
    gopaySwept: number;
    bniSwept: number;
    totalSwept: number;
    error?: string;
  };
}

function applyBalanceDelta(
  wallets: Wallet[],
  walletId: string,
  toWalletId: string | null,
  type: 'income' | 'expense' | 'transfer',
  amount: number
): Wallet[] {
  return wallets.map((w) => {
    if (type === 'income' && w.id === walletId) {
      return { ...w, balance: w.balance + amount };
    }
    if (type === 'expense' && w.id === walletId) {
      return { ...w, balance: w.balance - amount };
    }
    if (type === 'transfer') {
      if (w.id === walletId) return { ...w, balance: w.balance - amount };
      if (w.id === toWalletId) return { ...w, balance: w.balance + amount };
    }
    return w;
  });
}

const INITIAL_WALLETS: Wallet[] = [
  {
    id: 'w-bca',
    name: 'Bank BCA',
    type: 'bank',
    balance: 0,
    color: '#1E2A38',
    card_label: 'Brankas Tabungan',
    account_number: '8492',
    holder_name: 'FERREL',
    expiry: '11/28',
    pocket_role: 'locked_savings',
    minimum_buffer: 0,
    is_default_daily: false,
  },
];

const INITIAL_TRANSACTIONS: Transaction[] = [];

const INITIAL_SUBSCRIPTIONS: Subscription[] = [];

export const useFinanceStore = create<FinanceState>()(
  persist(
    (set, get) => ({
      wallets: INITIAL_WALLETS,
      activeWalletId: 'w-bca',
      transactions: INITIAL_TRANSACTIONS,
      subscriptions: INITIAL_SUBSCRIPTIONS,
      debts: [],
      savingsGoals: [],
      budgetPlan: null,
      budgetRules: DEFAULT_BUDGET_RULES,
      budgetHistory: [],
      expensesResetAt: null,
      isPrivacyMode: true,
      togglePrivacyMode: () => set((state) => ({ isPrivacyMode: !state.isPrivacyMode })),
      setPrivacyMode: (val) => set({ isPrivacyMode: val }),
      setActiveWalletId: (id) => set({ activeWalletId: id }),
      addWallet: (wallet) =>
        set((state) => {
          const newWallet: Wallet = {
            ...wallet,
            id: `w-${Date.now()}`,
            created_at: new Date().toISOString(),
          };
          return {
            wallets: [...state.wallets, newWallet],
            activeWalletId: state.wallets.length === 0 ? newWallet.id : state.activeWalletId,
          };
        }),
      updateWallet: (id, updates) =>
        set((state) => ({
          wallets: state.wallets.map((w) => (w.id === id ? { ...w, ...updates } : w)),
        })),
      deleteWallet: (id) => {
        set((state) => {
          const filtered = state.wallets.filter((w) => w.id !== id);
          return {
            wallets: filtered,
            transactions: state.transactions
              .filter((tx) => tx.wallet_id !== id)
              .map((tx) => (tx.to_wallet_id === id ? { ...tx, to_wallet_id: null } : tx)),
            subscriptions: state.subscriptions.map((s) =>
              s.wallet_id === id ? { ...s, wallet_id: null } : s
            ),
            activeWalletId: state.activeWalletId === id ? (filtered[0]?.id || '') : state.activeWalletId,
          };
        });
        deleteFromCloud('wallets', id);
      },
      addTransaction: ({ wallet_id, to_wallet_id, type, category, amount, note }) => {
        // Reject rather than record a transaction whose money would vanish:
        // a missing source, or a transfer without a real, different destination.
        const { wallets } = get();
        const hasWallet = (id: string | null | undefined) => Boolean(id && wallets.some((w) => w.id === id));
        if (!hasWallet(wallet_id)) return false;
        if (type === 'transfer' && (!hasWallet(to_wallet_id) || to_wallet_id === wallet_id)) return false;

        set((state) => {
          const nowIso = new Date().toISOString();
          const newTx: Transaction = {
            id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            wallet_id,
            to_wallet_id: to_wallet_id || null,
            project_id: null,
            type,
            category,
            amount,
            note: note || null,
            transaction_date: nowIso,
            created_at: nowIso,
          };

          const updatedWallets = applyBalanceDelta(
            state.wallets,
            wallet_id,
            to_wallet_id || null,
            type,
            amount
          );

          return {
            wallets: updatedWallets,
            transactions: [newTx, ...state.transactions],
          };
        });
        return true;
      },
      deleteTransaction: (id) => {
        const targetTx = get().transactions.find((t) => t.id === id);
        if (!targetTx) return;

        void deleteFromCloud('transactions', id);

        set((state) => {
          const nextWallets = applyBalanceDelta(
            state.wallets,
            targetTx.wallet_id,
            targetTx.to_wallet_id ?? null,
            targetTx.type,
            -targetTx.amount
          );
          const nextTransactions = state.transactions.filter((t) => t.id !== id);

          let nextBudgetPlan = state.budgetPlan;
          if (nextBudgetPlan) {
            const prevLinked = nextBudgetPlan.linkedTransactionIds || [];
            const nextLinked = prevLinked.filter((txId) => txId !== id);
            let nextFixed = nextBudgetPlan.fixedItems;

            if (targetTx.type === 'expense' && isFixedPaymentCategory(targetTx.category)) {
              const targetCatLower = targetTx.category.trim().toLowerCase();
              nextFixed = nextBudgetPlan.fixedItems.map((item) =>
                item.isPaid &&
                parseFixedPaymentCategory(item.name).toLowerCase() === targetCatLower
                  ? { ...item, isPaid: false }
                  : item
              );
            }

            if (
              nextLinked.length !== prevLinked.length ||
              nextFixed !== nextBudgetPlan.fixedItems
            ) {
              nextBudgetPlan = {
                ...nextBudgetPlan,
                fixedItems: nextFixed,
                linkedTransactionIds: nextLinked,
                updated_at: new Date().toISOString(),
              };
            }
          }

          return {
            wallets: nextWallets,
            transactions: nextTransactions,
            budgetPlan: nextBudgetPlan,
          };
        });

        syncFinanceChangesNow();
      },
      addSubscription: (sub) =>
        set((state) => ({
          subscriptions: [
            {
              ...sub,
              id: `sub-${Date.now()}`,
              created_at: new Date().toISOString(),
            },
            ...state.subscriptions,
          ],
        })),
      deleteSubscription: (id) => {
        set((state) => ({
          subscriptions: state.subscriptions.filter((s) => s.id !== id),
        }));
        deleteFromCloud('subscriptions', id);
      },
      addDebt: (data) => {
        const newDebt: DebtTracker = {
          id: `debt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          user_id: 'ferrel',
          person_name: data.person_name.trim(),
          amount: Math.max(0, Math.round(Number(data.amount) || 0)),
          description: data.description.trim(),
          due_date: data.due_date || null,
          is_settled: false,
          target_wallet_id: data.target_wallet_id || null,
          created_at: new Date().toISOString(),
        };
        set((s) => ({ debts: [newDebt, ...s.debts] }));
        syncFinanceChangesNow();
      },
      settleDebt: (id, creditWalletId) => {
        const state = get();
        const debt = state.debts.find((d) => d.id === id);
        if (!debt || debt.is_settled) return;

        const targetWid = creditWalletId || debt.target_wallet_id || state.activeWalletId || state.wallets[0]?.id;

        set((curr) => {
          let nextWallets = curr.wallets;
          let nextTx = curr.transactions;

          if (targetWid) {
            nextWallets = applyBalanceDelta(nextWallets, targetWid, null, 'income', debt.amount);
            const incomeTx: Transaction = {
              id: `tx-settle-${Date.now()}`,
              user_id: 'ferrel',
              wallet_id: targetWid,
              to_wallet_id: null,
              project_id: null,
              type: 'income',
              category: 'Talangan Selesai',
              amount: debt.amount,
              note: `Pelunasan dari ${debt.person_name} (${debt.description})`,
              transaction_date: new Date().toISOString(),
              created_at: new Date().toISOString(),
            };
            nextTx = [incomeTx, ...nextTx];
          }

          return {
            wallets: nextWallets,
            transactions: nextTx,
            debts: curr.debts.map((d) =>
              d.id === id ? { ...d, is_settled: true, settled_at: new Date().toISOString() } : d
            ),
          };
        });
        syncFinanceChangesNow();
      },
      deleteDebt: (id) => {
        void deleteFromCloud('debt_trackers', id);
        set((s) => ({ debts: s.debts.filter((d) => d.id !== id) }));
        syncFinanceChangesNow();
      },
      addSavingsGoal: (goal) => {
        const title = goal.title.trim();
        const targetAmount = Math.round(Number(goal.target_amount) || 0);
        const currentAmount = Math.max(0, Math.round(Number(goal.current_amount) || 0));
        if (!title || targetAmount <= 0) return false;

        const nowIso = new Date().toISOString();
        const newGoal: SavingsGoal = {
          id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user_id: 'ferrel',
          title,
          target_amount: targetAmount,
          current_amount: currentAmount,
          target_date: goal.target_date || null,
          wallet_id: goal.wallet_id || null,
          color: goal.color || '#FF6B00',
          created_at: nowIso,
          updated_at: nowIso,
        };
        set((s) => ({ savingsGoals: [newGoal, ...(s.savingsGoals || [])] }));
        syncFinanceChangesNow();
        return true;
      },
      contributeSavingsGoal: (id, amount, options) => {
        const cleanAmount = Math.round(Number(amount) || 0);
        if (cleanAmount <= 0) return false;

        const state = get();
        const goal = (state.savingsGoals || []).find((g) => g.id === id);
        if (!goal) return false;

        const deductWalletId = options?.deductWalletId || null;
        const matchedWallet = deductWalletId
          ? state.wallets.find((w) => w.id === deductWalletId)
          : undefined;
        const goalWallet = goal.wallet_id
          ? state.wallets.find((w) => w.id === goal.wallet_id)
          : undefined;
        const isTransferToLockedVault = Boolean(
          matchedWallet &&
            goalWallet &&
            matchedWallet.id !== goalWallet.id &&
            goalWallet.pocket_role === 'locked_savings'
        );
        const nowIso = new Date().toISOString();

        set((curr) => {
          let nextWallets = curr.wallets;
          let nextTransactions = curr.transactions;

          if (matchedWallet) {
            if (isTransferToLockedVault && goalWallet) {
              nextWallets = applyBalanceDelta(
                nextWallets,
                matchedWallet.id,
                goalWallet.id,
                'transfer',
                cleanAmount
              );
              const saveTx: Transaction = {
                id: `tx-goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                user_id: 'ferrel',
                wallet_id: matchedWallet.id,
                to_wallet_id: goalWallet.id,
                project_id: null,
                type: 'transfer',
                category: 'Tabungan',
                amount: cleanAmount,
                note: `Setoran ke ${goal.title} (${goalWallet.name})`,
                transaction_date: nowIso,
                created_at: nowIso,
              };
              nextTransactions = [saveTx, ...nextTransactions];
            } else {
              nextWallets = applyBalanceDelta(
                nextWallets,
                matchedWallet.id,
                null,
                'expense',
                cleanAmount
              );
              const saveTx: Transaction = {
                id: `tx-goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                user_id: 'ferrel',
                wallet_id: matchedWallet.id,
                to_wallet_id: null,
                project_id: null,
                type: 'expense',
                category: 'Tabungan',
                amount: cleanAmount,
                note: `Tabungan: ${goal.title}`,
                transaction_date: nowIso,
                created_at: nowIso,
              };
              nextTransactions = [saveTx, ...nextTransactions];
            }
          }

          return {
            wallets: nextWallets,
            transactions: nextTransactions,
            savingsGoals: (curr.savingsGoals || []).map((g) =>
              g.id === id
                ? {
                    ...g,
                    current_amount: g.current_amount + cleanAmount,
                    updated_at: nowIso,
                  }
                : g
            ),
          };
        });

        syncFinanceChangesNow();
        return true;
      },
      deleteSavingsGoal: (id) => {
        void deleteFromCloud('savings_goals', id);
        set((s) => ({
          savingsGoals: (s.savingsGoals || []).filter((g) => g.id !== id),
        }));
        syncFinanceChangesNow();
      },
      saveBudgetPlan: ({ salaryAmount, cycleStartDate, cycleEndDate: customCycleEndDate, isEditingCurrent, fixedItems, rules, logIncomeToWalletId, pocketConfig }) =>
        set((state) => {
          const nowIso = new Date().toISOString();
          const computed = computePaydayCycle(cycleStartDate);
          const startKey = computed.cycleStartDate;
          const rawEndKey = customCycleEndDate ? toLocalDateKey(customCycleEndDate) : computed.cycleEndDate;
          const cycleEndDate = rawEndKey >= startKey ? rawEndKey : computed.cycleEndDate;
          const cleanSalary = Math.max(0, Math.round(salaryAmount || 0));
          const cleanFixed = fixedItems.map((item) => ({
            ...item,
            amount: Math.max(0, Math.round(item.amount || 0)),
          }));

          const isSameCycle =
            Boolean(isEditingCurrent && state.budgetPlan) ||
            state.budgetPlan?.cycleStartDate === startKey;
          const nextLinkedIds =
            isSameCycle && state.budgetPlan?.linkedTransactionIds
              ? [...state.budgetPlan.linkedTransactionIds]
              : [];

          let nextWallets = state.wallets;
          let nextTransactions = state.transactions;

          if (logIncomeToWalletId && cleanSalary > 0) {
            const incomeTx: Transaction = {
              id: `tx-payday-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              wallet_id: logIncomeToWalletId,
              to_wallet_id: null,
              project_id: null,
              type: 'income',
              category: 'Gajian / Payday',
              amount: cleanSalary,
              note: `Alokasi gajian siklus ${startKey} s/d ${cycleEndDate}`,
              transaction_date: nowIso,
              created_at: nowIso,
            };
            nextLinkedIds.push(incomeTx.id);
            nextWallets = applyBalanceDelta(
              state.wallets,
              logIncomeToWalletId,
              null,
              'income',
              cleanSalary
            );
            nextTransactions = [incomeTx, ...state.transactions];
          }

          const nextPlan: MonthlyBudgetPlan = {
            id:
              isSameCycle && state.budgetPlan
                ? state.budgetPlan.id
                : `budget-${startKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            cycleStartDate: startKey,
            cycleEndDate,
            salaryAmount: cleanSalary,
            fixedItems: cleanFixed,
            rules,
            linkedTransactionIds: nextLinkedIds,
            pocketConfig:
              pocketConfig !== undefined
                ? pocketConfig
                : isSameCycle
                ? state.budgetPlan?.pocketConfig ?? null
                : null,
            syncedToCloud: false,
            created_at: isSameCycle && state.budgetPlan ? state.budgetPlan.created_at : nowIso,
            updated_at: nowIso,
          };

          const shouldArchivePrev = Boolean(state.budgetPlan && !isSameCycle);
          const nextHistory = shouldArchivePrev && state.budgetPlan
            ? [state.budgetPlan, ...state.budgetHistory].slice(0, 12)
            : state.budgetHistory;

          return {
            budgetPlan: nextPlan,
            budgetRules: rules,
            budgetHistory: nextHistory,
            wallets: nextWallets,
            transactions: nextTransactions,
          };
        }),
      updateBudgetRules: (rules) =>
        set((state) => ({
          budgetRules: rules,
          budgetPlan: state.budgetPlan
            ? {
                ...state.budgetPlan,
                rules,
                syncedToCloud: false,
                updated_at: new Date().toISOString(),
              }
            : null,
        })),
      toggleFixedItemPaid: (fixedId, deductWalletId) =>
        set((state) => {
          if (!state.budgetPlan) return state;
          const target = state.budgetPlan.fixedItems.find((f) => f.id === fixedId);
          if (!target) return state;

          const nextPaid = !target.isPaid;
          const updatedFixed = state.budgetPlan.fixedItems.map((f) =>
            f.id === fixedId ? { ...f, isPaid: nextPaid } : f
          );

          let nextWallets = state.wallets;
          let nextTransactions = state.transactions;
          let nextLinkedIds = Array.isArray(state.budgetPlan.linkedTransactionIds)
            ? [...state.budgetPlan.linkedTransactionIds]
            : getReversibleCycleTransactionIds(state.budgetPlan, state.transactions);

          if (nextPaid && deductWalletId && target.amount > 0) {
            const nowIso = new Date().toISOString();
            const payTx: Transaction = {
              id: `tx-fix-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              wallet_id: deductWalletId,
              to_wallet_id: null,
              project_id: null,
              type: 'expense',
              category: parseFixedPaymentCategory(target.name),
              amount: Math.round(target.amount),
              note: `Pembayaran pos fix: ${target.name}`,
              transaction_date: nowIso,
              created_at: nowIso,
            };
            nextLinkedIds = [...nextLinkedIds, payTx.id];
            nextWallets = applyBalanceDelta(
              state.wallets,
              deductWalletId,
              null,
              'expense',
              Math.round(target.amount)
            );
            nextTransactions = [payTx, ...state.transactions];
          }

          return {
            budgetPlan: {
              ...state.budgetPlan,
              fixedItems: updatedFixed,
              linkedTransactionIds: nextLinkedIds,
              syncedToCloud: false,
              updated_at: new Date().toISOString(),
            },
            wallets: nextWallets,
            transactions: nextTransactions,
          };
        }),
      resetBudgetPlan: (options) => {
        const state = get();
        const prevPlan = state.budgetPlan;
        const revertTransactions = Boolean(options?.revertTransactions);
        const reversibleIds =
          revertTransactions && prevPlan
            ? new Set(getReversibleCycleTransactionIds(prevPlan, state.transactions))
            : new Set<string>();

        for (const txId of reversibleIds) {
          void deleteFromCloud('transactions', txId);
        }
        if (prevPlan?.id) {
          void deleteFromCloud('budget_plans', prevPlan.id);
        }

        set((curr) => {
          let nextWallets = curr.wallets;
          let nextTransactions = curr.transactions;

          if (reversibleIds.size > 0) {
            for (const tx of curr.transactions) {
              if (!reversibleIds.has(tx.id)) continue;
              nextWallets = applyBalanceDelta(
                nextWallets,
                tx.wallet_id,
                tx.to_wallet_id ?? null,
                tx.type,
                -tx.amount
              );
            }
            nextTransactions = curr.transactions.filter((tx) => !reversibleIds.has(tx.id));
          }

          return {
            budgetPlan: null,
            wallets: nextWallets,
            transactions: nextTransactions,
          };
        });

        syncFinanceChangesNow();
      },
      resetMonthlyExpenses: (resetAt) => {
        const nowIso = resetAt || new Date().toISOString();
        set((state) => {
          const nextPlan = state.budgetPlan?.pocketConfig
            ? {
                ...state.budgetPlan,
                pocketConfig: {
                  ...state.budgetPlan.pocketConfig,
                  expensesResetAt: nowIso,
                },
                syncedToCloud: false,
                updated_at: nowIso,
              }
            : state.budgetPlan;
          return {
            expensesResetAt: nowIso,
            budgetPlan: nextPlan,
          };
        });
        if (get().budgetPlan?.pocketConfig) {
          syncFinanceChangesNow();
        }
      },
      setupFourPocketSystem: () => {
        const nowIso = new Date().toISOString();
        set((state) => {
          const nextWallets = [...state.wallets];
          const ensurePocket = (opts: {
            id: string;
            role: 'locked_savings' | 'fixed_bills' | 'planned_events' | 'daily_free';
            matchKeywords: string[];
            name: string;
            type: Wallet['type'];
            color: string;
            card_label: string;
            minimum_buffer?: number;
            is_default_daily?: boolean;
          }): Wallet => {
            const idx = nextWallets.findIndex(
              (w) =>
                w.pocket_role === opts.role ||
                opts.matchKeywords.some((kw) => w.name.toLowerCase().includes(kw))
            );
            if (idx >= 0) {
              const existing = nextWallets[idx];
              const updated: Wallet = {
                ...existing,
                pocket_role: opts.role,
                color: existing.color || opts.color,
                card_label: existing.card_label || opts.card_label,
                minimum_buffer:
                  opts.role === 'planned_events'
                    ? (existing.minimum_buffer ?? 0) > 0
                      ? existing.minimum_buffer
                      : opts.minimum_buffer ?? DEFAULT_BNI_BUFFER
                    : existing.minimum_buffer ?? 0,
                is_default_daily: opts.is_default_daily ?? Boolean(existing.is_default_daily),
              };
              nextWallets[idx] = updated;
              return updated;
            }
            const created: Wallet = {
              id: opts.id,
              user_id: 'ferrel',
              name: opts.name,
              type: opts.type,
              balance: 0,
              color: opts.color,
              card_label: opts.card_label,
              holder_name: 'FERREL',
              minimum_buffer: opts.minimum_buffer ?? 0,
              is_default_daily: opts.is_default_daily ?? false,
              pocket_role: opts.role,
              created_at: nowIso,
            };
            nextWallets.push(created);
            return created;
          };

          const bca = ensurePocket({
            id: 'w-bca',
            role: 'locked_savings',
            matchKeywords: ['bca'],
            name: 'Bank BCA',
            type: 'bank',
            color: '#1E2A38',
            card_label: 'Brankas Tabungan',
          });
          ensurePocket({
            id: 'w-shopeepay',
            role: 'fixed_bills',
            matchKeywords: ['shopee'],
            name: 'ShopeePay',
            type: 'ewallet',
            color: '#342620',
            card_label: 'Langganan & Kuota',
          });
          ensurePocket({
            id: 'w-bni',
            role: 'planned_events',
            matchKeywords: ['bni'],
            name: 'Bank BNI',
            type: 'bank',
            color: '#262436',
            card_label: 'Acara & Keluarga',
            minimum_buffer: DEFAULT_BNI_BUFFER,
          });
          const gopay = ensurePocket({
            id: 'w-gopay',
            role: 'daily_free',
            matchKeywords: ['gopay'],
            name: 'GoPay',
            type: 'ewallet',
            color: '#1E2D26',
            card_label: 'Sisa Bebas Harian',
            is_default_daily: true,
          });

          const nextGoals = [...(state.savingsGoals || [])];
          const hasMacbook = nextGoals.some(
            (g) => g.goal_kind === 'locked_target' || g.title.toLowerCase().includes('macbook')
          );
          if (!hasMacbook) {
            nextGoals.push({
              id: 'goal-macbook-m1',
              user_id: 'ferrel',
              title: 'MacBook Pro M1',
              target_amount: MACBOOK_TARGET_AMOUNT,
              current_amount: 0,
              target_date: '2027-06-16',
              wallet_id: bca.id,
              color: '#C6764C',
              goal_kind: 'locked_target',
              monthly_locked_amount: 1_500_000,
              is_allocation_locked: true,
              created_at: nowIso,
              updated_at: nowIso,
            });
          } else {
            for (let i = 0; i < nextGoals.length; i += 1) {
              if (
                nextGoals[i].goal_kind === 'locked_target' ||
                nextGoals[i].title.toLowerCase().includes('macbook')
              ) {
                nextGoals[i] = {
                  ...nextGoals[i],
                  wallet_id: nextGoals[i].wallet_id || bca.id,
                  goal_kind: 'locked_target',
                  monthly_locked_amount: nextGoals[i].monthly_locked_amount || 1_500_000,
                  is_allocation_locked: true,
                };
              }
            }
          }

          const hasEmergency = nextGoals.some(
            (g) => g.goal_kind === 'emergency_fund' || g.title.toLowerCase().includes('darurat')
          );
          if (!hasEmergency) {
            nextGoals.push({
              id: 'goal-dana-darurat',
              user_id: 'ferrel',
              title: 'Dana Darurat',
              target_amount: 10_000_000,
              current_amount: 0,
              target_date: '2027-06-16',
              wallet_id: bca.id,
              color: '#4D8566',
              goal_kind: 'emergency_fund',
              monthly_locked_amount: 0,
              is_allocation_locked: false,
              created_at: nowIso,
              updated_at: nowIso,
            });
          } else {
            for (let i = 0; i < nextGoals.length; i += 1) {
              if (
                nextGoals[i].goal_kind === 'emergency_fund' ||
                nextGoals[i].title.toLowerCase().includes('darurat')
              ) {
                nextGoals[i] = {
                  ...nextGoals[i],
                  wallet_id: nextGoals[i].wallet_id || bca.id,
                  goal_kind: 'emergency_fund',
                };
              }
            }
          }

          const currentActive = nextWallets.find((w) => w.id === state.activeWalletId);
          const nextActiveId =
            !currentActive || currentActive.pocket_role === 'locked_savings'
              ? gopay.id
              : currentActive.id;

          return {
            wallets: nextWallets,
            savingsGoals: nextGoals,
            activeWalletId: nextActiveId,
          };
        });
        syncFinanceChangesNow();
        return { walletsReady: true, goalsReady: true };
      },
      startNewPayCycle: (input) => {
        // Ensure 4-pocket wallets and BCA sub-goals exist without clobbering existing balances
        get().setupFourPocketSystem();
        const state = get();
        const salary = Math.max(0, Math.round(input.salaryAmount || 0));
        if (salary <= 0) {
          return { ok: false, error: 'Nominal gaji harus lebih dari Rp 0.' };
        }

        const bcaAlloc = Math.max(0, Math.round(input.bcaAllocation || 0));
        const macbookAlloc = Math.max(0, Math.round(input.macbookLockedAllocation || 0));
        const shopeepayAlloc = Math.max(0, Math.round(input.shopeepayAllocation || 0));
        const bniAlloc = Math.max(0, Math.round(input.bniAllocation || 0));
        const bniBuffer = Math.max(0, Math.round(input.bniBufferReserve || 0));
        const gopayAlloc = Math.max(0, Math.round(input.gopayAllocation || 0));
        const adminFee = Math.max(0, Math.round(input.transferAdminFee || 0));

        const macbookGoal = state.savingsGoals.find(
          (g) => g.goal_kind === 'locked_target' || g.title.toLowerCase().includes('macbook')
        );
        const lockedFloor = getLockedMacbookFloor(
          input.cycleStartDate,
          macbookGoal?.current_amount ?? 0
        );
        if (macbookAlloc < lockedFloor) {
          return {
            ok: false,
            error: `Setoran MacBook Pro M1 terkunci minimal Rp ${lockedFloor.toLocaleString('id-ID')} pada siklus ini.`,
          };
        }
        if (macbookAlloc > bcaAlloc) {
          return {
            ok: false,
            error: 'Alokasi BCA tidak mencukupi untuk setoran wajib MacBook Pro M1.',
          };
        }

        const emergencyAlloc = Math.max(0, bcaAlloc - macbookAlloc);
        const tpl = getPhaseTemplateById(input.phaseId, input.cycleStartDate);
        const computed = computePaydayCycle(input.cycleStartDate);
        const startKey = computed.cycleStartDate;
        const cycleEndDate = input.cycleEndDate
          ? toLocalDateKey(input.cycleEndDate)
          : computed.cycleEndDate;
        if (cycleEndDate < startKey) {
          return {
            ok: false,
            error: 'Tanggal akhir siklus tidak boleh lebih awal dari tanggal mulai.',
          };
        }
        const nowIso = new Date().toISOString();

        const bcaWallet = getWalletByRole(state.wallets, 'locked_savings');
        const spayWallet = getWalletByRole(state.wallets, 'fixed_bills');
        const bniWallet = getWalletByRole(state.wallets, 'planned_events');
        const gopayWallet = getWalletByRole(state.wallets, 'daily_free');

        const disposable = Math.max(1, salary - shopeepayAlloc);
        const bcaPct = Math.min(100, Math.round((bcaAlloc / disposable) * 100));
        const bniPct = Math.min(100 - bcaPct, Math.round((bniAlloc / disposable) * 100));
        const gopayPct = Math.max(0, 100 - bcaPct - bniPct);

        const pocketRules: BudgetSplitRule[] = [
          {
            id: 'rule-4p-bca',
            name: 'Brankas Tabungan (BCA)',
            percentage: bcaPct,
            categories: ['Tabungan', 'Investasi'],
            color: '#3D6B99',
            isSavings: true,
          },
          {
            id: 'rule-4p-bni',
            name: 'Acara & Keluarga (BNI)',
            percentage: bniPct,
            categories: ['Acara', 'Keluarga', 'Dating'],
            color: '#6E659E',
          },
          {
            id: 'rule-4p-gopay',
            name: 'Sisa Bebas Harian (GoPay)',
            percentage: gopayPct,
            categories: ['Makan & Minum', 'Transportasi', 'Belanja', 'Lainnya', 'Umum'],
            color: '#478266',
          },
        ];

        const pocketConfig: PocketCycleConfig = {
          phaseId: input.phaseId,
          phaseLabel: tpl.phaseLabel,
          bcaAllocation: bcaAlloc,
          macbookLockedAllocation: macbookAlloc,
          emergencyFundAllocation: emergencyAlloc,
          shopeepayAllocation: shopeepayAlloc,
          bniAllocation: bniAlloc,
          bniBufferReserve: bniBuffer,
          gopayAllocation: gopayAlloc,
          transferAdminFee: adminFee,
          eventBudgets: input.eventBudgets.map((e) => ({
            ...e,
            allocated: Math.max(0, Math.round(e.allocated || 0)),
            spent: Math.max(0, Math.round(e.spent || 0)),
          })),
          rebalanceLogs: [],
          sweepRecord: null,
        };

        set((curr) => {
          let nextWallets = curr.wallets.map((w) =>
            w.id === bniWallet?.id && bniBuffer > 0
              ? { ...w, minimum_buffer: bniBuffer }
              : w
          );
          const newTransactions: Transaction[] = [];
          const linkedIds: string[] = [];

          if (input.distributeToWallets !== false) {
            const distributions: Array<{ wallet: Wallet | undefined; amount: number; label: string }> = [
              { wallet: bcaWallet, amount: bcaAlloc, label: 'Brankas BCA' },
              { wallet: spayWallet, amount: shopeepayAlloc, label: 'ShopeePay Bills' },
              { wallet: bniWallet, amount: bniAlloc, label: 'BNI Events & Buffer' },
              { wallet: gopayWallet, amount: gopayAlloc, label: 'GoPay Harian' },
            ];

            for (const dist of distributions) {
              if (!dist.wallet || dist.amount <= 0) continue;
              nextWallets = applyBalanceDelta(
                nextWallets,
                dist.wallet.id,
                null,
                'income',
                dist.amount
              );
              const tx: Transaction = {
                id: `tx-4p-${dist.wallet.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                user_id: 'ferrel',
                wallet_id: dist.wallet.id,
                to_wallet_id: null,
                project_id: null,
                type: 'income',
                category: 'Gajian / Payday',
                amount: dist.amount,
                note: `Distribusi gajian (${dist.label}) siklus ${startKey} s/d ${cycleEndDate}`,
                transaction_date: nowIso,
                created_at: nowIso,
              };
              newTransactions.push(tx);
              linkedIds.push(tx.id);
            }

            if (adminFee > 0 && gopayWallet) {
              nextWallets = applyBalanceDelta(
                nextWallets,
                gopayWallet.id,
                null,
                'expense',
                adminFee
              );
              const feeTx: Transaction = {
                id: `tx-bifast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                user_id: 'ferrel',
                wallet_id: gopayWallet.id,
                to_wallet_id: null,
                project_id: null,
                type: 'expense',
                category: 'Biaya Admin BI-FAST',
                amount: adminFee,
                note: `Biaya transfer antarbank siklus ${startKey}`,
                transaction_date: nowIso,
                created_at: nowIso,
              };
              newTransactions.push(feeTx);
              linkedIds.push(feeTx.id);
            }
          }

          const nextGoals =
            input.distributeToWallets !== false
              ? curr.savingsGoals.map((g) => {
                  const isMac =
                    g.goal_kind === 'locked_target' || g.title.toLowerCase().includes('macbook');
                  const isEf =
                    g.goal_kind === 'emergency_fund' || g.title.toLowerCase().includes('darurat');
                  if (isMac && macbookAlloc > 0) {
                    return {
                      ...g,
                      current_amount: g.current_amount + macbookAlloc,
                      updated_at: nowIso,
                    };
                  }
                  if (isEf && emergencyAlloc > 0) {
                    return {
                      ...g,
                      current_amount: g.current_amount + emergencyAlloc,
                      updated_at: nowIso,
                    };
                  }
                  return g;
                })
              : curr.savingsGoals;

          const isSameCycle =
            Boolean(input.isEditingCurrent && curr.budgetPlan) ||
            curr.budgetPlan?.cycleStartDate === startKey;
          const preservedPocketConfig: PocketCycleConfig =
            isSameCycle && curr.budgetPlan?.pocketConfig
              ? {
                  ...pocketConfig,
                  rebalanceLogs: curr.budgetPlan.pocketConfig.rebalanceLogs ?? [],
                  sweepRecord: curr.budgetPlan.pocketConfig.sweepRecord ?? null,
                  expensesResetAt: curr.budgetPlan.pocketConfig.expensesResetAt ?? null,
                }
              : pocketConfig;
          const nextPlan: MonthlyBudgetPlan = {
            id:
              isSameCycle && curr.budgetPlan
                ? curr.budgetPlan.id
                : `budget-${startKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            cycleStartDate: startKey,
            cycleEndDate,
            salaryAmount: salary,
            fixedItems: input.fixedItems.map((f) => ({
              ...f,
              amount: Math.max(0, Math.round(f.amount || 0)),
              walletRole: f.walletRole || 'fixed_bills',
            })),
            rules: pocketRules,
            linkedTransactionIds: isSameCycle
              ? [...(curr.budgetPlan?.linkedTransactionIds || []), ...linkedIds]
              : linkedIds,
            pocketConfig: preservedPocketConfig,
            syncedToCloud: false,
            created_at: isSameCycle && curr.budgetPlan ? curr.budgetPlan.created_at : nowIso,
            updated_at: nowIso,
          };

          const shouldArchivePrev = Boolean(curr.budgetPlan && !isSameCycle);
          const nextHistory =
            shouldArchivePrev && curr.budgetPlan
              ? [curr.budgetPlan, ...curr.budgetHistory].slice(0, 12)
              : curr.budgetHistory;

          return {
            wallets: nextWallets,
            transactions: [...newTransactions, ...curr.transactions],
            savingsGoals: nextGoals,
            budgetPlan: nextPlan,
            budgetRules: pocketRules,
            budgetHistory: nextHistory,
          };
        });

        syncFinanceChangesNow();
        return { ok: true };
      },
      payRecurringBill: (fixedId) => {
        const state = get();
        const item = state.budgetPlan?.fixedItems.find((f) => f.id === fixedId);
        if (!item || item.isPaid) return false;
        const targetWallet =
          getWalletByRole(state.wallets, 'fixed_bills') ||
          getDefaultDailyWallet(state.wallets, state.activeWalletId);
        if (!targetWallet) return false;
        state.toggleFixedItemPaid(fixedId, targetWallet.id);
        syncFinanceChangesNow();
        return true;
      },
      recordEventExpense: (eventId, amount, note) => {
        const cleanAmount = Math.max(0, Math.round(Number(amount) || 0));
        if (cleanAmount <= 0) return false;

        const state = get();
        const config = state.budgetPlan?.pocketConfig;
        const targetEvent = config?.eventBudgets.find((e) => e.id === eventId);
        if (!state.budgetPlan || !config || !targetEvent) return false;

        const bniWallet =
          getWalletByRole(state.wallets, 'planned_events') ||
          getDefaultDailyWallet(state.wallets, state.activeWalletId);
        if (!bniWallet) return false;

        const nowIso = new Date().toISOString();
        set((curr) => {
          if (!curr.budgetPlan?.pocketConfig) return curr;
          const tx: Transaction = {
            id: `tx-evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            user_id: 'ferrel',
            wallet_id: bniWallet.id,
            to_wallet_id: null,
            project_id: null,
            type: 'expense',
            category: targetEvent.name,
            amount: cleanAmount,
            note: note?.trim() || `Event BNI: ${targetEvent.name}`,
            transaction_date: nowIso,
            created_at: nowIso,
          };
          const nextEvents = curr.budgetPlan.pocketConfig.eventBudgets.map((e) =>
            e.id === eventId ? { ...e, spent: e.spent + cleanAmount } : e
          );
          return {
            wallets: applyBalanceDelta(curr.wallets, bniWallet.id, null, 'expense', cleanAmount),
            transactions: [tx, ...curr.transactions],
            budgetPlan: {
              ...curr.budgetPlan,
              pocketConfig: {
                ...curr.budgetPlan.pocketConfig,
                eventBudgets: nextEvents,
              },
              syncedToCloud: false,
              updated_at: nowIso,
            },
          };
        });
        syncFinanceChangesNow();
        return true;
      },
      rebalanceEventBudget: ({ targetEventId, sourceType, sourceEventId, amount }) => {
        const cleanAmount = Math.max(0, Math.round(Number(amount) || 0));
        if (cleanAmount <= 0) {
          return { ok: false, error: 'Nominal geser anggaran harus lebih dari Rp 0.' };
        }

        const state = get();
        const config = state.budgetPlan?.pocketConfig;
        if (!state.budgetPlan || !config) {
          return { ok: false, error: 'Belum ada siklus gajian 4-Pocket yang aktif.' };
        }

        const targetEvent = config.eventBudgets.find((e) => e.id === targetEventId);
        if (!targetEvent) {
          return { ok: false, error: 'Pos acara tujuan tidak ditemukan.' };
        }

        const nowIso = new Date().toISOString();

        if (sourceType === 'bni_event') {
          const sourceEvent = config.eventBudgets.find((e) => e.id === sourceEventId);
          if (!sourceEvent || sourceEvent.id === targetEvent.id) {
            return { ok: false, error: 'Pilih sub-kategori BNI sumber yang berbeda.' };
          }
          const available = Math.max(0, sourceEvent.allocated - sourceEvent.spent);
          if (cleanAmount > available) {
            return {
              ok: false,
              error: `Sisa anggaran "${sourceEvent.name}" hanya Rp ${available.toLocaleString('id-ID')}.`,
            };
          }

          const logItem: RebalanceLogItem = {
            id: `reb-${Date.now()}`,
            date: nowIso,
            fromSource: 'bni_event',
            fromLabel: sourceEvent.name,
            toEventId: targetEvent.id,
            toEventName: targetEvent.name,
            amount: cleanAmount,
          };

          set((curr) => {
            if (!curr.budgetPlan?.pocketConfig) return curr;
            const nextEvents = curr.budgetPlan.pocketConfig.eventBudgets.map((e) => {
              if (e.id === sourceEvent.id) return { ...e, allocated: e.allocated - cleanAmount };
              if (e.id === targetEvent.id) return { ...e, allocated: e.allocated + cleanAmount };
              return e;
            });
            return {
              budgetPlan: {
                ...curr.budgetPlan,
                pocketConfig: {
                  ...curr.budgetPlan.pocketConfig,
                  eventBudgets: nextEvents,
                  rebalanceLogs: [logItem, ...(curr.budgetPlan.pocketConfig.rebalanceLogs || [])].slice(0, 20),
                },
                syncedToCloud: false,
                updated_at: nowIso,
              },
            };
          });
          syncFinanceChangesNow();
          return { ok: true };
        }

        // sourceType === 'gopay': transfer from GoPay daily_free to BNI planned_events (never touches MacBook/BCA)
        const gopayWallet = getWalletByRole(state.wallets, 'daily_free');
        const bniWallet = getWalletByRole(state.wallets, 'planned_events');
        if (!gopayWallet || !bniWallet) {
          return { ok: false, error: 'Dompet GoPay atau BNI belum terkonfigurasi.' };
        }
        if (gopayWallet.balance < cleanAmount) {
          return {
            ok: false,
            error: `Saldo GoPay (Rp ${gopayWallet.balance.toLocaleString('id-ID')}) tidak cukup.`,
          };
        }

        const logItem: RebalanceLogItem = {
          id: `reb-${Date.now()}`,
          date: nowIso,
          fromSource: 'gopay',
          fromLabel: gopayWallet.name,
          toEventId: targetEvent.id,
          toEventName: targetEvent.name,
          amount: cleanAmount,
        };

        set((curr) => {
          if (!curr.budgetPlan?.pocketConfig) return curr;
          const tx: Transaction = {
            id: `tx-reb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            user_id: 'ferrel',
            wallet_id: gopayWallet.id,
            to_wallet_id: bniWallet.id,
            project_id: null,
            type: 'transfer',
            category: 'Rebalancing Event',
            amount: cleanAmount,
            note: `Geser dari ${gopayWallet.name} ke BNI (${targetEvent.name})`,
            transaction_date: nowIso,
            created_at: nowIso,
          };
          const nextEvents = curr.budgetPlan.pocketConfig.eventBudgets.map((e) =>
            e.id === targetEvent.id ? { ...e, allocated: e.allocated + cleanAmount } : e
          );
          return {
            wallets: applyBalanceDelta(curr.wallets, gopayWallet.id, bniWallet.id, 'transfer', cleanAmount),
            transactions: [tx, ...curr.transactions],
            budgetPlan: {
              ...curr.budgetPlan,
              pocketConfig: {
                ...curr.budgetPlan.pocketConfig,
                gopayAllocation: Math.max(0, curr.budgetPlan.pocketConfig.gopayAllocation - cleanAmount),
                bniAllocation: curr.budgetPlan.pocketConfig.bniAllocation + cleanAmount,
                eventBudgets: nextEvents,
                rebalanceLogs: [logItem, ...(curr.budgetPlan.pocketConfig.rebalanceLogs || [])].slice(0, 20),
              },
              syncedToCloud: false,
              updated_at: nowIso,
            },
          };
        });
        syncFinanceChangesNow();
        return { ok: true };
      },
      executeEndOfCycleSweep: () => {
        const state = get();
        const bcaWallet = getWalletByRole(state.wallets, 'locked_savings');
        const gopayWallet = getWalletByRole(state.wallets, 'daily_free');
        const bniWallet = getWalletByRole(state.wallets, 'planned_events');

        if (!bcaWallet) {
          return {
            ok: false,
            gopaySwept: 0,
            bniSwept: 0,
            totalSwept: 0,
            error: 'Dompet Brankas BCA belum ditemukan.',
          };
        }

        const preview = computeSweepPreview(state.wallets, state.budgetPlan);
        if (!preview.hasTargets || preview.totalSweepable <= 0) {
          return {
            ok: false,
            gopaySwept: 0,
            bniSwept: 0,
            totalSwept: 0,
            error: 'Tidak ada sisa saldo GoPay atau BNI di atas buffer untuk di-sweep.',
          };
        }

        const nowIso = new Date().toISOString();
        const cycleLabel = state.budgetPlan
          ? `${state.budgetPlan.cycleStartDate} s/d ${state.budgetPlan.cycleEndDate}`
          : toLocalDateKey();

        set((curr) => {
          let nextWallets = curr.wallets;
          const sweepTxs: Transaction[] = [];
          const txIds: string[] = [];

          if (gopayWallet && preview.gopaySweepable > 0) {
            nextWallets = applyBalanceDelta(
              nextWallets,
              gopayWallet.id,
              bcaWallet.id,
              'transfer',
              preview.gopaySweepable
            );
            const tx: Transaction = {
              id: `tx-sweep-gopay-${Date.now()}`,
              user_id: 'ferrel',
              wallet_id: gopayWallet.id,
              to_wallet_id: bcaWallet.id,
              project_id: null,
              type: 'transfer',
              category: 'End-of-Cycle Sweep',
              amount: preview.gopaySweepable,
              note: `Sweep sisa GoPay ke Dana Darurat (${cycleLabel})`,
              transaction_date: nowIso,
              created_at: nowIso,
            };
            sweepTxs.push(tx);
            txIds.push(tx.id);
          }

          if (bniWallet && preview.bniSweepable > 0) {
            nextWallets = applyBalanceDelta(
              nextWallets,
              bniWallet.id,
              bcaWallet.id,
              'transfer',
              preview.bniSweepable
            );
            const tx: Transaction = {
              id: `tx-sweep-bni-${Date.now() + 1}`,
              user_id: 'ferrel',
              wallet_id: bniWallet.id,
              to_wallet_id: bcaWallet.id,
              project_id: null,
              type: 'transfer',
              category: 'End-of-Cycle Sweep',
              amount: preview.bniSweepable,
              note: `Sweep sisa event BNI (buffer Rp ${preview.bniBufferKept.toLocaleString('id-ID')} dijaga)`,
              transaction_date: nowIso,
              created_at: nowIso,
            };
            sweepTxs.push(tx);
            txIds.push(tx.id);
          }

          let targetGoalId: string | null = null;
          let nextGoals = curr.savingsGoals.map((g) => {
            if (
              !targetGoalId &&
              (g.goal_kind === 'emergency_fund' || g.title.toLowerCase().includes('darurat'))
            ) {
              targetGoalId = g.id;
              return {
                ...g,
                current_amount: g.current_amount + preview.totalSweepable,
                updated_at: nowIso,
              };
            }
            return g;
          });

          if (!targetGoalId) {
            targetGoalId = 'goal-dana-darurat';
            nextGoals = [
              ...nextGoals,
              {
                id: targetGoalId,
                user_id: 'ferrel',
                title: 'Dana Darurat',
                target_amount: 10_000_000,
                current_amount: preview.totalSweepable,
                target_date: '2027-06-16',
                wallet_id: bcaWallet.id,
                color: '#4D8566',
                goal_kind: 'emergency_fund',
                monthly_locked_amount: 0,
                is_allocation_locked: false,
                created_at: nowIso,
                updated_at: nowIso,
              },
            ];
          }

          const sweepRecord: CycleSweepRecord = {
            id: `sweep-${Date.now()}`,
            sweptAt: nowIso,
            gopayAmount: preview.gopaySweepable,
            bniAmount: preview.bniSweepable,
            totalAmount: preview.totalSweepable,
            targetGoalId,
            transactionIds: txIds,
          };

          const nextBudgetPlan = curr.budgetPlan
            ? {
                ...curr.budgetPlan,
                pocketConfig: curr.budgetPlan.pocketConfig
                  ? {
                      ...curr.budgetPlan.pocketConfig,
                      sweepRecord: curr.budgetPlan.pocketConfig.sweepRecord
                        ? {
                            ...sweepRecord,
                            gopayAmount:
                              curr.budgetPlan.pocketConfig.sweepRecord.gopayAmount +
                              sweepRecord.gopayAmount,
                            bniAmount:
                              curr.budgetPlan.pocketConfig.sweepRecord.bniAmount +
                              sweepRecord.bniAmount,
                            totalAmount:
                              curr.budgetPlan.pocketConfig.sweepRecord.totalAmount +
                              sweepRecord.totalAmount,
                            transactionIds: [
                              ...curr.budgetPlan.pocketConfig.sweepRecord.transactionIds,
                              ...sweepRecord.transactionIds,
                            ],
                          }
                        : sweepRecord,
                    }
                  : null,
                syncedToCloud: false,
                updated_at: nowIso,
              }
            : null;

          return {
            wallets: nextWallets,
            transactions: [...sweepTxs, ...curr.transactions],
            savingsGoals: nextGoals,
            budgetPlan: nextBudgetPlan,
          };
        });

        syncFinanceChangesNow();
        return {
          ok: true,
          gopaySwept: preview.gopaySweepable,
          bniSwept: preview.bniSweepable,
          totalSwept: preview.totalSweepable,
        };
      },
    }),
    {
      name: 'chemicvll-finance-storage',
      version: 5,
      migrate: (persistedState: any) => {
        if (!persistedState) return persistedState;
        return {
          ...persistedState,
          budgetPlan: persistedState.budgetPlan ?? null,
          budgetRules:
            Array.isArray(persistedState.budgetRules) && persistedState.budgetRules.length > 0
              ? persistedState.budgetRules
              : DEFAULT_BUDGET_RULES,
          budgetHistory: Array.isArray(persistedState.budgetHistory)
            ? persistedState.budgetHistory
            : [],
          expensesResetAt: persistedState.expensesResetAt ?? null,
          debts: Array.isArray(persistedState.debts) ? persistedState.debts : [],
          savingsGoals: Array.isArray(persistedState.savingsGoals)
            ? persistedState.savingsGoals
            : [],
        };
      },
    }
  )
);

// Quick Command Bar expense listener
if (typeof window !== 'undefined') {
  window.addEventListener('quick-add-expense', ((e: CustomEvent) => {
    if (e.detail?.amount) {
      const store = useFinanceStore.getState();
      const targetWallet = e.detail.walletName
        ? store.wallets.find((w) =>
            w.name.toLowerCase().includes(String(e.detail.walletName).toLowerCase())
          ) || getDefaultDailyWallet(store.wallets, store.activeWalletId)
        : getDefaultDailyWallet(store.wallets, store.activeWalletId);

      store.addTransaction({
        wallet_id: targetWallet ? targetWallet.id : 'w-bca',
        type: 'expense',
        category: 'Umum',
        amount: e.detail.amount,
        note: e.detail.note,
      });
    }
  }) as EventListener);
}
