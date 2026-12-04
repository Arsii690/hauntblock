# Hauntify: Design

## HF1: Loader and sprites (src/ui/loader.ts, src/ui/loader.css, src/ui/sprites.ts)

### loader.ts exports

```typescript
export function showLoader(onProgress: (p: number) => void): {
  hide: () => void;
  setStatus: (text: string) => void;
};
```

### Implementation

Full screen div, background #0b0710. Centre text 22 px, colour #ffb347 with 2 px #2a0f3a text outline (paint-order stroke). Font 'Hauntify Pixel' (loaded from public/haunt/font/silkscreen.woff2, @font-face family 'Hauntify Pixel', fallback monospace).

Text sequence: "Loading Hauntify!" for 1.8 s, then "The walls are listening..." for 1.8 s, then "They know you're here." for 1.8 s, then keep alternating those last two every 1.8 s.

Each swap: old text breaks into pixels (letters fade out in random order over 200 ms), new text types in letter by letter over 300 ms.

Pumpkin progress bar under the text: 260 x 24 px, 2 px #2a0f3a border, inside a row of 5 px wide segments filling left to right in #ff7a1a with #ffd166 top highlight. 24 x 24 px pixel jack o lantern head rides the leading edge. Percentage under it in 12 px.

Popping spooky elements: every 450 to 700 ms a random pixel sprite from sprites.ts pops up at a random position (never inside the centre 70 percent wide x 30 percent tall band that holds the text and bar, never off screen, at most 4 at once). Pop in: scale 0 to 1.15 to 1 over 180 ms in steps(4). Stay 0.8 to 1.4 s. Erase: pixels disappear in random order over 300 ms.

When loading finishes the text becomes "Tap to enter" pulsing (opacity 0.6 to 1, 900 ms).

Camera denied: the text becomes "Hauntify needs your camera. Allow it and reload." and the bar is hidden.

hide(): random cells cleared over 500 ms.

### sprites.ts exports

```typescript
export type SpriteId = 'bat' | 'ghost' | 'pumpkin' | 'skull' | 'spider' | 'eyes';

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: SpriteId,
  x: number,
  y: number,
  frame: number
): void;

export function getSpriteSize(sprite: SpriteId): { w: number; h: number };
```

### Sprites (1 cell = 5 px)

bat 16x8 (wings flap between 2 frames every 150 ms), ghost 12x14, pumpkin 12x12, skull 12x12, spider 10x12 hanging from a thread, glowing eyes pair 10x4 that blink once. Pixel art drawn from string arrays with a palette map.

### Properties

None (UI only).

## HF2: Pixel world shader (grade-shader.ts, grade-math.ts)

### grade-shader.ts exports

```typescript
export const gradeVertexShader: string;
export const gradeFragmentShader: string;
```

### Fragment shader

Uniforms: uSource (sampler2D), uMask (sampler2D), uTime (float), uScare (float), uMaskOn (int), uCell (float), uLine (float), uResolution (vec2).

Logic:

```glsl
float cell = uCell;
vec2 cellId = floor(gl_FragCoord.xy / cell);
vec2 base = cellId * cell;
vec3 c = vec3(0.0);
c += texture2D(uSource, (base + vec2(0.25, 0.25) * cell) / uResolution).rgb;
c += texture2D(uSource, (base + vec2(0.75, 0.25) * cell) / uResolution).rgb;
c += texture2D(uSource, (base + vec2(0.25, 0.75) * cell) / uResolution).rgb;
c += texture2D(uSource, (base + vec2(0.75, 0.75) * cell) / uResolution).rgb;
c = toDisplay(c * 0.25);
vec2 uvCell = (base + 0.5 * cell) / uResolution;
```

toDisplay: c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c))

gradeHalloween:

```glsl
float l = dot(c, vec3(0.299, 0.587, 0.114));
c = mix(vec3(l), c, 0.9);
c = mix(c, vec3(0.16, 0.10, 0.24), smoothstep(0.45, 0.0, l) * 0.45);
c = mix(c, c * vec3(1.06, 0.92, 0.74), smoothstep(0.55, 1.0, l) * 0.35);
c *= 0.97;
```

