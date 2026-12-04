# Hauntify: Requirements

Hauntify turns the phone camera into a live, pixelated Halloween block world. The whole camera view is redrawn as tiny 5 point pixels with thin dark grid lines, people become walking skeleton kings with rusted crowns, lights become flickering jack o lanterns, everyday objects become spooky block versions, original block built creatures stalk, peek and rush the camera, and walls can be smashed open to reveal glowing portals. Spooky fun, never gory. Free, no accounts, no servers, nothing stored. Respect reduced motion.

## Product name

Hauntify. The repository and URL stay as hauntblock.

## Runtime dependencies

three 0.187.0 and @mediapipe/tasks-vision 1.3.0 only. No paid APIs, no API keys.

## Keep and remove

Keep: src/haunt/scare-director.ts (+ its tests), src/haunt/audio.ts (rewired to the new sound list), src/haunt/grade.ts two pass renderer (pass 1 into a render target, pass 2 full screen to the screen), src/ui/haunt-ui.ts and haunt-ui.css (restyled), src/main.ts (rewired).

Remove (git rm, with their tests): src/haunt/decart.ts, src/haunt/prompts.ts, src/haunt/sigil.ts, src/haunt/creatures.ts (rewritten from scratch as src/haunt/creatures.ts with the new voxel creatures), public/haunt/creatures/ (all old webp), every old file in public/haunt/sfx/.

npm uninstall @decartai/sdk.

Remove the __HAUNT_SIGIL__ define and loadEnv from vite.config.ts and the VITE_DECART_KEY env line from the workflow.

Install: npm install @mediapipe/tasks-vision@1.3.0 --save-exact

Rename the product to Hauntify everywhere in the app (title tag, meta description, wordmark, credits). Keep the repository and URL as they are.

## Launch and loading screen

On page load request the camera at once: getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }). In parallel start loading the vision models (MediaPipe pose and detector) and show the loader.

Loader: full screen, background #0b0710, the pixel font Silkscreen (public/haunt/font/silkscreen.woff2, @font-face family 'Hauntify Pixel', fallback monospace).

Centre text, 22 px, colour #ffb347 with a 2 px #2a0f3a text outline (paint-order stroke), sequence: "Loading Hauntify!" for 1.8 s, then "The walls are listening..." for 1.8 s, then "They know you're here." for 1.8 s, then keep alternating those last two every 1.8 s until loading is done. Each swap: the old text breaks into pixels (letters fade out in random order over 200 ms) and the new text types in letter by letter over 300 ms.

Pumpkin progress bar under the text: 260 x 24 px, 2 px #2a0f3a border, inside a row of 5 px wide segments filling left to right in #ff7a1a with #ffd166 top highlight, and a 24 x 24 px pixel jack o lantern head riding the leading edge. A percentage under it in 12 px.

Progress = 0.25 when the MediaPipe wasm fileset resolves, plus 0.75 x (bytes received / total bytes) for the two model files, fetched with fetch() and a ReadableStream reader so bytes are counted (use the Content-Length header; if it is missing use the known sizes 5777746 and 4602795).

Popping spooky elements: every 450 to 700 ms a random pixel sprite from sprites.ts pops up at a random position (never inside the centre 70 percent wide x 30 percent tall band that holds the text and bar, never off screen, at most 4 at once). Pop in: scale 0 to 1.15 to 1 over 180 ms in steps(4). Stay 0.8 to 1.4 s. Erase: the sprite's pixels disappear in random order over 300 ms (draw each sprite on its own small canvas and clear random cells). Sprites (pixel art drawn from string arrays with a palette map, 1 cell = 5 px): bat 16x8 (wings flap between 2 frames every 150 ms), ghost 12x14, pumpkin 12x12, skull 12x12, spider 10x12 hanging from a thread, glowing eyes pair 10x4 that blink once. Write all six arrays in sprites.ts.

