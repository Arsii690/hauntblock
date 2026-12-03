# Tasks

- [x] 1. Remove live AR and add the home screen
  - Update: src/main.ts (delete WebXR and AR code, add home mode and onLiveFilter handler), src/ui/hud.ts (add 'home' and 'filter' modes, add onHome, onLiveFilter, onCapture, onFlip, onBlockSize and onSpook to HudHandlers, remove onStartAr, onExplore and onExitAr), src/ui/hud.css (home screen panel and filter controls)
  - Delete: src/modes/ar.ts
  - Properties: none
  - Requirements: 1
  - Done when npm test, npm run typecheck and npm run build pass, the home screen shows three buttons, "Build anywhere" enters Play Anywhere, and "Photo world, coming soon" is disabled.

- [x] 2. Pure filter math and property tests
  - Create: src/filter/filter-math.ts (coverFit, nearestPaletteIndex, cellOf, clamp), tests/filter/filter-math.test.ts
  - Properties: LF1, LF2, LF3, LF4, LF5
  - Requirements: 4, 7
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number (for example "LF1: ...") that uses numRuns 200.

- [ ] 3. Depth scheduler and property tests
  - Create: src/filter/depth-scheduler.ts (DepthState, initialState, shouldRequest, markPending, markComplete, markStopped), tests/filter/depth-scheduler.test.ts
  - Properties: LF6, LF7
  - Requirements: 6
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number that uses numRuns 200.

- [ ] 4. Filter shader and LiveFilter mode with camera handling
  - Create: src/filter/filter-shader.ts (filterVertexShader, filterFragmentShader), src/modes/live-filter.ts (FilterHooks, startFilter, getLastCapture)
  - Properties: none
  - Requirements: 2, 3, 4, 5, 7, 8, 9, 10
  - Done when npm test, npm run typecheck and npm run build pass. main.ts calls startFilter from the "Live filter" handler. Camera permission denied, no camera found, not HTTPS and other failures show their notices and return to the home screen. The filter renders the camera as stitched blocks. Flip switches cameras and mirrors the front camera. Home stops the camera and returns to the home screen. Do not claim visual checks; the user checks the look in task 6.

- [ ] 5. Filter HUD controls
  - Update: src/ui/hud.ts (add Capture, Flip, Home buttons, "Block size" and "Spook" labelled sliders in 'filter' mode), src/ui/hud.css (filter controls layout and slider styles), src/modes/live-filter.ts (wire the sliders to uCell and uStrength, add pinch-to-zoom for block size)
  - Properties: none
  - Requirements: 7, 8, 9, 11
  - Done when npm test, npm run typecheck and npm run build pass. The sliders update the filter immediately. Pinch changes block size. Capture downloads hauntblock-filter.png. All buttons are at least 48 by 48 px with visible text labels.

- [ ] 6. Depth worker and integration
  - Create: src/filter/depth-worker.ts (the module Web Worker that loads pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { device: 'webgpu', dtype: 'fp16' }) and processes ImageBitmap messages)
  - Update: src/modes/live-filter.ts (create the worker when navigator.gpu exists, send downscaled frames using the depth scheduler, upload depth data to uDepth, handle loading, ready, error messages, show notices), package.json (add @huggingface/transformers 4.3.2 to dependencies)
  - Properties: none
  - Requirements: 6, 11
  - Done when package.json lists @huggingface/transformers 4.3.2 as an exact dependency, npm test, npm run typecheck and npm run build pass, and the depth worker is wired. The owner runs npm install. When navigator.gpu exists, the "Depth model downloading (about 50 MB)" notice shows, then "Depth ready" shows and clears after 3 seconds. Near blocks pop out with stronger bevels and shadows. On an error, "Depth unavailable" shows and the filter keeps running. When navigator.gpu does not exist, depth is skipped and the filter runs without it.

- [ ] 7. Final check
  - Run: npm test, npm run typecheck, npm run build; fix failures; report the bundle size
  - Properties: none
  - Requirements: none
  - Done when all three checks pass and the bundle size is recorded. Then stop and list these checks for the user to do by hand:
    - Desktop Chrome (npm run dev, open http://localhost:5173): the home screen shows three buttons; "Build anywhere" enters Play Anywhere (all existing features work); "Photo world, coming soon" is disabled; "Live filter" requests the camera, shows the filter with stitched blocks, the sliders adjust block size and spook, Flip switches cameras, Capture downloads hauntblock-filter.png, Home returns to the home screen and stops the camera.
    - iPhone (npm run dev -- --host, open the Network URL in Safari): the home screen shows; "Build anywhere" works; "Live filter" requests the camera, the filter runs, Flip switches to the front camera and mirrors it, Capture downloads the image, Home returns.
    - Galaxy A32 (connect by USB, run adb reverse tcp:5173 tcp:5173, open http://localhost:5173 in Chrome): the home screen shows; "Live filter" requests the camera, the filter runs, the sliders work, pinch changes block size, Capture downloads, Home returns. If the device has WebGPU, "Depth model downloading (about 50 MB)" shows, then "Depth ready", and near objects pop out.
