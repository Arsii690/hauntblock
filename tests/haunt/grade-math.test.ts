import { test, expect } from 'vitest';
import * as fc from 'fast-check';
import { gradeHalloween } from '../../src/haunt/grade-math';

test('HF2.1: gradeHalloween outputs stay in 0 to 1', () => {
  fc.assert(
    fc.property(
      fc.float({ min: 0, max: 1, noNaN: true }),
      fc.float({ min: 0, max: 1, noNaN: true }),
      fc.float({ min: 0, max: 1, noNaN: true }),
      (r, g, b) => {
        const [rOut, gOut, bOut] = gradeHalloween(r, g, b);
        return rOut >= 0 && rOut <= 1 && gOut >= 0 && gOut <= 1 && bOut >= 0 && bOut <= 1;
      }
    )
  );
});

test('HF2.2: mid grey 0.5 stays between 0.42 and 0.52 after gradeHalloween', () => {
  const [r, g, b] = gradeHalloween(0.5, 0.5, 0.5);
  const avg = (r + g + b) / 3;
  expect(avg).toBeGreaterThanOrEqual(0.42);
  expect(avg).toBeLessThanOrEqual(0.52);
});
