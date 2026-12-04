export function deviceOrientationToQuaternion(
  alpha: number | null,
  beta: number | null,
  gamma: number | null,
  screenOrientation: number
): { x: number; y: number; z: number; w: number } {
  if (alpha === null || beta === null || gamma === null) {
    return { x: 0, y: 0, z: 0, w: 1 };
  }

  const toRad = Math.PI / 180;
  const a = alpha * toRad;
  const b = beta * toRad;
  const g = -gamma * toRad;
  const o = screenOrientation * toRad;

  const c1 = Math.cos(b / 2);
  const c2 = Math.cos(a / 2);
  const c3 = Math.cos(g / 2);
  const s1 = Math.sin(b / 2);
  const s2 = Math.sin(a / 2);
  const s3 = Math.sin(g / 2);

  let qx = s1 * c2 * c3 + c1 * s2 * s3;
  let qy = c1 * s2 * c3 - s1 * c2 * s3;
  let qz = c1 * c2 * s3 - s1 * s2 * c3;
  let qw = c1 * c2 * c3 + s1 * s2 * s3;

  const sqrt05 = Math.sqrt(0.5);
  const qx2 = qx * sqrt05 + qw * sqrt05;
  const qy2 = qy * sqrt05 - qz * sqrt05;
  const qz2 = qz * sqrt05 + qy * sqrt05;
  const qw2 = qw * sqrt05 - qx * sqrt05;

  const cosO2 = Math.cos(-o / 2);
  const sinO2 = Math.sin(-o / 2);
  const qx3 = qx2 * cosO2 + qy2 * sinO2;
  const qy3 = qy2 * cosO2 - qx2 * sinO2;
  const qz3 = qz2 * cosO2 + qw2 * sinO2;
  const qw3 = qw2 * cosO2 - qz2 * sinO2;

  const len = Math.sqrt(qx3 * qx3 + qy3 * qy3 + qz3 * qz3 + qw3 * qw3);
  if (len < 1e-9) {
    return { x: 0, y: 0, z: 0, w: 1 };
  }
  return { x: qx3 / len, y: qy3 / len, z: qz3 / len, w: qw3 / len };
}
