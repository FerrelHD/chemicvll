import assert from 'node:assert';
import { computeWeeklyPulse } from '../weekly-pulse';
import type { CareerPipeline, Habit, Task, Transaction } from '../../types/database';

console.log('Testing Weekly Pulse Aggregator Engine...');

// Test 1: Completely empty workspace yields 0 score and grade D
const empty = computeWeeklyPulse({
  tasks: [],
  habits: [],
  transactions: [],
  careerItems: [],
  referenceDate: '2026-12-07',
});
assert.strictEqual(empty.startDate, '2026-12-01');
assert.strictEqual(empty.endDate, '2026-12-07');
assert.strictEqual(empty.score, 0);
assert.strictEqual(empty.grade, 'D');
console.log('Test 1 Passed: Empty workspace handled cleanly');

// Test 2: Strong balanced week scores A (>=85) and filters out-of-window items
const strongTasks: Task[] = [
  ...Array.from({ length: 7 }, (_, i) => ({
    id: `t-${i}`,
    project_id: null,
    title: `Task ${i}`,
    status: 'done' as const,
    priority: 1 as const,
    is_daily_focus: true,
    due_date: null,
    completed_at: `2026-12-0${i + 1}T10:00:00`,
  })),
  {
    id: 't-old',
    project_id: null,
    title: 'Old Task',
    status: 'done',
    priority: 2,
    is_daily_focus: false,
    due_date: null,
    completed_at: '2026-11-20T10:00:00',
  },
];

const strongHabits: Habit[] = [
  {
    id: 'h1',
    title: 'Coding',
    streak: 6,
    best_streak: 6,
    last_completed_date: '2026-12-07',
  },
  {
    id: 'h2',
    title: 'Workout',
    streak: 5,
    best_streak: 5,
    last_completed_date: '2026-12-06',
  },
];

const surplusTx: Transaction[] = [
  {
    id: 'tx-1',
    wallet_id: 'w-bca',
    to_wallet_id: null,
    project_id: null,
    type: 'income',
    category: 'Gaji',
    amount: 5_000_000,
    note: null,
    transaction_date: '2026-12-03',
  },
  {
    id: 'tx-2',
    wallet_id: 'w-bca',
    to_wallet_id: null,
    project_id: null,
    type: 'expense',
    category: 'Makan & Minum',
    amount: 500_000,
    note: null,
    transaction_date: '2026-12-05',
  },
  {
    id: 'tx-3',
    wallet_id: 'w-bca',
    to_wallet_id: 'w-gopay',
    project_id: null,
    type: 'transfer',
    category: 'Transfer',
    amount: 10_000_000,
    note: null,
    transaction_date: '2026-12-05',
  },
];

const strongCareer: CareerPipeline[] = [
  {
    id: 'c1',
    entity_name: 'Gojek',
    role_or_program: 'Frontend Engineer',
    category: 'job',
    stage: 'interview',
    applied_date: '2026-12-04',
    deadline: null,
    platform_source: 'LinkedIn',
    work_type: 'hybrid',
    location: 'Jakarta',
    resume_version: 'CV.pdf',
    stipend_or_salary: null,
    contact_person: null,
    next_follow_up_date: null,
    portal_url: null,
    notes: null,
  },
  {
    id: 'c2',
    entity_name: 'Traveloka',
    role_or_program: 'SE Intern',
    category: 'internship',
    stage: 'applied',
    applied_date: '2026-12-06',
    deadline: null,
    platform_source: 'LinkedIn',
    work_type: 'hybrid',
    location: 'Jakarta',
    resume_version: 'CV.pdf',
    stipend_or_salary: null,
    contact_person: null,
    next_follow_up_date: null,
    portal_url: null,
    notes: null,
  },
];

const strong = computeWeeklyPulse({
  tasks: strongTasks,
  habits: strongHabits,
  transactions: surplusTx,
  careerItems: strongCareer,
  referenceDate: '2026-12-07',
});
assert.strictEqual(strong.pillars.tasks.completedCount, 7);
assert.strictEqual(strong.pillars.finance.weekIncome, 5_000_000);
assert.strictEqual(strong.pillars.finance.weekExpense, 500_000);
assert.strictEqual(strong.pillars.finance.netCashflow, 4_500_000);
assert.strictEqual(strong.score, 100);
assert.strictEqual(strong.grade, 'A');
console.log('Test 2 Passed: Strong balanced week achieves score 100 (Grade A) and ignores transfers/old tasks');

// Test 3: Overspend week & overdue career follow-up lower finance & career scores
const overspendTx: Transaction[] = [
  {
    id: 'tx-inc',
    wallet_id: 'w-bca',
    to_wallet_id: null,
    project_id: null,
    type: 'income',
    category: 'Freelance',
    amount: 1_000_000,
    note: null,
    transaction_date: '2026-12-02',
  },
  {
    id: 'tx-exp',
    wallet_id: 'w-bca',
    to_wallet_id: null,
    project_id: null,
    type: 'expense',
    category: 'Belanja',
    amount: 3_000_000,
    note: null,
    transaction_date: '2026-12-04',
  },
];
const overdueCareer: CareerPipeline[] = [
  {
    ...strongCareer[0],
    stage: 'applied',
    applied_date: '2026-11-10', // stale -> triggers getRadarStatus urgent follow-up!
    next_follow_up_date: '2026-11-25',
  },
];
const weak = computeWeeklyPulse({
  tasks: [],
  habits: [],
  transactions: overspendTx,
  careerItems: overdueCareer,
  referenceDate: '2026-12-07',
});
assert.strictEqual(weak.pillars.finance.score, 5);
assert.ok(weak.pillars.career.urgentFollowUps >= 1);
assert.ok(weak.pillars.career.score < 10);
assert.ok(weak.score < 40);
console.log('Test 3 Passed: Overspend & overdue follow-up penalize score proportionally');

console.log('All Weekly Pulse tests passed successfully!');
