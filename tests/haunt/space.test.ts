import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  videoToScreen,
  screenToWorld,
  worldHeightForPixels,
  findBrightBlob,
  materialForColor,
} from '../../src/haunt/space';

describe('space', () => {
  describe('videoToScreen', () => {
    it('HF3.1: the video centre always maps to the screen centre', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 4000 }),
          fc.integer({ min: 100, max: 4000 }),
          fc.integer({ min: 100, max: 4000 }),
          fc.integer({ min: 100, max: 4000 }),
          fc.boolean(),
          (videoW, videoH, screenW, screenH, mirror) => {
            const { x, y } = videoToScreen(0.5, 0.5, videoW, videoH, screenW, screenH, mirror);
            expect(Math.abs(x - screenW / 2)).toBeLessThan(0.5);
            expect(Math.abs(y - screenH / 2)).toBeLessThan(0.5);
          }
        )
      );
    });
  });

  describe('screenToWorld', () => {
    it('HF3.2: projecting the result back gives the same pixel (within 0.5 px)', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 2000 }),
          fc.integer({ min: 100, max: 2000 }),
          fc.integer({ min: 100, max: 2000 }),
          fc.integer({ min: 100, max: 2000 }),
          fc.float({ min: Math.fround(0.1), max: Math.fround(10) }).filter((d) => !isNaN(d)),
          fc.integer({ min: 30, max: 120 }),
          (px, py, screenW, screenH, depth, fovDeg) => {
            px = px % screenW;
            py = py % screenH;
            const world = screenToWorld(px, py, depth, screenW, screenH, fovDeg);

            const fovRad = (fovDeg * Math.PI) / 180;
            const halfHeight = depth * Math.tan(fovRad / 2);
            const halfWidth = halfHeight * (screenW / screenH);

            const nx = world.x / (2 * halfWidth) + 0.5;
            const ny = 0.5 - world.y / (2 * halfHeight);

            const backPx = nx * screenW;
            const backPy = ny * screenH;

            expect(Math.abs(backPx - px)).toBeLessThan(0.5);
            expect(Math.abs(backPy - py)).toBeLessThan(0.5);
            expect(Math.abs(world.z + depth)).toBeLessThan(0.001);
          }
        )
      );
    });
  });

  describe('findBrightBlob', () => {
    it('HF3.3: empty image gives null', () => {
      const gray = new Uint8Array(100 * 100).fill(0);
      const result = findBrightBlob(gray, 100, 100);
      expect(result).toBeNull();
    });

    it('HF3.4: a single 3x3 bright square is found with the right centre', () => {
      const w = 10;
      const h = 10;
      const gray = new Uint8Array(w * h).fill(0);

      for (let y = 3; y < 6; y++) {
        for (let x = 3; x < 6; x++) {
          gray[y * w + x] = 255;
        }
      }

      const result = findBrightBlob(gray, w, h);
      expect(result).not.toBeNull();
      if (result) {
        expect(Math.abs(result.cx - 0.4)).toBeLessThan(0.05);
        expect(Math.abs(result.cy - 0.4)).toBeLessThan(0.05);
      }
    });

    it('HF3.5: a region bigger than maxAreaFrac gives null', () => {
      const w = 10;
      const h = 10;
      const gray = new Uint8Array(w * h).fill(255);

      const result = findBrightBlob(gray, w, h, 235, 3, 0.15);
      expect(result).toBeNull();
    });
  });

  describe('materialForColor', () => {
    it('HF3.6: a brown colour returns wood', () => {
      const brown = materialForColor(0.6, 0.4, 0.2);
      expect(brown).toBe('wood');
    });

    it('HF3.7: a grey colour returns stone', () => {
      const grey = materialForColor(0.5, 0.5, 0.5);
      expect(grey).toBe('stone');
    });
  });
});
