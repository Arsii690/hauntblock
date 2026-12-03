# Design: Stage 1 Block Building

**Note: This spec describes stage 1, which included live room AR (WebXR immersive-ar). Live room AR was removed by the owner's pivot. The sections on live mode (src/modes/ar.ts, the Live mode flow, AR-related HUD elements and notices) describe features that were removed. The product now has a home screen with three parts: Live filter (camera restyled into blocks, see the live-filter spec), Photo world (coming later) and Build anywhere (the Play Anywhere mode described here, now called Build anywhere).**

## Overview

Hauntblock Stage 1 is a spooky-cozy augmented-reality block-building experience that runs entirely in the browser. Players build structures with blocks in their real room through their phone's camera, and anyone can explore the same build on any laptop or phone using mouse or touch controls.

The system has two modes: live mode for AR on phones with surface detection, and Play Anywhere mode for desktop and mobile browsers without AR. All game logic lives in pure TypeScript modules; Three.js handles only rendering and interaction.

## Architecture

The codebase is organized into four directories:

- `src/core`: pure game logic and data structures (grid, world, raycast, placement, save, transforms, sample build). These modules never import Three.js, never touch the DOM, never call Date.now or Math.random, and never keep hidden global state.
- `src/scene`: Three.js graphics (block-textures.ts, blocks-mesh.ts, lights.ts, unpick-effect.ts). No game logic.
- `src/modes`: the two ways to play (viewer.ts for Play Anywhere, ar.ts for live mode). They turn input into a Target and call the hooks that main.ts passes in; they never change the world themselves.
- `src/ui`: the heads-up display built with plain DOM and CSS (hud.ts, hud.css).
- `src/main.ts`: startup, feature detection, the one shared world, applying taps, Undo, Clear, auto-save and files.

## Core API

### src/core/types.ts

```typescript
export type BlockType = 0 | 1 | 2 | 3 | 4;
// 0 = Wax, 1 = Moss, 2 = Plank, 3 = Bone, 4 = Lantern

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const BLOCK_SIZE = 0.1;
export const MAX_BLOCKS = 3000;
export const CELL_MIN = -512;
export const CELL_MAX = 511;
export const MAX_UNDO = 500;
```

### src/core/grid.ts

```typescript
export function isCell(c: Cell): boolean;
// Returns true if x, y, z are integers between CELL_MIN and CELL_MAX inclusive.

export function cellKey(c: Cell): number;
// Returns ((x+512)*1024 + (y+512))*1024 + (z+512).

export function parseKey(key: number): Cell;
// Reverses cellKey. Only valid for keys produced by cellKey.

export function cellCenter(c: Cell): Vec3;
// Returns ((x+0.5)*0.1, (y+0.5)*0.1, (z+0.5)*0.1).

export function pointToCell(p: Vec3): Cell;
// Returns { x: Math.floor(p.x / 0.1) + 0, y: Math.floor(p.y / 0.1) + 0, z: Math.floor(p.z / 0.1) + 0 }.
// The + 0 turns -0 into 0, because Vitest toEqual treats -0 and 0 as different.

export function addCells(a: Cell, b: Cell): Cell;
// Returns { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }.
```

### src/core/world.ts

```typescript
export interface Change {
  cell: Cell;
  before: BlockType | null;
  after: BlockType | null;
}

export class BlockWorld {
  readonly size: number;

  get(c: Cell): BlockType | null;
  // Returns the block type at c, or null if empty.

  place(c: Cell, t: BlockType): 'placed' | 'occupied' | 'full' | 'outside';
  // Checks in this order: 'outside' if c fails isCell; 'occupied' if c already has a block;
  // 'full' if size is already MAX_BLOCKS. Otherwise adds the block, records one undo step
  // and returns 'placed'. Every other result changes nothing.

  remove(c: Cell): 'removed' | 'empty';
  // 'empty' (and no change) if c has no block. Otherwise removes it, records one undo step
  // and returns 'removed'.

  clear(): number;
  // Removes all blocks and returns how many were removed. If that is at least 1, the whole
  // clear is recorded as one undo step (one Change per block). On an empty world it returns
  // 0 and records nothing.

  undo(): Change[] | null;
  // Reverts the most recent undo step: applies its Changes in reverse order, setting each
  // cell back to its 'before' value (null means empty), and returns those Changes. Undo
  // itself records nothing. Returns null and changes nothing if the history is empty.
  // The history keeps at most MAX_UNDO steps: when a new step would make it longer, the
  // oldest step is dropped.

  blocks(): { cell: Cell; type: BlockType }[];
  // Returns all blocks sorted by cellKey.

  replaceAll(list: { cell: Cell; type: BlockType }[]): 'ok' | 'invalid';
  // Validates first: returns 'invalid' and changes nothing if any cell fails isCell, any
  // type is not an integer from 0 to 4, two entries share a cell, or the list has more
  // than MAX_BLOCKS entries. Otherwise replaces all blocks with the list, empties the undo
  // history and returns 'ok'.
}
```

