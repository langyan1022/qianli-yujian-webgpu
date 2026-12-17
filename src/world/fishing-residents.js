import * as THREE from 'three/webgpu';
import {loadRealSongHumanPack} from '../instanced-morph-pipeline.js';
import {createGroundShade} from '../ground-shade.js';
import {dressForDistance} from './citizen-pose.js';
import {fishers,placeFisher} from './fishing-day.js';
import {dockWorkers,onLanding} from './ferry-day.js';
import {handProps,dressFisher,poseFisher} from './fishing-pose.js';
import {wharf,onWharf} from './fishing-plan.js';

const speech={
  wait:['候船客','竹帘挡得住晒，坐下歇歇吧。','雨里走过一趟才知道，有间亭子真好。'],
  rest:['行旅','一早从山那边过来，鞋底都快走穿了。','行囊搁在这儿，刚好腾出手来喝口茶。'],
  fare:['行脚客','听，船夫在唱号子。','这江上的风，到了傍晚就凉了。'],
  guide:['津吏','踏板靠边的地方有点滑，客官走当中。','先等船头掉过来，莫急着往前走。'],
  read:['游人','从亭子里看出去，正好一幅青绿山水。','等日头低些，江上就有一条金线。'],
  view:['游人','我在数那边归去的船。','这儿听得清水拍在木桩上的声音。'],
  mend:['织网人','网眼破了，得顺着旧结一针一针补。','日头往西一斜，就该收网了。'],
  dry:['渔家','这几尾先晾着，底下那排是昨儿挂的。','风沿江吹，晾上两日就能装篓了。'],
  sort:['卖鱼人','挑一尾吧，今早才从江心起的网。','白肚的嫩，拿去煨汤最好。'],
  carry:['送鱼人','劳驾让一让，鱼还蹦着呢。','这盘得赶在开灶前送到那头。'],
  child:['渔家小儿','你瞧，那条小船的篷是我阿爹编的！','站到桥上往下看，有小鱼追着影子跑。'],
  guest:['行商','我来收些鱼干，明日搭早船过江。','水边那几户，家家都有晒鱼的好手艺。'],
  watch:['巡埠人','脚下慢些，夜里木板上有露。','等最后一条船回埠，我就收灯。'],
  dinner:['渔家','刚摆上饭，进屋歇歇脚吧。','喝口热汤，暖和了再赶路。'],
};

function audible(job,x,z){
  if(!job.room)return true;
  const {u,v}=onWharf(job.p,x,z);
  const dx=Math.abs(u-job.room.u),dz=v-job.room.v;
  if(job.role==='dinner')return dx<3.55&&Math.abs(dz)<2.65;
  return dz>2.69&&dx<4.13;
}

export function fishingResidents(parent,sites,material,passing,humanPack,landings=[]){
  const root=new THREE.Group();
  root.name='fishing-households';
  parent.add(root);
  const pack=humanPack??{};
  if(!humanPack&&typeof document!=='undefined'){
    loadRealSongHumanPack({onBatch:batch=>Object.assign(pack,batch)});
  }
  const props=handProps();
  const groups=sites.map((p,i)=>({p,jobs:fishers(p,i)}));
  landings.forEach((p,i)=>groups.push({p,jobs:dockWorkers(p,i)}));
  const jobs=groups.flatMap(g=>g.jobs);
  const active=new Map(),idle=[],wanted=new Set();
  const shades=typeof document!=='undefined'?createGroundShade(root,56,'fishing-footprints'):null;
  let now=0;
  function take(job){
    const entry=pack[job.key];
    if(!entry?.sourceScene||!entry.walkClip||!entry.idleClip)return;
    const i=idle.findIndex(q=>q.key===job.key&&q.color===job.color);
    const person=i>=0?idle.splice(i,1)[0]:dressFisher(entry,job.key,job.color,root,props,material);
    if(!person)return;
    job.strideMeters=entry.strideMeters;
    job._cOffX=job._cOffZ=job._passSide=0;
    person.actor.name='wharf-'+job.role;
    person.actor.visible=true;
    person.since=-Infinity;
    person.next=-Infinity;
    person.delay=0;
    active.set(job,person);
    return person;
  }
  function update(dt,hour,viewer,walker){
    now+=dt;
    wanted.clear();
    if(viewer)for(const {p,jobs:list} of groups){
      const d=(viewer.x-p.x)**2+(viewer.z-p.z)**2+((viewer.y??0)-wharf.deck)**2;
      if(d>(96+(p.half??p.d))**2)continue;
      for(const job of list)if(hour>job.opens&&hour<job.closes)wanted.add(job);
    }
    for(const [job,q] of active)if(!wanted.has(job)){
      active.delete(job);
      q.actor.visible=false;
      idle.push(q);
    }
    let budget=3;
    for(const job of wanted){
      let q=active.get(job);
      if(!q&&budget>0){q=take(job);if(q)budget--;}
      if(!q)continue;
      const {actor}=q;
      const age=now-q.since;
      if(job.speed&&age<job.hold)q.delay+=dt;
      const clock=now+job.offset-q.delay;
      const step=job.p.rooms?placeFisher(job,clock,passing):onLanding(job,clock,passing);
      const d2=(viewer.x-step.x)**2+(viewer.z-step.z)**2;
      actor.position.set(step.x,step.y,step.z);
      actor.rotation.y=step.yaw;
      if(age<job.hold)step.walk=0;
      if(d2<29**2||now>=q.next){
        q.next=now+(d2<52**2?.063:.128);
        dressForDistance(q,d2);
        if(q.costume)q.costume.mesh.castShadow=d2<42**2;
        poseFisher(q,job,step,now+job.offset,walker,age);
      }
      shades?.add(step.x,step.y,step.z,job.role==='child'?.733:.965,.752);
    }
    shades?.commit();
  }

  function greet(player,wave=false,preview=false){
    if(!player||player.isJumping)return;
    const {position:[x,y,z],yaw}=player;
    const fx=Math.sin(yaw),fz=-Math.cos(yaw);
    let candidate,range=(wave?5.51:3.876)**2;
    for(const [job,q] of active){
      const a=q.actor.position,dx=a.x-x,dz=a.z-z,d=dx*dx+dz*dz;
      if(d>range||Math.abs(y-a.y)>1.39||dx*fx+dz*fz<.534*Math.sqrt(d)||!audible(job,x,z))continue;
      if(wave&&now-q.since<job.hold)continue;
      range=d;
      candidate={job,q};
    }
    if(!candidate)return;
    if(preview)return true;
    const {job,q}=candidate;
    const [name,a,b]=speech[job.role];
    job.wave=wave;
    q.since=now;
    job.hold=wave?2.462:4.161;
    if(wave)return name+'朝你点了点头。';
    const line=job.visits++%2?b:a;
    return name+'　「'+line+'」';
  }
  function collectActors(query){
    for(const [job,q] of active){
      const a=q.actor,{x,y,z}=a.position;
      query.add(x,y,z,job.role==='child'?.261:.329);
      if(job.role==='carry')query.add(x+.414*Math.sin(a.rotation.y),y,z+.414*Math.cos(a.rotation.y),.317);
    }
  }
  return {root,jobs,active,update,greet,collectActors,pack};
}
