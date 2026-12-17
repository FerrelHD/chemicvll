'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { Transaction, PocketRole, Wallet } from '@/types/database';
import { computeBudgetProgress, getAvailableBudgetCategories, toLocalDateKey } from '@/lib/budget-utils';
import {
  computeMonthlyExpenses,
  formatPayCycleLabel,
  getDailyExpenseWallets,
  getDefaultDailyWallet,
  getPayCycleForDate,
  getSpendableBalance,
  getWalletByRole,
  hasCompleteFourPockets,
  pickLatestResetAt,
  POCKET_ROLE_META,
  resolveSolidWalletColor,
  SOLID_WALLET_SWATCHES,
} from '@/lib/four-pocket';
import { formatBillingDate, formatRupiahInput, getDaysUntilDate, parseRupiahInput } from '@/lib/utils';
import { PaydayBudgetPanel } from './PaydayBudgetPanel';
import { PaydayBudgetModal } from './PaydayBudgetModal';
import { SplitBillPanel } from './SplitBillPanel';
import { FinanceInsightsRow } from './FinanceInsightsRow';
import { SubscriptionIcon } from './SubscriptionIcon';
import { PaydayMark, VaultMark } from '@/components/icons/ChemicIcons';
import {
  PiggyBank,
  TrendingUp,
  CreditCard,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRightLeft,
  Calendar,
  Plus,
  Send,
  Download,
  AlertCircle,
  SlidersHorizontal,
  ChevronDown,
  X,
  Pencil,
  Trash2,
  BarChart3,
  Eye,
  EyeOff,
  Search,
  Lock,
  Layers,
  RotateCcw,
} from 'lucide-react';

interface FinanceManagerProps {
  pendingTxType?: 'transfer' | 'income' | null;
  onConsumePendingTx?: () => void;
}

