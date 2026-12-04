# Hauntify

Your camera, turned into a pixelated Halloween party that fights back.

**Live:** https://arsii690.github.io/hauntblock/

A skeleton dances along the progress bar during the Halloween party loading screen. Then the whole camera view is redrawn as tiny 2 point pixels with faint grid lines in a violet and lantern orange palette. Lamps glow like jack o lanterns. Everyday objects (plants, bottles, cups, books, clocks, teddy bears) turn into spooky block props. A portal opens about every second and ghosts, bats, mini skeletons, vampires, pumpkin imps, gloomlings and lantern moths come out. Tap them to banish them into a burst of cubes while the BANISHED counter climbs. Leave one too long and it rushes the camera for a jumpscare.

## How it works

Two pass three.js renderer: camera plus 3D voxel creatures into a render target, then a pixel shader with the 2 point grid, Halloween grade and lantern glow. MediaPipe Object Detector (EfficientDet Lite0, about 4.6 MB, cached after the first visit) runs on the device for the props. Brightness blobs find the lamps. All creatures and props are built from cubes in code (src/haunt/models.ts). The portal spawner is pure and property tested (src/haunt/spawner.ts). Everything runs on the phone, no server.

## Built with Kiro

Spec driven development in .kiro/specs (hauntify is current, with its round 2 changes; earlier specs kept as history), steering files, the agents (spec-writer, builder, writer, publisher), headless Kiro CLI runs, and that every commit was made by Kiro's publisher agent.

## Run locally

```
npm install
npm run dev
```

Open the local URL on a phone on the same network or on a laptop with a camera. `npm test` runs the unit and property tests. No API keys needed.

## Credits

- Music box, drone and synth effects, and the gloomling emerge and float animation idea: ported from our teammate's HauntBlock build (MIT).
- Sound effects: generated for Hauntify with ElevenLabs Sound Effects.
- Object detection: MediaPipe Object Detector by Google (Apache 2.0).
- 3D: three.js (MIT).
- Pixel font: Silkscreen by Jason Kottke (SIL Open Font License).
- Built with Kiro.

## Privacy

The camera image is processed on your device only; nothing is uploaded or stored; no accounts, no analytics. The model files are downloaded once from Google's CDN.

## License

MIT (see LICENSE).
