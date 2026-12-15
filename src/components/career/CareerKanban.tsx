'use client';

import React, { useState, useMemo } from 'react';
import { CareerPipeline, CareerStage } from '@/types/database';
import { toLocalDateKey } from '@/lib/budget-utils';
import { useCareerStore } from '@/stores/useCareerStore';
import { useSyncStore } from '@/lib/supabase-sync';
import { CareerCard } from './CareerCard';
import { CategoryFilter } from './CategoryFilter';
import { CareerModal } from './CareerModal';
import { CareerFollowUpModal } from './CareerFollowUpModal';
import { PipelineMark, FocusMark } from '@/components/icons/ChemicIcons';
import {
  Plus,
  Download,
  Lightbulb,
  RefreshCw,
  LayoutGrid,
  List,
  Video,
} from 'lucide-react';

export function CareerKanban() {
  const { items, filter, setFilter, addItem, updateItem, deleteItem, moveStage } =
    useCareerStore();
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CareerPipeline | null>(null);
  const [followUpItem, setFollowUpItem] = useState<CareerPipeline | null>(null);
  const [isFollowUpOpen, setIsFollowUpOpen] = useState(false);
  const [targetStage, setTargetStage] = useState<CareerStage>('applied');
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CareerStage | null>(null);
  const [mobileView, setMobileView] = useState<'kanban' | 'list'>('list');
  const [mobileSelectedStage, setMobileSelectedStage] = useState<CareerStage>('applied');

  // Filtered items based on active category filter
  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.category === filter);
  }, [items, filter]);

  // Counts for filter tabs
  const counts = useMemo(() => {
    return {
      all: items.length,
      internship: items.filter((i) => i.category === 'internship').length,
      job: items.filter((i) => i.category === 'job').length,
    };
  }, [items]);

  // Metrics
  const activeCount = items.filter(
    (i) => i.stage !== 'rejected' && i.stage !== 'offer'
  ).length;
  const interviewCount = items.filter((i) => i.stage === 'interview').length;

  const urgentFollowUpCount = items.filter((i) => {
    if (!i.next_follow_up_date) return false;
    const diff =
      (new Date(i.next_follow_up_date).getTime() - new Date().setHours(0, 0, 0, 0)) /
      (1000 * 60 * 60 * 24);
    return diff <= 2;
  }).length;

  // Column definitions with refreshed semantic stage dot colors
  const columns: { stage: CareerStage; label: string; dotColor: string }[] = [
    { stage: 'wishlist', label: 'Wishlist', dotColor: 'bg-zinc-400' },
    { stage: 'applied', label: 'Applied', dotColor: 'bg-tertiary' },
    { stage: 'assessment', label: 'Assessment', dotColor: 'bg-primary-container' },
    { stage: 'interview', label: 'Interview', dotColor: 'bg-slate-400' },
    { stage: 'offer', label: 'Offer', dotColor: 'bg-success' },
    { stage: 'rejected', label: 'Rejected', dotColor: 'bg-danger' },
  ];

  const handleOpenAdd = (stage: CareerStage = 'applied') => {
    setEditingItem(null);
    setTargetStage(stage);
    setIsModalOpen(true);
  };

  const handleEdit = (item: CareerPipeline) => {
    setEditingItem(item);
    setIsModalOpen(true);
  };

  const handleSave = (data: Omit<CareerPipeline, 'id' | 'created_at' | 'updated_at'>) => {
    if (editingItem) {
      updateItem(editingItem.id, data);
      setEditingItem(null);
    } else {
      addItem({ ...data, stage: targetStage });
    }
  };

  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(items, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `career-pipeline-${toLocalDateKey()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const showEmailTemplate = () => {
    const sample = `Hi [Recruiter Name],\n\nI hope you are doing well.\n\nI am writing to follow up on my application for the [Role Name] position submitted on [Date]. I remain very interested in the role and would welcome the chance to discuss how I can contribute to your team.\n\nThank you,\nFerrel`;
    navigator.clipboard.writeText(sample);
    setTemplateNotice('Follow-up email template copied to clipboard!');
    setTimeout(() => setTemplateNotice(null), 3500);
  };

  return (
    <section className="relative w-full space-y-4 sm:space-y-5">
      {/* Header & Interactive Filter Bar */}
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-on-surface-variant text-[11px] font-semibold tracking-[0.08em] uppercase">
              <span className="inline-flex w-2 h-2 rounded-full bg-primary-container" />
              <span>Personal OS • Career &amp; Internship</span>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-[28px] font-semibold text-on-surface tracking-[-0.025em]">
              Career &amp; Internship Pipeline
            </h1>
            <p className="text-xs text-on-surface-variant">
              Track job applications, recruitment stages, CV versions, and follow-up schedules.
            </p>
          </div>

          {/* Action Controls */}
          <div className="w-full sm:w-auto flex items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportJSON}
              className="flex-1 sm:flex-initial justify-center min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full apple-surface-inset text-on-surface hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5 text-on-surface-variant" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenAdd('applied')}
              className="flex-1 sm:flex-initial justify-center min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface shadow-sm transition text-xs font-semibold active:scale-[0.98]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Application</span>
            </button>
          </div>
        </div>

        {/* Segment Tabs Row & Sync Info */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <CategoryFilter
            activeFilter={filter}
            counts={counts}
            onFilterChange={setFilter}
          />

          <div className="hidden lg:flex items-center gap-2 apple-surface-inset px-3.5 py-1.5 rounded-full text-xs text-on-surface-variant font-mono">
            <RefreshCw className="w-3.5 h-3.5 text-primary-container" />
            <span>Last synced: {lastSyncedAt ? `Today, ${lastSyncedAt} WIB` : 'Connecting...'}</span>
          </div>
        </div>
      </div>

      {/* Compact 3-Metric Pipeline Strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="apple-glass p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant block truncate">
              Active
            </span>
            <span className="text-lg sm:text-2xl font-semibold tracking-tight text-on-surface tabular-nums">
              {activeCount}
            </span>
          </div>
          <PipelineMark active className="w-4 h-4 sm:w-5 sm:h-5 text-on-surface shrink-0" />
        </div>

        <div className="apple-glass p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant block truncate">
              Follow-Up
            </span>
            <span className="text-lg sm:text-2xl font-semibold tracking-tight text-primary-container tabular-nums">
              {urgentFollowUpCount}
            </span>
          </div>
          <FocusMark active className="w-4 h-4 sm:w-5 sm:h-5 text-on-surface shrink-0" />
        </div>

        <div className="apple-glass p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant block truncate">
              Interviews
            </span>
            <span className="text-lg sm:text-2xl font-semibold tracking-tight text-tertiary tabular-nums">
              {interviewCount}
            </span>
          </div>
          <Video className="w-4 h-4 sm:w-5 sm:h-5 text-tertiary shrink-0" />
        </div>
      </div>

      {/* Mobile View Toggle Bar */}
      <div className="sm:hidden flex items-center justify-between gap-2 p-1 rounded-2xl apple-surface-inset">
        <div className="flex items-center gap-1 w-full">
          <button
            type="button"
            onClick={() => setMobileView('list')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-semibold transition ${
              mobileView === 'list'
                ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                : 'text-on-surface-variant'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List by Stage</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileView('kanban')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-semibold transition ${
              mobileView === 'kanban'
                ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                : 'text-on-surface-variant'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Kanban Board</span>
          </button>
        </div>
      </div>

      {/* Mobile List View per Selected Stage */}
      {mobileView === 'list' && (
        <div className="sm:hidden flex flex-col gap-3">
          <div className="flex gap-1.5 overflow-x-auto pb-1 scroll-container scrollbar-none">
            {columns.map((col) => {
              const count = filteredItems.filter((i) => i.stage === col.stage).length;
              const isSelected = mobileSelectedStage === col.stage;
              return (
                <button
                  key={col.stage}
                  type="button"
                  onClick={() => setMobileSelectedStage(col.stage)}
                  className={`flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition shrink-0 ${
                    isSelected
                      ? 'bg-inverse-surface text-inverse-on-surface shadow-xs'
                      : 'apple-surface-inset text-on-surface'
                  }`}
                >
                  <div className={`w-2 h-2 rounded-full ${col.dotColor}`} />
                  <span>{col.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums font-bold ${
                      isSelected
                        ? 'bg-black/15 dark:bg-black/15 text-current'
                        : 'bg-black/[0.06] dark:bg-white/[0.08] text-on-surface-variant'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3">
            {(() => {
              const activeCol = columns.find((c) => c.stage === mobileSelectedStage) || columns[0];
              const colItems = filteredItems.filter((i) => i.stage === activeCol.stage);
              return colItems.length === 0 ? (
                <div className="p-8 rounded-2xl apple-glass text-center flex flex-col items-center justify-center gap-2">
                  <span className="text-xs font-semibold text-on-surface">
                    No applications in {activeCol.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenAdd(activeCol.stage)}
                    className="mt-1 px-4 py-1.5 rounded-full bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-xs font-semibold transition"
                  >
                    + Add Application
                  </button>
                </div>
              ) : (
                colItems.map((item) => (
                  <CareerCard
                    key={item.id}
                    item={item}
                    onEdit={handleEdit}
                    onMoveStage={moveStage}
                    onDelete={deleteItem}
                    onOpenFollowUp={(it) => {
                      setFollowUpItem(it);
                      setIsFollowUpOpen(true);
                    }}
                  />
                ))
              );
            })()}
          </div>
        </div>
      )}

      {/* Kanban Board Grid (Horizontal Scrollable on Small Screens) */}
      <div className={`gap-4 overflow-x-auto pb-4 pt-1 items-start snap-x ${mobileView === 'list' ? 'hidden sm:flex' : 'flex'}`}>
        {columns.map((col) => {
          const colItems = filteredItems.filter((i) => i.stage === col.stage);
          const isTargeted = dragOverStage === col.stage;

          return (
            <div
              key={col.stage}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverStage !== col.stage) {
                  setDragOverStage(col.stage);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverStage(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStage(null);
                const itemId = e.dataTransfer.getData('text/plain');
                if (itemId) {
                  moveStage(itemId, col.stage);
                }
              }}
              className={`flex-shrink-0 w-[272px] sm:w-80 max-w-[86vw] flex flex-col gap-3 p-3.5 rounded-2xl border min-h-[380px] sm:min-h-[480px] snap-start transition-all ${
                isTargeted
                  ? 'bg-primary-fixed/30 border-primary-container ring-2 ring-primary-container/20'
                  : 'bg-black/[0.025] dark:bg-white/[0.025] border-black/[0.06] dark:border-white/[0.07]'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-1 pt-1">
                <div className="flex items-center gap-2">
                  <div className={`w-2.5 h-2.5 rounded-full ${col.dotColor}`} />
                  <span className="text-xs font-semibold text-on-surface uppercase tracking-[0.06em]">
                    {col.label}
                  </span>
                  <span className="w-5 h-5 rounded-full apple-surface-inset text-on-surface-variant flex items-center justify-center text-[11px] font-mono font-bold">
                    {colItems.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenAdd(col.stage)}
                  className="w-7 h-7 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
                  title={`Add to ${col.label}`}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Column Cards Container */}
              <div className="flex flex-col gap-3 flex-1">
                {colItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-6 rounded-2xl apple-surface-inset text-center gap-2 my-auto">
                    <span className="text-xs font-semibold text-on-surface">
                      No applications in {col.label}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">
                      Add a new application or target company to this stage.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenAdd(col.stage)}
                      className="mt-1 px-3 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.09] dark:hover:bg-white/[0.11] text-on-surface text-[11px] font-semibold transition"
                    >
                      + Add Application
                    </button>
                  </div>
                ) : (
                  colItems.map((item) => (
                    <CareerCard
                      key={item.id}
                      item={item}
                      onEdit={handleEdit}
                      onMoveStage={moveStage}
                      onDelete={deleteItem}
                      onOpenFollowUp={(it) => {
                        setFollowUpItem(it);
                        setIsFollowUpOpen(true);
                      }}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Bento Insight Bar */}
      <div className="apple-glass p-4 sm:p-5 rounded-2xl sm:rounded-3xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-primary-fixed border border-primary-container/25 flex items-center justify-center text-primary-container flex-shrink-0">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-xs md:text-sm font-semibold text-on-surface">
              Career Pipeline Pro-Tip
            </span>
            <p className="text-xs text-on-surface-variant">
              Align CV keywords with the ATS job description before submitting, and send a polite follow-up after 5–7 business days.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
          <button
            type="button"
            onClick={showEmailTemplate}
            className="w-full md:w-auto min-h-[40px] px-4 py-2 rounded-full apple-surface-inset hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-on-surface text-xs font-semibold transition"
          >
            Copy Follow-up Email Template
          </button>
        </div>
      </div>

      {/* Toast Notice for template copy */}
      {templateNotice && (
        <div className="fixed bottom-24 inset-x-3 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 text-center sm:text-left apple-glass text-on-surface text-xs font-medium px-4 py-2.5 rounded-full">
          {templateNotice}
        </div>
      )}

      {/* Add / Edit Stepper Modal */}
      <CareerModal
        isOpen={isModalOpen}
        initialData={editingItem}
        onClose={() => {
          setIsModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSave}
      />

      {/* 1-Click Career Follow-Up Generator Modal */}
      <CareerFollowUpModal
        item={followUpItem}
        isOpen={isFollowUpOpen}
        onClose={() => {
          setIsFollowUpOpen(false);
          setFollowUpItem(null);
        }}
        onShowNotice={(msg) => setTemplateNotice(msg)}
      />
    </section>
  );
}
