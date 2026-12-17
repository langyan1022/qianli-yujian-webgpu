import * as THREE from 'three/webgpu';
import {STRIDE,STANCE} from './paddock-track.js';

const {clamp,smoothstep,lerp,euclideanModulo:mod}=THREE.MathUtils;
const legs=['BackL','FrontL','BackR','FrontR'];
// Shared order with prepareHorses. Phase offsets are the start of stance
// for each foot in tools/build-river-horse.py.
export const roadSteps=[
  {length:0,stance:1,offset:[0,0,0,0]},
  {length:STRIDE,stance:STANCE,offset:[0,.25,.5,.75]},
  {length:1.90,stance:.398,offset:[0,.5,.5,0]},
  {length:3.185,stance:.312,offset:[.213,.427,0,.213]},
  {length:6.04,stance:.185,offset:[.171,.558,0,.369]},
];

export function strides() {
  const weights=[1,0,0,0,0];
  let x,z,phase=0,pace=0;
  return {weights,
    advance(cx,cz,size,dt,initialSpeed,seed,reset=false,reverse=false){
      const distance=Math.hypot(cx-x,cz-z);
      const restart=reset||!Number.isFinite(distance)||distance>Math.max(.92,dt*28);
      x=cx;z=cz;
      if(!restart&&dt<=0)return phase;
      const speed=restart?initialSpeed:distance/dt;
      pace=restart?speed:lerp(pace,speed,1-Math.exp(-dt*17));
      const moving=smoothstep(pace,.06,.61);
      const trot=smoothstep(pace,1.75,2.45);
      const canter=smoothstep(pace,4.43,5.22);
      const gallop=smoothstep(pace,7.83,9.23);
      weights[0]=1-moving;
      weights[1]=moving-trot;
      weights[2]=trot-canter;
      weights[3]=canter-gallop;
      weights[4]=gallop;
      let stride=0;
      for(let i=1;i<weights.length;i++)stride+=weights[i]*roadSteps[i].length;
      if(restart)phase=mod(seed,1);
      else if(moving>.001)phase=mod(phase+(reverse?-1:1)*distance*moving/(size*stride),1);
      return phase;
    }};
}

const v=()=>new THREE.Vector3(),q=()=>new THREE.Quaternion();
const parent=new THREE.Matrix4(),base=new THREE.Matrix4();
const target=v(),here=v(),start=v(),axis=v(),delta=q(),desired=q();
const origin=v(),knee=v(),pole=v(),end=v(),aim=v();

// Swing both joints. The pole is transported with the authored knee,
// including the opposite bends of fore and hind limbs. For a full reach
// the remaining adjustment comes from the mobile shoulder or hip.
function reach(leg) {
  const {upper,lower,foot}=leg;
  parent.copy(upper.parent.matrixWorld).invert();
  target.applyMatrix4(parent);
  const a=lower.position.length(),b=foot.position.length();
  origin.copy(upper.position);
  axis.subVectors(target,origin);
  const d=clamp(axis.length(),Math.abs(a-b)+.006,a+b-.005);
  axis.normalize();
  upper.position.copy(target).addScaledVector(axis,-d);
  desired.multiplyQuaternions(leg.hip,leg.rotation).multiply(leg.original);
  knee.copy(lower.position).applyQuaternion(leg.hip);
  end.copy(foot.position).applyQuaternion(leg.rotation).applyQuaternion(leg.hip).add(knee).normalize();
  pole.copy(knee).addScaledVector(end,-knee.dot(end)).normalize();
  pole.applyQuaternion(delta.setFromUnitVectors(end,axis));
  const along=(a*a-b*b+d*d)/(2*d);
  aim.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  delta.setFromUnitVectors(knee.normalize(),start.copy(aim).normalize());
  upper.quaternion.premultiply(delta).normalize();
  end.copy(axis).multiplyScalar(d).sub(aim).applyQuaternion(delta.copy(upper.quaternion).invert());
  start.copy(foot.position).applyQuaternion(leg.rotation).normalize();
  lower.quaternion.premultiply(delta.setFromUnitVectors(start,end.normalize())).normalize();
  foot.quaternion.multiplyQuaternions(upper.quaternion,lower.quaternion).invert().multiply(desired);
}

const normal=v(),up=v(),tilt=q(),world=q(),after=q(),identity=q();