Lantern glow: for the cell luma l0 > 0.82:

```glsl
float fl = 0.85 + 0.15 * sin(uTime * 9.0 + hash(cellId) * 6.28);
c = mix(c, vec3(1.0, 0.55, 0.12) * fl * 1.1, 0.65);
```

Halo: average max(0.0, luma - 0.8) of the 8 cells at distance 2 cells into g; c += vec3(1.0, 0.45, 0.1) * g * 0.9.

Bone mask (only when uMaskOn is 1):

```glsl
float m = texture2D(uMask, maskUv(uvCell)).r;
vec3 bone = vec3(0.86, 0.84, 0.76) * (0.55 + 0.6 * l);
c = mix(c, bone, 0.75 * m);
```

maskUv applies the same cover fit and mirror as the camera.

Scare flash: c = mix(c, vec3(0.75, 0.35, 1.0), uScare * 0.45); plus a 6 px screen shake via cell offset when uScare > 0 and reduced motion is off.

Posterize: c = floor(c * 32.0 + 0.5) / 32.0

Grid: vec2 local = mod(gl_FragCoord.xy, cell); if (local.x < uLine || local.y < uLine) c *= 0.55; where uLine = max(1.0, floor(devicePixelRatio * 0.5)).

### grade-math.ts exports

```typescript
export function gradeHalloween(r: number, g: number, b: number): [number, number, number];
```

Mirrors the shader gradeHalloween exactly.

### Properties

HF2.1: gradeHalloween outputs stay in 0..1 for any input in 0..1.

HF2.2: mid grey 0.5 stays between 0.42 and 0.52 after gradeHalloween.

## HF3: Pure maths (space.ts)

### Exports

```typescript
export function videoToScreen(
  nx: number,
  ny: number,
  videoW: number,
  videoH: number,
  screenW: number,
  screenH: number,
  mirror: boolean
): { x: number; y: number };

export function screenToWorld(
  px: number,
  py: number,
  depth: number,
  screenW: number,
  screenH: number,
  fovDeg: number
): { x: number; y: number; z: number };

export function worldHeightForPixels(
  pixels: number,
  depth: number,
  screenH: number,
  fovDeg: number
): number;

export function findBrightBlob(
  gray: Uint8Array,
  w: number,
  h: number,
  threshold?: number,
  minArea?: number,
  maxAreaFrac?: number
): { cx: number; cy: number; w: number; h: number } | null;

export function materialForColor(r: number, g: number, b: number): 'wood' | 'stone';
```

### Implementation

videoToScreen: cover fit of the video into the screen. If videoW/videoH > screenW/screenH: s = screenH / videoH, offX = (screenW - videoW * s) / 2, x = (mirror ? 1 - nx : nx) * videoW * s + offX, y = ny * screenH; else s = screenW / videoW, offY = (screenH - videoH * s) / 2, x = (mirror ? 1 - nx : nx) * screenW, y = ny * videoH * s + offY.

screenToWorld: the point at that screen pixel at distance depth in front of a camera at the origin looking down -Z.

worldHeightForPixels: pixels / screenH * 2 * depth * tan(fov/2).

findBrightBlob: largest 4 connected region of pixels >= threshold; returns { cx, cy, w, h } normalised 0..1 or null if none passes the area limits (minArea = 3, maxAreaFrac = 0.15). Iterative flood fill (no recursion).

materialForColor: 'wood' when the colour is brownish (hue 15 to 50 degrees, saturation above 0.25, value 0.15 to 0.8), otherwise 'stone'.

### Properties

HF3.1: the video centre always maps to the screen centre (videoToScreen).

HF3.2: projecting the result of screenToWorld back gives the same pixel (within 0.5 px).

HF3.3: empty image gives null (findBrightBlob).

HF3.4: a single 3x3 bright square is found with the right centre (findBrightBlob).

HF3.5: a region bigger than maxAreaFrac gives null (findBrightBlob).

HF3.6: a brown colour returns 'wood' (materialForColor).

HF3.7: a grey colour returns 'stone' (materialForColor).

## HF4: Vision (vision.ts)

### Exports

