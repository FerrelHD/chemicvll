'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CareerPipeline, CareerCategory, CareerStage, CareerPrepData, WorkType } from '@/types/database';
import { toLocalDateKey } from '@/lib/budget-utils';
import {
  createDefaultPrepChecklist,
  getPrepProgress,
  isPrepDataEmpty,
  normalizePrepData,
} from '@/lib/career-prep';
import { X, CheckCircle2, Briefcase, ChevronDown, Plus, Trash2, ListChecks, CheckSquare, Square } from 'lucide-react';

interface CareerModalProps {
  isOpen: boolean;
  initialData?: CareerPipeline | null;
  onClose: () => void;
  onSave: (data: Omit<CareerPipeline, 'id' | 'created_at' | 'updated_at'>) => void;
}

export function CareerModal({ isOpen, initialData, onClose, onSave }: CareerModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const [activeTab, setActiveTab] = useState<'details' | 'prep'>('details');
  const [prepData, setPrepData] = useState<CareerPrepData>(() => normalizePrepData(null));
  const [newCheckLabel, setNewCheckLabel] = useState('');
  const [newQuestion, setNewQuestion] = useState('');

  const [formData, setFormData] = useState({
    entity_name: '',
    role_or_program: '',
    category: 'internship' as CareerCategory,
    stage: 'applied' as CareerStage,
    applied_date: toLocalDateKey(),
    deadline: '',
    platform_source: 'LinkedIn',
    work_type: 'hybrid' as WorkType,
    location: '',
    resume_version: 'CV-SE-v2.pdf',
    stipend_or_salary: '',
    contact_person: '',
    next_follow_up_date: '',
    portal_url: '',
    notes: '',
  });

  useEffect(() => {
    if (initialData) {
      setFormData({
        entity_name: initialData.entity_name || '',
        role_or_program: initialData.role_or_program || '',
        category: initialData.category || 'internship',
        stage: initialData.stage || 'applied',
        applied_date: initialData.applied_date ? toLocalDateKey(initialData.applied_date) : '',
        deadline: initialData.deadline ? toLocalDateKey(initialData.deadline) : '',
        platform_source: initialData.platform_source || '',
        work_type: initialData.work_type || 'hybrid',
        location: initialData.location || '',
        resume_version: initialData.resume_version || '',
        stipend_or_salary: initialData.stipend_or_salary || '',
        contact_person: initialData.contact_person || '',
        next_follow_up_date: initialData.next_follow_up_date || '',
        portal_url: initialData.portal_url || '',
        notes: initialData.notes || '',
      });
      setPrepData(normalizePrepData(initialData.prep_data));
    } else {
      setFormData({
        entity_name: '',
        role_or_program: '',
        category: 'internship',
        stage: 'applied',
        applied_date: toLocalDateKey(),
        deadline: '',
        platform_source: 'LinkedIn',
        work_type: 'hybrid',
        location: 'Jakarta (hybrid)',
        resume_version: 'CV-SE-v2.pdf',
        stipend_or_salary: '',
        contact_person: '',
        next_follow_up_date: '',
        portal_url: '',
        notes: '',
      });
      setPrepData(normalizePrepData(null));
    }
    setActiveTab('details');
    setNewCheckLabel('');
    setNewQuestion('');
  }, [initialData, isOpen]);

  if (!isOpen || !mounted) return null;

  const prepProgress = getPrepProgress(prepData);

  const handleAddChecklistItem = () => {
    const label = newCheckLabel.trim();
    if (!label) return;
    setPrepData((prev) => ({
      ...prev,
      checklist: [
        ...prev.checklist,
        { id: `prep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, label, done: false },
      ],
    }));
    setNewCheckLabel('');
  };

  const handleAddQuestion = () => {
    const q = newQuestion.trim();
    if (!q) return;
    setPrepData((prev) => ({
      ...prev,
      questions_to_ask: [...prev.questions_to_ask, q],
    }));
    setNewQuestion('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.entity_name.trim() || !formData.role_or_program.trim()) {
      setActiveTab('details');
      return;
    }

    const normalizedPrep = normalizePrepData(prepData);

    onSave({
      ...formData,
      applied_date: formData.applied_date ? `${formData.applied_date}T00:00:00Z` : null,
      deadline: formData.deadline ? `${formData.deadline}T00:00:00Z` : null,
      next_follow_up_date: formData.next_follow_up_date || null,
      platform_source: formData.platform_source || null,
      location: formData.location || null,
      resume_version: formData.resume_version || null,
      stipend_or_salary: formData.stipend_or_salary || null,
      contact_person: formData.contact_person || null,
      portal_url: formData.portal_url || null,
      notes: formData.notes || null,
      prep_data: isPrepDataEmpty(normalizedPrep) ? null : normalizedPrep,
    });
    onClose();
  };

  const steps: { stage: CareerStage; label: string }[] = [
    { stage: 'applied', label: 'Screening' },
    { stage: 'assessment', label: 'Assessment' },
    { stage: 'interview', label: 'Interview' },
    { stage: 'offer', label: 'Offering' },
  ];

  const currentStepIndex = steps.findIndex((s) => s.stage === formData.stage);

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="apple-glass rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-0"
      >
        {/* Mobile drag handle */}
        <div className="pt-3 sm:hidden flex justify-center">
          <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full" />
        </div>
        
        {/* Header */}
        <div className="flex items-center justify-between p-5 sm:p-6 pb-3 sm:pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary-container/15 flex items-center justify-center text-primary-container">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-on-surface tracking-tight">
                {initialData ? 'Edit Application Details' : 'Record New Application'}
              </h3>
              <p className="text-xs text-on-surface-variant">
                Manage recruitment pipeline, CV versions, and follow-up timeline
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs: Detail Lamaran vs Interview Prep */}
        <div className="px-5 sm:px-6 pt-2.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2 bg-surface/95">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'details'
                ? 'border-primary-container text-primary-container'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Detail Lamaran
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('prep')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
              activeTab === 'prep'
                ? 'border-primary-container text-primary-container'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span>Interview Prep</span>
            {prepProgress.total > 0 ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary-container/15 text-primary-container tabular-nums">
                {prepProgress.completed}/{prepProgress.total}
              </span>
            ) : (formData.stage === 'interview' || formData.stage === 'assessment') && (
              <span className="w-1.5 h-1.5 rounded-full bg-primary-container" />
            )}
          </button>
        </div>

        {/* Recruitment Pipeline Stepper */}
        <div className="px-5 sm:px-6 py-2.5 sm:py-3 bg-surface-container-low/60 border-b border-outline/20">
          <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider block mb-2">
            Recruitment Pipeline Stages
          </span>
          <div className="flex items-center justify-between">
            {steps.map((step, idx) => {
              const isPassed = currentStepIndex >= idx;
              const isCurrent = formData.stage === step.stage;

              return (
                <button
                  key={step.stage}
                  type="button"
                  onClick={() => setFormData({ ...formData, stage: step.stage })}
                  className="flex flex-col sm:flex-row items-center gap-1 sm:gap-1.5 focus:outline-none group"
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                      isCurrent
                        ? 'bg-primary-container/20 text-primary-container border border-primary-container/45'
                        : isPassed
                        ? 'bg-primary-container/15 text-primary-container border border-primary-container/30'
                        : 'bg-surface-container-high text-on-surface-variant'
                    }`}
                  >
                    {isPassed ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                  </div>
                  <span
                    className={`text-[10px] sm:text-xs transition-colors ${
                      isCurrent
                        ? 'font-bold text-on-surface'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    {step.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form id="career-modal-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          <div className={activeTab === 'details' ? 'space-y-4' : 'hidden'}>
          
          {/* Row 1: Company & Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Company / Organization *
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder="e.g. Tokopedia, Traveloka, BCA"
                  value={formData.entity_name}
                  onChange={(e) => setFormData({ ...formData, entity_name: e.target.value })}
                  className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Role / Position *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Software Engineer Intern"
                value={formData.role_or_program}
                onChange={(e) => setFormData({ ...formData, role_or_program: e.target.value })}
                className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>
          </div>

          {/* Row 2: Category & Work Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Category
              </label>
              <div className="relative">
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value as CareerCategory })}
                  className="w-full appearance-none bg-surface-container-low hover:bg-surface-container-lowest border border-outline/30 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-3 py-2 pr-8 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                >
                  <option value="internship">Internship</option>
                  <option value="job">Full-time</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Work Type
              </label>
              <div className="relative">
                <select
                  value={formData.work_type}
                  onChange={(e) => setFormData({ ...formData, work_type: e.target.value as WorkType })}
                  className="w-full appearance-none bg-surface-container-low hover:bg-surface-container-lowest border border-outline/30 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-3 py-2 pr-8 text-base sm:text-xs font-semibold text-on-surface transition-all cursor-pointer outline-none"
                >
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">Onsite</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Source / Platform
              </label>
              <input
                type="text"
                placeholder="LinkedIn, Glints, Referral..."
                value={formData.platform_source}
                onChange={(e) => setFormData({ ...formData, platform_source: e.target.value })}
                className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>
          </div>

          {/* Row 3: CV Version & Gaji / Saku */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Submitted Resume Version
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="e.g. CV-SE-v2.pdf, CV-Backend-Go.pdf"
                  value={formData.resume_version}
                  onChange={(e) => setFormData({ ...formData, resume_version: e.target.value })}
                  className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Estimated Salary / Stipend
              </label>
              <input
                type="text"
                placeholder="e.g. Rp 4.500.000 / mo"
                value={formData.stipend_or_salary}
                onChange={(e) => setFormData({ ...formData, stipend_or_salary: e.target.value })}
                className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>
          </div>

          {/* Row 4: Applied Date & Follow-Up Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Applied Date
              </label>
              <input
                type="date"
                value={formData.applied_date}
                onChange={(e) => setFormData({ ...formData, applied_date: e.target.value })}
                className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Assessment Deadline
              </label>
              <input
                type="date"
                value={formData.deadline}
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Follow-up Schedule
              </label>
              <input
                type="date"
                value={formData.next_follow_up_date}
                onChange={(e) => setFormData({ ...formData, next_follow_up_date: e.target.value })}
                className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>
          </div>

          {/* Row 5: Portal URL & Contact Person */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Job Listing / Meet Link
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={formData.portal_url}
                onChange={(e) => setFormData({ ...formData, portal_url: e.target.value })}
                className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Recruiter / HR Contact
              </label>
              <input
                type="text"
                placeholder="HR name or email..."
                value={formData.contact_person}
                onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>
          </div>

          {/* Row 6: Notes */}
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Notes &amp; Interview Preparation
            </label>
            <textarea
              rows={3}
              placeholder="Stack notes, take-home challenge progress, interview tips..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container resize-none"
            />
          </div>
          </div>

          {activeTab === 'prep' && (
            <div className="space-y-4">
              {/* Company Research */}
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Company Dossier &amp; Riset Role
                </label>
                <textarea
                  rows={4}
                  placeholder="Produk utama, tech stack, model bisnis, budaya kerja, atau catatan hasil riset interview..."
                  value={prepData.company_research}
                  onChange={(e) =>
                    setPrepData((prev) => ({ ...prev, company_research: e.target.value }))
                  }
                  className="w-full bg-surface-container-low border border-outline/30 rounded-xl px-3 py-2.5 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container resize-y"
                />
              </div>

              {/* Prep Checklist */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-on-surface">
                    Checklist Persiapan
                  </label>
                  {prepData.checklist.length === 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPrepData((prev) => ({
                          ...prev,
                          checklist: createDefaultPrepChecklist(),
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-container hover:underline"
                    >
                      <ListChecks className="w-3 h-3" />
                      <span>Muat Template Default</span>
                    </button>
                  )}
                </div>

                {prepData.checklist.length > 0 && (
                  <div className="space-y-1.5">
                    {prepData.checklist.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-container-low border border-outline/30"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setPrepData((prev) => ({
                              ...prev,
                              checklist: prev.checklist.map((c) =>
                                c.id === item.id ? { ...c, done: !c.done } : c
                              ),
                            }))
                          }
                          className="flex items-center gap-2 text-left flex-1 min-w-0 text-xs"
                        >
                          {item.done ? (
                            <CheckSquare className="w-4 h-4 text-primary-container shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-on-surface-variant shrink-0" />
                          )}
                          <span
                            className={`truncate ${
                              item.done
                                ? 'line-through text-on-surface-variant'
                                : 'text-on-surface font-medium'
                            }`}
                          >
                            {item.label}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPrepData((prev) => ({
                              ...prev,
                              checklist: prev.checklist.filter((c) => c.id !== item.id),
                            }))
                          }
                          className="p-1 rounded-full text-on-surface-variant hover:text-danger transition"
                          aria-label={`Hapus ${item.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCheckLabel}
                    onChange={(e) => setNewCheckLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChecklistItem();
                      }
                    }}
                    placeholder="Tambah item checklist persiapan..."
                    className="flex-1 min-h-[38px] bg-surface-container-low border border-outline/30 rounded-xl px-3 py-1.5 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                  />
                  <button
                    type="button"
                    onClick={handleAddChecklistItem}
                    className="min-h-[38px] px-3 rounded-xl bg-surface-container-high hover:bg-primary-container/15 hover:text-primary-container border border-transparent hover:border-primary-container/30 text-xs font-semibold text-on-surface transition inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              </div>

              {/* Questions to Ask HR / User */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-on-surface">
                  Daftar Pertanyaan untuk HR / User
                </label>
                {prepData.questions_to_ask.length > 0 && (
                  <div className="space-y-1.5">
                    {prepData.questions_to_ask.map((q, idx) => (
                      <div
                        key={`${idx}-${q.slice(0, 12)}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-container-low border border-outline/30 text-xs"
                      >
                        <span className="text-on-surface flex-1">{q}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setPrepData((prev) => ({
                              ...prev,
                              questions_to_ask: prev.questions_to_ask.filter((_, i) => i !== idx),
                            }))
                          }
                          className="p-1 rounded-full text-on-surface-variant hover:text-danger transition shrink-0"
                          aria-label="Hapus pertanyaan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newQuestion}
                    onChange={(e) => setNewQuestion(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddQuestion();
                      }
                    }}
                    placeholder="cth. Bagaimana ekspektasi 90 hari pertama di tim ini?"
                    className="flex-1 min-h-[38px] bg-surface-container-low border border-outline/30 rounded-xl px-3 py-1.5 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
                  />
                  <button
                    type="button"
                    onClick={handleAddQuestion}
                    className="min-h-[38px] px-3 rounded-xl bg-surface-container-high hover:bg-primary-container/15 hover:text-primary-container border border-transparent hover:border-primary-container/30 text-xs font-semibold text-on-surface transition inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Sticky/Fixed Footer Controls */}
        <div className="flex items-center justify-end gap-2.5 p-4 sm:px-6 sm:py-3.5 border-t border-black/[0.06] dark:border-white/[0.08] bg-surface/95 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 sm:flex-initial justify-center px-5 py-2 rounded-full apple-surface-inset text-xs font-medium text-on-surface-variant hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition inline-flex items-center"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="career-modal-form"
            className="min-h-[44px] flex-1 sm:flex-initial justify-center px-6 py-2 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold shadow-md transition active:scale-95 inline-flex items-center"
          >
            Save Application
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