export function FinanceManager({ pendingTxType, onConsumePendingTx }: FinanceManagerProps = {}) {
  const {
    wallets,
    activeWalletId,
    setActiveWalletId,
    addWallet,
    updateWallet,
    deleteWallet,
    transactions,
    subscriptions,
    budgetPlan,
    budgetRules,
    expensesResetAt,
    isPrivacyMode,
    togglePrivacyMode,
    addTransaction,
    deleteTransaction,
    addSubscription,
    deleteSubscription,
    setupFourPocketSystem,
    resetMonthlyExpenses,
  } = useFinanceStore();

  const [isLoggingOpen, setIsLoggingOpen] = useState(false);
  const [confirmResetExpense, setConfirmResetExpense] = useState(false);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isBudgetFreshCycle, setIsBudgetFreshCycle] = useState(false);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<'overview' | 'budget' | 'bills'>('overview');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [walletForm, setWalletForm] = useState({
    name: '',
    type: 'bank' as Wallet['type'],
    card_label: 'Main Account',
    account_number: '',
    holder_name: 'FERREL',
    expiry: '11/28',
    balance: '',
    color: '#1E2A38',
    pocket_role: '' as PocketRole | '',
    minimum_buffer: '',
  });

  const [chartMode, setChartMode] = useState<'weekly' | 'monthly'>('weekly');
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const reduceMotion = useReducedMotion();
  const [selectedWeekIdx, setSelectedWeekIdx] = useState<number | null>(null);

  // Quick transaction form state
  const [txType, setTxType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Makan & Minum');
  const defaultDailyWallet = getDefaultDailyWallet(wallets, activeWalletId);
  const [walletId, setWalletId] = useState(defaultDailyWallet?.id || wallets[0]?.id || 'w-bca');
  const [toWalletId, setToWalletId] = useState(wallets[1]?.id || '');
  const dailyExpenseWallets = getDailyExpenseWallets(wallets);
  const hasLockedSavingsWallet = wallets.some((w) => w.pocket_role === 'locked_savings');
  const selectableSourceWallets = txType === 'expense' ? dailyExpenseWallets : wallets;
  // Initial state is captured before cloud wallets load, so resolve to what the selects
  // actually display: a stale id (or locked BCA on expense) falls back to GoPay / first valid wallet.
  const sourceWalletId = selectableSourceWallets.some((w) => w.id === walletId)
    ? walletId
    : (txType === 'expense'
        ? defaultDailyWallet?.id || selectableSourceWallets[0]?.id
        : wallets[0]?.id) || '';
  const transferTargets = wallets.filter((w) => w.id !== sourceWalletId);
  const destWalletId = transferTargets.some((w) => w.id === toWalletId)
    ? toWalletId
    : transferTargets[0]?.id || '';
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!pendingTxType) return;
    setTxType(pendingTxType);
    setIsLoggingOpen(true);
    onConsumePendingTx?.();
  }, [pendingTxType, onConsumePendingTx]);

  // Subscription form state
  const [isAddSubOpen, setIsAddSubOpen] = useState(false);

  // All transactions modal state
  const [isAllTxOpen, setIsAllTxOpen] = useState(false);
  const [allTxSearch, setAllTxSearch] = useState('');
  const [allTxFilterType, setAllTxFilterType] = useState<'all' | 'expense' | 'income' | 'transfer'>('all');
  const [allTxFilterWallet, setAllTxFilterWallet] = useState<string>('all');

  useEffect(() => {
    if (!isLoggingOpen && !isWalletModalOpen && !isAddSubOpen && !isAllTxOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLoggingOpen(false);
        setIsWalletModalOpen(false);
        setIsAddSubOpen(false);
        setIsAllTxOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isLoggingOpen, isWalletModalOpen, isAddSubOpen, isAllTxOpen]);
  const [subName, setSubName] = useState('');
  const [subCost, setSubCost] = useState('');
  const [subCycle, setSubCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [subDate, setSubDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toLocalDateKey(d);
  });
  const [subWalletId, setSubWalletId] = useState(wallets[0]?.id || 'w-bca');

  const handleCreateSubscription = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCost = parseRupiahInput(subCost);
    if (!subName.trim() || parsedCost <= 0) return;
    addSubscription({
      name: subName.trim(),
      cost: parsedCost,
      billing_cycle: subCycle,
      next_billing_date: subDate,
      wallet_id: subWalletId || null,
      is_active: true,
    });
    setSubName('');
    setSubCost('');
    setIsAddSubOpen(false);
  };

  const totalBalance = wallets.reduce((acc, w) => acc + w.balance, 0);
  const investmentBalance = wallets
    .filter((w) => w.type === 'investment')
    .reduce((acc, w) => acc + w.balance, 0);
  const bcaVaultWallet = getWalletByRole(wallets, 'locked_savings');
  const budgetProgress = budgetPlan ? computeBudgetProgress(budgetPlan, transactions) : null;
  const allocatedSavingsTarget = budgetProgress?.savingsAllocated ?? 0;
  const displaySavings =
    investmentBalance > 0
      ? investmentBalance
      : bcaVaultWallet && bcaVaultWallet.balance > 0
      ? bcaVaultWallet.balance
      : allocatedSavingsTarget;
  const fourPocketsReady = hasCompleteFourPockets(wallets);

  const expenseCategoryOptions = getAvailableBudgetCategories(budgetPlan?.rules || budgetRules);

  const handleOpenBudgetSetup = (freshCycle = false) => {
    setIsBudgetFreshCycle(freshCycle);
    setIsBudgetModalOpen(true);
  };

  // Active 16-15 pay cycle and cycle/reset-aware monthly stats
  const activePayCycle = useMemo(
    () =>
      budgetPlan
        ? { cycleStartDate: budgetPlan.cycleStartDate, cycleEndDate: budgetPlan.cycleEndDate }
        : getPayCycleForDate(),
    [budgetPlan]
  );
  const activeCycleLabel = formatPayCycleLabel(
    activePayCycle.cycleStartDate,
    activePayCycle.cycleEndDate
  );

  const effectiveExpensesResetAt = pickLatestResetAt(
    expensesResetAt,
    budgetPlan?.pocketConfig?.expensesResetAt ?? null
  );
  const isResetActiveInCycle = Boolean(
    effectiveExpensesResetAt &&
      toLocalDateKey(effectiveExpensesResetAt) >= activePayCycle.cycleStartDate
  );
  const resetShortDate =
    isResetActiveInCycle && effectiveExpensesResetAt
      ? formatBillingDate(toLocalDateKey(effectiveExpensesResetAt))
      : null;

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);

  const totalExpense = useMemo(
    () => computeMonthlyExpenses(transactions, activePayCycle, effectiveExpensesResetAt),
    [transactions, activePayCycle, effectiveExpensesResetAt]
  );

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseRupiahInput(amount);
    if (!num || num <= 0) return;

    const recorded = addTransaction({
      wallet_id: sourceWalletId,
      to_wallet_id: txType === 'transfer' ? destWalletId : null,
      type: txType,
      category,
      amount: num,
      note,
    });
    if (!recorded) return;

    setAmount('');
    setNote('');
    setIsLoggingOpen(false);
  };

  const handleOpenAddWallet = () => {
    setEditingWallet(null);
    setWalletForm({
      name: '',
      type: 'bank',
      card_label: 'Rekening Utama',
      account_number: '',
      holder_name: 'FERREL',
      expiry: '11/28',
      balance: '',
      color: '#1E2A38',
      pocket_role: '',
      minimum_buffer: '',
    });
    setIsWalletModalOpen(true);
  };

  const handleOpenEditWallet = (w: Wallet) => {
    setEditingWallet(w);
    setWalletForm({
      name: w.name,
      type: w.type,
      card_label: w.card_label || 'Rekening Utama',
      account_number: w.account_number || '',
      holder_name: w.holder_name || 'FERREL',
      expiry: w.expiry || '11/28',
      balance: formatRupiahInput(w.balance ?? 0),
      color: resolveSolidWalletColor(w),
      pocket_role: w.pocket_role || '',
      minimum_buffer: (w.minimum_buffer ?? 0) > 0 ? formatRupiahInput(w.minimum_buffer!) : '',
    });
    setIsWalletModalOpen(true);
  };

  const handleSaveWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletForm.name.trim()) return;

    const parsedBalance = parseRupiahInput(walletForm.balance);
    const parsedBuffer = parseRupiahInput(walletForm.minimum_buffer);
    const roleVal: PocketRole | null = walletForm.pocket_role || null;
    if (editingWallet) {
      updateWallet(editingWallet.id, {
        name: walletForm.name,
        type: walletForm.type,
        card_label: walletForm.card_label,
        account_number: walletForm.account_number,
        holder_name: walletForm.holder_name,
        expiry: walletForm.expiry,
        balance: parsedBalance,
        color: walletForm.color,
        pocket_role: roleVal,
        minimum_buffer: parsedBuffer,
        is_default_daily: roleVal === 'daily_free',
      });
    } else {
      addWallet({
        name: walletForm.name,
        type: walletForm.type,
        card_label: walletForm.card_label,
        account_number: walletForm.account_number,
        holder_name: walletForm.holder_name,
        expiry: walletForm.expiry,
        balance: parsedBalance,
        color: walletForm.color,
        pocket_role: roleVal,
        minimum_buffer: parsedBuffer,
        is_default_daily: roleVal === 'daily_free',
      });
    }
    setIsWalletModalOpen(false);
  };

  const handleDeleteWallet = () => {
    if (editingWallet && wallets.length > 1) {
      deleteWallet(editingWallet.id);
      setIsWalletModalOpen(false);
    }
  };

  // Active wallet and stack arrangement
  const activeWallet = wallets.find((w) => w.id === activeWalletId) || wallets[0];
  const backgroundWallets = wallets.filter((w) => w.id !== activeWallet?.id);

  const cycleTransactions = useMemo(
    () =>
      transactions.filter((t) => {
        const txKey = toLocalDateKey(t.transaction_date);
        return txKey >= activePayCycle.cycleStartDate && txKey <= activePayCycle.cycleEndDate;
      }),
    [transactions, activePayCycle]
  );

  const recentTransactions = useMemo<Transaction[]>(() => {
    return [...transactions]
      .sort(
        (a, b) =>
          new Date(b.transaction_date || b.created_at || 0).getTime() -
          new Date(a.transaction_date || a.created_at || 0).getTime()
      )
      .slice(0, 6);
  }, [transactions]);

  const filteredAllTransactions = useMemo(() => {
    return [...transactions]
      .sort(
        (a, b) =>
          new Date(b.transaction_date || b.created_at || 0).getTime() -
          new Date(a.transaction_date || a.created_at || 0).getTime()
      )
      .filter((tx) => {
        if (allTxFilterType !== 'all' && tx.type !== allTxFilterType) return false;
        if (allTxFilterWallet !== 'all' && tx.wallet_id !== allTxFilterWallet) return false;
        if (allTxSearch.trim()) {
          const q = allTxSearch.toLowerCase();
          const matchCategory = tx.category.toLowerCase().includes(q);
          const matchNote = (tx.note || '').toLowerCase().includes(q);
          const matchAmount = String(tx.amount).includes(q);
          if (!matchCategory && !matchNote && !matchAmount) return false;
        }
        return true;
      });
  }, [transactions, allTxFilterType, allTxFilterWallet, allTxSearch]);

  const weeklyCapsules = [1, 2, 3, 4].map((weekNum) => {
    const startMs = Date.parse(`${activePayCycle.cycleStartDate}T00:00:00Z`);
    const offsetStart = (weekNum - 1) * 7;
    const weekStartKey = new Date(startMs + offsetStart * 86_400_000).toISOString().slice(0, 10);
    const weekEndKey =
      weekNum === 4
        ? activePayCycle.cycleEndDate
        : new Date(startMs + (weekNum * 7 - 1) * 86_400_000).toISOString().slice(0, 10);

    const txInWeek = cycleTransactions.filter((t) => {
      const txKey = toLocalDateKey(t.transaction_date);
      return txKey >= weekStartKey && txKey <= weekEndKey;
    });

    const inc = txInWeek.filter((t) => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
    const exp = txInWeek.filter((t) => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
    const maxVal = Math.max(inc, exp, 1);

    return {
      label: `Week ${weekNum}`,
      inVal: inc > 0 ? Math.max(10, Math.round((inc / maxVal) * 100)) : 0,
      outVal: exp > 0 ? Math.max(10, Math.round((exp / maxVal) * 100)) : 0,
      inRp: `Rp ${inc.toLocaleString('id-ID')}`,
      outRp: `Rp ${exp.toLocaleString('id-ID')}`,
    };
  });

  return (
    <section className="space-y-5">
      {/* Top Bar: Overview Greeting & Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-col gap-0.5 sm:gap-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl md:text-[28px] font-semibold text-on-surface tracking-[-0.025em]">
              Financial Vault &amp; Cashflow
            </h1>
          </div>
          <p className="text-xs text-on-surface-variant">
            Track bank accounts, payday budget allocations, bills, and monthly cashflow.
          </p>
        </div>

        {/* Quick Toolbars */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 apple-surface-inset px-3 py-1.5 sm:px-3.5 sm:py-1.5 rounded-full text-on-surface text-xs font-mono font-medium whitespace-nowrap shrink-0">
            <Calendar className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
            <span>{activeCycleLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!budgetPlan) {
                handleOpenBudgetSetup(true);
              } else {
                setActiveSection('budget');
              }
            }}
            className="flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-on-surface text-xs font-semibold transition active:scale-95 whitespace-nowrap shrink-0"
          >
            <PaydayMark className="w-3.5 h-3.5 shrink-0" />
            <span>{budgetPlan ? 'Payday Budget' : 'Set Payday Budget'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLoggingOpen(true)}
            className="flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold shadow-sm transition active:scale-95 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Record Transaction</span>
          </button>
        </div>
      </div>

      {/* Mobile-First Sub-Tabs */}
      <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 apple-surface-inset rounded-2xl sm:rounded-full">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'budget', label: 'Budget' },
            { id: 'bills', label: 'Bills & Split' },
          ] as const
        ).map((tab) => {
          const isSelected = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl sm:rounded-full text-xs font-semibold transition whitespace-nowrap ${
                isSelected
                  ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeSection === 'overview' && (
        <div className="space-y-5">
      {/* Row 1: 4 Key Metric Bento Tiles (Compact 2x2 on Mobile/Tablet, 4x1 on Wide Desktop) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Tile 1: Net Balance */}
        <div className="apple-glass apple-glass-interactive rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-[0.07em] truncate">Net Balance</span>
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={togglePrivacyMode}
                className="p-1 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-on-surface-variant hover:text-on-surface transition"
                title={isPrivacyMode ? 'Reveal balance' : 'Hide balance'}
              >
                {isPrivacyMode ? <EyeOff className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
              </button>
              <VaultMark active className="w-4 h-4 text-on-surface" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex flex-col gap-1 sm:gap-1.5">
            <span className="text-sm sm:text-xl xl:text-2xl font-semibold text-on-surface tracking-tight font-sans tabular-nums truncate">
              {isPrivacyMode ? 'Rp •••••••' : `Rp ${totalBalance.toLocaleString('id-ID')}`}
            </span>
            <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
              {transactions.length === 0 ? (
                <>
                  <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface-variant text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0">
                    0%
                  </span>
                  <span className="text-[10px] sm:text-[11px] text-on-surface-variant whitespace-nowrap shrink-0 hidden sm:inline">No activity</span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0">
                    <TrendingUp className="w-3 h-3 text-success shrink-0" />
                    {totalIncome >= totalExpense ? '+' : '-'}
                    {totalExpense > 0
                      ? Math.round((Math.abs(totalIncome - totalExpense) / totalExpense) * 100)
                      : 100}% net
                  </span>
                  <span className="text-[10px] sm:text-[11px] text-on-surface-variant whitespace-nowrap shrink-0 hidden sm:inline">Active</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Tile 2: Total Savings */}
        <div className="apple-glass apple-glass-interactive rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-[0.07em] truncate">Total Savings</span>
            <PiggyBank className="w-4 h-4 text-on-surface-variant shrink-0" />
          </div>
          <div className="mt-2 sm:mt-3 flex flex-col gap-1 sm:gap-1.5">
            <span className="text-sm sm:text-xl xl:text-2xl font-semibold text-on-surface tracking-tight font-sans tabular-nums truncate">
              {isPrivacyMode ? 'Rp •••••••' : `Rp ${displaySavings.toLocaleString('id-ID')}`}
            </span>
            <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0">
                {investmentBalance > 0
                  ? 'Investment Vault'
                  : bcaVaultWallet
                  ? 'Brankas BCA'
                  : allocatedSavingsTarget > 0
                  ? 'Payday Target'
                  : 'Cash Allocation'}
              </span>
              <span className="text-[10px] sm:text-[11px] text-on-surface-variant whitespace-nowrap shrink-0 hidden sm:inline">Ready</span>
            </div>
          </div>
        </div>

        {/* Tile 3: Monthly Income */}
        <div className="apple-glass apple-glass-interactive rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-[0.07em] truncate">Monthly Income</span>
            <ArrowDownLeft className="w-4 h-4 text-success shrink-0" />
          </div>
          <div className="mt-2 sm:mt-3 flex flex-col gap-1 sm:gap-1.5">
            <span className="text-sm sm:text-xl xl:text-2xl font-semibold text-on-surface tracking-tight font-sans tabular-nums truncate">
              {isPrivacyMode ? 'Rp •••••••' : `Rp ${totalIncome.toLocaleString('id-ID')}`}
            </span>
            <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0">
                Total Inflow
              </span>
              <span className="text-[10px] sm:text-[11px] text-on-surface-variant whitespace-nowrap shrink-0 hidden sm:inline">Active</span>
            </div>
          </div>
        </div>

        {/* Tile 4: Monthly Expenses */}
        <div className="apple-glass apple-glass-interactive rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-[0.07em] truncate">Monthly Expenses</span>
            <ArrowUpRight className="w-4 h-4 text-danger shrink-0" />
          </div>
          <div className="mt-2 sm:mt-3 flex flex-col gap-1 sm:gap-1.5">
            <span className="text-sm sm:text-xl xl:text-2xl font-semibold text-on-surface tracking-tight font-sans tabular-nums truncate">
              {isPrivacyMode ? 'Rp •••••••' : `Rp ${totalExpense.toLocaleString('id-ID')}`}
            </span>
            {confirmResetExpense ? (
              <div className="flex items-center flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    resetMonthlyExpenses();
                    setConfirmResetExpense(false);
                  }}
                  className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full bg-danger text-white text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition active:scale-95"
                >
                  Reset Rp 0
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetExpense(false)}
                  className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface-variant hover:text-on-surface text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 transition"
                >
                  Batal
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between flex-wrap gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0">
                  {resetShortDate ? `Sejak ${resetShortDate}` : 'Total Outflow'}
                </span>
                <button
                  type="button"
                  disabled={totalExpense === 0}
                  onClick={() => setConfirmResetExpense(true)}
                  title="Reset hitungan Monthly Expenses ke Rp 0 (riwayat transaksi & saldo tetap aman)"
                  className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface-variant hover:text-on-surface disabled:opacity-40 disabled:cursor-not-allowed text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 transition active:scale-95"
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span>Reset</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Middle Bento Cockpit (Wallet Card Stack + Bento Capsule Chart) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left Column: Stacked Cards (5 Cols) */}
        <div className="lg:col-span-5 apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col justify-between">
          <div className="relative z-20 flex items-center justify-between mb-4 gap-2 shrink-0">
            <div>
              <h2 className="text-sm font-semibold text-on-surface tracking-tight">Accounts &amp; Cards</h2>
              <p className="text-xs text-on-surface-variant">
                {wallets.length} {wallets.length === 1 ? 'Active Account' : 'Active Accounts'}
                {fourPocketsReady ? ' · 4-Pocket Aktif' : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {!fourPocketsReady && (
                <button
                  type="button"
                  onClick={() => setupFourPocketSystem()}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-full bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-[11px] font-semibold transition active:scale-95 whitespace-nowrap"
                  title="Siapkan 4 Wadah (BCA, ShopeePay, BNI, GoPay) & Sub-Kantong BCA"
                >
                  <Layers className="w-3 h-3" />
                  <span>Aktifkan 4-Pocket</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenAddWallet}
                className="w-9 h-9 rounded-full apple-surface-inset flex items-center justify-center text-on-surface hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition"
                title="Add New Account / Card"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Snap Carousel (< sm) */}
          <div className="sm:hidden flex gap-3 overflow-x-auto py-1 px-0.5 pb-2 snap-x scrollbar-none">
            {wallets.map((w) => {
              const isCurr = w.id === activeWalletId;
              const solidBg = resolveSolidWalletColor(w);
              return (
                <div
                  key={w.id}
                  onClick={() => setActiveWalletId(w.id)}
                  style={{ backgroundColor: solidBg }}
                  className={`relative overflow-hidden snap-start flex-shrink-0 w-[82vw] max-w-[290px] rounded-2xl text-[#F5F5F7] p-4 border flex flex-col justify-between transition-all cursor-pointer ${
                    isCurr ? 'border-transparent ring-1 ring-white/20' : 'border-transparent'
                  }`}
                >
                  <span aria-hidden className="wallet-gloss" />
                  <div className="relative z-10 flex items-center justify-between">
                    <span className="font-bold text-xs tracking-wider uppercase truncate max-w-[140px]">{w.name}</span>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-[#111115] text-white/90 border border-white/10 px-2 py-0.5 rounded-full">
                        {w.card_label || 'DEBIT'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditWallet(w);
                        }}
                        className="w-6 h-6 rounded-full bg-[#111115] hover:bg-[#1E1E24] border border-white/10 flex items-center justify-center text-white transition active:scale-95"
                        title="Edit Account"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="relative z-10 my-2.5">
                    <span className="text-[10px] text-white/75 flex items-center gap-1">
                      {w.pocket_role === 'locked_savings' && <Lock className="w-2.5 h-2.5" />}
                      {w.pocket_role ? POCKET_ROLE_META[w.pocket_role].shortLabel : 'Balance'}
                    </span>
                    <span className="text-xl font-semibold font-sans tabular-nums">
                      {isPrivacyMode ? 'Rp •••••••' : `Rp ${w.balance.toLocaleString('id-ID')}`}
                    </span>
                    {w.pocket_role === 'planned_events' && (w.minimum_buffer ?? 0) > 0 && (
                      <span className="text-[10px] text-white/75 block tabular-nums mt-0.5">
                        Spendable {isPrivacyMode ? 'Rp •••' : `Rp ${getSpendableBalance(w).toLocaleString('id-ID')}`}
                      </span>
                    )}
                  </div>
                  <div className="relative z-10 flex items-center justify-between text-xs font-mono text-white/90 tabular-nums">
                    <span>•••• {w.account_number || '8492'}</span>
                    <span className={`font-sans text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      isCurr ? 'bg-[#F5F5F7] text-[#111114]' : 'bg-[#111115] text-white/80 border border-white/10'
                    }`}>
                      {isCurr ? 'Active' : 'Select'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile Quick Action Buttons for Active Wallet */}
          {activeWallet && (
            <div className="sm:hidden grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.07]">
              <button
                type="button"
                onClick={() => {
                  setWalletId(activeWallet.id);
                  setTxType('transfer');
                  setIsLoggingOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 min-h-[40px] py-2 px-3 rounded-full bg-inverse-surface text-inverse-on-surface text-xs font-semibold hover:opacity-90 transition shadow-sm active:scale-95"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Transfer</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWalletId(activeWallet.id);
                  setTxType('income');
                  setIsLoggingOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 min-h-[40px] py-2 px-3 rounded-full apple-surface-inset text-on-surface text-xs font-semibold hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition shadow-sm active:scale-95"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Top Up</span>
              </button>
            </div>
          )}

          {/* Desktop Stacked Cards (sm and up): one keyed list so framer-motion springs the swap */}
          <div className="hidden sm:flex relative flex-col pt-1">
            {(() => {
              const stack = [...backgroundWallets.slice(0, 3), ...(activeWallet ? [activeWallet] : [])];
              const swapSpring = reduceMotion
                ? { duration: 0 }
                : { type: 'spring' as const, stiffness: 260, damping: 28, mass: 0.9 };
              return stack.map((w, idx) => {
                const isFront = idx === stack.length - 1;
                const depth = stack.length - 1 - idx;
                const activeWallet = w;
                return (
                  <motion.div
                    key={w.id}
                    layout
                    transition={{ layout: swapSpring }}
                    role={isFront ? undefined : 'button'}
                    tabIndex={isFront ? undefined : 0}
                    title={isFront ? undefined : `Switch active card to ${w.name}`}
                    onClick={isFront ? undefined : () => setActiveWalletId(w.id)}
                    onKeyDown={
                      isFront
                        ? undefined
                        : (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveWalletId(w.id);
                            }
                          }
                    }
                    whileHover={isFront || reduceMotion ? undefined : { y: -6 }}
                    style={{
                      backgroundColor: resolveSolidWalletColor(w),
                      zIndex: 10 + idx,
                      width: isFront ? '100%' : `calc(100% - ${depth * 16}px)`,
                      marginTop: idx === 0 ? 0 : -20,
                    }}
                    className={`relative mx-auto overflow-hidden rounded-2xl text-[#F5F5F7] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${
                      isFront
                        ? 'p-5 border-transparent shadow-[0_-6px_20px_rgba(0,0,0,0.45),0_14px_32px_-8px_rgba(0,0,0,0.55)]'
                        : 'text-left cursor-pointer px-4 pt-3 pb-8 border-transparent shadow-[0_-4px_14px_rgba(0,0,0,0.38)]'
                    }`}
                  >
                    <span aria-hidden className="wallet-gloss" />
                    {isFront ? (
                      <motion.div layout="position" className="relative z-10">
                <div className="relative z-10 flex items-center justify-between">
                  <span className="font-semibold text-sm tracking-widest uppercase truncate max-w-[220px]">
                    {activeWallet.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-[#111115] text-white/90 border border-white/10 px-2.5 py-0.5 rounded-full">
                      {activeWallet.card_label || 'DEBIT CARD'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenEditWallet(activeWallet)}
                      className="w-7 h-7 sm:w-6 sm:h-6 rounded-full bg-[#111115] hover:bg-[#1E1E24] border border-white/10 active:scale-95 flex items-center justify-center text-white transition ml-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                      title="Edit Account / Card"
                    >
                      <Pencil className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                    </button>
                  </div>
                </div>

                <div className="relative z-10 mt-4 mb-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] text-white/75 flex items-center gap-1.5">
                      {activeWallet.pocket_role === 'locked_savings' && (
                        <Lock className="w-3 h-3 shrink-0" />
                      )}
                      <span>
                        {activeWallet.pocket_role
                          ? POCKET_ROLE_META[activeWallet.pocket_role].shortLabel
                          : 'Active Balance'}
                      </span>
                    </span>
                    <div className="text-xl sm:text-2xl font-semibold tracking-tight text-white font-sans tabular-nums truncate">
                      {isPrivacyMode ? 'Rp •••••••' : `Rp ${activeWallet.balance.toLocaleString('id-ID')}`}
                    </div>
                    {activeWallet.pocket_role === 'planned_events' &&
                      (activeWallet.minimum_buffer ?? 0) > 0 && (
                        <span className="text-[11px] text-white/75 block tabular-nums mt-0.5">
                          Spendable{' '}
                          {isPrivacyMode
                            ? 'Rp •••••••'
                            : `Rp ${getSpendableBalance(activeWallet).toLocaleString('id-ID')}`}{' '}
                          (Buffer Rp {(activeWallet.minimum_buffer ?? 0).toLocaleString('id-ID')})
                        </span>
                      )}
                  </div>
                  <button
                    type="button"
                    onClick={togglePrivacyMode}
                    className="p-1.5 rounded-full bg-[#111115] hover:bg-[#1E1E24] border border-white/10 text-white/80 hover:text-white transition"
                    title={isPrivacyMode ? 'Reveal balance' : 'Hide balance'}
                  >
                    {isPrivacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="relative z-10 flex items-center justify-between text-xs font-mono text-white/85 pt-1 tabular-nums">
                  <span className="tracking-widest">•••• •••• •••• {activeWallet.account_number || '8492'}</span>
                  <span className="font-sans font-semibold">{activeWallet.holder_name || 'FERREL'}</span>
                </div>

                {/* Card Embedded Actions */}
                <div className="relative z-10 grid grid-cols-2 gap-2 mt-4 sm:mt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setWalletId(activeWallet.id);
                      setTxType('transfer');
                      setIsLoggingOpen(true);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#F5F5F7] text-[#111114] text-xs font-semibold hover:bg-white transition shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Transfer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWalletId(activeWallet.id);
                      setTxType('income');
                      setIsLoggingOpen(true);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#2B2B32] hover:bg-[#35353E] border border-white/15 text-[#F5F5F7] text-xs font-semibold transition shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Top Up</span>
                  </button>
                </div>
                      </motion.div>
                    ) : (
                      <motion.div layout="position" className="relative z-10 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-xs tracking-wider uppercase truncate min-w-0">
                          {w.pocket_role === 'locked_savings' && <Lock className="w-3 h-3 shrink-0 text-white/80" />}
                          <span className="truncate">{w.name}</span>
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-semibold text-white/90 tabular-nums">
                            {isPrivacyMode ? 'Rp •••••••' : `Rp ${w.balance.toLocaleString('id-ID')}`}
                          </span>
                          <span className="text-[10px] font-semibold uppercase tracking-wider bg-[#111115] text-white/90 border border-white/10 px-2 py-0.5 rounded-full">
                            {w.card_label || 'ACCOUNT'}
                          </span>
                        </div>
                      </motion.div>
                    )}
                  </motion.div>
                );
              });
            })()}
          </div>

          {/* Quick Switcher Indicator */}
          <div className="flex items-center justify-between pt-4 mt-2">
            <span className="text-[11px] text-on-surface-variant font-medium">Default for Quick-Transfer</span>
            <div className="flex items-center gap-1.5">
              {wallets.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setActiveWalletId(w.id)}
                  className={`h-2 rounded-full transition-all ${
                    w.id === activeWallet?.id
                      ? 'w-5 bg-primary-container'
                      : 'w-2 bg-surface-container-high hover:bg-outline-variant'
                  }`}
                  title={w.name}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Bento Capsule Cashflow Chart (7 Cols) */}
        <div className="lg:col-span-7 apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-on-surface-variant font-medium">Total Cash Outflow</span>
                <span className="w-1.5 h-1.5 rounded-full bg-primary-container" />
                <span className="text-xs text-on-surface-variant">Pay Cycle {activeCycleLabel}</span>
              </div>
              <div className="text-2xl md:text-3xl font-semibold text-on-surface tracking-tight mt-0.5 tabular-nums">
                {isPrivacyMode ? 'Rp •••••••' : `Rp ${totalExpense.toLocaleString('id-ID')}`}
                <span className="text-xs text-on-surface-variant font-normal"> / mo</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center apple-surface-inset p-1 rounded-full">
                <button
                  type="button"
                  onClick={() => setChartMode('weekly')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                    chartMode === 'weekly'
                      ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Weekly
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('monthly')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                    chartMode === 'monthly'
                      ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Monthly
                </button>
              </div>
            </div>
          </div>

          {/* Bento Capsule Chart Visualization */}
          <div className="relative w-full pt-4 pb-4">
            {transactions.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center p-6 apple-surface-inset rounded-2xl text-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-black/[0.05] dark:bg-white/[0.07] flex items-center justify-center text-on-surface-variant">
                  <BarChart3 className="w-5 h-5 text-on-surface-variant" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-on-surface">No transaction history yet</p>
                  <p className="text-xs text-on-surface-variant max-w-sm">
                    Weekly and monthly cashflow will automatically calculate as you record income or expense transactions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLoggingOpen(true)}
                  className="mt-1 px-4 py-1.5 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold shadow-sm transition"
                >
                  Record First Transaction
                </button>
              </div>
            ) : (
              <>
                {/* Vertical Rounded Capsule Bars */}
                <div className="grid grid-cols-4 gap-3 sm:gap-8 items-end h-56 px-2 sm:px-6">
                  {weeklyCapsules.map((cap, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === 3;
                    const isSelected = selectedWeekIdx === idx;
                    return (
                      <div
                        key={cap.label}
                        onClick={() => setSelectedWeekIdx((prev) => (prev === idx ? null : idx))}
                        className="flex flex-col items-center gap-2 h-full justify-end group relative cursor-pointer"
                      >
                        {/* Floating Interactive Tooltip */}
                        <div
                          className={`absolute -top-16 pointer-events-none transition-all duration-200 z-30 flex flex-col ${
                            isFirst
                              ? 'left-0 translate-x-0 sm:left-1/2 sm:-translate-x-1/2 items-start sm:items-center'
                              : isLast
                              ? 'right-0 translate-x-0 sm:left-1/2 sm:-translate-x-1/2 items-end sm:items-center'
                              : 'left-1/2 -translate-x-1/2 items-center'
                          } ${
                            isSelected
                              ? 'opacity-100 -translate-y-1'
                              : 'opacity-0 group-hover:opacity-100 group-hover:-translate-y-1'
                          }`}
                        >
                          <div className="bg-zinc-900 dark:bg-zinc-950 text-white text-[10px] py-1.5 px-2.5 rounded-xl shadow-xl border border-white/10 dark:border-white/10 whitespace-nowrap flex flex-col gap-0.5">
                            <span className="font-bold text-primary-container pb-0.5 border-b border-white/15">{cap.label}</span>
                            <div className="flex items-center gap-2 tabular-nums">
                              <span className="w-1.5 h-1.5 rounded-full bg-success shrink-0" />
                              <span className="text-white/80">In:</span>
                              <span className="font-medium text-white">{cap.inRp}</span>
                            </div>
                            <div className="flex items-center gap-2 tabular-nums">
                              <span className="w-1.5 h-1.5 rounded-full bg-primary-container shrink-0" />
                              <span className="text-white/80">Out:</span>
                              <span className="font-medium text-white">{cap.outRp}</span>
                            </div>
                          </div>
                          <div
                            className={`w-2 h-2 bg-zinc-900 dark:bg-zinc-950 rotate-45 -mt-1 ${
                              isFirst ? 'ml-4 sm:ml-0' : isLast ? 'mr-4 sm:mr-0' : ''
                            }`}
                          />
                        </div>

                        <div className="w-8 sm:w-10 apple-surface-inset rounded-full p-1 sm:p-1.5 flex flex-col justify-end gap-1 sm:gap-1.5 h-44 shadow-inner relative">
                        {/* Income capsule (Success) */}
                        <div
                          className="w-full bg-success rounded-full transition-all duration-500 group-hover:opacity-90 group-hover:scale-y-[1.02]"
                          style={{ height: `${cap.inVal}%` }}
                        />
                        {/* Expense capsule (Primary) */}
                        <div
                          className="w-full bg-primary-container rounded-full transition-all duration-500 group-hover:scale-105"
                          style={{ height: `${cap.outVal}%` }}
                        />
                      </div>
                      <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant group-hover:text-on-surface tracking-tight mt-0.5 transition-colors">
                        {cap.label}
                      </span>
                    </div>
                  );
                })}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-8 mt-4 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07] text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-success" />
                    <span className="text-on-surface-variant font-medium">Income (Cash In)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary-container" />
                    <span className="text-on-surface-variant font-medium">Expenses (Cash Out)</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Category Breakdown & Savings Goals */}
      <FinanceInsightsRow />

      {/* Recent Transactions */}
      <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-on-surface tracking-tight">Recent Transactions</h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-on-surface-variant font-mono font-medium shrink-0 whitespace-nowrap">
                {transactions.length} {transactions.length === 1 ? 'Transaction' : 'Transactions'}
              </span>
              {transactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsAllTxOpen(true)}
                  className="text-xs font-semibold text-on-surface px-2.5 py-0.5 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer"
                >
                  View All
                </button>
              )}
            </div>
          </div>

          {recentTransactions.length === 0 ? (
            <p className="text-xs text-on-surface-variant py-4 text-center">No recent transactions yet.</p>
          ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {recentTransactions.map((tx) => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      tx.type === 'income'
                        ? 'apple-surface-inset text-success'
                        : tx.type === 'expense'
                        ? 'apple-surface-inset text-danger'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {tx.type === 'income' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : tx.type === 'expense' ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowRightLeft className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="font-semibold text-on-surface block truncate">{tx.category}</span>
                    <span className="text-[11px] text-on-surface-variant block truncate">
                      {tx.note || new Date(tx.transaction_date || Date.now()).toLocaleDateString('en-US')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right tabular-nums">
                    <span
                      className={`font-bold block ${
                        tx.type === 'income'
                          ? 'text-success'
                          : tx.type === 'expense'
                          ? 'text-on-surface'
                          : 'text-on-surface-variant'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                      Rp {tx.amount.toLocaleString('id-ID')}
                    </span>
                    <span className="text-[10px] text-on-surface-variant font-medium uppercase truncate max-w-[120px] block ml-auto">
                      {wallets.find((w) => w.id === tx.wallet_id)?.name || tx.wallet_id.replace('w-', '')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const signedAmount = `${tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}Rp ${tx.amount.toLocaleString('id-ID')}`;
                      if (
                        window.confirm(
                          `Cancel and delete transaction "${tx.category}" (${signedAmount})? Linked wallet balance will be restored.`
                        )
                      ) {
                        deleteTransaction(tx.id);
                      }
                    }}
                    aria-label={`Delete transaction ${tx.category}`}
                    title="Undo / Delete transaction and restore balance"
                    className="min-w-[36px] min-h-[36px] rounded-full text-on-surface-variant hover:text-danger hover:bg-danger-container flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          )}
      </div>
        </div>
      )}

      {activeSection === 'budget' && (
        <PaydayBudgetPanel onOpenSetup={handleOpenBudgetSetup} />
      )}

      {activeSection === 'bills' && (
        <div className="space-y-5">
        {/* Subscription Radar */}
        <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-on-surface tracking-tight">Subscription Radar</h3>
              <p className="text-xs text-on-surface-variant">Auto-alert 3 days before scheduled debit</p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <span className="inline-flex items-center text-xs font-mono font-semibold px-2.5 py-1 rounded-full apple-surface-inset text-on-surface whitespace-nowrap shrink-0">
                {subscriptions.length} {subscriptions.length === 1 ? 'Service' : 'Services'}
              </span>
              <button
                type="button"
                onClick={() => setIsAddSubOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold shadow-sm transition active:scale-95 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Add Service</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {subscriptions.length === 0 ? (
              <div className="p-6 text-center rounded-2xl apple-surface-inset space-y-2">
                <p className="text-xs text-on-surface-variant">No active subscriptions tracked yet.</p>
                <button
                  type="button"
                  onClick={() => setIsAddSubOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.12] text-xs font-semibold text-on-surface transition"
                >
                  <Plus className="w-3.5 h-3.5 text-primary-container" />
                  <span>Track First Subscription</span>
                </button>
              </div>
            ) : (
              subscriptions.map((sub) => {
                const diffDays = getDaysUntilDate(sub.next_billing_date);
                const isOverdue = diffDays < 0;
                const isUrgent = diffDays <= 3;
                const formattedDate = formatBillingDate(sub.next_billing_date);
                const cycleLabel = sub.billing_cycle === 'yearly' ? 'Yearly' : 'Monthly';

                return (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-2xl apple-surface-inset text-xs"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <SubscriptionIcon name={sub.name} />
                      <div className="min-w-0 flex flex-col gap-1">
                        <span className="font-semibold text-on-surface leading-tight truncate">
                          {sub.name}
                        </span>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-tight text-on-surface-variant">
                          <span>{cycleLabel}</span>
                          <span aria-hidden="true">•</span>
                          <span className="inline-flex items-center gap-1 tabular-nums font-medium">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>{formattedDate}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                      <div className="flex flex-col items-end gap-1 text-right">
                        <span className="font-bold text-on-surface leading-tight tabular-nums whitespace-nowrap">
                          Rp {sub.cost.toLocaleString('id-ID')}
                        </span>
                        <span
                          className={`inline-flex items-center text-[10px] leading-none font-semibold px-2 py-1 rounded-full whitespace-nowrap ${
                            isUrgent
                              ? 'apple-surface-inset text-danger'
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {isOverdue
                            ? `Overdue ${Math.abs(diffDays)}d`
                            : diffDays === 0
                            ? 'Due today'
                            : `Due in ${diffDays} ${diffDays === 1 ? 'day' : 'days'}`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteSubscription(sub.id)}
                        className="min-w-[36px] min-h-[36px] rounded-full text-on-surface-variant hover:text-danger hover:bg-danger-container flex items-center justify-center transition shrink-0"
                        aria-label={`Delete ${sub.name}`}
                        title="Delete subscription"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Split Bills & IOUs */}
        <SplitBillPanel />
        </div>
      )}

      {/* Modal Quick Transaction */}
      {isLoggingOpen && mounted && createPortal(
        <div
          onClick={() => setIsLoggingOpen(false)}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="apple-glass rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4"
          >
            {/* Mobile drag handle */}
            <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full mx-auto sm:hidden -mt-1 mb-1" />

            <div className="flex items-center justify-between pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <h3 className="font-semibold text-base text-on-surface tracking-tight">Record Transaction</h3>
              <button
                type="button"
                onClick={() => setIsLoggingOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecord} className="space-y-4">
              {/* Type Switcher */}
              <div className="flex p-1 bg-surface-container-high rounded-full">
                {(['expense', 'income', 'transfer'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTxType(t)}
                    className={`flex-1 py-1.5 rounded-full text-xs font-semibold capitalize transition ${
                      txType === t
                        ? 'bg-primary-container text-on-primary border border-primary-container'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {t === 'expense' ? 'Expense' : t === 'income' ? 'Income' : 'Transfer'}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Amount (Rp) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="e.g. 50.000"
                    value={amount}
                    onChange={(e) => setAmount(formatRupiahInput(e.target.value))}
                    className="w-full min-h-[42px] bg-surface-container-low border border-outline/30 rounded-xl pl-9 pr-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container tabular-nums font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">Category</label>
                {txType === 'expense' && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {expenseCategoryOptions.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition border ${
                          category.trim().toLowerCase() === cat.trim().toLowerCase()
                            ? 'bg-primary-container text-on-primary border border-primary-container'
                            : 'bg-surface-container-low text-on-surface-variant border-outline/30 hover:text-on-surface'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">Source Account</label>
                <div className="relative">
                  <select
                    value={sourceWalletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    className="w-full appearance-none bg-surface-container-low hover:bg-surface-container-lowest border border-outline/30 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-3.5 py-2 pr-8 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                  >
                    {selectableSourceWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} {isPrivacyMode ? '' : `(Rp ${w.balance.toLocaleString('id-ID')})`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
                {txType === 'expense' && hasLockedSavingsWallet && (
                  <p className="text-[10px] text-on-surface-variant mt-1 flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5 shrink-0" />
                    <span>Brankas BCA disembunyikan agar tabungan tidak terpakai harian.</span>
                  </p>
                )}
              </div>

              {txType === 'transfer' && (
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">Destination Account</label>
                  <div className="relative">
                    <select
                      value={destWalletId}
                      onChange={(e) => setToWalletId(e.target.value)}
                      className="w-full appearance-none bg-surface-container-low hover:bg-surface-container-lowest border border-outline/30 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-3.5 py-2 pr-8 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                    >
                      {transferTargets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">Note</label>
                <input
                  type="text"
                  placeholder="Transaction description..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-outline/20">
                <button
                  type="button"
                  onClick={() => setIsLoggingOpen(false)}
                  className="px-4 py-2 rounded-full border border-outline/40 text-xs font-medium text-on-surface-variant hover:bg-surface-container-high"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-xs font-semibold transition active:scale-95"
                >
                  Save Transaction
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal: Kelola Rekening & Kartu (Add / Edit) */}
      {isWalletModalOpen && mounted && createPortal(
        <div
          onClick={() => setIsWalletModalOpen(false)}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="apple-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 w-full max-w-md max-h-[90dvh] overflow-y-auto shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200"
          >
            {/* Mobile drag handle */}
            <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full mx-auto sm:hidden -mt-1 mb-1" />

            <div className="flex items-center justify-between pb-2 border-b border-black/[0.06] dark:border-white/[0.08]">
              <h3 className="font-semibold text-sm text-on-surface">
                {editingWallet ? 'Edit Account / Card' : 'Add New Account / Card'}
              </h3>
              <button
                type="button"
                onClick={() => setIsWalletModalOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWallet} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Bank / Wallet Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bank BCA, Jenius, Bank Jago"
                  value={walletForm.name}
                  onChange={(e) => setWalletForm({ ...walletForm, name: e.target.value })}
                  className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Account Type
                  </label>
                  <div className="relative">
                    <select
                      value={walletForm.type}
                      onChange={(e) => setWalletForm({ ...walletForm, type: e.target.value as any })}
                      className="w-full appearance-none bg-surface-container-low hover:bg-surface-container-lowest border border-outline/30 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-3.5 py-2 pr-8 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                    >
                      <option value="bank">Bank</option>
                      <option value="ewallet">E-Wallet</option>
                      <option value="cash">Cash</option>
                      <option value="investment">Investment</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Card Label
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Main Pocket"
                    value={walletForm.card_label}
                    onChange={(e) => setWalletForm({ ...walletForm, card_label: e.target.value })}
                    className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Last 4 Digits
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="8492"
                    value={walletForm.account_number}
                    onChange={(e) => setWalletForm({ ...walletForm, account_number: e.target.value })}
                    className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container tabular-nums font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Holder Name
                  </label>
                  <input
                    type="text"
                    value={walletForm.holder_name}
                    onChange={(e) => setWalletForm({ ...walletForm, holder_name: e.target.value })}
                    className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Expiry (MM/YY)
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    placeholder="11/28"
                    value={walletForm.expiry}
                    onChange={(e) => setWalletForm({ ...walletForm, expiry: e.target.value })}
                    className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container tabular-nums font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Account Balance (Rp) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="0"
                    value={walletForm.balance}
                    onChange={(e) =>
                      setWalletForm({ ...walletForm, balance: formatRupiahInput(e.target.value) })
                    }
                    className="w-full min-h-[42px] bg-surface-container-low border border-outline/30 rounded-xl pl-9 pr-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container tabular-nums font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    4-Pocket Role
                  </label>
                  <div className="relative">
                    <select
                      value={walletForm.pocket_role}
                      onChange={(e) =>
                        setWalletForm({
                          ...walletForm,
                          pocket_role: e.target.value as PocketRole | '',
                        })
                      }
                      className="w-full appearance-none bg-surface-container-low hover:bg-surface-container-lowest border border-outline/30 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-3 py-2 pr-8 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                    >
                      <option value="">Umum (Opsional)</option>
                      <option value="locked_savings">Brankas Tabungan (BCA)</option>
                      <option value="fixed_bills">Tagihan Rutin (ShopeePay)</option>
                      <option value="planned_events">Acara &amp; Buffer (BNI)</option>
                      <option value="daily_free">Default Harian (GoPay)</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Minimum Buffer (Rp)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-on-surface-variant pointer-events-none">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="100.000"
                      value={walletForm.minimum_buffer}
                      onChange={(e) =>
                        setWalletForm({
                          ...walletForm,
                          minimum_buffer: formatRupiahInput(e.target.value),
                        })
                      }
                      className="w-full min-h-[38px] bg-surface-container-low border border-outline/30 rounded-xl pl-8 pr-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container tabular-nums font-semibold"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Card Theme Color
                </label>
                <div className="flex items-center gap-2">
                  {SOLID_WALLET_SWATCHES.map((c) => (
                    <button
                      key={c.color}
                      type="button"
                      onClick={() => setWalletForm({ ...walletForm, color: c.color })}
                      style={{ backgroundColor: c.color }}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        walletForm.color.toUpperCase() === c.color.toUpperCase()
                          ? 'scale-110 border-on-surface shadow-sm'
                          : 'border-white/15 hover:scale-105'
                      }`}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-outline/20">
                {editingWallet && wallets.length > 1 ? (
                  <button
                    type="button"
                    onClick={handleDeleteWallet}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-rose-600 hover:bg-rose-50 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsWalletModalOpen(false)}
                    className="px-4 py-2 rounded-full border border-outline/40 text-xs font-medium text-on-surface-variant hover:bg-surface-container-high"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-xs font-semibold transition active:scale-95"
                  >
                    {editingWallet ? 'Save Changes' : 'Add Account'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Add Subscription */}
      {isAddSubOpen && mounted && createPortal(
        <div
          onClick={() => setIsAddSubOpen(false)}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="apple-glass rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4"
          >
            {/* Mobile drag handle */}
            <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full mx-auto sm:hidden -mt-1 mb-1" />

            <div className="flex items-center justify-between pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <h3 className="font-semibold text-sm text-on-surface">Add Active Subscription</h3>
              <button
                type="button"
                onClick={() => setIsAddSubOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface-variant hover:text-on-surface transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubscription} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Service Name *
                </label>
                <div className="relative flex items-center">
                  <div className="absolute left-2.5 pointer-events-none flex items-center">
                    <SubscriptionIcon name={subName} size="sm" />
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Netflix, Spotify, ChatGPT Plus, iCloud"
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    className="w-full min-h-[42px] bg-surface-container-low border border-outline/30 rounded-xl pl-10 pr-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Cost (IDR) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant pointer-events-none">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      placeholder="e.g. 54.000"
                      value={subCost}
                      onChange={(e) => setSubCost(formatRupiahInput(e.target.value))}
                      className="w-full min-h-[42px] bg-surface-container-low border border-outline/30 rounded-xl pl-9 pr-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container tabular-nums font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Billing Cycle
                  </label>
                  <div className="relative">
                    <select
                      value={subCycle}
                      onChange={(e) => setSubCycle(e.target.value as 'monthly' | 'yearly')}
                      className="w-full min-h-[42px] appearance-none bg-surface-container-low hover:bg-surface-container-lowest border border-outline/30 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-3.5 py-2 pr-8 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Next Debit Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={subDate}
                    onChange={(e) => setSubDate(e.target.value)}
                    className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Charged Account
                  </label>
                  <div className="relative">
                    <select
                      value={subWalletId}
                      onChange={(e) => setSubWalletId(e.target.value)}
                      className="w-full appearance-none bg-surface-container-low hover:bg-surface-container-lowest border border-outline/30 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-3.5 py-2 pr-8 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-outline/20">
                <button
                  type="button"
                  onClick={() => setIsAddSubOpen(false)}
                  className="px-4 py-2 rounded-full border border-outline/40 text-xs font-medium text-on-surface-variant hover:bg-surface-container-high transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-xs font-semibold transition active:scale-95"
                >
                  Add Subscription
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      {/* Modal All Transactions History */}
      {isAllTxOpen && mounted && createPortal(
        <div
          onClick={() => setIsAllTxOpen(false)}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="apple-glass rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4"
          >
            {/* Mobile drag handle */}
            <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full mx-auto sm:hidden -mt-1 mb-1" />

            <div className="flex items-center justify-between pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <div>
                <h3 className="font-semibold text-base text-on-surface tracking-tight">Transaction History</h3>
                <p className="text-xs text-on-surface-variant">
                  Showing {filteredAllTransactions.length} of {transactions.length} transactions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAllTxOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface-variant hover:text-on-surface transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search category, note, or amount..."
                  value={allTxSearch}
                  onChange={(e) => setAllTxSearch(e.target.value)}
                  className="w-full bg-surface-container-low border border-outline rounded-xl pl-9 pr-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'expense', 'income', 'transfer'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setAllTxFilterType(t)}
                      className={`text-xs font-semibold px-3 py-1 rounded-full capitalize transition ${
                        allTxFilterType === t
                          ? 'bg-primary-container text-on-primary border border-primary-container'
                          : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {t === 'all' ? 'All' : t}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-auto">
                  <select
                    value={allTxFilterWallet}
                    onChange={(e) => setAllTxFilterWallet(e.target.value)}
                    className="w-full sm:w-auto appearance-none bg-surface-container-low border border-outline rounded-lg px-2.5 py-1.5 sm:py-1 pr-6 text-base sm:text-xs font-medium text-on-surface outline-none focus:border-primary-container"
                  >
                    <option value="all">All Wallets</option>
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-on-surface-variant pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            {/* Transactions List */}
            <div className="divide-y divide-outline overflow-y-auto flex-1 max-h-[50vh] pr-1">
              {filteredAllTransactions.length === 0 ? (
                <div className="py-12 text-center text-xs text-on-surface-variant">
                  No transactions match your filter.
                </div>
              ) : (
                filteredAllTransactions.map((tx) => (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          tx.type === 'income'
                            ? 'apple-surface-inset text-success'
                            : tx.type === 'expense'
                            ? 'apple-surface-inset text-danger'
                            : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        {tx.type === 'income' ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : tx.type === 'expense' ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowRightLeft className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="font-semibold text-on-surface block truncate">{tx.category}</span>
                        <span className="text-[11px] text-on-surface-variant block truncate">
                          {tx.note || 'No note'} · {new Date(tx.transaction_date || Date.now()).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right tabular-nums">
                        <span
                          className={`font-bold block ${
                            tx.type === 'income'
                              ? 'text-success'
                              : tx.type === 'expense'
                              ? 'text-on-surface'
                              : 'text-on-surface-variant'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                          Rp {tx.amount.toLocaleString('id-ID')}
                        </span>
                        <span className="text-[10px] text-on-surface-variant font-medium uppercase truncate max-w-[120px] block ml-auto">
                          {wallets.find((w) => w.id === tx.wallet_id)?.name || tx.wallet_id.replace('w-', '')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const signedAmount = `${tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}Rp ${tx.amount.toLocaleString('id-ID')}`;
                          if (
                            window.confirm(
                              `Cancel and delete transaction "${tx.category}" (${signedAmount})? Linked wallet balance will be restored.`
                            )
                          ) {
                            deleteTransaction(tx.id);
                          }
                        }}
                        aria-label={`Delete transaction ${tx.category}`}
                        title="Delete transaction"
                        className="min-w-[32px] min-h-[32px] rounded-full text-on-surface-variant hover:text-danger hover:bg-danger-container flex items-center justify-center transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Monthly Payday Budgeting Setup */}
      <PaydayBudgetModal
        isOpen={isBudgetModalOpen}
        startFreshCycle={isBudgetFreshCycle}
        onClose={() => setIsBudgetModalOpen(false)}
      />
    </section>
  );
}
