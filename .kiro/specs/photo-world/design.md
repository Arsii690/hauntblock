# Design: Photo World

## Overview

Photo world turns any photo into an explorable 3D block world in Hauntblock's stitched-block look. The player chooses a photo (take, choose or use the live filter's last capture), watches it transform into perspective-fitted terrain blocks with palette-graded colours, walks through the world in first person, builds and unpicks blocks, knocks out pieces of the terrain to reveal the glowing Hollow, and meets shy candle ghosts that wander and flee.

The system reuses the BlockWorld, raycast, placement, BlocksMesh, block textures, UnpickEffect, the existing HUD style rules, the live filter's palette grade, and the depth worker. It extends the depth worker with a still-image request, adds pure world-building functions in src/world/, renders terrain as one InstancedMesh separate from player blocks, and runs first-person movement with joystick, keyboard, drag look and optional tilt.

## Architecture

Photo world is a new mode in src/modes/photo-world.ts. The home screen's "Photo world" button opens a photo input panel; when a photo is chosen, the depth worker produces depth data, pure functions in src/world/ build the terrain, and startPhotoWorld creates the scene and starts the render loop. The mode uses one WebGLRenderer shared with Build anywhere and the live filter.

Terrain is an InstancedMesh separate from the player's BlockWorld. Player blocks use the existing BlocksMesh and count toward the 3,000-block limit. Terrain blocks do not. The player can knock out terrain blocks (hide them with the unpick effect and show the Hollow through the hole) and undo restores them. Undo keeps one shared history for player block changes and knocked-out terrain blocks.

## Photo input panel

### src/ui/hud.ts changes

Add onPhotoWorld to HudHandlers. When called, it shows a photo input panel (a centred panel with three large buttons: "Take a photo", "Choose a photo" and "Use last capture", plus a close icon in the top right). The panel has pointer-events: auto and uses the same panel styles as the home screen (background #3A2418, 3 px solid #5C3A26 border, border-radius 16 px).

Each photo button is a <label class="btn"> holding the visible text and a visually hidden <input type="file"> (accept="image/*", plus capture="environment" for Take a photo). After reading input.files[0], set input.value = ''.

### onPhotoChosen

Wrap decoding in try/catch; on failure show "Could not open that photo." and keep the panel open. Decode through an image element, which applies EXIF orientation in current Chrome, Safari and Firefox: const url = URL.createObjectURL(source); const img = new Image(); img.src = url; await img.decode(); draw img scaled into the 1024 px canvas; URL.revokeObjectURL(url).

The close icon is a small button (32 by 32 px) with an X drawn in code as an inline SVG, positioned in the top right of the panel. Closing without a photo calls onPhotoWorldCancel(), which returns to the home screen.

When a photo is chosen (a file from "Take a photo" or "Choose a photo", or the last capture Blob from "Use last capture"), call onPhotoChosen(source: Blob | File).

"Use last capture": a real button that calls onUseLastCapture(). Disabled (opacity 0.5, cursor not-allowed) when the live filter's getLastCapture() returns null.

### src/main.ts changes

Add onPhotoWorld to HudHandlers: shows the photo input panel.

Add onPhotoWorldCancel: hides the panel and calls hud.setMode('home', false).

Add onPhotoChosen(source: Blob | File): decodes the image with createImageBitmap, limits the long side to 1024 px by creating a canvas of the target size and drawing the bitmap scaled, hides the panel, and calls startPhotoWorld(renderer, overlay, imageBitmap, originalImageData, { notice: hud.notice, onHome }).

Decoding steps:

1. `const bitmap = await createImageBitmap(source);`
2. Compute target size: `const longSide = Math.max(bitmap.width, bitmap.height); const scale = longSide > 1024 ? 1024 / longSide : 1;` `const targetW = Math.round(bitmap.width * scale); const targetH = Math.round(bitmap.height * scale);`
3. Create a canvas of targetW by targetH, draw the bitmap scaled: `ctx.drawImage(bitmap, 0, 0, targetW, targetH);`
4. `const imageData = ctx.getImageData(0, 0, targetW, targetH);`
5. `bitmap.close();`
6. Call startPhotoWorld with a new ImageBitmap from the canvas (`await createImageBitmap(canvas)`) and the imageData.

Add onUseLastCapture: imports getLastCapture from src/modes/live-filter.ts; if it returns null, do nothing (the button should be disabled); otherwise call onPhotoChosen(blob).

## Depth worker extension

### src/filter/depth-worker.ts changes

The worker already handles video frames. Extend it with a still-image request:

Request message: `{ kind: 'still', bitmap: ImageBitmap }`

Response message: `{ kind: 'stillDepth', width: number, height: number, data: Uint8Array }` (transfer data.buffer)

Post replies through a typed alias: const post = (msg: unknown, transfer: Transferable[] = []): void => (self as unknown as Worker).postMessage(msg, transfer); then post(reply, [data.buffer]).

Device choice: on the first still request, if the pipeline does not exist yet:
(a) Set adapter to null. If navigator.gpu exists, set adapter = await navigator.gpu.requestAdapter() inside try/catch, and treat a throw as null. Then useGpu = adapter !== null && adapter.features.has('shader-f16').
(b) If useGpu, post { kind: 'loading' }. Create pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { device: 'webgpu', dtype: 'fp16' }), post { kind: 'ready' }, and run it once on the RawImage, all inside one try/catch. If anything in that block throws, do not post 'error'. Call await pipe.dispose() if the pipeline was created (ignore errors from dispose), set the pipeline to null and continue to (c).
(c) If useGpu is false or (b) failed, post { kind: 'loading' }, create the pipeline with { device: 'wasm', dtype: 'q8' }, post { kind: 'ready' }, and run it on the same RawImage. Post { kind: 'error', message } only if this wasm attempt throws.
(d) Keep the RawImage that was made from the OffscreenCanvas before the bitmap was closed, and pass that same RawImage to the wasm retry. The bitmap is already closed and cannot be drawn again.
(e) Do not route the WebGPU attempt through the existing initPipeline() or processFrame() catch blocks, because they post 'error' at once, and photo-world.ts treats the first 'error' as fatal.
(f) Keep whichever pipeline succeeded for later still requests in this worker. Leave the live filter's 'init' and video path unchanged.

