import { WebGLRenderer } from 'three';
import { BlockWorld } from './core/world';
import { sampleBuild } from './core/sample';
import { serialize, parseSave } from './core/save';
import { BlockType, Cell } from './core/types';
import { Tool, targetCell, Target } from './core/placement';
import { createBlockMaterials } from './scene/block-textures';
import { BlocksMesh } from './scene/blocks-mesh';
import { UnpickEffect } from './scene/unpick-effect';
import { createHud, Hud, HudHandlers } from './ui/hud';
import { startViewer, ModeHooks } from './modes/viewer';
import { startAr } from './modes/ar';

// DOM elements
const app = document.getElementById('app')!;
const overlay = document.getElementById('overlay')!;

// Renderer
const renderer = new WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
app.appendChild(renderer.domElement);

// Create world
const world = new BlockWorld();

// Create materials, blocks mesh, and unpick effect
const materials = createBlockMaterials(Math.random);
const blocks = new BlocksMesh(materials);
const unpickEffect = new UnpickEffect(materials);

// Content group holds blocks and unpick effect
const content = blocks.group;
content.add(unpickEffect.object);

// Create HUD
const hud = createHud(overlay, {
  onType: (t: BlockType) => {
    selectedType = t;
    hud.setType(t);
  },
  onTool: (tool: Tool) => {
    selectedTool = tool;
    hud.setTool(tool);
  },
  onUndo: () => {
    const result = world.undo();
    if (result === null) {
      hud.notice('Nothing to undo.');
    } else {
      blocks.sync(world.blocks());
      autoSave();
    }
  },
  onClear: () => {
    const removed = world.clear();
    if (removed > 0) {
      blocks.sync(world.blocks());
      autoSave();
      hud.notice('Cleared. Undo brings it back.');
    }
  },
  onSaveFile: () => {
    const blob = new Blob([serialize(world)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.download = 'hauntblock-build.json';
    a.href = url;
    a.click();
    URL.revokeObjectURL(url);
  },
  onOpenFile: (file: File) => {
    if (file.size > 200000) {
      hud.notice('That file is too big to be a Hauntblock build.');
      return;
    }
    file.text().then((text) => {
      const result = parseSave(text);
      if (result.ok) {
        const replaceResult = world.replaceAll(result.blocks);
        if (replaceResult === 'ok') {
          blocks.sync(world.blocks());
          autoSave();
        } else {
          hud.notice('That build has a broken block in it.');
        }
      } else {
        switch (result.reason) {
          case 'too-large':
            hud.notice('That file is too big to be a Hauntblock build.');
            break;
          case 'not-json':
          case 'wrong-app':
            hud.notice('That file is not a Hauntblock build.');
            break;
          case 'wrong-version':
            hud.notice('That build is from a different version of Hauntblock.');
            break;
          case 'bad-block':
            hud.notice('That build has a broken block in it.');
            break;
          case 'duplicate':
            hud.notice('That build has two blocks in the same place.');
            break;
          case 'too-many':
            hud.notice('That build has more than 3,000 blocks.');
            break;
        }
      }
    }).catch(() => {
      hud.notice('That file is not a Hauntblock build.');
    });
  },
  onStartAr: async () => {
    if (!navigator.xr) {
      hud.notice('Could not start AR. You can still explore without AR.');
      return;
    }
    try {
      const session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['anchors', 'dom-overlay', 'plane-detection', 'light-estimation'],
        domOverlay: { root: overlay },
      });

      // Stop viewer before starting AR
      stopViewer();

      hud.setMode('ar', arSupported);

      // Start AR mode
      await startAr(
        renderer,
        session,
        overlay,
        content,
        {
          isSolid: (c: Cell) => world.get(c) !== null,
          tool: () => selectedTool,
          onTap: handleTap,
          onFrame: (nowMs) => unpickEffect.update(nowMs),
          notice: (text) => hud.notice(text),
          bounds: viewerHooks.bounds,
        },
        () => {
          // On AR end
          hud.setMode('viewer', arSupported);
          startViewerMode();
        }
      );
    } catch {
      hud.notice('Could not start AR. You can still explore without AR.');
      hud.setMode('viewer', arSupported);
      startViewerMode();
    }
  },
  onExplore: () => {
    hud.setMode('viewer', arSupported);
  },
  onExitAr: () => {
    // The AR session will end and call onEnd which calls startViewerMode
    // We need to actually end the session
    if (currentSession) {
      currentSession.end();
    }
  },
});

