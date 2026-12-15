'use client';

import React, { useState } from 'react';
import { CareerPipeline, CareerStage } from '@/types/database';
import { getDaysElapsed, getFollowUpStatus } from '@/lib/career-utils';
import { getRadarStatus, generateFollowUpDraft } from '@/lib/career-radar';
import { getPrepProgress } from '@/lib/career-prep';
import {
  Building2,
  ClipboardCheck,
  FileText,
  Globe,
  Pencil,
  Trash2,
  ExternalLink,
  ChevronDown,
  Send,
} from 'lucide-react';

interface CareerCardProps {
  item: CareerPipeline;
  onEdit: (item: CareerPipeline) => void;
  onMoveStage: (id: string, stage: CareerStage) => void;
  onDelete: (id: string) => void;
  onOpenFollowUp?: (item: CareerPipeline) => void;
}

export function CareerCard({ item, onEdit, onMoveStage, onDelete, onOpenFollowUp }: CareerCardProps) {
  const daysElapsed = getDaysElapsed(item.applied_date);
  const followUp = getFollowUpStatus(item.next_follow_up_date);
  const radar = getRadarStatus(item);
  const prep = getPrepProgress(item.prep_data);

  const handleCopyDraft = (e: React.MouseEvent) => {
    e.stopPropagation();
    const draft = generateFollowUpDraft(item, 'email');
    navigator.clipboard.writeText(draft);
  };

  const stageOptions: { value: CareerStage; label: string }[] = [
    { value: 'wishlist', label: 'Wishlist' },
    { value: 'applied', label: 'Applied' },
    { value: 'assessment', label: 'Assessment' },
    { value: 'interview', label: 'Interview' },
    { value: 'offer', label: 'Offer' },
    { value: 'rejected', label: 'Rejected' },
  ];

  const isInternship = item.category === 'internship';

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', item.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      className="apple-glass apple-glass-interactive p-4 rounded-2xl flex flex-col gap-3 group cursor-grab active:cursor-grabbing"
    >
      {/* Category Tag & Platform Source */}
      <div className="flex items-center justify-between flex-wrap gap-1.5">
        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 ${
            isInternship
              ? 'bg-tertiary-fixed text-on-tertiary-fixed'
              : 'bg-primary-container/15 text-primary-container border border-primary-container/30'
          }`}
        >
          {isInternship ? 'Internship' : item.category === 'job' ? 'Full-time' : item.category}
        </span>

        {item.platform_source && (
          <span className="text-xs text-on-surface-variant flex items-center gap-1 font-medium whitespace-nowrap shrink-0">
            <Globe className="w-3 h-3 text-on-surface-variant shrink-0" />
            <span className="truncate max-w-[140px]">via {item.platform_source}</span>
          </span>
        )}
      </div>

      {/* Role Title & Organization Location */}
      <div className="flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <h4 className="font-bold text-sm md:text-base text-on-surface leading-tight">
            {item.role_or_program}
          </h4>
          {item.portal_url && (
            <a
              href={item.portal_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-on-surface-variant hover:text-primary-container p-0.5 transition lg:opacity-40 lg:group-hover:opacity-100"
              title="Open Job Link"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-on-surface-variant text-xs mt-1">
          <Building2 className="w-3.5 h-3.5 flex-shrink-0 text-on-surface-variant" />
          <span className="truncate">
            {item.entity_name}
            {item.location && ` • ${item.location}`}
            {item.work_type && ` (${item.work_type})`}
          </span>
        </div>
      </div>

      {/* Metadata Pill Table */}
      <div className="apple-surface-inset p-2.5 rounded-xl flex flex-col gap-1.5 text-xs">
        {item.applied_date && (
          <div className="flex justify-between items-center gap-2 text-on-surface-variant">
            <span>Applied:</span>
            <span className="text-on-surface font-medium">
              {new Date(item.applied_date).toLocaleDateString('en-US', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}{' '}
              {daysElapsed && (
                <span className="text-on-surface-variant text-[11px] font-mono font-normal">
                  ({daysElapsed})
                </span>
              )}
            </span>
          </div>
        )}

        {item.resume_version && (
          <div className="flex justify-between items-center gap-2 text-on-surface-variant">
            <span>CV:</span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-on-surface font-mono text-[11px] border border-black/[0.06] dark:border-white/[0.08] font-medium truncate max-w-[170px]">
              <FileText className="w-3 h-3 text-primary-container flex-shrink-0" />
              <span className="truncate">{item.resume_version}</span>
            </span>
          </div>
        )}

        {item.stipend_or_salary && (
          <div className="flex justify-between items-center gap-2 text-on-surface-variant">
            <span>Compensation:</span>
            <span className="text-on-surface font-medium truncate max-w-[170px]">
              {item.stipend_or_salary}
            </span>
          </div>
        )}

        {item.deadline && (
          <div className="flex justify-between items-center gap-2 text-on-surface-variant">
            <span>Deadline:</span>
            <span className="text-on-surface font-medium">
              {new Date(item.deadline).toLocaleDateString('en-US', {
                day: 'numeric',
                month: 'short',
              })}
            </span>
          </div>
        )}
      </div>

      {/* Interview Prep Progress Badge */}
      {(prep.hasContent || item.stage === 'interview' || item.stage === 'assessment') && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(item);
          }}
          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors w-full text-left ${
            prep.total > 0 && prep.completed === prep.total
              ? 'bg-success-container text-success'
              : prep.hasContent
              ? 'bg-primary-fixed/50 text-on-primary-fixed-variant border border-primary-container/25'
              : 'bg-surface-container-high/70 text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {prep.total > 0
                ? `Prep ${prep.completed}/${prep.total}`
                : prep.hasContent
                ? 'Company Dossier Ready'
                : 'Tambah Interview Prep'}
            </span>
          </span>
          <span className="text-[10px] opacity-80">Buka →</span>
        </button>
      )}

      {/* Automated Radar Urgency Banner */}
      {radar.isUrgent && (
        <div className="flex items-center justify-between flex-wrap gap-2 p-2.5 rounded-xl bg-primary-fixed/40 border border-primary-container/30 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-primary-container text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-primary-container" />
            <span>{radar.label}</span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onOpenFollowUp) {
                onOpenFollowUp(item);
              } else {
                handleCopyDraft(e);
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-[11px] font-semibold transition active:scale-95"
          >
            <Send className="w-3 h-3" />
            <span>Follow-Up</span>
          </button>
        </div>
      )}

      {/* Urgent Follow-up Alert Pill */}
      {followUp && !radar.isUrgent && (
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold w-fit whitespace-nowrap shrink-0 ${
            followUp.isDue
              ? 'bg-primary-container/15 text-primary-container border border-primary-container/30'
              : 'bg-surface-container-high text-on-surface'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              followUp.isDue ? 'bg-primary-container' : 'bg-primary'
            }`}
          />
          <span className="whitespace-nowrap">{followUp.label}</span>
        </div>
      )}

      {/* Action Footer: Stage Select & Edit/Delete Controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-black/[0.06] dark:border-white/[0.07] mt-0.5">
        <div className="relative">
          <select
            value={item.stage}
            onChange={(e) => onMoveStage(item.id, e.target.value as CareerStage)}
            className="appearance-none apple-surface-inset hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[11px] font-semibold text-on-surface px-2.5 py-1.5 min-h-[36px] max-w-[145px] sm:max-w-none pr-6 rounded-xl cursor-pointer transition-colors outline-none focus:border-primary-container"
          >
            {stageOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Move: {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3 h-3 text-on-surface-variant absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        <div className="flex items-center gap-1 lg:opacity-50 lg:group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() => onOpenFollowUp?.(item)}
            className="w-8 h-8 sm:w-7 sm:h-7 rounded-full hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-primary-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            title="Follow-Up Generator (WA / Email / LinkedIn)"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="w-8 h-8 sm:w-7 sm:h-7 rounded-full hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            title="Edit Application"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirm(`Delete application for ${item.role_or_program} at ${item.entity_name}?`)) {
                onDelete(item.id);
              }
            }}
            className="w-8 h-8 sm:w-7 sm:h-7 rounded-full hover:bg-danger-container hover:text-danger flex items-center justify-center text-on-surface-variant transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            title="Delete Application"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
