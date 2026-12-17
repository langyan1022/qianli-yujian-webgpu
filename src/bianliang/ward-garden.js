import * as THREE from 'three/webgpu';
import { riverbankTree } from '../world/riverbank-trees.js';
import { orchardTree } from '../world/orchard-tree.js';
import { orchardMaterials } from '../tsl/orchard-node.js';
import { gardenFoliage } from '../world/riverbank-foliage.js';
import {byHillSteps} from './garden-hills.js';
import {byGardenPath} from './garden-paths.js';
export {gardenFoliage};

export function markTree(parent,x,y,z,scale=1,gold=false,kind=null) {
  const group=new THREE.Object3D();
  group.userData.gardenTree=kind??(gold?'ginkgo':'broadleaf');
  group.position.set(x,y,z);
  group.scale.setScalar(scale);
  parent.add(group);
  return group;
}

// Capture before the static merger overwrites the transforms of a courtyard.
export function collectTrees(parent) {
  const trees=[], markers=[];
  parent.updateWorldMatrix(true,true);
  const inverse=parent.matrixWorld.clone().invert();
  parent.traverse(child=>{
    const kind=child.userData?.gardenTree;
    if (!kind) return;
    const matrix=new THREE.Matrix4().multiplyMatrices(inverse,child.matrixWorld);
    trees.push({kind,matrix});
    markers.push(child);
  });
  for(const marker of markers)marker.removeFromParent();
  return trees;
}

const names={broadleaf:'treeGreen',ginkgo:'treeGold',willow:'treeWillow',peach:'treePeach'};
const geometry=new Map();
function model(kind,near){
  const key=kind+(near?'-full':'-coarse');
  if(!geometry.has(key)){
    const plant=kind==='peach'?orchardTree('peach','twin',!near):riverbankTree(kind,!near);
    if(kind==='peach'){
      plant.trunk.scale(4.84,4.84,4.84);
      plant.crown.scale(4.84,4.84,4.84);
    }
    geometry.set(key,plant);
  }
  return geometry.get(key);
}

export function plantWards({root,instancedGroup,staticGroup,groundAt,previewMode},prototypes,matrices,skyline) {
  const detailed=new THREE.Group();
  detailed.name='bianliang-street-trees';
  root.add(detailed);
  const groups=new Map(),temp=new THREE.Matrix4(),scale=new THREE.Vector3();
  function place(kind,world) {
    const [x,,z]=world.elements.slice(12,15);
    if(groundAt.isWater(x,z,.26)||groundAt.meshGroundAt(x,z)<.63||byGardenPath(x,z,1.257)||byHillSteps(x,z,1.855))return;
    const variation=Math.sin(1.79*x+z*.911);
    // Vary habit independently of the city simulation's random stream.
    const flowering=kind==='peach'||kind==='apricot';
    const width=flowering?1:.71+.064*variation;
    const height=flowering?1:.791-.039*variation;
    temp.makeRotationY(Math.sin(x*.19-z*1.16)*Math.PI);
    temp.scale(scale.set(width,height,width));
    const matrix=new THREE.Matrix4().multiplyMatrices(world,temp);
    const species=flowering?'peach':kind;
    let entries=groups.get(species);
    if(!entries)groups.set(species,entries=[]);
    const shade=kind==='peach'?new THREE.Color(1.24,.64,.69)
      :kind==='apricot'?new THREE.Color(1.15,1.21,.95)
      :new THREE.Color(1+.135*variation,1+.057*variation,1-.124*variation);
    entries.push({matrix,shade});
  }

  for (const site of collectTrees(staticGroup)) place(site.kind,site.matrix);
  const world=new THREE.Matrix4();
  for (let i=0;i<prototypes.length;i++){
    const trees=prototypes[i].trees;
    if(!trees.length)continue;
    for(const matrix of matrices[i]){
      for(const site of trees)place(site.kind,world.multiplyMatrices(matrix,site.matrix));
    }
  }

  let draws=0;
  const {bark,crown}=orchardMaterials();
  for(const [kind,entries] of groups){
    const foliage=kind==='peach'?crown:gardenFoliage();
    for(const near of previewMode?[false]:[false,true]){
      const tree=model(kind,near);
      const transforms=new THREE.InstancedBufferAttribute(new Float32Array(entries.length*16),16);
      // Include a restrained tint in both batches so that a single uploaded
      // transform/colour pair drives the branches and foliage in lockstep.
      const colors=new THREE.InstancedBufferAttribute(new Float32Array(entries.length*3),3);
      entries.forEach(({matrix,shade},i)=>{
        matrix.toArray(transforms.array,i*16);
        shade.toArray(colors.array,i*3);
      });
      if(!near)skyline?.plant(kind,transforms);
      for(const stem of [true,false]){
        const mesh=new THREE.InstancedMesh(stem?tree.trunk:tree.crown,stem?bark:foliage,0);
        mesh.name='bianliang-ward-inst-'+names[kind]+(near?'-close':'-far')+(stem?'-wood':'-leaves');
        mesh.count=entries.length;
        mesh.instanceMatrix=transforms;
        mesh.instanceColor=colors;
        mesh.castShadow=near;
        mesh.receiveShadow=true;
        mesh.userData.treeLevel=previewMode?null:near?'near':'far';
        mesh.computeBoundingSphere();
        (near?detailed:instancedGroup).add(mesh);
        draws++;
      }
    }
  }
  const counts=Object.fromEntries([...groups].map(([kind,a])=>[kind,a.length]));
  return {detailed,draws,counts};
}
