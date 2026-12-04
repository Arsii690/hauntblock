import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  MeshStandardMaterial,
  Points,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
  Raycaster,
  Euler,
  Vector3,
  Quaternion,
  Matrix4,
  Color,
} from 'three';
import { gridDims, cameraFovDeg } from '../world/grid-math';
import { buildTerrain, revealOrder } from '../world/terrain-builder';
import { TerrainMesh } from '../scene/terrain-mesh';
import { createNeutralTexture } from '../scene/neutral-texture';
import { createHollow } from '../scene/hollow';
import { addAtmosphere } from '../scene/atmosphere';

export interface PhotoWorldHooks {
  notice(text: string): void;
  onHome(): void;
}

export function startPhotoWorld(
  renderer: WebGLRenderer,
  overlay: HTMLElement,
  imageBitmap: ImageBitmap,
  imageData: ImageData,
  hooks: PhotoWorldHooks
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
      const material = new MeshStandardMaterial({ map: texture, roughness: 0.85 });
      const terrainMesh = new TerrainMesh(blocks, material);
      scene.add(terrainMesh.mesh);

      const { sphere, specks } = createHollow(Math.random);
      scene.add(sphere);
      scene.add(specks);

      const { lantern } = addAtmosphere(scene);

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

      const order = revealOrder(blocks);
      const startTime = performance.now();

      let yaw = 0;
      let pitch = 0;
      let lookId: number | null = null;
      let lastX = 0;
      let lastY = 0;

      const euler = new Euler();

      handlePointerDown = (e: PointerEvent): void => {
        if (e.button !== 0) return;
        if (lookId === null) {
          lookId = e.pointerId;
          lastX = e.clientX;
          lastY = e.clientY;
          renderer.domElement.setPointerCapture(e.pointerId);
        }
      };

      handlePointerMove = (e: PointerEvent): void => {
        if (e.pointerId === lookId) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          lastX = e.clientX;
          lastY = e.clientY;
          yaw -= dx * 0.003;
          pitch = Math.max(
            (-80 * Math.PI) / 180,
            Math.min((80 * Math.PI) / 180, pitch - dy * 0.003)
          );
        }
      };

      handlePointerUp = (e: PointerEvent): void => {
        if (e.pointerId === lookId) {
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

      savedTouchAction = renderer.domElement.style.touchAction;
      renderer.domElement.style.touchAction = 'none';

      const tempPos = new Vector3();
      const tempQuat = new Quaternion();
      const tempScale = new Vector3();
      const tempMatrix = new Matrix4();
      const tempColor = new Color();

      renderer.setAnimationLoop((time: number): void => {
        if (!scene || !camera) return;

        const elapsed = time - startTime;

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
                tempColor.setRGB(flashColor.r, flashColor.g, flashColor.b);
                terrainMesh.mesh.setColorAt(blockIdx, tempColor);
              } else {
                tempColor.setRGB(block.color.r, block.color.g, block.color.b);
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
            tempColor.setRGB(blocks[i].color.r, blocks[i].color.g, blocks[i].color.b);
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

        lantern.position.copy(camera.position);

        euler.set(pitch, yaw, 0, 'YXZ');
        camera.quaternion.setFromEuler(euler);

        renderer.render(scene, camera);
      });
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
