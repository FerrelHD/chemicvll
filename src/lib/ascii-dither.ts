export interface AsciiDitherConfig {
  renderMode: 'dither';
  bgMode: 'none';
  cellSize: number;
  coverage: number;
  invert: boolean;
  brightness: number;
  contrast: number;
  density: number;
  saturation: number;
  grayscale: number;
  animated: boolean;
  animStyle: 'shimmer';
  animSpeed: number;
  animIntensity: number;
}

// shortcut: implements only the active VAMPIRESPIDERASCII parameters (dither, bgMode=none, shimmer); other render modes and disabled pfx/lights/mask passes are omitted until enabled.
export const VAMPIRE_SPIDER_RECIPE: AsciiDitherConfig = {
  renderMode: 'dither',
  bgMode: 'none',
  cellSize: 9,
  coverage: 100,
  invert: false,
  brightness: 0,
  contrast: 158,
  density: 20,
  saturation: 100,
  grayscale: 0,
  animated: true,
  animStyle: 'shimmer',
  animSpeed: 100,
  animIntensity: 60,
};

export const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return Math.round(v);
}

export function applyColorAdjustments(
  r: number,
  g: number,
  b: number,
  opts: Pick<AsciiDitherConfig, 'brightness' | 'contrast' | 'saturation' | 'grayscale'>
): [number, number, number] {
  const bOffset = opts.brightness * 2.55;
  const cFactor = opts.contrast / 100;
  const sFactor = opts.saturation / 100;
  const gFactor = Math.max(0, Math.min(1, opts.grayscale / 100));

  let nr = (r + bOffset - 128) * cFactor + 128;
  let ng = (g + bOffset - 128) * cFactor + 128;
  let nb = (b + bOffset - 128) * cFactor + 128;

  const luma = 0.299 * nr + 0.587 * ng + 0.114 * nb;

  nr = luma + (nr - luma) * sFactor;
  ng = luma + (ng - luma) * sFactor;
  nb = luma + (nb - luma) * sFactor;

  if (gFactor > 0) {
    const grayLuma = 0.299 * nr + 0.587 * ng + 0.114 * nb;
    nr = nr + (grayLuma - nr) * gFactor;
    ng = ng + (grayLuma - ng) * gFactor;
    nb = nb + (grayLuma - nb) * gFactor;
  }

  return [clampByte(nr), clampByte(ng), clampByte(nb)];
}

export function cellLuminance(r: number, g: number, b: number, invert = false): number {
  const norm = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
  return invert ? 1 - norm : norm;
}

export function hashCell(col: number, row: number): number {
  let h = (Math.imul(col | 0, 374761393) + Math.imul(row | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function computeCoverDrawRect(
  imgW: number,
  imgH: number,
  targetW: number,
  targetH: number,
  anchorX = 0.62,
  anchorY = 0.25
): { sx: number; sy: number; sw: number; sh: number } {
  if (imgW <= 0 || imgH <= 0 || targetW <= 0 || targetH <= 0) {
    return { sx: 0, sy: 0, sw: Math.max(0, imgW), sh: Math.max(0, imgH) };
  }

  const imgAspect = imgW / imgH;
  const targetAspect = targetW / targetH;

  if (imgAspect > targetAspect) {
    // Source is wider than target: crop horizontally around anchorX
    const sw = imgH * targetAspect;
    const sx = Math.max(0, Math.min(imgW - sw, (imgW - sw) * anchorX));
    return { sx, sy: 0, sw, sh: imgH };
  }

  // Source is taller than target: crop vertically around anchorY
  const sh = imgW / targetAspect;
  const sy = Math.max(0, Math.min(imgH - sh, (imgH - sh) * anchorY));
  return { sx: 0, sy, sw: imgW, sh };
}

export function evaluateDitherCell(
  col: number,
  row: number,
  lum: number,
  timeSec: number,
  config: AsciiDitherConfig = VAMPIRE_SPIDER_RECIPE
): { active: boolean; alpha: number; sizeRatio: number } {
  if (lum <= 0.04) {
    return { active: false, alpha: 0, sizeRatio: 0 };
  }

  if (config.coverage < 100 && hashCell(col + 17, row + 31) * 100 >= config.coverage) {
    return { active: false, alpha: 0, sizeRatio: 0 };
  }

  const baseLum = lum * (0.35 + (config.density / 100) * 0.9);
  let modulatedLum = baseLum;
  let alpha = 0.85;

  if (config.animated && config.animStyle === 'shimmer') {
    const intensity = config.animIntensity / 100;
    const speed = (config.animSpeed / 100) * 2.4;
    const phase = hashCell(col, row) * Math.PI * 2 + col * 0.14 + row * 0.09;
    const wave = Math.sin(timeSec * speed + phase);
    modulatedLum = baseLum + wave * 0.12 * intensity;
    alpha = Math.min(1, Math.max(0.25, 0.72 + wave * 0.28 * intensity));
  }

  const threshold = (BAYER_4X4[row & 3][col & 3] + 0.5) / 16;
  const active = modulatedLum > threshold;
  const sizeRatio = active ? Math.min(0.88, Math.max(0.45, 0.5 + modulatedLum * 0.4)) : 0;

  return { active, alpha, sizeRatio };
}

export function mapCellInkColor(
  r: number,
  g: number,
  b: number,
  isDark: boolean
): [number, number, number] {
  if (isDark) {
    return [clampByte(r), clampByte(g), clampByte(b)];
  }
  return [
    clampByte(235 - r * 0.82),
    clampByte(235 - g * 0.82),
    clampByte(235 - b * 0.82),
  ];
}
