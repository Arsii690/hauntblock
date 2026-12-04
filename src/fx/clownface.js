// HauntBlock · the clown's face paint and tiny top hat, riding the live face mesh · arsii
// A fan homage to Art the Clown (Terrifier, by Damien Leone), changed a little. The paint is drawn once on a
// 1024 x 1024 canvas in the uv space of MediaPipe's canonical face mesh (FACE_UV), then rendered on a mesh built
// from the live landmarks every frame (Face.update(...).faces[i].points, client px). The mesh has holes for
// the eyes and the inner mouth, so the real eyes, mouth and teeth show through.
//
// Premultiplied blending (One, OneMinusSrcAlpha), no depth, drawn right after the lens pass:
//   white paint  dst' = 0.55 a + dst (1 - 0.4 a)   keeps the skin's shading under the chalk
//   black paint  dst' = dst (1 - 0.92 a)
import * as THREE from 'three';
import { FACE_UV, FACE_TRIS } from './facemesh-data.js';
import { pal, palA } from '../art/textures.js';
import { smoothToward } from '../core/motion.js';

const N = 1024; // paint canvas side
const SLOTS = 2; // faces at once
const MESH_N = 468;
const FOLLOW = 50; // per second: how fast the drawn mesh catches the tracked points (hides the 30 Hz steps)
const FADE = 14; // per second: how fast a face paints in and out
const HAT_PIVOT = 230 / 256; // where the hat's brim centre sits in its canvas (fraction from the top)
const HAT_TILT = (15 * Math.PI) / 180; // the hat leans this far to the screen right

// ---------------------------------------------------------------------------------------------------------
// small helpers

/** a small seeded generator, so the brush texture is the same on every run */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** landmark i in paint pixels (uv v is up, canvas y is down) */
const U = (i) => ({ x: FACE_UV[2 * i] * N, y: (1 - FACE_UV[2 * i + 1]) * N });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** points along a quadratic curve a -> q -> b */
function bez(a, q, b, steps = 24) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, s = 1 - t;
    out.push({ x: s * s * a.x + 2 * s * t * q.x + t * t * b.x, y: s * s * a.y + 2 * s * t * q.y + t * t * b.y });
  }
  return out;
}

/** fills a stroke along `pts` whose full width at fraction t (0..1) of the way is width(t) */
function ribbon(ctx, pts, width) {
  const n = pts.length;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x, ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    const h = width(i / (n - 1)) / 2;
    left.push({ x: pts[i].x - ty * h, y: pts[i].y + tx * h });
    right.push({ x: pts[i].x + ty * h, y: pts[i].y - tx * h });
  }
  ctx.beginPath();
  left.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  ctx.fill();
}

function polygon(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

// ---------------------------------------------------------------------------------------------------------
// the face paint, in uv space

// the outline of the face mesh, for the feathered white base
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148,
  176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
// the outer edge of the lips: along the top from corner to corner, then back along the bottom
const LIPS_TOP = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291];
const LIPS_BOTTOM = [375, 321, 405, 314, 17, 84, 181, 91, 146];

