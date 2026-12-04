import type { TerrainBlock } from './terrain-builder';

export interface GhostRegion {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function ghostRegion(blocks: readonly TerrainBlock[]): GhostRegion {
  const distances = blocks.map(b => Math.abs(b.position.z));
  distances.sort((a, b) => a - b);
  const medianDepth = distances[Math.floor(distances.length / 2)] || 1.0;
  
  const maxZ = -1.8;
  const minZ = Math.max(-4.0, Math.min(-2.4, -0.85 * medianDepth));
  
  const minY = -0.5;
  const maxY = 0.4;
  
  const halfAngle = 30 * Math.PI / 180;
  const horizontalExtent = Math.tan(halfAngle) * 0.8 * Math.abs(minZ);
  const minX = -horizontalExtent;
  const maxX = horizontalExtent;
  
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function clampToRegion(
  point: { x: number; y: number; z: number },
  region: GhostRegion
): { x: number; y: number; z: number } {
  return {
    x: Math.max(region.minX, Math.min(region.maxX, point.x)),
    y: Math.max(region.minY, Math.min(region.maxY, point.y)),
    z: Math.max(region.minZ, Math.min(region.maxZ, point.z)),
  };
}

export function chooseWanderTarget(
  position: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[],
  region: GhostRegion,
  random: () => number
): { x: number; y: number; z: number } {
  for (let attempt = 0; attempt < 50; attempt++) {
    const x = region.minX + random() * (region.maxX - region.minX);
    const y = region.minY + random() * (region.maxY - region.minY);
    const z = region.minZ + random() * (region.maxZ - region.minZ);
    const point = { x, y, z };
    
    if (isInFreeSpace(point, terrainBlocks, region)) {
      return point;
    }
  }
  
  return clampToRegion(position, region);
}

export function fleeDirection(
  position: { x: number; y: number; z: number },
  player: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[],
  region: GhostRegion,
  random: () => number
): { x: number; y: number; z: number } {
  const dx = position.x - player.x;
  const dy = position.y - player.y;
  const dz = position.z - player.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  
  if (dist < 1e-6) {
    return clampToRegion(position, region);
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
    
    if (isInFreeSpace(point, terrainBlocks, region)) {
      const fleeDistToPlayer = Math.sqrt(
        (point.x - player.x) ** 2 +
        (point.y - player.y) ** 2 +
        (point.z - player.z) ** 2
      );
      
      if (fleeDistToPlayer >= dist) {
        return point;
      }
    }
  }
  
  return clampToRegion(position, region);
}

export function isInFreeSpace(
  point: { x: number; y: number; z: number },
  terrainBlocks: readonly TerrainBlock[],
  region: GhostRegion
): boolean {
  if (point.x < region.minX || point.x > region.maxX) return false;
  if (point.y < region.minY || point.y > region.maxY) return false;
  if (point.z < region.minZ || point.z > region.maxZ) return false;
  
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
