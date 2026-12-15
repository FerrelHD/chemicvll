'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { MobileNav } from '@/components/layout/MobileNav';
import { DashboardCockpit } from '@/components/dashboard/DashboardCockpit';
import { DailyBriefingModal } from '@/components/dashboard/DailyBriefingModal';
import { CommandBar } from '@/components/cmd/CommandBar';
import { QuickCaptureModal, QuickCaptureTab } from '@/components/layout/QuickCaptureModal';
import { PinGate } from '@/components/auth/PinGate';
import { useTaskStore } from '@/stores/useTaskStore';
import { toLocalDateKey } from '@/lib/budget-utils';
import { initSupabaseSync } from '@/lib/supabase-sync';
import { motion } from 'framer-motion';

const CareerKanban = dynamic(
  () => import('@/components/career/CareerKanban').then((m) => m.CareerKanban),
  { ssr: false }
);
const TaskManager = dynamic(
  () => import('@/components/tasks/TaskManager').then((m) => m.TaskManager),
  { ssr: false }
);
const FinanceManager = dynamic(
  () => import('@/components/finance/FinanceManager').then((m) => m.FinanceManager),
  { ssr: false }
);
const DevMissionControl = dynamic(
  () => import('@/components/dev/DevMissionControl').then((m) => m.DevMissionControl),
  { ssr: false }
);
const DropzonePanel = dynamic(
  () => import('@/components/dropzone/DropzonePanel').then((m) => m.DropzonePanel),
  { ssr: false }
);
const NotesAndContentStudio = dynamic(
  () => import('@/components/notes/NotesAndContentStudio').then((m) => m.NotesAndContentStudio),
  { ssr: false }
);

const VALID_TABS = new Set([
  'dashboard',
  'career',
  'tasks',
  'finance',
  'dev',
  'dropzone',
  'notes',
]);

const VALID_QUICK_TABS = new Set<QuickCaptureTab>(['expense', 'task', 'drop']);

