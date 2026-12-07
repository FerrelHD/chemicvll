'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Delete, Lock, Moon, Sun, Unlock } from 'lucide-react';
import { ensureSupabaseSession, signOutSupabase } from '@/lib/supabase/client';

interface PinGateProps {
  children: React.ReactNode;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function PinGate({ children }: PinGateProps) {
  const [isUnlocked, setIsUnlocked] = useState<boolean | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const res = await fetch('/api/auth/pin', { cache: 'no-store' });
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          const authed = Boolean(data?.authenticated);
          if (authed) void ensureSupabaseSession();
          setIsUnlocked(authed);
          try {
            if (authed) {
              localStorage.setItem('personal_os_unlocked', 'true');
            } else {
              localStorage.removeItem('personal_os_unlocked');
            }
          } catch {
            // Ignore
          }
          return;
        }
      } catch {
        // Offline PWA fallback when server is unreachable
        try {
          if (active) {
            setIsUnlocked(localStorage.getItem('personal_os_unlocked') === 'true');
          }
          return;
        } catch {
          // Ignore
        }
      }
      if (active) setIsUnlocked(false);
    }

    void checkSession();

    const handleLock = () => {
      try {
        localStorage.removeItem('personal_os_unlocked');
      } catch {
        // Ignore
      }
      void fetch('/api/auth/pin', { method: 'DELETE' }).catch(() => {});
      void signOutSupabase();
      setIsUnlocked(false);
      setIsSuccess(false);
      setIsVerifying(false);
      setError(false);
      setPin('');
    };

    window.addEventListener('personal_os_lock', handleLock);
    return () => {
      active = false;
      window.removeEventListener('personal_os_lock', handleLock);
    };
  }, []);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    const handleTheme = (e: Event) => {
      const detailDark = (e as CustomEvent<{ dark?: boolean }>).detail?.dark;
      setIsDark(
        detailDark !== undefined
          ? detailDark
          : document.documentElement.classList.contains('dark')
      );
    };
    window.addEventListener('theme-changed', handleTheme);
    return () => window.removeEventListener('theme-changed', handleTheme);
  }, []);

  useEffect(() => {
    if (isUnlocked !== false) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, [isUnlocked]);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      localStorage.setItem('chemicvll_theme', nextDark ? 'dark' : 'light');
    } catch {
      // Ignore
    }
    window.dispatchEvent(new CustomEvent('theme-changed', { detail: { dark: nextDark } }));
  };

  const triggerSuccess = () => {
    setIsSuccess(true);
    setError(false);
    try {
      localStorage.setItem('personal_os_unlocked', 'true');
    } catch {
      // Ignore
    }
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
    setTimeout(() => {
      setIsUnlocked(true);
      if (typeof window !== 'undefined') window.scrollTo(0, 0);
    }, 550);
  };

  const triggerError = () => {
    setError(true);
    setIsShaking(true);
    setTimeout(() => {
      setIsShaking(false);
      setPin('');
    }, 450);
  };

  const verifyPinServer = useCallback(
    async (candidate: string) => {
      if (isSuccess || isVerifying) return;
      setIsVerifying(true);
      try {
        const res = await fetch('/api/auth/pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: candidate.trim() }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          await ensureSupabaseSession(data?.supabaseSession);
          triggerSuccess();
        } else {
          triggerError();
        }
      } catch {
        triggerError();
      } finally {
        setIsVerifying(false);
      }
    },
    [isSuccess, isVerifying]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (isSuccess || isVerifying || pin.length >= 4) return;
      const next = pin + digit;
      setPin(next);
      setError(false);
      if (next.length === 4) {
        void verifyPinServer(next);
      }
    },
    [isSuccess, isVerifying, pin, verifyPinServer]
  );

  const handleBackspace = useCallback(() => {
    if (isSuccess || isVerifying || pin.length === 0) return;
    setPin((prev) => prev.slice(0, -1));
    setError(false);
  }, [isSuccess, isVerifying, pin.length]);

  const handleClear = useCallback(() => {
    if (isSuccess || isVerifying) return;
    setPin('');
    setError(false);
  }, [isSuccess, isVerifying]);

  useEffect(() => {
    if (isUnlocked !== false) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isUnlocked, handleDigit, handleBackspace, handleClear]);

  // Prevent flash while checking session state
  if (isUnlocked === null) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center bg-surface">
        <div className="w-8 h-8 rounded-full border-2 border-primary-container border-t-transparent animate-spin" />
      </div>
    );
  }

  if (isUnlocked) {
    return <>{children}</>;
  }

  const timeLabel = now
    ? now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : '••:••';
  const dateLabel = now
    ? now.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    : 'Personal OS';

  return (
    <AnimatePresence mode="wait">
      <div
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-surface px-4 py-6 overflow-y-auto font-sans"
        style={{
          backgroundImage: 'radial-gradient(rgb(var(--outline)) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          className="w-full max-w-[320px] my-auto flex flex-col items-center gap-6"
        >
          {/* Top Brand & Theme Bar */}
          <div className="w-full flex items-center justify-between">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface-container-lowest border border-outline shadow-bento">
              <img
                src="/icon-192.png"
                alt="Personal OS"
                className="w-5 h-5 rounded-md object-contain"
              />
              <span className="text-[11px] font-bold tracking-tight text-on-surface">
                Personal OS
              </span>
              <span className="text-[10px] font-mono text-on-surface-variant">chemicv11</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="w-9 h-9 rounded-full bg-surface-container-lowest border border-outline flex items-center justify-center text-on-surface-variant hover:text-primary-container hover:bg-surface-container-high transition-colors shadow-bento focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            >
              {isDark ? <Sun className="w-4 h-4 text-primary-container" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {/* Live Clock & Lock Badge */}
          <div className="flex flex-col items-center text-center gap-1.5 pt-1">
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center mb-1 transition-colors duration-200 ${
                isSuccess
                  ? 'bg-success-container border-success/40 text-success'
                  : error
                  ? 'bg-danger-container border-danger/40 text-danger'
                  : 'bg-surface-container-lowest border-outline text-primary-container shadow-bento'
              }`}
            >
              {isSuccess ? (
                <Unlock className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </div>

            <time className="text-5xl font-bold tracking-tight tabular-nums text-on-surface leading-none">
              {timeLabel}
            </time>
            <p className="text-xs font-medium text-on-surface-variant">{dateLabel}</p>
          </div>

          {/* 4-Digit Precision Dots */}
          <div className="w-full flex flex-col items-center gap-2.5">
            <motion.div
              animate={isShaking ? { x: [-8, 8, -6, 6, -3, 3, 0] } : {}}
              transition={{ duration: 0.32 }}
              className="grid grid-cols-4 gap-3 w-full max-w-[232px]"
              aria-label="PIN entry indicator"
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = pin.length > idx;
                const active = !isSuccess && !isVerifying && pin.length === idx;
                return (
                  <div
                    key={idx}
                    className={`h-12 rounded-2xl border flex items-center justify-center transition-all duration-150 ${
                      isSuccess
                        ? 'border-success bg-success text-white'
                        : error
                        ? 'border-danger/60 bg-danger-container'
                        : active
                        ? 'border-primary-container bg-surface-container-lowest ring-2 ring-primary-container/20'
                        : filled
                        ? 'border-primary-container/60 bg-surface-container-lowest'
                        : 'border-outline bg-surface-container-low'
                    }`}
                  >
                    {isSuccess ? (
                      <Check className="w-4 h-4 text-white stroke-[2.5]" />
                    ) : (
                      <motion.span
                        initial={false}
                        animate={{
                          scale: filled ? 1 : 0.4,
                          opacity: filled ? 1 : 0,
                        }}
                        transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                        className={`w-3 h-3 rounded-full ${
                          error ? 'bg-danger' : 'bg-primary-container'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </motion.div>

            {/* Fixed-height Status Message */}
            <div className="min-h-[20px] flex items-center justify-center">
              {isSuccess ? (
                <span className="text-xs font-semibold text-success">
                  Access granted — opening workspace...
                </span>
              ) : isVerifying ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                  <span className="w-3 h-3 rounded-full border-2 border-primary-container border-t-transparent animate-spin" />
                  <span>Verifying PIN...</span>
                </span>
              ) : error ? (
                <span className="text-xs font-semibold text-danger">
                  Incorrect PIN. Try again.
                </span>
              ) : (
                <span className="text-xs text-on-surface-variant">
                  Enter 4-digit Master PIN
                </span>
              )}
            </div>
          </div>

          {/* Tactile 3x4 Keypad */}
          <div className="grid grid-cols-3 gap-2.5 w-full max-w-[264px]">
            {KEYPAD_DIGITS.map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={isSuccess || isVerifying}
                onClick={() => handleDigit(digit)}
                aria-label={`Digit ${digit}`}
                className="min-h-[56px] rounded-2xl bg-surface-container-lowest hover:bg-surface-container border border-outline shadow-bento text-lg font-semibold tabular-nums text-on-surface active:scale-95 active:bg-primary-container active:text-white active:border-primary-container disabled:opacity-40 transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              disabled={isSuccess || isVerifying || pin.length === 0}
              onClick={handleClear}
              aria-label="Clear PIN"
              className="min-h-[56px] rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline/70 text-xs font-semibold text-on-surface-variant hover:text-on-surface active:scale-95 disabled:opacity-40 transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            >
              Clear
            </button>

            <button
              type="button"
              disabled={isSuccess || isVerifying}
              onClick={() => handleDigit('0')}
              aria-label="Digit 0"
              className="min-h-[56px] rounded-2xl bg-surface-container-lowest hover:bg-surface-container border border-outline shadow-bento text-lg font-semibold tabular-nums text-on-surface active:scale-95 active:bg-primary-container active:text-white active:border-primary-container disabled:opacity-40 transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            >
              0
            </button>

            <button
              type="button"
              disabled={isSuccess || isVerifying || pin.length === 0}
              onClick={handleBackspace}
              aria-label="Delete last digit"
              className="min-h-[56px] rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline/70 flex items-center justify-center text-on-surface-variant hover:text-on-surface active:scale-95 disabled:opacity-40 transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
