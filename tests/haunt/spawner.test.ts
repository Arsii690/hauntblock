import { describe, test, expect } from 'vitest';
import * as fc from 'fast-check';
import { nextSpawnTime, canSpawn, pickPortalPosition, pickCreatureType } from '../../src/haunt/spawner';

describe('Spawner', () => {
  test('nextSpawnTime adds 1.0 s', () => {
    expect(nextSpawnTime(0)).toBe(1000);
    expect(nextSpawnTime(5000)).toBe(6000);
  });

  test('canSpawn returns false at 4 creatures', () => {
    expect(canSpawn(0)).toBe(true);
    expect(canSpawn(3)).toBe(true);
    expect(canSpawn(4)).toBe(false);
    expect(canSpawn(5)).toBe(false);
  });

  test('pickPortalPosition always returns valid position or null', () => {
    fc.assert(
      fc.property(
        fc.array(fc.float({ min: 0, max: 1, noNaN: true }), { minLength: 100, maxLength: 100 }),
        fc.integer({ min: 400, max: 1920 }),
        fc.integer({ min: 600, max: 1080 }),
        (randoms, w, h) => {
          let randIndex = 0;
          const rng = () => randoms[randIndex++ % randoms.length];

          const pos = pickPortalPosition(rng, w, h, []);

          if (pos === null) return true;

          // Check bounds
          const minX = w * 0.15;
          const maxX = w * 0.85;
          const minY = h * 0.18;
          const maxY = h * 0.70;

          return pos.x >= minX && pos.x <= maxX && pos.y >= minY && pos.y <= maxY;
        }
      ),
      { numRuns: 50 }
    );
  });

  test('pickPortalPosition respects min distance', () => {
    fc.assert(
      fc.property(
        fc.array(fc.float({ min: 0, max: 1, noNaN: true }), { minLength: 100, maxLength: 100 }),
        fc.integer({ min: 400, max: 1920 }),
        fc.integer({ min: 600, max: 1080 }),
        fc.array(
          fc.record({
            x: fc.float({ min: 0, max: 1920, noNaN: true }),
            y: fc.float({ min: 0, max: 1080, noNaN: true }),
          }),
          { maxLength: 5 }
        ),
        (randoms, w, h, taken) => {
          let randIndex = 0;
          const rng = () => randoms[randIndex++ % randoms.length];

          const pos = pickPortalPosition(rng, w, h, taken);

          if (pos === null) return true;

          // Check distance from all taken points
          for (const point of taken) {
            const dist = Math.hypot(pos.x - point.x, pos.y - point.y);
            if (dist < 90) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });

  test('pickPortalPosition returns null after 20 failed tries', () => {
    // Fill the whole valid area with taken points
    const w = 1000;
    const h = 800;
    const taken: Array<{ x: number; y: number }> = [];
    
    // Create a grid of taken points covering the entire valid area
    for (let x = w * 0.15; x < w * 0.85; x += 50) {
      for (let y = h * 0.18; y < h * 0.70; y += 50) {
        taken.push({ x, y });
      }
    }

    let randIndex = 0;
    const randoms = Array(100).fill(0).map(() => Math.random());
    const rng = () => randoms[randIndex++ % randoms.length];

    const pos = pickPortalPosition(rng, w, h, taken);

    // Should return null since all positions are blocked
    expect(pos).toBe(null);
  });

  test('pickCreatureType returns valid types with correct weights', () => {
    const counts: Record<string, number> = {
      ghost: 0,
      bat: 0,
      miniSkeleton: 0,
      vampire: 0,
      pumpkinImp: 0,
      gloomling: 0,
      lanternMoth: 0,
    };

    // Run many iterations
    const iterations = 10000;
    for (let i = 0; i < iterations; i++) {
      const type = pickCreatureType(Math.random);
      counts[type]++;
    }

    // Check rough proportions (allowing 5% tolerance)
    const tolerance = 0.05;
    expect(counts.ghost / iterations).toBeCloseTo(0.25, 1);
    expect(counts.bat / iterations).toBeCloseTo(0.20, 1);
    expect(counts.miniSkeleton / iterations).toBeCloseTo(0.15, 1);
    expect(counts.vampire / iterations).toBeCloseTo(0.15, 1);
    expect(counts.pumpkinImp / iterations).toBeCloseTo(0.10, 1);
    expect(counts.gloomling / iterations).toBeCloseTo(0.10, 1);
    expect(counts.lanternMoth / iterations).toBeCloseTo(0.05, 1);
  });

  test('pickCreatureType property: always returns valid type', () => {
    fc.assert(
      fc.property(fc.float({ min: 0, max: 1, noNaN: true }), (r) => {
        const type = pickCreatureType(() => r);
        const validTypes = ['ghost', 'bat', 'miniSkeleton', 'vampire', 'pumpkinImp', 'gloomling', 'lanternMoth'];
        return validTypes.includes(type);
      })
    );
  });
});
