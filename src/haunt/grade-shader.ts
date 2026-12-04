// Pixel world shaders for Hauntify
// Two pass rendering: pass 1 camera + fx + creatures to RT, pass 2 pixel grade to screen

export const gradeVertexShader = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Source shader: cover fit, mirror, camera/AI crossfade
export const sourceVertexShader = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const sourceFragmentShader = `
uniform sampler2D uSource;
uniform sampler2D uSourceAI;
uniform float uMix;
uniform int uMirror;
uniform float uVideoAspect;
uniform float uScreenAspect;
uniform float uAIAspect;

varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  
  // Apply mirror if front camera
  if (uMirror == 1) {
    uv.x = 1.0 - uv.x;
  }
  
  // Cover fit: crop the longer dimension to fill screen
  vec2 uv2 = uv - 0.5;
  if (uVideoAspect > uScreenAspect) {
    uv2.x *= uScreenAspect / uVideoAspect;   // video wider than screen: crop the sides
  } else {
    uv2.y *= uVideoAspect / uScreenAspect;   // video taller than screen: crop top and bottom
  }
  uv = uv2 + 0.5;
  
  // Sample video
  vec3 color = texture2D(uSource, uv).rgb;
  
  // Mix with AI if crossfading
  if (uMix > 0.0 && uVideoAspect > 0.0) {
    // Use separate UV for AI texture with its own aspect
    vec2 uvAI = vUv;
    if (uMirror == 1) {
      uvAI.x = 1.0 - uvAI.x;
    }
    vec2 uvAI2 = uvAI - 0.5;
    if (uAIAspect > uScreenAspect) {
      uvAI2.x *= uScreenAspect / uAIAspect;
    } else {
      uvAI2.y *= uAIAspect / uScreenAspect;
    }
    uvAI = uvAI2 + 0.5;
    
    vec3 aiColor = texture2D(uSourceAI, uvAI).rgb;
    color = mix(color, aiColor, uMix);
  }
  
  gl_FragColor = vec4(color, 1.0);
}
`;

export const gradeFragmentShader = `
uniform sampler2D uSource;
uniform float uTime;
uniform float uScare;
uniform float uCell;
uniform float uLine;
uniform vec2 uResolution;

varying vec2 vUv;

// Hash noise function (returns 0 to 1)
float hash(vec2 p) {
  p = fract(p * vec2(123.456, 789.012));
  p += dot(p, p + 45.678);
  return fract(p.x * p.y);
}

// Convert linear to display (sRGB)
vec3 toDisplay(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// Halloween grade
vec3 gradeHalloween(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 0.9);                                              // saturation 0.9
  c = mix(c, vec3(0.16, 0.10, 0.24), smoothstep(0.45, 0.0, l) * 0.45);  // violet shadows
  c = mix(c, c * vec3(1.06, 0.92, 0.74), smoothstep(0.55, 1.0, l) * 0.35); // warm candle highlights
  c *= 0.97;
  return c;
}

void main() {
  float cell = uCell;
  vec2 cellId = floor(gl_FragCoord.xy / cell);
  vec2 base = cellId * cell;
  
  // Screen shake during scare (6 px offset)
  float shakeOff = 0.0;
  if (uScare > 0.0) {
    // Check for reduced motion
    // For now assume no reduced motion (will be handled in JS)
    shakeOff = 6.0;
    float shakeX = (hash(vec2(uTime * 50.0, 0.0)) - 0.5) * 2.0 * shakeOff;
    float shakeY = (hash(vec2(0.0, uTime * 50.0)) - 0.5) * 2.0 * shakeOff;
    base += vec2(shakeX, shakeY);
  }
  
  // Average 4 samples inside the cell for stability
  vec3 c = vec3(0.0);
  c += texture2D(uSource, (base + vec2(0.25, 0.25) * cell) / uResolution).rgb;
  c += texture2D(uSource, (base + vec2(0.75, 0.25) * cell) / uResolution).rgb;
  c += texture2D(uSource, (base + vec2(0.25, 0.75) * cell) / uResolution).rgb;
  c += texture2D(uSource, (base + vec2(0.75, 0.75) * cell) / uResolution).rgb;
  c = toDisplay(c * 0.25);
  
  vec2 uvCell = (base + 0.5 * cell) / uResolution;
  
  // Grade Halloween
  c = gradeHalloween(c);
  
  // Lantern glow
  float l0 = dot(c, vec3(0.299, 0.587, 0.114));
  if (l0 > 0.82) {
    float fl = 0.85 + 0.15 * sin(uTime * 9.0 + hash(cellId) * 6.28);
    c = mix(c, vec3(1.0, 0.55, 0.12) * fl * 1.1, 0.65);
  }
  
  // Halo: average max(0.0, luma - 0.8) of the 8 cells at distance 2 cells
  float g = 0.0;
  for (float dx = -2.0; dx <= 2.0; dx += 2.0) {
    for (float dy = -2.0; dy <= 2.0; dy += 2.0) {
      if (dx == 0.0 && dy == 0.0) continue;
      vec2 sampleBase = (cellId + vec2(dx, dy)) * cell;
      vec2 sampleUv = (sampleBase + 0.5 * cell) / uResolution;
      vec3 sampleC = texture2D(uSource, sampleUv).rgb;
      sampleC = toDisplay(sampleC);
      sampleC = gradeHalloween(sampleC);
      float sampleL = dot(sampleC, vec3(0.299, 0.587, 0.114));
      g += max(0.0, sampleL - 0.8);
    }
  }
  g /= 8.0;
  c += vec3(1.0, 0.45, 0.1) * g * 0.9;
  
  // Scare flash (spooky fun, not blood)
  c = mix(c, vec3(0.75, 0.35, 1.0), uScare * 0.32);
  
  // Posterize
  c = floor(c * 32.0 + 0.5) / 32.0;
  
  // Grid
  vec2 local = mod(gl_FragCoord.xy, cell);
  if (local.x < uLine || local.y < uLine) {
    c *= 0.85;
  }
  
  // Clamp
  c = clamp(c, 0.0, 1.0);
  
  gl_FragColor = vec4(c, 1.0);
}
`;
