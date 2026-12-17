import * as T from 'three/webgpu';
import { uploadPrefix } from '../instance-upload.js';

// Keep both the camera and its reflections in horizontal water. The
// observing planes range from the river at zero to the palace canals.
export function cityFrustum(){
  const vp=new T.Matrix4(),view=new T.Frustum(),mirror=new T.Box3();
  let reflect=false;
  function update(camera){
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    view.setFromProjectionMatrix(vp,camera.coordinateSystem,camera.reversedDepth);
    reflect=camera.position.y<188;
  }
  function visible(box,water=true){
    if(view.intersectsBox(box))return true;
    if(!reflect||!water)return false;
    mirror.copy(box);
    mirror.min.y=-box.max.y;
    mirror.max.y=8-box.min.y;
    return view.intersectsBox(mirror);
  }
  return {update,visible};
}

// For static transforms with their own per-instance attributes. Each
// record (including the foliage anchor or wind phase) moves as a unit.
// Source buffers are immutable and stored in contiguous spatial runs.
export function instanceCells(mesh,width,margin=0){
  const groups=new Map(),matrix=new T.Matrix4(),box=new T.Box3();
  const {geometry}=mesh;
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  mesh.updateWorldMatrix(true,false);
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);
    matrix.premultiply(mesh.matrixWorld);
    const u=Math.floor(matrix.elements[12]/width),v=Math.floor(matrix.elements[14]/width);
    const key=u*65536+v;
    let cell=groups.get(key);
    if(!cell){
      cell={box:new T.Box3(),ids:[],visible:true,runs:[]};
      groups.set(key,cell);
    }
    cell.ids.push(i);
    cell.box.union(box.copy(geometry.boundingBox).applyMatrix4(matrix));
  }
  const cells=Array.from(groups.values());
  const channels=[mesh.instanceMatrix];
  if(mesh.instanceColor)channels.push(mesh.instanceColor);
  for(const a of Object.values(geometry.attributes))if(a.isInstancedBufferAttribute)channels.push(a);
  for(const attr of channels){
    if(attr.meshPerAttribute!==1)throw Error('Expected one record per instance');
    attr.setUsage(T.StreamDrawUsage);
    const {array,itemSize:n}=attr,source=new array.constructor(mesh.count*n);
    let offset=0;
    for(const cell of cells){
      const start=offset;
      for(const i of cell.ids)for(let j=0;j<n;j++)source[offset++]=array[i*n+j];
      cell.runs.push(source.subarray(start,offset));
    }
  }
  for(const cell of cells){
    cell.count=cell.ids.length;
    cell.ids=null;
    cell.box.expandByScalar(margin);
  }
  function select(visible){
    let changed=false;
    for(const cell of cells){
      const active=visible(cell.box);
      if(active===cell.visible)continue;
      changed=true;
      cell.visible=active;
    }
    if(!changed)return;
    let count=0;
    for(const cell of cells){
      if(!cell.visible)continue;
      for(let k=0;k<channels.length;k++){
        const a=channels[k];
        a.array.set(cell.runs[k],a.itemSize*count);
      }
      count+=cell.count;
    }
    mesh.count=count;
    if(!count)return;
    for(const a of channels)uploadPrefix(a,count);
  }
  return {select};
}
