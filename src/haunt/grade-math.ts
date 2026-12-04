// Pure colour maths that mirror the shader's colour grade operations
// Used in property tests to verify shader correctness

/**
 * Apply the Halloween colour grade to RGB values.
 * Mirrors the shader's gradeHalloween exactly.
 * 
 * @returns [r, g, b] clamped to 0..1
 */
export function gradeHalloween(
  r: number,
  g: number,
  b: number
): [number, number, number] {
  // Compute luma
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  
  // Saturation 0.9
  r = l + 0.9 * (r - l);
  g = l + 0.9 * (g - l);
  b = l + 0.9 * (b - l);
  
  // Violet shadows
  const shadowAmount = smoothstep(0.45, 0.0, l) * 0.45;
  r = r * (1 - shadowAmount) + 0.16 * shadowAmount;
  g = g * (1 - shadowAmount) + 0.10 * shadowAmount;
  b = b * (1 - shadowAmount) + 0.24 * shadowAmount;
  
  // Warm candle highlights
  const hi = smoothstep(0.55, 1.0, l) * 0.35;
  r = r * (1 - hi) + (r * 1.06) * hi;
  g = g * (1 - hi) + (g * 0.92) * hi;
  b = b * (1 - hi) + (b * 0.74) * hi;
  
  // Darken slightly
  r *= 0.97;
  g *= 0.97;
  b *= 0.97;
  
  // Clamp to 0..1
  r = Math.max(0, Math.min(1, r));
  g = Math.max(0, Math.min(1, g));
  b = Math.max(0, Math.min(1, b));
  
  return [r, g, b];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
