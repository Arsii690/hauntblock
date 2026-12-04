// HauntBlock · core · arsii
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  gridSize,
  imageToGrid,
  depthToGrid,
  luminance,
  brightestCell,
  riftCell,
} from '../src/core/grid.js';

const dim = fc.integer({ min: 1, max: 16 });
const gdim = fc.integer({ min: 1, max: 12 });

/** An image with random pixels plus a block grid size (the grid may be bigger than the image). */
const imageArb = fc
  .tuple(dim, dim, gdim, gdim)
  .chain(([w, h, gw, gh]) =>
    fc
      .uint8Array({ minLength: w * h * 4, maxLength: w * h * 4 })
      .map((rgba) => ({ w, h, gw, gh, rgba })),
  );

const depthArb = fc
  .tuple(dim, dim, gdim, gdim)
  .chain(([w, h, gw, gh]) =>
    fc
      .array(fc.integer({ min: -1000, max: 1000 }), { minLength: w * h, maxLength: w * h })
      .map((depth) => ({ w, h, gw, gh, depth })),
  );

const gridDepthArb = fc
  .tuple(gdim, gdim)
  .chain(([gw, gh]) =>
    fc.uint8Array({ minLength: gw * gh, maxLength: gw * gh }).map((depth) => ({ gw, gh, depth })),
  );

describe('gridSize', () => {
  it('gives the long side 72 blocks and keeps both sides in 1..255', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5000 }), fc.integer({ min: 1, max: 5000 }), (w, h) => {
        const { gw, gh } = gridSize(w, h);
        expect(Math.max(gw, gh)).toBe(72);
        expect(gw).toBeGreaterThanOrEqual(1);
        expect(gh).toBeGreaterThanOrEqual(1);
        expect(gw).toBeLessThanOrEqual(255);
        expect(gh).toBeLessThanOrEqual(255);
        if (w >= h) expect(gh).toBe(Math.max(1, Math.round((72 * h) / w)));
        else expect(gw).toBe(Math.max(1, Math.round((72 * w) / h)));
      }),
      { numRuns: 100 },
    );
  });

  it('matches known sizes', () => {
    expect(gridSize(1280, 720)).toEqual({ gw: 72, gh: 41 });
    expect(gridSize(720, 1280)).toEqual({ gw: 41, gh: 72 });
    expect(gridSize(1000, 1)).toEqual({ gw: 72, gh: 1 });
  });
});

