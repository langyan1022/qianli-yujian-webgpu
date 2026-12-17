import {swimmingFamily} from '../world/pond-family.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {ponds,shoreDistance} from './lake-shores.js';
import {dock,landingSites} from './harbor-plan.js';
import {openBank} from './garden-reeds.js';
import {raceBoat,pleasureBoats,onWesternPlatform} from './western-lakes.js';

const {PI,sin,cos,abs,hypot,atan2,min,max}=Math,turn=2*PI;
const channels=[raceBoat(0),raceBoat(1),...pleasureBoats];
export function boatsClear(x,z,r){
  // The smaller axis gives a conservative lower bound on distance
  // to a race lane. Include the oar sweep and the turn at either end.
  return channels.every(({cx,cz,rx,rz})=>{
    const distance=abs(hypot((x-cx)/rx,(z-cz)/rz)-1)*min(rx,rz);
    return distance>r+3.382;
  });
}

export function waterHabitat(ground,surface,preview=false,planting=null){
  const sites=[],waders=[];
  const random=createSeededRng(3770916);
  const level=ground.meshGroundAt;
  // The habitat is planned before the visible quays are built. Project the
  // whole swimming circle into each quay's frame, including the moored hull.
  const landings=preview?[]:landingSites(ground);
  const alongside=(x,z,r)=>landings.some(({ox,oz,c,s})=>{
    const u=(x-ox)*c-(z-oz)*s,v=(x-ox)*s+(z-oz)*c;
    return hypot(max(0,abs(u)-dock.length*.5),max(0,-v,v-dock.vesselZ-dock.beam*.5))<r+.816;
  });
  const wet=(u,v,depth)=>ground.isWater(u,v,0)&&level(u,v)<depth&&
    surface(u,v)<.06&&!onWesternPlatform(u,v);
  function reserve(x,z,r,name,river=false){
    if(!wet(x,z,-.38)||!openBank(x,z,r)||!boatsClear(x,z,r))return false;
    if(sites.some(s=>hypot(s.x-x,s.z-z)<s.limit+r+4.33))return false;
    if(river?alongside(x,z,r):shoreDistance(x,z)>-r-1.35)return false;
    for(let i=0;i<24;i++)for(const radius of [r*.58,r+.63]){
      const a=i*turn/24,u=x+radius*cos(a),v=z+radius*sin(a);
      if(!wet(u,v,-.226)||!openBank(u,v,.57))return false;
    }
    const seed=33626+sites.length*13;
    sites.push({x,z,limit:r,water:0,name,family:swimmingFamily({seed,x,z,water:0,limit:r})});
    return true;
  }
  const lakeCounts=[4,4,6,4,9,7];
  // Select the clear edge of each bay. The bird is oriented along the
  // steepest descent, so its two feet span the shoreline tangent.
  function shallows(x,z,pond){
    if(!openBank(x,z,1)||!boatsClear(x,z,.92))return false;
    if(pond>=4&&x> -1485||planting?.underCover(x,z,.491))return false;
    const h=level(x,z);
    if(h>-.058||h<-.199||!wet(x,z,-.05))return false;
    if(waders.some(w=>hypot(w.x-x,w.z-z)<2.735))return false;
    if(sites.some(s=>hypot(s.x-x,s.z-z)<s.limit+1.071))return false;
    const dx=level(x-.17,z)-level(x+.17,z),dz=level(x,z-.17)-level(x,z+.17);
    const yaw=atan2(dx,dz),c=cos(yaw),s=sin(yaw),size=.915+.12*random();
    if(planting?.underCover(x+s*.31,z+c*.31,.403))return false;
    const left=level(x-c*.043*size,z+s*.043*size),right=level(x+c*.043*size,z-s*.043*size);
    if(abs(left-right)>.019||level(x+s*.48,z+c*.48)>h-.076)return false;
    waders.push({x,y:(left+right)*.5,z,yaw,size,phase:turn*random(),pond});
    return true;
  }
  for(const [i,p] of ponds.entries()){
    const [x0,z0,x1,z1]=p.box;
    const target=preview?Math.ceil(lakeCounts[i]/2):lakeCounts[i];
    for(let j=0,n=0;j<960&&n<target;j++){
      const x=x0+(x1-x0)*random(),z=z0+(z1-z0)*random();
      if(p(x,z)&&reserve(x,z,2.116+random()*2.115,i))n++;
    }
    for(let j=0,n=0;j<5000&&n<target*2+(preview?0:3);j++){
      let x=x0+(x1-x0)*random(),z=z0+(z1-z0)*random();
      if(abs(p.margin(x,z))>3.9)continue;
      const d=shoreDistance(x,z);
      const a=atan2(shoreDistance(x+.23,z)-d,shoreDistance(x,z+.23)-d);
      const s=sin(a),c=cos(a);
      let lo=-5.5,hi=5.5;
      const at=q=>level(x+q*s,z+q*c);
      const depth=-.081-.097*random();
      if(at(lo)>=depth||at(hi)<=depth)continue;
      for(let k=0;k<10;k++){
        const q=(lo+hi)*.5;
        if(at(q)>depth)hi=q;
        else lo=q;
      }
      x+=s*lo;z+=c*lo;
      if(shallows(x,z,i))n++;
    }
  }
  // Stone quays have no mudflat. Allow ducks in the quieter margins
  // along the river but keep the egrets in the garden shallows.
  for(const [name,from,to,channel,width,target] of [
    ['bian',-1770,1885,ground.bianRiverCenterZ,ground.bianRiverHalfWAt,13],
    ['cai',-390,396,()=>860,()=>17.5,5],
    ['wuzhang',-1580,741,ground.wuzhangNorthCenterZ,()=>17.5,6],
    ['jinshui',-1964,-928,ground.jinshuiWestCenterZ,()=>16.5,4],
  ]){
    for(let j=0,n=0;j<211&&n<(preview?target/2:target);j++){
      const x=from+(to-from)*random();
      const r=2.016+.672*random();
      const z=channel(x)+(random()<.5?-1:1)*(width(x)-5.748);
      if(reserve(x,z,r,name,true))n++;
    }
  }
  return {sites,waders};
}
