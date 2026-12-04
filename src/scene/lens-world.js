// HauntBlock · the 3D layer over the live lens: creatures that only live on the haunted side · arsii
import * as THREE from 'three';
import { Creatures, creatureLights, CLIP } from './creatures.js';
import { slashX, isHaunted } from '../core/motion.js';

const DEPTH = 2.8; // how far in front of the camera the creatures fly (metres-ish)

export class LensWorld {
  /** @param {import('../fx/lens.js').Lens} lens */
  constructor(lens) {
    this.lens = lens;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 50);
    this.creatures = new Creatures({ size: 0.72, maxGloomlings: 3, moths: 1, seed: 11 });
    this.scene.add(creatureLights(), this.creatures.group);
    this.raycaster = new THREE.Raycaster();
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._h = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._q = new THREE.Vector3();
    this.light = null;
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** image uv -> a direction in camera space at z = -1 */
  dir(u, v, out) {
    const p = this.lens.toClient(u, v);
    const nx = (p.x / this.lens.view.w) * 2 - 1;
    const ny = 1 - (p.y / this.lens.view.h) * 2;
    const ty = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    return out.set(nx * ty * this.camera.aspect, ny * ty, -1);
  }

  /** image uv -> world point at a distance */
  at(u, v, dist, out = new THREE.Vector3()) {
    return this.dir(u, v, out).multiplyScalar(dist);
  }

  ndcFromClient(cx, cy, out = new THREE.Vector2()) {
    return out.set((cx / this.lens.view.w) * 2 - 1, 1 - (cy / this.lens.view.h) * 2);
  }

  /** client px -> a world point at a distance in front of the camera */
  fromClient(cx, cy, dist = DEPTH, out = new THREE.Vector3()) {
    const nx = (cx / this.lens.view.w) * 2 - 1, ny = 1 - (cy / this.lens.view.h) * 2;
    const ty = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    return out.set(nx * ty * this.camera.aspect, ny * ty, -1).multiplyScalar(dist);
  }

  /** world point -> client px */
  toClient(p) {
    const q = this._q.copy(p).project(this.camera);
    return { x: ((q.x + 1) / 2) * this.lens.view.w, y: ((1 - q.y) / 2) * this.lens.view.h };
  }

  /** is this spot of the screen on the haunted side of the gold line? */
  hauntedAt(cx, cy) {
    const u = this.lens.uniforms;
    if (u.uSplit.value < -0.3) return true;
    const im = this.lens.toImage(cx, cy);
    return isHaunted(im.u, im.v, u.uSplit.value, u.uAspect.value);
  }

  /** the player's candle or palm; it only burns on the haunted side */
  presence(on, cx = 0, cy = 0, kind = 'candle') {
    if (on && !this.hauntedAt(cx, cy)) on = false;
    this.creatures.setPresence(on, on ? this.fromClient(cx, cy, DEPTH - 0.15, this._p) : this._p, kind);
    return on;
  }

  /** a face the Gloomlings watch while there is no candle; call with no arguments to look away */
  gaze(cx = null, cy = 0) {
    this.creatures.setGaze(cx === null ? null : this.fromClient(cx, cy, DEPTH - 0.4, this._p));
  }

