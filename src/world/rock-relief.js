import { DataTexture, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three/webgpu';

// The unclipped height grid is the prefix of the final coast mesh.
// Compare opposite horizons so even steep planar faces don't self-occlude.
export function bakeRidgeLight(position, divisions, rx, rz, depthDivisions = divisions) {
  const side = divisions + 1;
  const spacingX = 2 * rx / divisions, spacingZ = 2 * rz / depthDivisions;
  const diag = Math.hypot(spacingX, spacingZ);
  const axes = [[1,0,spacingX],[0,1,spacingZ],[1,1,diag],[1,-1,diag]];
  const light = new Float32Array(position.count).fill(1);
  const xyz = position.array;
  for (let j = 1; j < depthDivisions; j++) for (let i = 1; i < divisions; i++) {
    const k = j * side + i, y = xyz[k * 3 + 1];
    if (y <= .4) continue;
    let hollow = 0, crest = 0;
    for (let a = 0; a < axes.length; a++) {
      const axis = axes[a], dx = axis[0], dz = axis[1], offset = dx + dz * side;
      let rise = -Infinity, fall = -Infinity;
      for (let s = 1; s <= 8; s *= 2) {
        if (dx && (i < s || i+s > divisions) || dz && (j < s || j+s > depthDivisions)) break;
        const scale = 1 / (s * axis[2]);
        rise = Math.max(rise, (xyz[(k+s*offset)*3+1] - y) * scale);
        fall = Math.max(fall, (xyz[(k-s*offset)*3+1] - y) * scale);
      }
      const obscured = rise / Math.sqrt(1 + rise*rise) + fall / Math.sqrt(1 + fall*fall);
      hollow += Math.max(0, obscured);
      crest += Math.max(0, -obscured);
    }
    const strength = Math.min(1, (y-.4)/6);
    light[k] += strength * (Math.min(.21, crest*.13) - Math.min(.60, hollow*.255));
  }
  return light;
}

// One seamless mip chain shared by the mineral and soil materials. R stores
// fractured bedrock, G stores litter, B stores seams, A is the noise lattice.
let packed;
export function rockReliefTexture() {
  if (packed) return packed;
  const size = 512, data = new Uint8Array(size * size * 4);
  const lattice = new Float32Array(size * size);
  let seed = 217719;
  for (let i = 0; i < lattice.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    lattice[i] = seed / 4294967296;
  }
  const field = (u,v,n) => {
    const x = u*n, y = v*n, i = Math.floor(x), j = Math.floor(y);
    const ax = i & (n-1), bx = (i+1) & (n-1);
    const ay = (j & (n-1))*size, by = ((j+1) & (n-1))*size;
    const fx = x-i, fy = y-j;
    const tx = fx*fx*(3-2*fx), ty = fy*fy*(3-2*fy);
    return (lattice[ax+ay]*(1-tx)+lattice[bx+ay]*tx)*(1-ty)
      + (lattice[ax+by]*(1-tx)+lattice[bx+by]*tx)*ty;
  };
  const pack = value => Math.round(Math.max(0, Math.min(1,value))*255);
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const i = z*size+x, u = x/size, v = z/size;
    const warp = .068*field(u,v,8)+.024*field(u,v,32)+.011*field(u,v,128);
    const p = u+warp, q = v-warp*.52;
    const fracture = Math.abs(field(p,q,8)*2-1);
    const seam = Math.max(0, 1-fracture*8)**2;
    const flake = Math.abs(field(p+q,q-p,32)*2-1);
    const grain = field(u,v,128)*.55 + field(u,v,256)*.27 + lattice[i]*.18;
    const chip = Math.max(0, 1-flake*5);
    data[4*i] = pack(.18 + fracture*.34 + flake*.24 + grain*.25 - seam*.14 - chip*.08);
    data[4*i+1] = pack(grain*.82 + field(p,q,32)*.43 + lattice[i]*.27 - .26);
    data[4*i+2] = pack(seam*.95 + chip*.40 + (grain-.35)*.3);
    data[4*i+3] = pack(lattice[i]);
  }
  packed = new DataTexture(data, size, size);
  packed.name = 'shale-and-soil';
  packed.wrapS = packed.wrapT = RepeatWrapping;
  packed.generateMipmaps = true;
  packed.minFilter = LinearMipmapLinearFilter;
  packed.magFilter = LinearFilter;
  packed.needsUpdate = true;
  return packed;
}
