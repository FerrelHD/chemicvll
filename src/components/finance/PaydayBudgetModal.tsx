'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Layers,
  Trash2,
  X,
} from 'lucide-react';
import {
  BudgetSplitRule,
  EventBudgetItem,
  FixedAllocation,
  IncomePhaseId,
} from '@/types/database';
import { DEFAULT_BUDGET_RULES, useFinanceStore } from '@/stores/useFinanceStore';
import { allocateNetBudget, computeCycleTimeline, computePaydayCycle, toLocalDateKey } from '@/lib/budget-utils';
import {
  addDaysToDateKey,
  DEFAULT_BIFAST_FEE,
  getCycleAnchorDay,
  getLockedMacbookFloor,
  getPayCycleForDate,
  getPhaseTemplateById,
  getPhaseTemplateForCycle,
  INCOME_PHASE_TEMPLATES,
} from '@/lib/four-pocket';
import { formatRupiahInput, parseRupiahInput } from '@/lib/utils';
import { PaydayMark } from '@/components/icons/ChemicIcons';

interface PaydayBudgetModalProps {
  isOpen: boolean;
  onClose: () => void;
  startFreshCycle?: boolean;
}

const PRESET_COLORS = ['#C6764C', '#4D8566', '#726B9E', '#4F7BA6', '#B35D4B', '#9E7B42'];

