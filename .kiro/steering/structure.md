---
inclusion: always
---

# Structure

- src/haunt: the horror experience (grade.ts, grade-shader.ts, grade-math.ts for the local cinematic grade; decart.ts for the AI transform; prompts.ts for the five haunting styles; creatures.ts for rendering and banishing; scare-director.ts for pure event scheduling logic; audio.ts for Web Audio).
- src/ui: the heads-up display built with plain DOM and CSS (haunt-ui.ts, haunt-ui.css).
- src/main.ts: entry point, veil, camera request, first tap, render loop, mode coordinator.
- tests/haunt: unit and property tests for src/haunt pure logic (grade-math.test.ts, prompts.test.ts, scare-director.test.ts).
- .kiro/specs/<feature>/: requirements.md, design.md and tasks.md.
- File names are kebab-case. Use named exports only. Keep functions under 40 lines. Comments explain why, not what.