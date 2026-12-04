// HauntBlock · up to two faces on the device, with MediaPipe Face Landmarker · arsii
// Runs on the device (WebGL, or the CPU if it must). The camera image never leaves the phone:
// only the small model and the WebAssembly runtime are downloaded, once, when the live camera is on.
//
// What it reports (client px, y down), for src/play/possession.js:
//   eyes   the two iris centres and the iris radius
//   mouth  the middle of the inner lips and the mouth width
//   open   how far the jaw is open, 0..1 (the `jawOpen` blendshape)
//   center the middle of the face, size the face width
//   points all 468 mesh landmarks as Float32Array(468 * 2) [x0, y0, x1, y1, ...] in client px, with the same
//           mapping, mirror and smoothing as the rest (the clown face paint in src/fx/clownface.js rides on them)

const VERSION = '1.3.0'; // keep in step with @mediapipe/tasks-vision in package.json
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// landmark indices
const IRIS_A = [468, 469, 470, 471, 472]; // centre first, then four points on the rim
const IRIS_B = [473, 474, 475, 476, 477];
const EYE_CORNERS_A = [33, 133];
const EYE_CORNERS_B = [362, 263];
const LIP_UP = 13, LIP_DOWN = 14, MOUTH_L = 61, MOUTH_R = 291;
const FACE_L = 234, FACE_R = 454, FOREHEAD = 10, CHIN = 152;

const MESH_N = 468; // mesh landmarks (the 10 iris points after them are not part of the mesh)
const EMPTY = () => ({ faces: [] });

let loading = null; // one load promise for every Face; reset when it fails

async function load() {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks(WASM);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: 'VIDEO',
    numFaces: 2,
    outputFaceBlendshapes: true,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await vision.FaceLandmarker.createFromOptions(files, opts('GPU'));
  } catch {
    return vision.FaceLandmarker.createFromOptions(files, opts('CPU'));
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export class Face {
  constructor() {
    this.on = false;
    this.model = null;
    this.lastRun = 0;
    // about 30 runs a second on a desktop, about 15 with a coarse pointer (phones)
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.gap = coarse ? 66 : 33;
    this.lastVideoTime = -1;
    this.miss = 0;
    this.prev = []; // smoothed faces from the last run, used to keep each face in its own slot
    this.state = EMPTY();
  }

  /** loads the model once; resolves false if it cannot load */
  async start() {
    if (this.on && this.model) return true;
    loading ??= load();
    try {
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
    this.prev = [];
    this.miss = 0;
    this.lastVideoTime = -1;
    this.state = EMPTY();
  }

  /**
   * Runs the tracker on the newest video frame (about 30 times a second, 15 on phones) and returns the faces.
   * @param {HTMLVideoElement} video
   * @param {number} now performance.now()
   * @param {(u:number, v:number) => {x:number, y:number}} toClient image uv (v up) -> client px
   * @param {boolean} mirror true when the lens shows the camera mirrored (selfie)
   * @returns {{ faces: Array<{ eyes: [{x:number,y:number,r:number},{x:number,y:number,r:number}], mouth: {x:number,y:number,w:number}, open: number, center: {x:number,y:number}, size: number, points: Float32Array }> }}
   */
  update(video, now, toClient, mirror) {
    if (!this.on || !this.model || !video || video.readyState < 2) return this.state;
    if (now - this.lastRun < this.gap || video.currentTime === this.lastVideoTime) return this.state;
    this.lastRun = now;
    this.lastVideoTime = video.currentTime;
    let res;
    try {
      res = this.model.detectForVideo(video, now);
    } catch {
      return this.state;
    }
    const found = res?.faceLandmarks;
    if (!found || !found.length) {
      if (++this.miss > 3) {
        this.prev = [];
        this.state = EMPTY();
      }
      return this.state;
    }
    this.miss = 0;
    const raw = found.map((lm, i) => this.read(lm, res.faceBlendshapes?.[i], toClient, mirror)).filter(Boolean);
    this.state = { faces: this.smooth(raw) };
    this.prev = this.state.faces;
    return this.state;
  }

  /** one face from its landmarks, in client px */
  read(lm, shapes, toClient, mirror) {
    if (!lm || lm.length < MESH_N) return null;
    const P = (i) => toClient(mirror ? 1 - lm[i].x : lm[i].x, 1 - lm[i].y);
    const size = dist(P(FACE_L), P(FACE_R)) || 1;
    const eye = (iris, corners) => {
      if (lm.length > iris[4]) {
        const c = P(iris[0]);
        let r = 0;
        for (let k = 1; k < 5; k++) r += dist(c, P(iris[k]));
        return { x: c.x, y: c.y, r: Math.max(1, r / 4) };
      }
      const a = P(corners[0]), b = P(corners[1]);
      return { ...mid(a, b), r: Math.max(1, dist(a, b) * 0.2) };
    };
    const up = P(LIP_UP), down = P(LIP_DOWN);
    const jaw = shapes?.categories?.find((c) => c.categoryName === 'jawOpen')?.score ?? 0;
    const f = mid(P(FOREHEAD), P(CHIN)), s = mid(P(FACE_L), P(FACE_R));
    const points = new Float32Array(MESH_N * 2);
    for (let i = 0; i < MESH_N; i++) {
      const p = P(i);
      points[2 * i] = p.x;
      points[2 * i + 1] = p.y;
    }
    return {
      eyes: [eye(IRIS_A, EYE_CORNERS_A), eye(IRIS_B, EYE_CORNERS_B)],
      mouth: { ...mid(up, down), w: dist(P(MOUTH_L), P(MOUTH_R)) },
      open: Math.max(0, Math.min(1, jaw)),
      center: mid(f, s),
      size,
      points,
    };
  }

  /** blends each new face toward the nearest face of the last run, so the points don't jitter */
  smooth(raw) {
    const k = 0.75; // weight of the new reading: high, so the face paint sticks to the face
    const lerp = (a, b) => a + (b - a) * k;
    const taken = new Set();
    const out = raw.map((n) => {
      let best = -1, bd = n.size * 1.5;
      this.prev.forEach((p, i) => {
        const d = dist(p.center, n.center);
        if (!taken.has(i) && d < bd) { bd = d; best = i; }
      });
      if (best < 0) return n;
      taken.add(best);
      const p = this.prev[best];
      const points = new Float32Array(n.points.length);
      for (let i = 0; i < points.length; i++) {
        const o = p.points ? p.points[i] : n.points[i];
        points[i] = o + (n.points[i] - o) * k;
      }
      return {
        eyes: n.eyes.map((e, j) => ({ x: lerp(p.eyes[j].x, e.x), y: lerp(p.eyes[j].y, e.y), r: lerp(p.eyes[j].r, e.r) })),
        mouth: { x: lerp(p.mouth.x, n.mouth.x), y: lerp(p.mouth.y, n.mouth.y), w: lerp(p.mouth.w, n.mouth.w) },
        open: lerp(p.open, n.open),
        center: { x: lerp(p.center.x, n.center.x), y: lerp(p.center.y, n.center.y) },
        size: lerp(p.size, n.size),
        points,
      };
    });
    return out;
  }
}
