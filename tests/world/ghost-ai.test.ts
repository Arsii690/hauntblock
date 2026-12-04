import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { chooseWanderTarget, fleeDirection, isInFreeSpace } from '../../src/world/ghost-ai';
import type { TerrainBlock } from '../../src/world/terrain-builder';

describe('ghost-ai', () => {
  describe('isInFreeSpace', () => {
    it('returns true for a point inside bounds and far from blocks', () => {
      const point = { x: 0, y: 1.5, z: -1 };
      const blocks: TerrainBlock[] = [];
      expect(isInFreeSpace(point, blocks)).toBe(true);
    });

    it('returns false for a point outside X bounds', () => {
      const point = { x: 4, y: 1.5, z: -1 };
      const blocks: TerrainBlock[] = [];
      expect(isInFreeSpace(point, blocks)).toBe(false);
    });

    it('returns false for a point outside Y bounds', () => {
      const point = { x: 0, y: 3, z: -1 };
      const blocks: TerrainBlock[] = [];
      expect(isInFreeSpace(point, blocks)).toBe(false);
    });

    it('returns false for a point outside Z bounds', () => {
      const point = { x: 0, y: 1.5, z: 2 };
      const blocks: TerrainBlock[] = [];
      expect(isInFreeSpace(point, blocks)).toBe(false);
    });

    it('returns false for a point too close to a terrain block', () => {
      const point = { x: 0, y: 1.5, z: -1 };
      const blocks: TerrainBlock[] = [
        {
          position: { x: 0, y: 1.5, z: -1.3 },
          size: { x: 0.1, y: 0.1, z: 0.1 },
          color: { r: 0.5, g: 0.5, b: 0.5 },
          cellIndex: 0,
        },
      ];
      expect(isInFreeSpace(point, blocks)).toBe(false);
    });

    it('returns true for a point exactly 0.5 m from a block', () => {
      const point = { x: 0, y: 1.5, z: -1 };
      const blocks: TerrainBlock[] = [
        {
          position: { x: 0, y: 1.5, z: -1.5 },
          size: { x: 0.1, y: 0.1, z: 0.1 },
          color: { r: 0.5, g: 0.5, b: 0.5 },
          cellIndex: 0,
        },
      ];
      expect(isInFreeSpace(point, blocks)).toBe(true);
    });
  });

  describe('chooseWanderTarget', () => {
    it('returns a point in free space when one is available', () => {
      const position = { x: 0, y: 1, z: 0 };
      const blocks: TerrainBlock[] = [];
      let calls = 0;
      const random = (): number => {
        calls++;
        return 0.5;
      };
      
      const target = chooseWanderTarget(position, blocks, random);
      expect(isInFreeSpace(target, blocks)).toBe(true);
    });

    it('returns the original position when no valid point is found', () => {
      const position = { x: 0, y: 1, z: 0 };
      const blocks: TerrainBlock[] = [];
      let calls = 0;
      const random = (): number => {
        calls++;
        return calls % 2 === 0 ? 1.5 : -0.5; // Always out of bounds
      };
      
      const target = chooseWanderTarget(position, blocks, random);
      expect(target).toEqual(position);
    });
  });

  describe('fleeDirection', () => {
    it('returns a point away from the player', () => {
      const position = { x: 1, y: 1, z: 0 };
      const player = { x: 0, y: 1, z: 0 };
      const blocks: TerrainBlock[] = [];
      const random = (): number => 0.5;
      
      const target = fleeDirection(position, player, blocks, random);
      const toTarget = { x: target.x - position.x, y: target.y - position.y, z: target.z - position.z };
      const awayFromPlayer = { x: position.x - player.x, y: position.y - player.y, z: position.z - player.z };
      const dot = toTarget.x * awayFromPlayer.x + toTarget.y * awayFromPlayer.y + toTarget.z * awayFromPlayer.z;
      
      expect(dot).toBeGreaterThanOrEqual(-1e-6);
    });

    it('returns the original position when ghost and player are at the same location', () => {
      const position = { x: 0, y: 1, z: 0 };
      const player = { x: 0, y: 1, z: 0 };
      const blocks: TerrainBlock[] = [];
      const random = (): number => 0.5;
      
      const target = fleeDirection(position, player, blocks, random);
      expect(target).toEqual(position);
    });

    it('returns the original position when no valid flee point is found', () => {
      const position = { x: 0, y: 1, z: 0 };
      const player = { x: 1, y: 1, z: 0 };
      const blocks: TerrainBlock[] = [];
      let calls = 0;
      const random = (): number => {
        calls++;
        return 10; // Always far outside bounds
      };
      
      const target = fleeDirection(position, player, blocks, random);
      expect(target).toEqual(position);
    });
  });

  describe('PW11: chooseWanderTarget returns a point in the free space', () => {
    it('property test', () => {
      fc.assert(
        fc.property(
          fc.record({
            x: fc.float({ min: -3, max: 3, noNaN: true }),
            y: fc.float({ min: Math.fround(0.5), max: Math.fround(2.5), noNaN: true }),
            z: fc.float({ min: -3, max: 1, noNaN: true }),
          }),
          fc.array(
            fc.record({
              position: fc.record({
                x: fc.float({ min: -5, max: 5, noNaN: true }),
                y: fc.float({ min: -1, max: 4, noNaN: true }),
                z: fc.float({ min: -5, max: 3, noNaN: true }),
              }),
              size: fc.record({
                x: fc.float({ min: Math.fround(0.01), max: Math.fround(0.5), noNaN: true }),
                y: fc.float({ min: Math.fround(0.01), max: Math.fround(0.5), noNaN: true }),
                z: fc.float({ min: Math.fround(0.01), max: Math.fround(0.5), noNaN: true }),
              }),
              color: fc.record({
                r: fc.float({ min: 0, max: 1, noNaN: true }),
                g: fc.float({ min: 0, max: 1, noNaN: true }),
                b: fc.float({ min: 0, max: 1, noNaN: true }),
              }),
              cellIndex: fc.nat(),
            }),
            { maxLength: 20 }
          ),
          fc.nat(),
          (position, blocks, seed) => {
            let state = seed;
            const random = (): number => {
              state = (state * 1103515245 + 12345) >>> 0;
              return (state % 1000000) / 1000000;
            };
            
            const target = chooseWanderTarget(position, blocks, random);
            
            return isInFreeSpace(target, blocks) || (
              target.x === position.x &&
              target.y === position.y &&
              target.z === position.z
            );
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('PW12: fleeDirection returns a point away from the player', () => {
    it('property test', () => {
      fc.assert(
        fc.property(
          fc.record({
            x: fc.float({ min: -3, max: 3, noNaN: true }),
            y: fc.float({ min: Math.fround(0.5), max: Math.fround(2.5), noNaN: true }),
            z: fc.float({ min: -3, max: 1, noNaN: true }),
          }),
          fc.record({
            x: fc.float({ min: -4, max: 4, noNaN: true }),
            y: fc.float({ min: 0, max: 3, noNaN: true }),
            z: fc.float({ min: -4, max: 2, noNaN: true }),
          }),
          fc.array(
            fc.record({
              position: fc.record({
                x: fc.float({ min: -5, max: 5, noNaN: true }),
                y: fc.float({ min: -1, max: 4, noNaN: true }),
                z: fc.float({ min: -5, max: 3, noNaN: true }),
              }),
              size: fc.record({
                x: fc.float({ min: Math.fround(0.01), max: Math.fround(0.5), noNaN: true }),
                y: fc.float({ min: Math.fround(0.01), max: Math.fround(0.5), noNaN: true }),
                z: fc.float({ min: Math.fround(0.01), max: Math.fround(0.5), noNaN: true }),
              }),
              color: fc.record({
                r: fc.float({ min: 0, max: 1, noNaN: true }),
                g: fc.float({ min: 0, max: 1, noNaN: true }),
                b: fc.float({ min: 0, max: 1, noNaN: true }),
              }),
              cellIndex: fc.nat(),
            }),
            { maxLength: 20 }
          ),
          fc.nat(),
          (position, player, blocks, seed) => {
            let state = seed;
            const random = (): number => {
              state = (state * 1103515245 + 12345) >>> 0;
              return (state % 1000000) / 1000000;
            };
            
            const target = fleeDirection(position, player, blocks, random);
            
            const toTargetX = target.x - position.x;
            const toTargetY = target.y - position.y;
            const toTargetZ = target.z - position.z;
            
            const awayX = position.x - player.x;
            const awayY = position.y - player.y;
            const awayZ = position.z - player.z;
            
            const dot = toTargetX * awayX + toTargetY * awayY + toTargetZ * awayZ;
            
            return dot >= -1e-6 || (
              target.x === position.x &&
              target.y === position.y &&
              target.z === position.z
            );
          }
        ),
        { numRuns: 200 }
      );
    });
  });
});
