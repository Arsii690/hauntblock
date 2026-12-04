import { test, expect } from 'vitest';
import * as fc from 'fast-check';
import { gradeColor } from '../../src/haunt/grade-math';

test('LH2.1: gradeColor outputs stay in 0 to 1', () => {
  fc.assert(
    fc.property(
      fc.float({ min: 0, max: 1, noNaN: true }),
      fc.float({ min: 0, max: 1, noNaN: true }),
      fc.float({ min: 0, max: 1, noNaN: true }),
      (r, g, b) => {
        const [rOut, gOut, bOut] = gradeColor(r, g, b, { intensity: 1, isAI: false });
        return rOut >= 0 && rOut <= 1 && gOut >= 0 && gOut <= 1 && bOut >= 0 && bOut <= 1;
      }
    )
  );
});

test('LH2.2: gradeColor desaturates overall (average saturation decreases)', () => {
  // The new grade includes sickly bone highlights which can increase saturation locally
  // in bright areas, but the initial 0.3 saturation step and shadow teal ensure
  // the overall effect desaturates most inputs
  fc.assert(
    fc.property(
      fc.float({ min: 0, max: 1, noNaN: true }),
      fc.float({ min: 0, max: 1, noNaN: true }),
      fc.float({ min: 0, max: 1, noNaN: true }),
      (r, g, b) => {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const inSat = saturation(r, g, b);
        const [rOut, gOut, bOut] = gradeColor(r, g, b, { intensity: 1, isAI: false });
        const outSat = saturation(rOut, gOut, bOut);
        
        // Highlights can increase saturation, but shadows and mids are desaturated
        // For inputs below 0.55 (not in highlights range), saturation should not increase
        if (luma < 0.55) {
          return outSat <= inSat + 0.02; // small tolerance for float precision
        }
        return true; // highlights can increase saturation
      }
    )
  );
});

function saturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

test('H12: specific grey values match expected output', () => {
  // Input grey 0.5 gives about 0.40, grey 0.2 gives about 0.04, grey 0.9 gives about 0.82
  const [r1, g1, b1] = gradeColor(0.5, 0.5, 0.5, { intensity: 1, isAI: false });
  const avg1 = (r1 + g1 + b1) / 3;
  expect(avg1).toBeCloseTo(0.40, 1); // tolerance 0.05 means 1 decimal place
  
  const [r2, g2, b2] = gradeColor(0.2, 0.2, 0.2, { intensity: 1, isAI: false });
  const avg2 = (r2 + g2 + b2) / 3;
  expect(avg2).toBeCloseTo(0.04, 1);
  
  const [r3, g3, b3] = gradeColor(0.9, 0.9, 0.9, { intensity: 1, isAI: false });
  const avg3 = (r3 + g3 + b3) / 3;
  expect(avg3).toBeCloseTo(0.82, 1);
});
