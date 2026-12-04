// HauntBlock · core · arsii
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  SIGIL_N,
  SIGIL_SIZE,
  SIGIL_HALF_DIAGONAL,
  pathLength,
  resample,
  centroid,
  indicativeAngle,
  rotateBy,
  scaleToSquare,
  translateToOrigin,
  normalize,
  pathDistance,
  distanceAtBestAngle,
  makeTemplate,
  recognize,
  sigilStrokes,
  sigilTemplates,
} from '../src/core/sigil.js';

const RUNS = { numRuns: 100 };
const SLOW_RUNS = { numRuns: 50 };

const coord = (limit) => fc.double({ min: -limit, max: limit, noNaN: true });
const pointArb = (limit) => fc.record({ x: coord(limit), y: coord(limit) });

/** Moves the second point away from the first when the polyline is too short, so its length is > 1. */
function longer(points) {
  if (pathLength(points) > 1) return points;
  const copy = points.map((p) => ({ ...p }));
  copy[1] = { x: copy[0].x + 2, y: copy[0].y };
  return copy;
}

const polylineArb = fc
  .array(pointArb(100), { minLength: 2, maxLength: 30 })
  .map(longer);

/** Every built-in stroke as [name, stroke]. */
const allStrokes = Object.entries(sigilStrokes()).flatMap(([name, list]) =>
  list.map((stroke) => [name, stroke]),
);
const strokeArb = fc.constantFrom(...allStrokes);

/** Distance from point p to segment a-b. */
function distToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

describe('constants', () => {
  it('match the contract', () => {
    expect(SIGIL_N).toBe(64);
    expect(SIGIL_SIZE).toBe(250);
    expect(SIGIL_HALF_DIAGONAL).toBeCloseTo(0.5 * Math.sqrt(2 * 250 ** 2), 12);
  });
});

describe('sigil strokes', () => {
  it('have the shapes the contract lists', () => {
    const strokes = sigilStrokes();
    expect(strokes.circle).toHaveLength(2);
    expect(strokes.circle[0]).toHaveLength(48);
    expect(strokes.zigzag).toHaveLength(6);
    expect(strokes.zigzag[0]).toHaveLength(31); // 3 segments, 10 points each, plus the last vertex
    expect(strokes.zigzag[1]).toHaveLength(31);
    expect(strokes.zigzag[2]).toHaveLength(41);
    expect(strokes.eight).toHaveLength(4);
    expect(strokes.eight[0]).toHaveLength(64);
    expect(sigilTemplates()).toHaveLength(12);
  });
});

describe('resample', () => {
  // Property 18
  it('returns n points, keeps both ends, and spaces them along the path', () => {
    fc.assert(
      fc.property(polylineArb, fc.integer({ min: 2, max: 128 }), (points, n) => {
        const out = resample(points, n);
        const total = pathLength(points);
        const spacing = total / (n - 1);
        expect(out).toHaveLength(n);
        const first = points[0];
        const last = points[points.length - 1];
        expect(Math.abs(out[0].x - first.x)).toBeLessThanOrEqual(1e-6);
        expect(Math.abs(out[0].y - first.y)).toBeLessThanOrEqual(1e-6);
        expect(Math.abs(out[n - 1].x - last.x)).toBeLessThanOrEqual(1e-6);
        expect(Math.abs(out[n - 1].y - last.y)).toBeLessThanOrEqual(1e-6);
        for (let i = 1; i < n; i++) {
          // A corner between two neighbours makes the straight gap shorter than the path gap.
          const gap = Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y);
          expect(gap).toBeLessThanOrEqual(spacing * (1 + 1e-6));
        }
        // Every point lies on the input path.
        for (const q of out) {
          let nearest = Infinity;
          for (let i = 1; i < points.length; i++) {
            nearest = Math.min(nearest, distToSegment(q, points[i - 1], points[i]));
          }
          expect(nearest).toBeLessThanOrEqual(1e-6);
        }
      }),
      RUNS,
    );
  });

  // Property 18, exact form: on a path with no corners the gap is the spacing.
  it('makes every gap pathLength / (n - 1) on a straight path', () => {
    fc.assert(
      fc.property(
        pointArb(100),
        fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
        fc.array(fc.double({ min: 0, max: 50, noNaN: true }), { minLength: 1, maxLength: 29 }),
        fc.integer({ min: 2, max: 128 }),
        (start, angle, steps, n) => {
          // Steps go the same way along one line; the first step is at least 2, so the length is > 1.
          let run = 0;
          const points = [{ x: start.x, y: start.y }];
          [2 + steps[0], ...steps.slice(1)].forEach((s) => {
            run += s;
            points.push({ x: start.x + run * Math.cos(angle), y: start.y + run * Math.sin(angle) });
          });
          const total = pathLength(points);
          expect(total).toBeGreaterThan(1);
          const spacing = total / (n - 1);
          const out = resample(points, n);
          expect(out).toHaveLength(n);
          for (let i = 1; i < n; i++) {
            const gap = Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y);
            expect(Math.abs(gap - spacing)).toBeLessThanOrEqual(1e-6 * spacing);
          }
        },
      ),
      RUNS,
    );
  });
});

