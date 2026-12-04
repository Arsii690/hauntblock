import {
  Mesh,
  SphereGeometry,
  ShaderMaterial,
  BackSide,
  Points,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
} from 'three';

export function createHollow(random: () => number): { sphere: Mesh; specks: Points } {
  const sphereGeometry = new SphereGeometry(50, 32, 32);
  const sphereMaterial = new ShaderMaterial({
    vertexShader: `
      varying vec3 vPosition;
      void main() {
        vPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPosition;
      void main() {
        vec3 bottom = vec3(0.168, 0.129, 0.251);
        vec3 top = vec3(0.239, 0.192, 0.341);
        float t = smoothstep(-50.0, 50.0, vPosition.y);
        vec3 color = mix(bottom, top, t);
        vec3 emissive = vec3(0.3, 0.2, 0.4);
        vec3 finalColor = mix(color, emissive, 0.3);
        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
    side: BackSide,
  });
  const sphere = new Mesh(sphereGeometry, sphereMaterial);

  const speckPositions: number[] = [];
  for (let i = 0; i < 500; i++) {
    const r = 20 + random() * 25;
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(2 * random() - 1);
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.sin(phi) * Math.sin(theta);
    const z = r * Math.cos(phi);
    speckPositions.push(x, y, z);
  }

  const speckGeometry = new BufferGeometry();
  speckGeometry.setAttribute('position', new Float32BufferAttribute(speckPositions, 3));
  const speckMaterial = new PointsMaterial({
    color: '#7A6E93',
    size: 2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.6,
    fog: false,
    depthWrite: false,
  });
  const specks = new Points(speckGeometry, speckMaterial);

  return { sphere, specks };
}
