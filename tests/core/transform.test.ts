import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { multiply, invertRigid, transformPoint, transformDirection, anchorOffset, gridPoseFrom, yawPose } from '../../src/core/transform';
import { Vec3 } from '../../src/core/types';

describe('transform', () => {
  describe('multiply', () => {
    it('applies b first, then a', () => {
      // T = translate 1 along X
      const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1];
      // R = rotate 90 degrees around Y (counterclockwise when viewed from +Y)
      // This maps (1, 0, 0) -> (0, 0, -1)
      const R = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1];

      const result = multiply(T, R);

      // T * R: rotate then translate
      // R = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, ...]
      // R column 0 = (0, 0, 1), so R rotates +X to +Z
      // But wait - that's wrong! Column 0 of R is (0, 0, 1), so:
      // R * (1, 0, 0) = (0, 0, 1)
      // T * (0, 0, 1) = (1, 0, 1)
      // 
      // Actually let me trace: R[0]=0, R[4]=0, R[8]=1 (column 0)
      // So R * (1, 0, 0) = (0*1 + 0*0 + 1*0, ...) = (0, 0, 0)? No!
      // transformPoint uses: x' = m[0]*x + m[4]*y + m[8]*z + m[12]
      // For p=(1,0,0): x' = 0*1 + 0*0 + 1*0 + 0 = 0
      // y' = 0*1 + 1*0 + 0*0 + 0 = 0
      // z' = -1*1 + 0*0 + 0*0 + 0 = -1
      // So (1,0,0) -> (0,0,-1), then T -> (1,0,-1)
      const p: Vec3 = { x: 1, y: 0, z: 0 };
      const transformed = transformPoint(result, p);
      
      expect(transformed.x).toBe(1);
      expect(transformed.y).toBe(0);
      expect(transformed.z).toBe(-1);
    });

    it('transformPoint(multiply(T, R), p) equals transformPoint(T, transformPoint(R, p))', () => {
      const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1];
      const R = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1];
      const p: Vec3 = { x: 1, y: 0, z: 0 };

      const combined = multiply(T, R);
      const direct = transformPoint(combined, p);
      const via = transformPoint(T, transformPoint(R, p));

      expect(direct.x).toBeCloseTo(via.x, 9);
      expect(direct.y).toBeCloseTo(via.y, 9);
      expect(direct.z).toBeCloseTo(via.z, 9);
    });
  });

  describe('invertRigid', () => {
    it('inverts a translation', () => {
      const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1];
      const inv = invertRigid(T);

      // T * inv should be identity
      const result = multiply(T, inv);
      for (let i = 0; i < 16; i++) {
        const expected = i % 5 === 0 ? 1 : 0; // diagonal is 1
        expect(result[i]).toBeCloseTo(expected, 9);
      }
    });

    it('inverts a rotation', () => {
      // R = rotate 90 degrees around Y
      const R = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1];
      const inv = invertRigid(R);

      // R * inv should be identity
      const result = multiply(R, inv);
      for (let i = 0; i < 16; i++) {
        const expected = i % 5 === 0 ? 1 : 0;
        expect(result[i]).toBeCloseTo(expected, 9);
      }
    });
  });

  describe('transformPoint', () => {
    it('with T (translate 1m along +X) and R (90 degrees around +Y), transformPoint gives (1, 0, -1)', () => {
      // T = translate 1 along X
      const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1];
      // R = rotate 90 degrees around Y (counterclockwise when looking from +Y)
      const R = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1];

      const TR = multiply(T, R);

      // Point (1, 0, 0):
      // After R: (1, 0, 0) -> (0, 0, -1)
      // After T: (0, 0, -1) + (1, 0, 0) = (1, 0, -1)
      const p: Vec3 = { x: 1, y: 0, z: 0 };
      const result = transformPoint(TR, p);

      expect(result.x).toBeCloseTo(1, 9);
      expect(result.y).toBeCloseTo(0, 9);
      expect(result.z).toBeCloseTo(-1, 9);
    });
  });

  describe('transformDirection', () => {
    it('applies rotation only, not translation', () => {
      const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 100, 200, 300, 1];
      const d: Vec3 = { x: 1, y: 0, z: 0 };

      const result = transformDirection(T, d);

      // Direction unchanged by translation
      expect(result.x).toBe(1);
      expect(result.y).toBe(0);
      expect(result.z).toBe(0);
    });

    it('applies rotation to direction', () => {
      // Rotate 90 degrees around Y
      const R = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1];
      const d: Vec3 = { x: 1, y: 0, z: 0 };

      const result = transformDirection(R, d);

      expect(result.x).toBeCloseTo(0, 9);
      expect(result.y).toBeCloseTo(0, 9);
      expect(result.z).toBeCloseTo(-1, 9);
    });
  });

  describe('anchorOffset and gridPoseFrom', () => {
    it('gridPoseFrom(A0, anchorOffset(A0, G0)) equals G0', () => {
      const A0 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1];
      const G0 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4, 5, 6, 1];

      const offset = anchorOffset(A0, G0);
      const recovered = gridPoseFrom(A0, offset);

      for (let i = 0; i < 16; i++) {
        expect(recovered[i]).toBeCloseTo(G0[i], 6);
      }
    });

    it('gridPoseFrom(T * A0, anchorOffset(A0, G0)) equals T * G0', () => {
      const A0 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1];
      const G0 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4, 5, 6, 1];
      const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 20, 30, 1];

      const offset = anchorOffset(A0, G0);
      const TA0 = multiply(T, A0);
      const TG0 = multiply(T, G0);
      const recovered = gridPoseFrom(TA0, offset);

      for (let i = 0; i < 16; i++) {
        expect(recovered[i]).toBeCloseTo(TG0[i], 6);
      }
    });
  });

  describe('yawPose', () => {
    it('with (1, 2, 3) and (0, 0, -1), rotation is identity and translation is (1, 2, 3)', () => {
      const position: Vec3 = { x: 1, y: 2, z: 3 };
      const cameraForward: Vec3 = { x: 0, y: 0, z: -1 };

      const result = yawPose(position, cameraForward);

      // h = sqrt(0 + 1) = 1, s = -0/1 = 0, c = -(-1)/1 = 1
      // Identity rotation: [1,0,0,0, 0,1,0,0, 0,0,1,0]
      expect(result[0]).toBeCloseTo(1, 9);
      expect(result[5]).toBeCloseTo(1, 9);
      expect(result[10]).toBeCloseTo(1, 9);
      // Translation
      expect(result[12]).toBeCloseTo(1, 9);
      expect(result[13]).toBeCloseTo(2, 9);
      expect(result[14]).toBeCloseTo(3, 9);
    });

    it('with degenerate case (0, -1, 0) returns 16 finite numbers', () => {
      const position: Vec3 = { x: 0, y: 0, z: 0 };
      const cameraForward: Vec3 = { x: 0, y: -1, z: 0 };

      const result = yawPose(position, cameraForward);

      // h = sqrt(0 + 0) < 1e-6, so s = 0, c = 1
      // Should return identity rotation
      for (let i = 0; i < 16; i++) {
        expect(Number.isFinite(result[i])).toBe(true);
      }
    });

    it('with forward (1, 0, 0) rotates to point -Z along +X', () => {
      const position: Vec3 = { x: 0, y: 0, z: 0 };
      const cameraForward: Vec3 = { x: 1, y: 0, z: 0 };

      const result = yawPose(position, cameraForward);

      // h = 1, s = -1/1 = -1, c = 0
      // Rotation: [0, 0, -(-1), 0...] = [0, 0, 1, 0]
      //           [0, 1, 0, 0]
      //           [-1, 0, 0, 0]
      // This rotates -Z to point along +X
      expect(result[0]).toBeCloseTo(0, 9);
      expect(result[2]).toBeCloseTo(1, 9);
      expect(result[8]).toBeCloseTo(-1, 9);
      expect(result[10]).toBeCloseTo(0, 9);
    });
  });

  describe('P12: random rigid poses', () => {
    it('gridPoseFrom(A0, anchorOffset(A0, G0)) equals G0', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          (qax: number, qay: number, qaz: number, qaw: number, qbx: number, qby: number, qbz: number, qbw: number, tax: number, tay: number, taz: number) => {
            // Normalize quaternion A - avoid negative w to prevent the -q = q issue
            const qaLen = Math.sqrt(qax * qax + qay * qay + qaz * qaz + qaw * qaw);
            fc.pre(qaLen >= 0.1);
            const qaxn = qax / qaLen, qayn = qay / qaLen, qazn = qaz / qaLen, qawn = qaw / qaLen;

            // Ensure w is non-negative (to avoid q and -q representing same rotation)
            const qawnAdjusted = qawn < 0 ? -qawn : qawn;
            const qaxnAdjusted = qawn < 0 ? -qaxn : qaxn;
            const qaynAdjusted = qawn < 0 ? -qayn : qayn;
            const qaznAdjusted = qawn < 0 ? -qazn : qazn;

            // Build column-major matrix from quaternion A (A0)
            const r00 = 1 - 2 * (qaynAdjusted * qaynAdjusted + qaznAdjusted * qaznAdjusted);
            const r01 = 2 * (qaxnAdjusted * qaynAdjusted + qaznAdjusted * qawnAdjusted);
            const r02 = 2 * (qaxnAdjusted * qaznAdjusted - qaynAdjusted * qawnAdjusted);
            const r10 = 2 * (qaxnAdjusted * qaynAdjusted - qaznAdjusted * qawnAdjusted);
            const r11 = 1 - 2 * (qaxnAdjusted * qaxnAdjusted + qaznAdjusted * qaznAdjusted);
            const r12 = 2 * (qaynAdjusted * qaznAdjusted + qaxnAdjusted * qawnAdjusted);
            const r20 = 2 * (qaxnAdjusted * qaznAdjusted + qaynAdjusted * qawnAdjusted);
            const r21 = 2 * (qaynAdjusted * qaznAdjusted - qaxnAdjusted * qawnAdjusted);
            const r22 = 1 - 2 * (qaxnAdjusted * qaxnAdjusted + qaynAdjusted * qaynAdjusted);
            
            // Skip if any rotation matrix entry would be NaN or Infinity
            fc.pre(
              Number.isFinite(r00) && Number.isFinite(r01) && Number.isFinite(r02) &&
              Number.isFinite(r10) && Number.isFinite(r11) && Number.isFinite(r12) &&
              Number.isFinite(r20) && Number.isFinite(r21) && Number.isFinite(r22)
            );
            
            const A0 = [
              r00, r01, r02, 0,
              r10, r11, r12, 0,
              r20, r21, r22, 0,
              tax, tay, taz, 1,
            ];

            // Normalize quaternion B - avoid negative w
            const qbLen = Math.sqrt(qbx * qbx + qby * qby + qbz * qbz + qbw * qbw);
            fc.pre(qbLen >= 0.1);
            const qbxn = qbx / qbLen, qbyn = qby / qbLen, qbzn = qbz / qbLen, qbwn = qbw / qbLen;
            
            const qbwnAdjusted = qbwn < 0 ? -qbwn : qbwn;
            const qbxnAdjusted = qbwn < 0 ? -qbxn : qbxn;
            const qbynAdjusted = qbwn < 0 ? -qbyn : qbyn;
            const qbznAdjusted = qbwn < 0 ? -qbzn : qbzn;

            // Build matrix from quaternion B (G0)
            const gr00 = 1 - 2 * (qbynAdjusted * qbynAdjusted + qbznAdjusted * qbznAdjusted);
            const gr01 = 2 * (qbxnAdjusted * qbynAdjusted + qbznAdjusted * qbwnAdjusted);
            const gr02 = 2 * (qbxnAdjusted * qbznAdjusted - qbynAdjusted * qbwnAdjusted);
            const gr10 = 2 * (qbxnAdjusted * qbynAdjusted - qbznAdjusted * qbwnAdjusted);
            const gr11 = 1 - 2 * (qbxnAdjusted * qbxnAdjusted + qbznAdjusted * qbznAdjusted);
            const gr12 = 2 * (qbynAdjusted * qbznAdjusted + qbxnAdjusted * qbwnAdjusted);
            const gr20 = 2 * (qbxnAdjusted * qbznAdjusted + qbynAdjusted * qbwnAdjusted);
            const gr21 = 2 * (qbynAdjusted * qbznAdjusted - qbxnAdjusted * qbwnAdjusted);
            const gr22 = 1 - 2 * (qbxnAdjusted * qbxnAdjusted + qbynAdjusted * qbynAdjusted);
            fc.pre(
              Number.isFinite(gr00) && Number.isFinite(gr01) && Number.isFinite(gr02) &&
              Number.isFinite(gr10) && Number.isFinite(gr11) && Number.isFinite(gr12) &&
              Number.isFinite(gr20) && Number.isFinite(gr21) && Number.isFinite(gr22)
            );
            
            const G0 = [
              gr00, gr01, gr02, 0,
              gr10, gr11, gr12, 0,
              gr20, gr21, gr22, 0,
              tax, tay, taz, 1,
            ];

            const offset = anchorOffset(A0, G0);
            const recovered = gridPoseFrom(A0, offset);

            for (let i = 0; i < 16; i++) {
              expect(recovered[i]).toBeCloseTo(G0[i], 5);
            }
          }
        ),
        { numRuns: 200 }
      );
    });

    it('gridPoseFrom(T * A0, anchorOffset(A0, G0)) equals T * G0', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.integer({ min: -1000, max: 1000 }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          fc.double({ min: -10, max: 10, noNaN: true }),
          (qax: number, qay: number, qaz: number, qaw: number, qbx: number, qby: number, qbz: number, qbw: number, tax: number, tay: number, taz: number,
           qtx: number, qty: number, qtz: number, qtw: number, ttx: number, tty: number, ttz: number) => {
            // Build A0 - avoid negative w
            const qaLen = Math.sqrt(qax * qax + qay * qay + qaz * qaz + qaw * qaw);
            fc.pre(qaLen >= 0.1);
            const qaxn = qax / qaLen, qayn = qay / qaLen, qazn = qaz / qaLen, qawn = qaw / qaLen;
            
            const qawnAdjusted = qawn < 0 ? -qawn : qawn;
            const qaxnAdjusted = qawn < 0 ? -qaxn : qaxn;
            const qaynAdjusted = qawn < 0 ? -qayn : qayn;
            const qaznAdjusted = qawn < 0 ? -qazn : qazn;
            
            const ar00 = 1 - 2 * (qaynAdjusted * qaynAdjusted + qaznAdjusted * qaznAdjusted);
            const ar01 = 2 * (qaxnAdjusted * qaynAdjusted + qaznAdjusted * qawnAdjusted);
            const ar02 = 2 * (qaxnAdjusted * qaznAdjusted - qaynAdjusted * qawnAdjusted);
            const ar10 = 2 * (qaxnAdjusted * qaynAdjusted - qaznAdjusted * qawnAdjusted);
            const ar11 = 1 - 2 * (qaxnAdjusted * qaxnAdjusted + qaznAdjusted * qaznAdjusted);
            const ar12 = 2 * (qaynAdjusted * qaznAdjusted + qaxnAdjusted * qawnAdjusted);
            const ar20 = 2 * (qaxnAdjusted * qaznAdjusted + qaynAdjusted * qawnAdjusted);
            const ar21 = 2 * (qaynAdjusted * qaznAdjusted - qaxnAdjusted * qawnAdjusted);
            const ar22 = 1 - 2 * (qaxnAdjusted * qaxnAdjusted + qaynAdjusted * qaynAdjusted);
            fc.pre(
              Number.isFinite(ar00) && Number.isFinite(ar01) && Number.isFinite(ar02) &&
              Number.isFinite(ar10) && Number.isFinite(ar11) && Number.isFinite(ar12) &&
              Number.isFinite(ar20) && Number.isFinite(ar21) && Number.isFinite(ar22)
            );
            
            const A0 = [
              ar00, ar01, ar02, 0,
              ar10, ar11, ar12, 0,
              ar20, ar21, ar22, 0,
              tax, tay, taz, 1,
            ];

            // Build G0 - avoid negative w
            const qbLen = Math.sqrt(qbx * qbx + qby * qby + qbz * qbz + qbw * qbw);
            fc.pre(qbLen >= 0.1);
            const qbxn = qbx / qbLen, qbyn = qby / qbLen, qbzn = qbz / qbLen, qbwn = qbw / qbLen;
            
            const qbwnAdjusted = qbwn < 0 ? -qbwn : qbwn;
            const qbxnAdjusted = qbwn < 0 ? -qbxn : qbxn;
            const qbynAdjusted = qbwn < 0 ? -qbyn : qbyn;
            const qbznAdjusted = qbwn < 0 ? -qbzn : qbzn;
            
            const gr00 = 1 - 2 * (qbynAdjusted * qbynAdjusted + qbznAdjusted * qbznAdjusted);
            const gr01 = 2 * (qbxnAdjusted * qbynAdjusted + qbznAdjusted * qbwnAdjusted);
            const gr02 = 2 * (qbxnAdjusted * qbznAdjusted - qbynAdjusted * qbwnAdjusted);
            const gr10 = 2 * (qbxnAdjusted * qbynAdjusted - qbznAdjusted * qbwnAdjusted);
            const gr11 = 1 - 2 * (qbxnAdjusted * qbxnAdjusted + qbznAdjusted * qbznAdjusted);
            const gr12 = 2 * (qbynAdjusted * qbznAdjusted + qbxnAdjusted * qbwnAdjusted);
            const gr20 = 2 * (qbxnAdjusted * qbznAdjusted + qbynAdjusted * qbwnAdjusted);
            const gr21 = 2 * (qbynAdjusted * qbznAdjusted - qbxnAdjusted * qbwnAdjusted);
            const gr22 = 1 - 2 * (qbxnAdjusted * qbxnAdjusted + qbynAdjusted * qbynAdjusted);
            fc.pre(
              Number.isFinite(gr00) && Number.isFinite(gr01) && Number.isFinite(gr02) &&
              Number.isFinite(gr10) && Number.isFinite(gr11) && Number.isFinite(gr12) &&
              Number.isFinite(gr20) && Number.isFinite(gr21) && Number.isFinite(gr22)
            );
            
            const G0 = [
              gr00, gr01, gr02, 0,
              gr10, gr11, gr12, 0,
              gr20, gr21, gr22, 0,
              ttx, tty, ttz, 1,
            ];

            // Build T - avoid negative w
            const qtLen = Math.sqrt(qtx * qtx + qty * qty + qtz * qtz + qtw * qtw);
            fc.pre(qtLen >= 0.1);
            const qtxn = qtx / qtLen, qtyn = qty / qtLen, qtzn = qtz / qtLen, qtwn = qtw / qtLen;
            
            const qtwnAdjusted = qtwn < 0 ? -qtwn : qtwn;
            const qtxnAdjusted = qtwn < 0 ? -qtxn : qtxn;
            const qtynAdjusted = qtwn < 0 ? -qtyn : qtyn;
            const qtznAdjusted = qtwn < 0 ? -qtzn : qtzn;
            
            const tr00 = 1 - 2 * (qtynAdjusted * qtynAdjusted + qtznAdjusted * qtznAdjusted);
            const tr01 = 2 * (qtxnAdjusted * qtynAdjusted + qtznAdjusted * qtwnAdjusted);
            const tr02 = 2 * (qtxnAdjusted * qtznAdjusted - qtynAdjusted * qtwnAdjusted);
            const tr10 = 2 * (qtxnAdjusted * qtynAdjusted - qtznAdjusted * qtwnAdjusted);
            const tr11 = 1 - 2 * (qtxnAdjusted * qtxnAdjusted + qtznAdjusted * qtznAdjusted);
            const tr12 = 2 * (qtynAdjusted * qtznAdjusted + qtxnAdjusted * qtwnAdjusted);
            const tr20 = 2 * (qtxnAdjusted * qtznAdjusted + qtynAdjusted * qtwnAdjusted);
            const tr21 = 2 * (qtynAdjusted * qtznAdjusted - qtxnAdjusted * qtwnAdjusted);
            const tr22 = 1 - 2 * (qtxnAdjusted * qtxnAdjusted + qtynAdjusted * qtynAdjusted);
            fc.pre(
              Number.isFinite(tr00) && Number.isFinite(tr01) && Number.isFinite(tr02) &&
              Number.isFinite(tr10) && Number.isFinite(tr11) && Number.isFinite(tr12) &&
              Number.isFinite(tr20) && Number.isFinite(tr21) && Number.isFinite(tr22)
            );
            
            const T = [
              tr00, tr01, tr02, 0,
              tr10, tr11, tr12, 0,
              tr20, tr21, tr22, 0,
              ttx, tty, ttz, 1,
            ];

            const offset = anchorOffset(A0, G0);
            const TA0 = multiply(T, A0);
            const TG0 = multiply(T, G0);
            const recovered = gridPoseFrom(TA0, offset);

            for (let i = 0; i < 16; i++) {
              expect(recovered[i]).toBeCloseTo(TG0[i], 5);
            }
          }
        ),
        { numRuns: 200 }
      );
    });
  });
});