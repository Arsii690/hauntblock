// HauntBlock · ectoplasm: a GPU fluid that breathes on the haunted side of the lens · arsii
//
// The solver is a three.js rewrite of PavelDoGreat/WebGL-Fluid-Simulation
// (MIT licence, Copyright (c) 2017 Pavel Dobryakov, https://github.com/PavelDoGreat/WebGL-Fluid-Simulation):
// advection, curl plus vorticity confinement, divergence, Jacobi pressure, gradient subtract,
// dye and velocity dissipation, and a shaded display.
//
// What differs from the original, for a phone's GPU budget:
//   - splats are drawn as small additive quads straight into the current target, so a splat costs a few
//     hundred pixels, not a full dye-sized pass (the original ping-pongs the whole texture per splat);
//   - splats are queued and applied inside step(), so all renderer state is saved and restored once;
//   - the display pass draws additively over the lens, masked to the haunted side and the image rect
//     with the lens's own slash formula, and has no bloom or sunrays.
// Colours come only through pal(id) (src/art/textures.js); nothing here writes a hex colour.
import * as THREE from 'three';
import { pal } from '../art/textures.js';
import { hexToRgb } from '../core/palette.js';
import { SLASH_LEAN, smoothToward, clamp } from '../core/motion.js';

// ---------- tuning ----------
const DYE_DISSIPATION = 1.1;     // 1/s: dye falls to about 4% in 3 s
const TOP_FADE_START = 0.85;     // dye texture height (0 bottom, 1 top) where the extra fade starts: the top 15%
const TOP_DISSIPATION = 7;       // 1/s added at the very top edge, so smoke never pools there
const BOTTOM_FADE_END = 0.12;    // dye texture height where the extra bottom fade ends: the bottom 12%
const BOTTOM_DISSIPATION = 7;    // 1/s added at the very bottom edge, so downward pushes never pile up
const SIDE_FADE_END = 0.06;      // distance from the left and right edge where the extra fade ends: 6%
const SIDE_DISSIPATION = 3;      // 1/s added at the very side edge, lighter than top and bottom
const VELOCITY_DISSIPATION = 0.5; // 1/s
const PRESSURE_DECAY = 0.8;      // pressure kept between frames
const CURL = 22;                 // vorticity confinement (lower: larger, smoother swirls)
const FORCE = 0.8;               // CSS px/s of a splat -> velocity added, in the same units the original uses
const DYE_GAIN = 0.1625;         // dye added at the centre of a full-colour splat
const BURST_DYE = 0.325;         // dye of a burst ring at strength 1
const SIGMA = 0.025;             // base splat radius: Gaussian sigma as a fraction of the shorter screen side
const MAX_QUEUE = 48;            // splats kept while nothing is stepping
// buoyancy: dense dye drifts along the "up" direction (setUp)
// The strength depends on how far "up" has turned away from (0, -1): upright keeps the old values, so the
// desktop and an upright phone look as before; at 90 degrees or more the full "tilt to pour" values apply.
const BUOYANCY_SPEED_UPRIGHT = 80;   // CSS px/s that fully dense smoke reaches at |up| = 1 when up is (0, -1)
const BUOYANCY_DENSE_UPRIGHT = 0.35; // brightest dye channel that counts as fully dense when up is (0, -1)
const BUOYANCY_SPEED = 200;      // the same at 90 degrees or more (a ceiling: pressure takes some)
const BUOYANCY_DENSE = 0.2;      // the same at 90 degrees or more; thin smoke scales with its square, medium smoke now moves too
const BUOYANCY_TURN_LEN = 0.3;   // below this |up| the direction is too uncertain to count as a turn (phone nearly flat)
const UP_SMOOTH = 1 / 0.3;       // 1/s: the up direction settles in about 0.3 s, so a shaky phone sensor does not jitter the smoke
const EDGE_TURN_LEN = 0.3;       // below this |up| (phone nearly flat) the strong edge fade falls back to the top edge
// energy(): a CPU-only measure of how hard the fluid is stirred
const ENERGY_FULL = 2400;        // per-frame impulse (px/s times radius, summed over the frame's splats) that reads 1
const ENERGY_MAX_IMPULSE = 6000; // one splat counts at most this much, so a pointer jump cannot pin the reading
const ENERGY_BURST = 1200;       // impulse of a burst at strength 1
const ENERGY_ATTACK = 14;        // 1/s: smoothing while the stirring grows
const ENERGY_RELEASE = 6;        // 1/s: smoothing while it fades, so the reading is about 0 after one second

