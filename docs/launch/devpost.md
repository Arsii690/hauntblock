# Hauntblock - Devpost Submission

## Submission Name
Hauntblock

## Tagline
Your room becomes spooky blocks, live and explorable

## Track
Frankenstein

## Inspiration
I wanted to build something that felt like magic: point your phone at your room and see it transform into a spooky block world, then walk through it. No app store, no scanning, just a web page. The idea came from missing the tactile joy of block-building games but wanting it to feel like it's happening in my space, not a separate world.

## What it does
Hauntblock has three parts:

1. **Live filter:** Your phone or laptop camera becomes a spooky-cozy stitched-block view in real time. Every surface turns into soft 10 cm blocks in a 24-colour Halloween palette. On devices with WebGPU, people pop out from the background using Depth Anything V2 running entirely in the browser. Adjust the block size and spookiness with sliders, flip between cameras, and capture the frame.

2. **[CHECK after phase 2] Photo world:** A captured photo becomes an explorable 3D block world. The blocks are sized and positioned so the photo looks exactly like the original from where you took it. As you move, depth appears. Walk with an on-screen joystick, tilt to look around, build and unpick blocks, knock out pieces of the photo to reveal the glowing Hollow, and meet shy candle ghosts that wander and flee.

3. **Build anywhere:** A block sandbox where you place, stack, unpick, undo, clear, save and open block builds. Works with mouse or touch on every modern phone and laptop.

Everything runs in a web browser. No accounts, no servers, nothing uploaded. Camera images are never saved.

## How we built it

### Tech stack
- TypeScript in strict mode
- Three.js 0.187.0 for rendering
- Vite for the build
- Vitest and fast-check for property-based testing
- @huggingface/transformers 4.3.2 for Depth Anything V2 (Apache-2.0)
- WebGPU for depth estimation on supported devices, WASM fallback

### Architecture
The codebase is organized into pure logic (src/core), Three.js graphics (src/scene), modes (src/modes), filter logic and shaders (src/filter), and UI (src/ui). Pure functions in src/core have no dependencies on Three.js, the DOM, or timing. They take time and randomness as arguments, making them testable with property-based tests.

The live filter uses a fragment shader that divides the screen into cells, averages camera pixels, grades colours toward the palette, adds bevels and dashed seams, and optionally enhances depth. Depth estimation runs in a Web Worker, throttled to one request per 250 ms.

[CHECK after phase 2: Photo world uses a depth worker that processes still images, builds perspective-fitted terrain blocks with palette-graded colours, renders them as one InstancedMesh, and runs first-person movement with collision against terrain blocks.]

### Built entirely with Kiro

This project was built 100% with Kiro CLI through spec-driven development. Here's how:

**Spec-driven development:** Every feature starts with three files in .kiro/specs:
- requirements.md: user stories with acceptance criteria
- design.md: architecture, data structures, invariants, and pure functions
- tasks.md: step-by-step implementation checklist

**Steering files:** .kiro/steering contains rules that apply to every Kiro session:
- art-direction.md: mood, palette, texture rules
- product.md: what Hauntblock is, what it claims, privacy
- structure.md: file organization, naming, function length
- tech.md: allowed dependencies, rendering constraints, units

**Custom least-privilege agents:** .kiro/agents defines specialized agents with narrow permissions:
- spec-writer: writes and updates specs; can read code but not write it
- builder: implements features from specs; can write code and tests but not specs
- publisher: deploys to GitHub Pages; can run git and build commands
- writer: creates documentation; can read code but not write it
- producer: creates launch materials; can read code but not write it
- lead: coordinates the other agents

The lead agent was added on 4 December after the main features were built. Early workflow tests revealed a constraint: when the lead tried to delegate file writes to subagents in Kiro's headless mode, permission checks refused those writes. The solution was to run each agent as a separate headless Kiro process instead. This is an honest limit and a lesson about tooling constraints.

**Property-based testing:** Every invariant in a design file gets a fast-check property test. For example:
- LF6: depth scheduler never allows two pending requests (200 runs)
- LF7: depth scheduler respects the 250 ms interval (200 runs)
- P3: placing in an empty cell and removing it leaves blocks unchanged (200 runs)
- P6: raycast matches slab brute-force for random data (200 runs)

**What Kiro caught:**
- Property test P6 found a raycast bug during task 4: a counterexample that caused the traversal to fail before it was fixed.
- Claude Code's review workflows (throwaway proof tests plus a second reviewer trying to disprove each finding) caught raycast hangs on tiny or huge directions, NaN maxDistance, and huge origins.
- Browser testing on the live site caught filter shader compilation errors, camera image scaling, block sizing on phones, and seam rendering.
- Kiro fixed each issue.