  /** a Gloomling whose body is under the finger (tighter than the tap target, so strokes can start near one) */
  pick(cx, cy) {
    this.raycaster.setFromCamera(this.ndcFromClient(cx, cy), this.camera);
    const g = this.creatures.pick(this.raycaster);
    if (!g) return null;
    const c = this.toClient(g.pos);
    const px = (0.17 * this.creatures.size * this.lens.view.h) / (2 * Math.max(0.5, -g.pos.z) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    return Math.hypot(c.x - cx, c.y - cy) <= Math.max(26, px) ? g : null;
  }

  /** the free Gloomling nearest to a screen point, within px */
  nearest(cx, cy, px) {
    let best = null, bd = px;
    for (const g of this.creatures.gloomlings) {
      if (g.state !== 'float' && g.state !== 'emerge' && g.state !== 'startle') continue;
      const c = this.toClient(g.pos);
      const d = Math.hypot(c.x - cx, c.y - cy);
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }

  grab(g) {
    return this.creatures.grab(g);
  }

  hold(g, cx, cy) {
    this.creatures.hold(g, this.fromClient(cx, cy, Math.max(0.6, -g.pos.z), this._p));
  }

  /** screen velocity in px/s; returns true when the throw sends it home */
  release(g, vx, vy) {
    const k = (2 * DEPTH * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.lens.view.h;
    return this.creatures.release(g, this._p.set(vx * k, -vy * k, 0));
  }

  summon(cx, cy) {
    return this.creatures.summonAt(this.fromClient(cx, cy, DEPTH, this._p));
  }

  banish() {
    return this.creatures.banishAll();
  }

  callMoth(cx, cy) {
    this.creatures.callMoth(this.fromClient(cx, cy, DEPTH - 0.4, this._p), 7);
  }

  /** true if a tap hit a Gloomling (and sent it home) */
  tap(cx, cy) {
    this.raycaster.setFromCamera(this.ndcFromClient(cx, cy), this.camera);
    return this.creatures.tap(this.raycaster);
  }

  updateClip() {
    const u = this.lens.uniforms;
    const split = u.uSplit.value, aspect = u.uAspect.value;
    if (split < -0.3) {
      CLIP[0].set(new THREE.Vector3(0, 0, -1), 1e6);
      return;
    }
    // the plane through the camera and the slash; creatures on its haunted (right) side survive
    this.dir(slashX(split, 0, aspect), 0, this._a);
    this.dir(slashX(split, 1, aspect), 1, this._b);
    const n = new THREE.Vector3().crossVectors(this._a, this._b).normalize();
    this.dir(slashX(split, 0.5, aspect) + 0.2, 0.5, this._h);
    if (n.dot(this._h) < 0) n.negate();
    CLIP[0].set(n, 0);
  }

  update(dt, t, light) {
    const u = this.lens.uniforms;
    const portal = u.uPortal.value;
    const c = this.creatures;
    c.portalOpen = u.uPortalOpen.value > 0.6 && u.uHaunt.value > 0.5;
    c.setPortal(this.at(portal.x, portal.y, DEPTH + 0.3), new THREE.Vector3(0, -0.05, 1));
    // keep Gloomlings inside what is on screen, above the thickest fog
    const vis = this.lens.visibleUv();
    const lo = this.at(vis.u0 + (vis.u1 - vis.u0) * 0.12, vis.v0 + (vis.v1 - vis.v0) * 0.18, DEPTH);
    const hi = this.at(vis.u1 - (vis.u1 - vis.u0) * 0.12, vis.v0 + (vis.v1 - vis.v0) * 0.62, DEPTH);
    c.bounds.min.set(lo.x, lo.y, -DEPTH - 0.2);
    c.bounds.max.set(hi.x, hi.y, -DEPTH + 0.7);
    // the moth goes to the brightest light; with no real light it hangs around the rift
    // a lamp on the real side of the slash can't pull the moth: it only lives on the haunted side
    const bright = light && light.lum > 150 && (u.uSplit.value < -0.3 || isHaunted(light.u, light.v, u.uSplit.value + 0.05, u.uAspect.value));
    const tu = bright ? light.u : portal.x - 0.1;
    const tv = bright ? light.v : portal.y + 0.06;
    const cu = Math.min(Math.max(tu, vis.u0 + 0.12), vis.u1 - 0.12);
    const cv = Math.min(Math.max(tv, vis.v0 + 0.15), vis.v1 - 0.12);
    this.at(cu, cv, DEPTH - 0.4, c.mothTarget);
    c.update(dt, t);
    this.updateClip();
    // tell the lens shader where the lantern is so it lights the wall
    const m = c.moths[0];
    if (m) {
      m.lanternWorld(this._a);
      const p = this._a.clone().project(this.camera);
      const cx = ((p.x + 1) / 2) * this.lens.view.w, cy = ((1 - p.y) / 2) * this.lens.view.h;
      const iu = this.lens.toImage(cx, cy);
      u.uMoth.value.set(iu.u, iu.v, u.uHaunt.value);
    }
  }
}
