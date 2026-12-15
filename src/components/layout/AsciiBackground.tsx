'use client';

import React, { useEffect, useRef } from 'react';
import { applyShimmerFrame, buildShimmerField, type ShimmerField } from '@/lib/ascii-shimmer';

interface AsciiBackgroundProps {
  src?: string;
}

const FRAME_INTERVAL_MS = 60; // ~16.6 FPS keeps CPU/GPU negligible on Intel Macs while animating Bayer shimmer smoothly

export function AsciiBackground({ src = '/ascii-spiderman-2099.webp' }: AsciiBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    let disposed = false;
    let rafId: number | null = null;
    let frameData: ImageData | null = null;
    let field: ShimmerField | null = null;
    let lastDrawMs = 0;
    const startMs = performance.now();

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      if (disposed || document.hidden || !frameData || !field) {
        rafId = null;
        return;
      }
      if (now - lastDrawMs >= FRAME_INTERVAL_MS) {
        lastDrawMs = now;
        applyShimmerFrame(frameData.data, field, (now - startMs) / 1000);
        ctx.putImageData(frameData, 0, 0);
      }
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || prefersReducedMotion || !frameData || !field) return;
      if (!document.hidden && rafId === null) {
        lastDrawMs = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (disposed) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (prefersReducedMotion) return;

      frameData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      field = buildShimmerField(frameData.data, canvas.width, canvas.height);
      startLoop();
    };
    img.src = src;

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [src]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden flex items-end justify-center md:justify-end"
    >
      <canvas
        ref={canvasRef}
        width={253}
        height={253}
        className="w-[min(100vw,100vh)] h-[min(100vw,100vh)] shrink-0 block [image-rendering:pixelated] opacity-[0.42] invert dark:opacity-[0.88] dark:invert-0"
      />
    </div>
  );
}
