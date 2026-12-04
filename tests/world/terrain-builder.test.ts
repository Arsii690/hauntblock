import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { buildTerrain, revealOrder, TerrainBlock } from '../../src/world/terrain-builder';
import { gridDims, GridDims } from '../../src/world/grid-math';

class MockImageData {
  data: Uint8ClampedArray;
  width: number;
  height: number;

  constructor(data: Uint8ClampedArray, width: number, height: number) {
    this.data = data;
    this.width = width;
    this.height = height;
  }
}

function createTestImageData(width: number, height: number): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 128;
    data[i * 4 + 1] = 128;
    data[i * 4 + 2] = 128;
    data[i * 4 + 3] = 255;
  }
  return new MockImageData(data, width, height) as unknown as ImageData;
}

function createTestDepthData(width: number, height: number): Uint8Array {
  const data = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    data[i] = 128;
  }
  return data;
}

describe('buildTerrain', () => {
  it('builds terrain blocks for a small image', () => {
    const imageData = createTestImageData(96, 72);
    const depthData = createTestDepthData(96, 72);
    const dims = gridDims(96, 72, 96);
    const blocks = buildTerrain(imageData, depthData, 96, 72, dims);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks[0]).toHaveProperty('position');
    expect(blocks[0]).toHaveProperty('size');
    expect(blocks[0]).toHaveProperty('color');
    expect(blocks[0]).toHaveProperty('cellIndex');
  });

  it('assigns unique cellIndex to each block', () => {
    const imageData = createTestImageData(48, 48);
    const depthData = createTestDepthData(48, 48);
    const dims = gridDims(48, 48, 24);
    const blocks = buildTerrain(imageData, depthData, 48, 48, dims);
    const indices = new Set(blocks.map((b) => b.cellIndex));
    expect(indices.size).toBe(blocks.length);
  });
});

describe('revealOrder', () => {
  it('sorts blocks by distance from origin', () => {
    const blocks: TerrainBlock[] = [
      {
        position: { x: 1, y: 1, z: -1 },
        size: { x: 0.1, y: 0.1, z: 0.1 },
        color: { r: 0.5, g: 0.5, b: 0.5 },
        cellIndex: 0,
        frontFace: { x: 1, y: 1, z: -1.05 },
        backFace: { x: 1, y: 1, z: -0.95 },
      },
      {
        position: { x: 2, y: 2, z: -2 },
        size: { x: 0.1, y: 0.1, z: 0.1 },
        color: { r: 0.5, g: 0.5, b: 0.5 },
        cellIndex: 1,
        frontFace: { x: 2, y: 2, z: -2.05 },
        backFace: { x: 2, y: 2, z: -1.95 },
      },
      {
        position: { x: 0.5, y: 0.5, z: -0.5 },
        size: { x: 0.1, y: 0.1, z: 0.1 },
        color: { r: 0.5, g: 0.5, b: 0.5 },
        cellIndex: 2,
        frontFace: { x: 0.5, y: 0.5, z: -0.55 },
        backFace: { x: 0.5, y: 0.5, z: -0.45 },
      },
    ];
    const order = revealOrder(blocks);
    const dist0 = Math.sqrt(
      blocks[order[0]].position.x ** 2 +
        blocks[order[0]].position.y ** 2 +
        blocks[order[0]].position.z ** 2
    );
    const dist1 = Math.sqrt(
      blocks[order[1]].position.x ** 2 +
        blocks[order[1]].position.y ** 2 +
        blocks[order[1]].position.z ** 2
    );
    const dist2 = Math.sqrt(
      blocks[order[2]].position.x ** 2 +
        blocks[order[2]].position.y ** 2 +
        blocks[order[2]].position.z ** 2
    );
    expect(dist0).toBeLessThanOrEqual(dist1);
    expect(dist1).toBeLessThanOrEqual(dist2);
  });

  it('returns empty array for empty input', () => {
    expect(revealOrder([])).toEqual([]);
  });
});

describe('PW6: buildTerrain returns one block per cell', () => {
  it('creates exactly cols * rows blocks', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 24, max: 96 }),
        fc.integer({ min: 24, max: 96 }),
        (w, h) => {
          const imageData = createTestImageData(w, h);
          const depthData = createTestDepthData(w, h);
          const dims = gridDims(w, h, 24);
          const blocks = buildTerrain(imageData, depthData, w, h, dims);
          return blocks.length === dims.cols * dims.rows;
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('PW7: revealOrder is sorted by distance', () => {
  it('maintains distance order', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            x: fc.float({ min: -10, max: 10, noNaN: true }),
            y: fc.float({ min: -10, max: 10, noNaN: true }),
            z: fc.float({ min: -10, max: 10, noNaN: true }),
            cellIndex: fc.nat(),
          }),
          { minLength: 1, maxLength: 100 }
        ),
        (positions) => {
          const blocks: TerrainBlock[] = positions.map(p => ({
            position: { x: p.x, y: p.y, z: p.z },
            size: { x: 0.1, y: 0.1, z: 0.1 },
            color: { r: 0.5, g: 0.5, b: 0.5 },
            cellIndex: p.cellIndex,
            frontFace: { x: p.x, y: p.y, z: p.z - 0.05 },
            backFace: { x: p.x, y: p.y, z: p.z + 0.05 },
          }));
          const order = revealOrder(blocks);
          for (let i = 0; i < order.length - 1; i++) {
            const a = blocks[order[i]].position;
            const b = blocks[order[i + 1]].position;
            const distA = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
            const distB = Math.sqrt(b.x * b.x + b.y * b.y + b.z * b.z);
            if (distA > distB + 1e-9) return false;
          }
          return true;
        }
      ),
      { numRuns: 200 }
    );
  });
});
