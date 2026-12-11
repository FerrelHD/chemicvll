'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { BudgetSplitRule, FixedAllocation } from '@/types/database';
import { DEFAULT_BUDGET_RULES, useFinanceStore } from '@/stores/useFinanceStore';
import { allocateNetBudget, computePaydayCycle, toLocalDateKey } from '@/lib/budget-utils';
import { formatRupiahInput, parseRupiahInput } from '@/lib/utils';
import { PaydayMark } from '@/components/icons/ChemicIcons';

interface PaydayBudgetModalProps {
  isOpen: boolean;
  onClose: () => void;
  startFreshCycle?: boolean;
}

const PRESET_COLORS = ['#FF6B00', '#027A48', '#5B3FD3', '#0066CC', '#C4320A', '#854D0E'];

export function PaydayBudgetModal({
  isOpen,
  onClose,
  startFreshCycle = false,
}: PaydayBudgetModalProps) {
  const { wallets, activeWalletId, subscriptions, budgetPlan, budgetRules, saveBudgetPlan } =
    useFinanceStore();

  const [mounted, setMounted] = useState(false);
  const [salaryInput, setSalaryInput] = useState('');
  const [cycleStartDate, setCycleStartDate] = useState(() => toLocalDateKey());
  const [fixedItems, setFixedItems] = useState<FixedAllocation[]>([]);
  const [rules, setRules] = useState<BudgetSplitRule[]>(DEFAULT_BUDGET_RULES);
  const [newFixedName, setNewFixedName] = useState('');
  const [newFixedAmount, setNewFixedAmount] = useState('');
  const [logToWallet, setLogToWallet] = useState(false);
  const [targetWalletId, setTargetWalletId] = useState(activeWalletId || wallets[0]?.id || 'w-bca');
  const [subNotice, setSubNotice] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const todayKey = toLocalDateKey();

    if (budgetPlan && !startFreshCycle) {
      setSalaryInput(formatRupiahInput(budgetPlan.salaryAmount));
      setCycleStartDate(budgetPlan.cycleStartDate);
      setFixedItems(budgetPlan.fixedItems.map((f) => ({ ...f })));
      setRules(budgetPlan.rules.map((r) => ({ ...r, categories: [...r.categories] })));
      setLogToWallet(false);
    } else if (budgetPlan && startFreshCycle) {
      setSalaryInput(formatRupiahInput(budgetPlan.salaryAmount));
      setCycleStartDate(todayKey);
      setFixedItems(budgetPlan.fixedItems.map((f) => ({ ...f, isPaid: false })));
      setRules(
        (budgetRules.length > 0 ? budgetRules : DEFAULT_BUDGET_RULES).map((r) => ({
          ...r,
          categories: [...r.categories],
        }))
      );
      setLogToWallet(false);
    } else {
      setSalaryInput('');
      setCycleStartDate(todayKey);
      setFixedItems([]);
      setRules(
        (budgetRules.length > 0 ? budgetRules : DEFAULT_BUDGET_RULES).map((r) => ({
          ...r,
          categories: [...r.categories],
        }))
      );
      setLogToWallet(false);
    }

    setTargetWalletId(activeWalletId || wallets[0]?.id || 'w-bca');
    setNewFixedName('');
    setNewFixedAmount('');
    setSubNotice(null);
  }, [isOpen, startFreshCycle, budgetPlan, budgetRules, activeWalletId, wallets]);

  const parsedSalary = parseRupiahInput(salaryInput);
  const cyclePreview = useMemo(() => computePaydayCycle(cycleStartDate), [cycleStartDate]);
  const allocation = useMemo(
    () => allocateNetBudget(parsedSalary, fixedItems, rules),
    [parsedSalary, fixedItems, rules]
  );

  if (!isOpen || !mounted) return null;

  const handleAddFixedItem = () => {
    const cleanName = newFixedName.trim();
    const cleanAmt = parseRupiahInput(newFixedAmount);
    if (!cleanName || cleanAmt <= 0) return;

    setFixedItems((prev) => [
      ...prev,
      {
        id: `fx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        amount: cleanAmt,
        isPaid: false,
      },
    ]);
    setNewFixedName('');
    setNewFixedAmount('');
  };

  const handleImportSubscriptions = () => {
    const activeSubs = subscriptions.filter((s) => s.is_active);
    if (activeSubs.length === 0) {
      setSubNotice('No active subscriptions found in Vault.');
      return;
    }

    let addedCount = 0;
    const nextItems = [...fixedItems];

    for (const sub of activeSubs) {
      const exists = nextItems.some(
        (f) => f.sourceSubId === sub.id || f.name.trim().toLowerCase() === sub.name.trim().toLowerCase()
      );
      if (exists) continue;

      const monthlyCost =
        sub.billing_cycle === 'yearly' ? Math.round(sub.cost / 12) : Math.round(sub.cost);

      nextItems.push({
        id: `fx-sub-${sub.id}-${Date.now()}`,
        name: sub.billing_cycle === 'yearly' ? `${sub.name} (Est/mo)` : sub.name,
        amount: monthlyCost,
        isPaid: false,
        sourceSubId: sub.id,
      });
      addedCount += 1;
    }

    setFixedItems(nextItems);
    setSubNotice(
      addedCount > 0
        ? `Imported ${addedCount} active ${addedCount === 1 ? 'subscription' : 'subscriptions'} into Fixed Bills.`
        : 'All active subscriptions are already listed.'
    );
  };

  const handleUpdateFixedAmount = (id: string, val: string) => {
    const amt = parseRupiahInput(val);
    setFixedItems((prev) => prev.map((f) => (f.id === id ? { ...f, amount: amt } : f)));
  };

  const handleRemoveFixed = (id: string) => {
    setFixedItems((prev) => prev.filter((f) => f.id !== id));
  };

  const handleUpdateRule = (id: string, patch: Partial<BudgetSplitRule>) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleAddRule = () => {
    const color = PRESET_COLORS[rules.length % PRESET_COLORS.length];
    setRules((prev) => [
      ...prev,
      {
        id: `rule-${Date.now()}`,
        name: 'New Bucket',
        percentage: 0,
        categories: [],
        color,
        isSavings: false,
      },
    ]);
  };

  const handleRemoveRule = (id: string) => {
    if (rules.length <= 1) return;
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAutoBalance100 = () => {
    if (rules.length === 0) return;
    const otherSum = rules.slice(0, -1).reduce((s, r) => s + Math.max(0, Number(r.percentage) || 0), 0);
    if (otherSum <= 100) {
      const remainderPct = Number((100 - otherSum).toFixed(2));
      setRules((prev) =>
        prev.map((r, idx) => (idx === prev.length - 1 ? { ...r, percentage: remainderPct } : r))
      );
      return;
    }
    const total = rules.reduce((s, r) => s + Math.max(0, Number(r.percentage) || 0), 0);
    if (total <= 0) {
      setRules(DEFAULT_BUDGET_RULES.map((r) => ({ ...r, categories: [...r.categories] })));
      return;
    }
    let running = 0;
    const scaled = rules.map((r, idx) => {
      if (idx === rules.length - 1) {
        return { ...r, percentage: Number((100 - running).toFixed(2)) };
      }
      const pct = Math.round(((Number(r.percentage) || 0) / total) * 100);
      running += pct;
      return { ...r, percentage: pct };
    });
    setRules(scaled);
  };

  const canSubmit =
    parsedSalary > 0 && !allocation.isOverAllocated && allocation.isValidRules;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    saveBudgetPlan({
      salaryAmount: parsedSalary,
      cycleStartDate: cyclePreview.cycleStartDate,
      fixedItems,
      rules,
      logIncomeToWalletId: logToWallet ? targetWalletId : null,
    });
    onClose();
  };

  const formatCycleDateLabel = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-md"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="payday-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="apple-glass rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-0"
      >
        {/* Mobile drag handle */}
        <div className="pt-3 sm:hidden flex justify-center">
          <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between p-5 sm:p-6 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] shrink-0">
          <div className="flex items-center gap-3">
            <PaydayMark className="w-6 h-6 text-on-surface shrink-0" />
            <div>
              <h3 id="payday-modal-title" className="font-bold text-base text-on-surface">
                {startFreshCycle ? 'Start New Payday Cycle' : 'Configure Payday Budgeting'}
              </h3>
              <p className="text-xs text-on-surface-variant">
                Enter your cycle salary and fixed bills, then split the remainder into budget buckets.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form
          id="payday-budget-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6"
        >
          {/* Section 1: Salary & Cycle */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">
              1. Cycle Salary &amp; Dates
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Net Salary Amount (Rp) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="e.g. 8.000.000"
                    value={salaryInput}
                    onChange={(e) => setSalaryInput(formatRupiahInput(e.target.value))}
                    className="w-full min-h-[44px] bg-surface-container-low border border-outline rounded-xl pl-9 pr-3 py-2 text-base sm:text-sm tabular-nums font-bold text-on-surface focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Payday Date (Cycle Start)
                </label>
                <input
                  type="date"
                  required
                  value={cycleStartDate}
                  onChange={(e) => setCycleStartDate(e.target.value)}
                  className="w-full min-h-[44px] bg-surface-container-low border border-outline rounded-xl px-3 py-2 text-base sm:text-xs tabular-nums font-semibold text-on-surface focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed"
                />
                <span className="text-[11px] text-on-surface-variant mt-1 block tabular-nums">
                  Period: {formatCycleDateLabel(cyclePreview.cycleStartDate)} to{' '}
                  {formatCycleDateLabel(cyclePreview.cycleEndDate)}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-surface-container-low border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <label className="flex items-center gap-2.5 text-xs font-medium text-on-surface cursor-pointer select-none min-h-[32px]">
                <input
                  type="checkbox"
                  checked={logToWallet}
                  onChange={(e) => setLogToWallet(e.target.checked)}
                  className="w-4 h-4 rounded border-outline text-primary-container focus:ring-primary-container"
                />
                <span>Also log this salary as income to wallet</span>
              </label>

              {logToWallet && wallets.length > 0 && (
                <select
                  value={targetWalletId}
                  onChange={(e) => setTargetWalletId(e.target.value)}
                  className="min-h-[38px] bg-surface-container-lowest border border-outline rounded-xl px-3 py-1.5 text-base sm:text-xs font-semibold text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Section 2: Monthly Fixed Bills */}
          <div className="space-y-3 pt-4 border-t border-outline">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">
                  2. Fixed Bills (Must-Pay)
                </h4>
                <p className="text-[11px] text-on-surface-variant">
                  Deducted upfront before splitting remaining disposable funds.
                </p>
              </div>
              <button
                type="button"
                onClick={handleImportSubscriptions}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full bg-surface-container-low hover:bg-surface-container border border-outline text-xs font-semibold text-on-surface transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
              >
                <RefreshCw className="w-3 h-3 text-primary-container" />
                <span>Import Subscriptions</span>
              </button>
            </div>

            {subNotice && (
              <p className="text-[11px] text-primary-container font-semibold">{subNotice}</p>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Fixed item name (e.g. Rent, Utilities, Parents)"
                value={newFixedName}
                onChange={(e) => setNewFixedName(e.target.value)}
                className="flex-1 min-h-[44px] bg-surface-container-low border border-outline rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed"
              />
              <div className="flex gap-2">
                <div className="relative flex-1 sm:flex-none sm:w-40 min-w-0">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-on-surface-variant pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Amount"
                    value={newFixedAmount}
                    onChange={(e) => setNewFixedAmount(formatRupiahInput(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddFixedItem();
                      }
                    }}
                    className="w-full min-h-[44px] bg-surface-container-low border border-outline rounded-xl pl-8 pr-3 py-2 text-base sm:text-xs tabular-nums font-semibold text-on-surface focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddFixedItem}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-inverse-surface dark:bg-primary-container text-inverse-on-surface dark:text-white text-xs font-semibold hover:bg-black dark:hover:bg-primary transition flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {fixedItems.length > 0 && (
              <div className="divide-y divide-outline border-y border-outline">
                {fixedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 py-2"
                  >
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        setFixedItems((prev) =>
                          prev.map((f) => (f.id === item.id ? { ...f, name: e.target.value } : f))
                        )
                      }
                      className="flex-1 min-w-[140px] min-h-[36px] bg-transparent text-base sm:text-xs font-semibold text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded px-1"
                    />
                    <div className="flex items-center gap-2 ml-auto shrink-0">
                      <span className="text-[11px] text-on-surface-variant">Rp</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={item.amount > 0 ? formatRupiahInput(item.amount) : ''}
                        onChange={(e) => handleUpdateFixedAmount(item.id, e.target.value)}
                        className="w-28 sm:w-32 min-h-[36px] bg-surface-container-low border border-outline rounded-lg px-2.5 py-1 text-base sm:text-xs tabular-nums font-semibold text-right text-on-surface focus:outline-none focus:border-primary-container"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFixed(item.id)}
                        className="w-9 h-9 rounded-lg text-on-surface-variant hover:text-danger hover:bg-surface-container-low flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div
              className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                allocation.isOverAllocated
                  ? 'bg-danger-container border-danger/30 text-danger'
                  : 'bg-success-container/60 border-success/25 text-on-surface'
              }`}
            >
              <div>
                <span className="font-medium text-on-surface-variant">Total Fixed Bills: </span>
                <span className="tabular-nums font-bold text-on-surface">
                  Rp {allocation.fixedTotal.toLocaleString('id-ID')}
                </span>
              </div>
              <div>
                {allocation.isOverAllocated ? (
                  <span className="font-bold inline-flex items-center gap-1 tabular-nums">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Deficit Rp {allocation.deficitAmount.toLocaleString('id-ID')}
                  </span>
                ) : (
                  <>
                    <span className="font-medium text-on-surface-variant">Auto-Split Remainder: </span>
                    <span className="tabular-nums font-bold text-success">
                      Rp {allocation.disposableAmount.toLocaleString('id-ID')}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Auto-Split Rules (%) */}
          <div className="space-y-3 pt-4 border-t border-outline">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">
                  3. Auto-Split Rules (%)
                </h4>
                <p className="text-[11px] text-on-surface-variant">
                  Percentages must sum to exactly 100% for precision allocation.
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold tabular-nums ${
                    allocation.isValidRules
                      ? 'bg-success-container text-success'
                      : 'bg-danger-container text-danger'
                  }`}
                >
                  {allocation.isValidRules ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                  Total {allocation.totalRulePercentage}%
                </span>

                {!allocation.isValidRules && (
                  <button
                    type="button"
                    onClick={handleAutoBalance100}
                    className="min-h-[32px] px-2.5 py-1 rounded-md bg-primary-fixed text-on-primary-fixed-variant text-[11px] font-semibold hover:opacity-90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                  >
                    Auto-Fit 100%
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setRules(DEFAULT_BUDGET_RULES.map((r) => ({ ...r, categories: [...r.categories] })))
                  }
                  className="w-9 h-9 rounded-full hover:bg-surface-container-low text-on-surface-variant hover:text-on-surface flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                  aria-label="Reset default rules"
                  title="Reset default rules"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-outline border-y border-outline">
              {allocation.buckets.map(({ rule, allocatedAmount }) => (
                <div key={rule.id} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: rule.color }}
                      />
                      <input
                        type="text"
                        value={rule.name}
                        onChange={(e) => handleUpdateRule(rule.id, { name: e.target.value })}
                        className="flex-1 min-w-0 min-h-[38px] bg-surface-container-low border border-outline rounded-lg px-2.5 py-1 text-base sm:text-xs font-semibold text-on-surface focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed"
                      />
                    </div>

                    <div className="flex items-center flex-wrap sm:flex-nowrap gap-2 ml-auto shrink-0">
                      <div className="flex items-center gap-1 min-h-[38px] bg-surface-container-low border border-outline rounded-lg px-2 py-1 focus-within:border-primary-container focus-within:ring-2 focus-within:ring-primary-fixed">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={rule.percentage}
                          onChange={(e) =>
                            handleUpdateRule(rule.id, {
                              percentage: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-11 text-base sm:text-xs tabular-nums font-bold text-right text-on-surface bg-transparent focus:outline-none"
                        />
                        <span className="text-xs font-semibold text-on-surface-variant">%</span>
                      </div>

                      <span className="text-xs tabular-nums font-bold text-on-surface min-w-[90px] sm:min-w-[105px] text-right">
                        Rp {allocatedAmount.toLocaleString('id-ID')}
                      </span>

                      {rules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRule(rule.id)}
                          className="w-9 h-9 rounded-lg text-on-surface-variant hover:text-danger hover:bg-surface-container-low flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                          aria-label={`Delete ${rule.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pl-4">
                    <input
                      type="text"
                      placeholder="Linked categories (comma separated: Makan & Minum, Transportasi)"
                      value={rule.categories.join(', ')}
                      onChange={(e) =>
                        handleUpdateRule(rule.id, {
                          categories: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="flex-1 min-h-[32px] bg-transparent rounded px-1.5 text-base sm:text-[11px] text-on-surface-variant focus:text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                    />

                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-on-surface-variant cursor-pointer shrink-0 select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(rule.isSavings)}
                        onChange={(e) =>
                          handleUpdateRule(rule.id, { isSavings: e.target.checked })
                        }
                        className="w-3.5 h-3.5 rounded border-outline text-success focus:ring-success"
                      />
                      <span>Lock as Savings</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleAddRule}
              className="w-full min-h-[44px] py-2 rounded-xl border border-dashed border-outline hover:border-on-surface-variant text-xs font-semibold text-on-surface-variant hover:text-on-surface transition flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Split Bucket</span>
            </button>
          </div>
        </form>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between gap-3 p-4 sm:px-6 sm:py-3.5 border-t border-black/[0.06] dark:border-white/[0.08] bg-surface/65 backdrop-blur-xl shrink-0">
          <span className="text-[11px] text-on-surface-variant hidden sm:inline">
            {!canSubmit
              ? parsedSalary <= 0
                ? 'Enter a salary amount first.'
                : allocation.isOverAllocated
                ? 'Reduce Fixed Bills so they do not exceed salary.'
                : 'Total percentage must equal 100%.'
              : 'Ready to apply.'}
          </span>

          <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto sm:ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 sm:px-5 py-2 rounded-full border border-outline text-xs font-medium text-on-surface-variant hover:bg-surface-container-low transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="payday-budget-form"
              disabled={!canSubmit}
              className={`flex-1 sm:flex-initial min-h-[44px] px-4 sm:px-6 py-2 rounded-full text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${
                canSubmit
                  ? 'bg-inverse-surface dark:bg-primary-container text-inverse-on-surface dark:text-white hover:bg-black dark:hover:bg-primary active:scale-95'
                  : 'bg-surface-container text-on-surface-variant cursor-not-allowed'
              }`}
            >
              Apply Payday Budget
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