Loading notice: same as the live filter. While loading, postMessage({ kind: 'loading' }). When ready, postMessage({ kind: 'ready' }).

Processing: draw the bitmap onto an OffscreenCanvas of the same size, call RawImage.fromCanvas(canvas), close the bitmap, run the pipeline, extract depth.data as a Uint8Array copy, and post { kind: 'stillDepth', width: depth.width, height: depth.height, data }, transferring data.buffer.

Error: postMessage({ kind: 'error', message: string }).

## Pure world-building functions

### src/world/grid-math.ts

```typescript
export interface GridDims {
  readonly cols: number;
  readonly rows: number;
}

export function gridDims(imageW: number, imageH: number, longSide = 96): GridDims;
// Returns { cols, rows } that keep the aspect ratio with the long side at longSide.
// If imageW >= imageH: cols = longSide, rows = Math.round(longSide * imageH / imageW).
// Otherwise: rows = longSide, cols = Math.round(longSide * imageW / imageH).
// If imageW or imageH is not positive or not finite, return { cols: 96, rows: 96 }.

export function cameraFovDeg(dims: GridDims, aspect: number): number;
// three.js PerspectiveCamera.fov is the VERTICAL field of view in degrees, not the horizontal one.
// Returns the smallest vertical fov that shows the whole photo on a screen whose aspect is width / height, for the photo model used by unproject (60 degree horizontal fov).
// photoTanV = tan(30 deg) * rows / cols; tanHalf = Math.max(photoTanV, tan(30 deg) / aspect); return 2 * Math.atan(tanHalf) * 180 / Math.PI.
// If aspect is not positive or not finite, return 60.

export function depthToDistance(d: number): number;
// Returns 1 / (0.12 + 0.88 * d), clamped to 0.9 to 8.
// Strictly decreasing in d: d = 1 (nearest) gives 1, d = 0 (farthest) gives about 8.33, clamped to 8.
// If d is not finite, return 8.

export function unproject(col: number, row: number, dist: number, dims: GridDims): { x: number; y: number; z: number };
// Camera model: the photo was taken from the origin looking down -Z with a horizontal field of view of 60 degrees.
// The cell at (col, row) corresponds to a normalised device coordinate:
// ndcX = (col + 0.5) / cols * 2 - 1; ndcY = 1 - (row + 0.5) / rows * 2 (note the Y flip: row 0 is the top of the image, ndc +1 is the top).
// The horizontal half-angle is 30 degrees; the vertical half-angle is atan(tan(30 deg) / aspect), where aspect = cols / rows.
// The view ray direction (unnormalised) is (tan(hAngle) * ndcX, tan(vAngle) * ndcY, -1).
// The 3D point is origin + ray * dist = ray * dist (origin is 0, 0, 0).
// Return the normalised ray times dist.
// If dist is not positive or not finite, return { x: 0, y: 0, z: 0 }.

export function cellFootprint(col: number, row: number, dist: number, dims: GridDims): { width: number; height: number };
// The cell's footprint at distance dist: the width and height in metres of a quad at that distance that projects to one cell.
// cellSize in NDC = 2 / cols (horizontal), 2 / rows (vertical).
// width = 2 * dist * tan(hAngle) * cellSize / 2 = dist * tan(30 deg) * 2 / cols.
// height = 2 * dist * tan(vAngle) * cellSize / 2 = dist * tan(vAngle) * 2 / rows.
// If dist is not positive or not finite, return { width: 0.1, height: 0.1 }.
```

### src/world/palette-grade.ts

```typescript
export interface RGB {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export const PALETTE: readonly RGB[] = [
  { r: 0.055, g: 0.043, b: 0.086 }, // void black #0E0B16
  { r: 0.110, g: 0.082, b: 0.157 }, // crypt shadow #1C1528
  { r: 0.168, g: 0.129, b: 0.251 }, // deep violet #2B2140
  { r: 0.239, g: 0.192, b: 0.341 }, // dusk violet #3D3157
  { r: 0.341, g: 0.290, b: 0.447 }, // fog violet #574A72
  { r: 0.478, g: 0.431, b: 0.576 }, // mist lilac #7A6E93
  { r: 0.651, g: 0.624, b: 0.722 }, // pale ash #A69FB8
  { r: 0.902, g: 0.874, b: 0.816 }, // bone white #E6DFD0
  { r: 0.227, g: 0.141, b: 0.094 }, // rotten wood dark #3A2418
  { r: 0.361, g: 0.227, b: 0.149 }, // old wood #5C3A26
  { r: 0.541, g: 0.353, b: 0.231 }, // plank #8A5A3B
  { r: 0.725, g: 0.541, b: 0.369 }, // light plank #B98A5E
  { r: 0.925, g: 0.827, b: 0.659 }, // candle wax #EBD3A8
  { r: 0.949, g: 0.549, b: 0.157 }, // pumpkin orange #F28C28
  { r: 1.000, g: 0.710, b: 0.278 }, // lantern glow #FFB547
  { r: 1.000, g: 0.945, b: 0.757 }, // flame core #FFF1C1
  { r: 0.184, g: 0.310, b: 0.290 }, // grave moss dark #2F4F4A
  { r: 0.310, g: 0.478, b: 0.416 }, // grave moss #4F7A6A
  { r: 0.498, g: 0.722, b: 0.608 }, // lichen #7FB39B
  { r: 0.122, g: 0.686, b: 0.525 }, // ectoplasm mid #1FAF86
  { r: 0.302, g: 1.000, b: 0.765 }, // ectoplasm bright #4DFFC3
  { r: 0.557, g: 0.173, b: 0.282 }, // crimson stain #8E2C48
  { r: 0.761, g: 0.294, b: 0.416 }, // rose glow #C24B6A
  { r: 0.431, g: 0.776, b: 1.000 }, // spirit blue #6EC6FF
];

export function nearestPaletteIndex(r: number, g: number, b: number): number;
// Returns the index of the palette entry with the smallest Euclidean RGB distance.
// Distance = sqrt((r2 - r1)^2 + (g2 - g1)^2 + (b2 - b1)^2).
// If there is a tie, return the first tied index.

export function gradeColor(r: number, g: number, b: number, strength: number): RGB;
// Mix from (r, g, b) toward the nearest palette colour by strength (0 to 1).
// Let i = nearestPaletteIndex(r, g, b); p = PALETTE[i].
// Return { r: r + (p.r - r) * strength, g: g + (p.g - g) * strength, b: b + (p.b - b) * strength }.
```

