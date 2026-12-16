'use client';

import { createBrowserClient, ensureSupabaseSession, formatOwnerAuthReason } from './supabase/client';
import {
  flushPendingDeletions,
  getPendingDeletions,
  isPendingDeletion,
  type SyncTable,
} from './supabase-delete';
import {
  budgetPlanToRow,
  isMissingTableError,
  rowToBudgetPlan,
  type BudgetPlanRow,
} from './budget-utils';
import { isMissingColumnError } from './career-prep';
import { useCareerStore } from '@/stores/useCareerStore';
import { useFinanceStore } from '@/stores/useFinanceStore';
import { useTaskStore } from '@/stores/useTaskStore';
import type { MonthlyBudgetPlan } from '@/types/database';
import { useDropzoneStore } from '@/stores/useDropzoneStore';
import { useNotesStore } from '@/stores/useNotesStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { DevProject, useDevStore } from '@/stores/useDevStore';
import {
  projectEnvToRow,
  rowToEncryptedEnv,
  type EncryptedVaultBlob,
  type ProjectEnvRow,
} from './crypto-vault';
import { create } from 'zustand';

export { budgetPlanToRow, isMissingTableError, rowToBudgetPlan };

function toProjectPayload(project: DevProject) {
  return {
    id: project.id,
    user_id: 'ferrel',
    name: project.name,
    description: project.description,
    status: project.status,
    color_code: project.color_code,
    repo_url: project.repo_url ?? null,
    prod_url: project.prod_url ?? null,
    local_path: project.local_path ?? null,
    start_command: project.start_command ?? null,
    default_port: project.default_port ?? null,
    target_date: project.target_date ?? null,
    created_at: project.created_at,
    updated_at: project.updated_at,
  };
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
export type BudgetCloudStatus = 'unknown' | 'synced' | 'migration_needed';

interface SyncState {
  status: SyncStatus;
  budgetCloudStatus: BudgetCloudStatus;
  lastSyncedAt: string | null;
  errorMessage: string | null;
  setStatus: (status: SyncStatus) => void;
  setBudgetCloudStatus: (status: BudgetCloudStatus) => void;
  setLastSyncedAt: (date: string) => void;
  setErrorMessage: (msg: string | null) => void;
}

export const useSyncStore = create<SyncState>((set) => ({
  status: 'idle',
  budgetCloudStatus: 'unknown',
  lastSyncedAt: null,
  errorMessage: null,
  setStatus: (status) => set({ status }),
  setBudgetCloudStatus: (budgetCloudStatus) => set({ budgetCloudStatus }),
  setLastSyncedAt: (date) => set({ lastSyncedAt: date }),
  setErrorMessage: (errorMessage) => set({ errorMessage }),
}));

let isInitialized = false;
let isSyncingDown = false;
// True only while pulled rows are written into the stores, so that write is not echoed
// back as a local edit. Edits made while a pull waits on the network are still tracked.
let isApplyingRemote = false;
let isPushing = false;
let pendingForcePush = false;
let lastPushFinishedAt = 0;
let syncTimeout: NodeJS.Timeout | null = null;
let realtimePullTimeout: NodeJS.Timeout | null = null;
let lastVisibilityPullAt = 0;
let pullRetryAttempt = 0;
let pullRetryTimer: NodeJS.Timeout | null = null;
let pushRetryAttempt = 0;
let pushRetryTimer: NodeJS.Timeout | null = null;
const dirtyTables = new Set<SyncTable>();

function clearPullRetry(): void {
  if (pullRetryTimer) {
    clearTimeout(pullRetryTimer);
    pullRetryTimer = null;
  }
  pullRetryAttempt = 0;
}

function clearPushRetry(): void {
  if (pushRetryTimer) {
    clearTimeout(pushRetryTimer);
    pushRetryTimer = null;
  }
  pushRetryAttempt = 0;
}

function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function schedulePullRetry(): boolean {
  if (typeof window === 'undefined' || !isBrowserOnline() || pullRetryAttempt >= MAX_AUTO_RETRIES) {
    return false;
  }
  if (pullRetryTimer) clearTimeout(pullRetryTimer);
  const delay = getRetryDelayMs(pullRetryAttempt);
  pullRetryAttempt += 1;
  pullRetryTimer = setTimeout(() => {
    pullRetryTimer = null;
    void pullFromCloud({ silent: true });
  }, delay);
  return true;
}

// Rows known to match the cloud. Stores update immutably, so an untouched row keeps
// its reference: incremental pushes upsert only rows whose reference is new.
const syncedRows = new WeakSet<object>();
export function markSynced(rows: readonly object[]): void {
  for (const row of rows) syncedRows.add(row);
}
export function unsyncedOnly<T extends object>(rows: T[], all: boolean): T[] {
  return all ? rows : rows.filter((row) => !syncedRows.has(row));
}

const SYNC_TIMEOUT_MS = 15000;
const VISIBILITY_PULL_COOLDOWN_MS = 60000;
export const REALTIME_ECHO_SUPPRESS_MS = 3000;
export const MAX_AUTO_RETRIES = 2;
const CLOUD_INITIALIZED_KEY = 'chemicvll-cloud-initialized';

export function getRetryDelayMs(attempt: number): number {
  return attempt <= 0 ? 2000 : 5000;
}

export function isAuthSessionError(
  error: { code?: string; message?: string; status?: number } | null | undefined
): boolean {
  if (!error) return false;
  if (error.status === 401) return true;
  if (error.code === 'PGRST301' || error.code === 'PGRST302') return true;
  const msg = (error.message || '').toLowerCase();
  return (
    msg.includes('jwt expired') ||
    msg.includes('invalid jwt') ||
    msg.includes('not authenticated') ||
    msg.includes('invalid claim')
  );
}

export function shouldTriggerForegroundPull(params: {
  isVisible: boolean;
  isOnline: boolean;
  hasPendingPush: boolean;
  isSyncingDown: boolean;
  isPushing: boolean;
  currentStatus: SyncStatus;
  lastVisibilityPullAt: number;
  now: number;
  cooldownMs?: number;
}): boolean {
  if (
    !params.isVisible ||
    !params.isOnline ||
    params.hasPendingPush ||
    params.isSyncingDown ||
    params.isPushing
  ) {
    return false;
  }
  if (params.currentStatus === 'offline' || params.currentStatus === 'error') {
    return true;
  }
  const cooldown = params.cooldownMs ?? VISIBILITY_PULL_COOLDOWN_MS;
  return params.now - params.lastVisibilityPullAt >= cooldown;
}

export function shouldSuppressRealtimePull(params: {
  isSyncingDown: boolean;
  isPushing: boolean;
  hasPendingPush: boolean;
  lastPushFinishedAt: number;
  now: number;
  suppressWindowMs?: number;
}): boolean {
  const windowMs = params.suppressWindowMs ?? REALTIME_ECHO_SUPPRESS_MS;
  if (params.isSyncingDown || params.isPushing || params.hasPendingPush) return true;
  if (params.lastPushFinishedAt > 0 && params.now - params.lastPushFinishedAt < windowMs) {
    return true;
  }
  return false;
}

export interface FinanceSyncSlice {
  wallets: unknown[];
  transactions: unknown[];
  subscriptions: unknown[];
  budgetPlan: unknown;
  budgetHistory: unknown[];
  debts: unknown[];
  savingsGoals?: unknown[];
}

export function getChangedFinanceTables(
  state: FinanceSyncSlice,
  prev: FinanceSyncSlice
): SyncTable[] {
  const changed: SyncTable[] = [];
  if (state.wallets !== prev.wallets) changed.push('wallets');
  if (state.transactions !== prev.transactions) changed.push('transactions');
  if (state.subscriptions !== prev.subscriptions) changed.push('subscriptions');
  if (state.budgetPlan !== prev.budgetPlan || state.budgetHistory !== prev.budgetHistory) {
    changed.push('budget_plans');
  }
  if (state.debts !== prev.debts) changed.push('debt_trackers');
  if (state.savingsGoals !== prev.savingsGoals) changed.push('savings_goals');
  return changed;
}

export interface NotesSyncSlice {
  notes: unknown[];
  contentIdeas: unknown[];
}

export function getChangedNotesTables(
  state: NotesSyncSlice,
  prev: NotesSyncSlice
): SyncTable[] {
  const changed: SyncTable[] = [];
  if (state.notes !== prev.notes) changed.push('notes');
  if (state.contentIdeas !== prev.contentIdeas) changed.push('content_ideas');
  return changed;
}

function isCloudInitialized(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(CLOUD_INITIALIZED_KEY) === 'true';
  } catch {
    return false;
  }
}

