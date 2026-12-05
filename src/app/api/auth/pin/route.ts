import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  isPinLockedOut,
  isRequestAuthenticated,
  recordPinAttempt,
  verifyAppPin,
} from '@/lib/session-auth';
import { signInAppOwner } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function clientKey(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || 'unknown';
}

// GET ?session=1 lets an already-unlocked browser fetch fresh Supabase tokens
// when its stored Supabase session is gone (cleared storage, expired refresh token).
export async function GET(req: NextRequest) {
  const authenticated = isRequestAuthenticated(req);
  const wantsSession = req.nextUrl.searchParams.get('session') === '1';
  const supabaseSession = authenticated && wantsSession ? await signInAppOwner() : null;
  return NextResponse.json({ authenticated, supabaseSession });
}

export async function POST(req: NextRequest) {
  const key = clientKey(req);
  if (isPinLockedOut(key)) {
    return NextResponse.json(
      { error: 'Too many attempts. Try again in a few minutes.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const pin = typeof body?.pin === 'string' ? body.pin : '';

    const ok = verifyAppPin(pin);
    recordPinAttempt(key, ok);
    if (!ok) {
      return NextResponse.json({ error: 'Incorrect PIN' }, { status: 401 });
    }

    const token = createSessionToken();
    const supabaseSession = await signInAppOwner();
    const res = NextResponse.json({ ok: true, supabaseSession });
    res.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
