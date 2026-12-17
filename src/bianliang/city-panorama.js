import { StaticDrawUsage,Vector3 } from 'three/webgpu';

// A sharp turn brings hundreds of already-built, static city meshes into
// view at once. Reserve the same levels a turn would reveal, nearest first.
// No extra draw, cloned geometry, material binding or secondary camera.
const MiB=1048576;
function row(m,g,distance){
  const attributes=Object.values(g.attributes);
  const streams=new Set(attributes.map(a=>a.data||a));
  if(g.index)streams.add(g.index);
  let bytes=0;
  for(const a of streams){
    if(a.usage!==StaticDrawUsage||!a.array||a.isInstancedBufferAttribute||a.isInstancedInterleavedBuffer)return;
    bytes+=a.array.byteLength;
  }
  if(bytes>4*MiB||bytes<12288)return;
  return {geometry:g,material:m.material,getAttributes:()=>attributes,bytes,distance};
}

export function cityPanorama(renderer,view,keep){
  // This is the r188 geometry path used by compileAsync and render, including
  // dispose listeners and the shared attribute cache. No raw device buffers.
  const store=renderer._geometries,active=renderer.info?.memoryMap;
  if(!renderer.backend?.isWebGPUBackend||!view?.surroundings||!active||
      !store?.updateForRender||!store?.initGeometry)return;
  const origin=new Vector3(Infinity,0,0);
  let queue=[],index=0,remaining=0,stable=0;
  const {memory}=renderer.info;
  function resident(g){
    const pos=g.attributes.position;
    return active.has(pos.data||pos);
  }
  function collect(m,distance){
    const g=m.geometry;
    if(!m.visible||m.isInstancedMesh||m.isSkinnedMesh||m.morphTargetInfluences||
       !g?.attributes?.position||g.indirect||m.material?.wireframe||resident(g))return;
    const item=row(m,g,distance);
    if(item)queue.push(item);
  }
  function full(){
    return memory.attributesSize+memory.indexAttributesSize>660*MiB||memory.total>2140*MiB;
  }
  return function stage(camera){
    const eye=camera.position;
    if(!camera.isPerspectiveCamera||eye.y>114)return;
    if(origin.distanceToSquared(eye)>145*145){
      origin.copy(eye);
      stable=index=0;
      queue.length=0;
    }
    if(++stable<7||full())return;
    if(stable===7){
      view.surroundings(camera,collect);
      queue.sort((a,b)=>a.distance-b.distance);
      remaining=115*MiB;
      return;
    }
    if(index>=queue.length||remaining<=0)return;
    const start=performance.now();
    let allowance=2*MiB;
    for(let n=0;n<12&&index<queue.length&&allowance>0;n++){
      const item=queue[index++],g=item.geometry;
      if(resident(g))continue;
      store.updateForRender(item);
      keep(g);
      remaining-=item.bytes;
      allowance-=item.bytes;
      if(performance.now()-start>=1.18)break;
    }
  };
}
