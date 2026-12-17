import * as T from 'three/webgpu';
import {joinery} from '../world/landmark-joinery.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {stoneBorder,mound,humus} from './court-borders.js';
import {innerGardens} from './court-parcels.js';
import {pavementTop} from './creek-crossings.js';
import {markTree} from './ward-garden.js';

const {sin,cos,abs,min,max,hypot,floor,round,PI}=Math;
const greens=[0xb9d199,0xb8ce91,0xcace94,0xbfc37c,0xbcd8ae,0xf2f1d4];
const flower=[0xf1daba,0xd8d6ac,0xd4e5ac,0xf3e7cb,0xe2cbdb];
const stone=[0x766f5c,0x8c8877,0x857e6b,0x7b786e,0x918f81];
const earth=[0x575135,0x5a5239,0x605538,0x54482f];

function occupy(w,d,cut){
  const points=[];
  return (x,z,r,margin=r)=>{
    const a=w*.5-abs(x),b=d*.5-abs(z);
    if(min(a,b)<margin+.47||a+b<cut+margin*1.415+.657)return false;
    if(points.some(([u,v,s])=>(x-u)**2+(z-v)**2<(r+s)**2))return false;
    points.push([x,z,r]);
    return true;
  };
}

function plantParcel(ctx,stones,layers,stats,kind,x,z,w,d,base,seed){
  const {palaces,staticGroup}=ctx;
  const {grass,bamboo,shrub}=layers;
  const cane=kind==='bamboo',orchard=kind==='grove',quiet=kind==='green';
  const rng=createSeededRng(seed);
  const pick=list=>list[floor(rng()*list.length)];
  const cut=min(w,d)*(cane?.128:quiet?.177:.21+.094*rng());
  const available=occupy(w,d,cut);
  const height=mound(w,d,cut,seed);
  const mat=(u,v,offset,s,h,q)=>{
    const pose=new T.Matrix4().makeRotationY(rng()*PI*2);
    pose.scale(new T.Vector3(s,h,q));
    return pose.setPosition(x+u,base+height(u,v)+offset,z+v);
  };
  // Set the terrain and large plants together, retaining their real
  // heights for trunks and stones. Foliage goes through city-wide LODs.
  const m=joinery(true);
  stoneBorder(m,w,d,cut,rng);
  humus(m,w,d,cut,height,pick(earth));
  const horizontal=w>d;
  const len=max(w,d),breadth=min(w,d);
  const convert=(a,b)=>horizontal?[a,b]:[b,a];
  const treeCount=cane?0:orchard?max(3,round(w*d/54)):max(1,floor(len/6.27));
  const first=rng()<.5?-1:1;
  for(let i=0;i<treeCount;i++){
    const a=((i+.5)/treeCount-.5)*(len-1.656);
    const b=(i%2?-first:first)*(.069+.13*rng())*(breadth-1.739);
    const [u,v]=convert(a+.657*(rng()-.5),b);
    if(!available(u,v,1.741,1.077))continue;
    const s=(quiet?1.346:1.412)+rng()*(orchard?.844:.535);
    const form=quiet?pick(['broadleaf','broadleaf','ginkgo']):orchard?
      pick(['peach','apricot','apricot','broadleaf','willow']):pick(['broadleaf','peach','ginkgo']);
    const y=height(u,v);
    markTree(staticGroup,x+u,base+y-.125,z+v,s,false,form);
    m.solid(u,y-.257,v,s*.477,4.58,s*.477,'trunk');
    stats.trees++;
  }
  const number=quiet?2:orchard?5:cane?round(len/7):4;
  for(let i=0;i<number;i++){
    const pierced=i===0&&!cane&&!quiet&&min(w,d)>7.049&&seed%3!==0;
    const s=pierced?2.426+1.019*rng():.586+(cane||quiet?.602:1.027)*rng();
    const [u,v]=convert((rng()-.5)*(len-2.786),first*(rng()-.777)*(breadth-1.758));
    if(!available(u,v,s*.594,s*.76))continue;
    const h=pierced?s:s*(.52+.717*rng());
    const lift=pierced?h*.411:-.041;
    stones[pierced?'scholar':'ridge'].push([mat(u,v,lift,s*.89,h,s*.777),pick(stone)]);
    m.solid(u,.171,v,s*.873,h*(pierced?1.293:.756)+.154,s*.677,'rock');
    stats.stones++;
  }
  for(let i=0;i<(cane?len*1.46:orchard?6:3);i++){
    const [u,v]=convert((rng()-.5)*(len-1.839),(rng()-.5)*(breadth-1.849));
    const s=.814+.674*rng();
    if(!available(u,v,.598*s,.88*s))continue;
    bamboo[0].push(mat(u,v,-.061,s*.876,s*(.847+.461*rng()),s*.864));
    bamboo[1].push(pick(greens));
    stats.bamboo++;
  }
  // Low, interlocking groups follow the long edges. Density rolls off
  // towards the two ends rather than leaving a rectangular carpet.
  for(let i=0;i<floor(w*d*.714);i++){
    const [u,v]=convert((rng()-.5)*(len-1.314),(rng()-.5)*(breadth-1.377));
    const mass=.717*sin(.943*u+seed*.23)+.821*cos(.876*v-.579*u)+.37*sin(1.371*v);
    const woody=i<w*d*.147&&mass>-.4;
    const s=.813+.458*rng()+.11*mass;
    if(!available(u,v,(woody?.556:.215)*s,woody?.511:.17))continue;
    const layer=woody?shrub:grass;
    layer[0].push(mat(u,v,-.081*s,s,s*(.883+.42*rng()),s));
    layer[1].push(pick(woody?flower:greens));
    if(woody)stats.shrubs++;
    else stats.grass++;
  }
  const radius=hypot(w,d)*.5+1;
  palaces.landmark(x,base,z,0,radius,'palace-'+kind+'-border',()=>({
    geometry:m.finish(),site:m.site,plan:{x,z,w,d,kind,cut},
  }));
}

export function plantCourts(ctx,groundY){
  const stones={ridge:[],scholar:[]},shrub=[[],[]],grass=[[],[]],bamboo=[[],[]];
  const stats={trees:0,bamboo:0,shrubs:0,grass:0,stones:0};
  for(const kind of ['bamboo','rock','grove','green']){
    for(const [x,z,w,d] of innerGardens[kind]){
      const base=groundY+pavementTop(x,z);
      const seed=round(x*1148+z*719+1897919);
      plantParcel(ctx,stones,{shrub,grass,bamboo},stats,kind,x,z,w,d,base,seed);
    }
  }
  // Geometry and collision belong to the palace build, which finishes
  // before street plant instancing. Transfer only the prepared poses.
  const batch=(into,from)=>{
    for(let i=0;i<2;i++)into[i].push(...from[i]);
  };
  return {stats,plant(rocks,flowers,tufts,canes){
    for(const k of ['ridge','scholar'])rocks[k].push(...stones[k]);
    batch(flowers,shrub);
    batch(tufts,grass);
    batch(canes,bamboo);
  }};
}
