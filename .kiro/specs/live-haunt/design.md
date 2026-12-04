# Live Haunt: Design

## Module structure

```
src/main.ts                     - Entry point, veil, tap, camera request, mode coordinator
src/haunt/grade.ts              - Three.js scene for the grade (video texture, shader, render loop)
src/haunt/grade-shader.ts       - Fragment shader source (vertex is a passthrough)
src/haunt/grade-math.ts         - Pure colour functions that mirror the shader (for property tests)
src/haunt/decart.ts             - Decart client, connection, events, credit guard, prompt switching
src/haunt/prompts.ts            - PROMPTS array, nextPrompt function
src/haunt/creatures.ts          - Three.js creature rendering, loading, tap to banish
src/haunt/scare-director.ts     - Pure logic: scheduling, STALK/RUSH/PEEK, properties tested
src/haunt/audio.ts              - Web Audio context, loading, positional, mute toggle
src/ui/haunt-ui.ts              - DOM controls (wordmark, status, capture, haunting chip, flip, credits)
src/ui/haunt-ui.css             - Styles (bone white, safe areas, responsive)

tests/haunt/grade-math.test.ts  - Property tests for LH2.1, LH2.2
tests/haunt/prompts.test.ts     - Properties LH4.1, LH4.2, LH4.3
tests/haunt/scare-director.test.ts - Properties LH5.1, LH5.2, LH5.3, LH5.4, LH5.5

public/haunt/creatures/         - wraith.webp, crawler.webp, skeleton-king.webp, scarecrow.webp, stitched.webp
public/haunt/sfx/               - ambience.mp3, heartbeat.mp3, footsteps-walk.mp3, footsteps-run.mp3,
                                  scream-1.mp3, scream-2.mp3, stinger.mp3, whisper.mp3, crawl.mp3,
                                  banish.mp3, shutter.mp3
```

## src/main.ts

### On load