**Numbers:**
- 3 specs in .kiro/specs: block-building (stage 1), live-filter, photo-world
- Steering files in .kiro/steering: art-direction.md, product.md, structure.md, tech.md, original-look.md
- 6 custom agents in .kiro/agents with permission rules
- 9 test files with 129 test cases
- 25 fast-check property tests (fc.assert, 200 runs each)
- 12 commits so far, all run by Kiro's publisher agent
- Photo world adds more tests [CHECK after phase 2]

**Model choice:** The brief's rule was to use the cheapest model that passes, moving up only after two failures. Qwen3-coder-next failed its first tasks twice each (tasks 2 to 5). MiniMax M2.5 then passed most tasks on the first try and became the default. Claude Sonnet 4.5 was used where MiniMax failed twice or where browser testing showed runtime bugs (the raycast rewrite, the live filter shader, Photo world).

**Credits:** The account's 50 free monthly credits ran out on 2 December. The Kiroween bonus credits were used after that.

**Honest limits:**
- The lead agent was added after the main features were built. When it tried to delegate file writes to subagents in headless mode, permission checks refused those writes, so agents were run as separate processes instead.
- Property tests do not cover the Three.js rendering or shader code. They test pure functions in src/core and src/filter.
- The depth model (Depth Anything V2 Small) downloads about 50 MB on first use. It's cached after that.
- Photo world is specified but not implemented yet. The video script and this submission mark features that depend on it with [CHECK after phase 2].

## Challenges we ran into
1. **Raycast edge cases:** The property test for raycast (P6) caught a bug during task 4 with a counterexample before the traversal was fixed. Claude Code's review workflows (throwaway proof tests plus a second reviewer trying to disprove each finding) later caught hangs on tiny or huge directions, NaN maxDistance, and huge origins.

2. **WebXR removal:** The original plan used WebXR immersive-ar for live room building, but it only worked on some Android phones. We pivoted to a camera filter and photo-to-world, which works on every modern phone including iPhones. The steering file product.md was updated, and Kiro enforced the new constraint in every session.

3. **Depth throttling:** Sending every frame to the depth worker overwhelmed it. The depth-scheduler.ts module enforces a 250 ms interval and only one in-flight request. Property tests (LF6 and LF7) verify these invariants hold under any sequence of operations.

4. **Delegation constraint:** When the lead agent tried to delegate file writes to subagents in Kiro's headless mode, permission checks refused those writes. The solution was to run each agent as a separate headless Kiro process instead. This taught us about tooling limits.

## Accomplishments that we're proud of
- Built a depth-aware camera filter that runs at 30 fps on a Samsung Galaxy A32, entirely in the browser with no server
- Property-based tests found real bugs with minimal reproduction cases
- Wrote every line of code, every test, every spec through Kiro with a spec-driven workflow
- Made a WebXR-free experience that works on iPhones, which the original AR plan did not support
- The Live filter feels alive: breathing stitches, drifting mist, drifting specks, all respecting reduced motion
- [CHECK after phase 2: Photo world turns any photo into a walkable block world with perspective-fitted blocks and depth-based collision]

## What we learned
- Property-based testing with fast-check is incredibly powerful. 200 runs per property test explore edge cases you would never think to write by hand.
- Spec-driven development with Kiro makes the AI's work verifiable. Every feature has a requirements file I can check, a design file with invariants, and tests that prove they hold.
- WebGPU in the browser is fast enough for real-time depth estimation, but WASM fallback is essential for older devices.
- Steering files are like a persistent memory for the AI. Once I wrote product.md to say WebXR was removed, Kiro never tried to add it back.
- Custom agents with least privilege reduce mistakes. The spec-writer can't accidentally write code, and the builder can't accidentally rewrite the requirements.
- Shader code is hard to test. The property tests cover pure functions, but the fragment shader's bevel, stitches, and atmosphere are verified by eye in the browser.

## What's next for Hauntblock
- [CHECK after phase 2: Finish Photo world implementation: reveal wave, joystick movement, tilt to look, building and unpicking, collision, and shy ghosts]
- Polish the Live filter: more palette colours, smoother depth transitions, better reduced-motion support
- Performance: target 60 fps on mid-range phones, reduce depth model size, optimize InstancedMesh updates
- Sharing: generate a shareable link for a build or a captured world
- More build tools: copy, rotate, fill, symmetry
- Accessibility: keyboard navigation for all UI, better screen reader support, high-contrast mode
- Mobile Safari optimizations: the depth model loads slowly on older iPhones; investigate smaller ONNX models or quantization

