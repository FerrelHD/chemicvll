import { SupabaseClient } from '@supabase/supabase-js';
import {
  type BudgetPlanRow,
  computeBudgetProgress,
  isMissingTableError,
  rowToBudgetPlan,
} from '@/lib/budget-utils';
import { getPrepProgress } from '@/lib/career-prep';
import { getRadarStatus } from '@/lib/career-radar';
import { computeWeeklyPulse } from '@/lib/weekly-pulse';
import { CareerPipeline, Habit, Subscription, Task, Transaction, Wallet } from '@/types/database';

export interface TelegramInlineButton {
  text: string;
  url?: string;
  callback_data?: string;
}

export interface TelegramReplyMarkup {
  inline_keyboard: TelegramInlineButton[][];
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatRupiah(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}Rp ${Math.abs(Math.round(amount)).toLocaleString('id-ID')}`;
}

export function getAppBaseUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) return null;
  return raw.replace(/\/+$/, '');
}

export function buildUrlButton(label: string, path: string): TelegramInlineButton | null {
  const base = getAppBaseUrl();
  if (!base) return null;
  return { text: label, url: `${base}${path}` };
}

export function buildReplyMarkup(rows: Array<Array<TelegramInlineButton | null>>): TelegramReplyMarkup | undefined {
  const cleanRows = rows
    .map((row) => row.filter((btn): btn is TelegramInlineButton => btn !== null))
    .filter((row) => row.length > 0);
  if (cleanRows.length === 0) return undefined;
  return { inline_keyboard: cleanRows };
}

async function callTelegramApi(method: string, payload: Record<string, unknown>): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error('Missing TELEGRAM_BOT_TOKEN');
    return false;
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error(`Telegram ${method} failed (${res.status}):`, errBody);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Telegram ${method} network error:`, err);
    return false;
  }
}

export async function sendTelegramMessage(params: {
  chatId: string | number;
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}): Promise<boolean> {
  return callTelegramApi('sendMessage', {
    chat_id: params.chatId,
    text: params.text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
  });
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string): Promise<boolean> {
  return callTelegramApi('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
  });
}

export async function editTelegramMessageText(params: {
  chatId: string | number;
  messageId: number;
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}): Promise<boolean> {
  return callTelegramApi('editMessageText', {
    chat_id: params.chatId,
    message_id: params.messageId,
    text: params.text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
  });
}

/**
 * Computes start/end ISO boundaries for "today" in Asia/Jakarta (UTC+7).
 */
export function getWibTodayBounds(now = new Date()): {
  dateStr: string;
  startIso: string;
  endIso: string;
} {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibTime = new Date(now.getTime() + wibOffsetMs);
  const dateStr = wibTime.toISOString().slice(0, 10);
  const startUtcMs = Date.parse(`${dateStr}T00:00:00.000+07:00`);
  const endUtcMs = Date.parse(`${dateStr}T23:59:59.999+07:00`);
  return {
    dateStr,
    startIso: new Date(startUtcMs).toISOString(),
    endIso: new Date(endUtcMs).toISOString(),
  };
}

export function isWibSunday(now = new Date()): boolean {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  return new Date(now.getTime() + wibOffsetMs).getUTCDay() === 0;
}

export function computeNextHabitStreak(
  habit: Pick<Habit, 'streak' | 'best_streak' | 'last_completed_date'>,
  todayKey: string
): {
  changed: boolean;
  streak: number;
  best_streak: number;
  last_completed_date: string;
} {
  if (habit.last_completed_date === todayKey) {
    return {
      changed: false,
      streak: Number(habit.streak) || 0,
      best_streak: Number(habit.best_streak) || 0,
      last_completed_date: todayKey,
    };
  }
  const [y, m, d] = todayKey.split('-').map(Number);
  const yesterdayKey = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  const isConsecutive = habit.last_completed_date === yesterdayKey;
  const nextStreak = isConsecutive ? (Number(habit.streak) || 0) + 1 : 1;
  const nextBest = Math.max(Number(habit.best_streak) || 0, nextStreak);
  return {
    changed: true,
    streak: nextStreak,
    best_streak: nextBest,
    last_completed_date: todayKey,
  };
}

