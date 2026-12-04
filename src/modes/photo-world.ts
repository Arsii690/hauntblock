import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  MeshStandardMaterial,
  MeshBasicMaterial,
  Points,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
  Raycaster,
  Euler,
  Vector2,
  Vector3,
  Quaternion,
  Matrix4,
  Color,
  Group,
  Mesh,
  SphereGeometry,
  BoxGeometry,
  CylinderGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  AdditiveBlending,
  CanvasTexture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { gridDims, cameraFovDeg } from '../world/grid-math';
import { buildTerrain, revealOrder, TerrainBlock } from '../world/terrain-builder';
import { TerrainMesh } from '../scene/terrain-mesh';
import { createNeutralTexture } from '../scene/neutral-texture';
import { createHollow } from '../scene/hollow';
import { addAtmosphere } from '../scene/atmosphere';
import { buildSpatialHash, distanceToBox } from '../world/collision';
import { deviceOrientationToQuaternion } from '../world/device-orientation';
import { chooseWanderTarget, fleeDirection, ghostRegion, GhostRegion } from '../world/ghost-ai';
import { BlockWorld } from '../core/world';
import { BlocksMesh } from '../scene/blocks-mesh';
import { createBlockMaterials } from '../scene/block-textures';
import { UnpickEffect } from '../scene/unpick-effect';
import { raycastBlocks } from '../core/raycast';
import { cellOnSurface, cellOnFace } from '../core/placement';
import type { Hud } from '../ui/hud';
import type { BlockType, Cell } from '../core/types';
import type { Change } from '../core/world';

export interface PhotoWorldHooks {
  notice(text: string): void;
  onHome(): void;
}

