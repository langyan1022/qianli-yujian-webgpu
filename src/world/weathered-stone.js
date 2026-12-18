import * as THREE from 'three/webgpu';

// Shallow flutes follow the bedding of a single outcrop. Shape the whole
// stone, so the exposed lip and the back seen from the moon gate agree.
export function gardenStone(seed, columns = 26, rows = 16) {
  const g = new THREE.SphereGeometry(1, columns, rows);
  const p = g.attributes.position, rgb = [];
  const stone = new THREE.Color(0x99998e), moss = new THREE.Color(0x606b46), tone = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const bed = y + x * .29 + z * .12;
    const vein = Math.cos(17 * bed + seed + .7 * Math.sin(6 * x + 3 * z));
    const lobe = Math.sin(6 * x + 2 * y + seed) * Math.cos(5 * z + y);
    const r = .94 + .157 * lobe - .13 * Math.max(0, vein) ** 3;
    p.setXYZ(i, x * r + y * .18, y + .076 * lobe, z * r);
    tone.copy(stone).lerp(moss, THREE.MathUtils.clamp(.29 - .64 * y + .27 * lobe, 0, 1));
    tone.multiplyScalar(.74 + .39 * y + .18 * lobe - .16 * vein);
    rgb.push(tone.r, tone.g, tone.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return g;
}

// A weathered lip below the seat, with a horizontal slab under the stool,
// the soles and the adjacent creel. The origin lies on the exposed top.
export function fishingLedge(seed) {
  const geometry = gardenStone(seed);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const cut = Math.min(0, p.getY(i) - .46);
    p.setXYZ(i, (p.getX(i) - .076) * 1.22, cut * .75, p.getZ(i) * 1.34);
  }
  geometry.computeVertexNormals();
  return geometry;
}
