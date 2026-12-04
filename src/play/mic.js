// HauntBlock · microphone blow detector for the breath button · arsii
// Privacy: the microphone goes only into an AnalyserNode (and, to keep the graph running, a gain of 0).
// The sound is measured, never heard, recorded, stored or sent. Only one number (0..1) leaves this file.
//
// How the blow score works (see update()):
//   loudness  how far the level is above an adaptive noise floor (the floor drops fast and rises slowly,
//             so a fan, a room tone or our own wind sound is absorbed and never counts),
//   low share how much of the energy sits below about 600 Hz (a blow thumps the mic capsule),
//   flatness  geometric over arithmetic mean of the magnitudes, about 100 to 1200 Hz (a blow is noise;
//             speech and music have harmonic peaks, so their flatness is low). Kept loose on purpose: a close
//             blow is a deep rumble with a tilted spectrum and must still pass,
//   pitch     the veto that rejects voices: a blow is turbulence and has no pitch, a voice or an instrument
//             does. Normalized autocorrelation of the high-passed, downsampled waveform, lags 2 to 14 ms.
// score = loudness * sqrt(lowShare * flatness) * pitchFactor, then smoothed: attack about 50 ms, release about 250 ms.

const FFT_SIZE = 4096; // 11.7 Hz bins at 48 kHz, so the harmonics of a 140 Hz voice are resolved
const LEVEL_SAMPLES = 1024; // loudness is measured on the newest 1024 samples (about 21 ms), as before
const PITCH_SAMPLES = 3072; // newest samples used for the periodicity test (about 64 ms)
const PITCH_DOWN = 4; // downsample factor for the periodicity test
const PITCH_LAG_MIN_S = 0.002; // about 500 Hz
const PITCH_LAG_MAX_S = 0.014; // about 70 Hz
const PITCH_OK = 0.3; // peak at or below this: no pitch, factor 1
const PITCH_VETO = 0.5; // peak at or above this: a pitched sound, factor 0
const LN10_20 = Math.LN10 / 20; // dB to magnitude: exp(db * LN10_20)
const ATTACK_S = 0.05;
const RELEASE_S = 0.25;

const BAND_ALL = [60, 6000]; // Hz, for the low share
const BAND_LOW = [60, 600]; // Hz
const BAND_FLAT = [100, 1200]; // Hz, for flatness

const FLOOR_MIN_DB = -66; // dBFS rms, quietest floor we trust
const FLOOR_MAX_DB = -25; // a loud room can never make blowing impossible
const FLOOR_FALL_DB_S = 12; // follows quiet sound quickly
const FLOOR_RISE_DB_S = 3; // rises slowly under steady sound
const MARGIN_START_DB = 8; // below this above the floor the score is 0
const MARGIN_FULL_DB = 36; // loudness factor reaches 1 here
const WARMUP_S = 0.4; // after start the floor snaps to the room and the score stays 0

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

export class Mic {
  constructor() {
    this._ctx = null;
    this._stream = null;
    this._source = null;
    this._analyser = null;
    this._sink = null;
    this._time = null;
    this._freq = null;
    this._pitch = null;
    this._pitchEnergy = null;
    this._starting = null;
    this._token = 0;
    this._on = false;
    this._reset();
  }

  _reset() {
    this._value = 0;
    this._floor = null;
    this._last = 0;
    this._age = 0;
  }

  get on() {
    return this._on;
  }

  /**
   * Asks for the microphone. Echo cancellation on (so it does not hear our own sounds), noise suppression and
   * automatic gain off (they would remove the blow). Safe to call twice. Resolves false if refused or missing.
   * @returns {Promise<boolean>}
   */
  start() {
    if (this._on) return Promise.resolve(true);
    if (this._starting) return this._starting;
    const token = ++this._token;
    this._starting = this._open(token)
      .catch(() => false)
      .then((ok) => {
        if (this._token === token) this._starting = null;
        return ok;
      });
    return this._starting;
  }