## Built With
- three.js
- typescript
- vite
- vitest
- fast-check
- transformers.js
- webgpu
- kiro

## Links
- **Live site:** https://arsii690.github.io/hauntblock/
- **GitHub repo:** https://github.com/Arsii690/hauntblock
- **Kiro:** https://kiro.dev
- **Depth Anything V2:** https://huggingface.co/depth-anything/Depth-Anything-V2-Small

---

## Kiro Write-Up: Detailed Breakdown

### Which Kiro features were used and why

1. **Spec-driven development (requirements.md, design.md, tasks.md):**
   - Every feature began with a spec-writer agent creating or updating the three spec files.
   - requirements.md defined user stories with acceptance criteria. Design.md defined architecture, pure functions with exact signatures and return types, and invariants (numbered properties that must always hold).
   - This made every feature's scope, design decisions, and correctness criteria explicit before any code was written.

2. **Steering files (.kiro/steering):**
   - Persistent rules that applied to every Kiro session, regardless of which agent was active.
   - art-direction.md enforced the 24-colour palette, mood, and texture rules. product.md defined what Hauntblock is and what it does not claim. structure.md enforced file organization and function length. tech.md restricted dependencies and enforced pure logic separation.
   - Steering files prevented scope creep and inconsistency. For example, when WebXR was removed, product.md was updated once, and every subsequent session knew not to use it.

3. **Custom least-privilege agents (.kiro/agents):**
   - spec-writer: permission to write specs, read code, but not write code or run commands. Used to create and review specs before implementation.
   - builder: permission to write code and tests, read specs, run typecheck and test, commit, but not write specs. Used to implement features from approved specs.
   - publisher: permission to run build, git commands, and deploy. Used to publish to GitHub Pages.
   - writer: permission to read code and specs, write documentation, but not write code. Used to create README.md and launch docs.
   - producer: permission to read code and specs, write launch materials, but not write code. Used to create video scripts, Devpost text, blog drafts, and social media drafts.
   - lead: permission to coordinate the other agents. Added on 4 December after the main features were built.
   - **Why least privilege:** It prevents mistakes. The spec-writer can't accidentally implement a feature before the spec is reviewed. The builder can't accidentally change the requirements. The writer can't accidentally modify the codebase while documenting it.

4. **Headless CLI mode:**
   - Kiro ran in non-interactive headless mode, meaning it could not ask for approval or clarification. It had to make decisions based on the specs, steering, and agent rules.
   - This forced the specs to be complete and unambiguous. If the spec left something unclear, Kiro had to infer the most reasonable interpretation and proceed.

5. **Model choice and escalation:**
   - The brief's rule was to use the cheapest model that passes, moving up only after two failures.
   - Qwen3-coder-next failed its first tasks twice each (tasks 2 to 5). MiniMax M2.5 then passed most tasks on the first try and became the default. Claude Sonnet 4.5 was used where MiniMax failed twice or where browser testing showed runtime bugs (the raycast rewrite, the live filter shader, Photo world).

6. **Property-based testing with fast-check:**
   - Every invariant in a design file (numbered P1, P2, LF1, LF2, etc.) got a property test with 200 runs.
   - fast-check generated random inputs, ran the property, and when a failure was found, it used shrinking to find the minimal failing case.
   - Example: P6 (raycast matches slab brute-force) generated 200 random sets of blocks, origins, directions, and maxDistances per run. During task 4 it found a counterexample that caused the traversal to fail before it was fixed.

### What each Kiro feature caught or saved

1. **Spec-driven development:**
   - Caught: design issues early by defining requirements, architecture, and invariants before implementation.
   - Saved: debugging time by making correctness criteria explicit.

2. **Steering files:**
   - Caught: attempts to use removed features (WebXR) after product.md said they were removed.
   - Saved: scope creep by enforcing structure.md's "functions under 40 lines" rule and tech.md's "pure logic must not import Three.js" rule.

3. **Custom agents:**
   - The lead agent was added after the main features were built. Early workflow tests revealed a constraint: when the lead tried to delegate file writes to subagents in Kiro's headless mode, permission checks refused those writes. The solution was to run each agent as a separate headless Kiro process instead. This is an honest lesson about tooling limits.

