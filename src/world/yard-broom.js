import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Loose sorghum stems run through a flattened pair of ties. Each one has
// its own curve and a darker worn tip, within the same draw as the handle.
function fibres(){
  const pos=[],idx=[],colors=[],tex=[],c=new THREE.Color();
  const palette=[0xccaa64,0x95713f,0xad824b,0xdcb878,0x835e2f,0xc19451];
  let seed=5921;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<236;i++){
    const a=random()*2-1, b=random()*2-1;
    const end=.014+random()*.027+.026*a*a;
    const flare=(.136+.056*random())*a, bend=(random()-.5)*.033;
    const wide=.0012+.0034*random();
    const h=palette[i%palette.length];
    for(let j=0;j<=4;j++){
      const t=j*.25, k=t*t;
      const x=a*(.02+t*.048)+k*(flare-a*.068)+Math.sin(t*7+a)*t*.004;
      const z=b*(.016+.015*t)+bend*k;
      const y=.344*(1-t)+(end-.025)*t;
      const r=wide*(1-.46*k);
      const p=pos.length/3;
      pos.push(x-r,y,z-r*b,x+r,y+.001,z+r*b);
      c.setHex(h).multiplyScalar(j===4?.46:.83+Math.cos(t*12+a)*.14);
      colors.push(c.r,c.g,c.b,c.r*1.12,c.g*1.12,c.b*1.12);
      tex.push(0,t,1,t);
      if(j<4)idx.push(p,p+1,p+2,p+1,p+3,p+2);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function reedBrooms(capacity) {
  const parts=[];
  function stem(a,b,ra,rb,hex,oval=1) {
    const dir=b.clone().sub(a);
    const g=new THREE.CylinderGeometry(rb,ra,dir.length(),11);
    g.scale(1,1,oval);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,dir.normalize()));
    g.translate(...a.clone().lerp(b,.5).toArray());
    const tint=new THREE.Color(hex), colors=new Float32Array(g.attributes.position.count*3);
    for(let k=0;k<colors.length;k+=3)tint.toArray(colors,k);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(g);
  }
  const p=(x,y,z)=>new THREE.Vector3(x,y,z);
  stem(p(0,.236,0),p(0,1.45,0),.019,.014,0x96603a);
  parts.push(fibres());
  for(const y of [.464,.814,1.192,1.426])stem(p(0,y,0),p(0,y+.006,0),.018,.019,0x644328);
  for(const [y,r] of [[.215,.069],[.288,.042],[.322,.031]])for(let j=0;j<4;j++){
    const h=y+j*.006;
    stem(p(0,h,0),p(0,h+.006,0),r-j*.002,r-.001-j*.002,j%2?0x4b311c:0x805332,.51);
  }
  const bundle=new THREE.InstancedMesh(mergeGeometries(parts),
    new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,side:THREE.DoubleSide}),capacity);
  parts.forEach(g=>g.dispose());
  bundle.name='yard-reed-brooms';
  bundle.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bundle.frustumCulled=false;
  bundle.visible=false;
  return bundle;
}

const up=new THREE.Vector3(0,1,0),turn=new THREE.Quaternion(),rot=new THREE.Quaternion();
const matrix=new THREE.Matrix4(), scale=new THREE.Vector3();
const across=new THREE.Vector3(),forward=new THREE.Vector3();

// The near rig uses these same two grip points for its arm IK.
export function holdBroom(mesh,slot,actor,height,time,effort,surface) {
  const data=actor.userData;
  const frame=data.brush??={tip:new THREE.Vector3(),axis:new THREE.Vector3()};
  const {tip,axis}=frame;
  const phase=time*3.1+data.phase*(Math.PI*2), stroke=Math.sin(phase)*effort;
  turn.setFromAxisAngle(up,data.heading);
  tip.set(.29*(1-effort)+.42*stroke,0,.30+effort*.38);
  tip.applyQuaternion(turn).add(actor.position);
  tip.y=surface(tip.x,tip.z)+.014+.13*(1-effort)+.06*Math.max(0,Math.cos(phase))*effort;
  axis.set(.12-.061*effort+.085*stroke,1.12*height,.346).applyQuaternion(turn).add(actor.position).sub(tip).normalize();
  // The fan follows the lean of the handle. Both ends must sweep the floor
  // together. Rotating only the handle would drive an outer tip underground.
  across.crossVectors(axis,up);
  if(across.lengthSq()>.0001){
    across.normalize();
    forward.crossVectors(across,axis);
    rot.setFromRotationMatrix(matrix.makeBasis(across,axis,forward));
  }else rot.setFromUnitVectors(up,axis).multiply(turn);
  scale.set(1,height,1);
  mesh.setMatrixAt(slot,matrix.compose(tip,rot,scale));
  return frame;
}
