import assert from 'node:assert';
import { applyShimmerFrame, buildShimmerField } from '../ascii-shimmer';

console.log('Testing ASCII Bayer 4x4 Crawling Shimmer...');

// 4x4 RGBA test grid:
// - (0,0): outer void (alpha=0, <2 active cardinal neighbors) -> excluded
// - (2,0): bright solid core rim (alpha=255) -> always active
// - (3,0): midtone stipple (alpha=140, Bayer threshold=10.5/16) -> toggles ON/OFF
// - (1,3): interior checkerboard hole (alpha=0, 3 orange cardinal neighbors, Bayer threshold=7.5/16) -> admitted & toggles ON/OFF
const pixels = new Uint8ClampedArray(4 * 4 * 4);
const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
  const p = (y * 4 + x) * 4;
  pixels[p] = r;
  pixels[p + 1] = g;
  pixels[p + 2] = b;
  pixels[p + 3] = a;
};

setPx(2, 0, 255, 255, 255, 255); // bright core rim
setPx(3, 0, 80, 180, 255, 140);  // midtone cyan stipple
setPx(1, 2, 255, 110, 40, 200);  // orange neighbor above (1,3)
setPx(0, 3, 255, 110, 40, 200);  // orange neighbor left of (1,3)
setPx(2, 3, 255, 110, 40, 200);  // orange neighbor right of (1,3)

const field = buildShimmerField(pixels, 4, 4);
assert.ok(field.count >= 5, 'Admits active cells plus interior checkerboard hole');

// Reconstructed RGB on interior hole (1,3) must match surrounding orange hue
const holeP = (3 * 4 + 1) * 4;
assert.ok(
  pixels[holeP] > pixels[holeP + 1] && pixels[holeP + 1] > pixels[holeP + 2],
  'Interior checkerboard hole receives reconstructed warm orange RGB'
);

const holeSamples: number[] = [];
const midSamples: number[] = [];
const rimSamples: number[] = [];

for (let step = 0; step < 24; step++) {
  const t = step * 0.25;
  applyShimmerFrame(pixels, field, t);

  // Outer void (0,0) remains strictly alpha=0
  assert.strictEqual(pixels[3], 0, 'Outer void pixel stays strictly transparent');

  // Bright core rim (2,0) preserves RGB and stays continuously active
  const rimP = (0 * 4 + 2) * 4;
  assert.deepStrictEqual([pixels[rimP], pixels[rimP + 1], pixels[rimP + 2]], [255, 255, 255]);
  assert.ok(pixels[rimP + 3] >= 130, `Bright rim alpha ${pixels[rimP + 3]} never turns off`);
  rimSamples.push(pixels[rimP + 3]);

  // Midtone (3,0) and hole (1,3)
  midSamples.push(pixels[(0 * 4 + 3) * 4 + 3]);
  holeSamples.push(pixels[holeP + 3]);
}

assert.ok(Math.max(...rimSamples) >= 220, 'Bright core rim reaches high luminance peak');
assert.ok(midSamples.includes(0) && midSamples.some((a) => a > 0), 'Midtone pixel toggles ON/OFF discretely');
assert.ok(holeSamples.includes(0) && holeSamples.some((a) => a > 0), 'Interior hole toggles ON/OFF discretely');

console.log('All ASCII Bayer 4x4 Crawling Shimmer tests passed!');
