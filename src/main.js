// HauntBlock · screens and the one continuous camera between them · arsii
import './style.css';
import * as THREE from 'three';
import { Lens, LightFinder } from './fx/lens.js';
import { LensWorld } from './scene/lens-world.js';
import { Diorama } from './scene/diorama.js';
import { Intro } from './scene/intro.js';
import { preloadDepth, estimateDepth } from './depth.js';
import { sfx, unlockAudio, startMusic, startHum, stopHum, setMuted, isMuted, audioStream, wind } from './audio/synth.js';
import { springStep, smoothToward, clamp } from './core/motion.js';
import { mulberry32 } from './core/rng.js';
import { recognize, sigilTemplates, pathLength } from './core/sigil.js';
import { Trail } from './play/trail.js';
import { Hands } from './play/hands.js';
import { Face } from './play/face.js';
import { Body } from './play/body.js';
import { Mic } from './play/mic.js';
import { Tour } from './play/tour.js';
import { Ectoplasm, dye } from './fx/ectoplasm.js';
import { ClownFace } from './fx/clownface.js';

console.log('%cHAUNTBLOCK%c  by arsii · every room has a hidden layer', 'color:#FFB547;font-weight:700', 'color:#A69FB8');

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => { $(id).hidden = !on; };

// film grain: one seeded noise tile that CSS shakes around · arsii
(() => {
  const n = 160, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n), rnd = mulberry32(7);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.round(rnd() * 255);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  $('grain').style.backgroundImage = `url(${c.toDataURL()})`;
})();

// ---------- renderer and scenes ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.localClippingEnabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('stage').appendChild(renderer.domElement);
const canvas = renderer.domElement;
const ecto = new Ectoplasm(renderer); // the haunted side's fluid; ecto.ok is false where float targets are missing

const lens = new Lens();
const world = new LensWorld(lens);
const dio = new Diorama();
const intro = new Intro();
const finder = new LightFinder();
const trail = new Trail();
const hands = new Hands();
const face = new Face();
const body = new Body(); // the whole person as a mask for the clown costume
const clown = new ClownFace(renderer); // the clown's face paint, riding the 468 live face landmarks
const mic = new Mic(); // the breath button; the microphone only feeds a level meter on the device
// the flashcard tour; the cards are ticked from the places where each thing really happens (tour.done(id))
const tour = new Tour($('tour'), { onShow: (c) => { if (c.id === 'tilt') tiltSky = null; } });
let SIGILS = null; // spell templates, made on first use

let mode = 'gate'; // gate | intro | lens | wait | diorama
let t = 0;
let last = performance.now();
let light = null;
let lightTimer = 0;
let video = null;
let stream = null;
let facing = 'environment';
let base = null; // what the lens shows when it is live: { tex, el, w, h, fit, mirror }
let shotPending = false;
let recording = false;
const isTouch = matchMedia('(pointer: coarse)').matches;

const anim = { split: { x: 1.35, v: 0 }, splitGoal: 1.35, portal: 0, portalGoal: 0, portalDelay: 0, fog: 0 };

// the tour opens by itself once per visit, 1.5 s after the haunting has rolled over the picture
let tourOffered = false;
let tourWait = -1; // seconds left before it opens, counted only after the reveal; -1 when not waiting
const TOUR_DELAY = 1.5;

// What the ectoplasm needs to draw over the diorama: shaped like lens.uniforms. Everything is haunted
// (uSplit -1), the image rect is the room's photo on screen (dio.screenRect, set every frame in draw()), and sizes are
// in device pixels. resize() starts the rect as the whole canvas.
const dioMask = {
  uSplit: { value: -1 },
  uAspect: { value: 1 },
  uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uView: { value: new THREE.Vector2(1, 1) },
};

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  const dpr = renderer.getPixelRatio();
  dioMask.uAspect.value = w / h;
  dioMask.uRect.value.set(0, 0, w * dpr, h * dpr);
  dioMask.uView.value.set(w * dpr, h * dpr);
  lens.layout(w, h, renderer.getPixelRatio());
  ecto.resize(w, h);
  world.resize(w, h);
  dio.resize(w, h);
  intro.resize(w, h);
  trail.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

// ---------- little UI helpers ----------
let toastTimer = 0;
function toast(msg, ms = 3200) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), ms);
}
function flash() {
  const v = $('veil');
  v.classList.add('on');
  setTimeout(() => v.classList.remove('on'), 160);
}
function fadeHint(id) {
  const el = $(id);
  el.classList.remove('gone');
  setTimeout(() => el.classList.add('gone'), 6500);
}
let shownCount = 0;
function setCount() {
  const n = world.creatures.sent + dio.creatures.sent;
  document.querySelectorAll('.counter').forEach((c) => {
    c.hidden = n === 0;
    c.querySelector('.n').textContent = String(n);
    if (n > shownCount) {
      c.classList.remove('pop');
      void c.offsetWidth; // restart the hop
      c.classList.add('pop');
    }
  });
  shownCount = n;
}
for (const c of [world.creatures, dio.creatures, intro.creatures]) {
  let lastSpawn = 0, lastEek = 0;
  c.onSpawn = () => {
    if (t - lastSpawn > 0.8 && mode !== 'gate') sfx.spawn();
    lastSpawn = t;
  };
  // thrown home or struck by the banishing bolt
  c.onSent = () => {
    sfx.poof();
    setCount();
  };
  c.onStartle = () => {
    if (t - lastEek > 0.35) sfx.eek();
    lastEek = t;
  };
}
document.querySelectorAll('.mute').forEach((b) =>
  b.addEventListener('click', () => {
    setMuted(!isMuted());
    document.querySelectorAll('.mute').forEach((x) => x.classList.toggle('muted', isMuted()));
  }),
);

// every "How to play" button reopens the tour from the first card
document.querySelectorAll('.tour-open').forEach((b) =>
  b.addEventListener('click', () => {
    sfx.tap();
    tourWait = -1;
    tour.start(0);
  }),
);

function screen(name) {
  for (const id of ['gate', 'intro', 'hud-lens', 'hud-wait', 'hud-dio']) show(id, id === name);
}