### src/world/terrain-builder.ts

```typescript
import { GridDims } from './grid-math';
import { RGB } from './palette-grade';

export interface TerrainBlock {
  readonly position: { x: number; y: number; z: number };
  readonly size: { x: number; y: number; z: number };
  readonly color: RGB;
  readonly cellIndex: number; // col + row * cols, for identifying this block
}

export function buildTerrain(
  imageData: ImageData,
  depthData: Uint8Array,
  depthWidth: number,
  depthHeight: number,
  dims: GridDims
): TerrainBlock[];
// Steps:
// 1. For each cell (col, row), sample the photo colour and depth:
//    - Photo colour: average of all pixels in the cell's region. The cell spans from col / cols * imageW to (col + 1) / cols * imageW (and row for height). Take the floor and ceil of those bounds and loop over all pixels inside, averaging their r, g, b from imageData.data (RGBA, 0 to 255).
//    - Depth: average of all depth pixels in the corresponding region of depthData (the depth map may have a different size than the image; map the cell bounds proportionally). depthData is 0 to 255, with 255 nearest. Convert to 0 to 1 by dividing by 255.
// 2. Convert depth to distance: dist = depthToDistance(d).
// 3. Unproject: position = unproject(col, row, dist, dims).
// 4. Footprint: { width, height } = cellFootprint(col, row, dist, dims).
// 5. Depth gap: for each cell, find the farthest neighbour (the 8 adjacent cells, only those inside the grid) and compute the gap in Z (the absolute difference of their Z positions). The block's depth is max(width, maxGap). If a cell has no neighbours (single-cell grid), depth = width.
// 6. Grade the colour: gradeColor(r / 255, g / 255, b / 255, 0.35).
// 7. Return { position, size: { x: width, y: height, z: depth }, color, cellIndex: col + row * cols }.

export function revealOrder(blocks: readonly TerrainBlock[]): number[];
// Returns the indices of blocks sorted by distance from the origin, nearest first (distance = sqrt(x*x + y*y + z*z) of position).
```

## Rendering

### src/scene/terrain-mesh.ts

```typescript
import { InstancedMesh, BoxGeometry, MeshStandardMaterial, Color, Matrix4, Vector3, Quaternion } from 'three';
import { TerrainBlock } from '../world/terrain-builder';

export class TerrainMesh {
  readonly mesh: InstancedMesh;
  private readonly blocks: TerrainBlock[];
  private readonly hidden: Set<number>; // cellIndex of hidden blocks

  constructor(blocks: TerrainBlock[], material: MeshStandardMaterial);
  // Create an InstancedMesh with BoxGeometry(1, 1, 1) (scaled per instance), the given material, and capacity blocks.length.
  // Set frustumCulled = false.
  // For each block, compute its instance matrix: a translation to position, a rotation so the block faces the origin (the block's local -Z points toward the origin), and a scale of size. Set the matrix with setMatrixAt(i, matrix). Set the colour with setColorAt(i, new Color(block.color.r, block.color.g, block.color.b)).
  // mesh.count = blocks.length. instanceMatrix.needsUpdate = true; if instanceColor exists, instanceColor.needsUpdate = true.
  // The rotation: the block's local -Z should point toward the origin, and local Y should stay roughly up. forward = unit(-position) (from the block toward the origin). up = (0, 1, 0). right = cross(up, forward) normalised (or (1, 0, 0) if the cross is near zero). up2 = cross(forward, right). The rotation matrix is [right, up2, forward] in columns. Use Quaternion.setFromRotationMatrix.

  hide(cellIndex: number): void;
  // Add cellIndex to hidden. Find the block with this cellIndex and set its scale to 0 by updating its matrix. instanceMatrix.needsUpdate = true.

  show(cellIndex: number): void;
  // Remove cellIndex from hidden. Find the block with this cellIndex and restore its scale to size. instanceMatrix.needsUpdate = true.

  isHidden(cellIndex: number): boolean;
  // Returns hidden.has(cellIndex).

  raycast(ray, maxDistance): { block: TerrainBlock; distance: number } | null;
  // For each block that is not hidden, test the ray against its oriented box (position, size, rotation). Return the nearest hit within maxDistance, or null.
  // Use a simple ray-box intersection in the block's local space: transform the ray origin and direction by the inverse of the block's matrix, test against an axis-aligned box of size, transform the hit point back.
}
```

### src/scene/neutral-texture.ts

```typescript
import { CanvasTexture, SRGBColorSpace } from 'three';

export function createNeutralTexture(random: () => number): CanvasTexture;
// A 256 by 256 canvas drawn in code: fill #A69FB8 (pale ash), add gentle grain (small dots slightly lighter or darker, placed with random), darken the edges with a gradient, and draw a dashed stitched thread line in #4DFFC3 (ectoplasm green) about 18 px inside each edge. Same approach as createBlockMaterials in src/scene/block-textures.ts, but with a neutral colour and ectoplasm thread. Use new CanvasTexture(canvas) with colorSpace = SRGBColorSpace, and keep the default mipmaps and filters.
```

### src/scene/hollow.ts

