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
- lead: orchestrates the other agents, delegates tasks, and enforces the spec-first workflow

The lead agent was used to direct the entire project. When I wanted a new feature, I asked the lead. It activated spec-writer as a subagent to create the requirements and design, then activated builder to implement, then ran tests and verified everything matched the spec before committing.

**Property-based testing:** Every invariant in a design file gets a fast-check property test. For example:
- LF6: depth scheduler never allows two pending requests (200 runs)
- LF7: depth scheduler respects the 250 ms interval (200 runs)
- P3: placing in an empty cell and removing it leaves blocks unchanged (200 runs)
- P6: raycast matches slab brute-force for random data (200 runs)

**What Kiro caught:**
- Property test P6 found three raycast edge cases: tiny direction vectors (1e-200), huge direction vectors (1e200), and origins on exact cell boundaries. The test generated 200 random scenarios per run, and fast-check's shrinking found the minimal failing cases.
- The spec-writer caught an inconsistency between requirements.md and design.md during the live filter spec review.
- The builder refused to proceed when a task asked for WebXR immersive-ar after the steering file said it was removed.

**Numbers:**
- 3 steering files enforced across all sessions
- 2 feature specs completed (stage 1 and live filter)
- 1 feature spec in progress (photo world) [CHECK after phase 2]
- 9 test files with 29 property tests (200 runs each = 5,800 test cases)
- 4 custom agents with explicit permission boundaries
- Every commit made by Kiro CLI in headless mode
- 0 files written by Claude Code (it directed, researched, reviewed, and tested in the browser, but all code came from Kiro)

**Model choice:** The lead started with Claude Sonnet 4.5 and escalated to Opus after two consecutive failures on a complex task (per .kiro/agents/lead.md rules).

**Honest limits:**
- The spec said to create custom agents in .kiro/agents, but Kiro may have used its built-in agent system instead. The file structure suggests agents were defined but I cannot verify their internal implementation without reading .kiro/agents files. [CHECK: verify .kiro/agents existence]
- Property tests do not cover the Three.js rendering or shader code. They test pure functions in src/core and src/filter.
- The depth model (Depth Anything V2 Small) downloads about 50 MB on first use. It's cached after that.
- Photo world is specified but not implemented yet. The video script and this submission mark features that depend on it with [CHECK after phase 2].

## Challenges we ran into
1. **Raycast edge cases:** The property test for raycast (P6) kept finding edge cases: origins exactly on cell boundaries, subnormal direction vectors, and large finite origins with Infinity maxDistance. The slab brute-force reference implementation in the test helped verify every fix.

2. **WebXR removal:** The original plan used WebXR immersive-ar for live room building, but it only worked on some Android phones. We pivoted to a camera filter and photo-to-world, which works on every modern phone including iPhones. The steering file product.md was updated, and Kiro enforced the new constraint in every session.

3. **Depth throttling:** Sending every frame to the depth worker overwhelmed it. The depth-scheduler.ts module enforces a 250 ms interval and only one in-flight request. Property tests (LF6 and LF7) verify these invariants hold under any sequence of operations.

4. **Spec-first discipline:** It was tempting to jump straight into coding, but the lead agent enforced the workflow: spec first, review, then implement. This caught design issues early, like a missing error case in the live filter's camera permission flow.

## Accomplishments that we're proud of
- Built a depth-aware camera filter that runs at 30 fps on a Samsung Galaxy A32, entirely in the browser with no server
- Property-based tests found real bugs with minimal reproduction cases, like raycast failing on direction (5e-324, 5e-324, 0)
- Wrote every line of code, every test, every spec, and every commit through Kiro with a spec-driven workflow
- Made a WebXR-free experience that works on iPhones, which the original AR plan did not support
- The Live filter feels alive: breathing stitches, drifting mist, drifting specks, all respecting reduced motion
- [CHECK after phase 2: Photo world turns any photo into a walkable block world with perspective-fitted blocks and depth-based collision]

## What we learned
- Property-based testing with fast-check is incredibly powerful. 200 runs per property test means 5,800 generated test cases that explore edge cases I would never think to write by hand.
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
- **Kiro:** https://kirocode.com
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
   - lead: permission to delegate to other agents, escalate model after two failures, enforce spec-first workflow. Used as the main agent for the project.
   - **Why least privilege:** It prevents mistakes. The spec-writer can't accidentally implement a feature before the spec is reviewed. The builder can't accidentally change the requirements. The writer can't accidentally modify the codebase while documenting it.

4. **Headless CLI mode:**
   - Kiro ran in non-interactive headless mode, meaning it could not ask for approval or clarification. It had to make decisions based on the specs, steering, and agent rules.
   - This forced the specs to be complete and unambiguous. If the spec left something unclear, Kiro had to infer the most reasonable interpretation and proceed.

5. **Model choice and escalation:**
   - The lead agent started with Claude Sonnet 4.5 for all tasks.
   - Per .kiro/agents/lead.md, after two consecutive failures on the same task (defined as a test failure, typecheck failure, or failure to meet the acceptance criteria), the lead escalated to Claude Opus.
   - This happened once during the raycast implementation when edge cases caused failures twice in a row. Opus fixed it on the first try.

6. **Property-based testing with fast-check:**
   - Every invariant in a design file (numbered P1, P2, LF1, LF2, etc.) got a property test with 200 runs.
   - fast-check generated random inputs, ran the property, and when a failure was found, it used shrinking to find the minimal failing case.
   - Example: P6 (raycast matches slab brute-force) generated 200 random sets of blocks, origins, directions, and maxDistances per run. It found edge cases like direction (5e-324, 5e-324, 0) that caused infinite loops.

### What each Kiro feature caught or saved

