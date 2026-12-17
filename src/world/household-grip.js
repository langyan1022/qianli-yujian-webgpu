import * as THREE from 'three/webgpu';

const axis=new THREE.Vector3(), pole=new THREE.Vector3(), grip=new THREE.Vector3();
const fore=new THREE.Vector3(), along=new THREE.Vector3(), normal=new THREE.Vector3();
const wrist=new THREE.Vector3(), elbow=new THREE.Vector3(), delta=new THREE.Vector3();
const current=new THREE.Vector3(), goal=new THREE.Vector3(), facing=new THREE.Quaternion();
const basis=new THREE.Matrix4(), invert=new THREE.Matrix4();
const rotation=new THREE.Quaternion(), orientation=new THREE.Quaternion();
const X=new THREE.Vector3(1,0,0);

// Grip centre in local wrist space on the tailored workers. The Y axis
// follows the fingers, -Z points out through the palm. All units in metres.
export const PALM_FORWARD=.085;
export const PALM_DEPTH=.032;

// Rotate at the hip joint without taking the planted feet along for the ride.
// Both thigh heads lie on the local X axis of the pelvis.
export function bendAtHips(hips, left, right, angle) {
  if (!hips || !left || !right) return;
  rotation.setFromAxisAngle(X,angle);
  hips.quaternion.multiply(rotation).normalize();
  rotation.invert();
  left.quaternion.premultiply(rotation).normalize();
  right.quaternion.premultiply(rotation).normalize();
  hips.updateMatrixWorld(true);
}

function aim(bone,child,vector) {
  current.copy(child.position).normalize().applyQuaternion(bone.quaternion);
  rotation.setFromUnitVectors(current,vector.normalize());
  bone.quaternion.premultiply(rotation).normalize();
}

// Solve in the clavicle frame to account for the actual actor transform,
// including nonuniform body proportions. All three rotations are local.
export function reachGrip(root,upper,lower,hand,tool,offset,side) {
  if(!upper || !lower || !hand) return;
  root.getWorldQuaternion(facing);
  upper.parent.updateWorldMatrix(true,false);
  invert.copy(upper.parent.matrixWorld).invert();
  grip.copy(tool.tip).addScaledVector(tool.axis,offset).applyMatrix4(invert);
  along.copy(tool.axis).multiplyScalar(side).transformDirection(invert);
  if(tool.approach?.fingers)fore.copy(tool.approach.fingers);
  else fore.set(-side*.23,tool.slope??(tool.support?-.82:0),1);
  fore.applyQuaternion(facing).transformDirection(invert);
  normal.crossVectors(along,fore).normalize();
  fore.crossVectors(normal,along).normalize();
  orientation.setFromRotationMatrix(basis.makeBasis(along,fore,normal));
  // Some jobs touch the object with a fingertip instead of the palm.
  const point=tool.contact;
  wrist.copy(grip).addScaledVector(along,-(point?.x??0))
    .addScaledVector(fore,-(point?.y??PALM_FORWARD)).addScaledVector(normal,-(point?.z??-PALM_DEPTH));
  axis.subVectors(wrist,upper.position);
  const a=lower.position.length(), b=hand.position.length();
  const d=THREE.MathUtils.clamp(axis.length(),Math.abs(a-b)+.002,a+b-.002);
  axis.normalize();
  if(tool.approach?.pole)pole.copy(tool.approach.pole);
  else pole.set(side*.72,tool.elbowDrop??-.82,-.51);
  pole.applyQuaternion(facing).transformDirection(invert);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const l=(a*a-b*b+d*d)/(2*d);
  elbow.copy(axis).multiplyScalar(l).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-l*l)));
  aim(upper,lower,goal.copy(elbow));
  delta.copy(axis).multiplyScalar(d).sub(elbow);
  rotation.copy(upper.quaternion).invert();
  aim(lower,hand,delta.applyQuaternion(rotation));
  rotation.multiplyQuaternions(upper.quaternion,lower.quaternion).invert();
  hand.quaternion.multiplyQuaternions(rotation,orientation).normalize();
  upper.updateMatrixWorld(true);
}
