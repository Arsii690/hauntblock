import type { TerrainBlock } from './terrain-builder';

export function chooseWanderTarget(
  position: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[],
  random: () => number
): { x: number; y: number; z: number } {
  for (let attempt = 0; attempt < 50; attempt++) {
    const x = random() * 6 - 3;
    const y = random() * 2 + 0.5;
    const z = random() * 4 - 3;
    const point = { x, y, z };
    
    if (isInFreeSpace(point, terrainBlocks)) {
      return point;
    }
  }
  
  return position;
}

export function fleeDirection(
  position: { x: number; y: number; z: number },
  player: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[],
  random: () => number
): { x: number; y: number; z: number } {
  const dx = position.x - player.x;
  const dy = position.y - player.y;
  const dz = position.z - player.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  
  if (dist < 1e-6) {
    return position;
  }
  
  const dirX = dx / dist;
  const dirY = dy / dist;
  const dirZ = dz / dist;
  
  for (let attempt = 0; attempt < 10; attempt++) {
    const offsetX = (random() - 0.5) * 1.0;
    const offsetY = (random() - 0.5) * 1.0;
    const offsetZ = (random() - 0.5) * 1.0;
    
    const x = position.x + dirX * 1.5 + offsetX;
    const y = position.y + dirY * 1.5 + offsetY;
    const z = position.z + dirZ * 1.5 + offsetZ;
    const point = { x, y, z };
    
    if (isInFreeSpace(point, terrainBlocks)) {
      return point;
    }
  }
  
  return position;
}

export function isInFreeSpace(
  point: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[]
): boolean {
  if (point.x < -3 || point.x > 3) return false;
  if (point.y < 0.5 || point.y > 2.5) return false;
  if (point.z < -3 || point.z > 1) return false;
  
  for (const block of terrainBlocks) {
    const dx = point.x - block.position.x;
    const dy = point.y - block.position.y;
    const dz = point.z - block.position.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    
    if (dist < 0.5) {
      return false;
    }
  }
  
  return true;
}
