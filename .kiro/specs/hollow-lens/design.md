# Design: Hollow Lens

## Flow

```
intro (3D cold open) ──► lens (live haunted filter + creatures) ──► freeze ──► diorama (3D) ──► save / record / share
   ├── upload photo ──► lens on the photo ─────────────────────────► freeze ──┘
   └── sample room ──► lens on the sample ──────────────────────────► freeze ──┘
```

One three.js renderer for the whole app. Moving between screens is a camera move, never a hard cut:
the intro dives into the rift, the lens opens with the gold slash sweeping in, freeze starts the
diorama exactly on the photo and then glides into it.

## Modules

| Module | Job |
|---|---|
| `src/core/palette.js` | palette, Lab, nearest colour, LUT (built, tested) |
| `src/core/grid.js` | image and depth reduced to grids, brightest block, farthest block (built, tested) |
| `src/core/codec.js` | room to URL-safe string and back, for a later build (built, tested) |
| `src/core/rng.js` | seeded random numbers (built, tested) |
| `src/core/motion.js` | springs, the gold slash, flight paths |
| `src/fx/haunt-glsl.js` | the haunted look as GLSL: grade, fog, rift, sparkles, slash |
| `src/fx/lens.js` | full-screen pass of the look over the camera or a photo |
| `src/scene/creatures.js` | Lanternmoth and Gloomling rigs and their behaviour |
| `src/scene/diorama.js` | the frozen frame as a 3D relief with fog wisps and the rift tunnel |
| `src/scene/intro.js` | 3D cold open |
| `src/depth.js` | depth model (Depth Anything V2 small via transformers.js) and fallback |
| `src/audio/synth.js` | Web Audio sound effects and music loop |

## API contract for `src/core/motion.js` (names and signatures are fixed)

All functions are pure. Screen and image coordinates are uv: x 0..1 left to right, y 0..1 bottom to top.

```js
export const SLASH_LEAN = 0.42
// the slash leans: moving up by dy (uv) moves it right by dy * SLASH_LEAN / aspect (uv)

export function slashX(split, y, aspect)
// -> x (uv) of the gold slash at height y: split + (y - 0.5) * SLASH_LEAN / aspect
export function isHaunted(x, y, split, aspect)
// -> true when the point is strictly right of the slash (x > slashX(split, y, aspect))
export function splitThrough(x, y, aspect)
// -> the split value whose slash passes through (x, y): x - (y - 0.5) * SLASH_LEAN / aspect

export function springStep(state, target, dt, omega = 6)
// critically damped spring. state = { x, v } (numbers). Returns a NEW state:
//   d = state.x - target, e = exp(-omega * dt)
//   x' = target + (d + (state.v + omega * d) * dt) * e
//   v' = (state.v - omega * (state.v + omega * d) * dt) * e
// dt <= 0 returns a copy of state.

export function smoothToward(current, target, dt, rate)
// exponential smoothing: current + (target - current) * (1 - exp(-rate * max(dt, 0)))

export function figureEight(t, cx, cy, cz, rx, ry, rz)
// -> [x, y, z] = [cx + rx * sin(t), cy + ry * sin(2t) / 2, cz + rz * cos(t)]

export function clamp(x, lo, hi)
export function easeInOutCubic(t)   // t clamped to 0..1; 0 -> 0, 1 -> 1, 0.5 -> 0.5, monotone
```

## Correctness properties (fast-check, in `test/`)

Properties 1 to 10 (palette, grid, codec, rng) are written and passing.

11. **Slash through a point:** for any x, y in 0..1 and aspect in 0.3..3, `slashX(splitThrough(x, y, a), y, a)` equals x (within 1e-9).
12. **Slash order:** for a fixed point, if `split1 < split2` and the point is haunted under `split2`, it is haunted under `split1`. A point is never haunted when `split > 2` and always haunted when `split < -1`.
13. **Spring settles without overshoot:** starting at rest (`v = 0`) from any x in -100..100 toward any target, `max(200, ceil(3 / dt))` steps of any dt in 0.001..0.1 (so at least 3 s of simulated time) end within 1e-3 of the target, and x never crosses to the other side of the target. _Changed after the core-builder agent showed that 200 steps at dt = 0.001 is only 0.2 s, which no correct spring can settle in._
14. **Spring with dt 0 does nothing:** `springStep(s, t, 0)` deep-equals `s`.
15. **Smoothing is a contraction:** `smoothToward(c, t, dt, r)` lies between c and t for dt >= 0, r >= 0.
16. **Figure eight stays in its box and repeats:** every point is within `rx, ry/2, rz` of the centre on each axis, and `figureEight(t + 2π)` equals `figureEight(t)` within 1e-9.
17. **Ease:** `easeInOutCubic` is monotone on 0..1, maps 0 to 0, 1 to 1, 0.5 to 0.5, and clamps outside 0..1.

