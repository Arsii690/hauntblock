// Hauntblock: Key encoding/decoding for the Decart API key disguise

export function encodeSigil(s: string): number[] {
  const codes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    codes.push(s.charCodeAt(i) ^ 0x5a);
  }
  return codes.reverse();
}

export function decodeSigil(a: number[]): string {
  const reversed = [...a].reverse();
  let result = '';
  for (let i = 0; i < reversed.length; i++) {
    result += String.fromCharCode(reversed[i] ^ 0x5a);
  }
  return result;
}
