import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { serialize, parseSave } from '../../src/core/save';
import { BlockWorld } from '../../src/core/world';
import { BlockType, CELL_MIN, CELL_MAX, MAX_BLOCKS } from '../../src/core/types';
import { cellKey, isCell } from '../../src/core/grid';

describe('save', () => {
  describe('P9: parseSave(serialize(w)) roundtrip', () => {
    it('P9: parseSave(serialize(w)) succeeds and returns exactly w.blocks()', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.tuple(
              fc.integer({ min: CELL_MIN, max: CELL_MAX }),
              fc.integer({ min: CELL_MIN, max: CELL_MAX }),
              fc.integer({ min: CELL_MIN, max: CELL_MAX }),
              fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>
            ),
            { maxLength: 100, minLength: 0 }
          ),
          (rawBlocks) => {
            // Create world and add blocks in given order
            const world = new BlockWorld();
            const uniqueBlocks = new Map<number, { cell: { x: number; y: number; z: number }; type: BlockType }>();
            
            for (const [x, y, z, type] of rawBlocks) {
              const key = cellKey({ x, y, z });
              if (isCell({ x, y, z }) && !uniqueBlocks.has(key)) {
                uniqueBlocks.set(key, { cell: { x, y, z }, type });
                world.place({ x, y, z }, type);
              }
            }

            const originalBlocks = world.blocks();
            const serialized = serialize(world);
            const parsed = parseSave(serialized);

            expect(parsed.ok).toBe(true);
            if (parsed.ok) {
              expect(parsed.blocks).toEqual(originalBlocks);
            }
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('P10: parseSave never throws and returns false for invalid input', () => {
    it('P10: parseSave never throws for any string', () => {
      fc.assert(
        fc.property(
          fc.string(),
          (text) => {
            // Should not throw
            const result = parseSave(text);
            expect(result).toBeDefined();
            if (result.ok === true) {
              expect(Array.isArray(result.blocks)).toBe(true);
            } else if (result.ok === false) {
              expect(['too-large', 'not-json', 'wrong-app', 'wrong-version', 'bad-block', 'duplicate', 'too-many']).toContain(result.reason);
            }
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('P11: serialize gives identical text for same blocks in any order', () => {
    it('P11: serialize produces identical output regardless of insertion order', () => {
      fc.assert(
        fc.property(
          fc.uniqueArray(
            fc.tuple(
              fc.integer({ min: -3, max: 3 }),
              fc.integer({ min: -3, max: 3 }),
              fc.integer({ min: -3, max: 3 }),
              fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>
            ),
            { minLength: 1, maxLength: 30, selector: ([x, y, z]) => cellKey({ x, y, z }) }
          ),
          (unique) => {
            // World 1: add in original order
            const world1 = new BlockWorld();
            for (const [x, y, z, type] of unique) {
              world1.place({ x, y, z }, type);
            }
            const serialized1 = serialize(world1);

            // World 2: add in reverse order
            const world2 = new BlockWorld();
            for (let i = unique.length - 1; i >= 0; i--) {
              const [x, y, z, type] = unique[i];
              world2.place({ x, y, z }, type);
            }
            const serialized2 = serialize(world2);

            // Should be identical (blocks are sorted by cellKey)
            expect(serialized1).toEqual(serialized2);
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('parseSave failure reasons', () => {
    it('too-large: text over 200,000 characters', () => {
      const longText = 'a'.repeat(200001);
      const result = parseSave(longText);
      if (result.ok === false) {
        expect(result.reason).toBe('too-large');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('not-json: invalid JSON', () => {
      const result = parseSave('not valid json {{{');
      if (result.ok === false) {
        expect(result.reason).toBe('not-json');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('wrong-app: app is not hauntblock', () => {
      const result = parseSave('{"app":"other","version":1,"blocks":[]}');
      if (result.ok === false) {
        expect(result.reason).toBe('wrong-app');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('wrong-app: missing app', () => {
      const result = parseSave('{"version":1,"blocks":[]}');
      if (result.ok === false) {
        expect(result.reason).toBe('wrong-app');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('wrong-version: version is not 1', () => {
      const result = parseSave('{"app":"hauntblock","version":2,"blocks":[]}');
      if (result.ok === false) {
        expect(result.reason).toBe('wrong-version');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('wrong-version: version is 0', () => {
      const result = parseSave('{"app":"hauntblock","version":0,"blocks":[]}');
      if (result.ok === false) {
        expect(result.reason).toBe('wrong-version');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: blocks is not an array', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":"not-array"}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: blocks is null', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":null}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: entry is not an array', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[123]}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: entry has wrong number of elements', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[1,2,3,4,5]]}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: entry has non-integer coordinates', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[1.5,2,3,0]]}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: entry has non-integer type', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[1,2,3,1.5]]}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: type is outside 0-4', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[1,2,3,5]]}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: type is negative', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[1,2,3,-1]]}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('bad-block: cell is outside valid range', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[-1000,0,0,0]]}');
      if (result.ok === false) {
        expect(result.reason).toBe('bad-block');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('duplicate: same cell appears twice', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[0,0,0,0],[0,0,0,1]]}');
      if (result.ok === false) {
        expect(result.reason).toBe('duplicate');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('too-many: more than MAX_BLOCKS entries', () => {
      const blocks = Array.from({ length: MAX_BLOCKS + 1 }, (_, i) => [i, 0, 0, 0]);
      const data = { app: 'hauntblock', version: 1, blocks };
      const result = parseSave(JSON.stringify(data));
      if (result.ok === false) {
        expect(result.reason).toBe('too-many');
      } else {
        throw new Error('Expected parseSave to fail');
      }
    });

    it('valid: minimal valid save', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[]}');
      if (result.ok === true) {
        expect(result.blocks).toEqual([]);
      } else {
        throw new Error('Expected parseSave to succeed');
      }
    });

    it('valid: single block', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[1,2,3,4]]}');
      if (result.ok === true) {
        expect(result.blocks).toEqual([{ cell: { x: 1, y: 2, z: 3 }, type: 4 }]);
      } else {
        throw new Error('Expected parseSave to succeed');
      }
    });

    it('valid: multiple blocks in input order (serialize sorts, not parseSave)', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[0,0,1,0],[0,0,0,1],[1,0,0,2]]}');
      if (result.ok === true) {
        // parseSave preserves input order; serialize() would sort them
        expect(result.blocks).toEqual([
          { cell: { x: 0, y: 0, z: 1 }, type: 0 },
          { cell: { x: 0, y: 0, z: 0 }, type: 1 },
          { cell: { x: 1, y: 0, z: 0 }, type: 2 },
        ]);
      } else {
        throw new Error('Expected parseSave to succeed');
      }
    });

    it('valid: ignores extra keys', () => {
      const result = parseSave('{"app":"hauntblock","version":1,"blocks":[[0,0,0,0]],"extra":"ignored","more":123}');
      if (result.ok === true) {
        expect(result.blocks).toEqual([{ cell: { x: 0, y: 0, z: 0 }, type: 0 }]);
      } else {
        throw new Error('Expected parseSave to succeed');
      }
    });
  });

  describe('serialize', () => {
    it('serializes empty world', () => {
      const world = new BlockWorld();
      const result = serialize(world);
      expect(result).toBe('{"app":"hauntblock","version":1,"blocks":[]}');
    });

    it('serializes world with blocks sorted by cellKey', () => {
      const world = new BlockWorld();
      world.place({ x: 1, y: 0, z: 0 }, 2);  // key: (1+512)*1024^2 + ...
      world.place({ x: 0, y: 0, z: 0 }, 1);  // key smaller
      world.place({ x: 0, y: 0, z: 1 }, 0);  // key between
      
      const result = serialize(world);
      const parsed = JSON.parse(result);
      // Should be sorted: (0,0,0), (0,0,1), (1,0,0)
      expect(parsed.blocks).toEqual([[0, 0, 0, 1], [0, 0, 1, 0], [1, 0, 0, 2]]);
    });
  });
});