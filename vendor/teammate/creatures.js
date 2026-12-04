// HauntBlock · Lanternmoth and Gloomling rigs and how they move · arsii
// Rigs are rounded boxes with painted textures. 1 brief unit = 2.5 cm.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { paintedTexture, pal } from '../art/textures.js';
import { mulberry32 } from '../core/rng.js';
import { figureEight, smoothToward, easeInOutCubic, clamp } from '../core/motion.js';

const U = 0.025;

/** Creatures only exist on the haunted side: every creature material shares this plane list. */
export const CLIP = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6)];

function std(opts) {
  return new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, clippingPlanes: CLIP, ...opts });
}

export function glowSprite(colorId, size, opacity = 1) {
  const m = new THREE.SpriteMaterial({
    map: paintedTexture('glow'),
    color: new THREE.Color(pal(colorId)),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity,
    clippingPlanes: CLIP,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
}

const box = (w, h, d, r = 0.2) => new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * r);
const easeOutBack = (x) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

// ---------- Gloomling ----------

export class Gloomling {
  constructor(seed) {
    this.rnd = mulberry32(seed);
    this.phase = this.rnd() * Math.PI * 2;
    this.group = new THREE.Group();
    this.rig = new THREE.Group();
    this.group.add(this.rig);

    const skin = paintedTexture('ghostSkin');
    const face = paintedTexture('ghostFace');
    const ghost = std({ map: skin, emissive: pal('mist_lilac'), emissiveMap: skin, emissiveIntensity: 0.55, transparent: true, opacity: 0.85 });
    const faceMat = std({ map: face, emissive: pal('pale_ash'), emissiveMap: face, emissiveIntensity: 0.45, transparent: true, opacity: 0.9 });
    const body = new THREE.Mesh(box(12 * U, 12 * U, 12 * U, 0.28), [ghost, ghost, ghost, ghost, faceMat, ghost]);
    this.rig.add(body);

    const wax = paintedTexture('wax');
    const candle = new THREE.Mesh(box(3 * U, 5 * U, 3 * U, 0.25), std({ map: wax, emissive: pal('candle_wax'), emissiveMap: wax, emissiveIntensity: 0.25 }));
    candle.position.y = 6 * U + 2.5 * U;
    this.rig.add(candle);
    this.flame = glowSprite('lantern_glow', 0.16, 0.95);
    this.flame.position.y = 6 * U + 5 * U + 0.03;
    this.core = glowSprite('flame_core', 0.06, 1);
    this.core.position.copy(this.flame.position);
    this.rig.add(this.flame, this.core);

    this.arms = [-1, 1].map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * (6 * U + 1.6 * U), 0.02, 0);
      const arm = new THREE.Mesh(box(3 * U, 5 * U, 3 * U, 0.3), ghost);
      arm.position.y = -2.5 * U;
      pivot.add(arm);
      this.rig.add(pivot);
      return pivot;
    });

    this.frags = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(box(3 * U, 3 * U, 3 * U, 0.3), ghost);
      this.rig.add(m);
      this.frags.push(m);
    }

    // a bigger invisible ball makes tapping easy on a phone
    this.hit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.userData.gloomling = this;
    this.group.add(this.hit);

    this.state = 'emerge';
    this.age = 0;
    this.from = new THREE.Vector3();
    this.to = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.prevX = 0;
    this.yaw = 0;
  }

  spawn(at, forward, scale) {
    this.scale = scale;
    this.from.copy(at);
    this.to.copy(at).addScaledVector(forward, 0.55 * scale).add(new THREE.Vector3((this.rnd() - 0.5) * 0.3 * scale, -0.12 * scale, 0));
    this.pos.copy(this.from);
    this.target.copy(this.to);
    this.state = 'emerge';
    this.age = 0;
    this.group.visible = true;
  }

  pickTarget(bounds) {
    const r = this.rnd;
    this.target.set(
      THREE.MathUtils.lerp(bounds.min.x, bounds.max.x, r()),
      THREE.MathUtils.lerp(bounds.min.y, bounds.max.y, r()),
      THREE.MathUtils.lerp(bounds.min.z, bounds.max.z, r()),
    );
  }

  poof() {
    if (this.state === 'poof' || this.state === 'gone') return false;
    this.state = 'poof';
    this.age = 0;
    return true;
  }

  update(dt, t, bounds) {
    this.age += dt;
    const s = this.scale;
    if (this.state === 'emerge') {
      const k = clamp(this.age / 1.5, 0, 1);
      this.pos.lerpVectors(this.from, this.to, easeInOutCubic(k));
      this.group.scale.setScalar(Math.max(0.001, easeOutBack(k) * s));
      if (k >= 1) {
        this.state = 'float';
        this.pickTarget(bounds);
      }
    } else if (this.state === 'float') {
      this.pos.x = smoothToward(this.pos.x, this.target.x, dt, 0.45);
      this.pos.y = smoothToward(this.pos.y, this.target.y, dt, 0.45);
      this.pos.z = smoothToward(this.pos.z, this.target.z, dt, 0.45);
      if (this.pos.distanceTo(this.target) < 0.08 * s || this.age > 9) {
        this.pickTarget(bounds);
        this.age = 0;
      }
      this.group.scale.setScalar(s);
    } else if (this.state === 'poof') {
      const k = clamp(this.age / 0.3, 0, 1);
      this.group.scale.setScalar(Math.max(0.001, (1 - k) * s * (1 + k * 0.6)));
      this.rig.rotation.y += dt * 18;
      if (k >= 1) {
        this.state = 'gone';
        this.group.visible = false;
      }
    }
    const vx = (this.pos.x - this.prevX) / Math.max(dt, 1e-3);
    this.prevX = this.pos.x;
    this.yaw = smoothToward(this.yaw, clamp(vx * 2.2, -0.7, 0.7), dt, 4);
    if (this.state !== 'poof') this.rig.rotation.y = this.yaw;
    const bob = Math.sin(t * Math.PI + this.phase) * 0.035 * s;
    this.group.position.set(this.pos.x, this.pos.y + bob, this.pos.z);
    const swing = Math.sin(t * 5 + this.phase) * (0.25 + Math.min(Math.abs(vx), 1) * 0.5);
    this.arms[0].rotation.x = swing;
    this.arms[1].rotation.x = -swing;
    this.frags.forEach((m, i) => {
      const a = t * 0.9 + (i / 5) * Math.PI * 2 + this.phase;
      m.position.set(Math.cos(a) * 0.075, -6 * U - 0.05 - (i % 2) * 0.03 + Math.sin(t * 2 + i) * 0.01, Math.sin(a) * 0.075);
      m.rotation.set(a, a * 0.7, 0);
    });
    const fl = 0.9 + Math.sin(t * 23 + this.phase) * 0.06 + Math.sin(t * 37) * 0.04;
    this.flame.scale.setScalar(0.16 * fl);
    this.core.scale.setScalar(0.06 * fl);
  }
}

