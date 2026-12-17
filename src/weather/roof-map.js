import { DataTexture, DataUtils, HalfFloatType, NearestFilter, RedFormat } from 'three/webgpu';

// One quantised, world-aligned height field for rain, flakes, splashes and
// snow cover. Each texel is 18.75 cm. The overlap beyond the visible rain
// radius lets the camera move between refreshes without sliding the grid.
export const ROOF_SPAN = 144;
const size = 768, pitch = ROOF_SPAN / size, step = 32 * pitch;
const below = -16;
function heightOf(b) {
  const w = b.type === 'obb' ? b.hx * 2 : b.max[0] - b.min[0];
  const d = b.type === 'obb' ? b.hz * 2 : b.max[2] - b.min[2];
  if (Math.min(w,d) < .48 || w * d < 1.3) return null;
  // A bounding box over a pitched roof also contains air above the tiles.
  // Stop the rain at the eave line so snow can still reach the sloping roof.
  if (b.tag?.endsWith('roof') || b.tag?.endsWith('canopy')) return b.min[1] + .035;
  if (!b.isBridgeDeck && b.max[1] - b.min[1] < .095) return null;
  return b.max[1] - .032;
}

export function createRoofMap() {
  const data = new Uint16Array(size * size);
  const map = new DataTexture(data,size,size,RedFormat,HalfFloatType);
  map.name = 'weather-shelter';
  map.minFilter = map.magFilter = NearestFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  let baseX = 0, baseZ = 0, source = null;
  function paint(b) {
    const top = heightOf(b);
    if (top === null || top <= below) return;
    const code = DataUtils.toHalfFloat(top - below);
    const start = a => Math.max(0,Math.ceil(a / pitch - .5));
    const end = a => Math.min(size - 1,Math.floor(a / pitch - .5));
    const x0 = start(b.min[0] - baseX), x1 = end(b.max[0] - baseX);
    const z0 = start(b.min[2] - baseZ), z1 = end(b.max[2] - baseZ);
    const rotated = b.type === 'obb';
    for (let j = z0; j <= z1; j++) {
      const dz = baseZ + (j + .5) * pitch - b.cz;
      for (let i = x0; i <= x1; i++) {
        if (rotated) {
          const dx = baseX + (i + .5) * pitch - b.cx;
          if (Math.abs(dx*b.cos - dz*b.sin) > b.hx || Math.abs(dx*b.sin + dz*b.cos) > b.hz) continue;
        }
        const index = j * size + i;
        // Above the sentinel, positive binary16 values compare as integers.
        if (code > data[index]) data[index] = code;
      }
    }
  }
  function update(sim,x,z) {
    const nextX = Math.round(x/step)*step - ROOF_SPAN*.5;
    const nextZ = Math.round(z/step)*step - ROOF_SPAN*.5;
    if (source === sim && baseX === nextX && baseZ === nextZ) return false;
    baseX = nextX; baseZ = nextZ; source = sim;
    data.fill(0);
    if (sim?.boxGrid) {
      const cell = sim.boxCellSize;
      const seen = new Set();
      for (let i = Math.floor(baseX/cell); i <= Math.floor((baseX+ROOF_SPAN)/cell); i++) {
        for (let j = Math.floor(baseZ/cell); j <= Math.floor((baseZ+ROOF_SPAN)/cell); j++) {
          const bucket = sim.boxGrid.get(i+','+j);
          if (!bucket) continue;
          for (const b of bucket) {
            if (seen.has(b)) continue;
            seen.add(b);
            paint(b);
          }
        }
      }
    }
    map.needsUpdate = true;
    return true;
  }
  function heightAt(x,z) {
    const i = Math.floor((x-baseX)/pitch), j = Math.floor((z-baseZ)/pitch);
    if (i < 0 || j < 0 || i >= size || j >= size) return -Infinity;
    const code = data[j*size+i];
    return code ? DataUtils.fromHalfFloat(code) + below : -Infinity;
  }
  return {map,update,heightAt,below,get x(){return baseX;},get z(){return baseZ;}};
}
