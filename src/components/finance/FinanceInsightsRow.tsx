'use client';

import React, { useMemo, useState } from 'react';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { computePayCycleCategoryBreakdown } from '@/lib/finance-analytics';
import {
  getDailyExpenseWallets,
  getDefaultDailyWallet,
  getWalletByRole,
  pickLatestResetAt,
} from '@/lib/four-pocket';
import { formatMaskedCurrency } from '@/lib/privacy-utils';
import { formatBillingDate, formatRupiahInput, parseRupiahInput } from '@/lib/utils';
import {
  BarChart3,
  Check,
  Lock,
  PiggyBank,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';

const GOAL_COLORS = ['#C6764C', '#68A880', '#5E88B0', '#868ABA'];

export function FinanceInsightsRow() {
  const {
    transactions,
    wallets,
    activeWalletId,
    savingsGoals,
    budgetPlan,
    expensesResetAt,
    isPrivacyMode,
    addSavingsGoal,
    contributeSavingsGoal,
    deleteSavingsGoal,
  } = useFinanceStore();

  const effectiveExpensesResetAt = pickLatestResetAt(
    expensesResetAt,
    budgetPlan?.pocketConfig?.expensesResetAt ?? null
  );

  const breakdown = useMemo(
    () =>
      computePayCycleCategoryBreakdown(
        transactions,
        undefined,
        budgetPlan,
        effectiveExpensesResetAt
      ),
    [transactions, budgetPlan, effectiveExpensesResetAt]
  );
  const topCategories = breakdown.categories.slice(0, 5);
  const bcaVault = getWalletByRole(wallets, 'locked_savings');
  const sourceWalletsForTransfer = getDailyExpenseWallets(wallets);
  const defaultSourceWallet = getDefaultDailyWallet(wallets, activeWalletId);

  const [isAddingGoal, setIsAddingGoal] = useState(false);
  const [title, setTitle] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [initialInput, setInitialInput] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [goalColor, setGoalColor] = useState(GOAL_COLORS[0]);

  const [contributingId, setContributingId] = useState<string | null>(null);
  const [contribInput, setContribInput] = useState('');
  const [deductFromWallet, setDeductFromWallet] = useState(true);
  const [selectedWalletId, setSelectedWalletId] = useState(
    activeWalletId || wallets[0]?.id || ''
  );

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmount = parseRupiahInput(targetInput);
    const currentAmount = parseRupiahInput(initialInput);
    if (!title.trim() || targetAmount <= 0) return;

    const ok = addSavingsGoal({
      title: title.trim(),
      target_amount: targetAmount,
      current_amount: currentAmount,
      target_date: targetDate || null,
      wallet_id: selectedWalletId || null,
      color: goalColor,
    });
    if (!ok) return;

    setTitle('');
    setTargetInput('');
    setInitialInput('');
    setTargetDate('');
    setGoalColor(GOAL_COLORS[0]);
    setIsAddingGoal(false);
  };

  const handleContribute = (e: React.FormEvent, goalId: string) => {
    e.preventDefault();
    const amount = parseRupiahInput(contribInput);
    if (amount <= 0) return;

    const ok = contributeSavingsGoal(goalId, amount, {
      deductWalletId: deductFromWallet ? selectedWalletId || wallets[0]?.id : null,
    });
    if (!ok) return;

    setContribInput('');
    setContributingId(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Category Spending Breakdown (5 cols) */}
      <div className="lg:col-span-5 apple-glass rounded-2xl sm:rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full apple-surface-inset flex items-center justify-center text-primary-container shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-on-surface tracking-tight truncate">
                Category Breakdown
              </h3>
              <p className="text-xs text-on-surface-variant truncate">
                Siklus {breakdown.monthKey} vs {breakdown.prevMonthKey}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="text-sm font-bold tabular-nums text-on-surface block">
              {formatMaskedCurrency(breakdown.totalExpense, isPrivacyMode)}
            </span>
            {breakdown.totalDeltaPct !== null && (
              <span
                className={`inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums ${
                  breakdown.totalDeltaPct <= 0 ? 'text-success' : 'text-danger'
                }`}
              >
                {breakdown.totalDeltaPct <= 0 ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <TrendingUp className="w-3 h-3" />
                )}
                {breakdown.totalDeltaPct > 0 ? '+' : ''}
                {breakdown.totalDeltaPct}% MoM
              </span>
            )}
          </div>
        </div>

        {topCategories.length === 0 ? (
          <div className="p-6 text-center rounded-2xl apple-surface-inset">
            <p className="text-xs text-on-surface-variant">
              Belum ada pengeluaran tercatat bulan ini.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {topCategories.map((cat) => (
              <div key={cat.category} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-on-surface truncate">
                      {cat.category}
                    </span>
                    <span className="text-[10px] text-on-surface-variant shrink-0">
                      ({cat.txCount}x)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    {cat.deltaPct !== null && (
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                          cat.deltaPct <= 0
                            ? 'apple-surface-inset text-success'
                            : 'apple-surface-inset text-danger'
                        }`}
                      >
                        {cat.deltaPct > 0 ? '+' : ''}
                        {cat.deltaPct}%
                      </span>
                    )}
                    <span className="font-bold text-on-surface">
                      {formatMaskedCurrency(cat.amount, isPrivacyMode)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary-container transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(4, cat.sharePct))}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-on-surface-variant w-10 text-right tabular-nums">
                    {cat.sharePct}%
                  </span>
                </div>
              </div>
            ))}

            {breakdown.categories.length > 5 && (
              <p className="text-[11px] text-on-surface-variant pt-1">
                +{breakdown.categories.length - 5} kategori lainnya bulan ini
              </p>
            )}
          </div>
        )}
      </div>

      {/* Right: Savings Goals Tracker (7 cols) */}
      <div className="lg:col-span-7 apple-glass rounded-2xl sm:rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full apple-surface-inset flex items-center justify-center text-primary-container shrink-0">
              <PiggyBank className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-on-surface tracking-tight">
                {bcaVault ? 'Brankas BCA & Savings Goals' : 'Savings Goals'}
              </h3>
              <p className="text-xs text-on-surface-variant truncate">
                {bcaVault
                  ? `Saldo Brankas BCA: ${formatMaskedCurrency(bcaVault.balance, isPrivacyMode)}`
                  : 'Target tabungan & progress alokasi'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsAddingGoal((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold shadow-sm transition active:scale-95 self-start sm:self-auto shrink-0"
          >
            {isAddingGoal ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{isAddingGoal ? 'Tutup' : 'Target Baru'}</span>
          </button>
        </div>

        {isAddingGoal && (
          <form
            onSubmit={handleCreateGoal}
            className="p-3.5 sm:p-4 rounded-2xl apple-surface-inset space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-on-surface-variant block mb-1">
                  Nama Target
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="cth. Dana Darurat / Laptop Baru"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-on-surface-variant block mb-1">
                  Target Nominal (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={targetInput}
                  onChange={(e) => setTargetInput(formatRupiahInput(e.target.value))}
                  placeholder="10.000.000"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline text-base sm:text-xs text-on-surface tabular-nums focus:outline-none focus:border-primary-container"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-on-surface-variant block mb-1">
                  Terkumpul Awal (Opsional)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={initialInput}
                  onChange={(e) => setInitialInput(formatRupiahInput(e.target.value))}
                  placeholder="0"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline text-base sm:text-xs text-on-surface tabular-nums focus:outline-none focus:border-primary-container"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-on-surface-variant block mb-1">
                  Target Tanggal (Opsional)
                </label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-on-surface-variant font-medium">Aksen:</span>
                {GOAL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setGoalColor(c)}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      goalColor === c
                        ? 'ring-2 ring-offset-2 ring-primary-container scale-110'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Pilih warna ${c}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-full bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-xs font-semibold transition active:scale-95"
              >
                Simpan Target
              </button>
            </div>
          </form>
        )}

        {(!savingsGoals || savingsGoals.length === 0) ? (
          <div className="p-6 text-center rounded-2xl apple-surface-inset space-y-2">
            <p className="text-xs text-on-surface-variant">
              Belum ada target tabungan. Buat goal pertama seperti Dana Darurat atau Upgrade Gear.
            </p>
            {!isAddingGoal && (
              <button
                type="button"
                onClick={() => setIsAddingGoal(true)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.12] text-xs font-semibold text-on-surface transition"
              >
                <Plus className="w-3.5 h-3.5 text-primary-container" />
                <span>Buat Target Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savingsGoals.map((goal) => {
              const target = Math.max(1, goal.target_amount);
              const pct = Math.min(100, Math.round((goal.current_amount / target) * 100));
              const isCompleted = goal.current_amount >= goal.target_amount;
              const isContributing = contributingId === goal.id;
              const accent = goal.color || '#C6764C';

              return (
                <div
                  key={goal.id}
                  className="p-3.5 rounded-2xl apple-surface-inset space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-xs font-bold text-on-surface truncate">
                            {goal.title}
                          </h4>
                          {goal.goal_kind === 'locked_target' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full apple-surface-inset text-on-surface">
                              <Lock className="w-2.5 h-2.5" />
                              Wajib Rp1,5jt/bln
                            </span>
                          )}
                          {goal.goal_kind === 'emergency_fund' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full apple-surface-inset text-success">
                              Auto-Sisa + Sweep
                            </span>
                          )}
                        </div>
                        {goal.target_date && (
                          <span className="text-[10px] text-on-surface-variant block">
                            Target: {formatBillingDate(goal.target_date)}
                          </span>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 tabular-nums ${
                          isCompleted
                            ? 'apple-surface-inset text-success'
                            : 'apple-surface-inset text-on-surface'
                        }`}
                      >
                        {isCompleted && <Check className="w-2.5 h-2.5" />}
                        {pct}%
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(2, pct)}%`,
                          backgroundColor: isCompleted ? '#10B981' : accent,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="font-bold text-on-surface">
                        {formatMaskedCurrency(goal.current_amount, isPrivacyMode)}
                      </span>
                      <span className="text-on-surface-variant">
                        / {formatMaskedCurrency(goal.target_amount, isPrivacyMode)}
                      </span>
                    </div>
                  </div>

                  {isContributing ? (
                    <form
                      onSubmit={(e) => handleContribute(e, goal.id)}
                      className="pt-2 border-t border-outline space-y-2"
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        autoFocus
                        value={contribInput}
                        onChange={(e) => setContribInput(formatRupiahInput(e.target.value))}
                        placeholder="Nominal nabung (Rp)"
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-base sm:text-xs text-on-surface tabular-nums focus:outline-none focus:border-primary-container"
                      />
                      {wallets.length > 0 && (
                        <div className="flex flex-col gap-1.5 text-[11px]">
                          <label className="inline-flex items-center gap-1.5 text-on-surface-variant cursor-pointer">
                            <input
                              type="checkbox"
                              checked={deductFromWallet}
                              onChange={(e) => setDeductFromWallet(e.target.checked)}
                              className="rounded accent-primary-container"
                            />
                            <span>
                              {goal.wallet_id && bcaVault && goal.wallet_id === bcaVault.id
                                ? 'Transfer dari wallet ke BCA'
                                : 'Potong dari wallet'}
                            </span>
                          </label>
                          {deductFromWallet && (
                            <select
                              value={
                                selectedWalletId ||
                                defaultSourceWallet?.id ||
                                sourceWalletsForTransfer[0]?.id ||
                                ''
                              }
                              onChange={(e) => setSelectedWalletId(e.target.value)}
                              className="w-full min-h-[36px] px-2 py-1 rounded-xl bg-surface-container-lowest border border-outline text-xs text-on-surface focus:outline-none focus:border-primary-container"
                            >
                              {(goal.wallet_id && bcaVault && goal.wallet_id === bcaVault.id
                                ? sourceWalletsForTransfer
                                : wallets
                              ).map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          className="flex-1 min-h-[36px] rounded-full bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-xs font-semibold transition"
                        >
                          Nabung
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setContributingId(null);
                            setContribInput('');
                          }}
                          className="min-h-[36px] px-3 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface-variant hover:text-on-surface transition"
                        >
                          Batal
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-outline/60">
                      <button
                        type="button"
                        onClick={() => {
                          setContributingId(goal.id);
                          const isBcaLinked = Boolean(
                            goal.wallet_id && bcaVault && goal.wallet_id === bcaVault.id
                          );
                          setSelectedWalletId(
                            isBcaLinked
                              ? defaultSourceWallet?.id || sourceWalletsForTransfer[0]?.id || ''
                              : goal.wallet_id || activeWalletId || wallets[0]?.id || ''
                          );
                        }}
                        className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 rounded-full bg-surface-container-high hover:bg-black/[0.06] dark:hover:bg-white/[0.08] border border-transparent text-xs font-semibold text-on-surface transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Nabung</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSavingsGoal(goal.id)}
                        className="min-w-[36px] min-h-[36px] rounded-full text-on-surface-variant hover:text-danger hover:bg-danger-container flex items-center justify-center transition"
                        aria-label={`Hapus target ${goal.title}`}
                        title="Hapus target"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
