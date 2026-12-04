---
inclusion: always
---

# Structure

- src/haunt: the horror experience (grade.ts for two pass rendering, grade-shader.ts, grade-math.ts for the pixel grade; vision.ts for MediaPipe pose and detector; space.ts for pure maths; voxel.ts and models.ts for 3D voxel construction; fx-canvas.ts for 2D skeletons and portals; creatures.ts for 3D creatures; scare-director.ts for pure event scheduling logic; audio.ts for Web Audio).
- src/ui: the heads-up display built with plain DOM and CSS (loader.ts, loader.css, sprites.ts, haunt-ui.ts, haunt-ui.css).
- src/main.ts: entry point, camera request, loader, vision loading, first tap, render loop.
- tests/haunt: unit and property tests for src/haunt pure logic (grade-math.test.ts, space.test.ts, scare-director.test.ts).
- .kiro/specs/<feature>/: requirements.md, design.md and tasks.md.
- File names are kebab-case. Use named exports only. Keep functions under 40 lines. Comments explain why, not what.
