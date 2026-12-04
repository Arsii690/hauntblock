// HauntBlock · core · arsii
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { mulberry32, hashSeed } from '../src/core/rng.js';

describe('rng', () => {
  // Property 10
  it('same seed gives the same first 100 numbers, all in [0, 1)', () => {
    fc.assert(
      fc.property(fc.integer({ min: -0x80000000, max: 0xffffffff }), (seed) => {
        const a = mulberry32(seed);
        const b = mulberry32(seed);
        for (let i = 0; i < 100; i++) {
          const x = a();
          expect(x).toBe(b());
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThan(1);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('different seeds give different streams', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    const as = Array.from({ length: 10 }, () => a());
    const bs = Array.from({ length: 10 }, () => b());
    expect(as).not.toEqual(bs);
  });

  it('hashSeed is FNV-1a and returns a uint32', () => {
    expect(hashSeed('')).toBe(0x811c9dc5);
    expect(hashSeed('a')).toBe(0xe40c292c);
    fc.assert(
      fc.property(fc.string(), (s) => {
        const h = hashSeed(s);
        expect(Number.isInteger(h)).toBe(true);
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThanOrEqual(0xffffffff);
        expect(hashSeed(s)).toBe(h);
      }),
      { numRuns: 100 },
    );
  });
});