### src/core/raycast.ts

```typescript
export interface BlockHit {
  cell: Cell;
  normal: Cell;
  distance: number;
}

export function raycastBlocks(
  origin: Vec3,
  dir: Vec3,
  maxDistance: number,
  isSolid: (c: Cell) => boolean
): BlockHit | null;
// Uses the Amanatides and Woo grid traversal algorithm.
// Coordinates are in grid metres (1 block = 0.1 m). dir need not be unit length: it is
// normalised inside, and distance is in metres from origin to the entry point along the
// normalised ray. A hit farther than maxDistance returns null.
// The origin cell is pointToCell(origin); it is never returned as a hit.
// Returns null for a zero or non-finite direction, or a non-finite origin.
// Returns null when maxDistance is NaN. maxDistance Infinity means no distance limit.
// The walk stops after 3 * ceil(min(maxDistance, 102.4) / 0.1) + 3 steps, so it always ends.
// normal is the unit axis vector of the face that was entered, so its dot product with dir
// is negative. Write its zero components as the literal 0, never -0.
```

### src/core/placement.ts

```typescript
export function cellOnFace(hit: BlockHit): Cell;
// Returns hit.cell + hit.normal (the adjacent cell on the face).

export function cellOnSurface(point: Vec3, normal: Vec3): Cell;
// Returns pointToCell(point + unit(normal) * 0.05).
// If the normal's length is below 1e-9 or not finite, uses (0, 1, 0) instead.
// Used for placement on a detected surface.

export type Tool = 'build' | 'unpick';
export type Target = { kind: 'surface'; cell: Cell } | { kind: 'block'; hit: BlockHit };

export function targetCell(tool: Tool, target: Target | null): Cell | null;
// The cell a tap would change. build + surface: target.cell. build + block:
// cellOnFace(target.hit). unpick + block: target.hit.cell. unpick + surface, or no
// target: null.
```

### src/core/transform.ts

```typescript
// 4x4 rigid matrices, column-major, 16 numbers, like WebXR: the entry in row r and
// column c is at index c * 4 + r, and the translation is at indices 12, 13 and 14.
// Inputs are ArrayLike<number>, so XRRigidTransform.matrix (a Float32Array) can be
// passed directly. Outputs are new number[] arrays.

export function multiply(a: ArrayLike<number>, b: ArrayLike<number>): number[];
// Returns the product a * b (b is applied first):
// out[c * 4 + r] = sum over k of a[k * 4 + r] * b[c * 4 + k].

export function invertRigid(m: ArrayLike<number>): number[];
// The rotation part is the transpose of m's 3x3 rotation R; the translation is
// -(transpose(R) * t), where t = (m[12], m[13], m[14]).

export function transformPoint(m: ArrayLike<number>, p: Vec3): Vec3;
// Applies rotation and translation.

export function transformDirection(m: ArrayLike<number>, d: Vec3): Vec3;
// Applies rotation only.

export function anchorOffset(anchorPose: ArrayLike<number>, gridPose: ArrayLike<number>): number[];
// Returns multiply(invertRigid(anchorPose), gridPose).

export function gridPoseFrom(anchorPose: ArrayLike<number>, offset: ArrayLike<number>): number[];
// Returns multiply(anchorPose, offset).

export function yawPose(position: Vec3, cameraForward: Vec3): number[];
// A grid pose at position, rotated only around Y so that grid -Z points along the
// camera's horizontal forward direction (away from the camera).
// Let h = sqrt(fx * fx + fz * fz). If h < 1e-6, use s = 0 and c = 1; otherwise
// s = -fx / h and c = -fz / h. Returns
// [c, 0, -s, 0,  0,1, 0, 0,  s, 0, c, 0,  px, py, pz, 1].
```

### src/core/save.ts

```typescript
export function serialize(world: BlockWorld): string;
// Returns JSON {"app":"hauntblock","version":1,"blocks":[[x,y,z,type],...]} with blocks sorted by cellKey.

export function parseSave(text: string):
  | { ok: true; blocks: { cell: Cell; type: BlockType }[] }
  | { ok: false; reason: 'too-large' | 'not-json' | 'wrong-app' | 'wrong-version' | 'bad-block' | 'duplicate' | 'too-many' };
// Never throws.
// Checks in this order: text longer than 200,000 characters gives 'too-large'; JSON.parse
// throwing gives 'not-json'; a value that is not an object, or whose app is not
// 'hauntblock', gives 'wrong-app'; version !== 1 gives 'wrong-version'; blocks that is not
// an array gives 'bad-block'; more than MAX_BLOCKS entries gives 'too-many'; an entry that
// is not an array of 4 integers with a valid cell (isCell) and a type from 0 to 4 gives
// 'bad-block'; a repeated cell gives 'duplicate'. Extra keys are ignored.
```

