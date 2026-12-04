import { BlockType } from '../core/types';
import { Tool } from '../core/placement';
import './hud.css';

export interface HudHandlers {
  onType(t: BlockType): void;
  onTool(tool: Tool): void;
  onUndo(): void;
  onClear(): void;
  onSaveFile(): void;
  onOpenFile(file: File): void;
  onHome(): void;
  onLiveFilter(): void;
  onExplore(): void;
  onCapture(): void;
  onFlip(): void;
  onBlockSize(value: number): void;
  onSpook(value: number): void;
  onStitchStrength(value: number): void;
  onPhotoWorld(): void;
  onPhotoWorldCancel(): void;
  onPhotoChosen(source: Blob | File): void;
  onUseLastCapture(): void;
  onTiltToggle(enabled: boolean): void;
  onSavePicture(): void;
}

export interface Hud {
  setType(t: BlockType): void;
  setTool(tool: Tool): void;
  setMode(mode: 'home' | 'viewer' | 'filter' | 'photoWorld'): void;
  notice(text: string): void;
  setStartViewerCallback(callback: () => void): void;
  showPhotoInputPanel(): void;
  updateUseLastCaptureButton(hasCapture: boolean): void;
  getJoystickOutput(): { x: number; y: number };
  isRunPressed(): boolean;
  getTool(): Tool;
  getCurrentType(): BlockType;
}

interface BlockInfo {
  name: string;
  color: string;
}

const BLOCKS: BlockInfo[] = [
  { name: 'Wax', color: '#EBD3A8' },
  { name: 'Moss', color: '#4F7A6A' },
  { name: 'Plank', color: '#8A5A3B' },
  { name: 'Bone', color: '#E6DFD0' },
  { name: 'Lantern', color: '#F28C28' },
];

let currentType: BlockType = 0;
let currentTool: Tool = 'build';
let currentMode: 'home' | 'viewer' | 'filter' | 'photoWorld' = 'home';
let clearConfirmTimeout: number | null = null;
let fileInput: HTMLInputElement | null = null;
let photoInputPanel: HTMLElement | null = null;

// Filter state
let blockSize = 24;
let spook = 0.5;

// Joystick and movement state
let joyX = 0;
let joyY = 0;
let joyId: number | null = null;
let runPressed = false;

