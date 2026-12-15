'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { toLocalDateKey } from '@/lib/budget-utils';
import { CareerPipeline } from '@/types/database';
import { useCareerStore } from '@/stores/useCareerStore';
import {
  X,
  MessageSquare,
  Mail,
  Linkedin,
  Copy,
  Check,
  Send,
  CalendarCheck,
} from 'lucide-react';
import { motion } from 'framer-motion';

export type FollowUpChannel = 'whatsapp' | 'email' | 'linkedin';

interface CareerFollowUpModalProps {
  item: CareerPipeline | null;
  isOpen: boolean;
  onClose: () => void;
  onShowNotice?: (msg: string) => void;
}

export function CareerFollowUpModal({
  item,
  isOpen,
  onClose,
  onShowNotice,
}: CareerFollowUpModalProps) {
  const [mounted, setMounted] = useState(false);
  const updateItem = useCareerStore((s) => s.updateItem);
  const [channel, setChannel] = useState<FollowUpChannel>('whatsapp');
  const [recruiterName, setRecruiterName] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [copied, setCopied] = useState(false);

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

  useEffect(() => {
    if (item && isOpen) {
      const contact = item.contact_person || 'Hiring Team';
      setRecruiterName(contact);
      generateText(channel, item, contact);
    }
  }, [item, isOpen, channel]);

  if (!isOpen || !item || !mounted) return null;

  const generateText = (ch: FollowUpChannel, data: CareerPipeline, recruiter: string) => {
    const role = data.role_or_program;
    const company = data.entity_name;
    const appliedStr = data.applied_date
      ? new Date(data.applied_date).toLocaleDateString('en-US', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : 'a few days ago';

    if (ch === 'whatsapp') {
      setMessageBody(
        `Hi ${recruiter}, I'm Ferrel. Following up politely regarding my application for the ${role} position at ${company} submitted on ${appliedStr}.\n\nI remain very excited about the opportunity to contribute to ${company}. Could you share any updates on the next steps in the selection process?\n\nThank you very much for your time!`
      );
    } else if (ch === 'email') {
      setMessageBody(
        `Subject: Application Follow-up - ${role} - Ferrel\n\nDear ${recruiter} / ${company} Recruiting Team,\n\nI hope you are doing well.\n\nI am writing to kindly follow up on my application for the ${role} position at ${company}, submitted on ${appliedStr}.\n\nI am very enthusiastic about bringing my technical skills to the ${company} team. Please let me know if any additional details or portfolio materials would be helpful.\n\nThank you for your time and consideration.\n\nBest regards,\nFerrel\nPortfolio: chemicvll.vercel.app`
      );
    } else {
      setMessageBody(
        `Hi ${recruiter}, nice to connect! I'm Ferrel and I recently applied for the ${role} role at ${company} (${appliedStr}). Very excited about ${company}'s work—would love to connect here!`
      );
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(messageBody);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    onShowNotice?.('Follow-up draft copied to clipboard');
  };

  const handleOpenWhatsApp = () => {
    const encoded = encodeURIComponent(messageBody);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
    markAsFollowedUp();
  };

  const handleOpenMailto = () => {
    const lines = messageBody.split('\n');
    let subject = `Application Follow-up: ${item.role_or_program} - Ferrel`;
    let body = messageBody;

    if (lines[0].startsWith('Subject: ')) {
      subject = lines[0].replace('Subject: ', '').trim();
      body = lines.slice(1).join('\n').trim();
    }

    const mailtoUrl = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoUrl;
    markAsFollowedUp();
  };

  const markAsFollowedUp = () => {
    // Postpone radar by setting next follow-up date 7 days from now
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 7);

    updateItem(item.id, {
      next_follow_up_date: toLocalDateKey(nextDate),
      applied_date: new Date().toISOString(), // reset radar timer
    });

    onShowNotice?.(`Follow-up logged! Radar reset for ${item.entity_name}.`);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70">
      <div className="absolute inset-0 -z-10" onClick={onClose} />

      <motion.div
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 50, opacity: 0 }}
        transition={{ type: 'spring', damping: 26, stiffness: 350 }}
        className="w-full sm:max-w-lg apple-glass shadow-2xl rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Mobile drag handle */}
        <div className="w-12 h-1.5 bg-outline-variant/60 rounded-full mx-auto sm:hidden -mt-1 mb-3" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-full bg-primary-fixed/60 flex items-center justify-center text-primary-container shrink-0">
              <Send className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-sm sm:text-base text-on-surface truncate">
                Follow-Up Generator
              </h3>
              <p className="text-[11px] text-on-surface-variant flex items-center gap-1.5 mt-0.5 min-w-0">
                <span className="font-semibold text-on-surface shrink-0">{item.entity_name}</span>
                <span className="shrink-0">•</span>
                <span className="truncate">{item.role_or_program}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Channel Selector */}
        <div className="grid grid-cols-3 gap-1.5 p-1 apple-surface-inset rounded-2xl mt-4">
          <button
            type="button"
            onClick={() => setChannel('whatsapp')}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all ${
              channel === 'whatsapp'
                ? 'bg-white/95 dark:bg-white/[0.11] text-success shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={() => setChannel('email')}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all ${
              channel === 'email'
                ? 'bg-white/95 dark:bg-white/[0.11] text-primary-container shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>Email</span>
          </button>

          <button
            type="button"
            onClick={() => setChannel('linkedin')}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all ${
              channel === 'linkedin'
                ? 'bg-white/95 dark:bg-white/[0.11] text-tertiary shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Linkedin className="w-3.5 h-3.5 shrink-0" />
            <span>LinkedIn</span>
          </button>
        </div>

        {/* Message Editor */}
        <div className="mt-4 flex-1 flex flex-col min-h-0 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Recruiter / HR Name
            </label>
            <input
              type="text"
              value={recruiterName}
              onChange={(e) => {
                setRecruiterName(e.target.value);
                generateText(channel, item, e.target.value || 'Hiring Team');
              }}
              placeholder="e.g. Sarah, Hiring Team..."
              className="w-full bg-surface-container-low border border-outline rounded-xl px-3.5 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container transition"
            />
          </div>

          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-on-surface-variant">
                Message Draft (editable)
              </label>
              <button
                type="button"
                onClick={handleCopy}
                className="text-[11px] font-semibold text-primary-container hover:underline flex items-center gap-1"
              >
                {copied ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied!' : 'Copy Text'}</span>
              </button>
            </div>
            <textarea
              rows={6}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              className="w-full flex-1 bg-surface-container-low border border-outline rounded-2xl p-3 text-base sm:text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-fixed/40 transition resize-none font-sans"
            />
          </div>

          {/* Action Triggers */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {channel === 'whatsapp' ? (
              <button
                type="button"
                onClick={handleOpenWhatsApp}
                className="w-full min-h-[44px] bg-success/15 hover:bg-success/25 text-success border border-success/35 font-semibold py-2.5 px-2.5 sm:px-3 rounded-2xl flex items-center justify-center gap-1.5 text-xs active:scale-[0.99] transition-all"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Send via WA</span>
              </button>
            ) : channel === 'email' ? (
              <button
                type="button"
                onClick={handleOpenMailto}
                className="w-full min-h-[44px] bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 font-semibold py-2.5 px-2.5 sm:px-3 rounded-2xl flex items-center justify-center gap-1.5 text-xs active:scale-[0.99] transition-all"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>Open in Mail</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCopy}
                className="w-full min-h-[44px] bg-tertiary/15 hover:bg-tertiary/25 text-tertiary border border-tertiary/35 font-semibold py-2.5 px-2.5 sm:px-3 rounded-2xl flex items-center justify-center gap-1.5 text-xs active:scale-[0.99] transition-all"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Copy for DM</span>
              </button>
            )}

            <button
              type="button"
              onClick={markAsFollowedUp}
              className="w-full min-h-[44px] bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-semibold py-2.5 px-2.5 sm:px-3 rounded-2xl border border-outline flex items-center justify-center gap-1.5 text-xs active:scale-[0.99] transition-all"
            >
              <CalendarCheck className="w-3.5 h-3.5 text-primary-container shrink-0" />
              <span>Mark Followed Up</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