export function PaydayBudgetModal({
  isOpen,
  onClose,
  startFreshCycle = false,
}: PaydayBudgetModalProps) {
  const {
    wallets,
    activeWalletId,
    subscriptions,
    savingsGoals,
    budgetPlan,
    budgetHistory,
    budgetRules,
    saveBudgetPlan,
    startNewPayCycle,
  } = useFinanceStore();

  const [mounted, setMounted] = useState(false);
  const [modalMode, setModalMode] = useState<'four_pocket' | 'classic'>('four_pocket');
  const [salaryInput, setSalaryInput] = useState('');
  const [cycleStartDate, setCycleStartDate] = useState(() => getPayCycleForDate().cycleStartDate);
  const [cycleEndDate, setCycleEndDate] = useState(() => getPayCycleForDate().cycleEndDate);
  const [isEndDateCustom, setIsEndDateCustom] = useState(false);
  const [fixedItems, setFixedItems] = useState<FixedAllocation[]>([]);
  const [rules, setRules] = useState<BudgetSplitRule[]>(DEFAULT_BUDGET_RULES);
  const [newFixedName, setNewFixedName] = useState('');
  const [newFixedAmount, setNewFixedAmount] = useState('');
  const [logToWallet, setLogToWallet] = useState(false);
  const [targetWalletId, setTargetWalletId] = useState(activeWalletId || wallets[0]?.id || 'w-bca');
  const [subNotice, setSubNotice] = useState<string | null>(null);

  // 4-Pocket Payday Template state
  const [phaseId, setPhaseId] = useState<IncomePhaseId>('phase_1_dec');
  const [bcaInput, setBcaInput] = useState('');
  const [macbookInput, setMacbookInput] = useState('');
  const [bniBufferInput, setBniBufferInput] = useState('');
  const [gopayInput, setGopayInput] = useState('');
  const [adminFeeInput, setAdminFeeInput] = useState(formatRupiahInput(DEFAULT_BIFAST_FEE));
  const [eventBudgets, setEventBudgets] = useState<EventBudgetItem[]>([]);
  const [newEventName, setNewEventName] = useState('');
  const [newEventAmount, setNewEventAmount] = useState('');
  const [distributeToWallets, setDistributeToWallets] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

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

  const applyPhaseTemplateToForm = (nextPhaseId: IncomePhaseId, targetStartKey: string) => {
    const tpl = getPhaseTemplateById(nextPhaseId, targetStartKey);
    setPhaseId(tpl.phaseId);
    setSalaryInput(formatRupiahInput(tpl.salaryAmount));
    setBcaInput(formatRupiahInput(tpl.bcaAllocation));
    setMacbookInput(formatRupiahInput(tpl.macbookLockedAllocation));
    setBniBufferInput(formatRupiahInput(tpl.bniBufferReserve));
    setGopayInput(formatRupiahInput(tpl.gopayAllocation));
    setAdminFeeInput(formatRupiahInput(tpl.transferAdminFee));
    setFixedItems(tpl.fixedItems.map((f) => ({ ...f })));
    setEventBudgets(tpl.eventBudgets.map((e) => ({ ...e })));
    setFormError(null);
  };

  useEffect(() => {
    if (!isOpen) return;

    if (budgetPlan && !startFreshCycle) {
      const autoEnd = computePaydayCycle(budgetPlan.cycleStartDate).cycleEndDate;
      setCycleStartDate(budgetPlan.cycleStartDate);
      setCycleEndDate(budgetPlan.cycleEndDate || autoEnd);
      setIsEndDateCustom(Boolean(budgetPlan.cycleEndDate && budgetPlan.cycleEndDate !== autoEnd));
      setSalaryInput(formatRupiahInput(budgetPlan.salaryAmount));
      setFixedItems(budgetPlan.fixedItems.map((f) => ({ ...f })));
      setRules(budgetPlan.rules.map((r) => ({ ...r, categories: [...r.categories] })));
      setLogToWallet(false);

      if (budgetPlan.pocketConfig) {
        const pc = budgetPlan.pocketConfig;
        setModalMode('four_pocket');
        setPhaseId(pc.phaseId);
        setBcaInput(formatRupiahInput(pc.bcaAllocation));
        setMacbookInput(formatRupiahInput(pc.macbookLockedAllocation));
        setBniBufferInput(formatRupiahInput(pc.bniBufferReserve));
        setGopayInput(formatRupiahInput(pc.gopayAllocation));
        setAdminFeeInput(formatRupiahInput(pc.transferAdminFee));
        setEventBudgets(pc.eventBudgets.map((e) => ({ ...e })));
        setDistributeToWallets(false);
      } else {
        setModalMode('classic');
      }
    } else {
      const anchorDay = getCycleAnchorDay(budgetPlan ?? budgetHistory[0] ?? null);
      const todayCycle = getPayCycleForDate(undefined, anchorDay);
      const defaultCycleStart =
        budgetPlan && budgetPlan.cycleStartDate === todayCycle.cycleStartDate
          ? addDaysToDateKey(budgetPlan.cycleEndDate, 1)
          : todayCycle.cycleStartDate;
      const defaultCycleEnd = computePaydayCycle(defaultCycleStart).cycleEndDate;
      const tpl = getPhaseTemplateForCycle(defaultCycleStart);
      setModalMode('four_pocket');
      setCycleStartDate(defaultCycleStart);
      setCycleEndDate(defaultCycleEnd);
      setIsEndDateCustom(false);
      setPhaseId(tpl.phaseId);
      setSalaryInput(formatRupiahInput(tpl.salaryAmount));
      setBcaInput(formatRupiahInput(tpl.bcaAllocation));
      setMacbookInput(formatRupiahInput(tpl.macbookLockedAllocation));
      setBniBufferInput(formatRupiahInput(tpl.bniBufferReserve));
      setGopayInput(formatRupiahInput(tpl.gopayAllocation));
      setAdminFeeInput(formatRupiahInput(tpl.transferAdminFee));
      setFixedItems(tpl.fixedItems.map((f) => ({ ...f, isPaid: false })));
      setEventBudgets(tpl.eventBudgets.map((e) => ({ ...e })));
      setDistributeToWallets(true);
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
    setNewEventName('');
    setNewEventAmount('');
    setSubNotice(null);
    setFormError(null);
  }, [isOpen, startFreshCycle, budgetPlan, budgetHistory, budgetRules, activeWalletId, wallets]);

  const parsedSalary = parseRupiahInput(salaryInput);
  const autoCycleEnd = useMemo(() => computePaydayCycle(cycleStartDate).cycleEndDate, [cycleStartDate]);
  const isCycleRangeValid = Boolean(cycleStartDate && cycleEndDate && cycleEndDate >= cycleStartDate);
  const cycleDays = useMemo(
    () =>
      isCycleRangeValid
        ? computeCycleTimeline(cycleStartDate, cycleEndDate, cycleStartDate).totalDays
        : 0,
    [isCycleRangeValid, cycleStartDate, cycleEndDate]
  );
  const allocation = useMemo(
    () => allocateNetBudget(parsedSalary, fixedItems, rules),
    [parsedSalary, fixedItems, rules]
  );

  const macbookGoal = savingsGoals.find(
    (g) => g.goal_kind === 'locked_target' || g.title.toLowerCase().includes('macbook')
  );
  const macbookFloor = getLockedMacbookFloor(
    cycleStartDate,
    macbookGoal?.current_amount ?? 0
  );
  const parsedBca = parseRupiahInput(bcaInput);
  const parsedMacbook = parseRupiahInput(macbookInput);
  const parsedEmergency = Math.max(0, parsedBca - parsedMacbook);
  const parsedShopee = fixedItems.reduce((s, f) => s + Math.max(0, Math.round(f.amount || 0)), 0);
  const parsedBniBuffer = parseRupiahInput(bniBufferInput);
  const parsedEventsTotal = eventBudgets.reduce(
    (s, e) => s + Math.max(0, Math.round(e.allocated || 0)),
    0
  );
  const parsedBni = parsedEventsTotal + parsedBniBuffer;
  const parsedGopay = parseRupiahInput(gopayInput);
  const parsedAdminFee = parseRupiahInput(adminFeeInput);
  const totalPocketDistributed = parsedBca + parsedShopee + parsedBni + parsedGopay;
  const pocketDiff = parsedSalary - totalPocketDistributed;
  const isMacbookValid = parsedMacbook >= macbookFloor && parsedMacbook <= parsedBca;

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

  const handleAddEventItem = () => {
    const cleanName = newEventName.trim();
    const cleanAmt = parseRupiahInput(newEventAmount);
    if (!cleanName || cleanAmt <= 0) return;
    setEventBudgets((prev) => [
      ...prev,
      {
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        allocated: cleanAmt,
        spent: 0,
      },
    ]);
    setNewEventName('');
    setNewEventAmount('');
  };

  const handleAdjustGopayRemainder = () => {
    const remainder = Math.max(0, parsedSalary - (parsedBca + parsedShopee + parsedBni));
    setGopayInput(formatRupiahInput(remainder));
  };

  const canSubmit =
    modalMode === 'four_pocket'
      ? parsedSalary > 0 && isCycleRangeValid && isMacbookValid && pocketDiff === 0
      : parsedSalary > 0 && isCycleRangeValid && !allocation.isOverAllocated && allocation.isValidRules;

  const isEditingCurrent = Boolean(budgetPlan && !startFreshCycle);

  const handleCycleStartChange = (nextStart: string) => {
    setCycleStartDate(nextStart);
    if (nextStart && !isEndDateCustom) {
      setCycleEndDate(computePaydayCycle(nextStart).cycleEndDate);
    }
  };

  const handleCycleEndChange = (nextEnd: string) => {
    setCycleEndDate(nextEnd);
    setIsEndDateCustom(Boolean(nextEnd && nextEnd !== autoCycleEnd));
  };

  const handleResetEndDateAuto = () => {
    setCycleEndDate(autoCycleEnd);
    setIsEndDateCustom(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (modalMode === 'four_pocket') {
      const res = startNewPayCycle({
        cycleStartDate,
        cycleEndDate,
        isEditingCurrent,
        phaseId,
        salaryAmount: parsedSalary,
        bcaAllocation: parsedBca,
        macbookLockedAllocation: parsedMacbook,
        shopeepayAllocation: parsedShopee,
        bniAllocation: parsedBni,
        bniBufferReserve: parsedBniBuffer,
        gopayAllocation: parsedGopay,
        transferAdminFee: parsedAdminFee,
        fixedItems,
        eventBudgets,
        distributeToWallets,
      });
      if (!res.ok) {
        setFormError(res.error || 'Gagal memulai siklus gajian baru.');
        return;
      }
      onClose();
      return;
    }

    saveBudgetPlan({
      salaryAmount: parsedSalary,
      cycleStartDate,
      cycleEndDate,
      isEditingCurrent,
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
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70"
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
                {startFreshCycle ? 'Mulai Siklus Gajian Baru' : 'Configure Payday Budgeting'}
              </h3>
              <p className="text-xs text-on-surface-variant">
                {modalMode === 'four_pocket'
                  ? 'Siklus gajian custom dengan auto-distribusi 4 wadah & proteksi target MacBook.'
                  : 'Enter your cycle salary and fixed bills, then split the remainder into budget buckets.'}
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
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 apple-surface-inset rounded-full">
            <button
              type="button"
              onClick={() => setModalMode('four_pocket')}
              className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 ${
                modalMode === 'four_pocket'
                  ? 'bg-primary-container text-on-primary border border-primary-container'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>4-Pocket Gajian</span>
            </button>
            <button
              type="button"
              onClick={() => setModalMode('classic')}
              className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold transition ${
                modalMode === 'classic'
                  ? 'bg-primary-container text-on-primary border border-primary-container'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Mode Custom (%)
            </button>
          </div>

          {/* Section 1: Salary & Cycle */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">
              1. Cycle Salary &amp; Dates
            </h4>

            {modalMode === 'four_pocket' && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-on-surface-variant block">
                  Template Fase Pendapatan
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(INCOME_PHASE_TEMPLATES) as IncomePhaseId[]).map((pid) => {
                    const tpl = INCOME_PHASE_TEMPLATES[pid];
                    const active = phaseId === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => applyPhaseTemplateToForm(pid, cycleStartDate)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
                          active
                            ? 'bg-primary-container text-on-primary border-primary-container'
                            : 'bg-surface-container-low text-on-surface-variant border-outline hover:text-on-surface'
                        }`}
                      >
                        {tpl.periodSummary}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3">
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
                    placeholder="e.g. 5.523.000"
                    value={salaryInput}
                    onChange={(e) => setSalaryInput(formatRupiahInput(e.target.value))}
                    className="w-full min-h-[44px] bg-surface-container-low border border-outline rounded-xl pl-9 pr-3 py-2 text-base sm:text-sm tabular-nums font-bold text-on-surface focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Cycle Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={cycleStartDate}
                    onChange={(e) => handleCycleStartChange(e.target.value)}
                    className="w-full min-h-[44px] bg-surface-container-low border border-outline rounded-xl px-3 py-2 text-base sm:text-xs tabular-nums font-semibold text-on-surface focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-on-surface">
                      Cycle End Date
                    </label>
                    {isEndDateCustom && (
                      <button
                        type="button"
                        onClick={handleResetEndDateAuto}
                        className="text-[11px] font-semibold text-primary-container hover:underline"
                      >
                        Auto 1 bln
                      </button>
                    )}
                  </div>
                  <input
                    type="date"
                    required
                    min={cycleStartDate}
                    value={cycleEndDate}
                    onChange={(e) => handleCycleEndChange(e.target.value)}
                    className="w-full min-h-[44px] bg-surface-container-low border border-outline rounded-xl px-3 py-2 text-base sm:text-xs tabular-nums font-semibold text-on-surface focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed"
                  />
                </div>
              </div>

              {isCycleRangeValid ? (
                <span className="text-[11px] text-on-surface-variant block tabular-nums">
                  Period: {formatCycleDateLabel(cycleStartDate)} to{' '}
                  {formatCycleDateLabel(cycleEndDate)} · {cycleDays} hari
                </span>
              ) : (
                <span className="text-[11px] text-danger font-medium block">
                  Tanggal akhir siklus tidak boleh lebih awal dari tanggal mulai.
                </span>
              )}
            </div>

            {modalMode === 'four_pocket' ? (
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <label className="flex items-center gap-2.5 text-xs font-medium text-on-surface cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={distributeToWallets}
                    onChange={(e) => setDistributeToWallets(e.target.checked)}
                    className="w-4 h-4 rounded border-outline text-primary-container focus:ring-primary-container"
                  />
                  <span>
                    Otomatis distribusikan dana ke 4 wadah + sub-kantong BCA &amp; catat BI-FAST
                  </span>
                </label>
              </div>
            ) : (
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
            )}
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
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-xs font-semibold transition flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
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
                  ? 'apple-surface-inset !border-l-2 !border-l-danger text-danger'
                  : 'apple-surface-inset !border-l-2 !border-l-success text-on-surface'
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

          {/* Section 3: Classic Auto-Split Rules OR 4-Pocket Allocation */}
          {modalMode === 'four_pocket' ? (
            <div className="space-y-4 pt-4 border-t border-outline">
              <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">
                3. Distribusi Brankas BCA, Acara BNI &amp; GoPay Harian
              </h4>

              {/* BCA Locked Savings */}
              <div className="p-3.5 rounded-2xl apple-surface-inset space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-on-surface">
                    Wadah 1 · Brankas Tabungan (BCA)
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full apple-surface-inset text-on-surface">
                    <Lock className="w-2.5 h-2.5" />
                    MacBook Min Rp {macbookFloor.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                      Total Setoran BCA
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={bcaInput}
                      onChange={(e) => setBcaInput(formatRupiahInput(e.target.value))}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-bold tabular-nums text-on-surface outline-none focus:border-primary-container"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                      Kantong MacBook Pro M1
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={macbookInput}
                      onChange={(e) => setMacbookInput(formatRupiahInput(e.target.value))}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-bold tabular-nums text-on-surface outline-none focus:border-primary-container"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                      Kantong Dana Darurat (Sisa)
                    </label>
                    <div className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-container border border-outline text-xs font-bold tabular-nums text-success flex items-center">
                      Rp {parsedEmergency.toLocaleString('id-ID')}
                    </div>
                  </div>
                </div>
                {!isMacbookValid && (
                  <p className="text-[11px] font-semibold text-danger">
                    Setoran MacBook wajib minimal Rp {macbookFloor.toLocaleString('id-ID')} dan tidak boleh melebihi total BCA.
                  </p>
                )}
              </div>

              {/* BNI Planned Events & Minimum Buffer */}
              <div className="p-3.5 rounded-2xl apple-surface-inset space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-on-surface">
                    Wadah 3 · Acara &amp; Keluarga (BNI)
                  </span>
                  <span className="text-xs font-bold tabular-nums text-on-surface">
                    Total BNI: Rp {parsedBni.toLocaleString('id-ID')}
                  </span>
                </div>

                <div className="divide-y divide-outline border-y border-outline">
                  {eventBudgets.map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between gap-2 py-1.5">
                      <input
                        type="text"
                        value={ev.name}
                        onChange={(e) =>
                          setEventBudgets((prev) =>
                            prev.map((item) =>
                              item.id === ev.id ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                        className="flex-1 min-w-[120px] bg-transparent text-xs font-semibold text-on-surface outline-none"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-on-surface-variant">Rp</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={ev.allocated > 0 ? formatRupiahInput(ev.allocated) : ''}
                          onChange={(e) =>
                            setEventBudgets((prev) =>
                              prev.map((item) =>
                                item.id === ev.id
                                  ? { ...item, allocated: parseRupiahInput(e.target.value) }
                                  : item
                              )
                            )
                          }
                          className="w-28 min-h-[34px] px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-outline text-xs font-semibold text-right tabular-nums text-on-surface outline-none focus:border-primary-container"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEventBudgets((prev) => prev.filter((item) => item.id !== ev.id))
                          }
                          className="w-8 h-8 rounded-lg text-on-surface-variant hover:text-danger flex items-center justify-center"
                          aria-label={`Delete ${ev.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Tambah pos acara BNI..."
                    value={newEventName}
                    onChange={(e) => setNewEventName(e.target.value)}
                    className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs text-on-surface outline-none focus:border-primary-container"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Nominal"
                      value={newEventAmount}
                      onChange={(e) => setNewEventAmount(formatRupiahInput(e.target.value))}
                      className="w-32 min-h-[36px] px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-semibold tabular-nums text-on-surface outline-none focus:border-primary-container"
                    />
                    <button
                      type="button"
                      onClick={handleAddEventItem}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-xs font-semibold"
                    >
                      + Pos
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                    Minimum Buffer Saldo Mengendap BNI (Rp 50rb – Rp 150rb)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bniBufferInput}
                    onChange={(e) => setBniBufferInput(formatRupiahInput(e.target.value))}
                    className="w-full sm:w-48 min-h-[36px] px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-semibold tabular-nums text-on-surface outline-none focus:border-primary-container"
                  />
                </div>
              </div>

              {/* GoPay Daily + BI-FAST Fee */}
              <div className="p-3.5 rounded-2xl apple-surface-inset grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                    Wadah 4 · GoPay Sisa Bebas Harian
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={gopayInput}
                    onChange={(e) => setGopayInput(formatRupiahInput(e.target.value))}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-bold tabular-nums text-on-surface outline-none focus:border-primary-container"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                    Biaya Admin BI-FAST (otomatis potong GoPay)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={adminFeeInput}
                    onChange={(e) => setAdminFeeInput(formatRupiahInput(e.target.value))}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-semibold tabular-nums text-on-surface outline-none focus:border-primary-container"
                  />
                </div>
              </div>

              {/* Balance Check Strip */}
              <div
                className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums ${
                  pocketDiff === 0
                    ? 'apple-surface-inset !border-l-2 !border-l-success text-success'
                    : 'apple-surface-inset !border-l-2 !border-l-warning text-warning'
                }`}
              >
                <span>
                  Total 4 Wadah: <strong>Rp {totalPocketDistributed.toLocaleString('id-ID')}</strong> / Rp{' '}
                  {parsedSalary.toLocaleString('id-ID')}
                </span>
                {pocketDiff !== 0 ? (
                  <button
                    type="button"
                    onClick={handleAdjustGopayRemainder}
                    className="px-3 py-1 rounded-full bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-[11px] font-semibold"
                  >
                    Sesuaikan ke GoPay ({pocketDiff > 0 ? '+' : ''}
                    {pocketDiff.toLocaleString('id-ID')})
                  </button>
                ) : (
                  <span className="font-bold">Seimbang (100%)</span>
                )}
              </div>

              {formError && <p className="text-xs font-semibold text-danger">{formError}</p>}
            </div>
          ) : (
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
                      ? 'apple-surface-inset text-success'
                      : 'apple-surface-inset text-danger'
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
                    className="min-h-[32px] px-2.5 py-1 rounded-md bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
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
          )}
        </form>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between gap-3 p-4 sm:px-6 sm:py-3.5 border-t border-black/[0.06] dark:border-white/[0.08] bg-surface/95 shrink-0">
          <span className="text-[11px] text-on-surface-variant hidden sm:inline">
            {!canSubmit
              ? parsedSalary <= 0
                ? 'Masukkan nominal gaji terlebih dahulu.'
                : modalMode === 'four_pocket'
                ? !isMacbookValid
                  ? 'Setoran MacBook belum memenuhi batas minimum.'
                  : 'Total 4 wadah harus sama dengan gaji.'
                : allocation.isOverAllocated
                ? 'Reduce Fixed Bills so they do not exceed salary.'
                : 'Total percentage must equal 100%.'
              : 'Siap diterapkan.'}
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
                  ? 'bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container active:scale-95'
                  : 'bg-surface-container text-on-surface-variant cursor-not-allowed'
              }`}
            >
              {modalMode === 'four_pocket' ? 'Mulai & Distribusikan' : 'Apply Payday Budget'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
