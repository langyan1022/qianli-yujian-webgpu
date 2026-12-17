import * as T from 'three/webgpu';
import {lodDither} from 'three/tsl';

// An index is meaningful only in the vertex order of the exact decoded
// mesh. A missing or outdated companion must leave the full statue intact.
export const sculptureTag=0x31434c53;
export function triangleOrder(indices){
  let h=2166136261;
  for(let i=0;i<indices.length;i++)h=Math.imul(h^indices[i],16777619);
  return h>>>0;
}

export function readSculptureDetail(buffer,full){
  if(!buffer||!full?.index||buffer.byteLength<22||buffer.byteLength%2)return null;
  const [tag,points,count,hash]=new Uint32Array(buffer,0,4);
  const triangles=new Uint16Array(buffer,16);
  if(tag!==sculptureTag||points!==full.attributes.position.count||
    count!==full.index.count||hash!==triangleOrder(full.index.array)||
    triangles.length%3||triangles.length>=count)return null;
  for(let k=0;k<triangles.length;k++)if(triangles[k]>=points)return null;
  const lower=new T.BufferGeometry();
  lower.setIndex(new T.BufferAttribute(triangles,1));
  Object.assign(lower.attributes,full.attributes);
  lower.boundingBox=full.boundingBox?.clone()??null;
  lower.boundingSphere=full.boundingSphere?.clone()??null;
  return lower;
}

export function sculptureMask(material){
  material.maskNode=lodDither();
  return material;
}

// The standard renderer chooses the active levels using the actual camera
// (including optical zoom). The two masks share the same noise threshold,
// so each pixel is drawn once even on opaque, normal-mapped surfaces.
export function sculptureLevels(near,low,height){
  if(!low)return near;
  const far=near.clone(true);
  far.traverse(o=>{
    if(!o.isMesh)return;
    o.geometry=low;
    o.name+='-distant';
  });
  const lod=new T.LOD();
  lod.name='carved-figure';
  lod.transition=true;
  lod.addLevel(near,0);
  lod.addLevel(far,Math.max(8,height*11.4),.244);
  far.visible=false;
  return lod;
}
