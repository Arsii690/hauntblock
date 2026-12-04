# How we used Kiro

Everything here is in [`.kiro/`](.kiro).

## The short version

- **Spec first.** `.kiro/specs/hollow-lens/` has the requirements (EARS style), a design with fixed
  API contracts, 23 correctness properties, and the task list.
- **Steering.** Five files keep every agent on the same page: the art direction from our asset brief
  (word for word), the new look after our pivot, product scope, tech rules and folder layout.
- **Two least-privilege agents.** `core-builder` can only write `src/core/`, `test/` and `tasks.md`.
  `fx-builder` writes the app code (effects, scenes, input, UI) but can never touch `src/core/`,
  steering, hooks, agents or `package.json`. Both shells only allow test and build commands.
- **Headless Kiro CLI runs.** Kiro built the tested core in three runs, and Phases 7 to 9 in twenty-three more:
  `kiro-cli chat --no-interactive --v3 --agent <agent>`. Up to four runs at a time when they touch different
  files; the API contracts in `design.md` are the only thing they share.
- **Hooks.** Tests run when core files are saved, a palette guard checks every colour, and the whole
  suite runs when an agent finishes a turn.

## What Kiro wrote

| Run | Spec tasks | Files | Tests |
|---|---|---|---|
| Phase 1 | 1 to 4 | `src/core/palette.js`, `grid.js`, `codec.js`, `rng.js` | 33 (properties 1 to 10 plus extra checks) |
| Phase 2 | 5 | `src/core/motion.js` | 19 more (properties 11 to 17) |
| Phase 6 | 17 | `src/core/sigil.js`, the spell recogniser | 13 more (properties 18 to 23 plus extra checks) |

Total: **65 tests, all passing.** In headless mode Kiro's shell tool needs an approval that nobody is
there to give, so Kiro wrote the code and the tests, and we ran them after each run. All three runs
passed the first time. In the Phase 6 run Kiro even left its own task boxes unticked and asked us to
run `npm test` first, because it could not run the tests itself.

### Phase 7: the haunted side breathes (agent `fx-builder`)

| Run | Spec tasks | What Kiro wrote |
|---|---|---|
| A | 21, 21.1 | `src/fx/ectoplasm.js`: a GPU fluid, rewritten in three.js from PavelDoGreat/WebGL-Fluid-Simulation (MIT), masked to the haunted side. Wired into `src/main.js`: the rift exhales it, fingers, ink, the candle, hands and Gloomlings stir it, banishing sends shockwaves |
| B (parallel with A) | 22 | `src/play/face.js` (MediaPipe Face Landmarker, on the device) and `src/play/possession.js` (glowing eyes, breath) |
| C | 22.1 | face tracking wired to the live camera, Gloomlings look at your face, the README |
| D | 23 | the spectral echo in `src/fx/lens.js`: things that move leave violet afterimages |
| E, F | tuning | our browser notes turned into fixes: smoke piled up at the edges like marble, eyes too faint |

Each feature from Phase 7 on went the same way: we wrote the requirement and the API contract, `fx-builder`
built it headless, we ran it in a real browser and took screenshots, and our notes went back to Kiro as
the next run. Kiro's shell can't run headless, so it re-read its own code for errors; every run still
built clean the first time.

Where that code is used in the app:

- **`palette.js`** is the source of every colour. The GLSL colour constants are generated from `PALETTE`.
- **`motion.js`** drives every move in the app: the gold slash and its drag (`slashX`, `splitThrough`,
  `isHaunted`), every camera glide (`springStep`), the moth's figure eight (`figureEight`), the
  Gloomlings' wandering (`smoothToward`) and every thrown Gloomling's flight home (`easeInOutCubic`).
- **`sigil.js`** reads the spells you draw on the glass: a circle summons a Gloomling, a zigzag
  banishes them all, a figure eight calls the moth. It is the $1 unistroke recogniser (Wobbrock,
  Wilson and Li, UIST 2007), built from our contract.
- **`grid.js`** finds the brightest spot in the frame (`brightestCell`), which pulls the Lanternmoth.
- **`rng.js`** seeds every creature and particle, so a scene looks the same every time.
- **`codec.js`** packs a room into a URL-safe string. It is ready for the next build (share a frozen room as a link).

### Phase 8: the room answers back (agent `fx-builder`)

| Run | Spec tasks | What Kiro wrote |
|---|---|---|
| G | 24 | buoyancy (`setUp`: the smoke rises toward the real sky) and `energy()` in `src/fx/ectoplasm.js` |
| H (parallel with G and W) | 25 | `src/play/mic.js`, blow detection on the device, and the `wind()` voice in `src/audio/synth.js` |
| W (parallel with G and H) | 24, 26 | smoke in the frozen 3D room, tilt to pour, the breath button, gusts, snuffing the candle, the wind sound |
| M, N, O (parallel) | tuning | a low voice fooled the blow detector, so Kiro added a pitch veto; the room smoke spilled past the room; the pour was too subtle |

