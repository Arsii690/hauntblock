---
inclusion: always
---

# Structure

- src/core: pure game logic and data (grid, world, raycast, placement, save, transforms, sample build).
- src/scene: Three.js graphics (block textures, block meshes, lights).
- src/modes: the ways to play (viewer.ts for Build anywhere, live-filter.ts for the camera filter).
- src/filter: pure filter logic (filter-math.ts, depth-scheduler.ts), the filter shader (filter-shader.ts) and the depth worker (depth-worker.ts).
- src/ui: the heads-up display built with plain DOM and CSS.
- src/main.ts: startup, home screen and mode switching.
- tests/core: unit and property tests for src/core, named after the file they test.
- tests/filter: unit and property tests for src/filter, named after the file they test.
- .kiro/specs/<feature>/: requirements.md, design.md and tasks.md.
- File names are kebab-case. Use named exports only. Keep functions under 40 lines. Comments explain why, not what.