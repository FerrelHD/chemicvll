'use client';

import React, { useMemo } from 'react';
import { useCareerStore } from '@/stores/useCareerStore';
import { useTaskStore } from '@/stores/useTaskStore';
import { useDevStore } from '@/stores/useDevStore';
import { BriefingMark } from '@/components/icons/ChemicIcons';

interface MorningBriefingCardProps {
  onNavigate?: (tab: string) => void;
  onOpenQuickCapture?: () => void;
  onOpenCommand?: () => void;
}

export function MorningBriefingCard({
  onNavigate,
  onOpenQuickCapture,
  onOpenCommand,
}: MorningBriefingCardProps) {
  const careerItems = useCareerStore((state) => state.items);
  const tasks = useTaskStore((state) => state.tasks);
  const projects = useDevStore((state) => state.projects);

  // Time & Greeting
  const now = new Date();
  const hour = now.getHours();

  let greetingText = 'Good Morning';
  let greetingEmoji = '☀️';
  if (hour >= 12 && hour < 17) {
    greetingText = 'Good Afternoon';
    greetingEmoji = '🌤️';
  } else if (hour >= 17 || hour < 4) {
    greetingText = 'Good Evening';
    greetingEmoji = '🌙';
  }

  const dateFormatted = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const pendingTasksCount = useMemo(() => {
    return tasks.filter((t) => t.status !== 'done').length;
  }, [tasks]);

  const activeInterviewsCount = useMemo(() => {
    return careerItems.filter((i) => i.stage === 'interview').length;
  }, [careerItems]);

  const runningServersCount = useMemo(() => {
    return projects.filter((p) => p.serverState === 'running').length;
  }, [projects]);

  // Contextual Daily Summary
  const summaryHighlight = useMemo(() => {
    const parts: string[] = [];
    if (activeInterviewsCount > 0) {
      parts.push(`${activeInterviewsCount} ${activeInterviewsCount === 1 ? 'interview' : 'interviews'}`);
    }
    if (pendingTasksCount > 0) {
      parts.push(`${pendingTasksCount} active ${pendingTasksCount === 1 ? 'task' : 'tasks'}`);
    } else {
      parts.push('inbox clear 🎉');
    }
    if (runningServersCount > 0) {
      parts.push(`${runningServersCount} running ${runningServersCount === 1 ? 'server' : 'servers'}`);
    }
    return parts.join(' • ');
  }, [activeInterviewsCount, pendingTasksCount, runningServersCount]);

  return (
    <div className="pt-0.5 pb-1">
      <div className="flex items-center gap-2 text-on-surface-variant text-[11px] font-semibold uppercase tracking-wider mb-1">
        <BriefingMark className="w-4 h-4 text-on-surface shrink-0" />
        <span>Personal OS</span>
        <span>•</span>
        <span className="text-primary-container">Cockpit</span>
      </div>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
        {greetingText}, <span className="text-primary-container">Ferrel</span>{' '}
        <span className="inline-block motion-safe:animate-wave origin-[70%_70%]" aria-hidden="true">
          {greetingEmoji}
        </span>
      </h1>
      <p className="text-xs sm:text-sm text-on-surface-variant font-medium mt-0.5">
        {dateFormatted} • <span className="text-on-surface font-semibold">{summaryHighlight}</span>
      </p>
    </div>
  );
}
