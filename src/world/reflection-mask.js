import { Vector2, Vector3 } from 'three/webgpu';

// Only record transitions made by this pass. Several sites belong both to
// their own exclusion list and to the shared one. A second "false" must
// never overwrite the visibility that the main camera should see.
export function hideForReflection(hidden, object) {
  if (!object?.visible) return;
  hidden.push(object);
  object.visible = false;
}

export function restoreAfterReflection(hidden) {
  for (let i = hidden.length - 1; i >= 0; i--) hidden[i].visible = true;
  hidden.length = 0;
}

// The river uses a single-sample half-float buffer. Compiling against the
// multisampled main view leaves a second set of pipelines to build on the
// first submitted frame. Reuse the reflector's camera, target and visible
// objects. Its oblique waterline clip is only needed for the actual draw.
export async function prepareReflection(renderer,scene,camera,reflector,mask,onProgress) {
  const lens=reflector.getVirtualCamera(camera);
  const buffer=reflector.getRenderTarget(lens);
  const plane=reflector.target.getWorldPosition(new Vector3());
  const normal=reflector.target.getWorldDirection(new Vector3());
  camera.getWorldPosition(lens.position);
  lens.position.sub(plane).reflect(normal).add(plane);
  lens.up.set(0,1,0).transformDirection(camera.matrixWorld).reflect(normal);
  lens.lookAt(camera.getWorldDirection(new Vector3()).reflect(normal).add(lens.position));
  lens.near=camera.near;
  lens.far=Math.min(775,camera.far);
  lens.updateProjectionMatrix();
  const size=renderer.getDrawingBufferSize(new Vector2());
  const scale=reflector.resolutionScale;
  buffer.setSize(Math.round(size.x*scale),Math.round(size.y*scale));
  const target=renderer.getRenderTarget();
  const hidden=[];
  try {
    mask(hidden,camera);
    renderer.setRenderTarget(buffer);
    await renderer.compileAsync(scene,lens,null,onProgress);
  } finally {
    renderer.setRenderTarget(target);
    restoreAfterReflection(hidden);
  }
}