When loading finishes (or after 12 s, whichever first; on timeout the app runs without the vision effects and the debug status says "vision: off"), the bar shows 100 percent and the text becomes "Tap to enter" pulsing (opacity 0.6 to 1, 900 ms). The first tap anywhere unlocks Web Audio, then the loader erases itself as pixels (random cells cleared over 500 ms) revealing the live pixel world, and the haunting starts.

Camera denied or missing: the text becomes "Hauntify needs your camera. Allow it and reload." and the bar is hidden.

## The pixel world

Colour pipeline: video textures use THREE.SRGBColorSpace, the render target stays linear (default), voxel models use MeshStandardMaterial normally, the fx canvas texture uses SRGBColorSpace. Pass 2 converts linear to display first: c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)).

Pass 2 fragment shader logic (use gl_FragCoord in drawing buffer pixels; uniforms uCell, uLine, uResolution, uTime, uScare, uMask, uMaskOn, uSource):

float cell = uCell;                        // 5.0 * devicePixelRatio, clamped to at least 4.0
vec2 cellId = floor(gl_FragCoord.xy / cell);
vec2 base = cellId * cell;
// average 4 samples inside the cell for stability
vec3 c = vec3(0.0);
c += texture2D(uSource, (base + vec2(0.25, 0.25) * cell) / uResolution).rgb;
c += texture2D(uSource, (base + vec2(0.75, 0.25) * cell) / uResolution).rgb;
c += texture2D(uSource, (base + vec2(0.25, 0.75) * cell) / uResolution).rgb;
c += texture2D(uSource, (base + vec2(0.75, 0.75) * cell) / uResolution).rgb;
c = toDisplay(c * 0.25);
vec2 uvCell = (base + 0.5 * cell) / uResolution;
then gradeHalloween(c) (below), then the lantern glow (below), then the bone mask (below), then the scare flash, then posterize: c = floor(c * 32.0 + 0.5) / 32.0, then the grid: vec2 local = mod(gl_FragCoord.xy, cell); if (local.x < uLine || local.y < uLine) c *= 0.55; where uLine = max(1.0, floor(devicePixelRatio * 0.5)).

gradeHalloween (mirror it exactly in grade-math.ts gradeHalloween(r,g,b) for tests):

float l = dot(c, vec3(0.299, 0.587, 0.114));
c = mix(vec3(l), c, 0.9);                                    // saturation 0.9
c = mix(c, vec3(0.16, 0.10, 0.24), smoothstep(0.45, 0.0, l) * 0.45);   // violet shadows
c = mix(c, c * vec3(1.06, 0.92, 0.74), smoothstep(0.55, 1.0, l) * 0.35); // warm candle highlights
c *= 0.97;

Lantern glow: for the cell luma l0 > 0.82: float fl = 0.85 + 0.15 * sin(uTime * 9.0 + hash(cellId) * 6.28); c = mix(c, vec3(1.0, 0.55, 0.12) * fl * 1.1, 0.65). Halo: average max(0.0, luma - 0.8) of the 8 cells at distance 2 cells (sample each at its cell centre) into g; c += vec3(1.0, 0.45, 0.1) * g * 0.9.

Bone mask (only when uMaskOn is 1): float m = texture2D(uMask, maskUv(uvCell)).r; vec3 bone = vec3(0.86, 0.84, 0.76) * (0.55 + 0.6 * l); c = mix(c, bone, 0.75 * m); maskUv applies the same cover fit and mirror as the camera.

Scare flash (spooky fun, not blood): c = mix(c, vec3(0.75, 0.35, 1.0), uScare * 0.45); plus a 6 px screen shake via cell offset when uScare > 0 and reduced motion is off.

NO vignette, no darkening oval, no film grain.

Tests in grade-math: outputs stay in 0..1 (property), mid grey 0.5 stays between 0.42 and 0.52 after gradeHalloween.

## Pure maths

src/haunt/space.ts, fully unit and property tested:

