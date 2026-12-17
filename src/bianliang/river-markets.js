import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {bankFrame,landingSites,dock} from './harbor-plan.js';
import {PAVING,TABLE} from './market-plan.js';

// Each street address uses a masonry segment, bank, then (along, across)
// pairs on the level towpath. Leave the bridge ends, tow ropes, ferry
// approaches, landing stairs and the strip beside the parapet open.
const rows=[
  [
    [59,-1,[-6.5,-11.1],[0,-9.9],[6,-10.5]],
    [62,-1,[-6.5,-11.1],[-0.5,-9.9],[6.5,-10.5]],
    [64,-1,[0.5,-9.9],[6.5,-10.5]],
    [61,1,[-3.5,-9.9],[2.5,-10.5]],
    [65,1,[-6.5,-9.9],[0.5,-9.9],[6.5,-10.5]],
    [67,1,[-9,-9.9],[-3,-10.5]],
    [70,1,[-9,-9.9],[-2.5,-10.5]],
    [72,1,[4,-10.5],[10,-11.1]],
  ],
  [
    [75,-1,[4,-10.5],[10,-11.1]],
    [77,-1,[-9,-11.1],[-3,-9.9]],
    [78,-1,[-6.5,-10.5],[0,-11.1],[6.5,-9.9]],
    [80,-1,[-9,-11.1],[-3,-9.9]],
    [82,-1,[-6,-9.9],[0,-10.5],[6.5,-11.1]],
    [85,-1,[-6.5,-9.9],[-0.5,-10.5],[6,-11.1]],
    [87,-1,[-8,-10.5],[-1.5,-11.1]],
    [76,1,[-9,-9.9],[-3,-10.5]],
    [83,1,[-3.5,-11.1]],
    [86,1,[-6.5,-11.1],[0,-9.9],[6.5,-10.5]],
  ],
  [
    [135,-1,[-5,-10.5],[1,-11.1],[7.5,-9.9]],
    [137,-1,[-7,-11.1],[-0.5,-9.9],[5.5,-10.5]],
    [142,-1,[-5.5,-9.9],[0.5,-10.5],[6.5,-11.1]],
    [135,1,[-6,-10.5],[0.5,-11.1],[6.5,-9.9]],
    [138,1,[1.5,-10.5],[8,-11.1]],
    [143,1,[-10,-11.1],[-3.5,-9.9]],
  ],
];

const cloth=[0x854632,0x436663,0xa47437,0x455466,0xa88154,0x5a6952,0x933631,0x3c5755];
const owners={steam:'hawker',tea:'lady',fruit:'merchant',ink:'scholar',silk:'townsfolk',
  book:'scholar',scent:'lady',flower:'lady',porcelain:'merchant'};
const wares=[
  ['steam','劉家炊餅 王家蒸餅 渡頭炊餅 方記麥餅 趙家蒸餅',
    '这笼刚揭开，拿两张荷叶托着，别烫着手。','赶船的都爱带两只。等饿了，隔着水再热热。'],
  ['fruit','船頭鮮果 西河果行 城東林檎 馬家果子 嶺南新橘',
    '这筐是今早才下船的，挑一个闻闻。','放进包袱时别压着，熟透的果子最怕碰。'],
  ['tea','許家茶湯 三泉茶坊 一盞春茶 虹橋茶湯 城東茶坊',
    '从船上下来，脚底还晃吧？喝盏茶歇一歇。','这水才滚，等我把汤花击起来。'],
  ['silk','西市綾羅 機房綢緞 東城錦帛 汴水羅紗 素絹行',
    '把绢展开，迎着日头看，经纬就清楚了。','这匹浅些的才从西边染坊来，给你剪一尺试试？'],
  ['book','舊書攤 西橋畫卷 文墨書坊 河上圖記 汴梁舊書',
    '卷首那几笔，画的就是咱这河岸。','书角有些潮，翻过来晾一阵就好了。'],
  ['porcelain','白瓷小盞 青瓷行 花口瓷盞 新窯瓷器 林家瓷行',
    '拿那只花口的，往盏心看，釉水在这儿积成了青色。','过桥路滑，拿稻草把几只隔开才稳当。'],
  ['steam','周家蒸食 筍肉饅頭 羊肉饅頭 虹橋蒸食 汴河蒸點',
    '急着走么？我把今早那一笼腾出来给你装上。','馅里有汤，沿着边儿慢慢吃。'],
  ['flower','洛陽花擔 河岸花市 桃李花鋪 春風花市 折枝花鋪',
    '刚才有个小娘子挑了一朵，簪着就过桥去了。','那篮子底下有湿绵，走远路也不怕蔫。'],
  ['scent','張家合香 幽蘭香餅 東市香藥 花露合香 蘇家香鋪',
    '把盖子轻轻推开，先闻到的是花香，过一会儿才是木香。','带一盒给家里吧，放在衣箱里就行。'],
  ['tea','碼頭茶攤 舟子茶湯 河畔茗盞 王嫂茶湯 北岸茶攤',
    '我这摊开得早，撑头班船的常来。','慢些喝。下一班船靠岸时，船家会喊的。'],
  ['ink','筆墨小鋪 筆硯行 松煙墨坊 文房筆硯 松煙小鋪',
    '试字就用这张纸。笔锋先在水里润过。','纸卷放上头，墨锭放底下，碰不坏。'],
  ['fruit','汴河時果 雜果行 紅果小鋪 新摘時果 果子鋪',
    '这一篮已经拣过一遍，个头儿小，滋味却浓。','给孩子吃，挑这边熟一点的。'],
];
const shopNames=wares.map(([,names])=>names.split(' '));
const people=['merchant','scholar','townsfolk','lady','child','porter','hawker'];

