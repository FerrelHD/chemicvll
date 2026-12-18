'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useCareerStore } from '@/stores/useCareerStore';
import { useTaskStore } from '@/stores/useTaskStore';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { useDevStore } from '@/stores/useDevStore';
import { useDropzoneStore } from '@/stores/useDropzoneStore';
import { MorningBriefingCard } from './MorningBriefingCard';
import { WeeklyPulseCard } from './WeeklyPulseCard';
import {
  PipelineMark,
  VaultMark,
  FocusMark,
  ConsoleMark,
  RelayMark,
} from '@/components/icons/ChemicIcons';
import {
  ArrowRight,
  TrendingUp,
  CreditCard,
  Send,
  PlusCircle,
  Video,
  BarChart3,
  Eye,
  EyeOff,
  Copy,
  Check,
  Smartphone,
  Monitor,
  ExternalLink,
  X,
  Calendar,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { computeBudgetProgress, toLocalDateKey } from '@/lib/budget-utils';
import {
  computeDailyPacing,
  getCycleAnchorDay,
  getDefaultDailyWallet,
  getPayCycleForDate,
  getPreviousPayCycle,
  getWalletByRole,
  isCycleEndSweepDay,
  isPaydayStartDay,
  resolveSolidWalletColor,
} from '@/lib/four-pocket';
import { getUnifiedAgenda } from '@/lib/agenda-utils';

interface DashboardCockpitProps {
  onNavigate: (tab: string) => void;
  onOpenCommand?: () => void;
  onOpenFinanceAction?: (txType: 'transfer' | 'income') => void;
}

const TASK_RING_SIZE = 42;
const TASK_RING_STROKE = 4;
const TASK_RING_RADIUS = (TASK_RING_SIZE - TASK_RING_STROKE) / 2;
const TASK_RING_CIRCUMFERENCE = 2 * Math.PI * TASK_RING_RADIUS;

const BENTO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function DashboardCockpit({
  onNavigate,
  onOpenFinanceAction,
}: DashboardCockpitProps) {
  const careerItems = useCareerStore((state) => state.items);
  const tasks = useTaskStore((state) => state.tasks);
  const wallets = useFinanceStore((state) => state.wallets);
  const activeWalletId = useFinanceStore((state) => state.activeWalletId);
  const transactions = useFinanceStore((state) => state.transactions);
  const subscriptions = useFinanceStore((state) => state.subscriptions);
  const budgetPlan = useFinanceStore((state) => state.budgetPlan);
  const isPrivacyMode = useFinanceStore((state) => state.isPrivacyMode);
  const togglePrivacyMode = useFinanceStore((state) => state.togglePrivacyMode);
  const projects = useDevStore((state) => state.projects);
  const dropzoneItems = useDropzoneStore((state) => state.items);
  const deleteDropzoneItem = useDropzoneStore((state) => state.deleteItem);
  const addTask = useTaskStore((state) => state.addTask);
  const addCareerItem = useCareerStore((state) => state.addItem);

  const [feedbackId, setFeedbackId] = useState<string | null>(null);
  const [selectedCashflowIdx, setSelectedCashflowIdx] = useState<number | null>(null);
  const [hoveredCashflowIdx, setHoveredCashflowIdx] = useState<number | null>(null);
  const [showAllAgenda, setShowAllAgenda] = useState(false);

  const budgetProgress = React.useMemo(() => {
    if (!budgetPlan) return null;
    return computeBudgetProgress(budgetPlan, transactions);
  }, [budgetPlan, transactions]);

  const gopayWallet = getWalletByRole(wallets, 'daily_free');
  const dailyPacing = React.useMemo(
    () => (gopayWallet ? computeDailyPacing(gopayWallet, budgetPlan, transactions) : null),
    [gopayWallet, budgetPlan, transactions]
  );
  const sweepDayCue = isCycleEndSweepDay(undefined, budgetPlan);
  const paydayStartCue = isPaydayStartDay(undefined, budgetPlan);
  const nextPaydayDay = dailyPacing ? Number(dailyPacing.nextPaydayDate.split('-')[2]) || 1 : 16;
  const activeCycleWindow = budgetPlan
    ? { cycleStartDate: budgetPlan.cycleStartDate, cycleEndDate: budgetPlan.cycleEndDate }
    : getPayCycleForDate();
  const activeCycleSpan = `${Number(activeCycleWindow.cycleStartDate.split('-')[2])}–${Number(
    activeCycleWindow.cycleEndDate.split('-')[2]
  )}`;
  const todayDayNum = Number(toLocalDateKey().split('-')[2]);

  const unifiedAgenda = React.useMemo(() => {
    return getUnifiedAgenda(careerItems, subscriptions, tasks);
  }, [careerItems, subscriptions, tasks]);

  const recentDrops = React.useMemo(() => {
    return [...dropzoneItems]
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .slice(0, 3);
  }, [dropzoneItems]);

  const triggerFinanceAction = (txType: 'transfer' | 'income') => {
    if (onOpenFinanceAction) {
      onOpenFinanceAction(txType);
    } else {
      onNavigate('finance');
    }
  };

  const flashFeedback = (key: string) => {
    setFeedbackId(key);
    setTimeout(() => setFeedbackId((prev) => (prev === key ? null : prev)), 1500);
  };

  const handleCopyDrop = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      flashFeedback(`copy-${id}`);
    } catch {
      // Clipboard blocked in non-secure context
    }
  };

  const handlePromoteDropToTask = (id: string, content: string) => {
    const cleanTitle = content.replace(/\s+/g, ' ').trim().slice(0, 140);
    addTask(cleanTitle, 2, false);
    flashFeedback(`task-${id}`);
  };

  const handlePromoteDropToCareer = (
    id: string,
    content: string,
    type: 'text' | 'link' | 'code'
  ) => {
    const isLink = type === 'link' || /^https?:\/\//i.test(content.trim());
    let entity = 'New Opportunity';
    if (isLink) {
      try {
        entity = new URL(content.trim()).hostname.replace(/^www\./, '');
      } catch {
        entity = 'Saved Link';
      }
    } else {
      entity = content.trim().slice(0, 60);
    }

    addCareerItem({
      entity_name: entity,
      role_or_program: 'Review from Dropzone',
      category: 'internship',
      stage: 'wishlist',
      applied_date: null,
      deadline: null,
      platform_source: 'Dropzone',
      work_type: 'onsite',
      location: null,
      resume_version: null,
      stipend_or_salary: null,
      contact_person: null,
      next_follow_up_date: null,
      portal_url: isLink ? content.trim() : null,
      notes: isLink ? null : content,
    });
    flashFeedback(`career-${id}`);
  };

  const appliedCount = careerItems.filter((i) => i.stage === 'applied').length;
  const assessmentCount = careerItems.filter((i) => i.stage === 'assessment').length;
  const interviewCount = careerItems.filter((i) => i.stage === 'interview').length;
  const activeCareerCount = careerItems.filter(
    (i) => i.stage !== 'rejected' && i.stage !== 'offer'
  ).length;
  const funnelTotal = Math.max(1, appliedCount + assessmentCount + interviewCount);

  const totalBalance = wallets.reduce((acc, w) => acc + w.balance, 0);
  const activeWallet =
    wallets.find((w) => w.id === activeWalletId) || getDefaultDailyWallet(wallets) || wallets[0];

  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const totalTasks = tasks.length;
  const taskRatioPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const taskRingOffset = TASK_RING_CIRCUMFERENCE * (1 - taskRatioPercent / 100);

  const runningServers = projects.filter((p) => p.serverState === 'running').length;
  const pinnedDropsCount = dropzoneItems.filter((d) => d.is_pinned).length;
  const latestDrop = recentDrops[0];

  const budgetDailyRatio =
    budgetProgress && budgetProgress.dailyAllowanceToday > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((budgetProgress.todaySpent / budgetProgress.dailyAllowanceToday) * 100)
          )
        )
      : 0;

  // Last 6 pay cycles (16th-to-15th) cashflow calculation from real transactions
  const { cashflowMonths, maxVal } = React.useMemo(() => {
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Agu',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    const anchorDay = getCycleAnchorDay(budgetPlan);
    const activeCycle = budgetPlan
      ? { cycleStartDate: budgetPlan.cycleStartDate, cycleEndDate: budgetPlan.cycleEndDate }
      : getPayCycleForDate(undefined, anchorDay);

    const cycles: Array<{ cycleStartDate: string; cycleEndDate: string; label: string }> = [];
    let cursor = activeCycle;
    for (let i = 0; i < 6; i += 1) {
      const mIdx = Number(cursor.cycleStartDate.split('-')[1]) - 1;
      cycles.unshift({
        ...cursor,
        label: monthNames[(mIdx + 12) % 12] || '',
      });
      cursor = getPreviousPayCycle(cursor.cycleStartDate, anchorDay);
    }

    const months = cycles.map((c) => {
      const txInCycle = transactions.filter((t) => {
        const txKey = toLocalDateKey(t.transaction_date);
        return txKey >= c.cycleStartDate && txKey <= c.cycleEndDate;
      });
      const income = txInCycle
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + t.amount, 0);
      const expense = txInCycle
        .filter((t) => t.type === 'expense')
        .reduce((acc, t) => acc + t.amount, 0);
      return {
        month: c.label,
        in: income / 1_000_000,
        out: expense / 1_000_000,
        rawIn: income,
        rawOut: expense,
      };
    });

    const max = Math.max(1, ...months.map((m) => Math.max(m.in, m.out)));
    return { cashflowMonths: months, maxVal: max };
  }, [transactions, budgetPlan]);

  const defaultCashflowIdx = React.useMemo(() => {
    for (let i = cashflowMonths.length - 1; i >= 0; i -= 1) {
      if (cashflowMonths[i].rawIn > 0 || cashflowMonths[i].rawOut > 0) return i;
    }
    return Math.max(0, cashflowMonths.length - 1);
  }, [cashflowMonths]);

  const activeFocusIdx = hoveredCashflowIdx !== null ? hoveredCashflowIdx : selectedCashflowIdx;
  const mobileDisplayIdx = selectedCashflowIdx !== null ? selectedCashflowIdx : defaultCashflowIdx;
  const mobileFocusMonth = cashflowMonths[mobileDisplayIdx] || null;
  const visibleAgenda = showAllAgenda ? unifiedAgenda : unifiedAgenda.slice(0, 4);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Compact Apple Greeting & Interactive Status Strip */}
      <MorningBriefingCard onNavigate={onNavigate} />

      {/* 2. Row 1: 12-Column Asymmetric Hero (Unified Wallet 7 : Today's Agenda 5) */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: BENTO_EASE }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch"
      >
        {/* Left (7 cols): Unified Apple Wallet & Liquidity Hero */}
        <div className="lg:col-span-7 apple-glass rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 relative overflow-hidden">
          {/* Subtle internal ambient reflection */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(255, 255, 255, 0.04) 0%, transparent 70%)' }}
          />

          {/* Top Header & Large Apple Balance */}
          <div className="relative z-10 space-y-3">
            <div className="flex items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
                  <VaultMark active className="w-4 h-4 text-on-surface shrink-0" />
                  Total Balance
                </span>
                <span className="px-2 py-0.5 rounded-full apple-surface-inset text-[10px] font-mono font-semibold text-on-surface-variant tabular-nums">
                  {wallets.length} {wallets.length === 1 ? 'Wallet' : 'Wallets'}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success">
                  <TrendingUp className="w-3 h-3 shrink-0" />
                  Liquid
                </span>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant hover:text-primary-container transition shrink-0 py-1"
              >
                <span>Open Finance</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex items-baseline gap-2 min-w-0">
                {isPrivacyMode ? (
                  <span className="text-2xl min-[380px]:text-3xl sm:text-4xl xl:text-[42px] font-semibold leading-none tracking-[-0.035em] tabular-nums text-on-surface">
                    Rp •••••••
                  </span>
                ) : (
                  <>
                    <span className="text-base sm:text-lg font-semibold text-on-surface-variant">
                      Rp
                    </span>
                    <span className="text-2xl min-[380px]:text-3xl sm:text-4xl xl:text-[42px] font-semibold leading-none tracking-[-0.035em] tabular-nums text-on-surface truncate">
                      {totalBalance.toLocaleString('id-ID')}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={togglePrivacyMode}
                aria-label={isPrivacyMode ? 'Reveal balance' : 'Hide balance'}
                className="p-2 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-on-surface-variant hover:text-on-surface transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                title={isPrivacyMode ? 'Reveal balance' : 'Hide balance'}
              >
                {isPrivacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Middle Sub-Grid: Safe-to-Spend Tile + Apple Wallet Virtual Card */}
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
            {/* Safe to Spend Tile (4-Pocket GoPay Pacing first, fallback to budgetProgress) */}
            {dailyPacing ? (
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="sm:col-span-6 text-left apple-surface-inset hover:bg-black/[0.05] dark:hover:bg-white/[0.06] rounded-2xl p-4 transition flex flex-col justify-between gap-3 group"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-on-surface">
                    Safe to Spend · GoPay
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        dailyPacing.status === 'green'
                          ? 'apple-surface-inset text-success'
                          : dailyPacing.status === 'yellow'
                          ? 'apple-surface-inset text-warning'
                          : 'apple-surface-inset text-danger'
                      }`}
                    >
                      {dailyPacing.status === 'green'
                        ? 'Ritme Aman'
                        : dailyPacing.status === 'yellow'
                        ? 'Mulai Mepet'
                        : 'Melewati Batas'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/70 dark:bg-white/[0.07] border border-black/[0.05] dark:border-white/[0.08] text-[10px] font-mono font-semibold text-on-surface-variant tabular-nums">
                      {dailyPacing.daysToNextPayday}d ke tgl {nextPaydayDay}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`text-xl font-bold tracking-tight tabular-nums ${
                        dailyPacing.status === 'red'
                          ? 'text-danger'
                          : dailyPacing.status === 'yellow'
                          ? 'text-warning'
                          : 'text-success'
                      }`}
                    >
                      {isPrivacyMode
                        ? 'Rp •••••••'
                        : `Rp ${dailyPacing.safeToSpendPerDay.toLocaleString('id-ID')}`}
                      <span className="text-[11px] font-medium text-on-surface-variant"> /hari</span>
                    </span>
                    <span className="text-[10px] font-mono text-on-surface-variant tabular-nums">
                      W{dailyPacing.currentWeekNumber}: {dailyPacing.weeklyPercentUsed}%
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        dailyPacing.status === 'green'
                          ? 'bg-success'
                          : dailyPacing.status === 'yellow'
                          ? 'bg-warning'
                          : 'bg-danger'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(4, dailyPacing.weeklyPercentUsed))}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant tabular-nums leading-snug">
                    <span className="truncate">
                      {isPrivacyMode
                        ? 'GoPay Rp •••••••'
                        : `GoPay Rp ${dailyPacing.gopayBalance.toLocaleString('id-ID')}`}
                    </span>
                    {(sweepDayCue || paydayStartCue) && (
                      <span className="text-[10px] font-semibold text-primary-container shrink-0">
                        {sweepDayCue
                          ? `Tgl ${todayDayNum} · Waktunya Sweep`
                          : `Tgl ${todayDayNum} · Siklus Baru`}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ) : budgetProgress ? (
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="sm:col-span-6 text-left apple-surface-inset hover:bg-black/[0.05] dark:hover:bg-white/[0.06] rounded-2xl p-4 transition flex flex-col justify-between gap-3 group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-on-surface">Safe to Spend</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/70 dark:bg-white/[0.07] border border-black/[0.05] dark:border-white/[0.08] text-[10px] font-mono font-semibold text-on-surface-variant tabular-nums">
                    {budgetProgress.timeline.daysRemaining}d to payday
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`text-xl font-bold tracking-tight tabular-nums ${
                        budgetProgress.remainingToday >= 0 ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {isPrivacyMode
                        ? 'Rp •••••••'
                        : `Rp ${budgetProgress.remainingToday.toLocaleString('id-ID')}`}
                    </span>
                    <span className="text-[10px] font-mono text-on-surface-variant tabular-nums">
                      {budgetDailyRatio}% used
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        budgetProgress.remainingToday >= 0 ? 'bg-success' : 'bg-danger'
                      }`}
                      style={{ width: `${Math.max(4, budgetDailyRatio)}%` }}
                    />
                  </div>

                  <p className="text-[11px] text-on-surface-variant tabular-nums leading-snug">
                    {isPrivacyMode
                      ? 'Limit Rp ••••••• · Spent Rp •••••••'
                      : `Limit Rp ${budgetProgress.dailyAllowanceToday.toLocaleString('id-ID')} · Spent Rp ${budgetProgress.todaySpent.toLocaleString('id-ID')}`}
                  </p>
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="sm:col-span-6 text-left apple-surface-inset hover:bg-black/[0.05] dark:hover:bg-white/[0.06] rounded-2xl p-4 transition flex flex-col justify-between gap-3 group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-on-surface">Payday Allowance</span>
                  <ArrowRight className="w-3.5 h-3.5 text-on-surface-variant group-hover:translate-x-0.5 transition-transform" />
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Set up a Payday Budget cycle in Finance to track your live daily safe-to-spend limit.
                </p>
              </button>
            )}

            {/* Solid Matte Virtual Card */}
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="sm:col-span-6 text-left rounded-2xl p-4 text-[#F5F5F7] border border-white/15 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.45)] relative overflow-hidden group cursor-pointer flex flex-col justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5"
              style={{
                backgroundColor: activeWallet
                  ? resolveSolidWalletColor(activeWallet)
                  : '#1E1E22',
              }}
            >
              <div className="relative z-10 flex items-center justify-between gap-2 w-full">
                <span className="font-semibold text-[11px] tracking-[0.08em] text-white/90 uppercase truncate">
                  {activeWallet?.name || 'BANK BCA'}
                </span>
                <CreditCard className="w-4 h-4 text-white/85 shrink-0" />
              </div>

              <div className="relative z-10 space-y-0.5">
                <span className="text-[10px] text-white/70 block uppercase font-medium tracking-wider truncate">
                  {activeWallet?.card_label || 'MAIN BALANCE'}
                </span>
                <span className="text-lg font-semibold tabular-nums tracking-tight text-white block truncate">
                  {isPrivacyMode
                    ? 'Rp •••••••'
                    : `Rp ${(activeWallet?.balance || 0).toLocaleString('id-ID')}`}
                </span>
              </div>

              <div className="relative z-10 flex items-center justify-between text-[11px] font-mono tabular-nums text-white/85 w-full">
                <span>•••• {activeWallet?.account_number || '8492'}</span>
                <span>{activeWallet?.expiry || '11/28'}</span>
              </div>
            </button>
          </div>

          {/* Bottom Quick Finance Actions */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => triggerFinanceAction('income')}
                className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold shadow-sm transition active:scale-95"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Top Up</span>
              </button>
              <button
                type="button"
                onClick={() => triggerFinanceAction('transfer')}
                className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-on-surface text-xs font-semibold transition active:scale-95"
              >
                <Send className="w-3.5 h-3.5 text-primary-container" />
                <span>Transfer</span>
              </button>
            </div>

            {activeWallet && (
              <span className="text-[11px] text-on-surface-variant font-mono tabular-nums truncate">
                Primary: <strong className="text-on-surface font-sans">{activeWallet.name}</strong>{' '}
                •••• {activeWallet.account_number || '8492'}
              </span>
            )}
          </div>
        </div>

        {/* Right (5 cols): Today's Agenda & Milestones (Above the Fold) */}
        <div className="lg:col-span-5 apple-glass rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-primary-container shrink-0" />
                <h3 className="text-sm font-semibold text-on-surface tracking-tight truncate">
                  Today&apos;s Agenda
                </h3>
                <span className="px-2 py-0.5 rounded-full apple-surface-inset text-[10px] font-mono font-semibold text-on-surface-variant tabular-nums shrink-0">
                  {unifiedAgenda.length}
                </span>
              </div>
              <span className="text-[11px] text-on-surface-variant font-mono whitespace-nowrap shrink-0">
                WIB
              </span>
            </div>

            {unifiedAgenda.length === 0 ? (
              <div className="p-6 rounded-2xl apple-surface-inset text-center flex flex-col items-center justify-center gap-2 min-h-[220px]">
                <div className="w-10 h-10 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center text-on-surface-variant">
                  <Calendar className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-on-surface">
                  No urgent milestones scheduled
                </p>
                <p className="text-[11px] text-on-surface-variant max-w-xs leading-relaxed">
                  Interviews, assessment deadlines, upcoming bills, and P1/Daily Focus tasks appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {visibleAgenda.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-2xl apple-surface-inset flex items-center justify-between gap-3"
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold border whitespace-nowrap shrink-0 ${item.badgeColor}`}
                        >
                          {item.badge}
                        </span>
                        <span className="text-[11px] text-on-surface-variant font-mono tabular-nums whitespace-nowrap shrink-0">
                          {item.isToday ? 'Today' : item.dateKey}
                        </span>
                      </div>
                      <h4 className="text-xs sm:text-[13px] font-semibold text-on-surface leading-snug truncate">
                        {item.title}
                      </h4>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {item.subtitle}
                      </p>
                    </div>

                    {item.actionUrl ? (
                      <a
                        href={item.actionUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open link for ${item.title}`}
                        className="inline-flex items-center justify-center gap-1 min-h-[34px] px-3 py-1.5 rounded-full bg-inverse-surface text-inverse-on-surface text-[11px] font-semibold hover:opacity-90 transition active:scale-95 shrink-0"
                      >
                        <Video className="w-3 h-3" />
                        <span className="hidden sm:inline">Open</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigate(item.moduleTab)}
                        aria-label={`Open ${item.moduleTab} for ${item.title}`}
                        className="w-9 h-9 rounded-full bg-black/[0.04] dark:bg-white/[0.07] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] flex items-center justify-center text-on-surface transition shrink-0"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {unifiedAgenda.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllAgenda((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full apple-surface-inset hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-xs font-medium text-on-surface-variant hover:text-on-surface transition"
            >
              <span>
                {showAllAgenda ? 'Show less' : `Show all (${unifiedAgenda.length})`}
              </span>
              {showAllAgenda ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </motion.div>

      {/* 3. Row 2: 4 Distinct Apple Live Metric Widgets */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.06, ease: BENTO_EASE }}
        className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4"
      >
        {/* Widget 1: Daily Tasks with Mini 42px SVG Activity Ring */}
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left apple-glass apple-glass-interactive rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 flex flex-col justify-between gap-3 group min-w-0"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.07em] truncate">
              Daily Tasks
            </span>
            <FocusMark active className="w-[18px] h-[18px] text-on-surface shrink-0" />
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="relative w-9 h-9 sm:w-[42px] sm:h-[42px] shrink-0 flex items-center justify-center">
              <svg
                viewBox={`0 0 ${TASK_RING_SIZE} ${TASK_RING_SIZE}`}
                className="w-full h-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx={TASK_RING_SIZE / 2}
                  cy={TASK_RING_SIZE / 2}
                  r={TASK_RING_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={TASK_RING_STROKE}
                  className="text-black/[0.08] dark:text-white/[0.09]"
                />
                <circle
                  cx={TASK_RING_SIZE / 2}
                  cy={TASK_RING_SIZE / 2}
                  r={TASK_RING_RADIUS}
                  fill="none"
                  stroke={taskRatioPercent >= 70 ? 'rgb(var(--success))' : 'rgb(var(--primary-container))'}
                  strokeWidth={TASK_RING_STROKE}
                  strokeLinecap="round"
                  strokeDasharray={TASK_RING_CIRCUMFERENCE}
                  strokeDashoffset={taskRingOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <span className="absolute text-[9px] sm:text-[10px] font-mono font-bold tabular-nums text-on-surface">
                {taskRatioPercent}%
              </span>
            </div>

            <div className="min-w-0">
              <div className="text-lg sm:text-2xl font-semibold text-on-surface tracking-tight tabular-nums leading-none">
                {completedTasks}/{totalTasks}
              </div>
              <span className="text-[11px] text-on-surface-variant block truncate mt-1">
                of daily queue
              </span>
            </div>
          </div>
        </button>

        {/* Widget 2: Career Pipeline with 3-Segment Funnel Bar */}
        <button
          type="button"
          onClick={() => onNavigate('career')}
          className="text-left apple-glass apple-glass-interactive rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 flex flex-col justify-between gap-3 group min-w-0"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.07em] truncate">
              Career
            </span>
            <PipelineMark active className="w-[18px] h-[18px] text-on-surface shrink-0" />
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-lg sm:text-2xl font-semibold text-on-surface tracking-tight tabular-nums leading-none">
                  {activeCareerCount}
                </span>
                <span className="text-[11px] text-on-surface-variant font-medium truncate">
                  active
                </span>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full apple-surface-inset text-on-surface tabular-nums text-[10px] font-semibold shrink-0">
                {interviewCount} {interviewCount === 1 ? 'Interview' : 'Interviews'}
              </span>
            </div>

            {/* Mini 3-Segment Horizontal Funnel Bar (Applied / Assessment / Interview) */}
            <div className="w-full h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden flex gap-0.5">
              {appliedCount > 0 && (
                <div
                  className="h-full bg-tertiary rounded-full"
                  style={{ width: `${(appliedCount / funnelTotal) * 100}%` }}
                  title={`${appliedCount} Applied`}
                />
              )}
              {assessmentCount > 0 && (
                <div
                  className="h-full bg-warning rounded-full"
                  style={{ width: `${(assessmentCount / funnelTotal) * 100}%` }}
                  title={`${assessmentCount} Assessment`}
                />
              )}
              {interviewCount > 0 && (
                <div
                  className="h-full bg-primary-container rounded-full"
                  style={{ width: `${(interviewCount / funnelTotal) * 100}%` }}
                  title={`${interviewCount} Interview`}
                />
              )}
            </div>
          </div>
        </button>

        {/* Widget 3: Dropzone with Live Preview */}
        <button
          type="button"
          onClick={() => onNavigate('dropzone')}
          className="text-left apple-glass apple-glass-interactive rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 flex flex-col justify-between gap-3 group min-w-0"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.07em] truncate">
              Dropzone
            </span>
            <RelayMark active className="w-[18px] h-[18px] text-on-surface shrink-0" />
          </div>

          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg sm:text-2xl font-semibold text-on-surface tracking-tight tabular-nums leading-none">
                  {dropzoneItems.length}
                </span>
                <span className="text-[11px] text-on-surface-variant font-medium">
                  {dropzoneItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full apple-surface-inset text-on-surface-variant tabular-nums text-[10px] font-mono font-semibold shrink-0">
                {pinnedDropsCount} pinned
              </span>
            </div>
            <p className="text-[11px] text-on-surface-variant truncate">
              {latestDrop ? latestDrop.content : 'Cross-device relay ready'}
            </p>
          </div>
        </button>

        {/* Widget 4: Dev Ports with macOS Status LED */}
        <button
          type="button"
          onClick={() => onNavigate('dev')}
          className="text-left apple-glass apple-glass-interactive rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 flex flex-col justify-between gap-3 group min-w-0"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-[0.07em] truncate">
              Dev Ports
            </span>
            <ConsoleMark active className="w-[18px] h-[18px] text-on-surface shrink-0" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  runningServers > 0
                    ? 'bg-success'
                    : 'bg-on-surface-variant/40'
                }`}
              />
              <span className="text-lg sm:text-2xl font-semibold text-on-surface tracking-tight tabular-nums leading-none truncate">
                {runningServers > 0 ? `${runningServers} Live` : 'Standby'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full apple-surface-inset text-on-surface font-semibold">
                :3000
              </span>
              <span className="text-on-surface-variant">
                {runningServers > 0 ? 'Listening' : 'Ready'}
              </span>
            </div>
          </div>
        </button>
      </motion.div>

      {/* 4. Row 3: Cross-Device Dropzone Handoff Strip */}
      {recentDrops.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1, ease: BENTO_EASE }}
          className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <RelayMark active className="w-4 h-4 text-primary-container shrink-0" />
              <span className="text-xs font-semibold text-on-surface truncate">
                Recent Drops
              </span>
              <span className="px-2 py-0.5 rounded-full apple-surface-inset text-[10px] font-mono font-semibold text-on-surface-variant tabular-nums shrink-0">
                {dropzoneItems.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('dropzone')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant hover:text-primary-container transition shrink-0"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {recentDrops.map((item) => {
              const safeHref = /^https?:\/\//i.test(item.content.trim())
                ? item.content.trim()
                : null;
              return (
                <div
                  key={item.id}
                  className="py-2.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full apple-surface-inset text-[10px] font-semibold text-on-surface-variant shrink-0"
                      title={`From ${item.device_source}`}
                    >
                      {item.device_source === 'mobile' ? (
                        <Smartphone className="w-3 h-3 text-primary-container" />
                      ) : (
                        <Monitor className="w-3 h-3" />
                      )}
                      <span>{item.device_source === 'mobile' ? 'Phone' : 'PC'}</span>
                    </span>
                    {safeHref ? (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-on-surface hover:text-primary-container truncate inline-flex items-center gap-1 min-w-0"
                      >
                        <span className="truncate">{item.content}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 text-on-surface-variant" />
                      </a>
                    ) : (
                      <span className="text-xs font-medium text-on-surface truncate">
                        {item.content}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center flex-wrap gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyDrop(item.id, item.content)}
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[10px] font-semibold text-on-surface transition"
                    >
                      {feedbackId === `copy-${item.id}` ? (
                        <>
                          <Check className="w-3 h-3 text-success" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePromoteDropToTask(item.id, item.content)}
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[10px] font-semibold text-on-surface transition"
                    >
                      {feedbackId === `task-${item.id}` ? (
                        <>
                          <Check className="w-3 h-3 text-success" />
                          <span>Added</span>
                        </>
                      ) : (
                        <span>→ Task</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePromoteDropToCareer(item.id, item.content, item.type)}
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[10px] font-semibold text-on-surface transition"
                    >
                      {feedbackId === `career-${item.id}` ? (
                        <>
                          <Check className="w-3 h-3 text-success" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <span>→ Career</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDropzoneItem(item.id)}
                      className="min-w-[32px] min-h-[32px] p-1 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-on-surface-variant hover:text-on-surface transition flex items-center justify-center"
                      title="Delete from Dropzone"
                      aria-label="Delete from Dropzone"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* 5. Row 4: Cashflow Analytics (7 cols) & Weekly Pulse Scorecard (5 cols) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, delay: 0.14, ease: BENTO_EASE }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch"
      >
        {/* Left (7 cols): Interactive Cashflow Capsule Chart with Focus Dimming */}
        <div className="lg:col-span-7 apple-glass rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-semibold text-on-surface tracking-tight">
                Pay Cycle Cashflow ({activeCycleSpan})
              </h3>
              <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                Income vs Expenses across the last 6 pay cycles (in million IDR).
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium self-start sm:self-auto">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-success" />
                <span className="text-success font-semibold">Income</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-primary-container" />
                <span className="text-primary-container font-semibold">Expense</span>
              </div>
            </div>
          </div>

          {transactions.length === 0 ? (
            <div className="h-44 sm:h-52 flex flex-col items-center justify-center p-5 sm:p-6 apple-surface-inset rounded-2xl text-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-black/[0.05] dark:bg-white/[0.07] flex items-center justify-center text-on-surface-variant">
                <BarChart3 className="w-5 h-5 text-on-surface-variant" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-on-surface">No transaction history yet</p>
                <p className="text-xs text-on-surface-variant max-w-sm">
                  Cashflow chart populates automatically as you log income or expense transactions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="mt-1 px-4 py-1.5 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold shadow-sm transition"
              >
                Record First Transaction
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Inline Mobile Readout Strip (replaces cramped floating tooltips on phones) */}
              {mobileFocusMonth && (
                <div className="sm:hidden rounded-2xl apple-surface-inset px-3 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-bold text-on-surface">
                        {mobileFocusMonth.month}
                      </span>
                      {selectedCashflowIdx === null && (
                        <span className="text-[10px] text-on-surface-variant">
                          Tap bar
                        </span>
                      )}
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        mobileFocusMonth.rawIn >= mobileFocusMonth.rawOut
                          ? 'text-success'
                          : 'text-danger'
                      }`}
                    >
                      {isPrivacyMode
                        ? 'Rp •••••••'
                        : `${mobileFocusMonth.rawIn >= mobileFocusMonth.rawOut ? '+' : '-'}Rp ${Math.abs(
                            mobileFocusMonth.rawIn - mobileFocusMonth.rawOut
                          ).toLocaleString('id-ID')}`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-success truncate">
                      In{' '}
                      <strong className="font-semibold">
                        {isPrivacyMode
                          ? 'Rp •••••••'
                          : `Rp ${mobileFocusMonth.rawIn.toLocaleString('id-ID')}`}
                      </strong>
                    </span>
                    <span className="text-primary-container truncate">
                      Out{' '}
                      <strong className="font-semibold">
                        {isPrivacyMode
                          ? 'Rp •••••••'
                          : `Rp ${mobileFocusMonth.rawOut.toLocaleString('id-ID')}`}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

              <div className="relative h-40 sm:h-52 pt-4 px-0.5 sm:px-2">
                {/* Subtle dashed reference gridlines + max scale indicator */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0.5 sm:inset-x-2 top-4 bottom-7 flex flex-col justify-between"
                >
                  <div className="border-t border-dashed border-black/[0.06] dark:border-white/[0.06] relative">
                    <span className="absolute -top-3.5 right-0 text-[9px] font-mono tabular-nums text-on-surface-variant/70">
                      {isPrivacyMode
                        ? '•• jt'
                        : `${maxVal >= 10 ? Math.round(maxVal) : maxVal.toFixed(1)} jt`}
                    </span>
                  </div>
                  <div className="border-t border-dashed border-black/[0.06] dark:border-white/[0.06]" />
                  <div className="border-t border-dashed border-black/[0.06] dark:border-white/[0.06]" />
                  <div />
                </div>

                <div className="relative z-10 h-full flex items-end justify-between gap-1.5 sm:gap-4">
                  {cashflowMonths.map((m, idx) => {
                    const inHeight = `${Math.max(5, (m.in / maxVal) * 100)}%`;
                    const outHeight = `${Math.max(5, (m.out / maxVal) * 100)}%`;
                    const isFirst = idx === 0;
                    const isLast = idx === cashflowMonths.length - 1;
                    const isSelected = selectedCashflowIdx === idx;
                    const isMobileActive = mobileDisplayIdx === idx;
                    const isDimmed = activeFocusIdx !== null && activeFocusIdx !== idx;

                    return (
                      <button
                        key={m.month}
                        type="button"
                        onMouseEnter={() => setHoveredCashflowIdx(idx)}
                        onMouseLeave={() => setHoveredCashflowIdx(null)}
                        onClick={() => setSelectedCashflowIdx((prev) => (prev === idx ? null : idx))}
                        aria-pressed={isSelected}
                        aria-label={`${m.month} cashflow`}
                        className={`flex-1 flex flex-col items-center gap-1.5 sm:gap-2 h-full justify-end group relative cursor-pointer transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded-xl ${
                          isDimmed ? 'opacity-35' : 'opacity-100'
                        }`}
                      >
                        {/* Floating Space-Black Frosted Tooltip (Desktop / Tablet only) */}
                        <div
                          className={`hidden sm:flex absolute -top-20 pointer-events-none transition-all duration-200 z-30 flex-col ${
                            isFirst
                              ? 'left-1/2 -translate-x-1/2 items-center'
                              : isLast
                              ? 'left-1/2 -translate-x-1/2 items-center'
                              : 'left-1/2 -translate-x-1/2 items-center'
                          } ${
                            isSelected
                              ? 'opacity-100 -translate-y-1'
                              : 'opacity-0 group-hover:opacity-100 group-hover:-translate-y-1'
                          }`}
                        >
                          <div className="bg-[#121216]/95 text-white text-[10px] py-2 px-3 rounded-2xl shadow-2xl border border-white/[0.12] whitespace-nowrap flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-3 font-semibold pb-1 border-b border-white/15">
                              <span className="font-mono font-bold text-primary-container">
                                {m.month}
                              </span>
                              <span
                                className={`font-mono tabular-nums ${
                                  m.rawIn >= m.rawOut ? 'text-success' : 'text-danger'
                                }`}
                              >
                                {isPrivacyMode
                                  ? 'Rp •••••••'
                                  : `${m.rawIn >= m.rawOut ? '+' : '-'}Rp ${Math.abs(
                                      m.rawIn - m.rawOut
                                    ).toLocaleString('id-ID')}`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 font-mono tabular-nums">
                              <span className="w-1.5 h-1.5 rounded-full bg-success shrink-0" />
                              <span className="text-white/75">In:</span>
                              <span className="font-medium text-white">
                                {isPrivacyMode
                                  ? 'Rp •••••••'
                                  : `Rp ${m.rawIn.toLocaleString('id-ID')}`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 font-mono tabular-nums">
                              <span className="w-1.5 h-1.5 rounded-full bg-primary-container shrink-0" />
                              <span className="text-white/75">Out:</span>
                              <span className="font-medium text-white">
                                {isPrivacyMode
                                  ? 'Rp •••••••'
                                  : `Rp ${m.rawOut.toLocaleString('id-ID')}`}
                              </span>
                            </div>
                          </div>
                          <div className="w-2 h-2 bg-[#121216] rotate-45 -mt-1 border-r border-b border-white/[0.12]" />
                        </div>

                        <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-full">
                          {/* In Bar (Apple Emerald) */}
                          <div
                            style={{ height: inHeight }}
                            className="w-2.5 sm:w-3.5 bg-success rounded-full group-hover:brightness-110 transition-[height,filter] duration-300"
                          />
                          {/* Out Bar (Apple System Blue / Accent) */}
                          <div
                            style={{ height: outHeight }}
                            className="w-2.5 sm:w-3.5 bg-primary-container rounded-full group-hover:brightness-110 transition-[height,filter] duration-300"
                          />
                        </div>
                        <span
                          className={`text-[10px] sm:text-[11px] font-mono px-1.5 py-0.5 rounded-md transition-colors ${
                            isSelected || isMobileActive
                              ? 'bg-black/[0.06] dark:bg-white/[0.10] text-on-surface font-semibold sm:bg-transparent sm:dark:bg-transparent'
                              : 'text-on-surface-variant font-medium group-hover:text-on-surface'
                          } ${isSelected ? 'sm:!bg-black/[0.06] sm:dark:!bg-white/[0.10] sm:text-on-surface sm:font-semibold' : ''}`}
                        >
                          {m.month}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right (5 cols): Weekly Pulse Scorecard */}
        <div className="lg:col-span-5">
          <WeeklyPulseCard onNavigate={onNavigate} />
        </div>
      </motion.div>
    </div>
  );
}
