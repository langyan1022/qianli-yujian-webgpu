import * as T from 'three/webgpu';
import {upgrade,pose,dressForDistance} from './citizen-pose.js';
import {sitOnBench} from './bench-pose.js';
import {captureClipPose} from './clip-pose.js';
import {liftCup} from './travel-tea.js';
import {hold} from './hand-prop.js';
import {joinery,ink,brass,METAL} from './landmark-joinery.js';
import {paddockHorses} from './stable-herd.js';
import {createGroundShade} from '../ground-shade.js';
import {stop,remount} from './relay-plan.js';
import {quayPoint,onWharf} from './fishing-plan.js';

const {sin,cos,PI,atan2}=Math;
const {clamp,smoothstep}=T.MathUtils;
const lineOfSight=new T.Vector3();
const penX=.253,penZ=.697;
let brush;
function makeBrush(){
  if(!brush){
    const m=joinery(true);
    const shaft=new T.CylinderGeometry(.008,.009,1,9);
    const nib=new T.ConeGeometry(.011,.047,9);
    m.part(shaft,0xab7137,0,0,.043,1,.257,1,PI/2);
    m.part(shaft,brass,0,0,-.076,1.243,.022,1.243,PI/2,0,0,METAL);
    m.part(nib,ink,0,0,-.1085,1,1,1,-PI/2);
    brush={geometry:m.finish(),material:new T.MeshStandardMaterial({vertexColors:true,roughness:.71})};
  }
  const obj=new T.Mesh(brush.geometry,brush.material);
  obj.name='relay-ink-brush';
  return obj;
}

function hire(parent,job,entry){
  const actor=new T.Group();
  const {key,color,x,z,p,guest}=job;
  const q={actor,key,color,since:-Infinity,next:-Infinity,tintStrength:.685};
  upgrade(q,entry);
  if(!q.rig)return;
  q.bones=q.rig.nodes;
  q.advance=captureClipPose(Object.values(q.bones).filter(o=>o.isBone));
  actor.position.set(x,p.y,z);
  actor.rotation.y=p.yaw+(guest>0?PI:0);
  actor.name=guest?'relay-wayfarer':'relay-bookkeeper';
  if(guest)q.seatPose=()=>{
    q.model.updateWorldMatrix(true,true);
    sitOnBench(q.model,q.bones,.368);
  };
  else actor.add(q.brush=makeBrush());
  parent.add(actor);
  return q;
}

const men=['song-commoner','song-laborer','song-commoner'];
const guests=['song-woman-tan','song-peasant-woman','song-elder-woman','song-laborer'];
export function relayRoster(p,i){
  const {counter,service,seat,table,top}=stop;
  function duty(u,v,key,guest,opens,closes){
    return {...quayPoint(p,u,v),p,key,opens,closes,guest,table:top,visits:0,
      offset:61*((.33713*(i+1)+.4641*(guest+2)+.1864*p.seed)%1),
      color:(2*i+guest+1+p.seed)%6};
  }
  return [
    duty(counter-penX,service-penZ,men[i%3],0,4.84+i*.087,22.1-i*.093),
    duty(seat,table-1.008,guests[i%4],-1,6.37+i*.383,19.47+i*.149),
    duty(seat,table+1.008,i%2?'song-laborer':'song-commoner',1,8.33+i*.44,16.67+i*.287),
  ];
}

// Constrain the brush from its nib. It traces one column at a time
// right to left and lifts before the wrist returns to the top.
function ledger(q,t,attention){
  const beat=(t*.436)%3,stroke=beat%1;
  const lift=Math.max(attention,smoothstep(stroke,.728,.848)*(1-smoothstep(stroke,.86,1)));
  const x=penX-.551+.054*(1-Math.floor(beat))+.013*sin(stroke*61);
  const z=penZ-.25+.142*smoothstep(stroke,.05,.732)*(1-smoothstep(stroke,.848,.977));
  const rx=-.284+.076*sin(t*1.54),rz=-.529+.046*cos(t*1.774);
  const k=.132/Math.hypot(rx,1,rz);
  hold(q,1,x+rx*k,.97+lift*.083+k,z+rz*k,rx,1,rz,q.brush,.193,-.632);
  hold(q,0,.106,.96,.486,-1,0,0,null,-.176,-.589);
}

