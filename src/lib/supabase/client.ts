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

/**
 * Gives the browser client the owner's Supabase session. Uses the tokens the PIN route just
 * returned, or asks the route for new ones when the browser has no stored session.
 */
export async function ensureSupabaseSession(
  tokens?: SupabaseSessionTokens | null,
  options?: { forceRefresh?: boolean }
): Promise<void> {
  const supabase = createBrowserClient();
  if (!supabase) return;
  try {
    if (!tokens) {
      if (options?.forceRefresh) {
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data.session) return;
      } else {
        const { data } = await supabase.auth.getSession();
        if (data.session) return;
      }
      const res = await fetch('/api/auth/pin?session=1', { cache: 'no-store' });
      tokens = res.ok ? (await res.json())?.supabaseSession : null;
    }
    if (tokens) await supabase.auth.setSession(tokens);
  } catch {
    // Offline: the stored session (if any) is used once the network returns.
  }
}

export async function signOutSupabase(): Promise<void> {
  await createBrowserClient()?.auth.signOut({ scope: 'local' }).catch(() => {});
}
