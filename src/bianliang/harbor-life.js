import * as THREE from 'three/webgpu';
import { harborGreetings } from './harbor-greetings.js';
import { loadRealSongHumanPack } from '../instanced-morph-pipeline.js';
import { reachGrip } from '../world/household-grip.js';
import { pose, upgrade, dressForDistance } from '../world/citizen-pose.js';
import { packageBox } from './freight.js';
import { createGroundShade } from '../ground-shade.js';
import { cargoTableCollider, cargoRoute, dock } from './harbor-plan.js';
import { carve, cedar, bark, dark, solid, brass } from '../world/river-craft.js';

const {smoothstep,lerp}=THREE.MathUtils;
const pi=Math.PI,half=pi/2;
const {left,right,aisle,reach,shelf}=cargoRoute;
const halfTrip=11.6;
const gTool={axis:new THREE.Vector3(),tip:new THREE.Vector3()};
const rotation=new THREE.Quaternion();

// The porter brings a chest to be counted, waits with hands off, then picks
// up the checked consignment. Its transform stays continuous at both handoffs.
export function tallyTrip(t){
  const T=2*halfTrip;
  const at=(t%T+T)%T;
  const f=at<halfTrip?1:-1;
  const tick=at%halfTrip;
  const lift=smoothstep(tick,1.133,1.861)-smoothstep(tick,9.875,10.553);
  const hold=smoothstep(tick,.532,1.12)-smoothstep(tick,10.582,11.123);
  const turn=smoothstep(tick,1.951,3.122);
  const yaw=f*pi*(turn-.5);
  // 6.5 m of travel. Symmetric speed ramps avoid feet snapping at rest,
  // and clip phase comes from metres walked, not wall-clock time.
  const duration=6.481,acc=.38;
  const u=THREE.MathUtils.clamp(tick-3.21,0,duration);
  const distance=u<acc?.5*u*u/acc:u>duration-acc?duration-acc-.5*(duration-u)**2/acc:u-.5*acc;
  const progress=distance/(duration-acc);
  const x=lerp(left,right,f>0?progress:1-progress);
  const walk=Math.min(u/acc,1,(duration-u)/acc);
  const y=lerp(shelf+.178,1.139,lift)+.018*walk*Math.cos(10*pi*progress);
  const carryZ=reach-lift*.051;
  const bend=.076+.287*(hold-lift)+.056*walk;
  const count=1-smoothstep(tick,.036,.61)+smoothstep(tick,11.128,11.593);
  return {x,y,yaw,hold,walk,lean:bend,progress,carryZ,checking:count,
    near:f<0?tick<2:tick>10,remote:f>0?tick<2:tick>10};
}

function carry(worker,chest,t){
  const {actor,rig}=worker;
  const trip=tallyTrip(t);
  actor.position.set(trip.x,dock.deck,aisle);
  actor.rotation.y=trip.yaw;
  const stride=trip.progress*(right-left)/(worker.stride||1.30794);
  pose(worker,t,trip.walk,stride,trip.lean,.12*Math.sin(.822*t),.106-.035*trip.walk,0,0,0,0);
  chest.position.set(trip.x+Math.sin(trip.yaw)*trip.carryZ,dock.deck+trip.y,
    aisle+Math.cos(trip.yaw)*trip.carryZ);
  chest.rotation.y=trip.yaw;
  if(trip.hold>0){
    chest.getWorldQuaternion(rotation);
    gTool.axis.set(0,1,0).applyQuaternion(rotation);
    for(const [i,arm] of rig.arms.entries()){
      const s=i?-1:1;
      const {arm:upper,elbow,wrist}=arm;
      const rest=worker.relax[i];
      if(trip.hold<1){
        rest[0].copy(upper.quaternion);
        rest[1].copy(elbow.quaternion);
        rest[2].copy(wrist.quaternion);
      }
      chest.localToWorld(gTool.tip.set(.301*s,.006,0));
      reachGrip(actor,upper,elbow,wrist,gTool,0,s);
      if(trip.hold<1){
        upper.quaternion.slerp(rest[0],1-trip.hold);
        elbow.quaternion.slerp(rest[1],1-trip.hold);
        wrist.quaternion.slerp(rest[2],1-trip.hold);
      }
    }
  }
  return trip;
}

function stockTable(){
  return carve(({box,block})=>{
    for(const x of [-.252,.252])for(const z of [-.291,.291]){
      block(.068,shelf-.047,.073,bark,x,shelf*.5-.018,z,.008);
      box(.077,.038,.082,dark,x,.083,z);
    }
    for(const s of [-1,1]){
      box(.071,.068,.626,bark,.252*s,.23,0);
      box(.571,.068,.071,bark,0,.23,.291*s);
      box(.077,.128,.647,cedar,.252*s,shelf-.116,0);
      box(.573,.127,.072,cedar,0,shelf-.116,.291*s);
    }
    for(let i=0;i<4;i++)block(.658,.071,.188,cedar,0,shelf-.0355,(i-1.5)*.191,.009);
  });
}

