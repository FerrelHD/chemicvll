'use client';

import React, { useMemo, useState } from 'react';
import { useTaskStore } from '@/stores/useTaskStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { useCareerStore } from '@/stores/useCareerStore';
import { computeWeeklyPulse } from '@/lib/weekly-pulse';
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

  const pillarCards = [
    {
      key: 'tasks',
      label: 'Tasks',
      tab: 'tasks',
      icon: CheckCircle2,
      score: pulse.pillars.tasks.score,
      metric: `${pulse.pillars.tasks.completedCount} selesai`,
      sub: `${pulse.pillars.tasks.openDailyFocusCount} focus terbuka`,
    },
    {
      key: 'habits',
      label: 'Habits',
      tab: 'tasks',
      icon: Flame,
      score: pulse.pillars.habits.score,
      metric: `${pulse.pillars.habits.checkedInToday}/${pulse.pillars.habits.activeCount} hari ini`,
      sub: `Top streak ${pulse.pillars.habits.topStreak}d`,
    },
    {
      key: 'finance',
      label: 'Cashflow',
      tab: 'finance',
      icon: Wallet,
      score: pulse.pillars.finance.score,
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
      metric: `${pulse.pillars.career.appliedThisWeek} lamaran baru`,
      sub:
        pulse.pillars.career.urgentFollowUps > 0
          ? `${pulse.pillars.career.urgentFollowUps} perlu follow-up`
          : `${pulse.pillars.career.interviewsActive} assessment/interview`,
    },
  ];

  return (
    <div className="bg-surface-container-lowest rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-outline shadow-bento space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-primary-fixed flex items-center justify-center text-primary-container shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-on-surface">Weekly Pulse</h3>
              <span className="text-[10px] font-mono text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-full">
                {pulse.startDate} → {pulse.endDate}
              </span>
            </div>
            <p className="text-xs text-on-surface-variant truncate mt-0.5">{pulse.headline}</p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary-container/15 border border-primary-container/30 text-primary-container">
            <span className="text-sm font-extrabold tabular-nums">{pulse.score}</span>
            <span className="text-[11px] font-semibold opacity-80">/100</span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-primary-container text-white ml-0.5">
              {pulse.grade}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-xs font-semibold text-on-surface transition"
          >
            <span>{isExpanded ? 'Ringkas' : 'Detail'}</span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 4-Pillar Scorecard Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {pillarCards.map((p) => {
          const Icon = p.icon;
          const pct = Math.min(100, Math.round((p.score / 25) * 100));
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => onNavigate(p.tab)}
              className="text-left p-3 rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline/70 transition space-y-2 group"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-variant group-hover:text-on-surface">
                  <Icon className="w-3.5 h-3.5 text-primary-container shrink-0" />
                  <span>{p.label}</span>
                </span>
                <span className="text-[11px] font-bold tabular-nums text-primary-container">
                  {p.score}/25
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary-container transition-all duration-300"
                  style={{ width: `${Math.max(4, pct)}%` }}
                />
              </div>
              {isExpanded ? (
                <div className="space-y-0.5 pt-0.5">
                  <span className="text-xs font-bold text-on-surface block truncate tabular-nums">
                    {p.metric}
                  </span>
                  <span className="text-[10px] text-on-surface-variant block truncate">
                    {p.sub}
                  </span>
                </div>
              ) : (
                <span className="text-[11px] font-semibold text-on-surface block truncate tabular-nums">
                  {p.metric}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {isExpanded && pulse.highlights.length > 0 && (
        <div className="pt-2 border-t border-outline/40 flex flex-wrap gap-2">
          {pulse.highlights.map((hl, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-[11px] text-on-surface-variant font-medium"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-primary-container shrink-0" />
              <span>{hl}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
