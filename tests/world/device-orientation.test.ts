import { describe, it, expect, test } from 'vitest';
import * as fc from 'fast-check';
import { deviceOrientationToQuaternion } from '../../src/world/device-orientation';

describe('device-orientation', () => {
  it('returns unit quaternion for (0, 0, 0, 0)', () => {
    const q = deviceOrientationToQuaternion(0, 0, 0, 0);
    const len = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
    expect(len).toBeCloseTo(1, 5);
  });

  it('returns unit quaternion for (0, 90, 0, 0)', () => {
    const q = deviceOrientationToQuaternion(0, 90, 0, 0);
    const len = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
    expect(len).toBeCloseTo(1, 5);
  });

  it('returns identity quaternion when alpha, beta or gamma is null', () => {
    const q1 = deviceOrientationToQuaternion(null, 0, 0, 0);
    expect(q1).toEqual({ x: 0, y: 0, z: 0, w: 1 });
    const q2 = deviceOrientationToQuaternion(0, null, 0, 0);
    expect(q2).toEqual({ x: 0, y: 0, z: 0, w: 1 });
    const q3 = deviceOrientationToQuaternion(0, 0, null, 0);
    expect(q3).toEqual({ x: 0, y: 0, z: 0, w: 1 });
  });

  test('PW8: deviceOrientationToQuaternion returns a unit quaternion', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        fc.double({ min: -90, max: 90, noNaN: true }),
        fc.integer({ min: 0, max: 3 }).map((n) => n * 90),
        (alpha, beta, gamma, screenOrientation) => {
          const q = deviceOrientationToQuaternion(alpha, beta, gamma, screenOrientation);
          const len = q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w;
          expect(Math.abs(len - 1)).toBeLessThan(1e-6);
        }
      ),
      { numRuns: 200 }
    );
  });
});
