// r188's WebGPU backend resends DynamicDrawUsage on *every pass*, even
// when no records changed. Use StreamDrawUsage on these explicitly updated
// buffers so the mirror, sun and camera can share one version.
export function uploadPrefix(attribute, count) {
  if (!count) return;
  let end = count * attribute.itemSize;
  // A turn can contract a batch before the previous change was drawn.
  // Keep pending tail slots valid in case the same instances come back.
  for (const range of attribute.updateRanges) end = Math.max(end, range.start + range.count);
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, end);
  attribute.needsUpdate = true;
}

export function uploadInstances(mesh) {
  uploadPrefix(mesh.instanceMatrix, mesh.count);
  if (mesh.instanceColor) uploadPrefix(mesh.instanceColor, mesh.count);
}
