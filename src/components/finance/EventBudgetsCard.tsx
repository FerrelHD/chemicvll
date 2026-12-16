'use client';

import React, { useState } from 'react';
import { ArrowRightLeft, Lock, Plus, ShieldCheck } from 'lucide-react';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { getSpendableBalance, getWalletByRole } from '@/lib/four-pocket';
import { formatMaskedCurrency } from '@/lib/privacy-utils';
import { formatRupiahInput, parseRupiahInput } from '@/lib/utils';

export function EventBudgetsCard() {
  const {
    wallets,
    budgetPlan,
    isPrivacyMode,
    recordEventExpense,
    rebalanceEventBudget,
  } = useFinanceStore();

  const pocketConfig = budgetPlan?.pocketConfig;
  const events = pocketConfig?.eventBudgets || [];
  const rebalanceLogs = pocketConfig?.rebalanceLogs || [];
  const bniWallet = getWalletByRole(wallets, 'planned_events');
  const gopayWallet = getWalletByRole(wallets, 'daily_free');

  const [loggingEventId, setLoggingEventId] = useState<string | null>(null);
  const [spendInput, setSpendInput] = useState('');
  const [spendNote, setSpendNote] = useState('');

  const [isRebalancing, setIsRebalancing] = useState(false);
  const [targetEventId, setTargetEventId] = useState(events[0]?.id || '');
  const [sourceType, setSourceType] = useState<'bni_event' | 'gopay'>('bni_event');
  const [sourceEventId, setSourceEventId] = useState(events[1]?.id || events[0]?.id || '');
  const [rebAmountInput, setRebAmountInput] = useState('');
  const [rebError, setRebError] = useState<string | null>(null);

  if (!pocketConfig) return null;

  const bniBuffer = bniWallet?.minimum_buffer ?? pocketConfig.bniBufferReserve ?? 0;
  const bniTotal = bniWallet?.balance ?? pocketConfig.bniAllocation;
  const bniSpendable = bniWallet
    ? getSpendableBalance(bniWallet)
    : Math.max(0, bniTotal - bniBuffer);

  const handleLogEventSpend = (e: React.FormEvent, eventId: string) => {
    e.preventDefault();
    const amt = parseRupiahInput(spendInput);
    if (amt <= 0) return;
    const ok = recordEventExpense(eventId, amt, spendNote);
    if (ok) {
      setSpendInput('');
      setSpendNote('');
      setLoggingEventId(null);
    }
  };

  const resolvedTargetId = events.some((ev) => ev.id === targetEventId)
    ? targetEventId
    : events[0]?.id || '';
  const sourceCandidates = events.filter((ev) => ev.id !== resolvedTargetId);
  const resolvedSourceId = sourceCandidates.some((ev) => ev.id === sourceEventId)
    ? sourceEventId
    : sourceCandidates[0]?.id || '';

  const handleRebalanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRebError(null);
    const amt = parseRupiahInput(rebAmountInput);
    const res = rebalanceEventBudget({
      targetEventId: resolvedTargetId,
      sourceType,
      sourceEventId: sourceType === 'bni_event' ? resolvedSourceId : undefined,
      amount: amt,
    });
    if (!res.ok) {
      setRebError(res.error || 'Gagal menggeser anggaran.');
      return;
    }
    setRebAmountInput('');
    setIsRebalancing(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div>
          <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">
            BNI Event Budgets &amp; Buffer
          </h3>
          <p className="text-[11px] text-on-surface-variant tabular-nums">
            Spendable{' '}
            <strong className="text-on-surface">
              {formatMaskedCurrency(bniSpendable, isPrivacyMode)}
            </strong>{' '}
            · Buffer terkunci {formatMaskedCurrency(bniBuffer, isPrivacyMode)}
          </p>
        </div>
        {events.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setIsRebalancing((v) => !v);
              setRebError(null);
            }}
            className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full bg-surface-container-low hover:bg-primary-container/15 hover:text-primary-container border border-outline hover:border-primary-container/35 text-[11px] font-semibold text-on-surface transition"
          >
            <ArrowRightLeft className="w-3 h-3" />
            <span>{isRebalancing ? 'Tutup Rebalance' : 'Geser Anggaran'}</span>
          </button>
        )}
      </div>

      {/* Protected MacBook Lock Notice during Rebalancing */}
      {isRebalancing && (
        <form
          onSubmit={handleRebalanceSubmit}
          className="p-3.5 rounded-2xl apple-surface-inset space-y-3 border border-outline"
        >
          <div className="p-2.5 rounded-xl bg-primary-container/10 border border-primary-container/25 flex items-start gap-2 text-[11px] text-on-surface">
            <Lock className="w-3.5 h-3.5 text-primary-container shrink-0 mt-0.5" />
            <span>
              <strong>Proteksi MacBook Aktif:</strong> Setoran wajib MacBook Pro M1 (
              {formatMaskedCurrency(pocketConfig.macbookLockedAllocation, isPrivacyMode)}/bln) terkunci dan tidak dapat dikurangi saat rebalancing.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                Pos Tujuan (Tambah Dana)
              </label>
              <select
                value={resolvedTargetId}
                onChange={(e) => setTargetEventId(e.target.value)}
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-semibold text-on-surface outline-none focus:border-primary-container"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                Sumber Dana Geser
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as 'bni_event' | 'gopay')}
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-semibold text-on-surface outline-none focus:border-primary-container"
              >
                {sourceCandidates.length > 0 && (
                  <option value="bni_event">Sub-kategori BNI lain</option>
                )}
                <option value="gopay">
                  GoPay Harian ({formatMaskedCurrency(gopayWallet?.balance ?? 0, isPrivacyMode)})
                </option>
              </select>
            </div>
          </div>

          {sourceType === 'bni_event' && sourceCandidates.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                Ambil dari Pos BNI
              </label>
              <select
                value={resolvedSourceId}
                onChange={(e) => setSourceEventId(e.target.value)}
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-semibold text-on-surface outline-none focus:border-primary-container"
              >
                {sourceCandidates.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} (sisa {formatMaskedCurrency(Math.max(0, ev.allocated - ev.spent), isPrivacyMode)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-on-surface-variant">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                required
                value={rebAmountInput}
                onChange={(e) => setRebAmountInput(formatRupiahInput(e.target.value))}
                placeholder="Nominal geser"
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline text-xs font-semibold tabular-nums text-on-surface outline-none focus:border-primary-container"
              />
            </div>
            <button
              type="submit"
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-xs font-semibold transition"
            >
              Terapkan Geser
            </button>
          </div>

          {rebError && <p className="text-[11px] font-semibold text-danger">{rebError}</p>}
        </form>
      )}

      {/* Event Budget Rows */}
      <div className="divide-y divide-outline border-t border-outline">
        {events.map((ev) => {
          const pct =
            ev.allocated > 0
              ? Math.round((ev.spent / ev.allocated) * 100)
              : ev.spent > 0
              ? 100
              : 0;
          const isOver = ev.spent > ev.allocated;
          const remaining = ev.allocated - ev.spent;
          const isLogging = loggingEventId === ev.id;

          return (
            <div key={ev.id} className="py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-on-surface truncate">{ev.name}</span>
                  {isOver && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-danger-container text-danger">
                      Over Budget
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 tabular-nums text-xs">
                  <span className={`font-bold ${isOver ? 'text-danger' : 'text-on-surface'}`}>
                    {formatMaskedCurrency(remaining, isPrivacyMode)}
                  </span>
                  <span className="text-on-surface-variant text-[11px]">
                    / {formatMaskedCurrency(ev.allocated, isPrivacyMode)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLoggingEventId(isLogging ? null : ev.id)}
                    className="min-h-[28px] px-2.5 py-0.5 rounded-full bg-surface-container-low hover:bg-primary-container/15 hover:text-primary-container border border-outline hover:border-primary-container/35 text-[11px] font-semibold text-on-surface transition inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Catat</span>
                  </button>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isOver ? 'bg-danger' : pct >= 80 ? 'bg-warning' : 'bg-tertiary'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>

              {isLogging && (
                <form
                  onSubmit={(e) => handleLogEventSpend(e, ev.id)}
                  className="pt-1 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    autoFocus
                    placeholder="Nominal (Rp)"
                    value={spendInput}
                    onChange={(e) => setSpendInput(formatRupiahInput(e.target.value))}
                    className="sm:w-36 min-h-[34px] px-2.5 py-1 rounded-xl bg-surface-container-lowest border border-outline text-xs tabular-nums font-semibold text-on-surface outline-none focus:border-primary-container"
                  />
                  <input
                    type="text"
                    placeholder="Catatan acara..."
                    value={spendNote}
                    onChange={(e) => setSpendNote(e.target.value)}
                    className="flex-1 min-h-[34px] px-2.5 py-1 rounded-xl bg-surface-container-lowest border border-outline text-xs text-on-surface outline-none focus:border-primary-container"
                  />
                  <button
                    type="submit"
                    className="min-h-[34px] px-3 py-1 rounded-full bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-xs font-semibold transition shrink-0"
                  >
                    Potong BNI
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      {rebalanceLogs.length > 0 && (
        <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline/70 space-y-1">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
            <ShieldCheck className="w-3 h-3 text-success" />
            <span>Riwayat Rebalancing Siklus Ini</span>
          </div>
          {rebalanceLogs.slice(0, 3).map((log) => (
            <div key={log.id} className="flex items-center justify-between text-[11px] text-on-surface-variant tabular-nums">
              <span className="truncate">
                {log.fromLabel} → <strong className="text-on-surface">{log.toEventName}</strong>
              </span>
              <span className="font-semibold text-on-surface shrink-0">
                +{formatMaskedCurrency(log.amount, isPrivacyMode)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
