import * as T from 'three/webgpu';
import {pose} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {homeFrame as loom} from './estate-plan.js';

const {sin,cos,PI}=Math;
const {smoothstep}=T.MathUtils;
const length=.049,eye=-.007;
const thread=new T.CylinderGeometry(.00178,.00178,1,5);
const needle=new T.CylinderGeometry(.00136,.00218,.066,8)
  .rotateX(-PI/2).translate(0,0,length-.033);
const silver=new T.MeshStandardMaterial({color:0xd0beb3,roughness:.33,metalness:.37});
const dyes=[0xf9c376,0xf7d5ab,0xbd3929].map(color=>new T.MeshStandardMaterial({color,roughness:.687}));
const right=new T.Vector3(-.019,.1075,-.0473),left=new T.Vector3(.031,.108,-.066);
const up=new T.Vector3(0,1,0),forward=new T.Vector3(0,0,1);
const start=new T.Vector3(),end=new T.Vector3(),dir=new T.Vector3();
const a=new T.Vector3(),b=new T.Vector3(),step=new T.Vector3(),part=new T.Object3D();

export function threadNeedle(p,style){
  const pin=new T.Mesh(needle,silver);
  pin.name='silk-needle';
  const floss=new T.InstancedMesh(thread,dyes[style],15);
  floss.name='silk-thread';
  floss.instanceMatrix.setUsage(T.DynamicDrawUsage);
  floss.boundingSphere=new T.Sphere(new T.Vector3(-.137,1.032,.557),.61);
  p.actor.add(pin,floss);
  p.pin=pin;
  p.floss=floss;
}

function stitch(p,sag){
  const {floss,pin}=p;
  a.copy(start);
  end.copy(forward).applyQuaternion(pin.quaternion).multiplyScalar(eye).add(pin.position);
  for(let j=0;j<floss.count;j++){
    const f=(j+1)/floss.count,curve=4*f*(1-f);
    b.lerpVectors(start,end,f);
    b.x-=curve*sag*.513;
    b.y=Math.max(loom.table+.0021,b.y-curve*sag*.443);
    b.z+=curve*sag;
    step.subVectors(b,a);
    part.scale.y=step.length()+.00062;
    part.quaternion.setFromUnitVectors(up,step.normalize());
    part.position.lerpVectors(a,b,.5);
    part.updateMatrix();
    floss.setMatrixAt(j,part.matrix);
    a.copy(b);
  }
  floss.instanceMatrix.needsUpdate=true;
}

// Pause at the silk, draw the thread tight, then carry it to the next
// stitch. A thumb and index contact keep the needle off the wrist.
export function embroider(p,t,detailed){
  const beat=t*.762+p.i*.43,k=Math.floor(beat),f=beat-k;
  const pull=smoothstep(f,.058,.458)-smoothstep(f,.579,.979);
  const step=smoothstep(f,.458,.91);
  const across=(k+step)*PI/9;
  const x=-.097+.053*cos(across);
  const y=loom.table+.001,z=loom.offset-.063+.051*sin(across);
  const u=x-pull*.132,v=y+pull*(.267+.044*sin(beat*1.155)),w=z-.149*pull;
  const lean=.189+.072*(1-pull),turn=x*.592-.081*pull;
  pose(p,t,0,0,lean,turn,.34-.076*pull,.369,.184,1.076,.421);
  hold(p,0,.223+.013*sin(t*2),loom.table+.008,loom.offset-.273,-1,0,-.057,null,-.62,-.55,left);
  p.pin.visible=p.floss.visible=detailed;
  dir.set(.473+.173*pull,-1,.327+.213*pull).normalize();
  // Thumb above the curled index finger, point below the pinch. The
  // hand rolls independently of the point to keep the knuckles clear.
  const grip=p.pin.position.set(u,v,w).addScaledVector(dir,-length);
  p.pin.quaternion.setFromUnitVectors(forward,dir);
  hold(p,1,grip.x,grip.y,grip.z,1,.662+.234*pull,-.292,null,-.433,-.715,right);
  if(detailed){
    const phase=k*PI/9;
    start.set(-.097+.053*cos(phase),y,loom.offset-.063+.051*sin(phase));
    stitch(p,.006+.026*sin(PI*pull)**2);
  }
}
