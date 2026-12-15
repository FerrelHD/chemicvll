'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { formatRupiahInput, parseRupiahInput } from '@/lib/utils';
import { Users, Plus, Check, MessageSquare, Trash2, X } from 'lucide-react';

export function SplitBillPanel() {
  const { debts, wallets, activeWalletId, addDebt, settleDebt, deleteDebt, isPrivacyMode } =
    useFinanceStore();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [personName, setPersonName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [targetWalletId, setTargetWalletId] = useState(activeWalletId || wallets[0]?.id || 'w-bca');
  const [showSettled, setShowSettled] = useState(false);

  const activeWallet = wallets.find((w) => w.id === targetWalletId) || wallets[0];

  const pendingDebts = debts.filter((d) => !d.is_settled);
  const settledDebts = debts.filter((d) => d.is_settled);
  const displayedDebts = showSettled ? settledDebts : pendingDebts;

  const totalPendingAmount = pendingDebts.reduce((sum, d) => sum + d.amount, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAmount = parseRupiahInput(amountInput);
    if (!personName.trim() || cleanAmount <= 0) return;

    addDebt({
      user_id: 'ferrel',
      person_name: personName.trim(),
      amount: cleanAmount,
      description: description.trim() || 'Shared Expense',
      due_date: null,
      is_settled: false,
      target_wallet_id: targetWalletId,
    });

    setPersonName('');
    setAmountInput('');
    setDescription('');
    setIsAddOpen(false);
  };

  const handleOpenWhatsApp = (debt: (typeof debts)[0]) => {
    const w = wallets.find((item) => item.id === debt.target_wallet_id) || activeWallet;
    const paymentInfo = w
      ? `${w.name}${w.account_number ? ` (${w.account_number}) a.n. ${w.holder_name || 'FERREL'}` : ''}`
      : 'my usual account';

    const text = `Hi ${debt.person_name}, just a quick reminder for the shared ${debt.description} split of Rp ${debt.amount.toLocaleString('id-ID')}. You can transfer to ${paymentInfo} whenever convenient. Thanks!`;
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="apple-glass rounded-2xl sm:rounded-3xl p-5 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-primary-fixed border border-primary-container/25 flex items-center justify-center text-primary-container shrink-0">
            <Users className="w-4 h-4 text-primary-container" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-on-surface tracking-tight">Split Bills &amp; IOUs</h3>
            <p className="text-xs text-on-surface-variant">
              Track shared expenses &amp; send WhatsApp payment reminders
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-black/[0.06] dark:border-white/[0.07]">
          <div className="text-left sm:text-right">
            <span className="text-[10px] uppercase font-semibold text-on-surface-variant block">
              Total Owed
            </span>
            <span className="text-sm sm:text-base font-semibold font-sans tabular-nums text-primary-container">
              {isPrivacyMode ? 'Rp •••••••' : `Rp ${totalPendingAmount.toLocaleString('id-ID')}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsAddOpen((prev) => !prev)}
            className="flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-xs font-semibold shadow-xs transition active:scale-95"
          >
            {isAddOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{isAddOpen ? 'Cancel' : 'Add Split'}</span>
          </button>
        </div>
      </div>

      {/* Inline Form */}
      {isAddOpen && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-2xl apple-surface-inset space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Friend&apos;s Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Budi, Sarah, Dimas..."
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Amount (Rp) *
              </label>
              <input
                type="text"
                required
                inputMode="numeric"
                placeholder="e.g. 45.000"
                value={amountInput}
                onChange={(e) => setAmountInput(formatRupiahInput(e.target.value))}
                className="w-full bg-surface-container-lowest border border-outline rounded-xl px-3 py-2 text-base sm:text-xs tabular-nums font-bold text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Description
              </label>
              <input
                type="text"
                placeholder="e.g. Dinner, Spotify Family..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline rounded-xl px-3 py-2 text-base sm:text-xs text-on-surface focus:outline-none focus:border-primary-container"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">
                Repayment Wallet
              </label>
              <select
                value={targetWalletId}
                onChange={(e) => setTargetWalletId(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline rounded-xl px-3 py-2 text-base sm:text-xs font-semibold text-on-surface focus:outline-none focus:border-primary-container"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} {w.account_number ? `(${w.account_number})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-primary-container/15 hover:bg-primary-container/25 text-primary-container border border-primary-container/35 text-xs font-bold transition active:scale-95"
            >
              Save Split
            </button>
          </div>
        </form>
      )}

      {/* Tabs Filter: Unpaid vs Settled */}
      <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] pb-2.5">
        <div className="inline-flex p-1 rounded-full apple-surface-inset gap-1">
          <button
            type="button"
            onClick={() => setShowSettled(false)}
            className={`text-xs font-semibold px-3 py-1 rounded-full transition ${
              !showSettled
                ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Unpaid ({pendingDebts.length})
          </button>
          <button
            type="button"
            onClick={() => setShowSettled(true)}
            className={`text-xs font-semibold px-3 py-1 rounded-full transition ${
              showSettled
                ? 'bg-white/95 dark:bg-white/[0.11] text-on-surface shadow-sm border border-black/[0.06] dark:border-white/[0.1]'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Settled ({settledDebts.length})
          </button>
        </div>
      </div>

      {/* Debts List */}
      {displayedDebts.length === 0 ? (
        <div className="py-6 text-center text-xs text-on-surface-variant">
          {showSettled
            ? 'No settled split bills yet.'
            : 'No pending split bills. Everyone is settled up!'}
        </div>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          {displayedDebts.map((debt) => (
            <div
              key={debt.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs sm:text-sm text-on-surface truncate">
                    {debt.person_name}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      debt.is_settled
                        ? 'bg-success-container text-success border-success/30'
                        : 'bg-warning-container text-warning border-warning/30'
                    }`}
                  >
                    {debt.is_settled ? 'Paid' : 'Pending'}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant mt-0.5 truncate">{debt.description}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0">
                <span className="text-xs sm:text-sm font-bold font-sans tabular-nums text-on-surface">
                  {isPrivacyMode ? 'Rp •••••••' : `Rp ${debt.amount.toLocaleString('id-ID')}`}
                </span>

                <div className="flex items-center gap-1.5">
                  {!debt.is_settled && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenWhatsApp(debt)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-full bg-success/15 hover:bg-success/25 text-success border border-success/35 text-[11px] font-semibold transition active:scale-95"
                        title="Send polite reminder via WhatsApp"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>WA Reminder</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => settleDebt(debt.id)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-full bg-inverse-surface hover:opacity-90 text-inverse-on-surface text-[11px] font-semibold transition active:scale-95 shadow-xs"
                        title="Mark as paid & record income"
                      >
                        <Check className="w-3 h-3" />
                        <span>Settle</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Delete split bill record for ${debt.person_name}?`)) {
                        deleteDebt(debt.id);
                      }
                    }}
                    className="min-w-[34px] min-h-[34px] p-1 rounded-full text-on-surface-variant hover:text-danger hover:bg-danger-container flex items-center justify-center transition"
                    title="Delete record"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