export function attend(q,job,time,viewer){
  const {guest}=job;
  const age=time-q.since;
  const t=time+job.offset;
  q.reply=null;
  if(age>=0&&age<job.duration&&viewer){
    lineOfSight.set(viewer.x,job.p.y,viewer.z);
    q.actor.worldToLocal(lineOfSight);
    q.reply={
      focus:smoothstep(age,0,.28)*(1-smoothstep(age,job.duration-.55,job.duration)),
      turn:clamp(atan2(lineOfSight.x,lineOfSight.z),-1.023,1.023),
      nod:(guest?-.148:.028)+.164*sin(6.12*age)*Math.exp(-.759*age),
    };
  }
  const look=.077*sin(t*1.173);
  const attention=q.reply?.focus??0;
  if(!guest){
    pose(q,t,0,0,.173-attention*.078,look-.134,.369,0,0,0,0);
    ledger(q,t,attention);
    return;
  }
  const cycle=t%(guest<0?10.61:8.43);
  const sip=smoothstep(cycle,1.32,2.496)*(1-smoothstep(cycle,3.819,4.903));
  const tilt=smoothstep(cycle,2.496,3.116)*(1-smoothstep(cycle,3.359,3.871));
  pose(q,t,0,0,.133+.039*sip,look,.148-.24*tilt,0,0,0,0,0,0,sip);
  // The right hand rests just inside the table's edge. The left wrist
  // follows the rim up to the mouth even when the diner looks around.
  hold(q,1,-.232,stop.top+.059,.507,1,0,0,null,-.101,-.48);
  liftCup(q.actor,q,job,sip,tilt,t);
}

const voices=[
  ['茶客','出门时江上还笼着雾，到这儿才见日头。','掌柜说，山道过了雨，得慢一点走。'],
  ['驿吏','茶水刚煮开，先坐下暖暖手吧。','早班的马才换下来，正吃着草呢。'],
  ['行商','这一碗茶下去，比刚才有精神多了。','趁天色还早，我再往前赶一程。'],
];

export function relayLife(parent,sites,pack){
  const root=new T.Group();
  root.name='postal-relays';
  parent.add(root);
  const stable=paddockHorses(root,sites.map(remount));
  const shadows=typeof document!=='undefined'?createGroundShade(root,sites.length*3,'relay-contacts'):null;
  const jobs=sites.flatMap(relayRoster),active=new Map();
  let now=0;
  function update(dt,hour,viewer,walker){
    now+=dt;
    stable.update(viewer,now);
    for(const job of jobs){
      const {x,z,p,opens,closes,key}=job;
      const d2=viewer?(viewer.x-x)**2+(viewer.z-z)**2+((viewer.y??p.y)-p.y)**2:Infinity;
      if(d2>98**2||hour<opens||hour>=closes){
        if(active.delete(job))job.q.actor.visible=false;
        continue;
      }
      const entry=pack[key];
      if(!entry?.sourceScene||!entry.idleClip||!entry.walkClip)continue;
      const q=job.q??=hire(root,job,entry);
      if(!q)continue;
      if(!q.actor.visible)q.next=-Infinity;
      q.actor.visible=true;
      active.set(job,q);
      if(d2<28**2||now>=q.next){
        q.next=now+(d2<55**2?.065:.15);
        dressForDistance(q,d2);
        if(q.costume)q.costume.mesh.castShadow=d2<44**2;
        attend(q,job,now,walker);
      }
      shadows?.add(x,p.y,z,.95,.68);
    }
    shadows?.commit();
  }

  function greet(player,wave=false,preview=false){
    if(!player||player.isJumping)return;
    const {position:[x,y,z],yaw}=player;
    let nearest,range=wave?5.293:3.761;
    for(const [job,q] of active){
      const {u,v}=onWharf(job.p,x,z);
      if(u<stop.side||u>5||v< -2.786||Math.abs(y-job.p.y)>1.018)continue;
      const dx=job.x-x,dz=job.z-z,d=Math.hypot(dx,dz);
      if(d>range||dx*sin(yaw)-dz*cos(yaw)<.536*d)continue;
      if(wave&&now-q.since<job.duration)continue;
      nearest=job;
      range=d;
    }
    if(!nearest)return;
    if(preview)return true;
    const [name,a,b]=voices[nearest.guest+1];
    nearest.duration=wave?2.27:4.293;
    nearest.q.since=now;
    return wave?name+'朝你点了点头。':name+'　「'+(nearest.visits++%2?b:a)+'」';
  }

  function collectActors(query){
    stable.collectActors(query);
    for(const {x,p,z,guest} of active.keys())query.add(x,p.y,z,guest?.314:.341,guest?1.306:1.741);
  }
  return {root,jobs,active,stable,update,greet,collectActors};
}
