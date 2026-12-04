// HauntBlock · every sound made live with Web Audio (no audio files) · arsii
// Music box loop in A minor at 90 BPM, a low void hum, and small effects for each moment.

let ctx = null, master = null, musicBus = null, sfxBus = null, recDest = null;
let muted = false, musicOn = false, humNodes = null, timer = null;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
    recDest = ctx.createMediaStreamDestination();
    comp.connect(recDest);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.32;
    musicBus.connect(master);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.8;
    sfxBus.connect(master);
  }
  return ctx;
}

export function unlockAudio() {
  const c = ac();
  if (c.state === 'suspended') c.resume();
}

export function audioStream() {
  ac();
  return recDest.stream;
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
}
export const isMuted = () => muted;

const noiseBuf = () => {
  const c = ac();
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  let s = 7;
  for (let i = 0; i < d.length; i++) {
    s = (s * 16807) % 2147483647;
    d[i] = (s / 2147483647) * 2 - 1;
  }
  return b;
};
let NOISE = null;
function noise(dur, { type = 'bandpass', freq = 800, q = 1, gain = 0.4, attack = 0.01, at = 0, sweepTo = null, bus = sfxBus } = {}) {
  const c = ac();
  NOISE ??= noiseBuf();
  const t = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = NOISE;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus);
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.05);
}

function tone(freq, dur, { type = 'sine', gain = 0.3, attack = 0.005, at = 0, glideTo = null, bus = sfxBus, detune = 0 } = {}) {
  const c = ac();
  const t = c.currentTime + at;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  o.detune.value = detune;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// a music-box note: sine plus a soft high partial, quick attack, long ring
function bell(freq, at, gain = 0.22, bus = musicBus) {
  tone(freq, 1.6, { gain, at, bus });
  tone(freq * 4.02, 0.5, { gain: gain * 0.25, at, bus });
  tone(freq * 2.01, 0.9, { gain: gain * 0.18, at, bus });
}

export const sfx = {
  tap() { tone(1800, 0.05, { type: 'triangle', gain: 0.12 }); noise(0.04, { freq: 3000, gain: 0.08 }); },
  confirm() { bell(1046.5, 0, 0.18, sfxBus); bell(1568, 0.08, 0.14, sfxBus); },
  whoosh() { noise(0.7, { freq: 300, sweepTo: 2400, q: 0.8, gain: 0.35, attack: 0.25 }); },
  reveal() {
    noise(1.6, { freq: 200, sweepTo: 3500, q: 0.7, gain: 0.25, attack: 0.6 });
    [0, 0.12, 0.24, 0.36, 0.5].forEach((d, i) => bell(523.25 * Math.pow(1.189, i), 0.5 + d, 0.12, sfxBus));
  },
  holeOpen() {
    tone(55, 2.2, { type: 'sawtooth', gain: 0.18, attack: 0.3, glideTo: 38 });
    noise(2.0, { type: 'lowpass', freq: 400, sweepTo: 1600, gain: 0.3, attack: 0.5 });
    [220, 261.6, 329.6].forEach((f) => tone(f, 2.4, { type: 'triangle', gain: 0.05, attack: 0.9, at: 0.3 }));
  },
  spawn() {
    tone(500, 0.18, { type: 'sine', gain: 0.2, glideTo: 900 });
    [0, 0.07, 0.14].forEach((d, i) => tone(900 + i * 220, 0.08, { gain: 0.1, at: 0.18 + d, glideTo: 1200 + i * 200 }));
    noise(0.3, { freq: 1500, gain: 0.08, at: 0.1 });
  },
  poof() {
    noise(0.45, { freq: 1200, sweepTo: 300, q: 0.6, gain: 0.4, attack: 0.01 });
    [0, 0.05, 0.1, 0.16].forEach((d, i) => tone(1500 + i * 400, 0.12, { gain: 0.07, at: d + 0.05 }));
  },
  flutter() { for (let i = 0; i < 6; i++) noise(0.05, { freq: 900, q: 2, gain: 0.08, at: i * 0.04 }); },
  shutter() { noise(0.05, { freq: 2500, gain: 0.35 }); noise(0.07, { freq: 1200, gain: 0.25, at: 0.07 }); tone(880, 0.12, { gain: 0.06, at: 0.16 }); },
  recStart() { sfx.shutter(); tone(660, 0.2, { gain: 0.08, at: 0.25 }); },
  recStop() { tone(660, 0.1, { gain: 0.08 }); tone(660, 0.1, { gain: 0.08, at: 0.15 }); },
  saved() { [0, 0.06, 0.12, 0.2].forEach((d, i) => bell(1318.5 * Math.pow(1.122, i), d, 0.1, sfxBus)); },
  hit() { tone(48, 1.4, { type: 'sine', gain: 0.5, attack: 0.01, glideTo: 30 }); noise(0.6, { type: 'lowpass', freq: 900, gain: 0.3, attack: 0.01 }); },
};

// ---------- music: a small generative music box ----------
const A = 220;
const scale = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15];
const chords = [[0, 3, 7], [-4, 0, 3], [-7, -4, 0], [-5, -2, 2]]; // Am, F, Dm, Em-ish
const st = (n) => A * Math.pow(2, n / 12);

export function startMusic() {
  const c = ac();
  if (musicOn) return;
  musicOn = true;
  const beat = 60 / 90;
  let next = c.currentTime + 0.1, step = 0, seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  timer = setInterval(() => {
    while (next < c.currentTime + 0.25) {
      const bar = Math.floor(step / 8) % chords.length;
      const ch = chords[bar];
      const at = next - c.currentTime;
      if (step % 8 === 0) {
        tone(st(ch[0] - 12), beat * 1.6, { type: 'triangle', gain: 0.16, at, bus: musicBus });
        ch.forEach((n) => tone(st(n), beat * 7.5, { type: 'sawtooth', gain: 0.012, attack: 1.2, at, bus: musicBus, detune: 6 }));
      }
      if (step % 2 === 0) tone(st(ch[(step / 2) % 3] + 12), 0.18, { type: 'square', gain: 0.018, at, bus: musicBus });
      if (rnd() < 0.62) bell(st(12 + scale[Math.floor(rnd() * scale.length)]), at, 0.11);
      next += beat / 2;
      step += 1;
    }
  }, 60);
}

export function stopMusic() {
  musicOn = false;
  clearInterval(timer);
}

export function startHum() {
  const c = ac();
  if (humNodes) return;
  const g = c.createGain();
  g.gain.value = 0.0001;
  g.gain.exponentialRampToValueAtTime(0.09, c.currentTime + 2);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 260;
  const oscs = [55, 55.6, 82.4].map((fr) => {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = fr;
    o.connect(f);
    o.start();
    return o;
  });
  const lfo = c.createOscillator();
  const lg = c.createGain();
  lfo.frequency.value = 0.13;
  lg.gain.value = 90;
  lfo.connect(lg).connect(f.frequency);
  lfo.start();
  f.connect(g).connect(master);
  humNodes = { g, oscs: [...oscs, lfo] };
}

export function stopHum() {
  if (!humNodes) return;
  const { g, oscs } = humNodes;
  g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
  setTimeout(() => oscs.forEach((o) => o.stop()), 1500);
  humNodes = null;
}