// title letters rise one by one
const title = $('title');
title.innerHTML = [...title.textContent].map((ch, i) => `<span style="animation-delay:${(0.06 * i).toFixed(2)}s">${ch}</span>`).join('');

// ---------- gate and intro ----------
$('btn-enter').addEventListener('click', () => {
  document.body.classList.add('cine');
  unlockAudio();
  startMusic();
  intro.reset();
  mode = 'intro';
  show('gate', false);
  setTimeout(() => { if (mode === 'intro') screen('intro'); }, 3000);
});

function goIntro() {
  stopCamera();
  stopHum();
  stopBreath();
  tour.end();
  tourWait = -1;
  intro.reset();
  intro.age = 2.6; // skip the slow start when coming back
  mode = 'intro';
  screen('intro');
}

$('btn-camera').addEventListener('click', async () => {
  sfx.tap();
  askTilt(); // iOS only asks for motion inside a tap, and the await below would be too late
  const ok = await openCamera();
  if (!ok) return;
  diveInto();
});
$('btn-sample').addEventListener('click', async () => {
  sfx.tap();
  askTilt();
  try {
    const img = await loadImage(new URL('./sample-room.jpg', document.baseURI).href);
    usePhoto(img);
    diveInto();
  } catch {
    toast('Could not load the sample room.');
  }
});
$('file').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  try {
    const img = await loadImage(URL.createObjectURL(f));
    usePhoto(img);
    if (mode === 'intro') diveInto();
    else enterLens();
  } catch {
    toast('That file did not open as a picture.');
  }
});

function diveInto() {
  screen(null);
  sfx.whoosh();
  intro.dive(() => {
    flash();
    enterLens();
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function usePhoto(img) {
  stopCamera();
  const s = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s);
  c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  base = { tex: new THREE.CanvasTexture(c), el: c, w: c.width, h: c.height, fit: 'contain', mirror: false };
}

// ---------- camera ----------
async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast('This browser has no camera access here. Try a photo or the sample room.');
    return false;
  }
  try {
    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    if (!video) {
      video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.addEventListener('resize', () => {
        if (base?.el === video && video.videoWidth) {
          base.w = video.videoWidth;
          base.h = video.videoHeight;
          if (mode === 'lens') lens.setSource(base.tex, video, base.w, base.h, { fit: 'cover', mirror: base.mirror });
        }
      });
    }
    video.srcObject = stream;
    await video.play();
    for (let i = 0; i < 50 && !video.videoWidth; i++) await new Promise((r) => setTimeout(r, 50));
    const set = stream.getVideoTracks()[0].getSettings();
    const mirror = set.facingMode ? set.facingMode === 'user' : !isTouch;
    base = { tex: new THREE.VideoTexture(video), el: video, w: video.videoWidth || 1280, h: video.videoHeight || 720, fit: 'cover', mirror };
    const devs = await navigator.mediaDevices.enumerateDevices();
    show('btn-flip', devs.filter((d) => d.kind === 'videoinput').length > 1);
    return true;
  } catch (e) {
    console.warn('[hauntblock] camera', e);
    toast('No camera for us. Try a photo or the sample room.');
    return false;
  }
}

function stopCamera() {
  stream?.getTracks().forEach((tr) => tr.stop());
  stream = null;
  stopFace();
}

$('btn-flip').addEventListener('click', async () => {
  sfx.tap();
  facing = facing === 'environment' ? 'user' : 'environment';
  if (await openCamera()) lens.setSource(base.tex, base.el, base.w, base.h, { fit: base.fit, mirror: base.mirror });
});

// ---------- lens ----------
function enterLens() {
  if (!base) return;
  lens.setSource(base.tex, base.el, base.w, base.h, { fit: base.fit, mirror: base.mirror });
  mode = 'lens';
  screen('hud-lens');
  anim.split = { x: 1.35, v: 0 };
  anim.splitGoal = -1; // the haunting rolls over the whole picture as mist; the split only animates the reveal
  anim.portal = 0;
  anim.portalGoal = 1;
  anim.portalDelay = 1.0;
  anim.fog = 0;
  lens.uniforms.uPortalOpen.value = 0;
  world.creatures.clearGloomlings();
  world.presence(false);
  trail.clear();
  ecto.clear();
  hov.fresh = true;
  show('btn-hands', base.el === video && !!stream);
  sfx.reveal();
  setTimeout(() => { if (mode === 'lens') sfx.holeOpen(); }, 1000);
  fadeHint('lens-hint');
  setCount();
  if (!tourOffered) {
    tourOffered = true;
    if (!Tour.seen()) tourWait = TOUR_DELAY;
  }
  // fetch the depth model quietly so freeze is quick
  setTimeout(() => preloadDepth().catch(() => {}), 2500);
}

$('btn-home').addEventListener('click', () => { sfx.tap(); goIntro(); });

function updateLens(dt) {
  const u = lens.uniforms;
  u.uTime.value = t;
  anim.split = springStep(anim.split, anim.splitGoal, dt, 2.3);
  u.uSplit.value = anim.split.x;
  // the tour opens once the mist has rolled over the picture
  if (tourWait >= 0 && mode === 'lens' && anim.split.x < -0.9) {
    tourWait -= dt;
    if (tourWait < 0) {
      tourWait = -1;
      if (!tour.on) tour.start(0);
    }
  }
  anim.portalDelay -= dt;
  if (anim.portalDelay <= 0) anim.portal = smoothToward(anim.portal, anim.portalGoal, dt, 1.6);
  u.uPortalOpen.value = anim.portal;
  anim.fog = smoothToward(anim.fog, 1, dt, 0.7);
  u.uFog.value = anim.fog;
  lightTimer -= dt;
  if (lightTimer <= 0) {
    lightTimer = 0.3;
    light = finder.find(lens.source, lens.srcW, lens.srcH, lens.mirror);
  }
  world.update(dt, t, light);
}

function moveRift(cx, cy) {
  const im = lens.toImage(cx, cy);
  if (im.u < 0 || im.u > 1 || im.v < 0 || im.v > 1) return;
  const p = lens.uniforms.uPortal.value;
  p.x = clamp(im.u, 0.1, 0.9);
  p.y = clamp(im.v, 0.3, 0.86);
  anim.portal = 0;
  anim.portalGoal = 1;
  anim.portalDelay = 0;
  world.creatures.clearGloomlings();
  world.creatures.spawnTimer = 1.4;
  sfx.whoosh();
}

