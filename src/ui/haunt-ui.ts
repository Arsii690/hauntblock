// Hauntify UI: Block game pixel perfect interface
// Pixel icons, block buttons, hint, credits, debug overlay

import './haunt-ui.css';

export interface UIControls {
  updateDebug?: (data: DebugData) => void;
  cleanup: () => void;
}

export interface DebugData {
  fps: number;
  visionStatus: string;
  poseMs: number;
  detectorMs: number;
  detectorDelegate: string;
  handsDelegate: string;
  lastError: string;
  events: string[];
}

export function createUI(
  container: HTMLElement,
  onCapture: () => void,
  onFlip: () => void,
  onMuteToggle: () => void,
  onCredits: () => void
): UIControls {
  // Create root UI container
  const uiRoot = document.createElement('div');
  uiRoot.className = 'haunt-ui';
  container.appendChild(uiRoot);

  // S4: Kill counter (top centre)
  const killCounter = document.createElement('div');
  killCounter.className = 'kill-counter';
  
  const killIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  killIcon.setAttribute('viewBox', '0 0 10 10');
  killIcon.setAttribute('width', '10');
  killIcon.setAttribute('height', '10');
  killIcon.setAttribute('shape-rendering', 'crispEdges');
  killIcon.innerHTML = `
    <rect x="2" y="2" width="6" height="6" fill="#ffd9a0"/>
    <rect x="1" y="3" width="1" height="3" fill="#ffd9a0"/>
    <rect x="8" y="3" width="1" height="3" fill="#ffd9a0"/>
    <rect x="2" y="8" width="6" height="1" fill="#ffd9a0"/>
  `;
  
  const killCount = document.createElement('span');
  killCount.className = 'kill-count';
  killCount.textContent = '0';
  
  const killLabel = document.createElement('div');
  killLabel.className = 'kill-label';
  killLabel.textContent = 'BANISHED';
  
  killCounter.appendChild(killIcon);
  killCounter.appendChild(killCount);
  killCounter.appendChild(killLabel);
  uiRoot.appendChild(killCounter);

  // Wordmark
  const wordmark = document.createElement('div');
  wordmark.className = 'wordmark';
  wordmark.textContent = 'HAUNTIFY';
  uiRoot.appendChild(wordmark);

  // Mute button (pixel speaker icon)
  const muteBtn = document.createElement('button');
  muteBtn.className = 'mute-btn';
  muteBtn.setAttribute('aria-label', 'Toggle mute');
  muteBtn.addEventListener('click', onMuteToggle);
  uiRoot.appendChild(muteBtn);

  // Update mute button icon based on muted state
  const updateMuteIcon = (muted: boolean) => {
    if (muted) {
      muteBtn.innerHTML = `
        <svg viewBox="0 0 10 10" width="30" height="30" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <rect x="1" y="3" width="1" height="4" fill="#ffd9a0"/>
          <rect x="2" y="2" width="1" height="6" fill="#ffd9a0"/>
          <rect x="3" y="3" width="1" height="4" fill="#ffd9a0"/>
          <rect x="5" y="2" width="1" height="1" fill="#ff7a1a"/>
          <rect x="6" y="3" width="1" height="1" fill="#ff7a1a"/>
          <rect x="7" y="4" width="1" height="2" fill="#ff7a1a"/>
          <rect x="6" y="6" width="1" height="1" fill="#ff7a1a"/>
          <rect x="5" y="7" width="1" height="1" fill="#ff7a1a"/>
          <line x1="4" y1="2" x2="8" y2="8" stroke="#ff7a1a" stroke-width="1"/>
          <line x1="8" y1="2" x2="4" y2="8" stroke="#ff7a1a" stroke-width="1"/>
        </svg>
      `;
    } else {
      muteBtn.innerHTML = `
        <svg viewBox="0 0 10 10" width="30" height="30" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
          <rect x="1" y="3" width="1" height="4" fill="#ffd9a0"/>
          <rect x="2" y="2" width="1" height="6" fill="#ffd9a0"/>
          <rect x="3" y="3" width="1" height="4" fill="#ffd9a0"/>
          <rect x="5" y="2" width="1" height="1" fill="#ff7a1a"/>
          <rect x="6" y="3" width="1" height="1" fill="#ff7a1a"/>
          <rect x="7" y="4" width="1" height="2" fill="#ff7a1a"/>
          <rect x="6" y="6" width="1" height="1" fill="#ff7a1a"/>
          <rect x="5" y="7" width="1" height="1" fill="#ff7a1a"/>
        </svg>
      `;
    }
  };

  // Load mute state from localStorage
  const isMuted = localStorage.getItem('hauntblock.muted') === 'true';
  updateMuteIcon(isMuted);

  // Update icon when mute is toggled
  const originalMuteToggle = onMuteToggle;
  muteBtn.onclick = () => {
    originalMuteToggle();
    const nowMuted = localStorage.getItem('hauntblock.muted') === 'true';
    updateMuteIcon(nowMuted);
  };

  // Capture button (pixel camera icon)
  const captureBtn = document.createElement('button');
  captureBtn.className = 'capture-btn';
  captureBtn.innerHTML = `
    <svg viewBox="0 0 10 10" width="30" height="30" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
      <rect x="2" y="2" width="6" height="5" fill="#ffd9a0"/>
      <rect x="1" y="3" width="1" height="3" fill="#ffd9a0"/>
      <rect x="8" y="3" width="1" height="3" fill="#ffd9a0"/>
      <rect x="3" y="1" width="2" height="1" fill="#ffd9a0"/>
      <rect x="4" y="4" width="2" height="2" fill="#ff7a1a"/>
    </svg>
  `;
  captureBtn.setAttribute('aria-label', 'Capture');
  captureBtn.addEventListener('click', onCapture);
  uiRoot.appendChild(captureBtn);

  // Flip button (pixel flip arrows)
  const flipBtn = document.createElement('button');
  flipBtn.className = 'flip-btn hidden';
  flipBtn.innerHTML = `
    <svg viewBox="0 0 10 10" width="30" height="30" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
      <rect x="2" y="2" width="1" height="1" fill="#ffd9a0"/>
      <rect x="3" y="1" width="1" height="1" fill="#ffd9a0"/>
      <rect x="4" y="2" width="1" height="1" fill="#ffd9a0"/>
      <rect x="3" y="2" width="1" height="3" fill="#ff7a1a"/>
      <rect x="7" y="7" width="1" height="1" fill="#ffd9a0"/>
      <rect x="6" y="8" width="1" height="1" fill="#ffd9a0"/>
      <rect x="5" y="7" width="1" height="1" fill="#ffd9a0"/>
      <rect x="6" y="5" width="1" height="3" fill="#ff7a1a"/>
    </svg>
  `;
  flipBtn.setAttribute('aria-label', 'Flip camera');
  flipBtn.addEventListener('click', onFlip);
  uiRoot.appendChild(flipBtn);

  // Check if multiple cameras exist
  navigator.mediaDevices.enumerateDevices().then((devices) => {
    const videoInputs = devices.filter((d) => d.kind === 'videoinput');
    if (videoInputs.length > 1) {
      flipBtn.classList.remove('hidden');
    }
  });

  // Credits button
  const creditsBtn = document.createElement('button');
  creditsBtn.className = 'credits-btn';
  creditsBtn.textContent = 'CREDITS';
  creditsBtn.setAttribute('aria-label', 'Credits');
  creditsBtn.addEventListener('click', onCredits);
  uiRoot.appendChild(creditsBtn);

  // Hint (shows 3s after entering, fades out after 4s)
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = 'TAP THEM TO BANISH THEM';
  uiRoot.appendChild(hint);

  // Debug overlay (only if ?debug=1)
  let debugOverlay: HTMLElement | null = null;
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('debug') === '1') {
    debugOverlay = document.createElement('div');
    debugOverlay.className = 'debug-overlay';
    debugOverlay.innerHTML = `
      <div>FPS: <span id="debug-fps">0</span></div>
      <div>Vision: <span id="debug-vision">loading</span></div>
      <div>Detector: <span id="debug-detector-delegate">-</span></div>
      <div>Pose: <span id="debug-pose">0</span>ms</div>
      <div>Detector: <span id="debug-detector">0</span>ms</div>
      <div>Error: <span id="debug-error">none</span></div>
      <div>Events: <span id="debug-events"></span></div>
    `;
    uiRoot.appendChild(debugOverlay);
  }

  // Update debug overlay
  const updateDebug = debugOverlay
    ? (data: DebugData) => {
        const fpsEl = document.getElementById('debug-fps');
        const visionEl = document.getElementById('debug-vision');
        const poseEl = document.getElementById('debug-pose');
        const detectorEl = document.getElementById('debug-detector');
        const detectorDelegateEl = document.getElementById('debug-detector-delegate');
        const errorEl = document.getElementById('debug-error');
        const eventsEl = document.getElementById('debug-events');

        if (fpsEl) fpsEl.textContent = data.fps.toFixed(0);
        if (visionEl) visionEl.textContent = data.visionStatus;
        if (poseEl) poseEl.textContent = data.poseMs.toFixed(0);
        if (detectorEl) detectorEl.textContent = data.detectorMs.toFixed(0);
        if (detectorDelegateEl) detectorDelegateEl.textContent = data.detectorDelegate;
        if (errorEl) errorEl.textContent = data.lastError || 'none';
        if (eventsEl) eventsEl.textContent = data.events.slice(0, 5).join(', ');
      }
    : undefined;

  // Cleanup
  const cleanup = () => {
    uiRoot.remove();
  };

  return {
    updateDebug,
    cleanup,
  };
}

