// HauntBlock · the frozen frame as a 3D diorama you can look around in · arsii
// It starts exactly on the photo, then opens up in depth while the camera glides in (one continuous shot).
import * as THREE from 'three';
import { HAUNT_UNIFORMS, HAUNT_FUNCS } from '../fx/haunt-glsl.js';
import { hauntUniforms } from '../fx/lens.js';
import { Creatures, creatureLights, CLIP } from './creatures.js';
import { paintedTexture, pal } from '../art/textures.js';
import { springStep, easeInOutCubic, clamp, smoothToward } from '../core/motion.js';
import { mulberry32 } from '../core/rng.js';

const FOV = 50;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

const vertexShader = /* glsl */ `
uniform sampler2D uDepth;
uniform float uDepthScale;
uniform float uOpen;
uniform float uTunnel;
uniform float uCamDist;
${HAUNT_UNIFORMS}
varying vec2 vUv;
varying float vD;
void main() {
  vUv = uv;
  float d = texture2D(uDepth, uv).r;
  vD = d;
  vec2 p = (uv - uPortal.xy) * vec2(uAspect, 1.0) / max(uPortal.z, 1e-3);
  p.y *= 0.82;
  float r = length(p);
  float z = (d - 0.5) * uDepthScale * uOpen;
  z -= smoothstep(1.15, 0.45, r) * uTunnel * uOpen * uPortalOpen;
  vec3 pos = position;
  pos.xy *= (uCamDist - z) / uCamDist;
  pos.z = z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const fragmentShader = /* glsl */ `
precision highp float;
uniform sampler2D uPhoto;
${HAUNT_UNIFORMS}
${HAUNT_FUNCS}
varying vec2 vUv;
varying float vD;
void main() {
  vec3 cam = texture2D(uPhoto, vUv).rgb;
  vec3 col = hauntAll(cam, vUv, uTime);
  col = mix(col, C_deep_violet, (1.0 - vD) * 0.2);
  float edge = clamp(fwidth(vD) * 14.0, 0.0, 1.0);
  col = mix(col, C_void_black, edge * 0.55);
  gl_FragColor = vec4(col, 1.0);
}
`;

const sparkVert = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uSize;
varying float vA;
void main() {
  vec3 p = position;
  p.y += mod(uTime * 0.03 + aPhase, 1.6) - 0.8;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA = 0.5 + 0.5 * sin(uTime * 2.4 + aPhase * 40.0);
  gl_PointSize = uSize * (0.6 + vA) / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const sparkFrag = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
varying float vA;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(uColor * t.rgb, t.a * vA);
}
`;

