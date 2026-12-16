import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { parseTelegramMessage } from '@/lib/telegram-parser';
import {
  answerCallbackQuery,
  buildBalanceSummary,
  buildBudgetSummary,
  buildCareerSummary,
  buildReplyMarkup,
  buildTodaySummary,
  buildUrlButton,
  buildWeeklyPulseSummary,
  computeNextHabitStreak,
  editTelegramMessageText,
  escapeHtml,
  formatRupiah,
  getWibTodayBounds,
  sendTelegramMessage,
} from '@/lib/telegram';
import { Habit, Wallet } from '@/types/database';
import { getDefaultDailyWallet } from '@/lib/four-pocket';
import { downloadTelegramFile, transcribeAudio } from '@/lib/telegram-voice';

export const dynamic = 'force-dynamic';

interface TelegramUpdate {
  message?: {
    message_id: number;
    chat: { id: number };
    from?: { id: number };
    text?: string;
    caption?: string;
    voice?: {
      file_id: string;
      duration?: number;
      mime_type?: string;
      file_size?: number;
    };
    audio?: {
      file_id: string;
      duration?: number;
      mime_type?: string;
      file_size?: number;
    };
  };
  callback_query?: {
    id: string;
    from: { id: number };
    data?: string;
    message?: {
      message_id: number;
      chat: { id: number };
      text?: string;
    };
  };
}

