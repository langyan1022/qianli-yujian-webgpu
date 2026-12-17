import { buildTerrainLevels, prepareTerrainLevels, terrainLocks } from './terrain-levels.js';

// Adjacent sectors may share one vertex array. At most one source is
// kept in this worker, which is terminated after the last index packet.
let positions,locked;
self.onmessage = async ({ data }) => {
  try {
    await prepareTerrainLevels();
    if(data.positions){
      positions=data.positions;
      locked=terrainLocks(positions,data.protectedHalf);
    }
    const parts = buildTerrainLevels(positions,data.indices,384,data.protectedHalf,locked);
    const buffers = new Set();
    for (const part of parts) {
      for (const level of part.levels) buffers.add(level.buffer);
    }
    self.postMessage({ id: data.id, parts }, [...buffers]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
