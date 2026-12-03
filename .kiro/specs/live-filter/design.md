# Design: Live Filter

## Overview

The live filter turns the phone or laptop camera into a spooky-cozy stitched-block view in real time. It replaces live room AR, which only worked on some Android phones. The filter runs on every modern phone and laptop with a camera, including iPhones.

The system has three parts, reached from a new home screen: Live filter (this spec), Photo world (a later spec) and Build anywhere (the existing Play Anywhere block sandbox). The filter restyls the camera feed into soft stitched blocks in Hauntblock's palette, with an optional depth enhancement that makes people pop out from the background.

## Architecture

The filter uses one WebGLRenderer shared with Build anywhere. It renders a full-screen quad with a ShaderMaterial whose fragment shader applies the stitched block look. Camera access is through navigator.mediaDevices.getUserMedia; the video element feeds a THREE.VideoTexture. Depth estimation runs in a module Web Worker with @huggingface/transformers on WebGPU.

The home screen is a new HUD mode 'home' with three buttons. Live AR (src/modes/ar.ts) is deleted. The existing Play Anywhere mode (src/modes/viewer.ts) is kept unchanged.

## Home screen and navigation

### src/main.ts changes

Delete every reference to WebXR and live AR:

- Delete the import of startAr.
- Delete navigator.xr detection, arSupported and the session variable.
- Delete the "Build in your room" handler and the "Exit AR" handler.
- Delete the 'ar' case from every mode switch.
- Delete renderer.xr.enabled = true.

Add a home mode:

- After creating the HUD, call hud.setMode('home', false).
- Add onHome to HudHandlers: stops the viewer if it is running, calls hud.setMode('home', false).
- Add onLiveFilter to HudHandlers: calls hud.setMode('filter', false) and startFilter(renderer, overlay, { notice: hud.notice, onHome }).
- "Explore without AR" becomes "Build anywhere": stops the filter if it is running, calls hud.setMode('viewer', false) and starts the viewer.

### src/ui/hud.ts changes

Add 'home' and 'filter' to the mode type. The setMode signature becomes setMode(mode: 'home' | 'viewer' | 'filter', ignored: boolean).

What each mode shows:

- 'home': a full-screen backdrop (rgba(14, 11, 22, 0.7)) with a centred panel holding three large buttons: "Live filter", "Build anywhere" and "Photo world, coming soon" (disabled with opacity 0.5 and cursor not-allowed). Do not show the reminder "Stay aware of your surroundings while you build."
- 'viewer': unchanged (Thread Shelf, Build/Unpick toggle, Undo, Clear, Save file, Open file, notice line).
- 'filter': Capture, Flip, Home, two labelled sliders ("Block size" 8 to 40, "Spook" 0 to 1) and the notice line. No Thread Shelf, no aiming loop.

HudHandlers gains onHome, onLiveFilter, onCapture, onFlip and two slider callbacks: onBlockSize(value: number) and onSpook(value: number). It loses onStartAr, onExplore and onExitAr.

## Pure filter math

### src/filter/filter-math.ts

```typescript
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function coverFit(videoW: number, videoH: number, viewW: number, viewH: number): { scale: number; offset: { x: number; y: number } };
// The visible part of the video fills the view and is centred. Returns the scale factor
// and the offset in video pixels.
// viewAspect = viewW / viewH. videoAspect = videoW / videoH.
// If videoAspect > viewAspect: scale = viewH / videoH; offsetX = (videoW * scale - viewW) / 2; offsetY = 0.
// Otherwise: scale = viewW / videoW; offsetX = 0; offsetY = (videoH * scale - viewH) / 2.
// If any input is not finite or not positive, return scale 1 and offset (0, 0).

export function nearestPaletteIndex(r: number, g: number, b: number, palette: readonly { r: number; g: number; b: number }[]): number;
// Returns the index of the palette entry with the smallest Euclidean RGB distance.
// Distance = sqrt((r2 - r1)^2 + (g2 - g1)^2 + (b2 - b1)^2).
// If there is a tie, return the first tied index.
// If the palette is empty, return 0.

export function cellOf(px: number, cellSize: number): number;
// Returns Math.floor(px / cellSize). If cellSize is not positive or not finite, return 0.

export function clamp(value: number, min: number, max: number): number;
// Returns Math.max(min, Math.min(max, value)).
```

