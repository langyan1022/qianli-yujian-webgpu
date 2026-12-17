import * as T from 'three/webgpu';

// The moving formation reuses many small signs, finials and posts. Compare
// the actual local vertices as some BoxGeometries have baked transforms.
// Original hierarchy and visibility still drive each instance.
function layout(o) {
  const g=o.geometry;
  if(!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh ||
      o.children.length || !o.layers.isEnabled(0) || !g.index ||
      !['BoxGeometry','ConeGeometry','CylinderGeometry'].includes(g.type) ||
      g.attributes.position.count>128 || o.morphTargetInfluences)return;
  const mats=Array.isArray(o.material)?o.material:[o.material];
  if(mats.some(m=>!m || m.transparent || m.side===T.BackSide))return;
  const attrs=Object.entries(g.attributes);
  if(attrs.some(([,a])=>!a.array || a.isInstancedBufferAttribute))return;
  return [g.type,o.castShadow,o.receiveShadow,o.renderOrder,mats.map(m=>m.id),JSON.stringify(g.groups),
    g.index.array,...attrs.map(([key,a])=>key+':'+a.array)].join('|');
}

function joinFaces(g,materials){
  if(!Array.isArray(materials))return g;
  const geo=g.clone();
  geo.clearGroups();
  for(const part of g.groups){
    const last=geo.groups.at(-1);
    if(last && last.start+last.count===part.start &&
       materials[part.materialIndex]===materials[last.materialIndex])last.count+=part.count;
    else geo.addGroup(part.start,part.count,part.materialIndex);
  }
  return geo;
}

export function processionBatches(root) {
  const sets=new Map(),batches=[];
  root.traverse(o=>{
    const key=layout(o);
    if(!key)return;
    if(!sets.has(key))sets.set(key,[]);
    sets.get(key).push(o);
  });
  for(const objects of sets.values()){
    if(objects.length<2)continue;
    const first=objects[0];
    const mesh=new T.InstancedMesh(joinFaces(first.geometry,first.material),first.material,objects.length);
    mesh.name='court-procession-fittings';
    mesh.receiveShadow=first.receiveShadow;
    mesh.castShadow=first.castShadow;
    mesh.renderOrder=first.renderOrder;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for(const o of objects)o.layers.disable(0);
    root.add(mesh);
    batches.push({objects,mesh});
  }
  const local=new T.Matrix4(),matrix=new T.Matrix4();
  function update(){
    if(!root.visible)return;
    local.copy(root.matrixWorld).invert();
    for(const {objects,mesh} of batches){
      // The procession's shadow budget is switched by the simulation.
      // If just a few casters change, keep each source's mask and draw
      // the originals until a single batch represents them exactly again.
      const cast=objects[0].castShadow;
      const split=objects.some(o=>o.castShadow!==cast);
      if(split!==objects[0].layers.isEnabled(0))for(const o of objects){
        if(split)o.layers.enable(0);
        else o.layers.disable(0);
      }
      if(split){mesh.visible=false;continue;}
      mesh.castShadow=cast;
      let n=0;
      for(const o of objects){
        let p=o;
        while(p!==root && p?.visible)p=p.parent;
        if(p===root)mesh.setMatrixAt(n++,matrix.multiplyMatrices(local,o.matrixWorld));
      }
      mesh.count=n;
      mesh.visible=n!==0;
      if(!n)continue;
      // An invisible group may have moved since it last contributed.
      mesh.updateMatrixWorld(true);
      mesh.computeBoundingSphere();
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  return {update,batches};
}
