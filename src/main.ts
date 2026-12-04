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
import { startFilter, FilterHooks, setBlockSize, setSpook, setStitchStrength, captureImage, flipCamera, getLastCapture } from './modes/live-filter';
import { startPhotoWorld, PhotoWorldHooks } from './modes/photo-world';
import { createAttractScene, AttractScene } from './scene/attract-scene';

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
let hudHandlers: HudHandlers;

const hud = createHud(overlay, hudHandlers = {
  onType: (t: BlockType) => {
    selectedType = t;
    hud.setType(t);
  },
  onTool: (tool: Tool) => {
    selectedTool = tool;
    hud.setTool(tool);
  },
  onUndo: () => {
    // Check if we're in photo world mode
    if ((window as unknown as { _photoWorldOnUndo?: () => void })._photoWorldOnUndo) {
      const handler = (window as unknown as { _photoWorldOnUndo?: () => void })._photoWorldOnUndo;
      if (handler) {
        handler();
        return;
      }
    }
    
    const result = world.undo();
    if (result === null) {
      hud.notice('Nothing to undo.');
    } else {
      blocks.sync(world.blocks());
      autoSave();
    }
  },
  onClear: () => {
    // Check if we're in photo world mode
    if ((window as unknown as { _photoWorldOnClear?: () => void })._photoWorldOnClear) {
      const handler = (window as unknown as { _photoWorldOnClear?: () => void })._photoWorldOnClear;
      if (handler) {
        handler();
        return;
      }
    }
    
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
  onHome: () => {
    // Stop photo world if running
    if (stopPhotoWorld) {
      stopPhotoWorld();
      stopPhotoWorld = null;
    }
    // Stop the filter if it's running
    if (stopFilter) {
      stopFilter();
      stopFilter = null;
    }
    // Stop viewer
    stopViewer();
    hud.setMode('home');
    attractScene.start();
  },
  onExplore: () => {
    // Stop filter if running
    if (stopFilter) {
      stopFilter();
      stopFilter = null;
    }
    // Stop attract scene
    attractScene.stop();
    // Start viewer
    hud.setMode('viewer');
    startViewerMode();
  },
  onLiveFilter: async () => {
    // Stop viewer first
    stopViewer();
    // Stop attract scene
    attractScene.stop();

    // Check for HTTPS or localhost
    const isHttps = location.protocol === 'https:';
    const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

    if (!isHttps && !isLocalhost) {
      hud.notice('Camera needs HTTPS');
      hud.setMode('home');
      return;
    }

    // Try to get camera
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      hud.setMode('filter');

      const filterHooks: FilterHooks = {
        notice: (text: string) => hud.notice(text),
        onHome: () => {
          if (stopFilter) {
            stopFilter();
            stopFilter = null;
          }
          hud.setMode('home');
        },
      };

      stopFilter = startFilter(renderer, overlay, filterHooks, stream);
    } catch (err) {
      console.error('Live filter start error:', err);
      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError') {
          hud.notice('Camera permission denied');
        } else if (err.name === 'NotFoundError') {
          hud.notice('No camera found');
        } else if (err.name === 'NotSupportedError') {
          hud.notice('Camera needs HTTPS');
        } else {
          hud.notice('Could not start the camera');
        }
      } else {
        hud.notice('Could not start the camera');
      }
      hud.setMode('home');
    }
  },
  onCapture: () => {
    if (stopFilter) {
      captureImage(renderer, hud.notice);
    }
  },
  onFlip: async () => {
    if (stopFilter) {
      const newStream = await flipCamera();
      if (newStream) {
        // Update hooks with new stream info if needed
      }
    }
  },
  onBlockSize: (value: number) => {
    setBlockSize(value);
  },
  onSpook: (value: number) => {
    setSpook(value);
  },
  onStitchStrength: (value: number) => {
    setStitchStrength(value);
  },
  onPhotoWorld: () => {
    // Update the "Use last capture" button based on whether there's a capture
    const hasCapture = getLastCapture() !== null;
    hud.updateUseLastCaptureButton(hasCapture);
    hud.showPhotoInputPanel();
  },
  onPhotoWorldCancel: () => {
    hud.setMode('home');
  },
  onPhotoChosen: async (source: Blob | File) => {
    try {
      // Decode the image with createImageBitmap
      const bitmap = await createImageBitmap(source);
      
      // Compute target size (limit long side to 1024 px)
      const longSide = Math.max(bitmap.width, bitmap.height);
      const scale = longSide > 1024 ? 1024 / longSide : 1;
      const targetW = Math.round(bitmap.width * scale);
      const targetH = Math.round(bitmap.height * scale);
      
      // Create a canvas and draw the bitmap scaled
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        hud.notice('Could not open that photo.');
        bitmap.close();
        return;
      }
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      
      // Get image data
      const imageData = ctx.getImageData(0, 0, targetW, targetH);
      
      // Create a new bitmap from the canvas
      const finalBitmap = await createImageBitmap(canvas);
      
      // Close the original bitmap
      bitmap.close();
      
      // Hide the panel
      hud.setMode('photoWorld');
      
      // Start photo world
      const photoWorldHooks: PhotoWorldHooks = {
        notice: (text: string) => hud.notice(text),
        onHome: () => {
          if (stopPhotoWorld) {
            stopPhotoWorld();
            stopPhotoWorld = null;
          }
          hud.setMode('home');
        },
      };
      
      stopPhotoWorld = startPhotoWorld(renderer, overlay, finalBitmap, imageData, photoWorldHooks, hud);
    } catch (err) {
      console.error('Photo decode error:', err);
      hud.notice('Could not open that photo.');
    }
  },
  onUseLastCapture: () => {
    const capture = getLastCapture();
    if (capture === null) {
      return; // Button should be disabled
    }
    // Call onPhotoChosen with the capture blob
    hudHandlers.onPhotoChosen(capture);
  },
  onTiltToggle: (enabled: boolean) => {
    // This is called by the HUD; the actual logic is in photo-world.ts
    const handler = (window as unknown as { _photoWorldOnTiltToggle?: (enabled: boolean) => void })._photoWorldOnTiltToggle;
    if (handler) {
      handler(enabled);
    }
  },
  onSavePicture: () => {
    // Check if we're in photo world mode
    const handler = (window as unknown as { _photoWorldOnSavePicture?: () => void })._photoWorldOnSavePicture;
    if (handler) {
      handler();
      return;
    }
    
    // Fallback for other modes
    renderer.domElement.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.download = 'hauntblock-world.png';
      a.href = url;
      a.click();
      URL.revokeObjectURL(url);
    });
  },
});

// Create attract scene
const attractScene = createAttractScene(renderer);

// State
let selectedType: BlockType = 0;
let selectedTool: Tool = 'build';
let stopViewer: () => void = () => {};
let stopFilter: (() => void) | null = null;
let stopPhotoWorld: (() => void) | null = null;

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

  // Show the home screen initially
  hud.setMode('home');
  attractScene.start();

  // Set initial HUD state
  hud.setType(selectedType);
  hud.setTool(selectedTool);
}

init();