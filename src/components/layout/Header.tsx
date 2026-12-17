'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Menu, Search, Bell, Lock, Sun, Moon, Download, Upload } from 'lucide-react';
import { useSyncStore, pullFromCloud } from '@/lib/supabase-sync';
import { exportAllDataAsJson, restoreBackupFromJson } from '@/lib/backup-export';
import { QuickCaptureMark } from '@/components/icons/ChemicIcons';
import { useCareerStore } from '@/stores/useCareerStore';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { computeCycleTimeline } from '@/lib/budget-utils';
import { formatBillingDate, getDaysUntilDate } from '@/lib/utils';

interface HeaderProps {
  activeTab?: string;
  onNavigate?: (tab: string) => void;
  onShowNotice?: (msg: string) => void;
  onOpenMobileMenu?: () => void;
  onOpenCommandBar?: () => void;
}

const TAB_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  career: 'Career',
  tasks: 'Tasks',
  finance: 'Finance',
  dev: 'Dev Control',
  dropzone: 'Dropzone',
  notes: 'Second Brain',
};

export function Header({
  activeTab = 'dashboard',
  onNavigate,
  onShowNotice,
  onOpenMobileMenu,
  onOpenCommandBar,
}: HeaderProps) {
  const syncStatus = useSyncStore((s) => s.status);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const syncErrorMessage = useSyncStore((s) => s.errorMessage);
  const careerItems = useCareerStore((s) => s.items);
  const subscriptions = useFinanceStore((s) => s.subscriptions);
  const budgetPlan = useFinanceStore((s) => s.budgetPlan);

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!window.confirm('Restore data from this JSON backup? Local data will be merged and synced with the backup.')) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const res = restoreBackupFromJson(content);
        if (res.success) {
          onShowNotice?.(
            `Backup restored: ${res.counts?.transactions || 0} tx, ${res.counts?.tasks || 0} tasks, ${res.counts?.notes || 0} notes.`
          );
        } else {
          onShowNotice?.(`Restore failed: ${res.message}`);
        }
      } catch (err: any) {
        onShowNotice?.(`Invalid backup file: ${err.message}`);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));

    const handleThemeEvent = (e: Event) => {
      const customDetail = (e as CustomEvent<{ dark?: boolean }>).detail;
      if (customDetail?.dark !== undefined) {
        setIsDark(customDetail.dark);
      } else {
        setIsDark(document.documentElement.classList.contains('dark'));
      }
    };

    window.addEventListener('theme-changed', handleThemeEvent);
    return () => window.removeEventListener('theme-changed', handleThemeEvent);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      try {
        localStorage.setItem('chemicvll_theme', 'dark');
      } catch {}
    } else {
      document.documentElement.classList.remove('dark');
      try {
        localStorage.setItem('chemicvll_theme', 'light');
      } catch {}
    }
    window.dispatchEvent(new CustomEvent('theme-changed', { detail: { dark: nextDark } }));
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNotifOpen(false);
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const urgentFollowUps = careerItems.filter((i) => {
    if (!i.next_follow_up_date || i.stage === 'rejected' || i.stage === 'offer') return false;
    const diff =
      (new Date(i.next_follow_up_date).getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000;
    return diff <= 2;
  });

  const urgentSubs = subscriptions.filter((sub) => {
    if (!sub.is_active) return false;
    return getDaysUntilDate(sub.next_billing_date) <= 3;
  });

  const isBudgetExpired = budgetPlan
    ? computeCycleTimeline(budgetPlan.cycleStartDate, budgetPlan.cycleEndDate).isExpired
    : false;

  const totalAlerts = urgentFollowUps.length + urgentSubs.length + (isBudgetExpired ? 1 : 0);

  const handleSyncClick = async () => {
    const success = await pullFromCloud();
    if (!success) {
      const msg = useSyncStore.getState().errorMessage;
      if (msg) {
        console.warn(`Supabase Sync Status: ${msg}`);
      }
    }
  };

  const triggerCommand = () => {
    if (onOpenCommandBar) {
      onOpenCommandBar();
    } else {
      window.dispatchEvent(new CustomEvent('open-command-bar'));
    }
  };

  const pageTitle = TAB_TITLES[activeTab] || 'Personal OS';

  return (
    <header className="sticky top-0 z-30 w-full h-16 bg-surface/92 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 px-3 sm:px-5 lg:px-8 shrink-0 md:rounded-tl-[28px]">
      {/* Left section: Hamburger + Active Title (Mobile) + Spotlight Search Bar (Cmd+K) */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          aria-label="Menu"
          onClick={onOpenMobileMenu}
          className="md:hidden w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-center text-on-surface hover:bg-black/[0.08] dark:hover:bg-white/[0.1] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        <span className="md:hidden text-sm font-semibold text-on-surface tracking-tight truncate">
          {pageTitle}
        </span>

        {/* Cmd+K macOS Spotlight Capsule Input */}
        <button
          type="button"
          onClick={triggerCommand}
          className="hidden sm:flex items-center gap-2.5 bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] px-3.5 py-2 rounded-full border border-black/[0.06] dark:border-white/[0.08] transition-all cursor-pointer text-left min-w-0 flex-1 max-w-[220px] md:max-w-[260px] lg:max-w-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
        >
          <Search className="w-3.5 h-3.5 text-on-surface-variant flex-shrink-0" />
          <span className="text-xs text-on-surface-variant pr-2 truncate">
            Search or command...
          </span>
          <kbd className="bg-white/70 dark:bg-white/[0.08] text-on-surface text-[10px] font-mono px-1.5 py-0.5 rounded-md font-semibold ml-auto flex-shrink-0 border border-black/[0.06] dark:border-white/[0.08]">
            ⌘K
          </kbd>
        </button>

        {/* Quick Action Monochrome Titanium Pill Button */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('open-quick-capture'))}
          className="hidden md:flex shrink-0 items-center gap-1.5 bg-inverse-surface hover:opacity-90 text-inverse-on-surface px-3.5 py-2 rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.15)] text-xs font-semibold active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
          title="Quick Capture (Q)"
        >
          <QuickCaptureMark className="w-3.5 h-3.5" />
          <span>Quick Add</span>
          <kbd className="hidden lg:inline-block bg-black/15 dark:bg-black/10 text-current text-[10px] font-mono px-1.5 py-0.5 rounded-md font-semibold ml-0.5">
            Q
          </kbd>
        </button>
      </div>

      {/* Right section: Mobile Search + Cloud Sync + Theme + Notif + Avatar */}
      <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-2.5 shrink-0">
        {/* Mobile Search Button (Cmd+K) */}
        <button
          type="button"
          aria-label="Search"
          onClick={triggerCommand}
          className="sm:hidden w-9 h-9 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container shrink-0"
          title="Search (⌘K)"
        >
          <Search className="w-4 h-4 text-on-surface-variant" />
        </button>

        {/* Cloud Sync Status Pill (Desktop/Tablet) */}
        <button
          type="button"
          onClick={handleSyncClick}
          className="hidden md:flex shrink-0 items-center gap-2 bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] px-3 py-1.5 rounded-full border border-black/[0.05] dark:border-white/[0.07] text-xs transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
          title={
            syncStatus === 'synced'
              ? `Synced at ${lastSyncedAt || 'just now'} WIB. Click to sync now.`
              : syncStatus === 'offline'
              ? `Offline: ${syncErrorMessage || 'Click to retry'}`
              : 'Syncing in progress...'
          }
        >
          <div
            className={`w-2 h-2 rounded-full ${
              syncStatus === 'syncing'
                ? 'bg-warning animate-pulse'
                : syncStatus === 'synced'
                ? 'bg-success'
                : syncStatus === 'offline'
                ? 'bg-on-surface-variant/50'
                : 'bg-primary-container'
            }`}
          />
          <span className="font-medium text-on-surface text-xs">Cloud Sync</span>
          <span className="text-on-surface-variant hidden xl:inline text-[11px] font-mono">
            {syncStatus === 'syncing'
              ? 'Syncing...'
              : syncStatus === 'synced'
              ? 'Synced'
              : syncStatus === 'offline'
              ? 'Offline'
              : 'Active'}
          </span>
        </button>

        {/* Dark / Light Mode Toggle */}
        <button
          type="button"
          aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          onClick={toggleTheme}
          className="w-9 h-9 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container cursor-pointer shrink-0"
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-primary-container transition-transform hover:rotate-45" />
          ) : (
            <Moon className="w-4 h-4 text-on-surface-variant transition-transform hover:-rotate-12" />
          )}
        </button>

        {/* Notifications Popover Trigger */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={isNotifOpen}
            onClick={() => setIsNotifOpen((prev) => !prev)}
            className="relative w-9 h-9 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container shrink-0"
          >
            <Bell className="w-4 h-4 text-on-surface-variant" />
            {totalAlerts > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary-container ring-2 ring-surface" />
            )}
          </button>

          {isNotifOpen && (
            <>
              {/* Mobile dismiss backdrop */}
              <div
                className="fixed inset-0 bg-black/30 z-40 sm:hidden"
                onClick={() => setIsNotifOpen(false)}
              />

              <div className="fixed inset-x-3 top-[4.25rem] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 apple-glass rounded-2xl p-3.5 z-50 space-y-2.5 text-xs max-h-[75dvh] flex flex-col">
                <div className="flex items-center justify-between pb-2 border-b border-outline shrink-0">
                  <span className="font-bold text-on-surface">Notifications</span>
                  <span className="text-[11px] font-semibold tabular-nums text-on-surface-variant">
                    {totalAlerts} {totalAlerts === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {totalAlerts === 0 ? (
                  <p className="text-on-surface-variant py-4 text-center">
                    All follow-ups, bills, and payday cycles are on track.
                  </p>
                ) : (
                  <div className="space-y-2 overflow-y-auto max-h-[60vh]">
                    {isBudgetExpired && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsNotifOpen(false);
                          onNavigate?.('finance');
                        }}
                        className="w-full text-left p-2.5 rounded-xl apple-surface-inset !border-l-2 !border-l-warning text-on-surface hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition"
                      >
                        Payday budget cycle ended. Set a new cycle in Finance.
                      </button>
                    )}
                    {urgentFollowUps.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setIsNotifOpen(false);
                          onNavigate?.('career');
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container transition"
                      >
                        Follow up with <strong>{item.entity_name}</strong> ({item.role_or_program})
                      </button>
                    ))}
                    {urgentSubs.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setIsNotifOpen(false);
                          onNavigate?.('finance');
                        }}
                        className="w-full text-left p-2.5 rounded-xl apple-surface-inset !border-l-2 !border-l-danger text-on-surface hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition"
                      >
                        <div>
                          Bill <strong>{sub.name}</strong> — Rp{' '}
                          <span className="tabular-nums font-semibold">
                            {sub.cost.toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="text-[11px] opacity-85 mt-0.5 tabular-nums">
                          Due: {formatBillingDate(sub.next_billing_date)}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* User Profile Avatar & Utilities Popover */}
        <div className="relative flex items-center gap-2 pl-0.5" ref={profileRef}>
          <button
            type="button"
            aria-label="User Profile & Utilities Menu"
            aria-expanded={isProfileOpen}
            onClick={() => setIsProfileOpen((prev) => !prev)}
            className="relative flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded-full pr-0.5 lg:pr-2 hover:bg-surface-container/60 transition"
            title="Profile & Utilities"
          >
            <div className="relative">
              <div className="w-8 h-8 rounded-full bg-primary-container border border-primary-container flex items-center justify-center text-on-primary font-bold text-xs">
                F
              </div>
              {/* Mobile-only Mini Cloud Sync LED dot */}
              <span
                className={`md:hidden absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-surface-container-lowest ${
                  syncStatus === 'syncing'
                    ? 'bg-warning animate-pulse'
                    : syncStatus === 'synced'
                    ? 'bg-success'
                    : syncStatus === 'offline'
                    ? 'bg-on-surface-variant/50'
                    : 'bg-primary-container'
                }`}
              />
            </div>
            <span className="text-xs font-semibold text-on-surface hidden lg:inline">
              Ferrel
            </span>
          </button>

          <input
            type="file"
            ref={fileInputRef}
            accept=".json,application/json"
            onChange={handleFileImport}
            className="hidden"
          />

          {/* Profile & Utilities Popover (Mobile & Desktop) */}
          {isProfileOpen && (
            <>
              {/* Mobile backdrop */}
              <div
                className="fixed inset-0 bg-black/30 z-40 sm:hidden"
                onClick={() => setIsProfileOpen(false)}
              />

              <div className="fixed inset-x-3 top-[4.25rem] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 apple-glass rounded-2xl p-3 z-50 space-y-2 text-xs max-h-[75dvh] overflow-y-auto">
                <div className="flex items-center gap-2.5 pb-2 border-b border-outline px-1">
                  <div className="w-8 h-8 rounded-full bg-primary-container border border-primary-container flex items-center justify-center text-on-primary font-bold text-xs shrink-0">
                    F
                  </div>
                  <div className="min-w-0">
                    <span className="font-bold text-on-surface block truncate">Ferrel (Personal OS)</span>
                    <span className="text-[10px] text-on-surface-variant block truncate">
                      {syncStatus === 'synced' ? 'Cloud Synced' : syncStatus === 'offline' ? 'Offline Mode' : 'Syncing...'}
                    </span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      exportAllDataAsJson();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-surface-container-high text-on-surface transition font-medium"
                  >
                    <Download className="w-4 h-4 text-primary-container shrink-0" />
                    <span>Download JSON Backup</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-surface-container-high text-on-surface transition font-medium"
                  >
                    <Upload className="w-4 h-4 text-primary-container shrink-0" />
                    <span>Restore JSON Backup</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      handleSyncClick();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-surface-container-high text-on-surface transition font-medium"
                  >
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          syncStatus === 'syncing'
                            ? 'bg-warning animate-pulse'
                            : syncStatus === 'synced'
                            ? 'bg-success'
                            : 'bg-on-surface-variant/50'
                        }`}
                      />
                    </span>
                    <span>Sync Cloud Now</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-outline">

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      window.dispatchEvent(new CustomEvent('personal_os_lock'));
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-danger-container text-danger font-medium transition"
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Lock Personal OS (PIN)</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
