# Hauntblock

Your world, stitched into blocks: a live camera filter and walkable photo worlds in a spooky-cozy block style, in any modern browser.

## Links

**Live:** https://arsii690.github.io/hauntblock/

**Demo video:** [to be added]

**Repo:** https://github.com/Arsii690/hauntblock

![Screenshot](public/og.png)

## What it does

Hauntblock has three parts:

**Live filter:** Turn your phone or laptop camera into a spooky-cozy stitched-block view in real time. Every surface becomes soft 10 cm blocks in a 24-colour Halloween palette. On devices with WebGPU, people pop out from the background using Depth Anything V2 running entirely in the browser. Adjust block size and spookiness with sliders, flip between front and back cameras, add visible corner stitches, and capture the frame. The filter uses a fragment shader that divides the screen into cells, averages camera pixels, grades colours toward the palette, adds bevels and dashed seams, and optionally enhances depth. Low violet mist drifts along the bottom, tiny fireflies twinkle, and a soft vignette completes the spooky-cozy mood.

**Photo world:** A captured photo becomes an explorable 3D block world. The blocks are sized and positioned so the photo looks exactly like the original from where you took it. As you move, depth appears. Walk with an on-screen joystick, tilt to look around, build and unpick blocks, knock out pieces of the photo to reveal the glowing Hollow, and meet shy candle ghosts that wander and flee. Depth comes from Depth Anything V2 Small processed in a Web Worker, with WebGPU preferred and a WebAssembly fallback for still photos. The terrain is rendered as one InstancedMesh with per-instance colour and size. Collision keeps you outside terrain blocks. Ghosts bob gently, choose wander targets in the free space, and flee when you get close.

**Build anywhere:** A block sandbox where you place, stack, unpick, undo, clear, save and open block builds. Works with mouse or touch on every modern phone and laptop. The world uses a pure BlockWorld data structure with raycast placement, property-tested core logic, and auto-save to local storage. No accounts, no servers, nothing uploaded. Camera images are never saved.

## How it works

### Architecture

Three.js and WebGL power the rendering. The live filter runs as a fragment shader pipeline: cover-fit mapping ensures the video fills the screen, per-cell sampling averages 4 video samples at each cell's quarter points, palette grade adjusts colours toward the nearest of 24 Halloween palette colours by a user-controlled strength (keeping real colours recognisable), bevel brightens top and left edges and darkens bottom and right edges so every cell reads as a soft-edged fitted block, dashed stitches in thread gold mixed with ectoplasm green breathe slowly along each cell border, corner cross stitches glow at every tile corner, low violet mist drifts along the bottom 45 percent of the screen, fireflies drift and twinkle, and a soft vignette completes the look. The Stitching intro animation (from art-direction.md) was replaced by a simpler reveal for the filter. Depth enhancement uses Depth Anything V2 Small through Transformers.js in a module Web Worker, with WebGPU preferred (fp16 when shader-f16 is supported) and a WebAssembly fallback (q8 quantization) for devices without WebGPU or when the WebGPU attempt fails.

Photo world turns a photo into a grid of perspective blocks whose front faces tile the photo exactly from the starting viewpoint. Each block is sheared along its own view ray so the photo looks correct from the camera position. The terrain is drawn as one InstancedMesh with per-instance colour (palette-graded from the photo) and size (computed from depth and cell footprint). Knock-outs hide terrain blocks to reveal the Hollow, an inside-out sphere with a deep violet glowing gradient. Shy candle creatures (each a translucent lilac body, two amber eyes of different sizes, a wax candle on the head, and an additive flame sprite) wander between random points in the free space and flee when the player approaches.

Build anywhere uses the BlockWorld, a pure data structure that maps Cell (integer X, Y, Z) to BlockType. Raycasting uses Amanatides and Woo's grid traversal with slab intersection, property-tested against a brute-force slab check on every block. The core logic (src/core) is pure: no Three.js, no DOM, no Date.now or Math.random. Time and randomness are passed as arguments, making every function testable with fast-check property tests.

### Rendering

One InstancedMesh per block type in Build anywhere. Reused Three.js objects (vectors, matrices, geometries, materials, meshes) outside the per-frame loop. Small plain objects returned by src/core functions are created each frame. Pixel ratio capped at 2 outside AR. At most 3,000 blocks.

## Run and test

```bash
npm install
npm run dev        # Open http://localhost:5173
npm test           # Vitest unit and property tests
npm run typecheck  # TypeScript strict mode
npm run build      # Vite production build
```

## How it was built with Kiro

Hauntblock was built 100% with Kiro CLI through spec-driven development, steering files, custom least-privilege agents, property-based testing, and headless mode.

### Spec-driven development

Every feature started with three files in .kiro/specs:

1. **requirements.md:** User stories with acceptance criteria. Example from live filter requirements:

> WHEN the player taps "Live filter", THE SYSTEM SHALL request camera permission with the back camera preferred, inside the click handler.
>
> IF the browser denies camera permission, THEN THE SYSTEM SHALL show "Camera permission denied" and return to the home screen.