videoToScreen(nx, ny, videoW, videoH, screenW, screenH, mirror): cover fit of the video into the screen, returns screen pixels. If videoW/videoH > screenW/screenH: s = screenH / videoH, offX = (screenW - videoW * s) / 2, x = (mirror ? 1 - nx : nx) * videoW * s + offX, y = ny * screenH; else s = screenW / videoW, offY = (screenH - videoH * s) / 2, x = (mirror ? 1 - nx : nx) * screenW, y = ny * videoH * s + offY. Property: the video centre always maps to the screen centre.

screenToWorld(px, py, depth, screenW, screenH, fovDeg): the point at that screen pixel at distance depth in front of a camera at the origin looking down -Z. worldHeightForPixels(pixels, depth, screenH, fovDeg) = pixels / screenH * 2 * depth * tan(fov/2). Property: projecting the result back gives the same pixel (within 0.5 px).

findBrightBlob(gray: Uint8Array, w, h, threshold = 235, minArea = 3, maxAreaFrac = 0.15): largest 4 connected region of pixels >= threshold; returns { cx, cy, w, h } normalised 0..1 or null if none passes the area limits. Iterative flood fill (no recursion). Tests: empty image gives null, a single 3x3 bright square is found with the right centre, a region bigger than maxAreaFrac gives null.

materialForColor(r, g, b): 'wood' when the colour is brownish (hue 15 to 50 degrees, saturation above 0.25, value 0.15 to 0.8), otherwise 'stone'. Tests for a brown and a grey.

## Vision

src/haunt/vision.ts:

import { FilesetResolver, PoseLandmarker, ObjectDetector } from '@mediapipe/tasks-vision'.

fileset = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm').

Models fetched with progress from:
pose: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
detector: https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite

PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: poseBytes, delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: true }); if creation throws, retry once with delegate 'CPU'. Same for ObjectDetector with { baseOptions: { modelAssetBuffer: detBytes, delegate: 'GPU' }, runningMode: 'VIDEO', scoreThreshold: 0.45, maxResults: 5 }.

Scheduling inside the render loop: pose at most every 66 ms, detector at most every 330 ms, never both in the same frame; timestamps strictly increasing (performance.now()). Only when video.readyState >= 2.

Pose result: keep landmarks[0] (33 points) for the skeleton; take segmentationMasks[0], read getAsFloat32Array(), convert to a Uint8Array 0..255 and upload into a THREE.DataTexture (RedFormat, UnsignedByteType, LinearFilter), then call mask.close() on EVERY mask every time (memory). uMaskOn = 1 only while a person is visible (landmarks present in the last 300 ms).

Detector result: keep detections whose categories[0].categoryName is one of: 'potted plant', 'bottle', 'cup', 'wine glass', 'book', 'clock', 'teddy bear'.

Any vision error: log it to the debug overlay, set vision off, keep the app running.

## Skeleton kings, props, lanterns, portals

FX canvas (src/haunt/fx-canvas.ts): a 2D canvas at CSS pixel size of the screen, cleared every frame, uploaded as a CanvasTexture (SRGBColorSpace) and drawn in pass 1 as a full screen transparent quad AFTER the camera quad and BEFORE the 3D scene.

Skeleton (drawn on the fx canvas from pose landmarks mapped with videoToScreen): bones as lines width 0.06 x shoulder distance (min 6 px), colour #e8e2cc with a 2 px #3a3020 outline, between these landmark pairs: 11-12, 11-13, 13-15, 12-14, 14-16, 11-23, 12-24, 23-24, 23-25, 25-27, 24-26, 26-28; ribs: 4 short horizontal lines between the shoulder line and the hip line; spine from the shoulder midpoint to the hip midpoint; skull: a filled #e8e2cc rounded square centred on landmark 0 (nose) sized 0.9 x shoulder distance, two #1a0f1f eye sockets at landmarks 2 and 5, a #1a0f1f nose hole and a row of 5 teeth lines. Only draw landmarks with visibility > 0.5.