function noticeRoll(){
  return carve(({box,span})=>{
    box(.389,.021,.242,0xf5dfb3,0,0,0);
    for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++)
      box(.012,.023,.019,0x433329,i*.038,0,j*.028);
    for(const s of [-1,1]){
      span([s*.175,0,-.156],[s*.175,0,.156],.014,.014,brass,7);
      span([s*.175,0,-.121],[s*.175,0,.121],.024,.024,0xd8bf8c,9);
    }
  });
}

function tally(actor,trip,time,carrier){
  const wave=.5+.5*Math.sin(time*9.64);
  const busy=(trip.near||!carrier)?trip.checking:0;
  const glance=Math.atan2(trip.x-(right+reach),.639);
  const lean=busy*.186+.12;
  pose(actor,time,0,0,lean,glance*.51,.055+busy*.164,.95,
    .136+busy*.052,1.056+busy*(.192+.056*wave),.338+.114*busy,.052-.062*wave);
}

function watch(person,t,lookAt,night){
  const {actor}=person;
  const cycle=t%18.97;
  const tie=smoothstep(cycle,.946,2.436)-smoothstep(cycle,9.29,11.208);
  const beat=.5+.5*Math.sin(5.399*t);
  const turn=smoothstep(cycle,10.902,13.133)-smoothstep(cycle,16.618,18.691);
  actor.position.set(6.291,.013,-.711);
  actor.rotation.y=1.992+turn*1.409;
  pose(person,t,0,0,.075+.52*tie,.316*Math.cos(t*.799)+turn*lookAt,
    .166*tie-.071*turn,.977*tie,.116,.854+.046*beat,.425+.038*beat,.079*beat,1-tie,night);
}

function passenger(person,t,look){
  const {actor,stride=1.24}=person;
  const d=5.511;
  const cycle=(t*.81)%20,rev=cycle>10;
  const u=cycle%10;
  const walk=smoothstep(u,.47,1.013)-smoothstep(u,6.874,7.439);
  const turn=smoothstep(u,.04,.83)-smoothstep(u,7.813,8.785);
  const time=Math.min(Math.max(u-.756,0),6.39);
  const pct=rev?1-time/6.39:time/6.39;
  actor.position.set(-7.137+d*pct,dock.deck,3.97);
  actor.rotation.y=(rev?-1:1)*half*turn;
  pose(person,t,walk,time*d/(6.39*stride),.042,look*(1-walk)+.11*Math.sin(t*.61),.052,
    .39*(1-walk),.106,.989,.245,0,1-walk);
}

function checkTickets(person,t,roll,look){
  const a=.5+.5*Math.sin(1.03*t);
  const lift=.984+.138*a;
  pose(person,t,0,0,.183-.107*a,.621*look,.263*(1-a),1,.202,lift,.304);
  roll.position.set(0,lift,.341);
  roll.rotation.x=.186+.339*a;
}

function schedule(person,t,hero,night,work){
  const from=person.actor;
  const x=hero?.x??hero?.[0],z=hero?.z??hero?.[2];
  let eye=0;
  if(Number.isFinite(x)&&Number.isFinite(z)){
    from.getWorldPosition(person.here);
    const dx=x-person.here.x,dz=z-person.here.z;
    if(dx*dx+dz*dz<59){
      from.getWorldQuaternion(rotation);
      const dir=person.dir.set(dx,0,dz).applyQuaternion(rotation.invert());
      eye=THREE.MathUtils.clamp(Math.atan2(dir.x,dir.z),-.734,.734);
    }
  }
  switch(person.job){
  case 'boatman':watch(person,t,eye,night);break;
  case 'clerk':tally(person,work.trip,t,work.chest);break;
  case 'traveller':passenger(person,t,eye);break;
  case 'bookkeeper':checkTickets(person,t,work.roll,eye);break;
  case 'merchant':{
    const bow=.5+.5*Math.cos(t*1.817);
    pose(person,t,0,0,.119+.172*bow,eye-.113,.195*bow,.863,.177,
      1.114-.018*bow,.33+.092*bow,.057*Math.sin(5.753*t),1);
    break;
  }
  }
}

