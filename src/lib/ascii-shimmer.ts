export interface ShimmerField {
  count: number;
  alphaOffsets: Int32Array;
  baseAlpha: Uint8Array;
  phase: Float32Array;
  depth: Float32Array;
}

function hashPixel(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Precomputes typed-array offsets and per-pixel shimmer phase/depth for non-transparent cells.
 */
export function buildShimmerField(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): ShimmerField {
  const total = width * height;
  let activeCount = 0;
  for (let i = 0; i < total; i++) {
    if (pixels[i * 4 + 3] > 0) activeCount++;
  }

  const alphaOffsets = new Int32Array(activeCount);
  const baseAlpha = new Uint8Array(activeCount);
  const phase = new Float32Array(activeCount);
  const depth = new Float32Array(activeCount);

  let k = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const offset = idx * 4 + 3;
      const alpha = pixels[offset];
      if (alpha === 0) continue;

      alphaOffsets[k] = offset;
      baseAlpha[k] = alpha;
      // Diagonal drift wave + slight organic per-pixel variance so stipples shimmer naturally
      phase[k] = y * 0.045 - x * 0.025 + hashPixel(x, y) * 1.4;
      depth[k] = alpha >= 210 ? 0.16 : 0.48;
      k++;
    }
  }

  return { count: activeCount, alphaOffsets, baseAlpha, phase, depth };
}

/**
 * Modulates active pixel alpha bytes in-place inside the pre-allocated ImageData buffer.
 */
export function applyShimmerFrame(
  pixels: Uint8ClampedArray,
  field: ShimmerField,
  timeSec: number
): void {
  const t = timeSec * 1.35;
  const { count, alphaOffsets, baseAlpha, phase, depth } = field;
  for (let k = 0; k < count; k++) {
    const wave = Math.sin(t + phase[k]);
    const mult = 1 - depth[k] * (0.5 - 0.5 * wave);
    pixels[alphaOffsets[k]] = (baseAlpha[k] * mult) | 0;
  }
}
