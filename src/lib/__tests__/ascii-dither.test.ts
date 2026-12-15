import assert from 'node:assert';
import {
  VAMPIRE_SPIDER_RECIPE,
  applyColorAdjustments,
  cellLuminance,
  computeCoverDrawRect,
  evaluateDitherCell,
  hashCell,
  mapCellInkColor,
} from '../ascii-dither';

console.log('Testing ASCII Dither Pipeline (VAMPIRESPIDERASCII)...');

// 1. Color adjustments (brightness, contrast=158, saturation=100, grayscale=0)
const [br, bg, bb] = applyColorAdjustments(0, 0, 0, {
  brightness: 0,
  contrast: 158,
  saturation: 100,
  grayscale: 0,
});
assert.deepStrictEqual([br, bg, bb], [0, 0, 0], 'Black stays black after contrast boost');

const [wr, wg, wb] = applyColorAdjustments(255, 255, 255, {
  brightness: 0,
  contrast: 158,
  saturation: 100,
  grayscale: 0,
});
assert.deepStrictEqual([wr, wg, wb], [255, 255, 255], 'White clamps at 255');

const [gr, gg, gb] = applyColorAdjustments(200, 100, 50, {
  brightness: 0,
  contrast: 100,
  saturation: 100,
  grayscale: 100,
});
assert.ok(gr === gg && gg === gb, 'grayscale=100 collapses RGB channels equally');

// 2. Luminance calculation & invert flag
assert.strictEqual(cellLuminance(0, 0, 0, false), 0);
assert.strictEqual(cellLuminance(255, 255, 255, false), 1);
assert.strictEqual(cellLuminance(0, 0, 0, true), 1);

// 3. Deterministic hashCell in [0, 1)
const h1 = hashCell(12, 34);
const h2 = hashCell(12, 34);
const h3 = hashCell(13, 34);
assert.strictEqual(h1, h2, 'hashCell must be deterministic');
assert.notStrictEqual(h1, h3, 'hashCell should vary across neighboring cells');
assert.ok(h1 >= 0 && h1 < 1, 'hashCell must stay within [0, 1)');

// 4. Cover crop framing
const cropDesktop = computeCoverDrawRect(1920, 1080, 1280, 800, 0.62, 0.25);
assert.strictEqual(cropDesktop.sy, 0);
assert.strictEqual(cropDesktop.sh, 1080);
assert.ok(cropDesktop.sw < 1920 && cropDesktop.sx > 0, 'Wider source crops horizontally');

const cropMobile = computeCoverDrawRect(1920, 1080, 390, 844, 0.62, 0.25);
assert.strictEqual(cropMobile.sy, 0);
assert.ok(cropMobile.sw < 1920 && cropMobile.sx > 0, 'Tall mobile viewport crops horizontally with anchorX');

// 5. Dither cell evaluation
const blackCell = evaluateDitherCell(5, 5, 0.01, 1.0, VAMPIRE_SPIDER_RECIPE);
assert.strictEqual(blackCell.active, false, 'Pure black background stays inactive for bgMode=none');

const brightCell = evaluateDitherCell(0, 0, 0.95, 0, VAMPIRE_SPIDER_RECIPE);
assert.strictEqual(brightCell.active, true, 'Bright highlight activates dither cell');
assert.ok(brightCell.sizeRatio > 0 && brightCell.alpha > 0);

const zeroCoverage = evaluateDitherCell(0, 0, 0.95, 0, {
  ...VAMPIRE_SPIDER_RECIPE,
  coverage: 0,
});
assert.strictEqual(zeroCoverage.active, false, 'coverage=0 disables all cells');

// Shimmer animation varies alpha over time
const t0 = evaluateDitherCell(4, 7, 0.75, 0, VAMPIRE_SPIDER_RECIPE);
const t1 = evaluateDitherCell(4, 7, 0.75, 0.85, VAMPIRE_SPIDER_RECIPE);
assert.notStrictEqual(t0.alpha, t1.alpha, 'Shimmer animation modulates alpha over time');

// 6. Theme ink mapping
assert.deepStrictEqual(mapCellInkColor(240, 120, 40, true), [240, 120, 40], 'Dark mode keeps ink RGB');
const [lr, lg, lb] = mapCellInkColor(255, 255, 255, false);
assert.ok(lr < 50 && lg < 50 && lb < 50, 'Light mode converts bright highlights into dark manga ink');

console.log('All ASCII Dither Pipeline tests passed!');