// ---------- pointers ----------
// One finger on the lens can: tap a Gloomling home, grab one and throw it,
// draw a sigil (circle, zigzag, figure eight), hold still to light a candle, or tap to move the rift.
// In the diorama a drag looks around, and holding still lights a candle there too.
const pts = new Map();
let gesture = null;
const HOLD = 0.3; // seconds of stillness before a press becomes a candle
const scene3 = () => (mode === 'lens' ? world : mode === 'diorama' ? dio : null);
/** a small tick in the hand on phones that can (Android); silently nothing elsewhere */
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* not allowed here */ } };

/** px per second over the last ~100 ms of a trace */
function velocity(trace) {
  if (trace.length < 2) return { x: 0, y: 0 };
  const b = trace[trace.length - 1];
  let a = trace[0];
  for (let i = trace.length - 2; i >= 0; i--) {
    a = trace[i];
    if (b.ms - a.ms > 100) break;
  }
  const dt = (b.ms - a.ms) / 1000;
  return dt < 0.012 ? { x: 0, y: 0 } : { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
}

let lastInk = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 1) {
    gesture = { kind: 'press', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: t, moved: false, trace: [{ x: e.clientX, y: e.clientY, ms: performance.now() }] };
    // on a touch screen the candle floats a little above the finger, so the finger doesn't hide it
    gesture.lift = e.pointerType === 'touch' ? CANDLE_LIFT : 0;
    const sc = scene3();
    if (sc) {
      const g = sc.pick(e.clientX, e.clientY);
      if (g) {
        gesture.kind = 'creature';
        gesture.g = g;
      }
    }
  } else if (pts.size === 2) {
    dropGesture();
    const [a, b] = [...pts.values()];
    gesture = { kind: 'pinch', pinch: Math.hypot(a.x - b.x, a.y - b.y), moved: true };
  }
});

/** a second finger, or leaving the screen, cancels whatever one finger was doing */
function dropGesture() {
  if (!gesture) return;
  const sc = scene3();
  if (gesture.kind === 'candle') sc?.presence(false);
  if (gesture.kind === 'creature' && gesture.held) sc?.release(gesture.held, 0, 0);
  if (gesture.kind === 'ink') trail.fizzle();
  gesture = null;
}

canvas.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId) || !gesture) return;
  const prev = pts.get(e.pointerId);
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const g = gesture;
  if (g.kind === 'pinch') {
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (mode === 'diorama') dio.zoom(g.pinch / d, t);
      g.pinch = d;
    }
    return;
  }
  g.x = e.clientX;
  g.y = e.clientY;
  g.trace.push({ x: e.clientX, y: e.clientY, ms: performance.now() });
  if (g.trace.length > 16) g.trace.shift();
  const far = Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 8;
  if (far) g.moved = true;
  const sc = scene3();
  switch (g.kind) {
    case 'creature':
      if (far && !g.held && sc) {
        g.held = sc.grab(g.g);
        if (g.held) { sfx.grab(); buzz(12); }
      }
      if (g.held) sc.hold(g.held, e.clientX, e.clientY);
      break;
    case 'candle':
      sc?.presence(true, e.clientX, e.clientY - (g.lift || 0), 'candle');
      break;
    case 'press':
      if (!far) break;
      if (mode === 'lens') {
        g.kind = 'ink';
        trail.begin(g.x0, g.y0);
        trail.add(e.clientX, e.clientY);
      } else if (mode === 'diorama') {
        g.kind = 'look';
        dio.drag(e.clientX - prev.x, e.clientY - prev.y, t);
        tour.done('look');
      }
      break;
    case 'ink':
      trail.add(e.clientX, e.clientY);
      if (t - lastInk > 0.07) {
        sfx.ink();
        lastInk = t;
      }
      break;
    case 'look':
      dio.drag(e.clientX - prev.x, e.clientY - prev.y, t);
      break;
  }
});

