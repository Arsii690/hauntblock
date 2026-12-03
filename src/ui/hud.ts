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
  onStartAr(): void;
  onExplore(): void;
  onExitAr(): void;
}

export interface Hud {
  setType(t: BlockType): void;
  setTool(tool: Tool): void;
  setMode(mode: 'start' | 'viewer' | 'ar', arSupported: boolean): void;
  notice(text: string): void;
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
let currentMode: 'start' | 'viewer' | 'ar' = 'start';
let clearConfirmTimeout: number | null = null;
let fileInput: HTMLInputElement | null = null;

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

  // Create start panel
  const startPanel = createStartPanel(handlers);
  overlay.appendChild(startPanel);

  // Create viewer panel
  const viewerPanel = createViewerPanel(handlers);
  overlay.appendChild(viewerPanel);

  // Create AR panel
  const arPanel = createArPanel(handlers);
  overlay.appendChild(arPanel);

  // Set up keyboard shortcuts (only outside AR mode)
  setupKeyboardShortcuts(handlers);

  // Set initial mode
  setModeInternal('start', false);

  return {
    setType(t: BlockType): void {
      currentType = t;
      updateTypeButtons();
    },
    setTool(tool: Tool): void {
      currentTool = tool;
      updateToolButton();
      if (currentMode === 'ar') {
        if (tool === 'unpick') {
          overlay.classList.add('unpick');
          aim.classList.add('unpick');
        } else {
          overlay.classList.remove('unpick');
          aim.classList.remove('unpick');
        }
      }
    },
    setMode(mode: 'start' | 'viewer' | 'ar', arSupported: boolean): void {
      setModeInternal(mode, arSupported);
    },
    notice(text: string): void {
      notice.textContent = text;
    },
  };

  function setModeInternal(mode: 'start' | 'viewer' | 'ar', arSupported: boolean): void {
    currentMode = mode;
    startPanel.style.display = 'none';
    viewerPanel.style.display = 'none';
    arPanel.style.display = 'none';
    aim.style.display = 'none';
    overlay.classList.remove('unpick');
    aim.classList.remove('unpick');

    switch (mode) {
      case 'start':
        startPanel.style.display = 'flex';
        // Show/hide AR button based on support
        const arButton = startPanel.querySelector('.start-ar-btn') as HTMLButtonElement;
        if (arButton) {
          arButton.style.display = arSupported ? 'block' : 'none';
        }
        break;
      case 'viewer':
        viewerPanel.style.display = 'flex';
        break;
      case 'ar':
        arPanel.style.display = 'flex';
        aim.style.display = 'block';
        if (currentTool === 'unpick') {
          overlay.classList.add('unpick');
          aim.classList.add('unpick');
        }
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

  function createStartPanel(handlers: HudHandlers): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'panel start-panel';

    const backdrop = document.createElement('div');
    backdrop.className = 'start-backdrop';
    panel.appendChild(backdrop);

    const content = document.createElement('div');
    content.className = 'start-content';

    const title = document.createElement('h1');
    title.className = 'start-title';
    title.textContent = 'Hauntblock';
    content.appendChild(title);

    const arButton = document.createElement('button');
    arButton.className = 'btn start-ar-btn';
    arButton.textContent = 'Build in your room';
    arButton.addEventListener('click', () => handlers.onStartAr());
    content.appendChild(arButton);

    const exploreButton = document.createElement('button');
    exploreButton.className = 'btn';
    exploreButton.textContent = 'Explore without AR';
    exploreButton.addEventListener('click', () => handlers.onExplore());
    content.appendChild(exploreButton);

    const reminder = document.createElement('p');
    reminder.className = 'start-reminder';
    reminder.textContent = 'Stay aware of your surroundings while you build.';
    content.appendChild(reminder);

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

  function createArPanel(handlers: HudHandlers): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'panel ar-panel';

    // Thread Shelf (type buttons) - same as viewer but AR version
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

    // Exit AR
    const exitBtn = document.createElement('button');
    exitBtn.className = 'btn exit-ar-btn';
    exitBtn.textContent = 'Exit AR';
    exitBtn.addEventListener('click', () => handlers.onExitAr());
    controls.appendChild(exitBtn);

    panel.appendChild(controls);
    return panel;
  }

  function setupKeyboardShortcuts(handlers: HudHandlers): void {
    document.addEventListener('keydown', (e) => {
      // Don't handle shortcuts in AR mode or when input is focused
      if (currentMode === 'ar') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const key = e.key;
      if (key >= '1' && key <= '5') {
        const typeIndex = parseInt(key, 10) - 1;
        handlers.onType(typeIndex as BlockType);
      }
    });
  }
}