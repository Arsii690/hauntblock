import { BlockType, Cell } from './types';

function cell(x: number, y: number, z: number): Cell {
  return { x, y, z };
}

// A lantern arch: two pillars with a decorative top
export function sampleBuild(): { cell: Cell; type: BlockType }[] {
  const blocks: { cell: Cell; type: BlockType }[] = [];
  const usedCells = new Set<string>();

  function addBlock(c: Cell, type: BlockType): void {
    const key = `${c.x},${c.y},${c.z}`;
    if (!usedCells.has(key)) {
      usedCells.add(key);
      blocks.push({ cell: c, type });
    }
  }

  // Left pillar (planks) - y: 0-5
  for (let y = 0; y <= 5; y++) {
    addBlock(cell(-1, y, 0), 2);
  }

  // Right pillar (planks) - y: 0-5
  for (let y = 0; y <= 5; y++) {
    addBlock(cell(1, y, 0), 2);
  }

  // Decorative base plates (bone) - corners
  addBlock(cell(-1, 0, -1), 3);
  addBlock(cell(-1, 0, 1), 3);
  addBlock(cell(1, 0, -1), 3);
  addBlock(cell(1, 0, 1), 3);

  // Arch top - main beam (bone) at y=6
  addBlock(cell(-1, 6, 0), 3);
  addBlock(cell(0, 6, 0), 3);
  addBlock(cell(1, 6, 0), 3);

  // Lanterns at ends of arch (lantern) at y=7
  addBlock(cell(-1, 7, 0), 4);
  addBlock(cell(1, 7, 0), 4);

  // Center decorative element (wax)
  addBlock(cell(0, 7, 0), 0);

  // Lantern glow below (wax)
  addBlock(cell(-1, 5, 0), 0);
  addBlock(cell(1, 5, 0), 0);

  // Side decorations - smaller pillars (moss)
  addBlock(cell(-2, 1, 0), 1);
  addBlock(cell(2, 1, 0), 1);
  addBlock(cell(-2, 2, 0), 1);
  addBlock(cell(2, 2, 0), 1);

  // Ground decorations (wax) - around main pillars
  addBlock(cell(-2, 0, -1), 0);
  addBlock(cell(-2, 0, 0), 0);
  addBlock(cell(-2, 0, 1), 0);
  addBlock(cell(2, 0, -1), 0);
  addBlock(cell(2, 0, 0), 0);
  addBlock(cell(2, 0, 1), 0);

  // Second level floor (plank)
  addBlock(cell(-1, 3, 0), 2);
  addBlock(cell(0, 3, 0), 2);
  addBlock(cell(1, 3, 0), 2);

  // Stepping stones extending outward (wax)
  addBlock(cell(-3, 0, 0), 0);
  addBlock(cell(3, 0, 0), 0);
  addBlock(cell(-3, 0, -1), 0);
  addBlock(cell(3, 0, -1), 0);
  addBlock(cell(-3, 0, 1), 0);
  addBlock(cell(3, 0, 1), 0);

  // Second level walkway extensions (bone)
  addBlock(cell(-2, 3, 0), 3);
  addBlock(cell(2, 3, 0), 3);

  // Upper decorative moss on pillars
  addBlock(cell(-1, 8, 0), 1);
  addBlock(cell(1, 8, 0), 1);

  // Top lantern holders (plank)
  addBlock(cell(-1, 9, 0), 2);
  addBlock(cell(1, 9, 0), 2);

  // Additional decorative elements to reach 40+
  // Wax candles on the arch
  addBlock(cell(0, 8, 0), 0);
  
  // More ground detail - moss patches
  addBlock(cell(0, 0, -1), 1);
  addBlock(cell(0, 0, 1), 1);

  // Bone fence posts
  addBlock(cell(-3, 1, 0), 3);
  addBlock(cell(3, 1, 0), 3);
  addBlock(cell(-3, 2, 0), 3);
  addBlock(cell(3, 2, 0), 3);

  return blocks;
}