import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { cellOnFace, cellOnSurface, targetCell, Tool, Target } from '../../src/core/placement';
import { BlockHit } from '../../src/core/raycast';

describe('placement', () => {
  describe('P7: cellOnFace is face neighbour', () => {
    it('returns cell with Manhattan distance 1 from hit.cell', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: -500, max: 500 }),
          fc.integer({ min: -500, max: 500 }),
          fc.integer({ min: -500, max: 500 }),
          fc.integer({ min: -1, max: 1 }),
          fc.integer({ min: -1, max: 1 }),
          fc.integer({ min: -1, max: 1 }),
          (cx, cy, cz, nx, ny, nz) => {
            // Ensure normal is a unit axis vector
            if (Math.abs(nx) + Math.abs(ny) + Math.abs(nz) !== 1) {
              fc.pre(false);
            }

            const hit: BlockHit = {
              cell: { x: cx, y: cy, z: cz },
              normal: { x: nx, y: ny, z: nz },
              distance: 0.1,
            };

            const result = cellOnFace(hit);

            // Manhattan distance should be 1
            const manhattan = Math.abs(result.x - cx) + Math.abs(result.y - cy) + Math.abs(result.z - cz);
            expect(manhattan).toBe(1);
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('P8: cellOnSurface with normal (0, 1, 0)', () => {
    it('returns cell whose bottom is within 0.05 + 1e-9 m of surface point', () => {
      fc.assert(
        fc.property(
          fc.double({ min: -51, max: 51, noNaN: true }),
          fc.double({ min: -51, max: 51, noNaN: true }),
          fc.double({ min: -51, max: 51, noNaN: true }),
          (px, py, pz) => {
            const point = { x: px, y: py, z: pz };
            const up = { x: 0, y: 1, z: 0 };

            const c = cellOnSurface(point, up);

            // The bottom of c, c.y * 0.1, is within 0.05 + 1e-9 m of p.y
            expect(Math.abs(c.y * 0.1 - py)).toBeLessThanOrEqual(0.05 + 1e-9);
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('targetCell', () => {
    it('returns null for no target', () => {
      expect(targetCell('build', null)).toBeNull();
      expect(targetCell('unpick', null)).toBeNull();
    });

    it('build + surface: returns target.cell', () => {
      const target: Target = { kind: 'surface', cell: { x: 1, y: 2, z: 3 } };
      expect(targetCell('build', target)).toEqual({ x: 1, y: 2, z: 3 });
    });

    it('build + block: returns cellOnFace(hit)', () => {
      const hit: BlockHit = { cell: { x: 1, y: 2, z: 3 }, normal: { x: 0, y: 1, z: 0 }, distance: 0.1 };
      const target: Target = { kind: 'block', hit };
      expect(targetCell('build', target)).toEqual({ x: 1, y: 3, z: 3 });
    });

    it('unpick + block: returns hit.cell', () => {
      const hit: BlockHit = { cell: { x: 1, y: 2, z: 3 }, normal: { x: 0, y: 1, z: 0 }, distance: 0.1 };
      const target: Target = { kind: 'block', hit };
      expect(targetCell('unpick', target)).toEqual({ x: 1, y: 2, z: 3 });
    });

    it('unpick + surface: returns null', () => {
      const target: Target = { kind: 'surface', cell: { x: 1, y: 2, z: 3 } };
      expect(targetCell('unpick', target)).toBeNull();
    });
  });

  describe('cellOnSurface edge cases', () => {
    it('uses (0, 1, 0) when normal is (0, 0, 0)', () => {
      const result = cellOnSurface({ x: 0.5, y: 0.15, z: 0.5 }, { x: 0, y: 0, z: 0 });
      expect(result).toEqual({ x: 5, y: 2, z: 5 });
    });

    it('a normal of length 2e-9 pointing along +X is not degenerate', () => {
      // Point at (0.07, 0.01, 0.01), normal (2e-9, 0, 0)
      // The normal has very small length but should be treated as a direction, not as up
      // 2e-9 / 2e-9 = 1 in X direction
      // Point moves to x = 0.07 + 0.05 = 0.12
      const result = cellOnSurface({ x: 0.07, y: 0.01, z: 0.01 }, { x: 2e-9, y: 0, z: 0 });
      expect(result).toEqual({ x: 1, y: 0, z: 0 });
    });

    it('uses (0, 1, 0) when normal contains NaN', () => {
      const result = cellOnSurface({ x: 0.5, y: 0.15, z: 0.5 }, { x: 0, y: NaN, z: 0 });
      expect(result).toEqual({ x: 5, y: 2, z: 5 });
    });

    it('uses (0, 1, 0) when normal contains Infinity', () => {
      const result = cellOnSurface({ x: 0.5, y: 0.15, z: 0.5 }, { x: Infinity, y: 0, z: 0 });
      expect(result).toEqual({ x: 5, y: 2, z: 5 });
    });
  });
});