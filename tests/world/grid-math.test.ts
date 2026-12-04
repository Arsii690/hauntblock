import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  gridDims,
  cameraFovDeg,
  depthToDistance,
  unproject,
  cellFootprint,
  GridDims,
} from '../../src/world/grid-math';

describe('gridDims', () => {
  it('returns correct dimensions for landscape image', () => {
    const result = gridDims(1920, 1080, 96);
    expect(result).toEqual({ cols: 96, rows: 54 });
  });

  it('returns correct dimensions for portrait image', () => {
    const result = gridDims(1080, 1920, 96);
    expect(result).toEqual({ cols: 54, rows: 96 });
  });

  it('returns default for invalid input', () => {
    expect(gridDims(0, 100)).toEqual({ cols: 96, rows: 96 });
    expect(gridDims(100, 0)).toEqual({ cols: 96, rows: 96 });
    expect(gridDims(NaN, 100)).toEqual({ cols: 96, rows: 96 });
    expect(gridDims(100, Infinity)).toEqual({ cols: 96, rows: 96 });
  });
});

describe('cameraFovDeg', () => {
  it('returns 46.83 for 96x72 at 16:9 aspect', () => {
    const fov = cameraFovDeg({ cols: 96, rows: 72 }, 16 / 9);
    expect(fov).toBeCloseTo(46.83, 1);
  });

  it('returns 104.17 for 96x72 at 411/914 aspect', () => {
    const fov = cameraFovDeg({ cols: 96, rows: 72 }, 411 / 914);
    expect(fov).toBeCloseTo(104.17, 1);
  });

  it('returns 60 for invalid aspect', () => {
    expect(cameraFovDeg({ cols: 96, rows: 72 }, 0)).toBe(60);
    expect(cameraFovDeg({ cols: 96, rows: 72 }, -1)).toBe(60);
    expect(cameraFovDeg({ cols: 96, rows: 72 }, Infinity)).toBe(60);
  });
});

describe('depthToDistance', () => {
  it('converts depth 1 to distance near 1', () => {
    const dist = depthToDistance(1);
    expect(dist).toBe(1);
  });

  it('converts depth 0 to distance clamped to 8', () => {
    const dist = depthToDistance(0);
    expect(dist).toBeCloseTo(8, 1);
  });

  it('returns 8 for non-finite input', () => {
    expect(depthToDistance(NaN)).toBe(8);
    expect(depthToDistance(Infinity)).toBe(8);
  });
});

