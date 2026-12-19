import {Euler,MathUtils,Quaternion,Vector3} from 'three/webgpu';

const {lerp,smoothstep:ease}=MathUtils;
const {PI,sin}=Math;
const euler=new Euler(0,0,0,'YXZ');
const delta=new Quaternion(),frame=new Quaternion(),axis=new Vector3(0,1,0);
const here=new Vector3();
const reach=new Vector3(),fingers=new Vector3(),elbow=new Vector3();

// The two mouths are at different offsets from the neck pivot, measured
// in each shipped rig's head frame (before costume scale is applied).
export const heroLip=new Vector3(-.0055,.057,.1343);
export const residentLip=new Vector3(.001,-.012,-.096);
export function mouthTarget(a,head){
  head.localToWorld(a.lip.copy(residentLip));
}

export function residentPosture(a,b){
  const {look,touch,turn,weight:w}=a;
  const next=look*(1-turn);
  const sway=sin(1.535*a.time);
  const upper=b.spine_02,chest=b.spine_04;
  upper.rotation.x=lerp(upper.rotation.x,lerp(-.125+.11*next-.019*touch,.637,turn),w);
  upper.rotation.z=lerp(upper.rotation.z,lerp(-.087+.094*next,-.181,turn),w);
  chest.rotation.x=lerp(chest.rotation.x,lerp(-.081+.06*next-.061*touch,.146,turn),w);
  chest.rotation.z=lerp(chest.rotation.z,lerp(-.041+.041*next,-.132,turn),w);
  chest.rotation.y=lerp(chest.rotation.y,-.184*turn,w);
  for(const sign of [-1,1]){
    const joint=b[sign>0?'clavicle_r':'clavicle_l'];
    joint.rotation.set(0,sign*(.398+.056*turn)*a.reach,sign*(.185-.033*turn)*a.reach);
  }
  const neck=b.neck_01,head=b.head;
  const yaw=lerp(.782+.047*sway,-.096,next);
  neck.rotation.set(lerp(neck.rotation.x,lerp(-.295+.23*next-.337*touch,-.038,turn),w),
    lerp(neck.rotation.y,lerp(yaw*.341,-.185,turn),w),lerp(-.184+.303*next,.055,turn)*w,'YXZ');
  head.rotation.set(lerp(head.rotation.x,lerp(.207+.317*next+.578*touch,-.154,turn),w),
    lerp(head.rotation.y,lerp(yaw*.659,-.241+.068*sway,turn),w),
    lerp(head.rotation.z,lerp(-.011-.418*next,-.114,turn),w),'YXZ');
  if(turn)faceTurn(b.pelvis.parent,head,.537+.04*sway,-.368-.049*sway,-.185,turn);
  if(touch)faceTurn(b.pelvis.parent,head,.458,-.02,-.583,touch);
}

// Author the contacts in the hero's frame, then transfer them to the
// other shoulder. During the lift the far hand steadies his collar.
export function residentReach(a,sign,wrist,finger,pole){
  const {angle,reach:w,turn,raised,bend}=a;
  const right=sign>0;
  // The two shoulders trade heights as he turns his head. Keep the
  // wrists on top of the cloak and the elbow outside the metal guard.
  const shoulder=right?1.439:1.423+.031*a.look;
  reach.set(-sign*(.171+.013*(1-a.look)),shoulder,right?.026:.062-.014*a.look);
  fingers.set(sign*.455,-.656,.782);
  if(!right){
    reach.lerp(here.set(.079,1.334,-.227),turn);
    fingers.lerp(here.set(.851,.457,.144),turn);
  }else{
    reach.lerp(here.set(-.007,1.452,.079),turn);
    fingers.lerp(here.set(.898,-.372,-.058),turn);
  }
  reach.y+=-.185*bend+.02*a.look+.016*(1-turn)+.03*sin(turn*PI);
  reach.x+=.045*bend;
  reach.z-=.018*(1-turn);
  reach.x-=a.x;reach.z-=a.z;reach.y-=a.height;
  wrist.lerp(reach.applyAxisAngle(axis,-angle),w);
  finger.lerp(fingers.applyAxisAngle(axis,-angle),w);
  pole.lerp(elbow.set(sign*lerp(1.073,right?.705:1.073,raised),lerp(1.132,right?.831:-1.121,turn),lerp(-.308,right?.495:-.433,turn)),w);
}