## Rendering notes

- **Lens:** one full-screen quad. The source (video or photo) is cover-fitted for the camera and
  contain-fitted for photos. `hauntSplit()` in `haunt-glsl.js` does the grade, rift, fog, sparkles and slash.
- **Creatures** are rendered after the lens with a clipping plane built from the slash, so they only
  exist on the haunted side.
- **Diorama:** a 160×120 grid mesh displaced by depth in the vertex shader, shaded by the same
  `hauntAll()`; the rift region is pushed back into a tunnel. The camera starts where the photo fills the
  view exactly, then a spring glides it in and sideways.

## API contract: `src/core/sigil.js` (Phase 6)

A unistroke recogniser for spell sigils, after the $1 recogniser (Wobbrock, Wilson and Li, UIST 2007).
A point is `{ x, y }` in any units. Every function is pure: it never mutates its input and never returns
NaN for finite input.

```js
export const SIGIL_N = 64;        // points after resampling
export const SIGIL_SIZE = 250;    // side of the reference square
export const SIGIL_HALF_DIAGONAL; // 0.5 * Math.sqrt(2 * SIGIL_SIZE ** 2)

export function pathLength(points)
// sum of segment lengths; 0 for fewer than 2 points
export function resample(points, n = SIGIL_N)
// n points equally spaced along the path. The first equals the input's first point and the last equals
// the input's last point. Empty input -> []. Fewer than 2 points or zero length -> n copies of the first point.
export function centroid(points)            // -> { x, y }; empty -> { x: 0, y: 0 }
export function indicativeAngle(points)     // atan2(c.y - p0.y, c.x - p0.x) with c = centroid
export function rotateBy(points, angle)     // rotate about the centroid
export function scaleToSquare(points, size = SIGIL_SIZE)
// non-uniform scale of the bounding box to size x size; a side shorter than 1e-9 is left unscaled
export function translateToOrigin(points)   // moves the centroid to (0, 0)
export function normalize(points)
// resample(SIGIL_N) -> rotateBy(-indicativeAngle) -> scaleToSquare -> translateToOrigin
export function pathDistance(a, b)          // mean distance between points with the same index (same length)
export function distanceAtBestAngle(points, template, from = -Math.PI / 4, to = Math.PI / 4, eps = Math.PI / 90)
// golden-section search over rotateBy(points, angle) for the smallest pathDistance to template.points
export function makeTemplate(name, points)  // -> { name, points: normalize(points) }
export function recognize(points, templates)
// -> { name, score } for the best template. score = 1 - d / SIGIL_HALF_DIAGONAL, clamped to 0..1.
// No templates, fewer than 2 points, or a stroke shorter than 1e-6 -> { name: null, score: 0 }.
export function sigilStrokes()
// -> { circle: [...], zigzag: [...], eight: [...] }: each value is a list of raw strokes (arrays of points)
//    circle: a 48-point circle, counter-clockwise from angle 0, and the same reversed
//    zigzag: a lightning bolt (60,0) (20,55) (70,55) (30,110), a Z (0,0) (100,0) (0,100) (100,100),
//            a W (0,0) (25,60) (50,0) (75,60) (100,0); each densified to 10 points per segment, and each reversed
//    eight:  64 points of x = sin t, y = sin(2t) / 2 for t in 0..2pi (a sideways eight), the same with x and y
//            swapped (an upright eight), and both reversed; scaled to 100 units
export function sigilTemplates()
// -> makeTemplate(name, stroke) for every stroke in sigilStrokes()
```

