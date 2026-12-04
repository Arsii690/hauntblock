// Hauntblock: Live photoreal horror film experience
// Entry point: veil, camera request, tap prompt, render loop

import { startGrade } from './haunt/grade';
import { initAudio } from './haunt/audio';
import { createUI, showCreditsSheet, captureCanvas } from './ui/haunt-ui';
import { startCreatures } from './haunt/creatures';
import { PROMPTS, nextPrompt } from './haunt/prompts';

const app = document.getElementById('app')!;

// Veil: shown while waiting for camera permission
function showVeil() {
  const veil = document.createElement('div');
  veil.id = 'veil';
  veil.innerHTML = `
    <style>
      #veil {
        position: fixed;
        inset: 0;
        background: #0a080f;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        overflow: hidden;
      }
      
      #veil::before,
      #veil::after {
        content: '';
        position: absolute;
        inset: 0;
        background: radial-gradient(ellipse at 30% 50%, rgba(140, 120, 180, 0.08) 0%, transparent 50%),
                    radial-gradient(ellipse at 70% 60%, rgba(100, 80, 140, 0.06) 0%, transparent 50%);
        animation: fog 20s ease-in-out infinite;
      }
      
      #veil::after {
        animation: fogAlt 25s ease-in-out infinite;
      }
      
      @keyframes fog {
        0%, 100% {
          transform: translate(0%, 0%) scale(1);
        }
        50% {
          transform: translate(5%, -3%) scale(1.1);
        }
      }
      
      @keyframes fogAlt {
        0%, 100% {
          transform: translate(0%, 0%) scale(1);
        }
        50% {
          transform: translate(-3%, 4%) scale(1.08);
        }
      }
      
      #veil-text {
        position: relative;
        z-index: 1;
        font-family: ui-serif, Georgia, serif;
        font-size: 18px;
        color: #e9e2d0;
        opacity: 0.7;
        text-align: center;
        animation: flicker 2s steps(5, end) infinite;
      }
      
      @keyframes flicker {
        0%, 100% { opacity: 0.7; }
        25% { opacity: 0.5; }
        50% { opacity: 0.4; }
        75% { opacity: 0.6; }
      }
    </style>
    <div id="veil-text">Something is waking up.</div>
  `;
  app.appendChild(veil);
  return veil;
}

// Tap prompt: shown after camera permission is granted
function showTapPrompt(): HTMLElement {
  const tapPrompt = document.createElement('div');
  tapPrompt.id = 'tap-prompt';
  tapPrompt.innerHTML = `
    <style>
      #tap-prompt {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 100;
        background: rgba(10, 8, 15, 0.3);
        cursor: pointer;
      }
      
      #tap-prompt-text {
        font-family: ui-serif, Georgia, serif;
        font-size: 22px;
        color: #e9e2d0;
        opacity: 0.9;
        text-align: center;
        animation: pulse 1.5s ease-in-out infinite;
      }
      
      @keyframes pulse {
        0%, 100% { transform: scale(1); opacity: 0.9; }
        50% { transform: scale(1.05); opacity: 1; }
      }
    </style>
    <div id="tap-prompt-text">Tap to let them in</div>
  `;
  app.appendChild(tapPrompt);
  return tapPrompt;
}

// Error display
function showError(message: string) {
  const veilText = document.getElementById('veil-text');
  if (veilText) {
    veilText.textContent = message;
    veilText.style.animation = 'none';
  }
}

