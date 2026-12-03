import { describe, it, expect } from 'vitest';
import { coverFit, nearestPaletteIndex, cellOf, clamp } from '../../src/filter/filter-math';
import * as fc from 'fast-check';

describe('filter-math', () => {
  describe('coverFit', () => {
    it('returns identity for matching aspect ratios', () => {
      const result = coverFit(100, 100, 100, 100);
      expect(result.scale).toBe(1);
      expect(result.offset.x).toBe(0);
      expect(result.offset.y).toBe(0);
    });

    it('fits video to taller view', () => {
      // Video 160x90 (wider), view 90x160 (taller)
      // videoAspect = 1.78, viewAspect = 0.5625
      // videoAspect > viewAspect, so video is wider, scale to fit height
      const result = coverFit(160, 90, 90, 160);
      // scale = viewH / videoH = 160/90 ≈ 1.778
      expect(result.scale).toBeCloseTo(160 / 90, 5);
      // There's horizontal cropping, so offsetX > 0, offsetY = 0
      expect(result.offset.x).toBeGreaterThan(0);
      expect(result.offset.y).toBe(0);
    });

    it('fits video to wider view', () => {
      // Video 90x160 (taller), view 160x90 (wider)
      // videoAspect = 0.5625, viewAspect = 1.78
      // videoAspect <= viewAspect, so video is taller, scale to fit width
      const result = coverFit(90, 160, 160, 90);
      // scale = viewW / videoW = 160/90 ≈ 1.778
      expect(result.scale).toBeCloseTo(160 / 90, 5);
      // There's vertical cropping, so offsetX = 0, offsetY > 0
      expect(result.offset.x).toBe(0);
      expect(result.offset.y).toBeGreaterThan(0);
    });

    it('returns identity for invalid inputs', () => {
      expect(coverFit(0, 100, 100, 100)).toEqual({ scale: 1, offset: { x: 0, y: 0 } });
      expect(coverFit(100, 0, 100, 100)).toEqual({ scale: 1, offset: { x: 0, y: 0 } });
      expect(coverFit(-100, 100, 100, 100)).toEqual({ scale: 1, offset: { x: 0, y: 0 } });
      expect(coverFit(NaN, 100, 100, 100)).toEqual({ scale: 1, offset: { x: 0, y: 0 } });
      expect(coverFit(Infinity, 100, 100, 100)).toEqual({ scale: 1, offset: { x: 0, y: 0 } });
    });
  });

  describe('nearestPaletteIndex', () => {
    it('returns 0 for empty palette', () => {
      expect(nearestPaletteIndex(100, 100, 100, [])).toBe(0);
    });

    it('finds exact match', () => {
      const palette = [
        { r: 0, g: 0, b: 0 },
        { r: 255, g: 255, b: 255 },
        { r: 128, g: 128, b: 128 },
      ];
      expect(nearestPaletteIndex(128, 128, 128, palette)).toBe(2);
    });

    it('returns first index on tie', () => {
      const palette = [
        { r: 0, g: 0, b: 0 },
        { r: 0, g: 0, b: 0 },
      ];
      expect(nearestPaletteIndex(255, 255, 255, palette)).toBe(0);
    });
  });

  describe('cellOf', () => {
    it('returns correct cell index', () => {
      expect(cellOf(0, 10)).toBe(0);
      expect(cellOf(9, 10)).toBe(0);
      expect(cellOf(10, 10)).toBe(1);
      expect(cellOf(15, 10)).toBe(1);
    });

    it('returns 0 for invalid cellSize', () => {
      expect(cellOf(100, 0)).toBe(0);
      expect(cellOf(100, -10)).toBe(0);
      expect(cellOf(100, NaN)).toBe(0);
      expect(cellOf(100, Infinity)).toBe(0);
    });
  });

  describe('clamp', () => {
    it('keeps value in range', () => {
      expect(clamp(5, 0, 10)).toBe(5);
      expect(clamp(-5, 0, 10)).toBe(0);
      expect(clamp(15, 0, 10)).toBe(10);
    });

    it('handles equal min and max', () => {
      expect(clamp(5, 5, 5)).toBe(5);
      expect(clamp(0, 5, 5)).toBe(5);
      expect(clamp(10, 5, 5)).toBe(5);
    });
  });
});