2. **design.md:** Architecture, pure function signatures, and numbered invariants. Example from depth scheduler design:

```typescript
export function shouldRequest(state: DepthState, nowMs: number): boolean;
// Returns true if state is 'idle' and nowMs - state.lastRequestTime >= 250.
```

And two invariants:

> **LF6:** depth scheduler never allows two pending requests
>
> **LF7:** depth scheduler respects the 250 ms interval

3. **tasks.md:** Step-by-step implementation checklist.

The spec-writer agent created these files first. Then the builder agent implemented them. Four specs: block-building (14 of 15 tasks checked), live-filter (7 of 7), photo-world (9 of 9), polish (5 of 5).

### Steering files

.kiro/steering contains rules that apply to every Kiro session:

- **art-direction.md:** mood, 24-colour palette, texture rules
- **product.md:** what Hauntblock is, what it claims, privacy
- **structure.md:** file organization, naming, function length
- **tech.md:** allowed dependencies, rendering constraints, units
- **original-look.md:** stage 1 visual overrides

Once product.md said WebXR was removed, Kiro never tried to add it back.

### Custom least-privilege agents

Six agents defined in .kiro/agents with narrow permissions:

- **spec-writer:** writes and updates specs; can read code but not write it
- **builder:** implements features from specs; can write code and tests but not specs. Example permission rules from builder.json:

```json
{
  "capability": "fs_write",
  "match": ["src/**", "tests/**", "public/**", "index.html", "package.json", "tsconfig.json", "vite.config.ts", ".kiro/specs/**/tasks.md"],
  "effect": "allow"
},
{
  "capability": "shell",
  "match": ["npm test", "npm run typecheck", "npm run build", "npm test 2>&1", "npm run typecheck 2>&1", "npm run build 2>&1"],
  "effect": "allow"
}
```

- **publisher:** deploys to GitHub Pages; can run git and build commands
- **writer:** creates documentation; can read code but not write it
- **producer:** creates launch materials; can read code but not write it
- **lead:** coordinates the other agents (added 4 December after the main features were built)

### Headless Kiro CLI

Kiro ran in non-interactive headless mode. It could not ask for approval or clarification. It had to make decisions based on the specs, steering, and agent rules. This forced the specs to be complete and unambiguous.

### Model choice and escalation

The cheapest model that passes, moving up after two failures. MiniMax M2.5 passed most tasks on the first try and became the default. Claude Sonnet 4.5 was used where runtime quality needed it (the raycast rewrite, the live filter shader, Photo world).

### What the process caught

- **Property test P6** (raycast matches slab brute-force) found a bug during task 4: a counterexample that caused the traversal to fail before it was fixed.
- **Claude Code's review workflows** (throwaway proof tests plus a second reviewer trying to disprove each finding) caught raycast hangs on tiny or huge directions, NaN maxDistance, and huge origins.
- **Browser testing** on the live site caught filter shader compilation errors, camera image scaling, block sizing on phones, and seam rendering. Kiro fixed each issue.
- **Property tests LF6 and LF7** verified the depth scheduler never allows two pending requests and respects the 250 ms interval.
- **Property tests P3, P4, P5** verified BlockWorld changes and undo history correctness.

**Numbers:**

- 30 commits, all run by Kiro's publisher agent
- 166 tests in 15 test files, including 35 fast-check property tests (200 runs each)
- Four specs (block-building, live-filter, photo-world, polish)
- Six agents with permission rules

### Honest limits

- **Agent delegation:** The lead agent was added on 4 December after the main features were built. Early workflow tests revealed a constraint: when the lead tried to delegate file writes to subagents in Kiro's headless mode, permission checks refused those writes. The solution was to run each agent as a separate headless Kiro process instead. This is an honest lesson about tooling constraints.
- **Property tests do not cover rendering:** The 35 property tests cover pure functions in src/core, src/filter and src/world. They do not test Three.js rendering, shader correctness, or visual appearance. Those were verified by browser testing.
- **Runtime and visual bugs** were found by browser testing and fixed by Kiro. The property tests caught logic bugs in pure functions; browser testing caught shader compilation errors, camera scaling, and UI layout issues.

## Disclosure

Claude Code (by Anthropic) acted as the director. It researched, wrote the prompts, sent them to Kiro CLI (by AWS, https://kiro.dev) in headless mode, reviewed Kiro's work against the specs, and tested the app in a browser. It did not write files in this repository. Every commit was run by Kiro's publisher agent through the Kiro CLI.

## References and credits

- **Depth Anything V2 Small** (Apache-2.0): https://huggingface.co/depth-anything/Depth-Anything-V2-Small
- **Transformers.js**: https://huggingface.co/docs/transformers.js
- **three.js**: https://threejs.org
- **Vite**: https://vitejs.dev
- **Vitest**: https://vitest.dev
- **fast-check**: https://fast-check.dev
- **Kiro**: https://kiro.dev
- **Demo video voices:** ElevenLabs

## Tools

Built with Kiro CLI. Directed by Claude Code.

## License

MIT
