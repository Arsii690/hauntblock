# Hauntify: Tasks

Every task is marked done when npm test, npm run typecheck and npm run build pass without errors.

- [x] 1. Remove and rename
- [x] 2. Pure maths space.ts with all tests
- [x] 3. Pixel world shader and grade-math with tests
- [x] 4. Loader, sprites, progress, tap to enter, camera denied
- [x] 5. Vision module with scheduling, masks, timeouts, debug status
- [x] 6. Voxel builder and all models
- [x] 7. FX canvas skeleton, crown, props, lanterns, portals, debris
- [x] 8. Creatures, director update, burst, tap routing, sound wiring
- [x] 9. HUD restyle, capture fix, hint, credits sheet, debug overlay
- [ ] 10. Final check
- [ ] 11. Round 2 core: tiny pixels, skeleton removed, hand tracking, teammate sound
- [ ] 12. Round 2 portals: spawner, new creatures, tap and hand kills, kill counter, party decor
- [ ] 13. Round 2 loading screen: Halloween party scene and the running skeleton bar

## Task 1: Remove and rename

### Acceptance

- npm uninstall @decartai/sdk
- npm install @mediapipe/tasks-vision@1.3.0 --save-exact
- git rm src/haunt/decart.ts src/haunt/prompts.ts src/haunt/sigil.ts src/haunt/creatures.ts tests/haunt/prompts.test.ts (keep scare-director.ts and its tests, audio.ts, grade.ts, ui files, main.ts)
- git rm -r public/haunt/creatures/
- rm public/haunt/sfx/*.mp3 (every old file)
- mkdir -p public/haunt/sfx public/haunt/font
- cp /Users/kainat/Desktop/kiroween-2026/haunt-assets/hauntify-sfx/*.mp3 public/haunt/sfx/
- cp /Users/kainat/Desktop/kiroween-2026/haunt-assets/font/silkscreen.woff2 public/haunt/font/
- Edit vite.config.ts: remove the __HAUNT_SIGIL__ define and loadEnv
- Edit .github/workflows/*.yml: remove the VITE_DECART_KEY env line from the build step
- Rename the product to Hauntify everywhere: index.html title tag, meta description, wordmark in haunt-ui.ts (keep the repository and URL as they are)
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- package.json (remove @decartai/sdk, add @mediapipe/tasks-vision)
- vite.config.ts (remove sigil)
- .github/workflows/*.yml (remove VITE_DECART_KEY)
- src/ui/haunt-ui.ts (wordmark to HAUNTIFY)
- index.html (title and meta to Hauntify)
- Deleted: src/haunt/decart.ts, src/haunt/prompts.ts, src/haunt/sigil.ts, src/haunt/creatures.ts, tests/haunt/prompts.test.ts, public/haunt/creatures/, public/haunt/sfx/*.mp3
- Added: public/haunt/sfx/*.mp3, public/haunt/font/silkscreen.woff2

## Task 2: Pure maths space.ts with all tests

### Acceptance

- src/haunt/space.ts exports videoToScreen, screenToWorld, worldHeightForPixels, findBrightBlob, materialForColor
- tests/haunt/space.test.ts has properties HF3.1 through HF3.7
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- src/haunt/space.ts (new)
- tests/haunt/space.test.ts (new)

## Task 3: Pixel world shader and grade-math with tests

### Acceptance

- src/haunt/grade-shader.ts exports gradeVertexShader, gradeFragmentShader with the pixel world logic (cell sampling, toDisplay, gradeHalloween, lantern glow, bone mask, scare flash, posterize, grid)
- src/haunt/grade-math.ts exports gradeHalloween mirroring the shader
- tests/haunt/grade-math.test.ts has properties HF2.1, HF2.2
- src/haunt/grade.ts is updated to use the new shader uniforms (uCell, uLine, uMask, uMaskOn)
- Colour pipeline: video textures SRGBColorSpace, render target linear, voxel models normal, fx canvas SRGBColorSpace
- NO vignette, no darkening oval, no film grain
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- src/haunt/grade-shader.ts (modified)
- src/haunt/grade-math.ts (modified)
- tests/haunt/grade-math.test.ts (modified)
- src/haunt/grade.ts (modified)

## Task 4: Loader, sprites, progress, tap to enter, camera denied

### Acceptance

- src/ui/loader.ts exports showLoader with the loader screen (background #0b0710, text sequence, pumpkin progress bar, popping sprites)
- src/ui/loader.css has all loader styles
- src/ui/sprites.ts exports SpriteId, drawSprite, getSpriteSize with all six sprites (bat, ghost, pumpkin, skull, spider, eyes)
- @font-face for 'Hauntify Pixel' in loader.css
- Progress: 0.25 when fileset resolves, plus 0.75 x (bytes received / total bytes) for the two model files
- Text becomes "Tap to enter" pulsing when loading finishes
- Camera denied: text becomes "Hauntify needs your camera. Allow it and reload." and bar is hidden
- hide(): random cells cleared over 500 ms
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- src/ui/loader.ts (new)
- src/ui/loader.css (new)
- src/ui/sprites.ts (new)
- src/main.ts (modified to use loader)

## Task 5: Vision module with scheduling, masks, timeouts, debug status

### Acceptance

- src/haunt/vision.ts exports VisionState, loadVision, updateVision
- loadVision: FilesetResolver, fetch models with progress, createFromOptions with GPU delegate (retry with CPU on error)
- updateVision: schedule pose at most every 66 ms, detector at most every 330 ms, never both in the same frame; timestamps strictly increasing; only when video.readyState >= 2
- Pose result: keep landmarks[0], convert segmentationMasks[0] to DataTexture, call mask.close() on EVERY mask every time
- Detector result: keep detections whose categories[0].categoryName is one of: 'potted plant', 'bottle', 'cup', 'wine glass', 'book', 'clock', 'teddy bear'
- Any vision error: log it, set vision off, keep the app running
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- src/haunt/vision.ts (new)
- src/main.ts (modified to use vision)

## Task 6: Voxel builder and all models

### Acceptance

- src/haunt/voxel.ts exports Box, buildVoxel, getBoxes
- buildVoxel: one InstancedMesh per material (MeshStandardMaterial roughness 0.85, metalness 0; emissive boxes get emissiveIntensity 1.6; boxes with opacity < 1 get transparent: true), every box colour jittered by plus or minus 6 percent lightness with a fixed seed
- The origin of each model is its bottom centre, units are metres
- src/haunt/models.ts exports functions for all 12 models (gloomling, cubeGhost, lanternMoth, cryptGuardian, crown, jackOLantern, potion, cauldron, spellbook, crackedClock, creepyPlush, thornBush)
- Creatures: 40 to 90 boxes each, original designs
- Props: 10 to 40 boxes each, original designs
- Lights in the 3D scene: HemisphereLight(0x8a7bb0, 0x2a1d1a, 0.9), DirectionalLight(0xffd6a0, 0.6) from the upper left, and a PointLight(0xffa040, 1.5, 3) inside each creature's flame
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- src/haunt/voxel.ts (new)
- src/haunt/models.ts (new)

## Task 7: FX canvas skeleton, crown, props, lanterns, portals, debris

### Acceptance

- src/haunt/fx-canvas.ts exports createFxCanvas
- A 2D canvas at CSS pixel size of the screen, cleared every frame, uploaded as a CanvasTexture (SRGBColorSpace) and drawn in pass 1 as a full screen transparent quad AFTER the camera quad and BEFORE the 3D scene
- Skeleton: drawn on the fx canvas from pose landmarks mapped with videoToScreen, bones as lines, skull, ribs, spine
- Crown: 3D voxel prop anchored above the head
- Props: voxel props for detections (thornBush, potion, cauldron, spellbook, crackedClock, creepyPlush), smooth position and size with lerp factor 0.25 per frame, fade in over 250 ms, keep for 600 ms after the detection disappears, then fade out over 250 ms, at most 4 props
- Lanterns: every 250 ms draw the video into a 64 px wide offscreen canvas, compute luma, run findBrightBlob; if a blob exists, place the jackOLantern voxel prop on it, play lantern_ignite.mp3 the first time and then at most every 20 s
- Portals: on the fx canvas draw a blocky hole, spawn 14 voxel debris cubes at the tap point, sound block_break_wood.mp3 or block_break_stone.mp3, plus portal_hum.mp3 looping quietly (gain 0.25) while any portal is open, at most 3 portals
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- src/haunt/fx-canvas.ts (new)
- src/main.ts (modified to use fx-canvas)

## Task 8: Creatures, director update, burst, tap routing, sound wiring

### Acceptance

- src/haunt/creatures.ts exports startCreatures (new implementation with voxel creatures)
- The 4 creatures are driven by the existing scare director (grace 4 s after entering, gaps 8 to 15 s, mix STALK 35 percent, PEEK 30 percent, RUSH 35 percent, at least one RUSH in every 3 events)
- Update the director constants and its tests
- Positions: STALK at z -6 m, PEEK slides in from x +-2.6 to +-1.4 at z -2.2 m, RUSH from z -10 m to a lunge at 0.6 m following d(t) = 10 * (1 - t / T)^2 with T 1.6 to 2.2 s (2.4 to 2.8 s for cryptGuardian)
- Moth flies (y = 1.3 + 0.15 sin) and flaps its wings at 6 Hz; gloomling's fragments orbit at 1 turn per 3 s; everything faces the camera (yaw only)
- Lunge: scale 1 to 1.3 over 120 ms, jumpscare.mp3, uScare to 1 decaying over 600 ms, navigator.vibrate([60, 30, 120]) when available, then the creature bursts into cubes
- Burst (on lunge end and on tap): hide the model and spawn one physics cube per box flying outward 2 to 5 m/s with spin, gravity 9.8, fading over 0.9 s; cube_burst.mp3
- Tap routing: raycast the visible creatures first (hit a creature: burst it, and the director waits a fresh gap); otherwise open a portal at the tap point
- Creature update must NOT depend on audio: guard every audio call
- Sounds: ambience.mp3 (loop, gain 0.5), portal_hum.mp3 (loop), block_break_stone.mp3, block_break_wood.mp3, cube_burst.mp3, footsteps_blocks.mp3 (STALK, once per event), run_blocks.mp3 (RUSH, once at start, playbackRate ramps 1.0 to 1.5), ghost_moan.mp3 (cubeGhost appears), gloomling_giggle.mp3 (gloomling appears and every PEEK), moth_flutter.mp3 (moth appears), guardian_grind.mp3 (guardian appears), jumpscare.mp3 (lunge), lantern_ignite.mp3, shutter.mp3
- Keep the stereo panner, distance gain and the compressor
- Every one shot plays exactly once per event (Set of played cue keys)
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- src/haunt/creatures.ts (rewritten)
- src/haunt/scare-director.ts (modified constants)
- tests/haunt/scare-director.test.ts (modified)
- src/haunt/audio.ts (modified)
- src/main.ts (modified)

## Task 9: HUD restyle, capture fix, hint, credits sheet, debug overlay

### Acceptance

- src/ui/haunt-ui.ts and haunt-ui.css are restyled: block game style, nothing overlapping at 320, 375, 390, 768 and 1440 px wide, respecting env(safe-area-inset-*)
- Font 'Hauntify Pixel' everywhere
- Block buttons: square 52 x 52 px (capture 68 x 68 px), background #3b2f4a, border 2 px #120a1a, bevel with box-shadow inset 3px 3px 0 #5d4b74, inset -3px -3px 0 #231a2e; pressed: inset shadows swapped and translateY(2px), no rounded corners
- Icons are inline pixel SVGs (shape-rendering crispEdges) in #ffd9a0
- Top left: wordmark "HAUNTIFY" 18 px #ff7a1a with 2 px #2a0f3a outline
- Top right: mute button
- Bottom centre: capture button (pixel camera icon)
- Bottom right: flip camera button (hidden when only one camera)
- Bottom left: "CREDITS" 11 px text button
- 3 s after entering, a hint "TAP WALLS TO BREAK THEM. TAP CREATURES TO BURST THEM." 11 px centred near the bottom, fades out after 4 s
- Capture fix (iPhone produced a blank 25 KB PNG): set a flag; inside the render loop, right after rendering, call renderer.domElement.toBlob and then share (navigator.canShare({ files }) then navigator.share) or show the full screen overlay with "PRESS AND HOLD TO SAVE" and a close button
- Play shutter.mp3 and a 150 ms white flash
- Credits sheet (block style panel) with exactly: "Pixel world, skeletons, props and creatures: original, built in code for Hauntify." / "Vision: MediaPipe Pose Landmarker and Object Detector by Google (Apache 2.0)." / "3D: three.js (MIT)." / "Pixel font: Silkscreen by Jason Kottke (SIL Open Font License)." / "Sound effects: generated for Hauntify with ElevenLabs." / "Built with Kiro."
- Debug overlay when the URL has ?debug=1: fps, "vision: loading/on/off", pose ms, detector ms, last error, last 5 director events
- npm test, npm run typecheck and npm run build pass

### Files created or modified

- src/ui/haunt-ui.ts (modified)
- src/ui/haunt-ui.css (modified)
- src/main.ts (modified)

## Task 10: Final check

### Acceptance

- First loader frame under 500 ms
- Main JS bundle under 250 KB gzip (the tasks-vision JS is dynamically imported after the loader shows)
- 24 fps or better on an iPhone 12 with a person, two props and a creature
- No console errors
- npm test, npm run typecheck and npm run build pass

### Files created or modified

None (verification only)
