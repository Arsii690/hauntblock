// HauntBlock · core · arsii
import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import {
  quantizeRoom,
  packRoom,
  unpackRoom,
  toBase64Url,
  fromBase64Url,
  encodeRoom,
  decodeRoom,
} from '../src/core/codec.js';

const gdim = fc.integer({ min: 1, max: 12 });

const roomArb = fc.tuple(gdim, gdim, fc.integer({ min: 0, max: 0xffffffff })).chain(([gw, gh, seed]) =>
  fc
    .tuple(
      fc.uint8Array({ minLength: gw * gh * 3, maxLength: gw * gh * 3 }),
      fc.uint8Array({ minLength: gw * gh, maxLength: gw * gh }),
    )
    .map(([colors, depth]) => ({ gw, gh, seed, colors, depth })),
);

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.split('');
const b64Text = fc.string({ unit: fc.constantFrom(...B64_CHARS) });

describe('codec', () => {
  it('quantizes to multiples of 17 and keeps the seed as uint32', () => {
    fc.assert(
      fc.property(roomArb, ({ gw, gh, colors, depth }) => {
        const q = quantizeRoom({ gw, gh, seed: -1, colors, depth });
        expect(q.seed).toBe(0xffffffff);
        for (let i = 0; i < colors.length; i++) expect(q.colors[i]).toBe((colors[i] >> 4) * 17);
        for (let i = 0; i < depth.length; i++) expect(q.depth[i]).toBe((depth[i] >> 4) * 17);
      }),
      { numRuns: 100 },
    );
  });

  it('packs to the documented byte layout', () => {
    const room = {
      gw: 2,
      gh: 1,
      seed: 0x01020304,
      colors: new Uint8Array([0x12, 0x34, 0x56, 0xab, 0xcd, 0xef]),
      depth: new Uint8Array([0x78, 0x9a]),
    };
    expect(Array.from(packRoom(room))).toEqual([
      72, 66, 1, 2, 1, 0x04, 0x03, 0x02, 0x01,
      0x13, 0x57,
      0xac, 0xe9,
    ]);
  });

  // Property 8
  it('unpackRoom(packRoom(r)) equals quantizeRoom(r), with length 9 + 2 * gw * gh', () => {
    fc.assert(
      fc.property(roomArb, (room) => {
        const bytes = packRoom(room);
        expect(bytes).toHaveLength(9 + 2 * room.gw * room.gh);
        expect(unpackRoom(bytes)).toEqual(quantizeRoom(room));
      }),
      { numRuns: 100 },
    );
  });

  it('decodeRoom(encodeRoom(r)) equals quantizeRoom(r) and the text is URL-safe', async () => {
    await fc.assert(
      fc.asyncProperty(roomArb, async (room) => {
        const text = await encodeRoom(room);
        expect(text).toMatch(/^[zr][A-Za-z0-9_-]*$/);
        expect(await decodeRoom(text)).toEqual(quantizeRoom(room));
      }),
      { numRuns: 100 },
    );
  });

  it('uses the "z" prefix when CompressionStream exists', async () => {
    const room = { gw: 1, gh: 1, seed: 5, colors: new Uint8Array(3), depth: new Uint8Array(1) };
    expect((await encodeRoom(room))[0]).toBe('z');
  });

  it('falls back to the "r" prefix without CompressionStream, and decodes it', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    try {
      await fc.assert(
        fc.asyncProperty(roomArb, async (room) => {
          const text = await encodeRoom(room);
          expect(text).toMatch(/^r[A-Za-z0-9_-]*$/);
          expect(await decodeRoom(text)).toEqual(quantizeRoom(room));
        }),
        { numRuns: 100 },
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('base64url round trips and uses no padding or + and /', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 200 }), (bytes) => {
        const text = toBase64Url(bytes);
        expect(text).toMatch(/^[A-Za-z0-9_-]*$/);
        expect(fromBase64Url(text)).toEqual(bytes);
      }),
      { numRuns: 100 },
    );
  });

  it('unpackRoom rejects a bad header, version or length', () => {
    const room = { gw: 3, gh: 2, seed: 9, colors: new Uint8Array(18), depth: new Uint8Array(6) };
    const good = packRoom(room);
    const badMagic = good.slice();
    badMagic[0] = 0;
    const badVersion = good.slice();
    badVersion[2] = 2;
    expect(() => unpackRoom(badMagic)).toThrow(Error);
    expect(() => unpackRoom(badVersion)).toThrow(Error);
    expect(() => unpackRoom(good.slice(0, good.length - 1))).toThrow(Error);
    expect(() => unpackRoom(new Uint8Array(good.length + 1))).toThrow(Error);
    expect(() => unpackRoom(new Uint8Array(3))).toThrow(Error);
  });

  // Property 9
  it('decodeRoom throws for a bad prefix', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string().filter((s) => s[0] !== 'z' && s[0] !== 'r'),
        async (text) => {
          await expect(decodeRoom(text)).rejects.toThrow(Error);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('decodeRoom throws for bad characters', async () => {
    const badChar = fc.constantFrom('+', '/', '=', ' ', '!', '.', '%', 'é', '\n');
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('z', 'r'), b64Text, badChar, b64Text, async (prefix, a, bad, b) => {
        await expect(decodeRoom(prefix + a + bad + b)).rejects.toThrow(Error);
      }),
      { numRuns: 100 },
    );
  });

  it('decodeRoom throws for well-formed text that is not a room', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('z', 'r'), b64Text, async (prefix, body) => {
        // Random base64url text is only a room by astronomically unlikely chance.
        const text = prefix + body;
        let ok = false;
        try {
          await decodeRoom(text);
          ok = true;
        } catch (err) {
          expect(err).toBeInstanceOf(Error);
        }
        // A valid "r" room starts with the bytes "HB\x01", base64url "SEI"; refuse anything else.
        if (!text.startsWith('rSEI')) expect(ok).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});