export function heroPosture(a,rotate){
  const {look,touch,turn,bend,weight:w}=a;
  rotate('Spine',lerp(.111-.091*look+.049*touch,-.071,turn)*w+.081*bend,0,
    lerp(.098-.164*look,-.039,turn)*w+.105*bend);
  rotate('Spine2',lerp(.066-.062*look+.064*touch,-.009,turn)*w+.046*bend,0,
    lerp(.083-.141*look,-.039,turn)*w);
  rotate('Neck',lerp(.189-.11*look+.365*touch,.202,turn)*w-.092*bend,
    lerp(.237-.235*look,.347,turn)*w,lerp(.128-.249*look,.19,turn)*w);
  rotate('Head',lerp(.114+.038*look-.588*touch,.281+.048*sin(a.time),turn)*w,
    lerp(.286-.264*look,.563,turn)*w,lerp(-.016+.563*look,-.104,turn)*w);
  rotate('LeftShoulder',0,-(.374+.169*turn)*a.reach,(.025-.082*turn)*a.reach);
  rotate('RightShoulder',0,(.389+.037*turn)*a.reach,(-.042+.859*turn)*a.reach);
  if(bend){
    for(const side of ['Left','Right']){
      rotate(side+'UpLeg',-.714*bend);
      rotate(side+'Leg',1.384*bend);
      rotate(side+'Foot',-.67*bend);
    }
  }
}

function faceTurn(actor,head,x,y,z,w){
  head.parent.getWorldQuaternion(delta).invert().multiply(actor.getWorldQuaternion(frame));
  delta.multiply(frame.setFromEuler(euler.set(x,y,z)));
  head.quaternion.slerp(delta,w);
}

export function meetLips(player,j,a){
  if(!a.touch)return;
  const head=j.Head.bone;
  faceTurn(player,head,.03,PI-.037,.512,a.touch);
  // Remove the last centimetres of breathing and idle sway at contact.
  // Spread the residual through the torso, leaving both planted boots,
  // the head rotation and the controller's collision capsule untouched.
  const lock=ease(a.touch,.641,1);
  if(!lock)return;
  head.localToWorld(here.copy(heroLip));
  reach.copy(a.lip).sub(here).multiplyScalar(lock);
  for(const joint of [j.Spine1,j.Spine2,j.Neck]){
    const bone=joint.bone;
    (joint.unshifted??=new Vector3()).copy(bone.position);
    joint.shifted=true;
    bone.parent.getWorldScale(here);
    bone.parent.getWorldQuaternion(delta).invert();
    bone.position.addScaledVector(fingers.copy(reach).applyQuaternion(delta).divide(here),1/3);
  }
}

export function heroReach(a,side,point,pole){
  const {turn,raised,bend,reach:w}=a;
  if(side>0){
    point.set(.058,1.132,-.514);
    point.lerp(reach.set(.281,.976+a.bob,-.354),turn);
    // First sweep around the outside of the skirt, then fold the
    // forearm under her knees as they leave the floor.
    point.lerp(reach.set(.331,.71,-.146),a.scoop);
    point.y-=.042*bend;
    pole.set(lerp(1.117,.76,turn),lerp(-.549,-.818,turn),lerp(.193,.986,turn));
  }else{
    point.set(-.105,1.256,-.506-.044*a.look);
    point.lerp(reach.set(-.206,1.208+a.bob,-.381),turn);
    point.y-=.054*bend;
    pole.set(lerp(-1.029,-1.137,turn),-.633,.053);
  }
  point.z+=.053*(1-w);
  point.x+=side*(.159*sin(w*PI)+.014*raised);
  return point;
}