function contact(leg,ground){
  const {x,z}=leg.lock.copy(here);
  const dx=ground(x-.105,z)-ground(x+.105,z);
  const dz=ground(x,z-.105)-ground(x,z+.105);
  normal.set(clamp(dx,-.085,.085),.21,clamp(dz,-.085,.085)).normalize();
  leg.height=leg.heel/normal.y;
  up.copy(leg.footUp).applyQuaternion(world);
  tilt.setFromUnitVectors(up,normal);
  leg.orientation.multiplyQuaternions(tilt,world);
}

// Authoring guarantees still hooves on straight, level ground. Through a
// turn, remember each supporting foot in world coordinates. Carry corrections
// into the start of swing and let them fade before that foot lands again.
// Keep these overrides out of the mixer's idea of the authored pose.
export function roadPlant(model,steps=roadSteps,profile=null){
  const names=profile?.feet??legs.map(id=>id+'Hoof');
  const feet=names.map((id,i)=>{
    const foot=model.getObjectByName(id);
    const heel=profile?.heel??(i%2?.179:.185);
    const inverse=foot.getWorldQuaternion(q()).invert();
    const rim=profile?.rim.map(([x,z])=>v().set(x,-heel,z).applyQuaternion(inverse));
    return {foot,lower:foot.parent,upper:foot.parent.parent,i,heel,rim,
      hip:q(),shoulder:v(),rotation:q(),original:q(),lock:v(),correction:v(),held:false,
      footUp:v().set(0,1,0).applyQuaternion(inverse),
      orientation:q(),turn:q()};
  });
  let prior=-1,dirty=false;
  function restore() {
    if(!dirty)return;
    for(const leg of feet) {
      leg.upper.position.copy(leg.shoulder);
      leg.upper.quaternion.copy(leg.hip);
      leg.lower.quaternion.copy(leg.rotation);
      leg.foot.quaternion.copy(leg.original);
    }
    dirty=false;
  }
  function plant(phase,weights,size,ground,shade,reset) {
    let mode=0;
    for(let i=1;i<weights.length;i++)if(weights[i]>weights[mode])mode=i;
    const {offset,stance}=steps[mode];
    model.updateWorldMatrix(true,false);
    base.copy(model.matrixWorld).invert();
    for(const leg of feet) {
      const {i,foot,lower,heel,lock,correction}=leg;
      leg.hip.copy(leg.upper.quaternion);
      leg.shoulder.copy(leg.upper.position);
      leg.rotation.copy(lower.quaternion);
      leg.original.copy(foot.quaternion);
      foot.getWorldPosition(here);
      const t=mod(phase-offset[i],1);
      const local=start.copy(here).applyMatrix4(base).y;
      const bearing=t<=stance&&local-heel<.012&&weights[mode]>.89;
      if(reset||prior!==mode||weights[mode]<.89){
        leg.held=false;correction.setScalar(0);leg.turn.identity();
      }
      foot.getWorldQuaternion(world);
      target.copy(here);
      if(bearing) {
        if(!leg.held||lock.distanceToSquared(here)>.42**2)contact(leg,ground);
        leg.turn.copy(leg.orientation).multiply(after.copy(world).invert());
        after.copy(leg.orientation);
        // Beyond the reach of a leg (a hard route reversal), release
        // smoothly instead of pulling the knee through the body.
        correction.subVectors(lock,here).clampLength(0,.256);
        target.add(correction);
      }else{
        const fade=1-smoothstep(t,stance,stance+.42*(1-stance));
        target.addScaledVector(correction,fade);
        after.copy(identity).slerp(leg.turn,fade).multiply(world);
      }
      leg.held=bearing;
      const y=ground(target.x,target.z);
      let support=y+(bearing?leg.height:local)*size;
      // At the transition between walking and grazing, the two clips
      // rotate a cloven toe below the ankle. Test the projected rim too.
      if(leg.rim&&local<heel+.095)for(const p of leg.rim){
        start.copy(p).applyQuaternion(after).multiplyScalar(size);
        support=Math.max(support,ground(target.x+start.x,target.z+start.z)-start.y);
      }
      target.y=here.y+clamp(support-here.y,-.129,.129);
      if(local<heel+.072)shade?.add(target.x,y,target.z,profile?.mark??.425,profile?.mark??.425);
      if(target.distanceToSquared(here)>=1e-10)reach(leg);
      foot.quaternion.copy(lower.getWorldQuaternion(world).invert()).multiply(after);
    }
    prior=mode;
    dirty=true;
  }
  return {feet,restore,plant};
}
