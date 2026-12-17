import * as T from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {courtPeonies} from './court-peony.js';

// One small spatial cell per patch. Both representations consume the
// same seed, so a change of distance preserves each flower's position.
export function peonyBeds(root){
  const near=courtPeonies(),far=courtPeonies(true);
  const donor=new T.Group(),patches=new Map(),beds=[];
  const local=new T.Matrix4(),toRoot=new T.Matrix4();
  const focus=new T.Vector3();
  function plant(parent,x,y,z,count,seed,scale=1){
    root.updateWorldMatrix(true,false);
    parent.updateWorldMatrix(true,false);
    toRoot.copy(root.matrixWorld).invert().multiply(parent.matrixWorld);
    focus.set(x,y,z).applyMatrix4(toRoot);
    const key=Math.round(focus.x/13.714)*8192+Math.round(focus.z/13.714);
    let patch=patches.get(key);
    if(!patch)patches.set(key,patch={dense:[],simple:[]});
    function add(make,parts){
      const temp=make(donor,x,y,z,count,seed,scale);
      temp.updateMatrix();
      local.multiplyMatrices(toRoot,temp.matrix);
      parts.push(temp.geometry.applyMatrix4(local));
      donor.remove(temp);
      patch.mat=temp.material;
    }
    add(near,patch.dense);
    add(far,patch.simple);
  }
  function finish(){
    for(const {dense,simple,mat} of patches.values()){
      const full=mergeGeometries(dense),coarse=mergeGeometries(simple);
      for(const piece of [...dense,...simple])piece.dispose();
      full.computeBoundingBox();coarse.computeBoundingBox();
      full.boundingBox.union(coarse.boundingBox);
      coarse.boundingBox.copy(full.boundingBox);
      const mesh=new T.Mesh(full,mat);
      mesh.receiveShadow=mesh.castShadow=true;
      mesh.name='court-peony-patch';
      root.add(mesh);
      beds.push({mesh,full,coarse,box:full.boundingBox,close:true});
    }
    patches.clear();
  }
  function update(eye){
    focus.set(eye.x,eye.y??5,eye.z);
    for(const bed of beds){
      const d=bed.box.distanceToPoint(focus);
      bed.mesh.visible=d<284;
      if(!bed.mesh.visible)continue;
      bed.close=d<(bed.close?52:45);
      bed.mesh.geometry=bed.close?bed.full:bed.coarse;
      bed.mesh.castShadow=bed.close;
    }
  }
  return {plant,finish,update};
}
