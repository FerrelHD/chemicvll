'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useCommandStore } from '@/stores/useCommandStore';
import { parseCommand } from '@/lib/command-parser';
import { searchWorkspaceItems } from '@/lib/command-search';
import { useCareerStore } from '@/stores/useCareerStore';
import { useTaskStore } from '@/stores/useTaskStore';
import { useNotesStore } from '@/stores/useNotesStore';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { exportAllDataAsJson } from '@/lib/backup-export';
import { Command, CornerDownLeft, X, ArrowRight, Search } from 'lucide-react';

interface CommandBarProps {
  onNavigate?: (tab: string) => void;
  onShowNotice?: (msg: string) => void;
}

export function CommandBar({ onNavigate, onShowNotice }: CommandBarProps) {
  const { isOpen, close, toggle } = useCommandStore();
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const careerItems = useCareerStore((state) => state.items);
  const addCareerItem = useCareerStore((state) => state.addItem);
  const tasks = useTaskStore((state) => state.tasks);
  const notes = useNotesStore((state) => state.notes);
  const transactions = useFinanceStore((state) => state.transactions);
  const inputRef = useRef<HTMLInputElement>(null);

  const searchResults = useMemo(
    () => searchWorkspaceItems(input, { tasks, careerItems, notes, transactions }),
    [input, tasks, careerItems, notes, transactions]
  );

  // Global keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && isOpen) {
        close();
      }
    };

    const handleCustomOpen = () => toggle();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-command-bar', handleCustomOpen);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-command-bar', handleCustomOpen);
    };
  }, [isOpen, toggle, close]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setInput('');
      setFeedback(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const runCommand = (rawCommand: string) => {
    const trimmed = rawCommand.trim();
    if (!trimmed) return;

    const parsed = parseCommand(trimmed);

    if (parsed.type === 'apply') {
      addCareerItem({
        entity_name: parsed.entity,
        role_or_program: parsed.role,
        category: parsed.category,
        stage: 'applied',
        applied_date: new Date().toISOString(),
        deadline: null,
        platform_source: '⌘K Quick Add',
        work_type: 'hybrid',
        location: 'Jakarta (hybrid)',
        resume_version: 'CV-SE-v2.pdf',
        stipend_or_salary: null,
        contact_person: null,
        next_follow_up_date: null,
        portal_url: null,
        notes: 'Added via Command Bar ⌘K',
      });
      onShowNotice?.(`Application for ${parsed.entity} (${parsed.role}) recorded.`);
      close();
    } else if (parsed.type === 'nav') {
      onNavigate?.(parsed.target);
      onShowNotice?.(`Navigated to ${parsed.target}`);
      close();
    } else if (parsed.type === 'task') {
      window.dispatchEvent(new CustomEvent('quick-add-task', { detail: parsed }));
      onShowNotice?.(`Task "${parsed.title}" added to Inbox.`);
      close();
    } else if (parsed.type === 'expense') {
      window.dispatchEvent(new CustomEvent('quick-add-expense', { detail: parsed }));
      onShowNotice?.(`Expense Rp ${parsed.amount.toLocaleString('id-ID')} recorded.`);
      close();
    } else if (
      trimmed.toLowerCase() === '/backup' ||
      trimmed.toLowerCase() === '/export'
    ) {
      exportAllDataAsJson();
      onShowNotice?.('JSON backup snapshot downloaded.');
      close();
    } else if (
      trimmed.toLowerCase() === '/theme' ||
      trimmed.toLowerCase() === '/dark' ||
      trimmed.toLowerCase() === '/light'
    ) {
      const isCurrentlyDark = document.documentElement.classList.contains('dark');
      const nextDark = !isCurrentlyDark;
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
      onShowNotice?.(`Switched to ${nextDark ? 'Warm Obsidian Dark Mode' : 'Warm Linen Light Mode'}`);
      close();
    } else if (searchResults.length > 0 && rawCommand === input) {
      const top = searchResults[0];
      onNavigate?.(top.moduleTab);
      onShowNotice?.(`Opened ${top.group}: ${top.title}`);
      close();
    } else {
      setFeedback('No match or command found. Try /apply, /task, /exp, or /theme.');
    }
  };

  const handleExecute = (e: React.FormEvent) => {
    e.preventDefault();
    runCommand(input);
  };

  const suggestions: { cmd: string; desc: string; action: 'execute' | 'prefill' }[] = [
    { cmd: '/backup', desc: 'Download full database JSON snapshot', action: 'execute' },
    { cmd: '/theme', desc: 'Toggle Light / Dark Mode', action: 'execute' },
    { cmd: 'career', desc: 'Jump to Career Pipeline', action: 'execute' },
    { cmd: 'finance', desc: 'Open Financial Vault', action: 'execute' },
    { cmd: 'dropzone', desc: 'Open Staging Dropzone', action: 'execute' },
    { cmd: '/apply GoTo - Frontend Intern #internship', desc: 'Quick record internship application', action: 'prefill' },
    { cmd: '/task Review feedback HR !high', desc: 'Add P1 daily focus task', action: 'prefill' },
    { cmd: '/exp 35000 Lunch Bento #bca', desc: 'Record instant expense', action: 'prefill' },
  ];

  const isSlashInput = input.trim().startsWith('/');

  return (
    <div
      onClick={close}
      className="fixed inset-0 z-[70] flex items-start justify-center pt-6 sm:pt-20 px-3 sm:px-4 pb-4 bg-black/45 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-lowest rounded-2xl border border-outline shadow-2xl max-w-xl w-full max-h-[calc(100dvh-2.5rem)] sm:max-h-[82vh] flex flex-col overflow-hidden space-y-0"
      >
        {/* Input Bar */}
        <form onSubmit={handleExecute} className="flex items-center px-3.5 sm:px-5 py-3.5 sm:py-4 border-b border-outline gap-2 sm:gap-3 shrink-0">
          <div className="w-8 h-8 rounded-full bg-primary-container/15 flex items-center justify-center text-primary-container shrink-0">
            <Command className="w-4 h-4" />
          </div>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setFeedback(null);
            }}
            placeholder="Search tasks, notes, career, or type /command..."
            className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-on-surface focus:outline-none placeholder:text-on-surface-variant font-sans"
          />
          <button
            type="submit"
            className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-inverse-surface dark:bg-primary-container hover:bg-black dark:hover:bg-primary text-inverse-on-surface dark:text-white text-xs font-semibold transition shrink-0"
          >
            <span className="hidden sm:inline">Enter</span>
            <CornerDownLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="Close command bar"
            className="w-8 h-8 rounded-full hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Feedback Banner */}
        {feedback && (
          <div className="px-4 sm:px-5 py-2.5 bg-danger-container border-b border-danger/30 text-xs text-danger font-medium shrink-0">
            {feedback}
          </div>
        )}

        {/* Live Search Results OR Quick Suggestions */}
        <div className="p-3 sm:p-3.5 space-y-1 flex-1 min-h-0 overflow-y-auto">
          {input.trim() && !isSlashInput && (
            <div className="space-y-1 mb-2">
              <div className="px-3 py-1 text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                <Search className="w-3 h-3" />
                <span>Workspace Matches ({searchResults.length})</span>
              </div>
              {searchResults.length === 0 ? (
                <p className="px-3.5 py-2 text-xs text-on-surface-variant">
                  No matching items across Tasks, Career, Notes, or Finance.
                </p>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      onNavigate?.(res.moduleTab);
                      onShowNotice?.(`Opened ${res.group}: ${res.title}`);
                      close();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl hover:bg-surface-container-high text-left transition group"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-semibold text-on-surface group-hover:text-primary-container block truncate">
                        {res.title}
                      </span>
                      <span className="text-[11px] text-on-surface-variant block truncate">
                        {res.subtitle}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-semibold text-on-surface-variant shrink-0">
                      {res.group}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          <div className="px-3 py-1 text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider">
            Quick Actions &amp; Commands
          </div>
          {suggestions.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                if (item.action === 'execute') {
                  runCommand(item.cmd);
                } else {
                  setInput(item.cmd);
                  inputRef.current?.focus();
                }
              }}
              className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3.5 py-2 rounded-xl hover:bg-surface-container-high text-left transition group"
            >
              <span className="font-mono text-xs text-on-surface font-medium group-hover:text-primary-container truncate max-w-full">
                {item.cmd}
              </span>
              <span className="text-[11px] sm:text-xs text-on-surface-variant flex items-center gap-1 sm:shrink-0 break-words">
                {item.desc}
                <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </span>
            </button>
          ))}
        </div>

        {/* Bottom footer hint */}
        <div className="px-5 py-2.5 bg-surface-container-low border-t border-outline flex items-center justify-between text-[11px] text-on-surface-variant">
          <span>Press Esc to close</span>
          <span className="font-mono">Personal OS chemicv11</span>
        </div>
      </div>
    </div>
  );
}