## Depth scheduler

### src/filter/depth-scheduler.ts

```typescript
export type DepthState =
  | { kind: 'idle'; lastRequestTime: number }
  | { kind: 'pending'; requestTime: number }
  | { kind: 'stopped' };

export function initialState(): DepthState;
// Returns { kind: 'idle', lastRequestTime: -Infinity }.

export function shouldRequest(state: DepthState, nowMs: number): boolean;
// Returns true if state is 'idle' and nowMs - state.lastRequestTime >= 250.

export function markPending(state: DepthState, nowMs: number): DepthState;
// If state is 'idle', return { kind: 'pending', requestTime: nowMs }. Otherwise return state.

export function markComplete(state: DepthState, nowMs: number): DepthState;
// If state is 'pending', return { kind: 'idle', lastRequestTime: nowMs }. Otherwise return state.

export function markStopped(state: DepthState): DepthState;
// Returns { kind: 'stopped' }.
```

## Filter shader

### src/filter/filter-shader.ts

```typescript
export const filterVertexShader = `...`;
// A minimal vertex shader for a full-screen quad: it passes through position and uv.

export const filterFragmentShader = `...`;
// Uniforms:
// uniform sampler2D uVideo;
// uniform vec2 uResolution;       // drawing buffer size in px
// uniform vec2 uCover;            // scale and offset from coverFit
// uniform float uMirror;          // 0 or 1
// uniform float uCell;            // cell size in screen px
// uniform float uStrength;        // palette grade 0 to 1
// uniform float uTime;            // seconds
// uniform sampler2D uDepth;       // depth map
// uniform float uHasDepth;        // 0 or 1
// uniform vec3 uPalette[6];       // the 6 palette colours
// uniform float uReducedMotion;   // 0 or 1
//
// Steps, in this order:
// 1. cell = floor(gl_FragCoord.xy / uCell), local = fract(gl_FragCoord.xy / uCell).
// 2. Colour: average of 4 video samples at the cell's quarter points (0.25, 0.25), (0.75, 0.25), (0.25, 0.75), (0.75, 0.75) in cell local space, after applying cover-fit scale and offset and mirroring if uMirror is 1.
// 3. Grade: find the nearest palette colour by RGB distance and mix toward it by uStrength; then tint shadows toward deep violet #2B2140 by (1 - luminance) * 0.25. Luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b.
// 4. Block bevel: brighten a thin band (2 px) along the top and left edges by 0.15 and darken the bottom and right edges by 0.15.
// 5. Stitches: a thin dashed seam (1 px wide, 4 px dash, 4 px gap) along each cell border in thread gold #FFF1C1 mixed 0.5 with ectoplasm green #4DFFC3, whose brightness breathes with sin(uTime * 2.0) * 0.2 + 0.8 when uReducedMotion is 0.
// 6. Depth: when uHasDepth is 1, sample uDepth at the cell centre. Near (depth > 0.7) cells get a stronger bevel (* 1.5) and a small drop shadow (darken by 0.1 if the cell below is far). Far (depth < 0.3) cells fade into violet fog #2B2140 by (0.3 - depth) * 0.6.
// 7. Atmosphere: low violet mist #2B2140 mixed 0.3 along the bottom third, with a drifting horizontal offset sin(uTime * 0.5 + gl_FragCoord.x * 0.01) * 20.0 when uReducedMotion is 0. Soft vignette: darken by distance from centre, (1 - smoothstep(0.4, 1.2, length(ndc))) * 0.3. A few tiny drifting specks: if fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) > 0.998 and uReducedMotion is 0, add a drifting speck whose position shifts with sin(uTime + cell.x) and whose brightness pulses.
```

The palette in the shader:

```glsl
vec3 palette[6];
palette[0] = vec3(0.168, 0.129, 0.251); // deep violet #2B2140
palette[1] = vec3(0.902, 0.874, 0.816); // bone white #E6DFD0
palette[2] = vec3(1.0, 0.710, 0.278);   // lantern orange #FFB547
palette[3] = vec3(0.949, 0.549, 0.157); // pumpkin orange #F28C28
palette[4] = vec3(0.310, 0.478, 0.416); // mossy teal #4F7A6A
palette[5] = vec3(0.302, 1.0, 0.765);   // ectoplasm green #4DFFC3
```

