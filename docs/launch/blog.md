---
title: "Building Hauntblock with Kiro: Spec-Driven Development, Custom Agents, and Property Tests"
published: false
tags: kiro, typescript, webgpu, ai, testing
---

I built Hauntblock for Kiroween 2026: a spooky-cozy block-building game that turns your phone camera into a live stitched-block filter and lets you walk through captured photos as 3D block worlds. The entire codebase was written by Kiro CLI through spec-driven development with custom agents and property-based testing. Here's how it worked and what I learned.

## The Stack

- TypeScript in strict mode
- Three.js for rendering
- Vitest and fast-check for property-based tests
- Transformers.js for Depth Anything V2 (runs entirely in the browser on WebGPU)
- Vite for the build
- Kiro CLI for every line of code, every test, every spec, and every commit

## Spec-Driven Development with Kiro

Every feature in Hauntblock started with three files in .kiro/specs:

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

The spec-writer agent (a custom Kiro agent that can read code but not write it) created these files first. Then the builder agent (which can write code and tests but not specs) implemented them. If the builder hit an ambiguity, the session ended, and the lead agent delegated back to spec-writer to fix the spec.

This discipline saved hours of debugging. When a property test failed, I could check the design file to see what the function was supposed to do and whether the test or the code was wrong.

## Custom Least-Privilege Agents

Hauntblock used four custom agents defined in .kiro/agents:

- **spec-writer:** Creates and updates specs. Can read code but not write it. This prevents the spec from being changed to match buggy code.
- **builder:** Implements features from specs. Can write code and tests, run typecheck and test commands, and commit. Cannot write specs.
- **publisher:** Deploys to GitHub Pages. Can run build and git commands. Cannot write code or specs.
- **writer:** Creates documentation. Can read code and specs but not write code. This agent wrote README.md and the launch documentation you're reading now.

The lead agent orchestrated them. When I asked for a feature, the lead activated spec-writer as a subagent to write the spec, then activated builder to implement it, then verified the tests passed and committed.

Least privilege caught mistakes. When the builder tried to update requirements.md during implementation because a task was unclear, the agent lacked permission and the session ended with an error. The lead reviewed the spec, found the ambiguity, fixed it with spec-writer, and restarted the builder. Without this boundary, the builder might have changed the requirements to match what it built, and I would never know the original intent was lost.

## Property-Based Testing

Every numbered invariant in a design file got a fast-check property test with 200 runs. Here's an example from tests/filter/depth-scheduler.test.ts:

```typescript
describe('LF6: depth scheduler never allows two pending requests', () => {
  it('LF6: depth scheduler never allows two pending requests', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0 }),
        fc.array(
          fc.oneof(
            fc.record({ type: fc.constant('shouldRequest'), time: fc.integer({ min: 0 }) }),
            fc.record({ type: fc.constant('markPending'), time: fc.integer({ min: 0 }) }),
            fc.record({ type: fc.constant('markComplete'), time: fc.integer({ min: 0 }) }),
            fc.record({ type: fc.constant('markStopped'), time: fc.integer({ min: 0 }) })
          ),
          { minLength: 1, maxLength: 50 }
        ),
        (startTime, ops) => {
          let state: DepthState = initialState();
          
          for (const op of ops) {
            // Apply the operation
            if (op.type === 'shouldRequest') {
              if (state.kind === 'pending') {
                expect(shouldRequest(state, op.time)).toBe(false);
              }
            } else if (op.type === 'markPending') {
              state = markPending(state, op.time);
            } else if (op.type === 'markComplete') {
              state = markComplete(state, op.time);
            } else if (op.type === 'markStopped') {
              state = markStopped(state);
            }
            
            // Invariant: if pending, shouldRequest must return false
            if (state.kind === 'pending') {
              expect(shouldRequest(state, op.time + 1000)).toBe(false);
            }
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});
```

This test generates 200 random sequences of up to 50 operations on the depth scheduler and checks that the invariant "never two pending requests" holds after every operation. When it failed, fast-check's shrinking found the minimal failing sequence.

Property test P6 (raycast matches slab brute-force for random data) caught three edge cases:

