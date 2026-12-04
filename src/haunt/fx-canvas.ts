// FX canvas for 2D effects (ward cursors, portals) on top of the camera
// Rendered as a full screen transparent quad in pass 1 after camera, before 3D

import * as THREE from 'three';
import type { Detection } from '@mediapipe/tasks-vision';
import * as synth from './synth';
import {
  videoToScreen,
  screenToWorld,
  worldHeightForPixels,
  findBrightBlob,
  materialForColor,
} from './space';
import { buildVoxel } from './voxel';
import {
  jackOLantern,
  potion,
  cauldron,
  spellbook,
  crackedClock,
  creepyPlush,
  thornBush,
} from './models';
import type { AudioEngine } from './audio';

interface PropInstance {
  model: THREE.Group;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetScale: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentScale: number;
  opacity: number;
  fadeState: 'in' | 'visible' | 'out';
  fadeStartTime: number;
  lastSeenTime: number;
}

interface Portal {
  x: number;
  y: number;
  spawnTime: number;
  state: 'opening' | 'open' | 'closing';
  cells: Array<{ x: number; y: number; dist: number }>;
  creatureEmergeTime: number;
  creatureEmerged: boolean;
}

interface DebrisCube {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  spawnTime: number;
}

export function createFxCanvas(
  screenW: number,
  screenH: number,
  scene: THREE.Scene,
  camera: THREE.Camera,
  video: HTMLVideoElement,
  audio: AudioEngine | null,
  onSpawnCreature?: (portalWorldPos: THREE.Vector3) => void
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  clear: () => void;
  update: (
    nowMs: number,
    detections: Detection[],
    videoW: number,
    videoH: number,
    mirror: boolean
  ) => void;
  openPortal: (screenX: number, screenY: number) => void;
  autoSpawnPortal: (taken: Array<{ x: number; y: number }>) => boolean;
  getOpenPortals: () => Array<{ x: number; y: number }>;
  cleanup: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = screenW;
  canvas.height = screenH;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  // Props tracking
  const props = new Map<string, PropInstance>();
  const MAX_PROPS = 4;

  // Lantern tracking
  let lanternProp: PropInstance | null = null;
  let lastLanternCheck = 0;
  let lastLanternIgnite = -Infinity;
  const lanternCanvas = document.createElement('canvas');
  lanternCanvas.width = 64;
  const lanternCtx = lanternCanvas.getContext('2d', { willReadFrequently: true })!;

  // Portals
  const portals: Portal[] = [];
  const MAX_PORTALS = 20; // Increased to allow many spawned portals
  let firstPortal = true;

  // S6: Party decor animation state
  let lanternSwing = 0;
  let fogDrift = 0;

  function clear() {
    ctx.clearRect(0, 0, screenW, screenH);
  }

  function updateProps(nowMs: number, detections: Detection[], videoW: number, videoH: number, mirror: boolean) {
    const categoryMap: Record<string, () => any[]> = {
      'potted plant': thornBush,
      'bottle': potion,
      'wine glass': potion,
      'cup': cauldron,
      'book': spellbook,
      'clock': crackedClock,
      'teddy bear': creepyPlush,
    };

    const activeCats = new Set<string>();

    for (const detection of detections) {
      const cat = detection.categories[0].categoryName;
      if (!categoryMap[cat]) continue;

      const bbox = detection.boundingBox!;
      const centerX = (bbox.originX + bbox.width / 2) / videoW;
      const centerY = (bbox.originY + bbox.height / 2) / videoH;

      const screenPos = videoToScreen(centerX, centerY, videoW, videoH, screenW, screenH, mirror);
      const bboxScreenH = (bbox.height / videoH) * screenH;
      const propHeight = bboxScreenH * 0.95;

      const worldPos = screenToWorld(screenPos.x, screenPos.y, 2.5, screenW, screenH, 75);
      const worldHeight = worldHeightForPixels(propHeight, 2.5, screenH, 75);

      let prop = props.get(cat);
      if (!prop && props.size < MAX_PROPS) {
        const model = buildVoxel(categoryMap[cat]() as any);
        scene.add(model);
        prop = {
          model,
          targetX: worldPos.x,
          targetY: worldPos.y,
          targetZ: worldPos.z,
          targetScale: worldHeight,
          currentX: worldPos.x,
          currentY: worldPos.y,
          currentZ: worldPos.z,
          currentScale: worldHeight,
          opacity: 0,
          fadeState: 'in',
          fadeStartTime: nowMs,
          lastSeenTime: nowMs,
        };
        props.set(cat, prop);
      }

      if (prop) {
        prop.targetX = worldPos.x;
        prop.targetY = worldPos.y;
        prop.targetZ = worldPos.z;
        prop.targetScale = worldHeight;
        prop.lastSeenTime = nowMs;
        activeCats.add(cat);
      }
    }

    // Update all props
    const lerp = 0.25;
    for (const [cat, prop] of props.entries()) {
      prop.currentX += (prop.targetX - prop.currentX) * lerp;
      prop.currentY += (prop.targetY - prop.currentY) * lerp;
      prop.currentZ += (prop.targetZ - prop.currentZ) * lerp;
      prop.currentScale += (prop.targetScale - prop.currentScale) * lerp;

      prop.model.position.set(prop.currentX, prop.currentY, prop.currentZ);
      prop.model.scale.setScalar(prop.currentScale);

      // Fade logic
      const timeSinceLastSeen = nowMs - prop.lastSeenTime;

      if (prop.fadeState === 'in') {
        const elapsed = nowMs - prop.fadeStartTime;
        prop.opacity = Math.min(1, elapsed / 250);
        if (prop.opacity >= 1) {
          prop.fadeState = 'visible';
        }
      } else if (prop.fadeState === 'visible' && timeSinceLastSeen > 600) {
        prop.fadeState = 'out';
        prop.fadeStartTime = nowMs;
      } else if (prop.fadeState === 'out') {
        const elapsed = nowMs - prop.fadeStartTime;
        prop.opacity = Math.max(0, 1 - elapsed / 250);
      }

      prop.model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const mat = child.material as THREE.MeshStandardMaterial;
          mat.transparent = true;
          mat.opacity = prop.opacity;
        }
      });

      // Remove if faded out
      if (prop.fadeState === 'out' && prop.opacity === 0) {
        scene.remove(prop.model);
        props.delete(cat);
      }
    }
  }

  function updateLantern(nowMs: number, videoW: number, videoH: number, mirror: boolean) {
    if (nowMs - lastLanternCheck < 250) return;
    lastLanternCheck = nowMs;

    // Draw video into small canvas
    const aspect = videoW / videoH;
    lanternCanvas.height = Math.round(64 / aspect);
    lanternCtx.drawImage(video, 0, 0, 64, lanternCanvas.height);

    // Compute luma
    const imgData = lanternCtx.getImageData(0, 0, 64, lanternCanvas.height);
    const luma = new Uint8Array(64 * lanternCanvas.height);
    for (let i = 0; i < luma.length; i++) {
      const r = imgData.data[i * 4];
      const g = imgData.data[i * 4 + 1];
      const b = imgData.data[i * 4 + 2];
      luma[i] = Math.floor(0.299 * r + 0.587 * g + 0.114 * b);
    }

    const blob = findBrightBlob(luma, 64, lanternCanvas.height);

    if (blob) {
      const blobSizePx = Math.max(blob.w * screenW, blob.h * screenH);
      const lanternSize = Math.max(60, blobSizePx * 1.8);

      const screenPos = videoToScreen(blob.cx, blob.cy, videoW, videoH, screenW, screenH, mirror);
      const worldPos = screenToWorld(screenPos.x, screenPos.y, 2.5, screenW, screenH, 75);
      const worldHeight = worldHeightForPixels(lanternSize, 2.5, screenH, 75);

      if (!lanternProp) {
        const model = buildVoxel(jackOLantern());
        scene.add(model);
        lanternProp = {
          model,
          targetX: worldPos.x,
          targetY: worldPos.y,
          targetZ: worldPos.z,
          targetScale: worldHeight,
          currentX: worldPos.x,
          currentY: worldPos.y,
          currentZ: worldPos.z,
          currentScale: worldHeight,
          opacity: 0,
          fadeState: 'in',
          fadeStartTime: nowMs,
          lastSeenTime: nowMs,
        };

        // Play ignite sound
        if (audio && nowMs - lastLanternIgnite > 20000) {
          audio.playLanternIgnite?.();
          lastLanternIgnite = nowMs;
        }
      } else {
        lanternProp.targetX = worldPos.x;
        lanternProp.targetY = worldPos.y;
        lanternProp.targetZ = worldPos.z;
        lanternProp.targetScale = worldHeight;
        lanternProp.lastSeenTime = nowMs;
      }
    }

    // Update lantern prop
    if (lanternProp) {
      const lerp = 0.25;
      lanternProp.currentX += (lanternProp.targetX - lanternProp.currentX) * lerp;
      lanternProp.currentY += (lanternProp.targetY - lanternProp.currentY) * lerp;
      lanternProp.currentZ += (lanternProp.targetZ - lanternProp.currentZ) * lerp;
      lanternProp.currentScale += (lanternProp.targetScale - lanternProp.currentScale) * lerp;

      lanternProp.model.position.set(lanternProp.currentX, lanternProp.currentY, lanternProp.currentZ);
      lanternProp.model.scale.setScalar(lanternProp.currentScale);

      const timeSinceLastSeen = nowMs - lanternProp.lastSeenTime;

      if (lanternProp.fadeState === 'in') {
        const elapsed = nowMs - lanternProp.fadeStartTime;
        lanternProp.opacity = Math.min(1, elapsed / 250);
        if (lanternProp.opacity >= 1) {
          lanternProp.fadeState = 'visible';
        }
      } else if (lanternProp.fadeState === 'visible' && timeSinceLastSeen > 600) {
        lanternProp.fadeState = 'out';
        lanternProp.fadeStartTime = nowMs;
      } else if (lanternProp.fadeState === 'out') {
        const elapsed = nowMs - lanternProp.fadeStartTime;
        lanternProp.opacity = Math.max(0, 1 - elapsed / 250);
      }

      lanternProp.model.traverse((child) => {
        if (child instanceof THREE.Mesh && lanternProp) {
          const mat = child.material as THREE.MeshStandardMaterial;
          mat.transparent = true;
          mat.opacity = lanternProp.opacity;
        }
      });

      if (lanternProp.fadeState === 'out' && lanternProp.opacity === 0) {
        scene.remove(lanternProp.model);
        lanternProp = null;
      }
    }
  }

  function drawPortals(nowMs: number) {
    for (let i = portals.length - 1; i >= 0; i--) {
      const portal = portals[i];
      const age = nowMs - portal.spawnTime;

      if (portal.state === 'opening') {
        if (age > 350) {
          portal.state = 'open';
        }
      } else if (portal.state === 'open') {
        // Creature emerges 300 ms after portal opens
        if (!portal.creatureEmerged && age > 650 && onSpawnCreature) {
          // screenToWorld at depth 3.5 m
          const fovRad = (75 * Math.PI) / 180;
          const halfH = 3.5 * Math.tan(fovRad / 2);
          const halfW = halfH * (screenW / screenH);

          const nx = (portal.x / screenW) * 2 - 1;
          const ny = -((portal.y / screenH) * 2 - 1);

          const worldX = nx * halfW;
          const worldY = ny * halfH;
          const worldZ = -3.5;

          const portalWorldPos = new THREE.Vector3(worldX, worldY, worldZ);
          onSpawnCreature(portalWorldPos);
          portal.creatureEmerged = true;
        }

        // Portal starts closing 400 ms after creature emerges
        if (portal.creatureEmerged && age > 1050) {
          portal.state = 'closing';
        }
      } else if (portal.state === 'closing' && age > 1450) {
        // Remove portal
        portals.splice(i, 1);
        continue;
      }

      // Draw portal
      const radius = 22;
      const cellsToShow = portal.state === 'opening'
        ? Math.floor((age / 350) * portal.cells.length)
        : portal.state === 'closing'
          ? Math.floor(((1450 - age) / 400) * portal.cells.length)
          : portal.cells.length;

      // Swirl gradient
      const angle = (nowMs / 1000) * Math.PI * 2;
      const gradient = ctx.createRadialGradient(portal.x, portal.y, 0, portal.x, portal.y, radius * 2);
      gradient.addColorStop(0, '#2b0a4a');
      gradient.addColorStop(1, '#8a4dff');
      ctx.fillStyle = gradient;

      for (let j = 0; j < cellsToShow; j++) {
        const cell = portal.cells[j];
        ctx.fillRect(cell.x, cell.y, 2, 2);
      }

      // Rim 2 px #c9a6ff
      ctx.fillStyle = '#c9a6ff';
      for (const cell of portal.cells.slice(0, cellsToShow)) {
        const dist = Math.hypot(cell.x + 1 - portal.x, cell.y + 1 - portal.y);
        if (dist > (radius - 2) && dist < radius) {
          ctx.fillRect(cell.x, cell.y, 2, 2);
        }
      }

      // Rising sparks #d9c2ff
      for (let j = 0; j < 8; j++) {
        const sparkAngle = angle + (j / 8) * Math.PI * 2;
        const sparkDist = 10 + Math.sin(nowMs / 300 + j) * 8;
        const sparkY = portal.y - sparkDist - (nowMs % 1000) / 50;
        const px = portal.x + Math.cos(sparkAngle) * (radius * 0.5);
        ctx.fillStyle = '#d9c2ff';
        ctx.fillRect(Math.floor(px / 2) * 2, Math.floor(sparkY / 2) * 2, 2, 2);
      }
    }
  }

  function openPortal(screenX: number, screenY: number) {
    if (portals.length >= MAX_PORTALS) {
      portals.shift();
    }

    const radius = 22;
    const cells: Array<{ x: number; y: number; dist: number }> = [];

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const cellX = Math.floor(screenX / 2) * 2 + dx * 2;
        const cellY = Math.floor(screenY / 2) * 2 + dy * 2;
        const dist = Math.hypot(dx, dy);
        const noise = (Math.sin(dx * 1.5) * Math.cos(dy * 1.5)) * 1.5;
        if (dist < radius + noise) {
          cells.push({ x: cellX, y: cellY, dist });
        }
      }
    }

    cells.sort((a, b) => a.dist - b.dist);

    portals.push({
      x: screenX,
      y: screenY,
      spawnTime: performance.now(),
      state: 'opening',
      cells,
      creatureEmergeTime: 0,
      creatureEmerged: false,
    });

    // Play sound
    if (firstPortal && synth) {
      synth.sfx.holeOpen();
      firstPortal = false;
    } else if (synth) {
      synth.sfx.spawn();
    }
  }

  function autoSpawnPortal(taken: Array<{ x: number; y: number }>): boolean {
    // Try to pick a valid position
    const minX = screenW * 0.15;
    const maxX = screenW * 0.85;
    const minY = screenH * 0.18;
    const maxY = screenH * 0.70;
    const minDist = 90;

    for (let attempt = 0; attempt < 20; attempt++) {
      const x = minX + Math.random() * (maxX - minX);
      const y = minY + Math.random() * (maxY - minY);

      // Check distance from all taken points
      let valid = true;
      for (const point of taken) {
        const dist = Math.hypot(x - point.x, y - point.y);
        if (dist < minDist) {
          valid = false;
          break;
        }
      }

      if (valid) {
        openPortal(x, y);
        return true;
      }
    }

    return false;
  }

  function getOpenPortals(): Array<{ x: number; y: number }> {
    return portals.map((p) => ({ x: p.x, y: p.y }));
  }

  function drawS6Decor(nowMs: number) {
    const time = nowMs / 1000;

    // Q4: Party lanterns along top edge, within top 28px
    lanternSwing = Math.sin(time * 1.5) * 10;
    const lanternY = 20; // Keep within 28px
    const lanternColors = ['#ff7a1a', '#8a4dff', '#7dff9a'];
    const lanternCount = Math.floor(screenW / 80);
    
    for (let i = 0; i < lanternCount; i++) {
      const x = 40 + i * 80 + lanternSwing;
      const color = lanternColors[i % 3];
      
      // String
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(x - 1, 10, 2, lanternY - 10);
      
      // Lantern body
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x - 6, lanternY, 12, 16);
      ctx.fillRect(x - 4, lanternY - 2, 8, 2);
      ctx.fillRect(x - 4, lanternY + 16, 8, 2);
      ctx.globalAlpha = 1;
    }

    // S6: Cobwebs in top corners
    ctx.fillStyle = '#d9d9d9';
    ctx.globalAlpha = 0.7;
    
    // Left corner
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(10 + i * 8, 10 + i * 6, 2, 2);
      ctx.fillRect(10, 10 + i * 8, i * 8, 2);
    }
    
    // Right corner
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(screenW - 10 - i * 8, 10 + i * 6, 2, 2);
      ctx.fillRect(screenW - 10 - i * 8, 10 + i * 8, i * 8, 2);
    }
    
    ctx.globalAlpha = 1;

    // Q4: Violet fog along bottom 10% with max opacity 0.35
    const fogHeight = screenH * 0.10;
    const fogY = screenH - fogHeight;
    fogDrift += 0.5;
    
    ctx.fillStyle = '#6a4dff';
    ctx.globalAlpha = 0.3;
    
    for (let x = 0; x < screenW; x += 20) {
      const offset = Math.sin((x + fogDrift) * 0.05) * 10;
      const h = fogHeight + offset;
      ctx.fillRect(x, screenH - h, 20, h);
    }
    
    ctx.globalAlpha = 1;

    // S6: Falling embers and leaves
    const particleCount = 15;
    for (let i = 0; i < particleCount; i++) {
      const phase = (time * 0.3 + i / particleCount) % 1;
      const x = (i * 73 + Math.sin(time + i) * 20) % screenW;
      const y = phase * screenH;
      
      if (i % 2 === 0) {
        // Ember (orange pixel)
        ctx.fillStyle = '#ff7a1a';
        ctx.fillRect(x, y, 2, 2);
      } else {
        // Leaf (brown small)
        ctx.fillStyle = '#8a5a2b';
        ctx.fillRect(x, y, 3, 2);
      }
    }
  }

  function update(
    nowMs: number,
    detections: Detection[],
    videoW: number,
    videoH: number,
    mirror: boolean
  ) {
    clear();

    // S6: Draw party decor first (behind everything)
    drawS6Decor(nowMs);

    // Update props
    updateProps(nowMs, detections, videoW, videoH, mirror);

    // Update lantern
    updateLantern(nowMs, videoW, videoH, mirror);

    // Draw portals
    drawPortals(nowMs);

    texture.needsUpdate = true;
  }

  function cleanup() {
    for (const prop of props.values()) {
      scene.remove(prop.model);
    }
    if (lanternProp) scene.remove(lanternProp.model);
  }

  return {
    canvas,
    ctx,
    texture,
    clear,
    update,
    openPortal,
    autoSpawnPortal,
    getOpenPortals,
    cleanup,
  };
}