function truncateLabel(text: string, maxLen = 22): string {
  const clean = text.trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

const SAFE_CALLBACK_ID = /^[a-zA-Z0-9_-]{1,58}$/;

export async function buildTodaySummary(supabase: SupabaseClient): Promise<{
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}> {
  const { dateStr, startIso, endIso } = getWibTodayBounds();

  const [tasksRes, habitsRes, careerRes, subsRes, todayTxRes] = await Promise.all([
    supabase.from('tasks').select('*').neq('status', 'done'),
    supabase.from('habits').select('*'),
    supabase.from('career_pipelines').select('*'),
    supabase.from('subscriptions').select('*').eq('is_active', true),
    supabase
      .from('transactions')
      .select('type, amount')
      .gte('transaction_date', startIso)
      .lte('transaction_date', endIso),
  ]);

  const openTasks = (tasksRes.data || []) as Task[];
  const priorityTasks = [...openTasks]
    .sort((a, b) => Number(b.is_daily_focus) - Number(a.is_daily_focus) || a.priority - b.priority)
    .slice(0, 3);

  const activeHabits =
    habitsRes.error && isMissingTableError(habitsRes.error)
      ? []
      : ((habitsRes.data || []) as Habit[]).filter((h) => !h.is_archived);
  const pendingHabits = activeHabits.filter((h) => h.last_completed_date !== dateStr);

  const careerItems = (careerRes.data || []) as CareerPipeline[];
  const urgentCareer = careerItems
    .map((item) => ({ item, radar: getRadarStatus(item) }))
    .filter((entry) => entry.radar.isUrgent);

  const interviews = careerItems.filter((c) => c.stage === 'interview');

  const nowMs = Date.now();
  const upcomingSubs = ((subsRes.data || []) as Subscription[]).filter((s) => {
    const diffDays = (Date.parse(s.next_billing_date) - nowMs) / (1000 * 60 * 60 * 24);
    return diffDays >= -1 && diffDays <= 3;
  });

  const todayExpense = (todayTxRes.data || [])
    .filter((t: { type: string }) => t.type === 'expense')
    .reduce((sum: number, t: { amount: number }) => sum + Number(t.amount || 0), 0);

  const lines: string[] = [
    `<b>☀️ Personal OS Briefing</b> (${dateStr})`,
    '',
    `<b>🎯 Tasks (${openTasks.length} aktif)</b>`,
  ];

  if (priorityTasks.length === 0) {
    lines.push('• Inbox bersih! Belum ada task terbuka.');
  } else {
    for (const t of priorityTasks) {
      const badge = t.priority === 1 ? 'P1' : t.priority === 2 ? 'P2' : 'P3';
      lines.push(`• [${badge}] ${escapeHtml(t.title)}`);
    }
  }

  if (activeHabits.length > 0) {
    const doneHabitCount = activeHabits.length - pendingHabits.length;
    lines.push('', `<b>🔥 Habits (${doneHabitCount}/${activeHabits.length} hari ini)</b>`);
    if (pendingHabits.length === 0) {
      lines.push('• Semua habit hari ini sudah check-in!');
    } else {
      for (const h of pendingHabits.slice(0, 3)) {
        lines.push(`• ${escapeHtml(h.title)} (${h.streak}d streak)`);
      }
    }
  }

  lines.push('', `<b>💼 Career Radar</b>`);
  if (urgentCareer.length === 0 && interviews.length === 0) {
    lines.push('• Tidak ada follow-up / assessment mendesak.');
  } else {
    for (const iv of interviews.slice(0, 2)) {
      lines.push(`• Interview: <b>${escapeHtml(iv.entity_name)}</b> — ${escapeHtml(iv.role_or_program)}`);
    }
    for (const u of urgentCareer.slice(0, 3)) {
      lines.push(
        `• ${escapeHtml(u.item.entity_name)}: ${escapeHtml(u.radar.label)}`
      );
    }
  }

  if (upcomingSubs.length > 0) {
    lines.push('', '<b>🔔 Tagihan Mendekat (H-3)</b>');
    for (const sub of upcomingSubs) {
      lines.push(`• ${escapeHtml(sub.name)} (${formatRupiah(Number(sub.cost))})`);
    }
  }

  if (todayExpense > 0) {
    lines.push('', `💸 Pengeluaran hari ini: <b>${formatRupiah(todayExpense)}</b>`);
  }

  const taskActionRow: TelegramInlineButton[] = priorityTasks
    .filter((t) => SAFE_CALLBACK_ID.test(t.id))
    .slice(0, 2)
    .map((t) => ({
      text: `✅ ${truncateLabel(t.title, 20)}`,
      callback_data: `td:${t.id}`,
    }));

  const habitActionRow: TelegramInlineButton[] = pendingHabits
    .filter((h) => SAFE_CALLBACK_ID.test(h.id))
    .slice(0, 2)
    .map((h) => ({
      text: `🔥 ${truncateLabel(h.title, 20)}`,
      callback_data: `hd:${h.id}`,
    }));

  const replyMarkup = buildReplyMarkup([
    ...(taskActionRow.length > 0 ? [taskActionRow] : []),
    ...(habitActionRow.length > 0 ? [habitActionRow] : []),
    [
      buildUrlButton('📋 Buka Tasks', '/?tab=tasks'),
      buildUrlButton('💼 Buka Career', '/?tab=career'),
    ],
    [
      buildUrlButton('➕ Catat Jajan', '/?quick=expense'),
      buildUrlButton('📦 Dropzone', '/?tab=dropzone'),
    ],
  ]);

  return { text: lines.join('\n'), replyMarkup };
}

export async function buildEveningDigest(supabase: SupabaseClient): Promise<{
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}> {
  const { dateStr, startIso, endIso } = getWibTodayBounds();
  const { data: txData } = await supabase
    .from('transactions')
    .select('type, amount, note')
    .gte('transaction_date', startIso)
    .lte('transaction_date', endIso);

  const expenses = (txData || []).filter((t: { type: string }) => t.type === 'expense');
  const totalExpense = expenses.reduce(
    (sum: number, t: { amount: number }) => sum + Number(t.amount || 0),
    0
  );

  const lines = [
    `<b>🌙 Check-in Malam</b> (${dateStr})`,
    '',
    expenses.length === 0
      ? 'Hari ini belum ada pengeluaran yang tercatat.'
      : `Hari ini tercatat <b>${expenses.length} transaksi</b> senilai <b>${formatRupiah(totalExpense)}</b>.`,
    '',
    'Ada jajan/pembayaran QRIS yang kelewat? Tinggal ketik aja di sini (contoh: <code>kopi 25k bca</code>).',
  ];

  const replyMarkup = buildReplyMarkup([
    [
      { text: '✅ Aman, Nol Lagi', callback_data: 'evening_no_spend' },
      buildUrlButton('💰 Buka Vault', '/?tab=finance'),
    ],
  ]);

  return { text: lines.join('\n'), replyMarkup };
}

export async function buildBalanceSummary(supabase: SupabaseClient): Promise<{
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}> {
  const { data } = await supabase.from('wallets').select('*').order('created_at', { ascending: true });
  const wallets = (data || []) as Wallet[];

  if (wallets.length === 0) {
    return {
      text: 'Belum ada wallet tersinkron di cloud. Buka Financial Vault sekali untuk sinkronisasi awal.',
      replyMarkup: buildReplyMarkup([[buildUrlButton('💰 Buka Vault', '/?tab=finance')]]),
    };
  }

  const total = wallets.reduce((sum, w) => sum + Number(w.balance || 0), 0);
  const lines = ['<b>💰 Ringkasan Saldo</b>', ''];
  for (const w of wallets) {
    lines.push(`• ${escapeHtml(w.name)}: <b>${formatRupiah(Number(w.balance || 0))}</b>`);
  }
  lines.push('', `Total Terpantau: <b>${formatRupiah(total)}</b>`);

  return {
    text: lines.join('\n'),
    replyMarkup: buildReplyMarkup([
      [
        buildUrlButton('➕ Catat Jajan', '/?quick=expense'),
        buildUrlButton('💰 Buka Vault', '/?tab=finance'),
      ],
    ]),
  };
}

export async function buildBudgetSummary(supabase: SupabaseClient): Promise<{
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}> {
  const { dateStr } = getWibTodayBounds();
  const [budgetRes, txRes] = await Promise.all([
    supabase.from('budget_plans').select('*'),
    supabase.from('transactions').select('*'),
  ]);

  if (budgetRes.error && isMissingTableError(budgetRes.error)) {
    return {
      text: 'Fitur Payday Budget cloud belum aktif di database. Buka Financial Vault di web terlebih dulu ya.',
      replyMarkup: buildReplyMarkup([[buildUrlButton('💰 Buka Vault', '/?tab=finance')]]),
    };
  }

  const activeRows = ((budgetRes.data || []) as BudgetPlanRow[])
    .filter((b) => b.is_active !== false)
    .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));

  if (activeRows.length === 0) {
    return {
      text: 'Belum ada rencana <b>Payday Budget</b> aktif. Set gaji & pos pengeluaran dulu di Financial Vault.',
      replyMarkup: buildReplyMarkup([[buildUrlButton('⚙️ Atur Payday Budget', '/?tab=finance')]]),
    };
  }

  const plan = rowToBudgetPlan(activeRows[0]);
  const transactions = (txRes.data || []) as Transaction[];
  const progress = computeBudgetProgress(plan, transactions, dateStr);

  const lines: string[] = [
    `<b>📊 Payday Budget</b> (${plan.cycleStartDate} → ${plan.cycleEndDate})`,
    `Sisa siklus: <b>${progress.timeline.daysRemaining} hari</b>`,
    '',
    `🍽️ Daily Allowance: <b>${formatRupiah(progress.dailyAllowanceToday)}</b>/hari`,
    `💸 Terpakai hari ini: <b>${formatRupiah(progress.todaySpent)}</b>`,
    progress.remainingToday >= 0
      ? `✅ Sisa aman hari ini: <b>${formatRupiah(progress.remainingToday)}</b>`
      : `⚠️ Over budget hari ini: <b>${formatRupiah(Math.abs(progress.remainingToday))}</b>`,
    '',
    `📌 Pos Fix terbayar: <b>${progress.fixedPaidCount}/${plan.fixedItems.length}</b>`,
    `💼 Sisa budget variabel: <b>${formatRupiah(progress.variableRemaining)}</b>`,
  ];

  const varBuckets = progress.buckets.filter((b) => !b.rule.isSavings).slice(0, 4);
  if (varBuckets.length > 0) {
    lines.push('', '<b>Pos Pengeluaran:</b>');
    for (const b of varBuckets) {
      const icon = b.status === 'exceeded' ? '🔴' : b.status === 'warning' ? '🟡' : '🟢';
      lines.push(`• ${icon} ${escapeHtml(b.rule.name)}: <b>${formatRupiah(b.remaining)}</b> tersisa`);
    }
  }

  return {
    text: lines.join('\n'),
    replyMarkup: buildReplyMarkup([
      [
        buildUrlButton('💰 Buka Vault', '/?tab=finance'),
        buildUrlButton('➕ Catat Jajan', '/?quick=expense'),
      ],
    ]),
  };
}

