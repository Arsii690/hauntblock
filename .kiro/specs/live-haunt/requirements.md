Superseded by .kiro/specs/hauntify (the owner's direction on 4 Dec 2026, evening).

# Live Haunt: Requirements

Hauntblock turns the phone or laptop camera into a live, photoreal horror film. Real people and objects are rewritten in real time into their haunted versions, and original photoreal creatures stalk the room, run at the camera and jumpscare, with sound for everything.

## LH1: Instant start (under 1 second to first graded frame)

The app opens straight into the horror experience, with no menu and no option to choose.

- On load, `src/main.ts` requests the camera at once via `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } })`. No audio track.
- While the permission prompt is open, the veil is shown: a full screen near-black page with slow drifting fog (pure CSS gradients, no images) and the line "Something is waking up." in the display font, flickering.
- The first camera frame appears through the local horror grade immediately (no loading screen, nothing to download before the first frame).
- The main JS bundle (gzip) must stay under 200 KB. `@decartai/sdk` is loaded with a dynamic import() only after the camera is running.
- Browsers need a tap before sound plays. Show one centred line "Tap to let them in" (pulsing, no button chrome) over the live graded camera. The first tap anywhere unlocks Web Audio, starts the ambience and starts the haunting (creatures and the AI transform). No other start screen.
- If the camera is denied or missing, the veil stays with the text "The dark needs your camera. Allow it and reload." Do not crash.

Property: Time to first graded frame (after camera permission) under 1 second on a mid-range phone. No network fetch larger than 300 KB before the first frame.

## LH2: Local horror grade (src/haunt/grade.ts, shader in src/haunt/grade-shader.ts)

A full screen WebGL fragment shader (using three.js: an orthographic camera and one full screen quad with a VideoTexture) over the camera or the AI stream. It must look like a modern horror film, never blocky.

### Implementation

- Three.js scene: orthographic camera (`OrthographicCamera(-1, 1, 1, -1, 0, 1)`), one full screen quad (`PlaneGeometry(2, 2)`) with a ShaderMaterial.
- VideoTexture from the camera stream or the AI stream, depending on state.
- Uniforms:
  - `uSource` (sampler2D): the video texture.
  - `uTime` (float): time in seconds.
  - `uIntensity` (float): 0 to 1, controls grade strength.
  - `uScare` (float): 0 to 1, spikes during a jumpscare.
  - `uIsAI` (int): 0 or 1, 1 when the AI stream is active.
  - `uMix` (float): 0 to 1, for crossfade between camera and AI stream.
  - `uMirror` (int): 0 or 1, 1 to mirror the front camera horizontally.

### Effects

- **Colour**: desaturate to 35 percent saturation, push shadows toward cold teal-green (0.05, 0.12, 0.10) and highlights toward sickly bone (0.92, 0.88, 0.76), crush blacks (lift 0, gamma 1.25), contrast 1.25.
- **Vignette**: heavy oval vignette (darkens edges to 15 percent).
- **Grain**: animated film grain (hash noise, amplitude 0.06).
- **Flicker**: slow light flicker (brightness multiplied by 0.92 plus 0.08 times a smooth noise of time, with a rare deep dip every 6 to 14 seconds).
- **Aberration**: subtle chromatic aberration at the edges (0.002 UV offset).
- **Distortion**: slow breathing barrel distortion (amplitude 0.004).
- **During a scare** (uScare above 0): red tinted flash, stronger aberration (0.012), screen shake handled by offsetting UVs.
- **When uIsAI is 1**: the AI stream is already horror styled, so use a lighter grade: grain, vignette, flicker and scare effects only, no recolouring.
- **Mirror the front camera** horizontally when uMirror is 1.

### Pure colour maths (src/haunt/grade-math.ts)

The pure colour maths (`gradeColor(r, g, b, params)` returning `[r, g, b]`) lives in `src/haunt/grade-math.ts`, mirrors the shader, and is property tested:

- **LH2.1**: outputs stay in 0 to 1 for any input in 0 to 1.
- **LH2.2**: the output is never more saturated than the input when uIsAI is 0.

## LH3: Live AI transform with Decart (src/haunt/decart.ts)

### Dependency

- Add `@decartai/sdk` version `0.2.14` exactly to package.json.
- Imports: `import { createDecartClient, models } from '@decartai/sdk'`.
- Model: `models.realtime('lucy-latest')`. Read `model.width`, `model.height` and `model.fps` from the model object.

### Key management

- The build reads `import.meta.env.VITE_DECART_KEY`.
- It must never be written to the repo.
- Locally it comes from `.env.local` (already git ignored via `.env.*`).
- On GitHub Pages it comes from a repository secret named `DECART_API_KEY`: edit `.github/workflows/deploy.yml` so the `npm run build` step has `env: VITE_DECART_KEY: ${{ secrets.DECART_API_KEY }}`.
- In the code the key is only ever passed to `createDecartClient({ apiKey })`. Do not log it, do not show it, do not put it in an error message.
- If the key is empty, the AI layer is skipped silently and the app runs on the local grade only (status pill shows "LOCAL").

### Connection

- Connect after the first tap: `const rt = await client.realtime.connect(cameraStream, { model, onRemoteStream: (s) => ..., initialState: { prompt: { text: PROMPTS[0].text, enhance: true } }, mirror: false })`.
- The camera stream passed in is a second `getUserMedia` call matching `model.width`, `model.height`, `model.fps` as `{ ideal }` constraints and the current `facingMode`.
- When the remote stream arrives, the grade's video texture switches to it with a 600 ms crossfade (two textures mixed in the shader, uniform `uMix`) and `uIsAI` goes to 1.

### Events

- `rt.on('connectionChange', state)` drives the status pill:
  - `connecting` shows "SUMMONING".
  - `connected` or `generating` shows "POSSESSED" with a slow red pulse dot.
  - `reconnecting` shows "SUMMONING".
  - `disconnected` shows "LOCAL" and the grade falls back to the raw camera texture (crossfade back).
- `rt.on('error')` logs a short message without the key and falls back to LOCAL.
- Never block the camera on the AI.

### Credit guard

- Disconnect when `document.visibilityState` becomes `hidden` and reconnect when `visible` again.
- A haunting session lasts at most 120 seconds of AI time, then the AI disconnects (back to LOCAL) and the centred line "The veil is thin. Tap to let them back in." appears; a tap reconnects.
- Keep the 120 in a constant `AI_SESSION_SECONDS`.

### Switching cameras

- Disconnect, get the new stream, reconnect.

## LH4: Hauntings (src/haunt/prompts.ts)

An exported const `PROMPTS: Array<{ id: string; name: string; text: string }>` with exactly these five, each text under 600 characters, photoreal horror film wording:

1. `id: 'undead', name: 'The Rot'`: "Transform every person into a photorealistic rotting undead version of themselves: grey cracked skin, sunken black eyes, dark veins, torn dirty clothes. Turn every object into an old decayed, dusty, cobwebbed version of itself. Dim candlelight, deep shadows, cinematic horror film, ultra realistic."
2. `id: 'bones', name: 'Bone Court'`: "Transform every person into a photorealistic living skeleton with yellowed cracked bones, keeping their clothes as tattered rotten rags and any crown or hat as a rusted relic. Turn objects into ancient bone and rusted iron versions. Cold blue moonlight, fog, cinematic horror, ultra realistic."
3. `id: 'possessed', name: 'The Taken'`: "Transform every person into a photorealistic possessed version of themselves: pure white eyes, pale bloodless skin, black cracks spreading from the mouth, wet tangled hair. The room becomes a decaying haunted house with peeling walls and flickering light. Cinematic horror film, ultra realistic."
4. `id: 'pumpkin', name: 'Hallows'`: "Turn every lamp, lantern and light into a glowing carved Halloween jack o lantern, every plant into dead black thorns, and every person into a photorealistic scarecrow figure with burlap skin and stitched mouth. Orange candle glow and black shadows, cinematic horror, ultra realistic."
5. `id: 'drowned', name: 'The Drowned'`: "Transform every person into a photorealistic drowned ghost: soaked pale blue skin, dripping black hair over the face, clouded eyes, rotting wet clothes. Everything looks waterlogged, mouldy and dripping. Murky green light, cinematic horror film, ultra realistic."

### Functions

- `nextPrompt(index: number): number`: cycles through prompts. Returns the next index (wraps to 0 after 4).
- Tapping the haunting chip (section 7) moves to the next one with `rt.setPrompt(text, { enhance: true })`.
- Also auto advance every 25 seconds while POSSESSED.

### Properties

- **LH4.1**: `nextPrompt` cycles through all five and back (0 to 1 to 2 to 3 to 4 to 0).
- **LH4.2**: every text is under 600 characters.
- **LH4.3**: no text has an em dash (U+2014) or en dash (U+2013).

## LH5: Creatures (src/haunt/creatures.ts, src/haunt/scare-director.ts, assets in public/haunt/creatures/)

Five original photoreal creature cutouts are supplied as transparent WebP images in `public/haunt/creatures/`:

- `wraith.webp` (pale wraith in a torn burial gown)
- `crawler.webp` (bone thin creature on all fours)
- `skeleton-king.webp` (skeleton king in rotten robes and rusted crown)
- `scarecrow.webp` (rotting burlap scarecrow with a stitched mouth)
- `stitched.webp` (a patchwork corpse held together with thick black stitches)

If one is missing, skip it without crashing.

### Rendering

- Render them in the same three.js scene as the grade, in a perspective layer above the video.
- Each creature is a `PlaneGeometry` with the WebP as a `MeshBasicMaterial` map (transparent, `depthWrite: false`), sized from the image aspect ratio, always facing the camera, darkened to match the grade (`color: 0x7f7f7f` for 0.5 multiplier or `color: 0xbfbfbf` for 0.75), with a soft dark contact shadow (a radial gradient sprite under the feet) and a little exponential fog so far creatures are dim and blurred looking.
- Images load lazily after the first tap (`new Image`, then `TextureLoader`), never before the first frame.

### Behaviours

Driven by the scare director (pure logic in `scare-director.ts`, fully unit and property tested with injected random and time):

1. **STALK**: a creature appears far away (z distance 9 m) at a random side (x between -3 and 3), half hidden at the frame edge, stands still and sways for 2 to 4 s, slow footsteps play panned to its side, then it steps back out of view.
2. **RUSH**: a creature appears at 10 m and runs straight at the camera, accelerating (distance follows `d(t) = 10 * (1 - t / T)^2` with T between 1.4 and 2.2 s), body bobbing with each stride, running footsteps get louder and faster, heartbeat rises. At 0.6 m it **LUNGES**: scale jumps 1.35x over 120 ms to fill the screen, a scream plus stinger play, `uScare` spikes to 1 and decays over 700 ms, the phone vibrates (`navigator.vibrate([80, 40, 160])` when available), then the creature is gone.
3. **PEEK**: a creature leans in from the left or right screen edge at 2 m for 0.8 s with a whisper, then snaps back.

### Scheduling

- Nothing scary for the first 5 s after the tap.
- Then one event every 7 to 16 s (random), never two events at once, never the same creature twice in a row.
- Rough mix: STALK 40 percent, PEEK 25 percent, RUSH 35 percent, but at least one RUSH in every three events.

### Properties

- **LH5.1**: gaps always inside 7 to 16 s after the 5 s grace.
- **LH5.2**: no overlap (no event starts while another is active).
- **LH5.3**: no immediate repeat (the same creature never appears twice in a row).
- **LH5.4**: a RUSH appears in every window of three consecutive events.
- **LH5.5**: rush distance is monotonic decreasing (never increases as time advances) and ends at or below 0.6 m.

### Interactive

- Tapping a visible creature (raycast against its plane) **BANISHES** it: it dissolves into black smoke over 500 ms (alpha and a noise based discard in a small custom shader or simple fade plus particle puff), plays `banish.mp3`, and the director waits a fresh gap.
- A RUSH tapped before 2 m is banished and does not jumpscare.

### Reduced motion

- `prefers-reduced-motion: reduce`: no screen shake, no lunge zoom, no flashes; creatures still appear.

## LH6: Sound (src/haunt/audio.ts, assets in public/haunt/sfx/)

Web Audio only (`AudioContext` created on the first tap; `resume()` on iOS).

### Files

MP3, supplied by the owner, skip missing ones silently:

- `ambience.mp3` (loop)
- `heartbeat.mp3` (loop, gain follows creature proximity 0 to 0.8)
- `footsteps-walk.mp3`
- `footsteps-run.mp3`
- `scream-1.mp3`
- `scream-2.mp3`
- `stinger.mp3`
- `whisper.mp3`
- `crawl.mp3` (for the crawler)
- `banish.mp3`
- `shutter.mp3`

### Loading

- Load `ambience.mp3` and `heartbeat.mp3` first, the rest after.
- `decodeAudioData` into `AudioBuffer`s.

### Positional

- Each creature sound goes through a `StereoPannerNode` (pan = `clamp(x / 3, -1, 1)`) and a `GainNode` (gain = `clamp(1.6 / max(distance, 0.6), 0, 1)`).
- Footsteps `playbackRate` rises with rush speed (1 to 1.6).

### Master

- Master gain 0.9 with a `DynamicsCompressorNode` before the destination so screams never clip.

### Mute toggle

- A mute toggle (section 7) ramps master gain to 0 or back over 150 ms and remembers the choice in `localStorage` key `hauntblock.muted`.

## LH7: UI (src/ui/haunt-ui.ts and src/ui/haunt-ui.css replace hud.ts and hud.css)

Minimal, cinematic, nothing generic.

### Fonts

- Keep the existing display font if one is bundled, otherwise use a system serif stack (`ui-serif, Georgia, serif`) for titles in small caps with letter spacing 0.18em.
- System-ui for tiny labels.

### Colours

- Bone white text (#e9e2d0) at 85 percent opacity on transparent backgrounds with a soft text shadow.
- No boxes, no cards, no gradients behind buttons.

### Layout

- Every control respects `env(safe-area-inset-*)` and none overlap at 320 px, 375 px, 390 px, 768 px and 1440 px widths, portrait and landscape.

### Controls

- **Top left**: the wordmark "HAUNTBLOCK" small (13 px), 60 percent opacity.
- **Top right**: the status pill text (LOCAL, SUMMONING, POSSESSED) with an 8 px dot; and to its left a mute icon button (inline SVG speaker, 44 px hit area).
- **Bottom centre**: the capture button, a 68 px ring (2 px bone border) with an inner 54 px circle. Capture draws the current WebGL canvas (`preserveDrawingBuffer: false`, so capture on the next frame inside the render loop) to a PNG. On devices with `navigator.canShare({ files })` it opens the share sheet with `hauntblock.png`; otherwise it shows the picture in a full screen overlay with the line "Press and hold to save" and a close (x) button. Never trigger a direct download link on iOS. `shutter.mp3` plays and a white flash fades over 200 ms.
- **Bottom left**: the haunting chip: the current haunting name (for example "The Rot") in small caps, tap to switch to the next haunting. Shown only while the AI is connected; while LOCAL it reads "Local veil".
- **Bottom right**: the flip camera icon button (inline SVG), hidden when only one camera exists.
- **Bottom left corner below the chip**, 11 px, 50 percent opacity: a "Credits" text link that opens a sheet listing every source (see section 9). Close with an x or a tap outside.
- No joystick, no sliders, no tool shelf, no Home button.

## LH8: Remove the old app

Delete these, with their tests, and every import of them:

- `src/modes/live-filter.ts`
- `src/modes/photo-world.ts`
- `src/modes/viewer.ts`
- `src/filter/` (all)
- `src/scene/` (all)
- `src/world/` (all)
- `src/core/` (all)
- `src/ui/hud.ts`
- `src/ui/hud.css`
- Any test files that only cover them.

Remove `@huggingface/transformers` from package.json and package-lock.json (`npm uninstall @huggingface/transformers`).

Remove the old `.kiro/specs` folders? NO: keep the old specs as history, but add a line at the top of each old `requirements.md`: "Superseded by .kiro/specs/live-haunt (the owner's pivot on 4 Dec 2026)."

Keep `public/og.png` and `public/favicon.svg`.

Use `git rm` for deletions so history keeps the old code.

## LH9: Credits (README section "Credits" and the in-app sheet, same text)

- Live AI transform: Decart Lucy realtime video model (decart.ai), via the @decartai/sdk (MIT).
- Creature images: original images generated for Hauntblock with Higgsfield (higgsfield.ai) image models, backgrounds removed with Higgsfield.
- Sound effects: original sounds generated for Hauntblock with Mirelo SFX via Higgsfield.
- 3D and shaders: three.js (MIT).
- Built with Kiro (spec driven development, agents, steering).

Write the README "How it works" and "Run locally" sections for the new app:

- `npm install`
- Put `VITE_DECART_KEY=your_key` in `.env.local`
- `npm run dev`
- Without a key the app runs the local horror grade only.

## LH10: Quality bars

- Time to first graded frame under 1 s after camera permission on a mid-range phone.
- No network fetch larger than 300 KB before the first frame.
- 30 fps or better on an iPhone 12 and a Galaxy A32 with three creatures on screen.
- No console errors without a key, with a key, with the camera denied.
- `npm test`, `npm run typecheck` and `npm run build` pass.