We tested the blow detector with fake microphone files in headless Chromium: a hard blow, a gentle blow, a low
voice and a high voice.

### Phase 9: show everything, louder (agent `fx-builder`)

| Run | Spec tasks | What Kiro wrote |
|---|---|---|
| B | 28 | `src/play/body.js`: MediaPipe body segmentation on every frame |
| L (parallel) | 28, 29 | the clown costume in the lens shader, and no more gold line: the haunting rolls in as mist |
| C (parallel) | 28 | `src/fx/clownface.js`: face paint on the live face mesh, and the tiny hat |
| T (parallel) | 27 | `src/play/tour.js`: the flashcard tour |
| W | 30 | the wiring in `src/main.js` and the README |
| X1, X2, X4 (parallel), then H | tuning | our test notes: the costume's trim showed as a jagged outline and the white looked grey, the body mask left ghosts, the tour card covered the face, and the costume whitened the real eyes and mouth (H cuts soft holes for them) |
| S, then D | 31 | our test notes: the 16 MB body-part model made the costume show up only 20 to 25 s after the camera opened. Kiro moved `src/play/body.js` to MediaPipe's small selfie segmenter (about 0.25 MB), and D fixed the two lines that still described the old model |

Imported, not written: `src/fx/facemesh-data.js` is MediaPipe's canonical face mesh (the UV of each landmark and
the triangles), converted from `canonical_face_model.obj` in google-ai-edge/mediapipe (Apache 2.0). The clown is a
fan homage to Art the Clown from the Terrifier films by Damien Leone.

What Kiro did **not** write: the first shaders and three.js scenes, the UI, the sound, and the Phase 6
interaction layer (the gold ink trail, the candle, how the creatures react to you, and hand tracking).
Everything from Phase 7 on is Kiro's code, apart from the imported face mesh data.

## Kiro pushed back on our spec (three times)

1. **Property 13 was impossible.** We asked that a spring settle within 1e-3 after 200 steps of any
   `dt` from 0.001 to 0.1. At `dt = 0.001` that is only 0.2 s of simulated time, and about 66% of the
   distance is still left. No correct spring can pass. Kiro kept the tolerance and the no-overshoot
   check, and ran at least 3 s of simulated time instead. We fixed the spec to match.
2. **Property 6 was too strong.** We said a non-constant depth map always spans 0 to 255 after
   averaging into blocks. That fails when every block averages to the same value. Kiro kept the
   strict version only where it holds (grid size equals image size) and explained why.
3. **Property 18 was wrong on corners.** We said every gap between resampled points is exactly
   `pathLength / (n - 1)`. Kiro showed that when a corner falls between two neighbours, the straight
   line between them cuts the corner, so the gap is shorter. It tested what is really true (every gap
   is at most the spacing, and every point lies on the path), plus the exact gap on straight paths.
   We fixed the spec to match.

Kiro also added a guard we didn't ask for: `decodeRoom` caps how much a link can decompress to, so a
tiny malicious link can't inflate to gigabytes. And it wrote down every choice where our contract was
silent (empty blocks, zero-sized rooms) plus a tiny floating-point slack in property 15, each with the
reason.

In the Phase 6 run it found two more traps in our contract and wrote down how it got around them:

- **The figure eight was too symmetric.** Sampled with both ends, the eight is symmetric about its own
  start, so its start angle is only rounding noise and property 19 would fail. Kiro samples it open
  (`t = 2πi/64`): still 64 points, same shape.
- **The default angle search was too rough.** With our default step of π/90, near-ties could move a
  score by about 1%, which breaks property 19's 1e-3 limit. `recognize` searches down to 1e-4 rad.

It also warned us that a hand-drawn eight can be unstable in this kind of recogniser. Our play tests
agreed, so the app only casts when the score is at least 0.78 and a circle or eight closes on itself.
Anything else fizzles and shows a hint.

## Steering that survived a pivot

We started with a WebXR voxel AR game. Two days before the deadline we dropped AR (our test phone, a
Samsung A32, has no depth API, and iPhones and laptops can't run web AR), and then we dropped the
blocky look after seeing our style frames. Steering made this cheap:

- `art-direction.md` keeps the mood, palette and originality rules from the asset brief.
- `look.md` says what changed: smooth and cinematic, never blocky, and describes the reference frames.
- `product.md` lists what is in, what was dropped and why.

The core Kiro built before the pivot still fits, because it is about colour, light and motion,
not blocks. When we later made the creatures react to the player, Kiro added the spell recogniser to
the same tested core.

## Hooks

| Hook | Trigger | What it does |
|---|---|---|
| `run-core-tests-on-save` | saving `src/core/**` or `test/**` | runs the property tests |
| `palette-guard-on-save` | saving any `src/**` file or `index.html` | `npm run palette:check`: every hex colour must be one of the 24 in the steering file |
| `tests-before-finishing` | agent stop | runs the whole suite when the agent finishes a turn |

The palette guard reads the palette from `.kiro/steering/art-direction.md`, so the steering file is the
single source of truth for colour.