```typescript
import { Mesh, SphereGeometry, ShaderMaterial, BackSide, Points, BufferGeometry, Float32BufferAttribute, PointsMaterial } from 'three';

export function createHollow(random: () => number): { sphere: Mesh; specks: Points };
// sphere: a large inside-out sphere (SphereGeometry(50, 32, 32) with side: BackSide) using a ShaderMaterial with a vertical gradient from deep violet #2B2140 at the bottom to a slightly lighter violet at the top, with an emissive glow. Vertex shader passes vPosition = position. Fragment shader uses vPosition.y to interpolate between two colours: bottom = vec3(0.168, 0.129, 0.251), top = vec3(0.239, 0.192, 0.341), mix by smoothstep(-50, 50, vPosition.y). The shader also adds an emissive term: mix the colour with vec3(0.3, 0.2, 0.4) by 0.3. gl_FragColor = vec4(finalColor, 1.0).
// specks: PointsMaterial({ color: '#7A6E93', size: 2, sizeAttenuation: false, transparent: true, opacity: 0.6, fog: false, depthWrite: false }); place the 500 points in a shell between radius 20 and 45 (inside the 50 m sphere, behind the terrain).
```

### src/scene/atmosphere.ts

```typescript
import { Scene, Fog, HemisphereLight, PointLight } from 'three';

export function addAtmosphere(scene: Scene): { lantern: PointLight };
// Fog: scene.fog = new Fog('#2B2140', 2, 8). The fog colour matches the Hollow's deep violet.
// HemisphereLight: colour #E6DFD0 (bone white), ground colour #2B2140 (deep violet), intensity 0.6.
// PointLight (lantern): colour #FFB547 (lantern glow), intensity 1.2, distance 5, decay 2. It follows the player: set its position in the render loop. Return the lantern so the mode can update its position.
```

### Dust specks

Create a Points object with a few hundred random positions in the view area (a box from -4 to 4 on X, 0 to 3 on Y, -4 to 4 on Z) using BufferGeometry and Float32BufferAttribute for positions, and a PointsMaterial({ color: '#7A6E93', size: 0.01, transparent: true, opacity: 0.4 }). In the render loop, offset each point's Y by sin(time * 0.5 + pointIndex) * 0.001 to create a slow drifting effect (unless reduced motion is on).

## Reveal wave

The reveal wave is an opening animation where terrain blocks grow from scale 0 to 1 in revealOrder over about 3 seconds, with a thread-gold flash running through the seams like the Stitching.

Implementation:

1. At start, set all terrain blocks to scale 0 by updating their matrices. Set a startTime.
2. In the render loop, compute elapsed = nowMs - startTime. If elapsed >= 3000, the reveal is done.
3. For each block in revealOrder, compute its reveal time: revealTime = (index / blocks.length) * 3000. If elapsed >= revealTime, set its scale to min(1, (elapsed - revealTime) / 200). Update the matrix. instanceMatrix.needsUpdate = true.
4. The thread-gold flash: for blocks currently growing (scale between 0 and 1), brighten their colour by mixing with #FFF1C1 (flame core) by (1 - scale) * 0.5. Update with setColorAt. instanceColor.needsUpdate = true.
5. When the reveal is done, restore all colours to their graded values and stop updating.
6. If reduced motion is on, skip the reveal: set all scales to 1 at once.

## First-person movement and looking

### src/modes/photo-world.ts structure

```typescript
export interface PhotoWorldHooks {
  notice(text: string): void;
  onHome(): void;
}

export function startPhotoWorld(
  renderer: WebGLRenderer,
  overlay: HTMLElement,
  imageBitmap: ImageBitmap,
  imageData: ImageData,
  hooks: PhotoWorldHooks
): () => void;
// Requests depth from the depth worker, builds the terrain, creates the scene, starts the render loop and returns a stop function that stops the worker, calls renderer.setAnimationLoop(null), disposes the scene and returns to the home screen.
```

Steps:

