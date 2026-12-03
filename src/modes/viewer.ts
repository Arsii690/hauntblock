import {
  WebGLRenderer,
  Group,
  Scene,
  PerspectiveCamera,
  Fog,
  Mesh,
  CircleGeometry,
  MeshStandardMaterial,
  Raycaster,
  Vector2,
  Color,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { addLights } from '../scene/lights';
import { cellOnSurface, Tool, Target } from '../core/placement';
import { raycastBlocks, BlockHit } from '../core/raycast';
import { Cell, Vec3 } from '../core/types';

function normalize(v: Vec3): Vec3 {
  const len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (len === 0) return { x: 0, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function addVec(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function subVec(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scaleVec(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function lengthVec(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

export interface ModeHooks {
  isSolid(c: Cell): boolean;
  tool(): Tool;
  onTap(target: Target): void;
  onFrame(nowMs: number): void;
  notice(text: string): void;
  bounds(): { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } | null;
}

interface TapState {
  isTracking: boolean;
  startX: number;
  startY: number;
  startTime: number;
}

export function startViewer(renderer: WebGLRenderer, content: Group, hooks: ModeHooks): () => void {
  // Create scene with background and fog
  const scene = new Scene();
  scene.background = new Color('#1C1528');
  scene.fog = new Fog('#1C1528', 2, 6);

  // Add lights
  addLights(scene);

  // Add content group to scene
  scene.add(content);

  // Create floor disc
  const floorGeometry = new CircleGeometry(1.5, 64);
  const floorMaterial = new MeshStandardMaterial({ color: '#2B2140' });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.001;
  scene.add(floor);

  // Create camera
  const width = window.innerWidth;
  const height = window.innerHeight;
  const camera = new PerspectiveCamera(50, width / height, 0.01, 100);
  camera.position.set(0.8, 0.7, 1.0);

  // Create orbit controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.3, 0);
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.minDistance = 0.15;
  controls.maxDistance = 8;
  controls.update();

  // Frame the camera to show the whole build
  const frame = () => {
    const b = hooks.bounds();
    const min = b ? b.min : { x: -0.3, y: 0, z: -0.3 };
    const max = b ? b.max : { x: 0.3, y: 0.3, z: 0.3 };

    // Centre of the bounding box
    const centre: Vec3 = {
      x: (min.x + max.x) / 2,
      y: (min.y + max.y) / 2,
      z: (min.z + max.z) / 2,
    };

    // Radius is half the diagonal length, but at least 0.3
    const diagonal = subVec(max, min);
    let radius = lengthVec(diagonal) / 2;
    if (radius < 0.3) radius = 0.3;

    // Calculate half FOV (vertical and horizontal)
    const verticalHalfFov = (camera.fov / 2) * (Math.PI / 180);
    const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * camera.aspect);
    const halfFov = Math.min(verticalHalfFov, horizontalHalfFov);

    // Distance to place camera
    const distance = (1.35 * radius) / Math.sin(halfFov);

    // Fog follows the framing
    const fog = scene.fog as Fog;
    fog.near = 0.8 * distance;
    fog.far = 2.5 * distance;

    // Camera position: centre + unit(0.8, 0.7, 1.0) * distance
    const direction = normalize({ x: 0.8, y: 0.7, z: 1.0 });
    const cameraPos = addVec(centre, scaleVec(direction, distance));
    camera.position.set(cameraPos.x, cameraPos.y, cameraPos.z);

    // Controls target: centre minus (0, 0.35 * radius, 0)
    const targetOffset: Vec3 = { x: 0, y: 0.35 * radius, z: 0 };
    const target = subVec(centre, targetOffset);
    controls.target.set(target.x, target.y, target.z);
    controls.update();
  };

  // Initial frame
  frame();

  // Set up renderer
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // Reusable raycaster
  const raycaster = new Raycaster();
  const tempPointer = new Vector2();

  // Tap state
  const tapState: TapState = {
    isTracking: false,
    startX: 0,
    startY: 0,
    startTime: 0,
  };

  // Handle resize
  const onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    frame();
  };
  window.addEventListener('resize', onResize);

  // Handle pointer events for taps
  const onPointerDown = (e: PointerEvent) => {
    if (!e.isPrimary) {
      tapState.isTracking = false;
      return;
    }
    tapState.isTracking = true;
    tapState.startX = e.clientX;
    tapState.startY = e.clientY;
    tapState.startTime = performance.now();
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!tapState.isTracking || !e.isPrimary) return;

    // Check if this is the same pointer that started the tap
    const dx = e.clientX - tapState.startX;
    const dy = e.clientY - tapState.startY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const duration = performance.now() - tapState.startTime;

    // Tap criteria: press shorter than 300ms, moves less than 6px
    if (duration < 300 && distance < 6) {
      handleTap(e.clientX, e.clientY);
    }

    tapState.isTracking = false;
  };

  const onPointerCancel = () => {
    tapState.isTracking = false;
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerCancel);

  // Handle tap: perform raycast and call hooks.onTap
  const handleTap = (clientX: number, clientY: number) => {
    // Convert to normalized device coordinates
    tempPointer.x = (clientX / window.innerWidth) * 2 - 1;
    tempPointer.y = -(clientY / window.innerHeight) * 2 + 1;

    // Set raycaster from camera
    raycaster.setFromCamera(tempPointer, camera);

    // Get ray origin and direction
    const rayOrigin = raycaster.ray.origin;
    const rayDirection = raycaster.ray.direction;

    // Convert to Vec3 for raycastBlocks
    const origin = { x: rayOrigin.x, y: rayOrigin.y, z: rayOrigin.z };
    const dir = { x: rayDirection.x, y: rayDirection.y, z: rayDirection.z };

    // Raycast against blocks
    const blockHit = raycastBlocks(origin, dir, 20, hooks.isSolid);

    // Calculate ground hit (only when ray points down)
    let groundHit: { point: { x: number; y: number; z: number }; distance: number } | null = null;
    if (rayDirection.y < 0) {
      const groundDistance = -rayOrigin.y / rayDirection.y;
      const gx = rayOrigin.x + rayDirection.x * groundDistance;
      const gz = rayOrigin.z + rayDirection.z * groundDistance;
      groundHit = {
        point: { x: gx, y: 0, z: gz },
        distance: groundDistance,
      };
    }

    // Determine target
    let target: Target | null = null;

    if (blockHit) {
      if (!groundHit) {
        // No ground hit, use block hit
        target = { kind: 'block', hit: blockHit };
      } else if (blockHit.distance <= groundHit.distance) {
        // Block is closer
        target = { kind: 'block', hit: blockHit };
      } else {
        // Ground hit is closer
        const cell = cellOnSurface(groundHit.point, { x: 0, y: 1, z: 0 });
        target = { kind: 'surface', cell };
      }
    } else if (groundHit) {
      // No block hit, but there is a ground hit
      const cell = cellOnSurface(groundHit.point, { x: 0, y: 1, z: 0 });
      target = { kind: 'surface', cell };
    }

    // Call hooks.onTap only when there is a target
    if (target) {
      hooks.onTap(target);
    }
  };

  // Animation loop
  const animate = (time: number) => {
    controls.update();
    hooks.onFrame(time);
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(animate);

  // Stop function to clean up
  return () => {
    // Remove listeners
    window.removeEventListener('resize', onResize);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointerup', onPointerUp);
    renderer.domElement.removeEventListener('pointercancel', onPointerCancel);

    // Dispose controls
    controls.dispose();

    // Stop animation loop
    renderer.setAnimationLoop(null);
  };
}