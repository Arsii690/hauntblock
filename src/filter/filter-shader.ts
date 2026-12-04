/**
 * Filter shaders for the live filter.
 * Renders the camera feed as stitched blocks in Hauntblock's palette.
 */

// Palette colors from art-direction.md (normalized to 0-1)
const PALETTE = [
  { r: 0.168, g: 0.129, b: 0.251 }, // deep violet #2B2140
  { r: 0.902, g: 0.874, b: 0.816 }, // bone white #E6DFD0
  { r: 1.0, g: 0.710, b: 0.278 },   // lantern orange #FFB547
  { r: 0.949, g: 0.549, b: 0.157 }, // pumpkin orange #F28C28
  { r: 0.310, g: 0.478, b: 0.416 }, // mossy teal #4F7A6A
  { r: 0.302, g: 1.0, b: 0.765 },   // ectoplasm green #4DFFC3
];

/**
 * Creates the palette uniform array for the shader.
 * @returns Float32Array with 6 RGB triples (18 floats)
 */
export function createPaletteArray(): Float32Array {
  const arr = new Float32Array(18);
  for (let i = 0; i < 6; i++) {
    arr[i * 3] = PALETTE[i].r;
    arr[i * 3 + 1] = PALETTE[i].g;
    arr[i * 3 + 2] = PALETTE[i].b;
  }
  return arr;
}

