import React from 'react';

interface AsciiBackgroundProps {
  src?: string;
}

// Pre-baked 253x253 RGBA WebP with zero RAF/canvas/blend/mask passes for MacBook Pro A1502 Intel Iris GPU
export function AsciiBackground({ src = '/ascii-spiderman-2099.webp' }: AsciiBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden flex items-end justify-center md:justify-end"
    >
      <img
        src={src}
        alt=""
        width={253}
        height={253}
        decoding="async"
        className="w-[min(100vw,100vh)] h-[min(100vw,100vh)] shrink-0 block [image-rendering:pixelated] opacity-[0.42] invert dark:opacity-[0.88] dark:invert-0"
      />
    </div>
  );
}
