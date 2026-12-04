# Design: Polish

## Overview

The polish pass adds three layers of immersive detail: a living home screen with an attract scene and footer links, a more visible and magical live filter with corner stitches and drifting fireflies, and browser sharing polish with Open Graph tags and a favicon. Every existing feature stays unchanged.

## Architecture

The attract scene reuses the existing WebGLRenderer, createBlockMaterials, addLights, the sample build, and the floor disc from viewer.ts. It runs in a new function createAttractScene(renderer: WebGLRenderer): { scene: Scene; camera: PerspectiveCamera; controls: OrbitControls; fireflies: Points; start: () => void; stop: () => void } exported from a new file src/scene/attract-scene.ts. The home screen (src/main.ts and src/ui/hud.ts) calls start() when 'home' mode is shown and stop() when any other mode starts.

The live filter gains a third slider for stitch strength, corner cross stitches in the shader, raised mist, more visible fireflies, and capture feedback animations. The shader adds uniforms uStitchStrength and updates the existing atmosphere section. The HUD adds a third slider group and callback. captureImage adds two DOM animations (flash and sweep) that are created, run once and removed.

index.html gains a full set of sharing and browser polish tags. public/favicon.svg is a hand-drawn SVG of a stitched block. public/og.png is referenced but not created by this spec; the owner will produce it later with video tools.

## Attract scene

### src/scene/attract-scene.ts

```typescript
import {
  Scene,
  PerspectiveCamera,
  Fog,
  Mesh,
  CircleGeometry,
  MeshStandardMaterial,
  Points,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
  AdditiveBlending,
  WebGLRenderer,
  Color,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { addLights } from './lights';
import { createBlockMaterials } from './block-textures';
import { BlocksMesh } from './blocks-mesh';
import { sampleBuild } from '../core/sample';

export interface AttractScene {
  scene: Scene;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  fireflies: Points;
  start(): void;
  stop(): void;
}

export function createAttractScene(renderer: WebGLRenderer): AttractScene;
// Creates the attract scene with the sample build, lights, floor disc, fog and fireflies.
// Returns an object with scene, camera, controls, fireflies, start() and stop().
```

Steps:

1. Create Scene with background new Color('#1C1528') and fog new Fog('#2B2140', 2, 6).

2. Add lights with addLights(scene).

3. Create the sample build: const materials = createBlockMaterials(Math.random); const blocks = new BlocksMesh(materials); blocks.sync(sampleBuild()); scene.add(blocks.group).

4. Create floor disc: CircleGeometry(1.5, 64), MeshStandardMaterial({ color: '#2B2140' }), rotation.x = -Math.PI / 2, position.y = -0.001.

5. Create fireflies: about 150 points randomly placed in a box from -0.6 to 0.6 on X, 0 to 0.9 on Y, -0.6 to 0.6 on Z (the sample build is roughly centered at the origin and extends from about -0.3 to 0.3 on X and Z, 0 to 0.9 on Y). Each point's Y drifts upward with time (implemented in the render loop). Colors: half #FFB547, half #4DFFC3, assigned per point and stored in a color attribute. Use PointsMaterial({ size: 0.012, vertexColors: true, transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false, sizeAttenuation: true }).

6. Create PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 100) at (0.8, 0.7, 1.0).

7. Create OrbitControls(camera, renderer.domElement) with target (0, 0.3, 0), autoRotate = true, autoRotateSpeed = 360 / 40 = 9, maxPolarAngle = Math.PI / 2 - 0.05, minDistance = 0.15, maxDistance = 8. Call controls.update(). If prefers-reduced-motion, set autoRotate = false.

8. start(): renderer.setAnimationLoop((time) => { update firefly drift; controls.update(); renderer.render(scene, camera); }). The loop runs at the display's refresh rate; limiting to 30 fps is not required (the browser's compositor throttles background tabs automatically).

9. stop(): renderer.setAnimationLoop(null).

10. Firefly drift: each firefly's Y position is originalY + sin(time / 1000 * 0.5 + index * 0.1) * 0.08 (8 cm amplitude, slow drift). Store the original Y positions in a Float32Array at creation time. In the render loop, if reduced motion is off, loop over the positions attribute and update the Y values, then set needsUpdate = true. If reduced motion is on, do not update the positions.

11. The firefly colors are set at creation: for each point, if index modulo 2 is 0, color = new Color('#FFB547'), else color = new Color('#4DFFC3'). Store the colors in a Float32BufferAttribute('color', numPoints, 3) and set it on the geometry.