export function startPhotoWorld(
  renderer: WebGLRenderer,
  overlay: HTMLElement,
  imageBitmap: ImageBitmap,
  imageData: ImageData,
  hooks: PhotoWorldHooks,
  hud: Hud
): () => void {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor('#0E0B16', 1);
  renderer.clear();

  const prefersReducedMotion =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let worker: Worker | null = new Worker(
    new URL('../filter/depth-worker.ts', import.meta.url),
    { type: 'module' }
  );

  let stopped = false;
  let scene: Scene | null = null;
  let camera: PerspectiveCamera | null = null;

  const handleResize = (): void => {
    if (stopped) return;
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (camera) {
      camera.aspect = window.innerWidth / window.innerHeight;
      if (scene) {
        const dims = gridDims(imageData.width, imageData.height);
        camera.fov = cameraFovDeg(dims, camera.aspect);
        camera.updateProjectionMatrix();
      }
    }
  };

  window.addEventListener('resize', handleResize);

  let handlePointerDown: ((e: PointerEvent) => void) | null = null;
  let handlePointerMove: ((e: PointerEvent) => void) | null = null;
  let handlePointerUp: ((e: PointerEvent) => void) | null = null;
  let handlePointerCancel: ((e: PointerEvent) => void) | null = null;
  let savedTouchAction = '';

  const stop = (): void => {
    if (stopped) return;
    stopped = true;

    if (worker) {
      worker.terminate();
      worker = null;
    }

    renderer.setAnimationLoop(null);

    window.removeEventListener('resize', handleResize);
    if (handlePointerDown) window.removeEventListener('pointerdown', handlePointerDown);
    if (handlePointerMove) window.removeEventListener('pointermove', handlePointerMove);
    if (handlePointerUp) window.removeEventListener('pointerup', handlePointerUp);
    if (handlePointerCancel) window.removeEventListener('pointercancel', handlePointerCancel);

    if (savedTouchAction) {
      renderer.domElement.style.touchAction = savedTouchAction;
    }

    if (scene) {
      scene.traverse((obj) => {
        if ('geometry' in obj) {
          (obj as { geometry: { dispose: () => void } }).geometry.dispose();
        }
        if ('material' in obj) {
          const mat = (obj as { material: unknown }).material;
          if (mat && typeof mat === 'object' && 'dispose' in mat) {
            (mat as { dispose: () => void }).dispose();
          }
        }
      });
    }

    renderer.setClearColor(0x000000, 0);
    hooks.onHome();
  };

  if (!worker) {
    hooks.notice('Could not build the world from this photo.');
    setTimeout(() => stop(), 2000);
    return () => {};
  }

  worker.onmessage = (e: MessageEvent): void => {
    const msg = e.data as
      | { kind: 'loading' }
      | { kind: 'ready' }
      | { kind: 'stillDepth'; width: number; height: number; data: Uint8Array }
      | { kind: 'error'; message: string };

    if (msg.kind === 'loading') {
      hooks.notice('Downloading the depth model');
    } else if (msg.kind === 'ready') {
      hooks.notice('Reading depth');
    } else if (msg.kind === 'stillDepth') {
      if (worker) {
        worker.terminate();
        worker = null;
      }

      hooks.notice('Building the world');

      const dims = gridDims(imageData.width, imageData.height);
      const blocks = buildTerrain(imageData, msg.data, msg.width, msg.height, dims);

      hooks.notice('');

      scene = new Scene();

      camera = new PerspectiveCamera(
        cameraFovDeg(dims, window.innerWidth / window.innerHeight),
        window.innerWidth / window.innerHeight,
        0.01,
        100
      );
      camera.position.set(0, 0, 0);

      const texture = createNeutralTexture(Math.random);
      const material = new MeshBasicMaterial({ map: texture });
      const terrainMesh = new TerrainMesh(blocks, material);
      scene.add(terrainMesh.mesh);

      const { sphere, specks } = createHollow(Math.random);
      scene.add(sphere);
      scene.add(specks);

      const { lantern } = addAtmosphere(scene);

      // Compute ghost region once based on terrain
      const region = ghostRegion(blocks);
      
      // Cache visible terrain blocks
      let visibleTerrainBlocks = blocks.slice();

      const dustPositions: number[] = [];
      for (let i = 0; i < 300; i++) {
        const x = (Math.random() - 0.5) * 8;
        const y = Math.random() * 3;
        const z = (Math.random() - 0.5) * 8;
        dustPositions.push(x, y, z);
      }
      const dustGeometry = new BufferGeometry();
      dustGeometry.setAttribute('position', new Float32BufferAttribute(dustPositions, 3));
      const dustMaterial = new PointsMaterial({
        color: '#7A6E93',
        size: 0.01,
        transparent: true,
        opacity: 0.4,
      });
      const dust = new Points(dustGeometry, dustMaterial);
      scene.add(dust);

      // Create ghosts
      interface GhostState {
        mode: 'wander' | 'flee';
        target: { x: number; y: number; z: number } | null;
        bobOffset: number;
        spinning: boolean;
        spinStartTime: number;
        spinStartRotation: number;
        baseY: number;
      }

      const createGhostFlameTexture = (): CanvasTexture => {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not create canvas context');
        
        const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        gradient.addColorStop(0, 'rgba(255, 241, 193, 1)');
        gradient.addColorStop(1, 'rgba(255, 241, 193, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 32, 32);
        
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        return texture;
      };

      const createGhost = (startX: number, startY: number, startZ: number): { group: Group; state: GhostState } => {
        const group = new Group();
        
        // Wide, slightly uneven body made with RoundedBoxGeometry
        const bodyGeometry = new RoundedBoxGeometry(0.30, 0.24, 0.20, 8, 0.05);
        const bodyMaterial = new MeshStandardMaterial({
          color: '#A69FB8',
          emissive: '#A69FB8',
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.82,
          roughness: 0.6,
          depthWrite: false,
        });
        const body = new Mesh(bodyGeometry, bodyMaterial);
        group.add(body);
        
        // Two amber window eyes of different sizes
        const leftEyeGeometry = new BoxGeometry(0.055, 0.07, 0.01);
        const eyeMaterial = new MeshStandardMaterial({
          color: '#FFB547',
          emissive: '#FFB547',
          emissiveIntensity: 1.2,
        });
        const leftEye = new Mesh(leftEyeGeometry, eyeMaterial);
        leftEye.position.set(-0.06, 0.02, 0.105);
        group.add(leftEye);
        
        const rightEyeGeometry = new BoxGeometry(0.04, 0.055, 0.01);
        const rightEye = new Mesh(rightEyeGeometry, eyeMaterial.clone());
        rightEye.position.set(0.05, 0, 0.105);
        group.add(rightEye);
        
        // Crooked wax candle on top
        const candleGeometry = new CylinderGeometry(0.018, 0.018, 0.10, 8);
        const candleMaterial = new MeshStandardMaterial({ color: '#EBD3A8' });
        const candle = new Mesh(candleGeometry, candleMaterial);
        candle.position.set(0, 0.17, 0);
        candle.rotation.z = 0.25;
        group.add(candle);
        
        // Additive flame sprite
        const flameTexture = createGhostFlameTexture();
        const flameMaterial = new SpriteMaterial({
          map: flameTexture,
          transparent: true,
          blending: AdditiveBlending,
          depthWrite: false,
        });
        const flame = new Sprite(flameMaterial);
        flame.position.set(0, 0.22, 0);
        flame.scale.set(0.07, 0.07, 1);
        group.add(flame);
        
        // Three small loose lilac cubes floating around the base
        const cubeGeometry = new BoxGeometry(0.035, 0.035, 0.035);
        const cubeMaterial = new MeshStandardMaterial({
          color: '#A69FB8',
          emissive: '#A69FB8',
          emissiveIntensity: 0.2,
          transparent: true,
          opacity: 0.7,
        });
        
        const cube1 = new Mesh(cubeGeometry, cubeMaterial);
        cube1.position.set(0.15, -0.10, 0);
        cube1.userData.orbitOffset = 0;
        cube1.userData.orbitRadius = 0.15;
        group.add(cube1);
        
        const cube2 = new Mesh(cubeGeometry, cubeMaterial.clone());
        cube2.position.set(-0.12, -0.08, 0.1);
        cube2.userData.orbitOffset = Math.PI * 2 / 3;
        cube2.userData.orbitRadius = 0.12;
        group.add(cube2);
        
        const cube3 = new Mesh(cubeGeometry, cubeMaterial.clone());
        cube3.position.set(0.08, -0.12, -0.1);
        cube3.userData.orbitOffset = Math.PI * 4 / 3;
        cube3.userData.orbitRadius = 0.13;
        group.add(cube3);
        
        group.position.set(startX, startY, startZ);
        
        const state: GhostState = {
          mode: 'wander',
          target: null,
          bobOffset: Math.random() * Math.PI * 2,
          spinning: false,
          spinStartTime: 0,
          spinStartRotation: 0,
          baseY: startY,
        };
        
        return { group, state };
      };

      const findValidGhostPosition = (index: number, region: GhostRegion): { x: number; y: number; z: number } => {
        // First two ghosts start in the middle third of the view horizontally
        if (index < 2) {
          const horizontalWidth = region.maxX - region.minX;
          const middleThirdStart = region.minX + horizontalWidth / 3;
          const middleThirdEnd = region.maxX - horizontalWidth / 3;
          
          for (let attempt = 0; attempt < 100; attempt++) {
            const x = middleThirdStart + Math.random() * (middleThirdEnd - middleThirdStart);
            const y = region.minY + Math.random() * (region.maxY - region.minY);
            const z = region.minZ + Math.random() * (region.maxZ - region.minZ);
            const point = { x, y, z };
            
            // Check it's not too close to terrain
            let valid = true;
            for (const block of visibleTerrainBlocks) {
              const dx = x - block.position.x;
              const dy = y - block.position.y;
              const dz = z - block.position.z;
              const distToBlock = Math.sqrt(dx * dx + dy * dy + dz * dz);
              if (distToBlock < 0.5) {
                valid = false;
                break;
              }
            }
            
            if (valid) return point;
          }
        }
        
        // Other ghosts can be anywhere valid in the region
        for (let attempt = 0; attempt < 100; attempt++) {
          const x = region.minX + Math.random() * (region.maxX - region.minX);
          const y = region.minY + Math.random() * (region.maxY - region.minY);
          const z = region.minZ + Math.random() * (region.maxZ - region.minZ);
          const point = { x, y, z };
          
          let valid = true;
          for (const block of visibleTerrainBlocks) {
            const dx = x - block.position.x;
            const dy = y - block.position.y;
            const dz = z - block.position.z;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist < 0.5) {
              valid = false;
              break;
            }
          }
          
          if (valid) return point;
        }
        
        // Fallback to center of region
        return { 
          x: (region.minX + region.maxX) / 2, 
          y: (region.minY + region.maxY) / 2, 
          z: (region.minZ + region.maxZ) / 2 
        };
      };

      const ghosts: { group: Group; state: GhostState }[] = [];
      for (let i = 0; i < 4; i++) {
        const pos = findValidGhostPosition(i, region);
        const ghost = createGhost(pos.x, pos.y, pos.z);
        ghosts.push(ghost);
        scene.add(ghost.group);
      }

      // Create player world and blocks
      const world = new BlockWorld();
      const blockMaterials = createBlockMaterials(Math.random);
      const blocksMesh = new BlocksMesh(blockMaterials);
      scene.add(blocksMesh.group);

      const unpickEffect = new UnpickEffect(blockMaterials);
      scene.add(unpickEffect.object);

      const order = revealOrder(blocks);
      const startTime = performance.now();

      let yaw = 0;
      let pitch = 0;
      let lookId: number | null = null;
      let lastX = 0;
      let lastY = 0;
      let downX = 0;
      let downY = 0;
      let downTime = 0;

      let firstKnockOut = true;

      interface UndoStep {
        playerChanges: Change[] | null;
        terrainCellIndex: number | null;
        terrainWasHidden: boolean;
      }

      const undoHistory: UndoStep[] = [];

      const playerPos = new Vector3(0, 0, 0);
      const spatialHash = buildSpatialHash(blocks);

      let keyW = false;
      let keyA = false;
      let keyS = false;
      let keyD = false;
      let keyShift = false;

      let tiltEnabled = false;
      let deviceAlpha: number | null = null;
      let deviceBeta: number | null = null;
      let deviceGamma: number | null = null;
      let headingOffset = 0;
      let lastTime = performance.now();

      const handleKeyDown = (e: KeyboardEvent): void => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        if (e.code === 'KeyW') keyW = true;
        if (e.code === 'KeyA') keyA = true;
        if (e.code === 'KeyS') keyS = true;
        if (e.code === 'KeyD') keyD = true;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keyShift = true;
      };

      const handleKeyUp = (e: KeyboardEvent): void => {
        if (e.code === 'KeyW') keyW = false;
        if (e.code === 'KeyA') keyA = false;
        if (e.code === 'KeyS') keyS = false;
        if (e.code === 'KeyD') keyD = false;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keyShift = false;
      };

      const clearInput = (): void => {
        keyW = false;
        keyA = false;
        keyS = false;
        keyD = false;
        keyShift = false;
      };

      const handleBlur = (): void => {
        clearInput();
      };

      const handleVisibilityChange = (): void => {
        if (document.visibilityState === 'hidden') {
          clearInput();
        }
      };

      const handleDeviceOrientation = (e: DeviceOrientationEvent): void => {
        deviceAlpha = e.alpha;
        deviceBeta = e.beta;
        deviceGamma = e.gamma;
      };

      const euler = new Euler();
      const tempQuat = new Quaternion();
      const tempQuat2 = new Quaternion();
      const tempVec = new Vector3();
      const tempMatrix = new Matrix4();
      const raycaster = new Raycaster();
      const ndcVector = new Vector2();

      handlePointerDown = (e: PointerEvent): void => {
        if (e.button !== 0) return;
        if (lookId === null) {
          lookId = e.pointerId;
          lastX = e.clientX;
          lastY = e.clientY;
          downX = e.clientX;
          downY = e.clientY;
          downTime = performance.now();
          renderer.domElement.setPointerCapture(e.pointerId);
        }
      };

      handlePointerMove = (e: PointerEvent): void => {
        if (e.pointerId === lookId) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          lastX = e.clientX;
          lastY = e.clientY;
          yaw -= dx * 0.0044;
          pitch = Math.max(
            (-80 * Math.PI) / 180,
            Math.min((80 * Math.PI) / 180, pitch - dy * 0.0044)
          );
        }
      };

      handlePointerUp = (e: PointerEvent): void => {
        if (e.pointerId === lookId) {
          // Check if it's a tap
          const elapsed = performance.now() - downTime;
          const distX = e.clientX - downX;
          const distY = e.clientY - downY;
          const distance = Math.sqrt(distX * distX + distY * distY);
          
          if (elapsed < 300 && distance < 6 && camera) {
            // It's a tap - raycast and build/unpick
            const ndcX = (downX / window.innerWidth) * 2 - 1;
            const ndcY = -(downY / window.innerHeight) * 2 + 1;
            ndcVector.set(ndcX, ndcY);
            raycaster.setFromCamera(ndcVector, camera);

            // Check for ghost tap first
            let ghostTapped = false;
            for (const ghost of ghosts) {
              const dx = raycaster.ray.origin.x - ghost.group.position.x;
              const dy = raycaster.ray.origin.y - ghost.group.position.y;
              const dz = raycaster.ray.origin.z - ghost.group.position.z;
              const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
              
              if (dist < 20) {
                const t = raycaster.ray.direction.dot(
                  new Vector3(
                    ghost.group.position.x - raycaster.ray.origin.x,
                    ghost.group.position.y - raycaster.ray.origin.y,
                    ghost.group.position.z - raycaster.ray.origin.z
                  )
                );
                
                if (t > 0) {
                  const closestPoint = new Vector3(
                    raycaster.ray.origin.x + raycaster.ray.direction.x * t,
                    raycaster.ray.origin.y + raycaster.ray.direction.y * t,
                    raycaster.ray.origin.z + raycaster.ray.direction.z * t
                  );
                  
                  const dxClosest = closestPoint.x - ghost.group.position.x;
                  const dyClosest = closestPoint.y - ghost.group.position.y;
                  const dzClosest = closestPoint.z - ghost.group.position.z;
                  const distToGhost = Math.sqrt(dxClosest * dxClosest + dyClosest * dyClosest + dzClosest * dzClosest);
                  
                  if (distToGhost < 0.2) {
                    ghost.state.spinning = true;
                    ghost.state.spinStartTime = performance.now();
                    ghost.state.spinStartRotation = ghost.group.rotation.y;
                    hooks.notice('Boo! (it is shy)');
                    setTimeout(() => hooks.notice(''), 2000);
                    ghostTapped = true;
                    break;
                  }
                }
              }
            }

            if (!ghostTapped) {
              // Raycast player blocks
              const playerHit = raycastBlocks(
                camera.position,
                raycaster.ray.direction,
                20,
                (c) => world.get(c) !== null
              );

              // Raycast terrain
              const terrainHit = terrainMesh.raycast(raycaster.ray, 20);

              // Choose closer hit
              let hitTerrain = false;
              let hitPlayer = false;
              let hitCell: Cell | null = null;
              let hitNormal: Cell | null = null;
              let hitTerrainCellIndex = -1;
              let hitTerrainBlock: TerrainBlock | null = null;

              if (playerHit && terrainHit) {
                if (terrainHit.distance < playerHit.distance) {
                  hitTerrain = true;
                  hitTerrainCellIndex = terrainHit.block.cellIndex;
                  hitTerrainBlock = terrainHit.block;
                } else {
                  hitPlayer = true;
                  hitCell = playerHit.cell;
                  hitNormal = playerHit.normal;
                }
              } else if (terrainHit) {
                hitTerrain = true;
                hitTerrainCellIndex = terrainHit.block.cellIndex;
                hitTerrainBlock = terrainHit.block;
              } else if (playerHit) {
                hitPlayer = true;
                hitCell = playerHit.cell;
                hitNormal = playerHit.normal;
              }

              const tool = hud.getTool();
              const currentType = hud.getCurrentType();

              if (tool === 'build') {
                if (hitPlayer && hitCell && hitNormal) {
                  // Build on player block
                  const targetCell = cellOnFace({ cell: hitCell, normal: hitNormal, distance: 0 });
                  const result = world.place(targetCell, currentType);
                  if (result === 'placed') {
                    // Record undo
                    undoHistory.push({
                      playerChanges: [{ cell: targetCell, before: null, after: currentType }],
                      terrainCellIndex: null,
                      terrainWasHidden: false,
                    });
                    if (undoHistory.length > 500) {
                      undoHistory.shift();
                    }
                    // Update mesh
                    blocksMesh.sync(world.blocks());
                  }
                } else if (hitTerrain && hitTerrainBlock) {
                  // Build on terrain
                  const point = {
                    x: hitTerrainBlock.position.x,
                    y: hitTerrainBlock.position.y,
                    z: hitTerrainBlock.position.z,
                  };
                  const normal = {
                    x: -hitTerrainBlock.position.x,
                    y: -hitTerrainBlock.position.y,
                    z: -hitTerrainBlock.position.z,
                  };
                  const targetCell = cellOnSurface(point, normal);
                  const result = world.place(targetCell, currentType);
                  if (result === 'placed') {
                    undoHistory.push({
                      playerChanges: [{ cell: targetCell, before: null, after: currentType }],
                      terrainCellIndex: null,
                      terrainWasHidden: false,
                    });
                    if (undoHistory.length > 500) {
                      undoHistory.shift();
                    }
                    blocksMesh.sync(world.blocks());
                  }
                }
              } else {
                // Unpick
                if (hitPlayer && hitCell) {
                  // Unpick player block
                  const type = world.get(hitCell);
                  if (type !== null) {
                    const result = world.remove(hitCell);
                    if (result === 'removed') {
                      unpickEffect.start(hitCell, type, performance.now());
                      undoHistory.push({
                        playerChanges: [{ cell: hitCell, before: type, after: null }],
                        terrainCellIndex: null,
                        terrainWasHidden: false,
                      });
                      if (undoHistory.length > 500) {
                        undoHistory.shift();
                      }
                      blocksMesh.sync(world.blocks());
                    }
                  }
                } else if (hitTerrain && hitTerrainBlock) {
                  // Knock out terrain block
                  if (!terrainMesh.isHidden(hitTerrainCellIndex)) {
                    terrainMesh.hide(hitTerrainCellIndex);
                    unpickEffect.startBox(hitTerrainBlock.position, hitTerrainBlock.size, performance.now());
                    if (firstKnockOut) {
                      firstKnockOut = false;
                      hooks.notice('You opened the Hollow.');
                      setTimeout(() => hooks.notice(''), 2000);
                    }
                    undoHistory.push({
                      playerChanges: null,
                      terrainCellIndex: hitTerrainCellIndex,
                      terrainWasHidden: false,
                    });
                    if (undoHistory.length > 500) {
                      undoHistory.shift();
                    }
                    // Update visible terrain blocks cache
                    visibleTerrainBlocks = blocks.filter(b => !terrainMesh.isHidden(b.cellIndex));
                  }
                }
              }
            }
          }
          
          lookId = null;
        }
      };

      handlePointerCancel = (e: PointerEvent): void => {
        if (e.pointerId === lookId) {
          lookId = null;
        }
      };

      window.addEventListener('pointerdown', handlePointerDown);
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerCancel);
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('blur', handleBlur);
      document.addEventListener('visibilitychange', handleVisibilityChange);

      savedTouchAction = renderer.domElement.style.touchAction;
      renderer.domElement.style.touchAction = 'none';

      const tempPos = new Vector3();
      const tempScale = new Vector3();
      const tempColor = new Color();

      renderer.setAnimationLoop((time: number): void => {
        if (!scene || !camera) return;

        const elapsed = time - startTime;
        const deltaTime = (time - lastTime) / 1000;
        lastTime = time;

        if (!prefersReducedMotion && elapsed < 3000) {
          for (let i = 0; i < order.length; i++) {
            const blockIdx = order[i];
            const block = blocks[blockIdx];
            const revealTime = (i / blocks.length) * 3000;
            if (elapsed >= revealTime) {
              const scale = Math.min(1, (elapsed - revealTime) / 200);

              tempPos.set(block.position.x, block.position.y, block.position.z);
              const quat = (terrainMesh as unknown as { quaternions: Quaternion[] }).quaternions[blockIdx];
              const growScale = scale;
              tempScale.set(block.size.x * growScale, block.size.y * growScale, block.size.z * growScale);
              tempMatrix.compose(tempPos, quat, tempScale);
              terrainMesh.mesh.setMatrixAt(blockIdx, tempMatrix);

              if (scale < 1) {
                const flashColor = {
                  r: block.color.r + (1 - block.color.r) * (1 - scale) * 0.5,
                  g: block.color.g + (0.945 - block.color.g) * (1 - scale) * 0.5,
                  b: block.color.b + (0.757 - block.color.b) * (1 - scale) * 0.5,
                };
                tempColor.setRGB(flashColor.r, flashColor.g, flashColor.b, SRGBColorSpace);
                terrainMesh.mesh.setColorAt(blockIdx, tempColor);
              } else {
                tempColor.setRGB(block.color.r, block.color.g, block.color.b, SRGBColorSpace);
                terrainMesh.mesh.setColorAt(blockIdx, tempColor);
              }
            }
          }
          terrainMesh.mesh.instanceMatrix.needsUpdate = true;
          if (terrainMesh.mesh.instanceColor) {
            terrainMesh.mesh.instanceColor.needsUpdate = true;
          }
        } else if (elapsed >= 3000 || prefersReducedMotion) {
          for (let i = 0; i < blocks.length; i++) {
            tempColor.setRGB(blocks[i].color.r, blocks[i].color.g, blocks[i].color.b, SRGBColorSpace);
            terrainMesh.mesh.setColorAt(i, tempColor);
          }
          if (terrainMesh.mesh.instanceColor) {
            terrainMesh.mesh.instanceColor.needsUpdate = true;
          }
        }

        if (!prefersReducedMotion) {
          lantern.intensity = 1.2 + Math.sin(time * 0.003) * 0.1;

          const dustPos = dust.geometry.attributes.position;
          for (let i = 0; i < dustPositions.length / 3; i++) {
            const offset = Math.sin(time * 0.0005 + i) * 0.001;
            dustPos.setY(i, dustPositions[i * 3 + 1] + offset);
          }
          dustPos.needsUpdate = true;
        }

        const joy = hud.getJoystickOutput();
        const run = hud.isRunPressed() || keyShift;

        let keyX = 0;
        let keyY = 0;
        if (keyW) keyY = -1;
        if (keyS) keyY = 1;
        if (keyA) keyX = -1;
        if (keyD) keyX = 1;

        const moveX = keyX || joy.x;
        const moveY = keyY || joy.y;

        if (moveX !== 0 || moveY !== 0) {
          camera.updateMatrixWorld();
          const forward = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
          forward.y = 0;
          forward.normalize();
          const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
          right.y = 0;
          right.normalize();

          const moveDir = new Vector3();
          moveDir.addScaledVector(right, moveX);
          moveDir.addScaledVector(forward, -moveY);
          if (moveDir.lengthSq() > 0) {
            moveDir.normalize();
          }

          const speed = run ? 3.2 : 1.4;
          const velocity = moveDir.multiplyScalar(speed * deltaTime);

          const newPos = playerPos.clone().add(velocity);

          const nearby = spatialHash.query(newPos.x, newPos.z);
          let blocked = false;
          let minDist = Infinity;
          for (const block of nearby) {
            const dist = distanceToBox(newPos, block);
            minDist = Math.min(minDist, dist);
            if (dist < 0.3) {
              blocked = true;
              break;
            }
          }

          if (blocked) {
            let currentMinDist = Infinity;
            for (const block of nearby) {
              const dist = distanceToBox(playerPos, block);
              currentMinDist = Math.min(currentMinDist, dist);
            }
            if (minDist >= currentMinDist) {
              playerPos.copy(newPos);
            }
          } else {
            playerPos.copy(newPos);
          }

          playerPos.x = Math.max(-4, Math.min(4, playerPos.x));
          playerPos.z = Math.max(-4, Math.min(4, playerPos.z));
        }

        camera.position.copy(playerPos);
        lantern.position.copy(camera.position);

        // Update unpick effect
        unpickEffect.update(time);

        // Update ghosts
        for (const ghost of ghosts) {
          if (ghost.state.spinning) {
            const spinElapsed = time - ghost.state.spinStartTime;
            const spinDuration = 500;
            if (spinElapsed < spinDuration) {
              const progress = spinElapsed / spinDuration;
              ghost.group.rotation.y = ghost.state.spinStartRotation + progress * Math.PI * 2;
            } else {
              ghost.state.spinning = false;
              ghost.group.rotation.y = ghost.state.spinStartRotation;
            }
          } else {
            const distToPlayer = Math.sqrt(
              Math.pow(ghost.group.position.x - playerPos.x, 2) +
              Math.pow(ghost.state.baseY - playerPos.y, 2) +
              Math.pow(ghost.group.position.z - playerPos.z, 2)
            );

            if (distToPlayer < 1.2 && ghost.state.mode !== 'flee') {
              ghost.state.mode = 'flee';
              ghost.state.target = fleeDirection(
                { x: ghost.group.position.x, y: ghost.state.baseY, z: ghost.group.position.z },
                playerPos,
                visibleTerrainBlocks,
                region,
                Math.random
              );
            } else if (distToPlayer > 2 && ghost.state.mode === 'flee') {
              ghost.state.mode = 'wander';
              ghost.state.target = null;
            }

            if (ghost.state.mode === 'wander') {
              if (!ghost.state.target || (
                Math.abs(ghost.group.position.x - ghost.state.target.x) < 0.1 &&
                Math.abs(ghost.state.baseY - ghost.state.target.y) < 0.1 &&
                Math.abs(ghost.group.position.z - ghost.state.target.z) < 0.1
              )) {
                ghost.state.target = chooseWanderTarget(
                  { x: ghost.group.position.x, y: ghost.state.baseY, z: ghost.group.position.z },
                  visibleTerrainBlocks,
                  region,
                  Math.random
                );
              }
            }

            if (ghost.state.target) {
              const speed = ghost.state.mode === 'flee' ? 1.4 : 0.6;
              const dx = ghost.state.target.x - ghost.group.position.x;
              const dy = ghost.state.target.y - ghost.state.baseY;
              const dz = ghost.state.target.z - ghost.group.position.z;
              const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

              if (dist > 0.001) {
                const moveDistance = speed * deltaTime;
                if (moveDistance < dist) {
                  ghost.group.position.x += (dx / dist) * moveDistance;
                  ghost.state.baseY += (dy / dist) * moveDistance;
                  ghost.group.position.z += (dz / dist) * moveDistance;
                } else {
                  ghost.group.position.x = ghost.state.target.x;
                  ghost.state.baseY = ghost.state.target.y;
                  ghost.group.position.z = ghost.state.target.z;
                }
              }
            }

            const flame = ghost.group.children.find(c => c instanceof Sprite) as Sprite | undefined;
            if (flame) {
              flame.material.rotation += deltaTime * 2;
            }
            
            // Orbit the floating cubes
            const cubes = ghost.group.children.filter(c => c instanceof Mesh && c.userData.orbitOffset !== undefined) as Mesh[];
            for (const cube of cubes) {
              const angle = time * 0.0008 + cube.userData.orbitOffset;
              const radius = cube.userData.orbitRadius;
              cube.position.x = Math.cos(angle) * radius;
              cube.position.z = Math.sin(angle) * radius;
              cube.position.y = -0.10 + Math.sin(time * 0.001 + cube.userData.orbitOffset) * 0.02;
            }
          }

          if (!prefersReducedMotion) {
            const bobAmount = Math.sin(time * 0.002 + ghost.state.bobOffset) * 0.02;
            ghost.group.position.y = ghost.state.baseY + bobAmount;
            
            // Add slow sway
            const swayAmount = Math.sin(time * 0.0012 + ghost.state.bobOffset) * 0.3;
            ghost.group.rotation.y = swayAmount;
          } else {
            ghost.group.position.y = ghost.state.baseY;
          }
        }

        if (tiltEnabled) {
          const screenOrientation = (screen.orientation?.angle ?? 0) % 360;
          const baseQuat = deviceOrientationToQuaternion(deviceAlpha, deviceBeta, deviceGamma, screenOrientation);
          tempQuat.set(baseQuat.x, baseQuat.y, baseQuat.z, baseQuat.w);
          tempQuat2.setFromAxisAngle(new Vector3(0, 1, 0), headingOffset + yaw);
          camera.quaternion.multiplyQuaternions(tempQuat2, tempQuat);
        } else {
          euler.set(pitch, yaw, 0, 'YXZ');
          camera.quaternion.setFromEuler(euler);
        }

        renderer.render(scene, camera);
      });

      const originalOnTiltToggle = (enabled: boolean): void => {
        if (enabled) {
          if ('DeviceOrientationEvent' in window) {
            const req = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> }).requestPermission;
            if (req) {
              req().then((result) => {
                if (result === 'granted') {
                  tiltEnabled = true;
                  headingOffset = yaw;
                  window.addEventListener('deviceorientation', handleDeviceOrientation);
                } else {
                  hooks.notice('Tilt needs motion access');
                  const tiltBtn = overlay.querySelector('.tilt-btn') as HTMLButtonElement;
                  if (tiltBtn) {
                    tiltBtn.setAttribute('aria-pressed', 'false');
                  }
                }
              }).catch(() => {
                hooks.notice('Tilt needs motion access');
                const tiltBtn = overlay.querySelector('.tilt-btn') as HTMLButtonElement;
                if (tiltBtn) {
                  tiltBtn.setAttribute('aria-pressed', 'false');
                }
              });
            } else {
              tiltEnabled = true;
              headingOffset = yaw;
              window.addEventListener('deviceorientation', handleDeviceOrientation);
            }
          }
        } else {
          tiltEnabled = false;
          window.removeEventListener('deviceorientation', handleDeviceOrientation);
        }
      };

      const handleUndo = (): void => {
        if (undoHistory.length === 0) return;
        const step = undoHistory.pop()!;
        
        if (step.playerChanges) {
          // Reverse player block changes
          for (const change of step.playerChanges) {
            if (change.before === null) {
              // Was placed, now remove
              world.remove(change.cell);
            } else {
              // Was removed or changed, restore
              world.place(change.cell, change.before);
            }
          }
          // Update mesh
          blocksMesh.sync(world.blocks());
        }
        
        if (step.terrainCellIndex !== null) {
          // Restore terrain block
          terrainMesh.show(step.terrainCellIndex);
          // Update visible terrain blocks cache
          visibleTerrainBlocks = blocks.filter(b => !terrainMesh.isHidden(b.cellIndex));
        }
      };

      const handleClear = (): void => {
        // Record all current blocks for undo
        const changes: Change[] = [];
        const currentBlocks = world.blocks();
        for (const { cell, type } of currentBlocks) {
          changes.push({ cell, before: type, after: null });
          world.remove(cell);
        }
        
        if (changes.length > 0) {
          undoHistory.push({
            playerChanges: changes,
            terrainCellIndex: null,
            terrainWasHidden: false,
          });
          if (undoHistory.length > 500) {
            undoHistory.shift();
          }
        }
        
        blocksMesh.sync([]);
      };

      const handleSavePicture = (): void => {
        renderer.domElement.toBlob((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'hauntblock-world.png';
            a.click();
            URL.revokeObjectURL(url);
          }
        });
      };

      (window as unknown as { 
        _photoWorldOnTiltToggle?: (enabled: boolean) => void;
        _photoWorldOnUndo?: () => void;
        _photoWorldOnClear?: () => void;
        _photoWorldOnSavePicture?: () => void;
      })._photoWorldOnTiltToggle = originalOnTiltToggle;
      (window as unknown as { _photoWorldOnUndo?: () => void })._photoWorldOnUndo = handleUndo;
      (window as unknown as { _photoWorldOnClear?: () => void })._photoWorldOnClear = handleClear;
      (window as unknown as { _photoWorldOnSavePicture?: () => void })._photoWorldOnSavePicture = handleSavePicture;
    } else if (msg.kind === 'error') {
      if (worker) {
        worker.terminate();
        worker = null;
      }
      hooks.notice('Could not build the world from this photo.');
      setTimeout(() => stop(), 2000);
    }
  };

  worker.postMessage({ kind: 'still', bitmap: imageBitmap }, [imageBitmap]);

  return stop;
}
