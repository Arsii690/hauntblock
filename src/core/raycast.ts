import { BLOCK_SIZE, Cell, Vec3 } from './types';
import { pointToCell } from './grid';

export interface BlockHit {
  cell: Cell;
  normal: Cell;
  distance: number;
}

export function raycastBlocks(
  origin: Vec3,
  dir: Vec3,
  maxDistance: number,
  isSolid: (c: Cell) => boolean
): BlockHit | null {
  // Validate inputs - check for non-finite values
  if (!isFinite(origin.x) || !isFinite(origin.y) || !isFinite(origin.z)) {
    return null;
  }
  if (!isFinite(dir.x) || !isFinite(dir.y) || !isFinite(dir.z)) {
    return null;
  }

  // Check for zero direction
  if (dir.x === 0 && dir.y === 0 && dir.z === 0) {
    return null;
  }

  // Check for NaN maxDistance (bad input returns null per design.md)
  if (Number.isNaN(maxDistance)) {
    return null;
  }

  // Step limit to ensure walk always ends even with large finite origins
  // 102.4 m is the width of the build area (1024 cells of 0.1 m)
  const limit = 3 * Math.ceil(Math.min(maxDistance, 102.4) / BLOCK_SIZE) + 3;
  let steps = 0;

  // Normalize direction using stable algorithm to avoid underflow/overflow
  // Step 1: Find the largest component (m is positive and finite here)
  const m = Math.max(Math.abs(dir.x), Math.abs(dir.y), Math.abs(dir.z));
  // Step 2: Scale components to [-1, 1]
  const sx = dir.x / m;
  const sy = dir.y / m;
  const sz = dir.z / m;
  // Step 3: Compute length of scaled vector (between 1 and sqrt(3), no underflow/overflow)
  const L = Math.sqrt(sx * sx + sy * sy + sz * sz);
  // Step 4: Normalize
  const nx = sx / L;
  const ny = sy / L;
  const nz = sz / L;

  // Current cell (origin cell)
  const originCell = pointToCell(origin);

  // Step direction (+1 or -1, never 0 - we use Infinity for zero direction to avoid that axis)
  const stepX = nx > 0 ? 1 : -1;
  const stepY = ny > 0 ? 1 : -1;
  const stepZ = nz > 0 ? 1 : -1;

  // tMax: distance to first plane crossed on each axis from origin
  // For zero direction, use Infinity so that axis is never chosen
  let tMaxX: number;
  let tMaxY: number;
  let tMaxZ: number;

  if (nx !== 0) {
    // For positive direction: first boundary is at originCell + 1 (next cell)
    // For negative direction: first boundary is at originCell (current cell's far side)
    // Both give the t value to enter the NEXT cell in that direction
    const xBoundary = (originCell.x + (nx > 0 ? 1 : 0)) * BLOCK_SIZE;
    tMaxX = (xBoundary - origin.x) / nx;
  } else {
    tMaxX = Infinity;
  }

  if (ny !== 0) {
    const yBoundary = (originCell.y + (ny > 0 ? 1 : 0)) * BLOCK_SIZE;
    tMaxY = (yBoundary - origin.y) / ny;
  } else {
    tMaxY = Infinity;
  }

  if (nz !== 0) {
    const zBoundary = (originCell.z + (nz > 0 ? 1 : 0)) * BLOCK_SIZE;
    tMaxZ = (zBoundary - origin.z) / nz;
  } else {
    tMaxZ = Infinity;
  }

  // tDelta: distance to move one cell on each axis
  // For zero direction, use Infinity
  const tDeltaX = nx !== 0 ? BLOCK_SIZE / Math.abs(nx) : Infinity;
  const tDeltaY = ny !== 0 ? BLOCK_SIZE / Math.abs(ny) : Infinity;
  const tDeltaZ = nz !== 0 ? BLOCK_SIZE / Math.abs(nz) : Infinity;

  // Current cell position - start at origin cell
  let x = originCell.x;
  let y = originCell.y;
  let z = originCell.z;

  // Walk the grid - step to next cell, then check
  while (true) {
    // Check step limit to ensure we always terminate
    steps++;
    if (steps > limit) {
      return null;
    }

    // Find which axis boundary we cross first
    let normal: Cell;
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      // Check if too far
      if (tMaxX > maxDistance) {
        return null;
      }
      // Cross X boundary
      x += stepX;
      normal = { x: -stepX, y: 0, z: 0 };
      const cell = { x, y, z };
      if (isSolid(cell)) {
        return { cell, normal, distance: tMaxX };
      }
      tMaxX += tDeltaX;
    } else if (tMaxY < tMaxZ) {
      // Check if too far
      if (tMaxY > maxDistance) {
        return null;
      }
      // Cross Y boundary
      y += stepY;
      normal = { x: 0, y: -stepY, z: 0 };
      const cell = { x, y, z };
      if (isSolid(cell)) {
        return { cell, normal, distance: tMaxY };
      }
      tMaxY += tDeltaY;
    } else {
      // Check if too far
      if (tMaxZ > maxDistance) {
        return null;
      }
      // Cross Z boundary
      z += stepZ;
      normal = { x: 0, y: 0, z: -stepZ };
      const cell = { x, y, z };
      if (isSolid(cell)) {
        return { cell, normal, distance: tMaxZ };
      }
      tMaxZ += tDeltaZ;
    }
  }
}