12. On window resize, update camera.aspect = window.innerWidth / window.innerHeight and camera.updateProjectionMatrix(). The resize listener is added in start() and removed in stop().

### src/main.ts changes

Import createAttractScene from '../scene/attract-scene'. After creating the HUD, call const attractScene = createAttractScene(renderer). In init(), after hud.setMode('home'), call attractScene.start(). In onHome, call attractScene.start(). In onExplore and onLiveFilter, call attractScene.stop() before starting the mode. The attract scene is never disposed; it is reused every time the user returns to Home.

The attract scene's canvas is the same renderer.domElement that the modes use. When a mode starts, calling attractScene.stop() stops the attract loop, and the mode's start function calls renderer.setAnimationLoop with its own loop. When the user returns to Home, the mode's stop function calls renderer.setAnimationLoop(null), and onHome calls attractScene.start(), which sets the renderer's animation loop to the attract loop. The renderer's domElement stays visible at all times; the scene rendered changes.

## Home screen polish

### src/ui/hud.css changes

1. .home-title gains a border-bottom: 3 px dashed transparent (the border is there but invisible at start). After the home screen appears, animate the border with a linear-gradient from #4DFFC3 to #FFF1C1 that reveals from left to right. Use a CSS animation named stitch-in with duration 1.2 s, animating border-image: linear-gradient(to right, #4DFFC3, #FFF1C1) 1 and border-bottom-style: dashed. The dashed style has stroke-dasharray 6 px 4 px (6 px dash, 4 px gap). The animation is applied when the .home-panel is shown. If prefers-reduced-motion, animation-duration: 0 s (the underline appears at once). The gradient stays after the animation ends (animation-fill-mode: forwards).

2. Add .home-subtitle below .home-title: font-size: 14 px; color: #A69FB8; margin-top: 8 px; text-align: center.

3. .home-btn becomes a card: add flex-direction: column; align-items: flex-start; padding: 16 px 20 px; text-align: left; gap: 4 px. The title is the existing textContent. Add a subtitle element (a <span class="btn-subtitle">) with font-size: 13 px; color: #A69FB8.

4. .home-btn:hover gains box-shadow: 0 0 12 px rgba(77, 255, 195, 0.4); transition: box-shadow 0.2 s ease (unless prefers-reduced-motion, then no transition). The same for :focus-visible.

5. Add .home-footer: position: relative; margin-top: 32 px; font-size: 12 px; color: #7A6E93; text-align: center. Inside, the links are <a> with color: inherit; text-decoration: none. On hover, text-decoration: underline.

### src/ui/hud.ts changes

In createHomePanel:

1. After the title, add a subtitle element:

```typescript
const subtitle = document.createElement('p');
subtitle.className = 'home-subtitle';
subtitle.textContent = 'Your world, stitched into blocks.';
content.appendChild(subtitle);
```

2. Each button's textContent stays (that becomes the card title). After creating each button, before appending it, add a subtitle <span>:

```typescript
const liveFilterButton = document.createElement('button');
liveFilterButton.className = 'btn home-btn';
liveFilterButton.textContent = 'Live filter';
const liveFilterSub = document.createElement('span');
liveFilterSub.className = 'btn-subtitle';
liveFilterSub.textContent = 'Your camera, stitched live.';
liveFilterButton.appendChild(liveFilterSub);
```

Repeat for "Build anywhere" with subtitle "A cozy block sandbox." and "Photo world" with subtitle "Walk inside a photo."

3. After the three buttons, add the footer:

```typescript
const footer = document.createElement('div');
footer.className = 'home-footer';

const kiroLink = document.createElement('a');
kiroLink.href = 'https://kiro.ai/';
kiroLink.target = '_blank';
kiroLink.rel = 'noopener';
kiroLink.textContent = 'Made with Kiro';

const middot = document.createTextNode(' \u00B7 ');

const sourceLink = document.createElement('a');
sourceLink.href = 'https://github.com/Arsii690/hauntblock';
sourceLink.target = '_blank';
sourceLink.rel = 'noopener';
sourceLink.textContent = 'Source';

footer.appendChild(kiroLink);
footer.appendChild(middot);
footer.appendChild(sourceLink);
content.appendChild(footer);
```

## Live filter stitches and magic

### src/filter/filter-shader.ts changes

1. Add uniform float uStitchStrength; (default 1.0) to the shader's uniform declarations.