function markCloudInitialized(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CLOUD_INITIALIZED_KEY, 'true');
  } catch {
    // Ignore
  }
}

function finishPull(): void {
  isSyncingDown = false;
  isApplyingRemote = false;
  // Kick off edits made while the pull was in flight (debounce is paused during a pull).
  if (dirtyTables.size > 0) debouncePushToCloud();
}

export async function pullFromCloud(
  options: { silent?: boolean; _retriedAuth?: boolean } = {}
): Promise<boolean> {
  const silent = options.silent === true;
  const supabase = createBrowserClient();
  if (!supabase) {
    useSyncStore.getState().setErrorMessage('Missing Supabase credentials in .env.local');
    useSyncStore.getState().setStatus('offline');
    return false;
  }
  if (isSyncingDown) return false;

  const prevStatus = useSyncStore.getState().status;
  let ownerAuthFailureReason: string | undefined;

  try {
    if (!silent) {
      useSyncStore.getState().setStatus('syncing');
    }
    isSyncingDown = true;

    if (typeof window !== 'undefined' && !hasStarted) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        const authRes = await ensureSupabaseSession();
        if (!authRes.ok && authRes.reason) {
          ownerAuthFailureReason = authRes.reason;
        }
      }
    }

    // Flush any pending deletions first before fetching
    await flushPendingDeletions();

    // Parallel fetch with 10s timeout to allow cold connection handshake
    const [
      careerRes,
      walletRes,
      txRes,
      subRes,
      taskRes,
      budgetRes,
      dropzoneRes,
      notesRes,
      contentRes,
      projectRes,
      projectEnvRes,
      habitRes,
      debtRes,
      goalsRes,
    ] = await Promise.race([
      Promise.all([
        supabase.from('career_pipelines').select('*'),
        supabase.from('wallets').select('*'),
        supabase.from('transactions').select('*').order('transaction_date', { ascending: false }),
        supabase.from('subscriptions').select('*'),
        supabase.from('tasks').select('*'),
        supabase.from('budget_plans').select('*'),
        supabase.from('dropzone_items').select('*'),
        supabase.from('notes').select('*'),
        supabase.from('content_ideas').select('*'),
        supabase.from('projects').select('*'),
        supabase.from('project_envs').select('*'),
        supabase.from('habits').select('*'),
        supabase.from('debt_trackers').select('*'),
        supabase.from('savings_goals').select('*'),
      ]),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error('Koneksi timeout (>15 detik). Supabase belum merespon.')),
          SYNC_TIMEOUT_MS
        )
      ),
    ]);

    const firstErr =
      careerRes.error ||
      walletRes.error ||
      txRes.error ||
      subRes.error ||
      taskRes.error ||
      dropzoneRes.error ||
      notesRes.error ||
      contentRes.error ||
      projectRes.error ||
      (projectEnvRes.error && !isMissingTableError(projectEnvRes.error) ? projectEnvRes.error : null) ||
      (habitRes.error && !isMissingTableError(habitRes.error) ? habitRes.error : null) ||
      (debtRes.error && !isMissingTableError(debtRes.error) ? debtRes.error : null) ||
      (goalsRes.error && !isMissingTableError(goalsRes.error) ? goalsRes.error : null);

    if (firstErr) {
      if (isAuthSessionError(firstErr) && !options._retriedAuth) {
        isSyncingDown = false;
        isApplyingRemote = false;
        await ensureSupabaseSession(null, { forceRefresh: true });
        return pullFromCloud({ silent, _retriedAuth: true });
      }

      const errMsg = ownerAuthFailureReason
        ? formatOwnerAuthReason(ownerAuthFailureReason)
        : firstErr.message || 'Database query error';
      console.warn('Supabase fetch error, fallback to local cache:', errMsg);
      const willRetry = schedulePullRetry();
      if (willRetry && silent && prevStatus === 'synced') {
        // Keep synced indicator stable during transient background retry
      } else {
        useSyncStore.getState().setErrorMessage(errMsg);
        useSyncStore.getState().setStatus('offline');
      }
      finishPull();
      return false;
    }

    const budgetMissing = budgetRes.error ? isMissingTableError(budgetRes.error) : false;
    if (budgetMissing) {
      useSyncStore.getState().setBudgetCloudStatus('migration_needed');
    } else if (budgetRes.error) {
      console.warn('Supabase budget_plans fetch error:', budgetRes.error.message);
    } else {
      useSyncStore.getState().setBudgetCloudStatus('synced');
    }

    const filteredCareer = (careerRes.data || []).filter(
      (item: any) => !isPendingDeletion('career_pipelines', item.id)
    );
    const filteredWallets = (walletRes.data || [])
      .filter((w: any) => !isPendingDeletion('wallets', w.id))
      .map((w: any) => ({
        ...w,
        balance: Number(w.balance) || 0,
        minimum_buffer: Number(w.minimum_buffer) || 0,
        is_default_daily: Boolean(w.is_default_daily),
      }));
    const filteredTx = (txRes.data || [])
      .filter((tx: any) => !isPendingDeletion('transactions', tx.id))
      .sort(
        (a: any, b: any) =>
          new Date(b.transaction_date || b.created_at || 0).getTime() -
          new Date(a.transaction_date || a.created_at || 0).getTime()
      );
    const filteredSubs = (subRes.data || []).filter(
      (s: any) => !isPendingDeletion('subscriptions', s.id)
    );
    const filteredTasks = (taskRes.data || []).filter(
      (task: any) => !isPendingDeletion('tasks', task.id)
    );
    const filteredDropzone = (dropzoneRes.data || []).filter(
      (item: any) => !isPendingDeletion('dropzone_items', item.id)
    );
    const filteredNotes = (notesRes.data || []).filter(
      (note: any) => !isPendingDeletion('notes', note.id)
    );
    const filteredContentIdeas = (contentRes.data || []).filter(
      (idea: any) => !isPendingDeletion('content_ideas', idea.id)
    );
    const filteredProjects = (projectRes.data || []).filter(
      (project: any) => !isPendingDeletion('projects', project.id)
    );
    const cloudEnvByProjectId = new Map<string, EncryptedVaultBlob>();
    if (!projectEnvRes.error && Array.isArray(projectEnvRes.data)) {
      for (const row of projectEnvRes.data as ProjectEnvRow[]) {
        if (!row.project_id || isPendingDeletion('project_envs', row.id)) continue;
        const decoded = rowToEncryptedEnv(row);
        if (decoded) {
          cloudEnvByProjectId.set(row.project_id, decoded);
        }
      }
    }
    const filteredHabits = !habitRes.error
      ? (habitRes.data || []).filter(
          (h: any) => !isPendingDeletion('habits', h.id)
        )
      : [];
    const filteredDebts = !debtRes.error
      ? (debtRes.data || []).filter(
          (d: any) => !isPendingDeletion('debt_trackers', d.id)
        )
      : [];
    const filteredGoals = !goalsRes.error
      ? (goalsRes.data || [])
          .filter((g: any) => !isPendingDeletion('savings_goals', g.id))
          .map((g: any) => ({
            ...g,
            target_amount: Number(g.target_amount) || 0,
            current_amount: Number(g.current_amount) || 0,
            monthly_locked_amount: Number(g.monthly_locked_amount) || 0,
            is_allocation_locked: Boolean(g.is_allocation_locked),
          }))
      : [];

    const filteredBudgetRows = !budgetRes.error
      ? (budgetRes.data || [])
          .filter((b: any) => !isPendingDeletion('budget_plans', b.id))
          .sort((a: any, b: any) =>
            String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
          )
      : [];

    const activeCloudRows = filteredBudgetRows.filter((b: any) => b.is_active !== false);
    const inactiveCloudRows = filteredBudgetRows.filter((b: any) => b.is_active === false);
    const activeCloudPlan: MonthlyBudgetPlan | null =
      activeCloudRows.length > 0 ? rowToBudgetPlan(activeCloudRows[0]) : null;
    const cloudHistory: MonthlyBudgetPlan[] = [
      ...activeCloudRows.slice(1).map((r: any) => rowToBudgetPlan(r)),
      ...inactiveCloudRows.map((r: any) => rowToBudgetPlan(r)),
    ].slice(0, 12);

    // Check if cloud already has stored data
    const hasRemoteData =
      filteredCareer.length > 0 ||
      filteredWallets.length > 0 ||
      filteredTasks.length > 0 ||
      filteredBudgetRows.length > 0 ||
      filteredDropzone.length > 0 ||
      filteredNotes.length > 0 ||
      filteredContentIdeas.length > 0 ||
      filteredProjects.length > 0 ||
      filteredHabits.length > 0 ||
      filteredDebts.length > 0 ||
      filteredGoals.length > 0;

    let shouldPushLocalPlan = false;

    // Rows straight from the cloud already match it.
    for (const rows of [
      filteredCareer,
      filteredWallets,
      filteredTx,
      filteredSubs,
      filteredTasks,
      filteredDropzone,
      filteredNotes,
      filteredContentIdeas,
      filteredHabits,
      filteredDebts,
      filteredGoals,
    ]) {
      markSynced(rows);
    }

    if (hasRemoteData) {
      // Tables edited locally since the last push keep their local rows; the push after
      // this pull sends them. Overwriting would silently drop those edits.
      const localDirty = new Set(dirtyTables);
      const keepLocal = (...tables: SyncTable[]) => tables.some((t) => localDirty.has(t));
      isApplyingRemote = true;
      if (careerRes.data && !keepLocal('career_pipelines')) {
        useCareerStore.setState({ items: filteredCareer });
      }
      if (walletRes.data && !keepLocal('wallets', 'transactions', 'subscriptions', 'budget_plans')) {
        const localFinance = useFinanceStore.getState();
        const localPlan = localFinance.budgetPlan;
        let nextBudgetPlan = localPlan;
        let nextBudgetHistory = localFinance.budgetHistory;

        if (!budgetRes.error) {
          if (activeCloudPlan) {
            if (localPlan && localPlan.id === activeCloudPlan.id) {
              if (localPlan.updated_at > activeCloudPlan.updated_at) {
                nextBudgetPlan = localPlan;
                shouldPushLocalPlan = true;
              } else {
                nextBudgetPlan = activeCloudPlan;
              }
            } else if (
              localPlan &&
              !localPlan.syncedToCloud &&
              localPlan.updated_at > activeCloudPlan.updated_at
            ) {
              nextBudgetPlan = localPlan;
              shouldPushLocalPlan = true;
            } else {
              nextBudgetPlan = activeCloudPlan;
            }
          } else if (localPlan?.syncedToCloud) {
            nextBudgetPlan = null;
          } else if (localPlan) {
            shouldPushLocalPlan = true;
          }

          if (cloudHistory.length > 0) {
            nextBudgetHistory = cloudHistory;
          }
        }

        const hasCoreFinanceRemote =
          filteredWallets.length > 0 || filteredTx.length > 0 || filteredSubs.length > 0;
        const hasCoreFinanceLocal =
          localFinance.wallets.length > 0 ||
          localFinance.transactions.length > 0 ||
          localFinance.subscriptions.length > 0;
        useFinanceStore.setState({
          ...(hasCoreFinanceRemote
            ? {
                wallets: filteredWallets,
                transactions: filteredTx,
                subscriptions: filteredSubs,
              }
            : {}),
          budgetPlan: nextBudgetPlan,
          budgetHistory: nextBudgetHistory,
        });
        if (!hasCoreFinanceRemote && hasCoreFinanceLocal) {
          shouldPushLocalPlan = true;
        }
      }
      if (taskRes.data && !keepLocal('tasks')) {
        useTaskStore.setState({ tasks: filteredTasks });
      }
      if (dropzoneRes.data && !keepLocal('dropzone_items')) {
        useDropzoneStore.setState({ items: filteredDropzone });
      }
      const cloudReady = isCloudInitialized();
      if (keepLocal('notes')) {
        // keep local notes
      } else if (notesRes.data && (filteredNotes.length > 0 || cloudReady)) {
        useNotesStore.setState({ notes: filteredNotes });
      } else if (notesRes.data && useNotesStore.getState().notes.length > 0) {
        shouldPushLocalPlan = true;
      }
      if (keepLocal('content_ideas')) {
        // keep local content ideas
      } else if (contentRes.data && (filteredContentIdeas.length > 0 || cloudReady)) {
        useNotesStore.setState({ contentIdeas: filteredContentIdeas });
      } else if (contentRes.data && useNotesStore.getState().contentIdeas.length > 0) {
        shouldPushLocalPlan = true;
      }
      if (keepLocal('projects', 'project_envs')) {
        // keep local projects
      } else if (projectRes.data && (filteredProjects.length > 0 || cloudReady)) {
        const existingById = new Map(
          useDevStore.getState().projects.map((p) => [p.id, p])
        );
        const mergedProjects: DevProject[] = filteredProjects.map((remote: any) => {
          const local = existingById.get(remote.id);
          const cloudEnv = cloudEnvByProjectId.get(remote.id);
          if (!projectEnvRes.error && !cloudEnv && local?.encryptedEnv) {
            shouldPushLocalPlan = true;
          }
          return {
            ...remote,
            serverState: local?.serverState ?? 'stopped',
            pid: local?.pid ?? null,
            logs: local?.logs ?? [],
            encryptedEnv: cloudEnv ?? local?.encryptedEnv,
          };
        });
        markSynced(mergedProjects);
        useDevStore.setState({ projects: mergedProjects });
      } else if (projectRes.data && useDevStore.getState().projects.length > 0) {
        shouldPushLocalPlan = true;
      }
      if (keepLocal('habits')) {
        // keep local habits
      } else if (!habitRes.error && (filteredHabits.length > 0 || cloudReady)) {
        useHabitStore.getState().setHabitsFromCloud(filteredHabits);
      } else if (!habitRes.error && useHabitStore.getState().habits.length > 0) {
        shouldPushLocalPlan = true;
      }
      if (keepLocal('debt_trackers')) {
        // keep local debts
      } else if (!debtRes.error && (filteredDebts.length > 0 || cloudReady)) {
        useFinanceStore.setState({ debts: filteredDebts });
      } else if (!debtRes.error && (useFinanceStore.getState().debts || []).length > 0) {
        shouldPushLocalPlan = true;
      }
      if (keepLocal('savings_goals')) {
        // keep local savings goals
      } else if (!goalsRes.error && (filteredGoals.length > 0 || cloudReady)) {
        useFinanceStore.setState({ savingsGoals: filteredGoals });
      } else if (!goalsRes.error && (useFinanceStore.getState().savingsGoals || []).length > 0) {
        shouldPushLocalPlan = true;
      }
      isApplyingRemote = false;
      if (shouldPushLocalPlan) {
        await pushAllToCloud(true);
      }
      markCloudInitialized();
    } else {
      // First time cloud initialization: push existing local data to cloud
      await pushAllToCloud(true);
      markCloudInitialized();
    }

    clearPullRetry();
    useSyncStore.getState().setStatus('synced');
    useSyncStore.getState().setErrorMessage(null);
    useSyncStore.getState().setLastSyncedAt(
      new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    );
    finishPull();
    return true;
  } catch (err: any) {
    if (isAuthSessionError(err) && !options._retriedAuth) {
      isSyncingDown = false;
      isApplyingRemote = false;
      await ensureSupabaseSession(null, { forceRefresh: true });
      return pullFromCloud({ silent, _retriedAuth: true });
    }

    const msg = err?.message || 'Connection timeout';
    console.warn('Failed to sync from cloud:', msg);
    const willRetry = schedulePullRetry();
    if (!(willRetry && silent && prevStatus === 'synced')) {
      useSyncStore.getState().setErrorMessage(msg);
      useSyncStore.getState().setStatus('offline');
    }
    finishPull();
    return false;
  }
}

