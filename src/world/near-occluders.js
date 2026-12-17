import * as THREE from 'three/webgpu';
import { uploadInstances } from '../instance-upload.js';

// The visible instance list is compacted for the player's view. A tree just
// behind the camera can still shade a doorway. Index its original transforms
// once, and send a small independent neighbourhood to the sun.
function reach(o) {
  // A painted contact wash has no thickness. Treating it as an opaque
  // caster produces shadow-map acne across the entire entrance rectangle.
  if (o.userData.orchardLOD?.far || o.material?.transparent && !o.material.alphaTest) return 0;
  const n=o.name;
  if (o.material?.name==='orchard-bark' || o.material?.name==='orchard-shoots') return 37;
  if (/^(bamboo-grove-culms|bamboo-crowns|bamboo-stalks|mountain-bamboo-groves)/.test(n))return 29;
  if (o.userData.villageCraft && !/grass|flagstone|thatch-edge|straw|lantern-glow|rick-binding|yard-(cane|lash)/.test(n))return 23;
  return 0;
}

export function createNearOccluders(root) {
  const step=32, key=(x,z)=>x*65536+z;
  const matrix=new THREE.Matrix4(), objects=new Map(), shades=new Map();
  const group = new THREE.Group();
  group.name='garden-shadow-shapes';
  root.updateMatrixWorld(true);
  const local=new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse(o=>{
    if(!o.isInstancedMesh || o.userData.shadowOnly || !o.count) return;
    const r=reach(o);
    if(!r) return;
    const texture=o.material.alphaTest>0 ? o.material.map : null;
    const cutoff=texture?o.material.alphaTest:0;
    const materialKey=(texture?.id??'solid')+'/'+cutoff;
    if(!shades.has(materialKey))shades.set(materialKey,new THREE.MeshBasicMaterial({
      shadowSide:THREE.DoubleSide, map:texture, alphaTest:cutoff,
    }));
    const batchKey=o.geometry.id+'/'+materialKey+'/'+r;
    let b=objects.get(batchKey);
    if(!b) {
      b={geo:o.geometry,cells:new Map(),r2:r*r,material:shades.get(materialKey),name:o.name};
      objects.set(batchKey,b);
    }
    const relative=new THREE.Matrix4().multiplyMatrices(local,o.matrixWorld);
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,matrix);
      matrix.premultiply(relative);
      const m=matrix.elements;
      const k=key(Math.floor(m[12]/step),Math.floor(m[14]/step));
      if(!b.cells.has(k))b.cells.set(k,[]);
      b.cells.get(k).push(new Float32Array(m));
    }
  });
  const batches=[];
  for(const b of objects.values()){
    const top=Array.from(b.cells.values(),a=>a.length).sort((a,b)=>b-a);
    const capacity=top.slice(0,25).reduce((a,v)=>a+v,0);
    if(!capacity)continue;
    const mesh = new THREE.InstancedMesh(b.geo,b.material,capacity);
    mesh.name='occluder-'+b.name;
    mesh.layers.set(30);
    mesh.frustumCulled=false;
    mesh.visible=false;
    mesh.count=0;
    mesh.matrixAutoUpdate=false;
    mesh.userData.shadowOnly=true;
    mesh.castShadow=true;
    mesh.instanceMatrix.setUsage(THREE.StreamDrawUsage);
    group.add(mesh);
    batches.push({...b,mesh});
  }
  root.add(group);
  let x=Infinity,z=Infinity;
  return function update(viewer,walking) {
    group.visible=!!viewer && walking;
    if(!group.visible || (viewer.x-x)**2+(viewer.z-z)**2<4)return;
    x=viewer.x;z=viewer.z;
    const col=Math.floor(x/step),row=Math.floor(z/step);
    for(const {mesh,cells,r2} of batches){
      let count=0;
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
        const list=cells.get(key(col+i,row+j));
        if(!list)continue;
        for(const m of list){
          if((m[12]-x)**2+(m[14]-z)**2>r2)continue;
          mesh.instanceMatrix.array.set(m,16*count++);
        }
      }
      mesh.visible=count>0;
      mesh.count=count;
      if(count)uploadInstances(mesh);
    }
  };
}
