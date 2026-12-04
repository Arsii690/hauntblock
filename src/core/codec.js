// HauntBlock · core · arsii
// Room to URL-safe string and back. Pure: no DOM, no three.js (CompressionStream is a web/Node API).

/**
 * @typedef {{ gw: number, gh: number, seed: number, colors: Uint8Array, depth: Uint8Array }} Room
 */

const HEADER_BYTES = 9;
const VERSION = 1;
/** Largest packed room: 255 x 255 blocks. Used to cap decompressed size. */
const MAX_PACKED_BYTES = HEADER_BYTES + 2 * 255 * 255;

/**
 * Keep the top 4 bits of every colour channel and depth value (c becomes (c >> 4) * 17).
 * @param {Room} room
 * @returns {Room}
 */
export function quantizeRoom(room) {
  const colors = new Uint8Array(room.colors.length);
  for (let i = 0; i < colors.length; i++) colors[i] = (room.colors[i] >> 4) * 17;
  const depth = new Uint8Array(room.depth.length);
  for (let i = 0; i < depth.length; i++) depth[i] = (room.depth[i] >> 4) * 17;
  return { gw: room.gw, gh: room.gh, seed: room.seed >>> 0, colors, depth };
}

/**
 * @param {Room} room
 * @returns {Uint8Array} 9 + 2 * gw * gh bytes
 */
export function packRoom(room) {
  const { gw, gh } = room;
  const n = gw * gh;
  const bytes = new Uint8Array(HEADER_BYTES + 2 * n);
  bytes[0] = 72; // H
  bytes[1] = 66; // B
  bytes[2] = VERSION;
  bytes[3] = gw;
  bytes[4] = gh;
  new DataView(bytes.buffer).setUint32(5, room.seed >>> 0, true);
  for (let k = 0; k < n; k++) {
    const o = HEADER_BYTES + k * 2;
    bytes[o] = ((room.colors[k * 3] >> 4) << 4) | (room.colors[k * 3 + 1] >> 4);
    bytes[o + 1] = ((room.colors[k * 3 + 2] >> 4) << 4) | (room.depth[k] >> 4);
  }
  return bytes;
}

/**
 * @param {Uint8Array} bytes
 * @returns {Room} already quantized
 * @throws {Error} on a bad header, version or length
 */
export function unpackRoom(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < HEADER_BYTES) {
    throw new Error('Room data is too short');
  }
  if (bytes[0] !== 72 || bytes[1] !== 66) throw new Error('Bad room header');
  if (bytes[2] !== VERSION) throw new Error('Unknown room version');
  const gw = bytes[3];
  const gh = bytes[4];
  if (gw < 1 || gh < 1) throw new Error('Bad room size');
  if (bytes.length !== HEADER_BYTES + 2 * gw * gh) throw new Error('Bad room length');
  const seed = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(5, true);
  const n = gw * gh;
  const colors = new Uint8Array(n * 3);
  const depth = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    const a = bytes[HEADER_BYTES + k * 2];
    const b = bytes[HEADER_BYTES + k * 2 + 1];
    colors[k * 3] = (a >> 4) * 17;
    colors[k * 3 + 1] = (a & 15) * 17;
    colors[k * 3 + 2] = (b >> 4) * 17;
    depth[k] = (b & 15) * 17;
  }
  return { gw, gh, seed, colors, depth };
}

/**
 * base64url without padding.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function toBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * @param {string} text
 * @returns {Uint8Array}
 * @throws {Error} on characters outside A-Z a-z 0-9 - _ or an impossible length
 */
export function fromBase64Url(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]*$/.test(text)) {
    throw new Error('Bad base64url text');
  }
  if (text.length % 4 === 1) throw new Error('Bad base64url length');
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * @param {Uint8Array} bytes
 * @returns {Promise<Uint8Array>}
 */
async function deflateRaw(bytes) {
  const stream = new Response(bytes).body.pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Inflate, refusing to produce more than a full 255 x 255 room (guards against decompression bombs).
 * @param {Uint8Array} bytes
 * @returns {Promise<Uint8Array>}
 */
async function inflateRaw(bytes) {
  let total = 0;
  const limit = new TransformStream({
    transform(chunk, controller) {
      total += chunk.length;
      if (total > MAX_PACKED_BYTES) throw new Error('Room data is too large');
      controller.enqueue(chunk);
    },
  });
  const stream = new Response(bytes).body
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .pipeThrough(limit);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * "z" + base64url(deflate-raw(pack)) when CompressionStream exists, else "r" + base64url(pack).
 * @param {Room} room
 * @returns {Promise<string>}
 */
export async function encodeRoom(room) {
  const packed = packRoom(room);
  if (typeof CompressionStream !== 'undefined') {
    return 'z' + toBase64Url(await deflateRaw(packed));
  }
  return 'r' + toBase64Url(packed);
}

/**
 * Inverse of encodeRoom for both prefixes.
 * @param {string} text
 * @returns {Promise<Room>}
 * @throws {Error} on anything that is not a valid encoded room
 */
export async function decodeRoom(text) {
  if (typeof text !== 'string' || text.length < 1) throw new Error('Empty room text');
  const prefix = text[0];
  if (prefix !== 'z' && prefix !== 'r') throw new Error('Unknown room prefix');
  const raw = fromBase64Url(text.slice(1));
  if (prefix === 'r') return unpackRoom(raw);
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot open compressed rooms');
  }
  let packed;
  try {
    packed = await inflateRaw(raw);
  } catch (err) {
    throw new Error('Room data is damaged');
  }
  return unpackRoom(packed);
}
