import * as THREE from 'three/webgpu';
import {pose,upgrade,dressForDistance} from './citizen-pose.js';
import {captureClipPose} from './clip-pose.js';
import {reachGrip} from './household-grip.js';
import {shopPoint} from './shop-plan.js';
import {sampleInHand,purse} from './street-goods.js';
import {solid} from './river-craft.js';

const {sin,cos,abs}=Math;
const {smoothstep,clamp}=THREE.MathUtils;
const tool={tip:new THREE.Vector3(),axis:new THREE.Vector3(),slope:0};
const coats=['song-laborer','song-elder-woman','song-woman','song-commoner','song-peasant-woman','song-woman-tan','song-elder-matron'];
const voices={
  bao:['揭盖喽！尝个笋丁馅的，仔细烫手。','码头来的脚夫还在路上，我给他们留了一屉。'],
  fruit:['这一篮昨晚才下树。来，先尝后买。','那边船上还有两篓，帮我捎个话，叫船家慢些卸。'],
  tea:['顺着风闻闻，是新焙的茶。','喝完这碗再走。碗搁这儿，我来洗。'],
  paper:['看扇面上这两笔梅花，还是孩子学着描的。','有一把画了虹桥，刚叫桥边卖瓷的娘子买走了。'],
  greens:['萝卜带着泥呢。早上从河那头挑进来的。','小的脆生，大的炖汤甜。您挑哪把？'],
};

