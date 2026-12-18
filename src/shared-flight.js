import {Quaternion,Vector3} from 'three/webgpu';
import {turnWrist} from './tea-gesture.js';

// All anchors use the blade's local axes. The passenger stands forward,
// inside the hero's arms, and never inherits a second flight controller.
export const pilotZ=.084;
const passenger=new Vector3(.006,.032,-.291);
// Centre the span from her front slipper to his back heel on the steel.
// The hilt and tassels extend past the guard. Keep the physics origin
// between the riders so turning, shore contacts and camera pivots agree.
const tip=-2.92,guard=.64;
const frontToe=passenger.z-.260,backHeel=pilotZ+.120;
export const sharedBladeZ=(frontToe+backHeel-tip-guard)/2;

export function seatOnSword(hero,shared){
  hero.rider.position.z=shared?pilotZ:0;
  if(hero.sword)hero.sword.position.z=shared?sharedBladeZ:0;
}
const handFrame=[
  new Quaternion(.431068,.661177,.47674,-.386969).normalize(),
  new Quaternion(.624113,-.351671,-.606326,.345224).normalize(),
  new Quaternion(-.097841,-.515612,.486022,.698823).normalize(),
  new Quaternion(.048123,.560988,-.493532,.662874).normalize()
];

// Fit each hand to the other model's glove in contact space. These are
// separate fits; mirroring one would put the thumb through the other cuff.
const curls=[[.57,.422,.192,.354,-.133],[.312,.231,.222,.351,-.052]];
export function flightFingers(bones){
  const grip=[];
  for(const side of [-1,1]){
    const suffix=side<0?'_l':'_r';
    const axis=new Vector3(-.0787,side*.5394,-side*.838).normalize();
    const thumb=new Vector3(.035,side*.972,-side*.204).normalize();
    const digits=['index','middle','ring','pinky','thumb'];
    digits.forEach((name,i)=>{
      const strength=curls[side>0?1:0][i];
      const angles=i<4?[.36,.62,.32]:[.34,.38,.28];
      angles.forEach((scale,j)=>{
        const joint=bones[name+'_0'+(j+1)+suffix];
        const turn=new Quaternion().setFromAxisAngle(i<4?axis:thumb,scale*strength+(j===1?.089:0));
        grip.push({joint,turn});
      });
    });
  }
  return grip;
}

export function setPassenger(actor,hero,mounted){
  actor.position.copy(passenger);
  if(mounted)actor.quaternion.identity();
  else{
    actor.quaternion.copy(hero.quaternion);
    actor.position.applyQuaternion(hero.quaternion).add(hero.position);
  }
}

// She looks back first, he answers a moment later. At speed both riders
// keep their attention on the route. The contact poses stay independent.
export function sharedGlance(embrace,delay=0){
  const t=embrace.time-delay;
  const beat=.5+.5*Math.sin(.76*t+.31*Math.sin(.364*t));
  const speed=Math.max(0,Math.min(1,((embrace.speed||0)-11)/30));
  return beat**4*(1-.88*speed*speed*(3-2*speed));
}

// Keep the two pairs of wrists in the same frame, even when both rigs
// breathe at different rates or fly through a steep turn.
export function flightWrist(point,side,s,guest=false){
  const rise=.003*Math.sin(s.time*2.236);
  if(side>0)point.set(.064,1.148+rise,-.426);
  else point.set(-.032,1.070+rise,-.431);
  if(guest){
    point.sub(passenger);
    point.x+=side>0?.081:-.092;
    point.y+=side>0?.010:.0068;
    point.z-=side>0?.0316:.0387;
  }
  return point;
}
export function steadyHand(actor,wrist,side,guest=false){
  turnWrist(actor,wrist,handFrame[(guest?2:0)+(side>0?1:0)]);
}

// A short stagger on the blade, with only a few mm of spring at the knees.
// The heel heights differ because the right foot is farther from the ridge.
export const kneeDrop=.0068;
export function passengerLeg(thigh,calf,ankle,side){
  const leg=calf.position,foot=ankle.position;
  const a=Math.hypot(leg.y,leg.z),b=Math.hypot(foot.y,foot.z);
  const reach=side<0?.079:-.034;
  const down=-leg.y-foot.y-kneeDrop+(side<0?.00063:.00225);
  const d=Math.hypot(reach,down);
  const upper=Math.atan2(reach,down)+Math.acos((a*a+d*d-b*b)/(2*a*d));
  const flex=Math.acos((d*d-a*a-b*b)/(2*a*b));
  // Joint offsets have a forward component in this rig. Solve for the
  // heel, then cancel the bind angles to leave both soles horizontal.
  const hip=upper+Math.atan2(leg.z,-leg.y);
  const shin=upper-flex+Math.atan2(foot.z,-foot.y);
  thigh.rotation.set(hip,0,0);
  calf.rotation.set(shin-hip,0,0);
  ankle.rotation.set(-shin,0,0);
}

// In a fast pass a world-space camera spring can lag several metres,
// crossing through the riders from a front view. Carry the lens by the
// actual blade displacement first, then damp only the remaining offset.
export function trackSharedSword(){
  const previous=new Vector3(),step=new Vector3();
  let tracking=false;
  return (active,position,eye,focus)=>{
    if(active){
      const [x,y,z]=position;
      if(tracking){
        step.set(x,y,z).sub(previous);
        // Teleports reset the boom elsewhere. Never carry across that cut.
        if(step.lengthSq()<100){
          eye.add(step);
          if(focus)focus.add(step);
        }
      }
      previous.set(x,y,z);
    }
    tracking=active;
  };
}

// Aim near the two shoulders. A distant horizon target can leave the whole
// sword out of frame in a dive. Free orbit and the solo camera stay separate.
export function frameSharedSword(eye,focus,[x,y,z],yaw,pitch,speed=0,zoom=1,side=false){
  const u=Math.min(1,Math.max(0,(speed-5)/32));
  const fast=u*u*(3-2*u);
  const dx=Math.sin(yaw),dz=-Math.cos(yaw),rise=Math.sin(pitch);
  const back=(side?-2.36:(2.888+3.942*fast)*Math.cos(pitch*.664))*zoom;
  // The pilot leans left. Track from the right so the two heads don't
  // overlap, then use the unobstructed front-left angle for the portrait.
  const across=(side?2.697:-2.87-.358*fast)*zoom;
  const height=side?1.19:Math.max(.769,1.151+zoom*(.903+1.095*fast)-back*rise*.822);
  const ahead=side?.143:(.776+.888*fast)*zoom;
  eye.set(x-dx*back+dz*across,y+height,z-dz*back-dx*across);
  // Keep the tip and the pommel in shot when viewing the embrace from the side.
  focus.set(x+dx*ahead,y+(side?.914:1.034+rise*ahead*.68),z+dz*ahead);
}
