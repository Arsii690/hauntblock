// Block types: 0 = Wax, 1 = Moss, 2 = Plank, 3 = Bone, 4 = Lantern
export type BlockType = 0 | 1 | 2 | 3 | 4;

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const BLOCK_SIZE = 0.1;
export const MAX_BLOCKS = 3000;
export const CELL_MIN = -512;
export const CELL_MAX = 511;
export const MAX_UNDO = 500;