```typescript
export interface VisionState {
  pose: PoseLandmarker | null;
  detector: ObjectDetector | null;
  lastPoseTime: number;
  lastDetectorTime: number;
  landmarks: NormalizedLandmark[] | null;
  mask: THREE.DataTexture | null;
  detections: Detection[];
}

export async function loadVision(
  onProgress: (p: number) => void
): Promise<VisionState>;

export function updateVision(
  state: VisionState,
  video: HTMLVideoElement,
  nowMs: number
): VisionState;
```

### Implementation

loadVision: FilesetResolver.forVisionTasks, fetch pose and detector models with progress, createFromOptions with GPU delegate (retry with CPU on error).

updateVision: schedule pose at most every 66 ms, detector at most every 330 ms, never both in the same frame; timestamps strictly increasing. Only when video.readyState >= 2. Pose result: keep landmarks[0], convert segmentationMasks[0] to DataTexture, call mask.close() on EVERY mask every time. Detector result: keep detections whose categories[0].categoryName is one of: 'potted plant', 'bottle', 'cup', 'wine glass', 'book', 'clock', 'teddy bear'.

Any vision error: log it, set vision off, keep the app running.

### Properties

None (stateful).

## HF5: Voxel models (voxel.ts, models.ts)

### voxel.ts exports

```typescript
export interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
  emissive?: number;
  opacity?: number;
}

export function buildVoxel(boxes: Box[]): THREE.Group;

export function getBoxes(group: THREE.Group): Box[];
```

### Implementation

buildVoxel: one InstancedMesh per material (MeshStandardMaterial roughness 0.85, metalness 0; emissive boxes get emissiveIntensity 1.6; boxes with opacity < 1 get transparent: true), every box colour jittered by plus or minus 6 percent lightness with a fixed seed. The origin of each model is its bottom centre, units are metres.

getBoxes: extract boxes from the group for the burst effect.

### models.ts exports

```typescript
export function gloomling(): Box[];
export function cubeGhost(): Box[];
export function lanternMoth(): Box[];
export function cryptGuardian(): Box[];
export function crown(): Box[];
export function jackOLantern(): Box[];
export function potion(): Box[];
export function cauldron(): Box[];
export function spellbook(): Box[];
export function crackedClock(): Box[];
export function creepyPlush(): Box[];
export function thornBush(): Box[];
```

### Palette

Crypt stone #6b6478 and #514a5e, bone #e8e2cc, wax #efe6c8, lilac #b9a3e6, dark violet #2b1d3a, rotten wood #5a3e2b, iron #3b3b42, pumpkin #ff7a1a, flame emissive #ffb347, window amber emissive #ffc04d, ecto green emissive #7dff9a, moss #4f6b3a.

### Creatures (40 to 90 boxes each)

gloomling (1.0 m tall): a 0.6 m lilac cube body (opacity 0.85) on two short legs, two amber window eyes of different sizes (emissive), a crooked wax candle on its head with an emissive flame box, stubby arms, 5 small lilac fragments that orbit the body (mark them so creatures.ts can rotate them).

cubeGhost (1.2 m): a stack of lilac and white cubes narrowing at the top, opacity 0.8, two dark empty eye holes and a dark open mouth, a ragged bottom of hanging cubes, floats 0.2 m above the floor.

lanternMoth (wingspan 1.0 m, flies at 1.3 m height): rotten wood brown body, 4 cream wing panels with dark violet eye spot cubes, two antennae, a small iron lantern hanging under the body with an emissive flame (wings in two separate groups so creatures.ts can flap them).

cryptGuardian (2.2 m): hulking crypt stone body, a rotten wood coffin lid chest plate with 3 iron bands, glowing ecto green crack boxes between blocks, long arms, small amber emissive eyes, carries a hanging iron lantern with an emissive flame.

### Props (10 to 40 boxes each)

