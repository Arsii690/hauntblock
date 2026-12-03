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
uniform vec2 uCover;
uniform float uMirror;
uniform float uCell;
uniform float uStrength;
uniform float uTime;
uniform sampler2D uDepth;
uniform float uHasDepth;
uniform vec3 uPalette[6];
uniform float uReducedMotion;

// Thread gold mixed with ectoplasm green
const vec3 threadColor = mix(vec3(1.0, 0.945, 0.757), vec3(0.302, 1.0, 0.765), 0.5);

// Deep violet for shadows and fog
const vec3 deepViolet = vec3(0.168, 0.129, 0.251);
const vec3 fogViolet = vec3(0.168, 0.129, 0.251);

// Convert screen coord to video texture coord with cover-fit
vec2 screenToVideo(vec2 screenCoord) {
  vec2 uv = screenCoord / uResolution;
  vec2 scaled = uv * uCover;
  scaled += uCover.y == uCover.x ? vec2(0.0, uCover.y) : vec2(uCover.x, 0.0);
  scaled /= uCover;
  
  // Mirror for front camera
  if (uMirror > 0.5) {
    scaled.x = 1.0 - scaled.x;
  }
  
  return scaled;
}

void main() {
  vec2 pixelCoord = gl_FragCoord.xy;
  
  // Step 1: cell calculation
  float cell = uCell;
  vec2 cellIndex = floor(pixelCoord / cell);
  vec2 local = fract(pixelCoord / cell);
  
  // Step 2: sample video at cell's quarter points
  vec2 cellMin = cellIndex * cell;
  vec2 quarter = vec2(cell * 0.25);
  
  vec2 samplePos1 = screenToVideo(cellMin + quarter);
  vec2 samplePos2 = screenToVideo(cellMin + vec2(cell * 0.75, quarter.y));
  vec2 samplePos3 = screenToVideo(cellMin + vec2(quarter.x, cell * 0.75));
  vec2 samplePos4 = screenToVideo(cellMin + cell * 0.75);
  
  vec3 color1 = texture2D(uVideo, samplePos1).rgb;
  vec3 color2 = texture2D(uVideo, samplePos2).rgb;
  vec3 color3 = texture2D(uVideo, samplePos3).rgb;
  vec3 color4 = texture2D(uVideo, samplePos4).rgb;
  
  vec3 color = (color1 + color2 + color3 + color4) * 0.25;
  
  // Step 3: grade toward nearest palette color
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
  color = mix(color, uPalette[nearestIdx], uStrength * 0.7);
  
  // Tint shadows toward deep violet
  float lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  color = mix(color, deepViolet, (1.0 - lum) * 0.25);
  
  // Step 4: block bevel - brighten top/left, darken bottom/right
  float bevelWidth = 2.0 / cell;
  float bevelStrength = 0.15;
  
  if (local.x < bevelWidth) {
    color += bevelStrength * (1.0 - local.x / bevelWidth);
  }
  if (local.y < bevelWidth) {
    color += bevelStrength * (1.0 - local.y / bevelWidth);
  }
  if (local.x > 1.0 - bevelWidth) {
    color -= bevelStrength * ((local.x - (1.0 - bevelWidth)) / bevelWidth);
  }
  if (local.y > 1.0 - bevelWidth) {
    color -= bevelStrength * ((local.y - (1.0 - bevelWidth)) / bevelWidth);
  }
  
  // Step 5: stitches along cell borders
  float stitchWidth = 1.0 / cell;
  float dashLength = 4.0 / cell;
  float gapLength = 4.0 / cell;
  float breathe = uReducedMotion > 0.5 ? 0.8 : sin(uTime * 2.0) * 0.2 + 0.8;
  
  bool onBorder = local.x < stitchWidth || local.x > 1.0 - stitchWidth ||
                  local.y < stitchWidth || local.y > 1.0 - stitchWidth;
  
  if (onBorder) {
    vec2 borderPos = local;
    float period = dashLength + gapLength;
    float xMod = mod(borderPos.x * cell, period);
    float yMod = mod(borderPos.y * cell, period);
    bool isDash = (borderPos.x < stitchWidth || borderPos.x > 1.0 - stitchWidth && xMod < dashLength) ||
                  (borderPos.y < stitchWidth || borderPos.y > 1.0 - stitchWidth && yMod < dashLength);
    
    if (isDash) {
      color = mix(color, threadColor * breathe, 0.6);
    }
  }
  
  // Step 6: depth enhancement
  vec2 cellCenter = (cellIndex + 0.5) * cell / uResolution;
  if (uHasDepth > 0.5) {
    float depth = texture2D(uDepth, cellCenter).r;
    
    // Near cells (depth > 0.7) get stronger bevel and shadow
    if (depth > 0.7) {
      float strongBevel = 0.15 * 1.5;
      if (local.x > 1.0 - bevelWidth * 1.5) {
        color -= strongBevel * ((local.x - (1.0 - bevelWidth * 1.5)) / (bevelWidth * 1.5));
      }
      if (local.y > 1.0 - bevelWidth * 1.5) {
        color -= strongBevel * ((local.y - (1.0 - bevelWidth * 1.5)) / (bevelWidth * 1.5));
      }
    }
    
    // Far cells (depth < 0.3) fade into violet fog
    if (depth < 0.3) {
      float fogAmount = (0.3 - depth) * 0.6;
      color = mix(color, fogViolet, fogAmount);
    }
  }
  
  // Step 7: atmosphere
  // Low violet mist along bottom third
  float mistStart = 0.67;
  float ndcY = gl_FragCoord.y / uResolution.y;
  if (ndcY < mistStart && uReducedMotion < 0.5) {
    float drift = sin(uTime * 0.5 + gl_FragCoord.x * 0.01) * 20.0;
    float mistX = (gl_FragCoord.x + drift) / uResolution.x;
    float mist = smoothstep(mistStart, mistStart - 0.33, ndcY) * 0.3;
    color = mix(color, fogViolet, mist);
  }
  
  // Vignette
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  float vignette = 1.0 - smoothstep(0.4, 1.2, length(ndc)) * 0.3;
  color *= vignette;
  
  // Drifting specks
  if (uReducedMotion < 0.5) {
    float speckHash = fract(sin(dot(cellIndex, vec2(12.9898, 78.233))) * 43758.5453);
    if (speckHash > 0.998) {
      float speckDrift = sin(uTime + cellIndex.x);
      float speckBrightness = 0.5 + 0.5 * sin(uTime * 3.0 + cellIndex.y);
      vec2 speckPos = cellIndex * cell + vec2(speckDrift * 10.0, 0.0);
      float distToSpeck = length(gl_FragCoord.xy - speckPos);
      if (distToSpeck < 3.0) {
        color += vec3(1.0) * speckBrightness * 0.3 * (1.0 - distToSpeck / 3.0);
      }
    }
  }
  
  gl_FragColor = vec4(color, 1.0);
}
`;