function endPointer(e) {
  if (!pts.has(e.pointerId)) return;
  pts.delete(e.pointerId);
  if (!gesture || pts.size > 0) return;
  const g = gesture;
  gesture = null;
  const sc = scene3();
  switch (g.kind) {
    case 'creature':
      if (g.held) {
        g.trace.push({ x: e.clientX, y: e.clientY, ms: performance.now() }); // holding still before letting go is not a throw
        const v = velocity(g.trace);
        if (sc?.release(g.held, v.x, v.y)) { sfx.fling(); buzz(18); tour.done('fling'); }
        return;
      }
      if (!g.moved && sc?.tap(g.x0, g.y0)) {
        sfx.poof();
        setCount();
      }
      return;
    case 'candle':
      sc?.presence(false);
      sfx.snuff();
      return;
    case 'ink':
      castSigil();
      return;
    case 'press':
      if (g.moved) return;
      if (mode === 'lens') {
        if (world.tap(g.x0, g.y0)) { sfx.poof(); setCount(); } else moveRift(g.x0, g.y0);
      } else if (mode === 'diorama') {
        if (dio.tap(g.x0, g.y0)) { sfx.poof(); setCount(); }
      }
      return;
    default:
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => {
  pts.delete(e.pointerId);
  if (pts.size === 0) dropGesture();
});
canvas.addEventListener('wheel', (e) => {
  if (mode === 'diorama') {
    e.preventDefault();
    dio.zoom(Math.exp(e.deltaY * 0.001), t);
  }
}, { passive: false });

/** a still press turns into a candle (checked every frame) */
const CANDLE_LIFT = 64;
function checkHold() {
  const g = gesture;
  if (!g || g.kind !== 'press' || g.moved || t - g.t0 < HOLD) return;
  const sc = scene3();
  if (!sc) return;
  g.kind = 'candle';
  if (sc.presence(true, g.x, g.y - (g.lift || 0), 'candle')) { sfx.candle(); buzz(8); tour.done('candle'); }
}

// ---------- ectoplasm: what stirs it ----------
// Everything below only calls ecto.splat() / ecto.burst(); the fluid itself is src/fx/ectoplasm.js.
// A splat is dropped when its spot is not haunted yet (only while the mist is still rolling in at the start).
const hov = { x: 0, y: 0, px: 0, py: 0, on: false, fresh: true };
const hovAt = (e) => { hov.x = e.clientX; hov.y = e.clientY; hov.on = true; };
const hovLost = () => { hov.on = false; hov.fresh = true; };
canvas.addEventListener('pointerdown', (e) => { hovAt(e); hov.px = hov.x; hov.py = hov.y; hov.fresh = false; });
canvas.addEventListener('pointermove', hovAt); // also fires for a mouse with no button down
canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') hovLost(); });
canvas.addEventListener('pointercancel', hovLost);
canvas.addEventListener('pointerleave', hovLost);

const RIFT_A = dye('fog_violet'), RIFT_B = dye('mist_lilac');
let wake = new Map(); // Gloomling -> its last screen spot

/** the screen size scales speeds and sizes, so a phone and a laptop stir alike */
const viewScale = () => clamp(lens.view.h / 800, 0.6, 1.6);

/** the scene being shown: the diorama once it is built, otherwise the lens world */
const sceneNow = () => (mode === 'diorama' ? dio : world);
/** everything is haunted once the mist has rolled in; during the reveal it depends on where the edge is */
const hauntedAt = (x, y) => mode === 'diorama' || world.hauntedAt(x, y);

/** where the rift is on screen, how open it is, and its size as a splat radius multiplier */
const splatPx = () => 0.025 * Math.min(lens.view.w, lens.view.h);
function riftSpot() {
  if (mode === 'diorama') {
    if (!dio.mesh || !dio.portalWorld) return null;
    const open = dio.uniforms.uPortalOpen.value;
    const c = dio.toClient(dio.portalWorld);
    // the rift's radius (uPortal.z, in image height units) as pixels, seen through the diorama camera
    const rim = dio.toClient(dioRim.copy(dio.portalWorld).setY(dio.portalWorld.y + dio.uniforms.uPortal.value.z * 2 * 0.7));
    const radius = clamp((Math.hypot(rim.x - c.x, rim.y - c.y) * open) / splatPx(), 0.8, 4);
    return { c, open, radius };
  }
  const u = lens.uniforms, open = u.uPortalOpen.value, p = u.uPortal.value;
  const radius = clamp((p.z * lens.rect.h * 0.7 * open) / splatPx(), 0.8, 4);
  return { c: lens.toClient(p.x, p.y), open, radius };
}
const dioRim = new THREE.Vector3();

/** the rift exhales slow violet smoke, aimed up and swaying (the diorama's tunnel does the same) */
function feedRift() {
  const spot = riftSpot();
  if (!spot || spot.open < 0.08) return;
  const { c, open, radius } = spot, s = viewScale();
  const mix = 0.5 + 0.5 * Math.sin(t * 0.4);
  const k = 0.8 * open;
  const rgb = [0, 1, 2].map((i) => (RIFT_A[i] + (RIFT_B[i] - RIFT_A[i]) * mix) * k);
  const sway = (Math.sin(t * 0.55) * 60 + Math.sin(t * 1.3 + 1) * 25) * s;
  const rise = (150 + 40 * Math.sin(t * 0.9)) * s;
  ecto.splat(c.x, c.y, sway, -rise, rgb, radius);
}

/** the finger or the mouse: gold ink, a warm candle, lilac for anything else, fainter on a bare hover */
function feedPointer(dt) {
  if (!hov.on) { hov.fresh = true; return; }
  if (hov.fresh) { hov.px = hov.x; hov.py = hov.y; hov.fresh = false; return; }
  const vx = (hov.x - hov.px) / dt, vy = (hov.y - hov.py) / dt;
  hov.px = hov.x;
  hov.py = hov.y;
  const sp = Math.hypot(vx, vy);
  if (sp < 25) return;
  const down = pts.size > 0;
  const kind = down ? gesture?.kind : null;
  const x = hov.x, y = hov.y - (kind === 'candle' ? gesture.lift || 0 : 0);
  if (!hauntedAt(x, y)) return;
  if (down && sp > 700 * viewScale()) tour.done('stir'); // a finger dragged fast through the picture
  let color = dye('mist_lilac', 0.9), radius = 1;
  if (!down) { color = dye('mist_lilac', 0.3); radius = 0.8; }
  else if (kind === 'ink') { color = dye('lantern_glow'); radius = 0.8; }
  else if (kind === 'candle') color = dye('flame_core', 0.8);
  const k = Math.min(1, 2400 / sp); // a flick must not blow the field up
  ecto.splat(x, y, vx * k, vy * k, color, radius);
}

/** Gloomlings: a faint wake while they drift, a strong streak when flung */
function feedGloomlings(dt) {
  const s = viewScale(), seen = new Map(), sc = sceneNow();
  for (const g of sc.creatures.gloomlings) {
    if (g.state === 'gone' || g.state === 'poof') continue;
    const c = sc.toClient(g.pos);
    seen.set(g, c);
    const prev = wake.get(g);
    if (!prev) continue;
    const vx = (c.x - prev.x) / dt, vy = (c.y - prev.y) / dt, sp = Math.hypot(vx, vy);
    if (!hauntedAt(c.x, c.y)) continue;
    if (g.state === 'flung') {
      if (sp > 60) ecto.splat(c.x, c.y, vx, vy, dye('mist_lilac'), 1.8);
    } else if (g.state !== 'held' && g.state !== 'zapped' && sp > 18 * s) {
      ecto.splat(c.x, c.y + 0.03 * lens.view.h, vx * 0.5, vy * 0.5, dye('mist_lilac', 0.28), 1);
    }
  }
  wake = seen;
}

function feedEcto(dt) {
  if (!(dt > 1e-4)) return; // speeds are measured over dt
  feedRift();
  feedPointer(dt);
  feedGloomlings(dt);
}

/** fingertips stir the smoke in the air; the tracker returns a fresh tips array for each new reading */
let tipsRef = null, tipsPrev = null, tipsMs = 0;
function feedTips(s, now) {
  if (!ecto.ok || s.tips === tipsRef) return;
  const prev = tipsPrev, dtSec = (now - tipsMs) / 1000;
  tipsRef = s.tips;
  tipsPrev = s.tips.map((p) => ({ x: p.x, y: p.y }));
  tipsMs = now;
  if (!prev || prev.length !== s.tips.length || dtSec <= 0 || dtSec > 0.3) return;
  s.tips.forEach((p, i) => {
    const vx = (p.x - prev[i].x) / dtSec, vy = (p.y - prev[i].y) / dtSec, sp = Math.hypot(vx, vy);
    if (sp < 80 || !world.hauntedAt(p.x, p.y)) return;
    const k = Math.min(1, 2400 / sp);
    const color = s.kind === 'point' && i === 1 ? dye('flame_core', 0.7) : dye('mist_lilac', 0.6);
    ecto.splat(p.x, p.y, vx * k, vy * k, color, 0.8);
  });
}

// the circle spell puffs lilac ectoplasm (castSigil), the banishing bolt sends a bright shockwave from each Gloomling
world.creatures.onBanish = (p) => {
  const c = world.toClient(p);
  if (world.hauntedAt(c.x, c.y)) ecto.burst(c.x, c.y, 1.6, 'flame_core');
};

// ---------- spells ----------
let spellHintAt = -100;
function castSigil() {
  const stroke = trail.pts;
  SIGILS ??= sigilTemplates();
  const box = trail.centerOf();
  const r = stroke.length >= 6 && pathLength(stroke) > 90 ? recognize(stroke, SIGILS) : { name: null, score: 0 };
  // circles and eights close on themselves; an open U is not a circle
  const a = stroke[0], b = stroke[stroke.length - 1];
  const closed = Math.hypot(a.x - b.x, a.y - b.y) < 0.45 * Math.hypot(box.w, box.h);
  const ok = r.name && r.score >= 0.78 && (r.name === 'zigzag' || closed);
  if (!ok) {
    trail.fizzle();
    sfx.fizzle();
    if (t - spellHintAt > 6) {
      spellHintAt = t;
      toast('Sigils: a circle summons, a zigzag banishes, a figure eight calls the moth.', 4200);
    }
    return;
  }
  if (r.name === 'circle') {
    if (!world.hauntedAt(box.x, box.y)) {
      trail.fizzle();
      sfx.fizzle();
      toast('The mist is still rolling in. Draw the circle again in a moment.');
      return;
    }
    trail.cast('circle');
    world.summon(box.x, box.y);
    ecto.burst(box.x, box.y, 1, 'mist_lilac');
    sfx.summon();
    buzz(15);
    tour.done('summon');
  } else if (r.name === 'zigzag') {
    trail.cast('zigzag');
    flash();
    sfx.zap();
    buzz([25, 40, 25]);
    if (!world.banish()) toast('Nothing to banish yet. Draw a circle to summon one.');
    tour.done('banish');
  } else if (r.name === 'eight') {
    trail.cast('eight');
    world.callMoth(box.x, box.y);
    sfx.call();
    tour.done('moth');
  }
  document.getElementById('spells')?.classList.add('used');
}

// ---------- hands ----------
let handHeld = null, handTrace = [], handPresence = false, handBlown = false;
function updateHands(now) {
  const live = mode === 'lens' && hands.on && base?.el === video && !!stream;
  if (!live) {
    if (handPresence) world.presence(false);
    if (handHeld) world.release(handHeld, 0, 0);
    handPresence = false;
    handBlown = false;
    handHeld = null;
    tipsRef = null;
    tipsPrev = null;
    trail.setTips([]);
    return;
  }
  const s = hands.update(video, now, (u, v) => lens.toClient(u, v), lens.mirror);
  trail.setTips(s.tips, t);
  feedTips(s, now);
  if (s.kind === 'pinch') {
    handTrace.push({ x: s.x, y: s.y, ms: now });
    if (handTrace.length > 10) handTrace.shift();
    if (!handHeld) {
      const g = world.nearest(s.x, s.y, 120);
      handHeld = g ? world.grab(g) : null;
      if (handHeld) sfx.grab();
    } else world.hold(handHeld, s.x, s.y);
  } else if (handHeld) {
    const v = velocity(handTrace);
    if (world.release(handHeld, v.x, v.y)) { sfx.fling(); tour.done('fling'); }
    handHeld = null;
    handTrace = [];
  }
  if (gesture?.kind === 'candle') return; // a finger on the glass wins
  if (s.kind !== 'point') handBlown = false;
  if (handBlown) return; // a blow snuffed this candle: the hand has to stop pointing before it lights again
  if (s.kind === 'point' || s.kind === 'palm') {
    const kind = s.kind === 'point' ? 'candle' : 'palm';
    const was = handPresence;
    handPresence = world.presence(true, s.x, s.y, kind) ? kind : false;
    if (handPresence === 'candle' && was !== 'candle') { sfx.candle(); tour.done('candle'); }
  } else if (handPresence) {
    world.presence(false);
    if (handPresence === 'candle') sfx.snuff();
    handPresence = false;
  }
}

// ---------- faces and the clown ----------
// The face tracker and the body segmenter load quietly together when a live camera is in the lens. The face paint
// rides the 468 face landmarks, the costume (white hood, white suit, black trim) comes from the body mask in the lens
// shader. If the face model cannot load, the body still works, and the other way round.
let faceState = 'off'; // off | loading | on | failed
let faceRun = 0; // changes on every stop, so a load that finishes late is ignored
let bodyState = 'off'; // the same four states for the body segmenter
let bodyRun = 0;
let clownKnown = false; // the model has been up once, so later visits do not toast again
let clownTold = false; // the tour card "Become the clown" was ticked
const SUMMON_TOAST = 'Summoning the clown…';

function stopBody() {
  if (bodyState === 'off') return;
  bodyRun++;
  if (bodyState === 'loading' && $('toast').textContent === SUMMON_TOAST) {
    clearTimeout(toastTimer);
    $('toast').classList.remove('on');
  }
  bodyState = 'off';
  body.stop();
  lens.setBody(null);
}

function stopFace() {
  stopBody();
  if (faceState === 'off') return;
  faceRun++;
  faceState = 'off';
  face.stop();
  clown.clear();
  world.gaze();
}

function startBody() {
  bodyState = 'loading';
  const run = bodyRun;
  if (!clownKnown) toast(SUMMON_TOAST, 12000); // the model is small (about 0.25 MB)
  body.start().catch(() => false).then((ok) => {
    if (run !== bodyRun) {
      if (bodyState === 'off') body.stop(); // stopped while loading
      return;
    }
    bodyState = ok ? 'on' : 'failed';
    if (ok) {
      if (!clownKnown) toast("You're the clown now. Move: it copies you.", 4500);
      clownKnown = true;
    } else if ($('toast').textContent === SUMMON_TOAST) {
      toast('The clown stayed asleep. The rest still works.');
    }
  });
}

/**
 * The clown costume whitens the whole person, so the real eyes and the dark open mouth are cut back out of it:
 * three soft ellipses per face (2 eyes, 1 mouth), at most 6 for 2 faces. The eye ellipse covers the whole eye
 * opening, not only the iris. The mouth gets taller as it opens. Sizes are in client px.
 */
function feedHoles(faces) {
  const holes = [];
  for (const f of faces) {
    for (const e of f.eyes) holes.push({ x: e.x, y: e.y, rx: 2.2 * e.r, ry: 1.4 * e.r });
    const m = f.mouth, open = clamp(f.open, 0, 1);
    holes.push({ x: m.x, y: m.y, rx: 0.5 * m.w, ry: m.w * (0.12 + 0.33 * open) });
  }
  lens.setHoles(holes); // an empty list clears them
}

function updateFace(now, dt) {
  const live = mode === 'lens' && base?.el === video && !!stream;
  if (!live) {
    stopFace();
    lens.setBody(null);
    lens.setHoles([]);
    clown.clear();
    return;
  }
  if (faceState === 'off') {
    faceState = 'loading';
    const run = faceRun;
    face.start().catch(() => false).then((ok) => {
      if (run !== faceRun) {
        if (faceState === 'off') face.stop(); // stopped while loading
        return;
      }
      faceState = ok ? 'on' : 'failed';
    });
  }
  if (bodyState === 'off') startBody();
  if (bodyState === 'on' && body.ready) body.update(video, now);
  lens.setBody(body.ready ? body.mask : null);
  if (faceState !== 'on') {
    clown.clear();
    lens.setHoles([]);
    return;
  }
  const found = face.update(video, now, (u, v) => lens.toClient(u, v), lens.mirror);
  clown.base = body.ready ? 0.35 : 1; // the costume already whitens the skin
  clown.update(found.faces, dt, t);
  feedHoles(found.faces);
  if (!clownTold && found.faces.length) {
    clownTold = true;
    tour.done('clown');
  }
  // with no candle, Gloomlings watch the biggest (nearest) face
  let best = null;
  for (const f of found.faces) {
    if (world.hauntedAt(f.center.x, f.center.y) && (!best || f.size > best.size)) best = f;
  }
  if (best) world.gaze(best.center.x, best.center.y);
  else world.gaze();
}

$('btn-hands').addEventListener('click', async () => {
  sfx.tap();
  const btn = $('btn-hands');
  if (hands.on) {
    hands.stop();
    btn.classList.remove('on');
    toast('Hands off.');
    return;
  }
  btn.classList.add('busy');
  toast('Waking the hand spirits…', 8000);
  try {
    await hands.start();
    btn.classList.add('on');
    tour.done('hands');
    toast('Point a finger: a candle. Open palm: shoo. Pinch one and throw it home.', 6000);
  } catch (err) {
    console.warn('[hauntblock] hands', err);
    toast('Hand tracking could not start here. Your finger on the screen still works.');
  } finally {
    btn.classList.remove('busy');
  }
});

// ---------- freeze into 3D ----------
$('btn-freeze').addEventListener('click', async () => {
  if (mode !== 'lens') return;
  dropGesture();
  world.presence(false);
  trail.clear();
  stopFace();
  askTilt(); // iOS only lets us ask inside the tap
  mode = 'wait';
  sfx.shutter();
  flash();
  const src = lens.source;
  const s = Math.min(1, 720 / Math.max(lens.srcW, lens.srcH));
  const cap = document.createElement('canvas');
  cap.width = Math.round(lens.srcW * s);
  cap.height = Math.round(lens.srcH * s);
  const cx = cap.getContext('2d');
  if (lens.mirror) {
    cx.translate(cap.width, 0);
    cx.scale(-1, 1);
  }
  cx.drawImage(src, 0, 0, cap.width, cap.height);
  const fit = lens.fit;
  lens.setSource(new THREE.CanvasTexture(cap), cap, cap.width, cap.height, { fit, mirror: false });
  anim.splitGoal = -1;
  screen('hud-wait');
  $('wait-text').textContent = 'Measuring your room…';
  const depth = await estimateDepth(cap, {
    onProgress: (p) => { $('wait-text').textContent = `Waking the depth model… ${Math.round(p * 100)}%`; },
  });
  if (mode !== 'wait') return;
  if (depth.rough) toast('The depth model is still on its way, so this 3D is a rough guess.', 4500);
  const p = lens.uniforms.uPortal.value;
  dio.build({
    photo: cap, depth, portal: p.clone(), fit,
    light: finder.find(cap, cap.width, cap.height, false),
    side: p.x > 0.5 ? -1 : 1,
  });
  tiltRest = null;
  mode = 'diorama';
  screen('hud-dio');
  fadeHint('dio-hint');
  setCount();
  sfx.hit();
  startHum();
  tour.done('freeze');
});

$('btn-back').addEventListener('click', () => {
  sfx.tap();
  stopHum();
  if (base?.el === video && !stream) {
    openCamera().then((ok) => (ok ? enterLens() : goIntro()));
    return;
  }
  enterLens();
});

// ---------- tilt the phone to look around ----------
let tiltOn = false;
let tiltRest = null;
let tiltSky = null; // where "up" pointed on the screen when we started watching, in radians
function askTilt() {
  if (!isTouch || tiltOn) return;
  const D = window.DeviceOrientationEvent;
  if (!D) return;
  if (typeof D.requestPermission === 'function') {
    D.requestPermission().then((s) => s === 'granted' && listenTilt()).catch(() => {});
  } else listenTilt();
}
function listenTilt() {
  tiltOn = true;
  window.addEventListener('deviceorientation', (e) => {
    if (e.beta == null) return;
    // the smoke rises toward the real sky in the lens, the wait screen and the diorama
    if (mode === 'lens' || mode === 'wait' || mode === 'diorama') {
      const [x, y] = skyOnScreen(e.beta * RAD, (e.gamma ?? 0) * RAD, screenAngle());
      ecto.setUp(x, y);
      // the tour card "Tilt to pour": the real "up" has turned more than 30 degrees from where it started
      if (Math.hypot(x, y) > 0.3) {
        const a = Math.atan2(y, x);
        if (tiltSky === null) tiltSky = a;
        else {
          let d = Math.abs(a - tiltSky);
          if (d > Math.PI) d = 2 * Math.PI - d;
          if (d > 30 * RAD) {
            tour.done('tilt');
            tiltSky = null; // measure again from here
          }
        }
      }
    }
    if (mode !== 'diorama') return;
    if (!tiltRest) tiltRest = { b: e.beta, g: e.gamma };
    dio.setTilt(-(e.gamma - tiltRest.g) * (Math.PI / 180) * 0.9, (e.beta - tiltRest.b) * (Math.PI / 180) * 0.6);
    if (Math.hypot(e.gamma - tiltRest.g, e.beta - tiltRest.b) > 8) tour.done('look'); // tilting to look around
  });
}

const RAD = Math.PI / 180;
/** the screen's rotation in radians (0 upright) */
const screenAngle = () => (screen.orientation?.angle ?? window.orientation ?? 0) * RAD;
/**
 * "Up" in client px axes (y down) for a device tilt: beta b and gamma g in radians, screen angle a.
 * In device axes (x right, y toward the top of the device) up is (-sin g cos b, sin b), then it is turned by the
 * screen angle. Its length is 0 when the phone lies flat and 1 when it stands upright.
 */
function skyOnScreen(b, g, a) {
  const ux = -Math.sin(g) * Math.cos(b), uy = Math.sin(b);
  const x = ux * Math.cos(a) + uy * Math.sin(a);
  const y = -ux * Math.sin(a) + uy * Math.cos(a);
  return [x, -y];
}

// ---------- breath: blow on the screen ----------
// The microphone only feeds a level meter on the device (src/play/mic.js). Nothing is heard, stored or sent.
const hasMic = !!navigator.mediaDevices?.getUserMedia;
const breathBtns = [$('btn-breath'), $('btn-breath-dio')];
breathBtns.forEach((b) => { b.hidden = !hasMic; });
let micBusy = false;
let breathB = 0; // this frame's blow strength, 0..1
const blow = { hard: 0, armed: true };
const gustRnd = mulberry32(31);

function setBreathUi(on) {
  breathBtns.forEach((b) => b.classList.toggle('on', on));
}
function stopBreath() {
  mic.stop();
  setBreathUi(false);
  breathB = 0;
  blow.hard = 0;
  blow.armed = true;
}
async function toggleBreath() {
  sfx.tap();
  if (micBusy) return;
  if (mic.on) {
    stopBreath();
    toast('Breath off.');
    return;
  }
  micBusy = true;
  breathBtns.forEach((b) => b.classList.add('busy'));
  let ok = false;
  try { ok = await mic.start(); } catch { ok = false; }
  micBusy = false;
  breathBtns.forEach((b) => b.classList.remove('busy'));
  if (ok) {
    setBreathUi(true);
    toast('Blow on your screen. Blow hard to snuff the candle.');
  } else {
    setBreathUi(false);
    toast('No microphone here, so no breath.');
  }
}
breathBtns.forEach((b) => b.addEventListener('click', toggleBreath));

/** the part of the screen the smoke can be seen in: the picture on the lens, everything in the diorama */
function gustBox() {
  const v = lens.view, r = lens.rect;
  if (mode === 'diorama') return { x0: 0, x1: v.w, y1: v.h };
  return { x0: Math.max(0, r.x), x1: Math.min(v.w, r.x + r.w), y1: Math.min(v.h, r.y + r.h) };
}

/** a breath: a few upward pushes along the bottom edge, mostly push and very little dye */
function gust(b) {
  const box = gustBox(), s = viewScale(), n = 3;
  const speed = (600 + 2400 * b) * s;
  for (let i = 0; i < n; i++) {
    const x = box.x0 + ((i + 0.5 + (gustRnd() - 0.5) * 0.8) / n) * (box.x1 - box.x0);
    const y = box.y1 - (0.02 + 0.03 * gustRnd()) * lens.view.h;
    if (!hauntedAt(x, y)) continue;
    ecto.splat(x, y, (gustRnd() - 0.5) * 0.3 * speed, -speed, dye('mist_lilac', 0.25 + 0.25 * b), 1.3);
  }
}

/** a hard blow: lit candles go out and the free Gloomlings tumble up and away from the bottom of the screen */
function strongBlow() {
  const sc = scene3();
  if (!sc) return;
  if (gesture?.kind === 'candle') {
    sc.presence(false);
    sfx.snuff();
    gesture.kind = 'blown'; // checkHold only lights a 'press', so the finger stays dark until it lifts
  }
  if (handPresence === 'candle') {
    world.presence(false);
    sfx.snuff();
    handPresence = false;
    handBlown = true;
  }
  const cr = sc.creatures, away = new THREE.Vector3();
  for (const g of cr.gloomlings) {
    // jump away from a point just under it, leaning a little to one side so they do not all rise in a line
    away.set(g.pos.x + (g.rnd() - 0.5) * 0.5 * cr.size, g.pos.y - cr.size, g.pos.z);
    g.startle(away, cr.bounds, 1.6 * cr.size);
  }
}

/** every frame: read the breath, gust, and snuff on a hard blow (once per blow) */
function breathStep(dt) {
  if (!micBusy && mic.on !== breathBtns[0].classList.contains('on')) setBreathUi(mic.on); // the mic ended by itself
  breathB = mic.on ? clamp(mic.update(), 0, 1) : 0;
  if (!mic.on) return;
  if (breathB > 0.3) tour.done('blow');
  if (breathB < 0.3) { blow.armed = true; blow.hard = 0; }
  else if (breathB > 0.6) blow.hard += dt;
  else blow.hard = 0;
  if (breathB > 0.05 && ecto.ok && !document.hidden && dt > 1e-4) gust(breathB);
  if (blow.armed && blow.hard > 0.15) {
    blow.armed = false;
    strongBlow();
  }
}

// ---------- save, record, share ----------
let sheetBlob = null, sheetName = '';
function offer(blob, name, text) {
  sheetBlob = blob;
  sheetName = name;
  $('sheet-text').textContent = text;
  const file = new File([blob], name, { type: blob.type });
  show('sheet-share', !!navigator.canShare?.({ files: [file] }));
  show('sheet');
}
$('sheet-share').addEventListener('click', async () => {
  const file = new File([sheetBlob], sheetName, { type: sheetBlob.type });
  try {
    await navigator.share({ files: [file], title: 'HauntBlock', text: 'My room has a hidden layer.' });
    show('sheet', false);
  } catch (e) {
    if (e.name !== 'AbortError') download();
  }
});
$('sheet-save').addEventListener('click', download);
$('sheet-close').addEventListener('click', () => show('sheet', false));
function download() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(sheetBlob);
  a.download = sheetName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  show('sheet', false);
  sfx.saved();
}

