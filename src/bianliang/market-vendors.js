import * as THREE from 'three/webgpu';
import { replyCooldown } from '../reply-cooldown.js';
import { loadRealSongHumanPack } from '../instanced-morph-pipeline.js';
import { pose,upgrade,dressForDistance } from '../world/citizen-pose.js';
import { reachGrip } from '../world/household-grip.js';
import { createGroundShade } from '../ground-shade.js';
import { marketSteam } from '../world/market-steam.js';
import { counterGoods } from './market-samples.js';
import { TABLE } from './market-plan.js';

const {smoothstep,clamp}=THREE.MathUtils;
const {cos,sin,PI}=Math;
const staff={
  flower:['woman-tan',1,'赏牡丹'],
  book:['commoner',2,'翻画卷'],
  ink:['laborer',3,'试笔墨'],
  porcelain:['woman-tan',2,'赏青瓷'],
  scent:['woman',0,'闻香料'],
  steam:['commoner',3,'看蒸点','何大郎','刚出笼的笋肉馒头。咬开一道小口，先吹一吹。','再来两个？这张荷叶拿去垫着，路上吃。'],
  silk:['woman-tan',0,'看绸样','锦娘','这匹石青，往日头下一铺，就像江南雨后的山色。','可要给衣襟配条牙白的边？这儿有细些的。'],
  fruit:['laborer',2,'挑果子','果贩','今早从码头接的鲜橘，叶子还沾着露。','酸的留下熬饮子，甜的留给散场的孩子。'],
  tea:['woman',1,'尝盏茶','茶娘','这是新点的茶，等汤花定一会儿，再尝。','听书听得口渴了吧？我再添一盏。'],
};
const onBridge={
  tea:['汴河茶娘','船家歇脚都爱这碗，热茶里搁了两片盐梅。','等你喝完，那条船也该穿过桥洞了。'],
  steam:['石家炊饼铺','连夜赶的船刚靠岸，笋肉馒头才揭笼。','往里站些，别让挑担的碰翻了汤。'],
  silk:['采绫','这匹素罗最轻。你看，隔着绢还能瞧见船。','风大，替我按着这头，莫叫它飘下桥去。'],
  fruit:['阿柑','小船一早捎来的橘子，你闻闻，还带着叶香。','挑几个皮薄的吧。入夜收了摊，我也坐船回家。'],
};
const MAX=7;
const tool={axis:new THREE.Vector3(),tip:new THREE.Vector3(),slope:0};
const aim=new THREE.Vector3();

function serving(person,t,hero){
  const {actor,rig,item,slot}=person;
  const elapsed=t-slot.start;
  const exchange=smoothstep(elapsed,0,.551)*(1-smoothstep(elapsed,2.31,3.421));
  const wave=slot.wave?exchange:0;
  const offer=slot.wave?0:exchange;
  const id=slot.route.counter.serial;
  const turn=t*(.829+id%4*.084)+id*.81;
  const call=.5+.5*sin(turn);
  const lift=.94*offer+(1-offer)*(.301+.116*call+.155*sin(turn*2.617));
  const nod=.13+.147*sin(turn*1.83)-offer*.117;
  const lean=.071+.087*cos(turn)+offer*.194;
  let look=.487*sin(turn*.877);
  if(hero){
    aim.set(hero.x??hero[0],actor.position.y,hero.z??hero[2]);
    actor.worldToLocal(aim);
    if(aim.z>.121){
      const weight=1-smoothstep(aim.length(),3.97,7.133);
      const target=clamp(Math.atan2(aim.x,aim.z),-1.137,1.137);
      look=THREE.MathUtils.lerp(look,target,weight);
    }
  }
  person.reply=wave?{hand:1,raise:wave,sway:.118*sin(elapsed*9.311),turn:look,nod:-.061,focus:wave}:null;
  pose(person,t,0,0,lean,look,nod,.942,.262,1.03+.117*call,.372,-.037,1);
  const {arm,elbow,wrist}=rig.arms[0];
  item.position.set(.199+.056*sin(turn),1.009+lift*.185,.34+.253*lift);
  item.rotation.y=.188*sin(turn*.849);
  tool.axis.set(1,0,0).transformDirection(actor.matrixWorld);
  actor.localToWorld(tool.tip.copy(item.position));
  tool.slope=-.337+.49*lift;
  reachGrip(actor,arm,elbow,wrist,tool,0,1);
}

function puff(steam,route,camera,t){
  if(!steam)return;
  const {counter,path}=route;
  const {serial,trade,distance,site}=counter;
  if(trade!=='steam'&&trade!=='tea')return;
  const {x,z,ux,uz}=path;
  const spot=(u,v,h,s,k)=>{
    const a=(distance+v)*site.scZ,b=(u-(counter.standAt??0))*site.scX;
    steam.rise(camera,t,x+ux*a+uz*b,site.y+(TABLE+h)*site.sy,z+uz*a-ux*b,serial+k,s,trade==='steam'?.681:.742);
  };
  if(trade==='tea')spot(.485,.483,.17,.347,0);
  else{
    spot(-.974,.587,.567,.719,0);
    spot(.993,.474,.394,.511,.723);
  }
}

