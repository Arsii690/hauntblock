// HauntBlock · your real hand in the haunted layer, with MediaPipe Hand Landmarker · arsii
// Runs on the device (WebGL, or the CPU if it must). The camera image never leaves the phone:
// only the small model and the WebAssembly runtime are downloaded, once.
//
// What a hand can do:
//   point (index finger up)  -> a candle at your fingertip; the Lanternmoth comes to it
//   open palm                -> pushes Gloomlings away
//   pinch (thumb + index)    -> picks up the nearest Gloomling; let go while moving to throw it home

const VERSION = '1.3.0'; // keep in step with @mediapipe/tasks-vision in package.json
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const TIPS = [4, 8, 12, 16, 20];

async function load() {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks(WASM);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await vision.HandLandmarker.createFromOptions(files, opts('GPU'));
  } catch {
    return vision.HandLandmarker.createFromOptions(files, opts('CPU'));
  }
}

export class Hands {
  constructor() {
    this.on = false;
    this.model = null;
    this.loading = null;
    this.lastRun = 0;
    this.lastVideoTime = -1;
    this.pts = null; // smoothed landmarks in client px
    this.pinching = false;
    this.cand = null; // the gesture we are about to switch to
    this.candN = 0;
    this.miss = 0;
    this.state = { kind: null, x: 0, y: 0, tips: [] };
  }

  async start() {
    this.loading ??= load();
    try {
      this.model = await this.loading;
    } catch (e) {
      this.loading = null;
      throw e;
    }
    this.on = true;
  }

  stop() {
    this.on = false;
    this.pts = null;
    this.state = { kind: null, x: 0, y: 0, tips: [] };
  }

  /**
   * Runs the tracker on the newest video frame (about 25 times a second) and returns the gesture.
   * @param {HTMLVideoElement} video
   * @param {number} now performance.now()
   * @param {(u:number, v:number) => {x:number, y:number}} toClient image uv (v up) -> client px
   * @param {boolean} mirror true when the lens shows the camera mirrored (selfie)
   */
  update(video, now, toClient, mirror) {
    if (!this.on || !this.model || !video || video.readyState < 2) return this.state;
    if (now - this.lastRun < 38 || video.currentTime === this.lastVideoTime) return this.state;
    this.lastRun = now;
    this.lastVideoTime = video.currentTime;
    let res;
    try {
      res = this.model.detectForVideo(video, now);
    } catch {
      return this.state;
    }
    const hand = res?.landmarks?.[0];
    if (!hand) {
      if (++this.miss > 3) {
        this.pts = null;
        this.pinching = false;
        this.state = { kind: null, x: 0, y: 0, tips: [] };
      }
      return this.state;
    }
    this.miss = 0;
    const raw = hand.map((p) => toClient(mirror ? 1 - p.x : p.x, 1 - p.y));
    if (!this.pts) this.pts = raw;
    else this.pts = this.pts.map((p, i) => ({ x: p.x + (raw[i].x - p.x) * 0.65, y: p.y + (raw[i].y - p.y) * 0.65 }));
    const P = this.pts;
    const d = (a, b) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y);
    const size = d(0, 9) || 1;
    const up = (tip, pip) => d(0, tip) > d(0, pip) * 1.12;
    const index = up(8, 6), middle = up(12, 10), ring = up(16, 14), pinky = up(20, 18);
    const pinchD = d(4, 8) / size;
    this.pinching = this.pinching ? pinchD < 0.45 : pinchD < 0.3;
    let kind = null;
    if (this.pinching) kind = 'pinch';
    else if (index && middle && ring && pinky) kind = 'palm';
    else if (index && !middle && !ring) kind = 'point';
    // a new gesture has to show up twice in a row, so a flicker of the tracker doesn't drop a held Gloomling
    if (kind !== this.state.kind) {
      if (kind === this.cand) this.candN += 1;
      else {
        this.cand = kind;
        this.candN = 1;
      }
      if (this.candN < 2) kind = this.state.kind;
    }
    const at = kind === 'pinch' ? { x: (P[4].x + P[8].x) / 2, y: (P[4].y + P[8].y) / 2 }
      : kind === 'palm' ? { x: (P[0].x + P[9].x) / 2, y: (P[0].y + P[9].y) / 2 }
      : { x: P[8].x, y: P[8].y };
    this.state = { kind, x: at.x, y: at.y, tips: TIPS.map((i) => P[i]) };
    return this.state;
  }
}
