import { defineConfig } from 'vite';

// The sandbox worker is built on its own, to a fixed path (/exec-worker.js),
// so it gets its own CSP header (unsafe-eval allowed ONLY there, no network).
export default defineConfig({
  publicDir: false,
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: false,
    lib: { entry: 'src/exec-worker.ts', formats: ['es'], fileName: () => 'exec-worker.js' },
  },
});