// Property tests with fast-check
describe('LF1: coverFit scales to fill the view', () => {
  it(
    'LF1: coverFit scales to fill the view',
    () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 10000 }).filter((n) => n > 0),
          fc.nat({ max: 10000 }).filter((n) => n > 0),
          fc.nat({ max: 10000 }).filter((n) => n > 0),
          fc.nat({ max: 10000 }).filter((n) => n > 0),
          (videoW, videoH, viewW, viewH) => {
            const { scale } = coverFit(videoW, videoH, viewW, viewH);
            // After scaling, the video fills at least one dimension
            const scaledVideoW = videoW * scale;
            const scaledVideoH = videoH * scale;
            // Either width or height (or both) should be >= view dimension
            const fillsWidth = scaledVideoW >= viewW;
            const fillsHeight = scaledVideoH >= viewH;
            expect(fillsWidth || fillsHeight).toBe(true);
          }
        ),
        { numRuns: 200 }
      );
    }
  );
});

describe('LF2: nearestPaletteIndex always returns a palette index', () => {
  it(
    'LF2: nearestPaletteIndex always returns a palette index',
    () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 255 }),
          fc.nat({ max: 255 }),
          fc.nat({ max: 255 }),
          fc
            .array(
              fc.record({ r: fc.nat({ max: 255 }), g: fc.nat({ max: 255 }), b: fc.nat({ max: 255 }) }),
              { minLength: 1 }
            )
            .filter((arr) => arr.length > 0),
          (r, g, b, palette) => {
            const index = nearestPaletteIndex(r, g, b, palette);
            expect(index).toBeGreaterThanOrEqual(0);
            expect(index).toBeLessThan(palette.length);
          }
        ),
        { numRuns: 200 }
      );
    }
  );
});

describe('LF3: nearestPaletteIndex finds the nearest', () => {
  it(
    'LF3: nearestPaletteIndex finds the nearest',
    () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 255 }),
          fc.nat({ max: 255 }),
          fc.nat({ max: 255 }),
          fc.array(
            fc.record({ r: fc.nat({ max: 255 }), g: fc.nat({ max: 255 }), b: fc.nat({ max: 255 }) }),
            { minLength: 1, maxLength: 20 }
          ),
          (r, g, b, palette) => {
            const index = nearestPaletteIndex(r, g, b, palette);
            const closest = palette[index];

            // Calculate distance to the returned color
            const dr = closest.r - r;
            const dg = closest.g - g;
            const db = closest.b - b;
            const closestDistance = Math.sqrt(dr * dr + dg * dg + db * db);

            // Check it's <= distance to any other
            for (let i = 0; i < palette.length; i++) {
              const color = palette[i];
              const dR = color.r - r;
              const dG = color.g - g;
              const dB = color.b - b;
              const distance = Math.sqrt(dR * dR + dG * dG + dB * dB);
              expect(distance).toBeGreaterThanOrEqual(closestDistance - 0.0001);
            }
          }
        ),
        { numRuns: 200 }
      );
    }
  );
});

describe('LF4: cellOf is consistent', () => {
  it(
    'LF4: cellOf is consistent',
    () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 1000 }),
          fc.nat({ max: 1000 }).filter((n) => n > 0),
          (px, cellSize) => {
            const cell = cellOf(px, cellSize);
            // Any px in the same cell should give the same result
            // Also test midpoint
            const midpoint = cell * cellSize + cellSize / 2;
            expect(cellOf(midpoint, cellSize)).toBe(cell);
          }
        ),
        { numRuns: 200 }
      );
    }
  );
});

describe('LF5: clamp returns a value in range', () => {
  it(
    'LF5: clamp returns a value in range',
    () => {
      fc.assert(
        fc.property(
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 999 }),
          fc.integer({ min: -999, max: 1000 }),
          (value, min, max) => {
            // Ensure min <= max by swapping if needed
            const safeMin = Math.min(min, max);
            const safeMax = Math.max(min, max);
            const result = clamp(value, safeMin, safeMax);
            expect(result).toBeGreaterThanOrEqual(safeMin);
            expect(result).toBeLessThanOrEqual(safeMax);
          }
        ),
        { numRuns: 200 }
      );
    }
  );
});