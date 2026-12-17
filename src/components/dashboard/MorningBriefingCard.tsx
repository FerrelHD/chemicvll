'use client';

import React, { useMemo } from 'react';
import { useCareerStore } from '@/stores/useCareerStore';
import { useTaskStore } from '@/stores/useTaskStore';
import { useDevStore } from '@/stores/useDevStore';
import { BriefingMark } from '@/components/icons/ChemicIcons';
import { Sun, CloudSun, Moon, CheckCircle2, Briefcase, Terminal } from 'lucide-react';

interface MorningBriefingCardProps {
  onNavigate?: (tab: string) => void;
  onOpenQuickCapture?: () => void;
  onOpenCommand?: () => void;
}

export function MorningBriefingCard({ onNavigate }: MorningBriefingCardProps) {
  const careerItems = useCareerStore((state) => state.items);
  const tasks = useTaskStore((state) => state.tasks);
  const projects = useDevStore((state) => state.projects);

  const now = new Date();
  const hour = now.getHours();

  let greetingText = 'Good Morning';
  let TimeIcon = Sun;
  let iconColor = 'text-warning';
  if (hour >= 12 && hour < 17) {
    greetingText = 'Good Afternoon';
    TimeIcon = CloudSun;
    iconColor = 'text-primary-container';
  } else if (hour >= 17 || hour < 4) {
    greetingText = 'Good Evening';
    TimeIcon = Moon;
    iconColor = 'text-tertiary';
  }

  const dateFormatted = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const timeFormatted = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const pendingTasksCount = useMemo(
    () => tasks.filter((t) => t.status !== 'done').length,
    [tasks]
  );

  const activeInterviewsCount = useMemo(
    () => careerItems.filter((i) => i.stage === 'interview').length,
    [careerItems]
  );

  const runningServersCount = useMemo(
    () => projects.filter((p) => p.serverState === 'running').length,
    [projects]
  );

  const hasAnySignal =
    pendingTasksCount > 0 || activeInterviewsCount > 0 || runningServersCount > 0;

  return (
    <div className="pt-0.5 pb-1 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-on-surface-variant text-[11px] font-semibold uppercase tracking-[0.08em]">
          <BriefingMark className="w-4 h-4 text-on-surface shrink-0" />
          <span>Personal OS</span>
          <span className="opacity-40">•</span>
          <span className="text-primary-container">Cockpit</span>
        </div>

        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full apple-surface-inset text-[11px] font-mono text-on-surface-variant tabular-nums">
          <span>{dateFormatted}</span>
          <span className="opacity-40">·</span>
          <span className="text-on-surface font-medium">{timeFormatted} WIB</span>
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl apple-glass flex items-center justify-center shrink-0">
            <TimeIcon className={`w-5 h-5 ${iconColor}`} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[20px] min-[380px]:text-2xl sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-on-surface">
              {greetingText},{' '}
              <span className="text-primary-container dark:bg-gradient-to-b dark:from-white dark:to-zinc-400 dark:bg-clip-text dark:text-transparent">
                Ferrel
              </span>
            </h1>
            <p className="sm:hidden text-xs text-on-surface-variant font-mono tabular-nums mt-0.5">
              {dateFormatted} · {timeFormatted} WIB
            </p>
          </div>
        </div>

        {/* Interactive Frosted Status Mini-Pills */}
        <div className="flex items-center flex-wrap gap-1.5">
          {!hasAnySignal ? (
            <button
              type="button"
              onClick={() => onNavigate?.('tasks')}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full apple-surface-inset text-on-surface text-[11px] sm:text-xs font-medium transition hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-success" />
              <span>All clear</span>
            </button>
          ) : (
            <>
              {activeInterviewsCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate?.('career')}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[11px] sm:text-xs font-medium text-on-surface transition"
                >
                  <Briefcase className="w-3.5 h-3.5 text-tertiary shrink-0" />
                  <span className="tabular-nums">
                    {activeInterviewsCount}{' '}
                    {activeInterviewsCount === 1 ? 'interview' : 'interviews'}
                  </span>
                </button>
              )}

              {pendingTasksCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate?.('tasks')}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[11px] sm:text-xs font-medium text-on-surface transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-primary-container shrink-0" />
                  <span className="tabular-nums">
                    {pendingTasksCount} active {pendingTasksCount === 1 ? 'task' : 'tasks'}
                  </span>
                </button>
              )}

              {runningServersCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate?.('dev')}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full apple-surface-inset text-on-surface text-[11px] sm:text-xs font-medium transition hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                >
                  <Terminal className="w-3.5 h-3.5 shrink-0 text-success" />
                  <span className="tabular-nums">
                    {runningServersCount} live {runningServersCount === 1 ? 'server' : 'servers'}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
