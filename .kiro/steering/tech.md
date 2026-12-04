---
inclusion: always
---

# Tech

- **Build:** Vite, plain ES modules (JavaScript with JSDoc types). No framework.
- **3D:** three.js. Creature textures are painted in code on small canvases from the palette.
  The look is smooth (see look.md); there are no block or pixel filters any more.
- **Depth:** a small depth model (Depth Anything V2 small, ONNX) runs in the browser through
  transformers.js, loaded from a CDN at freeze time. If it fails or takes too long, a rough
  depth guess from the image is used so freeze always works.
- **Hands:** MediaPipe Hand Landmarker (`@mediapipe/tasks-vision`), imported only when the player
  turns on hands mode. It runs on the device; camera frames never leave it.
- **Sound:** every sound and the music loop are synthesised live with the Web Audio API. No audio files.
- **Tests:** Vitest + fast-check. Pure logic lives in `src/core/` and has property-based tests in `test/`.

## Rules for code

- `src/core/` is pure: no DOM, no three.js, no `Math.random`, no `Date.now`. Randomness comes from
  `rng.js` with an explicit seed.
- Every colour written as a hex string in `src/` must be one of the 24 palette colours.
  `npm run palette:check` enforces this (a hook runs it on save).
- Keep the GPU budget for a Samsung A32: one full-screen shader pass for the live filter,
  instanced meshes for blocks, no real-time shadows, pixel ratio capped at 1.5.
- Camera access needs HTTPS; `npm run dev` serves HTTPS with a self-signed certificate so phones on
  the same Wi-Fi can test.
- Never add `.kiro/` or anything inside it to `.gitignore`.
