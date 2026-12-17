import * as T from 'three/webgpu';
import {loadRealSongHumanPack} from '../instanced-morph-pipeline.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {createGroundShade} from '../ground-shade.js';
import {pose,dressForDistance} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {paintedWood,solid} from '../world/river-craft.js';
import {indoorActor} from './indoor-cast.js';
import {dock} from './harbor-plan.js';
import {towBanks,warp,warpAt,rigBarge} from './tow-plan.js';
import {haulLine,stretch,capstan,towCargo} from './tow-gear.js';

const {sin,abs,hypot,min,PI}=Math;
const {rim}=dock;
const {line,rise,reach,fore,roller,scale}=warp;
const approaches=[1,-1].map(side=>({
  pole:new T.Vector3(1.41*side,-.412,-.62),
  fingers:new T.Vector3(-.611*side,-.818,0),
}));

function anchor(frame,root,wood,geometry,colliders,a){
  const y=rim+rise,x=frame.x(a,line),z=frame.z(a,line);
  const cleat=solid(root,'tow-bollard',geometry,wood);
  cleat.position.set(x,rim,z);
  cleat.rotation.y=frame.yaw;
  pushAlignedOrObbCollider(colliders,{ox:x,oz:z,yaw:frame.yaw,ly0:rim-.176,w:.663,d:.662,h:1.688,tag:'tow-sheave'});
  return new T.Vector3(x,y,z);
}

function rigTow(frame,parent,makeBoat,kit,colliders,people){
  const {wood,cap,rope,hemp,cargo}=kit;
  const root=new T.Group();
  root.name='bianliang-tow-'+frame.segment;
  parent.add(root);
  const a=anchor(frame,root,wood,cap,colliders,fore);
  const pin=anchor(frame,root,wood,cap,colliders,roller);
  const strand=solid(root,'tow-working-line',rope,hemp,false);
  const lead=solid(root,'tow-lead',rope,hemp,false);
  stretch(strand,a,pin);
  pushAlignedOrObbCollider(colliders,{ox:frame.ox,oz:frame.oz,yaw:frame.yaw,
    lx:frame.axis*(fore+roller)/2,lz:line,ly0:rim+.836,w:roller-fore,d:.083,h:.414,tag:'tow-line'});
  const boat=makeBoat({action:'row',canopy:false});
  boat.scale.setScalar(scale);
  solid(boat,'tow-hawser-eye-and-freight',cargo,wood);
  root.add(boat);
  frame.eye=new T.Vector3();
  const hands=[];
  for(let i=0;i<frame.count;i++){
    const k=people.length;
    const p={i,k,active:false,y:rim,x:0,z:0,yaw:frame.heading,
      role:i===1?'commoner':'laborer',side:frame.bank===1?1:0,
      centre:(i-(frame.count-1)*.5)*2.376,phase:(k*.391)%1};
    hands.push(p);
    people.push(p);
  }
  return {root,frame,hands,boat,pin,lead,motion:{},last:-Infinity};
}

function pace(q,t,hero,onDuty){
  const {hands,frame}=q;
  const dt=t-q.last;
  q.last=t;
  if(q.clock==null||dt<0||dt>.75&&onDuty)q.clock=t;
  const m=warpAt(q.clock,frame.id,q.motion);
  let speed=onDuty?1:0;
  if(abs(hero?.y-rim)<1.5&&abs(m.speed)>.001){
    const direction=m.speed>0?-1:1;
    for(const p of hands){
      const a=p.centre+warp.draw*.5-m.advance,v=line-reach;
      const dx=hero.x-frame.x(a,v),dz=hero.z-frame.z(a,v);
      const ahead=direction*frame.axis*(dx*frame.c-dz*frame.s);
      if(ahead>0&&ahead<1.63&&abs(frame.s*dx+frame.c*dz)<.727)
        speed=min(speed,T.MathUtils.smoothstep(hypot(dx,dz),1.033,1.591));
    }
  }
  if(dt>0&&dt<=.75)warpAt(q.clock+=dt*speed,frame.id,m);
  m.effort*=speed;
  m.walk*=speed;
  m.speed*=speed;
  for(const p of hands){
    const a=p.centre+warp.draw*.5-m.advance;
    p.x=frame.x(a,line-reach);
    p.z=frame.z(a,line-reach);
  }
}

