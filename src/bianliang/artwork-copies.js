import { Sphere } from 'three/webgpu';

// The palace desk books, theatres, workshops and folding screens use real
// close-up artwork. Shader warmup binds these even halfway across town.
// Keep the original sources and fetch the GPU copies on the way in.
const exhibit=/^(?:palace-manuscripts|palace-landscape-screen|river-ink-|liyuan-brocade-screen|water-tune-calligraphy|house-embroidery|woven-lotus-medallion|drying-silk|sericulture|jade-heaven-dial|stele-|prefecture-notice-|Statue_|JadeAttendant)/;
const slots=['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'];

export function artworkCopies(root,renderer){
  const active=renderer.info?.memoryMap;
  if(!renderer.backend?.isWebGPUBackend||!active||!renderer.initTexture)return;
  const entries=new Map(),shared=new Set(),objects=new Map();
  let tick=0;
  root.traverse(m=>{
    if(!m.isMesh||!m.material)return;
    const keep=m.isSkinnedMesh||m.morphTargetInfluences||!exhibit.test(m.name);
    for(const material of Array.isArray(m.material)?m.material:[m.material]){
      for(const key of slots){
        const t=material[key];
        if(!t?.isTexture||t.isRenderTargetTexture||t.isVideoTexture||t.isDataTexture||t.isCompressedTexture)continue;
        if(keep){shared.add(t);continue;}
        let row=entries.get(t);
        if(!row)entries.set(t,row={t,objects:new Set(),last:-128});
        row.objects.add(m);
      }
    }
  });
  const rows=[];
  for(const row of entries.values()){
    if(shared.has(row.t))continue;
    rows.push(row);
    for(const m of row.objects){
      if(!objects.has(m))objects.set(m,[]);
      objects.get(m).push(row);
      const source=m.isInstancedMesh?m:m.geometry;
      if(!source.boundingSphere)source.computeBoundingSphere();
    }
  }
  for(const [m,refs] of objects){
    const previous=m.onBeforeRender;
    m.onBeforeRender=function(...args){
      for(const r of refs)r.last=tick;
      previous.apply(this,args);
    };
  }
  let cursor=0;
  const sphere=new Sphere();
  return camera=>{
    tick++;
    const eye=camera.position;
    for(let i=0,n=Math.min(rows.length,12);i<n;i++){
      const r=rows[cursor++],{t}=r;
      if(cursor===rows.length)cursor=0;
      const image=t.image;
      if(!image?.width||!image.height||image.width*image.height<262144||image.complete===false)continue;
      const live=active.has(t);
      if(live&&tick-r.last<82)continue;
      let d=Infinity;
      for(const m of r.objects){
        const shape=m.isInstancedMesh?m:m.geometry;
        sphere.copy(shape.boundingSphere).applyMatrix4(m.matrixWorld);
        d=Math.min(d,sphere.distanceToPoint(eye));
      }
      if(live&&d>415)t.dispose();
      else if(!live&&d<188){
        renderer.initTexture(t);
        r.last=tick;
        break;
      }
    }
  };
}
