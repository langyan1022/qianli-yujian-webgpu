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
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        main: 'index.html',
        bianliang: 'bianliang-realm.html',
      },
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('/vendor/three') || norm.includes('/node_modules/three')) {
            return 'three-webgpu';
          }
          if (norm.includes('/src/bianliang/') || norm.includes('/src/song-imperial-bianliang.js') || norm.includes('/src/bianliang-')) {
            return 'bianliang-city';
          }
          if (norm.includes('/src/wuxia/') || norm.includes('/src/song-wuxia-wonders-and-camps.js')) {
            return 'world-wuxia';
          }
          if (norm.includes('/src/landmarks/') || norm.includes('/src/song-city-landmarks.js') || norm.includes('/src/song-architecture-kit.js') || norm.includes('/src/song-city-wall-kit.js')) {
            return 'world-landmarks';
          }
          if (norm.includes('/src/song-county-town.js') || norm.includes('/src/song-water-city.js') || norm.includes('/src/song-northern-frontier.js') || norm.includes('/src/song-market-towns.js') || norm.includes('/src/song-mountain-sanctuaries.js')) {
            return 'world-towns';
          }
          if (norm.includes('/src/tsl/')) {
            return 'tsl-shaders';
          }
        },
      },
    },
  },
});