// ---------- Lanternmoth ----------

export class Lanternmoth {
  constructor(seed) {
    this.rnd = mulberry32(seed);
    this.phase = this.rnd() * 10;
    this.group = new THREE.Group();
    const bodyTex = paintedTexture('mothBody');
    const faceTex = paintedTexture('mothFace');
    const fur = std({ map: bodyTex, emissive: pal('dusk_violet'), emissiveMap: bodyTex, emissiveIntensity: 0.35 });
    const faceMat = std({ map: faceTex, emissive: pal('fog_violet'), emissiveMap: faceTex, emissiveIntensity: 0.35 });
    const body = new THREE.Mesh(box(7 * U, 7 * U, 7 * U, 0.25), [fur, fur, fur, fur, faceMat, fur]);
    this.group.add(body);

    const lanternTex = paintedTexture('lantern');
    const lantern = new THREE.Mesh(
      box(4.4 * U, 5.2 * U, 4.4 * U, 0.15),
      std({ map: lanternTex, emissive: pal('lantern_glow'), emissiveMap: lanternTex, emissiveIntensity: 1.6 }),
    );
    lantern.position.y = 3.5 * U + 3.4 * U;
    this.group.add(lantern);
    const iron = std({ color: pal('crypt_shadow'), roughness: 0.4, metalness: 0.6 });
    const cap = new THREE.Mesh(box(5.2 * U, 1 * U, 5.2 * U, 0.3), iron);
    cap.position.y = lantern.position.y + 3.1 * U;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(1.5 * U, 0.3 * U, 6, 16), iron);
    handle.position.y = cap.position.y + 1.6 * U;
    this.group.add(cap, handle);
    this.glow = glowSprite('lantern_glow', 0.55, 0.85);
    this.glow.position.copy(lantern.position);
    this.core = glowSprite('flame_core', 0.12, 1);
    this.core.position.copy(lantern.position);
    this.group.add(this.glow, this.core);
    this.lantern = lantern;