## Live filter mode

### src/modes/live-filter.ts

```typescript
export interface FilterHooks {
  notice(text: string): void;
  onHome(): void;
}

export function startFilter(renderer: WebGLRenderer, overlay: HTMLElement, hooks: FilterHooks): () => void;
// Requests the camera, creates the filter scene and starts the render loop. Returns a
// stop function that stops all camera tracks, calls renderer.setAnimationLoop(null) and
// disposes the scene.
```

Steps:

1. Inside the caller (the "Live filter" handler in main.ts), call navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }). On rejection, check the error name: 'NotAllowedError' shows "Camera permission denied"; 'NotFoundError' shows "No camera found"; 'NotSupportedError' shows "Camera needs HTTPS"; any other shows "Could not start the camera". All return to the home screen. On success, pass the stream to startFilter.
2. Create a video element: document.createElement('video') with playsInline = true, muted = true, autoplay = true, srcObject = stream. Wait for the 'loadedmetadata' event, then call video.play().
3. Create the scene: OrthographicCamera(-1, 1, 1, -1, 0, 1) and Scene with no background. Create a PlaneGeometry(2, 2) and a ShaderMaterial with the filter shaders and the uniforms listed in filter-shader.ts. The uVideo uniform is a THREE.VideoTexture(video) with colorSpace = NoColorSpace, because all grading maths in the shader works on the raw sRGB values, the palette constants are sRGB, and the fragment shader writes gl_FragColor directly with no colorspace include; with an sRGB texture the shader would receive linear values and three.js does not convert ShaderMaterial output, so the image would look too dark. The uPalette uniform is a Uniform(palette) where palette is a Float32Array(18) holding the 6 RGB triples. Create a Mesh(geometry, material) and add it to the scene.
4. The stop function: stream.getTracks().forEach(t => t.stop()), renderer.setAnimationLoop(null), dispose the geometry, material and texture.
5. startFilter calls renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)) and renderer.setSize(window.innerWidth, window.innerHeight) at start and on every window resize, and the stop function removes that resize listener.
6. Render loop: renderer.setAnimationLoop(time => { update uniforms; renderer.render(scene, camera); }). uResolution is (renderer.domElement.width, renderer.domElement.height). uCover is coverFit(video.videoWidth, video.videoHeight, renderer.domElement.width, renderer.domElement.height). uMirror is 1 if the current facing mode is 'user', 0 otherwise. uCell is the slider's block size in CSS pixels multiplied by renderer.getPixelRatio(), because gl_FragCoord is in device pixels. The slider and pinch still work in CSS pixels (8 to 40). uStrength and uReducedMotion come from the HUD. uTime is time / 1000. uHasDepth is 1 if depth data exists, 0 otherwise.
7. Flip: stop all tracks, request the other facing mode and restart from step 1. Keep the facing mode in a variable so the shader knows whether to mirror.
8. Capture: renderer.render(scene, camera); renderer.domElement.toBlob(blob => { if (!blob) return; const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.download = 'hauntblock-filter.png'; a.href = url; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); lastCapture = blob; }, 'image/png'). The object URL is revoked after a 1000 ms timeout instead of immediately, because Safari can cancel a download whose URL was revoked at once. Export getLastCapture(): Blob | null, which returns lastCapture.
9. Pinch on the canvas: listen to 'touchstart', 'touchmove' and 'touchend' on renderer.domElement. When two touches are present, track the distance between them and scale uCell by the pinch ratio. Clamp to 8 to 40.

## Depth worker

### src/filter/depth-worker.ts

```typescript
// A module Web Worker.
// Import { pipeline, RawImage } from '@huggingface/transformers'.
// On the first message, call pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { device: 'webgpu', dtype: 'fp16' }) and store the result.
// While loading, postMessage({ kind: 'loading' }).
// When ready, postMessage({ kind: 'ready' }).
// On subsequent messages (an ImageBitmap), turn it into an image the pipeline accepts: draw it onto an OffscreenCanvas of the same size, then call RawImage.fromCanvas(canvas), then close the bitmap. The pipeline result has a depth field, a RawImage whose data is already 0 to 255 with 255 nearest; post { kind: 'data', width: depth.width, height: depth.height, data } where data is a Uint8Array copy, and transfer its buffer.
// On any error, postMessage({ kind: 'error', message: string }).
```