  async _open(token) {
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
    const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!md || !md.getUserMedia || !AC) return false;
    let stream = null;
    let ctx = null;
    try {
      stream = await md.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
      if (this._token !== token) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      ctx = new AC();
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      if (this._token !== token) {
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
        return false;
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      analyser.smoothingTimeConstant = 0;
      const sink = ctx.createGain();
      sink.gain.value = 0; // keeps the graph pulling on browsers that need it; silent
      source.connect(analyser);
      analyser.connect(sink);
      sink.connect(ctx.destination);
      this._ctx = ctx;
      this._stream = stream;
      this._source = source;
      this._analyser = analyser;
      this._sink = sink;
      this._time = new Float32Array(analyser.fftSize);
      this._freq = new Float32Array(analyser.frequencyBinCount);
      this._pitch = new Float32Array(Math.floor(PITCH_SAMPLES / PITCH_DOWN));
      this._pitchEnergy = new Float64Array(this._pitch.length + 1);
      this._reset();
      this._on = true;
      stream.getAudioTracks().forEach((t) => {
        t.onended = () => {
          if (this._stream === stream) this.stop();
        };
      });
      return true;
    } catch {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (ctx) ctx.close().catch(() => {});
      return false;
    }
  }

  stop() {
    this._token++; // cancels a start that is still waiting for permission
    this._starting = null;
    this._on = false;
    if (this._stream) this._stream.getTracks().forEach((t) => t.stop());
    for (const n of [this._source, this._analyser, this._sink]) {
      try {
        n && n.disconnect();
      } catch {
        /* already disconnected */
      }
    }
    if (this._ctx) this._ctx.close().catch(() => {});
    this._ctx = this._stream = this._source = this._analyser = this._sink = null;
    this._time = this._freq = this._pitch = this._pitchEnergy = null;
    this._reset();
  }

  /**
   * Call once a frame. Returns the smoothed blow strength, 0..1.
   * @returns {number}
   */
  update() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dt = this._last ? Math.min(Math.max((now - this._last) / 1000, 0), 0.25) : 0;
    this._last = now;
    if (!this._on || !this._analyser) {
      // fade out whatever is left after a stop
      this._value *= Math.exp(-dt / RELEASE_S);
      if (this._value < 1e-3) this._value = 0;
      return this._value;
    }

