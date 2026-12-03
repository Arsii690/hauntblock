import { describe, it, expect } from 'vitest';
import { sampleBuild } from '../../src/core/sample';
import { isCell } from '../../src/core/grid';
import type { BlockType } from '../../src/core/types';

describe('sampleBuild', () => {
  it('returns 40 to 120 blocks', () => {
    const blocks = sampleBuild();
    expect(blocks.length).toBeGreaterThanOrEqual(40);
    expect(blocks.length).toBeLessThanOrEqual(120);
  });

  it('every cell passes isCell', () => {
    const blocks = sampleBuild();
    for (const { cell } of blocks) {
      expect(isCell(cell)).toBe(true);
    }
  });

  it('no cell repeats', () => {
    const blocks = sampleBuild();
    const cells = blocks.map((b) => `${b.cell.x},${b.cell.y},${b.cell.z}`);
    const unique = new Set(cells);
    expect(unique.size).toBe(blocks.length);
  });

  it('two calls return equal lists', () => {
    const first = sampleBuild();
    const second = sampleBuild();
    expect(first).toEqual(second);
  });

  it('all block types are valid (0-4)', () => {
    const blocks = sampleBuild();
    for (const { type } of blocks) {
      expect(type).toBeGreaterThanOrEqual(0);
      expect(type).toBeLessThanOrEqual(4);
    }
  });
});