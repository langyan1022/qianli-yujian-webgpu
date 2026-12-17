import * as THREE from 'three/webgpu';
import {structureGeometry} from './song-structures.js';
import {orchardTree} from './orchard-tree.js';
import {orchardMaterials} from '../tsl/orchard-node.js';

const cached=new Map();

// Each bed is positioned in the local coordinates of the finished courtyard.
// Shrink the spread under low eaves without shortening the trunk.
export function createGardenTrees(placements,root){
  const beds=new Map();
  const dummy=new THREE.Object3D();
  for (const p of placements){
    const tree=structureGeometry(p,true).userData.site.tree;
    if(!tree)continue;
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    const x=p.x+c*tree.x*p.scaleX+s*tree.z*p.scaleZ;
    const z=p.z+c*tree.z*p.scaleZ-s*tree.x*p.scaleX;
    const seed=Math.sin(13.13*p.x+81.72*p.z);
    const species=seed<-.29?'peach':'fruit';
    if(!beds.has(species))beds.set(species,[]);
    dummy.position.set(x,p.y+tree.y*p.scaleY,z);
    dummy.rotation.y=p.yaw+seed*3.37;
    const h=tree.size*(1+.052*seed);
    const radius=h*(h<2.7?.674:.876)*Math.min(p.scaleX,p.scaleZ);
    dummy.scale.set(radius,h*p.scaleY,radius);
    dummy.updateMatrix();
    const tint=species==='peach'?new THREE.Color(1.079,.951+.304*seed,.936+.216*seed)
      :new THREE.Color(1.01+.183*seed,1.04,.978-.174*seed);
    beds.get(species).push({x,z,matrix:dummy.matrix.clone(),tint});
  }
  const batches=[];
  for(const [species,group] of beds){
    if(!cached.has(species))cached.set(species,orchardTree(species,'sapling'));
    const {trunk,crown}=cached.get(species);
    const mats=orchardMaterials();
    for(const stem of [true,false]){
      const mesh=new THREE.InstancedMesh(stem?trunk:crown,stem?mats.bark:mats.crown,group.length);
      mesh.name='courtyard-'+species+(stem?'-trunk':'-crown');
      mesh.userData.noConsolidate=true;
      mesh.receiveShadow=mesh.castShadow=true;
      if(!stem)mesh.setColorAt(0,group[0].tint);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
      root.add(mesh);
      batches.push({mesh,group});
    }
  }
  return cam=>{
    for(const {mesh,group} of batches){
      let count=0;
      if(cam)for(const t of group){
        if((t.x-cam.x)**2+(t.z-cam.z)**2>172*172)continue;
        mesh.setMatrixAt(count,t.matrix);
        if(mesh.instanceColor)mesh.setColorAt(count,t.tint);
        count++;
      }
      mesh.count=count;
      mesh.visible=count>0;
      if(!count)continue;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  };
}
