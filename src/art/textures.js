// HauntBlock · creature textures painted in code from the palette · arsii
// Smooth and soft (see .kiro/steering/look.md): gradients, round eye-spots, no pixel grids.
import * as THREE from 'three';
import { PALETTE, hexToRgb } from '../core/palette.js';

const HEX = Object.fromEntries(PALETTE.map((p) => [p.id, p.hex]));
export const pal = (id) => HEX[id];
/** rgba() string from a palette colour, for gradients that fade out */
export const palA = (id, a) => {
  const [r, g, b] = hexToRgb(HEX[id]);
  return `rgba(${r},${g},${b},${a})`;
};

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const PAINTERS = {
  // translucent lilac ghost skin with a soft inner glow
  ghostSkin(ctx, n) {
    const g = ctx.createRadialGradient(n * 0.35, n * 0.3, 2, n / 2, n / 2, n * 0.75);
    g.addColorStop(0, HEX.bone_white);
    g.addColorStop(0.35, HEX.pale_ash);
    g.addColorStop(1, HEX.mist_lilac);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
  },
  // the ghost's face: two hollow square eyes and a tiny mouth
  ghostFace(ctx, n) {
    PAINTERS.ghostSkin(ctx, n);
    ctx.fillStyle = HEX.void_black;
    roundRect(ctx, n * 0.2, n * 0.34, n * 0.2, n * 0.24, n * 0.05);
    ctx.fill();
    roundRect(ctx, n * 0.6, n * 0.34, n * 0.2, n * 0.24, n * 0.05);
    ctx.fill();
    ctx.fillStyle = HEX.pale_ash;
    ctx.fillRect(n * 0.25, n * 0.38, n * 0.05, n * 0.05);
    ctx.fillRect(n * 0.65, n * 0.38, n * 0.05, n * 0.05);
    ctx.fillStyle = HEX.dusk_violet;
    roundRect(ctx, n * 0.44, n * 0.7, n * 0.12, n * 0.06, n * 0.03);
    ctx.fill();
  },
  // fuzzy violet moth body
  mothBody(ctx, n) {
    const g = ctx.createLinearGradient(0, 0, 0, n);
    g.addColorStop(0, HEX.fog_violet);
    g.addColorStop(1, HEX.dusk_violet);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 260; i++) {
      const x = (i * 37.7) % n, y = (i * 61.3) % n;
      ctx.strokeStyle = i % 3 ? HEX.mist_lilac : HEX.deep_violet;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2, y + 6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
  // moth face: sleepy eyes on the fuzzy body
  mothFace(ctx, n) {
    PAINTERS.mothBody(ctx, n);
    ctx.fillStyle = HEX.void_black;
    roundRect(ctx, n * 0.24, n * 0.36, n * 0.16, n * 0.2, n * 0.06);
    ctx.fill();
    roundRect(ctx, n * 0.6, n * 0.36, n * 0.16, n * 0.2, n * 0.06);
    ctx.fill();
    ctx.fillStyle = HEX.bone_white;
    ctx.beginPath();
    ctx.arc(n * 0.29, n * 0.41, n * 0.03, 0, Math.PI * 2);
    ctx.arc(n * 0.65, n * 0.41, n * 0.03, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = HEX.rose_glow;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(n * 0.2, n * 0.66, n * 0.06, 0, Math.PI * 2);
    ctx.arc(n * 0.8, n * 0.66, n * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  },
  // a pale wing with fine veins and a big rose eye-spot (transparent around the wing)
  wing(ctx, n) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(n * 0.02, n * 0.5);
    ctx.bezierCurveTo(n * 0.1, n * 0.02, n * 0.75, n * -0.02, n * 0.97, n * 0.22);
    ctx.bezierCurveTo(n * 1.02, n * 0.55, n * 0.7, n * 0.95, n * 0.35, n * 0.9);
    ctx.bezierCurveTo(n * 0.15, n * 0.86, n * 0.03, n * 0.7, n * 0.02, n * 0.5);
    ctx.closePath();
    const g = ctx.createRadialGradient(n * 0.1, n * 0.5, 4, n * 0.5, n * 0.45, n * 0.6);
    g.addColorStop(0, HEX.bone_white);
    g.addColorStop(0.7, HEX.bone_white);
    g.addColorStop(1, HEX.pale_ash);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = palA('mist_lilac', 0.55);
    ctx.lineWidth = n * 0.012;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.moveTo(n * 0.04, n * 0.5);
      ctx.quadraticCurveTo(n * 0.45, n * (0.15 + k * 0.13), n, n * (0.05 + k * 0.17));
      ctx.stroke();
    }
    const cx = n * 0.6, cy = n * 0.42;
    ctx.fillStyle = HEX.rose_glow;
    ctx.beginPath();
    ctx.arc(cx, cy, n * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = HEX.bone_white;
    ctx.beginPath();
    ctx.arc(cx, cy, n * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = HEX.crimson_stain;
    ctx.beginPath();
    ctx.arc(cx, cy, n * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = n * 0.03;
    ctx.strokeStyle = palA('mist_lilac', 0.8);
    ctx.beginPath();
    ctx.moveTo(n * 0.02, n * 0.5);
    ctx.bezierCurveTo(n * 0.1, n * 0.02, n * 0.75, n * -0.02, n * 0.97, n * 0.22);
    ctx.bezierCurveTo(n * 1.02, n * 0.55, n * 0.7, n * 0.95, n * 0.35, n * 0.9);
    ctx.stroke();
    ctx.restore();
  },
  // stacked melted candle wax
  wax(ctx, n) {
    const g = ctx.createLinearGradient(0, 0, n, 0);
    g.addColorStop(0, HEX.light_plank);
    g.addColorStop(0.4, HEX.candle_wax);
    g.addColorStop(1, HEX.light_plank);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = HEX.bone_white;
    for (let k = 0; k < 4; k++) {
      const x = n * (0.12 + k * 0.23);
      roundRect(ctx, x, 0, n * 0.1, n * (0.25 + ((k * 7) % 4) * 0.1), n * 0.05);
      ctx.fill();
    }
  },
  // an iron lantern with warm glass panes
  lantern(ctx, n) {
    const g = ctx.createRadialGradient(n / 2, n * 0.55, 2, n / 2, n * 0.55, n * 0.6);
    g.addColorStop(0, HEX.flame_core);
    g.addColorStop(0.45, HEX.lantern_glow);
    g.addColorStop(1, HEX.pumpkin_orange);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
    ctx.strokeStyle = HEX.crypt_shadow;
    ctx.lineWidth = n * 0.12;
    ctx.strokeRect(0, 0, n, n);
    ctx.lineWidth = n * 0.06;
    ctx.beginPath();
    ctx.moveTo(n / 2, 0);
    ctx.lineTo(n / 2, n);
    ctx.stroke();
  },
  // soft round glow (white; tint it with the material colour)
  glow(ctx, n) {
    const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, palA('bone_white', 1));
    g.addColorStop(0.2, palA('bone_white', 0.55));
    g.addColorStop(0.55, palA('bone_white', 0.12));
    g.addColorStop(1, palA('bone_white', 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
  },
  // a soft puff of fog (white; tint it)
  fog(ctx, n) {
    for (let k = 0; k < 7; k++) {
      const x = n * (0.3 + ((k * 0.37) % 0.4)), y = n * (0.35 + ((k * 0.53) % 0.3));
      const r = n * (0.18 + ((k * 0.29) % 0.14));
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, palA('bone_white', 0.32));
      g.addColorStop(1, palA('bone_white', 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, n, n);
    }
  },
};

const cache = new Map();
/** A painted texture by name (cached): ghostSkin, ghostFace, mothBody, mothFace, wing, wax, lantern, glow, fog */
export function paintedTexture(name, size = 128) {
  const key = name + size;
  if (!cache.has(key)) {
    const c = makeCanvas(size);
    PAINTERS[name](c.getContext('2d'), size);
    cache.set(key, toTexture(c));
  }
  return cache.get(key);
}
