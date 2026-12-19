import {Vector3,Quaternion,Matrix4,MathUtils} from 'three/webgpu';
import {flightWrist,steadyHand} from './shared-flight.js';
import {cradlePalm,heroReach} from './affection-pose.js';
import {cupGrip,turnWrist} from './tea-gesture.js';

const {sin,cos,sqrt,PI}=Math;
const {clamp,lerp}=MathUtils;
const inv=new Matrix4(),toParent=new Matrix4();
const q=new Quaternion(),saved=new Quaternion(),ankle=new Quaternion();
const leftFoot=new Quaternion(),rightFoot=new Quaternion();
const wristPoint=new Vector3(),wristTurn=new Quaternion();
// The musician's fingertips are baked into the two asymmetric hands.
// Their lowest points in these playing poses are the string contacts.
const press=new Quaternion(.68761,-.28854,.57245,-.34093).normalize();
const pick=new Quaternion(.88085,-.43160,.19390,-.01549).normalize();
const v=new Vector3(),dir=new Vector3(),elbow=new Vector3(),pole=new Vector3(),target=new Vector3();

// The hero faces -Z and the two Mixamo chains have different rest rolls.
// Solve both arms in the current shoulder's parent frame, including the
// active idle clip. This also handles scenes rotated relative to the river.
function aim(bone,child,direction,weight){
  v.copy(child.position).applyQuaternion(bone.quaternion).normalize();
  saved.copy(bone.quaternion);
  bone.quaternion.premultiply(q.setFromUnitVectors(v,direction.normalize()));
  if(weight<1)bone.quaternion.slerp(saved,1-weight);
}

function arm(actor,joints,side,x,y,z,weight,reach=.057,pose=''){
  const prefix=side>0?'Right':'Left';
  const upper=joints[prefix+'Arm'].bone,lower=joints[prefix+'ForeArm'].bone;
  const hand=joints[prefix+'Hand'].bone;
  upper.parent.updateWorldMatrix(true,false);
  toParent.copy(upper.parent.matrixWorld).invert().multiply(actor.matrixWorld);
  dir.set(x,y,z).applyMatrix4(toParent).sub(upper.position);
  const a=lower.position.length(),b=hand.position.length()+reach*toParent.getMaxScaleOnAxis();
  const d=clamp(dir.length(),Math.abs(a-b)+.0003,a+b-.0003);
  dir.normalize();
  if(pose?.isVector3)pole.copy(pose);
  else if(pose==='embrace')pole.set(side,side>0?-.525:-.864,-.143);
  else if(pose==='sleep')pole.set(side*.75,-.638,.028);
  else if(pose==='hold')pole.set(.062,-.35,1);
  else pole.set(side*.53,-1,.353);
  pole.transformDirection(toParent);
  pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  const at=(a*a-b*b+d*d)/(2*d);
  elbow.copy(dir).multiplyScalar(at).addScaledVector(pole,sqrt(Math.max(0,a*a-at*at)));
  target.copy(dir).multiplyScalar(d).sub(elbow);
  aim(upper,lower,elbow,weight);
  aim(lower,hand,target.applyQuaternion(q.copy(upper.quaternion).invert()),weight);
}

function legs(actor,j,side,rest,w){
  const prefix=side>0?'Right':'Left';
  const thigh=j[prefix+'UpLeg'].bone,calf=j[prefix+'Leg'].bone,foot=j[prefix+'Foot'].bone;
  thigh.parent.updateWorldMatrix(true,false);
  toParent.copy(thigh.parent.matrixWorld).invert().multiply(actor.matrixWorld);
  const scale=toParent.getMaxScaleOnAxis();
  // Keep the boot soles horizontal once seated. The knees are below the
  // apron rail, heels supported by the deck. A divan supports the heels too.
  const h=thigh.getWorldPosition(v).applyMatrix4(inv).y;
  const offset=side<0?.037:-.063;
  const y=lerp(.116+sqrt(Math.max(.001,(calf.getWorldScale(v).y*foot.position.length())**2-offset**2))-h,.043,rest);
  const forward=sqrt(Math.max(.001,(calf.position.length()/scale)**2-y*y));
  dir.set(side*.029,y,-forward).transformDirection(toParent);
  aim(thigh,calf,dir,w);
  dir.set(0,lerp(-.336,-.087,rest),lerp(offset,-.337,rest))
    .transformDirection(toParent).applyQuaternion(q.copy(thigh.quaternion).invert());
  aim(calf,foot,dir,w);
  // Counter-rotate the foot in the player's frame, keeping the yaw and
  // pitch that the mocap gave each shoe before posing.
  if(!rest){
    calf.getWorldQuaternion(q).invert().multiply(ankle);
    foot.quaternion.slerp(q,w);
  }
}

