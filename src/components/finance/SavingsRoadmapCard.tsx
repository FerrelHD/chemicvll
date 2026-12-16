'use client';

import React, { useMemo } from 'react';
import { CheckCircle2, Laptop, Lock, Shield, TrendingUp } from 'lucide-react';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { computeSavingsRoadmap, MACBOOK_TARGET_AMOUNT } from '@/lib/four-pocket';
import { formatMaskedCurrency } from '@/lib/privacy-utils';

export function SavingsRoadmapCard() {
  const { savingsGoals, budgetPlan, budgetHistory, isPrivacyMode } = useFinanceStore();

  const roadmap = useMemo(
    () => computeSavingsRoadmap(savingsGoals || [], budgetPlan, budgetHistory || []),
    [savingsGoals, budgetPlan, budgetHistory]
  );

  const maxTotal = Math.max(1, ...roadmap.rows.map((r) => r.totalSavingsCumulative));

  return (
    <div className="apple-surface-inset rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Header & Projections Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-primary-fixed border border-primary-container/25 flex items-center justify-center text-primary-container shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-on-surface tracking-tight">
              Simulasi Roadmap 6 Bulan (Des 2026 – Jun 2027)
            </h3>
            <p className="text-[11px] text-on-surface-variant">
              Proyeksi otomatis ter-update saat ada setoran ekstra atau End-of-Cycle Sweep.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold self-start sm:self-auto shrink-0 ${
            roadmap.macbookOnTrack
              ? 'bg-success-container text-success border-success/30'
              : 'bg-warning-container text-warning border-warning/30'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>
            {roadmap.macbookOnTrack ? 'MacBook Rp12jt On Track' : 'Perlu Penyesuaian Target'}
          </span>
        </span>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="p-3 rounded-xl bg-surface-container-low border border-outline/70 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1 font-medium">
              <Laptop className="w-3 h-3 text-primary-container" />
              Proyeksi MacBook Jun &apos;27
            </span>
            <Lock className="w-3 h-3 text-primary-container" />
          </div>
          <div className="text-sm sm:text-base font-bold text-on-surface tabular-nums">
            {formatMaskedCurrency(roadmap.projectedMacbookJun2027, isPrivacyMode)}
          </div>
          <div className="text-[10px] text-on-surface-variant tabular-nums">
            Target: {formatMaskedCurrency(MACBOOK_TARGET_AMOUNT, isPrivacyMode)}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-surface-container-low border border-outline/70 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1 font-medium">
              <Shield className="w-3 h-3 text-success" />
              Proyeksi Dana Darurat Jun &apos;27
            </span>
          </div>
          <div className="text-sm sm:text-base font-bold text-success tabular-nums">
            {formatMaskedCurrency(roadmap.projectedEmergencyJun2027, isPrivacyMode)}
          </div>
          <div className="text-[10px] text-on-surface-variant tabular-nums">
            Termasuk ekstra/sweep {formatMaskedCurrency(roadmap.extraSavedFromSweeps, isPrivacyMode)}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-surface-container-low border border-outline/70 space-y-1">
          <span className="text-[11px] text-on-surface-variant font-medium block">
            Total Akumulasi Tabungan BCA
          </span>
          <div className="text-sm sm:text-base font-bold text-on-surface tabular-nums">
            {formatMaskedCurrency(roadmap.projectedTotalJun2027, isPrivacyMode)}
          </div>
          <div className="text-[10px] text-on-surface-variant">7 siklus gajian (Des &apos;26 – Jun &apos;27)</div>
        </div>
      </div>

      {/* Stacked Progress Chart (Pure CSS Soft Matte Bars) */}
      <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-36 pt-2 px-1">
        {roadmap.rows.map((row) => {
          const macPct = Math.round((row.macbookCumulative / maxTotal) * 100);
          const efPct = Math.round((row.emergencyCumulative / maxTotal) * 100);
          const isCurrent = row.status === 'current';

          return (
            <div key={row.cycleStartDate} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="text-[9px] font-mono text-on-surface-variant tabular-nums hidden sm:block">
                {isPrivacyMode
                  ? '•••'
                  : `${(row.totalSavingsCumulative / 1_000_000).toFixed(1)}jt`}
              </span>
              <div
                className={`w-full max-w-[36px] h-24 rounded-xl p-1 flex flex-col justify-end gap-0.5 ${
                  isCurrent
                    ? 'bg-primary-container/15 ring-1 ring-primary-container/40'
                    : 'bg-surface-container-low'
                }`}
                title={`${row.label}: MacBook Rp ${row.macbookCumulative.toLocaleString('id-ID')} + Dana Darurat Rp ${row.emergencyCumulative.toLocaleString('id-ID')}`}
              >
                <div
                  className="w-full rounded-t-md bg-success/80 transition-all duration-300"
                  style={{ height: `${Math.max(2, efPct)}%` }}
                />
                <div
                  className="w-full rounded-b-md bg-primary-container transition-all duration-300"
                  style={{ height: `${Math.max(4, macPct)}%` }}
                />
              </div>
              <span
                className={`text-[10px] font-semibold tabular-nums ${
                  isCurrent ? 'text-primary-container' : 'text-on-surface-variant'
                }`}
              >
                {row.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-on-surface-variant">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-primary-container" />
          MacBook Pro M1 (Wajib Rp1,5jt/bln + Rp3jt Jun)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-success/80" />
          Dana Darurat (+ Sisa &amp; Sweep)
        </span>
      </div>

      {/* Compact Projection Table */}
      <div className="overflow-x-auto border-t border-outline pt-3">
        <table className="w-full text-left text-[11px] tabular-nums">
          <thead>
            <tr className="text-on-surface-variant border-b border-outline">
              <th className="py-1.5 pr-2 font-semibold">Siklus</th>
              <th className="py-1.5 px-2 font-semibold">Fase</th>
              <th className="py-1.5 px-2 font-semibold text-right">MacBook</th>
              <th className="py-1.5 px-2 font-semibold text-right">Dana Darurat</th>
              <th className="py-1.5 pl-2 font-semibold text-right">Kumulatif</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline/60">
            {roadmap.rows.map((row) => (
              <tr
                key={row.cycleStartDate}
                className={row.status === 'current' ? 'bg-primary-container/10 font-semibold' : ''}
              >
                <td className="py-2 pr-2 text-on-surface whitespace-nowrap">
                  {row.label}
                  {row.status === 'current' && (
                    <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded-full bg-primary-container/15 text-primary-container">
                      Aktif
                    </span>
                  )}
                </td>
                <td className="py-2 px-2 text-on-surface-variant whitespace-nowrap">
                  {row.phaseLabel}
                </td>
                <td className="py-2 px-2 text-right text-on-surface whitespace-nowrap">
                  +{formatMaskedCurrency(row.macbookContribution, isPrivacyMode)}
                </td>
                <td className="py-2 px-2 text-right text-success whitespace-nowrap">
                  +{formatMaskedCurrency(row.emergencyContribution, isPrivacyMode)}
                </td>
                <td className="py-2 pl-2 text-right font-bold text-on-surface whitespace-nowrap">
                  {formatMaskedCurrency(row.totalSavingsCumulative, isPrivacyMode)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
