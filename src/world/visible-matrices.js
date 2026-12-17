import { Object3D } from 'three/webgpu';

const standardUpdate = Object3D.prototype.updateMatrixWorld;

// Only assigned to a completely fixed branch. Its depth can be reused
// without walking the children again until the sun projection changes.
export function stationaryBranch() {}

// Simulation, skinning and the water pass share the committed scene. Skip
// culled branches, carrying a changed parent through the first visible frame.
// Cameras, skinned meshes and frozen groups keep their own Three hooks.
export function commitVisibleMatrices(node, force = false, casters = null) {
  if (!node.visible && !node.isBone) {
    if (force) node.matrixWorldNeedsUpdate = true;
    return;
  }
  const custom = node.updateMatrixWorld !== standardUpdate;
  // Pass only possible shadow branches on to the sun. Custom hooks own
  // their descendants (frozen scenery, skinned rigs and cameras).
  if (casters && (custom || (node.isMesh && node.castShadow))) {
    if (node.children.length || (node.isMesh && node.castShadow)) casters.push(node);
    casters = null;
  }
  if (custom) {
    node.updateMatrixWorld(force);
    return;
  }
  if (node.matrixAutoUpdate) node.updateMatrix();
  if (node.matrixWorldNeedsUpdate || force) {
    if (node.matrixWorldAutoUpdate) {
      if (node.parent) node.matrixWorld.multiplyMatrices(node.parent.matrixWorld, node.matrix);
      else node.matrixWorld.copy(node.matrix);
    }
    node.matrixWorldNeedsUpdate = false;
    force = true;
  }
  for (let i = 0; i < node.children.length; i++) {
    commitVisibleMatrices(node.children[i], force, casters);
  }
}
