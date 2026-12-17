import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Build one reusable mesh per piece of joinery. All positions are in the local
// coordinate system of house(), before the house is scaled and turned.
export function part(draw) {
  const pieces = [];
  function place(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const n = geometry.attributes.position.count;
    const shade = new THREE.Color(color);
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; ++i) shade.toArray(rgb, 3 * i);
    if (!geometry.attributes.color) geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    pieces.push(geometry);
  }
  const box = (w, h, d, ...args) => place(new THREE.BoxGeometry(w, h, d), ...args);
  draw(box, place);
  const result = mergeGeometries(pieces, false);
  pieces.forEach(g => g.dispose());
  return result;
}