describe('imageToGrid', () => {
  // Property 5
  it('has the right length and every channel stays within the source min and max', () => {
    fc.assert(
      fc.property(imageArb, ({ w, h, gw, gh, rgba }) => {
        const grid = imageToGrid(rgba, w, h, gw, gh);
        expect(grid).toHaveLength(gw * gh * 3);
        for (let c = 0; c < 3; c++) {
          let min = 255;
          let max = 0;
          for (let p = 0; p < w * h; p++) {
            min = Math.min(min, rgba[p * 4 + c]);
            max = Math.max(max, rgba[p * 4 + c]);
          }
          for (let k = 0; k < gw * gh; k++) {
            expect(grid[k * 3 + c]).toBeGreaterThanOrEqual(min);
            expect(grid[k * 3 + c]).toBeLessThanOrEqual(max);
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('gives a constant grid for a constant image', () => {
    fc.assert(
      fc.property(
        dim,
        dim,
        gdim,
        gdim,
        fc.tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 })),
        (w, h, gw, gh, [r, g, b]) => {
          const rgba = new Uint8Array(w * h * 4);
          for (let p = 0; p < w * h; p++) rgba.set([r, g, b, 255], p * 4);
          const grid = imageToGrid(rgba, w, h, gw, gh);
          for (let k = 0; k < gw * gh; k++) {
            expect([grid[k * 3], grid[k * 3 + 1], grid[k * 3 + 2]]).toEqual([r, g, b]);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('is the identity when the grid matches the image', () => {
    fc.assert(
      fc.property(
        fc.tuple(gdim, gdim).chain(([w, h]) =>
          fc.uint8Array({ minLength: w * h * 4, maxLength: w * h * 4 }).map((rgba) => ({ w, h, rgba })),
        ),
        ({ w, h, rgba }) => {
          const grid = imageToGrid(rgba, w, h, w, h);
          for (let p = 0; p < w * h; p++) {
            expect([grid[p * 3], grid[p * 3 + 1], grid[p * 3 + 2]]).toEqual([
              rgba[p * 4],
              rgba[p * 4 + 1],
              rgba[p * 4 + 2],
            ]);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('averages a 2x1 block exactly', () => {
    const rgba = new Uint8Array([10, 20, 30, 255, 21, 40, 61, 255]);
    expect(Array.from(imageToGrid(rgba, 2, 1, 1, 1))).toEqual([16, 30, 46]);
  });
});

describe('depthToGrid', () => {
  // Property 6
  it('has the right length and values in 0..255, and is all 128 or spans 0 to 255', () => {
    fc.assert(
      fc.property(depthArb, ({ w, h, gw, gh, depth }) => {
        const grid = depthToGrid(depth, w, h, gw, gh);
        expect(grid).toHaveLength(gw * gh);
        for (const v of grid) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(255);
        }
        const min = Math.min(...grid);
        const max = Math.max(...grid);
        if (min === 128 && max === 128) return;
        expect(min).toBe(0);
        expect(max).toBe(255);
      }),
      { numRuns: 100 },
    );
  });

  it('spans 0 to 255 for a non-constant source, and keeps source order, when the grid matches the image', () => {
    fc.assert(
      fc.property(
        fc.tuple(gdim, gdim).chain(([w, h]) =>
          fc
            .array(fc.integer({ min: -1000, max: 1000 }), { minLength: w * h, maxLength: w * h })
            .map((depth) => ({ w, h, depth })),
        ),
        ({ w, h, depth }) => {
          const grid = depthToGrid(depth, w, h, w, h);
          const constant = depth.every((v) => v === depth[0]);
          if (constant) {
            expect(Array.from(grid).every((v) => v === 128)).toBe(true);
            return;
          }
          expect(Math.min(...grid)).toBe(0);
          expect(Math.max(...grid)).toBe(255);
          for (let a = 0; a < depth.length; a++) {
            for (let b = 0; b < depth.length; b++) {
              if (depth[a] < depth[b]) expect(grid[a]).toBeLessThanOrEqual(grid[b]);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('gives 128 for a constant source', () => {
    fc.assert(
      fc.property(dim, dim, gdim, gdim, fc.integer({ min: -1000, max: 1000 }), (w, h, gw, gh, v) => {
        const grid = depthToGrid(new Array(w * h).fill(v), w, h, gw, gh);
        expect(Array.from(grid).every((x) => x === 128)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});

describe('luminance and brightestCell', () => {
  it('weights the channels', () => {
    expect(luminance(255, 255, 255)).toBeCloseTo(255, 9);
    expect(luminance(0, 0, 0)).toBe(0);
    expect(luminance(100, 0, 0)).toBeCloseTo(21.26, 9);
  });

  it('returns the first block with the highest luminance', () => {
    fc.assert(
      fc.property(
        fc.tuple(gdim, gdim).chain(([gw, gh]) =>
          fc.uint8Array({ minLength: gw * gh * 3, maxLength: gw * gh * 3 }).map((colors) => ({ gw, gh, colors })),
        ),
        ({ gw, gh, colors }) => {
          const { x, y } = brightestCell(colors, gw, gh);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThan(gw);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThan(gh);
          const lum = (k) => luminance(colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]);
          const k0 = y * gw + x;
          for (let k = 0; k < gw * gh; k++) {
            if (k < k0) expect(lum(k)).toBeLessThan(lum(k0));
            else expect(lum(k)).toBeLessThanOrEqual(lum(k0));
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('riftCell', () => {
  // Property 7
  it('is never on the border when the grid is at least 3x3', () => {
    fc.assert(
      fc.property(gridDepthArb, ({ gw, gh, depth }) => {
        const { x, y } = riftCell(depth, gw, gh);
        if (gw >= 3 && gh >= 3) {
          expect(x).toBeGreaterThanOrEqual(1);
          expect(x).toBeLessThanOrEqual(gw - 2);
          expect(y).toBeGreaterThanOrEqual(1);
          expect(y).toBeLessThanOrEqual(gh - 2);
        } else {
          expect({ x, y }).toEqual({ x: Math.floor(gw / 2), y: Math.floor(gh / 2) });
        }
      }),
      { numRuns: 100 },
    );
  });

  it('picks the inner block with the smallest blurred depth, first in row-major order', () => {
    fc.assert(
      fc.property(gridDepthArb, ({ gw, gh, depth }) => {
        if (gw < 3 || gh < 3) return;
        const blur = (x, y) => {
          let s = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const xx = Math.min(gw - 1, Math.max(0, x + dx));
              const yy = Math.min(gh - 1, Math.max(0, y + dy));
              s += depth[yy * gw + xx];
            }
          }
          return s / 9;
        };
        const { x, y } = riftCell(depth, gw, gh);
        const chosen = blur(x, y);
        for (let yy = 1; yy <= gh - 2; yy++) {
          for (let xx = 1; xx <= gw - 2; xx++) {
            const v = blur(xx, yy);
            if (yy * gw + xx < y * gw + x) expect(v).toBeGreaterThan(chosen);
            else expect(v).toBeGreaterThanOrEqual(chosen);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});
