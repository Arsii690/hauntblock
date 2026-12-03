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
}

export interface Hud {
  setType(t: BlockType): void;
  setTool(tool: Tool): void;
  setMode(mode: 'home' | 'viewer' | 'filter'): void;
  notice(text: string): void;
  setStartViewerCallback(callback: () => void): void;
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
let currentMode: 'home' | 'viewer' | 'filter' = 'home';
let clearConfirmTimeout: number | null = null;
let fileInput: HTMLInputElement | null = null;

// Filter state
let blockSize = 24;
let spook = 0.5;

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
    setMode(mode: 'home' | 'viewer' | 'filter'): void {
      setModeInternal(mode);
    },
    notice(text: string): void {
      notice.textContent = text;
    },
    setStartViewerCallback(callback: () => void): void {
      startViewerCallback = callback;
    },
  };

  function setModeInternal(mode: 'home' | 'viewer' | 'filter'): void {
    currentMode = mode;
    // Hide all panels first
    const homePanelEl = overlay.querySelector('.home-panel') as HTMLElement;
    const viewerPanelEl = overlay.querySelector('.viewer-panel') as HTMLElement;
    const filterPanelEl = overlay.querySelector('.filter-panel') as HTMLElement;

    if (homePanelEl) homePanelEl.style.display = 'none';
    if (viewerPanelEl) viewerPanelEl.style.display = 'none';
    if (filterPanelEl) filterPanelEl.style.display = 'none';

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

    const liveFilterButton = document.createElement('button');
    liveFilterButton.className = 'btn home-btn';
    liveFilterButton.textContent = 'Live filter';
    liveFilterButton.addEventListener('click', () => handlers.onLiveFilter());
    content.appendChild(liveFilterButton);

    const buildAnywhereButton = document.createElement('button');
    buildAnywhereButton.className = 'btn home-btn';
    buildAnywhereButton.textContent = 'Build anywhere';
    buildAnywhereButton.addEventListener('click', () => {
      handlers.onExplore();
    });
    content.appendChild(buildAnywhereButton);

    const photoWorldButton = document.createElement('button');
    photoWorldButton.className = 'btn home-btn disabled';
    photoWorldButton.textContent = 'Photo world, coming soon';
    photoWorldButton.disabled = true;
    content.appendChild(photoWorldButton);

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

    panel.appendChild(slidersContainer);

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
}