// Credits sheet helper
export function showCreditsSheet(): void {
  const sheet = document.createElement('div');
  sheet.className = 'credits-sheet';
  
  const panel = document.createElement('div');
  panel.className = 'credits-panel';
  
  const closeBtn = document.createElement('button');
  closeBtn.className = 'credits-close';
  closeBtn.innerHTML = `
    <svg viewBox="0 0 10 10" width="20" height="20" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
      <rect x="2" y="2" width="1" height="1" fill="#ffd9a0"/>
      <rect x="3" y="3" width="1" height="1" fill="#ffd9a0"/>
      <rect x="4" y="4" width="2" height="2" fill="#ffd9a0"/>
      <rect x="6" y="6" width="1" height="1" fill="#ffd9a0"/>
      <rect x="7" y="7" width="1" height="1" fill="#ffd9a0"/>
      <rect x="7" y="2" width="1" height="1" fill="#ffd9a0"/>
      <rect x="6" y="3" width="1" height="1" fill="#ffd9a0"/>
      <rect x="3" y="6" width="1" height="1" fill="#ffd9a0"/>
      <rect x="2" y="7" width="1" height="1" fill="#ffd9a0"/>
    </svg>
  `;
  closeBtn.setAttribute('aria-label', 'Close');
  
  const title = document.createElement('h2');
  title.className = 'credits-title';
  title.textContent = 'CREDITS';
  
  const body = document.createElement('div');
  body.className = 'credits-body';
  body.innerHTML = `
    <p>Pixel world, skeletons, props and creatures: original, built in code for Hauntify.</p>
    <p>Vision: MediaPipe Object Detector by Google (Apache 2.0).</p>
    <p>3D: three.js (MIT).</p>
    <p>Pixel font: Silkscreen by Jason Kottke (SIL Open Font License).</p>
    <p>Sound effects: generated for Hauntify with ElevenLabs.</p>
    <p>Music box, drone and synth effects: ported from our teammate's HauntBlock build (MIT).</p>
    <p>Built with Kiro.</p>
  `;
  
  panel.appendChild(closeBtn);
  panel.appendChild(title);
  panel.appendChild(body);
  sheet.appendChild(panel);
  
  const close = () => {
    sheet.remove();
  };
  
  closeBtn.addEventListener('click', close);
  
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) {
      close();
    }
  });
  
  document.body.appendChild(sheet);
}

