'use client';

import React, { useEffect, useRef } from 'react';
import {
  VAMPIRE_SPIDER_RECIPE,
  applyColorAdjustments,
  cellLuminance,
  computeCoverDrawRect,
  evaluateDitherCell,
  mapCellInkColor,
} from '@/lib/ascii-dither';

interface AsciiBackgroundProps {
  src?: string;
}

interface GridCache {
  width: number;
  height: number;
  cols: number;
  rows: number;
  cellSize: number;
  rgb: Uint8ClampedArray;
  lum: Float32Array;
  activeIndices: Int32Array;
  frameData: ImageData;
}

export function AsciiBackground({ src = '/ascii-anime.png' }: AsciiBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const config = VAMPIRE_SPIDER_RECIPE;
    const offscreen = document.createElement('canvas');
    const offCtx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!offCtx) return;

    let disposed = false;
    let rafId: number | null = null;
    let resizeTimer: number | null = null;
    let imageLoaded = false;
    let grid: GridCache | null = null;
    let lastDrawMs = 0;
    const startMs = performance.now();

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let isDark = document.documentElement.classList.contains('dark');

    const img = new Image();
    img.decoding = 'async';

    const buildGrid = () => {
      if (!imageLoaded || disposed) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w <= 0 || h <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cellSize = config.cellSize;
      const cols = Math.ceil(w / cellSize);
      const rows = Math.ceil(h / cellSize);
      offscreen.width = cols;
      offscreen.height = rows;

      const { sx, sy, sw, sh } = computeCoverDrawRect(
        img.naturalWidth,
        img.naturalHeight,
        w,
        h,
        0.62,
        0.25
      );

      offCtx.imageSmoothingEnabled = true;
      offCtx.clearRect(0, 0, cols, rows);
      offCtx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);

      const pixels = offCtx.getImageData(0, 0, cols, rows).data;
      const total = cols * rows;
      const rgb = new Uint8ClampedArray(total * 3);
      const lum = new Float32Array(total);
      const nonBlack: number[] = [];

      for (let i = 0; i < total; i++) {
        const p = i * 4;
        const [r, g, b] = applyColorAdjustments(pixels[p], pixels[p + 1], pixels[p + 2], config);
        rgb[i * 3] = r;
        rgb[i * 3 + 1] = g;
        rgb[i * 3 + 2] = b;
        const l = cellLuminance(r, g, b, config.invert);
        lum[i] = l;
        if (l > 0.03) {
          nonBlack.push(i);
        }
      }

      const activeIndices = new Int32Array(nonBlack);
      const frameData = offCtx.createImageData(cols, rows);
      grid = { width: w, height: h, cols, rows, cellSize, rgb, lum, activeIndices, frameData };
    };

    const drawFrame = (timeSec: number) => {
      if (!grid || disposed) return;
      const { width, height, cols, rows, cellSize, rgb, lum, activeIndices, frameData } = grid;
      const data = frameData.data;
      data.fill(0);

      for (let k = 0; k < activeIndices.length; k++) {
        const idx = activeIndices[k];
        const col = idx % cols;
        const row = (idx / cols) | 0;
        const cell = evaluateDitherCell(col, row, lum[idx], timeSec, config);
        if (!cell.active) continue;

        const cIdx = idx * 3;
        const [ir, ig, ib] = mapCellInkColor(
          rgb[cIdx],
          rgb[cIdx + 1],
          rgb[cIdx + 2],
          isDark
        );

        const p = idx * 4;
        data[p] = ir;
        data[p + 1] = ig;
        data[p + 2] = ib;
        data[p + 3] = Math.round(cell.alpha * 255);
      }

      offCtx.putImageData(frameData, 0, 0);
      ctx.clearRect(0, 0, width, height);
      // Resizing canvas.width resets smoothing; keep nearest-neighbor crispness every draw
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(offscreen, 0, 0, cols * cellSize, rows * cellSize);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      if (disposed || document.hidden) {
        rafId = null;
        return;
      }
      if (now - lastDrawMs >= 45) {
        lastDrawMs = now;
        drawFrame((now - startMs) / 1000);
      }
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || !grid) return;
      if (!config.animated || prefersReducedMotion) {
        drawFrame(0);
        return;
      }
      if (!document.hidden && rafId === null) {
        lastDrawMs = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        buildGrid();
        drawFrame((performance.now() - startMs) / 1000);
      }, 150);
    };

    const handleTheme = (e: Event) => {
      const detailDark = (e as CustomEvent<{ dark?: boolean }>).detail?.dark;
      isDark =
        detailDark !== undefined
          ? detailDark
          : document.documentElement.classList.contains('dark');
      drawFrame((performance.now() - startMs) / 1000);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const observer = new MutationObserver(() => {
      const nextDark = document.documentElement.classList.contains('dark');
      if (nextDark !== isDark) {
        isDark = nextDark;
        drawFrame((performance.now() - startMs) / 1000);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    img.onload = () => {
      if (disposed) return;
      imageLoaded = true;
      buildGrid();
      drawFrame(0);
      startLoop();
    };
    img.onerror = () => {
      // Fail silently if source image is unavailable
    };
    img.src = src;

    window.addEventListener('resize', handleResize);
    window.addEventListener('theme-changed', handleTheme);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      stopLoop();
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('theme-changed', handleTheme);
      document.removeEventListener('visibilitychange', handleVisibility);
      observer.disconnect();
    };
  }, [src]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 w-full h-full pointer-events-none select-none opacity-[0.55] dark:opacity-[0.88]"
    />
  );
}
