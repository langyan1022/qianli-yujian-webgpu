import * as T from 'three/webgpu';
import {sampleArcPolyline} from '../bianliang-traffic-graph.js';
import {joinery,cedar,LIGHT} from '../world/landmark-joinery.js';
import {dressForDistance,pose} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {roundCircuit} from './court-procession.js';
import {indoorActor} from './indoor-cast.js';
import {lantern} from './portal-light.js';
import {station,watchHeight} from './fire-watch-plan.js';
import {ledger} from './patrol-store.js';
import {deskOffset} from './manuscript.js';

const {sin,cos,PI,atan2,hypot,floor,min,abs}=Math;
const {smoothstep}=T.MathUtils;
const top=station.floor+watchHeight;
const gallery=roundCircuit([[-3.187,4.827],[3.187,4.827],[3.187,-4.827],[-3.187,-4.827]],1.283);
const side=gallery.totalLen/4,origin=gallery.cumDist[10]+1.904;
const move=6.856,ramp=.57,period=move+4.187;
const speed=side/(move-ramp);

// Each run starts and ends at the middle of a parapet. Integrate the
// speed through both ramps so a halt doesn't slide the watchman's feet.
export function patrolAt(t,out={},stride=1.37){
  const leg=floor(t/period),u=t-period*leg;
  const v=min(u,move-u);
  const start=v<0?0:v<ramp?v*v/(2*ramp):v-ramp*.5;
  const d=leg*side+(u<move*.5?start*speed:side-start*speed);
  const distance=(origin+d)%gallery.totalLen;
  sampleArcPolyline(gallery,distance,out);
  const a=sampleArcPolyline(gallery,(distance+.223)%gallery.totalLen,out.a??={});
  const b=sampleArcPolyline(gallery,(distance-.223+gallery.totalLen)%gallery.totalLen,out.b??={});
  const scan=smoothstep(u,move-.183,move+.852)-smoothstep(u,period-1.027,period);
  out.yaw=atan2(a.x-b.x,a.z-b.z)-scan*PI/2;
  out.scan=scan;
  out.walk=T.MathUtils.clamp(v/ramp,0,1);
  out.stride=d/stride%1;
  return out;
}

function handLight(material){
  const m=joinery(true);
  m.box(cedar,0,0,0,.223,.029,.027);
  lantern(m,0,-.311,0,.127);
  const geo=m.finish(),kind=geo.getAttribute('finishId'),index=geo.index;
  // Only the paper transmits light. Keep the lacquered ribs, hood,
  // tassels and handle dark against it at night.
  let first=0,old=0;
  for(let i=0;i<index.count;i+=3){
    const k=+(kind.getX(index.getX(i))===LIGHT);
    if(k===old)continue;
    geo.addGroup(first,i-first,old);
    first=i;
    old=k;
  }
  geo.addGroup(first,index.count-first,old);
  const paper=new T.MeshBasicMaterial({color:new T.Color(2.97,1.42,.37)});
  return {geo,material:[material,paper]};
}

function advance(p,t,hero,stride){
  const {post,path}=p,dt=t-p.last;
  const shift=t+p.i*8.337;
  if(dt<0||dt>1)p.elapsed=shift;
  patrolAt(p.elapsed,path,stride);
  const x=post.x+path.x,z=post.z+path.z;
  const dx=hero?.x-x,dz=hero?.z-z;
  const ahead=dx*path.ux+dz*path.uz;
  const wait=abs(hero?.y-top)<1.478&&ahead>0&&ahead<1.674&&abs(dx*path.uz-dz*path.ux)<.872;
  const next=wait?smoothstep(hypot(dx,dz),1.045,1.673):1;
  const pace=p.reply?0:next;
  if(dt>=0&&dt<=1)patrolAt(p.elapsed+=dt*pace,path,stride);
  path.walk*=pace;
  return path;
}