$('btn-shot').addEventListener('click', () => {
  sfx.shutter();
  flash();
  shotPending = true;
});

$('btn-rec').addEventListener('click', () => {
  if (recording || !window.MediaRecorder || !canvas.captureStream) {
    if (!window.MediaRecorder) toast('This browser cannot record video. Save a photo instead.');
    return;
  }
  recording = true;
  sfx.recStart();
  const tracks = [...canvas.captureStream(30).getVideoTracks()];
  try { tracks.push(...audioStream().getAudioTracks()); } catch { /* no audio track */ }
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const mimeType = types.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
  const rec = new MediaRecorder(new MediaStream(tracks), mimeType ? { mimeType, videoBitsPerSecond: 6_000_000 } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    recording = false;
    $('btn-rec').classList.remove('on');
    $('btn-rec').querySelector('span').textContent = 'Record 5 s';
    sfx.recStop();
    const type = rec.mimeType || mimeType || 'video/webm';
    offer(new Blob(chunks, { type }), `hauntblock.${type.includes('mp4') ? 'mp4' : 'webm'}`, 'Your clip is ready.');
  };
  rec.start(250);
  tour.done('save');
  $('btn-rec').classList.add('on');
  let left = 5;
  $('btn-rec').querySelector('span').textContent = `${left} s`;
  const iv = setInterval(() => {
    left -= 1;
    if (left <= 0) { clearInterval(iv); rec.stop(); return; }
    $('btn-rec').querySelector('span').textContent = `${left} s`;
  }, 1000);
});