### src/core/sample.ts

```typescript
export function sampleBuild(): { cell: Cell; type: BlockType }[];
// Returns a fixed lantern arch of 40 to 120 blocks.
```

## Data format

Save files use JSON:

```json
{
  "app": "hauntblock",
  "version": 1,
  "blocks": [[x, y, z, type], ...]
}
```

Blocks are sorted by cellKey. Text over 200,000 characters is rejected.

Auto-save key in localStorage: `hauntblock.build.v1`.

## Modes and startup

**Note: The sections on src/modes/ar.ts, src/main.ts AR code and the Live mode flow describe features that were removed by the owner's pivot.**

Only one mode runs at a time. main.ts creates one Group named content that holds blocks.group and the unpick effect object, and both modes draw it. Blocks are drawn relative to content, so in live mode the matrix of content is the grid pose.

### src/modes/viewer.ts

```typescript
export interface ModeHooks {
  isSolid(c: Cell): boolean;     // world.get(c) !== null
  tool(): Tool;                  // the current tool
  onTap(target: Target): void;   // main.ts applies the tap
  onFrame(nowMs: number): void;  // main.ts updates the unpick effect
  notice(text: string): void;    // hud.notice
  bounds(): { min: Vec3; max: Vec3 } | null; // main.ts: the box around every block in metres (min corner of the lowest cell to max corner of the highest), or null when the build is empty
}

export function startViewer(renderer: WebGLRenderer, content: Group, hooks: ModeHooks): () => void;
// Starts Play Anywhere and returns a stop function that removes every listener it added,
// disposes the OrbitControls and calls renderer.setAnimationLoop(null).
```

### src/modes/ar.ts

**Note: This section describes src/modes/ar.ts, which was removed by the owner's pivot.**

```typescript
export function startAr(renderer: WebGLRenderer, session: XRSession, overlay: HTMLElement,
  content: Group, hooks: ModeHooks, onEnd: () => void): Promise<void>;
// Runs live mode on a session that main.ts has already requested, and calls onEnd once
// when the session ends. ar.ts imports the ModeHooks type from viewer.ts.
```

### src/main.ts

**Note: This section includes AR code that was removed by the owner's pivot.**

- Creates the one renderer (Live mode flow, step 2) and appends renderer.domElement to #app. Creates one BlockWorld, the materials with createBlockMaterials(Math.random), one BlocksMesh, one UnpickEffect, the content Group and the HUD with createHud. The selected type starts at 0 and the tool at 'build'.
- Loads the build once at startup: localStorage.getItem('hauntblock.build.v1') inside try/catch. If it returns null or throws, call world.replaceAll(sampleBuild()). If parseSave fails, load the sample build and show the unreadable save notice. A saved build that is empty stays empty. Then call blocks.sync(world.blocks()).
- Starts Play Anywhere at once. Then arSupported = navigator.xr ? await navigator.xr.isSessionSupported('immersive-ar').catch(() => false) : false. If arSupported, call hud.setMode('start', true); otherwise call hud.setMode('viewer', false) and show the AR not supported notice. "Explore without AR" calls hud.setMode('viewer', arSupported).
- "Build in your room" requests the session (Live mode flow, step 1). If the promise resolves, stop the viewer, call hud.setMode('ar', true) and startAr, and keep the session so that Exit AR can call session.end(). If the request or startAr rejects, show the AR start notice; if a session exists, call session.end(), which leads to onEnd. onEnd calls hud.setMode('viewer', true) and starts the viewer again.
- onTap(target): cell = targetCell(tool, target); if it is null, do nothing. With the build tool, call world.place(cell, type). With the unpick tool, read t = world.get(cell), call world.remove(cell), and on 'removed' call effect.start(cell, t, performance.now()). A failure result shows its notice (Interface). After any change, call blocks.sync(world.blocks()) and then auto-save.
- Undo calls world.undo(): null shows "Nothing to undo."; otherwise sync and auto-save. Clear calls world.clear(): if it returns more than 0, sync, auto-save and show "Cleared. Undo brings it back."
- Auto-save: localStorage.setItem('hauntblock.build.v1', serialize(world)) inside try/catch, right after every change (place, remove, undo, clear, open). On an error, show "Could not save on this device."
- Save file: new Blob([serialize(world)], { type: 'application/json' }), URL.createObjectURL, a temporary <a download="hauntblock-build.json"> that is clicked, then URL.revokeObjectURL.
- Open file: if file.size is over 200000, show the too-large notice without reading the file. Otherwise await file.text() and call parseSave: on success call world.replaceAll(result.blocks), sync and auto-save; on failure show the notice for the reason.