const shadeEyes={fingers:new T.Vector3(-1,.052,.148),pole:new T.Vector3(1,-.937,.46)};
const rest=[new T.Quaternion(),new T.Quaternion(),new T.Quaternion()];
function signal(p,t,night){
  const {walk,stride,scan}=p.path;
  const lift=night?0:scan*(1-(p.reply?.focus??0));
  const sway=sin(stride*PI*2)*walk;
  pose(p,t,walk,stride,.049,.221*sin(t*1.547)-.091,.096+scan*.041,0);
  p.prop.visible=night;
  if(night){
    const x=.401+.023*sway,y=1.195+.028*sin(4*PI*stride)*walk,z=.372+.057*sway;
    hold(p,0,x,y,z,-1,0,0,null,-.183);
    p.prop.position.set(x,y,z);
    p.prop.rotation.x=-.084*sway;
  }else if(lift>0){
    const {arm,elbow,wrist}=p.rig.arms[0];
    rest[0].copy(arm.quaternion);
    rest[1].copy(elbow.quaternion);
    rest[2].copy(wrist.quaternion);
    // The fingers cross the brow, palm down. Swing out in front of the
    // nose while lifting, then bring the hand back to the cap.
    const arc=sin(PI*lift);
    hold(p,0,.283-.246*lift,1.194+.463*lift,.266+.113*arc,
      -.089,0,-1,null,0,0,null,shadeEyes);
    const blend=1-smoothstep(lift,0,.64);
    arm.quaternion.slerp(rest[0],blend);
    elbow.quaternion.slerp(rest[1],blend);
    wrist.quaternion.slerp(rest[2],blend);
  }
}

export function patrolLife(root,sites,greeting,material,brush,transcribe){
  const light=handLight(material),cast=[];
  const near=cam=>sites.some(s=>abs(cam.x-s.x)<69&&abs(cam.z-s.z)<69);
  function clear(){for(const p of cast)if(p)p.actor.visible=false;}
  function update(t,hour,cam,pack,actors,shade,hero){
    const night=hour>=18.715||hour<5.637;
    for(let i=0;i<sites.length*2;i++){
      const post=sites[i>>1],watch=i%2;
      const d=(cam.x-post.x)**2+(cam.z-post.z)**2+((cam.y??5)-(watch?top:station.floor))**2;
      let p=cast[i];
      if(d>(watch?62:35)**2){
        if(p)p.actor.visible=false;
        continue;
      }
      const role=watch?'laborer':i%4?'registrar':'copyist',entry=pack['song-'+role];
      if(!p){
        p=cast[i]=indoorActor(i,role,entry,root,watch?
          {...light,name:'fire-lookout',prop:'watch-lamp',color:4}:
          {material,geo:brush,height:.525,name:'fire-clerk',prop:'writing-brush'});
        if(!p)continue;
        p.post=post;
        p.path={};
        if(watch)p.offer=()=>post.view;
        greeting.introduce(p,watch?'lookout':'register',post.label);
      }
      const {actor}=p;
      if(!actor.visible)p.last=-Infinity;
      actor.visible=true;
      if(watch){
        const q=advance(p,t,hero,entry?.strideMeters);
        actor.position.set(post.x+q.x,top,post.z+q.z);
        actor.rotation.y=q.yaw;
        actor.userData.clearance=night?lampRadius:null;
        signal(p,t,night);
      }else{
        actor.position.set(post.x+ledger.side-ledger.z+deskOffset,station.floor,post.z+ledger.x);
        actor.rotation.y=-PI/2;
        transcribe(p,t);
      }
      p.last=t;
      dressForDistance(p,d);
      if(p.skin)p.skin.castShadow=d<27**2;
      p.prop.castShadow=d<17**2;
      actors.push(actor);
      shade?.person(actor.position.x,actor.position.y,actor.position.z,1.022);
    }
  }
  return {cast,near,clear,update};
}
const lampRadius=[[.4,.377,.168]];
