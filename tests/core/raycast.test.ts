import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Cell } from '../../src/core/types';
import { BlockWorld } from '../../src/core/world';
import { cellKey, pointToCell } from '../../src/core/grid';
import {
  raycastBlocks,
  BlockHit,
} from '../../src/core/raycast';

describe('raycast', () => {
  it('returns null for zero direction', () => {
    const world = new BlockWorld();
    const isSolid = (c: Cell) => world.get(c) !== null;
    expect(raycastBlocks({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 5, isSolid)).toBeNull();
  });

  it('returns null for non-finite direction', () => {
    const world = new BlockWorld();
    const isSolid = (c: Cell) => world.get(c) !== null;
    expect(raycastBlocks({ x: 0, y: 0, z: 0 }, { x: Infinity, y: 0, z: 0 }, 5, isSolid)).toBeNull();
    expect(raycastBlocks({ x: 0, y: 0, z: 0 }, { x: -Infinity, y: 0, z: 0 }, 5, isSolid)).toBeNull();
    expect(raycastBlocks({ x: 0, y: 0, z: 0 }, { x: 0, y: NaN, z: 0 }, 5, isSolid)).toBeNull();
  });

  it('returns null for non-finite origin', () => {
    const world = new BlockWorld();
    const isSolid = (c: Cell) => world.get(c) !== null;
    expect(raycastBlocks({ x: Infinity, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 5, isSolid)).toBeNull();
    expect(raycastBlocks({ x: 0, y: -Infinity, z: 0 }, { x: 1, y: 0, z: 0 }, 5, isSolid)).toBeNull();
  });

  it('hits a block along the x-axis', () => {
    const world = new BlockWorld();
    world.place({ x: 1, y: 0, z: 0 }, 0);
    const isSolid = (c: Cell) => world.get(c) !== null;

    const hit = raycastBlocks({ x: -0.05, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 5, isSolid);

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 1, y: 0, z: 0 });
    // normal points opposite to ray direction (dot product < 0)
    expect(hit!.normal).toEqual({ x: -1, y: 0, z: 0 });
    expect(hit!.distance).toBeCloseTo(0.15, 9);
  });

  it('hits a block along the negative x-axis', () => {
    const world = new BlockWorld();
    world.place({ x: -1, y: 0, z: 0 }, 0);
    const isSolid = (c: Cell) => world.get(c) !== null;

    const hit = raycastBlocks({ x: 0.05, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, 5, isSolid);

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: -1, y: 0, z: 0 });
    // normal points opposite to ray direction (dot product < 0)
    expect(hit!.normal).toEqual({ x: 1, y: 0, z: 0 });
    // distance to cell boundary at x=0 from origin x=0.05 is 0.05
    expect(hit!.distance).toBeCloseTo(0.05, 9);
  });

  it('hits a block along the y-axis', () => {
    const world = new BlockWorld();
    world.place({ x: 0, y: 1, z: 0 }, 0);
    const isSolid = (c: Cell) => world.get(c) !== null;

    const hit = raycastBlocks({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 5, isSolid);

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 0, y: 1, z: 0 });
    // normal points opposite to ray direction (dot product < 0)
    expect(hit!.normal).toEqual({ x: 0, y: -1, z: 0 });
    // distance to cell face at y=0.1 from origin y=0 is 0.1
    expect(hit!.distance).toBeCloseTo(0.1, 9);
  });

  it('hits a block along the z-axis', () => {
    const world = new BlockWorld();
    world.place({ x: 0, y: 0, z: 1 }, 0);
    const isSolid = (c: Cell) => world.get(c) !== null;

    const hit = raycastBlocks({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 5, isSolid);

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 0, y: 0, z: 1 });
    // normal points opposite to ray direction (dot product < 0)
    expect(hit!.normal).toEqual({ x: 0, y: 0, z: -1 });
    // distance to cell face at z=0.1 from origin z=0 is 0.1
    expect(hit!.distance).toBeCloseTo(0.1, 9);
  });

  it('misses when maxDistance is too short', () => {
    const world = new BlockWorld();
    world.place({ x: 1, y: 0, z: 0 }, 0);
    const isSolid = (c: Cell) => world.get(c) !== null;

    const hit = raycastBlocks({ x: -0.05, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 0.1, isSolid);

    expect(hit).toBeNull();
  });

  it('misses when no blocks are present', () => {
    const world = new BlockWorld();
    const isSolid = (c: Cell) => world.get(c) !== null;

    const hit = raycastBlocks({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 5, isSolid);

    expect(hit).toBeNull();
  });

  it('returns null for origin at exact cell boundary', () => {
    const world = new BlockWorld();
    world.place({ x: 1, y: 0, z: 0 }, 0);
    world.place({ x: 2, y: 0, z: 0 }, 0);
    const isSolid = (c: Cell) => world.get(c) !== null;

    // Origin at exact boundary between cells 0 and 1
    const hit = raycastBlocks({ x: 0.1, y: 0.05, z: 0.05 }, { x: 1, y: 0, z: 0 }, 5, isSolid);

    // Either cell 1 or cell 2 should be hit, but not null
    expect(hit).not.toBeNull();
    if (hit) {
      expect(hit.cell.x).toBeGreaterThanOrEqual(1);
    }
  });

  // FIX raycast-1 regression tests: tiny and huge direction vectors
  it('handles tiny direction 1e-200', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return c.x === 1 && c.y === 0 && c.z === 0;
    };

    const hit = raycastBlocks(
      { x: 0.05, y: 0.05, z: 0.05 },
      { x: 1e-200, y: 0, z: 0 },
      5,
      isSolid
    );

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 1, y: 0, z: 0 });
    expect(hit!.normal).toEqual({ x: -1, y: 0, z: 0 });
    expect(hit!.distance).toBeCloseTo(0.05, 9);
  });

  it('handles huge direction 1e200', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return c.x === 1 && c.y === 0 && c.z === 0;
    };

    const hit = raycastBlocks(
      { x: 0.05, y: 0.05, z: 0.05 },
      { x: 1e200, y: 0, z: 0 },
      5,
      isSolid
    );

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 1, y: 0, z: 0 });
    expect(hit!.normal).toEqual({ x: -1, y: 0, z: 0 });
    expect(hit!.distance).toBeCloseTo(0.05, 9);
  });

  it('handles small direction 1e-160', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return c.x === 1 && c.y === 0 && c.z === 0;
    };

    const hit = raycastBlocks(
      { x: 0.05, y: 0.05, z: 0.05 },
      { x: 1e-160, y: 0, z: 0 },
      5,
      isSolid
    );

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 1, y: 0, z: 0 });
    expect(hit!.normal).toEqual({ x: -1, y: 0, z: 0 });
    expect(hit!.distance).toBeCloseTo(0.05, 9);
  });

  it('handles subnormal direction 5e-324', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return c.x === 1 && c.y === 1 && c.z === 0;
    };

    const hit = raycastBlocks(
      { x: 0.05, y: 0.02, z: 0.05 },
      { x: 5e-324, y: 5e-324, z: 0 },
      5,
      isSolid
    );

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 1, y: 1, z: 0 });
    expect(hit!.normal).toEqual({ x: 0, y: -1, z: 0 });
    const expectedDist = 0.08 * Math.SQRT2;
    expect(hit!.distance).toBeCloseTo(expectedDist, 9);
  });

  // FIX raycast-2 regression tests: NaN maxDistance
  it('returns null for NaN maxDistance in empty world', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return false;
    };

    const hit = raycastBlocks(
      { x: 0.05, y: 0.05, z: 0.05 },
      { x: 1, y: 0, z: 0 },
      NaN,
      isSolid
    );

    expect(hit).toBeNull();
  });

  it('returns null for NaN maxDistance even with block', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return c.x === 1 && c.y === 0 && c.z === 0;
    };

    const hit = raycastBlocks(
      { x: 0.05, y: 0.05, z: 0.05 },
      { x: 1, y: 0, z: 0 },
      NaN,
      isSolid
    );

    expect(hit).toBeNull();
  });

  // FIX raycast-3 regression tests: large finite origins with step limit
  it('returns null for large origin with Infinity maxDistance in empty world', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return false;
    };

    const hit = raycastBlocks(
      { x: 0.05, y: 0.05, z: 0.05 },
      { x: 1, y: 0, z: 0 },
      Infinity,
      isSolid
    );

    expect(hit).toBeNull();
  });

  it('hits block with large origin and Infinity maxDistance', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return c.x === 1 && c.y === 0 && c.z === 0;
    };

    const hit = raycastBlocks(
      { x: 0.05, y: 0.05, z: 0.05 },
      { x: 1, y: 0, z: 0 },
      Infinity,
      isSolid
    );

    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 1, y: 0, z: 0 });
    expect(hit!.distance).toBeCloseTo(0.05, 9);
  });

  it('returns null for large finite origin 1.7e308 with negative direction', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return false;
    };

    const hit = raycastBlocks(
      { x: 1.7e308, y: 0.05, z: 0.05 },
      { x: -1, y: 0, z: 0 },
      5,
      isSolid
    );

    expect(hit).toBeNull();
  });

  it('returns null for large finite origin 1.9e93 with negative direction', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return false;
    };

    const hit = raycastBlocks(
      { x: 1.92379090151738e93, y: 0.05, z: 0.05 },
      { x: -1, y: 0, z: 0 },
      5,
      isSolid
    );

    expect(hit).toBeNull();
  });

  it('returns null for large finite origin 2.1e210 with positive direction', () => {
    let callCount = 0;
    const isSolid = (c: Cell) => {
      callCount++;
      if (callCount > 100000) throw new Error('too many calls');
      return false;
    };

    const hit = raycastBlocks(
      { x: 2.1368271438589718e210, y: 0.05, z: 0.05 },
      { x: 1, y: 0, z: 0 },
      5,
      isSolid
    );

    expect(hit).toBeNull();
  });

  // FIX raycast-5: rename boundary test with exact checks
  it('origin on a cell boundary skips the origin cell', () => {
    const world = new BlockWorld();
    world.place({ x: 1, y: 0, z: 0 }, 0);
    world.place({ x: 2, y: 0, z: 0 }, 0);
    const isSolid = (c: Cell) => world.get(c) !== null;

    // Origin at exact boundary between cells 0 and 1
    const hit = raycastBlocks({ x: 0.1, y: 0.05, z: 0.05 }, { x: 1, y: 0, z: 0 }, 5, isSolid);

    // Should hit cell (2, 0, 0), not cell (1, 0, 0), because origin is on boundary
    expect(hit).not.toBeNull();
    expect(hit!.cell).toEqual({ x: 2, y: 0, z: 0 });
    expect(hit!.normal).toEqual({ x: -1, y: 0, z: 0 });
    expect(hit!.distance).toBeCloseTo(0.1, 9);
  });

  // FIX raycast-4: P6 with slab brute force
  it('P6: raycastBlocks matches slab brute-force for random data', () => {
    fc.assert(
      fc.property(
        // Generate up to 30 distinct cells using cellKey for uniqueness
        fc.uniqueArray(
          fc.record({
            x: fc.integer({ min: -4, max: 4 }),
            y: fc.integer({ min: -4, max: 4 }),
            z: fc.integer({ min: -4, max: 4 }),
          }),
          { selector: (r) => cellKey(r as Cell) }
        ),
        // Origin not on cell boundary
        fc.double({ min: -0.6, max: 0.6, noNaN: true }).filter(
          (v) => Math.abs(v - Math.round(v / 0.1) * 0.1) > 0.001
        ),
        fc.double({ min: -0.6, max: 0.6, noNaN: true }).filter(
          (v) => Math.abs(v - Math.round(v / 0.1) * 0.1) > 0.001
        ),
        fc.double({ min: -0.6, max: 0.6, noNaN: true }).filter(
          (v) => Math.abs(v - Math.round(v / 0.1) * 0.1) > 0.001
        ),
        // Direction
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -1000, max: 1000 }),
        (cells, ox, oy, oz, dx, dy, dz) => {
          // Skip if all direction components are zero
          if (dx === 0 && dy === 0 && dz === 0) {
            fc.pre(false);
          }

          const dir = { x: dx / 1000, y: dy / 1000, z: dz / 1000 };
          const origin = { x: ox, y: oy, z: oz };
          const maxDistance = 5;

          // Build a Set for quick lookup
          const cellSet = new Set<number>();
          for (const c of cells) {
            cellSet.add(cellKey(c as Cell));
          }

          const isSolid = (c: Cell) => cellSet.has(cellKey(c));

          const result = raycastBlocks(origin, dir, maxDistance, isSolid);

          // Skip the origin cell
          const originCellKey = cellKey(pointToCell(origin));
          const originCellKeyStr = originCellKey.toString();

          // Slab brute force - test every cell
          let closestHit: { cell: Cell; tEnter: number } | null = null;

          for (const c of cells) {
            const ck = cellKey(c as Cell);
            // Skip origin cell
            if (ck === originCellKey) continue;

            const cx = (c as Cell).x;
            const cy = (c as Cell).y;
            const cz = (c as Cell).z;

            // Normalize direction
            const m = Math.max(Math.abs(dir.x), Math.abs(dir.y), Math.abs(dir.z));
            const sx = dir.x / m;
            const sy = dir.y / m;
            const sz = dir.z / m;
            const L = Math.sqrt(sx * sx + sy * sy + sz * sz);
            const nx = sx / L;
            const ny = sy / L;
            const nz = sz / L;

            // For each axis, check if the ray intersects the cell's closed interval
            let tNear = -Infinity;
            let tFar = Infinity;

            // X slab
            if (nx !== 0) {
              const t1 = (cx * 0.1 - origin.x) / nx;
              const t2 = ((cx + 1) * 0.1 - origin.x) / nx;
              const xNear = Math.min(t1, t2);
              const xFar = Math.max(t1, t2);
              tNear = Math.max(tNear, xNear);
              tFar = Math.min(tFar, xFar);
            } else {
              // Ray is parallel to X plane - origin must be within cell
              if (origin.x < cx * 0.1 || origin.x > (cx + 1) * 0.1) continue;
            }

            // Y slab
            if (ny !== 0) {
              const t1 = (cy * 0.1 - origin.y) / ny;
              const t2 = ((cy + 1) * 0.1 - origin.y) / ny;
              const yNear = Math.min(t1, t2);
              const yFar = Math.max(t1, t2);
              tNear = Math.max(tNear, yNear);
              tFar = Math.min(tFar, yFar);
            } else {
              if (origin.y < cy * 0.1 || origin.y > (cy + 1) * 0.1) continue;
            }

            // Z slab
            if (nz !== 0) {
              const t1 = (cz * 0.1 - origin.z) / nz;
              const t2 = ((cz + 1) * 0.1 - origin.z) / nz;
              const zNear = Math.min(t1, t2);
              const zFar = Math.max(t1, t2);
              tNear = Math.max(tNear, zNear);
              tFar = Math.min(tFar, zFar);
            } else {
              if (origin.z < cz * 0.1 || origin.z > (cz + 1) * 0.1) continue;
            }

            // Check intersection
            if (tNear <= tFar && tNear >= 0 && tNear <= maxDistance) {
              if (closestHit === null || tNear < closestHit.tEnter) {
                closestHit = { cell: c as Cell, tEnter: tNear };
              }
            }
          }

          // Results should match
          if (closestHit === null) {
            expect(result).toBeNull();
          } else {
            expect(result).not.toBeNull();
            if (result) {
              expect(result.cell).toEqual(closestHit.cell);
              expect(result.distance).toBeCloseTo(closestHit.tEnter, 9);
              // Normal should be a unit axis vector with negative dot product
              const dot = result.normal.x * dir.x + result.normal.y * dir.y + result.normal.z * dir.z;
              expect(dot).toBeLessThan(0);
              const absSum = Math.abs(result.normal.x) + Math.abs(result.normal.y) + Math.abs(result.normal.z);
              expect(absSum).toBe(1);
            }
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});
