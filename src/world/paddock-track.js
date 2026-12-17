import * as THREE from 'three/webgpu';

// All lengths are in metres. Walk advances 1.21 m in one second (baked
// at 120 Hz in tools/build-river-horse.py). A 4-beat walk has overlapping
// stances. Each hoof rests at a different station along the same track.
export const STRIDE=1.21, STANCE=.645;
const radius=4.48, straight=12.3, half=straight+Math.PI*radius;
export const CIRCUIT=2*half;
const mod=THREE.MathUtils.euclideanModulo;

export function paddockPoint(distance,out={}) {
  const d=mod(distance,CIRCUIT);
  const sign=d<half?1:-1;
  const u=d<half?d:d-half;
  const arc=Math.max(0,(u-straight)/radius);
  const x=Math.min(straight,u)-straight*.5+radius*Math.sin(arc);
  out.x=35.5+x*sign;
  out.z=29.8-radius*Math.cos(arc)*sign;
  out.yaw=sign*Math.PI*.5-arc;
  return out;
}

const corners=[
  ['BackL',0,.151,-.615],['FrontL',.25,.159,.418],
  ['BackR',.5,-.151,-.615],['FrontR',.75,-.159,.418],
];

function placeFoot(at,x,z,p) {
  paddockPoint(at,p);
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  p.x+=c*x+s*z;
  p.z+=c*z-s*x;
}

// Straight-line animation slides sideways through bends. Lock the pastern
// in the paddock's coordinate system, then solve the lower leg underneath
// the animated knee. Restore the authored transforms before the next mix
// (constant key tracks are not rewritten by PropertyMixer on every frame).
export function createHoofPlant(rig) {
  const legs=corners.map(([name,phase,x,z])=>{
    const foot=rig.getObjectByName(name+'Hoof');
    return {foot,lower:foot.parent,phase,x,z,
      rotation:new THREE.Quaternion(),base:new THREE.Quaternion(),pos:new THREE.Vector3()};
  });
  const parent=new THREE.Matrix4(), invParent=new THREE.Matrix4(), root=new THREE.Matrix4();
  const yaw=new THREE.Matrix4(), change=new THREE.Matrix4(), target=new THREE.Matrix4();
  const local=new THREE.Vector3(), aim=new THREE.Vector3(), origin=new THREE.Vector3();
  const delta=new THREE.Quaternion(), p={},q={},a={};
  let changed=false;
  function restore() {
    if (changed) for (const leg of legs) {
      leg.lower.quaternion.copy(leg.rotation);
      leg.foot.quaternion.copy(leg.base);
      leg.foot.position.copy(leg.pos);
    }
    changed=false;
  }
  function plant(distance,cycles) {
    paddockPoint(distance,a);
    const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
    // Work in rig space, independent of campsite offsets and world origin.
    rig.updateWorldMatrix(true,true);
    root.copy(rig.matrixWorld).invert();
    for (const leg of legs) {
      const {x,z,foot,lower}=leg;
      leg.rotation.copy(lower.quaternion);
      leg.base.copy(foot.quaternion);
      leg.pos.copy(foot.position);
      const phase=mod(cycles-leg.phase,1);
      const mid=distance+STRIDE*(STANCE*.5-phase);
      const h=THREE.MathUtils.smoothstep(phase,STANCE,1);
      placeFoot(mid,x,z,p);
      placeFoot(mid+STRIDE,x,z,q);
      const dx=THREE.MathUtils.lerp(p.x,q.x,h)-a.x;
      const dz=THREE.MathUtils.lerp(p.z,q.z,h)-a.z;
      const turn=mod(q.yaw-p.yaw+Math.PI,2*Math.PI)-Math.PI;
      yaw.makeRotationY(p.yaw+turn*h-a.yaw);
      target.multiplyMatrices(root,foot.matrixWorld).premultiply(yaw);
      target.elements[12]=dx*c-dz*s;
      target.elements[14]=dx*s+dz*c;
      parent.multiplyMatrices(root,lower.matrixWorld);
      invParent.copy(parent).invert();
      change.multiplyMatrices(invParent,target);
      aim.setFromMatrixPosition(change).normalize();
      origin.copy(leg.pos).normalize();
      delta.setFromUnitVectors(origin,aim);
      lower.quaternion.multiply(delta);
      invParent.makeRotationFromQuaternion(delta.invert());
      change.premultiply(invParent).decompose(local,foot.quaternion,aim);
      foot.position.copy(local);
    }
    changed=true;
  }
  return {restore,plant};
}
