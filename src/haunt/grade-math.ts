// Pure colour maths that mirror the shader's colour grade operations
// Used in property tests to verify shader correctness

export interface GradeParams {
  intensity: number;
  isAI: boolean;
}

/**
 * Apply the horror colour grade to RGB values.
 * Mirrors the shader's colour operations exactly.
 * 
 * When isAI is true, returns input unchanged (AI stream already graded).
 * When isAI is false, applies: saturation 0.3, exposure 0.9, cold teal green shadows,
 * sickly bone highlights, crush (gamma 1.15), contrast around 0.4.
 * 
 * @returns [r, g, b] clamped to 0..1
 */
export function gradeColor(
  r: number,
  g: number,
  b: number,
  params: GradeParams
): [number, number, number] {
  // AI stream already has horror styling
  if (params.isAI) {
    return [r, g, b];
  }
  
  // Saturation 0.3
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  r = luma + 0.3 * (r - luma);
  g = luma + 0.3 * (g - luma);
  b = luma + 0.3 * (b - luma);
  
  // Exposure
  r *= 0.9;
  g *= 0.9;
  b *= 0.9;
  
  // Cold teal green shadows (only in shadows)
  const shadowAmount = smoothstep(0.6, 0.0, luma) * 0.5;
  r = r * (1 - shadowAmount) + 0.04 * shadowAmount;
  g = g * (1 - shadowAmount) + 0.09 * shadowAmount;
  b = b * (1 - shadowAmount) + 0.08 * shadowAmount;
  
  // Sickly bone highlights
  const hi = smoothstep(0.55, 1.0, luma) * 0.35;
  r = r * (1 - hi) + (r * 1.0) * hi;
  g = g * (1 - hi) + (g * 0.96) * hi;
  b = b * (1 - hi) + (b * 0.84) * hi;
  
  // Crush (gamma 1.15)
  r = Math.pow(Math.max(0, r), 1.15);
  g = Math.pow(Math.max(0, g), 1.15);
  b = Math.pow(Math.max(0, b), 1.15);
  
  // Contrast around 0.4
  r = (r - 0.4) * 1.2 + 0.4;
  g = (g - 0.4) * 1.2 + 0.4;
  b = (b - 0.4) * 1.2 + 0.4;
  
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