export async function pushAllToCloud(
  force = false,
  internalOptions: { _retriedAuth?: boolean } = {}
): Promise<void> {
  if (syncTimeout) {
    clearTimeout(syncTimeout);
    syncTimeout = null;
  }
  if (pushRetryTimer) {
    clearTimeout(pushRetryTimer);
    pushRetryTimer = null;
  }

  const supabase = createBrowserClient();
  if (!supabase || (!force && isSyncingDown)) return;

  if (isPushing) {
    if (force) pendingForcePush = true;
    return;
  }

  let tablesToPush: Set<SyncTable> | null = null;
  if (force) {
    dirtyTables.clear();
  } else {
    tablesToPush = new Set<SyncTable>(dirtyTables);
    dirtyTables.clear();
    if (tablesToPush.size === 0 && getPendingDeletions().length === 0) {
      return;
    }
  }

  const shouldPush = (table: SyncTable) => tablesToPush === null || tablesToPush.has(table);
  const pushAll = tablesToPush === null;
  const pushedRows: object[] = [];
  const pick = <T extends object>(table: SyncTable, rows: T[]): T[] => {
    if (!shouldPush(table)) return [];
    const picked = unsyncedOnly(rows, pushAll);
    pushedRows.push(...picked);
    return picked;
  };
  let pushSucceeded = false;
  let needsAuthRetry = false;
  let scheduleRetryAfterFinally = false;
  const prevStatus = useSyncStore.getState().status;

  try {
    isPushing = true;
    useSyncStore.getState().setStatus('syncing');

    // Flush any pending deletions before upserting active items
    await flushPendingDeletions();

    const careerItems = useCareerStore.getState().items;
    const {
      wallets,
      transactions,
      subscriptions,
      budgetPlan,
      budgetHistory,
    } = useFinanceStore.getState();
    const tasks = useTaskStore.getState().tasks;
    const dropzoneItems = useDropzoneStore.getState().items;
    const { notes, contentIdeas } = useNotesStore.getState();
    const projects = useDevStore.getState().projects;
    const habits = useHabitStore.getState().habits;
    const debts = useFinanceStore.getState().debts || [];
    const savingsGoals = useFinanceStore.getState().savingsGoals || [];

    const coreUpserts = [];

    const careerItemsToPush = pick('career_pipelines', careerItems);
    if (careerItemsToPush.length > 0) {
      coreUpserts.push(
        (async () => {
          const rows = careerItemsToPush.map((item) => ({ ...item, user_id: 'ferrel' }));
          const firstTry = await supabase.from('career_pipelines').upsert(rows);
          if (firstTry.error && isMissingColumnError(firstTry.error, 'prep_data')) {
            console.warn(
              '[Sync] career_pipelines.prep_data missing in cloud; retrying without prep_data until migration runs.'
            );
            const fallbackRows = rows.map(({ prep_data: _ignored, ...rest }) => rest);
            return supabase.from('career_pipelines').upsert(fallbackRows);
          }
          return firstTry;
        })()
      );
    }

    const walletsToPush = pick('wallets', wallets);
    if (walletsToPush.length > 0) {
      coreUpserts.push(
        (async () => {
          const rows = walletsToPush.map((w) => ({ ...w, user_id: 'ferrel' }));
          const firstTry = await supabase.from('wallets').upsert(rows);
          if (
            firstTry.error &&
            (isMissingColumnError(firstTry.error, 'pocket_role') ||
              isMissingColumnError(firstTry.error, 'minimum_buffer') ||
              isMissingColumnError(firstTry.error, 'is_default_daily'))
          ) {
            console.warn(
              '[Sync] wallets 4-pocket columns missing in cloud; retrying without them until migration runs.'
            );
            const fallbackRows = rows.map(
              ({ pocket_role: _r, minimum_buffer: _b, is_default_daily: _d, ...rest }) => rest
            );
            return supabase.from('wallets').upsert(fallbackRows);
          }
          return firstTry;
        })()
      );
    }

    const transactionsToPush = pick('transactions', transactions);
    if (transactionsToPush.length > 0) {
      coreUpserts.push(
        supabase.from('transactions').upsert(
          transactionsToPush.map((tx) => ({ ...tx, user_id: 'ferrel' }))
        )
      );
    }

    const subscriptionsToPush = pick('subscriptions', subscriptions);
    if (subscriptionsToPush.length > 0) {
      coreUpserts.push(
        supabase.from('subscriptions').upsert(
          subscriptionsToPush.map((sub) => ({ ...sub, user_id: 'ferrel' }))
        )
      );
    }

    const tasksToPush = pick('tasks', tasks);
    if (tasksToPush.length > 0) {
      coreUpserts.push(
        supabase.from('tasks').upsert(
          tasksToPush.map((task) => ({ ...task, user_id: 'ferrel' }))
        )
      );
    }

    const dropzoneItemsToPush = pick('dropzone_items', dropzoneItems);
    if (dropzoneItemsToPush.length > 0) {
      coreUpserts.push(
        supabase.from('dropzone_items').upsert(
          dropzoneItemsToPush.map((item) => ({ ...item, user_id: 'ferrel' }))
        )
      );
    }

    const notesToPush = pick('notes', notes);
    if (notesToPush.length > 0) {
      coreUpserts.push(
        supabase.from('notes').upsert(
          notesToPush.map((note) => ({ ...note, user_id: 'ferrel' }))
        )
      );
    }

    const contentIdeasToPush = pick('content_ideas', contentIdeas);
    if (contentIdeasToPush.length > 0) {
      coreUpserts.push(
        supabase.from('content_ideas').upsert(
          contentIdeasToPush.map((idea) => ({ ...idea, user_id: 'ferrel' }))
        )
      );
    }

    const projectsToPush = pick('projects', projects);
    if (projectsToPush.length > 0) {
      coreUpserts.push(
        supabase.from('projects').upsert(projectsToPush.map(toProjectPayload))
      );
    }

    const projectEnvRows: ProjectEnvRow[] = shouldPush('project_envs')
      ? projects
          .filter((p) => Boolean(p.encryptedEnv?.encryptedPayload && p.encryptedEnv?.iv && p.encryptedEnv?.salt))
          .map((p) => projectEnvToRow(p.id, p.encryptedEnv!, 'ferrel', p.updated_at || new Date().toISOString()))
      : [];

    if (projectEnvRows.length > 0) {
      coreUpserts.push(supabase.from('project_envs').upsert(projectEnvRows));
    }

    const budgetRows: BudgetPlanRow[] = [];
    if (shouldPush('budget_plans')) {
      if (budgetPlan) {
        budgetRows.push(budgetPlanToRow(budgetPlan, 'ferrel', true));
      }
      const seenHistoryIds = new Set(budgetPlan ? [budgetPlan.id] : []);
      for (const oldPlan of budgetHistory || []) {
        if (!oldPlan?.id || seenHistoryIds.has(oldPlan.id)) continue;
        seenHistoryIds.add(oldPlan.id);
        budgetRows.push(budgetPlanToRow(oldPlan, 'ferrel', false));
      }
    }

    const budgetPromise =
      budgetRows.length > 0
        ? (async () => {
            const firstTry = await supabase.from('budget_plans').upsert(budgetRows);
            if (firstTry.error && isMissingColumnError(firstTry.error, 'pocket_config')) {
              console.warn(
                '[Sync] budget_plans.pocket_config missing in cloud; retrying without pocket_config until migration runs.'
              );
              const fallbackRows = budgetRows.map(({ pocket_config: _pc, ...rest }) => rest);
              return supabase.from('budget_plans').upsert(fallbackRows);
            }
            return firstTry;
          })()
        : null;

    // Habits and debts can fail on their own (missing table), so they are marked separately.
    const habitsToPush = shouldPush('habits') ? unsyncedOnly(habits, pushAll) : [];
    const habitPromise =
      habitsToPush.length > 0
        ? supabase.from('habits').upsert(habitsToPush.map((h) => ({ ...h, user_id: 'ferrel' })))
        : null;

    const debtsToPush = shouldPush('debt_trackers') ? unsyncedOnly(debts, pushAll) : [];
    const debtPromise =
      debtsToPush.length > 0
        ? supabase.from('debt_trackers').upsert(debtsToPush.map((d) => ({ ...d, user_id: 'ferrel' })))
        : null;

    const goalsToPush = shouldPush('savings_goals') ? unsyncedOnly(savingsGoals, pushAll) : [];
    const goalPromise =
      goalsToPush.length > 0
        ? (async () => {
            const rows = goalsToPush.map((g) => ({ ...g, user_id: 'ferrel' }));
            const firstTry = await supabase.from('savings_goals').upsert(rows);
            if (
              firstTry.error &&
              (isMissingColumnError(firstTry.error, 'goal_kind') ||
                isMissingColumnError(firstTry.error, 'monthly_locked_amount') ||
                isMissingColumnError(firstTry.error, 'is_allocation_locked'))
            ) {
              console.warn(
                '[Sync] savings_goals 4-pocket columns missing in cloud; retrying without them until migration runs.'
              );
              const fallbackRows = rows.map(
                ({
                  goal_kind: _gk,
                  monthly_locked_amount: _ml,
                  is_allocation_locked: _il,
                  ...rest
                }) => rest
              );
              return supabase.from('savings_goals').upsert(fallbackRows);
            }
            return firstTry;
          })()
        : null;

    if (coreUpserts.length > 0 || budgetPromise || habitPromise || debtPromise || goalPromise) {
      const [coreResults, budgetResult, habitResult, debtResult, goalResult] = await Promise.race([
        Promise.all([
          coreUpserts.length > 0 ? Promise.all(coreUpserts) : Promise.resolve([]),
          budgetPromise ?? Promise.resolve(null),
          habitPromise ?? Promise.resolve(null),
          debtPromise ?? Promise.resolve(null),
          goalPromise ?? Promise.resolve(null),
        ]),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Push timeout')), SYNC_TIMEOUT_MS)
        ),
      ]);

      const anyCoreError = coreResults.find((r) => r && r.error);
      if (anyCoreError) {
        const coreErr = anyCoreError.error;
        console.warn('Supabase push error:', coreErr);
        if (tablesToPush !== null) {
          for (const t of tablesToPush) dirtyTables.add(t);
        }
        if (isAuthSessionError(coreErr) && !internalOptions._retriedAuth) {
          needsAuthRetry = true;
          return;
        }
        const errMsg = coreErr?.message || 'Cloud push failed';
        useSyncStore.getState().setErrorMessage(errMsg);
        if (typeof window !== 'undefined' && isBrowserOnline() && pushRetryAttempt < MAX_AUTO_RETRIES) {
          scheduleRetryAfterFinally = true;
          useSyncStore.getState().setStatus(prevStatus === 'synced' ? 'synced' : 'offline');
        } else {
          useSyncStore.getState().setStatus('offline');
        }
        return;
      }

      markSynced(pushedRows);

      if (habitResult && habitResult.error && !isMissingTableError(habitResult.error)) {
        console.warn('Supabase habits push error:', habitResult.error.message);
      } else if (habitResult && !habitResult.error) {
        markSynced(habitsToPush);
      }

      if (debtResult && debtResult.error && !isMissingTableError(debtResult.error)) {
        console.warn('Supabase debt_trackers push error:', debtResult.error.message);
      } else if (debtResult && !debtResult.error) {
        markSynced(debtsToPush);
      }

      if (goalResult && goalResult.error && !isMissingTableError(goalResult.error)) {
        console.warn('Supabase savings_goals push error:', goalResult.error.message);
      } else if (goalResult && !goalResult.error) {
        markSynced(goalsToPush);
      }

      if (budgetResult && budgetResult.error) {
        if (isMissingTableError(budgetResult.error)) {
          useSyncStore.getState().setBudgetCloudStatus('migration_needed');
        } else {
          console.warn('Supabase budget_plans push error:', budgetResult.error.message);
        }
      } else if (budgetRows.length > 0) {
        useSyncStore.getState().setBudgetCloudStatus('synced');
        if (budgetPlan && !budgetPlan.syncedToCloud) {
          const prevApplying = isApplyingRemote;
          isApplyingRemote = true;
          try {
            useFinanceStore.setState((state) =>
              state.budgetPlan && state.budgetPlan.id === budgetPlan.id
                ? { budgetPlan: { ...state.budgetPlan, syncedToCloud: true } }
                : state
            );
          } finally {
            isApplyingRemote = prevApplying;
          }
        }
      }
    }

    pushSucceeded = true;
    clearPushRetry();
    lastPushFinishedAt = Date.now();
    useSyncStore.getState().setStatus('synced');
    useSyncStore.getState().setErrorMessage(null);
    useSyncStore.getState().setLastSyncedAt(
      new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    );
  } catch (err: any) {
    console.warn('Failed to push to cloud:', err);
    if (tablesToPush !== null) {
      for (const t of tablesToPush) dirtyTables.add(t);
    }
    if (isAuthSessionError(err) && !internalOptions._retriedAuth) {
      needsAuthRetry = true;
    } else {
      const errMsg = err?.message || 'Push connection timeout';
      useSyncStore.getState().setErrorMessage(errMsg);
      if (typeof window !== 'undefined' && isBrowserOnline() && pushRetryAttempt < MAX_AUTO_RETRIES) {
        scheduleRetryAfterFinally = true;
        useSyncStore.getState().setStatus(prevStatus === 'synced' ? 'synced' : 'offline');
      } else {
        useSyncStore.getState().setStatus('offline');
      }
    }
  } finally {
    isPushing = false;
    if (pendingForcePush) {
      pendingForcePush = false;
      void pushAllToCloud(true);
    } else if (needsAuthRetry) {
      void ensureSupabaseSession(null, { forceRefresh: true }).then(() =>
        pushAllToCloud(force, { _retriedAuth: true })
      );
    } else if (scheduleRetryAfterFinally) {
      const delay = getRetryDelayMs(pushRetryAttempt);
      pushRetryAttempt += 1;
      pushRetryTimer = setTimeout(() => {
        pushRetryTimer = null;
        void pushAllToCloud(force);
      }, delay);
    } else if (pushSucceeded && dirtyTables.size > 0 && !isSyncingDown) {
      debouncePushToCloud();
    }
  }
}

