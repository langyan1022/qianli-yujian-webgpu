import * as THREE from 'three/webgpu';
import { villaX, villaZ } from './peach-terrace.js';

// One linear field for this island only. Paint the tread, lantern falloff
// and shade at the roots directly on the walking surface. Intersecting paths
// then share both the colour and the physical height of the terrain.
export function peachGroundcover() {
  const width = 1536, rows = 1280, pixel = .4;
  const size = new THREE.Vector2(width * pixel, rows * pixel);
  const origin = new THREE.Vector2(villaX - size.x / 2, villaZ - 235);
  const pixels = new Uint8Array(width * rows * 4);
  const map = new THREE.DataTexture(pixels, width, rows);
  map.name = 'peach-paths-lamplight-roots';
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;

  function dab(x, z, radius, channel) {
    const u = (x - origin.x) / pixel - .5, v = (z - origin.y) / pixel - .5, r = radius / pixel;
    const start = Math.max(0, Math.ceil(u - r)), end = Math.min(width - 1, Math.floor(u + r));
    const bottom = Math.max(0, Math.ceil(v - r)), top = Math.min(rows - 1, Math.floor(v + r));
    for (let j = bottom; j <= top; j++) for (let i = start; i <= end; i++) {
      const d = ((i-u)*(i-u) + (j-v)*(j-v)) / (r*r);
      if (d >= 1) continue;
      const k = (j * width + i) * 4 + channel;
      const a = channel === 0 ? 1 - d : (1 - d) ** 3;
      pixels[k] = Math.max(pixels[k], Math.round(a * 255));
    }
  }

  function path(samples, width) {
    // Subdivide segments at the texel scale so diagonals and junctions
    // stay smooth. The shader varies the verge with soil and turf grain.
    for (let i = 1; i < samples.length; i++) {
      const [x, , z] = samples[i - 1], [u, , v] = samples[i];
      const count = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / pixel));
      for (let k = 0; k <= count; k++) {
        dab(x + (u-x) * k/count, z + (v-z) * k/count, width * .69, 0);
      }
    }
  }

  return {
    map, size, origin, path,
    lamp: (x, z, radius) => dab(x, z, radius, 1),
    root: (x, z, scale) => dab(x, z, 1.6 + .95 * scale, 2),
  };
}
