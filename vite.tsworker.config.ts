import { defineConfig } from 'vite';

// The TypeScript compiler worker, built on its own to /ts-worker.js (strict CSP, no eval).
export default defineConfig({
  publicDir: false,
  build: {
    target: 'es2022',
    minify: true,
    outDir: 'dist',
    emptyOutDir: false,
    lib: { entry: 'src/ts-worker.ts', formats: ['es'], fileName: () => 'ts-worker.js' },
  },
});