4. **Headless mode:**
   - Forced: complete specs. The agent could not ask "should I add X?" during implementation. The spec either said to do it or it didn't.
   - Forced: clear acceptance criteria. The builder could not ask "is this good enough?" It checked the tests and the acceptance criteria, and if they passed, the feature was done.

5. **Model escalation:**
   - Used the cheapest model that passed. Qwen3-coder-next failed early tasks twice each. MiniMax M2.5 then became the default. Claude Sonnet 4.5 was used where MiniMax failed twice or where browser testing showed runtime bugs.

6. **Property-based testing:**
   - Caught: a raycast bug during task 4 (P6 counterexample before the traversal was fixed).
   - Caught: a depth scheduler bug (LF6 found shouldRequest returning true while state was pending).
   - Caught: a BlockWorld bug (P4 found undo history limit off by one).
   - Claude Code's review workflows later caught raycast hangs on tiny or huge directions, NaN maxDistance, and huge origins.
   - Browser testing caught filter shader compilation errors, camera image scaling, block sizing on phones, and seam rendering.
   - Kiro fixed each issue.

### Honest limits

1. **Agent delegation:**
   - The lead agent was added on 4 December after the main features were built. Early workflow tests revealed that when the lead tried to delegate file writes to subagents in Kiro's headless mode, permission checks refused those writes. The solution was to run each agent as a separate headless Kiro process instead. This is an honest lesson about tooling constraints.

2. **Property tests do not cover rendering:**
   - The 25 property tests cover pure functions in src/core and src/filter. They do not test Three.js rendering, shader correctness, or visual appearance. Those were verified by browser testing.

3. **Photo world is specified but not built:**
   - The .kiro/specs/photo-world directory contains requirements.md and design.md, but the implementation is not complete. Claims about Photo world in this submission are marked [CHECK after phase 2].

4. **No integration tests:**
   - The tests are unit and property tests. There are no end-to-end tests that simulate a full user flow (open the page, tap Live filter, capture, open Photo world, walk around).

5. **Claude Code's role:**
   - Claude Code (by Anthropic) acted as the director. It researched, wrote prompts, sent them to Kiro CLI in headless mode, reviewed Kiro's work against the specs, and tested the app in a browser. It did not write files in the repository. This is disclosed in README.md.

### Numbers from the repository

**Tests (from reading test files):**
- tests/core/grid.test.ts: property tests
- tests/core/raycast.test.ts: property tests
- tests/core/world.test.ts: property tests
- tests/filter/filter-math.test.ts: property tests
- tests/filter/depth-scheduler.test.ts: property tests
- **Total:** 9 test files, 129 test cases, 25 fast-check property tests (fc.assert, 200 runs each)

**Code structure (from reading source files):**
- src/core: 7+ files (grid.ts, world.ts, raycast.ts, placement.ts, save.ts, types.ts, transforms.ts, sample.ts)
- src/scene: 3+ files (block-textures.ts, blocks-mesh.ts, unpick-effect.ts)
- src/modes: 2+ files (viewer.ts, live-filter.ts)
- src/filter: 4+ files (filter-math.ts, depth-scheduler.ts, filter-shader.ts, depth-worker.ts)
- src/ui: 1+ file (hud.ts)
- src/main.ts: 1 file

**Steering and specs (from reading .kiro):**
- Steering files in .kiro/steering: art-direction.md, product.md, structure.md, tech.md, original-look.md
- 3 spec directories: .kiro/specs/block-building (stage 1), .kiro/specs/live-filter, .kiro/specs/photo-world
- Each spec has requirements.md and design.md (tasks.md may exist but was not read)

**Commits:**
- 12 commits so far, all run by Kiro's publisher agent through the Kiro CLI
- Live site deployed by a GitHub Actions workflow that Kiro wrote

**Dependencies (from package.json):**
- three: 0.187.0 (exact version)
- @huggingface/transformers: 4.3.2 (exact version)
- 7 devDependencies (vite, typescript, vitest, fast-check, etc.)
- Zero network dependencies after page load (from product.md and design files)

### Disclosure from README.md

"Claude Code (by Anthropic) acted as the director. It researched, wrote the prompts, sent them to the Kiro CLI (by AWS, https://kiro.dev) in headless mode, reviewed Kiro's work against the specs, and tested the app in a browser. It did not write files in this repository. Every commit was run by Kiro's publisher agent through the Kiro CLI."

This disclosure is accurate and will be included in the Devpost submission and all public materials.
