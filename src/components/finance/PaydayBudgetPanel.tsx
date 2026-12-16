'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Lock,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { useFinanceStore } from '@/stores/useFinanceStore';
import {
  computeBudgetProgress,
  getReversibleCycleTransactionIds,
} from '@/lib/budget-utils';
import {
  formatPayCycleLabel,
  getWalletByRole,
  hasCompleteFourPockets,
  isPaydayStartDay,
} from '@/lib/four-pocket';
import { useSyncStore } from '@/lib/supabase-sync';
import { PaydayMark } from '@/components/icons/ChemicIcons';
import { DailyPacingCard } from './DailyPacingCard';
import { EventBudgetsCard } from './EventBudgetsCard';
import { SavingsRoadmapCard } from './SavingsRoadmapCard';

interface PaydayBudgetPanelProps {
  onOpenSetup: (freshCycle?: boolean) => void;
}

export function PaydayBudgetPanel({ onOpenSetup }: PaydayBudgetPanelProps) {
  const {
    wallets,
    activeWalletId,
    transactions,
    budgetPlan,
    isPrivacyMode,
    toggleFixedItemPaid,
    payRecurringBill,
    setupFourPocketSystem,
    resetBudgetPlan,
  } = useFinanceStore();
  const budgetCloudStatus = useSyncStore((s) => s.budgetCloudStatus);
  const fourPocketsReady = hasCompleteFourPockets(wallets);
  const shopeeWallet = getWalletByRole(wallets, 'fixed_bills');
  const paydayDay16 = isPaydayStartDay();

  const [payingItemId, setPayingItemId] = useState<string | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [selectedWalletId, setSelectedWalletId] = useState<string>(
    activeWalletId || wallets[0]?.id || 'w-bca'
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isResetModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsResetModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isResetModalOpen]);

  const progress = useMemo(() => {
    if (!budgetPlan) return null;
    return computeBudgetProgress(budgetPlan, transactions);
  }, [budgetPlan, transactions]);

  const reversibleTransactions = useMemo(() => {
    if (!budgetPlan) return [];
    const idSet = new Set(getReversibleCycleTransactionIds(budgetPlan, transactions));
    return transactions
      .filter((tx) => idSet.has(tx.id))
      .sort(
        (a, b) =>
          new Date(b.transaction_date || b.created_at || 0).getTime() -
          new Date(a.transaction_date || a.created_at || 0).getTime()
      );
  }, [budgetPlan, transactions]);

  const migrationNotice =
    budgetCloudStatus === 'migration_needed' ? (
      <div className="px-3.5 py-2.5 rounded-2xl bg-warning-container border border-warning/30 flex items-start gap-2.5 text-xs text-warning">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Table <code className="font-mono font-semibold">budget_plans</code> is missing in Supabase. Run migration{' '}
          <code className="font-mono font-semibold">supabase/migrations/20261111_budget_plans.sql</code> via Supabase SQL Editor to sync budget plans &amp; resets to cloud.
        </p>
      </div>
    ) : null;

  const formatRp = (val: number) => {
    if (isPrivacyMode) return 'Rp •••••••';
    const prefix = val < 0 ? '-Rp ' : 'Rp ';
    return `${prefix}${Math.abs(val).toLocaleString('id-ID')}`;
  };

  const formatShortDate = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
    });
  };

  if (!budgetPlan || !progress) {
    return (
      <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <PaydayMark className="w-6 h-6 text-on-surface mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-on-surface tracking-tight">
                4-Pocket Payday Budgeting (Siklus 16–15)
              </h2>
              <p className="text-xs text-on-surface-variant mt-1 max-w-xl leading-relaxed">
                Mulai siklus gajian tgl 16–15 untuk mendistribusikan dana ke BCA (MacBook &amp; Dana Darurat), ShopeePay, BNI Events, dan GoPay harian secara otomatis.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!fourPocketsReady && (
              <button
                type="button"
                onClick={() => setupFourPocketSystem()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-on-surface text-xs font-semibold transition active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5 text-primary-container" />
                <span>Setup 4-Pocket</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenSetup(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-xs font-semibold shadow-sm transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Mulai Siklus Gajian Baru</span>
            </button>
          </div>
        </div>

        <SavingsRoadmapCard />

        {migrationNotice}
      </div>
    );
  }

  const { timeline, allocation } = progress;
  const pocketConfig = budgetPlan.pocketConfig;

  // Build proportional segments across 100% of salary for the single allocation track
  const salaryTotal = Math.max(1, allocation.salaryAmount);
  const fixedSharePct =
    allocation.fixedTotal > 0 ? Math.min(100, (allocation.fixedTotal / salaryTotal) * 100) : 0;

  return (
    <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-6">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/[0.06] dark:border-white/[0.07]">
        <div className="flex items-start gap-3">
          <PaydayMark className="w-6 h-6 text-on-surface mt-0.5 shrink-0" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-on-surface tracking-tight">
                Payday Ledger
              </h2>
              {pocketConfig?.phaseLabel && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary-container/15 text-primary-container border border-primary-container/30">
                  {pocketConfig.phaseLabel}
                </span>
              )}
              <span className="text-xs text-on-surface-variant font-mono font-medium tabular-nums">
                {formatPayCycleLabel(budgetPlan.cycleStartDate, budgetPlan.cycleEndDate)}
              </span>
              <span
                className={`text-[11px] font-mono font-semibold tabular-nums px-2 py-0.5 rounded-full ${
                  timeline.isExpired
                    ? 'bg-warning-container text-warning border border-warning/30'
                    : 'apple-surface-inset text-on-surface-variant'
                }`}
              >
                {timeline.isExpired
                  ? 'Cycle ended'
                  : `Day ${timeline.daysElapsed}/${timeline.totalDays} (${timeline.daysRemaining}d left)`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onOpenSetup(true)}
            className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-4 py-2 sm:py-1.5 rounded-full text-xs font-semibold transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${
              paydayDay16
                ? 'bg-primary-container/20 hover:bg-primary-container/30 text-primary-container border border-primary-container/40'
                : 'bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Mulai Siklus Gajian Baru</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSetup(false)}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-on-surface text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => setIsResetModalOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 rounded-full apple-surface-inset hover:bg-danger-container hover:border-danger/30 text-on-surface-variant hover:text-danger text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            aria-label="Reset Budget Plan"
            title="Reset Budget Plan"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {migrationNotice}

      {/* Cycle Expired Prompt */}
      {timeline.isExpired && (
        <div className="p-3.5 rounded-2xl bg-warning-container border border-warning/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-warning">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Payday cycle ended on <strong>{formatShortDate(budgetPlan.cycleEndDate)}</strong>. Start a new cycle to reset daily allowances.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenSetup(true)}
            className="min-h-[40px] px-4 py-1.5 rounded-full bg-warning/15 hover:bg-warning/25 text-warning border border-warning/35 text-xs font-semibold shrink-0 self-start sm:self-auto transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
          >
            Start New Cycle
          </button>
        </div>
      )}

      {/* Single Focal Point OR 4-Pocket Cockpit */}
      {pocketConfig ? (
        <div className="space-y-6">
          {/* 1. Daily Safe-to-Spend, Weekly Pacing & End-of-Cycle Sweep */}
          <DailyPacingCard />

          {/* 2. 4-Pocket Salary Allocation Track */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-on-surface">
                Distribusi Gaji Siklus ({formatRp(allocation.salaryAmount)})
              </span>
              <span className="text-[11px] text-on-surface-variant tabular-nums">
                Admin BI-FAST: {formatRp(pocketConfig.transferAdminFee)} (dari GoPay)
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-surface-container overflow-hidden flex gap-0.5 p-0.5 border border-outline">
              {[
                { label: 'BCA Tabungan', amount: pocketConfig.bcaAllocation, color: '#3D6B99' },
                { label: 'ShopeePay Bills', amount: pocketConfig.shopeepayAllocation, color: '#B86B46' },
                { label: 'BNI Events', amount: pocketConfig.bniAllocation, color: '#6E659E' },
                { label: 'GoPay Harian', amount: pocketConfig.gopayAllocation, color: '#478266' },
              ].map((seg, idx, arr) => {
                const share = (seg.amount / salaryTotal) * 100;
                if (share <= 0) return null;
                return (
                  <div
                    key={seg.label}
                    className={`h-full transition-all duration-300 ${idx === 0 ? 'rounded-l-full' : ''} ${
                      idx === arr.length - 1 ? 'rounded-r-full' : ''
                    }`}
                    style={{ width: `${share}%`, backgroundColor: seg.color }}
                    title={`${seg.label}: ${formatRp(seg.amount)} (${Math.round(share)}%)`}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-on-surface-variant tabular-nums">
              {[
                { label: 'BCA Tabungan', amount: pocketConfig.bcaAllocation, color: '#3D6B99' },
                { label: 'ShopeePay Bills', amount: pocketConfig.shopeepayAllocation, color: '#B86B46' },
                { label: 'BNI Events', amount: pocketConfig.bniAllocation, color: '#6E659E' },
                { label: 'GoPay Harian', amount: pocketConfig.gopayAllocation, color: '#478266' },
              ].map((seg) => (
                <span key={seg.label} className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-sm inline-block" style={{ backgroundColor: seg.color }} />
                  <span>{seg.label}</span>
                  <span className="font-semibold text-on-surface">{formatRp(seg.amount)}</span>
                </span>
              ))}
            </div>
          </div>

          {/* 3. Split Ledger: ShopeePay Recurring Bills (Left) + BNI Event Budgets & Rebalancing (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-outline">
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-center justify-between pb-1">
                <div>
                  <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">
                    ShopeePay Recurring Bills
                  </h3>
                  {shopeeWallet && (
                    <span className="text-[11px] text-on-surface-variant tabular-nums">
                      Saldo ShopeePay: <strong className="text-on-surface">{formatRp(shopeeWallet.balance)}</strong>
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-on-surface-variant font-medium tabular-nums">
                  {progress.fixedPaidCount}/{budgetPlan.fixedItems.length} lunas
                </span>
              </div>

              {budgetPlan.fixedItems.length === 0 ? (
                <p className="text-xs text-on-surface-variant py-4 border-t border-outline">
                  Belum ada tagihan rutin pada siklus ini.
                </p>
              ) : (
                <div className="divide-y divide-outline border-t border-outline">
                  {budgetPlan.fixedItems.map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between gap-2 min-h-[44px]">
                      <button
                        type="button"
                        onClick={() => toggleFixedItemPaid(item.id)}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded-lg"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                            item.isPaid
                              ? 'bg-success/20 border-success/45 text-success'
                              : 'border-on-surface-variant/40 bg-surface-container-low'
                          }`}
                        >
                          {item.isPaid && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <span
                          className={`text-xs font-semibold truncate ${
                            item.isPaid ? 'line-through text-on-surface-variant' : 'text-on-surface'
                          }`}
                        >
                          {item.name}
                        </span>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold text-on-surface tabular-nums">
                          {formatRp(item.amount)}
                        </span>
                        {!item.isPaid ? (
                          <button
                            type="button"
                            onClick={() => payRecurringBill(item.id)}
                            className="min-h-[30px] px-2.5 py-1 rounded-full bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-[11px] font-semibold transition active:scale-95"
                            title="Bayar dan potong saldo ShopeePay otomatis"
                          >
                            Bayar / Lunas
                          </button>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-success-container text-success">
                            Lunas
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <EventBudgetsCard />
            </div>
          </div>

          {/* 4. 6-Month Savings Simulation Roadmap */}
          <SavingsRoadmapCard />
        </div>
      ) : (
      <>
      {/* Single Focal Point: Daily Allowance Hero + Segmented Salary Track */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          {/* Focal Number */}
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant block">
              Safe to Spend Today
            </span>
            <div className="flex flex-wrap items-baseline gap-2.5 mt-1">
              <span
                className={`text-2xl sm:text-4xl font-bold tracking-tight tabular-nums ${
                  progress.remainingToday < 0 ? 'text-danger' : 'text-on-surface'
                }`}
              >
                {formatRp(progress.remainingToday)}
              </span>
              <span className="text-xs text-on-surface-variant tabular-nums">
                of {formatRp(progress.dailyAllowanceToday)} / day limit
              </span>
            </div>
          </div>

          {/* Inline Scannable Summary Strip */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-6 gap-y-2.5 text-xs border-t lg:border-t-0 pt-3 lg:pt-0 border-outline">
            <div>
              <span className="text-on-surface-variant block text-[11px]">Cycle Salary</span>
              <span className="font-bold text-on-surface tabular-nums">
                {formatRp(allocation.salaryAmount)}
              </span>
            </div>
            <div>
              <span className="text-on-surface-variant block text-[11px]">
                Fixed Bills ({progress.fixedPaidCount}/{budgetPlan.fixedItems.length})
              </span>
              <span className="font-bold text-on-surface tabular-nums">
                {formatRp(allocation.fixedTotal)}
              </span>
            </div>
            <div>
              <span className="text-on-surface-variant block text-[11px]">Remaining Budget</span>
              <span
                className={`font-bold tabular-nums ${
                  progress.variableRemaining < 0 ? 'text-danger' : 'text-on-surface'
                }`}
              >
                {formatRp(progress.variableRemaining)}
              </span>
            </div>
          </div>
        </div>

        {/* Tactile Segmented Payday Allocation Track */}
        <div className="space-y-2 pt-1">
          <div className="w-full h-3 rounded-full bg-surface-container overflow-hidden flex gap-0.5 p-0.5 border border-outline">
            {fixedSharePct > 0 && (
              <div
                className="h-full rounded-l-full bg-inverse-surface transition-all duration-300"
                style={{ width: `${fixedSharePct}%` }}
                title={`Fixed Bills: ${Math.round(fixedSharePct)}%`}
              />
            )}
            {allocation.buckets.map((b, idx) => {
              const sharePct = (b.allocatedAmount / salaryTotal) * 100;
              if (sharePct <= 0) return null;
              const isFirst = fixedSharePct === 0 && idx === 0;
              const isLast = idx === allocation.buckets.length - 1;
              return (
                <div
                  key={b.rule.id}
                  className={`h-full transition-all duration-300 ${isFirst ? 'rounded-l-full' : ''} ${
                    isLast ? 'rounded-r-full' : ''
                  }`}
                  style={{ width: `${sharePct}%`, backgroundColor: b.rule.color }}
                  title={`${b.rule.name}: ${Math.round(sharePct)}%`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-on-surface-variant">
            {allocation.fixedTotal > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-inverse-surface inline-block" />
                <span>Fixed Bills</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {Math.round(fixedSharePct)}%
                </span>
              </span>
            )}
            {allocation.buckets.map((b) => (
              <span key={b.rule.id} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-sm inline-block"
                  style={{ backgroundColor: b.rule.color }}
                />
                <span>{b.rule.name}</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {Math.round((b.allocatedAmount / salaryTotal) * 100)}%
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Hairline Editorial Split Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-outline">
        {/* Left: Checklist Fixed Bills */}
        <div className="lg:col-span-5 space-y-2">
          <div className="flex items-center justify-between pb-1">
            <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Monthly Fixed Bills
            </h3>
            <span className="text-[11px] text-on-surface-variant font-medium tabular-nums">
              {progress.fixedPaidCount}/{budgetPlan.fixedItems.length} paid
            </span>
          </div>

          {budgetPlan.fixedItems.length === 0 ? (
            <p className="text-xs text-on-surface-variant py-4 border-t border-outline">
              No fixed bills in this cycle.
            </p>
          ) : (
            <div className="divide-y divide-outline border-t border-outline">
              {budgetPlan.fixedItems.map((item) => {
                const isPickingWallet = payingItemId === item.id;
                return (
                  <div key={item.id} className="py-1.5">
                    <div className="flex items-center justify-between gap-2 min-h-[44px]">
                      <button
                        type="button"
                        onClick={() => toggleFixedItemPaid(item.id)}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded-lg"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                            item.isPaid
                              ? 'bg-success/20 border-success/45 text-success'
                              : 'border-on-surface-variant/40 bg-surface-container-low'
                          }`}
                        >
                          {item.isPaid && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <span
                          className={`text-xs font-semibold truncate ${
                            item.isPaid ? 'line-through text-on-surface-variant' : 'text-on-surface'
                          }`}
                        >
                          {item.name}
                        </span>
                      </button>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-xs font-bold text-on-surface tabular-nums">
                          {formatRp(item.amount)}
                        </span>
                        {!item.isPaid && wallets.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPayingItemId(isPickingWallet ? null : item.id)}
                            className="min-h-[32px] px-2.5 py-1 rounded-full bg-surface-container-low hover:bg-primary-container/15 hover:text-primary-container hover:border-primary-container/35 border border-outline text-[11px] font-semibold text-on-surface transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                            title="Pay and deduct from wallet"
                          >
                            Pay
                          </button>
                        )}
                      </div>
                    </div>

                    {isPickingWallet && !item.isPaid && (
                      <div className="mb-2 p-2.5 rounded-xl bg-surface-container-low border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <Wallet className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                          <select
                            value={selectedWalletId}
                            onChange={(e) => setSelectedWalletId(e.target.value)}
                            className="flex-1 min-w-0 bg-surface-container-lowest border border-outline rounded-lg px-2.5 py-1.5 text-base sm:text-xs font-medium text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                          >
                            {wallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            toggleFixedItemPaid(item.id, selectedWalletId);
                            setPayingItemId(null);
                          }}
                          className="w-full sm:w-auto min-h-[36px] px-3 py-1 rounded-lg bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-xs font-semibold transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                        >
                          Deduct Balance
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Disposable Split Allocation */}
        <div className="lg:col-span-7 space-y-2">
          <div className="flex items-center justify-between pb-1">
            <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Budget Split Realization
            </h3>
            <span className="text-xs text-on-surface-variant font-semibold tabular-nums">
              {formatRp(allocation.disposableAmount)}
            </span>
          </div>

          <div className="divide-y divide-outline border-t border-outline">
            {progress.buckets.map((bucket) => {
              const barColor =
                bucket.status === 'exceeded'
                  ? 'bg-danger'
                  : bucket.status === 'warning'
                  ? 'bg-warning'
                  : bucket.rule.isSavings
                  ? 'bg-success'
                  : 'bg-primary-container';

              const barWidth = Math.min(100, Math.max(0, bucket.percentUsed));

              return (
                <div key={bucket.rule.id} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: bucket.rule.color }}
                      />
                      <span className="text-xs sm:text-sm font-bold text-on-surface truncate">
                        {bucket.rule.name}
                      </span>
                      <span className="text-[11px] font-semibold text-on-surface-variant tabular-nums">
                        {bucket.rule.percentage}%
                      </span>
                      {bucket.rule.isSavings && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success">
                          <Lock className="w-3 h-3" />
                          Locked
                        </span>
                      )}
                    </div>

                    <div className="text-left sm:text-right tabular-nums text-xs">
                      <span
                        className={`font-bold ${
                          bucket.remaining < 0 ? 'text-danger' : 'text-on-surface'
                        }`}
                      >
                        Left {formatRp(bucket.remaining)}
                      </span>
                      <span className="text-on-surface-variant ml-1.5">
                        / {formatRp(bucket.allocatedAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-on-surface-variant">
                    <span className="truncate">
                      {bucket.rule.categories.length > 0
                        ? bucket.rule.categories.join(' · ')
                        : 'No linked categories yet'}
                    </span>
                    <span className="tabular-nums font-medium shrink-0">
                      Spent {formatRp(bucket.spent)} ({bucket.percentUsed}%)
                    </span>
                  </div>
                </div>
              );
            })}

            {progress.unmappedSpent > 0 && (
              <div className="py-3 flex items-center justify-between gap-2 text-xs text-warning">
                <span>Uncategorized spending (auto-deducted from remaining budget)</span>
                <span className="font-bold tabular-nums shrink-0">
                  {formatRp(progress.unmappedSpent)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      </>
      )}

      {mounted &&
        isResetModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 sm:p-4"
            onClick={() => setIsResetModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-budget-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md apple-glass rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-y-auto max-h-[90dvh] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-0"
            >
              {/* Mobile drag handle */}
              <div className="pt-3 sm:hidden flex justify-center">
                <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full" />
              </div>

              <div className="p-5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-start justify-between gap-3">
                <div>
                  <h3
                    id="reset-budget-title"
                    className="text-base font-bold text-on-surface tracking-tight"
                  >
                    Reset Current Budget Cycle
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1 tabular-nums">
                    Period {formatShortDate(budgetPlan.cycleStartDate)} - {formatShortDate(budgetPlan.cycleEndDate)} ({formatRp(budgetPlan.salaryAmount)})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsResetModalOpen(false)}
                  aria-label="Close reset dialog"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3">
                {reversibleTransactions.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline space-y-2 text-xs">
                    <div className="flex items-center justify-between font-semibold text-on-surface">
                      <span>Cycle-linked transactions found</span>
                      <span className="tabular-nums">{reversibleTransactions.length} entries</span>
                    </div>
                    <ul className="space-y-1 text-[11px] text-on-surface-variant">
                      {reversibleTransactions.slice(0, 3).map((tx) => (
                        <li key={tx.id} className="flex items-center justify-between gap-2">
                          <span className="truncate">{tx.category}</span>
                          <span className="tabular-nums font-medium shrink-0 text-on-surface">
                            {tx.type === 'income' ? '+' : '-'}{formatRp(tx.amount)}
                          </span>
                        </li>
                      ))}
                      {reversibleTransactions.length > 3 && (
                        <li className="text-[11px] text-on-surface-variant">
                          +{reversibleTransactions.length - 3} more cycle transactions
                        </li>
                      )}
                    </ul>
                  </div>
                )}

                <div className="space-y-2.5 pt-1">
                  {reversibleTransactions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        resetBudgetPlan({ revertTransactions: true });
                        setIsResetModalOpen(false);
                      }}
                      className="w-full min-h-[44px] px-4 py-3 rounded-2xl bg-danger/15 hover:bg-danger/25 text-danger border border-danger/35 text-left transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                    >
                      <span className="block text-xs font-bold">
                        Reset &amp; Roll Back Cycle Transactions
                      </span>
                      <span className="block text-[11px] text-danger/80 mt-0.5 leading-snug">
                        Remove payday plan, restore linked wallet balances, and delete salary/fixed bill entries from cloud.
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      resetBudgetPlan({ revertTransactions: false });
                      setIsResetModalOpen(false);
                    }}
                    className="w-full min-h-[44px] px-4 py-3 rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline text-left transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                  >
                    <span className="block text-xs font-bold text-on-surface">
                      Reset Plan Only
                    </span>
                    <span className="block text-[11px] text-on-surface-variant mt-0.5 leading-snug">
                      Clear the Payday Budgeting panel without deleting transactions or modifying wallet balances.
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsResetModalOpen(false)}
                  className="w-full min-h-[44px] mt-1 px-4 py-2.5 rounded-full text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
