import {
  EventBudgetItem,
  FixedAllocation,
  IncomePhaseId,
  MonthlyBudgetPlan,
  PocketRole,
  SavingsGoal,
  Transaction,
  Wallet,
} from '@/types/database';
import {
  computeCycleTimeline,
  computePaydayCycle,
  PaydayCycle,
  toLocalDateKey,
} from '@/lib/budget-utils';

export const MACBOOK_TARGET_AMOUNT = 12_000_000;
export const MACBOOK_MONTHLY_LOCKED = 1_500_000;
export const MACBOOK_FINAL_JUN_2027 = 3_000_000;
export const DEFAULT_BIFAST_FEE = 2_500;
export const DEFAULT_BNI_BUFFER = 100_000;
export const BNI_BUFFER_MIN = 50_000;
export const BNI_BUFFER_MAX = 150_000;

export const SOLID_WALLET_SWATCHES = [
  { color: '#1E2A38', name: 'Deep Slate' },
  { color: '#342620', name: 'Warm Umber' },
  { color: '#262436', name: 'Deep Indigo' },
  { color: '#1E2D26', name: 'Deep Pine' },
  { color: '#1E1E22', name: 'Solid Carbon' },
] as const;

const CURATED_SOLID_HEXES = new Set(
  SOLID_WALLET_SWATCHES.map((s) => s.color.toUpperCase())
);

export const POCKET_ROLE_META: Record<
  PocketRole,
  { label: string; shortLabel: string; description: string; color: string }
> = {
  locked_savings: {
    label: 'Brankas Tabungan (Terkunci)',
    shortLabel: 'Brankas BCA',
    description: 'Disembunyikan dari form pengeluaran harian untuk menjaga MacBook & Dana Darurat.',
    color: '#1E2A38',
  },
  fixed_bills: {
    label: 'Langganan & Kuota',
    shortLabel: 'ShopeePay Bills',
    description: 'Khusus tagihan rutin bulanan (Claude, iCloud+, Kuota).',
    color: '#342620',
  },
  planned_events: {
    label: 'Acara, Keluarga & Dating',
    shortLabel: 'BNI Events',
    description: 'Dana terencana dengan minimum buffer saldo mengendap.',
    color: '#262436',
  },
  daily_free: {
    label: 'Sisa Bebas Harian',
    shortLabel: 'GoPay Harian',
    description: 'Default wallet untuk bensin, parkir, kopi, dan jajan harian.',
    color: '#1E2D26',
  },
};

function isMutedDarkHex(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return s <= 0.35 && l >= 0.08 && l <= 0.3;
}

/**
 * Ensures wallet cards always render in a solid deep matte color, mapping legacy
 * bright/neon hexes (e.g. #0066CC, #FF6B00, #EA580C) to role/name-matched matte surfaces.
 */
export function resolveSolidWalletColor(
  wallet: Pick<Wallet, 'color' | 'pocket_role' | 'name'>
): string {
  const raw = (wallet.color || '').trim().toUpperCase();
  if (CURATED_SOLID_HEXES.has(raw) || isMutedDarkHex(raw)) {
    return raw;
  }
  if (wallet.pocket_role && POCKET_ROLE_META[wallet.pocket_role]) {
    return POCKET_ROLE_META[wallet.pocket_role].color;
  }
  const lower = (wallet.name || '').toLowerCase();
  if (lower.includes('bca')) return '#1E2A38';
  if (lower.includes('shopee')) return '#342620';
  if (lower.includes('bni')) return '#262436';
  if (lower.includes('gopay')) return '#1E2D26';
  return '#1E1E22';
}

export interface PhaseTemplate {
  phaseId: IncomePhaseId;
  phaseLabel: string;
  periodSummary: string;
  salaryAmount: number;
  bcaAllocation: number;
  macbookLockedAllocation: number;
  emergencyFundAllocation: number;
  shopeepayAllocation: number;
  bniAllocation: number;
  bniBufferReserve: number;
  gopayAllocation: number;
  transferAdminFee: number;
  fixedItems: FixedAllocation[];
  eventBudgets: EventBudgetItem[];
}

