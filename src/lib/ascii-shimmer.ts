export const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export interface ShimmerField {
  count: number;
  alphaOffsets: Int32Array;
  baseLum: Float32Array;
  peakAlpha: Uint8Array;
  phase: Float32Array;
  threshold: Float32Array;
  amp: Float32Array;
}

function hashPixel(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Precomputes Bayer 4x4 crawling shimmer candidates from the 253x253 RGBA buffer.
 * Admits interior checkerboard holes (>=2 active cardinal neighbors) while keeping
 * outer void edges strictly transparent.
 */
export function buildShimmerField(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): ShimmerField {
  const src = new Uint8ClampedArray(pixels);
  const offsets: number[] = [];
  const baseLums: number[] = [];
  const peakAlphas: number[] = [];
  const phases: number[] = [];
  const thresholds: number[] = [];
  const amps: number[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const oa = src[p + 3];

      let card = 0;
      let wsum = 0;
      let rsum = 0;
      let gsum = 0;
      let bsum = 0;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const np = (ny * width + nx) * 4;
          const na = src[np + 3];
          if (na === 0) continue;

          const manhattan = (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy);
          let w = 0.5;
          if (manhattan === 0) {
            w = 2.0;
          } else if (manhattan === 1) {
            w = 1.0;
            card++;
          }

          const wa = w * na;
          wsum += wa;
          rsum += wa * src[np];
          gsum += wa * src[np + 1];
          bsum += wa * src[np + 2];
        }
      }

      if (oa === 0 && card < 2) continue;
      if (wsum <= 0) continue;

      const localLum = Math.min(1, wsum / (8 * 255));
      let baseLum: number;
      let peakAlpha: number;
      let amp: number;

      if (oa === 0) {
        // Reconstruct local RGB once into the interior hole so frame updates only touch alpha
        pixels[p] = Math.round(rsum / wsum);
        pixels[p + 1] = Math.round(gsum / wsum);
        pixels[p + 2] = Math.round(bsum / wsum);
        baseLum = Math.min(0.92, localLum * 1.25);
        peakAlpha = Math.min(255, Math.round(Math.max(130, localLum * 360)));
        amp = 0.22;
      } else {
        if (oa >= 220) {
          baseLum = 1.02;
          amp = 0.1;
        } else if (oa >= 200) {
          baseLum = Math.max(0.92, oa / 255);
          amp = 0.14;
        } else {
          baseLum = Math.max((oa / 255) * 0.85, localLum * 1.15);
          amp = 0.24;
        }
        peakAlpha = oa;
      }

      offsets.push(p + 3);
      baseLums.push(baseLum);
      peakAlphas.push(peakAlpha);
      phases.push(hashPixel(x, y) * Math.PI * 2 + x * 0.14 + y * 0.09);
      thresholds.push((BAYER_4X4[y & 3][x & 3] + 0.5) / 16);
      amps.push(amp);
    }
  }

  return {
    count: offsets.length,
    alphaOffsets: Int32Array.from(offsets),
    baseLum: Float32Array.from(baseLums),
    peakAlpha: Uint8Array.from(peakAlphas),
    phase: Float32Array.from(phases),
    threshold: Float32Array.from(thresholds),
    amp: Float32Array.from(amps),
  };
}

/**
 * Evaluates each candidate cell against its Bayer 4x4 threshold for discrete ON/OFF crawling shimmer.
 */
export function applyShimmerFrame(
  pixels: Uint8ClampedArray,
  field: ShimmerField,
  timeSec: number
): void {
  const t = timeSec * 2.2;
  const { count, alphaOffsets, baseLum, peakAlpha, phase, threshold, amp } = field;
  for (let k = 0; k < count; k++) {
    const wave = Math.sin(t + phase[k]);
    if (baseLum[k] + wave * amp[k] > threshold[k]) {
      const a = (peakAlpha[k] * (0.76 + wave * 0.24)) | 0;
      pixels[alphaOffsets[k]] = a > 255 ? 255 : a;
    } else {
      pixels[alphaOffsets[k]] = 0;
    }
  }
}
