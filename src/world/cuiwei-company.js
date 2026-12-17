import * as T from 'three/webgpu';
import {recital,lakeTune} from './cuiwei-music.js';
import {handProps,dressFisher,poseFisher} from './fishing-pose.js';
import {dressForDistance} from './citizen-pose.js';
import {sitOnBench} from './bench-pose.js';
import {createGroundShade} from '../ground-shade.js';

const names=['琴师','老妪','听客','读书人','船夫'];
const voices=[
  ['这支曲子叫《汀洲晚照》。','听这一声，像不像水鸟掠过湖面？'],
  ['从前带孙儿来，过桥时他非得数一数转了几道弯。','坐在这儿能听一下午。'],
  ['划船过湖都放慢了桨，怕搅了这一段。','阁里静些，能听见弦上的余音。'],
  ['卷上也写到芙蓉，我正读到那一句。','风从这边来，替我翻了两页。'],
  ['等那边的画舫回来，我就得去接人了。','走九曲桥上岛吧，绕几道弯就是琴阁。'],
];

export function lakeCompany(parent,halls,pack,props=handProps()){
  const jobs=recital.map((j,i)=>{
    const hall=halls.sites[j.water?1:0];
    return {...j,x:hall.x+j.x,y:hall.y,z:hall.z+j.z,visits:0,i,
      color:[2,4,0,1,5][i],name:names[i],lines:voices[i]};
  });
  return bankVisitors(parent,halls.wood,pack,jobs,'cuiwei',props);
}

export function bankVisitors(parent,wood,pack,jobs,prefix,props=handProps()){
  const root=new T.Group(),active=new Map();
  parent.add(root);
  root.name=prefix+'-recital';
  const shade=typeof document!=='undefined'?createGroundShade(root,8,prefix+'-guests'):null;
  const still={stride:0,walk:0};
  let now=0,sound;
  function seat(job,entry){
    const q=dressFisher(entry,job.key,job.color,root,props,wood);
    if(!q)return;
    q.actor.name=prefix+'-'+job.role;
    q.actor.position.set(job.x,job.y,job.z);
    q.actor.rotation.y=job.yaw;
    q.since=-Infinity;
    q.last=-Infinity;
    if(job.height)q.sit=()=>{
      q.model.updateWorldMatrix(true,true);
      sitOnBench(q.model,q.rig.nodes,job.height);
    };
    if(job.role==='qin')q.seatPose=()=>{
      q.model.updateWorldMatrix(true,true);
      sitOnBench(q.model,q.rig.nodes,job.h);
    };
    return q;
  }
  function update(dt,hour,viewer,walker){
    now+=dt;
    for(const j of jobs){
      const d=viewer?(j.x-viewer.x)**2+(j.z-viewer.z)**2+(j.y-(viewer.y??j.y))**2:Infinity;
      if(d>93**2||hour<j.opens||hour>=j.closes){
        if(active.delete(j)){
          j.q.actor.visible=false;
          j.q.last=-Infinity;
        }
        continue;
      }
      const entry=pack[j.key];
      if(!entry?.sourceScene||!entry.walkClip||!entry.idleClip)continue;
      const q=j.q??=seat(j,entry);
      if(!q)continue;
      active.set(j,q);
      q.actor.visible=true;
      const t=now+j.i*4.348;
      if(d<35**2||t-q.last>(d<52**2?.072:.14)){
        dressForDistance(q,d);
        if(q.costume)q.costume.mesh.castShadow=d<41**2;
        if(j.role==='qin')lakeTune.perform(q,t,d<30**2?sound:null);
        else poseFisher(q,j,still,t,walker,now-q.since);
        q.last=t;
      }
      shade?.add(j.x,j.y,j.z,.947,.66);
    }
    shade?.commit();
  }
  function greet(player,wave=false,preview=false){
    if(!player||player.isJumping)return;
    const {position:[x,y,z],yaw}=player;
    let radius=wave?5.28:3.49,found;
    for(const [j,q] of active){
      const dx=j.x-x,dz=j.z-z,d=Math.hypot(dx,dz);
      if(d>radius||Math.abs(y-j.y)>1.146||dx*Math.sin(yaw)-dz*Math.cos(yaw)<.65*d)continue;
      if(wave&&(now-q.since<j.hold||j.role==='qin'))continue;
      radius=d;
      found=j;
    }
    if(!found)return;
    if(preview)return true;
    found.q.since=now;
    found.hold=wave?2.363:3.89;
    found.wave=wave;
    const {name,lines}=found;
    return wave?name+'向你回礼。':name+'　「'+lines[found.visits++%lines.length]+'」';
  }
  function collectActors(query){
    for(const j of active.keys())query.add(j.x,j.y,j.z,.321,1.298);
  }
  return {root,active,jobs,update,greet,collectActors,setSound:fn=>{sound=fn;}};
}
