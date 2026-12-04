# Live Haunt: Tasks

Every task is marked done when `npm test`, `npm run typecheck` and `npm run build` pass without errors.

## Task 1: Remove the old app and boot a blank instant camera page with the veil and the tap line

- [x] 1. Remove the old app and boot a blank instant camera page with the veil and the tap line

### Acceptance

- The old modes, filters, scenes, core and UI are removed (see LH8).
- `@huggingface/transformers` is removed from package.json and package-lock.json (`npm uninstall @huggingface/transformers`).
- Old spec folders kept, but each old `requirements.md` has a banner line at the top: "Superseded by .kiro/specs/live-haunt (the owner's pivot on 4 Dec 2026)."
- `src/main.ts` is rewritten: on load it shows the veil (full screen, near-black background #0a080f, two CSS gradient layers animating as fog, text "Something is waking up." centred, 18 px, colour #e9e2d0 at 70 percent opacity, flickering), requests the camera (`getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } })`), on success shows the camera stream in a plain `<video>` element (no grade yet) and the tap prompt "Tap to let them in" (pulsing, centred), on error shows "The dark needs your camera. Allow it and reload." in the veil.
- `index.html` is trimmed: no home screen, no Build anywhere, no Photo world. The body has `#app` only. Inline style: `body { margin: 0; padding: 0; overflow: hidden; background: #0a080f; } #app { position: fixed; inset: 0; }`.
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

- `src/main.ts` (rewritten from scratch)
- `index.html` (trimmed)
- Delete (using `git rm` if in git): `src/modes/live-filter.ts`, `src/modes/photo-world.ts`, `src/modes/viewer.ts`, `src/filter/`, `src/scene/`, `src/world/`, `src/core/`, `src/ui/hud.ts`, `src/ui/hud.css`, and their tests.
- package.json and package-lock.json (remove `@huggingface/transformers`)
- Each old `.kiro/specs/*/requirements.md` (add banner line at the top)

## Task 2: Local horror grade (grade-math with properties, the shader, the three.js full screen quad, front camera mirror, crossfade uniform)

- [x] 2. Local horror grade (grade-math with properties, the shader, the three.js full screen quad, front camera mirror, crossfade uniform)

### Acceptance

- `src/haunt/grade-math.ts` exports `gradeColor(r: number, g: number, b: number, params: { intensity: number; isAI: boolean }): [number, number, number]`. Implementation mirrors the shader's colour operations exactly (desaturate to 35 percent, push shadows toward (0.05, 0.12, 0.10), highlights toward (0.92, 0.88, 0.76), crush blacks, contrast 1.25, clamp to 0 to 1). If `params.isAI` is true, return [r, g, b] unchanged.
- `tests/haunt/grade-math.test.ts` has properties LH2.1 and LH2.2 (see design).
- `src/haunt/grade-shader.ts` exports `gradeVertexShader` (passthrough, outputs vUv) and `gradeFragmentShader` (applies colour grade, vignette, grain, flicker, aberration, distortion, scare effects as specified in LH2). Uniforms: `uSource`, `uSourceAI`, `uTime`, `uIntensity`, `uScare`, `uIsAI`, `uMix`, `uMirror`.
- `src/haunt/grade.ts` exports `startGrade(stream: MediaStream, container: HTMLElement): { render: (time: number) => void; setRemoteStream: (stream: MediaStream) => void; setScare: (value: number) => void; cleanup: () => void; }`. Implementation creates a WebGLRenderer, orthographic camera, scene, VideoTexture from the stream, ShaderMaterial with the shader, full screen quad, adds to scene, sets up resize handler, provides render function (updates uTime, renders scene), `setRemoteStream` (crossfade over 600 ms by animating uMix, set uIsAI to 1), `setScare` (set uScare uniform), `cleanup` (dispose all).
- `src/main.ts` now calls `startGrade(stream, document.getElementById('app')!)` after camera permission, and calls the render function in a `requestAnimationFrame` loop.
- Front camera is detected from the stream's video track settings (`facingMode === 'user'`) and `uMirror` is set to 1.
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

- `src/haunt/grade-math.ts` (new)
- `src/haunt/grade-shader.ts` (new)
- `src/haunt/grade.ts` (new)
- `tests/haunt/grade-math.test.ts` (new)
- `src/main.ts` (modified to use startGrade)

## Task 3: Haunt UI (section 7) with capture, share or overlay, mute, flip, credits sheet, safe areas

- [x] 3. Haunt UI (section 7) with capture, share or overlay, mute, flip, credits sheet, safe areas

### Acceptance

- `src/ui/haunt-ui.css` has all styles (fonts, colours, layout, responsive, pulsing, flickering) as specified in LH7 and the design.
- `src/ui/haunt-ui.ts` exports `createUI(container: HTMLElement, onCapture: () => void, onFlip: () => void, onHauntingChipTap: () => void, onMuteToggle: () => void, onCredits: () => void): { setStatus: (status: string, dot: boolean) => void; setHauntingName: (name: string) => void; showReconnectPrompt: (onTap: () => void) => void; hideReconnectPrompt: () => void; cleanup: () => void; }`. Implementation creates DOM elements (wordmark, status pill, mute button, capture button, haunting chip, flip button, credits link), applies styles, wires up event listeners, provides methods to update status, haunting name, show/hide reconnect prompt.
- Capture: on tap, capture the WebGL canvas to a PNG blob. If `navigator.canShare({ files })` is available, open the share sheet with `hauntblock.png`. Otherwise show the image in a full screen overlay with "Press and hold to save" and a close button. Never trigger a direct download link on iOS. Play a white flash (fade over 200 ms) and `shutter.mp3`.
- Mute button: inline SVG speaker, 44 px hit area, toggles master gain (0 to 0.9 or back, ramp over 150 ms), saves state to `localStorage` key `hauntblock.muted`.
- Flip button: inline SVG, hidden if only one camera exists (check `navigator.mediaDevices.enumerateDevices()`).
- Credits sheet: full screen overlay with the credits text (same as README), close with an x button or a tap outside the content area.
- Safe areas: all controls respect `env(safe-area-inset-*)`. Test at 320 px, 375 px, 390 px, 768 px, 1440 px widths, portrait and landscape. No overlap.
- `src/main.ts` calls `createUI` and wires up the callbacks.
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

- `src/ui/haunt-ui.css` (new)
- `src/ui/haunt-ui.ts` (new)
- `src/main.ts` (modified to use createUI)

## Task 4: Audio engine (section 6)

- [x] 4. Audio engine (section 6)

### Acceptance

- `src/haunt/audio.ts` exports `initAudio(): { playFootstepsWalk: (x: number, distance: number) => void; playFootstepsRun: (x: number, distance: number, speed: number) => void; playScream: (x: number) => void; playStinger: () => void; playWhisper: (x: number) => void; playCrawl: (x: number, distance: number) => void; playBanish: () => void; playShutter: () => void; setHeartbeatGain: (value: number) => void; toggleMute: () => void; cleanup: () => void; }`.
- Implementation creates an `AudioContext`, loads `ambience.mp3` and `heartbeat.mp3` first (fetch, arrayBuffer, decodeAudioData), then loads the rest of the sounds (footsteps-walk.mp3, footsteps-run.mp3, scream-1.mp3, scream-2.mp3, stinger.mp3, whisper.mp3, crawl.mp3, banish.mp3, shutter.mp3).
- Starts ambience and heartbeat loops (createBufferSource, loop = true, connect to master gain, start). Heartbeat has a separate gain node.
- Master gain node (gain = 0.9), connects to a DynamicsCompressorNode, connects to destination.
- Positional sounds: StereoPannerNode (pan = clamp(x / 3, -1, 1)), GainNode (gain = clamp(1.6 / max(distance, 0.6), 0, 1)).
- `playFootstepsRun`: same as walk, but with playbackRate = 1 + (speed - 1) * 0.6.
- `playScream`: random choice between scream-1.mp3 and scream-2.mp3, positional.
- `playStinger`: not positional, full volume.
- `toggleMute`: ramp master gain to 0 or back over 150 ms, save state to localStorage key `hauntblock.muted`.
- Skip missing files silently (check if the buffer is null before playing).
- Load mute state from localStorage on init.
- `src/main.ts` calls `initAudio()` on the first tap and stores the returned object.
- Assets `public/haunt/sfx/` are present (copied by the owner before this task; if missing, skip them in the code).
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

- `src/haunt/audio.ts` (new)
- `src/main.ts` (modified to call initAudio on first tap)
- `public/haunt/sfx/` (assumed to exist; code handles missing files)

## Task 5: Scare director pure logic with properties (section 5 scheduling and rush maths)

- [x] 5. Scare director pure logic with properties (section 5 scheduling and rush maths)

### Acceptance

- `src/haunt/scare-director.ts` exports types `CreatureId`, `EventType`, `ScareEvent`, `DirectorState`, and functions `initialState(nowMs: number): DirectorState`, `update(state: DirectorState, nowMs: number, random: () => number): DirectorState`, `rushDistance(t: number, T: number): number`.
- `initialState(nowMs)` returns a DirectorState with an empty events array, lastCreature null, nextEventTime = nowMs + 5000, graceEndTime = nowMs + 5000.
- `update(state, nowMs, random)` is a pure function that returns a new state. If nowMs >= state.nextEventTime and no event is active, generate a new event (choose type, choose creature, set x, duration, rushDuration if RUSH, add to events array, update lastCreature, set nextEventTime = nowMs + gap (7 to 16 s random)). Remove events that have ended.
- `rushDistance(t, T)` returns `10 * (1 - t / T)^2`.
- `tests/haunt/scare-director.test.ts` has properties LH5.1, LH5.2, LH5.3, LH5.4, LH5.5 (see design).
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

- `src/haunt/scare-director.ts` (new)
- `tests/haunt/scare-director.test.ts` (new)

## Task 6: Creatures rendering, STALK, RUSH, PEEK, lunge, banish, wired to the director and audio

- [x] 6. Creatures rendering, STALK, RUSH, PEEK, lunge, banish, wired to the director and audio

### Acceptance

- `src/haunt/creatures.ts` exports `startCreatures(gradeScene: THREE.Scene, camera: THREE.Camera, onScare: (value: number) => void): { update: (nowMs: number) => void; handleTap: (x: number, y: number) => void; cleanup: () => void; }`.
- Implementation loads creature images (wraith.webp, crawler.webp, skeleton-king.webp, scarecrow.webp, stitched.webp) from `public/haunt/creatures/`. Skips missing ones silently.
- Creates a PlaneGeometry for each creature, sized from image aspect ratio, MeshBasicMaterial with the texture (transparent: true, depthWrite: false, color: 0xbfbfbf), Mesh, adds to gradeScene, initially hidden.
- Creates a contact shadow sprite for each creature (a radial gradient).
- Adds exponential fog to the scene.
- Initializes the scare director: `let state = initialState(performance.now())`.
- `update(nowMs)`: calls `state = update(state, nowMs, Math.random)`. For each active event in state.events, positions the creature (x from event.x, z from event type: 9 m for STALK, rushDistance for RUSH, 2 m for PEEK), applies animations (sway for STALK, bobbing for RUSH, lean for PEEK), at lunge (RUSH at 0.6 m) scales 1.35x over 120 ms, calls onScare(1) then decays to 0 over 700 ms, vibrates if available, plays scream and stinger.
- `handleTap(x, y)`: raycasts against visible creature planes. If hit, banish (fade out over 500 ms, play banish.mp3, remove event from director).
- Reduced motion: check `window.matchMedia('(prefers-reduced-motion: reduce)').matches` and skip screen shake, lunge zoom, flashes. Creatures still appear.
- `src/main.ts` calls `startCreatures` after the first tap and calls `update(performance.now())` in the render loop. Wires up `handleTap` to canvas click/touch events.
- Assets `public/haunt/creatures/` are present (copied by the owner before this task; if missing, skip them in the code).
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

- `src/haunt/creatures.ts` (new)
- `src/main.ts` (modified to call startCreatures and update)
- `public/haunt/creatures/` (assumed to exist; code handles missing files)

## Task 7: Decart live transform (section 3), prompts (section 4), status pill, credit guard, workflow env, haunting chip

- [x] 7. Decart live transform (section 3), prompts (section 4), status pill, credit guard, workflow env, haunting chip

### Acceptance

- `src/haunt/prompts.ts` exports `PROMPTS: Prompt[]` (five prompts as specified in LH4) and `nextPrompt(index: number): number` (cycles).
- `tests/haunt/prompts.test.ts` has properties LH4.1, LH4.2, LH4.3 (see design).
- `src/haunt/decart.ts` exports `startDecart(cameraStream: MediaStream, onRemoteStream: (stream: MediaStream) => void, onStatusChange: (status: string) => void, onError: (message: string) => void): { setPrompt: (text: string) => void; flipCamera: (facingMode: 'environment' | 'user') => Promise<void>; disconnect: () => void; }`.
- Implementation: dynamic import `@decartai/sdk`, read key from `import.meta.env.VITE_DECART_KEY`. If empty, return a no-op object (all functions do nothing).
- Create client, get model, connect with the first prompt, listen to events, start timer (120 s), listen to visibilityState, provide `setPrompt`, `flipCamera`, `disconnect`.
- Never log, show or put the API key in an error message.
- `src/main.ts` calls `startDecart` after the first tap (dynamic import, await), wires up callbacks (`onRemoteStream` calls `grade.setRemoteStream`, `onStatusChange` updates the status pill, `onError` falls back to LOCAL).
- Haunting chip: tap cycles through prompts (`nextPrompt`), calls `decart.setPrompt(PROMPTS[newIndex].text)`, updates the chip text. Auto advance every 25 seconds while POSSESSED.
- Status pill: shows "LOCAL", "SUMMONING", "POSSESSED" (with a slow red pulse dot), "LOCAL" on error or disconnect.
- Reconnect prompt: shown after 120 s or on visibility change, tap to reconnect.
- `package.json` has `@decartai/sdk` version `0.2.14` exactly. `@huggingface/transformers` removed.
- `.github/workflows/deploy.yml` has `env: VITE_DECART_KEY: ${{ secrets.DECART_API_KEY }}` on the `npm run build` step.
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

- `src/haunt/prompts.ts` (new)
- `src/haunt/decart.ts` (new)
- `tests/haunt/prompts.test.ts` (new)
- `src/main.ts` (modified to use decart)
- `package.json` (add @decartai/sdk 0.2.14)
- `package-lock.json` (updated by npm install)
- `.github/workflows/deploy.yml` (add env to build step)

## Task 8: README and credits, steering update, old spec banners

- [ ] 8. README and credits, steering update, old spec banners

### Acceptance

- README has a "Credits" section (same text as the in-app credits sheet, see LH9).
- README has "How it works" section: explains the local grade, the AI transform via Decart, the creatures and sound.
- README has "Run locally" section: `npm install`, put `VITE_DECART_KEY=your_key` in `.env.local`, `npm run dev`. Without a key the app runs the local horror grade only.
- `.kiro/steering/product.md` is updated: remove the three-part product description (Live filter, Photo world, Build anywhere). Replace with a single paragraph: "Hauntblock turns the phone or laptop camera into a live, photoreal horror film. Real people and objects are rewritten in real time into their haunted versions, and original photoreal creatures stalk the room, run at the camera and jumpscare, with sound for everything. No accounts, no servers, no analytics. Camera images are never saved. Comfort: no flashing more than three times per second. Respect reduced motion."
- `.kiro/steering/art-direction.md` is removed (no longer applies to the new product).
- `.kiro/steering/original-look.md` is removed (no longer applies).
- `.kiro/steering/structure.md` is updated: replace the src/ section with the new structure (src/haunt/, src/ui/, src/main.ts, no src/core, no src/scene, no src/filter, no src/modes). Replace the tests/ section with tests/haunt/.
- `.kiro/steering/tech.md` is updated: replace "Allowed runtime dependencies: three and @huggingface/transformers only." with "Allowed runtime dependencies: three and @decartai/sdk only." Remove the WebXR line. Remove the "one InstancedMesh per block type in Build anywhere" line. Remove the "At most 3,000 blocks" line.
- Every old spec folder's `requirements.md` has the banner line at the top: "Superseded by .kiro/specs/live-haunt (the owner's pivot on 4 Dec 2026)."
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

