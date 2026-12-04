import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';

// Encode sigil (duplicated from src/haunt/sigil.ts to avoid import complexity)
function encodeSigil(s: string): number[] {
  const codes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    codes.push(s.charCodeAt(i) ^ 0x5a);
  }
  return codes.reverse();
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const key = env.VITE_DECART_KEY || process.env.VITE_DECART_KEY || '';
  const sigil = key ? encodeSigil(key) : [];

  return {
    base: './',
    define: {
      __HAUNT_SIGIL__: JSON.stringify(sigil),
    },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
      globals: true,
    },
  };
});
