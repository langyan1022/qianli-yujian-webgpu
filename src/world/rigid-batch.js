import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Positions belong to the rotor, not the landscape. Retain the rotor's own
// transform and its name so moving the axle also moves every spoke and scoop.
export function batchRotor(rotor) {
  const buckets=new Map();
  for (const obj of rotor.children) {
    const {geometry, material}=obj;
    const geo=geometry.index ? geometry.toNonIndexed() : geometry.clone();
    obj.updateMatrix();
    geo.applyMatrix4(obj.matrix);
    if(!buckets.has(material)) buckets.set(material,[]);
    buckets.get(material).push(geo);
  }
  rotor.clear();
  for(const [material,list] of buckets) {
    const geo=mergeGeometries(list);
    list.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(geo,material);
    mesh.name='irrigation-rotor';
    mesh.receiveShadow=true;
    mesh.castShadow=true;
    mesh.matrixAutoUpdate=false;
    rotor.add(mesh);
  }
}

// At long range the pagoda should still break the skyline. Flatten the
// rest pose into coloured masonry and lights. Preserve all roof contours,
// but leave the individual tier transforms to the close-range model.
export function distantPagoda(root,lamps) {
  const original=root.children.slice();
  // While the tower is at rest, all levels can share the same transform.
  // Keep the original materials and UVs for the street-facing model.
  const joined=new THREE.Group(),layers=new Map();
  joined.name='pagoda-at-rest';
  const distant=new THREE.Group();
  distant.name='pagoda-skyline';
  const buckets=[[],[]];
  root.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert();
  root.traverse(obj=>{
    if(!obj.isMesh || obj.isInstancedMesh || !obj.material?.color)return;
    const m=obj.material;
    const lit=m.emissiveIntensity>.38 && m.emissive?.getHex()>0;
    const geo=obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,obj.matrixWorld));
    if(!layers.has(m))layers.set(m,[]);
    layers.get(m).push(geo.clone());
    for(const key of Object.keys(geo.attributes)){
      if(key!=='position' && key!=='normal')geo.deleteAttribute(key);
    }
    if(!geo.attributes.normal)geo.computeVertexNormals();
    if(!lit){
      const n=geo.attributes.position.count, tint=new Float32Array(3*n);
      for(let i=0;i<n;i++)m.color.toArray(tint,i*3);
      geo.setAttribute('color',new THREE.BufferAttribute(tint,3));
    }
    buckets[Number(lit)].push(geo);
  });
  for(let i=0;i<buckets.length;i++){
    const list=buckets[i];
    if(!list.length) continue;
    const geo=mergeGeometries(list);
    list.forEach(g=>g.dispose());
    const mat=i ? lamps : new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78});
    const mesh=new THREE.Mesh(geo,mat);
    mesh.name=i?'skyline-lanterns':'skyline-eaves';
    distant.add(mesh);
  }
  for(const [material,list] of layers){
    const geo=mergeGeometries(list);
    list.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(geo,material);
    mesh.name='pagoda-storeys';
    mesh.receiveShadow=mesh.castShadow=true;
    joined.add(mesh);
  }
  distant.visible=joined.visible=false;
  root.add(distant,joined);
  return (distance,moving=true)=>{
    const far=distance>(distant.visible ? 380 : 420);
    const rest=!far&&!moving&&distance>96;
    if(far===distant.visible&&rest===joined.visible)return;
    for(const part of original)part.visible=!far&&!rest;
    distant.visible=far;
    joined.visible=rest;
  };
}
