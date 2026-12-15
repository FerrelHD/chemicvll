'use client';

import React, { useState } from 'react';
import { useTaskStore } from '@/stores/useTaskStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { FocusMark } from '@/components/icons/ChemicIcons';
import { HabitTrackerCard } from './HabitTrackerCard';
import { burstConfetti } from '@/lib/confetti';
import {
  ListTodo,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Flame,
  Plus,
  Trash2,
  Star,
  Calendar,
  ChevronDown,
} from 'lucide-react';

const COMPLETION_RING_SIZE = 38;
const COMPLETION_RING_STROKE = 3.5;
const COMPLETION_RING_RADIUS = (COMPLETION_RING_SIZE - COMPLETION_RING_STROKE) / 2;
const COMPLETION_RING_CIRCUMFERENCE = 2 * Math.PI * COMPLETION_RING_RADIUS;

export function TaskManager() {
  const {
    tasks,
    addTask,
    toggleDone,
    toggleDailyFocus,
    deleteTask,
  } = useTaskStore();
  const completeTask = (e: React.MouseEvent, id: string) => {
    burstConfetti(e.clientX, e.clientY);
    toggleDone(id);
  };
  const habits = useHabitStore((state) => state.habits);
  const activeStreak = habits.length > 0 ? Math.max(...habits.map((h) => h.streak), 0) : 0;
  const bestStreak = habits.length > 0 ? Math.max(...habits.map((h) => h.best_streak), 0) : 0;
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<1 | 2 | 3>(1);
  const [filterMode, setFilterMode] = useState<'all' | 'p1' | 'p2' | 'p3'>('all');

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addTask(newTitle, newPriority);
    setNewTitle('');
  };

  // Filter tasks
  const filteredTasks = tasks.filter((t) => {
    if (filterMode === 'all') return true;
    if (filterMode === 'p1') return t.priority === 1;
    if (filterMode === 'p2') return t.priority === 2;
    if (filterMode === 'p3') return t.priority === 3;
    return true;
  });

  const p1Tasks = filteredTasks.filter((t) => t.priority === 1 && t.status !== 'done');
  const p2Tasks = filteredTasks.filter((t) => t.priority === 2 && t.status !== 'done');
  const p3Tasks = filteredTasks.filter((t) => t.priority === 3 && t.status !== 'done');
  const doneTasks = filteredTasks.filter((t) => t.status === 'done');

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const activeTasks = totalTasks - completedTasks;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const completionRingOffset = COMPLETION_RING_CIRCUMFERENCE * (1 - completionRate / 100);
  const p1Remaining = tasks.filter((t) => t.priority === 1 && t.status !== 'done').length;

  const renderTaskRow = (t: (typeof tasks)[0]) => (
    <div
      key={t.id}
      className="group flex items-center justify-between p-3 rounded-2xl apple-surface-inset hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition text-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={(e) => completeTask(e, t.id)}
          className="text-on-surface-variant hover:text-success transition shrink-0"
          aria-label={`Complete task ${t.title}`}
        >
          <Circle className="w-4 h-4" />
        </button>
        <span className="font-medium text-on-surface break-words line-clamp-2 sm:line-clamp-none">
          {t.title}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => toggleDailyFocus(t.id)}
          className={`p-1.5 rounded-full transition ${
            t.is_daily_focus
              ? 'text-primary-container opacity-100'
              : 'text-on-surface-variant lg:opacity-40 lg:group-hover:opacity-100 hover:text-on-surface'
          }`}
          title="Toggle Daily Focus"
        >
          <Star className="w-3.5 h-3.5 fill-current" />
        </button>
        <button
          type="button"
          onClick={() => deleteTask(t.id)}
          className="text-on-surface-variant hover:text-danger p-1.5 lg:opacity-0 lg:group-hover:opacity-100 transition"
          title="Delete Task"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <section className="space-y-6">
      {/* Sub-header action strip */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-on-surface-variant text-[11px] font-semibold uppercase tracking-[0.08em]">
            <span>Personal OS</span>
            <span className="opacity-40">•</span>
            <span className="text-primary-container">Tasks &amp; Habits</span>
          </div>
          <h1 className="text-xl sm:text-2xl md:text-[28px] font-semibold text-on-surface tracking-[-0.025em]">
            Tasks &amp; Habit Cockpit
          </h1>
        </div>

        {/* Right Controls */}
        <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end flex-wrap gap-2">
          <div className="flex items-center gap-1.5 apple-surface-inset px-3.5 py-1.5 rounded-full text-on-surface text-xs font-medium shrink-0">
            <Calendar className="w-3.5 h-3.5 text-primary-container" />
            <span>Today</span>
          </div>

          <div className="flex items-center gap-1 apple-surface-inset p-1 rounded-full text-xs font-semibold overflow-x-auto scrollbar-none max-w-full">
            {(['all', 'p1', 'p2', 'p3'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-3 py-1 rounded-full uppercase transition ${
                  filterMode === mode
                    ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {mode === 'all' ? 'All' : mode.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Summary Strip (Mobile 2x2, Desktop 4x1) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="apple-glass rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-on-surface-variant block truncate">
              Active Tasks
            </span>
            <span className="text-lg sm:text-2xl font-semibold tracking-tight text-on-surface tabular-nums">
              {activeTasks}{' '}
              <span className="text-xs font-mono font-medium text-on-surface-variant">
                / {totalTasks}
              </span>
            </span>
          </div>
          <div className="w-9 h-9 rounded-2xl apple-surface-inset flex items-center justify-center text-primary-container shrink-0">
            <ListTodo className="w-4 h-4" />
          </div>
        </div>

        <div className="apple-glass rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-on-surface-variant block truncate">
              Urgent (P1)
            </span>
            <span className="text-lg sm:text-2xl font-semibold tracking-tight text-danger tabular-nums">
              {p1Remaining}{' '}
              <span className="text-xs font-medium text-on-surface-variant">left</span>
            </span>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-danger-container border border-danger/20 flex items-center justify-center text-danger shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>

        <div className="apple-glass rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-on-surface-variant block truncate">
              Completion
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg sm:text-2xl font-semibold tracking-tight text-on-surface tabular-nums">
                {completionRate}%
              </span>
              <span className="hidden sm:inline text-[11px] text-on-surface-variant font-mono tabular-nums">
                {completedTasks}/{totalTasks}
              </span>
            </div>
          </div>

          <div className="relative w-[38px] h-[38px] shrink-0 flex items-center justify-center">
            <svg
              width={COMPLETION_RING_SIZE}
              height={COMPLETION_RING_SIZE}
              viewBox={`0 0 ${COMPLETION_RING_SIZE} ${COMPLETION_RING_SIZE}`}
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={COMPLETION_RING_SIZE / 2}
                cy={COMPLETION_RING_SIZE / 2}
                r={COMPLETION_RING_RADIUS}
                fill="none"
                stroke="currentColor"
                strokeWidth={COMPLETION_RING_STROKE}
                className="text-black/[0.08] dark:text-white/[0.09]"
              />
              <circle
                cx={COMPLETION_RING_SIZE / 2}
                cy={COMPLETION_RING_SIZE / 2}
                r={COMPLETION_RING_RADIUS}
                fill="none"
                stroke={completionRate >= 70 ? 'rgb(var(--success))' : 'rgb(var(--primary-container))'}
                strokeWidth={COMPLETION_RING_STROKE}
                strokeLinecap="round"
                strokeDasharray={COMPLETION_RING_CIRCUMFERENCE}
                strokeDashoffset={completionRingOffset}
                className="transition-all duration-500"
              />
            </svg>
            <FocusMark active className="w-3.5 h-3.5 text-on-surface absolute" />
          </div>
        </div>

        <div className="apple-glass rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-on-surface-variant block truncate">
              Habit Streak
            </span>
            <span className="text-lg sm:text-2xl font-semibold tracking-tight text-on-surface tabular-nums">
              {activeStreak}d{' '}
              <span className="text-xs font-mono font-medium text-on-surface-variant">
                best {bestStreak}d
              </span>
            </span>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-primary-fixed border border-primary-container/25 flex items-center justify-center text-primary-container shrink-0">
            <Flame className="w-4 h-4 stroke-[2.2]" />
          </div>
        </div>
      </div>

      {/* Bento Core Workspace: Action-First Tasks on Mobile, Habits on Left on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Habit Tracker (5 cols desktop, below tasks on mobile) */}
        <div className="order-2 lg:order-1 lg:col-span-5 flex flex-col gap-4">
          <HabitTrackerCard />
        </div>

        {/* Eisenhower Task Matrix (7 cols desktop, first on mobile) */}
        <div className="order-1 lg:order-2 lg:col-span-7 flex flex-col gap-4">
          {/* Quick Add Bar */}
          <div className="apple-glass rounded-2xl p-3 sm:p-4">
            <form onSubmit={handleAddTask} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Write next target task... (Press Enter to save)"
                className="w-full sm:flex-1 min-h-[42px] px-4 py-2 rounded-xl apple-surface-inset text-base sm:text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary-container"
              />
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-none">
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(Number(e.target.value) as 1 | 2 | 3)}
                    className="w-full min-h-[42px] appearance-none apple-surface-inset hover:bg-black/[0.05] dark:hover:bg-white/[0.06] focus:border-primary-container rounded-xl px-3 py-2 pr-7 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                  >
                    <option value={1}>P1: Urgent</option>
                    <option value={2}>P2: Scheduled</option>
                    <option value={3}>P3: Quick Win</option>
                  </select>
                  <ChevronDown className="w-3 h-3 text-on-surface-variant pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold transition shadow-sm flex items-center justify-center min-w-[44px]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Quadrant List Containers */}
          <div className="space-y-4">
            {/* P1: Urgent & Important */}
            <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-black/[0.06] dark:border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-danger" />
                  <h3 className="text-xs font-semibold text-on-surface uppercase tracking-[0.06em]">
                    P1: Urgent &amp; High Impact
                  </h3>
                </div>
                <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-danger-container text-danger whitespace-nowrap shrink-0 tabular-nums">
                  {p1Tasks.length} Tasks
                </span>
              </div>

              <div className="space-y-2">
                {p1Tasks.length === 0 ? (
                  <p className="text-xs text-on-surface-variant py-2">All P1 tasks completed.</p>
                ) : (
                  p1Tasks.map(renderTaskRow)
                )}
              </div>
            </div>

            {/* P2: Scheduled & Long Progress */}
            <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-black/[0.06] dark:border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary-container" />
                  <h3 className="text-xs font-semibold text-on-surface uppercase tracking-[0.06em]">
                    P2: Scheduled / Pipeline
                  </h3>
                </div>
                <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface-variant whitespace-nowrap shrink-0 tabular-nums">
                  {p2Tasks.length} Tasks
                </span>
              </div>

              <div className="space-y-2">
                {p2Tasks.length === 0 ? (
                  <p className="text-xs text-on-surface-variant py-2">No active P2 tasks.</p>
                ) : (
                  p2Tasks.map(renderTaskRow)
                )}
              </div>
            </div>

            {/* P3: Quick Wins */}
            <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-black/[0.06] dark:border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-tertiary" />
                  <h3 className="text-xs font-semibold text-on-surface uppercase tracking-[0.06em]">
                    P3: Quick Wins (&lt;15m)
                  </h3>
                </div>
                <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full apple-surface-inset text-on-surface-variant whitespace-nowrap shrink-0 tabular-nums">
                  {p3Tasks.length} Tasks
                </span>
              </div>

              <div className="space-y-2">
                {p3Tasks.length === 0 ? (
                  <p className="text-xs text-on-surface-variant py-2">No active P3 tasks.</p>
                ) : (
                  p3Tasks.map(renderTaskRow)
                )}
              </div>
            </div>

            {/* Completed */}
            {doneTasks.length > 0 && (
              <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-3 opacity-80">
                <div className="flex items-center justify-between pb-2.5 border-b border-black/[0.06] dark:border-white/[0.07]">
                  <h3 className="text-xs font-semibold text-on-surface-variant uppercase tracking-[0.06em]">
                    Completed Tasks ({doneTasks.length})
                  </h3>
                </div>

                <div className="space-y-2">
                  {doneTasks.map((t) => (
                    <div
                      key={t.id}
                      className="group flex items-center justify-between gap-2 p-2.5 rounded-2xl apple-surface-inset text-xs line-through text-on-surface-variant"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleDone(t.id)}
                          className="text-success transition shrink-0"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <span className="break-words">{t.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteTask(t.id)}
                        className="text-on-surface-variant hover:text-danger p-1.5 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity shrink-0"
                        title="Delete Task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