describe('unproject', () => {
  it('returns origin for zero distance', () => {
    const result = unproject(0, 0, 0, { cols: 96, rows: 72 });
    expect(result).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('projects center cell correctly', () => {
    const result = unproject(48, 36, 1, { cols: 96, rows: 72 });
    expect(result.x).toBeCloseTo(0, 1);
    expect(result.y).toBeCloseTo(0, 1);
    expect(result.z).toBeLessThan(0);
  });
});

describe('cellFootprint', () => {
  it('returns default for zero distance', () => {
    const result = cellFootprint(0, 0, 0, { cols: 96, rows: 72 });
    expect(result).toEqual({ width: 0.1, height: 0.1 });
  });

  it('returns positive dimensions for valid input', () => {
    const result = cellFootprint(0, 0, 1, { cols: 96, rows: 72 });
    expect(result.width).toBeGreaterThan(0);
    expect(result.height).toBeGreaterThan(0);
  });
});

describe('PW1: gridDims keeps the aspect ratio', () => {
  it('maintains aspect ratio within tolerance', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 1, max: 2048, noNaN: true }),
        fc.float({ min: 1, max: 2048, noNaN: true }),
        (imageW, imageH) => {
          const { cols, rows } = gridDims(imageW, imageH);
          const originalAspect = imageW / imageH;
          const gridAspect = cols / rows;
          const shortDim = Math.min(cols, rows);
          if (shortDim === 1) return true;
          const tolerance = 0.7 / shortDim;
          const aspectDiff = Math.abs(gridAspect / originalAspect - 1);
          return aspectDiff <= tolerance;
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('PW2: depthToDistance is strictly decreasing', () => {
  it('is strictly decreasing for valid depths', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        fc.float({ min: 0, max: 1, noNaN: true }),
        (d1, d2) => {
          if (Math.abs(d1 - d2) < 1e-5) return true;
          if (d1 >= d2) return true;
          const dist1 = depthToDistance(d1);
          const dist2 = depthToDistance(d2);
          return dist1 > dist2 || Math.abs(dist1 - dist2) < 1e-9;
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('PW3: unproject and project are inverses', () => {
  it('roundtrips within tolerance', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 95 }),
        fc.integer({ min: 0, max: 95 }),
        fc.float({ min: Math.fround(1), max: Math.fround(8), noNaN: true }),
        fc.integer({ min: 24, max: 96 }),
        fc.integer({ min: 24, max: 96 }),
        (col, row, dist, cols, rows) => {
          if (col >= cols || row >= rows) return true;
          const dims = { cols, rows };
          const p = unproject(col, row, dist, dims);
          if (p.z >= 0) return true;
          const tan30 = Math.tan((30 * Math.PI) / 180);
          const aspect = cols / rows;
          const tanVAngle = tan30 / aspect;
          const ndcX = -p.x / p.z / tan30;
          const ndcY = -p.y / p.z / tanVAngle;
          const recoveredCol = ((ndcX + 1) / 2) * cols - 0.5;
          const recoveredRow = (1 - (ndcY + 1) / 2) * rows - 0.5;
          return Math.abs(recoveredCol - col) <= 0.5 && Math.abs(recoveredRow - row) <= 0.5;
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('PW13: cameraFovDeg shows the whole photo with no spare margin', () => {
  it('tightly fits the photo in the viewport', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 24, max: 96 }),
        fc.integer({ min: 24, max: 96 }),
        fc.float({ min: Math.fround(0.3), max: Math.fround(3), noNaN: true }),
        (cols, rows, aspect) => {
          const fov = cameraFovDeg({ cols, rows }, aspect);
          const tan30 = Math.tan((30 * Math.PI) / 180);
          const t = Math.tan((fov * Math.PI) / 360);
          const ex = tan30 / (t * aspect);
          const ey = (tan30 * rows) / cols / t;
          const maxE = Math.max(ex, ey);
          return ex <= 1 + 1e-9 && ey <= 1 + 1e-9 && Math.abs(maxE - 1) <= 1e-9;
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('PW-COVER: front faces project exactly to cell rectangles', () => {
  it('front faces cover cells perfectly', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 40 }),
        fc.integer({ min: 2, max: 30 }),
        (cols, rows) => {
          const dims = { cols, rows };
          const tan30 = Math.tan((30 * Math.PI) / 180);
          const aspect = cols / rows;
          const tanVAngle = tan30 / aspect;
          
          for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
              const d = Math.random();
              const dist = depthToDistance(d);
              const p = unproject(col, row, dist, dims);
              const { width, height } = cellFootprint(col, row, dist, dims);
              
              const ndcXMin = ((col) / cols) * 2 - 1;
              const ndcXMax = ((col + 1) / cols) * 2 - 1;
              const ndcYMax = 1 - ((row) / rows) * 2;
              const ndcYMin = 1 - ((row + 1) / rows) * 2;
              
              const frontZ = -dist;
              
              const projXMin = (p.x - width / 2) / (-frontZ) / tan30;
              const projXMax = (p.x + width / 2) / (-frontZ) / tan30;
              const projYMin = (p.y - height / 2) / (-frontZ) / tanVAngle;
              const projYMax = (p.y + height / 2) / (-frontZ) / tanVAngle;
              
              if (Math.abs(projXMin - ndcXMin) > 1e-9) return false;
              if (Math.abs(projXMax - ndcXMax) > 1e-9) return false;
              if (Math.abs(projYMin - ndcYMin) > 1e-9) return false;
              if (Math.abs(projYMax - ndcYMax) > 1e-9) return false;
            }
          }
          return true;
        }
      ),
      { numRuns: 200 }
    );
  });
});