1. Show the veil: a full screen div (id "veil") with:
   - Background: near-black (#0a080f).
   - Two CSS gradient layers animating as fog (slow translate and scale, opposite directions).
   - Text "Something is waking up." centred, font size 18 px, colour #e9e2d0 at 70 percent opacity, flickering animation (opacity 0.7 to 0.4 and back, 2 s, irregular timing with animation-timing-function steps).
2. Request camera: `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } })`.
3. On success:
   - Remove the veil.
   - Call `startGrade(stream)` from `src/haunt/grade.ts`. It returns a render function and a cleanup function.
   - Show the tap prompt: a centred div (id "tap-prompt") with the text "Tap to let them in", pulsing (scale 1 to 1.05 and back, 1.5 s, ease-in-out).
4. On first tap anywhere on the canvas or tap-prompt:
   - Remove the tap-prompt.
   - Call `initAudio()` from `src/haunt/audio.ts` (creates AudioContext, loads ambience and heartbeat, starts ambience loop).
   - Dynamic import `src/haunt/decart.ts` and call `startDecart(stream, onRemoteStream, onStatusChange, onError)`.
   - Call `startCreatures()` from `src/haunt/creatures.ts` (loads images, starts scare director).
   - Render loop: call the grade render function every frame.
5. On error (camera denied or missing):
   - Replace veil text with "The dark needs your camera. Allow it and reload." Do not crash.

### Exports

None. This is the entry point.

### Imports

```typescript
import { startGrade } from './haunt/grade';
import { initAudio } from './haunt/audio';
// dynamic: import('./haunt/decart')
import { startCreatures } from './haunt/creatures';
import { createUI } from './ui/haunt-ui';
```

## src/haunt/grade.ts

### Exports

```typescript
export function startGrade(
  stream: MediaStream,
  container: HTMLElement
): {
  render: (time: number) => void;
  setRemoteStream: (stream: MediaStream) => void;
  setScare: (value: number) => void;
  cleanup: () => void;
};
```

### Implementation

1. Create a WebGLRenderer (antialias: false, alpha: false, powerPreference: 'high-performance').
2. Append canvas to container.
3. Create an OrthographicCamera(-1, 1, 1, -1, 0, 1).
4. Create a Scene.
5. Create a VideoTexture from the stream. Set colorSpace to 'srgb'.
6. Create a ShaderMaterial with the shader from `src/haunt/grade-shader.ts`.
7. Create a PlaneGeometry(2, 2) and a Mesh with the material.
8. Add the mesh to the scene.
9. Set up uniforms: uSource (video texture), uTime (0), uIntensity (1), uScare (0), uIsAI (0), uMix (0), uMirror (1 if front camera, 0 otherwise).
10. On resize: update renderer size and camera aspect.
11. `render(time)`: update uTime, render the scene.
12. `setRemoteStream(stream)`: create a new VideoTexture, crossfade from camera to AI stream over 600 ms (animate uMix from 0 to 1), set uIsAI to 1.
13. `setScare(value)`: set uScare uniform.
14. `cleanup()`: stop animation loop, dispose renderer, geometries, materials, textures.

### Notes

- The shader receives the video texture and applies all effects (colour grade, vignette, grain, flicker, aberration, distortion, scare effects).
- Crossfade: use two textures (uSource and uSourceAI) and mix them in the shader with uMix.

## src/haunt/grade-shader.ts

### Exports

```typescript
export const gradeVertexShader: string;
export const gradeFragmentShader: string;
```

### Vertex shader

Passthrough, outputs vUv.

```glsl
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
```

### Fragment shader

Uniforms:

```glsl
uniform sampler2D uSource;
uniform sampler2D uSourceAI; // for crossfade
uniform float uTime;
uniform float uIntensity;
uniform float uScare;
uniform int uIsAI;
uniform float uMix; // 0 = camera, 1 = AI
uniform int uMirror;
```

Steps:

1. Sample the video texture (mirror UV.x if uMirror is 1).
2. Mix camera and AI textures if uMix > 0.
3. Apply colour grade (desaturate, push shadows teal-green, highlights bone, crush blacks, contrast) if uIsAI is 0. If uIsAI is 1, skip colour grade.
4. Apply vignette (oval, darken edges to 15 percent).
5. Apply grain (hash noise function of UV and time, amplitude 0.06).
6. Apply flicker (brightness multiplied by 0.92 + 0.08 * smoothNoise(time), with rare deep dip).
7. Apply aberration (offset UV for R and B channels, 0.002 normally, 0.012 during scare).
8. Apply distortion (barrel, amplitude 0.004, breathing with time).
9. During scare (uScare > 0): red tint (mix with red by uScare * 0.3), screen shake (offset UV by noise * uScare * 0.01).
10. Output final colour.

### Helper functions in shader

- `hash(vec2 p)`: noise function (returns 0 to 1).
- `smoothNoise(float t)`: smooth noise over time (for flicker).
- Desaturate, push shadows/highlights, crush blacks, contrast: all inline or as small functions.

## src/haunt/grade-math.ts

### Exports

```typescript
export function gradeColor(
  r: number,
  g: number,
  b: number,
  params: { intensity: number; isAI: boolean }
): [number, number, number];
```

### Implementation

Mirrors the shader's colour grade logic exactly. Used in property tests.

1. If `params.isAI` is true, return [r, g, b] unchanged (AI stream already graded).
2. Desaturate to 35 percent saturation.
3. Push shadows toward (0.05, 0.12, 0.10) and highlights toward (0.92, 0.88, 0.76).
4. Crush blacks (lift 0, gamma 1.25).
5. Contrast 1.25.
6. Clamp to 0 to 1.
7. Return [r, g, b].

### Notes

- Do not include vignette, grain, flicker, aberration, distortion here. Only the colour operations that can be tested in isolation.

## tests/haunt/grade-math.test.ts

### Properties

**LH2.1**: For any r, g, b in 0 to 1, `gradeColor(r, g, b, { intensity: 1, isAI: false })` returns values in 0 to 1.

**LH2.2**: For any r, g, b in 0 to 1, the output saturation is less than or equal to the input saturation when `isAI` is false.

### Implementation

```typescript
import { test } from 'vitest';
import * as fc from 'fast-check';
import { gradeColor } from '../../src/haunt/grade-math';

test('LH2.1: gradeColor outputs stay in 0 to 1', () => {
  fc.assert(
    fc.property(
      fc.float({ min: 0, max: 1 }),
      fc.float({ min: 0, max: 1 }),
      fc.float({ min: 0, max: 1 }),
      (r, g, b) => {
        const [rOut, gOut, bOut] = gradeColor(r, g, b, { intensity: 1, isAI: false });
        return rOut >= 0 && rOut <= 1 && gOut >= 0 && gOut <= 1 && bOut >= 0 && bOut <= 1;
      }
    )
  );
});

test('LH2.2: gradeColor never increases saturation when isAI is false', () => {
  fc.assert(
    fc.property(
      fc.float({ min: 0, max: 1 }),
      fc.float({ min: 0, max: 1 }),
      fc.float({ min: 0, max: 1 }),
      (r, g, b) => {
        const inSat = saturation(r, g, b);
        const [rOut, gOut, bOut] = gradeColor(r, g, b, { intensity: 1, isAI: false });
        const outSat = saturation(rOut, gOut, bOut);
        return outSat <= inSat + 0.01; // small tolerance for float precision
      }
    )
  );
});

function saturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}
```

## src/haunt/decart.ts

### Exports

```typescript
export function startDecart(
  cameraStream: MediaStream,
  onRemoteStream: (stream: MediaStream) => void,
  onStatusChange: (status: 'connecting' | 'connected' | 'generating' | 'reconnecting' | 'disconnected') => void,
  onError: (message: string) => void
): {
  setPrompt: (text: string) => void;
  flipCamera: (facingMode: 'environment' | 'user') => Promise<void>;
  disconnect: () => void;
};
```

### Constants

```typescript
const AI_SESSION_SECONDS = 120;
```

### Implementation

1. Dynamic import: `const { createDecartClient, models } = await import('@decartai/sdk')`.
2. Read key: `const key = import.meta.env.VITE_DECART_KEY`. If empty, skip silently (do not connect).
3. Create client: `const client = createDecartClient({ apiKey: key })`.
4. Get model: `const model = models.realtime('lucy-latest')`.
5. Get a new camera stream matching model.width, model.height, model.fps as { ideal } constraints and the current facingMode.
6. Connect: `const rt = await client.realtime.connect(newStream, { model, onRemoteStream, initialState: { prompt: { text: PROMPTS[0].text, enhance: true } }, mirror: false })`.
7. Listen to `rt.on('connectionChange', state)` and call `onStatusChange(state)`.
8. Listen to `rt.on('error', err)` and call `onError('Connection lost')` (do not log the key or error details that might contain it).
9. Start a timer: after AI_SESSION_SECONDS of connection time, disconnect and show the reconnect prompt.
10. Listen to `document.visibilityState`: disconnect on hidden, reconnect on visible.
11. `setPrompt(text)`: call `rt.setPrompt(text, { enhance: true })`.
12. `flipCamera(facingMode)`: disconnect, get a new stream with the new facingMode, reconnect.
13. `disconnect()`: call `rt.disconnect()`, clear timers.

### Notes

- Never log, show or put the API key in an error message.
- If the key is empty, return a no-op object (all functions do nothing).

## src/haunt/prompts.ts

### Exports

```typescript
export interface Prompt {
  id: string;
  name: string;
  text: string;
}

export const PROMPTS: Prompt[] = [
  {
    id: 'undead',
    name: 'The Rot',
    text: 'Transform every person into a photorealistic rotting undead version of themselves: grey cracked skin, sunken black eyes, dark veins, torn dirty clothes. Turn every object into an old decayed, dusty, cobwebbed version of itself. Dim candlelight, deep shadows, cinematic horror film, ultra realistic.',
  },
  {
    id: 'bones',
    name: 'Bone Court',
    text: 'Transform every person into a photorealistic living skeleton with yellowed cracked bones, keeping their clothes as tattered rotten rags and any crown or hat as a rusted relic. Turn objects into ancient bone and rusted iron versions. Cold blue moonlight, fog, cinematic horror, ultra realistic.',
  },
  {
    id: 'possessed',
    name: 'The Taken',
    text: 'Transform every person into a photorealistic possessed version of themselves: pure white eyes, pale bloodless skin, black cracks spreading from the mouth, wet tangled hair. The room becomes a decaying haunted house with peeling walls and flickering light. Cinematic horror film, ultra realistic.',
  },
  {
    id: 'pumpkin',
    name: 'Hallows',
    text: 'Turn every lamp, lantern and light into a glowing carved Halloween jack o lantern, every plant into dead black thorns, and every person into a photorealistic scarecrow figure with burlap skin and stitched mouth. Orange candle glow and black shadows, cinematic horror, ultra realistic.',
  },
  {
    id: 'drowned',
    name: 'The Drowned',
    text: 'Transform every person into a photorealistic drowned ghost: soaked pale blue skin, dripping black hair over the face, clouded eyes, rotting wet clothes. Everything looks waterlogged, mouldy and dripping. Murky green light, cinematic horror film, ultra realistic.',
  },
];

export function nextPrompt(index: number): number {
  return (index + 1) % PROMPTS.length;
}
```

## tests/haunt/prompts.test.ts

### Properties

**LH4.1**: `nextPrompt` cycles through all five and back (0 -> 1 -> 2 -> 3 -> 4 -> 0).

**LH4.2**: every text is under 600 characters.

**LH4.3**: no text has an em dash (U+2014) or en dash (U+2013).

### Implementation

```typescript
import { describe, test, expect } from 'vitest';
import { PROMPTS, nextPrompt } from '../../src/haunt/prompts';

describe('Prompts', () => {
  test('LH4.1: nextPrompt cycles through all five and back', () => {
    expect(nextPrompt(0)).toBe(1);
    expect(nextPrompt(1)).toBe(2);
    expect(nextPrompt(2)).toBe(3);
    expect(nextPrompt(3)).toBe(4);
    expect(nextPrompt(4)).toBe(0);
  });

  test('LH4.2: every text is under 600 characters', () => {
    for (const prompt of PROMPTS) {
      expect(prompt.text.length).toBeLessThan(600);
    }
  });

  test('LH4.3: no text has an em dash or en dash', () => {
    for (const prompt of PROMPTS) {
      expect(prompt.text).not.toContain('\u2014'); // em dash
      expect(prompt.text).not.toContain('\u2013'); // en dash
    }
  });
});
```

## src/haunt/scare-director.ts

### Exports

```typescript
export type CreatureId = 'wraith' | 'crawler' | 'skeleton-king' | 'scarecrow' | 'stitched';

export type EventType = 'STALK' | 'RUSH' | 'PEEK';

export interface ScareEvent {
  type: EventType;
  creature: CreatureId;
  startTime: number;
  duration: number;
  x: number; // side position for STALK and PEEK
  rushDuration?: number; // T for RUSH (1.4 to 2.2 s)
}

export interface DirectorState {
  events: ScareEvent[];
  lastCreature: CreatureId | null;
  nextEventTime: number;
  graceEndTime: number;
}

export function initialState(nowMs: number): DirectorState;

export function update(
  state: DirectorState,
  nowMs: number,
  random: () => number
): DirectorState;

export function rushDistance(t: number, T: number): number;
```

### Implementation

- `initialState(nowMs)`: returns a DirectorState with an empty events array, lastCreature null, nextEventTime = nowMs + 5000 (5 s grace), graceEndTime = nowMs + 5000.
- `update(state, nowMs, random)`: pure function that returns a new state. If nowMs >= state.nextEventTime and no event is active, generate a new event:
  1. Choose event type (STALK 40 percent, PEEK 25 percent, RUSH 35 percent, but ensure at least one RUSH in every three events).
  2. Choose a creature (random, but never the same as lastCreature).
  3. For STALK: x = random side (-3 to 3), duration 2 to 4 s.
  4. For RUSH: x = 0, duration = rushDuration (1.4 to 2.2 s) + 0.12 s (lunge) + 0.7 s (scare decay), rushDuration stored in event.
  5. For PEEK: x = random side (-3 or 3), duration 0.8 s.
  6. Add event to events array, update lastCreature, set nextEventTime = nowMs + gap (7 to 16 s random).
- Remove events that have ended (startTime + duration < nowMs).
- `rushDistance(t, T)`: returns `10 * (1 - t / T)^2`. Used by creatures.ts to position the creature during a RUSH.

### Notes

- Pure logic, no side effects, fully unit and property tested.
- random() is injected (returns 0 to 1).

## tests/haunt/scare-director.test.ts

### Properties

**LH5.1**: gaps always inside 7 to 16 s after the 5 s grace.

**LH5.2**: no overlap (no event starts while another is active).

**LH5.3**: no immediate repeat (the same creature never appears twice in a row).

**LH5.4**: a RUSH appears in every window of three consecutive events.

**LH5.5**: rush distance is monotonic decreasing and ends at or below 0.6 m.

### Implementation

```typescript
import { describe, test, expect } from 'vitest';
import * as fc from 'fast-check';
import { initialState, update, rushDistance } from '../../src/haunt/scare-director';

describe('Scare director', () => {
  test('LH5.1: gaps always inside 7 to 16 s after grace', () => {
    fc.assert(
      fc.property(fc.array(fc.float({ min: 0, max: 1 }), { minLength: 100 }), (randoms) => {
        let state = initialState(0);
        let randIndex = 0;
        const mockRandom = () => randoms[randIndex++ % randoms.length];
        
        for (let t = 0; t < 100000; t += 100) {
          state = update(state, t, mockRandom);
        }
        
        // Check that every gap (nextEventTime - previousEventTime) after grace is in 7 to 16 s
        const gaps: number[] = [];
        let prevTime = state.graceEndTime;
        for (const event of state.events) {
          if (event.startTime > state.graceEndTime) {
            const gap = event.startTime - prevTime;
            gaps.push(gap);
            prevTime = event.startTime + event.duration;
          }
        }
        
        return gaps.every(g => g >= 7000 && g <= 16000);
      })
    );
  });

  test('LH5.2: no overlap', () => {
    fc.assert(
      fc.property(fc.array(fc.float({ min: 0, max: 1 }), { minLength: 100 }), (randoms) => {
        let state = initialState(0);
        let randIndex = 0;
        const mockRandom = () => randoms[randIndex++ % randoms.length];
        
        for (let t = 0; t < 100000; t += 100) {
          state = update(state, t, mockRandom);
          
          // Check no two events overlap
          for (let i = 0; i < state.events.length; i++) {
            for (let j = i + 1; j < state.events.length; j++) {
              const a = state.events[i];
              const b = state.events[j];
              const aEnd = a.startTime + a.duration;
              const bEnd = b.startTime + b.duration;
              if (a.startTime < bEnd && b.startTime < aEnd) {
                return false; // overlap
              }
            }
          }
        }
        
        return true;
      })
    );
  });

  test('LH5.3: no immediate repeat', () => {
    fc.assert(
      fc.property(fc.array(fc.float({ min: 0, max: 1 }), { minLength: 100 }), (randoms) => {
        let state = initialState(0);
        let randIndex = 0;
        const mockRandom = () => randoms[randIndex++ % randoms.length];
        
        const creatures: string[] = [];
        for (let t = 0; t < 100000; t += 100) {
          const prevCount = state.events.length;
          state = update(state, t, mockRandom);
          if (state.events.length > prevCount) {
            creatures.push(state.events[state.events.length - 1].creature);
          }
        }
        
        for (let i = 1; i < creatures.length; i++) {
          if (creatures[i] === creatures[i - 1]) {
            return false; // immediate repeat
          }
        }
        
        return true;
      })
    );
  });

  test('LH5.4: a RUSH appears in every window of three events', () => {
    fc.assert(
      fc.property(fc.array(fc.float({ min: 0, max: 1 }), { minLength: 100 }), (randoms) => {
        let state = initialState(0);
        let randIndex = 0;
        const mockRandom = () => randoms[randIndex++ % randoms.length];
        
        const types: string[] = [];
        for (let t = 0; t < 100000; t += 100) {
          const prevCount = state.events.length;
          state = update(state, t, mockRandom);
          if (state.events.length > prevCount) {
            types.push(state.events[state.events.length - 1].type);
          }
        }
        
        for (let i = 2; i < types.length; i++) {
          const window = [types[i - 2], types[i - 1], types[i]];
          if (!window.includes('RUSH')) {
            return false; // no RUSH in this window
          }
        }
        
        return true;
      })
    );
  });

  test('LH5.5: rush distance is monotonic decreasing and ends at or below 0.6 m', () => {
    fc.assert(
      fc.property(fc.float({ min: 1.4, max: 2.2 }), (T) => {
        let prevDist = rushDistance(0, T);
        expect(prevDist).toBeCloseTo(10, 1);
        
        for (let t = 0; t <= T; t += 0.01) {
          const dist = rushDistance(t, T);
          if (dist > prevDist + 0.01) {
            return false; // not monotonic decreasing
          }
          prevDist = dist;
        }
        
        const finalDist = rushDistance(T, T);
        return finalDist <= 0.6;
      })
    );
  });
});
```

## src/haunt/creatures.ts

### Exports

```typescript
export function startCreatures(
  gradeScene: THREE.Scene,
  camera: THREE.Camera,
  onScare: (value: number) => void
): {
  update: (nowMs: number) => void;
  handleTap: (x: number, y: number) => void;
  cleanup: () => void;
};
```

### Implementation

1. Load creature images (wraith.webp, crawler.webp, skeleton-king.webp, scarecrow.webp, stitched.webp) from `public/haunt/creatures/`. Skip missing ones silently.
2. Create a PlaneGeometry for each creature, sized from image aspect ratio.
3. Create a MeshBasicMaterial with the texture (transparent: true, depthWrite: false, color: 0xbfbfbf for 0.75 darkening).
4. Create a Mesh for each creature, add to gradeScene, initially hidden.
5. Create a contact shadow sprite for each creature (a radial gradient, dark at centre, transparent at edges).
6. Add exponential fog to the scene so far creatures are dim and blurred.
7. Initialize the scare director: `let state = initialState(performance.now())`.
8. `update(nowMs)`: call `state = update(state, nowMs, Math.random)`. For each active event in state.events:
   - Position the creature (x from event.x, z from event type: 9 m for STALK, rushDistance for RUSH, 2 m for PEEK).
   - For STALK: sway animation (rotate slightly, 0.5 Hz).
   - For RUSH: bobbing (translate y with stride frequency), footsteps speed up, heartbeat rises.
   - For PEEK: lean in from side.
   - At lunge (RUSH at 0.6 m): scale 1.35x over 120 ms, call onScare(1) then decay to 0 over 700 ms, vibrate if available, play scream and stinger.
9. `handleTap(x, y)`: raycast against visible creature planes. If hit, banish (fade out over 500 ms, play banish.mp3, remove event from director).
10. `cleanup()`: dispose geometries, materials, textures.

### Notes

- Always face the camera: use `creature.lookAt(camera.position)` or a billboard shader.
- Reduced motion: check `window.matchMedia('(prefers-reduced-motion: reduce)').matches` and skip screen shake, lunge zoom, flashes.

## src/haunt/audio.ts

### Exports

```typescript
export function initAudio(): {
  playFootstepsWalk: (x: number, distance: number) => void;
  playFootstepsRun: (x: number, distance: number, speed: number) => void;
  playScream: (x: number) => void;
  playStinger: () => void;
  playWhisper: (x: number) => void;
  playCrawl: (x: number, distance: number) => void;
  playBanish: () => void;
  playShutter: () => void;
  setHeartbeatGain: (value: number) => void;
  toggleMute: () => void;
  cleanup: () => void;
};
```

### Implementation

1. Create AudioContext, resume on iOS.
2. Load ambience.mp3 and heartbeat.mp3 first (fetch, arrayBuffer, decodeAudioData).
3. Load the rest of the sounds after (footsteps-walk.mp3, footsteps-run.mp3, scream-1.mp3, scream-2.mp3, stinger.mp3, whisper.mp3, crawl.mp3, banish.mp3, shutter.mp3).
4. Start ambience loop (createBufferSource, loop = true, connect to master gain, start).
5. Start heartbeat loop (same, but with a separate gain node that can be controlled).
6. Create master gain node (gain = 0.9), connect to a DynamicsCompressorNode, connect to destination.
7. For positional sounds: create a StereoPannerNode (pan = clamp(x / 3, -1, 1)) and a GainNode (gain = clamp(1.6 / max(distance, 0.6), 0, 1)).
8. `playFootstepsRun`: same as walk, but with playbackRate = 1 + (speed - 1) * 0.6 (so speed 1 = rate 1, speed 1.6 = rate 1.36).
9. `playScream`: random choice between scream-1.mp3 and scream-2.mp3, positional.
10. `playStinger`: not positional, full volume.
11. `toggleMute`: ramp master gain to 0 or back over 150 ms, save state to localStorage key `hauntblock.muted`.
12. `cleanup()`: stop all sources, close AudioContext.

### Notes

- Load mute state from localStorage on init.
- Skip missing files silently (check if the buffer is null before playing).

## src/ui/haunt-ui.ts

### Exports

```typescript
export function createUI(
  container: HTMLElement,
  onCapture: () => void,
  onFlip: () => void,
  onHauntingChipTap: () => void,
  onMuteToggle: () => void,
  onCredits: () => void
): {
  setStatus: (status: string, dot: boolean) => void;
  setHauntingName: (name: string) => void;
  showReconnectPrompt: (onTap: () => void) => void;
  hideReconnectPrompt: () => void;
  cleanup: () => void;
};
```

### Implementation

1. Create DOM elements:
   - Wordmark (top left): "HAUNTBLOCK", 13 px, 60 percent opacity.
   - Status pill (top right): text + 8 px dot (hidden by default).
   - Mute button (top right, left of status): inline SVG speaker, 44 px hit area.
   - Capture button (bottom centre): 68 px ring (2 px bone border) with 54 px inner circle.
   - Haunting chip (bottom left): current haunting name in small caps, tap to switch.
   - Flip button (bottom right): inline SVG, hidden if only one camera.
   - Credits link (bottom left corner below chip): "Credits", 11 px, 50 percent opacity.
2. Apply styles from `src/ui/haunt-ui.css`.
3. `setStatus(status, dot)`: update status pill text and show/hide dot (pulse if status is "POSSESSED").
4. `setHauntingName(name)`: update haunting chip text.
5. `showReconnectPrompt(onTap)`: show centred line "The veil is thin. Tap to let them back in.", pulsing, tap anywhere to call onTap and hide the prompt.
6. `hideReconnectPrompt()`: remove the prompt.
7. `cleanup()`: remove event listeners, remove DOM elements.

### Notes

- Respect safe areas: use `env(safe-area-inset-*)`.
- Test at 320 px, 375 px, 390 px, 768 px, 1440 px widths, portrait and landscape.
- Capture: on devices with `navigator.canShare({ files })`, open the share sheet; otherwise show a full screen overlay with the image and "Press and hold to save".

## src/ui/haunt-ui.css

### Styles

- Fonts: `ui-serif, Georgia, serif` for titles in small caps with letter-spacing 0.18em; `system-ui` for tiny labels.
- Colours: bone white (#e9e2d0) at 85 percent opacity, soft text shadow.
- No boxes, no cards, no gradients behind buttons.
- Safe areas: `padding-left: env(safe-area-inset-left)`, etc.
- Responsive: media queries for 320 px, 375 px, 390 px, 768 px, 1440 px.
- Pulsing animation: scale 1 to 1.05 and back, 1.5 s, ease-in-out.
- Flickering animation: opacity 0.7 to 0.4 and back, 2 s, steps.

### Classes

- `.wordmark`: top left, 13 px, 60 percent opacity.
- `.status-pill`: top right, text + dot.
- `.status-dot`: 8 px circle, pulse animation when status is "POSSESSED".
- `.mute-btn`: top right, 44 px hit area.
- `.capture-btn`: bottom centre, 68 px ring.
- `.haunting-chip`: bottom left, small caps.
- `.flip-btn`: bottom right, inline SVG.
- `.credits-link`: bottom left corner, 11 px, 50 percent opacity.
- `.reconnect-prompt`: centred, pulsing.
- `.credits-sheet`: full screen overlay, close with x or tap outside.

## index.html changes

Remove all references to the home screen, Build anywhere, Photo world. The page loads straight into the veil and camera request.

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>Hauntblock</title>
    <meta name="description" content="A live photoreal horror film in your browser. Turn your camera into a haunted world with creatures that stalk, run and jumpscare.">
    <meta name="theme-color" content="#0a080f">
    
    <meta property="og:title" content="Hauntblock">
    <meta property="og:description" content="A live photoreal horror film in your browser.">
    <meta property="og:url" content="https://arsii690.github.io/hauntblock/">
    <meta property="og:image" content="https://arsii690.github.io/hauntblock/og.png">
    <meta property="og:type" content="website">
    
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="Hauntblock">
    <meta name="twitter:description" content="A live photoreal horror film in your browser.">
    <meta name="twitter:image" content="https://arsii690.github.io/hauntblock/og.png">
    
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <style>
      body {
        margin: 0;
        padding: 0;
        overflow: hidden;
        background: #0a080f;
      }
      #app {
        position: fixed;
        inset: 0;
      }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

## .github/workflows/deploy.yml changes

Add `env: VITE_DECART_KEY: ${{ secrets.DECART_API_KEY }}` to the `npm run build` step:

```yaml
- run: npm run build
  env:
    VITE_DECART_KEY: ${{ secrets.DECART_API_KEY }}
```

## package.json changes

Add `@decartai/sdk` version `0.2.14` exactly. Remove `@huggingface/transformers`.

```json
{
  "type": "module",
  "dependencies": {
    "three": "0.187.0",
    "@decartai/sdk": "0.2.14"
  },
  "devDependencies": {
    "@types/three": "0.187.0",
    "@types/webxr": "0.5.24",
    "vite": "8.4.0",
    "typescript": "7.0.2",
    "vitest": "5.1.2",
    "fast-check": "4.11.0"
  },
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run --passWithNoTests",
    "typecheck": "tsc --noEmit"
  }
}
```
