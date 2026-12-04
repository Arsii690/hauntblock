import { Scene, Fog, HemisphereLight, PointLight } from 'three';

export function addAtmosphere(scene: Scene): { lantern: PointLight } {
  scene.fog = new Fog('#2B2140', 9, 18);

  const hemisphereLight = new HemisphereLight('#E6DFD0', '#2B2140', 0.6);
  scene.add(hemisphereLight);

  const lantern = new PointLight('#FFB547', 1.2, 5, 2);
  scene.add(lantern);

  return { lantern };
}