2. In the stitches section (step 5 of the existing shader), after the existing seam groove, add corner cross stitches. At each cell corner (localX near 0 or 1, localY near 0 or 1), draw a small glowing X. The X is two lines: one from (-2.5 px, -2.5 px) to (2.5 px, 2.5 px), one from (2.5 px, -2.5 px) to (-2.5 px, 2.5 px), each 1.5 px wide. The color is mix(vec3(1.0, 0.945, 0.757), vec3(0.302, 1.0, 0.765), 0.35) (mix of #FFF1C1 and #4DFFC3). The glow is a smoothstep falloff over 3 px. Multiply the stitch brightness by uStitchStrength. If uReducedMotion is 1, the stitches do not breathe; they stay at full brightness.

Corner detection: a corner is at localX < 0.05 or localX > 0.95, and localY < 0.05 or localY > 0.95. At a corner, compute the distance from the pixel to the two lines of the X (line 1: y = x, line 2: y = 1 - x, in local cell space). If the distance to either line is less than 0.75 px (1.5 px wide divided by 2), the pixel is on the stitch. Apply the glow: if distance is less than 3 px, mix the stitch color with the base color by smoothstep(3.0, 0.75, distance) * uStitchStrength.

3. In the atmosphere section (step 7), update the mist: change the bottom third (y < height / 3) to y < height * 0.45, and increase the mist opacity from 0.3 to 0.4.

4. Add fireflies: about 40 specks. Use the existing cell-hash technique with a higher threshold: if fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) > 0.99, the cell has a firefly. Each firefly is 3 to 5 px: size = 3.0 + 2.0 * fract(sin(dot(cell, vec2(78.233, 12.9898))) * 43758.5453). The firefly drifts upward: offsetY = sin(uTime * 0.8 + cellHash) * 8.0. It twinkles: brightness = sin(uTime * 2.0 + cellHash) * 0.3 + 0.7. Color is #FFB547 if cellHash modulo 2 is 0, else #4DFFC3 (use step(0.5, fract(cellHash * 0.5)) to pick). Draw the firefly at the cell center plus the offset, with a soft glow (smoothstep falloff over 2 px). If uReducedMotion is 1, no fireflies (skip this section).

### src/modes/live-filter.ts changes

1. Add uStitchStrength: { value: 1.0 } to the material's uniforms at creation.

2. Export setStitchStrength(value: number): void, which sets filterState.material.uniforms.uStitchStrength.value = clamp(value, 0, 1.5).

3. In captureImage, after calling renderer.domElement.toBlob and before the blob callback, add capture feedback animations:

```typescript
// Flash
const flash = document.createElement('div');
flash.style.position = 'fixed';
flash.style.inset = '0';
flash.style.background = 'radial-gradient(circle, rgba(255, 241, 193, 0.6), rgba(255, 241, 193, 0))';
flash.style.pointerEvents = 'none';
flash.style.opacity = '1';
flash.style.transition = 'opacity 0.25s ease-out';
document.body.appendChild(flash);

// Trigger fade out
requestAnimationFrame(() => {
  flash.style.opacity = '0';
});

// Remove after animation
setTimeout(() => {
  flash.remove();
}, 250);

// Sweep
const sweep = document.createElement('div');
sweep.style.position = 'fixed';
sweep.style.left = '0';
sweep.style.right = '0';
sweep.style.top = '-2px';
sweep.style.height = '2px';
sweep.style.background = 'linear-gradient(to right, transparent, #4DFFC3, #FFF1C1, #4DFFC3, transparent)';
sweep.style.pointerEvents = 'none';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
sweep.style.transition = reducedMotion ? 'none' : 'top 0.4s ease-out';
document.body.appendChild(sweep);

// Trigger sweep
requestAnimationFrame(() => {
  sweep.style.top = '100%';
});

// Remove after animation
setTimeout(() => {
  sweep.remove();
}, 400);
```

Then, in the blob callback, after the download code, change the notice from the current '' to 'Saved. Find it in Photo world too.'

4. If prefers-reduced-motion is true, set the flash and sweep transition to 'none', but still create and remove them (they appear and disappear without animating).

### src/ui/hud.ts changes

In createFilterPanel, after the Spook slider group, add a third slider group for Stitches:

