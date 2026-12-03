import { Vec3 } from './types';

/**
 * Multiplies two 4x4 column-major matrices.
 * Returns a * b (b is applied first).
 * out[c * 4 + r] = sum over k of a[k * 4 + r] * b[c * 4 + k]
 */
export function multiply(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
  const result = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += a[k * 4 + r] * b[c * 4 + k];
      }
      result[c * 4 + r] = sum;
    }
  }
  return result;
}

/**
 * Inverts a rigid transform matrix.
 * The rotation part is the transpose of m's 3x3 rotation R.
 * The translation is -(transpose(R) * t), where t = (m[12], m[13], m[14]).
 */
export function invertRigid(m: ArrayLike<number>): number[] {
  // Extract rotation (3x3) and translation
  const r00 = m[0], r10 = m[1], r20 = m[2];
  const r01 = m[4], r11 = m[5], r21 = m[6];
  const r02 = m[8], r12 = m[9], r22 = m[10];
  const tx = m[12], ty = m[13], tz = m[14];

  // Transpose of rotation = inverse for rigid transform
  const result = new Array(16);
  // Row 0
  result[0] = r00;
  result[1] = r01;
  result[2] = r02;
  result[3] = 0;
  // Row 1
  result[4] = r10;
  result[5] = r11;
  result[6] = r12;
  result[7] = 0;
  // Row 2
  result[8] = r20;
  result[9] = r21;
  result[10] = r22;
  result[11] = 0;
  // Row 3 - translation is -(transpose(R) * t)
  result[12] = -(r00 * tx + r10 * ty + r20 * tz);
  result[13] = -(r01 * tx + r11 * ty + r21 * tz);
  result[14] = -(r02 * tx + r12 * ty + r22 * tz);
  result[15] = 1;

  return result;
}

/**
 * Applies rotation and translation from a 4x4 matrix to a point.
 */
export function transformPoint(m: ArrayLike<number>, p: Vec3): Vec3 {
  const x = p.x, y = p.y, z = p.z;
  return {
    x: m[0] * x + m[4] * y + m[8] * z + m[12],
    y: m[1] * x + m[5] * y + m[9] * z + m[13],
    z: m[2] * x + m[6] * y + m[10] * z + m[14],
  };
}

/**
 * Applies rotation only from a 4x4 matrix to a direction vector.
 */
export function transformDirection(m: ArrayLike<number>, d: Vec3): Vec3 {
  const x = d.x, y = d.y, z = d.z;
  return {
    x: m[0] * x + m[4] * y + m[8] * z,
    y: m[1] * x + m[5] * y + m[9] * z,
    z: m[2] * x + m[6] * y + m[10] * z,
  };
}

/**
 * Returns the offset matrix from anchor pose to grid pose.
 * offset = invertRigid(anchorPose) * gridPose
 */
export function anchorOffset(anchorPose: ArrayLike<number>, gridPose: ArrayLike<number>): number[] {
  return multiply(invertRigid(anchorPose), gridPose);
}

/**
 * Returns the grid pose given an anchor pose and offset.
 * gridPose = anchorPose * offset
 */
export function gridPoseFrom(anchorPose: ArrayLike<number>, offset: ArrayLike<number>): number[] {
  return multiply(anchorPose, offset);
}

/**
 * Creates a grid pose at position, rotated only around Y so that grid -Z
 * points along the camera's horizontal forward direction.
 * Let h = sqrt(fx * fx + fz * fz). If h < 1e-6, use s = 0 and c = 1.
 * Otherwise s = -fx / h and c = -fz / h.
 * Returns [c, 0, -s, 0, 0,1,0,0, s,0,c,0, px,py,pz,1]
 */
export function yawPose(position: Vec3, cameraForward: Vec3): number[] {
  const fx = cameraForward.x;
  const fz = cameraForward.z;
  const h = Math.sqrt(fx * fx + fz * fz);

  let s: number, c: number;
  if (h < 1e-6) {
    s = 0;
    c = 1;
  } else {
    s = -fx / h;
    c = -fz / h;
  }

  const px = position.x;
  const py = position.y;
  const pz = position.z;

  // Column-major: [c, 0, -s, 0, 0,1,0,0, s,0,c,0, px,py,pz,1]
  // Index:    0  1   2  3  4 5 6 7 8 9 10 11 12 13 14 15
  return [
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    px, py, pz, 1,
  ];
}