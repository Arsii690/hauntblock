/**
 * Live filter mode.
 * Renders the camera feed as stitched blocks with the Hauntblock palette.
 */

import {
  WebGLRenderer,
  OrthographicCamera,
  Scene,
  PlaneGeometry,
  ShaderMaterial,
  VideoTexture,
  DataTexture,
  RedFormat,
  UnsignedByteType,
  LinearFilter,
  Mesh,
} from 'three';
import { coverFit, clamp } from '../filter/filter-math';
import { filterVertexShader, filterFragmentShader, createPaletteArray } from '../filter/filter-shader';
import { DepthState, initialState, shouldRequest, markPending, markComplete, markStopped } from '../filter/depth-scheduler';

export interface FilterHooks {
  notice(text: string): void;
  onHome(): void;
  onFlip?(): Promise<MediaStream | null>;
  onCapture?(): void;
}

interface FilterState {
  video: HTMLVideoElement;
  texture: VideoTexture;
  scene: Scene;
  camera: OrthographicCamera;
  mesh: Mesh;
  material: ShaderMaterial;
  depthTexture: DataTexture | null;
  facingMode: 'environment' | 'user';
  cellSize: number;
  spook: number;
  reducedMotion: boolean;
  depthWorker: Worker | null;
  depthState: DepthState;
  lastCapture: Blob | null;
  resizeHandler: () => void;
  stopDepthWorker: (() => void) | null;
}

let filterState: FilterState | null = null;

/**
 * Starts the live filter with the given camera stream.
 * @param renderer - The WebGL renderer to use
 * @param overlay - The overlay element (for touch events)
 * @param hooks - Callbacks for notices and home
 * @param stream - The camera media stream
 * @returns Function to stop the filter
 */
export function startFilter(
  renderer: WebGLRenderer,
  overlay: HTMLElement,
  hooks: FilterHooks,
  stream: MediaStream
): () => void {
  // Detect reduced motion preference
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Create video element
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.autoplay = true;
  video.srcObject = stream;

  // Determine facing mode from stream
  const videoTrack = stream.getVideoTracks()[0];
  const settings = videoTrack?.getSettings();
  const facingMode = (settings?.facingMode === 'user') ? 'user' : 'environment';

  // Create video texture
  const texture = new VideoTexture(video);
  // Use SRGB color space for proper display
  // @ts-ignore - older three.js versions use different color space API
  texture.colorSpace = texture.colorSpace || 'srgb';

  // Create scene
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Create shader material
  const paletteArray = createPaletteArray();
  const material = new ShaderMaterial({
    vertexShader: filterVertexShader,
    fragmentShader: filterFragmentShader,
    uniforms: {
      uVideo: { value: texture },
      uResolution: { value: [renderer.domElement.width, renderer.domElement.height] },
      uCover: { value: [1, 1] },
      uMirror: { value: facingMode === 'user' ? 1 : 0 },
      uCell: { value: 24 },
      uStrength: { value: 0.5 },
      uTime: { value: 0 },
      uDepth: { value: null },
      uHasDepth: { value: 0 },
      uPalette: { value: paletteArray },
      uReducedMotion: { value: reducedMotion ? 1 : 0 },
    },
  });

  // Create mesh
  const geometry = new PlaneGeometry(2, 2);
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);

  // Create depth worker if WebGPU is available
  let depthWorker: Worker | null = null;
  let depthState = initialState();
  let depthTexture: DataTexture | null = null;
  let stopDepthWorkerFn: (() => void) | null = null;

  if (navigator.gpu) {
    try {
      depthWorker = new Worker(new URL('../filter/depth-worker.ts', import.meta.url), { type: 'module' });
      
      depthWorker.onmessage = (e) => {
        const msg = e.data;
        switch (msg.kind) {
          case 'loading':
            hooks.notice('Depth model downloading (about 50 MB)');
            break;
          case 'ready':
            hooks.notice('Depth ready');
            setTimeout(() => hooks.notice(''), 3000);
            break;
          case 'data':
            // Handle transferred buffer
            const dataArray = msg.data instanceof Uint8Array ? msg.data : new Uint8Array(msg.data);
            depthTexture = new DataTexture(
              dataArray,
              msg.width,
              msg.height,
              RedFormat,
              UnsignedByteType
            );
            depthTexture.minFilter = LinearFilter;
            depthTexture.magFilter = LinearFilter;
            depthTexture.needsUpdate = true;
            material.uniforms.uDepth.value = depthTexture;
            material.uniforms.uHasDepth.value = 1;
            // Mark request complete when we get data
            depthState = markComplete(depthState, performance.now());
            break;
          case 'error':
            hooks.notice('Depth unavailable');
            if (depthWorker) {
              depthWorker.terminate();
              depthWorker = null;
            }
            depthState = markStopped(depthState);
            break;
        }
      };

      // Initialize the depth worker by sending 'init' to load the model
      depthWorker.postMessage('init');

      stopDepthWorkerFn = () => {
        depthWorker?.terminate();
      };
    } catch {
      // WebGPU not available, skip depth
    }
  }

  // Set up resize handler
  const resizeHandler = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    material.uniforms.uResolution.value = [renderer.domElement.width, renderer.domElement.height];
  };
  window.addEventListener('resize', resizeHandler);
  resizeHandler();

  // Set up pinch to zoom
  let initialPinchDistance: number | null = null;
  let initialCellSize = 24;

  const handleTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      initialPinchDistance = Math.sqrt(dx * dx + dy * dy);
      initialCellSize = material.uniforms.uCell.value;
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 2 && initialPinchDistance !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDistance = Math.sqrt(dx * dx + dy * dy);
      const scale = currentDistance / initialPinchDistance;
      const newSize = clamp(initialCellSize * scale, 8, 40);
      material.uniforms.uCell.value = newSize;
    }
  };

  const handleTouchEnd = () => {
    initialPinchDistance = null;
  };

  renderer.domElement.addEventListener('touchstart', handleTouchStart, { passive: true });
  renderer.domElement.addEventListener('touchmove', handleTouchMove, { passive: true });
  renderer.domElement.addEventListener('touchend', handleTouchEnd, { passive: true });

  // Store state
  filterState = {
    video,
    texture,
    scene,
    camera,
    mesh,
    material,
    depthTexture,
    facingMode,
    cellSize: 24,
    spook: 0.5,
    reducedMotion,
    depthWorker,
    depthState,
    lastCapture: null,
    resizeHandler,
    stopDepthWorker: stopDepthWorkerFn,
  };

  // Render loop
  renderer.setAnimationLoop((time) => {
    if (!filterState) return;

    // Update uniforms
    const cover = coverFit(
      video.videoWidth || 1280,
      video.videoHeight || 720,
      renderer.domElement.width,
      renderer.domElement.height
    );
    material.uniforms.uCover.value = [cover.scale, 1];
    material.uniforms.uTime.value = time / 1000;

    // Handle depth requests
    if (depthWorker && shouldRequest(depthState, time)) {
      depthState = markPending(depthState, time);
      // Create downscaled frame for depth estimation
      createImageBitmap(video, { resizeWidth: 256 }).then((bitmap) => {
        depthWorker?.postMessage(bitmap, [bitmap]);
      }).catch(() => {
        // Failed to create image bitmap, skip this frame
      });
    }

    renderer.render(scene, camera);
  });

  // Return stop function
  return () => {
    // Stop camera tracks
    stream.getTracks().forEach((track) => track.stop());

    // Stop animation loop
    renderer.setAnimationLoop(null);

    // Remove event listeners
    window.removeEventListener('resize', resizeHandler);
    renderer.domElement.removeEventListener('touchstart', handleTouchStart);
    renderer.domElement.removeEventListener('touchmove', handleTouchMove);
    renderer.domElement.removeEventListener('touchend', handleTouchEnd);

    // Dispose resources
    geometry.dispose();
    material.dispose();
    texture.dispose();
    depthTexture?.dispose();

    // Terminate depth worker
    stopDepthWorkerFn?.();

    filterState = null;
  };
}

