import { TerrainBlock } from './terrain-builder';

export interface SpatialHash {
  query(x: number, z: number): TerrainBlock[];
}

export function buildSpatialHash(blocks: readonly TerrainBlock[]): SpatialHash {
  const grid = new Map<string, TerrainBlock[]>();
  const cellSize = 1;

  for (const block of blocks) {
    const halfX = block.size.x / 2;
    const halfZ = block.size.z / 2;
    const minX = Math.floor((block.position.x - halfX) / cellSize);
    const maxX = Math.floor((block.position.x + halfX) / cellSize);
    const minZ = Math.floor((block.position.z - halfZ) / cellSize);
    const maxZ = Math.floor((block.position.z + halfZ) / cellSize);

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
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
  const halfX = block.size.x / 2;
  const halfY = block.size.y / 2;
  const halfZ = block.size.z / 2;

  const dx = Math.max(0, Math.abs(point.x - block.position.x) - halfX);
  const dy = Math.max(0, Math.abs(point.y - block.position.y) - halfY);
  const dz = Math.max(0, Math.abs(point.z - block.position.z) - halfZ);

  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