function timingSafeMatch(actual: string | null, expected: string | undefined): boolean {
  const cleanActual = actual?.trim();
  const cleanExpected = expected?.trim();
  if (!cleanActual || !cleanExpected) return false;
  const a = Buffer.from(cleanActual);
  const b = Buffer.from(cleanExpected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isAllowedChat(chatId: number | undefined): boolean {
  const allowed = process.env.TELEGRAM_ALLOWED_CHAT_ID?.trim();
  if (!allowed || chatId === undefined) return false;
  return String(chatId) === allowed;
}

function pickWallet(
  wallets: Wallet[],
  hint: string | null,
  txType: 'income' | 'expense' = 'expense'
): Wallet | null {
  if (wallets.length === 0) return null;
  if (!hint) {
    return txType === 'expense'
      ? getDefaultDailyWallet(wallets) || wallets[0]
      : wallets[0];
  }
  const lowerHint = hint.toLowerCase();
  return (
    wallets.find((w) => w.name.toLowerCase() === lowerHint) ||
    wallets.find((w) => w.name.toLowerCase().includes(lowerHint)) ||
    wallets.find((w) => w.id.toLowerCase().includes(lowerHint)) ||
    (txType === 'expense' ? getDefaultDailyWallet(wallets) || wallets[0] : wallets[0])
  );
}

const HELP_TEXT = [
  '<b>⚡ Personal OS Telegram Bridge</b>',
  '',
  'Ketik atau kirim 🎙️ <b>Voice Note</b> dengan gaya natural:',
  '• <code>kopi 25k bca</code> — catat pengeluaran',
  '• <code>pemasukan 1.5jt freelance bca</code> atau <code>+500k freelance</code> — catat pemasukan',
  '• <code>gaji 10 juta bca</code> atau <code>dapat transferan 300k gopay</code> — catat gaji & transfer',
  '• <code>task revisi cv !high</code> — tambah task P1 (Daily Focus)',
  '• <code>loker Gojek - Frontend</code> — masuk Career Wishlist',
  '• 🎙️ <i>Voice note contoh: "pemasukan satu juta lima ratus ribu freelance bca" atau "kopi 25k bca"</i>',
  '• <i>Kirim link / teks apa aja</i> — masuk Dropzone (muncul di laptop)',
  '',
  'Cek cepat: <code>today</code>, <code>saldo</code>, <code>budget</code>, <code>career</code>, atau <code>week</code>',
].join('\n');

export async function POST(req: NextRequest) {
  const secretToken = req.headers.get('x-telegram-bot-api-secret-token');
  if (!timingSafeMatch(secretToken, process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  // Handle inline button callbacks
  if (update.callback_query) {
    const cb = update.callback_query;
    const chatId = cb.message?.chat.id ?? cb.from.id;
    if (!isAllowedChat(chatId)) {
      await answerCallbackQuery(cb.id, 'Unauthorized');
      return NextResponse.json({ ok: true });
    }

    if (cb.data === 'evening_no_spend' && cb.message) {
      await answerCallbackQuery(cb.id, 'Mantap, hari ini aman!');
      const original = escapeHtml(cb.message.text || 'Check-in Malam');
      await editTelegramMessageText({
        chatId,
        messageId: cb.message.message_id,
        text: `${original}\n\n✅ <i>Terkonfirmasi aman, tidak ada pengeluaran lagi hari ini.</i>`,
        replyMarkup: buildReplyMarkup([[buildUrlButton('💰 Buka Vault', '/?tab=finance')]]),
      });
    } else if (cb.data && /^(td|hd):([a-zA-Z0-9_-]{1,58})$/.test(cb.data)) {
      const match = cb.data.match(/^(td|hd):([a-zA-Z0-9_-]{1,58})$/);
      const supabase = createAdminClient();
      if (!match || !supabase) {
        await answerCallbackQuery(cb.id, 'Layanan belum siap.');
        return NextResponse.json({ ok: true });
      }

      const [, action, targetId] = match;
      let feedback = 'Diperbarui!';

      if (action === 'td') {
        const { error } = await supabase
          .from('tasks')
          .update({ status: 'done', completed_at: new Date().toISOString() })
          .eq('id', targetId);
        if (error) {
          console.error('[telegram-callback] Task update error:', error.message);
          await answerCallbackQuery(cb.id, 'Gagal menandai task.');
          return NextResponse.json({ ok: true });
        }
        feedback = '✅ Task ditandai selesai!';
      } else {
        const { data: habitRow, error: fetchErr } = await supabase
          .from('habits')
          .select('id, streak, best_streak, last_completed_date')
          .eq('id', targetId)
          .maybeSingle();

        if (fetchErr || !habitRow) {
          await answerCallbackQuery(cb.id, 'Habit tidak ditemukan.');
          return NextResponse.json({ ok: true });
        }

        const todayKey = getWibTodayBounds().dateStr;
        const next = computeNextHabitStreak(habitRow as Habit, todayKey);
        if (!next.changed) {
          feedback = 'Habit ini sudah check-in hari ini!';
        } else {
          const { error: updErr } = await supabase
            .from('habits')
            .update({
              last_completed_date: next.last_completed_date,
              streak: next.streak,
              best_streak: next.best_streak,
              updated_at: new Date().toISOString(),
            })
            .eq('id', targetId);
          if (updErr) {
            console.error('[telegram-callback] Habit update error:', updErr.message);
            await answerCallbackQuery(cb.id, 'Gagal memperbarui habit.');
            return NextResponse.json({ ok: true });
          }
          feedback = `🔥 Habit check-in! Streak ${next.streak} hari`;
        }
      }

      await answerCallbackQuery(cb.id, feedback);
      if (cb.message) {
        const refreshed = await buildTodaySummary(supabase);
        await editTelegramMessageText({
          chatId,
          messageId: cb.message.message_id,
          text: refreshed.text,
          replyMarkup: refreshed.replyMarkup,
        });
      }
    } else {
      await answerCallbackQuery(cb.id);
    }
    return NextResponse.json({ ok: true });
  }

  const msg = update.message;
  if (!msg) {
    return NextResponse.json({ ok: true });
  }

  const chatId = msg.chat.id;
  if (!isAllowedChat(chatId)) {
    return NextResponse.json({ ok: true });
  }

  let rawText = (msg.text || msg.caption || '').trim();
  let voiceTranscription = '';

  const voiceObj = msg.voice || msg.audio;
  if (!rawText && voiceObj?.file_id) {
    if (!process.env.GROQ_API_KEY) {
      await sendTelegramMessage({
        chatId,
        text: '🎙️ Voice note diterima, tapi <code>GROQ_API_KEY</code> belum diset di server (.env.local).\nSilakan pasang Groq API Key gratis dari groq.com untuk mengaktifkan voice note logger.',
      });
      return NextResponse.json({ ok: true });
    }

    const file = await downloadTelegramFile(voiceObj.file_id);
    if (!file) {
      await sendTelegramMessage({
        chatId,
        text: '🎙️ Gagal mengunduh voice note dari Telegram. Coba rekam ulang ya.',
      });
      return NextResponse.json({ ok: true });
    }

    const transcribed = await transcribeAudio(file.buffer, file.mimeType);
    if (!transcribed) {
      await sendTelegramMessage({
        chatId,
        text: '🎙️ Voice note tidak dapat terdengar jelas atau gagal ditranskrip. Coba rekam ulang ya.\n\n💡 <i>Tips: Pastikan mic dekat dan gunakan intonasi wajar, atau ketik langsung seperti:</i> <code>kopi 25k bca</code>',
      });
      return NextResponse.json({ ok: true });
    }

    console.log('[telegram-voice] Transcribed voice note:', transcribed);
    rawText = transcribed.trim();
    voiceTranscription = transcribed.trim();
  }

  if (!rawText) {
    await sendTelegramMessage({
      chatId,
      text: 'Kirim teks, link, atau voice note pengeluaran (contoh: <code>kopi 25k bca</code>).',
    });
    return NextResponse.json({ ok: true });
  }

  const voicePrefix = voiceTranscription
    ? `🎙️ <i>"${escapeHtml(voiceTranscription)}"</i>\n\n`
    : '';

  const supabase = createAdminClient();
  if (!supabase) {
    await sendTelegramMessage({
      chatId,
      text: 'Server belum terhubung ke database.',
    });
    return NextResponse.json({ ok: true });
  }

  try {
    const { data: walletRows } = await supabase
      .from('wallets')
      .select('*')
      .order('created_at', { ascending: true });
    const wallets = (walletRows || []) as Wallet[];

    const intent = parseTelegramMessage(
      rawText,
      wallets.map((w) => w.name)
    );

    if (intent.type === 'help') {
      await sendTelegramMessage({
        chatId,
        text: HELP_TEXT,
        replyMarkup: buildReplyMarkup([[buildUrlButton('🚀 Buka Personal OS', '/')]]),
      });
      return NextResponse.json({ ok: true });
    }

    if (intent.type === 'query') {
      const summary =
        intent.target === 'saldo'
          ? await buildBalanceSummary(supabase)
          : intent.target === 'budget'
          ? await buildBudgetSummary(supabase)
          : intent.target === 'career'
          ? await buildCareerSummary(supabase)
          : intent.target === 'week'
          ? await buildWeeklyPulseSummary(supabase)
          : await buildTodaySummary(supabase);
      await sendTelegramMessage({
        chatId,
        text: summary.text,
        replyMarkup: summary.replyMarkup,
      });
      return NextResponse.json({ ok: true });
    }

    if (intent.type === 'finance') {
      const targetWallet = pickWallet(wallets, intent.walletHint, intent.txType);
      if (!targetWallet) {
        await sendTelegramMessage({
          chatId,
          text: 'Belum ada wallet di cloud. Buka Financial Vault di web sekali dulu ya.',
          replyMarkup: buildReplyMarkup([[buildUrlButton('💰 Buka Vault', '/?tab=finance')]]),
        });
        return NextResponse.json({ ok: true });
      }

      const nowIso = new Date().toISOString();
      const { error: txErr } = await supabase.from('transactions').insert({
        id: crypto.randomUUID(),
        user_id: 'ferrel',
        wallet_id: targetWallet.id,
        to_wallet_id: null,
        project_id: null,
        type: intent.txType,
        category: intent.category,
        amount: intent.amount,
        note: intent.note,
        transaction_date: nowIso,
        created_at: nowIso,
      });

      if (txErr) throw txErr;

      const nextBalance =
        intent.txType === 'income'
          ? Number(targetWallet.balance) + intent.amount
          : Number(targetWallet.balance) - intent.amount;

      const { error: walletErr } = await supabase
        .from('wallets')
        .update({ balance: nextBalance })
        .eq('id', targetWallet.id);

      if (walletErr) throw walletErr;

      const emoji = intent.txType === 'income' ? '💚' : '💸';
      const label = intent.txType === 'income' ? 'Pemasukan' : 'Pengeluaran';

      await sendTelegramMessage({
        chatId,
        text: [
          voicePrefix + `${emoji} <b>${label} Tercatat</b>`,
          `• Nominal: <b>${formatRupiah(intent.amount)}</b>`,
          `• Catatan: ${escapeHtml(intent.note)} (${escapeHtml(intent.category)})`,
          `• Wallet: ${escapeHtml(targetWallet.name)} → sisa <b>${formatRupiah(nextBalance)}</b>`,
        ].join('\n'),
        replyMarkup: buildReplyMarkup([[buildUrlButton('💰 Buka Vault', '/?tab=finance')]]),
      });
      return NextResponse.json({ ok: true });
    }

    if (intent.type === 'task') {
      const nowIso = new Date().toISOString();
      const { error } = await supabase.from('tasks').insert({
        id: crypto.randomUUID(),
        user_id: 'ferrel',
        project_id: null,
        title: intent.title,
        priority: intent.priority,
        is_daily_focus: intent.isDailyFocus,
        status: 'inbox',
        due_date: null,
        completed_at: null,
        created_at: nowIso,
      });

      if (error) throw error;

      const prioLabel = intent.priority === 1 ? 'P1 (Daily Focus)' : `P${intent.priority}`;
      await sendTelegramMessage({
        chatId,
        text: `${voicePrefix}✅ <b>Task Ditambahkan</b> [${prioLabel}]\n• ${escapeHtml(intent.title)}`,
        replyMarkup: buildReplyMarkup([[buildUrlButton('📋 Buka Tasks', '/?tab=tasks')]]),
      });
      return NextResponse.json({ ok: true });
    }

    if (intent.type === 'apply') {
      const nowIso = new Date().toISOString();
      const { error } = await supabase.from('career_pipelines').insert({
        id: crypto.randomUUID(),
        user_id: 'ferrel',
        entity_name: intent.entity,
        role_or_program: intent.role,
        category: intent.category,
        stage: 'wishlist',
        applied_date: null,
        deadline: null,
        platform_source: 'Telegram',
        work_type: 'onsite',
        location: null,
        resume_version: null,
        stipend_or_salary: null,
        contact_person: null,
        next_follow_up_date: null,
        portal_url: intent.portalUrl,
        notes: null,
        created_at: nowIso,
        updated_at: nowIso,
      });

      if (error) throw error;

      await sendTelegramMessage({
        chatId,
        text: `${voicePrefix}💼 <b>Masuk Career Wishlist</b>\n• <b>${escapeHtml(intent.entity)}</b> — ${escapeHtml(intent.role)} (#${intent.category})`,
        replyMarkup: buildReplyMarkup([[buildUrlButton('💼 Buka Career', '/?tab=career')]]),
      });
      return NextResponse.json({ ok: true });
    }

    // Default: Dropzone catch-all
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('dropzone_items').insert({
      id: crypto.randomUUID(),
      user_id: 'ferrel',
      type: intent.itemType,
      content: intent.content,
      device_source: 'mobile',
      is_pinned: false,
      created_at: nowIso,
    });

    if (error) throw error;

    const preview =
      intent.content.length > 90 ? `${intent.content.slice(0, 90)}...` : intent.content;
    await sendTelegramMessage({
      chatId,
      text: `${voicePrefix}📦 <b>Disimpan ke Dropzone</b> (${intent.itemType})\n${escapeHtml(preview)}`,
      replyMarkup: buildReplyMarkup([[buildUrlButton('📦 Buka Dropzone', '/?tab=dropzone')]]),
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Telegram webhook processing error:', err);
    await sendTelegramMessage({
      chatId,
      text: 'Gagal memproses pesan ke database. Coba lagi sebentar ya.',
    });
    return NextResponse.json({ ok: true });
  }
}
