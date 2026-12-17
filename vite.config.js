import { defineConfig } from 'vite';

// Split the capital's large static graph along real module boundaries.
// Include each city dependency used to build landmarks once, including those
// the palace also imports, so the two chunks need no circular imports.
const isCity = path => path.includes('/src/bianliang/') ||
  path.endsWith('/src/song-imperial-bianliang.js') || path.includes('/src/bianliang-');
const landmarkModules = new WeakMap();
function cityChunk(id, {getModuleInfo, getModuleIds}) {
  let modules = landmarkModules.get(getModuleInfo);
  if (!modules) {
    modules = new Set();
    for (const path of getModuleIds()) {
      if (path.endsWith('/src/bianliang/bianliang-landmarks.js')) modules.add(path);
    }
    for (const path of modules) {
      for (const dep of getModuleInfo(path).importedIds) {
        if (isCity(dep)) modules.add(dep);
      }
    }
    landmarkModules.set(getModuleInfo, modules);
  }
  return modules.has(id) ? 'bianliang-landmarks' : 'bianliang-city';
}

export default defineConfig({
  esbuild: {
    target: 'esnext',
  },
  resolve: { dedupe: ['three'] },
  optimizeDeps: {
    // All four worlds share the linked source and must update together.
    exclude: ['three'],
    esbuildOptions: {
      target: 'esnext',
    },
  },
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      preserveEntrySignatures: 'exports-only',
      input: {
        main: 'index.html',
        bianliang: 'bianliang-realm.html',
        huaguo: 'huaguo-realm.html',
        'valley-engine': 'valley-engine.js',
      },
      output: {
        // The public valley film imports a stable ESM entry. Keep all hashed
        // engine chunks relative so it can also live under a subdirectory.
        entryFileNames: chunk => chunk.name === 'valley-engine' ? 'valley-engine.js' : 'assets/[name]-[hash].js',
        // Entry modules have DOM and renderer side effects. Keep shared dependencies
        // outside the realm entry so loading the scroll cannot start a second game.
        onlyExplicitManualChunks: true,
        manualChunks(id, graph) {
          const norm = id.replace(/\\/g, '/');
          if (norm.endsWith('/src/bianliang-realm.js')) return;
          if (norm.includes('/vendor/three') || norm.includes('/node_modules/three')) {
            if (norm.endsWith('/package.json')) return;
            if (norm.endsWith('/build/three.core.js')) return 'three-core';
            if (norm.endsWith('/build/three.module.js')) return 'three-webgl';
            if (norm.includes('/examples/jsm/loaders/') || norm.includes('/examples/jsm/utils/BufferGeometryUtils.js')) return;
            return 'three-webgpu';
          }
          if (isCity(norm)) return cityChunk(id, graph);
          if (norm.includes('/src/wuxia/') || norm.includes('/src/song-wuxia-wonders-and-camps.js')) {
            return 'world-wuxia';
          }
          if (norm.includes('/src/landmarks/') ||
              /\/src\/(?:waterfront-kit|song-interiors|song-city-landmarks|song-architecture-kit|song-city-wall-kit)\.js$/.test(norm)) {
            return 'world-landmarks';
          }
          if (norm.includes('/src/song-county-town.js') || norm.includes('/src/song-water-city.js') || norm.includes('/src/song-northern-frontier.js') || norm.includes('/src/song-market-towns.js') || norm.includes('/src/song-mountain-sanctuaries.js')) {
            return 'world-towns';
          }
          // Wind uniforms are created as soon as the material modules load.
          // Keep the pair in the same ESM chunk for every entry point.
          if (norm.includes('/src/tsl/') || norm.endsWith('/src/wind-field.js') || norm.endsWith('/src/world/rock-relief.js')) {
            return 'tsl-shaders';
          }
        },
      },
    },
  },
});
