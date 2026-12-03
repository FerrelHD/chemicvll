import type { CareerPipeline, NoteItem, Task, Transaction } from '@/types/database';

export interface WorkspaceSearchResult {
  id: string;
  group: 'Task' | 'Career' | 'Note' | 'Finance';
  title: string;
  subtitle: string;
  moduleTab: 'tasks' | 'career' | 'notes' | 'finance';
}

interface WorkspaceSearchInput {
  tasks: Task[];
  careerItems: CareerPipeline[];
  notes: NoteItem[];
  transactions: Transaction[];
}

/**
 * Searches tasks, career applications, notes, and transactions for CommandBar quick-jump.
 */
export function searchWorkspaceItems(
  query: string,
  data: WorkspaceSearchInput,
  limit = 8
): WorkspaceSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q || q.startsWith('/')) return [];

  const results: WorkspaceSearchResult[] = [];
  const perGroupLimit = 3;

  let count = 0;
  for (const t of data.tasks) {
    if (count >= perGroupLimit) break;
    if (t.title.toLowerCase().includes(q)) {
      results.push({
        id: `task-${t.id}`,
        group: 'Task',
        title: t.title,
        subtitle: t.status === 'done' ? 'Completed' : `P${t.priority}${t.is_daily_focus ? ' · Daily Focus' : ''}`,
        moduleTab: 'tasks',
      });
      count++;
    }
  }

  count = 0;
  for (const c of data.careerItems) {
    if (count >= perGroupLimit) break;
    if (
      c.entity_name.toLowerCase().includes(q) ||
      c.role_or_program.toLowerCase().includes(q)
    ) {
      results.push({
        id: `career-${c.id}`,
        group: 'Career',
        title: `${c.entity_name} — ${c.role_or_program}`,
        subtitle: c.stage,
        moduleTab: 'career',
      });
      count++;
    }
  }

  count = 0;
  for (const n of data.notes) {
    if (count >= perGroupLimit) break;
    const haystack = `${n.title} ${n.content} ${(n.tags || []).join(' ')}`.toLowerCase();
    if (haystack.includes(q)) {
      results.push({
        id: `note-${n.id}`,
        group: 'Note',
        title: n.title || 'Untitled Note',
        subtitle: n.type,
        moduleTab: 'notes',
      });
      count++;
    }
  }

  count = 0;
  for (const tx of data.transactions) {
    if (count >= perGroupLimit) break;
    const haystack = `${tx.category} ${tx.note || ''}`.toLowerCase();
    if (haystack.includes(q)) {
      results.push({
        id: `tx-${tx.id}`,
        group: 'Finance',
        title: tx.note || tx.category,
        subtitle: `${tx.type} · Rp ${tx.amount.toLocaleString('id-ID')}`,
        moduleTab: 'finance',
      });
      count++;
    }
  }

  return results.slice(0, limit);
}
