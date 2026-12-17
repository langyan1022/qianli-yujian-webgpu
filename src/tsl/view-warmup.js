import { Sphere } from 'three/webgpu';

// A streamed batch can be empty at the ferry and appear as soon as the
// camera turns. Let compileAsync see one representative per material layout
// in the next stretch of the journey, including the off-axis reflection.
// Only use this while presentation is suspended. No scene graph reparenting.
export function reserveView(root,camera,signature,radius,anchor=camera?.position) {
  if (!root?.traverse || !camera?.position) return ()=>{};
  const selected=new Set(), changes=[], sphere=new Sphere();
  const keep=(object,field,next)=>{
    if(object[field]!==next){
      changes.push([object,field,object[field]]);
      object[field]=next;
    }
  };
  const restore=()=>{
    for(let i=changes.length-1;i>=0;i--){
      const [object,key,value]=changes[i];
      object[key]=value;
    }
    changes.length=0;
  };
  try {
    root.traverse(o=>{
      if(!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || o.isWater || o.isSkinnedMesh || !o.material ||
          !o.geometry?.attributes.position?.count) return;
      const mask=o.userData.districtLayers??o.layers.mask;
      if(!(mask&camera.layers.mask))return;
      if(o.isInstancedMesh && !o.instanceMatrix.count) return;
      // Pooled craft and fauna use per-frame world-space transforms.
      // Their empty batch has no useful bounds until the first upload.
      const pooled=o.userData.villageCraft || o.userData.woodlandBatch ||
        /^(golden-pheasant-flock-|song-living-animal-|village-blender-human-|song-ship-part-|song-lotus-|boat-sail-rig|mid-soft-focus-flora-|sika-beyond-|village-contact|.*chimney-smoke|thin-village-cooking-smoke)/.test(o.name) ||
        o.parent?.name==='song-stone-mill'||o.parent?.name==='pagoda-skyline';
      if(!pooled){
        const bounds=o.isInstancedMesh?o.boundingSphere:o.geometry.boundingSphere;
        if(!bounds || bounds.isEmpty()) return;
        sphere.copy(bounds).applyMatrix4(o.matrixWorld);
        const dx=sphere.center.x-anchor.x, dz=sphere.center.z-anchor.z;
        if(dx*dx+dz*dz>(radius+sphere.radius)**2) return;
      }
      let needed=false;
      const materials=Array.isArray(o.material)?o.material:[o.material];
      for(const mat of materials){
        if(!mat?.visible) continue;
        const key=signature(o,mat);
        if(key && !selected.has(key)){
          selected.add(key);
          needed=true;
        }
      }
      if(!needed) return;
      for(let p=o;p&&p!==root.parent;p=p.parent) keep(p,'visible',true);
      keep(o,'frustumCulled',false);
      if(o.userData.districtLayers!=null){
        keep(o.layers,'mask',mask);
        if(!o.geometry.drawRange.count)keep(o.geometry.drawRange,'count',3);
      }
      if(o.isInstancedMesh&&o.count===0) keep(o,'count',1);
    });
  } catch(err) {
    restore();
    throw err;
  }
  return restore;
}