const jointsReady=['Hips','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand',
  'LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot'];

// The pilot's curled fingers are part of the hand mesh. Align its palm
// with the guest, keeping the thumb on the front of their shared grip.
const grasp=new Quaternion(.863841,.016959,.460157,-.204321).normalize();
const roll=new Quaternion();
function turnForearm(joints,prefix,weight){
  // Separate the twist about the elbow-to-wrist axis from the swing at
  // the wrist. Rotate the forearm instead of folding its skin into the
  // palm. Counter-rotate the hand to preserve the fingertip contacts.
  const arm=joints[prefix+'ForeArm'],hand=joints[prefix+'Hand'];
  q.copy(hand.bone.quaternion).multiply(hand.local).multiply(arm.inverse);
  dir.copy(hand.bone.position).normalize();
  const twist=dir.x*q.x+dir.y*q.y+dir.z*q.z;
  roll.set(dir.x*twist,dir.y*twist,dir.z*twist,q.w).normalize();
  if(weight<1)roll.slerp(saved.identity(),1-weight);
  arm.bone.quaternion.multiply(roll);
  hand.bone.quaternion.premultiply(roll.invert());
}
export function joinHands(actor,j,state){
  if(!state?.weight||!j.RightArm||!j.RightForeArm||!j.RightHand)return;
  const {x,y,z,weight}=state;
  arm(actor,j,1,x-.052,y-.011,z+.033,weight,0,'hold');
  const hand=j.RightHand.bone;
  hand.parent.getWorldQuaternion(q).invert().multiply(actor.getWorldQuaternion(saved)).multiply(grasp);
  hand.quaternion.slerp(q,weight);
  turnForearm(j,'Right',weight);
}

const support=new Vector3();
export function embraceArms(actor,j,a){
  if(!a.reach||!jointsReady.every(name=>j[name]))return;
  for(const side of [-1,1]){
    const p=heroReach(a,side,wristPoint,support);
    const prefix=side>0?'Right':'Left';
    arm(actor,j,side,p.x,p.y,p.z,a.reach,0,support);
    cradlePalm(actor,j[prefix+'Hand'].bone,side,a);
    turnForearm(j,prefix,a.reach);
  }
}

export function wrapArms(actor,j,embrace){
  if(!jointsReady.every(name=>j[name]))return;
  for(const side of [-1,1]){
    const hand=flightWrist(wristPoint,side,embrace);
    arm(actor,j,side,hand.x,hand.y,hand.z,1,0,'embrace');
    steadyHand(actor,j[side>0?'RightHand':'LeftHand'].bone,side);
    turnForearm(j,side>0?'Right':'Left',1);
  }
}

