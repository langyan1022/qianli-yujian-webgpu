import * as THREE from 'three/webgpu';
import { reachGrip } from './household-grip.js';

const horizon=new THREE.Vector3(0,0,1);
const grip={tip:new THREE.Vector3(),axis:new THREE.Vector3(),slope:0};
const dir=new THREE.Vector3();

// Local +Z points along the implement. The same target drives the
// implement and the palm, independently of the scale of the costume.
export function hold(person,k,x,y,z,dx,dy,dz,prop,slope=-.35,elbowDrop=-.82,contact=null,approach=null){
  const {actor,rig}=person;
  const {arm,elbow,wrist}=rig.arms[k];
  dir.set(dx,dy,dz).normalize();
  grip.tip.set(x,y,z);
  if(prop){
    prop.position.copy(grip.tip);
    prop.quaternion.setFromUnitVectors(horizon,dir);
  }
  actor.localToWorld(grip.tip);
  grip.axis.copy(dir).transformDirection(actor.matrixWorld);
  grip.contact=contact;
  grip.approach=approach;
  grip.slope=slope;
  grip.elbowDrop=elbowDrop;
  reachGrip(actor,arm,elbow,wrist,grip,0,k?-1:1);
}