    const raw = this._measure(dt);
    const tau = raw > this._value ? ATTACK_S : RELEASE_S;
    this._value += (raw - this._value) * (1 - Math.exp(-dt / tau));
    if (this._value < 1e-3) this._value = 0;
    return this._value;
  }

  /** @returns {number} unsmoothed blow score 0..1 for this frame */
  _measure(dt) {
    const an = this._analyser;
    an.getFloatTimeDomainData(this._time);
    const tl = this._time.length;
    const nLevel = Math.min(LEVEL_SAMPLES, tl);
    let sum = 0;
    for (let i = tl - nLevel; i < tl; i++) sum += this._time[i] * this._time[i];
    const levelDb = 10 * Math.log10(sum / nLevel + 1e-12);

    // adaptive noise floor: follows quiet sound down quickly, creeps up under steady sound
    this._age += dt;
    if (this._floor === null || this._age < WARMUP_S) {
      this._floor = clamp(levelDb, FLOOR_MIN_DB, FLOOR_MAX_DB);
    } else if (levelDb < this._floor) {
      this._floor = Math.max(FLOOR_MIN_DB, Math.max(levelDb, this._floor - FLOOR_FALL_DB_S * dt));
    } else {
      this._floor = Math.min(FLOOR_MAX_DB, Math.min(levelDb, this._floor + FLOOR_RISE_DB_S * dt));
    }
    if (this._age < WARMUP_S) return 0;

    const loud = smooth01((levelDb - this._floor - MARGIN_START_DB) / (MARGIN_FULL_DB - MARGIN_START_DB));
    if (loud <= 0) return 0;

    // the cheap veto first: a pitched sound (voice, instrument) scores 0, so the spectrum is not needed
    const pitchFactor = this._pitchFactor();
    if (pitchFactor <= 0) return 0;

    // spectrum: dB per bin -> magnitude
    an.getFloatFrequencyData(this._freq);
    const binHz = this._ctx.sampleRate / an.fftSize;
    const bins = this._freq.length;
    const idx = (hz) => Math.min(bins - 1, Math.max(1, Math.round(hz / binHz)));
    const a0 = idx(BAND_ALL[0]), a1 = idx(BAND_ALL[1]);
    const l1 = idx(BAND_LOW[1]);
    const f0 = idx(BAND_FLAT[0]), f1 = idx(BAND_FLAT[1]);

    let pAll = 0, pLow = 0;
    for (let i = a0; i <= a1; i++) {
      const m = Math.exp(this._freq[i] * LN10_20);
      const p = Number.isFinite(m) ? m * m : 0;
      pAll += p;
      if (i <= l1) pLow += p;
    }
    if (pAll <= 0) return 0;
    const lowShare = pLow / pAll;

    let logSum = 0, linSum = 0, n = 0;
    for (let i = f0; i <= f1; i++) {
      let m = Math.exp(this._freq[i] * LN10_20);
      if (!Number.isFinite(m) || m < 1e-7) m = 1e-7;
      logSum += Math.log(m);
      linSum += m;
      n++;
    }
    const flatness = n > 0 ? Math.exp(logSum / n) / (linSum / n) : 0;

    const low = smooth01((lowShare - 0.4) / 0.3); // 0 at 40% of the energy below 600 Hz, 1 at 70%
    const flat = smooth01((flatness - 0.15) / 0.25); // 0 for peaky (speech, music), 1 for noise
    return clamp01(loud * Math.sqrt(low * flat) * pitchFactor);
  }

  /**
   * Periodicity veto: 1 for a sound with no pitch (a blow), 0 for a clearly pitched one (voice, instrument).
   * Newest samples -> average each 4 (downsample) -> first difference (high-pass, so a deep rumble does not
   * look smooth) -> normalized autocorrelation r(lag) for lags 2 to 14 ms. The pitch peak is the highest r
   * found after r has dropped below 0, which skips the slope near lag 0.
   * @returns {number} 0..1
   */
  _pitchFactor() {
    const x = this._time;
    const d = this._pitch;
    const e = this._pitchEnergy;
    if (!x || !d || !e || !this._ctx) return 1;
    const n = Math.min(d.length, Math.floor(x.length / PITCH_DOWN));
    const start = x.length - n * PITCH_DOWN;
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const k = start + i * PITCH_DOWN;
      const avg = (x[k] + x[k + 1] + x[k + 2] + x[k + 3]) * 0.25;
      d[i] = i === 0 ? 0 : avg - prev;
      prev = avg;
    }
    // energy prefix sums: the normalization of every lag is then O(1)
    e[0] = 0;
    for (let i = 0; i < n; i++) e[i + 1] = e[i] + d[i] * d[i];
    if (e[n] < 1e-12) return 1; // silence has no pitch

    const rate = this._ctx.sampleRate / PITCH_DOWN;
    const lagMin = Math.max(2, Math.round(PITCH_LAG_MIN_S * rate));
    const lagMax = Math.min(n - 32, Math.round(PITCH_LAG_MAX_S * rate));
    let seenNegative = false;
    let best = 0;
    for (let lag = 1; lag <= lagMax; lag++) {
      const m = n - lag;
      let dot = 0;
      for (let i = 0; i < m; i++) dot += d[i] * d[i + lag];
      // sum of d[0..m-1]^2 times sum of d[lag..n-1]^2
      const den = Math.sqrt(e[m] * (e[n] - e[lag]));
      const r = den > 1e-18 ? dot / den : 0;
      if (r < 0) seenNegative = true;
      else if (seenNegative && lag >= lagMin && r > best) best = r;
    }
    return 1 - smooth01((best - PITCH_OK) / (PITCH_VETO - PITCH_OK));
  }
}

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}
