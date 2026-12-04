# HauntBlock

**Every room has a hidden layer.** Point your camera at your room and HauntBlock shows you its haunted
side, live, in the browser. The light turns to night violet, your lamp keeps glowing warm, fog rolls
over the floor and a rift opens in the wall. A Lanternmoth flies to your lamp. Gloomlings float out
of the rift, and they notice you.

Hold your finger still and a candle lights under it. The Gloomlings drift over to look, but keep a shy
distance, and the moth comes to circle the flame. Move too fast and they flinch. Draw spells on the
glass in gold ink, grab a Gloomling and throw it home, or put your phone down and do it all with your
hand in the air.

The haunting covers the whole picture. When the lens opens, it rolls over your room as soft mist.
There is no line to drag. With a live camera, you become the clown: the whole of you, from hair to
clothes, and it copies every move you make.

Press **Freeze into 3D** and a depth model running on your own device turns the frame into a 3D
diorama. The camera glides into your room, the rift becomes a real tunnel, and you can look around by
dragging or tilting your phone.

**Live:** https://arsii690.github.io/hauntblock/ · **Video:** `<YouTube link>`

## What you can do

- **A guided tour.** The first time you open the lens, a small deck of flashcards shows every feature
  with a tiny animated demo. Do what a card says and it ticks and moves on by itself. Skip it any time.
  The question mark button in the top bar opens it again.
- **Live haunted lens** on a phone or laptop camera. No install, no account. The whole picture is haunted,
  with no gold line.
- **Become the clown.** With the live camera on, the whole person turns into a pale clown: chalk white
  skin with its real shading, the hair under a white hood, a white suit with black trim, black lips
  in a wide grin, black diamond eyes, thin arched brows and a tiny tilted hat. It copies every move and
  every expression.
- **Tap a wall** to open the rift there.
- **Draw spells** in gold ink:

  | Draw | Spell |
  |---|---|
  | ◯ a circle | summon a Gloomling right there |
  | ⚡ a zigzag | banish them all, with a flash |
  | ∞ a figure eight | call the moth to that spot |

- **Hold still to light a candle.** The Gloomlings come to look and the moth circles the flame. Jerk it
  and they jump.
- **Grab a Gloomling and throw it** back into the rift, or just tap it. The counter keeps score.
- **Hands mode** (laptop or phone camera): point a finger to carry a candle, open your palm to scare
  them off, pinch to grab one and throw it. Nothing touches the screen.
- **Ectoplasm.** The picture has a living violet smoke. The rift breathes it out, and your
  finger, your hand and the Gloomlings stir it as they move. Gold ink leaves gold in it, a candle leaves
  flame. The Gloomlings turn to look at the nearest face when there is no candle.
- **Freeze into 3D**, then look around inside your room. The candle and the throw work in there too.
  The smoke follows you in: the rift tunnel breathes it out, and dragging, a candle or a flung
  Gloomling stirs it. The smoke from the wait screen flows on into the room.
- **Tilt to pour.** On a phone the smoke rises toward the real sky. Tip the phone and it flows like
  smoke in a tilted glass. Without motion sensors it rises toward the top of the screen.
- **Blow on the screen.** Turn on the breath button (the little wind icon, next to the sound button)
  and blow. The smoke gusts up from the bottom edge, and a hard blow snuffs a lit candle and tumbles
  the Gloomlings away. A soft wind sound follows how hard the smoke is being stirred.
- **Save a still** or **record a 5 second clip** with sound, and share it. The gold ink shows up in both.
- **No camera?** Use a photo, or try the sample room.

On Android your phone gives a small buzz when you grab, throw, summon or banish.

## Privacy

Your camera image never leaves your device. HauntBlock has no backend. The depth model is downloaded
once (about 27 MB) and runs in your browser. Hands mode works the same way: the hand model (about 8 MB)
and its runtime are downloaded only when you turn it on, and your hand is tracked on your device.
The face model (about 3.8 MB) is downloaded only when the live camera is on. It runs on your device,
and your face is never recorded, stored or sent anywhere. The segmentation model that finds your body
for the clown (about 0.25 MB) loads only with a live camera too, and runs on your device. Photos and the
sample room never load either model.
The microphone is used only while the breath button is on. It is only measured on your device, to see
how hard you blow. It is never heard, recorded, stored or sent.

## How it works

