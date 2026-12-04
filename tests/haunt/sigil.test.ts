// Hauntblock: Property tests for sigil encoding/decoding

import { describe, test, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeSigil, decodeSigil } from '../../src/haunt/sigil';

describe('Sigil', () => {
  test('LH7.1: decodeSigil(encodeSigil(s)) === s for any string', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        return decodeSigil(encodeSigil(s)) === s;
      }),
      { numRuns: 200 }
    );
  });

  test('encodeSigil("abc") does not contain the codes of "a", "b", "c" in order', () => {
    const encoded = encodeSigil('abc');
    const aCode = 'a'.charCodeAt(0);
    const bCode = 'b'.charCodeAt(0);
    const cCode = 'c'.charCodeAt(0);
    
    // Check that the codes are not in the original order
    const hasABC = 
      encoded.length >= 3 &&
      encoded[0] === aCode &&
      encoded[1] === bCode &&
      encoded[2] === cCode;
    
    expect(hasABC).toBe(false);
  });
});
