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
  const navGroups: {
    title: string;
    items: {
      id: string;
      label: string;
      icon: React.ComponentType<ChemicIconProps>;
    }[];
  }[] = [
    {
      title: 'Core',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: CockpitMark },
        { id: 'tasks', label: 'Tasks', icon: FocusMark },
        { id: 'finance', label: 'Finance', icon: VaultMark },
      ],
    },
    {
      title: 'Growth',
      items: [
        { id: 'career', label: 'Career Pipeline', icon: PipelineMark },
        { id: 'notes', label: 'Second Brain', icon: LedgerNoteMark },
      ],
    },
    {
      title: 'Tools',
      items: [
        { id: 'dropzone', label: 'Dropzone', icon: RelayMark },
        { id: 'dev', label: 'Dev Control', icon: ConsoleMark },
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
            className="flex items-center justify-start md:justify-center lg:justify-start gap-3 px-1.5 py-1.5 rounded-xl cursor-pointer select-none text-left hover:bg-surface-container-high/50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            onClick={() => {
              onTabChange('dashboard');
              setOpen(false);
            }}
            title="Personal OS (Dashboard)"
          >
            <img
              src="/icon-192.png"
              alt="logo"
              className="w-8 h-8 rounded-xl object-contain shadow-sm flex-shrink-0"
            />
            <div className="flex md:hidden lg:flex flex-col leading-tight whitespace-nowrap">
              <span className="font-bold text-sm text-on-surface tracking-tight">
                Personal OS
              </span>
              <span className="text-[11px] text-on-surface-variant font-medium">
                chemicv11
              </span>
            </div>
          </button>

          {/* Grouped Navigation Links */}
          <div className="mt-6 flex flex-col gap-5">
            {navGroups.map((group) => (
              <div key={group.title} className="flex flex-col gap-1">
                <span className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/80 md:hidden lg:block">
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
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Compact Workspace Footer */}
        <div className="pt-3 border-t border-outline flex items-center justify-between md:justify-center lg:justify-between px-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary-container shrink-0" />
            <span className="text-[11px] font-semibold text-on-surface-variant md:hidden lg:inline">
              Personal OS · v1
            </span>
          </div>
        </div>
      </SidebarBody>
    </AcetSidebar>
  );
}