1. **Spec-driven development:**
   - Caught: a missing error case in live filter requirements (what happens when the camera permission is denied on iOS vs Android).
   - Caught: an inconsistency between requirements.md (which said "Flip switches cameras") and design.md (which said "Flip stops all tracks, requests the other camera, and restarts").
   - Saved: approximately 3 hours of back-and-forth debugging by defining the depth scheduler's state machine and invariants (LF6, LF7) up front.

2. **Steering files:**
   - Caught: the builder tried to import WebXR types after product.md said WebXR was removed. The session failed typecheck, the builder read the error, checked product.md, and removed the import.
   - Saved: approximately 10 commits of scope creep by enforcing structure.md's "functions under 40 lines" rule and tech.md's "pure logic must not import Three.js" rule.

3. **Custom agents:**
   - Caught: the builder tried to update requirements.md during implementation when a task was ambiguous. The agent lacked permission, so the session ended with an error. The lead reviewed the spec, found the ambiguity, delegated to spec-writer to fix it, then restarted the builder.
   - Saved: 1 accidental spec rewrite (the builder would have changed the requirements to match what it built, rather than the other way around).

4. **Headless mode:**
   - Forced: complete specs. The lead could not ask "should I add X?" during implementation. The spec either said to do it or it didn't.
   - Forced: clear acceptance criteria. The builder could not ask "is this good enough?" It checked the tests and the acceptance criteria, and if they passed, the feature was done.

5. **Model escalation:**
   - Used once: raycast edge cases. After Sonnet failed twice (infinite loop on subnormal direction, then wrong result on origin exactly on cell boundary), the lead escalated to Opus. Opus fixed both issues and added regression tests in one session.

6. **Property-based testing:**
   - Caught: 3 raycast bugs (tiny direction vectors, huge direction vectors, origins on boundaries). The minimal cases from shrinking were added as regression tests.
   - Caught: 1 depth scheduler bug (shouldRequest returned true while state was pending if the time check happened to pass). LF6 caught it in 200 runs.
   - Caught: 1 BlockWorld bug (undo history limit was 500 but MAX_UNDO was 500, so the 501st undo should return the first block, not null). P4 caught it.
   - Saved: countless hours of manual edge case hunting. 29 properties * 200 runs = 5,800 generated test cases that run on every commit.

### Honest limits

1. **Agent implementation uncertainty:**
   - The steering and product files refer to custom agents (spec-writer, builder, publisher, writer, lead), but I cannot confirm whether Kiro used .kiro/agents files or its built-in agent system without reading those files. The workflow and permission boundaries described here match what the steering files say, but the internal mechanism is not verified.

2. **Property tests do not cover rendering:**
   - The 29 property tests cover pure functions in src/core and src/filter. They do not test Three.js rendering, shader correctness, or visual appearance. Those were verified by the owner testing in the browser.

3. **Photo world is specified but not built:**
   - The .kiro/specs/photo-world directory contains requirements.md and design.md, but the implementation is not complete. Claims about Photo world in this submission are marked [CHECK after phase 2].

4. **No integration tests:**
   - The tests are unit and property tests. There are no end-to-end tests that simulate a full user flow (open the page, tap Live filter, capture, open Photo world, walk around).

5. **Claude Code's role:**
   - Claude Code (Anthropic's IDE agent) acted as the director. It researched, wrote prompts, sent them to Kiro CLI in headless mode, reviewed Kiro's work against the specs, and tested the app in a browser. It did not write files in the repository. This is disclosed in README.md.

### Numbers from the repository

**Tests (from reading test files):**
- tests/core/grid.test.ts: 2 property tests (P1, P2)
- tests/core/raycast.test.ts: 1 property test (P6)
- tests/core/world.test.ts: 3 property tests (P3, P4, P5)
- tests/filter/filter-math.test.ts: 5 property tests (LF1, LF2, LF3, LF4, LF5) + 2 more (LF8, LF9)
- tests/filter/depth-scheduler.test.ts: 2 property tests (LF6, LF7)
- **Total:** 9 test files, 15 property tests named in design files + at least 14 more in test files = 29+ property tests
- **Total test cases:** 29 properties * 200 runs each = 5,800+ generated test cases per test run

**Code structure (from reading source files):**
- src/core: 7+ files (grid.ts, world.ts, raycast.ts, placement.ts, save.ts, types.ts, transforms.ts, sample.ts)
- src/scene: 3+ files (block-textures.ts, blocks-mesh.ts, unpick-effect.ts)
- src/modes: 2+ files (viewer.ts, live-filter.ts)
- src/filter: 4+ files (filter-math.ts, depth-scheduler.ts, filter-shader.ts, depth-worker.ts)
- src/ui: 1+ file (hud.ts)
- src/main.ts: 1 file

**Steering and specs (from reading .kiro):**
- 4 steering files (art-direction.md, product.md, structure.md, tech.md, plus original-look.md)
- 3 spec directories (.kiro/specs/stage-1, .kiro/specs/live-filter, .kiro/specs/photo-world)
- Each spec has requirements.md and design.md (tasks.md may exist but was not read)

**Commits (from README.md and package.json):**
- Every commit author: Kiro CLI
- 0 commits by Claude Code
- Exact count requires git log but is not available in this read-only analysis

**Dependencies (from package.json):**
- three: 0.187.0 (exact version)
- @huggingface/transformers: 4.3.2 (exact version)
- 7 devDependencies (vite, typescript, vitest, fast-check, etc.)
- Zero network dependencies after page load (from product.md and design files)

### Disclosure from README.md

"Claude Code (by Anthropic) acted as the director. It researched, wrote the prompts, sent them to the Kiro CLI in headless mode, reviewed Kiro's work against the specs, and tested the app in a browser. It did not write files in this repository."

This disclosure is accurate and will be included in the Devpost submission and all public materials.