// State
let selectedType: BlockType = 0;
let selectedTool: Tool = 'build';
let arSupported = false;
let stopViewer: () => void = () => {};
let currentSession: XRSession | null = null;

// Auto-save function
function autoSave(): void {
  try {
    localStorage.setItem('hauntblock.build.v1', serialize(world));
  } catch {
    hud.notice('Could not save on this device.');
  }
}

// Handle tap
function handleTap(target: Target): void {
  const cell = targetCell(selectedTool, target);
  if (cell === null) {
    return;
  }

  if (selectedTool === 'build') {
    const result = world.place(cell, selectedType);
    if (result === 'full') {
      hud.notice('The build is full (3,000 blocks)');
    } else if (result === 'outside') {
      hud.notice('That spot is outside the build area.');
    } else if (result === 'occupied') {
      hud.notice('Something is already there.');
    } else if (result === 'placed') {
      blocks.sync(world.blocks());
      autoSave();
    }
  } else {
    // unpick tool
    const t = world.get(cell);
    const result = world.remove(cell);
    if (result === 'removed') {
      blocks.sync(world.blocks());
      unpickEffect.start(cell, t!, performance.now());
      autoSave();
    }
  }
}

// ModeHooks for Play Anywhere
const viewerHooks: ModeHooks = {
  isSolid: (c: Cell) => world.get(c) !== null,
  tool: () => selectedTool,
  onTap: handleTap,
  onFrame: (nowMs) => unpickEffect.update(nowMs),
  notice: (text) => hud.notice(text),
  bounds: () => {
    const blocksList = world.blocks();
    if (blocksList.length === 0) return null;

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (const block of blocksList) {
      if (block.cell.x < minX) minX = block.cell.x;
      if (block.cell.y < minY) minY = block.cell.y;
      if (block.cell.z < minZ) minZ = block.cell.z;
      if (block.cell.x > maxX) maxX = block.cell.x;
      if (block.cell.y > maxY) maxY = block.cell.y;
      if (block.cell.z > maxZ) maxZ = block.cell.z;
    }

    // Convert cell coordinates to metre coordinates (0.1 m per cell)
    const BLOCK_SIZE = 0.1;
    return {
      min: { x: minX * BLOCK_SIZE, y: minY * BLOCK_SIZE, z: minZ * BLOCK_SIZE },
      max: { x: (maxX + 1) * BLOCK_SIZE, y: (maxY + 1) * BLOCK_SIZE, z: (maxZ + 1) * BLOCK_SIZE },
    };
  },
};

// Start Play Anywhere mode
function startViewerMode(): void {
  stopViewer = startViewer(renderer, content, viewerHooks);
}

// Load build at startup
function loadBuild(): void {
  try {
    const saved = localStorage.getItem('hauntblock.build.v1');
    if (saved) {
      const result = parseSave(saved);
      if (result.ok) {
        const replaceResult = world.replaceAll(result.blocks);
        if (replaceResult === 'ok') {
          blocks.sync(world.blocks());
          return;
        }
      }
      // Invalid save, load sample and show notice
      world.replaceAll(sampleBuild());
      blocks.sync(world.blocks());
      hud.notice('Your saved build could not be read, so here is the sample build.');
      return;
    }
  } catch {
    // Error reading, load sample
  }

  // No saved build or error, load sample
  world.replaceAll(sampleBuild());
  blocks.sync(world.blocks());
}

// Initialize
async function init(): Promise<void> {
  // Load saved build
  loadBuild();

  // Start Play Anywhere initially
  startViewerMode();

  // Check AR support
  if (navigator.xr) {
    try {
      arSupported = await navigator.xr.isSessionSupported('immersive-ar');
    } catch {
      arSupported = false;
    }
  } else {
    arSupported = false;
  }

  if (arSupported) {
    hud.setMode('start', true);
  } else {
    hud.setMode('viewer', false);
    hud.notice('AR is not available here. Live mode needs Chrome on an ARCore Android phone, over HTTPS.');
  }

  // Set initial HUD state
  hud.setType(selectedType);
  hud.setTool(selectedTool);
}

init();