import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { CELL_MIN, CELL_MAX } from '../../src/core/types';
import {
  isCell,
  cellKey,
  parseKey,
  cellCenter,
  pointToCell,
  addCells,
} from '../../src/core/grid';

describe('grid', () => {
  describe('isCell', () => {
    it('returns true for valid cells', () => {
      expect(isCell({ x: 0, y: 0, z: 0 })).toBe(true);
      expect(isCell({ x: CELL_MIN, y: 0, z: 0 })).toBe(true);
      expect(isCell({ x: CELL_MAX, y: 0, z: 0 })).toBe(true);
      expect(isCell({ x: 0, y: CELL_MIN, z: 0 })).toBe(true);
      expect(isCell({ x: 0, y: CELL_MAX, z: 0 })).toBe(true);
      expect(isCell({ x: 0, y: 0, z: CELL_MIN })).toBe(true);
      expect(isCell({ x: 0, y: 0, z: CELL_MAX })).toBe(true);
    });

    it('returns false for invalid cells', () => {
      expect(isCell({ x: CELL_MIN - 1, y: 0, z: 0 })).toBe(false);
      expect(isCell({ x: CELL_MAX + 1, y: 0, z: 0 })).toBe(false);
      expect(isCell({ x: 0, y: CELL_MIN - 1, z: 0 })).toBe(false);
      expect(isCell({ x: 0, y: CELL_MAX + 1, z: 0 })).toBe(false);
      expect(isCell({ x: 0, y: 0, z: CELL_MIN - 1 })).toBe(false);
      expect(isCell({ x: 0, y: 0, z: CELL_MAX + 1 })).toBe(false);
      expect(isCell({ x: 0.5, y: 0, z: 0 })).toBe(false);
      expect(isCell({ x: 0, y: 0.5, z: 0 })).toBe(false);
      expect(isCell({ x: 0, y: 0, z: 0.5 })).toBe(false);
    });
  });

  describe('cellKey and parseKey', () => {
    it('P1: cellKey and parseKey are inverses and different cells have different keys', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          fc.constantFrom('x', 'y', 'z'),
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          (x, y, z, axis, v) => {
            const c = { x, y, z };
            expect(parseKey(cellKey(c))).toEqual(c);
            fc.pre(v !== c[axis]);
            expect(cellKey(c)).not.toEqual(cellKey({ ...c, [axis]: v }));
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('cellCenter', () => {
    it('P2: pointToCell and cellCenter round trip', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          (x, y, z) => {
            const cell = { x, y, z };
            const center = cellCenter(cell);
            const reverted = pointToCell(center);
            expect(reverted).toEqual(cell);
          }
        ),
        { numRuns: 200 }
      );
      fc.assert(
        fc.property(
          fc.double({ min: -51.2, max: 51.1, noNaN: true }),
          fc.double({ min: -51.2, max: 51.1, noNaN: true }),
          fc.double({ min: -51.2, max: 51.1, noNaN: true }),
          (px, py, pz) => {
            const point = { x: px, y: py, z: pz };
            const cell = pointToCell(point);
            const center = cellCenter(cell);
            expect(Math.abs(center.x - point.x)).toBeLessThanOrEqual(0.05 + 1e-9);
            expect(Math.abs(center.y - point.y)).toBeLessThanOrEqual(0.05 + 1e-9);
            expect(Math.abs(center.z - point.z)).toBeLessThanOrEqual(0.05 + 1e-9);
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('addCells', () => {
    it('adds two cells correctly', () => {
      expect(addCells({ x: 1, y: 2, z: 3 }, { x: 4, y: 5, z: 6 })).toEqual({
        x: 5,
        y: 7,
        z: 9,
      });
      expect(addCells({ x: -1, y: -2, z: -3 }, { x: 1, y: 2, z: 3 })).toEqual({
        x: 0,
        y: 0,
        z: 0,
      });
    });

    it('adding zero cell leaves a cell unchanged', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          fc.integer({ min: CELL_MIN, max: CELL_MAX }),
          (x, y, z) => {
            const cell = { x, y, z };
            const zero = { x: 0, y: 0, z: 0 };
            expect(addCells(cell, zero)).toEqual(cell);
          }
        ),
        { numRuns: 200 }
      );
    });
  });
});