// Match the centre finger first, then roll the palm against the shoulder
// or supporting cloth. Limit flexion relative to the solved forearm so a
// close contact cannot fold the wrist back over a cuff.
const outward=new Vector3(),aim=new Vector3(),palm=new Vector3(),tangent=new Vector3();
const reference=new Vector3(),destination=new Vector3(),sweep=new Vector3();
const local=new Quaternion(),poseTurn=new Quaternion();
function palmFrame(hand,forward,normal,weight,limit){
  outward.copy(hand.position).normalize();
  aim.normalize();
  const bend=aim.angleTo(outward);
  if(bend>limit){
    poseTurn.setFromUnitVectors(outward,aim);
    aim.copy(outward).applyQuaternion(poseTurn.slerp(delta.identity(),1-limit/bend));
  }
  poseTurn.setFromUnitVectors(forward.normalize(),aim);
  tangent.copy(normal).applyQuaternion(poseTurn).projectOnPlane(aim).normalize();
  palm.projectOnPlane(aim).normalize();
  const angle=Math.atan2(sweep.crossVectors(tangent,palm).dot(aim),tangent.dot(palm));
  poseTurn.premultiply(delta.setFromAxisAngle(aim,angle));
  hand.quaternion.slerp(poseTurn,weight);
}

// On the Mixamo pilot the +Y axis points along the forearm.
// The artist baked two different amounts of curl into the hero's gloves.
export function cradlePalm(actor,hand,side,a){
  hand.parent.getWorldQuaternion(local).invert().multiply(actor.getWorldQuaternion(frame));
  aim.set(-side*.887,side>0?.19:-.238,-.33);
  palm.set(-side*.373,.08,.938);
  if(side>0){
    aim.lerp(here.set(.17,.491,-.952),a.turn);
    palm.lerp(here.set(.081,.984,.021),a.turn);
  }else{
    aim.lerp(here.set(.758,.639,-.205),a.turn);
    palm.lerp(here.set(.391,.653,.621),a.turn);
  }
  aim.applyQuaternion(local);palm.applyQuaternion(local);
  palmFrame(hand,reference.set(0,1,0),destination.set(-side,0,0),a.reach,.513+.327*a.turn);
}

export function residentPalm(actor,hand,sign,a,finger){
  hand.parent.getWorldQuaternion(local).invert().multiply(actor.getWorldQuaternion(frame));
  aim.copy(finger).applyQuaternion(local);
  palm.set(0,-.644,-.791);
  if(sign<0)palm.lerp(here.set(-.243,-.337,.968),a.turn);
  palm.applyAxisAngle(axis,-a.angle).applyQuaternion(local);
  palmFrame(hand,reference.set(.049*sign,-.109,-.089),destination.set(-.91*sign,-.388,-.107),a.reach,.677);
}

// The locks inherit the tilted head. Return the hanging part to gravity,
// sweeping the two front locks back over the sleeves as the arms rise.
const down=new Vector3(0,-1,0);
export function drapeLocks(a,bones,i,j,knot){
  if(!a.weight)return;
  const sign=i%2?-1:1,front=i<2;
  const wav=.025*sin(2.177*a.time+.714*i-.516*j);
  const side=sign*(j===0?(front?.558:.1):j===1?.078:-.014);
  const back=j===0?(front?-.888:-.446):j===1?-.175:-.024;
  aim.set(side+wav,-1,back);
  aim.lerp(here.set((front?.229:-.313)*(j===0?1:.234)+wav,-1,
    (i%2?.234:-.236)*(j===0?1:.056)),a.turn);
  knot.parent.getWorldQuaternion(local).invert().multiply(bones.pelvis.parent.getWorldQuaternion(frame));
  aim.applyAxisAngle(axis,-a.angle).applyQuaternion(local).normalize();
  delta.setFromUnitVectors(down,aim);
  knot.quaternion.slerp(delta,a.weight);
  if(front&&j===0){
    // The rig's pivot is in front of the hanging strand. Rotate around
    // the ear instead; otherwise the root can jump across the cheek.
    reach.set(.011*sign,-.015,.043);
    knot.position.addScaledVector(reach,a.weight)
      .addScaledVector(reach.applyQuaternion(knot.quaternion),-a.weight);
  }
}