function markDirtyAndPush(tables: SyncTable[]) {
  if (isApplyingRemote || tables.length === 0) return;
  for (const table of tables) {
    dirtyTables.add(table);
  }
  debouncePushToCloud();
}

function debouncePushToCloud() {
  if (isSyncingDown) return;
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(() => {
    pushAllToCloud();
  }, 1200);
}

export function initSupabaseSync(): void {
  if (isInitialized || typeof window === 'undefined') return;
  isInitialized = true;

  // RLS only serves the signed-in owner, so wait for a Supabase session before syncing.
  // No client (missing env) → start anyway so the status shows offline.
  const client = createBrowserClient();
  if (!client) {
    startSync();
    return;
  }
  let triedInitialSessionRecovery = false;
  client.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      if (!hasStarted) {
        if (!triedInitialSessionRecovery) {
          triedInitialSessionRecovery = true;
          useSyncStore.getState().setStatus('syncing');
          // Deferred: supabase-js deadlocks if its own calls are awaited inside this callback.
          setTimeout(() => {
            void ensureSupabaseSession().then((res) => {
              if (!res.ok && !hasStarted) {
                useSyncStore.getState().setErrorMessage(formatOwnerAuthReason(res.reason));
                useSyncStore.getState().setStatus('offline');
              }
            });
          }, 0);
        } else {
          useSyncStore.getState().setStatus('offline');
        }
      }
      return;
    }
    // Deferred: supabase-js deadlocks if its own calls are awaited inside this callback.
    setTimeout(startSync, 0);
  });

  // If browser booted offline or missed initial sign-in, retry acquiring owner session when online.
  window.addEventListener('online', () => {
    if (!hasStarted) {
      void ensureSupabaseSession();
    }
  });
}