// Main initialization
async function init() {
  const veil = showVeil();
  
  // Request camera
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'environment',
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
    });
  } catch (error) {
    showError('The dark needs your camera. Allow it and reload.');
    return;
  }
  
  // Remove veil
  veil.remove();
  
  // Start the grade (enable preserveDrawingBuffer for capture)
  const grade = startGrade(stream, app);
  
  // Get the canvas element for capture
  const canvas = app.querySelector('canvas') as HTMLCanvasElement;
  
  // Get the Three.js scene and camera from grade for creatures
  // We need to expose these from grade.ts, but for now we'll start render loop first
  
  // Start render loop
  let animationId: number;
  let creatures: ReturnType<typeof startCreatures> | null = null;
  
  const renderLoop = () => {
    const now = performance.now();
    grade.render(now);
    
    // Update creatures if initialized
    if (creatures && audio) {
      creatures.update(now, audio);
    }
    
    animationId = requestAnimationFrame(renderLoop);
  };
  renderLoop();
  
  // Show tap prompt
  const tapPrompt = showTapPrompt();
  
  // Audio engine (created on first tap)
  let audio: ReturnType<typeof initAudio> | null = null;
  
  // Current camera facing mode
  let currentFacingMode: 'environment' | 'user' = 'environment';
  
  // UI controls (created after first tap)
  let ui: ReturnType<typeof createUI> | null = null;
  
  // Creatures (started after first tap)
  let creaturesInitialized = false;
  
  // Decart integration
  let decart: any = null;
  let currentPromptIndex = 0;
  let promptAutoAdvanceTimer: number | null = null;
  
  // Wait for first tap
  let tapped = false;
  const handleFirstTap = async () => {
    if (tapped) return;
    tapped = true;
    
    tapPrompt.remove();
    
    // Initialize audio
    audio = initAudio();
    
    // Start creatures
    if (!creaturesInitialized) {
      creatures = startCreatures(grade.creatureScene, grade.perspectiveCamera, (value) => {
        grade.setScare(value);
      });
      creaturesInitialized = true;
    }
    
    // Create UI
    ui = createUI(
      app,
      // onCapture
      async () => {
        if (!canvas) return;
        
        // Play shutter sound
        if (audio) {
          audio.playShutter();
        }
        
        // Capture on next frame to avoid timing issues
        requestAnimationFrame(async () => {
          await captureCanvas(canvas);
        });
      },
      // onFlip
      async () => {
        // Toggle facing mode
        currentFacingMode = currentFacingMode === 'environment' ? 'user' : 'environment';
        
        // If Decart is active, use its flipCamera method
        if (decart) {
          await decart.flipCamera(currentFacingMode);
        }
        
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
          stream.getTracks().forEach((track) => track.stop());
          stream = newStream;
          
          // Restart grade with new stream
          grade.cleanup();
          const newGrade = startGrade(newStream, app);
          Object.assign(grade, newGrade);
          
          // Reconnect Decart if it was active
          if (decart) {
            decart.disconnect();
            const { startDecart } = await import('./haunt/decart');
            decart = startDecart(
              newStream,
              (remoteStream) => {
                grade.setRemoteStream(remoteStream);
              },
              (status) => {
                if (ui) {
                  const statusMap: Record<string, string> = {
                    connecting: 'SUMMONING',
                    connected: 'POSSESSED',
                    generating: 'POSSESSED',
                    reconnecting: 'SUMMONING',
                    disconnected: 'LOCAL',
                  };
                  const displayStatus = statusMap[status] || 'LOCAL';
                  const showDot = status === 'connected' || status === 'generating';
                  ui.setStatus(displayStatus, showDot);
                  
                  // Update haunting chip visibility
                  if (status === 'connected' || status === 'generating') {
                    ui.setHauntingName(PROMPTS[currentPromptIndex].name);
                    startAutoAdvance();
                  } else {
                    ui.setHauntingName('Local veil');
                    stopAutoAdvance();
                  }
                }
              },
              (message) => {
                console.error('Decart error:', message);
                if (ui) {
                  ui.setStatus('LOCAL', false);
                  ui.setHauntingName('Local veil');
                  stopAutoAdvance();
                }
              }
            );
          }
        } catch (err) {
          console.error('Failed to flip camera:', err);
        }
      },
      // onHauntingChipTap
      () => {
        currentPromptIndex = nextPrompt(currentPromptIndex);
        if (ui) {
          ui.setHauntingName(PROMPTS[currentPromptIndex].name);
        }
        if (decart) {
          decart.setPrompt(PROMPTS[currentPromptIndex].text);
        }
        // Reset auto-advance timer
        stopAutoAdvance();
        startAutoAdvance();
      },
      // onMuteToggle
      () => {
        if (audio) {
          audio.toggleMute();
        }
      },
      // onCredits
      () => {
        showCreditsSheet();
      }
    );
    
    // Start Decart connection (dynamic import)
    try {
      const { startDecart } = await import('./haunt/decart');
      decart = startDecart(
        stream,
        (remoteStream) => {
          grade.setRemoteStream(remoteStream);
        },
        (status) => {
          if (ui) {
            const statusMap: Record<string, string> = {
              connecting: 'SUMMONING',
              connected: 'POSSESSED',
              generating: 'POSSESSED',
              reconnecting: 'SUMMONING',
              disconnected: 'LOCAL',
            };
            const displayStatus = statusMap[status] || 'LOCAL';
            const showDot = status === 'connected' || status === 'generating';
            ui.setStatus(displayStatus, showDot);
            
            // Update haunting chip and start auto-advance when POSSESSED
            if (status === 'connected' || status === 'generating') {
              ui.setHauntingName(PROMPTS[currentPromptIndex].name);
              startAutoAdvance();
            } else {
              ui.setHauntingName('Local veil');
              stopAutoAdvance();
              
              // Show reconnect prompt after session timeout or disconnect
              if (status === 'disconnected') {
                ui.showReconnectPrompt(async () => {
                  if (!ui) return;
                  ui.hideReconnectPrompt();
                  // Reconnect
                  if (decart) {
                    decart.disconnect();
                  }
                  const { startDecart: reconnectDecart } = await import('./haunt/decart');
                  decart = reconnectDecart(
                    stream,
                    (remoteStream) => {
                      grade.setRemoteStream(remoteStream);
                    },
                    (status) => {
                      if (ui) {
                        const statusMap: Record<string, string> = {
                          connecting: 'SUMMONING',
                          connected: 'POSSESSED',
                          generating: 'POSSESSED',
                          reconnecting: 'SUMMONING',
                          disconnected: 'LOCAL',
                        };
                        const displayStatus = statusMap[status] || 'LOCAL';
                        const showDot = status === 'connected' || status === 'generating';
                        ui.setStatus(displayStatus, showDot);
                        
                        if (status === 'connected' || status === 'generating') {
                          ui.setHauntingName(PROMPTS[currentPromptIndex].name);
                          startAutoAdvance();
                        } else {
                          ui.setHauntingName('Local veil');
                          stopAutoAdvance();
                        }
                      }
                    },
                    (message) => {
                      console.error('Decart error:', message);
                      if (ui) {
                        ui.setStatus('LOCAL', false);
                        ui.setHauntingName('Local veil');
                        stopAutoAdvance();
                      }
                    }
                  );
                });
              }
            }
          }
        },
        (message) => {
          console.error('Decart error:', message);
          if (ui) {
            ui.setStatus('LOCAL', false);
            ui.setHauntingName('Local veil');
            stopAutoAdvance();
          }
        }
      );
    } catch (err) {
      console.error('Failed to load Decart:', err);
      // Fall back to LOCAL mode silently
      if (ui) {
        ui.setStatus('LOCAL', false);
        ui.setHauntingName('Local veil');
      }
    }
  };
  
  // Auto-advance prompts every 25 seconds while POSSESSED
  function startAutoAdvance() {
    stopAutoAdvance();
    promptAutoAdvanceTimer = window.setInterval(() => {
      currentPromptIndex = nextPrompt(currentPromptIndex);
      if (ui) {
        ui.setHauntingName(PROMPTS[currentPromptIndex].name);
      }
      if (decart) {
        decart.setPrompt(PROMPTS[currentPromptIndex].text);
      }
    }, 25000);
  }
  
  function stopAutoAdvance() {
    if (promptAutoAdvanceTimer) {
      clearInterval(promptAutoAdvanceTimer);
      promptAutoAdvanceTimer = null;
    }
  }
  
  // Handle taps on canvas for creature banishing
  const handleCanvasTap = (event: MouseEvent | TouchEvent) => {
    if (!creatures || !tapped || !audio) return;
    
    let x: number, y: number;
    if (event instanceof MouseEvent) {
      x = event.clientX;
      y = event.clientY;
    } else {
      const touch = event.touches[0] || event.changedTouches[0];
      x = touch.clientX;
      y = touch.clientY;
    }
    
    creatures.handleTap(x, y, grade.perspectiveCamera, audio);
  };
  
  tapPrompt.addEventListener('click', handleFirstTap);
  app.addEventListener('click', handleFirstTap);
  
  // Add canvas tap handlers (after first tap these will work)
  canvas.addEventListener('click', handleCanvasTap);
  canvas.addEventListener('touchend', handleCanvasTap);
}

// Start on load
init();