export function employCrew(site,wood,models,colliders){
  const staff=[];
  const make=(job,key,dye,x,y,z,yaw,parent=site.stage)=>{
    const actor=new THREE.Group();
    actor.name='wharf-'+job;
    actor.position.set(x,y,z);
    actor.rotation.y=yaw;
    actor.visible=false;
    parent.add(actor);
    const p={actor,key:'song-'+key,color:dye%6,job,here:new THREE.Vector3(),dir:new THREE.Vector3()};
    staff.push(p);
    return p;
  };
  const work={staff};
  const k=site.id;
  if(site.kind==='freight'){
    work.porter=make('porter','laborer',k+3,0,dock.deck,aisle,0);
    work.porter.relax=[0,1].map(()=>[0,1,2].map(()=>new THREE.Quaternion()));
    work.chest=solid(site.stage,'wharf-tea-chest',models.box,wood);
    work.chest.position.set(left-reach,dock.deck+shelf+.178,aisle);
    for(const u of [left-reach,right+reach]){
      const table=solid(site.stage,'wharf-tally-table',models.table,wood);
      table.position.set(u,dock.deck,aisle);
      cargoTableCollider(site,colliders,u);
    }
    make('clerk',k===2?'woman-tan':'commoner',k+5,right+reach,dock.deck,aisle-.497,.021);
    make('merchant',k%2?'peasant-woman':'woman',k+1,-2.946,dock.deck,2.114,Math.PI);
  }else{
    const clerk=make('bookkeeper',k%2?'woman-tan':'elder-matron',k+1,-2.432,dock.deck,2.113,.217);
    work.roll=solid(clerk.actor,'wharf-fare-scroll',models.roll,wood);
    make('traveller',k%2?'commoner':'peasant-woman',k+2,-5.278,dock.deck,4.03,.574);
  }
  make('boatman',k%3?'laborer':'commoner',k,6.291,0,-.711,1.922,site.boat);
  return work;
}

export function harborLife(root,sites,wood,colliders,humanPack){
  const models={box:packageBox(),table:stockTable(),roll:noticeRoll()};
  const pack=humanPack??{};
  if(!humanPack&&typeof document!=='undefined'){
    loadRealSongHumanPack({onBatch:data=>Object.assign(pack,data)});
  }
  const shadows=typeof document!=='undefined'?createGroundShade(root,80,'wharf-grounding'):null;
  const actors=[],stats={staff:0,active:0,serving:0};
  const foot=new THREE.Vector3();
  for(const site of sites){
    const work=site.crew=employCrew(site,wood,models,colliders);
    stats.staff+=work.staff.length;
  }
  const greet=harborGreetings(root,sites,stats);
  function update(t,hour,cam,hero,night){
    greet.tick(t,hero);
    actors.length=0;
    stats.serving=0;
    let prepare=2;
    for(const site of sites){
      const {crew:w,id}=site;
      const d=cam?Math.hypot(site.ox-cam.x,site.oz-cam.z,cam.y):Infinity;
      const refresh=d<32||t>=(site.nextPose??-Infinity)||t<site.lastPose;
      if(refresh){
        site.lastPose=t;
        site.nextPose=t+(d>59?.128:.064);
      }
      const open=hour>5.227+(id%3)*.416&&hour<20.951+(id%3)*.583;
      const time=(t+id*3.4192)*(1+(id%4)*.039);
      for(const staff of w.staff){
        const {actor,job}=staff;
        const visible=site.stage.visible&&d<97&&(open||job==='boatman');
        actor.visible=false;
        if(!visible)continue;
        if(!staff.rig){
          const entry=pack[staff.key];
          if(!prepare||!entry?.sourceScene||!entry.walkClip||!entry.idleClip)continue;
          upgrade(staff,entry);
          staff.fresh=true;
          if(!staff.rig)continue;
          staff.stride=entry.strideMeters;
          staff.skin=staff.model.getObjectByProperty('isSkinnedMesh',true);
          prepare--;
        }
        if(staff.skin)staff.skin.castShadow=d<53;
        dressForDistance(staff,d*d);
        actor.visible=true;
        actors.push(actor);
        if(job==='porter')stats.serving++;
        if(refresh||staff.fresh){
          staff.fresh=false;
          if(job==='porter')w.trip=carry(staff,w.chest,time);
          else if(job!=='clerk'||w.trip)schedule(staff,time,hero,night,w);
        }
        actor.getWorldPosition(foot);
        shadows?.add(foot.x,foot.y,foot.z,1.013,.746);
      }
      if(w.chest&&!w.porter.actor.visible){
        w.chest.position.set(left-reach,dock.deck+shelf+.178,aisle);
        w.chest.rotation.y=-half;
      }
    }
    stats.active=actors.length;
    shadows?.commit();
  }
  return {actors,stats,update,nearby:greet.nearby,answerWave:greet.answerWave};
}