describe('recognize', () => {
  const templates = sigilTemplates();
  const names = new Set(templates.map((t) => t.name));

  // Property 19
  it('gives the same answer after translating, scaling and rotating the stroke', () => {
    fc.assert(
      fc.property(
        strokeArb,
        coord(1000),
        coord(1000),
        fc.double({ min: 0.2, max: 5, noNaN: true }),
        fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
        ([, stroke], dx, dy, scale, angle) => {
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const moved = stroke.map((p) => ({
            x: scale * (p.x * cos - p.y * sin) + dx,
            y: scale * (p.x * sin + p.y * cos) + dy,
          }));
          const before = recognize(stroke, templates);
          const after = recognize(moved, templates);
          expect(after.name).toBe(before.name);
          expect(Math.abs(after.score - before.score)).toBeLessThan(1e-3);
        },
      ),
      SLOW_RUNS,
    );
  });

  // Property 20
  it('knows every built-in stroke as its own sigil', () => {
    for (const [name, stroke] of allStrokes) {
      const result = recognize(stroke, templates);
      expect(result.name).toBe(name);
      expect(result.score).toBeGreaterThan(0.95);
    }
  });

  // Property 21
  it('keeps the score in 0..1 and names a known sigil', () => {
    fc.assert(
      fc.property(fc.array(pointArb(1000), { minLength: 2, maxLength: 40 }), (points) => {
        const result = recognize(points, templates);
        expect(Number.isFinite(result.score)).toBe(true);
        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(1);
        if (pathLength(points) >= 1e-6) {
          expect(names.has(result.name)).toBe(true);
        } else {
          // Shorter than 1e-6 counts as no stroke.
          expect(result).toEqual({ name: null, score: 0 });
        }
      }),
      RUNS,
    );
  });

  // Property 22
  it('gives { name: null, score: 0 } for degenerate strokes', () => {
    const none = { name: null, score: 0 };
    expect(recognize([], templates)).toEqual(none);
    fc.assert(
      fc.property(pointArb(1000), fc.integer({ min: 1, max: 40 }), (p, copies) => {
        expect(recognize([{ ...p }], templates)).toEqual(none);
        const same = Array.from({ length: copies }, () => ({ ...p }));
        expect(recognize(same, templates)).toEqual(none);
      }),
      RUNS,
    );
  });

  it('gives { name: null, score: 0 } when there are no templates', () => {
    const stroke = sigilStrokes().circle[0];
    expect(recognize(stroke, [])).toEqual({ name: null, score: 0 });
  });
});

describe('degenerate input to the helpers', () => {
  it('does not throw or return NaN', () => {
    const one = [{ x: 3, y: 4 }];
    expect(resample([], 8)).toEqual([]);
    expect(resample(one, 8)).toEqual(Array.from({ length: 8 }, () => ({ x: 3, y: 4 })));
    const same = Array.from({ length: 5 }, () => ({ x: 1, y: 2 }));
    expect(resample(same, 6)).toEqual(Array.from({ length: 6 }, () => ({ x: 1, y: 2 })));
    expect(pathLength(one)).toBe(0);
    expect(centroid([])).toEqual({ x: 0, y: 0 });
    for (const stroke of [[], one, same]) {
      for (const p of normalize(stroke)) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      }
    }
  });

  it('normalize gives SIGIL_N points in a centred square', () => {
    fc.assert(
      fc.property(polylineArb, (points) => {
        const out = normalize(points);
        expect(out).toHaveLength(SIGIL_N);
        // The centroid is subtracted after scaling, so the rounding error grows with the scaled
        // coordinates (a nearly flat stroke is stretched a lot).
        const resampled = resample(points, SIGIL_N);
        const scaled = scaleToSquare(rotateBy(resampled, -indicativeAngle(resampled)));
        const biggest = Math.max(...scaled.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
        const c = centroid(out);
        expect(Math.abs(c.x)).toBeLessThanOrEqual(1e-13 * (1 + biggest));
        expect(Math.abs(c.y)).toBeLessThanOrEqual(1e-13 * (1 + biggest));
      }),
      RUNS,
    );
  });
});

describe('purity', () => {
  // Property 23
  it('no function mutates its input', () => {
    const pointsArb = fc.array(pointArb(1000), { minLength: 0, maxLength: 30 });
    fc.assert(
      fc.property(
        pointsArb,
        pointsArb,
        fc.double({ min: -10, max: 10, noNaN: true }),
        fc.integer({ min: 1, max: 100 }),
        (a, b, angle, n) => {
          const templates = [makeTemplate('t', b), ...sigilTemplates().slice(0, 2)];
          const template = { name: 'x', points: b };
          const inputs = { a, b, template, templates };
          const snapshot = structuredClone(inputs);
          pathLength(a);
          resample(a, n);
          centroid(a);
          indicativeAngle(a);
          rotateBy(a, angle);
          scaleToSquare(a);
          scaleToSquare(a, n);
          translateToOrigin(a);
          normalize(a);
          pathDistance(a, b);
          distanceAtBestAngle(a, template);
          makeTemplate('t', a);
          recognize(a, templates);
          expect(inputs).toEqual(snapshot);
        },
      ),
      RUNS,
    );
  });

  it('sigilStrokes and sigilTemplates return fresh data each call', () => {
    const first = sigilStrokes();
    const snapshot = structuredClone(first);
    first.circle[0][0].x = 999;
    first.circle.length = 0;
    expect(sigilStrokes()).toEqual(snapshot);
    expect(sigilTemplates()).toEqual(sigilTemplates());
  });
});