export function createHud(overlay: HTMLElement, handlers: HudHandlers): Hud {
  // Clear any existing content
  overlay.innerHTML = '';

  // Create aim element (only shown in AR mode)
  const aim = document.createElement('div');
  aim.id = 'aim';
  aim.setAttribute('aria-hidden', 'true');
  overlay.appendChild(aim);

  // Create notice line
  const notice = document.createElement('div');
  notice.id = 'notice';
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');
  overlay.appendChild(notice);

  // Create home panel
  const homePanel = createHomePanel(handlers);
  overlay.appendChild(homePanel);

  // Create viewer panel
  const viewerPanel = createViewerPanel(handlers);
  overlay.appendChild(viewerPanel);

  // Create filter panel
  const filterPanel = createFilterPanel(handlers);
  overlay.appendChild(filterPanel);

  // Create photo input panel
  photoInputPanel = createPhotoInputPanel(handlers);
  overlay.appendChild(photoInputPanel);

  // Create Photo world panel
  const photoWorldPanel = createPhotoWorldPanel(handlers);
  overlay.appendChild(photoWorldPanel);

  // Set up keyboard shortcuts (only outside filter mode)
  setupKeyboardShortcuts(handlers);

  // Set initial mode
  setModeInternal('home');

  // Helper to start viewer from HUD
  let startViewerCallback: (() => void) | null = null;

  return {
    setType(t: BlockType): void {
      currentType = t;
      updateTypeButtons();
    },
    setTool(tool: Tool): void {
      currentTool = tool;
      updateToolButton();
      if (currentMode === 'filter') {
        if (tool === 'unpick') {
          overlay.classList.add('unpick');
        } else {
          overlay.classList.remove('unpick');
        }
      }
    },
    setMode(mode: 'home' | 'viewer' | 'filter' | 'photoWorld'): void {
      setModeInternal(mode);
    },
    notice(text: string): void {
      notice.textContent = text;
    },
    setStartViewerCallback(callback: () => void): void {
      startViewerCallback = callback;
    },
    showPhotoInputPanel(): void {
      if (photoInputPanel) {
        // Hide other panels
        const homePanelEl = overlay.querySelector('.home-panel') as HTMLElement;
        const viewerPanelEl = overlay.querySelector('.viewer-panel') as HTMLElement;
        const filterPanelEl = overlay.querySelector('.filter-panel') as HTMLElement;
        if (homePanelEl) homePanelEl.style.display = 'none';
        if (viewerPanelEl) viewerPanelEl.style.display = 'none';
        if (filterPanelEl) filterPanelEl.style.display = 'none';
        photoInputPanel.style.display = 'flex';
      }
    },
    updateUseLastCaptureButton(hasCapture: boolean): void {
      const useLastBtn = overlay.querySelector('.use-last-btn') as HTMLButtonElement;
      if (useLastBtn) {
        if (hasCapture) {
          useLastBtn.disabled = false;
          useLastBtn.style.opacity = '1';
          useLastBtn.style.cursor = 'pointer';
        } else {
          useLastBtn.disabled = true;
          useLastBtn.style.opacity = '0.5';
          useLastBtn.style.cursor = 'not-allowed';
        }
      }
    },
    getJoystickOutput(): { x: number; y: number } {
      return { x: joyX, y: joyY };
    },
    isRunPressed(): boolean {
      return runPressed;
    },
    getTool(): Tool {
      return currentTool;
    },
    getCurrentType(): BlockType {
      return currentType;
    },
  };

  function setModeInternal(mode: 'home' | 'viewer' | 'filter' | 'photoWorld'): void {
    currentMode = mode;
    // Hide all panels first
    const homePanelEl = overlay.querySelector('.home-panel') as HTMLElement;
    const viewerPanelEl = overlay.querySelector('.viewer-panel') as HTMLElement;
    const filterPanelEl = overlay.querySelector('.filter-panel') as HTMLElement;
    const photoWorldPanelEl = overlay.querySelector('.photo-world-panel') as HTMLElement;

    if (homePanelEl) homePanelEl.style.display = 'none';
    if (viewerPanelEl) viewerPanelEl.style.display = 'none';
    if (filterPanelEl) filterPanelEl.style.display = 'none';
    if (photoWorldPanelEl) photoWorldPanelEl.style.display = 'none';
    if (photoInputPanel) photoInputPanel.style.display = 'none';

    aim.style.display = 'none';
    overlay.classList.remove('unpick');
    aim.classList.remove('unpick');

    switch (mode) {
      case 'home':
        if (homePanelEl) homePanelEl.style.display = 'flex';
        break;
      case 'viewer':
        if (viewerPanelEl) viewerPanelEl.style.display = 'flex';
        break;
      case 'filter':
        if (filterPanelEl) filterPanelEl.style.display = 'flex';
        break;
      case 'photoWorld':
        if (photoWorldPanelEl) photoWorldPanelEl.style.display = 'flex';
        break;
    }
  }

  function updateTypeButtons(): void {
    const shelves = overlay.querySelectorAll('.thread-shelf');
    shelves.forEach((shelf) => {
      const buttons = shelf.querySelectorAll('.type-btn');
      buttons.forEach((btn, index) => {
        const button = btn as HTMLButtonElement;
        if (index === currentType) {
          button.setAttribute('aria-pressed', 'true');
          button.classList.add('selected');
        } else {
          button.setAttribute('aria-pressed', 'false');
          button.classList.remove('selected');
        }
      });
    });
  }

  function updateToolButton(): void {
    const toolBtns = overlay.querySelectorAll('.tool-btn');
    toolBtns.forEach((btn) => {
      const toolBtn = btn as HTMLButtonElement;
      if (currentTool === 'unpick') {
        toolBtn.textContent = 'Unpick';
        toolBtn.classList.add('unpick');
      } else {
        toolBtn.textContent = 'Build';
        toolBtn.classList.remove('unpick');
      }
    });
  }

  function createHomePanel(handlers: HudHandlers): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'panel home-panel';

    const backdrop = document.createElement('div');
    backdrop.className = 'home-backdrop';
    panel.appendChild(backdrop);

    const content = document.createElement('div');
    content.className = 'home-content';

    const title = document.createElement('h1');
    title.className = 'home-title';
    title.textContent = 'Hauntblock';
    content.appendChild(title);

    const subtitle = document.createElement('p');
    subtitle.className = 'home-subtitle';
    subtitle.textContent = 'Your world, stitched into blocks.';
    content.appendChild(subtitle);

    const liveFilterButton = document.createElement('button');
    liveFilterButton.className = 'btn home-btn';
    liveFilterButton.textContent = 'Live filter';
    const liveFilterSub = document.createElement('span');
    liveFilterSub.className = 'btn-subtitle';
    liveFilterSub.textContent = 'Your camera, stitched live.';
    liveFilterButton.appendChild(liveFilterSub);
    liveFilterButton.addEventListener('click', () => handlers.onLiveFilter());
    content.appendChild(liveFilterButton);

    const buildAnywhereButton = document.createElement('button');
    buildAnywhereButton.className = 'btn home-btn';
    buildAnywhereButton.textContent = 'Build anywhere';
    const buildAnywhereSub = document.createElement('span');
    buildAnywhereSub.className = 'btn-subtitle';
    buildAnywhereSub.textContent = 'A cozy block sandbox.';
    buildAnywhereButton.appendChild(buildAnywhereSub);
    buildAnywhereButton.addEventListener('click', () => {
      handlers.onExplore();
    });
    content.appendChild(buildAnywhereButton);

    const photoWorldButton = document.createElement('button');
    photoWorldButton.className = 'btn home-btn';
    photoWorldButton.textContent = 'Photo world';
    const photoWorldSub = document.createElement('span');
    photoWorldSub.className = 'btn-subtitle';
    photoWorldSub.textContent = 'Walk inside a photo.';
    photoWorldButton.appendChild(photoWorldSub);
    photoWorldButton.addEventListener('click', () => handlers.onPhotoWorld());
    content.appendChild(photoWorldButton);

    const footer = document.createElement('div');
    footer.className = 'home-footer';

    const kiroLink = document.createElement('a');
    kiroLink.href = 'https://kiro.dev/';
    kiroLink.target = '_blank';
    kiroLink.rel = 'noopener';
    kiroLink.textContent = 'Made with Kiro';

    const middot = document.createTextNode(' \u00B7 ');

    const sourceLink = document.createElement('a');
    sourceLink.href = 'https://github.com/Arsii690/hauntblock';
    sourceLink.target = '_blank';
    sourceLink.rel = 'noopener';
    sourceLink.textContent = 'Source';

    footer.appendChild(kiroLink);
    footer.appendChild(middot);
    footer.appendChild(sourceLink);
    content.appendChild(footer);

    panel.appendChild(content);
    return panel;
  }

  function createViewerPanel(handlers: HudHandlers): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'panel viewer-panel';

    // Create hidden file input once and append to panel
    if (!fileInput) {
      fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = '.json,application/json';
      fileInput.style.display = 'none';
      fileInput.addEventListener('change', () => {
        if (fileInput && fileInput.files && fileInput.files.length > 0) {
          handlers.onOpenFile(fileInput.files[0]);
          fileInput.value = '';
        }
      });
    }
    panel.appendChild(fileInput);

    // Thread Shelf (type buttons)
    const shelf = document.createElement('div');
    shelf.className = 'thread-shelf';
    BLOCKS.forEach((block, index) => {
      const btn = document.createElement('button');
      btn.className = 'btn type-btn';
      btn.setAttribute('aria-label', block.name);
      btn.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');

      const swatch = document.createElement('div');
      swatch.className = 'type-swatch';
      swatch.style.backgroundColor = block.color;

      const label = document.createElement('span');
      label.className = 'type-label';
      label.textContent = block.name;

      btn.appendChild(swatch);
      btn.appendChild(label);

      btn.addEventListener('click', () => {
        handlers.onType(index as BlockType);
      });

      shelf.appendChild(btn);
    });
    panel.appendChild(shelf);

    // Control buttons row
    const controls = document.createElement('div');
    controls.className = 'controls-row';

    // Build/Unpick toggle
    const toolBtn = document.createElement('button');
    toolBtn.className = 'btn tool-btn';
    toolBtn.textContent = 'Build';
    toolBtn.addEventListener('click', () => {
      handlers.onTool(currentTool === 'build' ? 'unpick' : 'build');
    });
    controls.appendChild(toolBtn);

    // Undo
    const undoBtn = document.createElement('button');
    undoBtn.className = 'btn';
    undoBtn.textContent = 'Undo';
    undoBtn.addEventListener('click', () => handlers.onUndo());
    controls.appendChild(undoBtn);

    // Clear
    const clearBtn = document.createElement('button');
    clearBtn.className = 'btn clear-btn';
    clearBtn.textContent = 'Clear';
    let clearTaps = 0;
    clearBtn.addEventListener('click', () => {
      clearTaps++;
      if (clearTaps === 1) {
        clearBtn.textContent = 'Tap again to clear';
        clearConfirmTimeout = window.setTimeout(() => {
          clearTaps = 0;
          clearBtn.textContent = 'Clear';
        }, 3000);
      } else if (clearTaps === 2) {
        clearTaps = 0;
        if (clearConfirmTimeout !== null) {
          clearTimeout(clearConfirmTimeout);
          clearConfirmTimeout = null;
        }
        handlers.onClear();
        clearBtn.textContent = 'Clear';
      }
    });
    controls.appendChild(clearBtn);

    // Save file
    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn';
    saveBtn.textContent = 'Save file';
    saveBtn.addEventListener('click', () => handlers.onSaveFile());
    controls.appendChild(saveBtn);

    // Open file
    const openBtn = document.createElement('button');
    openBtn.className = 'btn';
    openBtn.textContent = 'Open file';
    openBtn.addEventListener('click', () => {
      if (fileInput) {
        fileInput.click();
      }
    });
    controls.appendChild(openBtn);

    panel.appendChild(controls);
    return panel;
  }

  function createFilterPanel(handlers: HudHandlers): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'panel filter-panel';

    // Control buttons row
    const controls = document.createElement('div');
    controls.className = 'controls-row filter-controls';

    // Home button
    const homeBtn = document.createElement('button');
    homeBtn.className = 'btn filter-btn';
    homeBtn.textContent = 'Home';
    homeBtn.addEventListener('click', () => handlers.onHome());
    controls.appendChild(homeBtn);

    // Capture button
    const captureBtn = document.createElement('button');
    captureBtn.className = 'btn filter-btn';
    captureBtn.textContent = 'Capture';
    captureBtn.addEventListener('click', () => handlers.onCapture());
    controls.appendChild(captureBtn);

    // Flip button
    const flipBtn = document.createElement('button');
    flipBtn.className = 'btn filter-btn';
    flipBtn.textContent = 'Flip';
    flipBtn.addEventListener('click', () => handlers.onFlip());
    controls.appendChild(flipBtn);

    panel.appendChild(controls);

    // Sliders container
    const slidersContainer = document.createElement('div');
    slidersContainer.className = 'filter-sliders';

    // Block size slider
    const blockSizeGroup = document.createElement('div');
    blockSizeGroup.className = 'slider-group';

    const blockSizeLabel = document.createElement('label');
    blockSizeLabel.className = 'slider-label';
    blockSizeLabel.textContent = 'Block size';
    blockSizeGroup.appendChild(blockSizeLabel);

    const blockSizeInput = document.createElement('input');
    blockSizeInput.type = 'range';
    blockSizeInput.className = 'slider-input';
    blockSizeInput.min = '8';
    blockSizeInput.max = '40';
    blockSizeInput.value = String(blockSize);
    blockSizeInput.addEventListener('input', () => {
      blockSize = parseInt(blockSizeInput.value, 10);
      handlers.onBlockSize(blockSize);
    });
    blockSizeGroup.appendChild(blockSizeInput);

    slidersContainer.appendChild(blockSizeGroup);

    // Spook slider
    const spookGroup = document.createElement('div');
    spookGroup.className = 'slider-group';

    const spookLabel = document.createElement('label');
    spookLabel.className = 'slider-label';
    spookLabel.textContent = 'Spook';
    spookGroup.appendChild(spookLabel);

    const spookInput = document.createElement('input');
    spookInput.type = 'range';
    spookInput.className = 'slider-input';
    spookInput.min = '0';
    spookInput.max = '100';
    spookInput.value = String(Math.round(spook * 100));
    spookInput.addEventListener('input', () => {
      spook = parseInt(spookInput.value, 10) / 100;
      handlers.onSpook(spook);
    });
    spookGroup.appendChild(spookInput);

    slidersContainer.appendChild(spookGroup);

    // Stitch strength slider
    const stitchGroup = document.createElement('div');
    stitchGroup.className = 'slider-group';

    const stitchLabel = document.createElement('label');
    stitchLabel.className = 'slider-label';
    stitchLabel.textContent = 'Stitches';
    stitchGroup.appendChild(stitchLabel);

    const stitchInput = document.createElement('input');
    stitchInput.type = 'range';
    stitchInput.className = 'slider-input';
    stitchInput.min = '0';
    stitchInput.max = '150';
    stitchInput.value = '100';
    stitchInput.addEventListener('input', () => {
      const stitchStrength = parseInt(stitchInput.value, 10) / 100;
      handlers.onStitchStrength(stitchStrength);
    });
    stitchGroup.appendChild(stitchInput);

    slidersContainer.appendChild(stitchGroup);

    panel.appendChild(slidersContainer);

    return panel;
  }

  function createPhotoInputPanel(handlers: HudHandlers): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'panel photo-input-panel';
    panel.style.display = 'none';

    const content = document.createElement('div');
    content.className = 'photo-input-content';

    // Title
    const title = document.createElement('h2');
    title.className = 'photo-input-title';
    title.textContent = 'Make a world from a photo';
    content.appendChild(title);

    // Take a photo button
    const takeLabel = document.createElement('label');
    takeLabel.className = 'btn home-btn photo-input-btn';
    takeLabel.textContent = 'Take a photo';
    
    const takeInput = document.createElement('input');
    takeInput.type = 'file';
    takeInput.accept = 'image/*';
    takeInput.setAttribute('capture', 'environment');
    takeInput.style.position = 'absolute';
    takeInput.style.width = '1px';
    takeInput.style.height = '1px';
    takeInput.style.opacity = '0';
    takeInput.style.pointerEvents = 'none';
    takeInput.addEventListener('change', () => {
      if (takeInput.files && takeInput.files.length > 0) {
        handlers.onPhotoChosen(takeInput.files[0]);
        takeInput.value = '';
      }
    });
    
    takeLabel.appendChild(takeInput);
    content.appendChild(takeLabel);

    // Choose a photo button
    const chooseLabel = document.createElement('label');
    chooseLabel.className = 'btn home-btn photo-input-btn';
    chooseLabel.textContent = 'Choose a photo';
    
    const chooseInput = document.createElement('input');
    chooseInput.type = 'file';
    chooseInput.accept = 'image/*';
    chooseInput.style.position = 'absolute';
    chooseInput.style.width = '1px';
    chooseInput.style.height = '1px';
    chooseInput.style.opacity = '0';
    chooseInput.style.pointerEvents = 'none';
    chooseInput.addEventListener('change', () => {
      if (chooseInput.files && chooseInput.files.length > 0) {
        handlers.onPhotoChosen(chooseInput.files[0]);
        chooseInput.value = '';
      }
    });
    
    chooseLabel.appendChild(chooseInput);
    content.appendChild(chooseLabel);

    // Use last capture button (initially disabled)
    const useLastBtn = document.createElement('button');
    useLastBtn.className = 'btn home-btn photo-input-btn use-last-btn';
    useLastBtn.textContent = 'Use last capture';
    useLastBtn.addEventListener('click', () => handlers.onUseLastCapture());
    content.appendChild(useLastBtn);

    // Close button in top right corner of panel
    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn photo-close-btn';
    closeBtn.setAttribute('aria-label', 'Close');
    
    const closeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    closeSvg.setAttribute('width', '16');
    closeSvg.setAttribute('height', '16');
    closeSvg.setAttribute('viewBox', '0 0 16 16');
    
    const line1 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line1.setAttribute('x1', '2');
    line1.setAttribute('y1', '2');
    line1.setAttribute('x2', '14');
    line1.setAttribute('y2', '14');
    line1.setAttribute('stroke', '#E6DFD0');
    line1.setAttribute('stroke-width', '2');
    
    const line2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line2.setAttribute('x1', '14');
    line2.setAttribute('y1', '2');
    line2.setAttribute('x2', '2');
    line2.setAttribute('y2', '14');
    line2.setAttribute('stroke', '#E6DFD0');
    line2.setAttribute('stroke-width', '2');
    
    closeSvg.appendChild(line1);
    closeSvg.appendChild(line2);
    closeBtn.appendChild(closeSvg);
    closeBtn.addEventListener('click', () => handlers.onPhotoWorldCancel());
    content.appendChild(closeBtn);

    panel.appendChild(content);
    return panel;
  }

  function setupKeyboardShortcuts(handlers: HudHandlers): void {
    document.addEventListener('keydown', (e) => {
      // Don't handle shortcuts in filter mode or when input is focused
      if (currentMode === 'filter') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const key = e.key;
      if (key >= '1' && key <= '5') {
        const typeIndex = parseInt(key, 10) - 1;
        handlers.onType(typeIndex as BlockType);
      }
    });
  }

  function createPhotoWorldPanel(handlers: HudHandlers): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'panel photo-world-panel';
    panel.style.display = 'none';

    // Joystick in bottom left
    const joystick = document.createElement('div');
    joystick.className = 'joystick-container';

    const ring = document.createElement('div');
    ring.className = 'joystick-ring';

    const stick = document.createElement('div');
    stick.className = 'joystick-stick';

    ring.appendChild(stick);
    joystick.appendChild(ring);

    const deadZone = 0.15;
    const ringRadius = 60;

    ring.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (joyId !== null) return;
      joyId = e.pointerId;
      ring.setPointerCapture(e.pointerId);
      stick.style.transition = 'none';
      updateStick(e.clientX, e.clientY);
    });

    ring.addEventListener('pointermove', (e: PointerEvent) => {
      if (e.pointerId !== joyId) return;
      updateStick(e.clientX, e.clientY);
    });

    const endJoy = (e: PointerEvent): void => {
      if (e.pointerId !== joyId) return;
      joyId = null;
      joyX = 0;
      joyY = 0;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      stick.style.transition = reducedMotion ? 'none' : 'transform 0.2s ease-out';
      stick.style.transform = 'translate(0, 0)';
    };

    ring.addEventListener('pointerup', endJoy);
    ring.addEventListener('pointercancel', endJoy);
    ring.addEventListener('lostpointercapture', endJoy);

    function updateStick(clientX: number, clientY: number): void {
      const rect = ring.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      let offsetX = clientX - centerX;
      let offsetY = clientY - centerY;
      const dist = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
      if (dist > ringRadius) {
        offsetX = (offsetX / dist) * ringRadius;
        offsetY = (offsetY / dist) * ringRadius;
      }
      stick.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
      const normDist = dist / ringRadius;
      if (normDist < deadZone) {
        joyX = 0;
        joyY = 0;
      } else {
        joyX = offsetX / ringRadius;
        joyY = offsetY / ringRadius;
      }
    }

    panel.appendChild(joystick);

    // Run button bottom left, to the right of joystick
    const runBtn = document.createElement('button');
    runBtn.className = 'btn run-btn';
    runBtn.textContent = 'Run';
    runBtn.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.button !== 0) return;
      runPressed = true;
      runBtn.setPointerCapture(e.pointerId);
    });
    const endRun = (): void => {
      runPressed = false;
    };
    runBtn.addEventListener('pointerup', endRun);
    runBtn.addEventListener('pointercancel', endRun);
    runBtn.addEventListener('lostpointercapture', endRun);
    panel.appendChild(runBtn);

    // Tilt to look toggle top right
    const tiltBtn = document.createElement('button');
    tiltBtn.className = 'btn tilt-btn';
    tiltBtn.textContent = 'Tilt to look';
    tiltBtn.setAttribute('aria-pressed', 'false');
    tiltBtn.addEventListener('click', () => {
      const pressed = tiltBtn.getAttribute('aria-pressed') === 'true';
      tiltBtn.setAttribute('aria-pressed', pressed ? 'false' : 'true');
      handlers.onTiltToggle(!pressed);
    });
    panel.appendChild(tiltBtn);

    // Thread Shelf at bottom
    const shelf = document.createElement('div');
    shelf.className = 'thread-shelf';
    BLOCKS.forEach((block, index) => {
      const btn = document.createElement('button');
      btn.className = 'btn type-btn';
      btn.setAttribute('aria-label', block.name);
      btn.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');

      const swatch = document.createElement('div');
      swatch.className = 'type-swatch';
      swatch.style.backgroundColor = block.color;

      const label = document.createElement('span');
      label.className = 'type-label';
      label.textContent = block.name;

      btn.appendChild(swatch);
      btn.appendChild(label);

      btn.addEventListener('click', () => {
        handlers.onType(index as BlockType);
      });

      shelf.appendChild(btn);
    });
    panel.appendChild(shelf);

    // Control buttons
    const controls = document.createElement('div');
    controls.className = 'controls-row';

    const toolBtn = document.createElement('button');
    toolBtn.className = 'btn tool-btn';
    toolBtn.textContent = 'Build';
    toolBtn.addEventListener('click', () => {
      handlers.onTool(currentTool === 'build' ? 'unpick' : 'build');
    });
    controls.appendChild(toolBtn);

    const undoBtn = document.createElement('button');
    undoBtn.className = 'btn';
    undoBtn.textContent = 'Undo';
    undoBtn.addEventListener('click', () => handlers.onUndo());
    controls.appendChild(undoBtn);

    const clearBtn = document.createElement('button');
    clearBtn.className = 'btn clear-btn';
    clearBtn.textContent = 'Clear';
    let clearTaps = 0;
    clearBtn.addEventListener('click', () => {
      clearTaps++;
      if (clearTaps === 1) {
        clearBtn.textContent = 'Tap again to clear';
        clearConfirmTimeout = window.setTimeout(() => {
          clearTaps = 0;
          clearBtn.textContent = 'Clear';
        }, 3000);
      } else if (clearTaps === 2) {
        clearTaps = 0;
        if (clearConfirmTimeout !== null) {
          clearTimeout(clearConfirmTimeout);
          clearConfirmTimeout = null;
        }
        handlers.onClear();
        clearBtn.textContent = 'Clear';
      }
    });
    controls.appendChild(clearBtn);

    const savePictureBtn = document.createElement('button');
    savePictureBtn.className = 'btn';
    savePictureBtn.textContent = 'Save picture';
    savePictureBtn.addEventListener('click', () => handlers.onSavePicture());
    controls.appendChild(savePictureBtn);

    const homeBtn = document.createElement('button');
    homeBtn.className = 'btn';
    homeBtn.textContent = 'Home';
    homeBtn.addEventListener('click', () => handlers.onHome());
    controls.appendChild(homeBtn);

    panel.appendChild(controls);

    return panel;
  }
}