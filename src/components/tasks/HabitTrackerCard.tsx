'use client';

import React, { useState } from 'react';
import { useHabitStore } from '@/stores/useHabitStore';
import { toLocalDateKey } from '@/lib/budget-utils';
import { Flame, Check, Plus, Trash2, X } from 'lucide-react';

export function HabitTrackerCard() {
  const { habits, addHabit, toggleHabitToday, deleteHabit } = useHabitStore();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('coding');

  const todayKey = toLocalDateKey();
  const completedTodayCount = habits.filter((h) => h.last_completed_date === todayKey).length;
  const totalHabits = habits.length;
  const completionRatio = totalHabits > 0 ? Math.round((completedTodayCount / totalHabits) * 100) : 0;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addHabit(newTitle.trim(), newCategory);
    setNewTitle('');
    setIsAddOpen(false);
  };

  return (
    <div className="apple-glass rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-full bg-primary-fixed border border-primary-container/25 flex items-center justify-center text-primary-container shrink-0">
            <Flame className="w-4 h-4 text-primary-container stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-on-surface tracking-tight truncate">
              Daily Habits &amp; Streaks
            </h3>
            <p className="text-xs text-on-surface-variant truncate">
              Daily routines &amp; streak tracking
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono font-semibold tabular-nums text-on-surface-variant">
            {completedTodayCount}/{totalHabits} done
          </span>
          <button
            type="button"
            onClick={() => setIsAddOpen((prev) => !prev)}
            className="w-8 h-8 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface transition active:scale-95"
            title="Add New Habit"
          >
            {isAddOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-black/[0.06] dark:bg-white/[0.08] h-2 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            completionRatio === 100 ? 'bg-success' : 'bg-primary-container'
          }`}
          style={{ width: `${completionRatio}%` }}
        />
      </div>

      {/* Inline Add Form */}
      {isAddOpen && (
        <form onSubmit={handleCreate} className="p-3.5 rounded-2xl apple-surface-inset space-y-2.5">
          <input
            type="text"
            required
            placeholder="Habit name (e.g. Solve 1 LeetCode, 15m workout)..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full bg-white/80 dark:bg-white/[0.05] border border-black/[0.08] dark:border-white/[0.08] rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
          />
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex gap-1.5">
              {['coding', 'health', 'learning'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full capitalize transition ${
                    newCategory === cat
                      ? 'bg-inverse-surface text-inverse-on-surface'
                      : 'apple-surface-inset text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-full bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-xs font-semibold transition"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Habits List */}
      <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
        {habits.map((habit) => {
          const isDone = habit.last_completed_date === todayKey;
          return (
            <div
              key={habit.id}
              className="py-2.5 flex items-center justify-between gap-3 group"
            >
              <div
                onClick={() => toggleHabitToday(habit.id)}
                className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer select-none"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleHabitToday(habit.id);
                  }}
                  className={`w-6 h-6 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                    isDone
                      ? 'bg-primary-container/15 text-primary-container border border-primary-container/35'
                      : 'border border-black/[0.14] dark:border-white/[0.16] hover:border-primary-container bg-black/[0.02] dark:bg-white/[0.03]'
                  }`}
                >
                  {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </button>
                <div className="min-w-0">
                  <span
                    className={`text-xs font-semibold block truncate transition-colors ${
                      isDone ? 'line-through text-on-surface-variant' : 'text-on-surface'
                    }`}
                  >
                    {habit.title}
                  </span>
                  <span className="text-[10px] text-on-surface-variant uppercase tracking-wider font-medium">
                    {habit.category}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-primary-fixed/60 dark:bg-primary-fixed/40 border border-primary-container/25 text-primary-container text-[10px] sm:text-[11px] font-mono font-bold tabular-nums whitespace-nowrap">
                  <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[2.2] text-primary-container shrink-0" />
                  <span>
                    {habit.streak}d<span className="hidden sm:inline font-sans"> Streak</span>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => deleteHabit(habit.id)}
                  className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 p-1.5 rounded-full text-on-surface-variant hover:text-danger hover:bg-danger-container transition"
                  title="Delete habit"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
