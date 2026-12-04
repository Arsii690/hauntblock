import * as THREE from 'three';

export interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
  emissive?: number;
  opacity?: number;
}

function jitterColor(color: number, seed: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;

  const h = ((seed * 2654435761) % 256) / 256;
  const s = ((seed * 1103515245 + 12345) % 256) / 256;
  const l = ((seed * 48271) % 256) / 256;

  const hsl = rgbToHsl(r / 255, g / 255, b / 255);
  const jitter = (h + s + l - 1.5) * 0.06;
  const newL = Math.max(0, Math.min(1, hsl[2] + jitter));

  const rgb = hslToRgb(hsl[0], hsl[1], newL);
  return (Math.round(rgb[0] * 255) << 16) | (Math.round(rgb[1] * 255) << 8) | Math.round(rgb[2] * 255);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  if (max === r) {
    h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  } else if (max === g) {
    h = ((b - r) / d + 2) / 6;
  } else {
    h = ((r - g) / d + 4) / 6;
  }

  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    return [l, l, l];
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  const hueToRgb = (p: number, q: number, t: number): number => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  return [
    hueToRgb(p, q, h + 1 / 3),
    hueToRgb(p, q, h),
    hueToRgb(p, q, h - 1 / 3),
  ];
}

export function buildVoxel(boxes: Box[]): THREE.Group {
  const group = new THREE.Group();

  interface MaterialKey {
    color: number;
    emissive: number;
    opacity: number;
  }

  const materialGroups = new Map<string, { boxes: Box[]; key: MaterialKey }>();

  for (const box of boxes) {
    const key: MaterialKey = {
      color: box.color,
      emissive: box.emissive ?? 0,
      opacity: box.opacity ?? 1,
    };
    const keyStr = `${key.color}_${key.emissive}_${key.opacity}`;

    if (!materialGroups.has(keyStr)) {
      materialGroups.set(keyStr, { boxes: [], key });
    }
    materialGroups.get(keyStr)!.boxes.push(box);
  }

  let seed = 12345;
  for (const { boxes: groupBoxes, key } of materialGroups.values()) {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0,
      emissive: key.emissive,
      emissiveIntensity: key.emissive !== 0 ? 2.5 : 0,
      transparent: key.opacity < 1,
      opacity: key.opacity,
    });

    const mesh = new THREE.InstancedMesh(geometry, material, groupBoxes.length);

    const matrix = new THREE.Matrix4();
    for (let i = 0; i < groupBoxes.length; i++) {
      const box = groupBoxes[i];
      const jitteredColor = jitterColor(key.color, seed++);
      
      matrix.identity();
      matrix.makeTranslation(
        box.x + box.w / 2,
        box.y + box.h / 2,
        box.z + box.d / 2
      );
      matrix.scale(new THREE.Vector3(box.w, box.h, box.d));
      
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color(jitteredColor));
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }

    group.add(mesh);
  }

  return group;
}

export function getBoxes(group: THREE.Group): Box[] {
  const boxes: Box[] = [];
  
  group.traverse((child) => {
    if (child instanceof THREE.InstancedMesh) {
      const count = child.count;
      const matrix = new THREE.Matrix4();
      const position = new THREE.Vector3();
      const scale = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      
      const material = child.material as THREE.MeshStandardMaterial;
      const baseColor = material.color.getHex();
      const emissive = material.emissive.getHex();
      const opacity = material.opacity;
      
      for (let i = 0; i < count; i++) {
        child.getMatrixAt(i, matrix);
        matrix.decompose(position, quaternion, scale);
        
        boxes.push({
          x: position.x - scale.x / 2,
          y: position.y - scale.y / 2,
          z: position.z - scale.z / 2,
          w: scale.x,
          h: scale.y,
          d: scale.z,
          color: baseColor,
          emissive: emissive !== 0 ? emissive : undefined,
          opacity: opacity < 1 ? opacity : undefined,
        });
      }
    }
  });
  
  return boxes;
}
