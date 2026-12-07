'use client';

import React, { useState } from 'react';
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
} from 'lucide-react';
import { computeBudgetProgress } from '@/lib/budget-utils';
import { getUnifiedAgenda } from '@/lib/agenda-utils';

interface DashboardCockpitProps {
  onNavigate: (tab: string) => void;
  onOpenCommand?: () => void;
  onOpenFinanceAction?: (txType: 'transfer' | 'income') => void;
}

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

  const budgetProgress = React.useMemo(() => {
    if (!budgetPlan) return null;
    return computeBudgetProgress(budgetPlan, transactions);
  }, [budgetPlan, transactions]);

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

  const handlePromoteDropToCareer = (id: string, content: string, type: 'text' | 'link' | 'code') => {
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

  const activeCareerCount = careerItems.filter(
    (i) => i.stage !== 'rejected' && i.stage !== 'offer'
  ).length;
  const interviewCount = careerItems.filter((i) => i.stage === 'interview').length;

  const totalBalance = wallets.reduce((acc, w) => acc + w.balance, 0);
  const activeWallet = wallets.find((w) => w.id === activeWalletId) || wallets[0];

  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const totalTasks = tasks.length;
  const taskRatioPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const runningServers = projects.filter((p) => p.serverState === 'running').length;
  const pinnedDropsCount = dropzoneItems.filter((d) => d.is_pinned).length;

  // Monthly cashflow calculation from real transactions
  const { cashflowMonths, maxVal } = React.useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const last6Months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      return {
        year: d.getFullYear(),
        monthIndex: d.getMonth(),
        label: monthNames[d.getMonth()],
      };
    });

    const months = last6Months.map((m) => {
      const txInMonth = transactions.filter((t) => {
        const td = new Date(t.transaction_date);
        return td.getFullYear() === m.year && td.getMonth() === m.monthIndex;
      });
      const income = txInMonth.filter((t) => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
      const expense = txInMonth.filter((t) => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
      return {
        month: m.label,
        in: income / 1_000_000,
        out: expense / 1_000_000,
        rawIn: income,
        rawOut: expense,
      };
    });

    const max = Math.max(1, ...months.map((m) => Math.max(m.in, m.out)));
    return { cashflowMonths: months, maxVal: max };
  }, [transactions]);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* 1. Compact Greeting & Live Summary */}
      <MorningBriefingCard onNavigate={onNavigate} />

      {/* 2. Unified Hero Financial Bento Card (Action-First Above the Fold) */}
      <div className="bg-surface-container-lowest rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-outline shadow-bento space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                <VaultMark active className="w-4 h-4 text-on-surface shrink-0" />
                Total Balance
              </span>
              <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-semibold text-on-surface-variant tabular-nums">
                {wallets.length} {wallets.length === 1 ? 'Wallet' : 'Wallets'}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success">
                <TrendingUp className="w-3 h-3 shrink-0" />
                Liquid
              </span>
            </div>

            <div className="mt-2 flex items-center gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0">
                {isPrivacyMode ? (
                  <span className="text-2xl sm:text-3xl font-bold font-sans tabular-nums text-on-surface tracking-tight">
                    Rp •••••••
                  </span>
                ) : (
                  <>
                    <span className="text-sm font-bold text-on-surface-variant">Rp</span>
                    <span className="text-2xl sm:text-3xl font-bold font-sans tabular-nums text-on-surface tracking-tight truncate">
                      {totalBalance.toLocaleString('id-ID')}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={togglePrivacyMode}
                aria-label={isPrivacyMode ? 'Reveal balance' : 'Hide balance'}
                className="p-2 rounded-full hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                title={isPrivacyMode ? 'Reveal balance' : 'Hide balance'}
              >
                {isPrivacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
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

        {/* Integrated Safe-to-Spend Daily Allowance */}
        {budgetProgress && (
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="w-full text-left bg-surface-container-low hover:bg-surface-container/70 rounded-xl p-3 sm:p-3.5 border border-outline transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  budgetProgress.remainingToday >= 0
                    ? 'bg-success-container text-success'
                    : 'bg-danger-container text-danger'
                }`}
              >
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-on-surface">Safe to Spend Today</span>
                  <span className="px-2 py-0.5 rounded-full bg-surface-container-lowest border border-outline text-[10px] font-semibold text-on-surface-variant tabular-nums">
                    {budgetProgress.timeline.daysRemaining}d to payday
                  </span>
                </div>
                <p className="text-[11px] text-on-surface-variant mt-0.5 tabular-nums">
                  Daily limit Rp {budgetProgress.dailyAllowanceToday.toLocaleString('id-ID')} • Spent Rp{' '}
                  {budgetProgress.todaySpent.toLocaleString('id-ID')}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-outline shrink-0">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-on-surface-variant sm:hidden">
                Remaining
              </span>
              <span
                className={`text-sm sm:text-base font-bold font-sans tabular-nums ${
                  budgetProgress.remainingToday >= 0 ? 'text-success' : 'text-danger'
                }`}
              >
                {isPrivacyMode
                  ? 'Rp •••••••'
                  : `Rp ${budgetProgress.remainingToday.toLocaleString('id-ID')}`}
              </span>
            </div>
          </button>
        )}

        {/* Quick Finance Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => triggerFinanceAction('transfer')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-surface-container hover:bg-surface-container-high border border-outline text-on-surface text-xs font-semibold transition active:scale-95"
            >
              <Send className="w-3.5 h-3.5 text-primary-container" />
              <span>Transfer</span>
            </button>
            <button
              type="button"
              onClick={() => triggerFinanceAction('income')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-inverse-surface dark:bg-primary-container hover:bg-black dark:hover:bg-primary text-inverse-on-surface dark:text-white text-xs font-semibold shadow-sm transition active:scale-95"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Top Up</span>
            </button>
          </div>
          {activeWallet && (
            <span className="text-[11px] text-on-surface-variant font-medium tabular-nums truncate">
              Primary: <strong className="text-on-surface">{activeWallet.name}</strong> ••••{' '}
              {activeWallet.account_number || '8492'}
            </span>
          )}
        </div>
      </div>

      {/* 3. Today's Agenda & Upcoming Milestones (Promoted Above Module Stats for Mobile) */}
      <div className="bg-surface-container-lowest rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-outline shadow-bento space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-primary-container shrink-0" />
            <h3 className="text-sm font-bold text-on-surface truncate">
              Today&apos;s Agenda &amp; Milestones
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-bold text-on-surface-variant tabular-nums shrink-0">
              {unifiedAgenda.length}
            </span>
          </div>
          <span className="hidden sm:inline text-xs text-on-surface-variant font-mono whitespace-nowrap shrink-0">
            WIB
          </span>
        </div>

        {unifiedAgenda.length === 0 ? (
          <div className="p-5 rounded-xl bg-surface-container-low border border-dashed border-outline text-center flex flex-col items-center justify-center gap-1.5">
            <Calendar className="w-5 h-5 text-on-surface-variant" />
            <p className="text-xs font-semibold text-on-surface">No urgent milestones scheduled</p>
            <p className="text-[11px] text-on-surface-variant max-w-md">
              Scheduled interviews, assessment deadlines, bills due within 7 days, and P1/Daily Focus tasks appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
            {unifiedAgenda.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-surface-container-low border border-outline flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap shrink-0 ${item.badgeColor}`}
                    >
                      {item.badge}
                    </span>
                    <span className="text-xs text-on-surface-variant tabular-nums font-medium whitespace-nowrap shrink-0">
                      {item.isToday ? 'Today' : item.dateKey}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-on-surface leading-snug truncate">
                    {item.title}
                  </h4>
                  <p className="text-xs text-on-surface-variant line-clamp-2">{item.subtitle}</p>
                </div>
                <div className="flex items-center justify-end">
                  {item.actionUrl ? (
                    <a
                      href={item.actionUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-inverse-surface dark:bg-primary-container text-inverse-on-surface dark:text-white text-xs font-semibold hover:bg-black dark:hover:bg-primary transition active:scale-95 shadow-sm"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Open Link</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate(item.moduleTab)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1 min-h-[36px] px-3.5 py-1.5 rounded-full bg-surface-container-lowest border border-outline hover:bg-surface-container-high text-on-surface text-xs font-semibold transition"
                    >
                      <span>View Details</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Compact 2x2 / 4x1 Module Summary Grid (No redundant Open X footers) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Stat 1: Career Pipeline */}
        <button
          type="button"
          onClick={() => onNavigate('career')}
          className="text-left bg-surface-container-lowest rounded-2xl p-3.5 sm:p-4 border border-outline hover:border-outline-variant shadow-bento hover:shadow-bentoHover transition-all group flex flex-col justify-between gap-2.5"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider truncate">
              Career
            </span>
            <PipelineMark active className="w-[18px] h-[18px] text-on-surface shrink-0" />
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-bold text-on-surface font-sans tabular-nums">
                {activeCareerCount}
              </span>
              <span className="text-[11px] text-on-surface-variant font-medium truncate">active</span>
            </div>
            <span className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded-md bg-primary-fixed text-on-primary-fixed-variant tabular-nums text-[10px] font-bold">
              {interviewCount} {interviewCount === 1 ? 'Interview' : 'Interviews'}
            </span>
          </div>
        </button>

        {/* Stat 2: Daily Tasks */}
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left bg-surface-container-lowest rounded-2xl p-3.5 sm:p-4 border border-outline hover:border-outline-variant shadow-bento hover:shadow-bentoHover transition-all group flex flex-col justify-between gap-2.5"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider truncate">
              Daily Tasks
            </span>
            <FocusMark active className="w-[18px] h-[18px] text-on-surface shrink-0" />
          </div>
          <div className="w-full">
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-bold text-on-surface font-sans tabular-nums">
                {completedTasks}/{totalTasks}
              </span>
              <span className="text-[11px] text-on-surface-variant font-medium truncate">
                {taskRatioPercent}%
              </span>
            </div>
            <div className="mt-2 w-full bg-surface-container-high h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-primary-container h-full rounded-full transition-all duration-500"
                style={{ width: `${taskRatioPercent}%` }}
              />
            </div>
          </div>
        </button>

        {/* Stat 3: Dropzone */}
        <button
          type="button"
          onClick={() => onNavigate('dropzone')}
          className="text-left bg-surface-container-lowest rounded-2xl p-3.5 sm:p-4 border border-outline hover:border-outline-variant shadow-bento hover:shadow-bentoHover transition-all group flex flex-col justify-between gap-2.5"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider truncate">
              Dropzone
            </span>
            <RelayMark active className="w-[18px] h-[18px] text-on-surface shrink-0" />
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-bold text-on-surface font-sans tabular-nums">
                {dropzoneItems.length}
              </span>
              <span className="text-[11px] text-on-surface-variant font-medium truncate">
                {dropzoneItems.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            <span className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant tabular-nums text-[10px] font-semibold">
              {pinnedDropsCount} pinned
            </span>
          </div>
        </button>

        {/* Stat 4: Dev Ports */}
        <button
          type="button"
          onClick={() => onNavigate('dev')}
          className="text-left bg-surface-container-lowest rounded-2xl p-3.5 sm:p-4 border border-outline hover:border-outline-variant shadow-bento hover:shadow-bentoHover transition-all group flex flex-col justify-between gap-2.5"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider truncate">
              Dev Ports
            </span>
            <ConsoleMark active className="w-[18px] h-[18px] text-on-surface shrink-0" />
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-bold text-on-surface font-sans tabular-nums">
                {runningServers > 0 ? `${runningServers} Live` : 'Standby'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1 font-mono text-[10px]">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-surface-container text-on-surface font-semibold">
                :3000
              </span>
              <span className="text-on-surface-variant">
                {runningServers > 0 ? 'Listening' : 'Ready'}
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* 5. Cross-Device Dropzone Handoff Strip */}
      {recentDrops.length > 0 && (
        <div className="bg-surface-container-lowest rounded-2xl p-3.5 sm:p-4 border border-outline shadow-bento space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <RelayMark active className="w-4 h-4 text-primary-container shrink-0" />
              <span className="text-xs font-bold text-on-surface truncate">
                Recent Drops
              </span>
              <span className="px-1.5 py-0.5 rounded-md bg-surface-container text-[10px] font-bold text-on-surface-variant tabular-nums shrink-0">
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

          <div className="divide-y divide-outline max-h-[240px] overflow-y-auto scroll-container bento-fade-mask">
            {recentDrops.map((item) => {
              const safeHref = /^https?:\/\//i.test(item.content.trim())
                ? item.content.trim()
                : null;
              return (
                <div
                  key={item.id}
                  className="py-2 first:pt-0.5 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-surface-container text-[10px] font-semibold text-on-surface-variant shrink-0"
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
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-[10px] font-semibold text-on-surface transition"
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
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-[10px] font-semibold text-on-surface transition"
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
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-[10px] font-semibold text-on-surface transition"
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
                      className="min-w-[32px] min-h-[32px] p-1 rounded-full hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition flex items-center justify-center"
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
        </div>
      )}

      {/* 6. Cashflow Capsule Chart & Active Debit Card Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Module A: Cashflow Capsule Bars (Col span 7) */}
        <div className="lg:col-span-7 bg-surface-container-lowest rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-outline shadow-bento space-y-4 sm:space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-on-surface">Monthly Cashflow</h3>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Income vs Expenses across the last 6 months (in million IDR).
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

          {/* Capsule Chart Graphic */}
          {transactions.length === 0 ? (
            <div className="h-44 sm:h-48 flex flex-col items-center justify-center p-4 sm:p-6 bg-surface-container-low rounded-2xl border border-dashed border-outline text-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant">
                <BarChart3 className="w-5 h-5 text-on-surface-variant" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-on-surface">No transaction history yet</p>
                <p className="text-xs text-on-surface-variant max-w-sm">
                  Cashflow chart populates automatically as you log income or expense transactions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="mt-1 px-4 py-1.5 rounded-full bg-inverse-surface dark:bg-primary-container hover:bg-black dark:hover:bg-primary text-inverse-on-surface dark:text-white text-xs font-semibold shadow-sm transition"
              >
                Record First Transaction
              </button>
            </div>
          ) : (
            <div className="h-44 sm:h-48 flex items-end justify-between gap-1.5 sm:gap-4 pt-3 sm:pt-4 px-1 sm:px-2">
              {cashflowMonths.map((m, idx) => {
                const inHeight = `${Math.max(4, (m.in / maxVal) * 100)}%`;
                const outHeight = `${Math.max(4, (m.out / maxVal) * 100)}%`;
                const isFirst = idx === 0;
                const isLast = idx === cashflowMonths.length - 1;
                const isSelected = selectedCashflowIdx === idx;

                return (
                  <div
                    key={idx}
                    onClick={() => setSelectedCashflowIdx((prev) => (prev === idx ? null : idx))}
                    className="flex-1 flex flex-col items-center gap-1.5 sm:gap-2 h-full justify-end group relative cursor-pointer"
                  >
                    {/* Floating Interactive Tooltip */}
                    <div
                      className={`absolute -top-20 pointer-events-none transition-all duration-200 z-30 flex flex-col ${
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
                      <div className="bg-zinc-900 dark:bg-zinc-950 text-white text-[10px] py-1.5 px-2.5 rounded-xl shadow-xl border border-white/10 dark:border-primary-container/30 whitespace-nowrap flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-3 font-semibold pb-1 border-b border-white/15">
                          <span className="font-bold text-primary-container">{m.month}</span>
                          <span className={`tabular-nums ${m.rawIn >= m.rawOut ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {m.rawIn >= m.rawOut ? '+' : ''}Rp {(m.rawIn - m.rawOut).toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="w-1.5 h-1.5 rounded-full bg-success shrink-0" />
                          <span className="text-white/80">In:</span>
                          <span className="font-medium text-white">Rp {m.rawIn.toLocaleString('id-ID')}</span>
                        </div>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary-container shrink-0" />
                          <span className="text-white/80">Out:</span>
                          <span className="font-medium text-white">Rp {m.rawOut.toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                      <div
                        className={`w-2 h-2 bg-zinc-900 dark:bg-zinc-950 rotate-45 -mt-1 ${
                          isFirst ? 'ml-3 sm:ml-0' : isLast ? 'mr-3 sm:mr-0' : ''
                        }`}
                      />
                    </div>

                    <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-full">
                      {/* In Bar (Success) */}
                      <div
                        style={{ height: inHeight }}
                        className="w-2.5 sm:w-3.5 bg-success rounded-full transition-all duration-300 group-hover:brightness-110 group-hover:scale-y-[1.03]"
                      />
                      {/* Out Bar (Primary) */}
                      <div
                        style={{ height: outHeight }}
                        className="w-2.5 sm:w-3.5 bg-primary-container rounded-full transition-all duration-300 group-hover:brightness-110 group-hover:scale-y-[1.03]"
                      />
                    </div>
                    <span className="text-[10px] sm:text-[11px] font-mono text-on-surface-variant font-medium group-hover:text-on-surface transition-colors">
                      {m.month}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Module B: Active Debit Card & Quick Action (Col span 5) */}
        <div className="lg:col-span-5 bg-surface-container-lowest rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-outline shadow-bento space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-on-surface">Active Card</h3>
            <span className="text-[10px] font-mono uppercase bg-surface-container px-2 py-0.5 rounded-full text-on-surface-variant font-semibold">
              Primary Wallet
            </span>
          </div>

          {/* Realistic Virtual Card */}
          <div
            className="p-4 sm:p-5 rounded-2xl text-white ring-1 ring-inset ring-white/[0.08] shadow-[0_10px_25px_-5px_rgba(0,0,0,0.12),0_4px_10px_-4px_rgba(0,0,0,0.08)] dark:shadow-[0_16px_32px_-8px_rgba(0,0,0,0.6),0_4px_12px_-2px_rgba(0,0,0,0.4)] space-y-3.5 sm:space-y-4"
            style={{
              background: activeWallet?.color
                ? `linear-gradient(135deg, ${activeWallet.color}, #18181B)`
                : 'linear-gradient(135deg, #0066CC, #003E8A)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs tracking-wider text-white/95 uppercase">
                {activeWallet?.name || 'BANK BCA'}
              </span>
              <CreditCard className="w-5 h-5 text-white/90" />
            </div>

            <div className="pt-2 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] text-white/80 block uppercase font-medium tracking-wider truncate">
                  {activeWallet?.card_label || 'MAIN BALANCE'}
                </span>
                <span className="text-lg sm:text-xl font-bold tabular-nums tracking-tight text-white block truncate">
                  {isPrivacyMode ? 'Rp •••••••' : `Rp ${(activeWallet?.balance || 0).toLocaleString('id-ID')}`}
                </span>
              </div>
              <button
                type="button"
                onClick={togglePrivacyMode}
                aria-label={isPrivacyMode ? 'Reveal balance' : 'Hide balance'}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                title={isPrivacyMode ? 'Reveal balance' : 'Hide balance'}
              >
                {isPrivacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 text-xs tabular-nums text-white/90">
              <span>•••• {activeWallet?.account_number || '8492'}</span>
              <span>{activeWallet?.expiry || '11/28'}</span>
            </div>
          </div>

          {/* Quick Transaction Action Pills */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => triggerFinanceAction('transfer')}
              className="flex items-center justify-center gap-1.5 min-h-[40px] py-2 px-3 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold transition"
            >
              <Send className="w-3.5 h-3.5 text-primary-container" />
              <span>Transfer</span>
            </button>
            <button
              type="button"
              onClick={() => triggerFinanceAction('income')}
              className="flex items-center justify-center gap-1.5 min-h-[40px] py-2 px-3 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold transition"
            >
              <PlusCircle className="w-3.5 h-3.5 text-success" />
              <span>Top Up</span>
            </button>
          </div>
        </div>
      </div>

      {/* 5. Weekly Pulse Scorecard */}
      <WeeklyPulseCard onNavigate={onNavigate} />
    </div>
  );
}
