# Tasks

- [x] 1. Project setup: package.json, tsconfig.json, vite.config.ts, index.html and a placeholder src/main.ts
  - Create: package.json, tsconfig.json, vite.config.ts, index.html, src/main.ts
  - package.json: "type": "module"; dependencies: three 0.187.0; devDependencies: @types/three 0.187.0, @types/webxr 0.5.24, vite 8.4.0, typescript 7.0.2, vitest 5.1.2, fast-check 4.11.0, all exact (no ^ or ~); scripts: dev "vite", build "vite build", preview "vite preview", test "vitest run --passWithNoTests", typecheck "tsc --noEmit"
  - tsconfig.json: `{ "compilerOptions": { "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler", "lib": ["ES2022", "DOM"], "strict": true, "noEmit": true, "isolatedModules": true, "skipLibCheck": true, "types": ["vite/client", "webxr"] }, "include": ["src", "tests"] }`
  - vite.config.ts: `import { defineConfig } from 'vitest/config'; export default defineConfig({ base: './', test: { environment: 'node', include: ['tests/**/*.test.ts'] } });`
  - index.html: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `<div id="app"></div>`, `<div id="overlay"></div>` and `<script type="module" src="/src/main.ts"></script>`
  - Properties: none
  - Requirements: none
  - Done when the files are written. Do not run npm in this task: the user runs npm install, then npm test, npm run typecheck and npm run build.

- [x] 2. Core types and grid
  - Create: src/core/types.ts, src/core/grid.ts, tests/core/grid.test.ts
  - Properties: P1, P2, plus the grid unit tests in design.md (Testing strategy)
  - Requirements: 9
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number (for example "P1: ...") that uses numRuns 200.

- [x] 3. Block world
  - Create: src/core/world.ts, tests/core/world.test.ts
  - Properties: P3, P4, P5, plus the world unit test in design.md (Testing strategy)
  - Requirements: 3, 4, 5, 8, 9
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number that uses numRuns 200.

- [x] 4. Raycast
  - Create: src/core/raycast.ts, tests/core/raycast.test.ts
  - Properties: P6, plus the raycast unit tests in design.md (Testing strategy)
  - Requirements: 2, 4, 11
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number that uses numRuns 200.

- [x] 5. Placement and targets
  - Create: src/core/placement.ts (cellOnFace, cellOnSurface, Tool, Target, targetCell), tests/core/placement.test.ts
  - Properties: P7, P8, plus the placement unit tests in design.md (Testing strategy)
  - Requirements: 2, 3, 4, 5
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number that uses numRuns 200.

- [x] 6. Save files
  - Create: src/core/save.ts, tests/core/save.test.ts
  - Properties: P9, P10, P11, plus one unit test for each parseSave failure reason
  - Requirements: 10
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number that uses numRuns 200.

- [x] 7. Rigid transforms
  - Create: src/core/transform.ts, tests/core/transform.test.ts
  - Properties: P12, plus the transform unit tests in design.md (Testing strategy)
  - Requirements: 3, 6
  - Done when npm test, npm run typecheck and npm run build pass, and each listed property has a fast-check test named with its number that uses numRuns 200.

- [x] 8. Sample build
  - Create: src/core/sample.ts, tests/core/sample.test.ts
  - Properties: none
  - Requirements: 11
  - Done when npm test, npm run typecheck and npm run build pass, and sample.test.ts checks that every cell passes isCell, no cell repeats, there are 40 to 120 blocks, and two calls return equal lists.

- [x] 9. Block look: materials, instanced meshes, lights and the unpick effect
  - Create: src/scene/block-textures.ts, src/scene/blocks-mesh.ts, src/scene/lights.ts, src/scene/unpick-effect.ts
  - Properties: none
  - Requirements: 5, 7, 12
  - Done when npm test, npm run typecheck and npm run build pass. Do not claim visual checks; the user checks the look in task 13.

- [x] 10. Interface
  - Create: src/ui/hud.ts, src/ui/hud.css (createHud, HudHandlers and Hud as in design.md)
  - Properties: none
  - Requirements: 1, 2, 5, 7, 8, 10, 12
  - Done when npm test, npm run typecheck and npm run build pass.

- [x] 11. Play Anywhere
  - Create: src/modes/viewer.ts (ModeHooks and startViewer as in design.md)
  - Properties: none
  - Requirements: 11
  - Done when npm test, npm run typecheck and npm run build pass.

- [x] 12. Live mode
  - Create: src/modes/ar.ts (startAr as in design.md)
  - Properties: none
  - Requirements: 2, 3, 4, 5, 6
  - Done when npm test, npm run typecheck and npm run build pass.

- [x] 13. Startup and saving
  - Update: src/main.ts as in design.md (Modes and startup): renderer, world, HUD, feature detection, start options, mode switching, taps, Undo, Clear, auto-save and load, Save file, Open file and notices
  - Properties: none
  - Requirements: 1, 3, 4, 5, 8, 9, 10, 11
  - Done when npm test, npm run typecheck and npm run build pass. Then stop and list these checks for the user to do by hand:
    - Desktop Chrome (`npm run dev`, open http://localhost:5173): the sample arch shows; dragging orbits; a click on the ground or on a block places the selected block; Unpick removes one block with the animation; keys 1 to 5 change the selection; Undo, and Clear with its second tap, work; a reload keeps the build; Save file and then Open file restore it.
    - iPhone (`npm run dev -- --host`, open the Network URL in Safari): the AR not supported notice shows, and touch orbits, places and unpicks.
    - Galaxy A32 (WebXR needs a secure context: connect by USB, run `adb reverse tcp:5173 tcp:5173`, open http://localhost:5173 in Chrome): the start options and the reminder show; Build in your room starts live mode; the surface notice shows until a surface is found; the aiming loop and the ghost show; taps place and stack blocks; Unpick removes one; blocks stay put when you look away and back; Exit AR returns to Play Anywhere with the same build.

- [ ] 14. Final check
  - Run: npm test, npm run typecheck, npm run build; fix failures; report the bundle size
  - Properties: none
  - Requirements: none
  - Done when all three checks pass and the bundle size is recorded.

- [x] 15. Camera framing and swatch ring
  - Update: src/modes/viewer.ts (frame() as in design.md, Play Anywhere flow), src/main.ts (the bounds hook in ModeHooks), src/ui/hud.css (the selected swatch ring)
  - Properties: none
  - Requirements: 7, 11
  - Done when npm test, npm run typecheck and npm run build pass.
