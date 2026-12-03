import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { BlockWorld } from '../../src/core/world';
import { BLOCK_SIZE, CELL_MAX, CELL_MIN, MAX_BLOCKS, MAX_UNDO, BlockType } from '../../src/core/types';
import { cellKey, isCell, pointToCell } from '../../src/core/grid';

describe('BlockWorld', () => {
  describe('P3: Place and remove', () => {
    it('P3: placing in empty cell and removing it leaves blocks unchanged, placing in occupied cell returns occupied', () => {
      fc.assert(
        fc.property(
          fc.uniqueArray(
            fc.tuple(
              fc.integer({ min: -3, max: 3 }),
              fc.integer({ min: -3, max: 3 }),
              fc.integer({ min: -3, max: 3 }),
              fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>
            ),
            { minLength: 1, maxLength: 30, selector: (c: [number, number, number, BlockType]) => cellKey({ x: c[0], y: c[1], z: c[2] }) }
          ),
          fc.integer({ min: 0, max: 29 }),
          fc.tuple(
            fc.integer({ min: -3, max: 3 }),
            fc.integer({ min: -3, max: 3 }),
            fc.integer({ min: -3, max: 3 })
          ),
          fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>,
          fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>,
          (list, idx, emptyCellArr, t1, t2) => {
            // Guard against shrinking making list shorter
            fc.pre(idx < list.length);
            if (idx >= list.length) return;

            const emptyCell = { x: emptyCellArr[0], y: emptyCellArr[1], z: emptyCellArr[2] };
            const picked: [number, number, number, BlockType] = list[idx];

            const pickedCell = { x: picked[0], y: picked[1], z: picked[2] };
            fc.pre(isCell(pickedCell) && isCell(emptyCell));
            fc.pre(!list.some((c) => cellKey({ x: c[0], y: c[1], z: c[2] }) === cellKey(emptyCell)));

            // Part 1: occupied case
            const world1 = new BlockWorld();
            const pickedType = picked[3];

            world1.replaceAll(list.map((c) => ({
              cell: { x: c[0], y: c[1], z: c[2] },
              type: c[3]
            })));
            const snapshot1 = world1.blocks();

            const occupiedResult = world1.place(pickedCell, t2);
            expect(occupiedResult).toBe('occupied');
            expect(world1.blocks()).toEqual(snapshot1);
            expect(world1.undo()).toBeNull();

            // Part 2: empty cell case
            const world2 = new BlockWorld();
            world2.replaceAll(list.map((c) => ({
              cell: { x: c[0], y: c[1], z: c[2] },
              type: c[3]
            })));
            const snapshot2 = world2.blocks();

            const placedResult = world2.place(emptyCell, t1);
            expect(placedResult).toBe('placed');
            expect(world2.get(emptyCell)).toBe(t1);

            const removedResult = world2.remove(emptyCell);
            expect(removedResult).toBe('removed');
            expect(world2.blocks()).toEqual(snapshot2);
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('P4: Undo restores empty world', () => {
    it('P4: undo restores empty world after up to 50 operations', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.oneof(
              fc.tuple(
                fc.integer({ min: -3, max: 3 }),
                fc.integer({ min: -3, max: 3 }),
                fc.integer({ min: -3, max: 3 }),
                fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>
              ).map(([x, y, z, t]) => ({ kind: 'place' as const, cell: { x, y, z }, type: t })),
              fc.tuple(
                fc.integer({ min: -3, max: 3 }),
                fc.integer({ min: -3, max: 3 }),
                fc.integer({ min: -3, max: 3 })
              ).map(([x, y, z]) => ({ kind: 'remove' as const, cell: { x, y, z } })),
              fc.constantFrom({ kind: 'clear' as const }).map(() => ({ kind: 'clear' as const }))
            ),
            { maxLength: 50, size: 'max' }
          ).map((arr) => {
            // Weight: place 3, remove 3, clear 1
            const result: typeof arr = [];
            for (const op of arr) {
              if (op.kind === 'clear') {
                if (Math.random()! < 1 / 7) result.push(op);
              } else {
                result.push(op);
              }
            }
            return result;
          }),
          (operations) => {
            const world = new BlockWorld();
            let successfulCount = 0;

            for (const op of operations) {
              if (op.kind === 'place') {
                const result = world.place(op.cell, op.type);
                if (result === 'placed') successfulCount++;
              } else if (op.kind === 'remove') {
                const result = world.remove(op.cell);
                if (result === 'removed') successfulCount++;
              } else if (op.kind === 'clear') {
                const removed = world.clear();
                if (removed > 0) successfulCount++;
              }
            }

            // Undo all successful operations
            for (let i = 0; i < successfulCount; i++) {
              const result = world.undo();
              expect(result).not.toBeNull();
            }

            // Try one more undo - should fail
            const result = world.undo();
            expect(result).toBeNull();
            expect(world.blocks().length).toBe(0);
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('P5: Size and limits', () => {
    it('P5: size equals block count after operations and full world rejects new blocks', () => {
      // Part 1: full world
      const fullList: { cell: { x: number; y: number; z: number }; type: BlockType }[] = [];
      for (let x = 0; x < 50; x++) {
        for (let y = 0; y < 60; y++) {
          fullList.push({
            cell: { x, y, z: 0 },
            type: ((x * 60 + y) % 5) as BlockType
          });
        }
      }

      fc.assert(
        fc.property(
          fc.integer({ min: -3, max: 3 }),
          fc.integer({ min: -3, max: 3 }),
          fc.integer({ min: -3, max: 3 }),
          fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>,
          (px, py, pz, pType) => {
            const world = new BlockWorld();
            const probeCell = { x: px, y: py, z: pz };

            // Skip if probe cell is in the full list
            fc.pre(!fullList.some((b) => cellKey(b.cell) === cellKey(probeCell)));

            expect(world.replaceAll(fullList)).toBe('ok');
            expect(world.size).toBe(3000);

            const snapshot = world.blocks();
            const result = world.place(probeCell, pType);

            expect(result).toBe('full');
            expect(world.blocks()).toEqual(snapshot);
            expect(world.size).toBe(3000);
            expect(world.undo()).toBeNull(); // replaceAll cleared history, full records nothing
          }
        ),
        { numRuns: 200 }
      );

      // Part 2: size after every call
      fc.assert(
        fc.property(
          fc.array(
            fc.oneof(
              fc.tuple(
                fc.integer({ min: -3, max: 3 }),
                fc.integer({ min: -3, max: 3 }),
                fc.integer({ min: -3, max: 3 }),
                fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>
              ).map(([x, y, z, t]) => ({ kind: 'place' as const, cell: { x, y, z }, type: t })),
              fc.tuple(
                fc.integer({ min: -3, max: 3 }),
                fc.integer({ min: -3, max: 3 }),
                fc.integer({ min: -3, max: 3 })
              ).map(([x, y, z]) => ({ kind: 'remove' as const, cell: { x, y, z } })),
              fc.constantFrom({ kind: 'clear' as const }).map(() => ({ kind: 'clear' as const })),
              fc.uniqueArray(
                fc.tuple(
                  fc.integer({ min: -3, max: 3 }),
                  fc.integer({ min: -3, max: 3 }),
                  fc.integer({ min: -3, max: 3 }),
                  fc.constantFrom(0, 1, 2, 3, 4) as fc.Arbitrary<BlockType>
                ),
                { maxLength: 30, selector: ([x, y, z]) => cellKey({ x, y, z }) }
              ).map((arr) => ({ kind: 'replaceAll' as const, list: arr }))
            ),
            { maxLength: 50, size: 'max' }
          ),
          (operations) => {
            const world = new BlockWorld();

            for (const op of operations) {
              if (op.kind === 'place') {
                world.place(op.cell, op.type);
              } else if (op.kind === 'remove') {
                world.remove(op.cell);
              } else if (op.kind === 'clear') {
                world.clear();
              } else if (op.kind === 'replaceAll') {
                world.replaceAll(op.list.map(([x, y, z, t]) => ({
                  cell: { x, y, z },
                  type: t
                })));
              }

              expect(world.size).toBe(world.blocks().length);
              expect(world.size).toBeLessThanOrEqual(MAX_BLOCKS);
            }
          }
        ),
        { numRuns: 200 }
      );
    });
  });

  describe('unit tests', () => {
    it('handles cells outside the valid range', () => {
      const world = new BlockWorld();

      expect(world.get({ x: CELL_MIN - 1, y: 0, z: 0 })).toBeNull();
      expect(world.get({ x: CELL_MAX + 1, y: 0, z: 0 })).toBeNull();

      expect(world.place({ x: CELL_MIN - 1, y: 0, z: 0 }, 0)).toBe('outside');
      expect(world.remove({ x: CELL_MAX + 1, y: 0, z: 0 })).toBe('empty');

      expect(world.size).toBe(0);
    });

    it('places and removes on boundary cells', () => {
      const world = new BlockWorld();

      const boundaryCells = [
        { x: CELL_MIN, y: 0, z: 0 },
        { x: CELL_MAX, y: 0, z: 0 },
        { x: 0, y: CELL_MIN, z: 0 },
        { x: 0, y: CELL_MAX, z: 0 },
        { x: 0, y: 0, z: CELL_MIN },
        { x: 0, y: 0, z: CELL_MAX },
      ];

      for (const cell of boundaryCells) {
        const result = world.place(cell, 0);
        expect(result).toBe('placed');
        expect(world.get(cell)).toBe(0);
      }

      expect(world.size).toBe(6);
    });

    it('undo with empty history returns null', () => {
      const world = new BlockWorld();
      expect(world.undo()).toBeNull();
    });

    it('undo reverts changes in reverse order', () => {
      const world = new BlockWorld();
      const cell1 = { x: 0, y: 0, z: 0 };
      const cell2 = { x: 1, y: 0, z: 0 };

      world.place(cell1, 0);
      world.place(cell2, 1);

      const undo1 = world.undo();
      expect(undo1).not.toBeNull();
      expect(world.get(cell2)).toBeNull();
      expect(world.get(cell1)).toBe(0);

      const undo2 = world.undo();
      expect(undo2).not.toBeNull();
      expect(world.get(cell1)).toBeNull();
    });

    it('clear removes all blocks and records one undo step', () => {
      const world = new BlockWorld();

      world.place({ x: 0, y: 0, z: 0 }, 0);
      world.place({ x: 1, y: 0, z: 0 }, 1);
      world.place({ x: 2, y: 0, z: 0 }, 2);

      const removedCount = world.clear();
      expect(removedCount).toBe(3);

      expect(world.size).toBe(0);

      const undoResult = world.undo();
      expect(undoResult).not.toBeNull();
      expect(undoResult?.length).toBe(3);

      expect(world.size).toBe(3);
    });

    it('clear on empty world returns 0 and records nothing', () => {
      const world = new BlockWorld();

      const removedCount = world.clear();
      expect(removedCount).toBe(0);
      expect(world.undo()).toBeNull();
    });

    it('undo keeps at most MAX_UNDO steps', () => {
      const world = new BlockWorld();

      // Place 501 blocks in 501 distinct valid cells
      for (let i = 0; i <= 500; i++) {
        const result = world.place({ x: i, y: 0, z: 0 }, 0);
        expect(result).toBe('placed');
      }

      // Expect undo to be not null 500 times in a row
      for (let i = 0; i < 500; i++) {
        expect(world.undo()).not.toBeNull();
      }

      // One more undo should be null
      expect(world.undo()).toBeNull();

      // Expect blocks() to equal exactly a one-element list holding the first placed cell and its type
      const remaining = world.blocks();
      expect(remaining).toEqual([{ cell: { x: 0, y: 0, z: 0 }, type: 0 }]);
    });

    it('replaceAll validates and replaces correctly', () => {
      const world = new BlockWorld();

      // Invalid: too many blocks
      const tooMany = Array.from({ length: MAX_BLOCKS + 1 }, (_, i) => ({
        cell: { x: i, y: 0, z: 0 },
        type: 0 as BlockType,
      }));
      expect(world.replaceAll(tooMany)).toBe('invalid');

      // Invalid: duplicate cells
      const duplicates = [
        { cell: { x: 0, y: 0, z: 0 }, type: 0 as BlockType },
        { cell: { x: 0, y: 0, z: 0 }, type: 1 as BlockType },
      ];
      expect(world.replaceAll(duplicates)).toBe('invalid');

      // Invalid: invalid cell
      const invalidCell = [
        { cell: { x: CELL_MIN - 1, y: 0, z: 0 }, type: 0 as BlockType },
      ];
      expect(world.replaceAll(invalidCell)).toBe('invalid');

      // Invalid: invalid type
      const invalidType = [
        { cell: { x: 0, y: 0, z: 0 }, type: 5 as BlockType },
      ];
      expect(world.replaceAll(invalidType)).toBe('invalid');

      // Valid: replaces world and clears undo history
      const valid = [
        { cell: { x: 0, y: 0, z: 0 }, type: 0 as BlockType },
        { cell: { x: 1, y: 0, z: 0 }, type: 1 as BlockType },
      ];
      expect(world.replaceAll(valid)).toBe('ok');
      expect(world.size).toBe(2);
      expect(world.undo()).toBeNull(); // History was cleared

      // Valid: can undo after replaceAll
      world.place({ x: 2, y: 0, z: 0 }, 2);
      const undo = world.undo();
      expect(undo).not.toBeNull();
    });

    it('replaceAll rejects non-integer types without throwing', () => {
      // Test with world that has one placed block for undo verification
      const world = new BlockWorld();
      world.place({ x: 10, y: 0, z: 0 }, 0);

      // Test type 1.5
      let result = world.replaceAll([{ cell: { x: 0, y: 0, z: 0 }, type: 1.5 as unknown as BlockType }]);
      expect(result).toBe('invalid');
      expect(world.blocks()).toEqual([{ cell: { x: 10, y: 0, z: 0 }, type: 0 }]);
      expect(world.undo()).not.toBeNull(); // original block still there

      // Test NaN
      const world2 = new BlockWorld();
      world2.place({ x: 10, y: 0, z: 0 }, 0);
      result = world2.replaceAll([{ cell: { x: 0, y: 0, z: 0 }, type: NaN as unknown as BlockType }]);
      expect(result).toBe('invalid');
      expect(world2.blocks()).toEqual([{ cell: { x: 10, y: 0, z: 0 }, type: 0 }]);
      expect(world2.undo()).not.toBeNull();

      // Test 5e-324 (smallest positive subnormal)
      const world3 = new BlockWorld();
      world3.place({ x: 10, y: 0, z: 0 }, 0);
      result = world3.replaceAll([{ cell: { x: 0, y: 0, z: 0 }, type: 5e-324 as unknown as BlockType }]);
      expect(result).toBe('invalid');
      expect(world3.blocks()).toEqual([{ cell: { x: 10, y: 0, z: 0 }, type: 0 }]);
      expect(world3.undo()).not.toBeNull();

      // Test undefined
      const world4 = new BlockWorld();
      world4.place({ x: 10, y: 0, z: 0 }, 0);
      result = world4.replaceAll([{ cell: { x: 0, y: 0, z: 0 }, type: undefined as unknown as BlockType }]);
      expect(result).toBe('invalid');
      expect(world4.blocks()).toEqual([{ cell: { x: 10, y: 0, z: 0 }, type: 0 }]);
      expect(world4.undo()).not.toBeNull();

      // Test null
      const world5 = new BlockWorld();
      world5.place({ x: 10, y: 0, z: 0 }, 0);
      result = world5.replaceAll([{ cell: { x: 0, y: 0, z: 0 }, type: null as unknown as BlockType }]);
      expect(result).toBe('invalid');
      expect(world5.blocks()).toEqual([{ cell: { x: 10, y: 0, z: 0 }, type: 0 }]);
      expect(world5.undo()).not.toBeNull();

      // Test string "2"
      const world6 = new BlockWorld();
      world6.place({ x: 10, y: 0, z: 0 }, 0);
      result = world6.replaceAll([{ cell: { x: 0, y: 0, z: 0 }, type: "2" as unknown as BlockType }]);
      expect(result).toBe('invalid');
      expect(world6.blocks()).toEqual([{ cell: { x: 10, y: 0, z: 0 }, type: 0 }]);
      expect(world6.undo()).not.toBeNull();

      // Test boolean true
      const world7 = new BlockWorld();
      world7.place({ x: 10, y: 0, z: 0 }, 0);
      result = world7.replaceAll([{ cell: { x: 0, y: 0, z: 0 }, type: true as unknown as BlockType }]);
      expect(result).toBe('invalid');
      expect(world7.blocks()).toEqual([{ cell: { x: 10, y: 0, z: 0 }, type: 0 }]);
      expect(world7.undo()).not.toBeNull();

      // Test list where first entry is valid, second has type 2.5
      const world8 = new BlockWorld();
      world8.place({ x: 10, y: 0, z: 0 }, 0);
      const listWithInvalidSecond = [
        { cell: { x: 0, y: 0, z: 0 }, type: 0 as BlockType },
        { cell: { x: 1, y: 0, z: 0 }, type: 2.5 as unknown as BlockType },
      ];
      result = world8.replaceAll(listWithInvalidSecond);
      expect(result).toBe('invalid');
      expect(world8.blocks()).toEqual([{ cell: { x: 10, y: 0, z: 0 }, type: 0 }]);
      expect(world8.undo()).not.toBeNull();
    });
  });
});
