import { BlockWorld } from './world';
import { BlockType, Cell, MAX_BLOCKS } from './types';
import { cellKey, isCell } from './grid';

export type ParseSaveResult =
  | { ok: true; blocks: { cell: Cell; type: BlockType }[] }
  | { ok: false; reason: 'too-large' | 'not-json' | 'wrong-app' | 'wrong-version' | 'bad-block' | 'duplicate' | 'too-many' };

export function serialize(world: BlockWorld): string {
  const blocks = world.blocks();
  const blocksArray = blocks.map((b) => [b.cell.x, b.cell.y, b.cell.z, b.type] as const);
  return JSON.stringify({
    app: 'hauntblock',
    version: 1,
    blocks: blocksArray,
  });
}

export function parseSave(text: string): ParseSaveResult {
  // Check for too-large first
  if (text.length > 200000) {
    return { ok: false, reason: 'too-large' };
  }

  // Try to parse JSON
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json' };
  }

  // Must be an object
  if (typeof data !== 'object' || data === null) {
    return { ok: false, reason: 'wrong-app' };
  }

  const obj = data as Record<string, unknown>;

  // Check app name
  if (obj.app !== 'hauntblock') {
    return { ok: false, reason: 'wrong-app' };
  }

  // Check version
  if (obj.version !== 1) {
    return { ok: false, reason: 'wrong-version' };
  }

  // Check blocks is an array
  if (!Array.isArray(obj.blocks)) {
    return { ok: false, reason: 'bad-block' };
  }

  const blocks = obj.blocks;

  // Check too-many
  if (blocks.length > MAX_BLOCKS) {
    return { ok: false, reason: 'too-many' };
  }

  // Validate each block entry and check for duplicates
  const seen = new Set<number>();
  const result: { cell: Cell; type: BlockType }[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const entry = blocks[i];

    // Must be an array of 4 elements
    if (!Array.isArray(entry) || entry.length !== 4) {
      return { ok: false, reason: 'bad-block' };
    }

    const [x, y, z, type] = entry;

    // All must be integers
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      !Number.isInteger(z) ||
      !Number.isInteger(type)
    ) {
      return { ok: false, reason: 'bad-block' };
    }

    // Type must be 0-4
    if (type < 0 || type > 4) {
      return { ok: false, reason: 'bad-block' };
    }

    // Cell must be valid
    const cell = { x, y, z };
    if (!isCell(cell)) {
      return { ok: false, reason: 'bad-block' };
    }

    // Check for duplicate
    const key = cellKey(cell);
    if (seen.has(key)) {
      return { ok: false, reason: 'duplicate' };
    }
    seen.add(key);

    result.push({ cell, type: type as BlockType });
  }

  return { ok: true, blocks: result };
}