export async function buildCareerSummary(supabase: SupabaseClient): Promise<{
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}> {
  const { data } = await supabase.from('career_pipelines').select('*');
  const items = (data || []) as CareerPipeline[];

  if (items.length === 0) {
    return {
      text: 'Pipeline lamaran masih kosong. Kirim <code>loker Gojek - Frontend</code> untuk mencatat cepat!',
      replyMarkup: buildReplyMarkup([[buildUrlButton('💼 Buka Career', '/?tab=career')]]),
    };
  }

  const countStage = (stage: CareerPipeline['stage']) =>
    items.filter((i) => i.stage === stage).length;

  const interviews = items.filter((i) => i.stage === 'interview' || i.stage === 'assessment');
  const urgent = items
    .map((item) => ({ item, radar: getRadarStatus(item) }))
    .filter((entry) => entry.radar.isUrgent);

  const lines: string[] = [
    `<b>💼 Career Pipeline Summary</b> (${items.length} total)`,
    `• Applied: <b>${countStage('applied')}</b> | Assessment: <b>${countStage('assessment')}</b> | Interview: <b>${countStage('interview')}</b> | Offer: <b>${countStage('offer')}</b>`,
  ];

  if (interviews.length > 0) {
    lines.push('', '<b>🎙️ Assessment &amp; Interview Aktif:</b>');
    for (const iv of interviews.slice(0, 4)) {
      const prep = getPrepProgress(iv.prep_data);
      const prepBadge =
        prep.total > 0
          ? ` (Prep ${prep.completed}/${prep.total})`
          : prep.hasContent
          ? ' (Dossier siap)'
          : '';
      lines.push(
        `• <b>${escapeHtml(iv.entity_name)}</b> — ${escapeHtml(iv.role_or_program)}${prepBadge}`
      );
    }
  }

  if (urgent.length > 0) {
    lines.push('', '<b>🔔 Perlu Follow-Up / Deadline:</b>');
    for (const entry of urgent.slice(0, 4)) {
      lines.push(
        `• <b>${escapeHtml(entry.item.entity_name)}</b>: ${escapeHtml(entry.radar.label)}`
      );
    }
  } else {
    lines.push('', '✅ Tidak ada follow-up yang menumpuk saat ini.');
  }

  return {
    text: lines.join('\n'),
    replyMarkup: buildReplyMarkup([[buildUrlButton('💼 Buka Career Pipeline', '/?tab=career')]]),
  };
}