// ---------- the loop ----------
function tick(dt) {
  t += dt;
  checkHold();
  trail.update(dt, t);
  if (mode === 'intro') intro.update(dt, t, { onPortal: () => sfx.holeOpen() });
  else if (mode === 'lens' || mode === 'wait') updateLens(dt);
  else if (mode === 'diorama') dio.update(dt, t);
  if (mode === 'lens' || mode === 'wait' || mode === 'diorama') {
    breathStep(dt);
    // the fluid keeps breathing through the freeze wait and flows on into the room; it sleeps when the page is hidden
    if (ecto.ok && !document.hidden) {
      feedEcto(dt);
      ecto.step(dt);
    }
  }
  // the wind follows how hard the smoke is stirred (and the breath); silent anywhere else and while hidden
  const windy = (mode === 'lens' || mode === 'wait' || mode === 'diorama') && !document.hidden;
  setWind(windy ? clamp(0.7 * (ecto.ok ? ecto.energy() : 0) + 0.6 * breathB, 0, 1) : 0, windy);
}

/** the wind voice is only touched in the screens that have smoke, and once more to silence it (no audio before the first tap) */
let windLevel = 0;
function setWind(level, active) {
  if (active || windLevel > 0) wind(level);
  windLevel = level;
}

document.addEventListener('visibilitychange', () => { if (document.hidden) setWind(0, false); });

