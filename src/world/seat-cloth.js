import * as T from 'three/webgpu';
import {skinnedShadow} from './skinned-shadow.js';

const fitted=new WeakMap();
const {smoothstep}=T.MathUtils;

// A seated skirt needs to bend around the front edge instead of travelling
// through the chair with the thighs. Work in the sitter's frame just once
// per cut and seat size. Put the correction back in bind space so the idle
// clip can still move the folds. Never edit a walker's shared geometry.
function fittedRobe(actor,mesh,source,height,front){
  let sizes=fitted.get(source);
  if(!sizes)fitted.set(source,sizes=new Map());
  const key=height+'/'+front;
  if(sizes.has(key))return sizes.get(key);
  const {bones,boneInverses}=mesh.skeleton;
  const inv=actor.matrixWorld.clone().invert();
  const matrices=bones.map((bone,j)=>new T.Matrix4().multiplyMatrices(inv,bone.matrixWorld)
    .multiply(boneInverses[j]).multiply(mesh.bindMatrix));
  const skirt=bones.map(b=>/^(thigh|calf|pelvis)/.test(b.name));
  const {position,skinIndex,skinWeight}=source.attributes;
  const v=new T.Vector3(),blend=new T.Matrix4();
  let adjusted;
  for(let i=0;i<position.count;i++){
    if(!skirt[skinIndex.getX(i)])continue;
    const elements=blend.elements;
    elements.fill(0);
    for(let j=0;j<4;j++){
      const weight=skinWeight.getComponent(i,j);
      if(!weight)continue;
      const m=matrices[skinIndex.getComponent(i,j)].elements;
      for(let k=0;k<16;k++)elements[k]+=m[k]*weight;
    }
    v.fromBufferAttribute(position,i).applyMatrix4(blend);
    if(v.y<.082||v.y>=height+.009||v.z>front+.023||v.z<-.288)continue;
    // A pleat below the knee hangs forward, even if it started
    // further behind the chair edge than the upper panel.
    const forward=.004+.996*Math.max(1-smoothstep(v.y,height-.171,height+.022),
      smoothstep(v.z,front-.158,front+.023));
    const above=1.004-forward;
    const displacement=Math.min((height+.009-v.y)/above,(front+.023-v.z)/forward);
    if(!(displacement>0)||Math.abs(blend.determinant())<.018)continue;
    v.y+=above*displacement;
    v.z+=forward*displacement;
    v.applyMatrix4(blend.invert());
    adjusted??=position.clone();
    adjusted.setXYZ(i,v.x,v.y,v.z);
  }
  if(!adjusted){
    sizes.set(key,source);
    return source;
  }
  const g=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(source.attributes))g.setAttribute(name,attr);
  g.setIndex(source.index);
  g.setAttribute('position',adjusted);
  // Keep smooth normals and the original UV seams on the untouched
  // fabric, especially the face and the lining at the neckline.
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  const normal=g.attributes.normal;
  for(let i=0;i<position.count;i++){
    if(position.getY(i)===adjusted.getY(i)&&position.getZ(i)===adjusted.getZ(i)){
      normal.copyAt(i,source.attributes.normal,i);
    }
  }
  sizes.set(key,g);
  return g;
}

export function seatCloth(p,height,front){
  const mesh=p.skin;
  if(!mesh||p.seatFitted)return;
  p.seatFitted=true;
  const fit=g=>fittedRobe(p.actor,mesh,g,height,front);
  if(p.costume){
    const c=p.costume,near=mesh.geometry===c.near;
    c.near=fit(c.near);
    c.far=fit(c.far);
    mesh.geometry=near?c.near:c.far;
    skinnedShadow(mesh,c.far);
  }else mesh.geometry=fit(mesh.geometry);
}
