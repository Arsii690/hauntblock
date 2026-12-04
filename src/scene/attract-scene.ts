import {
  Scene,
  PerspectiveCamera,
  Fog,
  Mesh,
  CircleGeometry,
  MeshStandardMaterial,
  Points,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
  AdditiveBlending,
  WebGLRenderer,
  Color,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { addLights } from './lights';
import { createBlockMaterials } from './block-textures';
import { BlocksMesh } from './blocks-mesh';
import { sampleBuild } from '../core/sample';

export interface AttractScene {
  scene: Scene;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  fireflies: Points;
  start(): void;
  stop(): void;
}

export function createAttractScene(renderer: WebGLRenderer): AttractScene {
  // Create scene with background and fog
  const scene = new Scene();
  scene.background = new Color('#1C1528');
  scene.fog = new Fog('#2B2140', 2, 6);

  // Add lights
  addLights(scene);

  // Create the sample build
  const materials = createBlockMaterials(Math.random);
  const blocks = new BlocksMesh(materials);
  blocks.sync(sampleBuild());
  scene.add(blocks.group);

  // Create floor disc
  const floorGeometry = new CircleGeometry(1.5, 64);
  const floorMaterial = new MeshStandardMaterial({ color: '#2B2140' });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.001;
  scene.add(floor);

  // Create fireflies
  const numFireflies = 150;
  const positions = new Float32Array(numFireflies * 3);
  const colors = new Float32Array(numFireflies * 3);
  const originalY = new Float32Array(numFireflies);

  for (let i = 0; i < numFireflies; i++) {
    const x = (Math.random() - 0.5) * 1.2;
    const y = Math.random() * 0.9;
    const z = (Math.random() - 0.5) * 1.2;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    originalY[i] = y;

    const color = new Color(i % 2 === 0 ? '#FFB547' : '#4DFFC3');
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));

  const material = new PointsMaterial({
    size: 0.012,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    blending: AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const fireflies = new Points(geometry, material);
  scene.add(fireflies);

  // Create camera
  const camera = new PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 100);
  camera.position.set(0.8, 0.7, 1.0);

  // Create controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.3, 0);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 9;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.minDistance = 0.15;
  controls.maxDistance = 8;
  controls.update();

  // Resize handler
  const resizeHandler = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };

  // Start and stop functions
  const start = (): void => {
    window.addEventListener('resize', resizeHandler);
    renderer.setAnimationLoop((time) => {
      if (!reducedMotion) {
        const posAttr = fireflies.geometry.getAttribute('position');
        for (let i = 0; i < numFireflies; i++) {
          posAttr.setY(i, originalY[i] + Math.sin(time / 1000 * 0.5 + i * 0.1) * 0.08);
        }
        posAttr.needsUpdate = true;
      }
      controls.update();
      renderer.render(scene, camera);
    });
  };

  const stop = (): void => {
    window.removeEventListener('resize', resizeHandler);
    renderer.setAnimationLoop(null);
  };

  return { scene, camera, controls, fireflies, start, stop };
}