```typescript
const stitchGroup = document.createElement('div');
stitchGroup.className = 'slider-group';

const stitchLabel = document.createElement('label');
stitchLabel.className = 'slider-label';
stitchLabel.textContent = 'Stitches';
stitchGroup.appendChild(stitchLabel);

const stitchInput = document.createElement('input');
stitchInput.type = 'range';
stitchInput.className = 'slider-input';
stitchInput.min = '0';
stitchInput.max = '150';
stitchInput.value = '100';
stitchInput.addEventListener('input', () => {
  const stitchStrength = parseInt(stitchInput.value, 10) / 100;
  handlers.onStitchStrength(stitchStrength);
});
stitchGroup.appendChild(stitchInput);

slidersContainer.appendChild(stitchGroup);
```

Add onStitchStrength(value: number) to HudHandlers. In src/main.ts, add the handler: onStitchStrength: (value: number) => { setStitchStrength(value); }, importing setStitchStrength from live-filter.ts.

## Browser and sharing polish

### index.html changes

Replace the current <head> content with:

```html
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Hauntblock: your world, stitched into blocks</title>
  <meta name="description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere. No accounts, no servers, runs in your browser.">
  <meta name="theme-color" content="#1C1528">
  
  <meta property="og:title" content="Hauntblock: your world, stitched into blocks">
  <meta property="og:description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere. No accounts, no servers, runs in your browser.">
  <meta property="og:url" content="https://arsii690.github.io/hauntblock/">
  <meta property="og:image" content="https://arsii690.github.io/hauntblock/og.png">
  <meta property="og:type" content="website">
  
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Hauntblock: your world, stitched into blocks">
  <meta name="twitter:description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere.">
  <meta name="twitter:image" content="https://arsii690.github.io/hauntblock/og.png">
  
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
</head>
```

### public/favicon.svg

Create public/favicon.svg:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect x="4" y="5" width="24" height="24" fill="black" opacity="0.15"/>
  <rect x="4" y="4" width="24" height="24" fill="#8A5A3B"/>
  <rect x="4" y="4" width="24" height="24" fill="none" stroke="#4DFFC3" stroke-width="1.5" stroke-dasharray="3 3"/>
</svg>
```

## Properties

The design has no new pure logic, so no new properties are added. The existing properties from live-filter and other features remain.

## Testing strategy

Manual testing on iPhone, Android and laptop:

1. Home screen: the attract scene renders behind the panel, the camera orbits (or stays still with reduced motion), the fireflies drift (or stay still with reduced motion), the title underline stitches in (or appears at once with reduced motion), the subtitle and button subtitles are visible, the cards glow on hover, and the footer links work.

2. Live filter: the third slider (Stitches) appears, moving it changes the stitch brightness, the corner stitches are visible at arm's length on a phone, the mist is visible up to 45 percent, the fireflies drift and twinkle (or stay still with reduced motion), and the capture flash and sweep animate (or appear and disappear at once with reduced motion).

3. Browser: the page title is "Hauntblock: your world, stitched into blocks", the favicon appears in the tab, the theme-color applies on mobile browsers, and sharing the URL shows the Open Graph title, description and image (once og.png exists).

npm test, npm run typecheck and npm run build must pass for each task.

## Invariants

PO1. The attract scene reuses the existing renderer, materials, lights, floor disc and sample build. It does not create a second renderer or duplicate scene code.

PO2. The attract scene stops when any mode starts and restarts when the user returns to Home.

PO3. The attract scene runs with autoRotate = true and drifting fireflies unless prefers-reduced-motion is true, in which case autoRotate = false and fireflies do not move.

PO4. The home screen title underline animates over 1.2 s unless prefers-reduced-motion is true, in which case it appears at once.

PO5. The capture flash and sweep animate (250 ms and 400 ms) unless prefers-reduced-motion is true, in which case they appear and disappear without animating.

PO6. The live filter gains a third slider for stitch strength (0 to 1.5, default 1.0).

PO7. The shader adds corner cross stitches (an X at each cell corner, 1.5 px wide, 5 px long, with a 3 px glow) multiplied by uStitchStrength.

PO8. The shader raises the mist top edge from height / 3 to height * 0.45 and increases mist opacity from 0.3 to 0.4.

PO9. The shader adds about 40 fireflies (cell-hash threshold > 0.99) that drift upward and twinkle, with no fireflies when uReducedMotion is 1.

PO10. index.html has a full set of Open Graph and Twitter card tags, a theme-color, and a favicon link.

PO11. public/favicon.svg is a 32 by 32 SVG of a stitched block with a dashed seam.

PO12. Every existing feature stays unchanged: the live filter's mapping, intro, palette grade, two existing sliders, depth worker, capture download, Build anywhere's Thread Shelf, controls, auto-save, and framing.
