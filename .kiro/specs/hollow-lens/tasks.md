# Tasks: Hollow Lens

## Phase 1: pure core (Kiro agent `core-builder`)

- [x] 1. `src/core/palette.js`: PALETTE, hexToRgb, rgbToHex, rgbToLab, deltaE, nearestPaletteIndex, buildLut
  - [x] 1.1 `test/palette.property.test.js`: properties 1 to 4
- [x] 2. `src/core/grid.js`: gridSize, imageToGrid, depthToGrid, luminance, brightestCell, riftCell
  - [x] 2.1 `test/grid.property.test.js`: properties 5 to 7
- [x] 3. `src/core/codec.js`: quantizeRoom, packRoom, unpackRoom, toBase64Url, fromBase64Url, encodeRoom, decodeRoom
  - [x] 3.1 `test/codec.property.test.js`: properties 8 and 9
- [x] 4. `src/core/rng.js`: mulberry32, hashSeed
  - [x] 4.1 `test/rng.property.test.js`: property 10

## Phase 2: motion math (Kiro agent `core-builder`)

- [x] 5. `src/core/motion.js`: SLASH_LEAN, slashX, isHaunted, splitThrough, springStep, smoothToward, figureEight, clamp, easeInOutCubic
  - [x] 5.1 `test/motion.property.test.js`: properties 11 to 17
  - _Requirements: 1.6, 2.1, 3.3_

## Phase 3: the look (not built by `core-builder`; uses its core modules)

- [x] 6. The haunted look in GLSL: grade, fog, rift, sparkles, gold slash (`src/fx/haunt-glsl.js`)
- [x] 7. Lens pass over camera or photo, tap to move the rift, drag the slash (`src/fx/lens.js`)
- [x] 8. Lanternmoth and Gloomling rigs and behaviour, clipped to the haunted side (`src/scene/creatures.js`)
- [x] 9. 3D cold open (`src/scene/intro.js`)
- [x] 10. Web Audio synth: sound effects and music loop (`src/audio/synth.js`)

## Phase 4: freeze (not built by `core-builder`)

- [x] 11. Depth model with fallback (`src/depth.js`)
- [x] 12. Diorama: displaced relief, rift tunnel, fog wisps, sparkles, camera glide, drag and tilt (`src/scene/diorama.js`)

## Phase 5: keep and share (not built by `core-builder`)

- [x] 13. Save still, record 5 s clip with sound, share sheet or download
- [x] 14. Photo upload and the sample room
- [x] 15. Palette guard script and hooks

## Phase 6: the creatures notice you (Kiro agent `core-builder` writes the recogniser)

- [x] 17. `src/core/sigil.js`: SIGIL_N, SIGIL_SIZE, SIGIL_HALF_DIAGONAL, pathLength, resample, centroid, indicativeAngle, rotateBy, scaleToSquare, translateToOrigin, normalize, pathDistance, distanceAtBestAngle, makeTemplate, recognize, sigilStrokes, sigilTemplates
  - [x] 17.1 `test/sigil.property.test.js`: properties 18 to 23
  - _Requirements: 7.1, 7.2_
- [x] 18. Draw-to-cast on the lens: gold trail, spells, fizzle hint (`src/play/`, not built by `core-builder`)
- [x] 19. Hold to light a candle; the moth comes, Gloomlings look and keep a shy distance (`src/scene/`)
- [x] 20. Hand tracking with MediaPipe Hand Landmarker: point, palm, pinch and throw (`src/play/hands.js`)

## Phase 7: the haunted side breathes (Kiro agent `fx-builder`)

- [x] 21. `src/fx/ectoplasm.js`: GPU fluid rewritten from PavelDoGreat/WebGL-Fluid-Simulation, masked to the haunted side
  - [x] 21.1 Draw it between the lens and the creatures; feed it from the rift, pointer, ink, candle, hands and Gloomlings (`src/main.js`, `src/scene/`)
  - _Requirements: 8.1 to 8.7_
- [x] 22. `src/play/face.js` and `src/play/possession.js`: face tracking, glowing eyes, breathing ectoplasm
  - [x] 22.1 Start face tracking with the live camera, feed possession, Gloomlings look at the nearest haunted face (`src/main.js`, `src/scene/`)
  - _Requirements: 9.1 to 9.4_
- [x] 23. Spectral echo: moving things leave violet afterimages on the haunted side, live camera only (`src/fx/lens.js`)
  - _Requirements: 10.1, 10.2_

## Phase 8: the room answers back (Kiro agent `fx-builder`)

- [x] 24. Ectoplasm in the diorama and tilt to pour: `setUp`, `energy` in `src/fx/ectoplasm.js`, wiring in `src/main.js`
  - _Requirements: 11.1, 11.2, 12.1_
- [x] 25. `src/play/mic.js` (blow detection) and `wind(level)` in `src/audio/synth.js`
- [x] 26. Breath button, gusts, snuffing, tumbling Gloomlings and the wind sound wired into the app
  - _Requirements: 13.1 to 13.3_

## Phase 9: show everything, louder (Kiro agent `fx-builder`)

- [x] 27. `src/play/tour.js`, the flashcard deck, with its markup and styles
  - _Requirements: 14.1 to 14.3_
- [x] 28. The clown: `src/play/body.js` (body parts), the costume in the lens shader, `src/fx/clownface.js` (face mesh paint)
  - _Requirements: 16.1, 16.2_
- [x] 29. No gold line: a soft mist edge in `src/fx/haunt-glsl.js`
  - _Requirements: 15.1_
- [x] 30. Wire the tour, the clown and the fully haunted lens into `src/main.js`
  - _Requirements: 14 to 16_
- [x] 31. Faster clown: the small selfie segmenter in `src/play/body.js` (about 0.25 MB instead of 16 MB)

## Next build

- [ ] 16. Share a frozen room as a link with `encodeRoom` / `decodeRoom` (codec is done and tested)
