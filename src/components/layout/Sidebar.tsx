'use client';

import React from 'react';
import {
  Sidebar as AcetSidebar,
  SidebarBody,
  SidebarLink,
} from '@/components/ui/sidebar';
import {
  CockpitMark,
  PipelineMark,
  FocusMark,
  VaultMark,
  ConsoleMark,
  RelayMark,
  LedgerNoteMark,
  ChemicIconProps,
} from '@/components/icons/ChemicIcons';
import { useTaskStore } from '@/stores/useTaskStore';
import { useCareerStore } from '@/stores/useCareerStore';
import { useDropzoneStore } from '@/stores/useDropzoneStore';
import { useDevStore } from '@/stores/useDevStore';

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function Sidebar({
  activeTab,
  onTabChange,
  open,
  setOpen,
}: SidebarProps) {
  const pendingTasksCount = useTaskStore(
    (s) => s.tasks.filter((t) => t.status !== 'done').length
  );
  const activeInterviewsCount = useCareerStore(
    (s) => s.items.filter((i) => i.stage === 'interview').length
  );
  const dropzoneCount = useDropzoneStore((s) => s.items.length);
  const runningServersCount = useDevStore(
    (s) => s.projects.filter((p) => p.serverState === 'running').length
  );

  const navGroups: {
    title: string;
    items: {
      id: string;
      label: string;
      icon: React.ComponentType<ChemicIconProps>;
      badge?: number | string;
      badgeTone?: 'neutral' | 'primary' | 'success';
    }[];
  }[] = [
    {
      title: 'Core',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: CockpitMark },
        {
          id: 'tasks',
          label: 'Tasks',
          icon: FocusMark,
          badge: pendingTasksCount > 0 ? pendingTasksCount : undefined,
          badgeTone: 'primary',
        },
        { id: 'finance', label: 'Finance', icon: VaultMark },
      ],
    },
    {
      title: 'Growth',
      items: [
        {
          id: 'career',
          label: 'Career Pipeline',
          icon: PipelineMark,
          badge: activeInterviewsCount > 0 ? activeInterviewsCount : undefined,
          badgeTone: 'primary',
        },
        { id: 'notes', label: 'Second Brain', icon: LedgerNoteMark },
      ],
    },
    {
      title: 'Tools',
      items: [
        {
          id: 'dropzone',
          label: 'Dropzone',
          icon: RelayMark,
          badge: dropzoneCount > 0 ? dropzoneCount : undefined,
          badgeTone: 'neutral',
        },
        {
          id: 'dev',
          label: 'Dev Control',
          icon: ConsoleMark,
          badge: runningServersCount > 0 ? 'Live' : undefined,
          badgeTone: 'success',
        },
      ],
    },
  ];

  return (
    <AcetSidebar open={open} setOpen={setOpen}>
      <SidebarBody className="justify-between gap-6 h-full">
        <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden">
          {/* Logo Header */}
          <button
            type="button"
            className="flex items-center justify-start md:justify-center lg:justify-start gap-3 px-1.5 py-1.5 rounded-xl cursor-pointer select-none text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            onClick={() => {
              onTabChange('dashboard');
              setOpen(false);
            }}
            title="Personal OS (Dashboard)"
          >
            <img
              src="/icon-192.png"
              alt="logo"
              className="w-8 h-8 rounded-xl object-contain shadow-sm ring-1 ring-black/[0.08] dark:ring-white/[0.14] flex-shrink-0"
            />
            <div className="flex md:hidden lg:flex flex-col leading-tight whitespace-nowrap">
              <span className="font-semibold text-sm text-on-surface tracking-[-0.02em]">
                Personal OS
              </span>
              <span className="text-[11px] text-on-surface-variant font-mono font-medium">
                chemicv11
              </span>
            </div>
          </button>

          {/* Grouped Navigation Links */}
          <div className="mt-6 flex flex-col gap-5">
            {navGroups.map((group) => (
              <div key={group.title} className="flex flex-col gap-1">
                <span className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant/75 md:hidden lg:block">
                  {group.title}
                </span>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <SidebarLink
                      key={item.id}
                      link={{
                        label: item.label,
                        icon: (
                          <Icon
                            active={isActive}
                            className={`w-[18px] h-[18px] transition-colors ${
                              isActive ? 'text-on-surface' : 'text-on-surface-variant'
                            }`}
                          />
                        ),
                        onClick: () => {
                          onTabChange(item.id);
                          setOpen(false);
                        },
                        isActive,
                        badge: item.badge,
                        badgeTone: item.badgeTone,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Compact Workspace Footer */}
        <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between md:justify-center lg:justify-between px-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary-container shadow-[0_0_8px_rgba(10,132,255,0.65)] shrink-0" />
            <span className="text-[11px] font-medium font-mono text-on-surface-variant md:hidden lg:inline">
              Personal OS · v2
            </span>
          </div>
        </div>
      </SidebarBody>
    </AcetSidebar>
  );
}
