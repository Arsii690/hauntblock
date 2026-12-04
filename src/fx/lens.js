// HauntBlock · the live lens: one full-screen pass of the haunted look over a camera or a photo · arsii
import * as THREE from 'three';
import { HAUNT_UNIFORMS, HAUNT_FUNCS } from './haunt-glsl.js';
import { imageToGrid, brightestCell, luminance } from '../core/grid.js';
import { SLASH_LEAN } from '../core/motion.js';

const MAX_HOLES = 6; // keep in step with uHoles[6] in the lens shader

export function hauntUniforms() {
  return {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uPortal: { value: new THREE.Vector3(0.72, 0.6, 0.15) },
    uPortalOpen: { value: 0 },
    uFog: { value: 0 },
    uSplit: { value: -1 },
    uPxH: { value: 800 },
    uHaunt: { value: 1 },
    uMoth: { value: new THREE.Vector3(0.5, 0.5, 0) },
  };
}

const vertexShader = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragmentShader = /* glsl */ `
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uView;
uniform vec4 uRect;   // displayed image: x, y (from bottom left), w, h in device pixels
uniform float uMirror;
uniform float uHasSrc;
uniform sampler2D uHist;  // spectral echo history at half resolution: rgb = smoothed past frame, a = how much it differs from now
uniform float uEcho;      // 1 while the echo runs (live camera only)
uniform sampler2D uBody;  // body mask from src/play/body.js: r skin, g hair, b clothes, a whole person
uniform float uBodyOn;    // 0 .. 1, eases in and out when a mask is set or removed
uniform vec4 uHoles[6];   // soft ellipses where the costume lets the real camera show: centre x, y and radii x, y in displayed image uv
uniform float uHoleN;     // how many of uHoles are in use
${HAUNT_UNIFORMS}
${HAUNT_FUNCS}

// The clown costume (a fan homage to Art the Clown): skin, face, hair and clothes in bright chalk white.
// The camera luma only adds a little shading, so the face and the folds keep their shape. The edge of the
// person is soft (smoothstep on the person alpha), never a hard cut-out.
// Returns the costume colour in rgb and how much of this pixel it covers in a.
vec4 clownCostume(vec3 cam, vec2 tuv, vec2 uv) {
  if (uBodyOn < 0.002) return vec4(cam, 0.0);
  vec4 m = texture2D(uBody, tuv);
  float w = uBodyOn * smoothstep(0.08, 0.7, m.a);
  // the real eyes and the open mouth: no whitening inside each soft ellipse (the edge is the outer 30% of the radius)
  float hole = 0.0;
  for (int i = 0; i < 6; i++) {
    if (float(i) < uHoleN) {
      vec2 q = (uv - uHoles[i].xy) / max(uHoles[i].zw, vec2(1e-4));
      hole = max(hole, 1.0 - smoothstep(0.7, 1.0, length(q)));
    }
  }
  w *= 1.0 - hole;
  if (w < 0.002) return vec4(cam, 0.0);
  float l = dot(cam, vec3(0.2126, 0.7152, 0.0722));
  vec3 cool = mix(vec3(1.0), C_spirit_blue, 0.06);
  // white = 0.80 + 0.22 * luma: even the darkest skin stays a light chalk
  vec3 skin = vec3(0.80 + 0.22 * l) * cool;
  vec3 fabric = vec3(0.80 + 0.22 * smoothstep(0.03, 0.85, l)) * cool;
  float skinK = clamp(m.r / max(m.a, 0.05), 0.0, 1.0);
  vec3 body = min(mix(fabric, skin, skinK), vec3(1.0));
  return vec4(body, w);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uRect.xy) / uRect.zw;
  if (uHasSrc < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {
    vec2 s = gl_FragCoord.xy / uView;
    float f = fbm(s * 3.0 + vec2(uTime * 0.03, 0.0));
    gl_FragColor = vec4(mix(C_void_black, C_crypt_shadow, f), 1.0);
    return;
  }
  vec2 tuv = vec2(uMirror > 0.5 ? 1.0 - uv.x : uv.x, uv.y);
  vec3 cam = texture2D(uSrc, tuv).rgb;
  // the costume changes the camera colour before the haunt grade, which then touches it only lightly
  vec4 clown = clownCostume(cam, tuv, uv);
  cam = mix(cam, clown.rgb, clown.a);
  // only motion differs from the history, so still parts get no glow; the split decides which side shows it
  vec3 echo = vec3(0.0);
  if (uEcho > 0.5) {
    vec4 hs = texture2D(uHist, gl_FragCoord.xy / uView);
    float hl = dot(hs.rgb, vec3(0.2126, 0.7152, 0.0722));
    echo = mix(C_fog_violet, C_mist_lilac, smoothstep(0.1, 0.7, hl)) * hs.a * 0.95;
  }
  gl_FragColor = vec4(hauntSplitEchoBody(cam, uv, uTime, echo, clown.a), 1.0);
}
`;

