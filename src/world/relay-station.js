import {joinery,ash,oak,gum,cedar,slate,brass,ink,half,signs,PI,STONE,PAINT,METAL,LIGHT} from './landmark-joinery.js';
import {timberSites} from './timber-sites.js';
import {copies} from './river-craft.js';
import {pile,boardwalk} from './quay-frame.js';
import {teaStand,horseBay} from './relay-cabinetry.js';
import {quayPoint} from './fishing-plan.js';
import {paintedSigns} from './painted-plaque.js';
import {stop} from './relay-plan.js';

const {roof:h,door,side,horse}=stop;
const colors=[0x743725,0x315954,0x5a4232];
const back=-2.906,porch=1.427,end=5.063;
const mid=(porch+back)/2;
const plaqueZ=porch+.242;
const nameY=h-.723;

function entry(m,style){
  const tone=colors[style];
  m.wall({x:door,z:porch,w:end-side,h,open:true,trim:tone});
  m.box(ink,door,nameY,plaqueZ,2.237,.614,.103);
  m.solid(door,nameY-.307,plaqueZ,2.237,.614,.103,'plaque');
  if(!m.near)return;
  for(const s of signs){
    m.box(oak,door+s*.762,h-.338,porch+.142,.087,.319,.139);
    m.box(0x875730,door,nameY+.276*s,plaqueZ+.034,2.244,.049,.064);
    m.box(brass,door+1.067*s,nameY,plaqueZ+.038,.032,.542,.041,METAL);
    m.box(tone,door+2.63*s,h-.634,porch-.022,2.46,.085,.122,PAINT);
    for(let i=-5;i<=5;i++){
      const x=door+2.63*s+.198*i;
      m.box(cedar,x,h-.469,porch-.01,.032,.326,.043);
      if(i%2)m.box(oak,x,h-.512,porch+.011,.189,.032,.038);
    }
    const x=door+s*1.312;
    m.box(ink,x,h-.298,porch+.406,.152,.107,.814);
    m.light(x,h-.747,porch+.674,.193);
  }
  // Across the open hall a pair of knee braces locks each bent to its
  // front and rear columns. Keep the aisle between them clear.
  for(const x of [side,door-1.315,door+1.315,end]){
    m.box(gum,x,h-.164,mid,.177,.204,porch-back+.171);
    for(const s of signs){
      const z=mid+s*(porch-back)/2;
      m.strut([x,h-.855,z],[x,h-.154,z-s*.625],.093,.118,cedar);
    }
  }
}

// The screens face into the tea room. The rear elevations use the same
// bay spacing, without placing a second layer of plaster in the room.
function walls(m,style){
  const tone=[0xc1ad8d,0xd2c3a7,0xbda587][style];
  const trim=colors[style];
  const w=end-side,d=porch-back;
  m.wall({x:door,z:back,w,h,turn:PI,tone,trim});
  m.solid(door,0,back+.085,w,h,.294);
  for(const s of signs){
    const x=door+w/2*s;
    m.wall({x,z:mid,w:d,h,turn:half*s,bays:2,tone,trim});
    m.solid(x-s*.077,0,mid,.292,h,d);
  }
  if(!m.near)return;
  m.frame(door,0,back+.217);
  for(let i=-1;i<=1;i++){
    if(i>=0)m.screen(i*w/3,1.817,.008,1.966,1.439,i?0x997c55:0x8d7858);
    m.box(cedar,i*w/3,.817,0,w/3,.085,.064);
    if(i<1)m.box(gum,(i+.5)*w/3,h/2,.011,.139,h,.133);
  }
  m.reset();
  for(const s of signs){
    m.frame(door+s*(w/2-.221),0,mid,-half*s);
    for(const t of signs)m.screen(t*d*.251,1.799,.006,1.51,1.445,0x9c7f55);
    m.box(cedar,0,h/2,.032,.137,h,.153);
    m.box(gum,0,.827,0,d,.108,.066);
    m.reset();
  }
  m.light(door,h-.613,mid,.18);
  m.box(ink,door,h-.142,mid,.089,.288,.093);
}

function stable(m){
  const edge=-5.076;
  for(const z of [back,porch]){
    m.post(edge,z,0,h-.136,.119,gum);
    m.box(cedar,horse,h-.172,z,side-edge+.198,.207,.168);
    m.bracket(edge,h-.363,z);
  }
  m.box(gum,edge,h-.151,mid,.181,.232,porch-back+.224);
  for(const [x,z,w,turn] of [[horse,back,side-edge,0],[edge,mid,porch-back,half]]){
    m.frame(x,0,z,turn);
    m.rail(0,0,0,w,gum,1.025);
    if(m.near){
      for(const s of signs)m.strut([s*(w/2-.03),h-.911,0],[s*(w/2-.665),h-.194,0],.096,.126,oak);
    }
    m.reset();
  }
  horseBay(m);
  m.solid(horse,0,-2.197,1.742,.822,.952,'fodder');
}