export class Diorama {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(pal('void_black'));
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 60);
    this.uniforms = {
      uPhoto: { value: null },
      uDepth: { value: null },
      uDepthScale: { value: 0.9 },
      uOpen: { value: 0 },
      uTunnel: { value: 1.6 },
      uCamDist: { value: 2 },
      ...hauntUniforms(),
    };
    this.creatures = new Creatures({ size: 0.36, maxGloomlings: 4, moths: 2, seed: 23 });
    this.scene.add(creatureLights(), this.creatures.group);
    this.raycaster = new THREE.Raycaster();
    this.mesh = null;
    this.wisps = [];
    this.stream = [];
    this.view = { w: 1, h: 1 };
    this.ctl = {
      yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, dist: { x: 2, v: 0 },
      tx: { x: 0, v: 0 }, ty: { x: 0, v: 0 }, tz: { x: 0, v: 0 },
      goal: { yaw: 0, pitch: 0, dist: 2, tx: 0, ty: 0, tz: 0 },
    };
    this.age = 0;
    this.userAt = -100;
    this.tilt = { yaw: 0, pitch: 0 };
    this._v = new THREE.Vector3();
  }

  /**
   * @param {{ photo: HTMLCanvasElement, depth: {data: Uint8Array, width: number, height: number},
   *   portal: THREE.Vector3, light: {u:number,v:number,lum:number}|null, fit: 'cover'|'contain', side?: number }} o
   */
  build(o) {
    this.dispose();
    const aspect = o.photo.width / o.photo.height;
    this.aspect = aspect;
    this.fit = o.fit;
    this.side = o.side ?? 1;
    const u = this.uniforms;
    u.uAspect.value = aspect;
    u.uPortal.value.copy(o.portal);
    u.uPortalOpen.value = 1;
    u.uFog.value = 1;
    u.uSplit.value = -1;

    const photo = new THREE.CanvasTexture(o.photo);
    photo.colorSpace = THREE.NoColorSpace;
    photo.minFilter = THREE.LinearFilter;
    photo.generateMipmaps = false;
    u.uPhoto.value = photo;

    const { data, width, height } = o.depth;
    this.depth = o.depth;
    const rgba = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const v = data[(height - 1 - y) * width + x];
        const i = (y * width + x) * 4;
        rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
        rgba[i + 3] = 255;
      }
    const dt = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
    dt.minFilter = THREE.LinearFilter;
    dt.magFilter = THREE.LinearFilter;
    dt.generateMipmaps = false;
    dt.needsUpdate = true;
    u.uDepth.value = dt;

    const segX = 200, segY = clamp(Math.round(200 / aspect), 100, 280);
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, extensions: { derivatives: true } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * aspect, 2, segX, segY), mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    this.layoutCamera();
    const L = this.L;
    u.uCamDist.value = L;
    const c = this.ctl;
    c.yaw.x = 0; c.pitch.x = 0; c.dist.x = L; c.tx.x = 0; c.ty.x = 0; c.tz.x = 0;
    for (const k of ['yaw', 'pitch', 'dist', 'tx', 'ty', 'tz']) c[k].v = 0;
    c.goal = { yaw: 0.15 * this.side, pitch: 0.06, dist: L * 0.78, tx: 0, ty: -0.06, tz: -0.1 };
    this.age = 0;
    this.userAt = -100;

    this.buildFog(aspect);
    this.buildSparkles(aspect);

    // creatures: Gloomlings come out of the rift tunnel, the moth goes to the brightest light
    const pz = this.surfaceZ(o.portal.x, o.portal.y) - u.uTunnel.value * 0.85;
    this.portalWorld = this.pointAt(o.portal.x, o.portal.y, pz);
    this.creatures.clearGloomlings();
    this.creatures.setPortal(this.portalWorld, new THREE.Vector3(0, -0.12, 1));
    this.creatures.bounds.min.set(-aspect * 0.55, -0.6, -0.15);
    this.creatures.bounds.max.set(aspect * 0.55, 0.35, 0.32);
    const lu = o.light && o.light.lum > 150 ? o.light : { u: o.portal.x - 0.12, v: o.portal.y + 0.08 };
    this.mothHome = this.pointAt(lu.u, lu.v, this.surfaceZ(lu.u, lu.v) + 0.22);
    this.creatures.mothTarget.copy(this.mothHome);
    this.creatures.portalOpen = false;
    CLIP[0].set(new THREE.Vector3(0, 0, -1), 1e6);
  }

  /** depth (0..1, 1 = near) at an image uv, from the CPU copy */
  depthAt(uu, vv) {
    const { data, width, height } = this.depth;
    const x = clamp(Math.round(uu * (width - 1)), 0, width - 1);
    const y = clamp(Math.round((1 - vv) * (height - 1)), 0, height - 1);
    return data[y * width + x] / 255;
  }

  surfaceZ(uu, vv) {
    return (this.depthAt(uu, vv) - 0.5) * this.uniforms.uDepthScale.value;
  }

  pointAt(uu, vv, z, out = new THREE.Vector3()) {
    const L = this.L, s = (L - z) / L;
    return out.set((uu - 0.5) * 2 * this.aspect * s, (vv - 0.5) * 2 * s, z);
  }

  /**
   * The screen rectangle the room's photo covers right now, in the lens convention: x, y (from the bottom left),
   * w, h in device pixels, clamped to the canvas. The four corners of the photo plane are placed at their surface
   * depth (scaled by the current depth opening, like the vertex shader does) and projected through the camera.
   * @param {THREE.Vector4} out  e.g. the mask's uRect value
   * @param {number} [dpr]  device pixels per CSS pixel of the canvas
   */
  screenRect(out, dpr = 1) {
    if (!this.mesh) return out;
    const W = this.view.w * dpr, H = this.view.h * dpr;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 4; k++) {
      const uu = k & 1, vv = k >> 1;
      const z = this.surfaceZ(uu, vv) * this.uniforms.uOpen.value;
      const c = this.toClient(this.pointAt(uu, vv, z, this._rc ??= new THREE.Vector3()));
      x0 = Math.min(x0, c.x * dpr);
      x1 = Math.max(x1, c.x * dpr);
      // client y runs down, the shader rect is measured up from the bottom
      y0 = Math.min(y0, H - c.y * dpr);
      y1 = Math.max(y1, H - c.y * dpr);
    }
    x0 = clamp(x0, 0, W);
    x1 = clamp(x1, 0, W);
    y0 = clamp(y0, 0, H);
    y1 = clamp(y1, 0, H);
    return out.set(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  }

  layoutCamera() {
    const va = this.view.w / this.view.h;
    const fitH = 1 / TAN, fitW = this.aspect / (TAN * va);
    this.L = this.fit === 'cover' ? Math.min(fitH, fitW) : Math.max(fitH, fitW) * 1.04;
  }

  resize(w, h) {
    this.view = { w, h };
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  buildFog(aspect) {
    const rnd = mulberry32(99);
    const tex = paintedTexture('fog', 128);
    for (let i = 0; i < 30; i++) {
      const m = new THREE.SpriteMaterial({
        map: tex, color: new THREE.Color(pal(i % 3 ? 'fog_violet' : 'mist_lilac')),
        transparent: true, depthWrite: false, opacity: 0.0,
      });
      const s = new THREE.Sprite(m);
      const sc = 0.7 + rnd() * 1.1;
      s.scale.set(sc * 1.6, sc, 1);
      s.position.set((rnd() * 2 - 1) * aspect * 1.1, -1.05 + rnd() * 0.55, -0.35 + rnd() * 0.95);
      s.userData = { speed: (0.025 + rnd() * 0.05) * (rnd() < 0.5 ? -1 : 1), base: 0.16 + rnd() * 0.16, ph: rnd() * 6 };
      this.scene.add(s);
      this.wisps.push(s);
    }
    for (let i = 0; i < 12; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(pal('mist_lilac')), transparent: true, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(m);
      s.userData = { t: i / 12 };
      this.scene.add(s);
      this.stream.push(s);
    }
  }

  buildSparkles(aspect) {
    const rnd = mulberry32(5);
    const n = 220;
    const pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rnd() * 2 - 1) * aspect * 1.05;
      pos[i * 3 + 1] = -1 + rnd() * 1.7;
      pos[i * 3 + 2] = -0.4 + rnd() * 1.2;
      ph[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    this.sparkUniforms = {
      uTime: { value: 0 }, uSize: { value: 26 }, uMap: { value: paintedTexture('glow', 64) },
      uColor: { value: new THREE.Color(pal('bone_white')) },
    };
    const m = new THREE.ShaderMaterial({
      uniforms: this.sparkUniforms, vertexShader: sparkVert, fragmentShader: sparkFrag,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.sparks = new THREE.Points(g, m);
    this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);
  }

  drag(dx, dy, t) {
    const g = this.ctl.goal;
    g.yaw = clamp(g.yaw - dx * 0.0035, -0.5, 0.5);
    g.pitch = clamp(g.pitch + dy * 0.0028, -0.28, 0.3);
    this.userAt = t;
  }

  zoom(f, t) {
    const g = this.ctl.goal;
    g.dist = clamp(g.dist * f, this.L * 0.42, this.L * 1.02);
    this.userAt = t;
  }

  /** phone tilt in radians around a resting pose */
  setTilt(yaw, pitch) {
    this.tilt.yaw = clamp(yaw, -0.35, 0.35);
    this.tilt.pitch = clamp(pitch, -0.25, 0.25);
  }

  tap(cx, cy) {
    const ndc = new THREE.Vector2((cx / this.view.w) * 2 - 1, 1 - (cy / this.view.h) * 2);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.creatures.tap(this.raycaster);
  }

  ray(cx, cy) {
    this.raycaster.setFromCamera(new THREE.Vector2((cx / this.view.w) * 2 - 1, 1 - (cy / this.view.h) * 2), this.camera);
    return this.raycaster;
  }

  /** client px -> a point on a plane facing the room at depth z (where the creatures fly) */
  fromClient(cx, cy, z = 0.12, out = new THREE.Vector3()) {
    const r = this.ray(cx, cy).ray;
    this._plane ??= new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._plane.constant = -z;
    return r.intersectPlane(this._plane, out) || out.copy(r.origin).addScaledVector(r.direction, 1.2);
  }

  /** world point -> client px, through the diorama camera (same shape as LensWorld.toClient) */
  toClient(p) {
    this._tc ??= new THREE.Vector3();
    this.camera.updateMatrixWorld();
    const q = this._tc.copy(p).project(this.camera);
    return { x: ((q.x + 1) / 2) * this.view.w, y: ((1 - q.y) / 2) * this.view.h };
  }

  presence(on, cx = 0, cy = 0, kind = 'candle') {
    this._pp ??= new THREE.Vector3();
    this.creatures.setPresence(on, on ? this.fromClient(cx, cy, 0.12, this._pp) : this._pp, kind);
    return on;
  }

  /** a Gloomling whose body is under the finger (tighter than the tap target) */
  pick(cx, cy) {
    const g = this.creatures.pick(this.ray(cx, cy));
    if (!g) return null;
    this._pp ??= new THREE.Vector3();
    const q = this._pp.copy(g.pos).project(this.camera);
    const x = ((q.x + 1) / 2) * this.view.w, y = ((1 - q.y) / 2) * this.view.h;
    const dist = Math.max(0.2, this.camera.position.distanceTo(g.pos));
    const px = (0.17 * this.creatures.size * this.view.h) / (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    return Math.hypot(x - cx, y - cy) <= Math.max(26, px) ? g : null;
  }

  grab(g) {
    return this.creatures.grab(g);
  }

  hold(g, cx, cy) {
    this._pp ??= new THREE.Vector3();
    this.creatures.hold(g, this.fromClient(cx, cy, g.pos.z, this._pp));
  }

  release(g, vx, vy) {
    const dist = this.camera.position.distanceTo(g.pos);
    const k = (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.view.h;
    this._pp ??= new THREE.Vector3();
    return this.creatures.release(g, this._pp.set(vx * k, -vy * k, 0));
  }

  update(dt, t) {
    if (!this.mesh) return;
    this.age += dt;
    const u = this.uniforms;
    u.uTime.value = t;
    this.sparkUniforms.uTime.value = t;
    // the glide: depth opens while the camera moves in on springs
    u.uOpen.value = easeInOutCubic(clamp((this.age - 0.15) / 2.6, 0, 1));
    const c = this.ctl, g = c.goal;
    const gliding = this.age < 0.35;
    const idle = t - this.userAt > 4 && this.age > 3.2;
    const drift = idle ? { yaw: Math.sin(t * 0.21) * 0.14, pitch: Math.sin(t * 0.17) * 0.05 } : { yaw: 0, pitch: 0 };
    const w = this.age < 3.5 ? 1.9 : 3.2;
    if (!gliding) {
      c.yaw = springStep(c.yaw, g.yaw + drift.yaw + this.tilt.yaw, dt, w);
      c.pitch = springStep(c.pitch, g.pitch + drift.pitch + this.tilt.pitch, dt, w);
      c.dist = springStep(c.dist, g.dist, dt, w * 0.8);
      c.tx = springStep(c.tx, g.tx, dt, w);
      c.ty = springStep(c.ty, g.ty, dt, w);
      c.tz = springStep(c.tz, g.tz, dt, w);
    }
    const target = this._v.set(c.tx.x, c.ty.x, c.tz.x);
    const cp = Math.cos(c.pitch.x);
    this.camera.position.set(
      target.x + Math.sin(c.yaw.x) * cp * c.dist.x,
      target.y + Math.sin(c.pitch.x) * c.dist.x,
      target.z + Math.cos(c.yaw.x) * cp * c.dist.x,
    );
    this.camera.lookAt(target);

    // fog wisps drift and breathe; they fade in with the depth
    for (const s of this.wisps) {
      const d = s.userData;
      s.position.x += d.speed * dt;
      const lim = this.aspect * 1.25;
      if (s.position.x > lim) s.position.x = -lim;
      if (s.position.x < -lim) s.position.x = lim;
      s.material.opacity = d.base * u.uOpen.value * (0.75 + 0.25 * Math.sin(t * 0.6 + d.ph));
    }
    // a stream of fog pours out of the rift
    for (const s of this.stream) {
      const d = s.userData;
      d.t = (d.t + dt * 0.12) % 1;
      const k = d.t;
      s.position.set(
        this.portalWorld.x + Math.sin(k * 5 + t * 0.3) * 0.08,
        this.portalWorld.y - k * 1.1,
        this.portalWorld.z + 0.5 + k * 1.2,
      );
      s.scale.set(0.5 + k * 1.4, 0.35 + k * 0.8, 1);
      s.material.opacity = Math.sin(k * Math.PI) * 0.3 * u.uOpen.value;
    }

    const cr = this.creatures;
    if (this.age > 2.2 && !cr.portalOpen) {
      cr.portalOpen = true;
      cr.spawnTimer = 0.2;
    }
    cr.update(dt, t);
    const m = cr.moths[0];
    if (m) {
      m.lanternWorld(this._v);
      const L = this.L, s = (L - this._v.z) / L;
      u.uMoth.value.set(this._v.x / (2 * this.aspect * s) + 0.5, this._v.y / (2 * s) + 0.5, 1);
    }
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
      this.uniforms.uPhoto.value?.dispose();
      this.uniforms.uDepth.value?.dispose();
      this.mesh = null;
    }
    for (const s of [...this.wisps, ...this.stream]) {
      this.scene.remove(s);
      s.material.dispose();
    }
    this.wisps = [];
    this.stream = [];
    if (this.sparks) {
      this.scene.remove(this.sparks);
      this.sparks.geometry.dispose();
      this.sparks.material.dispose();
      this.sparks = null;
    }
  }
}