/**
 * Gets the last captured image.
 * @returns The last captured Blob, or null if none
 */
export function getLastCapture(): Blob | null {
  return filterState?.lastCapture || null;
}

/**
 * Sets the block size (cell size in screen pixels).
 * @param value - Block size from 8 to 40
 */
export function setBlockSize(value: number): void {
  if (filterState) {
    filterState.material.uniforms.uCell.value = clamp(value, 8, 40);
  }
}

/**
 * Sets the spook (palette grade strength).
 * @param value - Spook from 0 to 1
 */
export function setSpook(value: number): void {
  if (filterState) {
    filterState.material.uniforms.uStrength.value = clamp(value, 0, 1);
  }
}

/**
 * Captures the current filter view and triggers download.
 * Also stores the capture in filterState.lastCapture.
 * @param renderer - The WebGL renderer to capture from
 */
export function captureImage(renderer: WebGLRenderer): void {
  if (!filterState) return;

  // Render current frame
  renderer.render(filterState.scene, filterState.camera);

  // Capture to blob
  renderer.domElement.toBlob((blob) => {
    if (!blob) return;
    
    // Store last capture
    filterState!.lastCapture = blob;

    // Create download
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.download = 'hauntblock-filter.png';
    a.href = url;
    a.click();
    
    // Revoke after timeout (Safari needs this)
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

/**
 * Flip between front and back camera.
 * @returns A new MediaStream with the flipped camera, or null if failed
 */
export async function flipCamera(): Promise<MediaStream | null> {
  if (!filterState) return null;

  // Determine new facing mode
  const newFacingMode = filterState.facingMode === 'environment' ? 'user' : 'environment';

  // Stop current tracks
  const currentStream = filterState.video.srcObject as MediaStream;
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: newFacingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });

    // Update video element
    filterState.video.srcObject = stream;
    await filterState.video.play();

    // Update video texture
    filterState.texture.image = filterState.video;
    filterState.texture.needsUpdate = true;

    // Update facing mode
    const videoTrack = stream.getVideoTracks()[0];
    const settings = videoTrack?.getSettings();
    filterState.facingMode = (settings?.facingMode === 'user') ? 'user' : 'environment';

    // Update mirror uniform
    filterState.material.uniforms.uMirror.value = filterState.facingMode === 'user' ? 1 : 0;

    return stream;
  } catch {
    return null;
  }
}