import {MathUtils,Vector3} from 'three/webgpu';
import {clipBoom} from './world/hero-clearance.js';
import {bed} from './world/retreat-plan.js';
import {clockLabel} from './world-time.js';

const {lerp,smoothstep,clamp}=MathUtils;
const {sin,cos,atan2,PI}=Math;
export const reposeSeconds=2.63;
const end=reposeSeconds,morning=6.5;
const eye=new Vector3(),focus=new Vector3();
const overnight=hour=>hour>=18||hour<morning;

export function bedPrompt(s,hour){
  if(s.rising||s.dream)return null;
  if(s.waiting)return {action:'先睡下',second:'起身',hint:'妙依正在过来，等她躺好便一同歇息。'};
  const pair=s.shared&&s.company?.ready;
  const action=(pair?'一同':'')+(overnight(hour)?'睡到清晨':'小憩一个时辰');
  return {action:s.progress>=end?action:null,second:'起身'};
}

export function restAction(s,second,stamp){
  if(second){
    s.rising=true;
    s.waiting=false;
    s.dream=null;
  }else if(s.progress>=end&&!s.rising&&!s.dream){
    if(s.shared&&!s.company?.ready&&!s.waiting){
      s.waiting=true;s.waitTime=0;
      return;
    }
    s.waiting=false;
    const dawn=overnight(stamp.hour);
    s.dream={dawn,wakeDay:stamp.day+Number(stamp.hour>=18),time:0,advanced:false};
  }
}

// Sit at the front edge with both feet down. Turn the pelvis, lift the
// heels, settle on the outside pillow, then pull up the cover. Reversing
// the same curve lets the player get up even during the first movement.
export function restStep(s,p,dt,timeline,shade,notify){
  if(s.waiting){
    s.waitTime+=dt;
    // A missing wardrobe or a visitor far down the pier must never
    // strand the player. A second press can also end the wait early.
    if(!s.shared||s.company?.ready||s.waitTime>34)restAction(s,false,timeline.sample());
  }
  const {spot,origin,yaw,dream}=s;
  if(dream){
    const t=dream.time+=dt;
    shade(smoothstep(t,0,.653)*(1-smoothstep(t,1.12,1.999)));
    if(!dream.advanced&&t>=.786){
      // Dawn may arrive during the fade. Never skip another night.
      const now=timeline.sample();
      const untilDawn=(dream.wakeDay-now.day)*24+morning-now.hour;
      const time=timeline.advance(dream.dawn?Math.max(0,untilDawn):2);
      dream.advanced=true;
      dream.message=(dream.dawn?'一觉天明':'一枕清梦')+' · '+clockLabel(time);
    }
    if(t>=2){
      s.dream=null;
      notify(dream.message,2.5);
      s.rising=true;
    }
  }
  const t=s.progress=clamp((s.progress??0)+dt*(s.rising?-1.69:1),0,end);
  const approach=smoothstep(t,0,.491),sit=smoothstep(t,.223,.836);
  const pivot=smoothstep(t,.85,1.704);
  s.weight=sit;
  s.legs=smoothstep(t,.73,1.488);
  s.recline=smoothstep(t,.993,2.115);
  s.cover=smoothstep(t,1.857,end);
  s.lids=smoothstep(t,1.676,2.12);
  p.yaw=lerp(atan2(sin(yaw),cos(yaw)),0,approach)+spot.yaw*pivot;
  const mattress=spot.couch??bed;
  const edge=spot.z-mattress.side-mattress.width/2;
  p.position[0]=lerp(origin[0],spot.x-.078*(1-pivot),approach);
  p.position[1]=lerp(origin[1],spot.y,approach);
  p.position[2]=lerp(origin[2],lerp(edge-.269+.418*sit,spot.z,pivot),approach);
  return !s.rising||t>0;
}

// Stay on the open side of the bed. A full orbit through the headboard
// or the back of the curtains would show the camera inside the cloth.
export function bedsideView(s,cam,mode,p,dt,settled,sim){
  const first=mode==='first',f=first?1:settled||s.elapsed<.052?1:1-Math.exp(-dt*9.65);
  const {recline:r,spot}=s;
  if(first){
    eye.fromArray(p.position);
    eye.x-=.736*r;
    eye.y+=lerp(1.627,1.019,r);
    const a=p.yaw+s.turn,tilt=clamp(s.look+1.088*r,-1.042,1.467);
    focus.set(sin(a)*cos(tilt),sin(tilt),-cos(a)*cos(tilt)).add(eye);
  }else{
    const pair=s.shared?smoothstep(s.company?.progress??0,0,1.59):0;
    const a=clamp(s.turn+(mode==='side'?-.292:.27),-.715,.885);
    const tilt=clamp(s.look+(mode==='aerial'?.588:.354+.149*pair),.049,.693);
    focus.set(spot.x-.047,spot.y+lerp(1.201,.874,r),spot.z-.186*(1-r)-bed.side*pair);
    const reach=2.813+.155*r+.266*pair;
    eye.set(sin(a)*cos(tilt),sin(tilt),-cos(a)*cos(tilt)).multiplyScalar(reach).add(focus);
    clipBoom(sim,focus.x,focus.y,focus.z,eye,.096);
  }
  cam.position.lerp(eye,f);
  if(!first)clipBoom(sim,focus.x,focus.y,focus.z,cam.position,.085);
  cam.up.set(0,1,0);cam.lookAt(focus);
  cam.fov=lerp(cam.fov,first?68:48,f);cam.updateProjectionMatrix();
  return true;
}
