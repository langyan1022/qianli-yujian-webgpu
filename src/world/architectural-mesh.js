import * as THREE from 'three/webgpu';

const unitBox=new THREE.BoxGeometry();
const up=new THREE.Vector3(0,1,0);
// A compact list of whole joinery pieces, consumed only when a builder
// needs a distance index. Weak keys leave transient source meshes free.
export const partEnds=new WeakMap();
export const PLANK=14;

// Reuse only discarded growth buffers. No published attribute can alias a
// spare, and write() overwrites every new vertex and index before use.
const spares=new Map();
let spareBytes=0;
function grow(previous, length, Type=Float32Array){
  const bytes=length*Type.BYTES_PER_ELEMENT;
  const buffer=spares.get(bytes)?.pop();
  if(buffer)spareBytes-=bytes;
  const next=new Type(buffer??length);
  if(previous){
    next.set(previous);
    const size=previous.byteLength;
    // Reserve at most 4 MiB across all active and future building plans.
    if(size<=256*1024 && spareBytes+size<=4*1024*1024){
      if(!spares.has(size))spares.set(size,[]);
      spares.get(size).push(previous.buffer);
      spareBytes+=size;
    }
  }
  return next;
}

// Emit one indexed mesh per repeated building plan. Keep separate corners
// at bevels and hard edges, and retain the metre coordinates of roof tiles.
export function architecturalMesh(coating,typed=false){
  // Grow typed buffers per batch. finish() snapshots just the used prefixes
  // so a later addition cannot overwrite a mesh already in the scene.
  let positions, normals, colors, tex, indices, layers;
  let vertices=0, indexCount=0, capacity=0;
  function reserve(count, indexTotal){
    if(count>capacity){
      capacity=Math.max(count,capacity*2,48);
      positions=grow(positions,capacity*3);
      normals=grow(normals,capacity*3);
      colors=grow(colors,capacity*3);
      tex=grow(tex,capacity*2);
      if(typed)layers=grow(layers,capacity);
    }
    if(!indices||indexTotal>indices.length){
      indices=grow(indices,Math.max(indexTotal,(indices?.length||36)*2),Uint32Array);
    }
  }
  const ends=typed?[]:null;
  const world=new THREE.Matrix4(),basis=new THREE.Matrix4(),normal=new THREE.Matrix3();
  const v=new THREE.Vector3(),n=new THREE.Vector3(),d=new THREE.Vector3(),scale=new THREE.Vector3();
  const rotation=new THREE.Quaternion(),euler=new THREE.Euler();
  const tint=new THREE.Color();
  function frame(x,y,z,yaw=0){
    basis.makeRotationY(yaw).setPosition(x,y,z);
  }

  // V >= 0 marks an exposed tile. Negative coordinates belong to wood,
  // the masonry and the backs of the fascia boards.
  function write(g,hex,tiled=false,tone=1,paint=0){
    const {position,normal:norm,uv}=g.attributes;
    const list=g.index?.array, count=position.count;
    reserve(vertices+count,indexCount+(list?list.length:count));
    const layer=tiled?1:paint<0?2:paint;
    const panelUV=paint<0&&!g.userData.reedUV;
    const useUV=tiled||paint===PLANK||g.userData.reedUV||panelUV;
    const uScale=tiled?48:panelUV?-paint:1;
    const vScale=tiled?16:1;
    normal.getNormalMatrix(world);
    tint.setHex(hex).multiplyScalar(tone);
    for(let i=0;i<count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(world);
      // Four consecutive vertices belong to one face of the box.
      if(g!==unitBox || !(i&3))n.fromBufferAttribute(norm,i).applyNormalMatrix(normal);
      const j=vertices+i, k=j*3;
      positions[k]=v.x; positions[k+1]=v.y; positions[k+2]=v.z;
      normals[k]=n.x; normals[k+1]=n.y; normals[k+2]=n.z;
      colors[k]=tint.r; colors[k+1]=tint.g; colors[k+2]=tint.b;
      if(typed)layers[j]=layer;
      tex[j*2]=useUV?uv.getX(i)*uScale:paint;
      tex[j*2+1]=useUV?uv.getY(i)*vScale:-1;
    }
    if(list)for(let i=0;i<list.length;i++)indices[indexCount++]=vertices+list[i];
    else for(let i=0;i<count;i++)indices[indexCount++]=vertices+i;
    vertices+=count;
    ends?.push(vertices*3,indexCount);
  }

  function part(g,hex,x=0,y=0,z=0,w=1,h=1,depth=1,rx=0,ry=0,rz=0,paint=0){
    rotation.setFromEuler(euler.set(rx,ry,rz));
    world.compose(v.set(x,y,z),rotation,scale.set(w,h,depth)).premultiply(basis);
    write(g,hex,false,1,paint||coating?.(g,hex)||0);
  }
  function box(...args){part(unitBox,...args);}
  // Panel UVs run from sill to head, with one unit per vertical bar.
  function panel(hex,x,y,z,w,h,d,bars){
    part(unitBox,hex,x,y,z,w,h,d,0,0,0,-bars);
  }
  function surface(g,hex,tiled=false,tone=1,paint=0){
    world.copy(basis);
    write(g,hex,tiled,tone,paint);
  }
  function strut(a,b,width,depth,hex,finish=0){
    v.fromArray(a);
    d.fromArray(b).sub(v);
    const height=d.length();
    if(height<.001)return;
    v.addScaledVector(d,.5);
    rotation.setFromUnitVectors(up,d.normalize());
    world.compose(v,rotation,scale.set(width,height,depth)).premultiply(basis);
    write(unitBox,hex,false,1,finish);
  }
  function finish(){
    if(!vertices)return null;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions.subarray(0,vertices*3),3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals.subarray(0,vertices*3),3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors.subarray(0,vertices*3),3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(tex.subarray(0,vertices*2),2));
    if(typed)geo.setAttribute('finishId',new THREE.Float32BufferAttribute(layers.subarray(0,vertices),1));
    const used=indices.subarray(0,indexCount);
    // WebGPU reserves the final 16-bit value for primitive restart.
    geo.setIndex(vertices>65535
      ? new THREE.Uint32BufferAttribute(used,1)
      : new THREE.Uint16BufferAttribute(used,1));
    if(ends&&ends.length>2)partEnds.set(geo,new Uint32Array(ends));
    const xyz=geo.attributes.position.array;
    // Three's generic sphere calculation would scan all positions for a
    // second box. These attributes are tightly packed and have no morphs.
    geo.boundingBox=new THREE.Box3().setFromArray(xyz);
    const center=geo.boundingBox.getCenter(new THREE.Vector3());
    let radius2=0;
    for(let j=0;j<xyz.length;j+=3){
      radius2=Math.max(radius2,v.fromArray(xyz,j).distanceToSquared(center));
    }
    geo.boundingSphere=new THREE.Sphere(center,Math.sqrt(radius2));
    return geo;
  }
  return {frame,part,box,panel,surface,strut,finish};
}
