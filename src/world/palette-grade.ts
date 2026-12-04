export interface RGB {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export const PALETTE: readonly RGB[] = [
  { r: 0.055, g: 0.043, b: 0.086 }, // void black #0E0B16
  { r: 0.11, g: 0.082, b: 0.157 }, // crypt shadow #1C1528
  { r: 0.168, g: 0.129, b: 0.251 }, // deep violet #2B2140
  { r: 0.239, g: 0.192, b: 0.341 }, // dusk violet #3D3157
  { r: 0.341, g: 0.29, b: 0.447 }, // fog violet #574A72
  { r: 0.478, g: 0.431, b: 0.576 }, // mist lilac #7A6E93
  { r: 0.651, g: 0.624, b: 0.722 }, // pale ash #A69FB8
  { r: 0.902, g: 0.874, b: 0.816 }, // bone white #E6DFD0
  { r: 0.227, g: 0.141, b: 0.094 }, // rotten wood dark #3A2418
  { r: 0.361, g: 0.227, b: 0.149 }, // old wood #5C3A26
  { r: 0.541, g: 0.353, b: 0.231 }, // plank #8A5A3B
  { r: 0.725, g: 0.541, b: 0.369 }, // light plank #B98A5E
  { r: 0.925, g: 0.827, b: 0.659 }, // candle wax #EBD3A8
  { r: 0.949, g: 0.549, b: 0.157 }, // pumpkin orange #F28C28
  { r: 1.0, g: 0.71, b: 0.278 }, // lantern glow #FFB547
  { r: 1.0, g: 0.945, b: 0.757 }, // flame core #FFF1C1
  { r: 0.184, g: 0.31, b: 0.29 }, // grave moss dark #2F4F4A
  { r: 0.31, g: 0.478, b: 0.416 }, // grave moss #4F7A6A
  { r: 0.498, g: 0.722, b: 0.608 }, // lichen #7FB39B
  { r: 0.122, g: 0.686, b: 0.525 }, // ectoplasm mid #1FAF86
  { r: 0.302, g: 1.0, b: 0.765 }, // ectoplasm bright #4DFFC3
  { r: 0.557, g: 0.173, b: 0.282 }, // crimson stain #8E2C48
  { r: 0.761, g: 0.294, b: 0.416 }, // rose glow #C24B6A
  { r: 0.431, g: 0.776, b: 1.0 }, // spirit blue #6EC6FF
];

export function nearestPaletteIndex(r: number, g: number, b: number): number {
  let minDist = Infinity;
  let minIndex = 0;
  for (let i = 0; i < PALETTE.length; i++) {
    const p = PALETTE[i];
    const dr = p.r - r;
    const dg = p.g - g;
    const db = p.b - b;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist < minDist) {
      minDist = dist;
      minIndex = i;
    }
  }
  return minIndex;
}

export function gradeColor(r: number, g: number, b: number, strength: number): RGB {
  const i = nearestPaletteIndex(r, g, b);
  const p = PALETTE[i];
  return {
    r: r + (p.r - r) * strength,
    g: g + (p.g - g) * strength,
    b: b + (p.b - b) * strength,
  };
}