const ID_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function shiftMonthAnchor16(dateKey: string, deltaMonths: number): string {
  const [y, m] = dateKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 16));
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}-16`;
}

/**
 * Resolves the active 16th-to-15th pay cycle containing the reference date.
 * Days 16..31 belong to YYYY-MM-16 .. next-month-15; days 1..15 belong to prev-month-16 .. YYYY-MM-15.
 */
export function getPayCycleForDate(referenceDate?: string | Date): PaydayCycle {
  const refKey = toLocalDateKey(referenceDate);
  const [y, m, d] = refKey.split('-').map(Number);

  if (d >= 16) {
    const startKey = `${y}-${String(m).padStart(2, '0')}-16`;
    return computePaydayCycle(startKey);
  }

  const prevStartKey = shiftMonthAnchor16(`${y}-${String(m).padStart(2, '0')}-16`, -1);
  return computePaydayCycle(prevStartKey);
}

export function getPreviousPayCycle(cycleStartDate: string): PaydayCycle {
  const prevStart = shiftMonthAnchor16(toLocalDateKey(cycleStartDate), -1);
  return computePaydayCycle(prevStart);
}

export function getNextPayCycle(cycleStartDate: string): PaydayCycle {
  const nextStart = shiftMonthAnchor16(toLocalDateKey(cycleStartDate), 1);
  return computePaydayCycle(nextStart);
}

/**
 * Returns inclusive remaining days until the next 16th payday reset
 * (e.g. returns 1 on the 15th, 31 on Dec 16 for a 31-day Dec 16 - Jan 15 cycle).
 */
export function getDaysUntilNextPayday16(referenceDate?: string | Date): number {
  const refKey = toLocalDateKey(referenceDate);
  const cycle = getPayCycleForDate(refKey);
  return computeCycleTimeline(cycle.cycleStartDate, cycle.cycleEndDate, refKey).daysRemaining;
}

export function formatPayCycleLabel(cycleStartDate: string, cycleEndDate: string): string {
  const [, sm, sd] = cycleStartDate.split('-').map(Number);
  const [, em, ed] = cycleEndDate.split('-').map(Number);
  const startMonth = ID_MONTHS_SHORT[(sm - 1 + 12) % 12] || '';
  const endMonth = ID_MONTHS_SHORT[(em - 1 + 12) % 12] || '';
  return `${sd} ${startMonth} – ${ed} ${endMonth}`;
}

export function isCycleEndSweepDay(referenceDate?: string | Date): boolean {
  const refKey = toLocalDateKey(referenceDate);
  return Number(refKey.split('-')[2]) === 15;
}

export function isPaydayStartDay(referenceDate?: string | Date): boolean {
  const refKey = toLocalDateKey(referenceDate);
  return Number(refKey.split('-')[2]) === 16;
}

function buildShopeeBills(kuotaAmount: number, prefix: string): FixedAllocation[] {
  return [
    {
      id: `${prefix}-claude`,
      name: 'Claude Pro',
      amount: 349_000,
      isPaid: false,
      walletRole: 'fixed_bills',
    },
    {
      id: `${prefix}-icloud`,
      name: 'iCloud+ 200GB',
      amount: 49_000,
      isPaid: false,
      walletRole: 'fixed_bills',
    },
    {
      id: `${prefix}-kuota`,
      name: 'Kuota Internet',
      amount: kuotaAmount,
      isPaid: false,
      walletRole: 'fixed_bills',
    },
  ];
}

function buildDecemberEvents(): EventBudgetItem[] {
  return [
    {
      id: 'evt-dec-family',
      name: 'Traktir Keluarga',
      allocated: 500_000,
      spent: 0,
    },
    {
      id: 'evt-dec-fancy',
      name: 'Fancy Date',
      allocated: 670_000,
      spent: 0,
    },
    {
      id: 'evt-dec-casual',
      name: '3× Casual Date (@Rp350rb)',
      allocated: 1_050_000,
      spent: 0,
    },
  ];
}

function buildStandardEvents(prefix: string): EventBudgetItem[] {
  return [
    {
      id: `${prefix}-parents`,
      name: 'Orang Tua',
      allocated: 300_000,
      spent: 0,
    },
    {
      id: `${prefix}-dating`,
      name: 'Dating',
      allocated: 1_300_000,
      spent: 0,
    },
  ];
}

export const INCOME_PHASE_TEMPLATES: Record<IncomePhaseId, PhaseTemplate> = {
  phase_1_dec: {
    phaseId: 'phase_1_dec',
    phaseLabel: 'Fase 1 · Des 2026',
    periodSummary: 'Des 2026 (Rp5,523jt)',
    salaryAmount: 5_523_000,
    bcaAllocation: 2_000_000,
    macbookLockedAllocation: 1_500_000,
    emergencyFundAllocation: 500_000,
    shopeepayAllocation: 473_000,
    bniAllocation: 2_320_000,
    bniBufferReserve: 100_000,
    gopayAllocation: 730_000,
    transferAdminFee: DEFAULT_BIFAST_FEE,
    fixedItems: buildShopeeBills(75_000, 'fx-dec26'),
    eventBudgets: buildDecemberEvents(),
  },
  phase_1_jan: {
    phaseId: 'phase_1_jan',
    phaseLabel: 'Fase 1 · Jan 2027',
    periodSummary: 'Jan 2027 (Rp5,50jt)',
    salaryAmount: 5_500_000,
    bcaAllocation: 2_652_000,
    macbookLockedAllocation: 1_500_000,
    emergencyFundAllocation: 1_152_000,
    shopeepayAllocation: 448_000,
    bniAllocation: 1_650_000,
    bniBufferReserve: 50_000,
    gopayAllocation: 750_000,
    transferAdminFee: DEFAULT_BIFAST_FEE,
    fixedItems: buildShopeeBills(50_000, 'fx-jan27'),
    eventBudgets: buildStandardEvents('evt-jan27'),
  },
  phase_2: {
    phaseId: 'phase_2',
    phaseLabel: 'Fase 2 · Feb–Mei 2027',
    periodSummary: 'Feb – Mei 2027 (Rp5,90jt)',
    salaryAmount: 5_900_000,
    bcaAllocation: 3_052_000,
    macbookLockedAllocation: 1_500_000,
    emergencyFundAllocation: 1_552_000,
    shopeepayAllocation: 448_000,
    bniAllocation: 1_650_000,
    bniBufferReserve: 50_000,
    gopayAllocation: 750_000,
    transferAdminFee: DEFAULT_BIFAST_FEE,
    fixedItems: buildShopeeBills(50_000, 'fx-p2'),
    eventBudgets: buildStandardEvents('evt-p2'),
  },
  phase_3: {
    phaseId: 'phase_3',
    phaseLabel: 'Fase 3 · Mulai Jun 2027',
    periodSummary: 'Mulai Jun 2027 (Rp7,00jt)',
    salaryAmount: 7_000_000,
    bcaAllocation: 4_052_000,
    macbookLockedAllocation: 3_000_000,
    emergencyFundAllocation: 1_052_000,
    shopeepayAllocation: 448_000,
    bniAllocation: 1_650_000,
    bniBufferReserve: 50_000,
    gopayAllocation: 850_000,
    transferAdminFee: DEFAULT_BIFAST_FEE,
    fixedItems: buildShopeeBills(50_000, 'fx-p3'),
    eventBudgets: buildStandardEvents('evt-p3'),
  },
};

function cloneTemplate(tpl: PhaseTemplate): PhaseTemplate {
  return {
    ...tpl,
    fixedItems: tpl.fixedItems.map((f) => ({ ...f })),
    eventBudgets: tpl.eventBudgets.map((e) => ({ ...e })),
  };
}

/**
 * Selects the default income phase template for a given cycle start date (YYYY-MM-DD).
 */
export function getPhaseTemplateForCycle(cycleStartDate: string): PhaseTemplate {
  const ym = toLocalDateKey(cycleStartDate).slice(0, 7);
  if (ym <= '2026-12') {
    return cloneTemplate(INCOME_PHASE_TEMPLATES.phase_1_dec);
  }
  if (ym === '2027-01') {
    return cloneTemplate(INCOME_PHASE_TEMPLATES.phase_1_jan);
  }
  if (ym >= '2027-02' && ym <= '2027-05') {
    return cloneTemplate(INCOME_PHASE_TEMPLATES.phase_2);
  }
  const tpl = cloneTemplate(INCOME_PHASE_TEMPLATES.phase_3);
  if (ym > '2027-06') {
    tpl.macbookLockedAllocation = 0;
    tpl.emergencyFundAllocation = tpl.bcaAllocation;
  }
  return tpl;
}

export function getPhaseTemplateById(
  phaseId: IncomePhaseId,
  cycleStartDate?: string
): PhaseTemplate {
  const tpl = cloneTemplate(INCOME_PHASE_TEMPLATES[phaseId]);
  if (phaseId === 'phase_3' && cycleStartDate && toLocalDateKey(cycleStartDate).slice(0, 7) > '2027-06') {
    tpl.macbookLockedAllocation = 0;
    tpl.emergencyFundAllocation = tpl.bcaAllocation;
  }
  return tpl;
}

/**
 * Returns the minimum protected monthly MacBook contribution for a cycle,
 * clamped by the remaining gap to the Rp 12.000.000 target.
 */
export function getLockedMacbookFloor(
  cycleStartDate: string,
  currentMacbookSaved = 0
): number {
  const remainingGoal = Math.max(0, MACBOOK_TARGET_AMOUNT - Math.max(0, Math.round(currentMacbookSaved)));
  if (remainingGoal === 0) return 0;

  const ym = toLocalDateKey(cycleStartDate).slice(0, 7);
  if (ym >= '2027-06') {
    return Math.min(MACBOOK_FINAL_JUN_2027, remainingGoal);
  }
  return Math.min(MACBOOK_MONTHLY_LOCKED, remainingGoal);
}

export function getWalletByRole(wallets: Wallet[], role: PocketRole): Wallet | undefined {
  return wallets.find((w) => w.pocket_role === role);
}

export function hasCompleteFourPockets(wallets: Wallet[]): boolean {
  return (
    Boolean(getWalletByRole(wallets, 'locked_savings')) &&
    Boolean(getWalletByRole(wallets, 'fixed_bills')) &&
    Boolean(getWalletByRole(wallets, 'planned_events')) &&
    Boolean(getWalletByRole(wallets, 'daily_free'))
  );
}

/**
 * Hides locked_savings (BCA) from daily expense dropdowns so savings cannot be
 * accidentally spent on daily transactions. Falls back to all wallets if every
 * wallet is marked locked.
 */
export function getDailyExpenseWallets(wallets: Wallet[]): Wallet[] {
  const unlocked = wallets.filter((w) => w.pocket_role !== 'locked_savings');
  return unlocked.length > 0 ? unlocked : wallets;
}

/**
 * Picks the default wallet for daily expenses: prioritizes daily_free / GoPay,
 * then a non-locked active wallet, then the first non-locked wallet.
 */
export function getDefaultDailyWallet(
  wallets: Wallet[],
  activeWalletId?: string
): Wallet | undefined {
  const byRole = wallets.find((w) => w.pocket_role === 'daily_free');
  if (byRole) return byRole;

  const byFlag = wallets.find((w) => w.is_default_daily && w.pocket_role !== 'locked_savings');
  if (byFlag) return byFlag;

  const byName = wallets.find(
    (w) => w.name.toLowerCase().includes('gopay') && w.pocket_role !== 'locked_savings'
  );
  if (byName) return byName;

  const active = activeWalletId ? wallets.find((w) => w.id === activeWalletId) : undefined;
  if (active && active.pocket_role !== 'locked_savings') return active;

  return getDailyExpenseWallets(wallets)[0] || wallets[0];
}

export function getSpendableBalance(wallet: Wallet): number {
  if (wallet.pocket_role === 'locked_savings') return 0;
  const buffer = Math.max(0, Number(wallet.minimum_buffer) || 0);
  return Math.max(0, Math.round((Number(wallet.balance) || 0) - buffer));
}

export type PacingStatus = 'green' | 'yellow' | 'red';

export interface DailyPacingSummary {
  gopayBalance: number;
  daysToPayday16: number;
  totalCycleDays: number;
  currentWeekNumber: number;
  safeToSpendPerDay: number;
  baselineDailyLimit: number;
  weeklyBudget: number;
  weeklySpent: number;
  weeklyRemaining: number;
  weeklyPercentUsed: number;
  status: PacingStatus;
  statusLabel: string;
  cycleStartDate: string;
  cycleEndDate: string;
}

/**
 * Computes real-time daily safe-to-spend (`sisa_saldo_gopay / sisa_hari_menuju_tgl_16`)
 * and weekly pacing status (green / yellow / red) for the daily_free pocket.
 */
export function computeDailyPacing(
  gopayWallet: Wallet | undefined,
  plan: MonthlyBudgetPlan | null,
  transactions: Transaction[],
  referenceDate?: string | Date
): DailyPacingSummary {
  const refKey = toLocalDateKey(referenceDate);
  const fallbackCycle = getPayCycleForDate(refKey);
  const cycleStartDate = plan?.cycleStartDate || fallbackCycle.cycleStartDate;
  const cycleEndDate = plan?.cycleEndDate || fallbackCycle.cycleEndDate;

  const timeline = computeCycleTimeline(cycleStartDate, cycleEndDate, refKey);
  const daysToPayday16 = timeline.isExpired
    ? getDaysUntilNextPayday16(refKey)
    : timeline.daysRemaining;

  const gopayBalance = Math.max(0, Math.round(gopayWallet?.balance ?? 0));
  const safeToSpendPerDay =
    daysToPayday16 > 0 ? Math.floor(gopayBalance / daysToPayday16) : 0;

  const initialGopayBudget =
    plan?.pocketConfig && plan.pocketConfig.gopayAllocation > 0
      ? Math.max(0, plan.pocketConfig.gopayAllocation - (plan.pocketConfig.transferAdminFee || 0))
      : gopayBalance;

  const baselineDailyLimit =
    timeline.totalDays > 0 ? Math.floor(initialGopayBudget / timeline.totalDays) : safeToSpendPerDay;

  const currentWeekNumber = Math.max(1, Math.ceil(Math.max(1, timeline.daysElapsed) / 7));
  const weekOffsetStart = (currentWeekNumber - 1) * 7;
  const weekOffsetEnd = currentWeekNumber * 7 - 1;

  const startMs = Date.parse(`${cycleStartDate}T00:00:00Z`);
  const weekStartKey = new Date(startMs + weekOffsetStart * 86_400_000).toISOString().slice(0, 10);
  const weekEndKey = new Date(startMs + weekOffsetEnd * 86_400_000).toISOString().slice(0, 10);

  let weeklySpent = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (gopayWallet && tx.wallet_id !== gopayWallet.id) continue;
    if (tx.category.toLowerCase().includes('bi-fast')) continue;
    const txKey = toLocalDateKey(tx.transaction_date);
    if (txKey >= weekStartKey && txKey <= weekEndKey) {
      weeklySpent += Math.max(0, Math.round(tx.amount || 0));
    }
  }

  const weeklyBudget =
    baselineDailyLimit > 0
      ? baselineDailyLimit * 7
      : Math.max(0, safeToSpendPerDay * 7);
  const weeklyRemaining = weeklyBudget - weeklySpent;
  const weeklyPercentUsed =
    weeklyBudget > 0
      ? Math.round((weeklySpent / weeklyBudget) * 100)
      : weeklySpent > 0
      ? 100
      : 0;

  let status: PacingStatus = 'green';
  let statusLabel = 'Ritme Aman';

  if (gopayBalance <= 0 || weeklyPercentUsed > 100) {
    status = 'red';
    statusLabel = gopayBalance <= 0 ? 'Saldo GoPay Habis' : 'Melewati Batas Mingguan';
  } else if (
    weeklyPercentUsed >= 80 ||
    (baselineDailyLimit > 0 && safeToSpendPerDay < baselineDailyLimit * 0.8)
  ) {
    status = 'yellow';
    statusLabel = 'Mulai Mepet';
  }

  return {
    gopayBalance,
    daysToPayday16,
    totalCycleDays: timeline.totalDays,
    currentWeekNumber,
    safeToSpendPerDay,
    baselineDailyLimit,
    weeklyBudget,
    weeklySpent,
    weeklyRemaining,
    weeklyPercentUsed,
    status,
    statusLabel,
    cycleStartDate,
    cycleEndDate,
  };
}

export interface SweepPreview {
  gopaySweepable: number;
  bniSweepable: number;
  bniBufferKept: number;
  totalSweepable: number;
  hasTargets: boolean;
}

/**
 * Calculates idle funds available to sweep on cycle close (15th):
 * remaining GoPay balance + BNI balance above its minimum_buffer.
 */
export function computeSweepPreview(
  wallets: Wallet[],
  plan?: MonthlyBudgetPlan | null
): SweepPreview {
  const bca = getWalletByRole(wallets, 'locked_savings');
  const gopay = getWalletByRole(wallets, 'daily_free');
  const bni = getWalletByRole(wallets, 'planned_events');

  const gopaySweepable = gopay ? Math.max(0, Math.round(gopay.balance)) : 0;
  const bniBuffer = bni
    ? Math.max(
        0,
        Math.round(
          (bni.minimum_buffer ?? 0) > 0
            ? bni.minimum_buffer!
            : plan?.pocketConfig?.bniBufferReserve ?? 0
        )
      )
    : 0;
  const bniSweepable = bni ? Math.max(0, Math.round(bni.balance) - bniBuffer) : 0;
  const totalSweepable = gopaySweepable + bniSweepable;

  return {
    gopaySweepable,
    bniSweepable,
    bniBufferKept: bni ? Math.min(Math.max(0, Math.round(bni.balance)), bniBuffer) : 0,
    totalSweepable,
    hasTargets: Boolean(bca && totalSweepable > 0),
  };
}

export interface RoadmapCycleRow {
  cycleStartDate: string;
  label: string;
  phaseLabel: string;
  salary: number;
  macbookContribution: number;
  macbookCumulative: number;
  emergencyContribution: number;
  emergencyCumulative: number;
  sweepBonus: number;
  totalSavingsCumulative: number;
  status: 'completed' | 'current' | 'projected';
}

export interface SavingsRoadmapSummary {
  rows: RoadmapCycleRow[];
  projectedMacbookJun2027: number;
  projectedEmergencyJun2027: number;
  projectedTotalJun2027: number;
  macbookOnTrack: boolean;
  extraSavedFromSweeps: number;
}

const ROADMAP_CYCLE_STARTS = [
  '2026-12-16',
  '2027-01-16',
  '2027-02-16',
  '2027-03-16',
  '2027-04-16',
  '2027-05-16',
  '2027-06-16',
] as const;

/**
 * Generates a live 6-month (Des 2026 - Jun 2027) projection for MacBook Pro M1
 * and Dana Darurat, automatically updating whenever sweeps or extra savings occur.
 */
export function computeSavingsRoadmap(
  savingsGoals: SavingsGoal[],
  budgetPlan: MonthlyBudgetPlan | null,
  budgetHistory: MonthlyBudgetPlan[]
): SavingsRoadmapSummary {
  const allPlans = [
    ...(budgetPlan ? [budgetPlan] : []),
    ...(budgetHistory || []),
  ];
  const planByStart = new Map<string, MonthlyBudgetPlan>();
  for (const p of allPlans) {
    if (p.cycleStartDate && !planByStart.has(p.cycleStartDate)) {
      planByStart.set(p.cycleStartDate, p);
    }
  }

  const macbookGoal = savingsGoals.find(
    (g) => g.goal_kind === 'locked_target' || g.title.toLowerCase().includes('macbook')
  );
  const emergencyGoal = savingsGoals.find(
    (g) => g.goal_kind === 'emergency_fund' || g.title.toLowerCase().includes('darurat')
  );

  // Sum recorded plan contributions to detect any unattributed manual top-ups on the goals
  let recordedPlanMacbook = 0;
  let recordedPlanEmergency = 0;
  for (const startKey of ROADMAP_CYCLE_STARTS) {
    const matched = planByStart.get(startKey);
    if (matched?.pocketConfig) {
      recordedPlanMacbook += Math.max(0, matched.pocketConfig.macbookLockedAllocation || 0);
      recordedPlanEmergency +=
        Math.max(0, matched.pocketConfig.emergencyFundAllocation || 0) +
        Math.max(0, matched.pocketConfig.sweepRecord?.totalAmount || 0);
    }
  }

  const actualMacbook = Math.max(0, Math.round(macbookGoal?.current_amount ?? 0));
  const actualEmergency = Math.max(0, Math.round(emergencyGoal?.current_amount ?? 0));
  const extraManualMacbook = Math.max(0, actualMacbook - recordedPlanMacbook);
  const extraManualEmergency = Math.max(0, actualEmergency - recordedPlanEmergency);

  let macbookCum = 0;
  let emergencyCum = 0;
  let totalSweepBonus = 0;
  let appliedManualExtra = false;

  const currentStart = budgetPlan?.cycleStartDate || null;
  const rows: RoadmapCycleRow[] = [];

  for (const startKey of ROADMAP_CYCLE_STARTS) {
    const matched = planByStart.get(startKey);
    const template = getPhaseTemplateForCycle(startKey);
    const [, m, ] = startKey.split('-').map(Number);
    const [y] = startKey.split('-').map(Number);
    const label = `${ID_MONTHS_SHORT[m - 1]} '${String(y).slice(-2)}`;

    let status: RoadmapCycleRow['status'] = 'projected';
    if (currentStart) {
      if (startKey === currentStart) status = 'current';
      else if (startKey < currentStart || planByStart.has(startKey)) status = 'completed';
    }

    let macbookContrib = matched?.pocketConfig
      ? Math.max(0, Math.round(matched.pocketConfig.macbookLockedAllocation))
      : template.macbookLockedAllocation;
    let emergencyContrib = matched?.pocketConfig
      ? Math.max(0, Math.round(matched.pocketConfig.emergencyFundAllocation))
      : template.emergencyFundAllocation;
    const sweepBonus = matched?.pocketConfig?.sweepRecord?.totalAmount
      ? Math.max(0, Math.round(matched.pocketConfig.sweepRecord.totalAmount))
      : 0;

    // Fold any manual savings top-up into the current (or first) cycle once
    const shouldFoldManual =
      !appliedManualExtra &&
      (status === 'current' || (!currentStart && startKey === ROADMAP_CYCLE_STARTS[0]));
    if (shouldFoldManual) {
      macbookContrib += extraManualMacbook;
      emergencyContrib += extraManualEmergency;
      appliedManualExtra = true;
    }

    // Clamp remaining Jun 2027 payoff if extra MacBook top-ups already covered part of it
    if (status === 'projected' && macbookCum + macbookContrib > MACBOOK_TARGET_AMOUNT) {
      const overflow = macbookCum + macbookContrib - MACBOOK_TARGET_AMOUNT;
      macbookContrib = Math.max(0, MACBOOK_TARGET_AMOUNT - macbookCum);
      emergencyContrib += overflow;
    }

    macbookCum += macbookContrib;
    emergencyCum += emergencyContrib + sweepBonus;
    totalSweepBonus += sweepBonus;

    rows.push({
      cycleStartDate: startKey,
      label,
      phaseLabel: matched?.pocketConfig?.phaseLabel || template.phaseLabel,
      salary: matched ? matched.salaryAmount : template.salaryAmount,
      macbookContribution: macbookContrib,
      macbookCumulative: macbookCum,
      emergencyContribution: emergencyContrib + sweepBonus,
      emergencyCumulative: emergencyCum,
      sweepBonus,
      totalSavingsCumulative: macbookCum + emergencyCum,
      status,
    });
  }

  const lastRow = rows[rows.length - 1];
  const projectedMacbookJun2027 = lastRow?.macbookCumulative ?? 0;
  const projectedEmergencyJun2027 = lastRow?.emergencyCumulative ?? 0;

  return {
    rows,
    projectedMacbookJun2027,
    projectedEmergencyJun2027,
    projectedTotalJun2027: projectedMacbookJun2027 + projectedEmergencyJun2027,
    macbookOnTrack: projectedMacbookJun2027 >= MACBOOK_TARGET_AMOUNT,
    extraSavedFromSweeps: totalSweepBonus + extraManualEmergency,
  };
}