export async function buildWeeklyPulseSummary(supabase: SupabaseClient): Promise<{
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}> {
  const { dateStr } = getWibTodayBounds();
  const [tasksRes, habitsRes, txRes, careerRes] = await Promise.all([
    supabase.from('tasks').select('*'),
    supabase.from('habits').select('*'),
    supabase.from('transactions').select('*'),
    supabase.from('career_pipelines').select('*'),
  ]);

  const tasks = (tasksRes.data || []) as Task[];
  const habits =
    habitsRes.error && isMissingTableError(habitsRes.error)
      ? []
      : ((habitsRes.data || []) as Habit[]);
  const transactions = (txRes.data || []) as Transaction[];
  const careerItems = (careerRes.data || []) as CareerPipeline[];

  const pulse = computeWeeklyPulse({
    tasks,
    habits,
    transactions,
    careerItems,
    referenceDate: dateStr,
  });

  const cashSign = pulse.pillars.finance.netCashflow >= 0 ? '+' : '-';
  const cashFmt = `${cashSign}${formatRupiah(Math.abs(pulse.pillars.finance.netCashflow))}`;

  const lines: string[] = [
    `<b>📈 Weekly Pulse Scorecard</b> (${pulse.startDate} → ${pulse.endDate})`,
    `Skor Mingguan: <b>${pulse.score}/100</b> (Grade <b>${pulse.grade}</b>)`,
    `<i>${escapeHtml(pulse.headline)}</i>`,
    '',
    `• 🎯 Tasks (${pulse.pillars.tasks.score}/25): <b>${pulse.pillars.tasks.completedCount}</b> tuntas`,
    `• 🔥 Habits (${pulse.pillars.habits.score}/25): Top streak <b>${pulse.pillars.habits.topStreak}d</b>`,
    `• 💰 Cashflow (${pulse.pillars.finance.score}/25): Net <b>${cashFmt}</b>`,
    `• 💼 Career (${pulse.pillars.career.score}/25): <b>${pulse.pillars.career.appliedThisWeek}</b> baru, ${pulse.pillars.career.interviewsActive} interview/test`,
  ];

  if (pulse.highlights.length > 0) {
    lines.push('', '<b>Highlights:</b>');
    for (const h of pulse.highlights) {
      lines.push(`• ${escapeHtml(h)}`);
    }
  }

  return {
    text: lines.join('\n'),
    replyMarkup: buildReplyMarkup([[buildUrlButton('🚀 Buka Cockpit', '/')]]),
  };
}
