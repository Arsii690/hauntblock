# Tasks: Polish

- [x] 1. Living home screen
  - Files to create:
    - src/scene/attract-scene.ts
  - Files to modify:
    - src/main.ts
    - src/ui/hud.ts
    - src/ui/hud.css
  - Implementation steps:
    1. Create src/scene/attract-scene.ts:
       - Import Scene, PerspectiveCamera, Fog, Mesh, CircleGeometry, MeshStandardMaterial, Points, BufferGeometry, Float32BufferAttribute, PointsMaterial, AdditiveBlending, WebGLRenderer, Color from three.
       - Import OrbitControls from three/addons/controls/OrbitControls.js.
       - Import addLights from ./lights.
       - Import createBlockMaterials from ./block-textures.
       - Import BlocksMesh from ./blocks-mesh.
       - Import sampleBuild from ../core/sample.
       - Export interface AttractScene with scene: Scene, camera: PerspectiveCamera, controls: OrbitControls, fireflies: Points, start(): void, stop(): void.
       - Export function createAttractScene(renderer: WebGLRenderer): AttractScene.
       - Inside createAttractScene:
         - Create Scene with background new Color('#1C1528') and fog new Fog('#2B2140', 2, 6).
         - Call addLights(scene).
         - Create materials with createBlockMaterials(Math.random).
         - Create blocks with new BlocksMesh(materials).
         - Call blocks.sync(sampleBuild()).
         - Add blocks.group to scene.
         - Create floor disc: const floorGeometry = new CircleGeometry(1.5, 64); const floorMaterial = new MeshStandardMaterial({ color: '#2B2140' }); const floor = new Mesh(floorGeometry, floorMaterial); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.001; scene.add(floor).
         - Create fireflies: const numFireflies = 150; const positions = new Float32Array(numFireflies * 3); const colors = new Float32Array(numFireflies * 3); const originalY = new Float32Array(numFireflies); for (let i = 0; i < numFireflies; i++) { const x = (Math.random() - 0.5) * 1.2; const y = Math.random() * 0.9; const z = (Math.random() - 0.5) * 1.2; positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z; originalY[i] = y; const color = new Color(i % 2 === 0 ? '#FFB547' : '#4DFFC3'); colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b; }
         - Create BufferGeometry, setAttribute('position', new Float32BufferAttribute(positions, 3)), setAttribute('color', new Float32BufferAttribute(colors, 3)).
         - Create PointsMaterial({ size: 0.012, vertexColors: true, transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false, sizeAttenuation: true }).
         - Create Points(geometry, material) and add to scene.
         - Create PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 100) at (0.8, 0.7, 1.0).
         - Create OrbitControls(camera, renderer.domElement) with target.set(0, 0.3, 0), autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches, autoRotateSpeed = 9, maxPolarAngle = Math.PI / 2 - 0.05, minDistance = 0.15, maxDistance = 8. Call controls.update().
         - Define const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches.
         - Define const resizeHandler = () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); }.
         - Define start = () => { window.addEventListener('resize', resizeHandler); renderer.setAnimationLoop((time) => { if (!reducedMotion) { const posAttr = fireflies.geometry.getAttribute('position'); for (let i = 0; i < numFireflies; i++) { posAttr.setY(i, originalY[i] + Math.sin(time / 1000 * 0.5 + i * 0.1) * 0.08); } posAttr.needsUpdate = true; } controls.update(); renderer.render(scene, camera); }); }.
         - Define stop = () => { window.removeEventListener('resize', resizeHandler); renderer.setAnimationLoop(null); }.
         - Return { scene, camera, controls, fireflies, start, stop }.
    2. Modify src/main.ts:
       - Import createAttractScene, AttractScene from ./scene/attract-scene.
       - After creating the HUD, add: const attractScene = createAttractScene(renderer).
       - In init(), after hud.setMode('home'), add: attractScene.start().
       - In onHome handler, add attractScene.start() after hud.setMode('home').
       - In onExplore handler, add attractScene.stop() before hud.setMode('viewer').
       - In onLiveFilter handler, add attractScene.stop() before hud.setMode('filter').
    3. Modify src/ui/hud.css:
       - Add to .home-title: border-bottom: 3px dashed transparent; padding-bottom: 4px; animation: stitch-in 1.2s ease-out forwards;
       - Add @keyframes stitch-in { from { border-image: linear-gradient(to right, transparent, transparent) 1; } to { border-image: linear-gradient(to right, #4DFFC3, #FFF1C1) 1; border-bottom-style: dashed; } }
       - Add @media (prefers-reduced-motion: reduce) { .home-title { animation-duration: 0s; border-image: linear-gradient(to right, #4DFFC3, #FFF1C1) 1; border-bottom-style: dashed; } }
       - Add .home-subtitle { font-size: 14px; color: #A69FB8; margin-top: 8px; text-align: center; }
       - Modify .home-btn: add flex-direction: column; align-items: flex-start; text-align: left; gap: 4px; min-height: 56px;
       - Add .btn-subtitle { font-size: 13px; color: #A69FB8; }
       - Add .home-btn:hover, .home-btn:focus-visible { box-shadow: 0 0 12px rgba(77, 255, 195, 0.4); }
       - Add @media (prefers-reduced-motion: no-preference) { .home-btn { transition: box-shadow 0.2s ease; } }
       - Add .home-footer { position: relative; margin-top: 32px; font-size: 12px; color: #7A6E93; text-align: center; }
       - Add .home-footer a { color: inherit; text-decoration: none; }
       - Add .home-footer a:hover { text-decoration: underline; }
    4. Modify src/ui/hud.ts:
       - In createHomePanel, after creating the title element, add: const subtitle = document.createElement('p'); subtitle.className = 'home-subtitle'; subtitle.textContent = 'Your world, stitched into blocks.'; content.appendChild(subtitle);
       - For liveFilterButton, after setting textContent, add: const liveFilterSub = document.createElement('span'); liveFilterSub.className = 'btn-subtitle'; liveFilterSub.textContent = 'Your camera, stitched live.'; liveFilterButton.appendChild(liveFilterSub);
       - For buildAnywhereButton, after setting textContent, add: const buildAnywhereSub = document.createElement('span'); buildAnywhereSub.className = 'btn-subtitle'; buildAnywhereSub.textContent = 'A cozy block sandbox.'; buildAnywhereButton.appendChild(buildAnywhereSub);
       - For photoWorldButton, after setting textContent, add: const photoWorldSub = document.createElement('span'); photoWorldSub.className = 'btn-subtitle'; photoWorldSub.textContent = 'Walk inside a photo.'; photoWorldButton.appendChild(photoWorldSub);
       - After appending all three buttons to content, add: const footer = document.createElement('div'); footer.className = 'home-footer'; const kiroLink = document.createElement('a'); kiroLink.href = 'https://kiro.ai/'; kiroLink.target = '_blank'; kiroLink.rel = 'noopener'; kiroLink.textContent = 'Made with Kiro'; const middot = document.createTextNode(' \u00B7 '); const sourceLink = document.createElement('a'); sourceLink.href = 'https://github.com/Arsii690/hauntblock'; sourceLink.target = '_blank'; sourceLink.rel = 'noopener'; sourceLink.textContent = 'Source'; footer.appendChild(kiroLink); footer.appendChild(middot); footer.appendChild(sourceLink); content.appendChild(footer);
  - Verification:
    - Run npm test, npm run typecheck, npm run build. All must pass.
    - Open the app in a browser. The home screen shows the attract scene behind the panel, the camera orbits (or stays still with reduced motion), the fireflies drift (or stay still with reduced motion), the title underline stitches in (or appears at once with reduced motion), the subtitle and button subtitles are visible, the cards glow on hover, and the footer links work.

- [x] 2. Filter stitches, third slider, mist and fireflies
  - Files to modify:
    - src/filter/filter-shader.ts
    - src/modes/live-filter.ts
    - src/ui/hud.ts
    - src/main.ts
  - Implementation steps:
    1. Modify src/filter/filter-shader.ts:
       - Add uniform float uStitchStrength; to the uniform declarations in filterFragmentShader.
       - In the stitches section (after the existing seam code), add corner cross stitches:
         - Detect corners: vec2 corner = step(0.95, local) + step(local, vec2(0.05)); float isCorner = step(1.0, corner.x + corner.y);
         - If isCorner > 0, compute distance to the two X lines: float d1 = abs(local.x - local.y) / sqrt(2.0); float d2 = abs(local.x - (1.0 - local.y)) / sqrt(2.0); float minDist = min(d1, d2) * uCell;
         - If minDist < 3.0, compute stitch color: vec3 stitchColor = mix(vec3(1.0, 0.945, 0.757), vec3(0.302, 1.0, 0.765), 0.35);
         - Compute stitch strength: float stitchAlpha = smoothstep(3.0, 0.75, minDist) * uStitchStrength;
         - If uReducedMotion is 0, multiply stitchAlpha by (sin(uTime * 2.0) * 0.2 + 0.8).
         - Mix the stitch color into the final color: color = mix(color, stitchColor, stitchAlpha);
       - In the atmosphere section, update the mist: change if (gl_FragCoord.y < uResolution.y / 3.0) to if (gl_FragCoord.y < uResolution.y * 0.45), and change the mix factor from 0.3 to 0.4.
       - Add fireflies after the mist:
         - float cellHash = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
         - if (cellHash > 0.99 && uReducedMotion < 0.5) {
         - float fireflyHash = fract(sin(dot(cell, vec2(78.233, 12.9898))) * 43758.5453);
         - float fireflySize = 3.0 + 2.0 * fireflyHash;
         - float offsetY = sin(uTime * 0.8 + cellHash * 100.0) * 8.0;
         - vec2 fireflyPos = (cell + vec2(0.5, 0.5)) * uCell + vec2(0.0, offsetY);
         - float distToFirefly = length(gl_FragCoord.xy - fireflyPos);
         - if (distToFirefly < fireflySize + 2.0) {
         - float brightness = sin(uTime * 2.0 + cellHash * 100.0) * 0.3 + 0.7;
         - vec3 fireflyColor = step(0.5, fract(cellHash * 0.5)) > 0.5 ? vec3(1.0, 0.710, 0.278) : vec3(0.302, 1.0, 0.765);
         - float fireflyAlpha = smoothstep(fireflySize + 2.0, fireflySize, distToFirefly) * brightness;
         - color = mix(color, fireflyColor, fireflyAlpha);
         - }
         - }
    2. Modify src/modes/live-filter.ts:
       - Add uStitchStrength: { value: 1.0 } to the material's uniforms at creation.
       - Export function setStitchStrength(value: number): void { if (filterState) { filterState.material.uniforms.uStitchStrength.value = clamp(value, 0, 1.5); } }
       - In captureImage, before the toBlob call, add:
         - const flash = document.createElement('div'); flash.style.position = 'fixed'; flash.style.inset = '0'; flash.style.background = 'radial-gradient(circle, rgba(255, 241, 193, 0.6), rgba(255, 241, 193, 0))'; flash.style.pointerEvents = 'none'; flash.style.opacity = '1'; const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; flash.style.transition = reducedMotion ? 'none' : 'opacity 0.25s ease-out'; document.body.appendChild(flash); requestAnimationFrame(() => { flash.style.opacity = '0'; }); setTimeout(() => { flash.remove(); }, 250);
         - const sweep = document.createElement('div'); sweep.style.position = 'fixed'; sweep.style.left = '0'; sweep.style.right = '0'; sweep.style.top = '-2px'; sweep.style.height = '2px'; sweep.style.background = 'linear-gradient(to right, transparent, #4DFFC3, #FFF1C1, #4DFFC3, transparent)'; sweep.style.pointerEvents = 'none'; sweep.style.transition = reducedMotion ? 'none' : 'top 0.4s ease-out'; document.body.appendChild(sweep); requestAnimationFrame(() => { sweep.style.top = '100%'; }); setTimeout(() => { sweep.remove(); }, 400);
       - In the blob callback, after the setTimeout(() => URL.revokeObjectURL(url), 1000), add: hooks.notice('Saved. Find it in Photo world too.'); (the hooks parameter is not currently passed to captureImage, so modify the signature to captureImage(renderer: WebGLRenderer, hooks: FilterHooks): void and pass hooks from the onCapture handler in main.ts).
         - Actually, looking at the current code, captureImage does not receive hooks. Instead, modify captureImage to accept hooks as a second parameter, and in src/main.ts onCapture handler, change captureImage(renderer) to captureImage(renderer, { notice: hud.notice, onHome: handlers.onHome }). Wait, the current onCapture in main.ts calls captureImage(renderer). We need to pass the hooks. The easiest way is to modify captureImage to take a notice callback: captureImage(renderer: WebGLRenderer, notice: (text: string) => void): void, and call notice('Saved. Find it in Photo world too.') in the blob callback. Then in main.ts onCapture, call captureImage(renderer, hud.notice).
    3. Modify src/ui/hud.ts:
       - Add onStitchStrength(value: number): void to HudHandlers.
       - In createFilterPanel, after the spookGroup is appended to slidersContainer, add:
         - const stitchGroup = document.createElement('div'); stitchGroup.className = 'slider-group';
         - const stitchLabel = document.createElement('label'); stitchLabel.className = 'slider-label'; stitchLabel.textContent = 'Stitches'; stitchGroup.appendChild(stitchLabel);
         - const stitchInput = document.createElement('input'); stitchInput.type = 'range'; stitchInput.className = 'slider-input'; stitchInput.min = '0'; stitchInput.max = '150'; stitchInput.value = '100'; let stitchStrength = 1.0; stitchInput.addEventListener('input', () => { stitchStrength = parseInt(stitchInput.value, 10) / 100; handlers.onStitchStrength(stitchStrength); }); stitchGroup.appendChild(stitchInput);
         - slidersContainer.appendChild(stitchGroup);
    4. Modify src/main.ts:
       - Import setStitchStrength from ./modes/live-filter.
       - Add onStitchStrength: (value: number) => { setStitchStrength(value); } to hudHandlers.
       - Modify onCapture handler to call captureImage(renderer, hud.notice) instead of captureImage(renderer).
  - Verification:
    - Run npm test, npm run typecheck, npm run build. All must pass.
    - Open the app, go to Live filter. The third slider (Stitches) appears. Move the slider and check that the stitches change brightness. Hold the phone at arm's length and confirm the corner stitches are visible. Check that the mist is visible up to about 45 percent of the screen. Check that the fireflies drift and twinkle (or stay still with reduced motion). Tap Capture and check that the flash and sweep animate (or appear and disappear at once with reduced motion), and the notice says "Saved. Find it in Photo world too."

- [x] 3. Capture feedback
  - Files to modify:
    - src/modes/live-filter.ts
  - Implementation steps:
    The capture feedback (flash and sweep) is implemented in Task 2 step 2. This task is a no-op verification step.
  - Verification:
    - Run npm test, npm run typecheck, npm run build. All must pass.
    - Open the app, go to Live filter, tap Capture. Check that a white-gold flash appears and fades over 250 ms, a thread sweep moves from top to bottom over 400 ms, and the notice says "Saved. Find it in Photo world too." With reduced motion, the flash and sweep appear and disappear without animating.

- [ ] 4. index.html sharing tags and favicon
  - Files to create:
    - public/favicon.svg
  - Files to modify:
    - index.html
  - Implementation steps:
    1. Modify index.html:
       - Replace the <head> content with:
         - <meta charset="UTF-8">
         - <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
         - <title>Hauntblock: your world, stitched into blocks</title>
         - <meta name="description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere. No accounts, no servers, runs in your browser.">
         - <meta name="theme-color" content="#1C1528">
         - <meta property="og:title" content="Hauntblock: your world, stitched into blocks">
         - <meta property="og:description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere. No accounts, no servers, runs in your browser.">
         - <meta property="og:url" content="https://arsii690.github.io/hauntblock/">
         - <meta property="og:image" content="https://arsii690.github.io/hauntblock/og.png">
         - <meta property="og:type" content="website">
         - <meta name="twitter:card" content="summary_large_image">
         - <meta name="twitter:title" content="Hauntblock: your world, stitched into blocks">
         - <meta name="twitter:description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere.">
         - <meta name="twitter:image" content="https://arsii690.github.io/hauntblock/og.png">
         - <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    2. Create public/favicon.svg:
       - <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
       - <rect x="4" y="5" width="24" height="24" fill="black" opacity="0.15"/>
       - <rect x="4" y="4" width="24" height="24" fill="#8A5A3B"/>
       - <rect x="4" y="4" width="24" height="24" fill="none" stroke="#4DFFC3" stroke-width="1.5" stroke-dasharray="3 3"/>
       - </svg>
  - Verification:
    - Run npm test, npm run typecheck, npm run build. All must pass.
    - Open the app in a browser. Check that the page title in the tab is "Hauntblock: your world, stitched into blocks", the favicon appears in the tab, and the theme-color applies on mobile browsers (the browser chrome color matches #1C1528). Share the URL on a social platform and check that the Open Graph title, description and image appear (the image will not load until public/og.png exists, but the tags should be present).

- [ ] 5. Final check
  - Files to modify:
    None.
  - Implementation steps:
    1. Run npm test, npm run typecheck, npm run build. All must pass.
    2. Manual testing on iPhone, Android and laptop:
       - Home screen: the attract scene renders behind the panel, the camera orbits (or stays still with reduced motion), the fireflies drift (or stay still with reduced motion), the title underline stitches in (or appears at once with reduced motion), the subtitle and button subtitles are visible, the cards glow on hover, and the footer links work.
       - Live filter: the third slider (Stitches) appears, moving it changes the stitch brightness, the corner stitches are visible at arm's length on a phone, the mist is visible up to 45 percent, the fireflies drift and twinkle (or stay still with reduced motion), and the capture flash and sweep animate (or appear and disappear at once with reduced motion).
       - Build anywhere: unchanged, all features work.
       - Photo world: unchanged, the input panel works.
       - Browser: the page title is "Hauntblock: your world, stitched into blocks", the favicon appears in the tab, the theme-color applies on mobile browsers, and sharing the URL shows the Open Graph title, description and image (once og.png exists).
    3. Check that every existing feature stays unchanged:
       - Live filter: mapping, intro, palette grade, two existing sliders (Block size, Spook), depth worker, capture download.
       - Build anywhere: Thread Shelf, Build/Unpick toggle, Undo, Clear, Save file, Open file, auto-save, framing.
       - Photo world: input panel, Take a photo, Choose a photo, Use last capture.
  - Verification:
    - All manual tests pass.
    - npm test, npm run typecheck, npm run build all pass.
    - The experience feels insanely immersive and magical on every phone (iPhone included) and laptop.