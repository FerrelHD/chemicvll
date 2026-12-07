import { createBrowserClient as createSupabaseBrowserClient } from '@supabase/ssr';

export function createBrowserClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    // Return null or placeholder to signal demo/mock mode
    return null;
  }

  return createSupabaseBrowserClient(supabaseUrl, supabaseAnonKey);
}


export interface SupabaseSessionTokens {
  access_token: string;
  refresh_token: string;
}

export interface EnsureSessionResult {
  ok: boolean;
  reason?: string;
}

export function formatOwnerAuthReason(reason?: string | null): string {
  switch (reason) {
    case 'missing_supabase_env':
      return 'NEXT_PUBLIC_SUPABASE_* belum dikonfigurasi di server';
    case 'missing_owner_env':
      return 'SUPABASE_OWNER_EMAIL / PASSWORD belum terbaca di server (cek Vercel Env & Redeploy)';
    case 'email_not_confirmed':
      return 'Akun owner Supabase belum Confirmed (cek Authentication → Users)';
    case 'invalid_credentials':
      return 'SUPABASE_OWNER_EMAIL / PASSWORD tidak cocok dengan akun di Supabase Auth';
    default:
      return 'Gagal sign-in akun owner Supabase (cek log server Vercel)';
  }
}

/**
 * Gives the browser client the owner's Supabase session. Uses the tokens the PIN route just
 * returned, or asks the route for new ones when the browser has no stored session.
 */
export async function ensureSupabaseSession(
  tokens?: SupabaseSessionTokens | null,
  options?: { forceRefresh?: boolean }
): Promise<EnsureSessionResult> {
  const supabase = createBrowserClient();
  if (!supabase) return { ok: false, reason: 'missing_supabase_env' };
  try {
    let reason: string | undefined;
    if (!tokens) {
      if (options?.forceRefresh) {
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data.session) return { ok: true };
      } else {
        const { data } = await supabase.auth.getSession();
        if (data.session) return { ok: true };
      }
      const res = await fetch('/api/auth/pin?session=1', { cache: 'no-store' });
      const payload = res.ok ? await res.json().catch(() => null) : null;
      tokens = payload?.supabaseSession ?? null;
      reason = payload?.supabaseAuthReason ?? undefined;
    }
    if (!tokens) {
      return { ok: false, reason: reason || 'signin_failed' };
    }
    const { error } = await supabase.auth.setSession(tokens);
    return { ok: !error, reason: error ? 'signin_failed' : undefined };
  } catch {
    // Offline: the stored session (if any) is used once the network returns.
    return { ok: false, reason: 'signin_failed' };
  }
}

export async function signOutSupabase(): Promise<void> {
  await createBrowserClient()?.auth.signOut({ scope: 'local' }).catch(() => {});
}