crown (rusted iron #8a5a2b band with 5 points and 3 dull red #8c1c2b gems), jackOLantern (pumpkin cube with emissive flame coloured carved triangle eyes and a jagged mouth, green stem), potion (glass bottle opacity 0.6 with ecto green liquid emissive 0.6, cork), cauldron (iron pot with ecto green bubbling top emissive), spellbook (rotten wood cover, bone pages, an ecto green rune box), crackedClock (crypt stone clock with bone face and crack lines), creepyPlush (stitched lilac bear with one amber button eye emissive), thornBush (moss and dark violet thorny branches).

### Properties

None (visual only).

## HF6: FX canvas (fx-canvas.ts)

### Exports

```typescript
export function createFxCanvas(
  screenW: number,
  screenH: number
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  clear: () => void;
  update: () => void;
};
```

### Implementation

A 2D canvas at CSS pixel size of the screen, cleared every frame, uploaded as a CanvasTexture (SRGBColorSpace) and drawn in pass 1 as a full screen transparent quad AFTER the camera quad and BEFORE the 3D scene.

### Properties

None (rendering only).

## HF7: Skeleton, crown, props, lanterns, portals (fx-canvas rendering)

### Skeleton

Drawn on the fx canvas from pose landmarks mapped with videoToScreen: bones as lines width 0.06 x shoulder distance (min 6 px), colour #e8e2cc with a 2 px #3a3020 outline, between these landmark pairs: 11-12, 11-13, 13-15, 12-14, 14-16, 11-23, 12-24, 23-24, 23-25, 25-27, 24-26, 26-28; ribs: 4 short horizontal lines between the shoulder line and the hip line; spine from the shoulder midpoint to the hip midpoint; skull: a filled #e8e2cc rounded square centred on landmark 0 (nose) sized 0.9 x shoulder distance, two #1a0f1f eye sockets at landmarks 2 and 5, a #1a0f1f nose hole and a row of 5 teeth lines. Only draw landmarks with visibility > 0.5.

### Crown (3D voxel prop)

Anchored above the head: centre x = landmark 0 x, y = landmark 0 y minus 0.75 x shoulder distance, width 1.1 x shoulder distance, at depth 2.0 m using screenToWorld and worldHeightForPixels.

### Props

Each kept detection box (mapped to screen) gets its voxel prop: 'potted plant' thornBush, 'bottle' and 'wine glass' potion, 'cup' cauldron, 'book' spellbook, 'clock' crackedClock, 'teddy bear' creepyPlush. Placed at depth 2.5 m, bottom centre on the box bottom centre, height = 0.95 x box height. Smooth position and size with lerp factor 0.25 per frame, fade in over 250 ms, keep for 600 ms after the detection disappears, then fade out over 250 ms. At most 4 props.

### Lanterns

Every 250 ms draw the video into a 64 px wide offscreen canvas, compute luma, run findBrightBlob; if a blob exists, place the jackOLantern voxel prop on it (size 1.8 x the larger blob side in screen pixels, at least 60 px), smoothed like props; play lantern_ignite.mp3 the first time a lantern appears and then at most every 20 s.

### Portals

On the fx canvas draw a blocky hole made only of 5 px grid aligned squares, radius 7 cells with a ragged edge (cells whose distance from the centre is below 7 + noise in -1.5..1.5, noise fixed per portal), filled with an animated violet swirl (radial gradient #2b0a4a centre to #8a4dff edge, rotating dark spiral bands), a 1 cell #c9a6ff glowing rim, and 12 small drifting #d9c2ff particles. It opens cell by cell over 300 ms, lives 8 s, closes cell by cell over 400 ms. Spawn 14 voxel debris cubes (0.08 m) at the tap point at depth 2.5 m, coloured by the camera colour sampled at the tap from the 64 px canvas, flying outward 1 to 2.5 m/s and falling with gravity 9.8 m/s2, fading over 1.2 s. Sound block_break_wood.mp3 when materialForColor says wood, else block_break_stone.mp3, plus portal_hum.mp3 looping quietly (gain 0.25) while any portal is open. At most 3 portals.

### Properties

None (visual and stateful).

## HF8: Creatures (creatures.ts)

### Exports

```typescript
export function startCreatures(
  scene: THREE.Scene,
  camera: THREE.Camera,
  onScare: (value: number) => void
): {
  update: (nowMs: number, audio: AudioEngine | null) => void;
  handleTap: (x: number, y: number, camera: THREE.Camera, audio: AudioEngine | null) => void;
  cleanup: () => void;
};
```

### Implementation

The 4 creatures are driven by the existing scare director (grace 4 s after entering, gaps 8 to 15 s, mix STALK 35 percent, PEEK 30 percent, RUSH 35 percent, at least one RUSH in every 3 events; update the director constants and its tests).

Positions: STALK at z -6 m, x random -2.5..2.5, walks sideways slowly with a 2 Hz bob for 3 s then walks out; PEEK slides in from x +-2.6 to +-1.4 at z -2.2 m, holds 1 s, slides back; RUSH from z -10 m to a lunge at 0.6 m following d(t) = 10 * (1 - t / T)^2 with T 1.6 to 2.2 s (2.4 to 2.8 s for cryptGuardian), x from the event moving linearly to 0. The moth always flies (y = 1.3 + 0.15 sin) and flaps its wings at 6 Hz; the gloomling's fragments orbit at 1 turn per 3 s; everything faces the camera (yaw only).

Lunge: scale 1 to 1.3 over 120 ms, jumpscare.mp3, uScare to 1 decaying over 600 ms, navigator.vibrate([60, 30, 120]) when available, then the creature bursts into cubes.

Burst (on lunge end and on tap): hide the model and spawn one physics cube per box (same colour, size and world position) flying outward 2 to 5 m/s with spin, gravity 9.8, fading over 0.9 s; cube_burst.mp3.

Tap routing (one pointerup handler on the canvas, ignore taps on HUD buttons): raycast the visible creatures first (hit a creature: burst it, and the director waits a fresh gap); otherwise open a portal at the tap point.

Creature update must NOT depend on audio: guard every audio call so the haunting runs even if audio failed.

### Properties

Scare director properties remain (gaps, no overlap, no immediate repeat, RUSH in every 3, rush distance monotonic).

## HF9: Audio (audio.ts)

### Rewiring

Sounds in public/haunt/sfx/: ambience.mp3 (loop, gain 0.5), portal_hum.mp3 (loop), block_break_stone.mp3, block_break_wood.mp3, cube_burst.mp3, footsteps_blocks.mp3 (STALK, once per event), run_blocks.mp3 (RUSH, once at start, playbackRate ramps 1.0 to 1.5), ghost_moan.mp3 (cubeGhost appears), gloomling_giggle.mp3 (gloomling appears and every PEEK), moth_flutter.mp3 (moth appears), guardian_grind.mp3 (guardian appears), jumpscare.mp3 (lunge), lantern_ignite.mp3, shutter.mp3.

Keep the stereo panner, distance gain and the compressor. Every one shot plays exactly once per event (Set of played cue keys).

### Properties

None (audio only).

## HF10: HUD (haunt-ui.ts, haunt-ui.css)

Block game style, nothing overlapping at 320, 375, 390, 768 and 1440 px wide, respecting env(safe-area-inset-*).

Font 'Hauntify Pixel' everywhere. Block buttons: square 52 x 52 px (capture 68 x 68 px), background #3b2f4a, border 2 px #120a1a, bevel with box-shadow inset 3px 3px 0 #5d4b74, inset -3px -3px 0 #231a2e; pressed: inset shadows swapped and translateY(2px). No rounded corners. Icons are inline pixel SVGs (shape-rendering crispEdges) in #ffd9a0.

Top left: wordmark "HAUNTIFY" 18 px #ff7a1a with 2 px #2a0f3a outline. Top right: mute button. Bottom centre: capture button (pixel camera icon). Bottom right: flip camera button (hidden when only one camera). Bottom left: "CREDITS" 11 px text button.

3 s after entering, a hint "TAP WALLS TO BREAK THEM. TAP CREATURES TO BURST THEM." 11 px centred near the bottom, fades out after 4 s.

Capture fix (iPhone produced a blank 25 KB PNG): set a flag; inside the render loop, right after rendering, call renderer.domElement.toBlob and then share (navigator.canShare({ files }) then navigator.share) or show the full screen overlay with "PRESS AND HOLD TO SAVE" and a close button. Play shutter.mp3 and a 150 ms white flash.

Credits sheet (block style panel) with exactly: "Pixel world, skeletons, props and creatures: original, built in code for Hauntify." / "Vision: MediaPipe Pose Landmarker and Object Detector by Google (Apache 2.0)." / "3D: three.js (MIT)." / "Pixel font: Silkscreen by Jason Kottke (SIL Open Font License)." / "Sound effects: generated for Hauntify with ElevenLabs." / "Built with Kiro."

Debug overlay when the URL has ?debug=1: fps, "vision: loading/on/off", pose ms, detector ms, last error, last 5 director events.

### Properties

None (UI only).

## Round 2 (the owner's feedback, 5 Dec 2026, 00:40)

### R1: Tiny pixels

uCell = 2.0 * renderer.getPixelRatio(), at least 2.0 drawing pixels. uLine = 1.0. Grid darkens to c *= 0.85 instead of 0.55. Update grade-math.test.ts if it references the old 5.0 or 0.55.

### R2: Remove skeleton

Delete the skeleton drawing code from fx-canvas.ts (skeleton bones, skull, ribs, pelvis). Delete the crown placement code. Delete uMask, uMaskOn and the bone mask block from grade-shader.ts. Delete the bone mask test from grade-math.test.ts if any. Remove PoseLandmarker from vision.ts, remove pose model fetch and progress, and remove pose scheduling. Keep the object detector and lanterns.

### R3: Hand tracking

vision.ts: load HandLandmarker from https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task (7819105 bytes) with { baseOptions: { modelAssetBuffer, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 }, retry once with delegate 'CPU'. Schedule hands every 66 ms, detector every 330 ms, never both same frame. Export getHandPointers(): Array<{ x: number; y: number; r: number }> in screen CSS pixels: for each detected hand, two pointers, index fingertip (landmark 8) and palm centre (mean of landmarks 0, 5, 9, 13, 17), mapped with videoToScreen (mirror for front camera); r = 0.35 * distance between landmarks 0 and 9 in px, at least 24. Loader progress: 0.25 for wasm, 0.75 split by bytes over detector (4602795) and hand (7819105).

### R4: Ward cursor

fx-canvas.ts: draw every hand pointer as a pixel ward: a square ring 2 px thick and 18 px wide in #ff7a1a around a 4 px #ffd166 centre square, size pulsing between 16 and 20 px in 3 steps every 600 ms.

### R5: Teammate sound

Port vendor/teammate/synth.js to src/haunt/synth.ts (TypeScript, same behaviour and numbers): unlockAudio, startMusic, stopMusic, startHum, stopHum, setMuted, and sfx.spawn, sfx.poof, sfx.whoosh, sfx.holeOpen, sfx.hit. On first tap: unlockAudio(), startMusic(), startHum(), do NOT play ambience.mp3. Mute button mutes synth.ts and audio.ts. Credits: "Music box, drone and synth effects: ported from our teammate's HauntBlock build (MIT)."

### R6: Hint

"TAP OR POINT YOUR HAND AT THEM" (16 px Silkscreen, 3 s after entering, fades out after 4 s).

### S1: Portal spawner

New pure module src/haunt/spawner.ts with tests in tests/haunt/spawner.test.ts. Remove scare-director.ts and its tests if nothing else uses them. Every 1.0 s a new portal opens at random screen position (x 15 to 85 percent width, y 18 to 70 percent height, centre at least 90 px from every open portal and alive creature screen position, never under HUD), unless 5 creatures alive. Pure functions: nextSpawnTime, canSpawn(alive) (false at 5), pickPortalPosition(rng, w, h, taken) (inside bounds and at least 90 px from taken or null after 20 tries), pickCreatureType(rng) with weights ghost 25, bat 20, miniSkeleton 15, vampire 15, pumpkinImp 10, gloomling 10, lanternMoth 5.

Portal (fx canvas, pixelated): blocky hole of 2 px squares, radius 22 px ragged edge, rotating violet swirl (#2b0a4a to #8a4dff), 2 px #c9a6ff rim, rising #d9c2ff sparks. Grows over 350 ms, creature emerges 300 ms after open, closes over 400 ms. Sounds: sfx.holeOpen() first portal, sfx.spawn() later ones.

### S2: Emerge and behaviour

Port teammate's Gloomling emerge and float. Emerge: start at portal world point (screenToWorld depth 3.5 m), scale 0.2 to 1 while moving 0.6 m toward camera with ease out over 700 ms. Then drift 3.5 m to 1.6 m over 6 s: ghost figure eight drift with bob; bat flaps 10 Hz darts erratically; miniSkeleton hops rattle wobble; vampire glides cape sway swoops once; pumpkinImp bounces; gloomling bobs like teammate's; lanternMoth flutters. Face camera (yaw). After 6 s: RUSH over 1.2 s and lunge (scale 1.3, jumpscare.mp3, uScare, vibrate([60, 30, 120])), burst. At most one rush at a time.

### S3: Kill by tap or hand

Creature dies: tapped (raycast) or any hand pointer overlaps projected screen circle (centre = projected world position, radius = 0.6 * projected size px) for 120 ms. Kill: cube burst, sfx.poof() + cube_burst.mp3, pixel "+1" (16 px Silkscreen #ffd166 with dark outline) rising 20 px fading 500 ms. Taps on empty: nothing (remove wall portal taps).

### S4: Kill counter

haunt-ui.ts/.css: top centre, 10 x 10 pixel ghost icon (rect SVG crispEdges #ffd9a0), count in 24 px Silkscreen #ffd9a0 with 2 px #2a0f3a outline, label "BANISHED" 16 px under. On kill: pop (scale 1.3 to 1, steps(3), 150 ms). Export setKillCount(n).

### S5: New voxel models

models.ts: bat (wingspan 0.5 m, body #2b1d3a, wing membranes #4a3560 two groups, amber #ffc04d emissive eyes 0.06 m); miniSkeleton (0.7 m, bones #d4ccb4, skull with #120a1a sockets jaw, ribs arms legs thin boxes); vampire (1.2 m, pale face #c9c1b6, black hair #120a1a, red #ff3040 emissive eyes, black #1a0f1f cape red #8c1c2b lining two halves sway, high collar); pumpkinImp (0.6 m, jack o lantern head #ff7a1a emissive carved face #ffb347 green stem, tiny dark body stick arms). Keep cubeGhost, gloomling, lanternMoth. Do not spawn cryptGuardian.

### S6: Halloween party decor

fx canvas (edges only, pixelated, max opacity 0.85, never covering counter or buttons): glowing pixel party lanterns (orange #ff7a1a, violet #8a4dff, green #7dff9a) on dark string swinging top edge under HUD; pixel cobwebs two top corners; low violet fog bottom 12 percent; falling pixel embers and leaves.

### L1: Background scene

Loader redesign (loader.ts, loader.css, sprites.ts only). Keep API and timing. Pixel art canvas 4 px per art pixel, pixelated: deep violet night, sky 5 hard bands #1b0f2e top to #2d1442 horizon, twinkling stars, big moon (#ffd27a #f2b84b craters) upper right, haunted house silhouette (#0e0718) on hill with 3 lit windows (#ffb347) flicker, graveyard fence 4 tombstones, 3 pumpkins flickering faces.

### L2: Party and characters

Animated pixel art steps: party lanterns (orange violet green) swinging top; 3 dancing skeletons (2 frame 4 fps bone #d4ccb4); witch on broom crossing moon every 7 s; 3 bats flapping looping paths; 2 ghosts bobbing behind tombstones; bubbling cauldron green #7dff9a bubbles. String arrays in sprites.ts.

### L3: Progress bar with running skeleton

Bar frame (4 px #2a0f3a border 2 px lighter top edge), inside EMPTY transparent. Small pixel skeleton (12 x 16 art pixels 2 px each, 4 frame run 10 fps) runs from left to progress position smoothly, dust puffs behind feet. At 100 percent jumps and waves. Percentage label under bar.

### L4: Text

Same text cycle ("Loading Hauntify!" 1.8 s, then "The walls are listening..." and "They know you're here." alternating, then "Tap to enter"), in open sky above bar, 16 px Silkscreen #ffd9a0 with 2 px #2a0f3a outline.

### L5: Spooky sprites

Keep popping erasing sprites but max 2 at once, only empty sky.

### L6: Interface quality bar

Pixel perfect, only Silkscreen, steps() motion, no blur, no rounded corners, no glass, no soft shadows, no emoji.