    [-1, 1].forEach((s) => {
      const a = new THREE.Mesh(box(0.5 * U, 6 * U, 0.5 * U, 0.4), iron);
      a.position.set(s * 2.2 * U, 3.5 * U + 3 * U, 3 * U);
      a.rotation.z = -s * 0.35;
      a.rotation.x = 0.3;
      this.group.add(a);
    });

    const wingTex = paintedTexture('wing', 256);
    const wingMat = std({
      map: wingTex, emissive: pal('bone_white'), emissiveMap: wingTex, emissiveIntensity: 0.3,
      transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, depthWrite: false,
    });
    const makeWing = (w, h) => {
      const g = new THREE.PlaneGeometry(w, h);
      g.translate(w / 2, 0, 0);
      return g;
    };
    const front = makeWing(15 * U, 11 * U);
    const back = makeWing(10.5 * U, 8 * U);
    this.wings = [];
    for (const s of [-1, 1]) {
      for (const [geo, y, z] of [[front, 0.035, -0.005], [back, -0.06, -0.012]]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * 3.4 * U, y, z);
        pivot.scale.x = s;
        const m = new THREE.Mesh(geo, wingMat);
        m.rotation.z = geo === back ? -0.35 : 0.18;
        pivot.add(m);
        this.group.add(pivot);
        this.wings.push({ pivot, s, back: geo === back });
      }
    }
    this.s = 0;
    this.prev = new THREE.Vector3();
    this.center = new THREE.Vector3();
    this.hasCenter = false;
  }

  /** where the lantern is in world space (for light on the walls) */
  lanternWorld(out) {
    return this.lantern.getWorldPosition(out);
  }

  update(dt, t, target, size) {
    if (!this.hasCenter) {
      this.center.copy(target);
      this.hasCenter = true;
    }
    this.center.x = smoothToward(this.center.x, target.x, dt, 0.7);
    this.center.y = smoothToward(this.center.y, target.y, dt, 0.7);
    this.center.z = smoothToward(this.center.z, target.z, dt, 0.7);
    this.s += dt * 0.85;
    const [x, y, z] = figureEight(this.s + this.phase, this.center.x, this.center.y, this.center.z, 0.42 * size, 0.3 * size, 0.28 * size);
    this.group.position.set(x, y + Math.sin(t * 3.1) * 0.02 * size, z);
    this.group.scale.setScalar(size);
    const vx = x - this.prev.x;
    this.prev.set(x, y, z);
    this.group.rotation.y = smoothToward(this.group.rotation.y, clamp(vx * 40, -0.6, 0.6), dt, 3);
    this.group.rotation.z = smoothToward(this.group.rotation.z, clamp(-vx * 30, -0.3, 0.3), dt, 3);
    const flap = Math.sin(t * Math.PI * 2 * 6 + this.phase);
    for (const w of this.wings) w.pivot.rotation.y = (w.back ? 0.75 : 0.87) * flap * -1 + 0.15;
    const fl = 0.92 + Math.sin(t * 19) * 0.05 + Math.sin(t * 31 + 1) * 0.03;
    this.glow.scale.setScalar(0.55 * fl);
    this.core.scale.setScalar(0.12 * fl);
  }
}

// ---------- the swarm ----------

