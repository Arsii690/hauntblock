// HauntBlock · core · arsii
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  PALETTE,
  hexToRgb,
  rgbToHex,
  rgbToLab,
  deltaE,
  nearestPaletteIndex,
  buildLut,
} from '../src/core/palette.js';

const channel = fc.integer({ min: 0, max: 255 });
const rgbArb = fc.tuple(channel, channel, channel);
const hexDigit = fc.constantFrom(...'0123456789abcdefABCDEF'.split(''));

describe('palette', () => {
  // Property 1
  it('is fixed: 24 unique colours, each nearest to itself', () => {
    expect(PALETTE).toHaveLength(24);
    expect(new Set(PALETTE.map((p) => p.hex.toUpperCase())).size).toBe(24);
    expect(new Set(PALETTE.map((p) => p.id)).size).toBe(24);
    expect(PALETTE[0]).toEqual({ id: 'void_black', name: 'void black', hex: '#0E0B16' });
    expect(PALETTE[1].id).toBe('candle_wax');
    expect(PALETTE[2].id).toBe('crypt_shadow');
    expect(PALETTE[3].id).toBe('pumpkin_orange');
    expect(PALETTE[23].id).toBe('spirit_blue');
    for (let i = 0; i < PALETTE.length; i++) {
      expect(PALETTE[i].hex).toMatch(/^#[0-9A-F]{6}$/);
      expect(nearestPaletteIndex(hexToRgb(PALETTE[i].hex))).toBe(i);
    }
  });

  // Property 2
  it('nearest is nearest', () => {
    const labs = PALETTE.map((p) => rgbToLab(hexToRgb(p.hex)));
    fc.assert(
      fc.property(rgbArb, (rgb) => {
        const lab = rgbToLab(rgb);
        const idx = nearestPaletteIndex(rgb);
        const best = deltaE(lab, labs[idx]);
        for (let i = 0; i < labs.length; i++) {
          expect(best).toBeLessThanOrEqual(deltaE(lab, labs[i]));
        }
      }),
      { numRuns: 100 },
    );
  });

  it('converts to Lab with L in 0..100', () => {
    const black = rgbToLab([0, 0, 0]);
    const white = rgbToLab([255, 255, 255]);
    expect(black[0]).toBeCloseTo(0, 3);
    expect(white[0]).toBeCloseTo(100, 1);
    expect(white[1]).toBeCloseTo(0, 1);
    expect(white[2]).toBeCloseTo(0, 1);
  });

  // Property 3
  it('LUT agrees with nearest', () => {
    const palHex = new Set(PALETTE.map((p) => p.hex));
    for (const size of [4, 32]) {
      const lut = buildLut(size);
      expect(lut.size).toBe(size);
      expect(lut.width).toBe(size * size);
      expect(lut.height).toBe(size);
      expect(lut.data).toHaveLength(lut.width * lut.height * 4);
      const texel = (r, g, b) => {
        const o = (g * lut.width + (r + b * size)) * 4;
        return [lut.data[o], lut.data[o + 1], lut.data[o + 2], lut.data[o + 3]];
      };
      // Every texel is a palette colour with alpha 255.
      for (let o = 0; o < lut.data.length; o += 4) {
        expect(palHex.has(rgbToHex([lut.data[o], lut.data[o + 1], lut.data[o + 2]]))).toBe(true);
        expect(lut.data[o + 3]).toBe(255);
      }
      // Sampled texels equal the nearest palette colour of their bin centre.
      const bin = fc.integer({ min: 0, max: size - 1 });
      fc.assert(
        fc.property(bin, bin, bin, (r, g, b) => {
          const centre = [r, g, b].map((v) => Math.round((v * 255) / (size - 1)));
          const expected = hexToRgb(PALETTE[nearestPaletteIndex(centre)].hex);
          expect(texel(r, g, b)).toEqual([...expected, 255]);
        }),
        { numRuns: 100 },
      );
    }
  });

  // Property 4
  it('hex round trip', () => {
    fc.assert(
      fc.property(fc.string({ unit: hexDigit, minLength: 6, maxLength: 6 }), (digits) => {
        const h = '#' + digits;
        expect(rgbToHex(hexToRgb(h))).toBe(h.toUpperCase());
      }),
      { numRuns: 100 },
    );
  });

  it('rgbToHex then hexToRgb returns the same colour', () => {
    fc.assert(
      fc.property(rgbArb, (rgb) => {
        expect(hexToRgb(rgbToHex(rgb))).toEqual(rgb);
      }),
      { numRuns: 100 },
    );
  });
});
