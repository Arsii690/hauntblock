import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { PALETTE, nearestPaletteIndex, gradeColor } from '../../src/world/palette-grade';

describe('nearestPaletteIndex', () => {
  it('returns valid index for black', () => {
    const index = nearestPaletteIndex(0, 0, 0);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(PALETTE.length);
  });

  it('returns valid index for white', () => {
    const index = nearestPaletteIndex(1, 1, 1);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(PALETTE.length);
  });

  it('returns valid index for mid-gray', () => {
    const index = nearestPaletteIndex(0.5, 0.5, 0.5);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(PALETTE.length);
  });

  it('returns exact match for palette color', () => {
    for (let i = 0; i < PALETTE.length; i++) {
      const p = PALETTE[i];
      const index = nearestPaletteIndex(p.r, p.g, p.b);
      expect(index).toBe(i);
    }
  });
});

describe('gradeColor', () => {
  it('returns original color at strength 0', () => {
    const result = gradeColor(0.5, 0.6, 0.7, 0);
    expect(result.r).toBeCloseTo(0.5, 5);
    expect(result.g).toBeCloseTo(0.6, 5);
    expect(result.b).toBeCloseTo(0.7, 5);
  });

  it('returns palette color at strength 1', () => {
    const r = 0.5,
      g = 0.6,
      b = 0.7;
    const result = gradeColor(r, g, b, 1);
    const index = nearestPaletteIndex(r, g, b);
    const p = PALETTE[index];
    expect(result.r).toBeCloseTo(p.r, 5);
    expect(result.g).toBeCloseTo(p.g, 5);
    expect(result.b).toBeCloseTo(p.b, 5);
  });

  it('grades toward palette at 0.35', () => {
    const result = gradeColor(1, 1, 1, 0.35);
    expect(result.r).toBeGreaterThan(0);
    expect(result.g).toBeGreaterThan(0);
    expect(result.b).toBeGreaterThan(0);
  });
});

describe('PW4: nearestPaletteIndex always returns a palette index', () => {
  it('always returns valid palette index', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        fc.float({ min: 0, max: 1, noNaN: true }),
        fc.float({ min: 0, max: 1, noNaN: true }),
        (r, g, b) => {
          const index = nearestPaletteIndex(r, g, b);
          return index >= 0 && index < PALETTE.length;
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('PW5: gradeColor is a linear interpolation', () => {
  it('interpolates between original and palette color', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        fc.float({ min: 0, max: 1, noNaN: true }),
        fc.float({ min: 0, max: 1, noNaN: true }),
        fc.float({ min: 0, max: 1, noNaN: true }),
        (r, g, b, strength) => {
          const result = gradeColor(r, g, b, strength);
          const index = nearestPaletteIndex(r, g, b);
          const p = PALETTE[index];
          const rInRange =
            (result.r >= Math.min(r, p.r) - 1e-9 && result.r <= Math.max(r, p.r) + 1e-9) ||
            Math.abs(result.r - r) < 1e-9 ||
            Math.abs(result.r - p.r) < 1e-9;
          const gInRange =
            (result.g >= Math.min(g, p.g) - 1e-9 && result.g <= Math.max(g, p.g) + 1e-9) ||
            Math.abs(result.g - g) < 1e-9 ||
            Math.abs(result.g - p.g) < 1e-9;
          const bInRange =
            (result.b >= Math.min(b, p.b) - 1e-9 && result.b <= Math.max(b, p.b) + 1e-9) ||
            Math.abs(result.b - b) < 1e-9 ||
            Math.abs(result.b - p.b) < 1e-9;
          return rInRange && gInRange && bInRange;
        }
      ),
      { numRuns: 200 }
    );
  });
});
