---
inclusion: always
---

# Tech

TypeScript in strict mode, Vite, Three.js 0.187.0, Vitest and fast-check. Use exact versions. No other runtime dependencies.

- Static site only. No network requests after the page loads.
- Pure logic lives in src/core. It must not import Three.js, touch the DOM, call Date.now or Math.random, or keep hidden global state. Pass time and random numbers in as arguments.
- Every invariant in a design file gets a fast-check property test whose name starts with its property number, for example "P3: ...".
- Units are metres. One block is 0.1 m. Up is plus Y. Grid cells are integers from minus 512 to 511 on each axis.
- WebXR: immersive-ar with required feature hit-test. Optional features: anchors, dom-overlay, plane-detection, light-estimation. Never request depth-sensing or camera-access. Use our own session button, not Three.js ARButton. Use the local reference space.
- Rendering: one InstancedMesh per block type. Do not create Three.js objects (vectors, matrices, geometries, materials, meshes) inside the per-frame loop; create them once and reuse them. Small plain objects returned by src/core functions are fine. Cap the pixel ratio at 2 outside AR. At most 3,000 blocks.
- Commands: npm test, npm run typecheck, npm run build. All three must pass before a task is marked done.
- Never read or write .env files. Never add or upgrade dependencies unless the task says so.