function paintFace() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d');
  const black = pal('void_black');
  const rnd = mulberry32(1031);

  // 1. white base over the whole face, feathered at the outline by erasing with growing strokes
  polygon(ctx, OVAL.map(U));
  ctx.fillStyle = pal('bone_white');
  ctx.fill();
  const feather = N * 0.05, steps = 8;
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = palA('void_black', 0.28);
  for (let k = 1; k <= steps; k++) {
    ctx.lineWidth = (2 * feather * k) / steps;
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';

  // black paint with a soft edge (a small blur around a solid shape: paint, not a sticker)
  const ink = (draw) => {
    ctx.save();
    ctx.fillStyle = black;
    ctx.strokeStyle = black;
    ctx.shadowColor = black;
    ctx.shadowBlur = 5;
    draw();
    ctx.restore();
  };

  // 2. the mouth: solid black lips, wider than the real ones, and a long thin grin to a point on each cheek
  const cornerL = U(61), cornerR = U(291);
  const lipMid = mid(U(0), U(17));
  const mouthW = dist(cornerL, cornerR);
  ink(() => {
    const outline = [...LIPS_TOP, ...LIPS_BOTTOM].map(U);
    polygon(ctx, outline);
    ctx.fill();
    ctx.lineWidth = mouthW * 0.1; // the extra half of this is how much wider than the lips the paint is
    ctx.lineJoin = 'round';
    ctx.stroke();
    const sides = [U(234), U(454)];
    for (const c of [cornerL, cornerR]) {
      const dir = Math.sign(c.x - lipMid.x) || 1;
      const side = sides.find((s) => Math.sign(s.x - lipMid.x) === dir) ?? sides[0];
      const reach = Math.abs(side.x - c.x);
      const tip = { x: c.x + dir * reach * 0.8, y: c.y - mouthW * 0.24 };
      const ctrl = { x: c.x + dir * reach * 0.45, y: c.y + mouthW * 0.07 };
      const w0 = mouthW * 0.085;
      ribbon(ctx, bez(c, ctrl, tip, 32), (t) => Math.max(0.5, w0 * Math.pow(1 - t, 1.15)));
    }
  });

  // 3. black diamond eye marks: an almond around each eye and a thin spike above and below
  const eyeLen = dist(U(33), U(133));
  for (const [a, b, up, down] of [[33, 133, 159, 145], [362, 263, 386, 374]]) {
    const A = U(a), B = U(b), c = mid(A, B);
    const len = dist(A, B);
    const ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
    let nx = -uy, ny = ux;
    if (ny > 0) { nx = -nx; ny = -ny; } // the normal points up the face (canvas y down)
    const along = (p) => (p.x - c.x) * nx + (p.y - c.y) * ny;
    const top = Math.max(0, along(U(up))) + len * 0.2;
    const bottom = Math.max(0, -along(U(down))) + len * 0.2;
    const hl = len * 0.68;
    const at = (s, h) => ({ x: c.x + ux * s + nx * h, y: c.y + uy * s + ny * h });
    ink(() => {
      ctx.beginPath();
      ctx.moveTo(at(-hl, 0).x, at(-hl, 0).y);
      ctx.quadraticCurveTo(at(0, 2 * top).x, at(0, 2 * top).y, at(hl, 0).x, at(hl, 0).y);
      ctx.quadraticCurveTo(at(0, -2 * bottom).x, at(0, -2 * bottom).y, at(-hl, 0).x, at(-hl, 0).y);
      ctx.fill();
      const half = len * 0.065, spike = len * 0.72;
      for (const [h, s] of [[top * 0.85, 1], [bottom * 0.85, -1]]) {
        const l = at(-half, s * h), r = at(half, s * h), tip = at(0, s * (h + spike));
        polygon(ctx, [l, tip, r]);
        ctx.fill();
      }
    });
  }

  // 4. thin black brows in a high sharp arch, well above the real brows
  const forehead = U(10);
  for (const [inner, apex, outer] of [[107, 105, 70], [336, 334, 300]]) {
    const I = U(inner), Ap = U(apex), O = U(outer);
    const up = (p, r) => ({ x: p.x, y: p.y - eyeLen * r });
    const i2 = up(I, 0.32);
    const o2 = up(O, 0.22);
    const a2 = { x: Ap.x, y: Math.max(Ap.y - eyeLen * 0.66, forehead.y + N * 0.05) };
    const q1 = { x: i2.x + (a2.x - i2.x) * 0.5, y: i2.y + (a2.y - i2.y) * 0.3 };
    const q2 = { x: a2.x + (o2.x - a2.x) * 0.5, y: a2.y + (o2.y - a2.y) * 0.35 };
    const line = [...bez(i2, q1, a2, 20), ...bez(a2, q2, o2, 20).slice(1)];
    ink(() => ribbon(ctx, line, (t) => Math.max(0.5, eyeLen * 0.075 * Math.pow(Math.sin(Math.PI * t), 0.45))));
  }

  // 5. a small black nose tip
  const nose = U(1);
  ink(() => {
    ctx.beginPath();
    ctx.arc(nose.x, nose.y, eyeLen * 0.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // 6. dry brush: faint streaks that rub the paint thin here and there
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  for (let i = 0; i < 1800; i++) {
    const x = rnd() * N, y = rnd() * N, len = 30 + rnd() * 150, ang = (rnd() - 0.5) * 0.3;
    ctx.strokeStyle = palA('void_black', 0.04 + rnd() * 0.2);
    ctx.lineWidth = 0.8 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';

  return canvas;
}

/** the tiny top hat: black, with a thin lilac band; the brim's centre is at (128, 230) of 256 */
function paintHat() {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const black = pal('void_black');
  const left = 70, right = 186, base = 230, topY = 82;

  // brim
  ctx.fillStyle = black;
  ctx.beginPath();
  ctx.ellipse(128, base, 118, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palA('dusk_violet', 0.7);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(128, base - 1, 117, 16, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  // crown
  ctx.fillStyle = black;
  ctx.beginPath();
  ctx.moveTo(left, base);
  ctx.lineTo(left + 2, topY);
  ctx.lineTo(right - 2, topY);
  ctx.lineTo(right, base);
  ctx.ellipse(128, base, (right - left) / 2, 12, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  // a soft sheen down the left of the crown
  const sheen = ctx.createLinearGradient(left, 0, left + 40, 0);
  sheen.addColorStop(0, palA('dusk_violet', 0.7));
  sheen.addColorStop(1, palA('dusk_violet', 0));
  ctx.fillStyle = sheen;
  ctx.fillRect(left + 3, topY + 6, 40, base - topY - 14);

  // the thin lilac band, curved like the brim
  ctx.fillStyle = pal('mist_lilac');
  ctx.beginPath();
  ctx.moveTo(left + 0.5, base - 30);
  ctx.ellipse(128, base - 30, (right - left) / 2 - 0.5, 10, 0, Math.PI, 0, true);
  ctx.lineTo(right - 0.5, base - 18);
  ctx.ellipse(128, base - 18, (right - left) / 2 - 0.5, 10, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  // the flat top, seen a little from above
  ctx.fillStyle = pal('crypt_shadow');
  ctx.beginPath();
  ctx.ellipse(128, topY, (right - left) / 2 - 1, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palA('fog_violet', 0.6);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(128, topY, (right - left) / 2 - 1, 11, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  return canvas;
}

/** a texture from a canvas, uploaded premultiplied so soft edges filter without dark fringes */
function toTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace; // raw values: the shader works in the same space as the camera pass
  t.premultiplyAlpha = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------------------------------------
// shaders

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// the paint texture is premultiplied: p.rgb = colour * a. Grey paint: white (about 0.86) or black (0).
const FACE_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uBase;
uniform float uA;
varying vec2 vUv;
void main() {
  vec4 p = texture2D(uMap, vUv);
  float white = min(p.a, dot(p.rgb, vec3(0.3333)) / 0.86); // coverage of the white part
  vec3 rgb = p.rgb * (0.55 / 0.86) * uBase;               // 0.55 a for full white
  float a = max(0.0, 0.92 * p.a - white * (0.92 - 0.4 * uBase)); // 0.4 a for white, 0.92 a for black
  gl_FragColor = vec4(rgb, a) * uA;
}`;

const HAT_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uA;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(uMap, vUv) * uA; // already premultiplied
}`;

function makeMaterial(frag, uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: frag,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide, // the screen flips y, so do not cull by winding
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
}

// ---------------------------------------------------------------------------------------------------------

export class ClownFace {
  /** @param {THREE.WebGLRenderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;
    this._base = 1;
    this._size = new THREE.Vector2();
    this.scene = new THREE.Scene();
    // client px, origin top left, y down: a point (x, y) is placed at (x, -y)
    this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, -100, 100);

    this.faceMap = toTexture(paintFace());
    this.hatMap = toTexture(paintHat());
    this.index = new THREE.BufferAttribute(FACE_TRIS, 1);
    this.uv = new THREE.BufferAttribute(FACE_UV, 2);
    this.hatGeo = new THREE.PlaneGeometry(1, 1);
    this.hatGeo.translate(0, HAT_PIVOT - 0.5, 0); // the brim's centre is the origin, so the hat turns about it

    this.slots = [];
    for (let i = 0; i < SLOTS; i++) this.slots.push(this._makeSlot());
  }

  _makeSlot() {
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(MESH_N * 3), 3);
    pos.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pos);
    geo.setAttribute('uv', this.uv);
    geo.setIndex(this.index);
    const faceMat = makeMaterial(FACE_FRAG, {
      uMap: { value: this.faceMap },
      uBase: { value: this._base },
      uA: { value: 0 },
    });
    const hatMat = makeMaterial(HAT_FRAG, { uMap: { value: this.hatMap }, uA: { value: 0 } });
    const mesh = new THREE.Mesh(geo, faceMat);
    const hat = new THREE.Mesh(this.hatGeo, hatMat);
    for (const m of [mesh, hat]) {
      m.frustumCulled = false; // the vertices move every frame
      m.visible = false;
      this.scene.add(m);
    }
    mesh.renderOrder = 1;
    hat.renderOrder = 2;
    return { geo, pos, faceMat, hatMat, mesh, hat, pts: new Float32Array(MESH_N * 2), size: 100, center: { x: 0, y: 0 }, live: false, fade: 0 };
  }

  /** 0..1: how strong the white base of the face paint is (the body costume already whitens the skin) */
  set base(v) {
    this._base = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
    for (const s of this.slots) s.faceMat.uniforms.uBase.value = this._base;
  }
  get base() {
    return this._base;
  }

  /**
   * @param {{ faces: Array<{ points?: Float32Array, size?: number, center?: {x:number,y:number} }> } | Array<any>} faces from Face.update
   * @param {number} dt seconds
   * @param {number} [t] seconds (unused: the paint holds still on the face)
   */
  update(faces, dt, t = 0) { // eslint-disable-line no-unused-vars
    const list = (Array.isArray(faces) ? faces : faces?.faces) ?? [];
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    const follow = 1 - Math.exp(-FOLLOW * dt);

    // give each tracked face the slot of the nearest face it had a moment ago, else a free slot
    const taken = new Set();
    const assigned = new Array(this.slots.length).fill(null);
    for (const f of list) {
      if (!f?.points || f.points.length < MESH_N * 2) continue;
      const c = f.center ?? { x: f.points[2 * 1], y: f.points[2 * 1 + 1] };
      let best = -1, bd = (f.size || 100) * 1.5;
      this.slots.forEach((s, i) => {
        if (!s.live || taken.has(i)) return;
        const d = Math.hypot(s.center.x - c.x, s.center.y - c.y);
        if (d < bd) { bd = d; best = i; }
      });
      if (best < 0) best = this.slots.findIndex((s, i) => !s.live && !taken.has(i));
      if (best < 0) best = this.slots.findIndex((s, i) => !taken.has(i));
      if (best < 0) continue;
      taken.add(best);
      assigned[best] = f;
    }

    this.slots.forEach((s, i) => {
      const f = assigned[i];
      if (f) {
        if (!s.live) { // a new face: start exactly on it
          s.pts.set(f.points);
          s.size = f.size || 100;
        } else {
          for (let k = 0; k < s.pts.length; k++) s.pts[k] += (f.points[k] - s.pts[k]) * follow;
          s.size += ((f.size || s.size) - s.size) * follow;
        }
        s.center = f.center ?? s.center;
        s.live = true;
      } else {
        s.live = false;
      }
      s.fade = smoothToward(s.fade, s.live ? 1 : 0, dt, FADE);
      if (!s.live && s.fade < 0.01) s.fade = 0;
      const show = s.fade > 0;
      s.mesh.visible = s.hat.visible = show;
      if (!show) return;
      s.faceMat.uniforms.uA.value = s.fade;
      s.hatMat.uniforms.uA.value = s.fade;
      this._place(s);
    });
  }

  /** moves one slot's mesh onto its points and sets the hat on top of the head */
  _place(s) {
    const p = s.pts, pos = s.pos.array;
    for (let i = 0; i < MESH_N; i++) {
      pos[3 * i] = p[2 * i];
      pos[3 * i + 1] = -p[2 * i + 1];
      pos[3 * i + 2] = 0;
    }
    s.pos.needsUpdate = true;

    // roll: the line between the outer eye corners, left to right on the screen
    let ax = p[2 * 33], ay = p[2 * 33 + 1], bx = p[2 * 263], by = p[2 * 263 + 1];
    if (bx < ax) { [ax, bx] = [bx, ax]; [ay, by] = [by, ay]; }
    const roll = Math.atan2(-(by - ay), bx - ax);
    // up the face, in world axes (y up): from the chin to the forehead
    let ux = p[2 * 10] - p[2 * 152], uy = -(p[2 * 10 + 1] - p[2 * 152 + 1]);
    const ul = Math.hypot(ux, uy) || 1;
    ux /= ul;
    uy /= ul;
    const w = s.size * 0.55;
    const lift = s.size * 0.04;
    s.hat.position.set(p[2 * 10] + ux * lift, -p[2 * 10 + 1] + uy * lift, 0.1);
    s.hat.rotation.z = roll - HAT_TILT;
    s.hat.scale.set(w, w, 1);
  }

  /** draw right after the lens pass and before the ectoplasm and the creatures */
  render() {
    if (!this.slots.some((s) => s.mesh.visible)) return;
    const r = this.renderer;
    r.getSize(this._size);
    const { x: w, y: h } = this._size;
    const cam = this.camera;
    if (cam.right !== w || cam.bottom !== -h) {
      cam.left = 0;
      cam.right = w;
      cam.top = 0;
      cam.bottom = -h;
      cam.updateProjectionMatrix();
    }
    const autoClear = r.autoClear;
    r.autoClear = false; // paint over the lens, do not wipe it
    r.render(this.scene, cam);
    r.autoClear = autoClear;
  }

  /** hides every face at once */
  clear() {
    for (const s of this.slots) {
      s.live = false;
      s.fade = 0;
      s.mesh.visible = s.hat.visible = false;
    }
  }

  dispose() {
    this.clear();
    for (const s of this.slots) {
      this.scene.remove(s.mesh, s.hat);
      s.geo.dispose();
      s.faceMat.dispose();
      s.hatMat.dispose();
    }
    this.hatGeo.dispose();
    this.faceMap.dispose();
    this.hatMap.dispose();
  }
}
