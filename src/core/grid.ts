import { BLOCK_SIZE, CELL_MAX, CELL_MIN, Cell, Vec3 } from './types';

export function isCell(c: Cell): boolean {
  return (
    Number.isInteger(c.x) &&
    Number.isInteger(c.y) &&
    Number.isInteger(c.z) &&
    c.x >= CELL_MIN &&
    c.x <= CELL_MAX &&
    c.y >= CELL_MIN &&
    c.y <= CELL_MAX &&
    c.z >= CELL_MIN &&
    c.z <= CELL_MAX
  );
}

export function cellKey(c: Cell): number {
  return ((c.x + 512) * 1024 + (c.y + 512)) * 1024 + (c.z + 512);
}

export function parseKey(key: number): Cell {
  const z = key % 1024 - 512;
  const y = Math.floor(key / 1024) % 1024 - 512;
  const x = Math.floor(key / (1024 * 1024)) - 512;
  return { x, y, z };
}

export function cellCenter(c: Cell): Vec3 {
  return {
    x: (c.x + 0.5) * BLOCK_SIZE,
    y: (c.y + 0.5) * BLOCK_SIZE,
    z: (c.z + 0.5) * BLOCK_SIZE,
  };
}

export function pointToCell(p: Vec3): Cell {
  return {
    x: Math.floor(p.x / BLOCK_SIZE) + 0,
    y: Math.floor(p.y / BLOCK_SIZE) + 0,
    z: Math.floor(p.z / BLOCK_SIZE) + 0,
  };
}

export function addCells(a: Cell, b: Cell): Cell {
  return {
    x: a.x + b.x,
    y: a.y + b.y,
    z: a.z + b.z,
  };
}
