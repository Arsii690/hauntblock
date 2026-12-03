import { MAX_BLOCKS, MAX_UNDO, BlockType, Cell } from './types';
import { isCell, cellKey, parseKey } from './grid';

export interface Change {
  cell: Cell;
  before: BlockType | null;
  after: BlockType | null;
}

export class BlockWorld {
  private readonly grid: Map<number, BlockType>;
  private undoHistory: Change[][];

  constructor() {
    this.grid = new Map();
    this.undoHistory = [];
  }

  get size(): number {
    return this.grid.size;
  }

  get(c: Cell): BlockType | null {
    if (!isCell(c)) return null;
    return this.grid.get(cellKey(c)) ?? null;
  }

  place(c: Cell, t: BlockType): 'placed' | 'occupied' | 'full' | 'outside' {
    if (!isCell(c)) return 'outside';
    const key = cellKey(c);
    if (this.grid.has(key)) return 'occupied';
    if (this.grid.size >= MAX_BLOCKS) return 'full';

    this.grid.set(key, t);
    this.recordChange(c, null, t);
    return 'placed';
  }

  remove(c: Cell): 'removed' | 'empty' {
    if (!isCell(c)) return 'empty';
    const key = cellKey(c);
    if (!this.grid.has(key)) return 'empty';

    const before = this.grid.get(key)!;
    this.grid.delete(key);
    this.recordChange(c, before, null);
    return 'removed';
  }

  clear(): number {
    if (this.grid.size === 0) return 0;

    const removedCount = this.grid.size;
    const changes: Change[] = [];

    for (const [key, type] of this.grid.entries()) {
      const c = parseKey(key);
      changes.push({ cell: c, before: type, after: null });
    }

    this.grid.clear();
    this.recordChanges(changes);
    return removedCount;
  }

  undo(): Change[] | null {
    if (this.undoHistory.length === 0) return null;

    const lastStep = this.undoHistory.pop()!;
    for (let i = lastStep.length - 1; i >= 0; i--) {
      const change = lastStep[i];
      if (change.before === null) {
        this.grid.delete(cellKey(change.cell));
      } else {
        this.grid.set(cellKey(change.cell), change.before);
      }
    }
    return lastStep;
  }

  blocks(): { cell: Cell; type: BlockType }[] {
    const result: { cell: Cell; type: BlockType }[] = [];
    for (const [key, type] of this.grid.entries()) {
      result.push({ cell: parseKey(key), type });
    }
    result.sort((a, b) => cellKey(a.cell) - cellKey(b.cell));
    return result;
  }

  replaceAll(list: { cell: Cell; type: BlockType }[]): 'ok' | 'invalid' {
    if (list.length > MAX_BLOCKS) return 'invalid';

    const seen = new Set<number>();
    for (const entry of list) {
      if (!isCell(entry.cell)) return 'invalid';
      if (!Number.isInteger(entry.type) || entry.type < 0 || entry.type > 4) return 'invalid';
      const key = cellKey(entry.cell);
      if (seen.has(key)) return 'invalid';
      seen.add(key);
    }

    this.grid.clear();
    for (const entry of list) {
      this.grid.set(cellKey(entry.cell), entry.type);
    }
    this.undoHistory = [];
    return 'ok';
  }

  private recordChange(cell: Cell, before: BlockType | null, after: BlockType | null): void {
    this.undoHistory.push([{ cell, before, after }]);
    if (this.undoHistory.length > MAX_UNDO) {
      this.undoHistory.shift();
    }
  }

  private recordChanges(changes: Change[]): void {
    this.undoHistory.push(changes);
    if (this.undoHistory.length > MAX_UNDO) {
      this.undoHistory.shift();
    }
  }
}


