import { createServerClient as createSupabaseServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export function createServerClient() {
  const cookieStore = cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  return createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component; safe to ignore
        }
      },
    },
  });
}

/**
 * Cookie-less service-role Supabase client for server-side API routes and scheduled jobs.
 * RLS locks the anon key out of every table, so there is no anon fallback here.
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export interface OwnerSessionTokens {
  access_token: string;
  refresh_token: string;
}

export type OwnerSignInReason =
  | 'missing_supabase_env'
  | 'missing_owner_env'
  | 'email_not_confirmed'
  | 'invalid_credentials'
  | 'signin_failed';

export interface OwnerSignInResult {
  session: OwnerSessionTokens | null;
  reason?: OwnerSignInReason;
}

/**
 * Signs in the single app owner account (server-held credentials) so the browser can talk
 * to Supabase as `authenticated` instead of `anon`, returning a safe failure code when unavailable.
 */
export async function signInAppOwnerDetailed(): Promise<OwnerSignInResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return { session: null, reason: 'missing_supabase_env' };
  }

  const email = process.env.SUPABASE_OWNER_EMAIL?.trim();
  const password = process.env.SUPABASE_OWNER_PASSWORD;
  if (!email || !password) {
    return { session: null, reason: 'missing_owner_env' };
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    console.error('[auth] Supabase owner sign-in failed:', error?.message);
    const msg = (error?.message || '').toLowerCase();
    const reason: OwnerSignInReason = msg.includes('email not confirmed')
      ? 'email_not_confirmed'
      : msg.includes('invalid login credentials') || msg.includes('invalid_credentials')
      ? 'invalid_credentials'
      : 'signin_failed';
    return { session: null, reason };
  }
  return {
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    },
  };
}

/**
 * Signs in the single app owner account (server-held credentials) so the browser can talk
 * to Supabase as `authenticated` instead of `anon`. Returns null when not configured.
 */
export async function signInAppOwner(): Promise<OwnerSessionTokens | null> {
  const result = await signInAppOwnerDetailed();
  return result.session;
}
