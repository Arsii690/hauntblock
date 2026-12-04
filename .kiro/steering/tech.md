---
inclusion: always
---

# Tech

TypeScript in strict mode, Vite, Three.js 0.187.0, Vitest and fast-check. Use exact versions. Allowed runtime dependencies: three 0.187.0 and @mediapipe/tasks-vision 1.3.0 only.

- Static site only. No paid APIs, no API keys. Vite base './'. Asset URLs are always built as `${import.meta.env.BASE_URL}haunt/...`.
- Pure logic lives in src/haunt pure modules (grade-math.ts, scare-director.ts, space.ts). It must not import Three.js, touch the DOM, call Date.now or Math.random, or keep hidden global state. Pass time and random numbers in as arguments.
- Every invariant in a design file gets a fast-check property test whose name starts with its property number, for example "HF1", "HF2", "HF3".
- Units are metres for creature distances. Camera streams are native resolution (requested as ideal 1280x720 at 30 fps).
- Camera access through navigator.mediaDevices.getUserMedia.
- Rendering: do not create Three.js objects (vectors, matrices, geometries, materials, meshes) inside the per-frame loop; create them once and reuse them. Small plain objects returned by pure functions are fine. Cap the pixel ratio at 2.
- Commands: npm test, npm run typecheck, npm run build. All three must pass before a task is marked done.
- Never read or write .env files. Never add or upgrade dependencies unless the task says so.