export function relayHouse(style,near){
  const m=joinery(near);
  const {front,back,width}=stop;
  m.dais(0,0,(front+back)/2,width,front-back);
  m.solid(0,-2.114,(front+back)/2,width,2.104,front-back,'plinth');
  // The pennant is in front of the eaves. Its base, like the porch
  // columns, participates in walking and camera contacts.
  m.solid(4.825,0,2.369,.16,5.364,.16,'post');
  m.box(ash,4.825,.169,2.369,.331,.338,.336,STONE);
  walls(m,style);
  entry(m,style);
  stable(m);
  teaStand(m,style);
  m.roof(0,h,mid,11.843,5.794,style===2?1.434:1.683,{
    gable:style===1,tone:[slate,0x474949,0x4d5551][style],trim:0x404645,
  });
  return {geometry:m.finish(),...m.site};
}

export function relaySteps(n,near){
  const m=joinery(near);
  const {front,run,rise,stepW}=stop;
  for(let i=1;i<=n;i++){
    const v=front+run*(i-.5),y=-i*rise;
    m.floor(door,y,v,stepW,run);
    m.box(i%2?ash:0x8c8573,door,y-.314,v,stepW,.628,run-.003,STONE);
    m.solid(door,y-.63,v,stepW,.621,run,'step');
    if(near)m.box(0x756c59,door,y-.059,v+.161,stepW+.014,.048,.036,STONE);
  }
  if(near)for(const s of signs){
    const x=door+s*(stepW/2+.045);
    m.strut([x,-.001,front],[x,-rise*n,front+n*run],.138,.159,ash,STONE);
  }
  return {geometry:m.finish(),...m.site};
}

// A free-standing signal lantern has no masonry island underneath. The
// lashings, spray bands, cross-braces and ladder all sit on the same piles.
export function channelLight(near){
  const m=joinery(near);
  const y=2.801;
  for(const x of signs)for(const z of signs)pile(m,x*.583,z*.583,y+.055,.104,true);
  m.solid(0,-.838,0,1.38,3.593,1.38,'piling');
  boardwalk(m,0,y,0,1.598,1.598,7);
  m.box(ink,0,y+.133,0,1.248,.266,1.248);
  m.box(0xb75b22,0,y+.867,0,.888,1.142,.888,LIGHT);
  m.source(0,y+.867,0,.54);
  m.solid(0,y,0,1.246,1.641,1.246,'lamp');
  for(let i=0;i<4;i++){
    m.frame(0,0,0,i*half);
    m.box(ink,0,2.451,.581,1.495,.141,.154);
    m.box(cedar,-.542,y+.887,.537,.13,1.568,.134);
    m.box(gum,0,y+1.519,.53,1.153,.139,.185);
    if(near){
      for(const s of signs){
        m.strut([s*.578,.363,.566+s*.065],[-s*.578,2.417,.566+s*.065],.092,.101,s>0?cedar:gum);
        m.box(brass,0,y+.87+s*.519,.465,.912,.043,.059,METAL);
        m.box(ink,s*.278,y+.894,.481,.042,1.138,.052);
      }
      m.box(ink,0,y+.875,.475,.947,.038,.053);
      m.box(0xe39736,0,y+.881,.494,.268,.268,.022,LIGHT,0,0,.7854);
      m.box(brass,0,y+.881,.513,.177,.177,.026,METAL,0,0,.7854);
    }
    m.reset();
  }
  if(near){
    for(const s of signs)m.box(cedar,s*.271,1.534,.782,.078,2.574,.073);
    for(let i=0;i<7;i++)m.box(oak,0,.46+.346*i,.806,.589,.059,.056);
  }
  m.roof(0,y+1.611,0,2.396,2.27,.863,{tone:0x414d47,trim:0x393731});
  return {geometry:m.finish(),...m.site};
}

function prefab(p){
  if(p.index!=null)return {
    prefix:'river-beacon',label:'river-beacon-'+p.index,
    draw(p,group,place){place('channel-light',channelLight);},
  };
  const style=p.seed%3;
  return {
    prefix:'post-station',label:p.id,
    draw(p,group,place){
      place('tea-house-'+style,n=>relayHouse(style,n),0,p.y);
      if(p.steps)place('approach-'+p.steps,n=>relaySteps(p.steps,n),0,p.y);
    },
  };
}

const names=['溪雲驛','松溪驛','臨江驛','青嶺驛','白沙驛','石泉驛','南坡驛','雲津驛'];
export function relayBuildings(transport,colliders,lighting,materials){
  const {postStations:posts,riverBeacons}=transport;
  const group=timberSites('song-relay-buildings',[...posts,...riverBeacons],colliders,lighting,prefab,materials);
  const titles=posts.map(p=>names[p.seed%names.length]);
  const sign=paintedSigns(titles,posts.map((_,i)=>i),2.069,.491,lighting,'courier');
  if(sign)copies(group.root,sign.name,sign.geometry,sign.material,posts.map(p=>{
    const {x,z}=quayPoint(p,door,plaqueZ+.054);
    return [x,p.y+nameY,z,p.yaw];
  }),false);
  return group;
}