/**
 * Returns whichever ISO reset timestamp is later, ignoring null/invalid entries.
 */
export function pickLatestResetAt(
  localResetAt?: string | null,
  planResetAt?: string | null
): string | null {
  const candidates: Array<{ raw: string; ms: number }> = [];
  for (const raw of [localResetAt, planResetAt]) {
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (!Number.isNaN(ms)) {
      candidates.push({ raw, ms });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.ms - a.ms);
  return candidates[0].raw;
}

/**
 * Returns true if an expense transaction belongs to `cycle` and occurred after
 * `expensesResetAt` (when that reset timestamp falls inside `cycle`).
 */
export function isExpenseIncludedInCycle(
  tx: Transaction,
  cycle: { cycleStartDate: string; cycleEndDate: string },
  expensesResetAt?: string | null
): boolean {
  if (tx.type !== 'expense') return false;
  if (Math.round(tx.amount || 0) <= 0) return false;

  const txKey = toLocalDateKey(tx.transaction_date);
  if (txKey > cycle.cycleEndDate) return false;

  const resetMs = expensesResetAt ? Date.parse(expensesResetAt) : NaN;
  const resetDateKey = !Number.isNaN(resetMs) ? toLocalDateKey(expensesResetAt!) : null;
  const hasActiveResetInCycle = Boolean(
    resetDateKey && !Number.isNaN(resetMs) && resetDateKey >= cycle.cycleStartDate
  );

  if (hasActiveResetInCycle && resetDateKey) {
    const txMs = Date.parse(tx.transaction_date || tx.created_at || '');
    return !Number.isNaN(txMs) ? txMs > resetMs : txKey > resetDateKey;
  }

  return txKey >= cycle.cycleStartDate;
}

/**
 * Sums expense transactions for the active 16-15 pay cycle, excluding any expense
 * recorded at or before `expensesResetAt` when that reset falls within the cycle.
 */
export function computeMonthlyExpenses(
  transactions: Transaction[],
  cycle: { cycleStartDate: string; cycleEndDate: string },
  expensesResetAt?: string | null
): number {
  let total = 0;
  for (const tx of transactions) {
    if (!isExpenseIncludedInCycle(tx, cycle, expensesResetAt)) continue;
    total += Math.max(0, Math.round(tx.amount || 0));
  }
  return total;
}

/**
 * Sums income transactions inside the given 16-15 pay cycle.
 */
export function computeCycleIncome(
  transactions: Transaction[],
  cycle: { cycleStartDate: string; cycleEndDate: string }
): number {
  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== 'income') continue;
    const amount = Math.max(0, Math.round(tx.amount || 0));
    if (amount <= 0) continue;
    const txKey = toLocalDateKey(tx.transaction_date);
    if (txKey >= cycle.cycleStartDate && txKey <= cycle.cycleEndDate) {
      total += amount;
    }
  }
  return total;
}

