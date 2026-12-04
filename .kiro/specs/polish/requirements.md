Superseded by .kiro/specs/live-haunt (the owner's pivot on 4 Dec 2026).

# Requirements: Polish

## Overview

The final polish pass makes Hauntblock feel insanely immersive and magical on every phone (iPhone included) and laptop. Every existing feature stays. The polish covers three areas: a living home screen with an attract scene and footer links, a more visible and magical live filter with clearer stitches and mist/fireflies, and browser sharing polish with Open Graph tags and a favicon.

## Living home screen

The home screen (src/main.ts 'home' mode and src/ui/hud.ts .home-panel) is currently a plain dark page with a title and three buttons. It becomes a living, inviting opening:

1. Behind the home panel, render a slow attract scene with the existing Three.js renderer: the sample build (src/core/sample.ts), the existing block materials (src/scene/block-textures.ts createBlockMaterials), the lights (src/scene/lights.ts addLights), violet fog (Fog with color #2B2140, near 2, far 6), a floor disc (CircleGeometry 1.5 m radius, MeshStandardMaterial color #2B2140, rotation.x = -Math.PI / 2, position.y = -0.001), and about 150 drifting firefly specks (Points, colors #FFB547 and #4DFFC3 mixed randomly, additive blending, size 0.012, drifting upward slowly), with the camera orbiting the build once every 40 seconds (OrbitControls with autoRotate = true, autoRotateSpeed = 360 / 40). The attract scene stops when any mode (viewer or filter) starts and restarts when the user returns to Home. With prefers-reduced-motion, the camera is still (autoRotate = false) and the fireflies do not move.

2. The title "Hauntblock" gets a glowing thread underline: a gradient from #4DFFC3 to #FFF1C1 that stitches itself in from left to right over 1.2 s when the home screen appears. Use CSS animation of a dashed border-bottom (3 px wide) with stroke-dasharray and stroke-dashoffset, animating dashoffset from the full length to 0. If reduced motion is on, skip the animation and show the full underline at once. Add a one-line subtitle below the title: "Your world, stitched into blocks." (font-size 14 px, color #A69FB8, margin-top 8 px).

3. The three buttons become large cards with a short line under each. Each card has a title (the existing button text) and a subtitle: "Live filter", "Your camera, stitched live."; "Photo world", "Walk inside a photo."; "Build anywhere", "A cozy block sandbox." (subtitle font-size 13 px, color #A69FB8, margin-top 4 px). The cards have a soft glow on hover and focus (box-shadow 0 0 12 px rgba(77, 255, 195, 0.4) on hover, transition 0.2 s ease unless reduced motion). Minimum height 56 px. The panel style follows the steering rules (background #3A2418, border 3 px solid #5C3A26, border-radius 16 px).

4. A small footer link line at the bottom of the home content (position relative, below the buttons, margin-top 32 px): "Made with Kiro" (a link to https://kiro.ai/) and "Source" (a link to https://github.com/Arsii690/hauntblock), separated by a middot. Font-size 12 px, color #7A6E93 (mist lilac), links inherit color and use text-decoration underline on hover. Both links open in a new tab (target="_blank" rel="noopener").

## Live filter look, more magic

The live filter (src/modes/live-filter.ts and src/filter/filter-shader.ts) keeps the current mapping and intro animation. Three additions make the filter feel more magical:

1. Stitches must be clearly visible at arm's length on a phone. At every tile corner (the four corners of each cell), draw a small glowing cross stitch: an X made of two 1.5 px lines, 5 px long, in color mix(#FFF1C1, #4DFFC3, 0.35), with a 3 px soft glow (implemented in the shader as a smoothstep falloff). The existing seam groove stays. Add a uniform float uStitchStrength (default 1.0) and multiply the stitch brightness by this uniform. Expose uStitchStrength as a third slider in the filter HUD: "Stitches" (range 0 to 1.5, default 1.0). The slider group is added after the Spook slider in .filter-sliders. The HUD callback is onStitchStrength(value: number), and src/modes/live-filter.ts exports setStitchStrength(value: number).

2. Mist and fireflies must be visible. The current shader has low violet mist along the bottom third. Raise the bottom mist's top edge from bottom third (y < height / 3) to up to 45 percent (y < height * 0.45), and increase the mist opacity from 0.3 to 0.4. Add about 40 firefly specks: use the same cell-hash technique as the existing specks, but with a higher threshold (fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) > 0.99) to get about 40. Each firefly is 3 to 5 px (use another hash on cell to pick the size), with a soft glow (smoothstep falloff over 2 px), drifting upward (offset.y = sin(uTime * 0.8 + cellHash) * 8.0) and twinkling (brightness pulses with sin(uTime * 2.0 + cellHash) * 0.3 + 0.7). Color is #FFB547 for half and #4DFFC3 for the other half (use cellHash modulo 2). No fireflies with reduced motion (uReducedMotion == 1).

3. Capture feedback: on Capture (src/modes/live-filter.ts captureImage), show a 250 ms white-gold flash (a full-screen overlay div with background radial-gradient(circle, rgba(255, 241, 193, 0.6), rgba(255, 241, 193, 0)) and pointer-events none, appended to the overlay, animated with CSS opacity 1 to 0 over 250 ms, then removed) and a thread sweep across the screen (a horizontal line div, 2 px tall, background linear-gradient(to right, transparent, #4DFFC3, #FFF1C1, #4DFFC3, transparent), animated with CSS top from -2 px to 100 percent over 400 ms, then removed). After the animations, show the notice "Saved. Find it in Photo world too." The existing download stays.

## Sharing and browser polish

index.html gains the tags that make Hauntblock look professional when shared and bookmarked:

1. <title>Hauntblock: your world, stitched into blocks</title> (replace the existing "Hauntblock").

2. <meta name="description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere. No accounts, no servers, runs in your browser.">

3. <meta name="theme-color" content="#1C1528"> (crypt shadow, the page background).

4. Open Graph tags (before the closing </head>):

```html
<meta property="og:title" content="Hauntblock: your world, stitched into blocks">
<meta property="og:description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere. No accounts, no servers, runs in your browser.">
<meta property="og:url" content="https://arsii690.github.io/hauntblock/">
<meta property="og:image" content="https://arsii690.github.io/hauntblock/og.png">
<meta property="og:type" content="website">
```

5. Twitter card tags (after the Open Graph tags):

```html
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Hauntblock: your world, stitched into blocks">
<meta name="twitter:description" content="A spooky-cozy block-building experience. Turn your camera into stitched blocks, walk inside a photo, or build anywhere.">
<meta name="twitter:image" content="https://arsii690.github.io/hauntblock/og.png">
```

6. <link rel="icon" href="/favicon.svg" type="image/svg+xml"> (before the closing </head>).

7. public/favicon.svg: a small stitched block drawn as SVG, 32 by 32 viewBox, using the palette colors. The block is a simple square (a <rect> with width 24, height 24, x 4, y 4, fill #8A5A3B plank) with a dashed thread seam (a <rect> with the same size but no fill, stroke #4DFFC3, stroke-width 1.5, stroke-dasharray "3 3") and a subtle shadow (<rect> with the same size, offset by 1 px, fill black, opacity 0.15, drawn before the main block).

8. public/og.png is a 1200 by 630 image showing the live filter with stitched blocks, fireflies and mist. The spec references it; it is produced later by the owner with the video tools. The file does not exist yet, but the tags are added now so sharing works once the image is uploaded.

## Constraints

1. Keep every existing feature. Do not change the live filter's mapping, intro animation, depth worker, palette grade, or sliders. Do not change Build anywhere's Thread Shelf, controls, auto-save, or framing. Do not change the photo input panel.

2. The attract scene reuses the existing renderer, materials, lights, floor disc and sample build. It does not create a second renderer or duplicate scene code. When a mode starts, the attract scene is hidden and the mode's scene is shown. When the user returns to Home, the attract scene restarts.

3. The attract scene must not interfere with the modes. When viewer or filter starts, remove the attract scene from the renderer's animation loop, hide its DOM canvas (or render it behind the home panel where it is not visible), and restore it when Home is shown.

4. The attract scene runs at a low frame rate (30 fps) to save battery. The modes run at the display's refresh rate.

5. The stitches shader change keeps the existing seam groove. The cross stitches are added at the corners, not replacing the seams.

6. The capture feedback animations are created and removed in captureImage. They do not persist in the DOM.

7. The home screen footer links are inside .home-content, below the buttons. They scroll with the content if the viewport is too short (though the current design fits on all phones in portrait).

## Non-requirements

1. Do not add new modes or features.

2. Do not change the depth worker's model, the live filter's palette, or the block textures.

3. Do not add analytics, tracking, or network requests.

4. Do not change the font stack. Keep ui-rounded, system-ui, sans-serif.

5. Do not load web fonts.

6. Do not add a loading screen or splash screen.

7. Do not change the auto-save behavior or the saved build format.
