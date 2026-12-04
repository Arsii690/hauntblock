// HauntBlock · core · arsii
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  SLASH_LEAN,
  slashX,
  isHaunted,
  splitThrough,
  springStep,
  smoothToward,
  figureEight,
  clamp,
  easeInOutCubic,
} from '../src/core/motion.js';

const RUNS = { numRuns: 100 };
const uv = fc.double({ min: 0, max: 1, noNaN: true });
const aspectArb = fc.double({ min: 0.3, max: 3, noNaN: true });

describe('slash', () => {
  it('SLASH_LEAN matches the contract', () => {
    expect(SLASH_LEAN).toBe(0.42);
  });

  // Property 11
  it('slashX(splitThrough(x, y, a), y, a) equals x', () => {
    fc.assert(
      fc.property(uv, uv, aspectArb, (x, y, a) => {
        expect(Math.abs(slashX(splitThrough(x, y, a), y, a) - x)).toBeLessThanOrEqual(1e-9);
      }),
      RUNS,
    );
  });

  // Property 12
  it('a smaller split keeps a haunted point haunted', () => {
    fc.assert(
      fc.property(
        uv,
        uv,
        aspectArb,
        fc.double({ min: -3, max: 3, noNaN: true }),
        fc.double({ min: -3, max: 3, noNaN: true }),
        (x, y, a, s1, s2) => {
          const lo = Math.min(s1, s2);
          const hi = Math.max(s1, s2);
          if (lo < hi && isHaunted(x, y, hi, a)) {
            expect(isHaunted(x, y, lo, a)).toBe(true);
          }
        },
      ),
      RUNS,
    );
  });

  it('is never haunted when split > 2 and always haunted when split < -1', () => {
    fc.assert(
      fc.property(
        uv,
        uv,
        aspectArb,
        fc.double({ min: 2, max: 10, noNaN: true, minExcluded: true }),
        fc.double({ min: -10, max: -1, noNaN: true, maxExcluded: true }),
        (x, y, a, big, small) => {
          expect(isHaunted(x, y, big, a)).toBe(false);
          expect(isHaunted(x, y, small, a)).toBe(true);
        },
      ),
      RUNS,
    );
  });

  it('a point on the slash is not haunted (strictly right only)', () => {
    expect(isHaunted(0.5, 0.5, 0.5, 1)).toBe(false);
    expect(isHaunted(0.5000001, 0.5, 0.5, 1)).toBe(true);
  });

  it('the slash leans right going up', () => {
    expect(slashX(0.5, 0.5, 1)).toBe(0.5);
    expect(slashX(0.5, 1, 2)).toBeCloseTo(0.5 + (0.5 * SLASH_LEAN) / 2, 12);
    expect(slashX(0.5, 0, 1)).toBeLessThan(slashX(0.5, 1, 1));
  });
});

describe('springStep', () => {
  // Property 13
  it('settles on the target without crossing it', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -100, max: 100, noNaN: true }),
        fc.double({ min: -100, max: 100, noNaN: true }),
        fc.double({ min: 0.001, max: 0.1, noNaN: true }),
        (x0, target, dt) => {
          // At least 200 steps, and at least 3 s of simulated time. With omega 6
          // the remaining distance after T seconds is d * (1 + 6T) * exp(-6T),
          // so 200 steps of 0.001 s (0.2 s) cannot reach 1e-3 from 200 units away.
          const steps = Math.max(200, Math.ceil(3 / dt));
          const side = Math.sign(x0 - target);
          let s = { x: x0, v: 0 };
          let crossed = false;
          for (let i = 0; i < steps; i++) {
            s = springStep(s, target, dt);
            // never on the other side of the target (NaN also counts as a failure)
            if (!((s.x - target) * side >= 0)) crossed = true;
          }
          expect(crossed).toBe(false);
          expect(Math.abs(s.x - target)).toBeLessThanOrEqual(1e-3);
        },
      ),
      RUNS,
    );
  });

  // Property 14
  it('with dt 0 returns an equal, new state', () => {
    fc.assert(
      fc.property(
        fc.record({
          x: fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          v: fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        }),
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        (s, t) => {
          const out = springStep(s, t, 0);
          expect(out).toEqual(s);
          expect(out).not.toBe(s);
        },
      ),
      RUNS,
    );
  });

  it('with negative dt returns a copy of the state', () => {
    const s = { x: 3, v: -2 };
    const out = springStep(s, 10, -0.5);
    expect(out).toEqual(s);
    expect(out).not.toBe(s);
  });

  it('follows the contract formula', () => {
    const s = { x: 2, v: 1 };
    const omega = 6;
    const dt = 0.05;
    const d = s.x - 5;
    const e = Math.exp(-omega * dt);
    const out = springStep(s, 5, dt);
    expect(out.x).toBeCloseTo(5 + (d + (s.v + omega * d) * dt) * e, 12);
    expect(out.v).toBeCloseTo((s.v - omega * (s.v + omega * d) * dt) * e, 12);
  });
});