Crown (3D voxel prop) anchored above the head: centre x = landmark 0 x, y = landmark 0 y minus 0.75 x shoulder distance, width 1.1 x shoulder distance, at depth 2.0 m using screenToWorld and worldHeightForPixels.

Props: each kept detection box (mapped to screen) gets its voxel prop: 'potted plant' thornBush, 'bottle' and 'wine glass' potion, 'cup' cauldron, 'book' spellbook, 'clock' crackedClock, 'teddy bear' creepyPlush. Placed at depth 2.5 m, bottom centre on the box bottom centre, height = 0.95 x box height. Smooth position and size with lerp factor 0.25 per frame, fade in over 250 ms, keep for 600 ms after the detection disappears, then fade out over 250 ms. At most 4 props.

Lanterns: every 250 ms draw the video into a 64 px wide offscreen canvas, compute luma, run findBrightBlob; if a blob exists, place the jackOLantern voxel prop on it (size 1.8 x the larger blob side in screen pixels, at least 60 px), smoothed like props; play lantern_ignite.mp3 the first time a lantern appears and then at most every 20 s.

Portals (tap on a wall): on the fx canvas draw a blocky hole made only of 5 px grid aligned squares, radius 7 cells with a ragged edge (cells whose distance from the centre is below 7 + noise in -1.5..1.5, noise fixed per portal), filled with an animated violet swirl (radial gradient #2b0a4a centre to #8a4dff edge, rotating dark spiral bands), a 1 cell #c9a6ff glowing rim, and 12 small drifting #d9c2ff particles. It opens cell by cell over 300 ms, lives 8 s, closes cell by cell over 400 ms. Spawn 14 voxel debris cubes (0.08 m) at the tap point at depth 2.5 m, coloured by the camera colour sampled at the tap from the 64 px canvas, flying outward 1 to 2.5 m/s and falling with gravity 9.8 m/s2, fading over 1.2 s. Sound block_break_wood.mp3 when materialForColor says wood, else block_break_stone.mp3, plus portal_hum.mp3 looping quietly (gain 0.25) while any portal is open. At most 3 portals.

## Voxel models

src/haunt/voxel.ts and src/haunt/models.ts:

voxel.ts: type Box = { x, y, z, w, h, d, color: number, emissive?: number, opacity?: number }; buildVoxel(boxes: Box[]): THREE.Group, one InstancedMesh per material (MeshStandardMaterial roughness 0.85, metalness 0; emissive boxes get emissiveIntensity 1.6; boxes with opacity < 1 get transparent: true), every box colour jittered by plus or minus 6 percent lightness with a fixed seed. The origin of each model is its bottom centre, units are metres. Export also getBoxes(group) for the burst effect.

models.ts: export functions returning Box[] for each model. Original designs only. Palette: crypt stone #6b6478 and #514a5e, bone #e8e2cc, wax #efe6c8, lilac #b9a3e6, dark violet #2b1d3a, rotten wood #5a3e2b, iron #3b3b42, pumpkin #ff7a1a, flame emissive #ffb347, window amber emissive #ffc04d, ecto green emissive #7dff9a, moss #4f6b3a.

Creatures (40 to 90 boxes each):

gloomling (1.0 m tall): a 0.6 m lilac cube body (opacity 0.85) on two short legs, two amber window eyes of different sizes (emissive), a crooked wax candle on its head with an emissive flame box, stubby arms, 5 small lilac fragments that orbit the body (mark them so creatures.ts can rotate them).

cubeGhost (1.2 m): a stack of lilac and white cubes narrowing at the top, opacity 0.8, two dark empty eye holes and a dark open mouth, a ragged bottom of hanging cubes, floats 0.2 m above the floor.

lanternMoth (wingspan 1.0 m, flies at 1.3 m height): rotten wood brown body, 4 cream wing panels with dark violet eye spot cubes, two antennae, a small iron lantern hanging under the body with an emissive flame (wings in two separate groups so creatures.ts can flap them).

cryptGuardian (2.2 m): hulking crypt stone body, a rotten wood coffin lid chest plate with 3 iron bands, glowing ecto green crack boxes between blocks, long arms, small amber emissive eyes, carries a hanging iron lantern with an emissive flame.

Props (10 to 40 boxes each): crown (rusted iron #8a5a2b band with 5 points and 3 dull red #8c1c2b gems), jackOLantern (pumpkin cube with emissive flame coloured carved triangle eyes and a jagged mouth, green stem), potion (glass bottle opacity 0.6 with ecto green liquid emissive 0.6, cork), cauldron (iron pot with ecto green bubbling top emissive), spellbook (rotten wood cover, bone pages, an ecto green rune box), crackedClock (crypt stone clock with bone face and crack lines), creepyPlush (stitched lilac bear with one amber button eye emissive), thornBush (moss and dark violet thorny branches).

Lights in the 3D scene: HemisphereLight(0x8a7bb0, 0x2a1d1a, 0.9), DirectionalLight(0xffd6a0, 0.6) from the upper left, and a PointLight(0xffa040, 1.5, 3) inside each creature's flame.

## Creatures, taps and sound

src/haunt/creatures.ts: the 4 creatures are driven by the existing scare director (grace 4 s after entering, gaps 8 to 15 s, mix STALK 35 percent, PEEK 30 percent, RUSH 35 percent, at least one RUSH in every 3 events; update the director constants and its tests). Positions: STALK at z -6 m, x random -2.5..2.5, walks sideways slowly with a 2 Hz bob for 3 s then walks out; PEEK slides in from x +-2.6 to +-1.4 at z -2.2 m, holds 1 s, slides back; RUSH from z -10 m to a lunge at 0.6 m following d(t) = 10 * (1 - t / T)^2 with T 1.6 to 2.2 s (2.4 to 2.8 s for cryptGuardian), x from the event moving linearly to 0. The moth always flies (y = 1.3 + 0.15 sin) and flaps its wings at 6 Hz; the gloomling's fragments orbit at 1 turn per 3 s; everything faces the camera (yaw only).

Lunge: scale 1 to 1.3 over 120 ms, jumpscare.mp3, uScare to 1 decaying over 600 ms, navigator.vibrate([60, 30, 120]) when available, then the creature bursts into cubes.

Burst (on lunge end and on tap): hide the model and spawn one physics cube per box (same colour, size and world position) flying outward 2 to 5 m/s with spin, gravity 9.8, fading over 0.9 s; cube_burst.mp3.

Tap routing (one pointerup handler on the canvas, ignore taps on HUD buttons): raycast the visible creatures first (hit a creature: burst it, and the director waits a fresh gap); otherwise open a portal at the tap point.

Creature update must NOT depend on audio: guard every audio call so the haunting runs even if audio failed.

Sounds in public/haunt/sfx/ (supplied by the owner, copied in task 1; skip any missing file silently): ambience.mp3 (loop, gain 0.5), portal_hum.mp3 (loop), block_break_stone.mp3, block_break_wood.mp3, cube_burst.mp3, footsteps_blocks.mp3 (STALK, once per event), run_blocks.mp3 (RUSH, once at start, playbackRate ramps 1.0 to 1.5), ghost_moan.mp3 (cubeGhost appears), gloomling_giggle.mp3 (gloomling appears and every PEEK), moth_flutter.mp3 (moth appears), guardian_grind.mp3 (guardian appears), jumpscare.mp3 (lunge), lantern_ignite.mp3, shutter.mp3. Keep the stereo panner, distance gain and the compressor from audio.ts. Every one shot plays exactly once per event (Set of played cue keys).

## HUD

src/ui/haunt-ui.ts, haunt-ui.css, block game style, nothing overlapping at 320, 375, 390, 768 and 1440 px wide, respecting env(safe-area-inset-*):

Font 'Hauntify Pixel' everywhere. Block buttons: square 52 x 52 px (capture 68 x 68 px), background #3b2f4a, border 2 px #120a1a, bevel with box-shadow inset 3px 3px 0 #5d4b74, inset -3px -3px 0 #231a2e; pressed: inset shadows swapped and translateY(2px). No rounded corners. Icons are inline pixel SVGs (shape-rendering crispEdges) in #ffd9a0.

Top left: wordmark "HAUNTIFY" 18 px #ff7a1a with 2 px #2a0f3a outline. Top right: mute button. Bottom centre: capture button (pixel camera icon). Bottom right: flip camera button (hidden when only one camera). Bottom left: "CREDITS" 11 px text button.

3 s after entering, a hint "TAP WALLS TO BREAK THEM. TAP CREATURES TO BURST THEM." 11 px centred near the bottom, fades out after 4 s.

Capture fix (iPhone produced a blank 25 KB PNG): set a flag; inside the render loop, right after rendering, call renderer.domElement.toBlob and then share (navigator.canShare({ files }) then navigator.share) or show the full screen overlay with "PRESS AND HOLD TO SAVE" and a close button. Play shutter.mp3 and a 150 ms white flash.

Credits sheet (block style panel) with exactly: "Pixel world, skeletons, props and creatures: original, built in code for Hauntify." / "Vision: MediaPipe Pose Landmarker and Object Detector by Google (Apache 2.0)." / "3D: three.js (MIT)." / "Pixel font: Silkscreen by Jason Kottke (SIL Open Font License)." / "Sound effects: generated for Hauntify with ElevenLabs." / "Built with Kiro."

Debug overlay when the URL has ?debug=1: fps, "vision: loading/on/off", pose ms, detector ms, last error, last 5 director events.

## Quality bars

First loader frame under 500 ms; main JS bundle under 250 KB gzip (the tasks-vision JS is dynamically imported after the loader shows); 24 fps or better on an iPhone 12 with a person, two props and a creature; no console errors; npm test, npm run typecheck and npm run build pass.

## Round 2 (the owner's feedback, 5 Dec 2026, 00:40)

### R1. Tiny pixels

The 5 pt pixels look too big. Cell size becomes 2 CSS points: uCell = 2.0 * renderer pixel ratio (at least 2.0 drawing pixels). Grid lines stay 1 drawing pixel (uLine = 1.0) but only darken to 0.85 (c *= 0.85) instead of 0.55.

### R2. Remove the skeleton feature completely

Delete the skeleton, skull, ribs, pelvis and crown drawing (fx-canvas.ts), the crown placement, the bone mask (uMask, uMaskOn and the bone mix in grade-shader.ts and grade-math.ts and their tests) and the PoseLandmarker (no pose model download any more; remove it from the loader progress sizes). Keep the object detector props and the lanterns.

### R3. Hand tracking

In vision.ts load a HandLandmarker from https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task (7819105 bytes; fetch with byte progress like the detector) with { baseOptions: { modelAssetBuffer, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 }, retry once with delegate 'CPU' if creation throws. Scheduling: hands every 66 ms, detector every 330 ms, never both in the same frame. Export getHandPointers(): Array<{ x: number; y: number; r: number }> in screen CSS pixels: for each detected hand, two pointers, the index fingertip (landmark 8) and the palm centre (mean of landmarks 0, 5, 9, 13, 17), mapped with videoToScreen (mirror for the front camera); r = 0.35 * the distance between landmarks 0 and 9 in px, at least 24. Loader progress: 0.25 for the wasm, 0.75 split by bytes over the detector (4602795) and hand (7819105) models.

### R4. Ward cursor

On the fx canvas draw every hand pointer as a pixel ward so the player sees where they point: a square ring 2 px thick and 18 px wide in #ff7a1a around a 4 px #ffd166 centre square, its size pulsing between 16 and 20 px in 3 steps every 600 ms.

### R5. Teammate sound (the owner prefers it)

Port vendor/teammate/synth.js to src/haunt/synth.ts (TypeScript, same behaviour and numbers): unlockAudio, startMusic (the generative music box), stopMusic, startHum (the low drone), stopHum, setMuted, and sfx.spawn, sfx.poof, sfx.whoosh, sfx.holeOpen, sfx.hit. On the first tap: unlockAudio(), startMusic(), startHum(), and do NOT play ambience.mp3 any more. The mute button mutes both synth.ts and audio.ts. Add to the credits sheet and README credits: "Music box, drone and synth effects: ported from our teammate's HauntBlock build (MIT)."

### R6. Hint

Replace the old hint with "TAP OR POINT YOUR HAND AT THEM" (16 px Silkscreen, 3 s after entering, fades out after 4 s).

### S1. Portal spawner (replaces the stalk, peek and rush director)

New pure module src/haunt/spawner.ts with unit and property tests in tests/haunt/spawner.test.ts; remove scare-director.ts and its tests if nothing else uses them. Every 1.0 s a new portal opens at a random screen position (x between 15 and 85 percent of the width, y between 18 and 70 percent of the height, centre at least 90 px from every open portal and from every alive creature's screen position, never under the HUD), unless 5 creatures are alive (then it waits). Pure functions to test: nextSpawnTime, canSpawn(alive) (false at 5), pickPortalPosition(rng, w, h, taken) (always inside the bounds and at least 90 px from taken points or null after 20 tries), pickCreatureType(rng) with weights ghost 25, bat 20, miniSkeleton 15, vampire 15, pumpkinImp 10, gloomling 10, lanternMoth 5.

Portal look (drawn on the fx canvas so it is pixelated with the world): a blocky hole made of 2 px aligned squares, radius 22 px with a ragged edge, a rotating violet swirl (#2b0a4a centre to #8a4dff edge), a 2 px #c9a6ff glowing rim and a few rising #d9c2ff sparks. It grows cell by cell over 350 ms, the creature emerges 300 ms after it opens, then the portal closes over 400 ms. Sounds: sfx.holeOpen() for the very first portal, sfx.spawn() for every later one.

### S2. Emerge and behaviour (port the teammate's Gloomling emerge and float, then give each type its own twist)

Emerge: the creature starts at the portal's world point (screenToWorld at depth 3.5 m), scale 0.2 to 1 while moving 0.6 m toward the camera with an ease out over 700 ms. Then it drifts slowly toward the camera from 3.5 m to 1.6 m over 6 s with its own motion: ghost a slow figure of eight drift with a gentle bob; bat flaps its wings at 10 Hz and darts erratically; miniSkeleton hops with a little rattle wobble; vampire glides with its cape swaying and swoops once; pumpkinImp bounces; gloomling bobs exactly like the teammate's; lanternMoth flutters. Everything faces the camera (yaw only). If a creature is still alive after 6 s it RUSHES the camera over 1.2 s and lunges (scale to 1.3, jumpscare.mp3, uScare flash, navigator.vibrate([60, 30, 120])), then bursts. At most one rush at a time.

### S3. Kill by tap or hand

A creature dies when it is tapped (raycast) or when any hand pointer from getHandPointers() overlaps its projected screen circle (centre = projected world position, radius = 0.6 * its projected size in px) for at least 120 ms in a row. Kill: the existing cube burst, sfx.poof() plus cube_burst.mp3, and a pixel "+1" (16 px Silkscreen, #ffd166 with the dark outline) rising 20 px and fading over 500 ms at the kill point. Taps on empty space do nothing (remove the old tap to break the wall portals).

### S4. Kill counter

src/ui/haunt-ui.ts and .css, follow the interface quality bar rules: top centre, a 10 x 10 pixel ghost icon (rect SVG, crispEdges, #ffd9a0) and the count in 24 px Silkscreen #ffd9a0 with the hard 2 px #2a0f3a outline, label "BANISHED" in 16 px under it. On every kill it pops (scale 1.3 to 1, steps(3), 150 ms). Export setKillCount(n).

### S5. New voxel models

In models.ts (original designs, origin at bottom centre, metres, keep every colour's luma below 0.8 except glowing parts): bat (wingspan 0.5 m, body #2b1d3a, wing membranes #4a3560 in two wing groups, amber #ffc04d emissive eyes 0.06 m); miniSkeleton (0.7 m tall, bones #d4ccb4, a skull with #120a1a sockets and jaw, ribs, arms and legs as thin boxes); vampire (1.2 m, pale face #c9c1b6, slicked black hair #120a1a, red #ff3040 emissive eyes, a black #1a0f1f cape with red #8c1c2b lining in two halves that can sway, a high collar); pumpkinImp (0.6 m, a jack o lantern head #ff7a1a with an emissive carved face #ffb347 and a green stem, a tiny dark body and stick arms). Keep ghost (cubeGhost), gloomling and lanternMoth. Do not spawn cryptGuardian any more.

### S6. Halloween party decor

In the live view (edges only, never the centre, drawn on the fx canvas so it is pixelated with the world, max opacity 0.85, never covering the counter or buttons): a string of glowing pixel party lanterns (orange #ff7a1a, violet #8a4dff, green #7dff9a) on a dark string swinging gently along the top edge just under the HUD; pixel cobwebs in the two top corners; low violet fog drifting along the bottom 12 percent; a few falling pixel embers and leaves.

### L1. Background scene

Loading screen redesign (only src/ui/loader.ts, src/ui/loader.css and src/ui/sprites.ts change). Keep its public API (setProgress, setReady, setDenied, hide) and its timing rules (text cycle, "Tap to enter" not before 3.6 s, all timers cancelled).

Pixel art, drawn on a canvas at 4 px per art pixel, image-rendering pixelated: a deep violet Halloween night, sky in 5 hard stepped bands from #1b0f2e at the top to #2d1442 near the horizon (no smooth gradient), twinkling 1-pixel stars, a big moon (#ffd27a with #f2b84b craters) in the upper right, a haunted house silhouette (#0e0718) on a hill with 3 lit windows (#ffb347) that flicker, a graveyard fence and 4 tombstones along the bottom, and 3 pumpkins on the ground with flickering carved faces.

### L2. Party and characters

All animated pixel art with frame steps: a string of party lanterns (orange, violet, green) swinging across the top; 3 dancing skeletons (2 frame dance at 4 fps, bone #d4ccb4) on the ground; a witch on a broom crossing in front of the moon every 7 s; 3 bats flapping across the sky on looping paths; 2 ghosts bobbing up from behind tombstones; a bubbling cauldron with rising green #7dff9a bubbles. Write every sprite as a string array with a palette map in sprites.ts.

### L3. Progress bar with a running skeleton

Keep the bar frame (4 px #2a0f3a border with a 2 px lighter top edge) but the inside stays EMPTY and transparent: no fill at all. A small pixel skeleton (12 x 16 art pixels at 2 px each, a 4 frame run cycle at 10 fps) runs along the bar from the left end to the position given by the progress, smoothly catching up; small dust puffs behind its feet while it runs. At 100 percent it jumps once and waves. The percentage label stays under the bar.

### L4. Text

The same text cycle ("Loading Hauntify!" for 1.8 s, then "The walls are listening..." and "They know you're here." alternating, then "Tap to enter"), placed in the open sky area above the bar, 16 px Silkscreen #ffd9a0 with the hard 2 px #2a0f3a outline so it stays readable over the art.

### L5. Spooky sprites

Keep the popping and erasing spooky sprites but at most 2 at once, only in empty sky.

### L6. Interface quality bar

Pixel perfect, only Silkscreen, steps() motion, no blur, no rounded corners, no glass, no soft shadows, no emoji.
