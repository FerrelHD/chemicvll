'use client';

import React, { useState, useEffect } from 'react';
import { useDropzoneStore } from '@/stores/useDropzoneStore';
import { RelayMark } from '@/components/icons/ChemicIcons';
import {
  Copy,
  Check,
  Pin,
  Trash2,
  ExternalLink,
  Code,
  FileText,
  Send,
  Timer,
  Terminal,
} from 'lucide-react';

export function DropzonePanel() {
  const { items, addItem, deleteItem, togglePin, purgeExpired } = useDropzoneStore();
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'code' | 'links'>('all');

  // Automated 24-hour purge on mount
  useEffect(() => {
    purgeExpired();
  }, [purgeExpired]);

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    addItem(input);
    setInput('');
  };

  const filteredItems = items.filter((item) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'code') return item.type === 'code';
    if (activeTab === 'links') return item.type === 'link';
    return true;
  });

  const sortedItems = [...filteredItems].sort((a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0));

  const linkCount = items.filter((i) => i.type === 'link').length;
  const codeCount = items.filter((i) => i.type === 'code').length;
  const unpinnedCount = items.filter((i) => !i.is_pinned).length;

  const totalBytes = items.reduce((sum, item) => sum + new TextEncoder().encode(item.content || '').length, 0);
  const maxQuotaBytes = 5 * 1024 * 1024; // 5 MB browser localStorage budget
  const usedDisplay =
    totalBytes >= 1024 * 1024
      ? `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`
      : totalBytes >= 1024
      ? `${(totalBytes / 1024).toFixed(1)} KB`
      : `${totalBytes} B`;
  const capacityPct = totalBytes === 0 ? 0 : Math.min(100, Math.max(1, Math.round((totalBytes / maxQuotaBytes) * 100)));

  // Quick scratchpad snippets
  const scratchpadSnippets = [
    { title: 'Docker Prune', cmd: 'docker system prune -af --volumes' },
    { title: 'Kill Port 3000', cmd: 'npx kill-port 3000' },
    { title: 'Supabase Migrations', cmd: 'supabase db push' },
    { title: 'Git Stash & Pull', cmd: 'git stash && git pull --rebase && git stash pop' },
  ];

  return (
    <section className="space-y-4 sm:space-y-5">
      {/* Compact Header & Purge Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <RelayMark active className="w-6 h-6 text-on-surface shrink-0" />
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-on-surface tracking-tight">
              Dropzone <span className="text-primary-container">Vault</span>
            </h1>
            <p className="text-xs text-on-surface-variant">
              Cross-device staging tray for URLs, code snippets, and quick notes.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (confirm('Clear all unpinned temporary stash items?')) {
              items.filter((i) => !i.is_pinned).forEach((i) => deleteItem(i.id));
            }
          }}
          className="self-start sm:self-auto flex items-center gap-1.5 min-h-[40px] bg-surface-container-lowest hover:bg-danger-container hover:text-danger text-on-surface px-3.5 py-1.5 rounded-full border border-outline shadow-bento text-xs font-semibold transition"
        >
          <Trash2 className="w-3.5 h-3.5 text-danger" />
          <span>Purge Unpinned ({unpinnedCount})</span>
        </button>
      </div>

      {/* Action-First Instant Stash Input */}
      <div className="bg-surface-container-lowest p-3 sm:p-4 rounded-2xl border border-outline shadow-bento">
        <form onSubmit={handleAdd} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Paste URL, cURL command, snippet, or quick note..."
            className="min-w-0 flex-1 min-h-[44px] px-3.5 sm:px-4 py-2.5 rounded-xl bg-surface-container-low border border-outline text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
          />
          <button
            type="submit"
            className="shrink-0 min-h-[44px] flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-xl bg-inverse-surface dark:bg-primary-container text-inverse-on-surface dark:text-white text-xs font-semibold hover:bg-black dark:hover:bg-primary transition shadow-sm active:scale-95"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
        </form>
      </div>

      {/* Compact Status Strip */}
      <div className="bg-surface-container-lowest rounded-2xl px-4 py-3 border border-outline shadow-bento flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-on-surface-variant tabular-nums">
          <span className="font-semibold text-on-surface">{usedDisplay} / 5 MB</span>
          <span>•</span>
          <span>{items.length} {items.length === 1 ? 'item' : 'items'}</span>
          <span>•</span>
          <span>{linkCount} {linkCount === 1 ? 'link' : 'links'}</span>
          <span>•</span>
          <span>{codeCount} {codeCount === 1 ? 'snippet' : 'snippets'}</span>
          <span>•</span>
          <span className="inline-flex items-center gap-1 text-on-surface-variant">
            <Timer className="w-3.5 h-3.5 text-primary-container" />
            Auto-purge 24h
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 sm:w-36">
          <div className="flex-1 bg-surface-container-high h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-primary-container h-full rounded-full transition-all duration-300"
              style={{ width: `${capacityPct}%` }}
            />
          </div>
          <span className="text-[11px] font-bold text-primary-container tabular-nums">
            {capacityPct}%
          </span>
        </div>
      </div>

      {/* Main Workspace: Filter + Items Grid & Scratchpad */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Dropzone Items (8 Cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Filter Pills */}
          <div className="flex items-center gap-1 bg-surface-container p-1 rounded-full border border-outline w-fit max-w-full overflow-x-auto scrollbar-none text-xs font-semibold">
            {(['all', 'code', 'links'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`min-h-[34px] px-3.5 py-1 rounded-full capitalize whitespace-nowrap transition ${
                  activeTab === tab
                    ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab === 'all' ? 'All Stash' : tab === 'code' ? 'Code / Snippets' : 'Links'}
              </button>
            ))}
          </div>

          {/* Items Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sortedItems.length === 0 ? (
              <div className="md:col-span-2 p-8 text-center bg-surface-container-lowest rounded-2xl border border-dashed border-outline text-xs text-on-surface-variant">
                Dropzone is empty. Paste links or snippets above.
              </div>
            ) : (
              sortedItems.map((item) => {
                const isCopied = copiedId === item.id;
                const isLink = item.type === 'link';
                const isCode = item.type === 'code';

                return (
                  <div
                    key={item.id}
                    className={`min-w-0 overflow-hidden p-4 rounded-2xl border bg-surface-container-lowest shadow-bento hover:shadow-bentoHover transition flex flex-col justify-between gap-3 ${
                      item.is_pinned ? 'border-primary-container/50 ring-1 ring-primary-container/20' : 'border-outline'
                    }`}
                  >
                    <div>
                      {/* Meta header */}
                      <div className="flex items-center justify-between text-xs pb-2 border-b border-outline">
                        <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant font-medium">
                          {isLink && <ExternalLink className="w-3 h-3 text-tertiary" />}
                          {isCode && <Code className="w-3 h-3 text-primary-container" />}
                          {!isLink && !isCode && <FileText className="w-3 h-3 text-on-surface-variant" />}
                          <span className="uppercase font-semibold">{item.type}</span>
                          <span>•</span>
                          <span>{item.device_source === 'mobile' ? 'Phone' : 'PC'}</span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => togglePin(item.id)}
                            className={`p-1.5 rounded-full hover:bg-surface-container-high transition ${
                              item.is_pinned ? 'text-primary-container' : 'text-on-surface-variant'
                            }`}
                            title={item.is_pinned ? 'Unpin' : 'Pin to top'}
                          >
                            <Pin className="w-3.5 h-3.5 fill-current" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteItem(item.id)}
                            className="p-1.5 rounded-full text-on-surface-variant hover:text-danger hover:bg-danger-container transition"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Content */}
                      <div className="pt-2">
                        {isCode ? (
                          <pre className="p-2.5 rounded-xl bg-surface-container-low text-xs font-mono text-on-surface overflow-x-auto max-w-full">
                            <code>{item.content}</code>
                          </pre>
                        ) : isLink ? (
                          <a
                            href={item.content}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-tertiary hover:underline break-all font-medium flex items-center gap-1 min-w-0"
                          >
                            <span className="truncate">{item.content}</span>
                            <ExternalLink className="w-3 h-3 flex-shrink-0" />
                          </a>
                        ) : (
                          <p className="text-xs text-on-surface whitespace-pre-wrap leading-relaxed break-words">
                            {item.content}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Copy Footer */}
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, item.content)}
                        className="flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-full bg-surface-container-high hover:bg-surface-dim text-xs font-medium text-on-surface transition"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3 text-success" />
                            <span className="text-success font-bold">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Quick Code Scratchpad (4 Cols) */}
        <div className="lg:col-span-4 space-y-4 min-w-0">
          <div className="bg-surface-container-lowest rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-outline shadow-bento space-y-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-primary-container" />
              <h3 className="text-sm font-bold text-on-surface">Quick Code Scratchpad</h3>
            </div>
            <p className="text-xs text-on-surface-variant">
              Daily developer command snippets. Click to copy directly to clipboard.
            </p>

            <div className="space-y-2.5">
              {scratchpadSnippets.map((snip) => (
                <div
                  key={snip.title}
                  onClick={() => {
                    navigator.clipboard.writeText(snip.cmd);
                    setCopiedId(snip.title);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="p-3 rounded-xl bg-surface-container-low border border-outline hover:border-outline-variant transition cursor-pointer group min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                    <span className="font-semibold text-on-surface truncate">{snip.title}</span>
                    <span className="text-[10px] text-on-surface-variant font-mono group-hover:text-primary-container transition shrink-0">
                      {copiedId === snip.title ? 'Copied!' : 'Click to copy'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-on-surface-variant truncate">
                    {snip.cmd}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
