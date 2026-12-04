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
        frontFace: { x: 0, y: 0, z: -0.1 },
        backFace: { x: 0, y: 0, z: 0.1 },
      },
      {
        position: { x: 5, y: 0, z: 5 },
        size: { x: 0.2, y: 0.2, z: 0.2 },
        color: { r: 0.5, g: 0.5, b: 0.5 },
        cellIndex: 1,
        frontFace: { x: 5, y: 0, z: 4.9 },
        backFace: { x: 5, y: 0, z: 5.1 },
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
      frontFace: { x: 0, y: 0, z: -0.5 },
      backFace: { x: 0, y: 0, z: 0.5 },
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
      frontFace: { x: 0, y: 0, z: -0.5 },
      backFace: { x: 0, y: 0, z: 0.5 },
    };
    const point = { x: 2, y: 0, z: 0 };
    const dist = distanceToBox(point, block);
    expect(dist).toBeGreaterThan(0);
  });

  test('PW9: distanceToBox returns 0 for interior points', () => {
    fc.assert(
      fc.property(
        fc.record({
          x: fc.double({ min: -10, max: 10, noNaN: true }),
          y: fc.double({ min: -10, max: 10, noNaN: true }),
          z: fc.double({ min: -10, max: 10, noNaN: true }),
          sx: fc.double({ min: 0.1, max: 2, noNaN: true }),
          sy: fc.double({ min: 0.1, max: 2, noNaN: true }),
          sz: fc.double({ min: 0.1, max: 2, noNaN: true }),
        }),
        fc.record({ x: fc.double({ min: -1, max: 1, noNaN: true }), y: fc.double({ min: -1, max: 1, noNaN: true }), z: fc.double({ min: -1, max: 1, noNaN: true }) }),
        (params, offset) => {
          const block: TerrainBlock = {
            position: { x: params.x, y: params.y, z: params.z },
            size: { x: params.sx, y: params.sy, z: params.sz },
            color: { r: 0.5, g: 0.5, b: 0.5 },
            cellIndex: 0,
            frontFace: { x: params.x, y: params.y, z: params.z - params.sz / 2 },
            backFace: { x: params.x, y: params.y, z: params.z + params.sz / 2 },
          };
          const point = {
            x: params.x + offset.x * params.sx * 0.4,
            y: params.y + offset.y * params.sy * 0.4,
            z: params.z + offset.z * params.sz * 0.4,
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
          x: fc.double({ min: -10, max: 10, noNaN: true }),
          y: fc.double({ min: -10, max: 10, noNaN: true }),
          z: fc.double({ min: -10, max: 10, noNaN: true }),
          sx: fc.double({ min: 0.1, max: 2, noNaN: true }),
          sy: fc.double({ min: 0.1, max: 2, noNaN: true }),
          sz: fc.double({ min: 0.1, max: 2, noNaN: true }),
        }),
        fc.record({ x: fc.double({ min: -20, max: 20, noNaN: true }), y: fc.double({ min: -20, max: 20, noNaN: true }), z: fc.double({ min: -20, max: 20, noNaN: true }) }),
        (params, point) => {
          const block: TerrainBlock = {
            position: { x: params.x, y: params.y, z: params.z },
            size: { x: params.sx, y: params.sy, z: params.sz },
            color: { r: 0.5, g: 0.5, b: 0.5 },
            cellIndex: 0,
            frontFace: { x: params.x, y: params.y, z: params.z - params.sz / 2 },
            backFace: { x: params.x, y: params.y, z: params.z + params.sz / 2 },
          };
          const dist = distanceToBox(point, block);
          expect(dist).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 200 }
    );
  });
});
