import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

// A patch owns whole triangles. Shared patch edges and the coast cut lines
// are immutable at every level, even if neighbouring patches select different LODs.
export function terrainLocks(positions, protectedHalf=0){
  const locked = new Uint8Array(positions.length / 3);
  for (let v = 0; v < locked.length; v++) {
    if (positions[3*v+1] <= .36 || (protectedHalf &&
      Math.abs(positions[3*v])<=protectedHalf&&Math.abs(positions[3*v+2])<=protectedHalf)) locked[v]=1;
  }
  return locked;
}

export function buildTerrainLevels(positions, indices, span = 384, protectedHalf=0, locked=terrainLocks(positions,protectedHalf)) {
  const patches = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i+1] * 3, c = indices[i+2] * 3;
    // Beyond the capital, the upper and lower edges of the towpath
    // still share the cut faces of the river wall. Pin both banks.
    if(protectedHalf && (positions[a+1]<=.36||positions[b+1]<=.36||positions[c+1]<=.36)){
      locked[a/3]=locked[b/3]=locked[c/3]=1;
    }
    const x = positions[a] + positions[b] + positions[c];
    const z = positions[a+2] + positions[b+2] + positions[c+2];
    const key = Math.floor(x / (span*3)) * 65536 + Math.floor(z / (span*3));
    let part = patches.get(key);
    if (!part) {
      part = {minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, indices: []};
      patches.set(key, part);
    }
    part.indices.push(indices[i], indices[i+1], indices[i+2]);
    part.minX = Math.min(part.minX, positions[a], positions[b], positions[c]);
    part.maxX = Math.max(part.maxX, positions[a], positions[b], positions[c]);
    part.minZ = Math.min(part.minZ, positions[a+2], positions[b+2], positions[c+2]);
    part.maxZ = Math.max(part.maxZ, positions[a+2], positions[b+2], positions[c+2]);
  }
  const result = [];
  const noAttributes = new Float32Array(0);
  const options = ['Sparse', 'LockBorder', 'ErrorAbsolute'];
  for (const part of patches.values()) {
    const fine = new indices.constructor(part.indices);
    delete part.indices;
    const protectedPatch=protectedHalf&&part.minX>=-protectedHalf&&part.maxX<=protectedHalf&&
      part.minZ>=-protectedHalf&&part.maxZ<=protectedHalf;
    const reduce = (input, fraction, error) => {
      if (protectedPatch || input.length < 450) return input;
      return MeshoptSimplifier.simplifyWithAttributes(input, positions, 3, noAttributes, 0,
        [], locked, 3 * Math.floor(input.length * fraction / 3), error, options)[0];
    };
    const middle = reduce(fine, .38, .32);
    const far = reduce(middle, .35, 1.1);
    result.push({ ...part, levels: [fine, middle, far] });
  }
  return result;
}

export async function prepareTerrainLevels() {
  if (!MeshoptSimplifier.supported) throw new Error('WebAssembly unavailable');
  await MeshoptSimplifier.ready;
}
