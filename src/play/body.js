// HauntBlock · the whole person as a mask, with MediaPipe Image Segmenter · arsii
// Uses MediaPipe Tasks Vision (Apache 2.0, Google). Runs on the device (WebGL, or the CPU if it must).
// The camera image never leaves the phone: only the small model and the WebAssembly runtime are
// downloaded, once, when the live camera is on.
//
// The model is the selfie segmenter (selfie_segmenter.tflite, float16, about 0.25 MB). Its confidence
// mask says, for every pixel, how sure it is that the pixel is the person (0..1).
// We turn that into one small RGBA texture the lens can sample with the same uv it uses for the camera:
//   b and a = the person (255 * confidence)   r and g stay 0
// so the lens treats every person pixel as costume fabric.

import * as THREE from 'three';

const VERSION = '1.3.0'; // keep in step with @mediapipe/tasks-vision in package.json
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

const SIZE = 256;
const THIRD = 21845; // 65536 / 3 (rounded down), for a mean of three bytes in integers: (sum * THIRD + 32768) >> 16

// a known MediaPipe bug breaks the GPU delegate for segmentation on iOS, so iOS stays on the CPU
const isIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1));

let loading = null; // one load promise for every Body; reset when it fails

async function load() {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks(WASM);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: 'VIDEO',
    outputCategoryMask: false,
    outputConfidenceMasks: true,
  });
  if (isIOS()) return vision.ImageSegmenter.createFromOptions(files, opts('CPU'));
  try {
    return await vision.ImageSegmenter.createFromOptions(files, opts('GPU'));
  } catch {
    return vision.ImageSegmenter.createFromOptions(files, opts('CPU'));
  }
}

/** close without ever throwing */
const close = (x) => {
  try {
    x?.close?.();
  } catch {
    /* already closed */
  }
};

export class Body {
  constructor() {
    this.on = false;
    this.model = null;
    this.lastRun = 0;
    this.lastVideoTime = -1;
    this.lastTs = 0;
    this.coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.every = this.coarse ? 100 : 66; // ms between runs
    this.data = new Uint8Array(SIZE * SIZE * 4); // what the texture shows (blended, then blurred)
    this.state = new Uint8Array(SIZE * SIZE * 4); // the blended mask before the blur: the "old" for the next blend
    this.tmp = new Uint8Array(SIZE * SIZE * 4); // scratch for the blur
    this.texture = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.generateMipmaps = false;
    this.texture.flipY = false; // we flip the rows ourselves, to match the video texture
    this.texture.needsUpdate = true;
    this.srcW = 0; // size of the last confidence mask, and the nearest-neighbour maps for it
    this.srcH = 0;
    this.xMap = new Uint16Array(SIZE);
    this.yMap = new Uint16Array(SIZE);
  }

  /** loads the model once; resolves false if it cannot load. Never throws. */
  async start() {
    if (this.on && this.model) return true;
    try {
      loading ??= load();
      this.model = await loading;
    } catch {
      loading = null;
      this.model = null;
      return false;
    }
    this.on = true;
    return true;
  }

  stop() {
    this.on = false;
    this.lastVideoTime = -1;
    this.state.fill(0);
    this.data.fill(0);
    this.texture.needsUpdate = true;
  }

  get ready() {
    return this.on && !!this.model;
  }

  /**
   * THREE.DataTexture 256x256 RGBA8, linear filtering: b and a = the person (r and g are 0).
   * Sample it with the same uv the lens uses for the camera texture.
   */
  get mask() {
    return this.texture;
  }

