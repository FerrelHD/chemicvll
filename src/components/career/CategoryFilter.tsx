'use client';

import React from 'react';

interface CategoryFilterProps {
  activeFilter: 'all' | 'internship' | 'job';
  counts: { all: number; internship: number; job: number };
  onFilterChange: (filter: 'all' | 'internship' | 'job') => void;
}

export function CategoryFilter({ activeFilter, counts, onFilterChange }: CategoryFilterProps) {
  const filters: { id: 'all' | 'internship' | 'job'; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'internship', label: 'Internship', count: counts.internship },
    { id: 'job', label: 'Full-time', count: counts.job },
  ];

  return (
    <div className="w-full sm:w-auto flex sm:inline-flex items-center p-1 apple-surface-inset rounded-full overflow-x-auto scrollbar-none">
      {filters.map((f) => {
        const isActive = activeFilter === f.id;
        return (
          <button
            key={f.id}
            type="button"
            onClick={() => onFilterChange(f.id)}
            className={`flex-1 sm:flex-initial px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap text-center transition-all tabular-nums ${
              isActive
                ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {f.label} ({f.count})
          </button>
        );
      })}
    </div>
  );
}