function draw() {
  if (mode === 'gate' || mode === 'intro') {
    renderer.autoClear = true;
    renderer.render(intro.scene, intro.camera);
  } else if (mode === 'lens' || mode === 'wait') {
    renderer.autoClear = false;
    renderer.clear();
    lens.render(renderer); // the lens pass; with a live camera it also updates the spectral echo history
    clown.render(); // the clown's face paint, right after the lens and before the smoke
    ecto.render(lens.uniforms); // between the lens and the creatures
    renderer.clearDepth();
    renderer.render(world.scene, world.camera);
  } else if (mode === 'diorama') {
    renderer.autoClear = true;
    renderer.render(dio.scene, dio.camera);
    dio.screenRect(dioMask.uRect.value, renderer.getPixelRatio()); // smoke fades at the room's edges, as on the lens photo
    ecto.render(dioMask); // the whole room is haunted: smoke over the diorama, under the ink overlay
  }
  if (mode === 'lens' || mode === 'wait' || mode === 'diorama') {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(trail.scene, trail.camera);
  }
  if (shotPending) {
    shotPending = false;
    canvas.toBlob((b) => {
      if (!b) return;
      offer(b, 'hauntblock.png', 'Your haunted room is ready.');
      tour.done('save');
    }, 'image/png');
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  updateHands(now);
  updateFace(now, dt);
  tick(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy for testing in a console: window.hauntblock (advance() runs the clock forward by hand)
window.hauntblock = {
  lens, world, dio, intro, anim, trail, hands, ecto, face, body, clown, mic, tour,
  get mode() { return mode; },
  advance(sec, step = 1 / 30) {
    for (let k = 0; k < Math.round(sec / step); k++) tick(step);
    draw();
  },
};