describe('smoothToward', () => {
  // Property 15
  it('lies between current and target', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1000, max: 1000, noNaN: true }),
        fc.double({ min: -1000, max: 1000, noNaN: true }),
        fc.double({ min: 0, max: 10, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (c, t, dt, r) => {
          const out = smoothToward(c, t, dt, r);
          // one rounding step of slack: c + (t - c) can land an ulp past t
          const slack = 1e-9 * (1 + Math.abs(c) + Math.abs(t));
          expect(out).toBeGreaterThanOrEqual(Math.min(c, t) - slack);
          expect(out).toBeLessThanOrEqual(Math.max(c, t) + slack);
        },
      ),
      RUNS,
    );
  });

  it('does not move for dt <= 0', () => {
    expect(smoothToward(1, 9, 0, 5)).toBe(1);
    expect(smoothToward(1, 9, -3, 5)).toBe(1);
  });
});

describe('figureEight', () => {
  const centre = fc.double({ min: -100, max: 100, noNaN: true });
  const radius = fc.double({ min: 0, max: 50, noNaN: true });
  const time = fc.double({ min: -1000, max: 1000, noNaN: true });

  // Property 16
  it('stays in its box and repeats every 2π', () => {
    fc.assert(
      fc.property(time, centre, centre, centre, radius, radius, radius, (t, cx, cy, cz, rx, ry, rz) => {
        const [x, y, z] = figureEight(t, cx, cy, cz, rx, ry, rz);
        const eps = 1e-9;
        expect(Math.abs(x - cx)).toBeLessThanOrEqual(rx + eps);
        expect(Math.abs(y - cy)).toBeLessThanOrEqual(ry / 2 + eps);
        expect(Math.abs(z - cz)).toBeLessThanOrEqual(rz + eps);

        const [x2, y2, z2] = figureEight(t + 2 * Math.PI, cx, cy, cz, rx, ry, rz);
        expect(Math.abs(x2 - x)).toBeLessThanOrEqual(1e-9);
        expect(Math.abs(y2 - y)).toBeLessThanOrEqual(1e-9);
        expect(Math.abs(z2 - z)).toBeLessThanOrEqual(1e-9);
      }),
      RUNS,
    );
  });

  it('follows the contract formula', () => {
    const [x, y, z] = figureEight(1, 1, 2, 3, 4, 5, 6);
    expect(x).toBeCloseTo(1 + 4 * Math.sin(1), 12);
    expect(y).toBeCloseTo(2 + (5 * Math.sin(2)) / 2, 12);
    expect(z).toBeCloseTo(3 + 6 * Math.cos(1), 12);
  });
});

describe('easeInOutCubic', () => {
  // Property 17
  it('is monotone on 0..1', () => {
    fc.assert(
      fc.property(uv, uv, (a, b) => {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        expect(easeInOutCubic(lo)).toBeLessThanOrEqual(easeInOutCubic(hi));
      }),
      RUNS,
    );
  });

  it('maps 0 to 0, 1 to 1 and 0.5 to 0.5', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBe(0.5);
  });

  it('clamps outside 0..1', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e6, max: 0, noNaN: true }),
        fc.double({ min: 1, max: 1e6, noNaN: true }),
        (below, above) => {
          expect(easeInOutCubic(below)).toBe(0);
          expect(easeInOutCubic(above)).toBe(1);
        },
      ),
      RUNS,
    );
  });

  it('stays within 0..1', () => {
    fc.assert(
      fc.property(fc.double({ min: -10, max: 10, noNaN: true }), (t) => {
        const v = easeInOutCubic(t);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }),
      RUNS,
    );
  });
});

describe('clamp', () => {
  it('keeps values inside [lo, hi]', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        fc.double({ min: -100, max: 100, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (x, lo, span) => {
          const hi = lo + span;
          const c = clamp(x, lo, hi);
          expect(c).toBeGreaterThanOrEqual(lo);
          expect(c).toBeLessThanOrEqual(hi);
          if (x >= lo && x <= hi) expect(c).toBe(x);
        },
      ),
      RUNS,
    );
  });
});
