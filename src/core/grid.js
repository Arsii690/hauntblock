// HauntBlock · core · arsii
// Reduces an image and a depth map to the block grid, and finds the brightest and rift blocks.

/**
 * Block grid size: the long side gets `longSide` blocks, the short side is scaled (at least 1). Both <= 255.
 * @param {number} width
 * @param {number} height
 * @param {number} [longSide]
 * @returns {{ gw: number, gh: number }}
 */
export function gridSize(width, height, longSide = 72) {
  const long = Math.max(1, Math.min(255, Math.round(longSide)));
  const scaled = (short, longDim) => Math.min(255, Math.max(1, Math.round((long * short) / longDim)));
  if (width >= height) return { gw: long, gh: scaled(height, width) };
  return { gw: scaled(width, height), gh: long };
}

/**
 * Source range [start, end) of block i out of n blocks over `size` pixels.
 * If the range is empty, it is the single nearest pixel.
 * @param {number} i
 * @param {number} n
 * @param {number} size
 * @returns {[number, number]}
 */
function blockRange(i, n, size) {
  const start = Math.floor((i * size) / n);
  const end = Math.floor(((i + 1) * size) / n);
  if (end > start) return [start, end];
  const p = Math.min(size - 1, Math.floor(((i + 0.5) * size) / n));
  return [p, p + 1];
}

/**
 * Mean colour of the source pixels inside each block.
 * @param {Uint8ClampedArray | Uint8Array} rgba width * height * 4
 * @param {number} width
 * @param {number} height
 * @param {number} gw
 * @param {number} gh
 * @returns {Uint8Array} gw * gh * 3, row-major
 */
export function imageToGrid(rgba, width, height, gw, gh) {
  const out = new Uint8Array(gw * gh * 3);
  for (let j = 0; j < gh; j++) {
    const [y0, y1] = blockRange(j, gh, height);
    for (let i = 0; i < gw; i++) {
      const [x0, x1] = blockRange(i, gw, width);
      let r = 0;
      let g = 0;
      let b = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const o = (y * width + x) * 4;
          r += rgba[o];
          g += rgba[o + 1];
          b += rgba[o + 2];
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      const k = (j * gw + i) * 3;
      out[k] = Math.round(r / n);
      out[k + 1] = Math.round(g / n);
      out[k + 2] = Math.round(b / n);
    }
  }
  return out;
}

/**
 * Mean depth per block, min-max normalised to 0..255 (255 = nearest). A constant input gives all 128.
 * @param {ArrayLike<number>} depth width * height, bigger = nearer
 * @param {number} width
 * @param {number} height
 * @param {number} gw
 * @param {number} gh
 * @returns {Uint8Array} gw * gh
 */
export function depthToGrid(depth, width, height, gw, gh) {
  const means = new Float64Array(gw * gh);
  let min = Infinity;
  let max = -Infinity;
  for (let j = 0; j < gh; j++) {
    const [y0, y1] = blockRange(j, gh, height);
    for (let i = 0; i < gw; i++) {
      const [x0, x1] = blockRange(i, gw, width);
      let sum = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) sum += depth[y * width + x];
      }
      const m = sum / ((y1 - y0) * (x1 - x0));
      means[j * gw + i] = m;
      if (m < min) min = m;
      if (m > max) max = m;
    }
  }
  const out = new Uint8Array(gw * gh);
  if (!(max > min)) {
    out.fill(128);
    return out;
  }
  const range = max - min;
  for (let k = 0; k < means.length; k++) {
    out[k] = Math.round(((means[k] - min) / range) * 255);
  }
  return out;
}

/**
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {number}
 */
export function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Block with the highest luminance. Ties go to the lowest row-major index.
 * @param {ArrayLike<number>} colors gw * gh * 3
 * @param {number} gw
 * @param {number} gh
 * @returns {{ x: number, y: number }}
 */
export function brightestCell(colors, gw, gh) {
  let best = 0;
  let bestL = -Infinity;
  for (let k = 0; k < gw * gh; k++) {
    const l = luminance(colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]);
    if (l > bestL) {
      bestL = l;
      best = k;
    }
  }
  return { x: best % gw, y: Math.floor(best / gw) };
}

/**
 * The block with the smallest 3x3 box-blurred depth (blur clamps at the edges), among blocks that are not
 * on the border. Ties go to the lowest index. Grids smaller than 3x3 return the centre block.
 * @param {ArrayLike<number>} depth gw * gh
 * @param {number} gw
 * @param {number} gh
 * @returns {{ x: number, y: number }}
 */
export function riftCell(depth, gw, gh) {
  if (gw < 3 || gh < 3) return { x: Math.floor(gw / 2), y: Math.floor(gh / 2) };
  let bestX = 1;
  let bestY = 1;
  let bestSum = Infinity;
  for (let y = 1; y <= gh - 2; y++) {
    for (let x = 1; x <= gw - 2; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(gh - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(gw - 1, Math.max(0, x + dx));
          sum += depth[yy * gw + xx];
        }
      }
      // The blur is sum / 9, so comparing sums gives the same order.
      if (sum < bestSum) {
        bestSum = sum;
        bestX = x;
        bestY = y;
      }
    }
  }
  return { x: bestX, y: bestY };
}