  /**
   * Runs the segmenter on the newest video frame (about 15 times a second, about 10 on a phone).
   * @param {HTMLVideoElement} video
   * @param {number} now performance.now()
   */
  update(video, now) {
    if (!this.on || !this.model || !video || video.readyState < 2) return;
    if (now - this.lastRun < this.every || video.currentTime === this.lastVideoTime) return;
    this.lastRun = now;
    this.lastVideoTime = video.currentTime;
    // MediaPipe wants strictly rising timestamps
    const ts = Math.max(Math.round(now), this.lastTs + 1);
    this.lastTs = ts;
    let res = null;
    try {
      res = this.model.segmentForVideo(video, ts);
      const conf = res?.confidenceMasks?.[0];
      if (conf) this.blend(conf.getAsFloat32Array(), conf.width, conf.height);
    } catch {
      /* skip this frame */
    } finally {
      if (res?.confidenceMasks) for (const m of res.confidenceMasks) close(m);
      close(res);
    }
  }

  /** rebuilds the nearest-neighbour maps when the model's mask size changes */
  remap(w, h) {
    this.srcW = w;
    this.srcH = h;
    for (let i = 0; i < SIZE; i++) {
      this.xMap[i] = Math.min(w - 1, Math.floor(((i + 0.5) * w) / SIZE));
      // output row i is v = i / SIZE (bottom up); the mask's row 0 is the top of the frame
      this.yMap[i] = Math.min(h - 1, Math.floor(((SIZE - 1 - i + 0.5) * h) / SIZE));
    }
  }

  /**
   * Person confidence mask (floats 0..1, row 0 = top of the frame) -> RGBA mask (row 0 = v 0, the bottom),
   * with b = a = 255 * confidence and r = g = 0, blended 75% new and
   * 25% old with the previous mask (quick to follow a moving person, still calm at the edges), then one
   * 3x3 box blur over the 256x256 bytes so the costume edge is soft. The blur reads the blended state and
   * writes the texture bytes, so it never feeds back into the next blend.
   * @param {Float32Array} src
   */
  blend(src, w, h) {
    if (!src || !w || !h || src.length < w * h) return;
    if (w !== this.srcW || h !== this.srcH) this.remap(w, h);
    const d = this.state;
    const { xMap, yMap } = this;
    let o = 0;
    for (let y = 0; y < SIZE; y++) {
      const row = yMap[y] * w;
      for (let x = 0; x < SIZE; x++) {
        let p = src[row + xMap[x]];
        if (!(p > 0)) p = 0; // also catches NaN
        else if (p > 1) p = 1;
        const t = Math.round(255 * p);
        // r and g stay 0; b and a: (3 * new + old) / 4, rounded: always reaches the target exactly
        d[o] = 0;
        d[o + 1] = 0;
        d[o + 2] = (3 * t + d[o + 2] + 2) >> 2;
        d[o + 3] = (3 * t + d[o + 3] + 2) >> 2;
        o += 4;
      }
    }
    this.blur();
    this.texture.needsUpdate = true;
  }

  /** 3x3 box blur (two passes of 3 taps, edges clamped): this.state -> this.tmp -> this.data */
  blur() {
    const { state, tmp, data } = this;
    const row = SIZE * 4;
    // horizontal: tmp = mean of the pixel and its left and right neighbours
    for (let y = 0; y < SIZE; y++) {
      const base = y * row;
      for (let x = 0; x < SIZE; x++) {
        const c = base + x * 4;
        const l = x > 0 ? c - 4 : c;
        const r = x < SIZE - 1 ? c + 4 : c;
        for (let k = 0; k < 4; k++) {
          tmp[c + k] = ((state[l + k] + state[c + k] + state[r + k]) * THIRD + 32768) >> 16;
        }
      }
    }
    // vertical: data = mean of the pixel and the ones above and below
    for (let y = 0; y < SIZE; y++) {
      const base = y * row;
      const up = y > 0 ? base - row : base;
      const down = y < SIZE - 1 ? base + row : base;
      for (let i = 0; i < row; i++) {
        data[base + i] = ((tmp[up + i] + tmp[base + i] + tmp[down + i]) * THIRD + 32768) >> 16;
      }
    }
  }
}
