import { InstancedMesh, Matrix4, StreamDrawUsage } from 'three/webgpu';
import { uploadInstances } from '../instance-upload.js';

// Put each batch beside the actual boats. The city and its reflection mask
// still gate the whole fleet. Skippers, passengers, wake, collision and
// right-of-way continue to use their independent simulation objects.
export function canalFleet(root, boats) {
  const sets = new Map();
  function collect(boat, parent) {
    for (const part of parent.children) {
      // The moored barges' individual shadow range is controlled by world.
      if (!part.isMesh || part.isInstancedMesh || part.isSkinnedMesh || part.castShadow ||
          part.layers.mask !== 1 || part.children.length || Array.isArray(part.material)) continue;
      const key = [part.geometry.id, part.material.id, part.receiveShadow, part.renderOrder].join('/');
      if (!sets.has(key)) sets.set(key, []);
      if (part.matrixAutoUpdate) part.updateMatrix();
      sets.get(key).push({ boat, parent, part });
    }
  }
  const entries = [];
  for (const boat of boats) {
    if (boat.parent !== root ||
        !(boat.name === 'jiangnan-wupeng-boat' || boat.name === 'jiangnan-pleasure-barge')) continue;
    entries.push(boat);
    collect(boat, boat);
    if (boat.userData.scullPivot) collect(boat, boat.userData.scullPivot);
  }
  const batches = [];
  for (const sources of sets.values()) {
    if (sources.length < 2) continue;
    const { part } = sources[0];
    const mesh = new InstancedMesh(part.geometry, part.material, sources.length);
    mesh.name = 'jinxi-fleet-' + (part.name || 'wupeng');
    mesh.receiveShadow = part.receiveShadow;
    mesh.renderOrder = part.renderOrder;
    mesh.instanceMatrix.setUsage(StreamDrawUsage);
    mesh.visible = false;
    mesh.count = 0;
    for (const { part } of sources) {
      part.layers.disable(0);
      // Only the root and scull pivot move. Keep the local matrix that
      // collect() put in the batch. The parent still drives matrixWorld.
      part.matrixAutoUpdate = false;
    }
    root.add(mesh);
    batches.push({ sources, mesh });
  }
  const transform = new Matrix4();
  function update() {
    if (!root.visible) return;
    // Called after the canal pilot sets the new heading and scull angle,
    // before scene matrices are committed. All hull fittings are rigid.
    for (const boat of entries) {
      if (!boat.visible) continue;
      if (boat.matrixAutoUpdate) boat.updateMatrix();
      const pivot = boat.userData.scullPivot;
      if (pivot?.matrixAutoUpdate) pivot.updateMatrix();
    }
    for (const { sources, mesh } of batches) {
      let n = 0;
      for (const { boat, parent, part } of sources) {
        if (!(boat.visible && parent.visible && part.visible)) continue;
        transform.copy(boat.matrix);
        if (parent !== boat) transform.multiply(parent.matrix);
        mesh.setMatrixAt(n++, transform.multiply(part.matrix));
      }
      mesh.count = n;
      mesh.visible = n !== 0;
      if (!n) continue;
      uploadInstances(mesh);
      mesh.computeBoundingSphere();
    }
  }
  return { update, batches };
}