### Properties 18 to 23 (fast-check, `test/sigil.property.test.js`)

18. **Resample:** for any polyline of 2 to 30 points with length > 1 and any n in 2..128, `resample` returns n
    points, the first and last match the input's first and last within 1e-6, every point lies on the input
    path within 1e-6, and every straight gap between neighbours is at most `pathLength / (n - 1)` (1e-6
    relative). On a polyline with no corners (all points on one line, going one way) every gap is exactly
    `pathLength / (n - 1)` within 1e-6 relative. _Changed after the core-builder agent showed that when two
    neighbours sit on either side of a corner, the straight gap between them cuts the corner, so it is shorter
    than the spacing along the path. The old wording could never pass._
19. **Similarity invariance:** for every built-in stroke and any translation (-1000..1000), uniform scale
    (0.2..5) and rotation (-pi..pi), `recognize` against `sigilTemplates()` returns the same name as for the
    untouched stroke, and the scores differ by less than 1e-3.
20. **Each sigil knows itself:** every built-in stroke is recognised as its own name with score above 0.95.
21. **Score range:** for any stroke with at least 2 distinct points, `0 <= score <= 1` and `name` is one of the
    template names.
22. **Degenerate strokes:** `[]`, one point, and any number of copies of one point give `{ name: null, score: 0 }`
    and never throw.
23. **Pure:** no function mutates its input (deep-equal before and after).

## Phase 7: ectoplasm and possession (Kiro agent `fx-builder`)

### Frame order (lens mode)

`lens` pass (camera plus haunted look) → **ectoplasm display** (additive, no depth) → `world` (creatures) →
`trail` (gold ink, eyes). Everything draws into the one canvas, so stills and clips include it.

### API contract: `src/fx/ectoplasm.js`

A three.js rewrite of the stable-fluids solver in PavelDoGreat/WebGL-Fluid-Simulation (MIT, credit it in the file
header): advection, curl plus vorticity confinement, divergence, Jacobi pressure, gradient subtract, dye and
velocity dissipation, shaded display. Ping-pong `THREE.WebGLRenderTarget`s with `HalfFloatType` (or `FloatType`),
linear filtering when supported, no depth buffers. All sim passes use one full-screen triangle or quad.

```js
export class Ectoplasm {
  /** @param {THREE.WebGLRenderer} renderer
   *  @param {{ simRes?: number, dyeRes?: number, iterations?: number }} [opts]
   *  defaults: desktop simRes 128, dyeRes 1024, iterations 20; phones (pointer: coarse) 96, 512, 12 */
  constructor(renderer, opts)
  /** true when the device can run it; when false every other method is a no-op */
  get ok()
  /** canvas size in CSS pixels */
  resize(w, h)
  /** x, y in client CSS px (top left origin), vx, vy in CSS px per second,
   *  color: a palette id ('mist_lilac', 'lantern_glow', 'flame_core', 'fog_violet', ...) or [r, g, b] 0..1,
   *  radius: multiplier on the base splat radius (about 2.5% of the shorter screen side) */
  splat(x, y, vx, vy, color, radius = 1)
  /** a radial outward push plus a ring of dye, for shockwaves */
  burst(x, y, strength = 1, color = 'mist_lilac')
  /** advance the simulation; dt is clamped to 1/30 */
  step(dt)
  /** draw the dye over the current target, additive, masked to the haunted side and the image rect.
   *  `mask` holds the lens uniforms it needs: { uSplit, uAspect, uRect, uView } (same objects as `lens.uniforms`),
   *  so the mask uses exactly the lens formula: splitX(y) = uSplit + (y - 0.5) * 0.42 / uAspect, haunted when
   *  uv.x > splitX(uv.y), everything haunted when uSplit < -0.3 */
  render(mask)
  clear()
  dispose()
}
```

Look: violet and lilac smoke with gold where the ink went, shaded like the original (fake light from the dye
gradient), soft and glowing over the night grade, never a flat colour wash. Dye fades in about 3 to 4 seconds.
Colours only through `pal(id)` from `src/art/textures.js` (the palette guard rejects any other hex colour).
It must restore renderer state it changes (render target, autoClear, viewport) before returning.