// Screen each tree before either instance tier is made. The clipped
// radius includes low willow branches as well as the trunk and roots.
export function bankClearance(ground,markets){
  const landings=landingSites(ground);
  const booths=markets.flatMap(m=>m.stalls.map(c=>c.site));
  function occupied(x,z,r){
    for(const p of booths){
      if(Math.abs(x-p.x)>r+4||Math.abs(z-p.z)>r+4)continue;
      if((x-p.x)**2+(z-p.z)**2<(2.66+r)**2)return true;
    }
    for(const p of landings){
      const a=x-p.ox,b=z-p.oz;
      if(Math.abs(a)>21||Math.abs(b)>21)continue;
      if(Math.abs(a*p.c-b*p.s-dock.stairX)<1.87+r&&Math.abs(a*p.s+b*p.c+5.5)<8+r)return true;
    }
    return false;
  }
  // Keep the riverfront line staggered. A moved tree also has to pass
  // the original water, courtyard and road checks at its new address.
  function tree(x,z,accept){
    if(!occupied(x,z,4.257))return [x,z];
    const b=Math.sign(z-ground.bianRiverCenterZ(x));
    for(const d of [7.13,-7.13,11.03,-11.03]){
      const u=x+d,v=ground.bianRiverCenterZ(u)+b*(ground.bianRiverHalfWAt(u)+12.24);
      if(Math.abs(v-z)<10&&!occupied(u,v,4.257)&&accept(u,v))return [u,v];
    }
  }
  return {tree,occupied};
}

export function riverMarkets(groundAt){
  const sold=wares.map(()=>0);
  let n=0;
  return rows.map((clusters,district)=>{
    const lanes=[],stalls=[],colliders=[];
    for(const [segment,bank,...stands] of clusters){
      const frame=bankFrame(groundAt,segment,bank);
      const {yaw,s,c}=frame;
      const plans=[];
      for(const [i,[u,v]] of stands.entries()){
        const serial=85400+n;
        const index=n++%wares.length;
        const [trade,,first,again]=wares[index];
        const vendor=[shopNames[index][sold[index]++],first,again];
        const [x,z]=frame.fromLocal(u,v);
        const scX=.933+.057*Math.cos(serial*1.228),scZ=.918,sy=1.03+.017*Math.sin(serial);
        const site={x,y:2.615-PAVING*sy,z,scX,scZ,sy,yaw};
        const distance=1.854,w=3.315,standAt=trade==='flower'?.493:serial%2?.397:-.348;
        const awning=(i+segment+district)%3;
        const r=2.267+.125*Math.sin(serial*.743);
        const dye=cloth[(3*serial+segment)%cloth.length];
        const counter={trade,vendor,serial,site,standAt,distance,dye,r,w,awning};
        stalls.push(counter);
        const night=trade==='tea'||trade==='steam';
        // Local +Z looks out onto the water. One patron inspects the
        // goods off centre so the middle of the table stays accessible.
        function customer(kind,du,dv,face,speed,travel,serving=false){
          const [x,z]=frame.fromLocal(u+du,v+dv);
          const path={x,z,ux:s*face,uz:c*face,length:travel};
          const route={kind,path,night,speed,pause:speed?2.72+.509*i:0,phase:(serial*.618+dv*.565)%1};
          if(serving)route.counter=counter;
          plans.push(route);
        }
        customer(owners[trade],standAt*scX,-distance*scZ,1,0,1,true);
        const hand=serial%2?1:-1;
        customer(people[serial%7],hand*1.134,1.874,-1,0,1);
        if(i||stands.length===1)customer(people[(serial+4)%7],-hand*1.263,3.772,-1,.917,1.883);
        pushAlignedOrObbCollider(colliders,{ox:x,oz:z,yaw,ly0:2.568,w:w*scX,h:site.y+TABLE*sy+.105-2.568,
          d:2.12*scZ,tag:'towpath-counter'});
      }
      const [x,z]=frame.fromLocal(stands.reduce((a,b)=>a+b[0],0)/stands.length,-9.904);
      lanes.push({x,z,plans});
    }
    const bx=lanes.reduce((v,l)=>v+l.x,0)/lanes.length;
    const bz=lanes.reduce((v,l)=>v+l.z,0)/lanes.length;
    return {bx,bz,stalls,lanes,colliders};
  });
}
