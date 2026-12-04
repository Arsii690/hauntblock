import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { unproject, cellFootprint, gridDims, cameraFovDeg, depthToDistance } from '../../src/world/grid-math';

describe('grid-math', () => {
  it('PW-RAY: back face lies on ray from origin through front face', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 95 }),
        fc.integer({ min: 0, max: 95 }),
        fc.double({ min: 0.01, max: 1, noNaN: true }),
        fc.double({ min: 0.1, max: 3, noNaN: true }),
        (col, row, d, thicknessFactor) => {
          const dims = { cols: 96, rows: 96 };
          const dist = depthToDistance(d);
          const frontFace = unproject(col, row, dist, dims);
          const { width } = cellFootprint(col, row, dist, dims);
          const thickness = width * thicknessFactor;

          // Compute ray direction: r = p / dist
          const rayDist = Math.sqrt(
            frontFace.x * frontFace.x + frontFace.y * frontFace.y + frontFace.z * frontFace.z
          );
          const rx = frontFace.x / rayDist;
          const ry = frontFace.y / rayDist;
          const rz = frontFace.z / rayDist;

          // Back face = front face + r * thickness
          const backFaceX = frontFace.x + rx * thickness;
          const backFaceY = frontFace.y + ry * thickness;
          const backFaceZ = frontFace.z + rz * thickness;

          // Check back face lies on ray from origin through front face
          const backDist = Math.sqrt(backFaceX * backFaceX + backFaceY * backFaceY + backFaceZ * backFaceZ);
          const backRx = backFaceX / backDist;
          const backRy = backFaceY / backDist;
          const backRz = backFaceZ / backDist;

          // Ray directions should match within tolerance
          expect(Math.abs(backRx - rx)).toBeLessThan(1e-9);
          expect(Math.abs(backRy - ry)).toBeLessThan(1e-9);
          expect(Math.abs(backRz - rz)).toBeLessThan(1e-9);

          // Front face should still project onto its cell (within tolerance)
          const ndcX = ((col + 0.5) / dims.cols) * 2 - 1;
          const ndcY = 1 - ((row + 0.5) / dims.rows) * 2;
          const tan30 = Math.tan((30 * Math.PI) / 180);
          const aspect = dims.cols / dims.rows;
          const tanVAngle = tan30 / aspect;

          const expectedX = ndcX * tan30 * dist;
          const expectedY = ndcY * tanVAngle * dist;

          expect(Math.abs(frontFace.x - expectedX)).toBeLessThan(1e-9);
          expect(Math.abs(frontFace.y - expectedY)).toBeLessThan(1e-9);
          expect(Math.abs(frontFace.z - (-dist))).toBeLessThan(1e-9);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('gridDims returns correct dimensions for landscape', () => {
    const dims = gridDims(1920, 1080);
    expect(dims.cols).toBe(96);
    expect(dims.rows).toBeGreaterThan(0);
    expect(dims.rows).toBeLessThanOrEqual(96);
  });

  it('gridDims returns correct dimensions for portrait', () => {
    const dims = gridDims(1080, 1920);
    expect(dims.rows).toBe(96);
    expect(dims.cols).toBeGreaterThan(0);
    expect(dims.cols).toBeLessThanOrEqual(96);
  });

  it('cameraFovDeg returns valid FOV', () => {
    const dims = { cols: 96, rows: 96 };
    const fov = cameraFovDeg(dims, 16 / 9);
    expect(fov).toBeGreaterThan(0);
    expect(fov).toBeLessThan(180);
  });

  it('depthToDistance maps 0 to max distance', () => {
    const dist = depthToDistance(0);
    expect(dist).toBe(8);
  });

  it('depthToDistance maps 1 to min distance', () => {
    const dist = depthToDistance(1);
    expect(dist).toBeGreaterThanOrEqual(0.9);
    expect(dist).toBeLessThanOrEqual(1);
  });

  it('unproject returns point on ray from origin', () => {
    const dims = { cols: 96, rows: 96 };
    const point = unproject(48, 48, 2, dims);
    expect(point.z).toBe(-2);
    const dist = Math.sqrt(point.x * point.x + point.y * point.y + point.z * point.z);
    expect(Math.abs(dist - 2)).toBeLessThan(0.01);
  });

  it('cellFootprint returns positive dimensions', () => {
    const dims = { cols: 96, rows: 96 };
    const { width, height } = cellFootprint(0, 0, 2, dims);
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
  });
});