- README.md (modified)
- `.kiro/steering/product.md` (modified)
- `.kiro/steering/structure.md` (modified)
- `.kiro/steering/tech.md` (modified)
- `.kiro/steering/art-direction.md` (deleted)
- `.kiro/steering/original-look.md` (deleted)
- Each old `.kiro/specs/*/requirements.md` (add banner line)

## Task 9: Final check (all bars in section 10 that can be checked from the command line, plus a list of what needs a real phone)

- [ ] 9. Final check (all bars in section 10 that can be checked from the command line, plus a list of what needs a real phone)

### Acceptance

- `npm test` passes (all property tests for grade-math, prompts, scare-director).
- `npm run typecheck` passes (no TypeScript errors).
- `npm run build` passes (Vite builds the bundle).
- Main bundle (dist/assets/*.js, gzip) is under 200 KB before the dynamic import of @decartai/sdk.
- No network fetch larger than 300 KB before the first frame (checked by inspecting the build output and the dynamic import boundary).
- No console errors when:
  - The camera is granted and no key is present (runs LOCAL grade).
  - The camera is granted and a key is present (connects to Decart).
  - The camera is denied (shows error message).
- List what needs a real phone to test:
  - Time to first graded frame under 1 s.
  - 30 fps or better with three creatures on screen.
  - Vibration on jumpscare.
  - Share sheet on iOS.
  - Front camera mirror.
  - Safe areas on iPhone and Android notches.
  - Reduced motion preferences.
  - Sound on iOS (needs tap to unlock).
- `npm test`, `npm run typecheck` and `npm run build` pass.

### Files created or modified

None (this is a verification task).
