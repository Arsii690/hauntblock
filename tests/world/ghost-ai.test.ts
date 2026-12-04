import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  chooseWanderTarget,
  fleeDirection,
  ghostRegion,
  isInFreeSpace,
  GhostRegion,
} from '../../src/world/ghost-ai';
import type { TerrainBlock } from '../../src/world/terrain-builder';

describe('ghost-ai', () => {
  const arbPosition = fc
    .record({
      x: fc.double({ min: -5, max: 5, noNaN: true }),
      y: fc.double({ min: -2, max: 2, noNaN: true }),
      z: fc.double({ min: -5, max: 0, noNaN: true }),
    })
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));

  const arbTerrainBlock = fc.record({
    position: arbPosition,
    size: fc.record({
      x: fc.constant(0.1),
      y: fc.constant(0.1),
      z: fc.constant(0.1),
    }),
    color: fc.record({
      r: fc.double({ min: 0, max: 1 }),
      g: fc.double({ min: 0, max: 1 }),
      b: fc.double({ min: 0, max: 1 }),
    }),
    cellIndex: fc.nat(),
    frontFace: arbPosition,
    backFace: arbPosition,
  });

  const arbRegion: fc.Arbitrary<GhostRegion> = fc
    .record({
      minX: fc.double({ min: -5, max: -0.5, noNaN: true }),
      maxX: fc.double({ min: 0.5, max: 5, noNaN: true }),
      minY: fc.double({ min: -2, max: -0.1, noNaN: true }),
      maxY: fc.double({ min: 0.1, max: 2, noNaN: true }),
      minZ: fc.double({ min: -5, max: -2.0, noNaN: true }),
      maxZ: fc.double({ min: -1.9, max: -0.5, noNaN: true }),
    })
    .filter((r) => r.minX < r.maxX && r.minY < r.maxY && r.minZ < r.maxZ);

  describe('ghostRegion', () => {
    it('computes region from median depth', () => {
      const blocks: TerrainBlock[] = [
        {
          position: { x: 0, y: 0, z: -2 },
          size: { x: 0.1, y: 0.1, z: 0.1 },
          color: { r: 0.5, g: 0.5, b: 0.5 },
          cellIndex: 0,
          frontFace: { x: 0, y: 0, z: -2 },
          backFace: { x: 0, y: 0, z: -2.1 },
        },
        {
          position: { x: 0, y: 0, z: -3 },
          size: { x: 0.1, y: 0.1, z: 0.1 },
          color: { r: 0.5, g: 0.5, b: 0.5 },
          cellIndex: 1,
          frontFace: { x: 0, y: 0, z: -3 },
          backFace: { x: 0, y: 0, z: -3.1 },
        },
        {
          position: { x: 0, y: 0, z: -4 },
          size: { x: 0.1, y: 0.1, z: 0.1 },
          color: { r: 0.5, g: 0.5, b: 0.5 },
          cellIndex: 2,
          frontFace: { x: 0, y: 0, z: -4 },
          backFace: { x: 0, y: 0, z: -4.1 },
        },
      ];

      const region = ghostRegion(blocks);

      // Median depth is 3, so minZ = max(-4.0, min(-2.4, -0.85 * 3)) = max(-4.0, -2.55) = -2.55
      expect(region.minZ).toBe(Math.max(-4.0, Math.min(-2.4, -0.85 * 3)));
      expect(region.maxZ).toBe(-1.8);
      expect(region.minY).toBe(-0.5);
      expect(region.maxY).toBe(0.4);

      const halfAngle = (30 * Math.PI) / 180;
      const expectedExtent = Math.tan(halfAngle) * 0.8 * Math.abs(region.minZ);
      expect(region.minX).toBeCloseTo(-expectedExtent, 5);
      expect(region.maxX).toBeCloseTo(expectedExtent, 5);
    });
  });

  describe('isInFreeSpace', () => {
    it('rejects points outside region', () => {
      const region: GhostRegion = {
        minX: -2,
        maxX: 2,
        minY: -0.5,
        maxY: 0.4,
        minZ: -3,
        maxZ: -1.8,
      };

      expect(isInFreeSpace({ x: -2.1, y: 0, z: -2 }, [], region)).toBe(false);
      expect(isInFreeSpace({ x: 2.1, y: 0, z: -2 }, [], region)).toBe(false);
      expect(isInFreeSpace({ x: 0, y: -0.6, z: -2 }, [], region)).toBe(false);
      expect(isInFreeSpace({ x: 0, y: 0.5, z: -2 }, [], region)).toBe(false);
      expect(isInFreeSpace({ x: 0, y: 0, z: -3.1 }, [], region)).toBe(false);
      expect(isInFreeSpace({ x: 0, y: 0, z: -1.7 }, [], region)).toBe(false);
    });

    it('accepts points inside region away from terrain', () => {
      const region: GhostRegion = {
        minX: -2,
        maxX: 2,
        minY: -0.5,
        maxY: 0.4,
        minZ: -3,
        maxZ: -1.8,
      };

      const blocks: TerrainBlock[] = [
        {
          position: { x: 1, y: 0, z: -2 },
          size: { x: 0.1, y: 0.1, z: 0.1 },
          color: { r: 0.5, g: 0.5, b: 0.5 },
          cellIndex: 0,
          frontFace: { x: 1, y: 0, z: -2 },
          backFace: { x: 1, y: 0, z: -2.1 },
        },
      ];

      expect(isInFreeSpace({ x: -1, y: 0, z: -2 }, blocks, region)).toBe(true);
      expect(isInFreeSpace({ x: 1, y: 0, z: -2 }, blocks, region)).toBe(false);
    });
  });

  describe('PW-GHOST-1: wander targets lie inside region', () => {
    it('every wander target is inside region', () => {
      fc.assert(
        fc.property(
          arbPosition,
          fc.array(arbTerrainBlock, { minLength: 1, maxLength: 50 }),
          arbRegion,
          fc.nat(),
          (position, blocksData, region, seed) => {
            let counter = 0;
            const random = (): number => {
              counter++;
              return ((seed + counter) * 9301 + 49297) % 233280 / 233280;
            };

            const target = chooseWanderTarget(position, blocksData, region, random);

            expect(target.x).toBeGreaterThanOrEqual(region.minX);
            expect(target.x).toBeLessThanOrEqual(region.maxX);
            expect(target.y).toBeGreaterThanOrEqual(region.minY);
            expect(target.y).toBeLessThanOrEqual(region.maxY);
            expect(target.z).toBeGreaterThanOrEqual(region.minZ);
            expect(target.z).toBeLessThanOrEqual(region.maxZ);
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('PW-GHOST-2: flee targets lie inside region and move away', () => {
    it('every flee target is inside region and not closer to player', () => {
      fc.assert(
        fc.property(
          arbPosition,
          arbPosition,
          fc.array(arbTerrainBlock, { minLength: 1, maxLength: 50 }),
          arbRegion,
          fc.nat(),
          (position, player, blocksData, region, seed) => {
            // Skip if position and player are too close
            const dx = position.x - player.x;
            const dy = position.y - player.y;
            const dz = position.z - player.z;
            const initialDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (initialDist < 0.01) return;

            // Skip if initial position is outside region
            if (
              position.x < region.minX ||
              position.x > region.maxX ||
              position.y < region.minY ||
              position.y > region.maxY ||
              position.z < region.minZ ||
              position.z > region.maxZ
            ) {
              return;
            }

            let counter = 0;
            const random = (): number => {
              counter++;
              return ((seed + counter) * 9301 + 49297) % 233280 / 233280;
            };

            const target = fleeDirection(position, player, blocksData, region, random);

            // Check target is inside region
            expect(target.x).toBeGreaterThanOrEqual(region.minX);
            expect(target.x).toBeLessThanOrEqual(region.maxX);
            expect(target.y).toBeGreaterThanOrEqual(region.minY);
            expect(target.y).toBeLessThanOrEqual(region.maxY);
            expect(target.z).toBeGreaterThanOrEqual(region.minZ);
            expect(target.z).toBeLessThanOrEqual(region.maxZ);

            // Check target is not closer to player (with floating-point tolerance)
            const targetDx = target.x - player.x;
            const targetDy = target.y - player.y;
            const targetDz = target.z - player.z;
            const targetDist = Math.sqrt(
              targetDx * targetDx + targetDy * targetDy + targetDz * targetDz
            );

            // Allow small tolerance for floating-point errors
            expect(targetDist).toBeGreaterThanOrEqual(initialDist - 0.001);
          }
        ),
        { numRuns: 200 }
      );
    });
  });
});
