import { Cell, Vec3 } from './types';
import { pointToCell, addCells } from './grid';
import { BlockHit } from './raycast';

export function cellOnFace(hit: BlockHit): Cell {
  return addCells(hit.cell, hit.normal);
}

export function cellOnSurface(point: Vec3, normal: Vec3): Cell {
  const x = normal.x;
  const y = normal.y;
  const z = normal.z;
  const len = Math.sqrt(x * x + y * y + z * z);

  let nx: number;
  let ny: number;
  let nz: number;

  // If the normal's length is below 1e-9 or not finite, uses (0, 1, 0) instead.
  if (len < 1e-9 || !isFinite(len)) {
    nx = 0;
    ny = 1;
    nz = 0;
  } else {
    nx = x / len;
    ny = y / len;
    nz = z / len;
  }

  // point + unit(normal) * 0.05
  const px = point.x + nx * 0.05;
  const py = point.y + ny * 0.05;
  const pz = point.z + nz * 0.05;

  return pointToCell({ x: px, y: py, z: pz });
}

export type Tool = 'build' | 'unpick';
export type Target = { kind: 'surface'; cell: Cell } | { kind: 'block'; hit: BlockHit };

export function targetCell(tool: Tool, target: Target | null): Cell | null {
  if (target === null) {
    return null;
  }

  if (tool === 'build') {
    if (target.kind === 'surface') {
      return target.cell;
    } else {
      // target.kind === 'block'
      return cellOnFace(target.hit);
    }
  } else {
    // tool === 'unpick'
    if (target.kind === 'block') {
      return target.hit.cell;
    } else {
      // target.kind === 'surface'
      return null;
    }
  }
}
