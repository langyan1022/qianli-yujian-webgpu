import { Sphere } from 'three/webgpu';

// Geometry.dispose() drops the GPU copy, not the CPU vertex arrays.
// Track real draws (including water and sunlight) rather than guessing
// visibility from the primary camera. Keep a neighbourhood around the eye
// resident, so turning around on foot never needs to reload its fittings.
export function staticCopies(root,renderer,{reach=235,retention=56}={}){
  const active=renderer.info?.memoryMap;
  if(!renderer.backend?.isWebGPUBackend || !active)return;
  const entries=new Map(),owner=new Map(),shared=new Set();
  const guard=(geo,a)=>{
    const key=a.data||a;
    const prev=owner.get(key);
    if(prev&&prev!==geo){shared.add(prev);shared.add(geo);}
    else owner.set(key,geo);
  };
  root.traverse(m=>{
    const g=m.geometry;
    if(!g?.attributes?.position)return;
    const pos=g.attributes.position;
    if(g.index)guard(g,g.index);
    for(const a of Object.values(g.attributes))guard(g,a);
    if(pos.count<1350 || !m.isMesh || m.isSkinnedMesh || m.isInstancedMesh ||
       m.morphTargetInfluences || !pos.array || m.userData.noEvict) {
      shared.add(g);
      return;
    }
    let row=entries.get(g);
    if(!row)entries.set(g,row={g,last:0,objects:[]});
    row.objects.push(m);
  });
  const rows=[];
  let tick=0,origin;
  const firstView=new Set();
  const mark=row=>{
    // A draw can precede the first trim. The main eye, rather than a
    // reflected or shadow camera, defines which neighbourhood to keep.
    if(!origin){firstView.add(row);return;}
    row.last=tick;
    row.fromX=origin.x;
    row.fromZ=origin.z;
  };
  for(const [geo,row] of entries){
    if(shared.has(geo))continue;
    for(const m of row.objects){
      const before=m.onBeforeRender;
      m.onBeforeRender=function(renderer,scene,camera,geometry,material,group){
        if(geometry===geo)mark(row);
        before.call(this,renderer,scene,camera,geometry,material,group);
      };
      if(m.castShadow||m.userData.willCastShadow){
        const shadow=m.onBeforeShadow;
        m.onBeforeShadow=function(...args){
          mark(row);
          shadow.apply(this,args);
        };
      }
    }
    rows.push(row);
  }
  // Amortize scans and releases. A batch used by multiple buildings or
  // sharing any part of a terrain vertex buffer is never evicted piecemeal.
  const sphere=new Sphere();
  function keep(g){
    const row=entries.get(g);
    if(row)mark(row);
  }
  let cursor=0,pending=0,settledAt=0;
  // The capital keeps drawing during a jump. Visit each batch once over
  // several frames instead of releasing the entire old vista on one frame.
  function changeDistrict(){
    pending=rows.length;
    settledAt=tick+3;
  }
  function trim(camera,arrival=false){
    const eye=camera.position;
    origin=eye;
    if(tick===0){
      firstView.forEach(mark);
      firstView.clear();
    }
    tick++;
    if(!rows.length)return 0;
    let dropped=0;
    const sweeping=pending>0 && tick>=settledAt;
    const scan=arrival?rows.length:sweeping?Math.min(192,pending):Math.min(36,rows.length);
    const limit=sweeping?24:7;
    const age=arrival?2:sweeping?3:retention;
    for(let i=0;i<scan&&(arrival||dropped<limit);i++){
      const row=rows[cursor++];
      if(cursor===rows.length)cursor=0;
      if(sweeping)pending--;
      if(tick-row.last<age)continue;
      // Keep the whole panorama viewed from the current neighbourhood,
      // even after a slow turn or a long stop to watch the river lights.
      if(row.fromX!==undefined && (eye.x-row.fromX)**2+(eye.z-row.fromZ)**2<320**2)continue;
      const {g,objects}=row;
      const pos=g.attributes.position;
      if(!active.has(pos.data||pos))continue;
      if(!g.boundingSphere)g.computeBoundingSphere();
      let nearby=false;
      for(const object of objects){
        sphere.copy(g.boundingSphere).applyMatrix4(object.matrixWorld);
        const dx=sphere.center.x-eye.x,dz=sphere.center.z-eye.z;
        if(dx*dx+dz*dz<(reach+sphere.radius)**2){nearby=true;break;}
      }
      if(!nearby){
        g.dispose();
        dropped++;
      }
    }
    return dropped;
  }
  return {keep,trim,changeDistrict};
}
