import * as THREE from 'three/webgpu';

// Measured from the pavement, independent of the overall pavilion scale.
export const BENCH_HEIGHT=.405;
const yAxis=new THREE.Vector3(),front=new THREE.Vector3(),right=new THREE.Vector3();
const v=new THREE.Vector3(),toward=new THREE.Vector3();
const inv=new THREE.Matrix4(),oldAnkle=new THREE.Quaternion();
const swing=new THREE.Quaternion(),q=new THREE.Quaternion();

function reorient(bone,child,axis){
  v.copy(child.position).applyQuaternion(bone.quaternion).normalize();
  swing.setFromUnitVectors(v,axis.normalize());
  bone.quaternion.premultiply(swing).normalize();
}

// Solve in pelvis space. A short sitter has steeper thighs than a tall
// sitter on the same bench. Preserve the orientation AND world height of
// each idle ankle. The shoes must stay flat, even when the torso turns.
export function sitOnBench(root,bones,seatHeight=BENCH_HEIGHT,footrests=null){
  const {pelvis}=bones;
  if(!pelvis || !bones.calfL || !bones.calfR || !root.parent)return;
  const base=root.parent.matrixWorld.elements[13];
  const m=pelvis.matrixWorld.elements;
  yAxis.set(m[1],m[5],m[9]);
  const scale=yAxis.length();
  if(!(scale>1e-6))return;
  yAxis.divideScalar(scale);
  const hip=base+seatHeight+.119*scale;
  const oldY=m[13];
  v.set(m[12],hip,m[14]).applyMatrix4(inv.copy(pelvis.parent.matrixWorld).invert());
  pelvis.position.copy(v);
  inv.copy(pelvis.matrixWorld).invert().multiply(root.matrixWorld);
  front.set(0,0,1).transformDirection(inv).projectOnPlane(yAxis).normalize();
  right.crossVectors(yAxis,front);
  for(const s of [-1,1]){
    const thigh=s>0?bones.thighL:bones.thighR,calf=s>0?bones.calfL:bones.calfR;
    const foot=s>0?bones.footL:bones.footR;
    // The two footrests of a loom rise independently. Account for
    // them before solving the knee, leaving the sole level.
    const lift=footrests?(s>0?footrests.left:footrests.right):0;
    const ankleY=foot.matrixWorld.elements[13]+lift;
    const drop=(thigh.matrixWorld.elements[13]+hip-oldY-ankleY)/scale;
    const a=calf.position.length(), b=foot.position.length();
    const forward=s>0?.068:-.04;
    const shin=Math.sqrt(Math.max(.0001,b*b-forward*forward));
    const slope=THREE.MathUtils.clamp(drop-shin,-.68*a,.68*a);
    const horizontal=Math.sqrt(a*a-slope*slope);
    oldAnkle.multiplyQuaternions(thigh.quaternion,calf.quaternion).multiply(foot.quaternion);
    toward.copy(front).addScaledVector(right,.116*s).normalize()
      .multiplyScalar(horizontal).addScaledVector(yAxis,-slope);
    reorient(thigh,calf,toward);
    toward.copy(front).multiplyScalar(forward).addScaledVector(yAxis,-shin)
      .applyQuaternion(q.copy(thigh.quaternion).invert());
    reorient(calf,foot,toward);
    foot.quaternion.multiplyQuaternions(thigh.quaternion,calf.quaternion).invert().multiply(oldAnkle);
  }
  pelvis.updateMatrixWorld(true);
}