## Live mode flow

**Note: This section describes live room AR (WebXR immersive-ar), which was removed by the owner's pivot.**

1. The "Build in your room" handler calls navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['anchors', 'dom-overlay', 'plane-detection', 'light-estimation'], domOverlay: { root: overlay } }) as its first statement, before any await, because the request needs the tap's user activation. overlay is the #overlay element. plane-detection and light-estimation are requested but not used in stage 1: write no code for them.
2. The one renderer is new WebGLRenderer({ antialias: true, alpha: true }), followed by renderer.xr.enabled = true. WebGLRenderer has no xr constructor option.
3. startAr first adds the session 'end' listener (step 7). It creates its own Scene with addLights and content, and with no background, no fog and no floor disc, so the camera image stays visible. It creates one PerspectiveCamera to pass to renderer.render (three.js replaces it with the XR camera while presenting), creates the ghost block as a child of content, and sets content.matrixAutoUpdate = false. It calls renderer.xr.setReferenceSpaceType('local') and then await renderer.xr.setSession(session). Then refSpace = renderer.xr.getReferenceSpace()!, viewerSpace = await session.requestReferenceSpace('viewer') and hitTestSource = await session.requestHitTestSource?.({ space: viewerSpace }). If hitTestSource is undefined, show the AR start notice and call session.end().
4. It adds overlay.addEventListener('beforexrselect', e => { if (e.target !== overlay) e.preventDefault(); }), so a tap on a HUD element does not also act in the room, while a tap on empty screen still does. The session 'select' event only sets pendingTap = true, because a hit result kept from an earlier frame cannot create an anchor: createAnchor rejects when its frame is no longer active.
5. Frames come from renderer.setAnimationLoop((time, frame) => ...), where frame is the XRFrame (typed as optional, always set while presenting). Each frame, in this order:
   1. viewerPose = frame.getViewerPose(refSpace). If it is missing, show the tracking notice, set pendingTap = false and go to step 9. When it is back, clear that notice.
   2. If an anchor exists and frame.trackedAnchors?.has(anchor) is true, let p = frame.getPose(anchor.anchorSpace, refSpace); if p exists, set gridPose = gridPoseFrom(p.transform.matrix, offset). Otherwise keep the last gridPose.
   3. hit = frame.getHitTestResults(hitTestSource)[0] and hp = hit?.getPose(refSpace). If hp exists: hm = hp.transform.matrix, surface point = (hm[12], hm[13], hm[14]) and surface normal = (hm[4], hm[5], hm[6]), because the hit pose's Y axis is the surface normal. Show the surface notice until the first hit of the session, then clear it. Call hooks.notice only when the tracking or surface state changes.
   4. vm = viewerPose.transform.matrix: ray origin = (vm[12], vm[13], vm[14]) and camera forward = (-vm[8], -vm[9], -vm[10]). The viewer looks down its -Z axis, the same ray the hit-test source uses.
   5. P = gridPose if the grid exists. Otherwise, if there is a hit, P = multiply(yawPose(surface point, camera forward), SHIFT) with SHIFT = [1,0,0,0, 0,1,0,0, 0,0,1,0, -0.05,0,-0.05,1], which puts the centre of cell (0, 0, 0) on the surface point. With no grid and no hit there is no P yet: hide content, there is no target, and go to step 8.
   6. inv = invertRigid(P). Move the surface point and the ray origin into grid space with transformPoint(inv, ...), and the surface normal and camera forward with transformDirection(inv, ...). If the grid exists, blockHit = raycastBlocks(grid ray origin, grid camera forward, 5, hooks.isSolid); before the grid exists, skip the block raycast. surfaceDistance is the length of the surface point minus the ray origin.
   7. Target: the block hit if it exists and (there is no surface hit or blockHit.distance <= surfaceDistance + 0.05); otherwise the surface, with cell = cellOnSurface(grid surface point, grid surface normal), if there is a hit; otherwise nothing. Show the ghost at cellCenter(targetCell('build', target)) only while hooks.tool() is 'build' and that cell is not null; otherwise hide it.
   8. If pendingTap: set pendingTap = false. If no grid exists and the target is a surface, set gridPose = P (the grid now exists); then, if session.enabledFeatures?.includes('anchors') and hit.createAnchor exists, set offset = anchorOffset(hm, gridPose) and call hit.createAnchor() in this frame callback, keep the anchor when the promise resolves and ignore a rejection. Then, if the grid exists and there is a target, call hooks.onTap(target).
   9. If P exists: content.visible = true, content.matrix.fromArray(P) (Matrix4.fromArray reads column-major, like WebXR) and content.matrixWorldNeedsUpdate = true. Then call hooks.onFrame(time) and renderer.render(scene, camera).
