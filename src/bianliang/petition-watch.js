import {MathUtils} from 'three/webgpu';
import {pose,dressForDistance} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {indoorActor} from './indoor-cast.js';
import {mallet} from './court-bells.js';
import {SHAFT,HEAD} from './ritual-score.js';
import {hearing,notice} from './prefecture-plan.js';
import {proclamations} from './prefecture-notice.js';

const {abs,sin,cos,sqrt,PI,hypot}=Math;
const {smoothstep,clamp}=MathUtils;
const tones=[.784,1.464,2.357];
const forces=[.896,.726,1.07];
const depth=.871;
const side=.347;

export function beatAt(time,t,out={}){
  let dt=Infinity;
  for(const at of tones)if(abs(t-at)<abs(dt))dt=t-at;
  const lift=1-smoothstep(abs(dt+.196),0,.19);
  const tap=1-smoothstep(abs(dt),0,dt<0?.188:.319);
  const twist=1-smoothstep(abs(dt),0,.361);
  const breath=sin(1.883*time)*.017;
  const dx=.115*lift+.046*twist;
  const dy=.553+lift*.312-tap*.426;
  const dz=sqrt(1-dx*dx-dy*dy);
  const tx=.288+twist*(side-.288);
  const ty=hearing.centre+(.071+breath)*(1-tap)+.27*lift;
  const tz=depth-HEAD-(.197+breath)*(1-tap)-.089*lift;
  Object.assign(out,{x:tx-SHAFT*dx,y:ty-SHAFT*dy,z:tz-SHAFT*dz,dx,dy,dz,tap,lift,twist});
  return out;
}

function inFront(player,b,reach,limit){
  if(!player?.position||player.isJumping)return false;
  const [x,y,z]=player.position;
  const dx=b.x-x,dz=b.z-z,d=hypot(dx,dz);
  return abs(y-b.y)<.347&&dz<-.325&&d<reach&&dx*sin(player.yaw)-dz*cos(player.yaw)>d*limit;
}

export function petitionWatch(root,material){
  const implement=mallet();
  const cast={keeper:null},motion={};
  let t=0,started=-Infinity,active=false,sound;
  const drum={kind:'court-drum',label:'请吏击鼓',respond(say){
    if(!active||t-started<3.72)return false;
    started=t;
    say('守鼓人　「待我通报。过了仪门，沿正中石阶上堂。」',3.81);
    return true;
  }};
  const posts=proclamations.map(s=>({kind:'court-notice',label:'读榜 · '+s.title,shoulder:s.x>.5?-1:1,
    respond(say){say(s.text,4.731);return true;}}));
  function nearby(player){
    if(!root.visible)return;
    if(active&&inFront(player,hearing,4.069,.486))return drum;
    if(!inFront(player,notice,3.776,.364))return;
    const [x,,z]=player.position;
    const aim=x-notice.x+sin(player.yaw)*(z-notice.z)/Math.max(.36,cos(player.yaw));
    return posts[1-clamp(Math.round(aim),-1,1)];
  }
  function update(time,hour,cam,pack,actors,shade){
    const d2=(cam.x-hearing.x)**2+(cam.z-hearing.z)**2+((cam.y??4)-hearing.y)**2;
    const open=hour>=6.33&&hour<19.64;
    const close=d2<21**2;
    if(time<t)started=-Infinity;
    t=time;
    let p=cast.keeper;
    if(d2>57**2||!open&&!(close&&active)){
      if(p)p.actor.visible=false;
      active=false;started=-Infinity;
      return;
    }
    if(!p){
      p=indoorActor(7,'laborer',pack['song-laborer'],root,{name:'prefecture-drum-keeper',
        prop:'prefecture-drum-mallet',geo:implement,material,color:2});
      if(!p)return;
      p.actor.position.set(hearing.x+side,hearing.y,hearing.z+hearing.face+depth);
      p.actor.rotation.y=PI;
      cast.keeper=p;
    }
    const {actor,prop,skin}=p;
    active=actor.visible=true;
    actors.push(actor);
    shade?.person(actor.position.x,actor.position.y,actor.position.z,1);
    if(!close&&t>p.last&&t-p.last<.124)return;
    dressForDistance(p,d2);
    skin.castShadow=prop.castShadow=close;
    const elapsed=time-started;
    const {x,y,z,dx,dy,dz,tap,lift,twist}=beatAt(time,elapsed,motion);
    const wait=1-smoothstep(elapsed,2.57,3.288);
    pose(p,time,0,0,.069+.111*twist-.03*lift,.391*(1-wait)*sin(time*.623),
      .127-.063*lift+.132*tap,0);
    hold(p,0,x,y,z,dx,dy,dz,prop,-.317);
    if(sound&&close&&t>p.last&&t-p.last<.34){
      for(const [i,at] of tones.entries())if(t>=started+at&&p.last<started+at){
        sound(hearing.x,hearing.y+hearing.centre,hearing.z+hearing.face,0,forces[i]);
      }
    }
    p.last=time;
  }
  return {nearby,cast,update,setSound:fn=>{sound=fn;}};
}