1. At the start of startPhotoWorld, before requesting depth, call renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)) and renderer.setSize(window.innerWidth, window.innerHeight). main.ts never sizes the shared renderer; Build anywhere and the live filter each size it themselves. Then call renderer.setClearColor('#0E0B16', 1) and renderer.clear(), so the screen is void black, not the white page, while the depth model downloads and runs.
2. Add a window resize listener: It fires when the phone rotates and when the iOS Safari toolbar shows or hides. It calls renderer.setSize(window.innerWidth, window.innerHeight). Once the camera exists, it also sets camera.aspect = window.innerWidth / window.innerHeight, recomputes camera.fov with cameraFovDeg(dims, camera.aspect), and calls camera.updateProjectionMatrix().
3. Create the depth worker (new Worker(new URL('../filter/depth-worker.ts', import.meta.url), { type: 'module' })).
4. Send { kind: 'still', bitmap: imageBitmap } to the worker using worker.postMessage({ kind: 'still', bitmap: imageBitmap }, [imageBitmap]). On { kind: 'loading' }, call hooks.notice('Downloading the depth model'). On { kind: 'ready' }, call hooks.notice('Reading depth'). On { kind: 'stillDepth' }, call hooks.notice('Building the world') and proceed. Terminate the worker as soon as stillDepth or error arrives. On { kind: 'error' }, call hooks.notice(message), call hooks.onHome() after 2 seconds, remove the resize listener, call renderer.setClearColor(0x000000, 0), and return a no-op stop function.
3. Call buildTerrain(imageData, depthData, depthWidth, depthHeight, gridDims(imageData.width, imageData.height)). Clear the notice once the terrain is built.
4. Create the scene: PerspectiveCamera(cameraFovDeg(dims, window.innerWidth / window.innerHeight), window.innerWidth / window.innerHeight, 0.01, 100) at (0, 0, 0) (the photo's viewpoint). Here dims is the GridDims passed to buildTerrain in step 3. Scene with no background (the Hollow sphere is the background). createNeutralTexture(Math.random), new MeshStandardMaterial({ map, roughness: 0.85 }), TerrainMesh(blocks, material), createHollow(Math.random), addAtmosphere(scene), dust specks, and four ghosts (see Ghosts section).
5. Add the terrain mesh, the Hollow sphere and specks, the dust specks and the ghosts to the scene.
6. Create the player's BlockWorld, BlocksMesh with the existing createBlockMaterials(Math.random), UnpickEffect, and add blocks.group and effect.object to the scene.
7. Set up input: drag for look (see Looking), joystick (see Moving), keyboard (see Moving), tilt (see Looking), tap for build/unpick (see Building and unpicking).
8. Render loop: renderer.setAnimationLoop(time => { update reveal wave; update ghosts; update dust specks drift; update lantern position; update unpick effect; renderer.render(scene, camera); }).
9. The stop function: terminate the worker if it still exists, renderer.setAnimationLoop(null), dispose the scene (geometries, materials, textures), remove the resize listener, call renderer.setClearColor(0x000000, 0), and call hooks.onHome().

## Looking

Drag on empty screen rotates yaw and pitch. Pitch is clamped to plus or minus 80 degrees. Drag adds a yaw offset to the base yaw (from tilt or 0).

Track one look pointer by pointerId. Photo world never uses isPrimary. When Photo world starts, set renderer.domElement.style.touchAction = 'none', and have the stop function set it back to ''. Without this, the browser turns a touch drag into a page pan or pinch zoom and cancels the pointer. On canvas pointerdown, if lookId is null: lookId = e.pointerId; lastX = downX = e.clientX; lastY = downY = e.clientY; downTime = performance.now(); renderer.domElement.setPointerCapture(e.pointerId). Ignore a pointerdown while lookId is set. On pointermove, only if e.pointerId === lookId: dx = e.clientX - lastX; dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY; yaw -= dx * 0.003; pitch = clamp(pitch - dy * 0.003, -80 * Math.PI / 180, 80 * Math.PI / 180). On pointerup, pointercancel or lostpointercapture with e.pointerId === lookId, set lookId = null. yaw is the same value that the tilt formula calls dragYawOffset.

Tilt to look: when the "Tilt to look" toggle is tapped, on iOS call DeviceOrientationEvent.requestPermission() first (it returns a promise that resolves to 'granted' or 'denied'). In the Tilt toggle click handler, before any await, call (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> }).requestPermission?.(); set aria-pressed true and add the listener only after 'granted' (or when the method is undefined, as on Android); on 'denied' or a rejection show 'Tilt needs motion access' and keep the toggle off. If permission is granted or not needed (non-iOS), listen to 'deviceorientation' events. The device orientation to camera rotation conversion is a pure function deviceOrientationToQuaternion(alpha, beta, gamma, screenOrientation) that returns a unit quaternion. This quaternion is the base rotation; drag adds a yaw offset on top. If tilt is off, the base rotation is a quaternion from yaw = 0, pitch = 0. On the first event after enabling tilt set headingOffset = currentYaw - yawOf(base), yawOf(q) = atan2(-f.x, -f.z) with f = (0, 0, -1) rotated by q; camera.quaternion = quatY(headingOffset + dragYawOffset) * base. screenOrientation = screen.orientation?.angle ?? 0, normalised to 0..359.

The camera's quaternion is set each frame: if tilt is on, baseQuat = deviceOrientationToQuaternion(...); yawQuat = quaternion from axis (0, 1, 0) and angle dragYawOffset; camera.quaternion.multiplyQuaternions(yawQuat, baseQuat). If tilt is off, camera.quaternion.setFromEuler(new Euler(pitch, yaw, 0, 'YXZ')).

### src/world/device-orientation.ts

```typescript
export function deviceOrientationToQuaternion(
  alpha: number,
  beta: number,
  gamma: number,
  screenOrientation: number
): { x: number; y: number; z: number; w: number };
// Converts device orientation (in degrees) to a camera rotation quaternion.
// alpha: rotation around Z (0 to 360, 0 is north).
// beta: rotation around X (-180 to 180, 0 is flat).
// gamma: rotation around Y (-90 to 90, 0 is upright).
// screenOrientation: window.screen.orientation.angle (0, 90, 180, 270) or 0 if unavailable.
// Convert to radians b = beta, a = alpha, g = gamma, o = screenOrientation. q = eulerYXZ(x = b, y = a, z = -g) using c1 = cos(x/2), c2 = cos(y/2), c3 = cos(z/2), s1..s3 the sines: qx = s1c2c3 + c1s2s3, qy = c1s2c3 - s1c2s3, qz = c1c2s3 - s1s2c3, qw = c1c2c3 + s1s2s3. Then q = q * (-sqrt(0.5), 0, 0, sqrt(0.5)), then q = q * (0, 0, sin(-o/2), cos(-o/2)). Return it normalised. Null alpha, beta or gamma means no data: keep the previous quaternion.
// Tests: (0, 90, 0, 0) gives (0, 0, 0, 1) and (0, 0, 0, 0) gives (-0.70711, 0, 0, 0.70711) within 1e-5 (up to overall sign), plus a property comparing against three.js Euler/Quaternion for random inputs.
```

## Moving

