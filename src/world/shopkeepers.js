import * as THREE from 'three/webgpu';
import {pose,upgrade,dressForDistance} from './citizen-pose.js';
import {captureClipPose} from './clip-pose.js';
import {reachGrip} from './household-grip.js';
import {shopPoint,counterY} from './shop-plan.js';
import {tray,trayPalm,gripY,gripZ} from './shop-wares.js';

const {sin,cos,PI,abs}=Math;
const {clamp,smoothstep}=THREE.MathUtils;
const tool={tip:new THREE.Vector3(),axis:new THREE.Vector3(),slope:0};
const lines={
  tea:['尝尝这盏新茶。后山今早才摘的，叶子上还挂着雾呢。','等船的话，侧门这边坐坐。桥那头一靠岸，我就招呼您。'],
  spice:['拈两粒闻闻。这盘里是桂皮和陈皮，隔着纸包也闻得见。','左手那几格留给酒坊。赶早来取，船家好顺流捎走。'],
  books:['这卷画的是清溪两岸。您看，虹桥底下那点淡墨，就是艘小船。','河埠头那位先生也来借书，常坐在水边读到天黑。'],
  silk:['往亮处看。桥上那一抹水色，染了三回才染出来。','这卷留给北街的新娘。您若喜欢，我照着再染一匹。'],
  wine:['这坛新开封的，隔岸的船老大闻着味儿就来了。','带上船的酒得多扎一道绳。过了桥洞，水打着旋儿呢。'],
  china:['拿近点看，瓶肩这道青最透。出了窑，我一眼就挑中了它。','买两只盏么？我拿稻草窝好，挑过虹桥也磕不坏。'],
};

export function shopkeepers(root,sites){
  let now=0;
  const people=sites.map((site,i)=>{
    const actor=new THREE.Group();
    const [x,y,z]=site.till?.position??shopPoint(site,0,0,-1.045);
    actor.name=site.sign+'掌柜';
    actor.position.set(x,y,z);
    actor.rotation.y=site.yaw;
    actor.visible=false;
    root.add(actor);
    const sample=tray(actor,site);
    const reply={hand:0,focus:0,turn:0,raise:0,nod:0,sway:0};
    return {site,actor,sample,reply,key:site.key,color:site.color,index:i,visits:0,
      opened:site.opened,closed:site.closed,
      turnStart:-100,hold:0,show:0};
  });
  function dress(pack){
    for(const p of people){
      if(p.rig||!pack[p.key]?.sourceScene)continue;
      upgrade(p,pack[p.key]);
      if(!p.rig)continue;
      p.model.traverse(o=>{if(o.isMesh)o.castShadow=true;});
      p.advance=captureClipPose(Object.values(p.rig.nodes).filter(o=>o.isBone));
    }
  }
  function collectActors(query){
    if(!root.visible)return;
    for(const p of people)if(p.actor.visible){
      const {x,y,z}=p.actor.position;
      query.add(x,y,z,.301);
    }
  }

  function present(p,t,viewer,d){
    const {actor,site,index,sample,reply}=p;
    const elapsed=t-p.turnStart;
    const engaged=smoothstep(elapsed,0,.382)*(1-smoothstep(elapsed,p.hold-.624,p.hold));
    const dx=(viewer?.x??0)-actor.position.x,dz=(viewer?.z??0)-actor.position.z;
    const across=dx*site.c-dz*site.s,depth=dx*site.s+dz*site.c;
    const seen=(1-smoothstep(d,1.86,3.76))*smoothstep(depth,.245,.89)*
      (1-smoothstep(abs(across),1.627,2.515))*(1-smoothstep(abs((viewer?.y??0)-site.y),.89,1.45));
    reply.focus=Math.max(seen,engaged);
    reply.turn=clamp(Math.atan2(across,depth),-.831,.831);
    reply.nod=.066+.021*sin(3*t)+engaged*.246*sin(PI*smoothstep(elapsed,.146,.849));
    const phase=(t/(11.61+index%9*.778)+index*.22671)%1;
    const inspect=smoothstep(phase,.174,.35)*(1-smoothstep(phase,.51,.71));
    const lift=Math.max(inspect*.723,seen*.81,engaged)*(1-site.drop);
    p.show=lift;
    const restY=(site.till?.height??counterY*site.scale)-.004;
    sample.position.set(.026*sin(t*.884)*lift,restY+(.205+.009*sin(t*2.016))*lift,
      .446+lift*(.054+.022*cos(t*1.7))-.122*inspect*(1-reply.focus));
    sample.rotation.y=lift*.069*sin(t*.935);
    const lean=.236-.112*lift+.067*engaged;
    pose(p,t,0,0,lean,.187*sin(1.373*t),.318+.073*sin(t*1.73),0);
    sample.localToWorld(tool.tip.set(0,gripY,gripZ));
    tool.axis.set(-1,0,0).transformDirection(sample.matrixWorld);
    tool.slope=-.44+.297*lift;
    for(let i=0;i<2;i++){
      const {arm,elbow,wrist}=p.rig.arms[i],s=i? -1:1;
      reachGrip(actor,arm,elbow,wrist,tool,-s*trayPalm,s);
    }
  }

  function update(t,viewer,hour){
    now=t;
    for(const p of people){
      if(!p.rig)continue;
      const q=p.actor.position;
      const d2=viewer?(viewer.x-q.x)**2+(viewer.z-q.z)**2:0;
      const radius=p.site.till?.visibleRange??66;
      p.actor.visible=p.site.show!==false&&hour>p.opened&&hour<p.closed&&d2<radius*radius&&p.site.drop<.99;
      if(!p.actor.visible)continue;
      dressForDistance(p,d2);
      present(p,t,viewer,Math.sqrt(d2));
    }
  }
  function greet({position:[x,y,z],yaw},wave=false,preview=false){
    for(const p of people){
      if(!p.actor.visible||p.site.drop>.22)continue;
      const {site,actor}=p;
      const dx=x-actor.position.x,dz=z-actor.position.z;
      const d=Math.hypot(dx,dz);
      if(abs(y-site.y)>1.17||d>(wave?5.417:3.764))continue;
      if(-dx*sin(yaw)+dz*cos(yaw)<.547*d)continue;
      // Only greet across the counter or through the open front bays.
      if(dx*site.s+dz*site.c<.527||abs(dx*site.c-dz*site.s)>(site.till?1.997:2.838)*site.scale)continue;
      if(preview)return true;
      p.turnStart=now;
      p.hold=wave?2.721:5.021;
      if(wave)return site.sign+'的掌柜托着样盘，向你点了点头。';
      return site.sign+'掌柜　“'+lines[site.trade][p.visits++%2]+'”';
    }
    return null;
  }
  return {people,dress,update,collectActors,greet};
}