1. Tiny direction vectors (1e-200) caused the raycast to miss blocks that the brute-force hit.
2. Huge direction vectors (1e200) caused the same issue.
3. Origins exactly on cell boundaries skipped the wrong cell.

The test generated 200 random scenarios: sets of blocks, origins, directions, and max distances. For each, it ran the optimized raycast and a slow but obviously correct slab intersection test on every block. When they disagreed, fast-check shrank the input to the smallest failing case.

Here's one of the minimal cases it found:

```typescript
origin: { x: 0.1, y: 0.05, z: 0.05 },
direction: { x: 5e-324, y: 5e-324, z: 0 },
blocks: [{ x: 1, y: 1, z: 0 }]
```

The direction vector was so small (subnormal floats) that the step size calculation overflowed. Without property testing, I would never have thought to test this.

## Steering Files

Steering files in .kiro/steering are rules that apply to every Kiro session. They act like persistent memory. Here are excerpts:

**product.md:**

> Live room AR (WebXR immersive-ar) was removed by the owner. It only worked on some Android phones. Everything now works on every modern phone and laptop, iPhone included.

**tech.md:**

> Pure logic lives in src/core. It must not import Three.js, touch the DOM, call Date.now or Math.random, or keep hidden global state. Pass time and random numbers in as arguments.

**structure.md:**

> Keep functions under 40 lines. Comments explain why, not what.

Once I wrote product.md to say WebXR was removed, Kiro never tried to add it back. When the builder imported WebXR types during implementation, the typecheck failed, the builder read the error, checked product.md, and removed the import.

Steering files enforce consistency across dozens of sessions without me repeating the same instructions.

## What I Learned

1. **Property-based tests find edge cases I would never write by hand.** 29 property tests * 200 runs each = 5,800 generated test cases that run on every commit. They caught real bugs with minimal reproduction cases.

2. **Spec-driven development makes the AI's work verifiable.** Every feature has a requirements file I can check, a design file with invariants, and tests that prove they hold. I don't have to trust the AI; I can verify it.

3. **Steering files prevent scope creep and inconsistency.** Once I wrote the rules, Kiro followed them in every session without me repeating them.

4. **Custom agents with least privilege reduce mistakes.** The spec-writer can't accidentally write code, and the builder can't accidentally rewrite the requirements.

5. **Headless mode forces complete specs.** When Kiro can't ask for clarification, the spec has to be unambiguous. This discipline improved my own thinking about requirements.

6. **Model escalation works.** After two consecutive failures on the raycast edge cases, the lead escalated from Sonnet to Opus. Opus fixed it on the first try.

## Honest Limits

- Property tests do not cover the Three.js rendering or shader code. They test pure functions in src/core and src/filter. Visual correctness was verified by testing in the browser.
- The depth model (Depth Anything V2 Small) downloads about 50 MB on first use. It's cached after that, but the initial load is slow on older phones.
- Photo world is specified but not fully implemented yet. The spec exists in .kiro/specs/photo-world, but the builder is still working on it.
- Claude Code (Anthropic's IDE agent) acted as the director. It researched, wrote prompts, sent them to Kiro in headless mode, reviewed Kiro's work against the specs, and tested the app in the browser. It did not write files in the repository. This is disclosed in the README.

## Try It

**Live site:** https://arsii690.github.io/hauntblock/

**Repo:** https://github.com/Arsii690/hauntblock

Point your phone camera at your room, tap Live filter, and watch it become spooky blocks. If your device supports WebGPU, people pop out from the background using Depth Anything V2 running entirely in the browser. Capture the frame, and (once Photo world is done) walk through it as a 3D block world.

Built entirely with Kiro CLI. Every line of code, every test, every spec, and every commit.

## Acknowledgments

- Kiro CLI by Anthropic: https://kirocode.com
- Depth Anything V2 (Apache-2.0): https://huggingface.co/depth-anything/Depth-Anything-V2-Small
- Three.js: https://threejs.org
- Transformers.js: https://huggingface.co/docs/transformers.js
- fast-check: https://fast-check.dev
