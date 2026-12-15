'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTaskStore } from '@/stores/useTaskStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { useCareerStore } from '@/stores/useCareerStore';
import { computeWeeklyPulse, formatShortDateRange } from '@/lib/weekly-pulse';
import { formatMaskedCurrency } from '@/lib/privacy-utils';
import {
  Activity,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Wallet,
} from 'lucide-react';

interface WeeklyPulseCardProps {
  onNavigate: (tab: string) => void;
}

const RING_SIZE = 76;
const RING_STROKE = 6.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function WeeklyPulseCard({ onNavigate }: WeeklyPulseCardProps) {
  const tasks = useTaskStore((s) => s.tasks);
  const habits = useHabitStore((s) => s.habits);
  const transactions = useFinanceStore((s) => s.transactions);
  const isPrivacyMode = useFinanceStore((s) => s.isPrivacyMode);
  const careerItems = useCareerStore((s) => s.items);

  const [isExpanded, setIsExpanded] = useState(false);

  const pulse = useMemo(
    () =>
      computeWeeklyPulse({
        tasks,
        habits,
        transactions,
        careerItems,
      }),
    [tasks, habits, transactions, careerItems]
  );

  const clampedScore = Math.max(0, Math.min(100, pulse.score));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - clampedScore / 100);
  const ringStrokeColor =
    clampedScore >= 75
      ? 'rgb(var(--success))'
      : clampedScore >= 45
      ? 'rgb(var(--primary-container))'
      : 'rgb(var(--warning))';

  const pillarCards = [
    {
      key: 'tasks',
      label: 'Tasks',
      tab: 'tasks',
      icon: CheckCircle2,
      score: pulse.pillars.tasks.score,
      accentDot: 'bg-success',
      accentBar: 'bg-success',
      iconColor: 'text-success',
      metric: `${pulse.pillars.tasks.completedCount} selesai`,
      sub: `${pulse.pillars.tasks.openDailyFocusCount} focus terbuka`,
    },
    {
      key: 'habits',
      label: 'Habits',
      tab: 'tasks',
      icon: Flame,
      score: pulse.pillars.habits.score,
      accentDot: 'bg-warning',
      accentBar: 'bg-warning',
      iconColor: 'text-warning',
      metric: `${pulse.pillars.habits.checkedInToday}/${pulse.pillars.habits.activeCount} hari ini`,
      sub: `Top streak ${pulse.pillars.habits.topStreak}d`,
    },
    {
      key: 'finance',
      label: 'Cashflow',
      tab: 'finance',
      icon: Wallet,
      score: pulse.pillars.finance.score,
      accentDot: 'bg-primary-container',
      accentBar: 'bg-primary-container',
      iconColor: 'text-primary-container',
      metric: isPrivacyMode
        ? 'Rp •••••••'
        : `${pulse.pillars.finance.netCashflow >= 0 ? '+' : '-'}${formatMaskedCurrency(
            Math.abs(pulse.pillars.finance.netCashflow),
            false
          )}`,
      sub: `${pulse.pillars.finance.txCount} transaksi`,
    },
    {
      key: 'career',
      label: 'Career',
      tab: 'career',
      icon: Briefcase,
      score: pulse.pillars.career.score,
      accentDot: 'bg-tertiary',
      accentBar: 'bg-tertiary',
      iconColor: 'text-tertiary',
      metric: `${pulse.pillars.career.appliedThisWeek} lamaran baru`,
      sub:
        pulse.pillars.career.urgentFollowUps > 0
          ? `${pulse.pillars.career.urgentFollowUps} perlu follow-up`
          : `${pulse.pillars.career.interviewsActive} assessment/interview`,
    },
  ];

  return (
    <div className="apple-glass rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-3.5 sm:gap-4 h-full">
      {/* Header + SVG Circular Activity Ring */}
      <div className="flex items-start sm:items-center gap-3 sm:gap-3.5">
        {/* Apple Health / Fitness Activity Ring */}
        <div className="relative w-16 h-16 sm:w-[76px] sm:h-[76px] shrink-0 flex items-center justify-center">
          <svg
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            className="w-full h-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth={RING_STROKE}
              className="text-black/[0.07] dark:text-white/[0.08]"
            />
            <motion.circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              initial={{ strokeDashoffset: RING_CIRCUMFERENCE }}
              animate={{ strokeDashoffset }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
            <span className="text-base sm:text-lg font-bold tracking-tight tabular-nums text-on-surface">
              {pulse.score}
            </span>
            <span className="mt-0.5 text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-black/[0.06] dark:bg-white/[0.09] text-on-surface-variant">
              {pulse.grade}
            </span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Activity className="w-3.5 h-3.5 text-primary-container shrink-0" />
              <h3 className="text-sm font-semibold text-on-surface tracking-tight truncate">
                Weekly Pulse
              </h3>
            </div>

            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="inline-flex items-center gap-1 min-h-[32px] px-2.5 sm:px-3 py-1 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-xs font-medium text-on-surface transition shrink-0"
            >
              <span>{isExpanded ? 'Ringkas' : 'Detail'}</span>
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <span className="inline-block text-[11px] font-mono text-on-surface-variant apple-surface-inset px-2.5 py-0.5 rounded-full tabular-nums whitespace-nowrap">
            {formatShortDateRange(pulse.startDate, pulse.endDate)}
          </span>

          <p className="hidden sm:block text-xs text-on-surface-variant leading-relaxed">
            {pulse.headline}
          </p>
        </div>
      </div>

      {/* Full-width headline on mobile so copy never truncates prematurely */}
      <p className="sm:hidden text-xs text-on-surface-variant leading-relaxed">
        {pulse.headline}
      </p>

      {/* 4-Pillar Tactile Micro-Cards (2x2 in Bento slot, responsive) */}
      <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2 sm:gap-2.5">
        {pillarCards.map((p) => {
          const Icon = p.icon;
          const pct = Math.min(100, Math.round((p.score / 25) * 100));
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => onNavigate(p.tab)}
              className="text-left p-2.5 sm:p-3 rounded-2xl apple-surface-inset hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition space-y-2 group min-w-0"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-variant group-hover:text-on-surface transition-colors min-w-0">
                  <Icon className={`w-3.5 h-3.5 ${p.iconColor} shrink-0`} />
                  <span className="truncate">{p.label}</span>
                </span>
                <span className="text-[11px] font-mono font-semibold tabular-nums text-on-surface-variant shrink-0">
                  {p.score}/25
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full ${p.accentBar} transition-all duration-300`}
                  style={{ width: `${Math.max(4, pct)}%` }}
                />
              </div>

              {isExpanded ? (
                <div className="space-y-0.5 pt-0.5">
                  <span className="text-xs font-semibold text-on-surface block truncate tabular-nums">
                    {p.metric}
                  </span>
                  <span className="text-[10px] text-on-surface-variant block truncate">
                    {p.sub}
                  </span>
                </div>
              ) : (
                <span className="text-[11px] font-medium text-on-surface block truncate tabular-nums">
                  {p.metric}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Expandable Highlights Strip */}
      <AnimatePresence initial={false}>
        {isExpanded && pulse.highlights.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-wrap gap-1.5">
              {pulse.highlights.map((hl, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full apple-surface-inset text-[11px] text-on-surface-variant font-medium"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-container shrink-0" />
                  <span>
                    {isPrivacyMode ? hl.replace(/Rp\s[\d.,]+/g, 'Rp •••••••') : hl}
                  </span>
                </span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
