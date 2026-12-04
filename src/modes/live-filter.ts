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
import { videoUvTransform, clamp } from '../filter/filter-math';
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
  blockSizeCss: number;
  spook: number;
  reducedMotion: boolean;
  depthWorker: Worker | null;
  depthState: DepthState;
  lastCapture: Blob | null;
  resizeHandler: () => void;
  stopDepthWorker: (() => void) | null;
  introStartTime: number;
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
      uUv: { value: [1, 1, 0, 0] },
      uMirror: { value: facingMode === 'user' ? 1 : 0 },
      uCell: { value: 22 * renderer.getPixelRatio() },
      uStrength: { value: 0.5 },
      uTime: { value: 0 },
      uDepth: { value: null },
      uHasDepth: { value: 0 },
      uPalette: { value: paletteArray },
      uReducedMotion: { value: reducedMotion ? 1 : 0 },
      uIntro: { value: reducedMotion ? 1 : 0 },
      uStitchStrength: { value: 1.0 },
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
  const updateCellUniform = () => {
    if (!filterState) return;
    material.uniforms.uCell.value = filterState.blockSizeCss * renderer.getPixelRatio();
  };
  
  const resizeHandler = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    material.uniforms.uResolution.value = [renderer.domElement.width, renderer.domElement.height];
    updateCellUniform();
  };
  window.addEventListener('resize', resizeHandler);

  // Set up pinch to zoom
  let initialPinchDistance: number | null = null;
  let initialBlockSizeCss = 22;

  const handleTouchStart = (e: TouchEvent) => {
    if (!filterState) return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      initialPinchDistance = Math.sqrt(dx * dx + dy * dy);
      initialBlockSizeCss = filterState.blockSizeCss;
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (!filterState) return;
    if (e.touches.length === 2 && initialPinchDistance !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDistance = Math.sqrt(dx * dx + dy * dy);
      const scale = currentDistance / initialPinchDistance;
      const newBlockSizeCss = clamp(initialBlockSizeCss * scale, 8, 40);
      filterState.blockSizeCss = newBlockSizeCss;
      filterState.material.uniforms.uCell.value = newBlockSizeCss * renderer.getPixelRatio();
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
    blockSizeCss: 22,
    spook: 0.5,
    reducedMotion,
    depthWorker,
    depthState,
    lastCapture: null,
    resizeHandler,
    stopDepthWorker: stopDepthWorkerFn,
    introStartTime: performance.now(),
  };

  // Now call resizeHandler after filterState is assigned
  resizeHandler();

  // Render loop
  renderer.setAnimationLoop((time) => {
    if (!filterState) return;

    // Update uniforms
    const uvt = videoUvTransform(
      video.videoWidth || 1280,
      video.videoHeight || 720,
      renderer.domElement.width,
      renderer.domElement.height
    );
    material.uniforms.uUv.value = [uvt.sx, uvt.sy, uvt.ox, uvt.oy];
    material.uniforms.uTime.value = time / 1000;
    
    // Update intro animation (0 to 1 over 1.6 seconds)
    const introElapsed = (time - filterState.introStartTime) / 1000;
    material.uniforms.uIntro.value = reducedMotion ? 1 : Math.min(introElapsed / 1.6, 1);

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
    if (depthWorker) {
      depthWorker.terminate();
      depthWorker = null;
    }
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
    const blockSizeCss = clamp(value, 8, 40);
    filterState.blockSizeCss = blockSizeCss;
    // Get current pixel ratio from the renderer's DOM element
    const canvas = filterState.material.uniforms.uResolution.value as [number, number];
    const viewWidth = window.innerWidth;
    const pixelRatio = canvas[0] / viewWidth;
    filterState.material.uniforms.uCell.value = blockSizeCss * pixelRatio;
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
 * Sets the stitch strength.
 * @param value - Stitch strength from 0 to 1.5
 */
export function setStitchStrength(value: number): void {
  if (filterState) {
    filterState.material.uniforms.uStitchStrength.value = clamp(value, 0, 1.5);
  }
}

/**
 * Captures the current filter view and triggers download.
 * Also stores the capture in filterState.lastCapture.
 * @param renderer - The WebGL renderer to capture from
 * @param notice - Function to show notice messages
 */
export function captureImage(renderer: WebGLRenderer, notice: (text: string) => void): void {
  if (!filterState) return;

  // Render one frame to ensure what's captured matches the screen
  renderer.render(filterState.scene, filterState.camera);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Flash
  const flash = document.createElement('div');
  flash.style.position = 'fixed';
  flash.style.inset = '0';
  flash.style.background = 'radial-gradient(circle, rgba(255, 241, 193, 0.6), rgba(255, 241, 193, 0))';
  flash.style.pointerEvents = 'none';
  flash.style.opacity = '1';
  flash.style.transition = reducedMotion ? 'none' : 'opacity 0.25s ease-out';
  document.body.appendChild(flash);

  // Trigger fade out
  requestAnimationFrame(() => {
    flash.style.opacity = '0';
  });

  // Remove after animation
  setTimeout(() => {
    flash.remove();
  }, 250);

  // Sweep
  const sweep = document.createElement('div');
  sweep.style.position = 'fixed';
  sweep.style.left = '0';
  sweep.style.right = '0';
  sweep.style.top = '-2px';
  sweep.style.height = '2px';
  sweep.style.background = 'linear-gradient(to right, transparent, #4DFFC3, #FFF1C1, #4DFFC3, transparent)';
  sweep.style.pointerEvents = 'none';
  sweep.style.transition = reducedMotion ? 'none' : 'top 0.4s ease-out';
  document.body.appendChild(sweep);

  // Trigger sweep
  requestAnimationFrame(() => {
    sweep.style.top = '100%';
  });

  // Remove after animation
  setTimeout(() => {
    sweep.remove();
  }, 400);

  // Capture to blob immediately in the same task
  renderer.domElement.toBlob((blob) => {
    if (!blob) return;
    
    // Store last capture
    if (filterState) {
      filterState.lastCapture = blob;
    }

    // Create download
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.download = 'hauntblock-filter.png';
    a.href = url;
    a.click();
    
    // Revoke after timeout (Safari needs this)
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    
    // Show notice
    notice('Saved. Find it in Photo world too.');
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
    
    // Restart intro animation
    filterState.introStartTime = performance.now();
    if (filterState.reducedMotion) {
      filterState.material.uniforms.uIntro.value = 1;
    } else {
      filterState.material.uniforms.uIntro.value = 0;
    }

    return stream;
  } catch {
    return null;
  }
}