6. Until the grid exists, content follows P, so a build that is already in the world previews at the aim point. The first tap on a surface fixes the grid there and is then applied like any other tap.
7. On the session 'end' event (Exit AR calls session.end(); the system back gesture also ends the session): call renderer.setAnimationLoop(null) and hitTestSource?.cancel(), remove the beforexrselect listener and the ghost, set content.matrixAutoUpdate = true and content.visible = true, then call onEnd.
8. If session.domOverlayState is null or undefined after the session starts, the HUD cannot show. Live mode still places the selected block type, and the system back gesture ends the session.

## Play Anywhere flow

1. startViewer creates its own Scene: background #1C1528, Fog('#1C1528', 2, 6), addLights, content, and a floor disc: Mesh(CircleGeometry(1.5, 64), MeshStandardMaterial({ color: '#2B2140' })) rotated by -Math.PI / 2 around X, at y = -0.001. Camera: PerspectiveCamera(50, width / height, 0.01, 100) at (0.8, 0.7, 1.0). Import OrbitControls from 'three/addons/controls/OrbitControls.js'; set its target to (0, 0.3, 0) and `maxPolarAngle = Math.PI / 2 - 0.05`.
2. It calls renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)) and renderer.setSize(window.innerWidth, window.innerHeight), and on window resize it updates the size and the camera aspect. hud.css makes the canvas fill the screen (#app canvas: position: fixed; inset: 0).
   Framing: frame() points the camera at the whole build. b = hooks.bounds(), or min (-0.3, 0, -0.3) and max (0.3, 0.3, 0.3) when it is null. centre = the middle of b; radius = half the length of b's diagonal, but at least 0.3. halfFov = the smaller of the vertical half angle (camera.fov / 2, in radians) and the horizontal half angle (Math.atan(Math.tan(vertical half angle) * camera.aspect)). distance = 1.35 * radius / Math.sin(halfFov). Put the camera at centre + unit(0.8, 0.7, 1.0) * distance, set controls.target to centre minus (0, 0.35 * radius, 0) so the build sits above the bottom panel, then call controls.update(). Call frame() once at start and again on every window resize. OrbitControls also gets minDistance 0.15 and maxDistance 8.
   Fog follows the framing: frame() also sets scene.fog.near to 0.8 * distance and scene.fog.far to 2.5 * distance, so a framed build is never lost in the fog.
3. Frames: renderer.setAnimationLoop(time => { controls.update(); hooks.onFrame(time); renderer.render(scene, camera); }).
4. Taps: listen to pointerdown and pointerup on renderer.domElement. Ignore events whose isPrimary is false, and cancel the tap if a second pointer goes down during it. A tap is a press shorter than 300 ms that moves less than 6 px.
5. On a tap, use one reused Raycaster: raycaster.setFromCamera(pointer in normalised device coordinates, camera). blockHit = raycastBlocks(ray.origin, ray.direction, 20, hooks.isSolid); a Vector3 fits Vec3. The ground y = 0 counts only when ray.direction.y < 0, at groundDistance = -ray.origin.y / ray.direction.y. Target: the block hit if it exists and (there is no ground hit or blockHit.distance <= groundDistance); otherwise the ground, with cell = cellOnSurface(ground point, { x: 0, y: 1, z: 0 }); otherwise nothing. Call hooks.onTap(target) only when there is a target.
6. Play Anywhere shows no ghost block and no aiming loop.

## Interface

**Note: The HUD sections on 'start' mode with "Build in your room", 'ar' mode, the aiming loop, Exit AR, onStartAr, onExplore, onExitAr and AR-related notices describe features that were removed by the owner's pivot.**

The HUD is plain DOM and CSS that hud.ts builds inside #overlay. In live mode #overlay is the DOM overlay root; in Play Anywhere it sits over the canvas.

### src/ui/hud.ts

```typescript
export interface HudHandlers {
  onType(t: BlockType): void;    // a shelf button, or keys 1 to 5 outside live mode
  onTool(tool: Tool): void;      // the Build/Unpick toggle
  onUndo(): void;
  onClear(): void;               // called only after the confirming second tap
  onSaveFile(): void;
  onOpenFile(file: File): void;  // from a hidden <input type="file" accept=".json,application/json">, whose value is reset afterwards
  onStartAr(): void;             // "Build in your room"
  onExplore(): void;             // "Explore without AR"
  onExitAr(): void;
}

export interface Hud {
  setType(t: BlockType): void;   // aria-pressed="true" on the selected shelf button only
  setTool(tool: Tool): void;     // toggle reads "Build" or "Unpick"; class 'unpick' on #overlay in Unpick mode
  setMode(mode: 'start' | 'viewer' | 'ar', arSupported: boolean): void;
  notice(text: string): void;    // shows text in the notice line until the next call; '' clears it
}

export function createHud(overlay: HTMLElement, handlers: HudHandlers): Hud;
// Builds every HUD element inside overlay, including #aim, and imports './hud.css'.
```

What each mode shows:

- 'start': a full-screen backdrop (rgba(14, 11, 22, 0.7)) with a centred panel holding "Build in your room" (only when arSupported), "Explore without AR" and the line "Stay aware of your surroundings while you build."
- 'viewer': Thread Shelf, Build/Unpick toggle, Undo, Clear, Save file, Open file and the notice line.
- 'ar': Thread Shelf, Build/Unpick toggle, Undo, Clear, Exit AR, the notice line and the aiming loop.

Elements:

- Thread Shelf: five buttons in a row, each a 64 px round swatch in the block's base colour with the block name as a visible label under it. translateY(12px), translateY(4px), none, translateY(4px) and translateY(12px) give the curve. The selected one has aria-pressed="true", a 4 px #4DFFC3 ring around its round swatch only (box-shadow: 0 0 0 4px #4DFFC3 on the swatch, with no outline on the whole button) and scale(1.1).
- Build/Unpick toggle: in Unpick mode it reads "Unpick" and has a #C24B6A border. This and the aiming loop colour are the Unpick indicator.
- Undo: reverts the last change (a place, a remove or a whole Clear).
- Clear: the first tap changes its label to "Tap again to clear" for 3 seconds; a second tap within that time calls onClear. Do not use window.confirm, so the confirmation stays inside the HUD in both modes.
- Exit AR: calls onExitAr, and main.ts then calls session.end().
- Aiming loop: <div id="aim">, a 32 px circle with a 3 px dashed #4DFFC3 border and box-shadow 0 0 8px #4DFFC3, fixed at the centre of the screen (left: 50%; top: 50%; transform: translate(-50%, -50%)). Shown only in 'ar'. It turns #C24B6A while #overlay has class 'unpick'.
- Notice line: role="status" with aria-live="polite".
- Keys 1 to 5 call onType unless the mode is 'ar' or an input element has focus.

Styles:

- #overlay is position: fixed; inset: 0; pointer-events: none. Buttons and the panels that hold them have pointer-events: auto; the notice line and the aiming loop keep pointer-events: none. Taps on empty screen then reach the canvas in Play Anywhere and become select events in live mode.
- Buttons: at least 48 by 48 px, background #2B2140, 2 px solid #4DFFC3 border, text #E6DFD0, border-radius 24 px, touch-action: manipulation, and a visible text label.
- Panels: background #3A2418, 3 px solid #5C3A26 border, border-radius 16 px. No images anywhere in the HUD.
- Font: ui-rounded, system-ui, sans-serif. No web fonts.
- Bottom panels add padding-bottom: env(safe-area-inset-bottom).
- Wrap any CSS transition in @media (prefers-reduced-motion: no-preference).

Notices (exact text):

**Note: Notices marked with an asterisk describe live room AR, which was removed by the owner's pivot.**

| Case | Text |
|------|------|
| place returns 'full' | The build is full (3,000 blocks) |
| place returns 'outside' | That spot is outside the build area. |
| place returns 'occupied' | Something is already there. |
| Undo with an empty history | Nothing to undo. |
| Clear removed blocks | Cleared. Undo brings it back. |
| *live mode, no surface found yet | Move your phone slowly to find a surface |
| *live mode, tracking lost | Move your phone slowly to find the room again |
| *immersive-ar not supported | AR is not available here. Live mode needs Chrome on an ARCore Android phone, over HTTPS. |
| *AR could not start | Could not start AR. You can still explore without AR. |
| auto-save failed | Could not save on this device. |
| saved build unreadable | Your saved build could not be read, so here is the sample build. |
| file too-large | That file is too big to be a Hauntblock build. |
| file not-json or wrong-app | That file is not a Hauntblock build. |
| file wrong-version | That build is from a different version of Hauntblock. |
| file bad-block | That build has a broken block in it. |
| file duplicate | That build has two blocks in the same place. |
| file too-many | That build has more than 3,000 blocks. |

A tap with no target does nothing.

## Look

Block types and colours (palette from art direction):

| Name    | Hex       | Thread    | Emissive  |
|---------|-----------|-----------|-----------|
| Wax     | `#EBD3A8` | `#FFF1C1` | none      |
| Moss    | `#4F7A6A` | `#7FB39B` | none      |
| Plank   | `#8A5A3B` | `#B98A5E` | none      |
| Bone    | `#E6DFD0` | `#A69FB8` | none      |
| Lantern | `#F28C28` | `#FFF1C1` | `#FFB547`|

### src/scene/block-textures.ts

```typescript
export function createBlockMaterials(random: () => number): MeshStandardMaterial[];
// Returns 5 materials; the index is the BlockType. main.ts passes Math.random.
```

Each texture is a 256 by 256 canvas drawn in code: fill the base colour, add gentle grain (small dots slightly lighter or darker than the base, placed with random), darken the edges with a gradient, and draw a dashed stitched thread line in the thread colour about 18 px inside each edge. Use new CanvasTexture(canvas) with colorSpace = SRGBColorSpace, and keep the default mipmaps and filters (no NearestFilter). Each material is MeshStandardMaterial({ map, roughness: 0.85 }); Lantern also gets emissive #FFB547 with emissiveIntensity 0.6.

### src/scene/blocks-mesh.ts

```typescript
export class BlocksMesh {
  readonly group: Group;  // five InstancedMesh; the index is the BlockType
  constructor(materials: readonly MeshStandardMaterial[]);
  sync(blocks: readonly { cell: Cell; type: BlockType }[]): void;
}
```

The five InstancedMesh share one BoxGeometry(0.1, 0.1, 0.1), each has capacity MAX_BLOCKS, and each sets frustumCulled = false: three.js computes an InstancedMesh bounding sphere only while it is null and never updates it, so blocks added later, or a type that had no blocks at the first render, would be culled. sync() sets each instance matrix to a translation to cellCenter(cell) with one reused Matrix4, sets mesh.count to the number of blocks of that type and sets instanceMatrix.needsUpdate = true. Call sync only when the build changes.

### src/scene/lights.ts

```typescript
export function addLights(scene: Object3D): void;
// Adds HemisphereLight('#FFF1C1', '#2B2140', 1.2) and DirectionalLight('#FFB547', 1.5) at (1, 2, 1).
```

### src/scene/unpick-effect.ts

```typescript
export class UnpickEffect {
  readonly object: Group;  // main.ts adds it to content
  constructor(materials: readonly MeshStandardMaterial[]);
  start(cell: Cell, type: BlockType, nowMs: number): void;  // restarts if an effect is running
  update(nowMs: number): void;                              // call once per frame
}
```

object holds one LineSegments(EdgesGeometry(BoxGeometry(0.1, 0.1, 0.1)), LineBasicMaterial({ color: '#4DFFC3' })) and one box Mesh that uses transparent clones of the five block materials (the clone for the given type). start() moves object to cellCenter(cell), resets scale and opacity to 1 and shows it. From 0 to 120 ms the thread runs around the edges: line.geometry.setDrawRange(0, 2 * Math.floor(12 * progress)), where progress is the elapsed time divided by 120 ms. From 120 to 300 ms the box scales from 1 to 0 and its opacity goes from 1 to 0. After 300 ms object is hidden. If matchMedia('(prefers-reduced-motion: reduce)').matches, start() does nothing. The block is removed from the world at tap time, before the effect plays. Undo and Clear do not animate.

### Ghost block

**Note: This section describes the ghost block in live room AR, which was removed by the owner's pivot.**

ar.ts creates one Mesh(BoxGeometry(0.102, 0.102, 0.102), MeshBasicMaterial({ color: '#4DFFC3', transparent: true, opacity: 0.35, depthWrite: false })) as a child of content (Live mode flow).

No crosshair is shown. The aiming loop (Interface) is the aiming mark.

## Error handling

Every failure shows a notice and leaves the build unchanged. Core functions never throw for bad input; they return error codes or null.

## Correctness properties

Each property becomes a fast-check test with 200 runs.

- P1: For every valid cell, `parseKey(cellKey(c))` equals `c`, and different cells have different keys.
- P2: For every valid cell c, `pointToCell(cellCenter(c))` equals c. For every point p whose coordinates are `fc.double({ min: -51.2, max: 51.1, noNaN: true })`, `cellCenter(pointToCell(p))` is within 0.05 + 1e-9 m of p on each axis. The exact worst case is 0.05, so rounding can pass it: p.x = 0.8 gives 0.050000000000000044.
- P3: Placing a block in an empty valid cell and then removing it leaves `blocks()` unchanged; placing into an occupied cell returns `'occupied'` and changes nothing.
- P4: For every sequence of up to 50 successful operations (place, remove, clear) on an empty world, calling `undo()` once per operation restores an empty world; `undo()` with no history returns `null` and changes nothing. Test data: up to 50 operations on cells with coordinates from -3 to 3, each a place (random cell and type), a remove (random cell) or a clear. Count an operation only when place returns 'placed', remove returns 'removed' or clear returns more than 0, then call undo() that many times and expect blocks() to be empty.
- P5: `size` always equals `blocks().length` and never exceeds `MAX_BLOCKS`; placing when full returns `'full'` and changes nothing. To test 'full', fill a world with replaceAll of 3,000 distinct valid cells, then place into an empty valid cell and expect 'full' with blocks() unchanged.
- P6: Test data: up to 30 distinct cells with integer coordinates from -4 to 4 (`fc.uniqueArray` with `selector: cellKey`); an origin whose coordinates are each `fc.double({ min: -0.6, max: 0.6, noNaN: true }).filter(v => Math.abs(v - Math.round(v / 0.1) * 0.1) > 0.001)`, so the origin is never on a cell boundary; a direction whose coordinates are each `fc.integer({ min: -1000, max: 1000 })` divided by 1000, skipped with `fc.pre` when all three are 0; maxDistance 5. The brute force skips the cell `pointToCell(origin)`, intersects the normalised ray with every other block's closed box [k * 0.1, (k + 1) * 0.1] on each axis (slab method), keeps a block when 0 <= tEnter <= tExit and tEnter <= 5, and takes the smallest tEnter. `raycastBlocks` returns null exactly when the brute force finds nothing; otherwise it returns the same cell, a distance within 1e-9 of that tEnter, and a normal that is a unit axis vector whose dot product with the direction is negative. Origins on a cell boundary, or rays through a cell edge, make the traversal and the box check legitimately disagree; this test data avoids them.
- P7: `cellOnFace(hit)` is a face neighbour of `hit.cell` (Manhattan distance 1).
- P8: For p with coordinates `fc.double({ min: -51, max: 51, noNaN: true })` and up = (0, 1, 0), let c = `cellOnSurface(p, up)`. The bottom of c, c.y * 0.1, is within 0.05 + 1e-9 m of p.y (p.y = 0.15 gives 0.05000000000000002).
- P9: `parseSave(serialize(w))` succeeds and returns exactly `w.blocks()`.
- P10: `parseSave` never throws for any string, and returns `ok: false` for text that is not a valid save.
- P11: `serialize` gives identical text for the same set of blocks added in any order.
- P12: Random rigid poses A0, G0 and T: a rotation from a quaternion whose 4 components are each `fc.integer({ min: -1000, max: 1000 })` divided by 1000, normalised (skip with `fc.pre` when its length is below 0.1), and a translation whose components are each `fc.double({ min: -10, max: 10, noNaN: true })`. For a unit quaternion (x, y, z, w) and translation t, the column-major matrix is `[1 - 2*(y*y + z*z), 2*(x*y + z*w), 2*(x*z - y*w), 0, 2*(x*y - z*w), 1 - 2*(x*x + z*z), 2*(y*z + x*w), 0, 2*(x*z + y*w), 2*(y*z - x*w), 1 - 2*(x*x + y*y), 0, tx, ty, tz, 1]`. Then `gridPoseFrom(A0, anchorOffset(A0, G0))` equals G0, and `gridPoseFrom(multiply(T, A0), anchorOffset(A0, G0))` equals `multiply(T, G0)`, within 1e-6 per entry. P12 still passes when multiply computes b * a, so the transform unit test in Testing strategy pins the order.

## Testing strategy

- Vitest with fast-check. Tests import describe, it and expect from 'vitest'. Each property is one test whose name starts with its number (for example "P6: ...") and calls fc.assert(..., { numRuns: 200 }).
- Compare floating-point values with toBeCloseTo or an explicit tolerance, not toEqual, wherever rounding or -0 can appear.
- Unit tests for edge cases:
  - grid: the range limits of isCell.
  - world: after 501 successful places, undo() succeeds 500 times, then returns null, and exactly the first placed block remains.
  - raycast: a zero direction returns null; an axis-aligned ray hits the expected cell with the expected normal.
  - placement: every case of targetCell; cellOnSurface with normal (0, 0, 0) uses (0, 1, 0).
  - save: one test for each parseSave failure reason.
  - transform: with T = [1,0,0,0, 0,1,0,0, 0,0,1,0, 1,0,0,1] (move 1 m along +X) and R = [0,0,-1,0, 0,1,0,0, 1,0,0,0, 0,0,0,1] (turn 90 degrees around +Y), transformPoint(multiply(T, R), (1, 0, 0)) is (1, 0, -1) within 1e-9. yawPose((1, 2, 3), (0, 0, -1)) has every rotation entry within 1e-9 of the identity and the translation (1, 2, 3). yawPose((0, 0, 0), (0, -1, 0)) returns 16 finite numbers.
- Live mode is checked by hand on the Galaxy A32.
- Play Anywhere mode is checked by hand in desktop Chrome and on an iPhone.

## Performance

- Rebuild instance matrices only when the build changes.
- Reuse vectors and matrices inside the frame loop.
- Target 30 frames a second on the Galaxy A32 with 1000 blocks.