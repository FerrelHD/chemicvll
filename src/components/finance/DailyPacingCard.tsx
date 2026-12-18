'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowRightLeft, CheckCircle2, Flame, ShieldAlert } from 'lucide-react';
import { useFinanceStore } from '@/stores/useFinanceStore';
import {
  computeDailyPacing,
  computeSweepPreview,
  getWalletByRole,
  isCycleEndSweepDay,
} from '@/lib/four-pocket';
import { formatMaskedCurrency } from '@/lib/privacy-utils';

export function DailyPacingCard() {
  const {
    wallets,
    transactions,
    budgetPlan,
    isPrivacyMode,
    executeEndOfCycleSweep,
  } = useFinanceStore();

  const [confirmSweep, setConfirmSweep] = useState(false);
  const [sweepFeedback, setSweepFeedback] = useState<string | null>(null);

  const gopayWallet = getWalletByRole(wallets, 'daily_free');
  const pacing = useMemo(
    () => computeDailyPacing(gopayWallet, budgetPlan, transactions),
    [gopayWallet, budgetPlan, transactions]
  );
  const sweepPreview = useMemo(
    () => computeSweepPreview(wallets, budgetPlan),
    [wallets, budgetPlan]
  );
  const isSweepDay = isCycleEndSweepDay(undefined, budgetPlan);
  const existingSweep = budgetPlan?.pocketConfig?.sweepRecord;
  const nextPaydayDay = Number(pacing.nextPaydayDate.split('-')[2]) || 1;
  const endDay = Number(pacing.cycleEndDate.split('-')[2]) || 1;

  const statusConfig = {
    green: {
      pillClass: 'apple-surface-inset text-on-surface',
      barClass: 'bg-success',
      dotClass: 'bg-success',
    },
    yellow: {
      pillClass: 'apple-surface-inset text-on-surface',
      barClass: 'bg-warning',
      dotClass: 'bg-warning',
    },
    red: {
      pillClass: 'apple-surface-inset text-on-surface',
      barClass: 'bg-danger',
      dotClass: 'bg-danger',
    },
  }[pacing.status];

  const handleConfirmSweep = () => {
    const res = executeEndOfCycleSweep();
    setConfirmSweep(false);
    if (!res.ok) {
      setSweepFeedback(res.error || 'Sweep gagal dijalankan.');
      return;
    }
    setSweepFeedback(
      `Berhasil memindahkan Rp ${res.totalSwept.toLocaleString('id-ID')} ke BCA Dana Darurat.`
    );
  };

  const weeklyBarWidth = Math.min(100, Math.max(4, pacing.weeklyPercentUsed));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Daily Safe-to-Spend & Weekly Pacing (7 cols) */}
      <div className="lg:col-span-7 apple-surface-inset rounded-2xl p-4 sm:p-5 space-y-4 flex flex-col justify-between">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Daily Safe-to-Spend (GoPay)
              </span>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant tabular-nums">
                {pacing.daysToNextPayday}d menuju tgl {nextPaydayDay}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
              <span
                className={`text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${
                  pacing.status === 'red' ? 'text-danger' : 'text-on-surface'
                }`}
              >
                {formatMaskedCurrency(pacing.safeToSpendPerDay, isPrivacyMode)}
              </span>
              <span className="text-xs text-on-surface-variant">/ hari</span>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${statusConfig.pillClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dotClass}`} />
            {pacing.statusLabel}
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-on-surface-variant font-medium">
              Ritme Minggu ke-{pacing.currentWeekNumber}
            </span>
            <span className="font-semibold text-on-surface">
              {formatMaskedCurrency(pacing.weeklySpent, isPrivacyMode)}{' '}
              <span className="text-on-surface-variant font-normal">
                / {formatMaskedCurrency(pacing.weeklyBudget, isPrivacyMode)} ({pacing.weeklyPercentUsed}%)
              </span>
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${statusConfig.barClass}`}
              style={{ width: `${weeklyBarWidth}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-on-surface-variant tabular-nums">
            <span>
              Saldo GoPay:{' '}
              <strong className="text-on-surface">
                {formatMaskedCurrency(pacing.gopayBalance, isPrivacyMode)}
              </strong>
            </span>
            <span>
              {pacing.weeklyRemaining >= 0
                ? `Sisa jatah minggu ini ${formatMaskedCurrency(pacing.weeklyRemaining, isPrivacyMode)}`
                : `Melebihi jatah ${formatMaskedCurrency(Math.abs(pacing.weeklyRemaining), isPrivacyMode)}`}
            </span>
          </div>
        </div>
      </div>

      {/* End-of-Cycle Sweep (Tutup Buku Tanggal 15) (5 cols) */}
      <div
        className={`lg:col-span-5 rounded-2xl p-4 sm:p-5 space-y-3 flex flex-col justify-between border ${
          isSweepDay
            ? 'apple-surface-inset !border-l-2 !border-l-primary-container'
            : 'apple-surface-inset border-transparent'
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface">
              <ArrowRightLeft className="w-3.5 h-3.5 text-primary-container shrink-0" />
              <span>End-of-Cycle Sweep</span>
            </span>
            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant">
              Tutup Buku Tgl {endDay}
            </span>
          </div>
          <p className="text-[11px] text-on-surface-variant leading-relaxed">
            Pindahkan sisa dana menganggur GoPay &amp; BNI (di atas buffer) langsung ke{' '}
            <strong className="text-on-surface">BCA (Dana Darurat)</strong>.
          </p>
        </div>

        <div className="space-y-1.5 text-xs tabular-nums p-3 rounded-xl bg-surface-container-low border border-outline/70">
          <div className="flex items-center justify-between">
            <span className="text-on-surface-variant">Sisa GoPay</span>
            <span className="font-semibold text-on-surface">
              {formatMaskedCurrency(sweepPreview.gopaySweepable, isPrivacyMode)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-on-surface-variant">
              Sisa BNI (buffer {formatMaskedCurrency(sweepPreview.bniBufferKept, isPrivacyMode)})
            </span>
            <span className="font-semibold text-on-surface">
              {formatMaskedCurrency(sweepPreview.bniSweepable, isPrivacyMode)}
            </span>
          </div>
          <div className="flex items-center justify-between pt-1.5 border-t border-outline">
            <span className="font-bold text-on-surface">Total ke Dana Darurat</span>
            <span className="font-bold text-success">
              {formatMaskedCurrency(sweepPreview.totalSweepable, isPrivacyMode)}
            </span>
          </div>
        </div>

        {sweepFeedback && (
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-success">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{sweepFeedback}</span>
          </div>
        )}

        {existingSweep && !sweepFeedback && (
          <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant tabular-nums">
            <Flame className="w-3.5 h-3.5 text-primary-container shrink-0" />
            <span>
              Sudah sweep siklus ini:{' '}
              <strong className="text-on-surface">
                {formatMaskedCurrency(existingSweep.totalAmount, isPrivacyMode)}
              </strong>
            </span>
          </div>
        )}

        {confirmSweep ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmSweep}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-full bg-success hover:bg-success/90 text-white border border-success text-xs font-semibold transition"
            >
              Konfirmasi Sweep
            </button>
            <button
              type="button"
              onClick={() => setConfirmSweep(false)}
              className="min-h-[38px] px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant text-xs font-semibold transition"
            >
              Batal
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!sweepPreview.hasTargets}
            onClick={() => {
              setSweepFeedback(null);
              setConfirmSweep(true);
            }}
            className={`w-full min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
              sweepPreview.hasTargets
                ? 'bg-primary-container hover:bg-primary-container/90 text-on-primary border border-primary-container active:scale-95'
                : 'bg-surface-container text-on-surface-variant border border-outline cursor-not-allowed'
            }`}
          >
            {!sweepPreview.hasTargets && <ShieldAlert className="w-3.5 h-3.5" />}
            <span>Sweep Sisa Saldo ke Tabungan</span>
            {sweepPreview.hasTargets && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>
    </div>
  );
}
