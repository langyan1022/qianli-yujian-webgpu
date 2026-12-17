import {
  BufferGeometry,DataTexture,FloatType,InstancedBufferAttribute,
  InstancedMesh,RGBAFormat,StreamDrawUsage,
} from 'three/webgpu';
import {OnObjectUpdate,attribute,int,ivec2,normalLocal,positionLocal,texture,vertexIndex} from 'three/tsl';
import {uploadPrefix} from '../instance-upload.js';

// Baked walking cycles always interpolate two adjacent frames. Keep the
// exact Blender deltas once per character, independent of which village,
// urban crowd or patrol currently uses them.
const sheets=new WeakMap();

function poseSheet(source){
  if(sheets.has(source))return sheets.get(source);
  const {position,normal,color}=source.morphAttributes;
  const width=source.attributes.position.count,frames=position?.length;
  if(!frames||normal?.length!==frames||color||!source.morphTargetsRelative||
      width>8192||frames>4096||!source.hasAttribute('normal'))return null;
  const rows=position.flatMap((attr,i)=>[attr,normal[i]]);
  if(!rows.every(a=>a?.count===width&&a.itemSize===3&&!a.normalized&&a.array instanceof Float32Array))return null;
  const data=new Float32Array(width*frames*8);
  for(let y=0;y<rows.length;y++){
    const row=rows[y];
    for(let v=0,j=y*width*4;v<width;v++,j+=4){
      data[j]=row.getX(v);
      data[j+1]=row.getY(v);
      data[j+2]=row.getZ(v);
    }
  }
  const sheet=new DataTexture(data,width,frames*2,RGBAFormat,FloatType);
  sheet.name='crowd-walking-cycle';
  sheet.needsUpdate=true;
  sheets.set(source,sheet);
  source.addEventListener('dispose',()=>{
    sheet.dispose();
    sheets.delete(source);
  });
  return sheet;
}

// Match Three's bone texture reference pattern. Only the texture binding
// and instance stream change between actors, so the complete shader graph
// can be reused. Apply deltas before the normal and position are instanced.
function walkingPosition({object}){
  if(!object.walkCycle)return;
  const poses=texture(object.walkCycle);
  OnObjectUpdate(({object})=>{poses.value=object.walkCycle;});
  const gait=attribute('walkBlend','vec4');
  const x=int(vertexIndex),a=int(gait.x),b=int(gait.y);
  const delta=offset=>poses.load(ivec2(x,a.add(offset))).xyz.mul(gait.z)
    .add(poses.load(ivec2(x,b.add(offset))).xyz.mul(gait.w));
  normalLocal.addAssign(delta(1));
  return positionLocal.add(delta(0));
}

export function walkingCrowd(source,material,capacity){
  const sheet=material.isSongStandardNodeMaterial&&
    (!material.localPositionNode||material.localPositionNode===walkingPosition)&&poseSheet(source);
  if(!sheet)return new InstancedMesh(source.clone(),material,capacity);
  // The source keeps its complete morph targets for the CPU and fallback.
  // Exposing them on this draw geometry would apply the same pose twice.
  const geometry=new BufferGeometry();
  for(const [name,a] of Object.entries(source.attributes))geometry.setAttribute(name,a);
  geometry.setIndex(source.index);
  geometry.boundingBox=source.boundingBox?.clone()??null;
  geometry.boundingSphere=source.boundingSphere?.clone()??null;
  geometry.setDrawRange(source.drawRange.start,source.drawRange.count);
  geometry.setAttribute('walkBlend',new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(StreamDrawUsage));
  material.localPositionNode=walkingPosition;
  const mesh=new InstancedMesh(geometry,material,capacity);
  mesh.walkCycle=sheet;
  return mesh;
}

export function walkDriver(mesh){
  const frameCount=mesh.walkCycle.image.height/2;
  const blend=mesh.geometry.getAttribute('walkBlend');
  let end=0;
  function setPhase(slot,phase,amplitude=1){
    if(slot<0||slot>=blend.count)return;
    const amp=amplitude>.002?amplitude:0;
    if(!amp&&!blend.getZ(slot)&&!blend.getW(slot))return;
    const scaled=amp?(((phase%1)+1)%1)*frameCount:0;
    const i=Math.floor(scaled),t=scaled-i;
    blend.setXYZW(slot,2*(i%frameCount),2*((i+1)%frameCount),amp*(1-t),amp*t);
    end=Math.max(end,slot+1);
  }
  function commit(){
    uploadPrefix(blend,end);
    end=0;
  }
  return {frameCount,setPhase,commit};
}