export const filterVertexShader = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 1.0);
}
`;

export const filterFragmentShader = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uVideo;
uniform vec2 uResolution;
uniform vec4 uUv;
uniform float uMirror;
uniform float uCell;
uniform float uStrength;
uniform float uTime;
uniform sampler2D uDepth;
uniform float uHasDepth;
uniform vec3 uPalette[6];
uniform float uReducedMotion;
uniform float uIntro;
uniform float uStitchStrength;

// Deep violet for shadows and fog
const vec3 deepViolet = vec3(0.168, 0.129, 0.251);
const vec3 flameCore = vec3(1.0, 0.945, 0.757);
const vec3 ectoplasm = vec3(0.302, 1.0, 0.765);
const vec3 stitchColor = mix(flameCore, ectoplasm, 0.35);

// Hash function for fireflies
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

// Value noise for mist
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  
  // 1. Cell calculations
  vec2 cell = floor(p / uCell);
  vec2 local = fract(p / uCell);
  float e = min(min(local.x, 1.0 - local.x), min(local.y, 1.0 - local.y)) * uCell;
  
  // 2. Sample video at quarter points
  vec2 quarterPoints[4];
  quarterPoints[0] = (cell * uCell + vec2(0.25, 0.25) * uCell);
  quarterPoints[1] = (cell * uCell + vec2(0.75, 0.25) * uCell);
  quarterPoints[2] = (cell * uCell + vec2(0.25, 0.75) * uCell);
  quarterPoints[3] = (cell * uCell + vec2(0.75, 0.75) * uCell);
  
  vec3 color = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 uv = quarterPoints[i] * uUv.xy + uUv.zw;
    if (uMirror > 0.5) {
      uv.x = 1.0 - uv.x;
    }
    color += texture2D(uVideo, uv).rgb;
  }
  color *= 0.25;
  
  // Store raw color for intro
  vec3 rawColor = color;
  
  // 3. Grade toward nearest palette color
  float minDist = 999999.0;
  int nearestIdx = 0;
  for (int i = 0; i < 6; i++) {
    vec3 diff = color - uPalette[i];
    float dist = dot(diff, diff);
    if (dist < minDist) {
      minDist = dist;
      nearestIdx = i;
    }
  }
  color = mix(color, uPalette[nearestIdx], uStrength * 0.6);
  
  // Lift saturation
  float lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  color = mix(vec3(lum), color, 1.15);
  
  // 4. Tile shape: rounded tile with dark groove
  float groove = 1.0 - smoothstep(0.5, 1.8, e);
  color *= mix(1.0, 0.25, groove);
  
  // 5. Bevel light
  float bevelFactor = smoothstep(0.55, 1.0, max(abs(local.x - 0.5), abs(local.y - 0.5)) * 2.0);
  vec3 normal = normalize(vec3((local - 0.5) * 2.0 * bevelFactor, 1.0));
  vec3 lightDir = normalize(vec3(-0.5, 0.6, 0.65));
  float shade = 0.78 + 0.32 * dot(normal, lightDir);
  color *= shade;
  
  // Thin highlight on top and left inner edge
  if (e >= 1.5 && e <= 3.0) {
    color += 0.06;
  }
  
  // 6. Stitches: short glowing stitches across seams
  float stitchThickness = 1.2;
  float stitchLength = 4.0;
  float stitchSpacing = 6.0;
  
  // Distance to nearest horizontal and vertical seam
  float distToHSeam = min(mod(p.y, uCell), uCell - mod(p.y, uCell));
  float distToVSeam = min(mod(p.x, uCell), uCell - mod(p.x, uCell));
  
  // Stitch segments along horizontal seams
  bool onHStitch = false;
  if (distToHSeam < stitchLength * 0.5) {
    float stitchPhase = mod(p.x, stitchSpacing);
    if (stitchPhase < stitchThickness) {
      onHStitch = true;
    }
  }
  
  // Stitch segments along vertical seams
  bool onVStitch = false;
  if (distToVSeam < stitchLength * 0.5) {
    float stitchPhase = mod(p.y, stitchSpacing);
    if (stitchPhase < stitchThickness) {
      onVStitch = true;
    }
  }
  
  if (onHStitch || onVStitch) {
    // Breathing glow
    float breathe = 1.0;
    if (uReducedMotion < 0.5) {
      breathe = 0.85 + 0.15 * sin(uTime * 1.6 + cell.x * 0.7 + cell.y * 1.3);
    }
    
    // Soft glow falloff
    float stitchDist = onHStitch ? distToHSeam : distToVSeam;
    float glowFalloff = smoothstep(2.0, 0.0, stitchDist);
    
    color = mix(color, stitchColor * breathe, glowFalloff * 0.8);
  }
  
  // Corner cross stitches
  bool isCorner = (local.x < 0.05 || local.x > 0.95) && (local.y < 0.05 || local.y > 0.95);
  if (isCorner) {
    // Distance to the two lines of the X (line 1: y = x, line 2: y = 1 - x)
    float d1 = abs(local.x - local.y) / sqrt(2.0);
    float d2 = abs(local.x - (1.0 - local.y)) / sqrt(2.0);
    float minDist = min(d1, d2) * uCell;
    
    if (minDist < 3.0) {
      float stitchBreathe = 1.0;
      if (uReducedMotion < 0.5) {
        stitchBreathe = sin(uTime * 2.0) * 0.2 + 0.8;
      }
      float stitchAlpha = smoothstep(3.0, 0.75, minDist) * uStitchStrength * stitchBreathe;
      color = mix(color, stitchColor, stitchAlpha);
    }
  }
  
  // 7. Depth
  if (uHasDepth > 0.5) {
    vec2 cellCenterUv = (cell + 0.5) * uCell / uResolution;
    float depth = texture2D(uDepth, cellCenterUv).r;
    
    // Near cells: brighter rim and drop shadow
    if (depth > 0.6) {
      if (e < 1.0) {
        color += 0.04;
      }
      
      // Drop shadow on cell below and to the right
      vec2 shadowCell = cell + vec2(1.0, -1.0);
      vec2 shadowCenterUv = (shadowCell + 0.5) * uCell / uResolution;
      float shadowDepth = texture2D(uDepth, shadowCenterUv).r;
      if (shadowDepth < depth - 0.1) {
        vec2 shadowLocal = fract((p - vec2(uCell, -uCell)) / uCell);
        float shadowDist = length(shadowLocal);
        if (shadowDist < 0.5) {
          color *= mix(0.85, 1.0, smoothstep(0.0, 0.5, shadowDist));
        }
      }
    }
    
    // Far cells: fade into fog
    if (depth < 0.35) {
      float fogAmount = (0.35 - depth) * 1.4;
      // Desaturate
      color = mix(color, vec3(lum), 0.3);
      // Mix toward deep violet
      color = mix(color, deepViolet, fogAmount);
    }
  }
  
  // 8. Atmosphere: violet mist in bottom 45%
  float screenY = p.y / uResolution.y;
  if (screenY < 0.45 && uReducedMotion < 0.5) {
    vec2 mistCoord = p * 0.003 + vec2(uTime * 0.02, uTime * 0.01);
    float mist1 = noise(mistCoord);
    float mist2 = noise(mistCoord * 1.7 + vec2(0.5, 0.3));
    float mistAmount = (mist1 * 0.5 + mist2 * 0.5) * (1.0 - screenY / 0.45) * 0.4;
    color = mix(color, deepViolet, mistAmount);
  }
  
  // Vignette
  vec2 ndc = (p / uResolution) * 2.0 - 1.0;
  float vignette = 1.0 - smoothstep(0.4, 1.2, length(ndc)) * 0.3;
  color *= vignette;
  
  // Fireflies (about 40 per screen)
  if (uReducedMotion < 0.5) {
    float cellHash = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
    if (cellHash > 0.99) {
      float fireflyHash = fract(sin(dot(cell, vec2(78.233, 12.9898))) * 43758.5453);
      float fireflySize = 3.0 + 2.0 * fireflyHash;
      float offsetY = sin(uTime * 0.8 + cellHash * 100.0) * 8.0;
      vec2 fireflyPos = (cell + vec2(0.5, 0.5)) * uCell + vec2(0.0, offsetY);
      float distToFirefly = length(p - fireflyPos);
      if (distToFirefly < fireflySize + 2.0) {
        float brightness = sin(uTime * 2.0 + cellHash * 100.0) * 0.3 + 0.7;
        vec3 fireflyColor = step(0.5, fract(cellHash * 0.5)) > 0.5 ? vec3(1.0, 0.710, 0.278) : ectoplasm;
        float fireflyAlpha = smoothstep(fireflySize + 2.0, fireflySize, distToFirefly) * brightness;
        color = mix(color, fireflyColor, fireflyAlpha);
      }
    }
  }
  
  // 9. Stitching intro
  float introX = uIntro * uResolution.x;
  float distToIntroLine = abs(p.x - introX);
  
  if (p.x > introX) {
    // Right of line: show raw camera
    color = rawColor;
  }
  
  // The intro line itself
  if (distToIntroLine < 1.5) {
    color = mix(color, stitchColor, 1.0);
  } else if (distToIntroLine < 13.5) {
    float glowDist = distToIntroLine - 1.5;
    float glowAmount = smoothstep(12.0, 0.0, glowDist);
    color += stitchColor * glowAmount * 0.5;
  }
  
  gl_FragColor = vec4(color, 1.0);
}
`;