export interface CashflowCapsuleBar {
  label: string;
  inAmount: number;
  outAmount: number;
  inVal: number;
  outVal: number;
}

/**
 * Builds the 4-bar cashflow capsule dataset for FinanceManager in either
 * `weekly` (4 weeks of active 16-15 cycle) or `monthly` (last 4 pay cycles) mode.
 */
export function computeCashflowCapsules(
  transactions: Transaction[],
  activeCycle: { cycleStartDate: string; cycleEndDate: string },
  mode: 'weekly' | 'monthly',
  expensesResetAt?: string | null
): CashflowCapsuleBar[] {
  const raw: Array<{ label: string; inAmount: number; outAmount: number }> = [];

  if (mode === 'weekly') {
    const startMs = Date.parse(`${activeCycle.cycleStartDate}T00:00:00Z`);
    for (let weekNum = 1; weekNum <= 4; weekNum += 1) {
      const offsetStart = (weekNum - 1) * 7;
      const weekStartKey = new Date(startMs + offsetStart * 86_400_000).toISOString().slice(0, 10);
      const weekEndKey =
        weekNum === 4
          ? activeCycle.cycleEndDate
          : new Date(startMs + (weekNum * 7 - 1) * 86_400_000).toISOString().slice(0, 10);

      let inAmount = 0;
      let outAmount = 0;
      for (const tx of transactions) {
        const txKey = toLocalDateKey(tx.transaction_date);
        if (txKey < weekStartKey || txKey > weekEndKey) continue;
        const amount = Math.max(0, Math.round(tx.amount || 0));
        if (amount <= 0) continue;
        if (tx.type === 'income') {
          inAmount += amount;
        } else if (isExpenseIncludedInCycle(tx, activeCycle, expensesResetAt)) {
          outAmount += amount;
        }
      }

      raw.push({ label: `Week ${weekNum}`, inAmount, outAmount });
    }
  } else {
    const cycles: Array<{ cycleStartDate: string; cycleEndDate: string; label: string }> = [];
    let cursor = activeCycle;
    for (let i = 0; i < 4; i += 1) {
      const mIdx = Number(cursor.cycleStartDate.split('-')[1]) - 1;
      cycles.unshift({
        ...cursor,
        label: ID_MONTHS_SHORT[(mIdx + 12) % 12] || '',
      });
      cursor = getPreviousPayCycle(cursor.cycleStartDate);
    }

    for (let i = 0; i < cycles.length; i += 1) {
      const c = cycles[i];
      const isCurrentCycle = i === cycles.length - 1;
      raw.push({
        label: c.label,
        inAmount: computeCycleIncome(transactions, c),
        outAmount: computeMonthlyExpenses(
          transactions,
          c,
          isCurrentCycle ? expensesResetAt : null
        ),
      });
    }
  }

  const maxCombined = Math.max(1, ...raw.map((b) => b.inAmount + b.outAmount));
  return raw.map((b) => {
    let inVal = b.inAmount > 0 ? Math.max(8, Math.round((b.inAmount / maxCombined) * 100)) : 0;
    let outVal = b.outAmount > 0 ? Math.max(8, Math.round((b.outAmount / maxCombined) * 100)) : 0;
    const sum = inVal + outVal;
    if (sum > 100) {
      inVal = Math.floor((inVal / sum) * 100);
      outVal = Math.floor((outVal / sum) * 100);
    }
    return { ...b, inVal, outVal };
  });
}