// History pass: the screen at half resolution, drawn with the same cover or contain fit as the lens.
// It moves the old history toward the new frame and writes how far apart they were into alpha.
const histFragment = /* glsl */ `
precision highp float;
uniform sampler2D uSrc;
uniform sampler2D uHist;
uniform vec2 uView;
uniform vec4 uRect;
uniform float uMirror;
uniform vec2 uHalf;    // size of this target in pixels
uniform float uK;      // how far to move toward the new frame, 0..1
uniform float uReset;  // 1: no usable history, start from the new frame
vec3 grab(vec2 sc) {
  vec2 uv = (sc * uView - uRect.xy) / uRect.zw;
  return texture2D(uSrc, vec2(uMirror > 0.5 ? 1.0 - uv.x : uv.x, uv.y)).rgb;
}
void main() {
  vec2 sc = gl_FragCoord.xy / uHalf;
  vec2 o = 0.25 / uHalf;
  // four taps average the frame down, so sensor noise and thin edges do not read as motion
  vec3 cur = 0.25 * (grab(sc + o) + grab(sc - o) + grab(sc + vec2(o.x, -o.y)) + grab(sc + vec2(-o.x, o.y)));
  vec4 old = texture2D(uHist, sc);
  if (uReset > 0.5) old = vec4(cur, 0.0);
  float d = length(cur - old.rgb);
  gl_FragColor = vec4(mix(old.rgb, cur, uK), smoothstep(0.09, 0.42, d));
}
`;

/** Half-float history when the device can render to it, else 8-bit (the echo is soft, so 8-bit is enough). */
function historyType(renderer) {
  const ex = renderer.extensions;
  return ex.has('EXT_color_buffer_float') || ex.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
}

