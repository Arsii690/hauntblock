---
inclusion: always
---

# Structure

- src/core: pure game logic and data (grid, world, raycast, placement, save, transforms, sample build).
- src/scene: Three.js graphics (block textures, block meshes, lights).
- src/modes: the two ways to play (viewer.ts for Play Anywhere, ar.ts for live mode).
- src/ui: the heads-up display built with plain DOM and CSS.
- src/main.ts: startup and feature detection.
- tests/core: unit and property tests for src/core, named after the file they test.
- .kiro/specs/<feature>/: requirements.md, design.md and tasks.md.
- File names are kebab-case. Use named exports only. Keep functions under 40 lines. Comments explain why, not what.