Inputs (wired in `src/main.js`): the rift emits a small splat every frame at the rift's screen position
(`lens.uniforms.uPortal` is in image uv), aimed up and slowly swaying; pointer moves on the haunted side splat with
the pointer velocity (gold while drawing ink, flame while holding a candle, lilac otherwise, also on mouse hover with
no button, fainter); hand fingertips splat with their own velocity; each Gloomling on screen leaves a faint wake when
it moves, a strong streak when flung, a lilac `burst` when summoned and a bright `burst` when banished.

### API contract: `src/play/face.js`

Same shape as `src/play/hands.js`: MediaPipe Face Landmarker from `@mediapipe/tasks-vision` (already a dependency),
imported lazily, the same WASM path as hands, model
`https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
GPU delegate with CPU fallback, `runningMode: 'VIDEO'`, `numFaces: 2`, `outputFaceBlendshapes: true`.

```js
export class Face {
  /** loads the model once; resolves false if it cannot load */
  start(): Promise<boolean>
  stop()
  /** throttled to about 15 runs a second; positions smoothed; toClient(u, v) maps video uv to client px
   *  @returns {{ faces: Array<{ eyes: [{x, y, r}, {x, y, r}], mouth: {x, y, w}, open: number, center: {x, y}, size: number }> }}
   *  eyes from the iris centres (landmarks 468 and 473), r about the iris radius in px; mouth from lips 13 and 14,
   *  w from corners 61 and 291; open is the `jawOpen` blendshape 0..1; size is the face width in px */
  update(video, now, toClient, mirror)
}
```

### API contract: `src/play/possession.js`

```js
export class Possession {
  /** adds its sprites to `scene` (the trail overlay scene, orthographic, client px with y down as -y) */
  constructor(scene)
  /** faces from Face.update; hauntedAt(x, y) from the lens world; ecto is an Ectoplasm (may be null).
   *  Eyes on the haunted side glow (flame core with a lilac halo, a slow flicker, fade in and out);
   *  a mouth that opens past about 0.25 breathes: splats along the line from the face centre through the mouth,
   *  stronger and wider with `open`. */
  update(faces, dt, t, hauntedAt, ecto)
  clear()
}
```

### Spectral echo (task 23)

Inside the `Lens` class: a half-resolution history target that each frame moves toward the new frame (decay about
0.9 per frame at 60 fps, scaled for the real frame time). In the haunted branch the difference between history and
the current frame adds a soft `mist_lilac` / `fog_violet` glow, so only motion leaves ghosts. The frame calls one
`lens.render(renderer)` method instead of rendering `lens.scene` directly. No history pass without a live camera.

## Phase 8: the room answers back (Kiro agent `fx-builder`)

### Additions to `src/fx/ectoplasm.js`

```js
/** buoyancy: dense dye drifts along this screen direction (client px axes, y down), length 0..1.
 *  default (0, -1): up the screen */
setUp(x, y)
/** 0..1, smoothed measure of how hard the fluid is being stirred, from the splats it was given (CPU only,
 *  never read back from the GPU); decays to 0 in about a second when nothing stirs it */
energy()
```

The diorama passes an all-haunted mask: `{ uSplit: { value: -1 }, uAspect, uRect: full view, uView }`.

### API contract: `src/play/mic.js`

```js
export class Mic {
  /** asks for the microphone (echoCancellation on, so it does not hear our own sounds; noiseSuppression and
   *  autoGainControl off, because they would remove the blow); resolves false if refused or missing, never throws */
  start(): Promise<boolean>
  stop()
  get on()
  /** 0..1 blow strength, smoothed (fast attack about 50 ms, release about 250 ms). Blowing is loud,
   *  broadband noise with most energy below about 600 Hz; speech and music should score low. */
  update(): number
}
```

The microphone goes only into an `AnalyserNode` (plus, if a browser needs it to keep the graph running, a gain of 0).
It is never heard, recorded, stored or sent.

Feedback guard: the wind voice plays from the speakers, so `Mic` keeps an adaptive noise floor and needs a loud,
close blow well above it. Our own wind and sound effects must never trigger a gust on their own.

### Tilt to pour: the real "up" on the screen

From a `deviceorientation` event (beta `b`, gamma `g` in radians), "up" in device axes (x right, y toward the top of
the device) is `(-sin g * cos b, sin b)`. Rotate it by the screen angle `a` (`screen.orientation.angle`, else
`window.orientation`, else 0, in radians): `x' = x cos a + y sin a`, `y' = -x sin a + y cos a`. In client px axes
(y down) that is `(x', -y')`, and its length is 0 when the phone lies flat, 1 when it stands upright. Pass it to
`ecto.setUp`. Without orientation events the default stays `(0, -1)`.

`energy()`: the rift's steady breath alone reads about 0.1, a fast finger drag about 0.6 to 1.

### Addition to `src/audio/synth.js`

```js
/** a looping filtered-noise wind voice, created on first use on the sfx bus;
 *  level 0..1 sets its gain (smoothed) and opens its band-pass filter */
