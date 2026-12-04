// HauntBlock · the haunted look as GLSL, shared by the live lens and the 3D diorama · arsii
// Colours come from the 24-colour palette (src/core/palette.js); nothing is hard-coded here.
import { PALETTE, hexToRgb } from '../core/palette.js';

const f = (n) => (n / 255).toFixed(4);
export const PALETTE_GLSL = PALETTE.map((p) => {
  const [r, g, b] = hexToRgb(p.hex);
  return `const vec3 C_${p.id} = vec3(${f(r)}, ${f(g)}, ${f(b)});`;
}).join('\n');

/** Uniform declarations every haunted shader uses. */
export const HAUNT_UNIFORMS = /* glsl */ `
uniform float uTime;
uniform float uAspect;      // image width / height
uniform vec3  uPortal;      // x, y in uv (y up), radius in uv-height units
uniform float uPortalOpen;  // 0 closed .. 1 open
uniform float uFog;         // 0 .. 1 fog strength
uniform float uSplit;       // edge of the reveal, x (uv) at mid height; < -0.3 means everything haunted
uniform float uPxH;         // image height in screen pixels
uniform float uHaunt;       // 0 .. 1 overall haunted strength
uniform vec3  uMoth;        // the Lanternmoth's lantern: x, y in uv, light strength
`;

