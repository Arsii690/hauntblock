// HauntBlock · build config · arsii
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig(({ command, mode }) => ({
  // relative asset paths, so the build works from any folder or GitHub Pages sub-path
  base: './',
  // localhost counts as secure, but a phone on the same Wi-Fi needs HTTPS for the camera:
  // `npm run dev:phone` serves a self-signed certificate (accept the warning once on the phone)
  plugins: command === 'serve' && mode === 'phone' ? [basicSsl()] : [],
  build: { target: 'es2020', chunkSizeWarningLimit: 1200 },
  test: { environment: 'node', include: ['test/**/*.test.js'], testTimeout: 30000 },
}));
