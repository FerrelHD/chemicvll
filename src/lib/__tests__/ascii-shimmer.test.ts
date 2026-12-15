import assert from 'node:assert';
import { applyShimmerFrame, buildShimmerField } from '../ascii-shimmer';

console.log('Testing ASCII Shimmer Field...');

// 2x2 RGBA buffer:
// (0,0): transparent (alpha=0)
// (1,0): bright solid rim (alpha=255)
// (0,1): midtone stipple (alpha=140)
// (1,1): transparent (alpha=0)
const pixels = new Uint8ClampedArray([
  10, 20, 30, 0,
  255, 110, 40, 255,
  80, 180, 255, 140,
  0, 0, 0, 0,
]);

const field = buildShimmerField(pixels, 2, 2);
assert.strictEqual(field.count, 2, 'Only non-transparent pixels are included in ShimmerField');

const midSamples: number[] = [];
for (const t of [0, 0.7, 1.4, 2.1, 2.8, 3.5]) {
  applyShimmerFrame(pixels, field, t);

  // Transparent pixels remain untouched at alpha=0
  assert.strictEqual(pixels[3], 0, 'Transparent pixel (0,0) stays alpha=0');
  assert.strictEqual(pixels[15], 0, 'Transparent pixel (1,1) stays alpha=0');

  // RGB channels remain strictly unchanged
  assert.deepStrictEqual([pixels[4], pixels[5], pixels[6]], [255, 110, 40], 'Bright rim RGB stays intact');
  assert.deepStrictEqual([pixels[8], pixels[9], pixels[10]], [80, 180, 255], 'Midtone RGB stays intact');

  // Bright solid rim stays steady (>= 200)
  assert.ok(pixels[7] >= 200 && pixels[7] <= 255, `Bright rim alpha ${pixels[7]} stays >= 200`);

  // Midtone stays in [0, 255]
  assert.ok(pixels[11] > 0 && pixels[11] <= 140, `Midtone alpha ${pixels[11]} stays in (0, 140]`);
  midSamples.push(pixels[11]);
}

assert.ok(new Set(midSamples).size > 1, 'Midtone alpha varies smoothly over time');

console.log('All ASCII Shimmer Field tests passed!');