export class Creatures {
  /** @param {{ size?: number, maxGloomlings?: number, moths?: number, seed?: number }} opts */
  constructor({ size = 1, maxGloomlings = 3, moths = 1, seed = 7 } = {}) {
    this.size = size;
    this.max = maxGloomlings;
    this.group = new THREE.Group();
    this.moths = [];
    for (let i = 0; i < moths; i++) {
      const m = new Lanternmoth(seed + i * 11);
      m.s = i * Math.PI;
      this.moths.push(m);
      this.group.add(m.group);
    }
    this.light = new THREE.PointLight(pal('lantern_glow'), 2.2, 3 * size, 1.6);
    this.group.add(this.light);
    this.gloomlings = [];
    this.seed = seed;
    this.spawnAt = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.bounds = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
    this.mothTarget = new THREE.Vector3();
    this.spawnTimer = 1.2;
    this.portalOpen = false;
    this.sent = 0;
    this.particles = [];
    this.onSpawn = null;
    this.onPoof = null;
    this._v = new THREE.Vector3();
  }

  setPortal(point, forward) {
    this.spawnAt.copy(point);
    if (forward) this.forward.copy(forward).normalize();
  }

  clearGloomlings() {
    for (const g of this.gloomlings) this.group.remove(g.group);
    this.gloomlings = [];
  }

  hitTargets() {
    return this.gloomlings.filter((g) => g.state === 'float' || g.state === 'emerge').map((g) => g.hit);
  }

  /** tap with a raycaster; returns true when a Gloomling was sent home */
  tap(raycaster) {
    const hits = raycaster.intersectObjects(this.hitTargets(), false);
    if (!hits.length) return false;
    const g = hits[0].object.userData.gloomling;
    if (g.poof()) {
      this.sent += 1;
      this.burst(g.group.position);
      this.onPoof?.(this.sent);
      return true;
    }
    return false;
  }

  burst(at) {
    const mats = ['bone_white', 'mist_lilac', 'pale_ash'].map((id) =>
      new THREE.MeshBasicMaterial({ color: pal(id), transparent: true, clippingPlanes: CLIP }));
    const geo = box(0.035 * this.size, 0.035 * this.size, 0.035 * this.size, 0.3);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(geo, mats[i % 3]);
      m.position.copy(at);
      const a = (i / 14) * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.8 + 0.4, Math.sin(a * 3) * 0.5).multiplyScalar(0.9 * this.size);
      this.group.add(m);
      this.particles.push({ m, v, life: 0.7 });
    }
    const flash = glowSprite('mist_lilac', 0.9 * this.size, 1);
    flash.position.copy(at);
    this.group.add(flash);
    this.particles.push({ m: flash, v: new THREE.Vector3(), life: 0.35, flash: true });
  }

  update(dt, t) {
    for (const m of this.moths) m.update(dt, t, this.mothTarget, this.size);
    if (this.moths[0]) {
      this.moths[0].lanternWorld(this._v);
      this.light.position.copy(this._v);
    }
    const alive = this.gloomlings.filter((g) => g.state !== 'gone');
    if (this.portalOpen && alive.length < this.max) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 2.5 + (this.gloomlings.length % 3);
        let g = this.gloomlings.find((x) => x.state === 'gone');
        if (!g) {
          g = new Gloomling(this.seed * 7 + this.gloomlings.length * 13);
          this.gloomlings.push(g);
          this.group.add(g.group);
        }
        g.spawn(this.spawnAt, this.forward, this.size);
        this.onSpawn?.();
      }
    }
    for (const g of this.gloomlings) if (g.state !== 'gone') g.update(dt, t, this.bounds);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.flash) {
        p.m.material.opacity = Math.max(0, p.life / 0.35);
      } else {
        p.v.y -= 1.2 * dt * this.size;
        p.m.position.addScaledVector(p.v, dt);
        p.m.rotation.x += dt * 8;
        p.m.scale.setScalar(Math.max(0.01, p.life / 0.7));
      }
      if (p.life <= 0) {
        this.group.remove(p.m);
        this.particles.splice(i, 1);
      }
    }
  }
}

/** Standard lights for a scene with creatures in it. */
export function creatureLights() {
  const g = new THREE.Group();
  g.add(new THREE.HemisphereLight(pal('pale_ash'), pal('deep_violet'), 1.6));
  g.add(new THREE.AmbientLight(pal('mist_lilac'), 0.7));
  const key = new THREE.DirectionalLight(pal('candle_wax'), 0.8);
  key.position.set(1, 2, 3);
  g.add(key);
  return g;
}
