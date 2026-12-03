# Tasks

- [ ] 1. Photo input panel and home button
  - Update: src/ui/hud.ts (add onPhotoWorld, onPhotoWorldCancel, onPhotoChosen, onUseLastCapture to HudHandlers; add photo input panel with "Take a photo", "Choose a photo", "Use last capture" and close icon; wire the inputs and buttons), src/ui/hud.css (photo input panel styles), src/main.ts (add onPhotoWorld, onPhotoWorldCancel, onPhotoChosen, onUseLastCapture handlers; decode photo with createImageBitmap, limit long side to 1024 px, call startPhotoWorld)
  - Properties: none
  - Requirements: 1
  - Done when npm test, npm run typecheck and npm run build pass. The home screen's "Photo world" button opens the photo input panel with three buttons and a close icon. "Use last capture" is disabled when getLastCapture() returns null. Closing without a photo returns to the home screen. Choosing a photo decodes it, limits the long side to 1024 px, and calls startPhotoWorld (which does not exist yet, so this will error; that is expected).

- [ ] 2. Pure world maths and properties
  - Create: src/world/grid-math.ts (gridDims, depthToDistance, unproject, cellFootprint), src/world/palette-grade.ts (RGB, PALETTE, nearestPaletteIndex, gradeColor), src/world/terrain-builder.ts (TerrainBlock, buildTerrain, revealOrder), tests/world/grid-math.test.ts, tests/world/palette-grade.test.ts, tests/world/terrain-builder.test.ts
  - Properties: PW1, PW2, PW3, PW4, PW5, PW6, PW7
  - Requirements: 3
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number (for example "PW1: ...") that uses numRuns 200. Add at least one unit test per function checking a known input/output pair.

- [ ] 3. Still depth in the worker with wasm fallback
  - Update: src/filter/depth-worker.ts (extend with { kind: 'still', bitmap } request; device choice: 'webgpu' + 'fp16' when navigator.gpu exists, otherwise 'wasm' + 'q8'; on still request, draw bitmap to OffscreenCanvas, call RawImage.fromCanvas, close bitmap, run pipeline, post { kind: 'stillDepth', width, height, data } transferring data.buffer)
  - Properties: none
  - Requirements: 2
  - Done when npm test, npm run typecheck and npm run build pass. The worker handles still-image requests. If the pipeline does not exist yet, it loads with the correct device and dtype. It posts { kind: 'loading' } while loading, { kind: 'ready' } when ready, { kind: 'stillDepth', width, height, data } on success, and { kind: 'error', message } on failure.

- [ ] 4. Terrain mesh, reveal wave, Hollow backdrop, atmosphere and photo-world mode with drag look
  - Create: src/scene/terrain-mesh.ts (TerrainMesh with hide, show, isHidden, raycast), src/scene/neutral-texture.ts (createNeutralTexture), src/scene/hollow.ts (createHollow), src/scene/atmosphere.ts (addAtmosphere), src/modes/photo-world.ts (PhotoWorldHooks, startPhotoWorld; request still depth from worker, buildTerrain, create scene with terrain mesh, Hollow sphere and specks, atmosphere, dust specks, player BlockWorld and BlocksMesh, UnpickEffect; render loop with reveal wave; drag for look with yaw and pitch; stop function)
  - Properties: none
  - Requirements: 2, 3, 4, 5, 6, 7
  - Done when npm test, npm run typecheck and npm run build pass. The photo input panel works. Choosing a photo shows "Downloading the depth model" (first time only on a device with WebGPU, or always on wasm), then "Reading depth", then "Building the world", then clears the notice. The terrain appears as fitted stitched blocks that look like the photo from the starting view, with palette-graded colours. The reveal wave grows blocks from scale 0 to 1 in distance order over about 3 seconds with a thread-gold flash, unless reduced motion is on. The Hollow glows behind everything. Violet fog, lights and drifting dust specks are visible. Drag rotates the camera (yaw and pitch, pitch clamped to plus or minus 80 degrees). Home returns to the home screen. On an error, "Could not build the world from this photo." shows and the player returns to the home screen after 2 seconds.

- [ ] 5. Joystick, run, keyboard, tilt to look and collision
  - Update: src/ui/hud.ts (add 'photoWorld' mode; show joystick, "Run" button, "Tilt to look" toggle, Thread Shelf, Build/Unpick toggle, Undo, Clear, Home, "Save picture" and notice line; add onTiltToggle to HudHandlers; build joystick with outer ring and inner stick, wire pointer events), src/ui/hud.css (joystick, "Run" button and "Tilt to look" toggle styles), src/modes/photo-world.ts (wire joystick output to movement; add keyboard input W, A, S, D, Shift; add tilt to look with DeviceOrientationEvent.requestPermission on iOS; combine tilt and drag; add collision with terrain using buildSpatialHash and distanceToBox; clamp player position to bounds; update lantern position each frame), src/world/device-orientation.ts (deviceOrientationToQuaternion), src/world/collision.ts (SpatialHash, buildSpatialHash, distanceToBox), tests/world/device-orientation.test.ts, tests/world/collision.test.ts
  - Properties: PW8, PW9, PW10
  - Requirements: 7, 8, 9
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number that uses numRuns 200. The joystick appears in the bottom left; dragging it moves the player forward, back and sideways relative to where they look. The "Run" button doubles the speed while held. W, A, S, D and Shift work on a laptop. "Tilt to look" (on iOS, permission is requested first; on other devices, it activates at once) uses the device's orientation; drag still works and adds a yaw offset. The player cannot move closer than 0.3 m to any terrain block or leave the bounds. The lantern light follows the player and flickers gently (no flicker with reduced motion). Walk speed is 1.4 m/s, run speed is 3.2 m/s.

