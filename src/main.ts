// Hauntify: Live pixelated Halloween block world
// Entry point: camera request, loader, vision loading, tap to enter, render loop

import { startGrade } from './haunt/grade';
import { initAudio } from './haunt/audio';
import * as synth from './haunt/synth';
import { createUI, showCreditsSheet, requestCapture, checkCapture, handleCaptureBlob, setKillCount } from './ui/haunt-ui';
import { showLoader } from './ui/loader';
import { loadVision, updateVision, type VisionState, type VisionResult } from './haunt/vision';
import { startCreatures } from './haunt/creatures';
import { createFxCanvas } from './haunt/fx-canvas';
import { canSpawn, nextSpawnTime } from './haunt/spawner';

const app = document.getElementById('app')!;

// Main initialization
async function init() {
  // Show loader immediately
  const loader = showLoader();

  // Request camera and load vision in parallel
  let stream: MediaStream | null = null;
  let visionState: VisionState | null = null;
  let visionResult: VisionResult | null = null;
  let visionTimeout = false;

  const startTime = performance.now();

  const cameraPromise = navigator.mediaDevices
    .getUserMedia({
      video: {
        facingMode: 'environment',
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
      audio: false,
    })
    .then((s) => {
      stream = s;
    })
    .catch((error) => {
      console.error('Camera error:', error);
      loader.setDenied();
    });

  const visionPromise = loadVision((p) => {
    loader.setProgress(p);
  })
    .then((v) => {
      visionResult = v;
      visionState = v.state;
    })
    .catch((error) => {
      console.error('Vision loading error:', error);
      visionResult = {
        state: {
          detector: null,
          lastDetectorTime: -Infinity,
          detections: [],
        },
        detectorDelegate: null,
      };
      visionState = visionResult.state;
    });

  const timeoutPromise = new Promise<void>((resolve) => {
    setTimeout(() => {
      visionTimeout = true;
      resolve();
    }, 12000);
  });

  await Promise.race([Promise.all([cameraPromise, visionPromise]), timeoutPromise]);

  // If 12s passed, show ready, but keep waiting for vision in background
  const elapsed = performance.now() - startTime;
  if (elapsed >= 12000) {
    loader.setReady();
  } else if (visionState) {
    loader.setReady();
  }

  // V1: If timeout happened but vision still loading, keep waiting for it
  if (visionTimeout && !visionState) {
    // Continue loading vision in the background
    visionPromise.finally(() => {
      // Vision completed after timeout - it's now available
      if (visionState && visionState.detector) {
        // Vision is now on
      }
    });
  }

  if (!visionState) {
    visionState = {
      detector: null,
      lastDetectorTime: -Infinity,
      detections: [],
    };
    visionResult = {
      state: visionState,
      detectorDelegate: null,
    };
  }

  if (!stream) {
    // Camera denied, loader already shows the message
    return;
  }

  // TypeScript guard: stream is MediaStream here
  const mediaStream: MediaStream = stream;

  // Start the grade (enable preserveDrawingBuffer for capture)
  const grade = startGrade(mediaStream, app);

  // Detect front camera for mirroring
  const videoTrack = mediaStream.getVideoTracks()[0];
  const settings = videoTrack.getSettings();
  let isFrontCamera = settings.facingMode === 'user';

  // Create FX canvas (will pass onSpawnCreature after first tap)
  let fxCanvas = createFxCanvas(
    app.clientWidth,
    app.clientHeight,
    grade.creatureScene,
    grade.perspectiveCamera,
    grade.video,
    null,
    undefined
  );
  grade.setFxTexture(fxCanvas.texture);

  // Get the canvas element for capture
  const canvas = app.querySelector('canvas') as HTMLCanvasElement;

  // Audio engine (created on first tap)
  let audio: ReturnType<typeof initAudio> | null = null;

  // Creatures controller (created on first tap)
  let creatures: ReturnType<typeof startCreatures> | null = null;

  // S1: Portal spawner state
  let nextPortalSpawnTime = 0;

  // Current camera facing mode
  let currentFacingMode: 'environment' | 'user' = 'environment';

  // UI controls (created after first tap)
  let ui: ReturnType<typeof createUI> | null = null;

  // Scare value for the shader
  let scareValue = 0;

  // Wait for first tap
  let tapped = false;
  const handleFirstTap = async () => {
    if (tapped) return;
    tapped = true;

    // Hide loader
    loader.hide();

    // Initialize audio and synth
    audio = initAudio();
    synth.unlockAudio();
    synth.startMusic();
    synth.startHum();

    // Start creatures
    creatures = startCreatures(
      grade.creatureScene,
      grade.perspectiveCamera,
      (value) => {
        scareValue = value;
        grade.setScare(value);
      },
      (count) => {
        setKillCount(count);
      }
    );

    // Recreate FX canvas with onSpawnCreature callback
    fxCanvas.cleanup();
    fxCanvas = createFxCanvas(
      app.clientWidth,
      app.clientHeight,
      grade.creatureScene,
      grade.perspectiveCamera,
      grade.video,
      audio,
      (portalWorldPos) => {
        if (creatures) {
          creatures.spawnCreature(portalWorldPos);
        }
      }
    );
    grade.setFxTexture(fxCanvas.texture);

    // S1: Initialize portal spawner
    nextPortalSpawnTime = performance.now() + 1000;

    // Create UI
    ui = createUI(
      app,
      // onCapture
      async () => {
        requestCapture((blob) => {
          handleCaptureBlob(blob, audio);
        });
      },
      // onFlip
      async () => {
        // Toggle facing mode
        currentFacingMode = currentFacingMode === 'environment' ? 'user' : 'environment';

        // Request new stream with new facing mode
        try {
          const newStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: currentFacingMode,
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30 },
            },
          });

          // Stop old stream
          mediaStream.getTracks().forEach((track) => track.stop());

          // Restart grade with new stream
          grade.cleanup();
          const newGrade = startGrade(newStream, app);
          Object.assign(grade, newGrade);

          isFrontCamera = currentFacingMode === 'user';
        } catch (err) {
          console.error('Failed to flip camera:', err);
        }
      },
      // onMuteToggle
      () => {
        if (audio) {
          audio.toggleMute();
        }
        const nowMuted = localStorage.getItem('hauntblock.muted') === 'true';
        synth.setMuted(nowMuted);
      },
      // onCredits
      () => {
        showCreditsSheet();
      }
    );

    // Add tap handler to canvas for creature interaction (S3)
    canvas.addEventListener('pointerup', (e) => {
      if (!creatures) return;
      
      // Convert to normalized device coordinates
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      
      creatures.handleTap(x, y, grade.perspectiveCamera);
      
      // S3: Taps on empty space do nothing (no more wall portals)
    });

    // Start render loop after first tap
    let animationId: number;
    let lastFrameTime = performance.now();
    let frameCount = 0;
    let fps = 0;
    let lastPoseMs = 0;
    let lastDetectorMs = 0;

    const renderLoop = () => {
      const now = performance.now();
      
      // Update FPS
      frameCount++;
      if (now - lastFrameTime >= 1000) {
        fps = Math.round((frameCount * 1000) / (now - lastFrameTime));
        frameCount = 0;
        lastFrameTime = now;
      }

      // Update vision (W2)
      if (visionState && grade.video) {
        const beforePose = performance.now();
        const oldDetectorTime = visionState.lastDetectorTime;
        
        visionState = updateVision(visionState, grade.video, now);
        
        // Track which one ran
        if (visionState.lastDetectorTime > oldDetectorTime) {
          lastDetectorMs = performance.now() - beforePose;
        }

        // Update FX canvas (W3, W4)
        fxCanvas.update(
          now,
          visionState.detections,
          grade.video.videoWidth,
          grade.video.videoHeight,
          isFrontCamera
        );
      }
      
      // Update creatures
      if (creatures) {
        creatures.update(now);

        // S1: Auto spawn portals every 1.0 s
        if (now >= nextPortalSpawnTime) {
          const alive = creatures.getAliveCount();
          if (canSpawn(alive)) {
            const openPortals = fxCanvas.getOpenPortals();
            const creaturePositions = creatures.getCreatureScreenPositions();
            const taken = [...openPortals, ...creaturePositions];

            const spawned = fxCanvas.autoSpawnPortal(taken);
            if (spawned) {
              nextPortalSpawnTime = now + 1000;
            } else {
              // Retry in 100ms if couldn't find a valid position
              nextPortalSpawnTime = now + 100;
            }
          } else {
            // Wait until a creature dies
            nextPortalSpawnTime = now + 100;
          }
        }
      }
      
      // Q1: Decay scare value over 450ms
      if (scareValue > 0) {
        scareValue = Math.max(0, scareValue - 0.016 / 0.45);
        grade.setScare(scareValue);
      }
      
      // Render
      grade.render(now);

      // Check for capture request (iPhone fix)
      checkCapture(grade.renderer);

      // Update debug overlay if present
      if (ui && ui.updateDebug) {
        ui.updateDebug({
          fps,
          visionStatus: visionState && visionState.detector ? 'on' : 'off',
          poseMs: lastPoseMs,
          detectorMs: lastDetectorMs,
          detectorDelegate: visionResult?.detectorDelegate ? `detector: ${visionResult.detectorDelegate}` : 'detector: -',
          handsDelegate: 'hands: -',
          lastError: '',
          events: [],
        });
      }

      animationId = requestAnimationFrame(renderLoop);
    };
    renderLoop();
  };

  // Listen for clicks on the loader
  const loaderElement = document.getElementById('haunt-loader');
  if (loaderElement) {
    loaderElement.addEventListener('click', handleFirstTap);
  }
}

// Start on load
init();