// ---------- colour ----------
const rgbCache = new Map();
/** palette id -> [r, g, b] in 0..1 (the values the lens writes to the screen) */
function rgbOf(id) {
  let c = rgbCache.get(id);
  if (!c) {
    const [r, g, b] = hexToRgb(pal(id) ?? pal('mist_lilac'));
    c = [r / 255, g / 255, b / 255];
    rgbCache.set(id, c);
  }
  return c;
}
/** @param {string|number[]} color palette id or [r, g, b] 0..1 */
function toRgb(color) {
  if (Array.isArray(color) && color.length >= 3) return [+color[0] || 0, +color[1] || 0, +color[2] || 0];
  return rgbOf(String(color));
}
/** A palette colour scaled by k, as [r, g, b]. Use it for fainter splats. */
export function dye(id, k = 1) {
  const c = rgbOf(id);
  return [c[0] * k, c[1] * k, c[2] * k];
}

// ---------- shaders ----------
const BASE_VS = /* glsl */ `
uniform vec2 uTexelSize;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vL = vUv - vec2(uTexelSize.x, 0.0);
  vR = vUv + vec2(uTexelSize.x, 0.0);
  vT = vUv + vec2(0.0, uTexelSize.y);
  vB = vUv - vec2(0.0, uTexelSize.y);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// a small quad around the splat; blended additively into the target
const SPLAT_VS = /* glsl */ `
uniform vec2 uPoint;  // centre, uv
uniform vec2 uExtent; // half size of the quad, uv
varying vec2 vLocal;
void main() {
  vLocal = position.xy;
  vec2 p = uPoint + position.xy * uExtent;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;
const SPLAT_FS = /* glsl */ `
uniform float uReach;  // quad half size, in shorter-screen-side units
uniform float uSigma;
uniform float uRing;   // 0: a blob. > 0: a ring of this radius
uniform float uRadial; // 1: push outward (amp.x is the speed) instead of adding amp
uniform vec3 uAmp;
varying vec2 vLocal;
void main() {
  vec2 p = vLocal * uReach;
  float d = length(p);
  float e = d - uRing;
  float w = exp(-e * e / (2.0 * uSigma * uSigma));
  vec3 a = uAmp;
  if (uRadial > 0.5) a = vec3(p / max(d, 1e-4) * smoothstep(0.0, uSigma, d) * uAmp.x, 0.0);
  gl_FragColor = vec4(a * w, w);
}
`;

const CURL_FS = /* glsl */ `
uniform sampler2D uVelocity;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
void main() {
  float L = texture2D(uVelocity, vL).y;
  float R = texture2D(uVelocity, vR).y;
  float T = texture2D(uVelocity, vT).x;
  float B = texture2D(uVelocity, vB).x;
  gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}
`;

const VORTICITY_FS = /* glsl */ `
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float uCurlStrength;
uniform float uDt;
uniform sampler2D uDye;
uniform vec2 uTexelSize;
uniform vec2 uBuoy;  // buoyancy acceleration for fully dense dye, sim texels per s^2, texture axes (y up)
uniform float uDenseAt; // brightest dye channel that counts as fully dense
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
void main() {
  float L = texture2D(uCurl, vL).x;
  float R = texture2D(uCurl, vR).x;
  float T = texture2D(uCurl, vT).x;
  float B = texture2D(uCurl, vB).x;
  float C = texture2D(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= uCurlStrength * C;
  force.y *= -1.0;
  vec2 velocity = texture2D(uVelocity, vUv).xy;
  velocity += force * uDt;
  // buoyancy: the dye is much finer than this grid, so average a few taps of it around the texel
  vec2 h = 0.5 * uTexelSize;
  vec3 dyeC = 0.2 * (texture2D(uDye, vUv).rgb
    + texture2D(uDye, vUv + vec2(h.x, h.y)).rgb + texture2D(uDye, vUv + vec2(-h.x, h.y)).rgb
    + texture2D(uDye, vUv + vec2(h.x, -h.y)).rgb + texture2D(uDye, vUv + vec2(-h.x, -h.y)).rgb);
  float dense = clamp(max(dyeC.r, max(dyeC.g, dyeC.b)) / uDenseAt, 0.0, 1.0);
  velocity += uBuoy * (dense * dense) * uDt;
  velocity = min(max(velocity, -1000.0), 1000.0);
  gl_FragColor = vec4(velocity, 0.0, 1.0);
}
`;

const DIVERGENCE_FS = /* glsl */ `
uniform sampler2D uVelocity;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
void main() {
  float L = texture2D(uVelocity, vL).x;
  float R = texture2D(uVelocity, vR).x;
  float T = texture2D(uVelocity, vT).y;
  float B = texture2D(uVelocity, vB).y;
  vec2 C = texture2D(uVelocity, vUv).xy;
  if (vL.x < 0.0) { L = -C.x; }
  if (vR.x > 1.0) { R = -C.x; }
  if (vT.y > 1.0) { T = -C.y; }
  if (vB.y < 0.0) { B = -C.y; }
  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}
`;

const CLEAR_FS = /* glsl */ `
uniform sampler2D uTexture;
uniform float uValue;
varying vec2 vUv;
void main() { gl_FragColor = uValue * texture2D(uTexture, vUv); }
`;

const PRESSURE_FS = /* glsl */ `
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
void main() {
  float L = texture2D(uPressure, vL).x;
  float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x;
  float B = texture2D(uPressure, vB).x;
  float divergence = texture2D(uDivergence, vUv).x;
  gl_FragColor = vec4((L + R + B + T - divergence) * 0.25, 0.0, 0.0, 1.0);
}
`;

const GRADIENT_FS = /* glsl */ `
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
void main() {
  float L = texture2D(uPressure, vL).x;
  float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x;
  float B = texture2D(uPressure, vB).x;
  vec2 velocity = texture2D(uVelocity, vUv).xy;
  velocity -= vec2(R - L, T - B);
  gl_FragColor = vec4(velocity, 0.0, 1.0);
}
`;

const ADVECTION_FS = /* glsl */ `
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexelSize;     // velocity texel
uniform vec2 uDyeTexelSize;  // source texel (for manual filtering)
uniform float uDt;
uniform float uDissipation;
uniform float uTopDissipation; // extra fade near the top of the texture (the edge smoke rises to when upright)
uniform float uLeftDissipation; // extra fade over the same depth at the left edge, when "up" tilts that way
uniform float uRightDissipation; // and at the right edge
uniform float uBottomDissipation; // extra fade near the bottom
uniform float uSideDissipation; // extra fade near the left and right edges
varying vec2 vUv;

vec4 bilerp(sampler2D sam, vec2 uv, vec2 tsize) {
  vec2 st = uv / tsize - 0.5;
  vec2 iuv = floor(st);
  vec2 fuv = fract(st);
  vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
  vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
  vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
  vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
  return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
}

void main() {
#ifdef MANUAL_FILTERING
  vec2 coord = vUv - uDt * bilerp(uVelocity, vUv, uTexelSize).xy * uTexelSize;
  vec4 result = bilerp(uSource, coord, uDyeTexelSize);
#else
  vec2 coord = vUv - uDt * texture2D(uVelocity, vUv).xy * uTexelSize;
  vec4 result = texture2D(uSource, coord);
#endif
  float top = smoothstep(${TOP_FADE_START.toFixed(2)}, 0.98, vUv.y);
  float bottom = 1.0 - smoothstep(0.02, ${BOTTOM_FADE_END.toFixed(2)}, vUv.y);
  float side = 1.0 - smoothstep(0.01, ${SIDE_FADE_END.toFixed(2)}, min(vUv.x, 1.0 - vUv.x));
  float left = smoothstep(${TOP_FADE_START.toFixed(2)}, 0.98, 1.0 - vUv.x);
  float right = smoothstep(${TOP_FADE_START.toFixed(2)}, 0.98, vUv.x);
  float extra = uTopDissipation * top + uBottomDissipation * bottom + uSideDissipation * side
    + uLeftDissipation * left + uRightDissipation * right;
  gl_FragColor = result / (1.0 + (uDissipation + extra) * uDt);
}
`;

// The dye drawn over the lens. The mask uses the lens formula exactly:
//   splitX(y) = uSplit + (y - 0.5) * LEAN / uAspect, haunted when uv.x > splitX(uv.y), all haunted when uSplit < -0.3
// uRect is the displayed image in device pixels from the bottom left, so image uv = (frag - rect.xy) / rect.zw.
const DISPLAY_FS = /* glsl */ `
uniform sampler2D uDye;
uniform vec2 uView;      // canvas size in device px
uniform vec4 uRect;
uniform float uSplit;
uniform float uAspect;
uniform float uDpr;
uniform float uGain;
uniform vec3 uHi;        // highlight tint on the edges of the smoke
varying vec2 vUv;

float dens(vec3 c) { return dot(c, vec3(0.3, 0.45, 0.25)); }

void main() {
  vec2 uv = (gl_FragCoord.xy - uRect.xy) / uRect.zw;
  // soft edge inside the displayed image
  float edge = min(min(uv.x, 1.0 - uv.x) * uRect.z, min(uv.y, 1.0 - uv.y) * uRect.w);
  float m = smoothstep(0.0, 14.0 * uDpr, edge);
  // soft edge at the gold slash: only the haunted side
  if (uSplit > -0.3) {
    float sx = uSplit + (uv.y - 0.5) * ${SLASH_LEAN.toFixed(4)} / uAspect;
    float dpx = (uv.x - sx) * uRect.z;
    m *= smoothstep(2.0 * uDpr, 46.0 * uDpr, dpx);
  }
  if (m < 0.003) discard;

  vec2 duv = gl_FragCoord.xy / uView;
  vec2 o = 3.0 * uDpr / uView;
  vec3 c = texture2D(uDye, duv).rgb;
  float dl = dens(texture2D(uDye, duv - vec2(o.x, 0.0)).rgb);
  float dr = dens(texture2D(uDye, duv + vec2(o.x, 0.0)).rgb);
  float dt = dens(texture2D(uDye, duv + vec2(0.0, o.y)).rgb);
  float db = dens(texture2D(uDye, duv - vec2(0.0, o.y)).rgb);
  float dx = dr - dl;
  float dy = dt - db;

  // fake light from the dye gradient: a bump from the density, lit from the upper left
  vec3 n = normalize(vec3(-dx * 10.0, -dy * 10.0, 1.0));
  float diff = clamp(dot(n, normalize(vec3(-0.45, 0.65, 0.62))), 0.0, 1.0);
  vec3 smoke = 1.0 - exp(-c * 1.7); // soft shoulder, so thin smoke stays thin
  vec3 col = smoke * (0.79 + 0.23 * diff); // light weight is a third of before; the flat level is unchanged
  col += smoke * smoothstep(0.25, 0.9, dens(smoke)) * 0.2; // gentle glow where the dye is dense
  col += uHi * clamp(length(vec2(dx, dy)) * 5.0, 0.0, 1.0) * 0.1;
  gl_FragColor = vec4(col * m * uGain, 1.0);
}
`;

// ---------- helpers ----------
/** the original's getResolution: res is the shorter side, the longer side follows the aspect */
function resolution(res, w, h) {
  let aspect = w / h;
  if (aspect < 1) aspect = 1 / aspect;
  const min = Math.max(2, Math.round(res));
  const max = Math.max(2, Math.round(res * aspect));
  return w > h ? { w: max, h: min } : { w: min, h: max };
}

class Pair {
  constructor(a, b) {
    this.read = a;
    this.write = b;
  }
  swap() {
    const t = this.read;
    this.read = this.write;
    this.write = t;
  }
  dispose() {
    this.read.dispose();
    this.write.dispose();
  }
}

export class Ectoplasm {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {{ simRes?: number, dyeRes?: number, iterations?: number }} [opts]
   *   defaults: desktop simRes 128, dyeRes 1024, iterations 20; phones (pointer: coarse) 96, 512, 12
   */
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.cfg = {
      simRes: opts.simRes ?? (phone ? 96 : 128),
      dyeRes: opts.dyeRes ?? (phone ? 512 : 1024),
      iterations: opts.iterations ?? (phone ? 12 : 20),
    };
    this._ok = false;
    this._queue = [];
    this._vp = new THREE.Vector4();
    this._clearColor = new THREE.Color();
    // "up" in client px axes (y down): the target (setUp) and the smoothed value the sim uses
    this._upTarget = { x: 0, y: -1 };
    this._up = { x: 0, y: -1 };
    this._energyPending = 0; // impulse of the splats and bursts since the last step
    this._energy = 0;        // smoothed impulse per frame
    this.w = 1;
    this.h = 1;
    this.simW = 1;
    this.targets = null;
    try {
      this._init();
    } catch (e) {
      console.warn('[hauntblock] ectoplasm unavailable', e);
      this._fail();
    }
  }

  /** true when the device can run it; when false every other method is a no-op */
  get ok() {
    return this._ok;
  }

  _init() {
    const r = this.renderer;
    const ext = r.extensions;
    // half-float colour buffers are needed to render the fluid state
    if (!(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'))) return;
    this.linear = ext.has('OES_texture_half_float_linear');

    this._simTexel = new THREE.Vector2(1, 1);
    this._dyeTexel = new THREE.Vector2(1, 1);
    const sim = { value: this._simTexel };
    const dyeTexel = { value: this._dyeTexel };
    const tex = () => ({ value: null });
    const mat = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({
      vertexShader: BASE_VS,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      side: THREE.DoubleSide,
      ...extra,
    });

    this._curlMat = mat(CURL_FS, { uTexelSize: sim, uVelocity: tex() });
    this._vortMat = mat(VORTICITY_FS, {
      uTexelSize: sim, uVelocity: tex(), uCurl: tex(), uCurlStrength: { value: CURL }, uDt: { value: 0.016 },
      uDye: tex(), uBuoy: { value: new THREE.Vector2() }, uDenseAt: { value: BUOYANCY_DENSE_UPRIGHT },
    });
    this._divMat = mat(DIVERGENCE_FS, { uTexelSize: sim, uVelocity: tex() });
    this._clearMat = mat(CLEAR_FS, { uTexelSize: sim, uTexture: tex(), uValue: { value: PRESSURE_DECAY } });
    this._pressMat = mat(PRESSURE_FS, { uTexelSize: sim, uPressure: tex(), uDivergence: tex() });
    this._gradMat = mat(GRADIENT_FS, { uTexelSize: sim, uPressure: tex(), uVelocity: tex() });
    this._advMat = mat(ADVECTION_FS, {
      uTexelSize: sim,
      uDyeTexelSize: { value: new THREE.Vector2(1, 1) },
      uVelocity: tex(),
      uSource: tex(),
      uDt: { value: 0.016 },
      uDissipation: { value: 0 },
      uTopDissipation: { value: 0 },
      uLeftDissipation: { value: 0 },
      uRightDissipation: { value: 0 },
      uBottomDissipation: { value: 0 },
      uSideDissipation: { value: 0 },
    }, this.linear ? {} : { defines: { MANUAL_FILTERING: '' } });
    this._dispMat = mat(DISPLAY_FS, {
      uTexelSize: dyeTexel,
      uDye: tex(),
      uView: { value: new THREE.Vector2(1, 1) },
      uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSplit: { value: -1 },
      uAspect: { value: 1 },
      uDpr: { value: 1 },
      uGain: { value: 0.85 },
      uHi: { value: new THREE.Vector3(...rgbOf('bone_white')) },
    }, { transparent: true, blending: THREE.AdditiveBlending });
    // splats add into the target in place, so no ping-pong and no full-size pass
    this._splatMat = new THREE.ShaderMaterial({
      vertexShader: SPLAT_VS,
      fragmentShader: SPLAT_FS,
      uniforms: {
        uPoint: { value: new THREE.Vector2() },
        uExtent: { value: new THREE.Vector2() },
        uReach: { value: 0.1 },
        uSigma: { value: 0.025 },
        uRing: { value: 0 },
        uRadial: { value: 0 },
        uAmp: { value: new THREE.Vector3() },
      },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });

    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this._tri = new THREE.Mesh(tri, this._curlMat);
    this._tri.frustumCulled = false;
    this._triScene = new THREE.Scene();
    this._triScene.add(this._tri);
    this._quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this._splatMat);
    this._quad.frustumCulled = false;
    this._quadScene = new THREE.Scene();
    this._quadScene.add(this._quad);
    this._cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const size = r.getSize(new THREE.Vector2());
    this.w = Math.max(1, size.x);
    this.h = Math.max(1, size.y);
    this._alloc();
    this._ok = true;
    // make sure this GPU can really draw into every format we use (some phones lie about the extension)
    const complete = this._with(() => this._probe());
    if (!complete) this._fail();
  }

  _fail() {
    this._ok = false;
    this._queue.length = 0;
    this._energyPending = 0;
    this._energy = 0;
    this._disposeTargets();
  }

  _disposeTargets() {
    const t = this.targets;
    if (!t) return;
    t.vel.dispose();
    t.dye.dispose();
    t.pressure.dispose();
    t.divergence.dispose();
    t.curl.dispose();
    this.targets = null;
  }

  _rt(w, h, format, filter) {
    return new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format,
      minFilter: filter,
      magFilter: filter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });
  }

  /** (re)build the targets for the current canvas size; keeps them when the sizes did not change */
  _alloc() {
    const sim = resolution(this.cfg.simRes, this.w, this.h);
    const dyeSize = resolution(this.cfg.dyeRes, this.w, this.h);
    const t = this.targets;
    if (t && t.sim.w === sim.w && t.sim.h === sim.h && t.dyeSize.w === dyeSize.w && t.dyeSize.h === dyeSize.h) return;
    this._disposeTargets();
    const lin = this.linear ? THREE.LinearFilter : THREE.NearestFilter;
    const near = THREE.NearestFilter;
    const pair = (s, fmt, f) => new Pair(this._rt(s.w, s.h, fmt, f), this._rt(s.w, s.h, fmt, f));
    this.targets = {
      sim,
      dyeSize,
      vel: pair(sim, THREE.RGFormat, lin),
      dye: pair(dyeSize, THREE.RGBAFormat, lin),
      pressure: pair(sim, THREE.RedFormat, near),
      divergence: this._rt(sim.w, sim.h, THREE.RedFormat, near),
      curl: this._rt(sim.w, sim.h, THREE.RedFormat, near),
    };
    this.simW = sim.w;
    this._simTexel.set(1 / sim.w, 1 / sim.h);
    this._dyeTexel.set(1 / dyeSize.w, 1 / dyeSize.h);
    this._advMat.uniforms.uDyeTexelSize.value.copy(this._dyeTexel);
  }

  /** every render target format must be complete, or the fluid stays off */
  _probe() {
    const r = this.renderer;
    const gl = r.getContext();
    const t = this.targets;
    for (const rt of [t.vel.read, t.dye.read, t.pressure.read]) {
      r.setRenderTarget(rt);
      r.clear();
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
    }
    return true;
  }

  /**
   * Runs fn(previousTarget) with autoClear off, then puts back the render target, autoClear and viewport.
   * An error switches the fluid off for good, so a failing GPU can never take the lens down with it.
   */
  _with(fn) {
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const prevAuto = r.autoClear;
    r.getViewport(this._vp);
    r.autoClear = false;
    let out = false;
    try {
      out = fn(prevTarget) !== false;
    } catch (e) {
      console.warn('[hauntblock] ectoplasm switched off', e);
      this._fail();
    } finally {
      r.setRenderTarget(prevTarget);
      r.autoClear = prevAuto;
      if (!prevTarget) r.setViewport(this._vp);
    }
    return out;
  }

  _blit(material, target) {
    this._tri.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this._triScene, this._cam);
  }

  /** canvas size in CSS pixels */
  resize(w, h) {
    if (!(w > 0 && h > 0)) return;
    this.w = w;
    this.h = h;
    if (!this._ok) return;
    this._with(() => this._alloc());
  }

  /**
   * x, y in client CSS px (top left origin), vx, vy in CSS px per second,
   * color: a palette id or [r, g, b] 0..1, radius: multiplier on the base splat radius
   * (a Gaussian with sigma 2.5% of the shorter screen side).
   */
  splat(x, y, vx, vy, color, radius = 1) {
    if (!this._ok || !(isFinite(x) && isFinite(y))) return;
    // CSS px/s -> sim texels/s: the original's advection moves the dye by velocity * texelSize per second
    const k = (this.simW / this.w) * FORCE;
    this._energyPending += Math.min(ENERGY_MAX_IMPULSE, Math.hypot(+vx || 0, +vy || 0) * Math.max(0.05, +radius || 1));
    this._push({
      burst: false,
      u: x / this.w,
      v: 1 - y / this.h,
      vx: (+vx || 0) * k,
      vy: -(+vy || 0) * k,
      rgb: toRgb(color),
      radius: Math.max(0.05, +radius || 1),
    });
  }

  /** a radial outward push plus a ring of dye, for shockwaves */
  burst(x, y, strength = 1, color = 'mist_lilac') {
    if (!this._ok || !(isFinite(x) && isFinite(y))) return;
    this._energyPending += Math.min(ENERGY_MAX_IMPULSE, ENERGY_BURST * Math.max(0.1, +strength || 1));
    this._push({
      burst: true,
      u: x / this.w,
      v: 1 - y / this.h,
      speed: 700 * (this.simW / this.w) * Math.max(0.1, strength),
      rgb: toRgb(color),
      strength: Math.max(0.1, +strength || 1),
    });
  }

  _push(item) {
    if (this._queue.length >= MAX_QUEUE) this._queue.shift();
    this._queue.push(item);
  }

  /** add one Gaussian (or ring) into a target, in place */
  _drawSplat(target, u, v, sigma, ring, radial, amp) {
    const reach = ring + 4 * sigma; // in shorter-side units
    const short = Math.min(this.w, this.h);
    const U = this._splatMat.uniforms;
    U.uPoint.value.set(u, v);
    U.uExtent.value.set((reach * short) / this.w, (reach * short) / this.h);
    U.uReach.value = reach;
    U.uSigma.value = sigma;
    U.uRing.value = ring;
    U.uRadial.value = radial ? 1 : 0;
    U.uAmp.value.set(amp[0], amp[1], amp[2]);
    this.renderer.setRenderTarget(target);
    this.renderer.render(this._quadScene, this._cam);
  }

  _applySplats() {
    const t = this.targets;
    const q = this._queue;
    for (let i = 0; i < q.length; i++) {
      const s = q[i];
      if (!s.burst) {
        const sigma = SIGMA * s.radius;
        this._drawSplat(t.vel.read, s.u, s.v, sigma, 0, false, [s.vx, s.vy, 0]);
        this._drawSplat(t.dye.read, s.u, s.v, sigma, 0, false, [s.rgb[0] * DYE_GAIN, s.rgb[1] * DYE_GAIN, s.rgb[2] * DYE_GAIN]);
      } else {
        const sq = Math.sqrt(s.strength);
        this._drawSplat(t.vel.read, s.u, s.v, 0.07 * sq, 0, true, [s.speed, 0, 0]);
        const g = BURST_DYE * s.strength;
        this._drawSplat(t.dye.read, s.u, s.v, 0.022, 0.06 * sq, false, [s.rgb[0] * g, s.rgb[1] * g, s.rgb[2] * g]);
      }
    }
    q.length = 0;
  }

  /**
   * Buoyancy: dense dye drifts along this screen direction (client px axes, y down), length 0..1.
   * Default (0, -1): up the screen. The sim follows it smoothly (about 0.3 s).
   */
  setUp(x, y) {
    if (!this._ok) return;
    x = +x;
    y = +y;
    if (!(isFinite(x) && isFinite(y))) return;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this._upTarget.x = x;
    this._upTarget.y = y;
  }

  /**
   * 0..1 measure of how hard the fluid is being stirred, from the splats and bursts it was given.
   * CPU only, smoothed, back to 0 in about a second when nothing stirs it.
   */
  energy() {
    if (!this._ok) return 0;
    return clamp(this._energy / ENERGY_FULL, 0, 1);
  }

  /** the strong edge fade goes to the edges the smoke drifts toward: weights 0..1 for top, left and right */
  _edgeWeights() {
    const ux = this._up.x;
    const uy = -this._up.y; // client px (y down) -> texture axes (y up)
    const len = Math.hypot(ux, uy);
    const a = clamp(len / EDGE_TURN_LEN, 0, 1); // a nearly flat phone falls back to "up the screen"
    let nx = 0;
    let ny = 1;
    if (len > 1e-6) {
      nx = (ux / len) * a;
      ny = (uy / len) * a + (1 - a);
    }
    return { top: Math.max(ny, 0), left: Math.max(-nx, 0), right: Math.max(nx, 0) };
  }

  /** advance the simulation; dt is clamped to 1/30 */
  step(dt) {
    if (!this._ok || !(dt > 0)) return;
    dt = Math.min(dt, 1 / 30);
    this._up.x = smoothToward(this._up.x, this._upTarget.x, dt, UP_SMOOTH);
    this._up.y = smoothToward(this._up.y, this._upTarget.y, dt, UP_SMOOTH);
    const impulse = this._energyPending;
    this._energyPending = 0;
    this._energy = smoothToward(this._energy, impulse, dt, impulse > this._energy ? ENERGY_ATTACK : ENERGY_RELEASE);
    const edge = this._edgeWeights();
    // how far up has turned from (0, -1): 0 upright, 1 at 90 degrees or more (also 0 while |up| is too short to tell)
    const upLen = Math.hypot(this._up.x, this._up.y);
    const angle = upLen > 1e-6 ? Math.acos(clamp(-this._up.y / upLen, -1, 1)) : 0;
    const turn = clamp(angle / (Math.PI / 2), 0, 1) * clamp(upLen / BUOYANCY_TURN_LEN, 0, 1);
    const speed = BUOYANCY_SPEED_UPRIGHT + (BUOYANCY_SPEED - BUOYANCY_SPEED_UPRIGHT) * turn;
    const denseAt = BUOYANCY_DENSE_UPRIGHT + (BUOYANCY_DENSE - BUOYANCY_DENSE_UPRIGHT) * turn;
    // dense dye: `speed` px/s once velocity dissipation balances the push (terminal speed = push / dissipation)
    const push = speed * VELOCITY_DISSIPATION * (this.simW / this.w);
    this._with(() => {
      const t = this.targets;
      this._applySplats();

      this._curlMat.uniforms.uVelocity.value = t.vel.read.texture;
      this._blit(this._curlMat, t.curl);

      const vu = this._vortMat.uniforms;
      vu.uVelocity.value = t.vel.read.texture;
      vu.uCurl.value = t.curl.texture;
      vu.uDye.value = t.dye.read.texture;
      vu.uBuoy.value.set(this._up.x * push, -this._up.y * push);
      vu.uDenseAt.value = denseAt;
      vu.uDt.value = dt;
      this._blit(this._vortMat, t.vel.write);
      t.vel.swap();

      this._divMat.uniforms.uVelocity.value = t.vel.read.texture;
      this._blit(this._divMat, t.divergence);

      this._clearMat.uniforms.uTexture.value = t.pressure.read.texture;
      this._blit(this._clearMat, t.pressure.write);
      t.pressure.swap();

      this._pressMat.uniforms.uDivergence.value = t.divergence.texture;
      for (let i = 0; i < this.cfg.iterations; i++) {
        this._pressMat.uniforms.uPressure.value = t.pressure.read.texture;
        this._blit(this._pressMat, t.pressure.write);
        t.pressure.swap();
      }

      this._gradMat.uniforms.uPressure.value = t.pressure.read.texture;
      this._gradMat.uniforms.uVelocity.value = t.vel.read.texture;
      this._blit(this._gradMat, t.vel.write);
      t.vel.swap();

      const au = this._advMat.uniforms;
      au.uDt.value = dt;
      au.uVelocity.value = t.vel.read.texture;
      au.uSource.value = t.vel.read.texture;
      au.uDyeTexelSize.value.copy(this._simTexel);
      au.uDissipation.value = VELOCITY_DISSIPATION;
      au.uTopDissipation.value = 0;
      au.uLeftDissipation.value = 0;
      au.uRightDissipation.value = 0;
      au.uBottomDissipation.value = 0;
      au.uSideDissipation.value = 0;
      this._blit(this._advMat, t.vel.write);
      t.vel.swap();

      au.uVelocity.value = t.vel.read.texture;
      au.uSource.value = t.dye.read.texture;
      au.uDyeTexelSize.value.copy(this._dyeTexel);
      au.uDissipation.value = DYE_DISSIPATION;
      au.uTopDissipation.value = TOP_DISSIPATION * edge.top;
      au.uLeftDissipation.value = TOP_DISSIPATION * edge.left;
      au.uRightDissipation.value = TOP_DISSIPATION * edge.right;
      au.uBottomDissipation.value = BOTTOM_DISSIPATION;
      au.uSideDissipation.value = SIDE_DISSIPATION;
      this._blit(this._advMat, t.dye.write);
      t.dye.swap();
    });
  }

  /**
   * Draw the dye over the current target, additive, masked to the haunted side and the image rect.
   * @param {{ uSplit: {value:number}, uAspect: {value:number}, uRect: {value: THREE.Vector4}, uView: {value: THREE.Vector2} }} mask
   *   the lens uniforms; the mask is the lens formula exactly
   */
  render(mask) {
    if (!this._ok || !mask?.uSplit || !mask.uAspect || !mask.uRect || !mask.uView) return;
    const split = mask.uSplit.value, aspect = mask.uAspect.value;
    // the slash is right of the whole image: nothing is haunted, nothing to draw
    if (split > -0.3 && split - 0.5 * SLASH_LEAN / aspect > 1) return;
    const U = this._dispMat.uniforms;
    U.uSplit.value = split;
    U.uAspect.value = aspect;
    U.uRect.value.copy(mask.uRect.value);
    U.uView.value.copy(mask.uView.value);
    U.uDpr.value = this.renderer.getPixelRatio();
    U.uDye.value = this.targets.dye.read.texture;
    this._with((prev) => this._blit(this._dispMat, prev));
  }

  /** wipe the dye and the flow */
  clear() {
    this._queue.length = 0;
    this._energyPending = 0;
    this._energy = 0;
    if (!this._ok) return;
    const r = this.renderer;
    const alpha = r.getClearAlpha();
    r.getClearColor(this._clearColor);
    this._with(() => {
      r.setClearColor(this._clearColor, 0);
      r.setClearAlpha(0);
      const t = this.targets;
      for (const rt of [t.vel.read, t.vel.write, t.dye.read, t.dye.write, t.pressure.read, t.pressure.write]) {
        r.setRenderTarget(rt);
        r.clear(true, false, false);
      }
    });
    r.setClearColor(this._clearColor, alpha);
  }

  dispose() {
    this._ok = false;
    this._queue.length = 0;
    this._disposeTargets();
    for (const m of [this._curlMat, this._vortMat, this._divMat, this._clearMat, this._pressMat, this._gradMat, this._advMat, this._dispMat, this._splatMat]) m?.dispose();
    this._tri?.geometry.dispose();
    this._quad?.geometry.dispose();
  }
}
