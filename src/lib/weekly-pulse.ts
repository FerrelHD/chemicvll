import type { CareerPipeline, Habit, Task, Transaction } from '@/types/database';
import { toLocalDateKey } from '@/lib/budget-utils';
import { getRadarStatus } from '@/lib/career-radar';

export interface WeeklyPulseInput {
  tasks: Task[];
  habits: Habit[];
  transactions: Transaction[];
  careerItems: CareerPipeline[];
  referenceDate?: Date | string;
}

export interface WeeklyPulseSummary {
  startDate: string;
  endDate: string;
  score: number;
  grade: 'A' | 'B' | 'C' | 'D';
  headline: string;
  highlights: string[];
  pillars: {
    tasks: {
      completedCount: number;
      openDailyFocusCount: number;
      openCount: number;
      score: number;
    };
    habits: {
      activeCount: number;
      checkedInToday: number;
      activeThisWeek: number;
      avgStreak: number;
      topStreak: number;
      score: number;
    };
    finance: {
      weekIncome: number;
      weekExpense: number;
      netCashflow: number;
      txCount: number;
      score: number;
    };
    career: {
      appliedThisWeek: number;
      interviewsActive: number;
      offersCount: number;
      urgentFollowUps: number;
      score: number;
    };
  };
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

const SHORT_MONTHS_ID = [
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

function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Formats a YYYY-MM-DD range into a compact Indonesian label
 * (e.g. "6 - 12 Des" or "28 Nov - 4 Des") so narrow badges never wrap awkwardly.
 */
export function formatShortDateRange(startDate: string, endDate: string): string {
  const start = parseDateKeyParts(startDate);
  const end = parseDateKeyParts(endDate);
  if (!start || !end) {
    return `${startDate} - ${endDate}`;
  }

  const startMonth = SHORT_MONTHS_ID[start.month - 1];
  const endMonth = SHORT_MONTHS_ID[end.month - 1];

  if (start.year === end.year && start.month === end.month) {
    return `${start.day} - ${end.day} ${endMonth}`;
  }

  return `${start.day} ${startMonth} - ${end.day} ${endMonth}`;
}

/**
 * Computes a 7-day rolling cross-module scorecard (0-100) across Tasks,
 * Habits, Finance, and Career pipelines.
 */
export function computeWeeklyPulse(input: WeeklyPulseInput): WeeklyPulseSummary {
  const endDate = toLocalDateKey(input.referenceDate);
  const startDate = shiftDateKey(endDate, -6);
  const parsedRef = input.referenceDate ? new Date(input.referenceDate) : new Date();
  const radarRefDate = Number.isNaN(parsedRef.getTime()) ? new Date() : parsedRef;

  // 1. Tasks Pillar (0 - 25)
  let completedCount = 0;
  let openDailyFocusCount = 0;
  let openCount = 0;

  for (const t of input.tasks) {
    if (t.status === 'done') {
      if (t.completed_at) {
        const doneKey = toLocalDateKey(t.completed_at);
        if (doneKey >= startDate && doneKey <= endDate) {
          completedCount += 1;
        }
      }
    } else {
      openCount += 1;
      if (t.is_daily_focus) openDailyFocusCount += 1;
    }
  }

  const taskScore =
    completedCount > 0 ? Math.min(25, Math.round((completedCount / 7) * 25)) : 0;

  // 2. Habits Pillar (0 - 25)
  const activeHabits = input.habits.filter((h) => !h.is_archived);
  const checkedInToday = activeHabits.filter((h) => h.last_completed_date === endDate).length;
  const activeThisWeek = activeHabits.filter(
    (h) =>
      Boolean(h.last_completed_date) &&
      h.last_completed_date! >= startDate &&
      h.last_completed_date! <= endDate
  ).length;
  const totalStreak = activeHabits.reduce((sum, h) => sum + (Number(h.streak) || 0), 0);
  const avgStreak =
    activeHabits.length > 0 ? Number((totalStreak / activeHabits.length).toFixed(1)) : 0;
  const topStreak = activeHabits.reduce(
    (max, h) => Math.max(max, Number(h.streak) || 0),
    0
  );

  let habitScore = 0;
  if (activeHabits.length > 0 && (activeThisWeek > 0 || avgStreak > 0)) {
    const consistencyPts = (activeThisWeek / activeHabits.length) * 15;
    const streakPts = Math.min(1, avgStreak / 5) * 10;
    habitScore = Math.min(25, Math.round(consistencyPts + streakPts));
  }

  // 3. Finance Pillar (0 - 25)
  let weekIncome = 0;
  let weekExpense = 0;
  let txCount = 0;

  for (const tx of input.transactions) {
    const txKey = toLocalDateKey(tx.transaction_date);
    if (txKey < startDate || txKey > endDate) continue;
    txCount += 1;
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (tx.type === 'income') weekIncome += amt;
    else if (tx.type === 'expense') weekExpense += amt;
  }

  const netCashflow = weekIncome - weekExpense;
  let financeScore = 0;
  if (txCount > 0) {
    if (netCashflow >= 0) {
      financeScore = 25;
    } else if (weekIncome > 0) {
      const ratio = 1 - Math.abs(netCashflow) / weekIncome;
      financeScore = Math.max(5, Math.round(25 * Math.max(0, ratio)));
    } else {
      // Expenses logged mid-cycle without payday income this week: reward active tracking
      financeScore = 18;
    }
  }

  // 4. Career Pillar (0 - 25)
  let appliedThisWeek = 0;
  let interviewsActive = 0;
  let offersCount = 0;
  let urgentFollowUps = 0;

  for (const item of input.careerItems) {
    if (item.applied_date) {
      const appKey = toLocalDateKey(item.applied_date);
      if (appKey >= startDate && appKey <= endDate) appliedThisWeek += 1;
    }
    if (item.stage === 'interview' || item.stage === 'assessment') {
      interviewsActive += 1;
    }
    if (item.stage === 'offer') {
      offersCount += 1;
    }
    if (getRadarStatus(item, radarRefDate).isUrgent) {
      urgentFollowUps += 1;
    }
  }

  let careerScore = 0;
  if (input.careerItems.length > 0) {
    const momentumPts = Math.min(15, appliedThisWeek * 5 + interviewsActive * 6 + offersCount * 10);
    const followUpPts = Math.max(0, 10 - urgentFollowUps * 3);
    careerScore = Math.min(25, momentumPts + followUpPts);
  }

  const score = taskScore + habitScore + financeScore + careerScore;
  const grade: WeeklyPulseSummary['grade'] =
    score >= 85 ? 'A' : score >= 65 ? 'B' : score >= 40 ? 'C' : 'D';

  const headline =
    score >= 85
      ? 'Minggu produktif & seimbang di semua lini!'
      : score >= 65
      ? 'Ritme mingguan solid, tinggal poles beberapa prioritas.'
      : score >= 40
      ? 'Progres berjalan, perlu dorongan di target utama.'
      : 'Minggu tenang — mulai catat task, habit, atau budget biar terpantau.';

  const highlights: string[] = [];
  if (completedCount > 0) {
    highlights.push(`${completedCount} task tuntas minggu ini`);
  } else if (openDailyFocusCount > 0) {
    highlights.push(`${openDailyFocusCount} Daily Focus masih menunggu eksekusi`);
  }
  if (topStreak > 0) {
    highlights.push(`Streak habit terbaik: ${topStreak} hari (${activeThisWeek}/${activeHabits.length} aktif minggu ini)`);
  }
  if (txCount > 0) {
    highlights.push(
      netCashflow >= 0
        ? `Cashflow minggu ini surplus Rp ${netCashflow.toLocaleString('id-ID')}`
        : `Cashflow minggu ini defisit Rp ${Math.abs(netCashflow).toLocaleString('id-ID')}`
    );
  }
  if (urgentFollowUps > 0) {
    highlights.push(`${urgentFollowUps} lamaran perlu follow-up / perhatian radar`);
  } else if (appliedThisWeek > 0 || interviewsActive > 0) {
    highlights.push(
      `${appliedThisWeek} lamaran baru, ${interviewsActive} tahap assessment/interview`
    );
  }

  return {
    startDate,
    endDate,
    score,
    grade,
    headline,
    highlights: highlights.slice(0, 4),
    pillars: {
      tasks: { completedCount, openDailyFocusCount, openCount, score: taskScore },
      habits: {
        activeCount: activeHabits.length,
        checkedInToday,
        activeThisWeek,
        avgStreak,
        topStreak,
        score: habitScore,
      },
      finance: { weekIncome, weekExpense, netCashflow, txCount, score: financeScore },
      career: {
        appliedThisWeek,
        interviewsActive,
        offersCount,
        urgentFollowUps,
        score: careerScore,
      },
    },
  };
}
