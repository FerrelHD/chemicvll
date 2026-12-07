import type { CareerPrepChecklistItem, CareerPrepData } from '@/types/database';

export const DEFAULT_PREP_CHECKLIST_LABELS: readonly string[] = [
  'Pelajari produk, bisnis & culture perusahaan',
  'Review Job Description & cocokkan proyek portofolio',
  'Siapkan cerita STAR (tantangan teknis & impact)',
  'Cek ulang link CV, GitHub & live demo',
];

export function createDefaultPrepChecklist(): CareerPrepChecklistItem[] {
  return DEFAULT_PREP_CHECKLIST_LABELS.map((label, idx) => ({
    id: `prep-default-${idx + 1}`,
    label,
    done: false,
  }));
}

export function normalizePrepData(raw?: CareerPrepData | null): CareerPrepData {
  const company_research =
    typeof raw?.company_research === 'string' ? raw.company_research : '';

  const questions_to_ask = Array.isArray(raw?.questions_to_ask)
    ? raw.questions_to_ask
        .map((q) => (typeof q === 'string' ? q.trim() : ''))
        .filter(Boolean)
    : [];

  const checklist = Array.isArray(raw?.checklist)
    ? raw.checklist
        .filter((item) => item && typeof item.label === 'string' && item.label.trim().length > 0)
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `prep-${idx + 1}`,
          label: item.label.trim(),
          done: Boolean(item.done),
        }))
    : [];

  return {
    company_research,
    questions_to_ask,
    checklist,
  };
}

export function isPrepDataEmpty(raw?: CareerPrepData | null): boolean {
  const norm = normalizePrepData(raw);
  return (
    norm.company_research.trim().length === 0 &&
    norm.questions_to_ask.length === 0 &&
    norm.checklist.length === 0
  );
}

export function getPrepProgress(raw?: CareerPrepData | null): {
  completed: number;
  total: number;
  hasContent: boolean;
} {
  const norm = normalizePrepData(raw);
  const total = norm.checklist.length;
  const completed = norm.checklist.filter((c) => c.done).length;
  const hasContent = !isPrepDataEmpty(norm);
  return { completed, total, hasContent };
}

/**
 * Detects Postgres 42703 or PostgREST PGRST204 errors caused by a column not yet
 * added to a remote table so cloud sync can degrade gracefully until migrated.
 */
export function isMissingColumnError(
  error: { code?: string; message?: string } | null | undefined,
  column: string
): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  const col = column.toLowerCase();
  if (!msg.includes(col)) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    msg.includes('does not exist') ||
    msg.includes('could not find')
  );
}
