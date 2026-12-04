# Hauntblock

Hauntblock turns your camera into a live horror film.

**Live:** https://arsii690.github.io/hauntblock/

Open the app and your camera becomes a live cinematic horror experience. The first frame appears instantly through a local horror grade (desaturated, cold shadows, grain, vignette, flicker). Tap to let them in: five photoreal creatures stalk the room, peek from the edges, and rush at the camera with jumpscares. People and objects are rewritten into their haunted versions live by Decart's realtime video model. Five hauntings cycle every 25 seconds while possessed: The Rot (rotting undead), Bone Court (living skeletons), The Taken (possessed figures), Hallows (scarecrows and jack o lanterns), The Drowned (drowned ghosts). Tap a creature to banish it. Sound for everything: ambience, heartbeat that rises as creatures approach, footsteps panned to their position, screams, whispers, stinger, banish. Without a Decart API key the app runs the local grade, creatures and sound only.

## How it works

The rendering uses a two pass system. The first pass draws the camera or AI stream on a full screen quad with an orthographic camera, then the creatures render as billboarded quads in a perspective layer, both in the same Three.js scene. The second pass is the grade shader applied to both: the colour grade (desaturate, push shadows teal, highlights bone, crush blacks, contrast) only runs when the source is the raw camera. When the AI stream is active, the shader applies only grain, vignette, flicker and scare effects because the AI output is already horror styled. During a jumpscare the shader spikes red tint, chromatic aberration and screen shake (unless reduced motion is on).

The scare director is pure logic in src/haunt/scare-director.ts, fully property tested with fast-check. It schedules STALK (creature appears far away at the side, sways, footsteps), RUSH (runs straight at the camera following a quadratic distance curve, lunges to 1.35x scale at 0.6 m, scream and stinger, vibration, scare spike that decays over 700 ms), and PEEK (leans in from the edge with a whisper). Gaps are always 7 to 16 seconds after a 5 second grace period, no overlaps, never the same creature twice in a row, at least one RUSH in every three events. Five creature images (wraith, crawler, skeleton king, scarecrow, stitched) are original photoreal generations with transparent backgrounds.

Web Audio provides positional sound with a StereoPannerNode (pan follows creature x position) and distance-based gain, a DynamicsCompressorNode on the master output so screams never clip, and a mute toggle that ramps gain over 150 ms and remembers the choice in localStorage.

The Decart connection uses @decartai/sdk loaded after the first tap via dynamic import. It connects to the lucy-latest realtime model over WebRTC with the first haunting prompt, crossfades from the camera texture to the AI stream over 600 ms, listens to connection state to drive the status pill (SUMMONING, POSSESSED with a pulsing red dot, LOCAL on disconnect), and disconnects when the tab is hidden or after 120 seconds to guard credits. The API key comes from a build time sigil (GitHub secret DECART_API_KEY encoded by Vite into __HAUNT_SIGIL__ and decoded at runtime by src/haunt/sigil.ts). Without a key the app skips the AI layer silently.

The instant start is achieved by requesting the camera immediately on page load, showing no heavy downloads before the first frame, and loading the Decart SDK only after the first tap. The old 50 MB depth model is gone. The main JS bundle stays under 200 KB gzipped before the dynamic import.

## Built with Kiro

Hauntblock was built 100 percent with Kiro CLI through spec-driven development. Every feature started with three files in .kiro/specs: requirements.md (user stories with acceptance criteria), design.md (architecture, pure function signatures, numbered invariants), and tasks.md (step by step implementation checklist). The spec-writer agent created these files first. The builder agent implemented them. Four specs: block-building (archived, the old app), live-filter (archived), photo-world (archived), polish (archived), and live-haunt (current). The owner pivoted on 4 December 2026 from the block building app to the live horror film experience.

Steering files in .kiro/steering apply rules to every Kiro session: product.md defines what Hauntblock is and what it claims, structure.md describes file organization and naming, tech.md lists allowed dependencies and rendering constraints. Once product.md said the new product was a live horror film with no block building, Kiro never tried to add the old features back.

Six custom agents with least-privilege permission rules: spec-writer (writes specs, can read code but not write it), builder (implements features from specs, can write code and tests but not specs), publisher (deploys to GitHub Pages), writer (creates documentation), producer (creates launch materials), lead (coordinates other agents). Kiro ran in non-interactive headless mode and could not ask for approval or clarification, forcing the specs to be complete.

Property tests cover the scare director (gaps, overlaps, repeats, RUSH frequency, rush distance monotonicity), grade colour maths (outputs stay in 0 to 1, saturation never increases), and haunting prompts (cycling, length under 600 characters, no em or en dashes). Every invariant in the design file has a fast-check property test whose name starts with its property number (LH2.1, LH4.1, LH5.1 through LH5.5). The 35 property tests cover pure functions in src/haunt. They do not test Three.js rendering, shader correctness or visual appearance. Those were verified by browser testing.

Claude Code (by Anthropic) acted as the director. It researched, wrote the prompts, sent them to Kiro CLI (by AWS, https://kiro.dev) in headless mode, reviewed Kiro's work against the specs, and tested the app in a browser. It did not write files in this repository. Every commit was run by Kiro's publisher agent through the Kiro CLI.

## Run locally

```bash
npm install
```

Create `.env.local` with the line:

```
VITE_DECART_KEY=your_key
```

Get your key from platform.decart.ai. Then:

```bash
npm run dev
```

Without a key the app runs the local horror grade, creatures and sound only. The status pill reads LOCAL.

Tests:

```bash
npm test
```

## Credits

- Live AI transform: Decart Lucy realtime video model (decart.ai), via the @decartai/sdk (MIT).
- Creature images: original images generated for Hauntblock with Higgsfield (higgsfield.ai) using GPT Image 2.6, with transparent backgrounds.
- Sound effects: original sounds generated for Hauntblock with ElevenLabs Sound Effects (elevenlabs.io).
- 3D and shaders: three.js (MIT).
- Built with Kiro (spec driven development, agents, steering).

## Privacy

Camera frames go only to Decart for the live transform while POSSESSED is shown. Nothing is stored by Hauntblock. No accounts, no analytics.

## License

MIT
