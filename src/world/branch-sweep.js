import * as THREE from 'three/webgpu';

const tau = 2 * Math.PI;
export function geometryBuilder() {
  const positions = [], uvs = [], colors = [], indices = [], normals = [];
  const mark = () => positions.length / 3;
  function point(p, u, v, brightness, n, tint) {
    positions.push(p.x, p.y, p.z);
    uvs.push(u, v);
    if (tint) colors.push(brightness*tint.r, brightness*tint.g, brightness*tint.b);
    else colors.push(brightness, brightness, brightness);
    if (n) normals.push(n.x, n.y, n.z);
  }
  function strip(start, steps) {
    for (let i = 0; i < steps; i++) {
      const k = start + i, j = k + steps + 1;
      indices.push(k, k+1, j, k+1, j+1, j);
    }
  }
  function finish() {
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    mesh.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    mesh.setIndex(indices);
    mesh.computeBoundingSphere();
    return mesh;
  }
  return { mark, point, strip, finish };
}

export function branchSweep(wood, rand, metres, distant) {
  const dir = new THREE.Vector3(), axis = new THREE.Vector3(), bitangent = new THREE.Vector3();
  // Transport a ring frame down a curved stem. Parallel offsets keep the seam
  // on the same side, including on stems turning from vertical to horizontal.
  return function stem(knots, radii, sides, tint = 1) {
    const spin = rand() * tau;
    let v = rand(), base = wood.mark();
    if (distant) {
      // Keep the leader and major forks. Consume the same random numbers
      // as the near tree so every blossom stays on its own branch.
      if (knots.length <= 3 || radii[0] < .012 || tint < 1) return;
      sides = knots.length > 6 ? 4 : 3;
      const keep = knots.length > 6 ? [0,2,4,6,knots.length-1] : [0,2,3];
      knots = keep.map(i => knots[i]);
      radii = keep.map(i => radii[i]);
    }
    for (let k = 0; k < knots.length; k++) {
      const p = knots[k];
      dir.subVectors(knots[Math.min(k+1, knots.length-1)], knots[Math.max(k-1, 0)]).normalize();
      if (k === 0) axis.set(0, 0, 1);
      axis.addScaledVector(dir, -axis.dot(dir)).normalize();
      bitangent.crossVectors(dir, axis);
      if (k) v += p.distanceTo(knots[k-1]) * metres / 2.27;
      for (let j = 0; j <= sides; j++) {
        const a = (j % sides) * tau / sides + spin;
        const f = 1 + .095 * Math.sin(3*a + k*.4) + .071 * Math.cos(5*a - k*.38);
        const n = axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(bitangent, Math.sin(a));
        const pt = p.clone().addScaledVector(n, radii[k] * f);
        const shade = tint * THREE.MathUtils.clamp(.67 + pt.y * 2, .43, 1.06) * (.97 + .18 * Math.sin(3*a + .5*k));
        n.addScaledVector(dir, (radii[0] - radii.at(-1)) / knots[0].distanceTo(knots.at(-1))).normalize();
        wood.point(pt, j / sides * (sides >= 10 ? 1 : .42) + spin, v, shade, n);
      }
      if (k) wood.strip(base + (k-1) * (sides+1), sides);
    }
  };
}
