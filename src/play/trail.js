// HauntBlock · gold ink for sigils, and the ghost fingertips of a tracked hand · arsii
// Drawn in screen pixels over the lens and the diorama, so it also shows up in saved stills and clips.
import * as THREE from 'three';
import { pal, paintedTexture } from '../art/textures.js';

const MAX = 700;

/** brightness across the ribbon as a 1 x 64 texture: f(d) where d is 0 in the middle and 1 at the edges */
function crossFade(f) {
  const h = 64;
  const data = new Uint8Array(h * 4);
  for (let j = 0; j < h; j++) {
    const v = Math.round(255 * Math.max(0, Math.min(1, f(Math.abs((j + 0.5) / h - 0.5) * 2))));
    data.set([v, v, v, 255], j * 4);
  }
  const tex = new THREE.DataTexture(data, 1, h, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
const EDGE = Math.exp(-4.5);
/** soft light: a bell curve that reaches 0 at the edges */
const SOFT = (d) => (Math.exp(-4.5 * d * d) - EDGE) / (1 - EDGE);
/** a solid stroke with a feathered edge */
const INK = (d) => (d < 0.5 ? 1 : 1 - (d - 0.5) / 0.5);

function ribbon(colorId, opacity, profile) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
  const uv = new Float32Array(MAX * 2 * 2);
  for (let i = 0; i < MAX; i++) uv[i * 4 + 3] = 1; // v runs 0 to 1 across the ribbon
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const idx = [];
  for (let i = 0; i < MAX - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({
    map: crossFade(profile), color: new THREE.Color(pal(colorId)), transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  return m;
}

function dot(colorId, size, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: paintedTexture('glow'), color: new THREE.Color(pal(colorId)), transparent: true,
    opacity, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
  }));
  s.scale.setScalar(size);
  s.visible = false;
  return s;
}

export class Trail {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);
    this.glow = ribbon('lantern_glow', 0.2, SOFT);
    this.core = ribbon('flame_core', 0.95, INK);
    this.scene.add(this.glow, this.core);
    this.pts = [];
    this.state = 'idle'; // idle | draw | cast | fizzle
    this.kind = null;
    this.age = 0;
    this.center = { x: 0, y: 0 };
    this.sparks = Array.from({ length: 60 }, () => {
      const s = dot('lantern_glow', 16, 0);
      this.scene.add(s);
      return { s, life: 0, vx: 0, vy: 0 };
    });
    this.nextSpark = 0;
    this.tips = Array.from({ length: 5 }, () => {
      const s = dot('lantern_glow', 26, 0.85);
      this.scene.add(s);
      return s;
    });
    this.seed = 1;
  }

  rnd() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  resize(w, h) {
    this.camera.right = w;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
  }

  get busy() {
    return this.state !== 'idle';
  }

  begin(x, y) {
    this.pts = [{ x, y }];
    this.state = 'draw';
    this.age = 0;
    this.core.material.color.set(pal('flame_core'));
    this.glow.material.color.set(pal('lantern_glow'));
  }

  add(x, y) {
    const l = this.pts[this.pts.length - 1];
    if (l && Math.hypot(x - l.x, y - l.y) < 3) return;
    if (this.pts.length < MAX) this.pts.push({ x, y });
    this.spark(x, y, 1);
  }

  spark(x, y, n, speed = 60) {
    for (let k = 0; k < n; k++) {
      const p = this.sparks[this.nextSpark];
      this.nextSpark = (this.nextSpark + 1) % this.sparks.length;
      const a = this.rnd() * Math.PI * 2;
      p.s.position.set(x, -y, 0);
      p.vx = Math.cos(a) * speed * (0.4 + this.rnd());
      p.vy = Math.sin(a) * speed * (0.4 + this.rnd()) + 30;
      p.life = 0.45 + this.rnd() * 0.3;
      p.s.visible = true;
    }
  }

  centerOf() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of this.pts) {
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }

  /** the sigil worked: the ink flares and gathers (circle), cracks white (zigzag) or flows away (eight) */
  cast(kind) {
    this.state = 'cast';
    this.kind = kind;
    this.age = 0;
    this.center = this.centerOf();
    this.core.material.color.set(pal('flame_core'));
    this.glow.material.color.set(pal(kind === 'zigzag' ? 'flame_core' : kind === 'circle' ? 'mist_lilac' : 'lantern_glow'));
    for (let i = 0; i < this.pts.length; i += 6) this.spark(this.pts[i].x, this.pts[i].y, 1, 140);
  }

  /** not a sigil: the ink turns to ash and falls */
  fizzle() {
    if (this.state !== 'draw') return;
    this.state = 'fizzle';
    this.age = 0;
    this.core.material.color.set(pal('pale_ash'));
    this.glow.material.color.set(pal('fog_violet'));
  }

  clear() {
    this.state = 'idle';
    this.pts = [];
    this.core.geometry.setDrawRange(0, 0);
    this.glow.geometry.setDrawRange(0, 0);
  }

  /** ghost fingertips for a tracked hand (client px), or [] to hide them */
  setTips(tips, t = 0) {
    this.tips.forEach((s, i) => {
      const p = tips[i];
      s.visible = !!p;
      if (p) {
        s.position.set(p.x, -p.y, 0);
        s.scale.setScalar(22 + Math.sin(t * 6 + i) * 4);
      }
    });
  }

  build(widthCore, widthGlow, map) {
    const n = this.pts.length;
    for (const [mesh, width] of [[this.core, widthCore], [this.glow, widthGlow]]) {
      const pos = mesh.geometry.attributes.position.array;
      for (let i = 0; i < n; i++) {
        const a = map(this.pts[Math.max(0, i - 1)], i);
        const b = map(this.pts[Math.min(n - 1, i + 1)], i);
        const p = map(this.pts[i], i);
        let tx = b.x - a.x, ty = b.y - a.y;
        const l = Math.hypot(tx, ty) || 1;
        tx /= l; ty /= l;
        const taper = Math.min(1, (i + 1) / 10, (n - i) / 6);
        const w = width * (0.35 + 0.65 * taper);
        pos.set([p.x - ty * w, -(p.y + tx * w), 0, p.x + ty * w, -(p.y - tx * w), 0], i * 6);
      }
      mesh.geometry.attributes.position.needsUpdate = true;
      mesh.geometry.setDrawRange(0, Math.max(0, (n - 1) * 6));
    }
  }

  update(dt, t) {
    for (const p of this.sparks) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.s.position.x += p.vx * dt;
      p.s.position.y += p.vy * dt;
      p.vy -= 160 * dt;
      p.s.material.opacity = Math.max(0, Math.min(1, p.life * 2.2));
      p.s.scale.setScalar(10 + 10 * Math.max(0, p.life));
      if (p.life <= 0) p.s.visible = false;
    }
    if (this.state === 'idle' || this.pts.length < 2) return;
    this.age += dt;
    const id = (p) => p;
    if (this.state === 'draw') {
      const pulse = 1 + Math.sin(t * 12) * 0.08;
      this.core.material.opacity = 0.95;
      this.glow.material.opacity = 0.62;
      this.build(3.6 * pulse, 24 * pulse, id);
    } else if (this.state === 'cast') {
      const T = this.kind === 'zigzag' ? 0.5 : 0.75;
      const k = Math.min(1, this.age / T);
      const c = this.center;
      let map = id;
      if (this.kind === 'circle') {
        const s = 1 - 0.75 * k * k;
        map = (p) => ({ x: c.x + (p.x - c.x) * s, y: c.y + (p.y - c.y) * s });
      } else if (this.kind === 'zigzag') {
        map = (p, i) => ({ x: p.x + Math.sin(i * 1.7 + t * 90) * 5 * (1 - k), y: p.y + Math.cos(i * 2.3 + t * 70) * 5 * (1 - k) });
      } else {
        map = (p) => ({ x: p.x, y: p.y - 40 * k });
      }
      const flare = this.kind === 'zigzag' ? 3.2 : 1.8;
      this.core.material.opacity = (1 - k) * 0.95;
      this.glow.material.opacity = 0.85 * (1 - k);
      this.build(3.4 * (1 + (flare - 1) * (1 - k)), 18 * flare * (1 - k * 0.5), map);
      if (k >= 1) this.clear();
    } else if (this.state === 'fizzle') {
      const k = Math.min(1, this.age / 0.6);
      this.core.material.opacity = 0.7 * (1 - k);
      this.glow.material.opacity = 0.28 * (1 - k);
      this.build(2.6, 12, (p, i) => ({ x: p.x + Math.sin(i * 0.9) * 6 * k, y: p.y + 70 * k * k * (0.6 + 0.4 * Math.sin(i * 1.3) ** 2) }));
      if (k >= 1) this.clear();
    }
  }
}