// Only the holder moves vertically. Do not displace the walking collider
// or keyframe the hip translation track. restore() removes rotations again.
export function poseLeisure(actor,j,rotate,s){
  if(!s?.weight||!jointsReady.every(name=>j[name]))return;
  const {kind,elapsed:t,weight:w}=s;
  const holder=actor.userData.hero.glbHolder;
  const bend=kind==='garden'?s.pour:0;
  const sleeping=kind==='sleep';
  const rest=kind==='rest'||sleeping?s.recline:0;
  if(kind==='garden'){
    rotate('Spine',(.17+.336*bend)*w);
    rotate('Spine2',.177*w);
    rotate('Neck',.241*w);
    arm(actor,j,1,.225,.967-.187*bend,-.581,w);
    arm(actor,j,-1,-.151,.867-.127*bend,-.457,w);
    return;
  }
  const a=j.LeftFoot.bone.getWorldQuaternion(leftFoot);
  const b=j.RightFoot.bone.getWorldQuaternion(rightFoot);
  const string=s.playing??s.string;
  const bass=kind==='qin'?clamp((-.317-(string?.z??-.48))/.325,0,1):0;
  const lean=kind==='qin'?.18+.485*bass:kind==='tea'?lerp(.308,.115,s.sip):kind==='fish'?.123:kind==='read'?.209:-.1;
  const slant=lerp(.804,sleeping?1.56:1.025,rest);
  rotate('Hips',-slant*w);
  rotate('Spine',((slant+lean)*(1-rest)+(sleeping?.134*rest:0))*w);
  rotate('Neck',lerp(.055+.035*sin(t*.874),sleeping?.084:.123,rest)*w);
  if(kind==='qin')rotate('Neck',(.131-.328*bass)*w);
  rotate('Head',(.034*sin(t*.83)-(s.tilt??0)*.157)*w,.077*sin(.536*t)*w);
  rotate('CloakUpper',(.163-(sleeping?.414:.31)*rest)*w);
  rotate('CloakMid',(-.11-(sleeping?.131*rest:0))*w);
  // A cloak drapes down the back of a stool or folds at the edge of the mat.
  if(j.CloakLower){
    j.CloakLower.bone.position.multiplyScalar(1-.341*w);
    rotate('CloakLower',(-.54+(sleeping?.343:-1.161)*rest)*w);
  }
  actor.updateWorldMatrix(true,false);
  inv.copy(actor.matrixWorld).invert();
  j.Hips.bone.getWorldPosition(target).applyMatrix4(inv);
  holder.position.y=(s.seatHeight+lerp(.091,sleeping?.148:.178,rest)-target.y)*w;
  holder.position.z=((kind==='qin'?-.073:-.011)-target.z)*w;
  for(const side of [-1,1]){
    ankle.copy(side<0?a:b);
    legs(actor,j,side,sleeping?s.legs:rest,w);
    let x=side*.182,y=.627,z=-.329;
    if(kind==='tea'){
      cupGrip(wristPoint,wristTurn,side,s.spot.id==='supper',s.sip,s.tilt??0,false);
      arm(actor,j,side,wristPoint.x,wristPoint.y,wristPoint.z,w,0);
      turnWrist(actor,j[side>0?'RightHand':'LeftHand'].bone,wristTurn,w);
      continue;
    }else if(kind==='read'){
      const progress=clamp((s.elapsed-s.pluckedAt)/.61,0,1);
      const cross=side>0&&s.pluck>0?cos(PI*progress):0;
      x=side>0?lerp(.257,-.161*cross,s.pluck):-.268;
      y=.85+.158*(side>0?s.pluck:0);
      z=-.443-.094*(side>0?s.pluck:0);
    }else if(kind==='qin'){
      const right=side>0,bridge=string?.bridge??-.02;
      const point=right?Math.max(.294-.061*bass,bridge+.105):Math.min(-.187-.048*bass,bridge-.084+.04*bass**6);
      const end=right?.644:-.668+.051*(1-2*bass)**2*.7569;
      const height=(string?.y??.839)-.013*(point-bridge)/(end-bridge);
      const stroke=s.pluck||0;
      x=point+(right?.027:.002);
      y=height+(right?.043:.042)+stroke*(right?.024:.006);
      z=(string?.z??-.48)+(right?.063:.053)+(right?.021:0)*stroke;
      arm(actor,j,side,x,y,z,w,0);
      turnWrist(actor,j[right?'RightHand':'LeftHand'].bone,right?pick:press,w);
      continue;
    }else if(kind==='fish'){
      x=side>0?.168:-.106;
      y=side>0?.826+s.pull*.174:.686;
      z=side>0?-.443+s.pull*.129:-.382;
    }else if(sleeping){
      x=side*lerp(.238,.097,rest);
      y=s.seatHeight+lerp(.124,.372+.013*side+.008*sin(t*1.778),rest);
      z=lerp(-.211,.186+.061*side,rest);
      arm(actor,j,side,x,y,z,w,.056,'sleep');
      continue;
    }else if(kind==='rest'){
      x=side*lerp(.213,.174,rest);
      y=lerp(.677,.851,rest);
      z=lerp(-.362,.039,rest);
    }
    arm(actor,j,side,x,y,z,w);
  }
}