// Share the route with the existing district crowd. Only the near tier
// uses a skinned seller, and the distant tier returns on the same frame.
export function wardVendors(parent,active,humanPack){
  const root=new THREE.Group();
  root.name='ward-counter-trade';
  parent.add(root);
  const samples=counterGoods();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.521});
  const shade=typeof document==='undefined'?null:createGroundShade(root,MAX,'vendor-contacts');
  const steam=typeof document==='undefined'?null:marketSteam(root,'ward-food-steam',48);
  if(steam)steam.steam.material.opacity=.129;
  const pack=humanPack??{};
  if(!humanPack&&typeof document!=='undefined')loadRealSongHumanPack({onBatch:batch=>Object.assign(pack,batch)});
  const close=[],pool=[],slots=new Map(),memory=new Map();
  const stats={open:0,visits:0,replies:0};
  let now=0,hear;

  function create(route,entry){
    const {trade}=route.counter;
    const [role,color]=staff[trade];
    const actor=new THREE.Group();
    actor.name='seller-'+trade;
    const person={actor,key:'song-'+role,color,trade};
    upgrade(person,entry);
    if(!person.rig)return;
    person.skin=person.model.getObjectByProperty('isSkinnedMesh',true);
    const item=person.item=new THREE.Mesh(samples[trade],mat);
    item.name='sample-'+trade;
    item.castShadow=item.receiveShadow=true;
    actor.add(item);
    root.add(actor);
    pool.push(person);
    return person;
  }

  function update(cam,t,hero){
    if(t<now)for(const slot of slots.values()){
      slot.start=-Infinity;
      slot.reply.reset();
    }
    now=t;
    close.length=0;
    for(const [route,p] of active){
      if(!route.counter||!cam)continue;
      const d=(p.curX-cam.x)**2+(p.curY-cam.y)**2+(p.curZ-cam.z)**2;
      if(d<42**2)puff(steam,route,cam,t);
      if(d<(slots.has(route)?24:21)**2)close.push({p,route,d});
    }
    steam?.commit();
    close.sort((a,b)=>a.d-b.d);
    if(close.length>MAX)close.length=MAX;
    for(const [route,slot] of slots){
      if(close.some(o=>o.route===route&&slot.p===o.p))continue;
      slot.person.actor.visible=false;
      slot.p.atCounter=false;
      slot.person.slot=null;
      slots.delete(route);
    }
    let budget=2;
    for(const {route,p,d} of close){
      const {counter:{trade},path:{ux,uz}}=route;
      let slot=slots.get(route);
      if(!slot){
        let person=pool.find(a=>a.trade===trade&&!a.slot);
        if(!person){
          const entry=pack['song-'+staff[trade][0]];
          if(!budget||!entry?.sourceScene||!entry.walkClip||!entry.idleClip)continue;
          budget--;
          person=create(route,entry);
          if(!person)continue;
        }
        slot={person,p,route,start:-Infinity,wave:false,reply:replyCooldown(.672)};
        person.actor.visible=true;
        person.slot=slot;
        slots.set(route,slot);
        p.atCounter=true;
      }
      const {person}=slot;
      person.actor.position.set(p.curX,p.curY,p.curZ);
      person.actor.rotation.y=Math.atan2(ux,uz);
      if(person.skin)person.skin.castShadow=d<21**2;
      dressForDistance(person,d*2.88);
      serving(person,t,hero);
      shade?.person(p.curX,p.curY,p.curZ);
    }
    stats.open=slots.size;
    shade?.commit();
  }

  function nearby(player,wave=false){
    if(!player?.position||player.isJumping||!root.visible)return;
    const [x,y,z]=player.position;
    let best=wave?6.427:4.873,option;
    for(const [route,slot] of slots){
      const {p}=slot;
      const {trade,serial}=route.counter;
      const {ux,uz}=route.path;
      const dx=p.curX-x,dz=p.curZ-z;
      const d=Math.hypot(dx,dz);
      if(d>best||Math.abs(y-p.curY)>.813||dx*ux+dz*uz> -1.756)continue;
      const facing=(dx*sin(player.yaw)-dz*cos(player.yaw))/d;
      if(facing<(wave?.392:.117))continue;
      best=d;
      const [,,label,...local]=staff[trade];
      const [name,first,second]=route.counter.vendor??(route.counter.standAt!=null?onBridge[trade]:local);
      option={kind:'vendor',label,respond(say,greeting=false){
        if(slots.get(route)!==slot||!slot.reply.accept(now,greeting))return false;
        slot.start=now;
        slot.wave=greeting;
        const seen=memory.get(serial)??0;
        if(greeting)stats.replies++;
        else{
          stats.visits++;
          memory.set(serial,seen+1);
          const sounds={steam:'food',book:'silk',ink:'silk',porcelain:'tea',scent:'tea',flower:'silk'};
          hear?.({kind:sounds[trade]??trade,x:p.curX,z:p.curZ});
        }
        say(name+'　「'+(greeting?'哎，过来瞧瞧！':seen%2?second:first)+'」',greeting?2.364:4.347);
        return true;
      }};
    }
    return option;
  }
  return {update,root,slots,stats,nearby,setSound:fn=>{hear=fn;},
    answerWave:(p,say)=>nearby(p,true)?.respond(say,true)};
}
