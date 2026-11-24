import { defineConfig } from 'vite';

export default defineConfig({
  esbuild: {
    target: 'esnext',
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        main: 'index.html',
        bianliang: 'bianliang-realm.html',
      },
    },
  },
});
