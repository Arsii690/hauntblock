import { describe, it, expect, test } from 'vitest';
import * as fc from 'fast-check';
import { buildSpatialHash, distanceToBox } from '../../src/world/collision';
import { TerrainBlock } from '../../src/world/terrain-builder';

describe('collision', () => {
  it('buildSpatialHash queries nearby blocks', () => {
    const blocks: TerrainBlock[] = [
      {
        position: { x: 0, y: 0, z: 0 },
        size: { x: 0.2, y: 0.2, z: 0.2 },
        color: { r: 0.5, g: 0.5, b: 0.5 },
        cellIndex: 0,
      },
      {
        position: { x: 5, y: 0, z: 5 },
        size: { x: 0.2, y: 0.2, z: 0.2 },
        color: { r: 0.5, g: 0.5, b: 0.5 },
        cellIndex: 1,
      },
    ];
    const hash = buildSpatialHash(blocks);
    const nearby = hash.query(0, 0);
    expect(nearby).toContainEqual(blocks[0]);
    expect(nearby).not.toContainEqual(blocks[1]);
  });

  it('distanceToBox returns 0 for point inside box', () => {
    const block: TerrainBlock = {
      position: { x: 0, y: 0, z: 0 },
      size: { x: 1, y: 1, z: 1 },
      color: { r: 0.5, g: 0.5, b: 0.5 },
      cellIndex: 0,
    };
    const point = { x: 0.2, y: 0.2, z: 0.2 };
    const dist = distanceToBox(point, block);
    expect(dist).toBe(0);
  });

  it('distanceToBox returns positive for point outside box', () => {
    const block: TerrainBlock = {
      position: { x: 0, y: 0, z: 0 },
      size: { x: 1, y: 1, z: 1 },
      color: { r: 0.5, g: 0.5, b: 0.5 },
      cellIndex: 0,
    };
    const point = { x: 2, y: 0, z: 0 };
    const dist = distanceToBox(point, block);
    expect(dist).toBeGreaterThan(0);
  });

  test('PW9: distanceToBox returns 0 for interior points', () => {
    fc.assert(
      fc.property(
        fc.record({
          position: fc.record({ x: fc.double({ min: -10, max: 10, noNaN: true }), y: fc.double({ min: -10, max: 10, noNaN: true }), z: fc.double({ min: -10, max: 10, noNaN: true }) }),
          size: fc.record({ x: fc.double({ min: 0.1, max: 2, noNaN: true }), y: fc.double({ min: 0.1, max: 2, noNaN: true }), z: fc.double({ min: 0.1, max: 2, noNaN: true }) }),
          color: fc.record({ r: fc.double({ min: 0, max: 1, noNaN: true }), g: fc.double({ min: 0, max: 1, noNaN: true }), b: fc.double({ min: 0, max: 1, noNaN: true }) }),
          cellIndex: fc.integer({ min: 0, max: 1000 }),
        }),
        fc.record({ x: fc.double({ min: -1, max: 1, noNaN: true }), y: fc.double({ min: -1, max: 1, noNaN: true }), z: fc.double({ min: -1, max: 1, noNaN: true }) }),
        (block, offset) => {
          const point = {
            x: block.position.x + offset.x * block.size.x * 0.4,
            y: block.position.y + offset.y * block.size.y * 0.4,
            z: block.position.z + offset.z * block.size.z * 0.4,
          };
          const dist = distanceToBox(point, block);
          expect(dist).toBeLessThan(1e-10);
        }
      ),
      { numRuns: 200 }
    );
  });

  test('PW10: distanceToBox is non-negative', () => {
    fc.assert(
      fc.property(
        fc.record({
          position: fc.record({ x: fc.double({ min: -10, max: 10, noNaN: true }), y: fc.double({ min: -10, max: 10, noNaN: true }), z: fc.double({ min: -10, max: 10, noNaN: true }) }),
          size: fc.record({ x: fc.double({ min: 0.1, max: 2, noNaN: true }), y: fc.double({ min: 0.1, max: 2, noNaN: true }), z: fc.double({ min: 0.1, max: 2, noNaN: true }) }),
          color: fc.record({ r: fc.double({ min: 0, max: 1, noNaN: true }), g: fc.double({ min: 0, max: 1, noNaN: true }), b: fc.double({ min: 0, max: 1, noNaN: true }) }),
          cellIndex: fc.integer({ min: 0, max: 1000 }),
        }),
        fc.record({ x: fc.double({ min: -20, max: 20, noNaN: true }), y: fc.double({ min: -20, max: 20, noNaN: true }), z: fc.double({ min: -20, max: 20, noNaN: true }) }),
        (block, point) => {
          const dist = distanceToBox(point, block);
          expect(dist).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 200 }
    );
  });
});
