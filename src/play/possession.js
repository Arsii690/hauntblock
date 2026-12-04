// HauntBlock · possession: glowing eyes and ectoplasm breath on faces in the haunted side · arsii
// Draws glow sprites in the orthographic overlay scene of the trail (client px, y down is -y), so they
// also show up in saved stills and clips. The breath stirs the Ectoplasm fluid; it draws nothing itself.
import * as THREE from 'three';
import { pal, paintedTexture } from '../art/textures.js';

const MAX_FACES = 2;
const FADE = 0.25; // seconds to fade an eye in or out
const OPEN_MIN = 0.25; // the jaw has to open past this to breathe
const EYE_GAIN = 1.6; // brightness of the halo and the core (opacity is capped at 1 per sprite, so each layer is two sprites)
const HALO_SCALE = 3.2 * 1.4; // halo diameter in eye sizes
const GLINT_W = 6; // glint length in eye sizes
const GLINT_H = 0.5; // glint thickness in eye sizes

function glow(colorId, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: paintedTexture('glow'), color: new THREE.Color(pal(colorId)), transparent: true,
    opacity, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
  }));
  s.visible = false;
  return s;
}

/** two stacked sprites that add up to one layer with opacity up to 2 */
function layer(colorId) {
  return [glow(colorId, 0), glow(colorId, 0)];
}

export class Possession {
  /** @param {THREE.Scene} scene the trail overlay scene (orthographic, client px, y down is -y) */
  constructor(scene) {
    this.scene = scene;
    this.eyes = Array.from({ length: MAX_FACES * 2 }, (_, i) => {
      const halo = layer('mist_lilac');
      const core = layer('flame_core');
      const glint = glow('mist_lilac', 0);
      scene.add(...halo, ...core, glint);
      return { halo, core, glint, a: 0, x: 0, y: 0, size: 0, phase: i * 1.9 };
    });
    this.seed = 7;
    this.n = 0; // counts breath splats, to alternate the two colours
  }

  rnd() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /**
   * @param {Array|{faces: Array}} faces from Face.update
   * @param {number} dt seconds since the last call
   * @param {number} t seconds, for the flicker
   * @param {(x:number, y:number) => boolean} hauntedAt true when the client point is on the haunted side
   * @param {{ ok: boolean, splat: Function }|null} ecto the Ectoplasm, may be null
   */
  update(faces, dt, t, hauntedAt, ecto) {
    const list = (Array.isArray(faces) ? faces : faces?.faces) ?? [];
    const step = Math.max(0, dt) / FADE;
    for (let f = 0; f < MAX_FACES; f++) {
      const face = list[f];
      for (let j = 0; j < 2; j++) {
        const e = this.eyes[f * 2 + j];
        const eye = face?.eyes?.[j];
        let want = 0;
        if (eye) {
          e.x = eye.x;
          e.y = eye.y;
          e.size = Math.max(10, Math.min(90, Math.max(eye.r * 3.4, (face.size || 0) * 0.075)));
          want = hauntedAt(eye.x, eye.y) ? 1 : 0;
        }
        e.a = want > e.a ? Math.min(want, e.a + step) : Math.max(want, e.a - step);
        this.show(e, t);
      }
      if (face) this.breathe(face, hauntedAt, ecto);
    }
  }

  show(e, t) {
    if (e.a < 0.01) {
      this.hide(e);
      return;
    }
    // a slow flicker, two sines that never line up
    const fl = 0.86 + 0.09 * Math.sin(t * 2.3 + e.phase) + 0.05 * Math.sin(t * 5.1 + e.phase * 1.7);
    for (const s of [...e.halo, ...e.core, e.glint]) {
      s.visible = true;
      s.position.set(e.x, -e.y, 0);
    }
    const haloSize = e.size * HALO_SCALE * (0.95 + 0.1 * fl);
    const coreSize = e.size * 1.3 * fl;
    const haloOp = (0.75 * EYE_GAIN * e.a * fl) / e.halo.length;
    const coreOp = (0.95 * EYE_GAIN * e.a * fl) / e.core.length;
    for (const s of e.halo) {
      s.scale.set(haloSize, haloSize, 1);
      s.material.opacity = Math.min(1, haloOp);
    }
    for (const s of e.core) {
      s.scale.set(coreSize, coreSize, 1);
      s.material.opacity = Math.min(1, coreOp);
    }
    // a thin horizontal lilac glint through the eye, so it reads as an eye and not a dot
    e.glint.scale.set(e.size * GLINT_W * (0.95 + 0.1 * fl), e.size * GLINT_H, 1);
    e.glint.material.opacity = 0.85 * e.a * fl;
  }

  hide(e) {
    for (const s of [...e.halo, ...e.core, e.glint]) s.visible = false;
  }

  breathe(face, hauntedAt, ecto) {
    const open = face.open ?? 0;
    if (!ecto || !ecto.ok || open <= OPEN_MIN || !face.mouth) return;
    const m = face.mouth;
    if (!hauntedAt(m.x, m.y)) return;
    // out of the mouth, away from the middle of the face; straight down if that is degenerate
    let dx = m.x - (face.center?.x ?? m.x), dy = m.y - (face.center?.y ?? m.y);
    const l = Math.hypot(dx, dy);
    if (!(l > 1e-3)) { dx = 0; dy = 1; } else { dx /= l; dy /= l; }
    const bend = (this.rnd() - 0.5) * 0.5; // up to about 14 degrees either way
    const c = Math.cos(bend), s = Math.sin(bend);
    const ux = dx * c - dy * s, uy = dx * s + dy * c;
    const speed = (300 + 900 * open) * (0.85 + 0.3 * this.rnd());
    const side = (this.rnd() - 0.5) * (m.w || 0) * 0.3; // along the lips
    const x = m.x - uy * side, y = m.y + ux * side;
    ecto.splat(x, y, ux * speed, uy * speed, this.n++ % 2 ? 'fog_violet' : 'mist_lilac', 0.6 + 1.4 * open);
  }

  clear() {
    for (const e of this.eyes) {
      e.a = 0;
      this.hide(e);
    }
  }
}
