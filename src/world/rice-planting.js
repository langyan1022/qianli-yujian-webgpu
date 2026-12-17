import * as THREE from 'three/webgpu';
import {part} from './painted-part.js';
import {bendAtHips,reachGrip,PALM_FORWARD,PALM_DEPTH} from './household-grip.js';

const bend=new THREE.Quaternion(), rot=new THREE.Quaternion();
const ankle=new THREE.Quaternion(), inverse=new THREE.Matrix4(), local=new THREE.Matrix4();
const forward=new THREE.Vector3(),goal=new THREE.Vector3(),knee=new THREE.Vector3();
const delta=new THREE.Vector3();
const end=new THREE.Vector3(),v=new THREE.Vector3(),axis=new THREE.Vector3();
const {clamp,smoothstep}=THREE.MathUtils;
const grip={tip:new THREE.Vector3(),axis:new THREE.Vector3(),slope:-9};
const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0);

function aim(bone,child,target) {
  v.copy(child.position).normalize().applyQuaternion(bone.quaternion);
  rot.setFromUnitVectors(v,target.normalize());
  bone.quaternion.premultiply(rot).normalize();
}

// Move the hips back over the heels. Solve the legs in the pelvis frame
// against the two original ankle positions, including the actor's idle sway.
function squat(root,b,depth) {
  const hip=b.pelvis;
  inverse.copy(hip.matrixWorld).invert();
  local.multiplyMatrices(inverse,root.matrixWorld);
  forward.set(0,0,1).transformDirection(local);
  v.set(0,-.127*depth,-.109*depth).applyMatrix4(local);
  const m=local.elements;
  v.x-=m[12];v.y-=m[13];v.z-=m[14];
  delta.copy(v);
  hip.position.add(v.multiply(hip.scale).applyQuaternion(hip.quaternion));
  for(const side of ['L','R']) {
    const thigh=b['thigh'+side],calf=b['calf'+side],foot=b['foot'+side];
    ankle.multiplyQuaternions(thigh.quaternion,calf.quaternion).multiply(foot.quaternion);
    end.setFromMatrixPosition(foot.matrixWorld).applyMatrix4(inverse).sub(delta).sub(thigh.position);
    const a=calf.position.length(),c=foot.position.length(),d=clamp(end.length(),.024,a+c-.0001);
    axis.copy(end).normalize();
    const along=(a*a-c*c+d*d)/(2*d);
    knee.copy(forward).addScaledVector(axis,-forward.dot(axis)).normalize()
      .multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along);
    goal.copy(end).sub(knee);
    aim(thigh,calf,knee);
    goal.applyQuaternion(rot.copy(thigh.quaternion).invert());
    aim(calf,foot,goal);
    foot.quaternion.multiplyQuaternions(thigh.quaternion,calf.quaternion).invert().multiply(ankle);
  }
}

let shoots,straw;
function seedlingBundle() {
  shoots??=part((box,place)=>{
    for(let i=0;i<25;i++){
      const a=i*2.4,u=.009+.019*Math.sin(.91*i),x=u*Math.cos(a),z=u*Math.sin(a);
      const h=.144+.079*Math.sin(13*i)**2;
      place(new THREE.CylinderGeometry(.0006,.0036,h,4),[0xa6bc42,0x698c31,0x4e782e,0x8aa635][i%4],
        x*2,h*.5,z*2,z*9,0,-x*9);
      place(new THREE.CylinderGeometry(.0028,.0014,.082,4),i%2?0xbeb16b:0x927842,x,-.035,z,x*4,0,z*4);
    }
    place(new THREE.CylinderGeometry(.031,.03,.014,11),0xb99756,0,-.023,0);
  });
  straw??=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.861});
  const m=new THREE.Mesh(shoots,straw);
  m.name='rice-seedlings-in-hand';
  return m;
}

export function plantRice(root,kit,t,effort) {
  const b=kit.bones;
  if(!b.pelvis||!b.thighL||!b.handR||!b.handL||!root.parent||effort<.005)return;
  const cycle=t*2.29, put=.5-.5*Math.cos(cycle);
  const reach=smoothstep(put,.067,.926);
  const load=effort*(.536+.464*reach);
  squat(root,b,load);
  bendAtHips(b.pelvis,b.thighL,b.thighR,1.244*load);
  b.spine.quaternion.multiply(bend.setFromAxisAngle(X,.561*load));
  b.chest.quaternion.multiply(bend.setFromAxisAngle(X,.334*load));
  b.chest.quaternion.multiply(bend.setFromAxisAngle(Y,effort*(.094*reach-.081)));
  b.head.quaternion.multiply(bend.setFromAxisAngle(X,-.487*load));
  b.pelvis.updateMatrixWorld(true);
  const size=root.parent.scale.y;
  const base=root.parent.matrixWorld.elements[13];
  // The left hand holds a small bundle. The right hand takes a few
  // shoots, reaches into the water, then returns across the same row.
  grip.axis.set(1,0,0).transformDirection(root.matrixWorld);
  for(const s of ['L','R']) {
    const left=s==='L',up=b['upperarm'+s],fore=b['forearm'+s],hand=b['hand'+s];
    const target=grip.tip;
    const release=.061*Math.sin(cycle);
    const x=left?.247:.138-.331*reach+release;
    const z=left?.483:.452-.051*reach;
    target.set(x,0,z).applyMatrix4(root.matrixWorld);
    target.y=base+size*(left?.745-.428*load:.639-.593*reach);
    hand.localToWorld(goal.set(0,PALM_FORWARD,-PALM_DEPTH));
    target.lerp(goal,1-effort);
    reachGrip(root,up,fore,hand,grip,0,left?1:-1);
  }
  if(!kit.seedlings) {
    kit.seedlings=seedlingBundle();
    root.add(kit.seedlings);
  }
  const bundle=kit.seedlings;
  bundle.visible=true;
  bundle.position.set(0,PALM_FORWARD,-PALM_DEPTH);
  root.worldToLocal(b.handL.localToWorld(bundle.position));
  bundle.rotation.set(.18+.379*load,0,-.25);
  bundle.scale.setScalar(smoothstep(effort,0,.32));
}