### src/modes/live-filter.ts integration

1. If navigator.gpu exists, create the worker: new Worker(new URL('../filter/depth-worker.ts', import.meta.url), { type: 'module' }).
2. On { kind: 'loading' }, call hooks.notice('Depth model downloading (about 50 MB)').
3. On { kind: 'ready' }, call hooks.notice('Depth ready'); after 3 seconds, call hooks.notice('') to clear it.
4. On { kind: 'data' }, upload the data to uDepth (a DataTexture(data, width, height, RedFormat, UnsignedByteType) with minFilter and magFilter LinearFilter) and set uHasDepth to 1.
5. On { kind: 'error' }, call hooks.notice('Depth unavailable') and stop sending frames to the worker.
6. Use the depth scheduler: in the render loop, if shouldRequest(state, time) is true, create an ImageBitmap from the video at 256 px wide (createImageBitmap with resizeWidth 256), post it to the worker, call markPending(state, time). On the worker reply, call markComplete(state, time). On an error, call markStopped(state).

## Testing strategy

Write Vitest unit tests and fast-check property tests (200 runs each) for every exported function in src/filter/filter-math.ts and src/filter/depth-scheduler.ts. Name the properties LF1, LF2, etc.

### Properties

**LF1: coverFit keeps the video aspect ratio**

For any positive finite videoW, videoH, viewW and viewH, the visible part of the video has aspect ratio videoW / videoH.

**LF2: nearestPaletteIndex always returns a palette index**

For any r, g, b in 0 to 255 and any non-empty palette, nearestPaletteIndex returns an index from 0 to palette.length - 1.

**LF3: nearestPaletteIndex finds the nearest**

For any r, g, b and palette, let i = nearestPaletteIndex(r, g, b, palette). The distance from (r, g, b) to palette[i] is less than or equal to the distance to any other palette entry.

**LF4: cellOf is consistent**

For any two px1 and px2 in the same cell (cellOf(px1, cellSize) === cellOf(px2, cellSize)), cellOf((px1 + px2) / 2, cellSize) is the same cell.

**LF5: clamp returns a value in range**

For any value, min and max where min <= max, clamp(value, min, max) is in [min, max].

**LF6: depth scheduler never allows two pending requests**

Starting from initialState(), applying any sequence of shouldRequest, markPending, markComplete and markStopped, shouldRequest never returns true while the state is 'pending'.

**LF7: depth scheduler respects the 250 ms interval**

If markComplete(state, t1) leaves the state 'idle', shouldRequest(state, t2) returns false for any t2 < t1 + 250.

## Notices

| Case | Text |
|------|------|
| Camera permission denied | Camera permission denied |
| No camera found | No camera found |
| Not HTTPS | Camera needs HTTPS |
| Other camera failure | Could not start the camera |
| Depth model downloading | Depth model downloading (about 50 MB) |
| Depth ready | Depth ready |
| Depth unavailable | Depth unavailable |

## Credits

The Depth Anything V2 Small model is from https://huggingface.co/depth-anything/Depth-Anything-V2-Small and is licensed under Apache-2.0. Credit: "Depth estimation uses Depth Anything V2 (Apache-2.0) from https://huggingface.co/depth-anything/Depth-Anything-V2-Small"

## Invariants

1. The filter uses one WebGLRenderer shared with Build anywhere.
2. The video element is never shown; it only feeds a texture.
3. The front camera is mirrored; the back camera is not.
4. Real colours stay recognisable at all spook strengths.
5. Every cell reads as a soft-edged fitted block, never as flat pixel art.
6. Depth is optional: the filter runs without it, and an error turns it off for the session.
7. At most one depth request is in flight at a time.
8. Depth requests are at least 250 ms apart.
9. All motion (breathing stitches, drifting mist, drifting specks) stops when reduced motion is on.
10. Camera tracks are stopped when returning to the home screen or when flipping.
