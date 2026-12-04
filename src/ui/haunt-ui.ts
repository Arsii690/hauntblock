// Hauntblock UI: DOM controls and interactions
// Minimal, cinematic, bone white on transparent

import './haunt-ui.css';

export interface UIControls {
  setStatus: (status: string, dot: boolean) => void;
  setHauntingName: (name: string) => void;
  showReconnectPrompt: (onTap: () => void) => void;
  hideReconnectPrompt: () => void;
  cleanup: () => void;
}

export function createUI(
  container: HTMLElement,
  onCapture: () => void,
  onFlip: () => void,
  onHauntingChipTap: () => void,
  onMuteToggle: () => void,
  onCredits: () => void
): UIControls {
  // Create root UI container
  const uiRoot = document.createElement('div');
  uiRoot.className = 'haunt-ui';
  container.appendChild(uiRoot);

  // Wordmark
  const wordmark = document.createElement('div');
  wordmark.className = 'wordmark';
  wordmark.textContent = 'HAUNTBLOCK';
  uiRoot.appendChild(wordmark);

  // Status pill
  const statusPill = document.createElement('div');
  statusPill.className = 'status-pill';
  
  const statusText = document.createElement('span');
  statusText.textContent = 'LOCAL';
  
  const statusDot = document.createElement('div');
  statusDot.className = 'status-dot';
  
  statusPill.appendChild(statusText);
  statusPill.appendChild(statusDot);
  uiRoot.appendChild(statusPill);

  // Mute button
  const muteBtn = document.createElement('button');
  muteBtn.className = 'mute-btn';
  muteBtn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
    </svg>
  `;
  muteBtn.setAttribute('aria-label', 'Toggle mute');
  muteBtn.addEventListener('click', onMuteToggle);
  uiRoot.appendChild(muteBtn);

  // Update mute button icon based on muted state
  const updateMuteIcon = (muted: boolean) => {
    if (muted) {
      muteBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
          <line x1="23" y1="9" x2="17" y2="15"></line>
          <line x1="17" y1="9" x2="23" y2="15"></line>
        </svg>
      `;
    } else {
      muteBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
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

  // Capture button
  const captureBtn = document.createElement('button');
  captureBtn.className = 'capture-btn';
  captureBtn.setAttribute('aria-label', 'Capture');
  captureBtn.addEventListener('click', onCapture);
  uiRoot.appendChild(captureBtn);

  // Haunting chip
  const hauntingChip = document.createElement('div');
  hauntingChip.className = 'haunting-chip';
  hauntingChip.textContent = 'Local veil';
  hauntingChip.addEventListener('click', onHauntingChipTap);
  uiRoot.appendChild(hauntingChip);

  // Flip button (hidden by default, shown if multiple cameras exist)
  const flipBtn = document.createElement('button');
  flipBtn.className = 'flip-btn hidden';
  flipBtn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 2v6h-6"></path>
      <path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path>
      <path d="M3 22v-6h6"></path>
      <path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path>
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

  // Credits link
  const creditsLink = document.createElement('a');
  creditsLink.className = 'credits-link';
  creditsLink.textContent = 'Credits';
  creditsLink.href = '#';
  creditsLink.addEventListener('click', (e) => {
    e.preventDefault();
    onCredits();
  });
  uiRoot.appendChild(creditsLink);

  // Reconnect prompt (initially not in DOM)
  let reconnectPrompt: HTMLElement | null = null;

  // Set status
  const setStatus = (status: string, dot: boolean) => {
    statusText.textContent = status;
    
    if (dot) {
      statusDot.classList.add('active');
      if (status === 'POSSESSED') {
        statusDot.classList.add('pulse');
      } else {
        statusDot.classList.remove('pulse');
      }
    } else {
      statusDot.classList.remove('active', 'pulse');
    }
  };

  // Set haunting name
  const setHauntingName = (name: string) => {
    hauntingChip.textContent = name;
  };

  // Show reconnect prompt
  const showReconnectPrompt = (onTap: () => void) => {
    if (reconnectPrompt) return; // already shown

    reconnectPrompt = document.createElement('div');
    reconnectPrompt.className = 'reconnect-prompt';
    
    const promptText = document.createElement('div');
    promptText.className = 'reconnect-prompt-text';
    promptText.textContent = 'The veil is thin. Tap to let them back in.';
    
    reconnectPrompt.appendChild(promptText);
    
    const handleTap = () => {
      onTap();
      hideReconnectPrompt();
    };
    
    reconnectPrompt.addEventListener('click', handleTap);
    uiRoot.appendChild(reconnectPrompt);
  };

  // Hide reconnect prompt
  const hideReconnectPrompt = () => {
    if (reconnectPrompt) {
      reconnectPrompt.remove();
      reconnectPrompt = null;
    }
  };

  // Cleanup
  const cleanup = () => {
    uiRoot.remove();
  };

  return {
    setStatus,
    setHauntingName,
    showReconnectPrompt,
    hideReconnectPrompt,
    cleanup,
  };
}

// Credits sheet helper
export function showCreditsSheet(): void {
  const sheet = document.createElement('div');
  sheet.className = 'credits-sheet';
  
  const content = document.createElement('div');
  content.className = 'credits-content';
  
  const closeBtn = document.createElement('button');
  closeBtn.className = 'credits-close';
  closeBtn.innerHTML = '&times;';
  closeBtn.setAttribute('aria-label', 'Close');
  
  const title = document.createElement('h2');
  title.className = 'credits-title';
  title.textContent = 'Credits';
  
  const body = document.createElement('div');
  body.className = 'credits-body';
  body.innerHTML = `
    <p><strong>Live AI transform:</strong> Decart Lucy realtime video model (<a href="https://decart.ai" target="_blank" style="color: inherit;">decart.ai</a>), via the @decartai/sdk (MIT).</p>
    <p><strong>Creature images:</strong> Original images generated for Hauntblock with Higgsfield (<a href="https://higgsfield.ai" target="_blank" style="color: inherit;">higgsfield.ai</a>) image models, backgrounds removed with Higgsfield.</p>
    <p><strong>Sound effects:</strong> Original sounds generated for Hauntblock with Mirelo SFX via Higgsfield.</p>
    <p><strong>3D and shaders:</strong> three.js (MIT).</p>
    <p><strong>Built with:</strong> Kiro (spec driven development, agents, steering).</p>
  `;
  
  content.appendChild(closeBtn);
  content.appendChild(title);
  content.appendChild(body);
  sheet.appendChild(content);
  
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

// Capture helper: creates a PNG from the canvas
export async function captureCanvas(canvas: HTMLCanvasElement): Promise<void> {
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        resolve();
        return;
      }

      // Show white flash
      const flash = document.createElement('div');
      flash.className = 'white-flash';
      document.body.appendChild(flash);
      flash.addEventListener('animationend', () => flash.remove());

      // Try to share if available
      const file = new File([blob], 'hauntblock.png', { type: 'image/png' });
      
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'Hauntblock',
          });
          resolve();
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
      instruction.textContent = 'Press and hold to save';
      
      const closeBtn = document.createElement('button');
      closeBtn.className = 'capture-close';
      closeBtn.innerHTML = '&times;';
      closeBtn.setAttribute('aria-label', 'Close');
      
      overlay.appendChild(img);
      overlay.appendChild(instruction);
      overlay.appendChild(closeBtn);
      
      const close = () => {
        overlay.remove();
        URL.revokeObjectURL(img.src);
        resolve();
      };
      
      closeBtn.addEventListener('click', close);
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          close();
        }
      });
      
      document.body.appendChild(overlay);
    }, 'image/png');
  });
}