- [ ] 6. Building, unpicking and knocking out in the world with shared undo
  - Update: src/modes/photo-world.ts (listen to pointerdown and pointerup; on a short tap under 300 ms and under 6 px, raycast player blocks with the existing raycastBlocks and terrain with TerrainMesh.raycast; choose the closer hit; with Build, place a player block on the hit surface using cellOnSurface or cellOnFace; with Unpick on a player block, remove it with the thread animation; with Unpick on a terrain block, hide it with TerrainMesh.hide and start the unpick effect, show "You opened the Hollow." the first time; keep a local undo history of { playerChanges, terrainCellIndex, terrainWasHidden }; Undo reverses the last step; Clear removes all player blocks and records one undo step), src/ui/hud.ts (wire Undo, Clear and "Save picture" in 'photoWorld' mode; onSavePicture calls renderer.domElement.toBlob and downloads hauntblock-world.png)
  - Properties: none
  - Requirements: 10, 11, 12
  - Done when npm test, npm run typecheck and npm run build pass. Tapping a block or the terrain with Build places a player block. Tapping a player block with Unpick removes it with the thread animation. Tapping a terrain block with Unpick hides it with the thread animation and shows the Hollow through the hole; "You opened the Hollow." shows the first time. Undo restores the last player block change or the last knocked-out terrain block. Clear removes all player blocks. "Save picture" downloads hauntblock-world.png. The Thread Shelf and Build/Unpick toggle work.

- [ ] 7. Ghosts
  - Update: src/modes/photo-world.ts (create four candle ghosts: each a translucent lilac body, two amber eyes of different sizes, a wax candle on the head, and a flame sprite; each has a state { mode: 'wander' | 'flee', target, bobOffset }; each frame, update ghost AI: call chooseWanderTarget or fleeDirection, move toward target, bob gently; check if the player is within 1.2 m and switch to flee mode; check if a ghost is tapped and spin it, show "Boo! (it is shy)"), src/world/ghost-ai.ts (chooseWanderTarget, fleeDirection, isInFreeSpace), tests/world/ghost-ai.test.ts
  - Properties: PW11, PW12
  - Requirements: 13
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number that uses numRuns 200. Four ghosts appear in random positions in the free space. They wander between random points, bob gently (no bobbing with reduced motion), flee when the player is within 1.2 m, return to wandering when the player is farther than 2 m. Tapping a ghost makes it spin once and shows "Boo! (it is shy)".

- [ ] 8. HUD polish and Save picture
  - Update: src/ui/hud.css (adjust joystick, "Run", "Tilt to look", "Save picture" positions and spacing; ensure all buttons are at least 48 by 48 px; add safe-area-inset padding), src/modes/photo-world.ts (ensure "Save picture" renders the current frame and downloads hauntblock-world.png; ensure the notice line announces to screen readers)
  - Properties: none
  - Requirements: 12, 14
  - Done when npm test, npm run typecheck and npm run build pass. All buttons are at least 48 by 48 CSS pixels with visible text labels. The notice line has role="status" and aria-live="polite". "Save picture" downloads a screenshot. The HUD follows the same style rules as Build anywhere and the live filter.

- [ ] 9. Final check
  - Run: npm test, npm run typecheck, npm run build; fix failures; report the bundle size
  - Properties: none
  - Requirements: none
  - Done when all three checks pass and the bundle size is recorded. Then stop and list these checks for the user to do by hand:
    - Desktop Chrome (npm run dev, open http://localhost:5173): the home screen shows four buttons ("Live filter", "Build anywhere", "Photo world", and the removed "coming soon"); "Photo world" opens the photo input panel; "Choose a photo" lets you pick an image; the photo transforms into a 3D block world with the reveal wave (unless reduced motion is on); drag rotates the view; W, A, S, D and Shift move the player; Build and Unpick work on terrain and player blocks; Undo restores changes; ghosts wander and flee; "Save picture" downloads hauntblock-world.png; Home returns to the home screen.
    - iPhone (npm run dev -- --host, open the Network URL in Safari): the home screen shows; "Photo world" opens the panel; "Take a photo" uses the camera; "Use last capture" works after capturing in the live filter; the world appears with the reveal wave; drag rotates; the joystick moves the player; "Run" doubles the speed; "Tilt to look" (permission is requested) uses the device orientation; Build and Unpick work; ghosts appear; "Save picture" downloads; Home returns.
    - Galaxy A32 (connect by USB, run adb reverse tcp:5173 tcp:5173, open http://localhost:5173 in Chrome): the home screen shows; "Photo world" opens; "Choose a photo" or "Take a photo" works; "Downloading the depth model" shows (first time only if WebGPU exists, otherwise always with wasm); "Reading depth" shows; "Building the world" shows; the terrain appears with graded colours and the Hollow behind it; drag, joystick, run, Build, Unpick, Undo, ghosts and "Save picture" work; the frame rate is at least 30 fps.
