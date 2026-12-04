// HauntBlock · core · arsii
// The 24 palette colours, Lab conversion and nearest-colour lookup. Pure: no DOM, no three.js.

/**
 * @typedef {{ id: string, name: string, hex: string }} PaletteColor
 */

/** @type {Array<[string, string]>} name and hex, in table order (row by row, left column first). */
const TABLE = [
  ['void black', '#0E0B16'],
  ['candle wax', '#EBD3A8'],
  ['crypt shadow', '#1C1528'],
  ['pumpkin orange', '#F28C28'],
  ['deep violet', '#2B2140'],
  ['lantern glow', '#FFB547'],
  ['dusk violet', '#3D3157'],
  ['flame core', '#FFF1C1'],
  ['fog violet', '#574A72'],
  ['grave moss dark', '#2F4F4A'],
  ['mist lilac', '#7A6E93'],
  ['grave moss', '#4F7A6A'],
  ['pale ash', '#A69FB8'],
  ['lichen', '#7FB39B'],
  ['bone white', '#E6DFD0'],
  ['ectoplasm mid', '#1FAF86'],
  ['rotten wood dark', '#3A2418'],
  ['ectoplasm bright', '#4DFFC3'],
  ['old wood', '#5C3A26'],
  ['crimson stain', '#8E2C48'],
  ['plank', '#8A5A3B'],
  ['rose glow', '#C24B6A'],
  ['light plank', '#B98A5E'],
  ['spirit blue', '#6EC6FF'],
];

/** @type {PaletteColor[]} */
export const PALETTE = TABLE.map(([name, hex]) => ({
  id: name.replace(/ /g, '_'),
  name,
  hex,
}));

/**
 * "#RRGGBB" (any case) to [r, g, b].
 * @param {string} hex
 * @returns {[number, number, number]}
 */
export function hexToRgb(hex) {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex);
  if (!m) throw new Error(`Bad hex colour: ${hex}`);
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

/**
 * [r, g, b] to "#RRGGBB" (upper case).
 * @param {ArrayLike<number>} rgb
 * @returns {string}
 */
export function rgbToHex(rgb) {
  let out = '#';
  for (let i = 0; i < 3; i++) {
    out += rgb[i].toString(16).padStart(2, '0').toUpperCase();
  }
  return out;
}

/** @param {number} c 0..255 sRGB channel */
function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

const WHITE_X = 0.95047;
const WHITE_Y = 1;
const WHITE_Z = 1.08883;

/** @param {number} t */
function labF(t) {
  return t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
}

/**
 * sRGB (D65) to CIE Lab.
 * @param {ArrayLike<number>} rgb 0..255 integers
 * @returns {[number, number, number]} [L, a, b], L in 0..100
 */
export function rgbToLab(rgb) {
  const r = srgbToLinear(rgb[0]);
  const g = srgbToLinear(rgb[1]);
  const b = srgbToLinear(rgb[2]);
  const x = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b;
  const fx = labF(x / WHITE_X);
  const fy = labF(y / WHITE_Y);
  const fz = labF(z / WHITE_Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Euclidean distance in Lab (CIE76).
 * @param {ArrayLike<number>} lab1
 * @param {ArrayLike<number>} lab2
 * @returns {number}
 */
export function deltaE(lab1, lab2) {
  const dl = lab1[0] - lab2[0];
  const da = lab1[1] - lab2[1];
  const db = lab1[2] - lab2[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

const PALETTE_LAB = PALETTE.map((p) => rgbToLab(hexToRgb(p.hex)));

/**
 * Index into PALETTE of the colour with the smallest deltaE. Ties go to the lowest index.
 * @param {ArrayLike<number>} rgb
 * @returns {number}
 */
export function nearestPaletteIndex(rgb) {
  const lab = rgbToLab(rgb);
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < PALETTE_LAB.length; i++) {
    const d = deltaE(lab, PALETTE_LAB[i]);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/**
 * Lookup table for the shader. The texel at x = r + b * size, y = g holds the palette colour nearest to
 * (round(r * 255 / (size - 1)), round(g * 255 / (size - 1)), round(b * 255 / (size - 1))).
 * @param {number} [size]
 * @returns {{ size: number, width: number, height: number, data: Uint8Array }}
 */
export function buildLut(size = 32) {
  const width = size * size;
  const height = size;
  const data = new Uint8Array(width * height * 4);
  const palRgb = PALETTE.map((p) => hexToRgb(p.hex));
  const scale = 255 / (size - 1);
  for (let g = 0; g < size; g++) {
    for (let b = 0; b < size; b++) {
      for (let r = 0; r < size; r++) {
        const idx = nearestPaletteIndex([
          Math.round(r * scale),
          Math.round(g * scale),
          Math.round(b * scale),
        ]);
        const o = (g * width + (r + b * size)) * 4;
        data[o] = palRgb[idx][0];
        data[o + 1] = palRgb[idx][1];
        data[o + 2] = palRgb[idx][2];
        data[o + 3] = 255;
      }
    }
  }
  return { size, width, height, data };
}
