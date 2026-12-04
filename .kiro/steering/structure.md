---
inclusion: always
---

# Structure

```
index.html            app shell and all UI (HTML/CSS over the canvas)
src/main.js           screens and the flow between them (intro, lens, freeze, room, shared room)
src/core/             pure logic with property-based tests (palette, grid, codec, rng, motion, sigil)
src/play/             player input: the gold ink trail and hand tracking (MediaPipe)
src/art/              pixel textures and creature rigs, painted in code from the palette
src/fx/               the haunted lens (one GLSL pass over the camera)
src/scene/            three.js scenes: intro, frozen room, rift, creatures, camera moves
src/audio/            Web Audio synth: sound effects and the music loop
src/depth.js          depth model loader and the fallback depth guess
src/sample-room.js    a built-in room for people with no camera
scripts/              palette guard and other checks
test/                 Vitest + fast-check property tests for src/core
.kiro/                steering, specs, hooks and agents (never gitignored)
```
