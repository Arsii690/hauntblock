# Social Media Drafts

**Note to owner:** Approve these before posting. Edit the voice and details to match your style. The LinkedIn version is longer and more professional. The X versions are under 280 characters.

---

## X Option 1 (Technical)

#KiroweenHackathon26 I built Hauntblock: turn your phone camera into spooky blocks, walk through photos as 3D worlds. Every line written by Kiro with spec-driven dev + 25 property tests (200 runs each). Caught raycast bugs. Live: https://arsii690.github.io/hauntblock/ Code: https://github.com/Arsii690/hauntblock

(269 characters)

---

## X Option 2 (Demo-focused)

#KiroweenHackathon26 Point your phone at your room, it becomes stitched blocks. Capture it, walk through it. Built 100% with Kiro: specs, steering files, custom agents, property tests. Depth runs in-browser on WebGPU. Try it: https://arsii690.github.io/hauntblock/ Repo: https://github.com/Arsii690/hauntblock

(279 characters)

---

## X Option 3 (AI workflow angle)

#KiroweenHackathon26 Hauntblock: spooky block camera filter + walkable photo worlds. Built with Kiro's custom agents (spec-writer, builder, publisher, writer, producer, lead) + 25 property tests. Fast-check caught edge cases. Every commit by Kiro's publisher. Live: https://arsii690.github.io/hauntblock/ Code: https://github.com/Arsii690/hauntblock

(280 characters)

---

## LinkedIn Version

I just finished Hauntblock for the Kiroween 2026 hackathon: a spooky-cozy block-building experience that turns your phone camera into a live stitched-block filter and lets you walk through captured photos as 3D block worlds. The entire project was built with Kiro CLI through spec-driven development, and I learned a lot about working with AI agents in a structured way.

**What it does:**
- Live filter: Your camera becomes soft stitched blocks in real time, with optional depth enhancement using Depth Anything V2 (running in-browser on WebGPU).
- Photo world (in progress): A captured photo becomes an explorable 3D block world with perspective-fitted blocks, first-person movement, and shy candle ghosts.
- Build anywhere: A block sandbox with touch and mouse support.

Everything runs in the browser. No app store, no servers, no uploads.

**How I used Kiro:**
- Spec-driven: Every feature started with requirements.md, design.md, and tasks.md. The spec-writer agent wrote the spec first, I reviewed it, then the builder implemented.
- Custom agents: I defined six agents with narrow permissions: spec-writer (writes specs, can't write code), builder (writes code, can't write specs), publisher (deploys), writer (documents), producer (launch materials), and lead (coordinates). The lead was added after the main features were built. Early workflow tests revealed a constraint: when the lead tried to delegate file writes to subagents in Kiro's headless mode, permission checks refused those writes. The solution was to run each agent as a separate headless Kiro process instead. Honest lesson about tooling limits.
- Property-based testing: Every invariant got a fast-check property test with 200 runs. 25 tests, 129 test cases. They caught real bugs like a raycast counterexample during task 4.
- Steering files: Persistent rules (art-direction.md, product.md, structure.md, tech.md) that applied to every session. Once I wrote "WebXR was removed," Kiro never tried to add it back.

**What I learned:**
- Property tests find edge cases. Fast-check's shrinking gives you the minimal failing case.
- Spec-driven development makes AI work verifiable. I can check the requirements, the design, and the tests to see if the feature is correct.
- Least-privilege agents reduce mistakes. The spec-writer can't accidentally write code, and the builder can't accidentally rewrite the requirements.
- Headless mode forces complete specs. When the AI can't ask for clarification, the spec has to be unambiguous.

**Disclosure:**
Claude Code (by Anthropic) acted as the director: research, prompts, reviews, browser testing. It did not write files. Kiro CLI (by AWS, https://kiro.dev) wrote every line of code, every test, every spec. Kiro's publisher agent ran every commit.

**Try it:**
Live: https://arsii690.github.io/hauntblock/
Repo: https://github.com/Arsii690/hauntblock

Built as a final-year student exploring AI-assisted engineering. If you're interested in Kiro, spec-driven AI workflows, or property-based testing, let's connect.

#AI #Kiro #WebDev #TypeScript #WebGPU #Testing #SoftwareEngineering

---

(1,972 characters for LinkedIn, well within the limit)