export const HAUNT_FUNCS = /* glsl */ `
${PALETTE_GLSL}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// night grade: violet shadows, warm lamps kept warm
vec3 hauntGrade(vec3 cam, vec2 uv) {
  float l = dot(cam, vec3(0.2126, 0.7152, 0.0722));
  vec3 desat = mix(vec3(l), cam, 0.72);
  vec3 shadowTint = mix(C_deep_violet * 2.6, vec3(1.0), smoothstep(0.12, 0.8, l));
  vec3 g = desat * shadowTint * 0.8;
  float hi = smoothstep(0.62, 1.0, l);
  g = mix(g, cam * mix(vec3(1.0), C_lantern_glow * 1.35, 0.55), hi);
  g += C_crypt_shadow * 0.35 * (1.0 - l);
  float v = length((uv - 0.5) * vec2(uAspect, 1.0)) / length(vec2(uAspect, 1.0) * 0.5);
  g *= 1.0 - 0.55 * pow(v, 2.4);
  return g;
}

// x position (uv) of the edge of the reveal at height y; it leans like a slash
float splitX(float y) { return uSplit + (y - 0.5) * 0.42 / uAspect; }

// returns rgb added on top + coverage of the portal interior in .a
vec4 hauntPortal(vec2 uv, float t, out float halo) {
  vec2 p = (uv - uPortal.xy) * vec2(uAspect, 1.0) / max(uPortal.z, 1e-3);
  p.y *= 0.82;
  float ang = atan(p.y, p.x);
  float wob = 0.86 + 0.22 * fbm(vec2(ang * 1.6 + 3.0, t * 0.25)) + 0.04 * sin(ang * 5.0 + t * 1.3);
  float open = max(uPortalOpen, 1e-3);
  float r = length(p) / (wob * open);
  float inside = smoothstep(1.0, 0.94, r) * step(0.001, uPortalOpen);
  vec2 sp = rot2(t * 0.12 + r * 2.2) * p;
  float sw = fbm(sp * 2.2 + vec2(t * 0.07, -t * 0.05));
  vec3 inner = mix(C_void_black, C_deep_violet, smoothstep(0.25, 0.85, sw));
  inner += C_fog_violet * pow(sw, 3.0) * 0.9;
  inner += C_mist_lilac * smoothstep(0.72, 1.0, r) * 0.6;
  vec2 sg = floor(sp * 14.0);
  float star = step(0.93, hash12(sg)) * smoothstep(0.35, 0.0, length(fract(sp * 14.0) - 0.5));
  star *= 0.5 + 0.5 * sin(t * 3.0 + hash12(sg + 7.0) * 6.283);
  inner += mix(C_spirit_blue, C_bone_white, 0.5) * star * 1.6;
  float rim = exp(-pow((r - 0.97) * 12.0, 2.0)) * open;
  halo = (0.42 / (1.0 + pow(max(r - 1.0, 0.0) * 3.2, 2.0))) * open;
  vec3 add = (C_mist_lilac * 1.1 + C_bone_white * 0.35) * rim;
  return vec4(inner + add, inside);
}

// fog rolling on the floor and pouring down from the portal
float hauntFog(vec2 uv, float t) {
  vec2 p = vec2(uv.x * uAspect, uv.y);
  float floorMask = smoothstep(0.62, 0.0, uv.y);
  vec2 warp = vec2(fbm(p * 1.2 + vec2(0.0, t * 0.04)), fbm(p * 1.2 + vec2(5.2, -t * 0.03)));
  float n = fbm(p * 2.4 + warp * 1.6 + vec2(t * 0.06, 0.0));
  float fl = floorMask * smoothstep(0.38, 0.85, n);
  vec2 q = (uv - uPortal.xy) * vec2(uAspect, 1.0);
  float down = clamp(-q.y, 0.0, 2.0);
  float sway = sin(q.y * 7.0 + t * 0.9) * 0.05 + (fbm(vec2(q.y * 3.0, t * 0.2)) - 0.5) * 0.25;
  float width = uPortal.z * 0.55 + down * 0.45;
  float stream = exp(-pow((q.x - sway + down * 0.18) / width, 2.0));
  stream *= smoothstep(0.08, -0.05, q.y) * smoothstep(1.4, 0.0, down) * uPortalOpen;
  stream *= smoothstep(0.25, 0.75, fbm(q * 3.0 + vec2(0.0, t * 0.35)));
  return clamp((fl + stream) * uFog, 0.0, 1.0);
}

float hauntSparkle(vec2 uv, float t, float mask) {
  vec2 p = vec2(uv.x * uAspect, uv.y + t * 0.015) * 26.0;
  vec2 g = floor(p);
  vec2 o = vec2(hash12(g), hash12(g + 3.1)) * 0.6 + 0.2;
  float d = length(fract(p) - o);
  float on = step(0.86, hash12(g + 9.7));
  float tw = 0.5 + 0.5 * sin(t * 2.6 + hash12(g + 1.3) * 6.283);
  return on * tw * smoothstep(0.09, 0.0, d) * mask;
}

// the full haunted look for one pixel of the source image
vec3 hauntAll(vec3 cam, vec2 uv, float t) {
  float halo;
  vec4 portal = hauntPortal(uv, t, halo);
  vec3 g = hauntGrade(cam, uv);
  g += C_fog_violet * halo * 0.55 + C_mist_lilac * halo * 0.12;
  vec2 md = (uv - uMoth.xy) * vec2(uAspect, 1.0);
  g += C_lantern_glow * uMoth.z * (0.010 / (dot(md, md) + 0.010)) * 0.42;
  g = mix(g, portal.rgb, portal.a);
  float fog = hauntFog(uv, t);
  vec3 fogCol = mix(C_fog_violet, C_mist_lilac, fbm(uv * 5.0 + t * 0.05));
  g = mix(g, fogCol * 1.15, fog * 0.62) + C_dusk_violet * fog * 0.18;
  g += mix(C_bone_white, C_spirit_blue, 0.4) * hauntSparkle(uv, t, max(fog, halo * 0.8)) * 1.3;
  return g;
}

// real on the left of the split, haunted on the right. There is no line: the split is only the edge of
// the reveal, a soft band of drifting mist about 5% of the picture wide.
// echo is extra light added to the haunted side only (the lens passes its spectral echo here).
// cw (0..1) is how much of this pixel is the clown costume: cam already holds the white costume, and the
// night grade barely touches it, so the white stays bright against the dark violet room. cw is the soft
// person alpha, so the edge of the silhouette blends smoothly into the haunted room.
vec3 hauntSplitEchoBody(vec3 cam, vec2 uv, float t, vec3 echo, float cw) {
  vec3 g = hauntAll(cam, uv, t) + echo;
  if (cw > 0.001) {
    vec3 lit = cam * mix(vec3(1.0), C_pale_ash * 1.15, 0.1);
    g = mix(g, lit, cw * 0.95);
  }
  vec3 h = mix(cam, g, uHaunt);
  if (uSplit < -0.3) return h;
  float sx = splitX(uv.y);
  vec2 mp = vec2(uv.x * uAspect, uv.y);
  float n1 = fbm(mp * 3.0 + vec2(t * 0.12, -t * 0.07));
  float n2 = fbm(mp * 6.5 + vec2(-t * 0.1, t * 0.05) + 4.0);
  float d = uv.x - sx + (n1 - 0.5) * 0.07;
  float side = smoothstep(-0.025, 0.025, d);
  vec3 col = mix(cam, h, side);
  float band = 1.0 - smoothstep(0.0, 0.05, abs(d));
  vec3 mist = mix(C_fog_violet, C_mist_lilac, n2);
  col = mix(col, mist * 1.1, band * (0.2 + 0.4 * n2) * 0.9) + C_dusk_violet * band * 0.1;
  return col;
}
vec3 hauntSplitEcho(vec3 cam, vec2 uv, float t, vec3 echo) { return hauntSplitEchoBody(cam, uv, t, echo, 0.0); }
vec3 hauntSplit(vec3 cam, vec2 uv, float t) { return hauntSplitEcho(cam, uv, t, vec3(0.0)); }
`;