| Part | How |
|---|---|
| Film look | Serif type, small caps, viewfinder corners, grain and a vignette over the camera. Quiet and grown-up on purpose: the creatures are the only playful part |
| Haunted look | One GLSL pass over the camera: night grade with warm highlights, fog from layered noise, the rift with stars, sparkles. It covers the whole picture. When the lens opens, the haunting rolls in over the picture behind a soft, wispy band of mist (no line) |
| Creatures | three.js rigs built in code from rounded boxes, with textures painted in code from our 24-colour palette |
| Creatures that notice you | Each Gloomling has a few moods: wander, come and look, flinch, held, thrown, zapped. They turn their heads to the candle and keep a ring of shy distance. A fast candle or an open palm makes them flinch. A throw flies home on an eased arc |
| Spells | Your stroke goes to a $1 unistroke recogniser (Wobbrock, Wilson and Li, 2007) that Kiro built and tested: resample to 64 points, rotate, scale, then a golden-section search for the best angle. Below a score of 0.78 the spell fizzles |
| Gold ink | A glowing three.js ribbon drawn in screen space over the scene, so it is part of every saved still and clip |
| Hands | MediaPipe Hand Landmarker on the GPU (CPU if it must), about 25 times a second. Which fingers are up picks the gesture: point, open palm or pinch, with hysteresis so it doesn't flicker |
| Ectoplasm | A stable-fluids smoke solver on the GPU (advection, curl, pressure) in half-float targets, with a lower resolution on phones. The rift, your finger, ink, candle, hands and Gloomlings add to it. It is drawn between the lens and the creatures and masked to the picture, so it shows up in stills and clips |
| The body | MediaPipe Image Segmenter with the small selfie segmenter model (about 0.25 MB), on every frame (about 15 times a second, 10 on phones): how sure it is that each pixel is the person. The result is one small 256 x 256 texture the lens reads in its shader. The whole person goes chalk white and keeps its real shading, and the real eyes and the open mouth stay dark |
| The face paint | The white base, black lips, diamond eyes, brows, nose and the tiny hat are painted once on a canvas in the uv space of the face mesh. Every frame that texture is drawn on a mesh built from the 468 live face landmarks of MediaPipe Face Landmarker (about 15 to 30 times a second, up to two faces), so the paint follows the mouth, eyes and brows. Blending keeps the skin's shading under the chalk. The Gloomlings turn to the nearest face when there is no candle |
| The tour | A deck of flashcards with small animated SVG demos. The app ticks a card where the thing really happens (a fast drag, a spell, a candle, a throw, a blow, a tilt of 30 degrees, the freeze, a drag in the 3D room, a save) |
| Smoke in the 3D room | The same fluid is drawn over the diorama with an all-haunted mask, after the 3D scene and before the gold ink. The wait-screen smoke is kept, so it flows on into the room. The rift tunnel is projected to the screen to exhale, and drags, the candle and flung Gloomlings stir it |
| Tilt to pour | The `deviceorientation` angles (beta, gamma) and the screen rotation give "up" in screen axes. The solver pushes its dye along it, so the smoke rises toward the real sky. Length 0 when the phone lies flat, 1 when it stands upright |
| Breath | An `AnalyserNode` on the microphone (echo cancellation on, so it does not hear our own sounds) measures loud, low, broadband noise. A blow adds upward pushes along the bottom edge, speed from the strength. A strong blow for 0.15 s, once per blow, snuffs a candle and makes free Gloomlings jump away. The wind sound is filtered noise whose loudness follows how hard the smoke is stirred |
| Light finding | The frame is shrunk to a small grid every 0.3 s and the brightest block pulls the moth |
| Freeze into 3D | Depth Anything V2 (small, ONNX) through transformers.js, WebGPU when it can, WebAssembly when it can't. A rough depth guess takes over if the model is slow or offline |
| Diorama | A dense grid mesh (200 columns, up to 280 rows) moved by depth in the vertex shader, shaded by the same haunted look. It starts lined up with the photo, then opens in depth while the camera glides in on springs |
| Sound | All music and effects are made live with the Web Audio API. No audio files |
| Recording | `canvas.captureStream` plus the Web Audio output into `MediaRecorder` |

## Built with Kiro

Specs, steering, hooks and a custom agent live in [`.kiro/`](.kiro). Kiro's agent wrote the whole
tested core (`src/core`), including the spell recogniser, and its 65 tests, which check all 23
correctness properties in the spec with fast-check. The full story, including the three times Kiro
pushed back on our spec, is in [KIRO.md](KIRO.md).

## Run it yourself

```bash
npm install
npm run dev          # http://localhost:5173 on this computer
npm run dev:phone    # HTTPS on your Wi-Fi so a phone can use its camera (accept the warning once)
npm test             # 65 tests, fast-check property tests
npm run palette:check
npm run build        # static site in dist/
```

Made for phones (Chrome on Android, Safari on iPhone) and laptop browsers.

## Credits

Code by arsii. Art direction and creature designs are original. Some of the app code was written
with help from AI coding tools; [KIRO.md](KIRO.md) says exactly what Kiro wrote. The demo video's
narration is an ElevenLabs voice. Its music and sound effects are synthesized in code.

Open source inside: three.js (MIT), transformers.js and Depth Anything V2 small (Apache 2.0), and
MediaPipe Tasks Vision (Apache 2.0) for hands mode. The spell recogniser follows "Gestures without
Libraries, Toolkits or Training" by Wobbrock, Wilson and Li (UIST 2007). The ectoplasm is a three.js
rewrite of PavelDoGreat/WebGL-Fluid-Simulation (MIT). The face tracking uses MediaPipe Face Landmarker,
and the clown uses the MediaPipe Image Segmenter with the selfie segmenter model and the canonical
face mesh (google-ai-edge/mediapipe, Apache 2.0).

The clown is a fan homage to Art the Clown from the Terrifier films, created by Damien Leone.

MIT licensed. See [LICENSE](LICENSE).
