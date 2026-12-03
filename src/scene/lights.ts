import { Object3D, HemisphereLight, DirectionalLight } from 'three';

export function addLights(scene: Object3D): void {
  const hemi = new HemisphereLight('#FFF1C1', '#2B2140', 1.2);
  scene.add(hemi);

  const dir = new DirectionalLight('#FFB547', 1.5);
  dir.position.set(1, 2, 1);
  scene.add(dir);
}