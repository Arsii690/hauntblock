import {
  FilesetResolver,
  ObjectDetector,
  Detection,
} from '@mediapipe/tasks-vision';

export interface VisionState {
  detector: ObjectDetector | null;
  lastDetectorTime: number;
  detections: Detection[];
}

const DETECTOR_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite';

const DETECTOR_MODEL_SIZE = 4602795;

const KEPT_CATEGORIES = new Set([
  'potted plant',
  'bottle',
  'cup',
  'wine glass',
  'book',
  'clock',
  'teddy bear',
]);

async function fetchWithProgress(
  url: string,
  onProgress: (bytes: number, total: number) => void
): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.statusText}`);
  }

  const contentLength = response.headers.get('Content-Length');
  const total = contentLength
    ? parseInt(contentLength, 10)
    : DETECTOR_MODEL_SIZE;

  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    chunks.push(value);
    received += value.length;
    onProgress(received, total);
  }

  const allChunks = new Uint8Array(received);
  let position = 0;
  for (const chunk of chunks) {
    allChunks.set(chunk, position);
    position += chunk.length;
  }

  return allChunks.buffer;
}

export interface VisionResult {
  state: VisionState;
  detectorDelegate: 'gpu' | 'cpu' | null;
}

async function createWithTimeout<T>(
  createFn: () => Promise<T>,
  timeoutMs: number
): Promise<T> {
  return Promise.race([
    createFn(),
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), timeoutMs)
    ),
  ]);
}

export async function loadVision(
  onProgress: (p: number) => void
): Promise<VisionResult> {
  try {
    const fileset = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm'
    );
    onProgress(0.25);

    let detectorBytes: ArrayBuffer;
    let totalBytes = 0;
    const totalSize = DETECTOR_MODEL_SIZE;

    detectorBytes = await fetchWithProgress(DETECTOR_MODEL_URL, (bytes, total) => {
      totalBytes = bytes;
      onProgress(0.25 + 0.75 * (totalBytes / totalSize));
    });

    let detector: ObjectDetector | null = null;
    let detectorDelegate: 'gpu' | 'cpu' | null = null;
    
    try {
      detector = await createWithTimeout(
        () =>
          ObjectDetector.createFromOptions(fileset, {
            baseOptions: {
              modelAssetBuffer: new Uint8Array(detectorBytes),
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            scoreThreshold: 0.45,
            maxResults: 5,
          }),
        4000
      );
      detectorDelegate = 'gpu';
    } catch (error) {
      console.warn('GPU delegate failed for detector, retrying with CPU:', error);
      detector = await ObjectDetector.createFromOptions(fileset, {
        baseOptions: {
          modelAssetBuffer: new Uint8Array(detectorBytes),
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        scoreThreshold: 0.45,
        maxResults: 5,
      });
      detectorDelegate = 'cpu';
    }

    return {
      state: {
        detector,
        lastDetectorTime: -Infinity,
        detections: [],
      },
      detectorDelegate,
    };
  } catch (error) {
    console.error('Vision loading error:', error);
    throw error;
  }
}

export function updateVision(
  state: VisionState,
  video: HTMLVideoElement,
  nowMs: number
): VisionState {
  if (video.readyState < 2) {
    return state;
  }

  if (!state.detector) {
    return state;
  }

  const timeSinceLastDetector = nowMs - state.lastDetectorTime;
  const canRunDetector = timeSinceLastDetector >= 330;

  try {
    if (canRunDetector) {
      return runDetector(state, video, nowMs);
    }
  } catch (error) {
    console.error('Vision update error:', error);
    return {
      ...state,
      detector: null,
    };
  }

  return state;
}

function runDetector(
  state: VisionState,
  video: HTMLVideoElement,
  nowMs: number
): VisionState {
  if (!state.detector) return state;

  const result = state.detector.detectForVideo(video, nowMs);

  const keptDetections: Detection[] = [];
  for (const detection of result.detections) {
    if (
      detection.categories &&
      detection.categories.length > 0 &&
      KEPT_CATEGORIES.has(detection.categories[0].categoryName)
    ) {
      keptDetections.push(detection);
    }
  }

  return {
    ...state,
    lastDetectorTime: nowMs,
    detections: keptDetections,
  };
}
