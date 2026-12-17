import {releaseSurfaceMaps} from '../tsl/surface-maps.js';
import { Frustum, Matrix4 } from 'three/webgpu';

// The scroll's document stays alive while a child realm owns the screen.
// Keep CPU geometry, texture sources, actor state and shaders. For the
// capital the new renderer loads its own hero, so release even the last
// panorama. Shorter excursions retain that view for a faster return.
export function parkScroll(renderer,scene,camera,pipeline,{retainView=true}={}) {
  const resident=renderer.info?.memoryMap;
  if(!renderer.backend?.isWebGPUBackend || !resident) return;
  const frustum=new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),
    camera.coordinateSystem,camera.reversedDepth);
  const hold=new Set(), cold=new Set(), used=new Set();
  const maps=['map','normalMap','roughnessMap','metalnessMap','aoMap','alphaMap','bumpMap','emissiveMap'];
  const protect=a=>{if(a)used.add(a.data||a);};
  function collect(o,active) {
    active=active&&o.visible;
    const geo=o.geometry;
    if(geo?.attributes?.position && o.material){
      const keep=active && (!o.frustumCulled || o.isSkinnedMesh || frustum.intersectsObject(o));
      const target=keep?hold:cold;
      if(keep){
        protect(geo.index);
        for(const a of Object.values(geo.attributes))protect(a);
      }
      target.add(geo);
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        for(const name of maps){
          const tex=m?.[name];
          if(tex?.isTexture && !tex.isRenderTargetTexture && !tex.isVideoTexture &&
            tex.image?.width && tex.image?.height && resident.has(tex))target.add(tex);
        }
      }
    }
    for(const child of o.children)collect(child,active);
  }
  collect(scene,retainView);
  const shared=a=>a && used.has(a.data||a);
  for(const item of cold){
    if(hold.has(item))continue;
    if(item.isBufferGeometry){
      const pos=item.attributes.position;
      if(!resident.has(pos.data||pos) || shared(item.index) || Object.values(item.attributes).some(shared))continue;
    }else if(resident.get(item)?.size<(retainView?512:128)*1024)continue;
    item.dispose();
  }
  if(!retainView)releaseSurfaceMaps(resident);
  pipeline.releaseTargets();
  renderer.setSize(1,1,false);
  // The output conversion target only resizes on the next use. The
  // scroll canvas is hidden, so commit its new size with a tiny clear.
  renderer.clear?.();
}