export function streetSellers(root,sites,walk,stock){
  let now=0;
  const people=[];
  const samples=new Map(),bag=purse();
  function add(site,guest){
    const {index,side,kind,yaw}=site;
    const actor=new THREE.Group();
    const u=guest?side*1.531:site.guest?side*.518:.139*sin(index*2.136);
    const v=guest?-.121:-.836;
    const [x,,z]=shopPoint(site,u,0,v);
    actor.position.set(x,walk(x,z),z);
    actor.rotation.y=yaw+(guest?-side*2.148:site.guest?side*.583:-u*.61);
    actor.name=site.tag+(guest?'买家':'摊主');
    actor.visible=false;
    root.add(actor);
    if(!samples.has(kind))samples.set(kind,sampleInHand(kind));
    const item=solid(actor,guest?'coin-purse':'sample-'+kind,guest?bag:samples.get(kind),stock,false);
    const armIndex=guest?(side>0?1:0):(side>0?0:1);
    const reply={hand:1-armIndex,turn:0,raise:0,sway:0,nod:0,focus:0};
    const key=coats[(index*3+(guest?4:0))%coats.length];
    people.push({actor,item,site,key,guest,armIndex,reply,s:armIndex?-1:1,
      color:(index*5+(guest?3:0))%6,greeted:-30,duration:0,wave:false,visits:0});
  }
  for(const site of sites){
    add(site,false);
    if(site.guest)add(site,true);
  }
  function dress(pack){
    for(const p of people){
      if(p.rig||!pack[p.key]?.sourceScene)continue;
      upgrade(p,pack[p.key]);
      if(!p.rig)continue;
      p.actor.traverse(o=>{if(o.isMesh)o.castShadow=true;});
      p.advance=captureClipPose(Object.values(p.rig.nodes).filter(o=>o.isBone));
    }
  }

  function hold(p,t,viewer){
    const {site,guest,actor,item,reply,s}=p;
    const fan=!guest&&site.kind==='paper';
    const age=t-p.greeted;
    const engaged=smoothstep(age,0,.31)*(1-smoothstep(age,p.duration-.547,p.duration));
    const phase=(t/(8.27+.427*(site.index%5))+site.index*.753)%1;
    const offer=smoothstep(phase,.086,.272)*(1-smoothstep(phase,.388,.615));
    const pay=smoothstep(phase,.348,.551)*(1-smoothstep(phase,.659,.843));
    const shift=t*(1+.044*(site.index%7))+2.431*site.index;
    const lift=guest?pay:Math.max(offer,engaged);
    const look=guest?.223*sin(shift*.681):site.guest?site.side*(.351*offer-.294):.374*sin(shift*.716);
    const nod=guest?.146+.28*offer+.109*pay*sin(shift*5.586):.197+.165*pay;
    const q=actor.position;
    const dx=(viewer?.x??0)-q.x,dz=(viewer?.z??0)-q.z;
    const a=Math.atan2(dx,dz)-actor.rotation.y;
    reply.focus=engaged;
    reply.turn=clamp(Math.atan2(sin(a),cos(a)),-.951,.951);
    reply.nod=.063+.143*sin(3.732*age);
    reply.sway=.117*sin(6.14*age);
    reply.raise=p.wave?engaged:0;
    pose(p,t,0,0,.047+.074*lift,look,nod,.39+.356*(guest?offer:pay),.321,
      .936+.074*sin(2.117*shift),.233+.071*lift,0,1);
    const arm=p.rig.arms[p.armIndex];
    const palmY=guest?.895+.228*lift:fan?1.209+.098*lift:1.098+.107*lift;
    const palmZ=guest?.144+.136*lift:fan?.322+.057*lift:.324+.109*lift;
    const palmX=guest?.231-.083*lift:fan?.257:.227-.06*lift;
    item.position.set(s*palmX,palmY+.013*sin(shift*2.376),palmZ);
    item.rotation.set(fan?.318*sin(shift*5.719)*(1-.86*lift):0,
      fan?.187*sin(shift*1.133):.043*sin(3*phase),fan?-s*.324+.083*cos(shift*2.56):guest?.082*sin(shift*2.543):0);
    item.localToWorld(tool.tip.set(0,0,0));
    tool.axis.set(fan?0:-1,fan?1:0,0).transformDirection(item.matrixWorld);
    tool.slope=guest?-.835+.36*lift:fan?.061:-.419+.174*lift;
    reachGrip(actor,arm.arm,arm.elbow,arm.wrist,tool,0,s);
  }
  function update(t,viewer){
    now=t;
    for(const p of people){
      if(!p.rig)continue;
      const q=p.actor.position;
      const d2=viewer?(viewer.x-q.x)**2+(viewer.z-q.z)**2:0;
      p.actor.visible=p.site.active&&d2<71**2;
      if(!p.actor.visible)continue;
      dressForDistance(p,d2);
      hold(p,t,viewer);
    }
  }

  function collectActors(query){
    for(const p of people)if(p.actor.visible){
      const {x,y,z}=p.actor.position;
      query.add(x,y,z,.316);
    }
  }
  function greet({position:[x,y,z],yaw},wave=false,preview=false){
    const range=wave?4.95:3.815;
    let best=Infinity,choice;
    for(const p of people){
      if(!p.actor.visible)continue;
      const q=p.actor.position;
      const dx=x-q.x,dz=z-q.z,d=Math.hypot(dx,dz);
      const facing=(dz*cos(yaw)-dx*sin(yaw))/Math.max(d,.01);
      if(d>range||abs(q.y-y)>1.13||facing<.533)continue;
      const score=d+4.73*(1-facing);
      if(score>=best)continue;
      const a=p.site.yaw;
      if(dx*sin(a)+dz*cos(a)<-.29)continue;
      choice=p;
      best=score;
    }
    if(!choice)return null;
    const p=choice;
    if(preview)return true;
    p.greeted=now;
    p.duration=wave?2.194:4.414;
    p.wave=wave;
    if(wave)return p.guest?'买家提着钱袋，向你招手。':p.site.tag+'摊主向你挥了挥手。';
    return p.guest?'买家　“劳驾，等我数清这几枚钱就给您让地方。”':
      p.site.tag+'摊主　“'+voices[p.site.kind][p.visits++%2]+'”';
  }
  return {people,dress,collectActors,greet,update};
}
