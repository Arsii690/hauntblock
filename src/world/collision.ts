import { TerrainBlock } from './terrain-builder';

export interface SpatialHash {
  query(x: number, z: number): TerrainBlock[];
}

export function buildSpatialHash(blocks: readonly TerrainBlock[]): SpatialHash {
  const grid = new Map<string, TerrainBlock[]>();
  const cellSize = 1;

  for (const block of blocks) {
    // Compute axis-aligned bounding box from front and back faces
    const minX = Math.min(block.frontFace.x, block.backFace.x) - block.size.x / 2;
    const maxX = Math.max(block.frontFace.x, block.backFace.x) + block.size.x / 2;
    const minZ = Math.min(block.frontFace.z, block.backFace.z) - block.size.x / 2;
    const maxZ = Math.max(block.frontFace.z, block.backFace.z) + block.size.x / 2;

    const minCX = Math.floor(minX / cellSize);
    const maxCX = Math.floor(maxX / cellSize);
    const minCZ = Math.floor(minZ / cellSize);
    const maxCZ = Math.floor(maxZ / cellSize);

    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const key = `${cx},${cz}`;
        if (!grid.has(key)) {
          grid.set(key, []);
        }
        grid.get(key)!.push(block);
      }
    }
  }

  return {
    query(x: number, z: number): TerrainBlock[] {
      const result: TerrainBlock[] = [];
      const seen = new Set<number>();
      const cx = Math.floor(x / cellSize);
      const cz = Math.floor(z / cellSize);

      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const key = `${cx + dx},${cz + dz}`;
          const cell = grid.get(key);
          if (cell) {
            for (const block of cell) {
              if (!seen.has(block.cellIndex)) {
                seen.add(block.cellIndex);
                result.push(block);
              }
            }
          }
        }
      }
      return result;
    },
  };
}

export function distanceToBox(
  point: { x: number; y: number; z: number },
  block: TerrainBlock
): number {
  // Compute axis-aligned bounding box from front and back faces
  const minX = Math.min(block.frontFace.x, block.backFace.x) - block.size.x / 2;
  const maxX = Math.max(block.frontFace.x, block.backFace.x) + block.size.x / 2;
  const minY = Math.min(block.frontFace.y, block.backFace.y) - block.size.y / 2;
  const maxY = Math.max(block.frontFace.y, block.backFace.y) + block.size.y / 2;
  const minZ = Math.min(block.frontFace.z, block.backFace.z) - block.size.x / 2;
  const maxZ = Math.max(block.frontFace.z, block.backFace.z) + block.size.x / 2;

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const centerZ = (minZ + maxZ) / 2;
  const halfX = (maxX - minX) / 2;
  const halfY = (maxY - minY) / 2;
  const halfZ = (maxZ - minZ) / 2;

  const dx = Math.max(0, Math.abs(point.x - centerX) - halfX);
  const dy = Math.max(0, Math.abs(point.y - centerY) - halfY);
  const dz = Math.max(0, Math.abs(point.z - centerZ) - halfZ);

  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