export default function HomePage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBriefingOpen, setIsBriefingOpen] = useState(false);
  const [isQuickCaptureOpen, setIsQuickCaptureOpen] = useState(false);
  const [quickCaptureTab, setQuickCaptureTab] = useState<QuickCaptureTab>('expense');
  const [pendingFinanceTx, setPendingFinanceTx] = useState<'transfer' | 'income' | null>(null);
  const [rolledOverCount, setRolledOverCount] = useState(0);
  const executeDailyRollover = useTaskStore((state) => state.executeDailyRollover);

  const updateTab = React.useCallback((tab: string, push = true) => {
    const nextTab = VALID_TABS.has(tab) ? tab : 'dashboard';
    setActiveTab(nextTab);
    if (typeof window !== 'undefined' && push) {
      const url = new URL(window.location.href);
      if (nextTab === 'dashboard') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', nextTab);
      }
      window.history.pushState({ tab: nextTab }, '', `${url.pathname}${url.search}`);
    }
  }, []);

  const handleOpenFinanceAction = React.useCallback(
    (txType: 'transfer' | 'income') => {
      setPendingFinanceTx(txType);
      updateTab('finance');
    },
    [updateTab]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement ||
        activeEl?.getAttribute('contenteditable') === 'true';

      if (!isInput && (e.key === 'q' || e.key === 'Q') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setQuickCaptureTab('expense');
        setIsQuickCaptureOpen(true);
      }
    };

    const handleCustomOpen = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: QuickCaptureTab }>).detail?.tab;
      setQuickCaptureTab(tab && VALID_QUICK_TABS.has(tab) ? tab : 'expense');
      setIsQuickCaptureOpen(true);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-quick-capture', handleCustomOpen);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-quick-capture', handleCustomOpen);
    };
  }, []);

  useEffect(() => {
    let hasDeepLink = false;
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
      const url = new URL(window.location.href);
      const tabParam = url.searchParams.get('tab');
      const quickParam = url.searchParams.get('quick') as QuickCaptureTab | null;

      if (tabParam && VALID_TABS.has(tabParam)) {
        setActiveTab(tabParam);
        hasDeepLink = true;
      }
      if (quickParam && VALID_QUICK_TABS.has(quickParam)) {
        setQuickCaptureTab(quickParam);
        setIsQuickCaptureOpen(true);
        url.searchParams.delete('quick');
        window.history.replaceState({ tab: tabParam || 'dashboard' }, '', `${url.pathname}${url.search}`);
        hasDeepLink = true;
      }
    }
    initSupabaseSync();

    try {
      const todayStr = toLocalDateKey();
      const lastDate = localStorage.getItem('personal_os_last_briefing');
      if (todayStr !== lastDate) {
        const res = executeDailyRollover(todayStr, lastDate);
        if (res.shouldBrief && !hasDeepLink) {
          setRolledOverCount(res.rolledOverCount);
          setIsBriefingOpen(true);
        }
      }
    } catch {
      // In case localStorage is blocked in private browsing
    }

    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      setActiveTab(tabParam && VALID_TABS.has(tabParam) ? tabParam : 'dashboard');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [executeDailyRollover]);

  const handleDismissBriefing = () => {
    try {
      const todayStr = toLocalDateKey();
      localStorage.setItem('personal_os_last_briefing', todayStr);
    } catch {
      // Ignore
    }
    setIsBriefingOpen(false);
  };

  const showNotification = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleOpenCommand = () => {
    window.dispatchEvent(new CustomEvent('open-command-bar'));
  };

  return (
    <PinGate>
      <div className="flex flex-col md:flex-row h-[100dvh] w-full max-w-[100vw] bg-transparent relative z-10 overflow-hidden font-sans">
      {/* 1. Collapsible Flex Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={updateTab}
        open={isSidebarOpen}
        setOpen={setIsSidebarOpen}
      />

      {/* 2. Main Dashboard Canvas with Apple Spatial Dark / Frosted Silver Surface */}
      <div className="flex-1 flex flex-col h-full min-w-0 max-w-full overflow-x-clip overflow-y-hidden bg-surface/65 dark:bg-surface/60 md:rounded-tl-[28px] md:border-t md:border-l border-black/[0.06] dark:border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.08)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.5)] relative">
        {/* Atmospheric Ambient Glow */}
        <div aria-hidden="true" className="apple-ambient-bg absolute inset-x-0 top-0 h-[420px] z-0" />

        {/* Sticky Header pinned at top of canvas */}
        <Header
          activeTab={activeTab}
          onNavigate={updateTab}
          onShowNotice={showNotification}
          onOpenMobileMenu={() => setIsSidebarOpen(true)}
          onOpenCommandBar={handleOpenCommand}
        />

        {/* Scrollable Dashboard Body */}
        <div className="flex-1 overflow-y-auto overflow-x-clip w-full max-w-full relative z-20 scroll-container">
          <main className="p-3.5 sm:p-5 lg:p-8 max-w-7xl mx-auto w-full max-w-full overflow-x-clip pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] md:pb-12">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-full overflow-x-clip"
            >
              {activeTab === 'dashboard' && (
                <DashboardCockpit
                  onNavigate={updateTab}
                  onOpenCommand={handleOpenCommand}
                  onOpenFinanceAction={handleOpenFinanceAction}
                />
              )}
              {activeTab === 'career' && <CareerKanban />}
              {activeTab === 'tasks' && <TaskManager />}
              {activeTab === 'finance' && (
                <FinanceManager
                  pendingTxType={pendingFinanceTx}
                  onConsumePendingTx={() => setPendingFinanceTx(null)}
                />
              )}
              {activeTab === 'dev' && <DevMissionControl />}
              {activeTab === 'dropzone' && <DropzonePanel />}
              {activeTab === 'notes' && <NotesAndContentStudio />}
            </motion.div>
          </main>
        </div>

        {/* Mobile Bottom Navigation (PWA friendly) */}
        <MobileNav
          activeTab={activeTab}
          onTabChange={updateTab}
          onOpenQuickCapture={() => setIsQuickCaptureOpen(true)}
        />
      </div>

      {/* Global Modals & Notifications */}
      <CommandBar onNavigate={updateTab} onShowNotice={showNotification} />
      <QuickCaptureModal
        isOpen={isQuickCaptureOpen}
        onClose={() => setIsQuickCaptureOpen(false)}
        onNavigate={updateTab}
        onShowNotice={showNotification}
        initialTab={quickCaptureTab}
      />
      <DailyBriefingModal
        isOpen={isBriefingOpen}
        rolledOverCount={rolledOverCount}
        onDismiss={handleDismissBriefing}
        onNavigate={updateTab}
      />
      {notice && (
        <div className="fixed top-[4.5rem] inset-x-3 sm:inset-x-auto sm:top-20 sm:right-6 z-50 max-w-[calc(100vw-1.5rem)] sm:max-w-sm apple-glass text-on-surface text-xs font-medium px-4 py-2.5 rounded-full flex items-center gap-2 transition-all">
          <span className="w-2 h-2 rounded-full bg-primary-container shrink-0"></span>
          <span className="truncate">{notice}</span>
        </div>
      )}
    </div>
    </PinGate>
  );
}