function pull(p,m,t){
  const {rig}=p;
  const stride=m.advance/p.stride+p.phase;
  const lean=.06+.035*p.phase+(.193+.076*p.phase)*m.effort+.032*sin(t*3.07+p.i);
  const glance=.112*sin(t*.81+p.i*1.41);
  rig.actor.position.set(p.x,rim,p.z);
  rig.actor.rotation.y=p.yaw;
  pose(rig,t,m.walk,stride,lean,glance,.149-.057*m.effort,0);
  // Facing upstream puts the water on opposite sides on the two banks.
  // The free arm counter-swings. The other hand stays on the working
  // part of the line through both the haul and the controlled payout.
  const s=p.side?-1:1;
  hold(rig,p.side,s*reach,rise,.287+.018*sin(2*PI*stride),0,0,-1,null,0,0,null,approaches[p.side]);
}

export function towTeams(parent,ground,makeBoat,colliders,light,models){
  const browser=typeof document!=='undefined';
  const pack=models??{},people=[];
  const kit={rope:haulLine(),cap:capstan(),cargo:towCargo(),wood:paintedWood(light),
    hemp:new T.MeshStandardMaterial({vertexColors:true,roughness:.879})};
  const teams=towBanks(ground).map(frame=>rigTow(frame,parent,makeBoat,kit,colliders,people));
  const shade=browser?createGroundShade(parent,people.length,'tow-worker-contact'):null;
  let load=browser&&!models;
  function update(t,hour,cam,hero){
    for(const q of teams){
      const {root,frame,boat,motion,hands}=q;
      const d=cam?hypot(cam.x-frame.ox,cam.z-frame.oz,(cam.y??0)*.7):0;
      root.visible=d<317;
      // Keep a shift together while the player is standing among them.
      // At night the moored barge still heaves and the line follows the
      // mast, but nobody ashore is advancing it or operating the scull.
      if(q.onDuty==null||!cam||d>39||!q.nearby||t<q.last||t-q.last>.75)
        q.onDuty=hour>=5.192+frame.id*.34&&hour<19.81+frame.id*.471;
      q.nearby=d<=39;
      const active=d<101&&q.onDuty;
      if(root.visible){
        pace(q,t,active?hero:null,q.onDuty);
        rigBarge(frame,boat,t,motion);
        stretch(q.lead,q.pin,frame.eye);
        boat.userData.travel=motion.distance;
        boat.userData.speed=abs(motion.speed);
        const crew=boat.userData.rig;
        if(crew)crew.root.visible=q.onDuty&&d<172;
        if(q.onDuty&&d<172)boat.userData.animate?.(t,cam);
        if(active&&load){
          load=false;
          loadRealSongHumanPack({onBatch:b=>Object.assign(pack,b)});
        }
      }
      for(const p of hands){
        p.active=false;
        if(!active){
          if(p.rig)p.rig.actor.visible=false;
          continue;
        }
        if(!p.rig){
          const entry=pack['song-'+p.role];
          p.rig=indoorActor(p.k,p.role,entry,root,{name:'tow-worker',color:[2,5,3,0,4,1][(p.i+frame.id)%6],tintStrength:.81});
          if(!p.rig)continue;
          p.stride=entry.strideMeters||1.31;
        }
        p.rig.actor.visible=p.active=true;
        if(p.rig.skin)p.rig.skin.castShadow=d<28;
        dressForDistance(p.rig,d*d);
        pull(p,motion,t);
        shade?.person(p.x,rim,p.z,.961);
      }
    }
    shade?.commit();
  }
  // Set transforms before bounds are computed, without streaming the
  // entire human pack on scene construction.
  for(const q of teams){
    pace(q,0,null,true);
    rigBarge(q.frame,q.boat,0,q.motion);
    stretch(q.lead,q.pin,q.frame.eye);
  }
  return {update,teams,people,boats:teams.map(q=>({group:q.boat,kind:'warp'}))};
}