let hasStarted = false;
function startSync(): void {
  if (hasStarted) return;
  hasStarted = true;

  // Initial pull from cloud on startup
  pullFromCloud();
  lastVisibilityPullAt = Date.now();

  // Pull fresh cloud updates (e.g., Telegram mobile captures) when PWA/tab returns to foreground
  if (typeof window !== 'undefined') {
    const handleFocusOrVisible = () => {
      const isVisible =
        typeof document === 'undefined' || document.visibilityState === 'visible';
      const currentStatus = useSyncStore.getState().status;
      const now = Date.now();
      if (
        !shouldTriggerForegroundPull({
          isVisible,
          isOnline: isBrowserOnline(),
          hasPendingPush: Boolean(syncTimeout),
          isSyncingDown,
          isPushing,
          currentStatus,
          lastVisibilityPullAt,
          now,
        })
      ) {
        return;
      }

      lastVisibilityPullAt = now;
      if (currentStatus === 'offline' || currentStatus === 'error') {
        clearPullRetry();
        clearPushRetry();
      }
      void pullFromCloud({ silent: true }).then((ok) => {
        if (ok && dirtyTables.size > 0) {
          void pushAllToCloud();
        }
      });
    };

    const handleNetworkOnline = () => {
      clearPullRetry();
      clearPushRetry();
      lastVisibilityPullAt = Date.now();
      void pullFromCloud({ silent: true }).then((ok) => {
        if (ok && dirtyTables.size > 0) {
          void pushAllToCloud();
        }
      });
    };

    const handleNetworkOffline = () => {
      clearPullRetry();
      clearPushRetry();
      useSyncStore.getState().setErrorMessage('Browser sedang offline — perubahan disimpan lokal');
      useSyncStore.getState().setStatus('offline');
    };

    window.addEventListener('focus', handleFocusOrVisible);
    window.addEventListener('online', handleNetworkOnline);
    window.addEventListener('offline', handleNetworkOffline);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleFocusOrVisible);
    }

    // Real-time postgres_changes subscription for instant cross-device & Telegram updates
    const supabase = createBrowserClient();
    if (supabase) {
      const triggerRealtimePull = () => {
        if (
          shouldSuppressRealtimePull({
            isSyncingDown,
            isPushing,
            hasPendingPush: Boolean(syncTimeout),
            lastPushFinishedAt,
            now: Date.now(),
          })
        ) {
          return;
        }
        if (realtimePullTimeout) clearTimeout(realtimePullTimeout);
        realtimePullTimeout = setTimeout(() => {
          realtimePullTimeout = null;
          if (
            shouldSuppressRealtimePull({
              isSyncingDown,
              isPushing,
              hasPendingPush: Boolean(syncTimeout),
              lastPushFinishedAt,
              now: Date.now(),
            })
          ) {
            return;
          }
          void pullFromCloud({ silent: true });
        }, 350);
      };

      const realtimeTables = [
        'dropzone_items',
        'tasks',
        'career_pipelines',
        'transactions',
        'habits',
        'debt_trackers',
        'savings_goals',
        'budget_plans',
      ];
      // Private so it keeps working once public Realtime access is disabled.
      let channel = supabase.channel('personal-os-db-sync', { config: { private: true } });
      for (const table of realtimeTables) {
        channel = channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table },
          triggerRealtimePull
        );
      }
      channel.subscribe();
    }
  }

  // Subscribe to changes in local stores to auto-push (ignoring UI-only state fields)
  useCareerStore.subscribe((state, prevState) => {
    if (!isApplyingRemote && state.items !== prevState.items) {
      markDirtyAndPush(['career_pipelines']);
    }
  });

  useFinanceStore.subscribe((state, prevState) => {
    if (!isApplyingRemote) {
      markDirtyAndPush(getChangedFinanceTables(state, prevState));
    }
  });

  useTaskStore.subscribe((state, prevState) => {
    if (!isApplyingRemote && state.tasks !== prevState.tasks) {
      markDirtyAndPush(['tasks']);
    }
  });

  useDropzoneStore.subscribe((state, prevState) => {
    if (!isApplyingRemote && state.items !== prevState.items) {
      markDirtyAndPush(['dropzone_items']);
    }
  });

  useNotesStore.subscribe((state, prevState) => {
    if (!isApplyingRemote) {
      markDirtyAndPush(getChangedNotesTables(state, prevState));
    }
  });

  useHabitStore.subscribe((state, prevState) => {
    if (!isApplyingRemote && state.habits !== prevState.habits) {
      markDirtyAndPush(['habits']);
    }
  });

  useDevStore.subscribe((state, prevState) => {
    if (isApplyingRemote || state.projects === prevState.projects) return;
    const serializeProjects = (list: DevProject[]) => list.map(toProjectPayload);
    const serializeEnvs = (list: DevProject[]) =>
      list.map((p) => ({ id: p.id, encryptedEnv: p.encryptedEnv ?? null }));
    const changed: SyncTable[] = [];
    if (
      JSON.stringify(serializeProjects(state.projects)) !==
      JSON.stringify(serializeProjects(prevState.projects))
    ) {
      changed.push('projects');
    }
    if (
      JSON.stringify(serializeEnvs(state.projects)) !==
      JSON.stringify(serializeEnvs(prevState.projects))
    ) {
      changed.push('project_envs');
    }
    markDirtyAndPush(changed);
  });
}
