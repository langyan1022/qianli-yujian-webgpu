// The shadow camera uses its own RenderObject in r188. Use the actor's exact
// skeleton, bind transform and mixer time with a cheaper silhouette mesh.
// Restore the current camera tier immediately, including on the mirror pass.
export function skinnedShadow(mesh, geometry) {
  if (!geometry) return;
  let saved;
  mesh.onBeforeShadow = () => {
    saved = mesh.geometry;
    mesh.geometry = geometry;
  };
  mesh.onAfterShadow = () => {
    if (saved) mesh.geometry = saved;
    saved = null;
  };
}
