// Horror film grade shaders for Hauntblock
// Applies colour grading, vignette, grain, flicker, aberration, distortion, scare effects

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
uniform float uIntensity;
uniform float uScare;
uniform int uIsAI;

varying vec2 vUv;

// Hash noise function (returns 0 to 1)
float hash(vec2 p) {
  p = fract(p * vec2(123.456, 789.012));
  p += dot(p, p + 45.678);
  return fract(p.x * p.y);
}

// Smooth noise over time for flicker
float smoothNoise(float t) {
  float i = floor(t);
  float f = fract(t);
  float a = hash(vec2(i, 0.0));
  float b = hash(vec2(i + 1.0, 0.0));
  return mix(a, b, smoothstep(0.0, 1.0, f));
}

void main() {
  vec2 uv = vUv;
  
  // Screen shake during scare (offset UVs by noise)
  if (uScare > 0.0) {
    float shakeX = (hash(vec2(uTime * 50.0, 0.0)) - 0.5) * 2.0 * uScare * 0.01;
    float shakeY = (hash(vec2(0.0, uTime * 50.0)) - 0.5) * 2.0 * uScare * 0.01;
    uv += vec2(shakeX, shakeY);
  }
  
  // Breathing barrel distortion
  vec2 center = uv - 0.5;
  float dist = length(center);
  float distortAmount = 0.004 * sin(uTime * 0.5);
  vec2 distorted = center * (1.0 + distortAmount * dist * dist);
  uv = distorted + 0.5;
  
  // Chromatic aberration (stronger during scare)
  float aberration = uScare > 0.0 ? 0.012 : 0.002;
  vec2 offset = normalize(center) * aberration;
  
  float r = texture2D(uSource, uv + offset).r;
  float g = texture2D(uSource, uv).g;
  float b = texture2D(uSource, uv - offset).b;
  
  vec3 color = vec3(r, g, b);
  
  // Apply colour grade only if not AI stream
  if (uIsAI == 0) {
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = vec3(luma) + 0.3 * (color - vec3(luma));          // saturation 0.3
    color *= 0.9;                                               // exposure
    float shadowAmount = smoothstep(0.6, 0.0, luma) * 0.5;      // only in shadows
    color = mix(color, vec3(0.04, 0.09, 0.08), shadowAmount);   // cold teal green shadows
    float hi = smoothstep(0.55, 1.0, luma) * 0.35;
    color = mix(color, color * vec3(1.0, 0.96, 0.84), hi);     // sickly bone highlights
    color = pow(max(vec3(0.0), color), vec3(1.15));             // crush
    color = (color - 0.4) * 1.2 + 0.4;                          // contrast around 0.4
  }
  
  // Base vignette (darken edges to 0.12)
  vec2 vignetteUV = vUv * 2.0 - 1.0;
  float vignette = smoothstep(1.15, 0.35, length(vignetteUV));
  vignette = mix(0.12, 1.0, vignette);
  color *= vignette;
  
  // Extra vignette during scare
  if (uScare > 0.0) {
    float scareVignette = smoothstep(0.9, 0.2, length(vignetteUV));
    scareVignette = mix(0.05, 1.0, scareVignette);
    color *= mix(1.0, scareVignette, uScare);
  }
  
  // Film grain
  float grain = hash(vUv * 1000.0 + uTime) - 0.5;
  color += grain * 0.06;
  
  // Flicker (with rare deep dip)
  float flicker = 0.92 + 0.08 * smoothNoise(uTime * 2.0);
  // Deep dip every 6-14 seconds (approximated with sine)
  float deepDip = smoothstep(0.95, 1.0, sin(uTime * 0.6)) * 0.3;
  flicker -= deepDip;
  color *= flicker;
  
  // Scare flash: dark blood red pulse
  if (uScare > 0.0) {
    color = mix(color, color * vec3(1.15, 0.25, 0.2), uScare * 0.45);
  }
  
  // Clamp
  color = clamp(color, 0.0, 1.0);
  
  gl_FragColor = vec4(color, 1.0);
}
`;