Joystick: a 120 px circle in the bottom left, 16 px from the bottom and left edges (plus safe-area-inset-bottom and safe-area-inset-left). The joystick has a fixed outer ring (border 3 px solid #4DFFC3, background rgba(43, 33, 64, 0.5)) and a draggable inner stick (a 48 px circle, background #4DFFC3, opacity 0.8). The stick follows the touch within the ring; when released it springs back to the centre. Dead zone 0.15 (no movement if the stick's normalised distance from centre is below 0.15).

Listen for pointerdown on the 120 px ring, not only on the 48 px stick, so a press anywhere inside the ring starts the drag and moves the stick to that point. On pointerdown, ignore the event if a joystick drag is already active or if e.button is not 0. Otherwise:
- call ring.setPointerCapture(e.pointerId);
- store joyId = e.pointerId;
- set stick.style.transition = 'none';
- update the stick and (joyX, joyY) from this first point.

Handle pointermove only when e.pointerId equals joyId: compute the offset from the ring's centre, clamp it to the ring's radius, then set the stick's transform (translate(offsetX, offsetY)) and (joyX, joyY).

End the drag on pointerup, pointercancel or lostpointercapture for joyId:
- clear joyId;
- set (joyX, joyY) = (0, 0);
- set stick.style.transition = 'transform 0.2s ease-out' ('none' when reduced motion is on);
- move the stick back to the centre.

Set this transition only on release, never in the stylesheet, so the stick does not trail the finger or cursor during a drag.

The "Run" button uses the same pattern. On pointerdown, call setPointerCapture(e.pointerId) and set run = true. On pointerup, pointercancel or lostpointercapture, set run = false.

On window blur, and when document.visibilityState becomes 'hidden', end any joystick drag (joystick back to (0, 0)), set run = false and clear every key flag (W, A, S, D, Shift).

The joystick's output is a normalised vector (joyX, joyY) in [-1, 1], where joyX is the horizontal offset (right is positive) and joyY is the vertical offset (down is positive, so forward is positive). If the distance from centre is below 0.15, (joyX, joyY) = (0, 0).

Movement direction: in the render loop, compute the camera's forward (camera looks down -Z in local space; extract the forward vector from the camera's matrix: forward = (-matrix[8], 0, -matrix[10]) normalised, with Y forced to 0 so movement stays horizontal) and right (cross((0, 1, 0), forward) normalised). moveDir = right * joyX - forward * joyY (note the minus: joyY positive is forward). If the "Run" button is held, speed = 3.2; otherwise speed = 1.4. velocity = moveDir * speed * deltaTime.

Keyboard: on keydown, set a flag for the key (use e.code: KeyW, KeyA, KeyS, KeyD, ShiftLeft, ShiftRight). Ignore events whose target is an input. On keyup, clear the flag. Each frame, if W: keyY = -1; if S: keyY = 1; if A: keyX = -1; if D: keyX = 1. Combine with the joystick: moveX = keyX || joyX; moveY = keyY || joyY. Use the same movement direction logic. Shift sets the run flag. Clear all flags on window blur and when document.visibilityState becomes 'hidden'. stop removes the listeners.

Collision: before moving, check if the new position is valid. For each terrain block that is not hidden, if the distance from the new position to the block's bounding box is less than 0.3 m, the move is blocked, unless the move does not reduce the distance to the nearest box, so the player can never be stuck. Use a simple spatial hash: divide the terrain into a grid of 1 m cells, store which terrain blocks overlap each cell, and query only nearby cells. Also clamp the player's position to a box from (-4, 0, -4) to (4, 0, 4) (or the bounds of the terrain, whichever is larger in Z).

### src/world/collision.ts

```typescript
import { TerrainBlock } from './terrain-builder';

export interface SpatialHash {
  query(x: number, z: number): TerrainBlock[];
}

export function buildSpatialHash(blocks: readonly TerrainBlock[]): SpatialHash;
// Divide space into 1 m cells. For each block, compute which cells it overlaps (from position - size/2 to position + size/2, divided by 1 and floored) and add the block to those cells. Return an object with a query(x, z) method that returns all blocks in the cell containing (x, z) and the 8 adjacent cells.

export function distanceToBox(point: { x: number; y: number; z: number }, block: TerrainBlock): number;
// Measure against the block's rotated box (transform the point into the block's local frame), or an axis-aligned box that encloses the rotated box.
// Returns the distance from point to the block's bounding box. If point is inside the box, return 0.
```

## Building and unpicking in Photo world

A short tap (under 300 ms, under 6 px) acts with the current tool, aimed through the tap point. Raycast both the player's blocks (existing raycastBlocks) and the terrain (TerrainMesh.raycast). The closer hit is chosen. Build places the selected type in the BlockWorld cell on the hit surface (existing cellOnSurface or cellOnFace). Unpick on a player block removes it with the existing thread animation. Unpick on a terrain block calls TerrainMesh.hide(cellIndex), starts the unpick effect at the block's position, and shows the notice "You opened the Hollow." the first time (use a boolean flag firstKnockOut; check it, show the notice, set it to false).

The short tap uses the look pointer. On pointerup with e.pointerId === lookId, it is a tap if performance.now() - downTime < 300 and the distance from (downX, downY) is under 6 px. Do not copy the isPrimary checks from viewer.ts.

pointercancel only resets the tap tracking. It is never a tap, and it never builds, unpicks or spins a ghost; its clientX and clientY are 0. Do not add lostpointercapture handlers: with touch, lostpointercapture fires right after every pointerup, so handling it like pointerup would run a tap twice.

Raycasting: use the existing raycastBlocks(camera.position, ray direction from the tap point, 20, cell => world.get(cell) !== null) for player blocks. For terrain, call terrainMesh.raycast(ray, 20). If both return a hit, choose the one with the smaller distance.

The ray direction from a tap point: use a Raycaster: raycaster.setFromCamera(ndc, camera), where ndc = { x: (tapX / window.innerWidth) * 2 - 1, y: -(tapY / window.innerHeight) * 2 + 1 }. The ray is raycaster.ray.

Undo: main.ts keeps a shared undo history. Each change (player block place/remove, terrain knock-out) is recorded as a step. A step is a discriminated union: { kind: 'player', changes: Change[] } (the existing BlockWorld undo step) or { kind: 'terrain', cellIndex: number, wasHidden: boolean }. Undo restores the last step: if 'player', apply the existing world.undo() logic (but without calling world.undo, which records nothing; instead, manually revert the changes). If 'terrain', call terrainMesh.show(cellIndex) if wasHidden was false, or terrainMesh.hide(cellIndex) if wasHidden was true.

Actually, it is simpler to keep the undo history in the PhotoWorld mode, not in main.ts. The mode's undo button calls a local undo() function that handles both player block changes and terrain knock-outs. The existing BlockWorld.undo() is not called; instead, the mode tracks all changes itself and applies them in reverse.