// Capture helper with iPhone fix: render canvas to blob inside render loop
let captureRequested = false;
let captureCallback: ((blob: Blob | null) => void) | null = null;

export function requestCapture(callback: (blob: Blob | null) => void): void {
  captureRequested = true;
  captureCallback = callback;
}

export function checkCapture(renderer: { domElement: HTMLCanvasElement }): void {
  if (captureRequested && captureCallback) {
    captureRequested = false;
    const callback = captureCallback;
    captureCallback = null;
    
    renderer.domElement.toBlob((blob) => {
      callback(blob);
    }, 'image/png');
  }
}

export async function handleCaptureBlob(blob: Blob | null, audio: { playShutter: () => void } | null): Promise<void> {
  if (!blob) return;

  // Play shutter sound
  if (audio) {
    audio.playShutter();
  }

  // Show white flash
  const flash = document.createElement('div');
  flash.className = 'white-flash';
  document.body.appendChild(flash);
  flash.addEventListener('animationend', () => flash.remove());

  // Try to share if available
  const file = new File([blob], 'hauntify.png', { type: 'image/png' });
  
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: 'Hauntify',
      });
      return;
    } catch (err) {
      // User cancelled or share failed, fall through to overlay
    }
  }

  // Show overlay with image
  const overlay = document.createElement('div');
  overlay.className = 'capture-overlay';
  
  const img = document.createElement('img');
  img.className = 'capture-image';
  img.src = URL.createObjectURL(blob);
  
  const instruction = document.createElement('div');
  instruction.className = 'capture-instruction';
  instruction.textContent = 'PRESS AND HOLD TO SAVE';
  
  const closeBtn = document.createElement('button');
  closeBtn.className = 'capture-close';
  closeBtn.innerHTML = `
    <svg viewBox="0 0 10 10" width="20" height="20" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
      <rect x="2" y="2" width="1" height="1" fill="#ffd9a0"/>
      <rect x="3" y="3" width="1" height="1" fill="#ffd9a0"/>
      <rect x="4" y="4" width="2" height="2" fill="#ffd9a0"/>
      <rect x="6" y="6" width="1" height="1" fill="#ffd9a0"/>
      <rect x="7" y="7" width="1" height="1" fill="#ffd9a0"/>
      <rect x="7" y="2" width="1" height="1" fill="#ffd9a0"/>
      <rect x="6" y="3" width="1" height="1" fill="#ffd9a0"/>
      <rect x="3" y="6" width="1" height="1" fill="#ffd9a0"/>
      <rect x="2" y="7" width="1" height="1" fill="#ffd9a0"/>
    </svg>
  `;
  closeBtn.setAttribute('aria-label', 'Close');
  
  overlay.appendChild(img);
  overlay.appendChild(instruction);
  overlay.appendChild(closeBtn);
  
  const close = () => {
    overlay.remove();
    URL.revokeObjectURL(img.src);
  };
  
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      close();
    }
  });
  
  document.body.appendChild(overlay);
}

// S4: Kill counter setter
export function setKillCount(count: number): void {
  const killCount = document.querySelector('.kill-count') as HTMLElement;
  if (killCount) {
    killCount.textContent = count.toString();
    
    // Pop animation
    const counter = document.querySelector('.kill-counter') as HTMLElement;
    if (counter) {
      counter.classList.add('pop');
      setTimeout(() => {
        counter.classList.remove('pop');
      }, 150);
    }
  }
}