export class Lens {
  constructor() {
    this.uniforms = {
      uSrc: { value: null },
      uView: { value: new THREE.Vector2(1, 1) },
      uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uMirror: { value: 0 },
      uHasSrc: { value: 0 },
      uHist: { value: null },
      uEcho: { value: 0 },
      uBody: { value: null },
      uBodyOn: { value: 0 },
      uHoles: { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 1, 1)) },
      uHoleN: { value: 0 },
      ...hauntUniforms(),
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false,
    });
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.srcW = 1;
    this.srcH = 1;
    this.fit = 'cover';
    this.mirror = false;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; // CSS pixels, from top left
    this.view = { w: 1, h: 1, dpr: 1 };
    this.source = null;
    this.hist = null; // spectral echo state, only exists while a live camera is shown
    this.body = null; // the body mask texture while the costume is wanted (owned by src/play/body.js)
    this._bodyK = 0; // linear costume fade 0..1, uBodyOn is its eased value
    this._bodyT = null; // uTime at the last fade step
    this._holes = []; // the ellipses last given to setHoles, in client px
  }

  /**
   * Where the clown costume lets the real camera show (eyes, open mouth): up to 6 soft ellipses in client px,
   * { x, y, rx, ry }. An empty list clears them. They are turned into displayed image uv here. Client px already
   * hold the mirror (the face tracker applies it before calling toClient), so the shader compares them with the
   * displayed uv and needs no flip of its own.
   * @param {Array<{x:number,y:number,rx:number,ry:number}>} list
   */
  setHoles(list) {
    this._holes = Array.isArray(list) ? list.slice(0, MAX_HOLES) : [];
    this._applyHoles();
  }

  _applyHoles() {
    const u = this.uniforms, r = this.rect;
    let n = 0;
    for (const h of this._holes) {
      if (!(h && Number.isFinite(h.x) && Number.isFinite(h.y) && h.rx > 0 && h.ry > 0)) continue;
      const c = this.toImage(h.x, h.y);
      u.uHoles.value[n++].set(c.u, c.v, h.rx / r.w, h.ry / r.h);
    }
    u.uHoleN.value = n;
  }

  /** The clown costume: a mask from Body (r skin, g hair, b clothes, a person) or null. It eases in and out over about 0.4 s. */
  setBody(texture) {
    this.body = texture || null;
    if (this.body) this.uniforms.uBody.value = this.body;
  }

  /** Moves the costume fade toward its target by the real frame time. */
  _stepBody() {
    const u = this.uniforms;
    const now = u.uTime.value;
    const dt = this._bodyT === null ? 0 : Math.min(Math.max(now - this._bodyT, 0), 0.1);
    this._bodyT = now;
    const target = this.body ? 1 : 0;
    const step = dt / 0.4;
    this._bodyK = target > this._bodyK ? Math.min(target, this._bodyK + step) : Math.max(target, this._bodyK - step);
    const k = this._bodyK;
    u.uBodyOn.value = k * k * (3 - 2 * k);
    if (k === 0 && !this.body) u.uBody.value = null; // fully faded out: let go of the mask
  }

  /** The live camera is on screen (a photo, the sample room or a frozen frame is not live). */
  isLive() {
    const el = this.source;
    return !!el && typeof HTMLVideoElement !== 'undefined' && el instanceof HTMLVideoElement
      && el.readyState >= 2 && this.uniforms.uHasSrc.value > 0.5;
  }

  /** Draws the lens. With a live camera it first moves the echo history toward the new frame. */
  render(renderer) {
    const u = this.uniforms;
    this._stepBody();
    let echo = false;
    if (!this.isLive()) {
      this._releaseHistory();
    } else if (u.uHaunt.value > 0.01 && u.uSplit.value - (0.5 * SLASH_LEAN) / u.uAspect.value < 1) {
      echo = this._stepHistory(renderer);
    } else if (this.hist) {
      this.hist.reset = true; // the haunted side is off screen, so the history goes stale
    }
    u.uEcho.value = echo ? 1 : 0;
    renderer.render(this.scene, this.camera);
  }

  /** @returns {boolean} true when uHist holds a history to show */
  _stepHistory(renderer) {
    const u = this.uniforms;
    const w = Math.max(2, Math.round((this.view.w * this.view.dpr) / 2));
    const h = Math.max(2, Math.round((this.view.h * this.view.dpr) / 2));
    let H = this.hist;
    if (!H) {
      const mk = () => new THREE.WebGLRenderTarget(w, h, {
        type: historyType(renderer), format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
      });
      const a = mk(), b = mk();
      const hu = {
        uSrc: u.uSrc, uView: u.uView, uRect: u.uRect, uMirror: u.uMirror,
        uHist: { value: null }, uHalf: { value: new THREE.Vector2(w, h) }, uK: { value: 1 }, uReset: { value: 1 },
      };
      const material = new THREE.ShaderMaterial({
        uniforms: hu, vertexShader, fragmentShader: histFragment,
        depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      });
      const geometry = new THREE.PlaneGeometry(2, 2);
      const quad = new THREE.Mesh(geometry, material);
      quad.frustumCulled = false;
      const scene = new THREE.Scene();
      scene.add(quad);
      H = this.hist = { a, b, read: a, w, h, hu, material, geometry, scene, lastT: u.uTime.value - 1 / 60, reset: true };
    } else if (H.w !== w || H.h !== h) {
      H.a.setSize(w, h);
      H.b.setSize(w, h);
      H.w = w;
      H.h = h;
      H.hu.uHalf.value.set(w, h);
      H.reset = true;
    }
    const dt = u.uTime.value - H.lastT;
    if (dt > 0) {
      H.lastT = u.uTime.value;
      if (dt > 0.25) H.reset = true; // the page was away: old frames mean nothing
      const write = H.read === H.a ? H.b : H.a;
      H.hu.uHist.value = H.read.texture;
      H.hu.uK.value = H.reset ? 1 : 1 - Math.pow(0.9, dt * 60); // 0.9 per frame at 60 fps, whatever the real rate
      H.hu.uReset.value = H.reset ? 1 : 0;
      const prevTarget = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
      renderer.autoClear = false; // every texel is overwritten
      renderer.setRenderTarget(write);
      renderer.render(H.scene, this.camera);
      renderer.setRenderTarget(prevTarget);
      renderer.autoClear = prevAuto;
      H.read = write;
      H.reset = false;
    }
    u.uHist.value = H.read.texture;
    return true;
  }

  _releaseHistory() {
    const H = this.hist;
    if (!H) return;
    H.a.dispose();
    H.b.dispose();
    H.material.dispose();
    H.geometry.dispose();
    this.hist = null;
    this.uniforms.uHist.value = null;
  }

  /** @param {THREE.Texture} texture @param {HTMLVideoElement|HTMLCanvasElement|HTMLImageElement} el */
  setSource(texture, el, w, h, { fit = 'cover', mirror = false } = {}) {
    if (this.uniforms.uSrc.value && this.uniforms.uSrc.value !== texture) this.uniforms.uSrc.value.dispose();
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    this.uniforms.uSrc.value = texture;
    this.uniforms.uHasSrc.value = 1;
    this.source = el;
    if (this.hist) this.hist.reset = true; // a new picture: the old history no longer matches it
    this.srcW = w;
    this.srcH = h;
    this.fit = fit;
    this.mirror = mirror;
    this.uniforms.uMirror.value = mirror ? 1 : 0;
    this.uniforms.uAspect.value = w / h;
    this.layout(this.view.w, this.view.h, this.view.dpr);
  }

  layout(w, h, dpr) {
    this.view = { w, h, dpr };
    const s = this.fit === 'cover' ? Math.max(w / this.srcW, h / this.srcH) : Math.min(w / this.srcW, h / this.srcH);
    const dw = this.srcW * s, dh = this.srcH * s;
    this.rect = { x: (w - dw) / 2, y: (h - dh) / 2, w: dw, h: dh };
    this.uniforms.uView.value.set(w * dpr, h * dpr);
    // shader rect is measured from the bottom left; the layout is centred so y is symmetric
    this.uniforms.uRect.value.set(this.rect.x * dpr, this.rect.y * dpr, dw * dpr, dh * dpr);
    this.uniforms.uPxH.value = dh * dpr;
    this._applyHoles();
  }

  /** client (CSS px from top left) -> image uv (y up) */
  toImage(cx, cy) {
    return { u: (cx - this.rect.x) / this.rect.w, v: 1 - (cy - this.rect.y) / this.rect.h };
  }

  /** image uv -> client px */
  toClient(u, v) {
    return { x: this.rect.x + u * this.rect.w, y: this.rect.y + (1 - v) * this.rect.h };
  }

  /** the part of the image that is on screen, in uv */
  visibleUv() {
    const a = this.toImage(0, this.view.h), b = this.toImage(this.view.w, 0);
    return { u0: Math.max(0, a.u), v0: Math.max(0, a.v), u1: Math.min(1, b.u), v1: Math.min(1, b.v) };
  }
}

/** Finds the brightest spot of the current source on a small grid, in image uv. */
export class LightFinder {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  /** @returns {{u:number,v:number,lum:number}|null} */
  find(el, w, h, mirror) {
    if (!el || !w || !h) return null;
    const gw = 40, gh = Math.max(1, Math.round((40 * h) / w));
    this.canvas.width = gw;
    this.canvas.height = gh;
    try {
      // drawing the frame this small already averages it, so one hot pixel can't win
      this.ctx.drawImage(el, 0, 0, gw, gh);
      const d = this.ctx.getImageData(0, 0, gw, gh).data;
      const colors = imageToGrid(d, gw, gh, gw, gh);
      const { x, y } = brightestCell(colors, gw, gh);
      const i = (y * gw + x) * 3;
      let u = (x + 0.5) / gw;
      const v = 1 - (y + 0.5) / gh;
      if (mirror) u = 1 - u;
      return { u, v, lum: luminance(colors[i], colors[i + 1], colors[i + 2]) };
    } catch {
      return null;
    }
  }
}
