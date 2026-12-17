import * as THREE from 'three/webgpu';
import { part } from './painted-part.js';
import { reachGrip } from './household-grip.js';

const lip=new THREE.Vector3(),offset=new THREE.Vector3();
const axis=new THREE.Vector3(),forward=new THREE.Vector3();
const target={tip:new THREE.Vector3(),axis:new THREE.Vector3()};
const inverse=new THREE.Matrix4();
let shape;
const glazes=new Map();

// The pivot is in the bowl of the cup, between the fingers. The small
// foot and the returned lip are visible when the guest tips the bowl up.
function makeCup(root,guest){
  if(!shape)shape=part((box,place)=>{
    const line=[[0,-.032],[.023,-.032],[.024,-.028],[.023,-.023],[.029,-.019],
      [.032,-.011],[.035,.003],[.039,.021],[.043,.032],[.042,.036],[.039,.036],
      [.037,.033],[.033,.018],[.026,-.01],[.019,-.017],[0,-.017]];
    const body=new THREE.LatheGeometry(line.map(a=>new THREE.Vector2(...a)),24);
    place(body,0xffffff,0,0,0);
    for(const [y,r] of [[-.025,.023],[.024,.041],[.032,.043]]){
      place(new THREE.TorusGeometry(r,.0011,5,24),0x6a5231,0,y,0,Math.PI*.5);
    }
    place(new THREE.CircleGeometry(.033,22),0x995321,0,.012,0,-Math.PI*.5);
  });
  if(!glazes.has(guest))glazes.set(guest,new THREE.MeshStandardMaterial({
    color:guest<0?0x9fbdb1:0xcdc097,roughness:.29,vertexColors:true,side:THREE.DoubleSide,
  }));
  const cup=new THREE.Mesh(shape,glazes.get(guest));
  cup.name='wayfarer-teacup';
  cup.receiveShadow=true;
  cup.frustumCulled=false;
  root.add(cup);
  return cup;
}

// The target moves with the face after the turn. Hold with the left hand so
// the same guest can greet a passer-by without letting go of the tea.
export function liftCup(root,kit,seat,sip,tilt,time){
  const {head,pelvis,upperarmL,forearmL,handL}=kit.bones;
  if(!head || !pelvis || !handL)return;
  const cup=kit.teaCup??=makeCup(root,seat.guest);
  cup.visible=true;
  lip.set(0,-.018,.14);
  root.worldToLocal(head.localToWorld(lip));
  forward.set(0,0,1).transformDirection(head.matrixWorld);
  forward.transformDirection(inverse.copy(root.matrixWorld).invert());
  const yaw=Math.atan2(forward.x,forward.z)*sip;
  cup.rotation.set(-tilt*.83,yaw,0,'YXZ');
  offset.set(0,.036,-.042).applyQuaternion(cup.quaternion);
  lip.sub(offset);
  if(seat.table){
    // Seated diners keep the cup above the table even between sips.
    cup.position.set(.192+.015*Math.cos(time),seat.table+.136+.011*Math.sin(time*1.517),
      .462+.014*Math.sin(time*.918));
  }else{
    pelvis.getWorldPosition(cup.position);
    root.worldToLocal(cup.position);
    cup.position.add(offset.set(.148+.013*Math.cos(time),seat.guest<0?.189:.237,
      .355+.016*Math.sin(time*1.52)));
  }
  cup.position.lerp(lip,sip);
  cup.position.z+=.118*Math.sin(Math.PI*sip);
  cup.updateMatrixWorld(true);
  cup.getWorldPosition(target.tip);
  axis.set(0,1,0).transformDirection(cup.matrixWorld);
  target.axis.copy(axis);
  target.elbowDrop=seat.table?-.487:-.82;
  reachGrip(root,upperarmL,forearmL,handL,target,0,1);
}
