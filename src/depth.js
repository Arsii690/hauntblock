// HauntBlock · depth from one photo, inside the browser · arsii
// Depth Anything V2 (small, ONNX) through transformers.js, loaded from a CDN only when needed.
// If it can't load or is too slow, a rough guess from the picture keeps freeze working.

const TJS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const MODEL = 'onnx-community/depth-anything-v2-small';

let pipePromise = null;
let lib = null;
let progressCb = null;

async function pickBackend() {
  try {
    if (navigator.gpu) {
      const a = await navigator.gpu.requestAdapter();
      if (a && a.features.has('shader-f16')) return { device: 'webgpu', dtype: 'fp16' };
    }
  } catch {
    // no WebGPU here, fall through
  }
  return { device: 'wasm', dtype: 'q8' };
}

/** Starts downloading the model in the background. Safe to call many times. */
export function preloadDepth(onProgress) {
  if (onProgress) progressCb = onProgress;
  if (!pipePromise) {
    pipePromise = (async () => {
      lib = await import(/* @vite-ignore */ TJS_URL);
      lib.env.allowLocalModels = false;
      const backend = await pickBackend();
      const files = new Map();
      const opts = {
        ...backend,
        progress_callback: (p) => {
          if (p.status === 'progress' && p.total) {
            files.set(p.file, [p.loaded, p.total]);
            let l = 0, t = 0;
            for (const [a, b] of files.values()) { l += a; t += b; }
            progressCb?.(t ? l / t : 0);
          }
        },
      };
      try {
        return await lib.pipeline('depth-estimation', MODEL, opts);
      } catch (e) {
        if (backend.device === 'wasm') throw e;
        return await lib.pipeline('depth-estimation', MODEL, { ...opts, device: 'wasm', dtype: 'q8' });
      }
    })();
    pipePromise.catch(() => { pipePromise = null; });
  }
  return pipePromise;
}

/**
 * @param {HTMLCanvasElement} canvas the frozen frame
 * @returns {Promise<{data: Uint8Array, width: number, height: number, rough: boolean}>} depth, 255 = nearest
 */
export async function estimateDepth(canvas, { timeoutMs = 25000, onProgress } = {}) {
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs));
  const real = (async () => {
    const pipe = await preloadDepth(onProgress);
    const image = lib.RawImage.fromCanvas(canvas);
    const out = await pipe(image);
    return toDepth(out, canvas.width, canvas.height);
  })().catch((e) => {
    console.warn('[hauntblock] depth model failed, using the rough guess', e);
    return null;
  });
  const result = await Promise.race([real, timeout]);
  return result ?? roughDepth(canvas);
}

function toDepth(out, w, h) {
  const d = Array.isArray(out) ? out[0] : out;
  if (d?.depth?.data) {
    const img = d.depth;
    const ch = img.channels || 1;
    const data = new Uint8Array(img.width * img.height);
    for (let i = 0; i < data.length; i++) data[i] = img.data[i * ch];
    return { data, width: img.width, height: img.height, rough: false };
  }
  const t = d?.predicted_depth;
  if (!t) throw new Error('no depth in output');
  const dims = t.dims;
  const th = dims[dims.length - 2], tw = dims[dims.length - 1];
  let lo = Infinity, hi = -Infinity;
  for (const v of t.data) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const data = new Uint8Array(tw * th);
  for (let i = 0; i < data.length; i++) data[i] = Math.round(((t.data[i] - lo) / (hi - lo || 1)) * 255);
  return { data, width: tw, height: th, rough: false };
}

/** A rough depth guess: the floor is near, the middle is far, bright lamps pop forward a little. */
export function roughDepth(canvas) {
  const w = 96, h = Math.max(1, Math.round((96 * canvas.height) / canvas.width));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.filter = 'blur(2px)';
  ctx.drawImage(canvas, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const l = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
      const fy = y / (h - 1), fx = Math.abs(x / (w - 1) - 0.5) * 2;
      const v = 0.55 * Math.pow(fy, 1.6) + 0.28 * Math.pow(fx, 1.5) + 0.17 * l;
      data[i] = Math.max(0, Math.min(255, Math.round(v * 255)));
    }
  return { data, width: w, height: h, rough: true };
}