export function wind(level)
```

## Phase 9: show everything, louder (Kiro agent `fx-builder`)

### API contract: `src/play/tour.js`

```js
/** [{ id, title, text, demo, where: 'lens'|'dio', needs?: 'camera'|'touch' }] in play order; ids:
 *  stir, summon, candle, fling, banish, moth, blow, tilt, face, hands, freeze, look, save */
export const CARDS
export class Tour {
  /** root: the element the deck lives in; onShow(card) and onEnd() are optional */
  constructor(root, { cards = CARDS, onShow, onEnd } = {})
  get on(); get card();
  start(from = 0); next(); back(); end();
  /** the player just did card `id`: tick it; if it is the card on screen, a short "nice" beat, then next */
  done(id)
  /** true once the deck was finished or skipped on this device (localStorage) */
  static seen()
}
```

The deck must never block the picture: only the card itself takes pointer events, it never covers the freeze
button or the top bar, and on a phone it stays compact (about 150 px tall at most).

### API contract: the clown (body)

```js
// src/play/body.js: MediaPipe ImageSegmenter with the selfie segmenter (selfie_segmenter, float16, about 0.25 MB;
// one confidence mask: how sure each pixel is the person, 0..1), model
// https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite
// (Phase 9 began with selfie_multiclass_256x256, 16 MB: the costume showed up 20 to 25 s late, so we moved to this one.)
export class Body {
  start(): Promise<boolean> /* lazy import, same WASM path as hands and face; never throws */
  stop(); get ready();
  /** THREE.DataTexture 256x256 RGBA8, linear filtering: b and a = the person (255 * confidence), r and g stay 0.
   *  It lines up with the camera texture: sample it with the same uv the lens uses for the camera. */
  get mask()
  /** call every frame with the live video; runs the model about 15 times a second (coarse pointer: about 10) */
  update(video, now)
}
// src/fx/lens.js
setBody(texture /* the mask, or null */) /* the costume eases in and out over about 0.4 s */
```

### API contract: the clown (face)

```js
// src/play/face.js: every face also gets points: Float32Array(468 * 2), all mesh landmarks in client px
// src/fx/facemesh-data.js (imported from MediaPipe's canonical_face_model.obj, Apache 2.0): FACE_UV, FACE_TRIS
// src/fx/clownface.js
export class ClownFace {
  constructor(renderer)
  /** faces from Face.update; call every frame */
  update(faces, dt, t)
  /** 0..1: how strong the white base of the face paint is (the body costume already whitens the skin) */
  set base(v)
  /** draw right after the lens pass and before the ectoplasm and the creatures */
  render()
  clear(); dispose();
}
```

The face paint is a texture drawn once in the mesh's UV space (FACE_UV gives where each landmark sits in it) and
rendered on a mesh built from the live landmarks, so it follows the mouth, eyes and brows exactly. Premultiplied
blending (`One`, `OneMinusSrcAlpha`) keeps the skin's shading without reading the frame back: white paint is
`dst' = 0.55a + dst(1 - 0.4a)`, black paint is `dst' = dst(1 - 0.92a)`.

### No gold line

`hauntSplitEcho` no longer draws a line. The split stays in the code as the edge of the reveal: when the lens opens
the split sweeps from off the right edge to -1 (everything haunted), and that edge is a soft, wispy band of mist.
