import {BufferAttribute,BufferGeometry,Box3,Sphere,Vector3} from 'three/webgpu';

// Transfer typed arrays, never the animated scene or its full-resolution
// material. The live walking rig stays in the window that renders it.
export function sendPose(baked,skin=null){
  const buffers=new Set();
  function attr(a){
    if(a.isInterleavedBufferAttribute)a=a.clone();
    buffers.add(a.array.buffer);
    return [a.array,a.itemSize,a.normalized];
  }
  function pack(g){
    const attributes={},morph={};
    for(const [k,a] of Object.entries(g.attributes))attributes[k]=attr(a);
    for(const [k,list] of Object.entries(g.morphAttributes))morph[k]=list.map(attr);
    const box=g.boundingBox,sphere=g.boundingSphere;
    return {attributes,morph,relative:g.morphTargetsRelative,groups:g.groups,
      index:g.index&&attr(g.index),
      box:box&&[box.min.toArray(),box.max.toArray()],
      sphere:sphere&&[sphere.center.toArray(),sphere.radius]};
  }
  const result={geometry:pack(baked.geometry),scale:baked.scale,offset:baked.offset.toArray()};
  if(skin){
    result.joints=skin.skeleton.bones.map(b=>b.name);
    result.skin=pack(skin.geometry);
  }
  return {result,transfer:[...buffers]};
}

const restore=a=>new BufferAttribute(...a);
function unpack({attributes,morph,relative,index,box,sphere,groups}){
  const g=new BufferGeometry();
  for(const [k,a] of Object.entries(attributes))g.setAttribute(k,restore(a));
  if(index)g.setIndex(restore(index));
  for(const [k,list] of Object.entries(morph))g.morphAttributes[k]=list.map(restore);
  g.morphTargetsRelative=relative;
  g.groups=groups;
  if(box)g.boundingBox=new Box3(new Vector3(...box[0]),new Vector3(...box[1]));
  if(sphere)g.boundingSphere=new Sphere(new Vector3(...sphere[0]),sphere[1]);
  return g;
}

export function receivePose(packet){
  const {geometry,scale,offset,joints,skin}=packet;
  return {geometry:unpack(geometry),scale,offset:new Vector3(...offset),
    joints,skin:skin&&unpack(skin)};
}