Revised: the mode keeps a local undo history. Each step is { playerChanges: Change[] | null, terrainCellIndex: number | null, terrainWasHidden: boolean }. Place and remove record playerChanges with the before and after values (place: before = null, after = type; remove: before = type, after = null). Knock out records terrainCellIndex and terrainWasHidden = false. Undo reverses the last step: if playerChanges exists, apply each change by setting the cell back to its before value (null means empty). If terrainCellIndex exists, call terrainMesh.show(cellIndex).

Clear: removes all player blocks and records one undo step. Terrain blocks are not affected by Clear.

## Ghosts

A ghost is a Group containing:

1. Body: a MeshStandardMaterial({ color: '#7A6E93', transparent: true, opacity: 0.7 }) on a SphereGeometry(0.15, 16, 16) stretched vertically (scale (1, 1.5, 1)).
2. Eyes: two MeshStandardMaterial({ color: '#FFB547', emissive: '#FFB547', emissiveIntensity: 1 }) on BoxGeometry(0.04, 0.06, 0.02) for the left eye and BoxGeometry(0.03, 0.05, 0.02) for the right eye, positioned at (x: -0.06, y: 0.1, z: 0.14) and (x: 0.05, y: 0.08, z: 0.14).
3. Candle: a MeshStandardMaterial({ color: '#EBD3A8' }) on a CylinderGeometry(0.02, 0.025, 0.12, 8) positioned at (x: 0.02, y: 0.25, z: 0), rotated slightly (z: 0.1 radians).
4. Flame: a Sprite with a SpriteMaterial({ map: a small canvas (32 by 32 px) with a radial gradient from #FFF1C1 (centre) to transparent, colorSpace = SRGBColorSpace, transparent: true, blending: AdditiveBlending, depthWrite: false }) positioned at (x: 0.02, y: 0.32, z: 0), scale 0.08. Spin with a plain rotation in the render loop; do not import a tween library.

Four ghosts, each in a random starting position in the free space in front of the terrain (a box from -3 to 3 on X, 0.5 to 2.5 on Y, -3 to 1 on Z, excluding positions closer than 0.5 m to any terrain block).

Each ghost has a state: { mode: 'wander' | 'flee', target: { x, y, z } | null, bobOffset: number }. bobOffset is a phase offset for the bobbing animation.

Each frame:

1. If mode is 'wander' and (target is null or the ghost is within 0.1 m of target), call chooseWanderTarget(ghost.position, terrainBlocks) to pick a new target. chooseWanderTarget returns a random point in the free space.
2. If the player is within 1.2 m of the ghost, set mode = 'flee' and target = fleeDirection(ghost.position, player.position, terrainBlocks). fleeDirection returns a point away from the player, inside the free space.
3. If mode is 'flee' and the player is farther than 2 m, set mode = 'wander' and target = null.
4. Move the ghost toward target at 0.8 m/s (wander) or 1.5 m/s (flee). velocity = unit(target - ghost.position) * speed * deltaTime. Clamp to the target (do not overshoot).
5. Bob: ghost.position.y += sin(time * 2 + bobOffset) * 0.02 (unless reduced motion is on).
6. If the ghost is tapped (the ray intersects the ghost's bounding sphere, radius 0.2 m), show "Boo! (it is shy)" and spin the ghost once with a simple rotation animation (rotate around Y by 2 * Math.PI over 0.5 seconds).

### src/world/ghost-ai.ts

```typescript
import { TerrainBlock } from './terrain-builder';

export function chooseWanderTarget(
  position: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[],
  random: () => number
): { x: number; y: number; z: number };
// Returns a random point in the free space (a box from -3 to 3 on X, 0.5 to 2.5 on Y, -3 to 1 on Z, at least 0.5 m from any terrain block). Try up to 50 random points; if none are valid, return position.

export function fleeDirection(
  position: { x: number; y: number; z: number },
  player: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[],
  random: () => number
): { x: number; y: number; z: number };
// Returns a point away from the player, inside the free space. Direction = unit(position - player). Try points at distance 1.5 m in that direction, then randomise slightly (up to 0.5 m offset) and check if the point is in the free space. If valid, return it. If no valid point is found after 10 tries, return position.

export function isInFreeSpace(
  point: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[]
): boolean;
// Returns true if point is inside the box (-3 to 3, 0.5 to 2.5, -3 to 1) and at least 0.5 m from every terrain block.
```

## HUD in Photo world

### src/ui/hud.ts changes

Add 'photoWorld' to the mode type. The setMode signature becomes setMode(mode: 'home' | 'viewer' | 'filter' | 'photoWorld', ignored: boolean).

What 'photoWorld' shows: Thread Shelf, Build/Unpick toggle, Undo, Clear (player blocks only), Home, "Save picture" (downloads hauntblock-world.png, same as the live filter's Capture), the joystick, the "Run" button, the "Tilt to look" toggle, and the notice line.

HudHandlers gains onSavePicture (same as the live filter's Capture, but in Photo world).

Joystick and "Run" button are built in hud.ts and shown only in 'photoWorld'. The "Tilt to look" toggle is a small button (at least 48 by 48 px) near the top right, with the text "Tilt to look" and a toggle state (aria-pressed). When tapped, it calls onTiltToggle(enabled: boolean).

Styles: the joystick and buttons follow the same rules as the rest of the HUD (at least 48 by 48 px, background #2B2140, 2 px solid #4DFFC3 border, text #E6DFD0, border-radius 24 px). The joystick ring and stick, the Run button and the Tilt to look toggle have touch-action: none, user-select: none, -webkit-user-select: none, -webkit-touch-callout: none and pointer-events: auto. pointer-events: auto is needed because #overlay has pointer-events: none and children inherit it. hud.css adds html, body { overscroll-behavior: none; } so that a drag starting on a HUD button cannot trigger pull-to-refresh on Android Chrome.

## Testing strategy

Write Vitest unit tests and fast-check property tests (200 runs each) for every exported function in src/world/grid-math.ts, src/world/palette-grade.ts, src/world/terrain-builder.ts, src/world/device-orientation.ts, src/world/collision.ts and src/world/ghost-ai.ts. Name the properties PW1, PW2, etc.

### Properties

**PW1: gridDims keeps the aspect ratio**

For any positive finite imageW and imageH, let { cols, rows } = gridDims(imageW, imageH). Then cols / rows is approximately equal to imageW / imageH (within 1 / longSide, because of rounding).

**PW2: depthToDistance is strictly decreasing**

For any two depths d1 and d2 in [0, 1] where d1 < d2, depthToDistance(d1) > depthToDistance(d2).

**PW3: unproject and project are inverses**

For any col, row, dist and dims, let p = unproject(col, row, dist, dims). Projecting p back (ndcX = p.x / p.z / tan(30 deg), ndcY = p.y / p.z / tan(vAngle)) and converting to (col, row) gives approximately the same (col, row) (within 0.01).

**PW4: nearestPaletteIndex always returns a palette index**

For any r, g, b in [0, 1], nearestPaletteIndex(r, g, b) is in [0, PALETTE.length - 1].

**PW5: gradeColor is a linear interpolation**

For any r, g, b in [0, 1] and strength in [0, 1], let result = gradeColor(r, g, b, strength). Then result.r is between r and PALETTE[nearestPaletteIndex(r, g, b)].r (and similarly for g, b).

**PW6: buildTerrain returns one block per cell**

For any imageData, depthData and dims, buildTerrain(imageData, depthData, depthWidth, depthHeight, dims).length === dims.cols * dims.rows.

**PW7: revealOrder is sorted by distance**

For any blocks, let order = revealOrder(blocks). For any two consecutive indices i and i+1 in order, the distance of blocks[order[i]] from the origin is less than or equal to the distance of blocks[order[i+1]].

**PW8: deviceOrientationToQuaternion returns a unit quaternion**

For any alpha, beta, gamma and screenOrientation, let q = deviceOrientationToQuaternion(alpha, beta, gamma, screenOrientation). Then x*x + y*y + z*z + w*w is approximately 1 (within 1e-6).

**PW9: distanceToBox returns 0 for interior points**

For any block and point inside the block's bounding box, distanceToBox(point, block) === 0.

**PW10: distanceToBox is non-negative**

For any block and point, distanceToBox(point, block) >= 0.

**PW11: chooseWanderTarget returns a point in the free space**

For any position and terrainBlocks, let target = chooseWanderTarget(position, terrainBlocks, random). Then isInFreeSpace(target, terrainBlocks) is true (or target === position if no valid point was found).

**PW12: fleeDirection returns a point away from the player**

For any position, player and terrainBlocks, let target = fleeDirection(position, player, terrainBlocks, random). Then the dot product of (target - position) and (position - player) is non-negative (the target is in the same direction as fleeing) or target === position.

**PW13: cameraFovDeg shows the whole photo with no spare margin**

For any integers cols and rows in [24, 96] and any aspect in [0.3, 3], let t = tan(cameraFovDeg({ cols, rows }, aspect) * Math.PI / 360), ex = tan(30 deg) / (t * aspect) and ey = tan(30 deg) * rows / cols / t. Then ex <= 1 + 1e-9, ey <= 1 + 1e-9, and Math.max(ex, ey) equals 1 within 1e-9.

Unit tests for cameraFovDeg:

- cameraFovDeg({ cols: 96, rows: 72 }, 16 / 9) is 46.83, within 0.01.
- cameraFovDeg({ cols: 96, rows: 72 }, 411 / 914) is 104.17, within 0.01.
- cameraFovDeg({ cols: 96, rows: 72 }, 0) is 60.

## Notices

| Case | Text |
|------|------|
| Depth model downloading | Downloading the depth model |
| Reading depth | Reading depth |
| Building the world | Building the world |
| Depth worker error | Could not build the world from this photo. |
| First knock out | You opened the Hollow. |
| Undo with empty history | Nothing to undo. |
| Ghost tapped | Boo! (it is shy) |

## Invariants

1. Photo world uses one WebGLRenderer shared with Build anywhere and the live filter.
2. Terrain blocks are separate from the player's BlockWorld and do not count toward the 3,000-block limit.
3. The photo's long side is limited to 1024 pixels before depth estimation.
4. The grid's long side is 96 cells.
5. Depth is converted to distance with a fixed formula: 1 / (0.12 + 0.88 * d), clamped to 0.9 to 8 metres.
6. Colours are graded toward the palette at a fixed strength of 0.35.
7. The camera starts at the origin looking down -Z. The photo is modelled with a 60 degree horizontal field of view (unproject). three.js PerspectiveCamera.fov is vertical, so never pass 60 directly. The camera fov is cameraFovDeg(dims, aspect), the smallest vertical fov that shows the whole photo, and it is recomputed on every resize.
8. The player cannot move closer than 0.3 metres to any terrain block.
9. The player cannot leave the box from 4 metres beside the viewpoint to the far wall.
10. Ghosts wander in the free space (a box from -3 to 3 on X, 0.5 to 2.5 on Y, -3 to 1 on Z, at least 0.5 m from any terrain block).
11. Ghosts flee when the player is within 1.2 metres and return to wandering when the player is farther than 2 metres.
12. All motion (reveal wave, lantern flicker, drifting specks, ghost bobbing) stops when reduced motion is on. Create one Euler, one Quaternion, one Matrix4, one Vector3 and one Color at start and reuse them in the render loop and reveal wave.
13. Undo restores both player block changes and knocked-out terrain blocks in one shared history. Add UnpickEffect.startBox(position, quaternion, size, color, nowMs): set object.position and quaternion, scale the 0.1 m box and edge lines by size / 0.1, and use a cloned neutral material tinted with color. Terrain knock-outs call startBox.
14. Clear removes only player blocks, not terrain.
