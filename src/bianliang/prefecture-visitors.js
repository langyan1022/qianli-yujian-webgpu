import {courtRoute,courtRoster,roundCircuit} from './court-procession.js';
import {streetCircuits} from './prefecture-deliveries.js';
import {prefecture as f,notice,hearing} from './prefecture-plan.js';

const {sin,PI,abs}=Math;
const neighbours=['merchant','scholar','townsfolk','lady','townsfolk','scholar','merchant','lady'];
const robes=[0x466055,0x95734c,0x813f2e,0x694741,0x2d5759,0x42505c,0x983f36,0x786544];
const clients=hour=>hour<6.46||hour>=18.72?-1:hour<7.217?1:hour<12?3:hour<13.6?1:hour<17.57?3:1;
const duty=hour=>hour<5.7||hour>=20.41?0:hour<8.2?2:hour<17.754?3:1;

function stop(r,far,x,z,seconds){
  const length=abs(r.south-r.north);
  const arc=.25*(r.poly.totalLen-2*length);
  const at=far?length+arc:r.poly.totalLen-arc;
  r.watch={at,x,z,seconds};
  r.assembly=(i,n)=>(at+i*r.poly.totalLen/n)%r.poly.totalLen;
  return r;
}

export function prefectureRoutes(){
  const routes=[];
  function add(route,staff=false){
    route.shift=staff?duty:clients;
    route.office=staff;
    routes.push(route);
  }
  const a=f.z+36.989,b=f.z-8.533;
  const publicWay=courtRoute('court-petition',f.x,1,a,b,[
    [0,2.068,a],[0,1.351,f.z+30.568],[0,.86,f.z+21.86],[0,.86,f.z+2.4],[0,.754,b],
  ],9,1.012);
  add(stop(publicWay,true,f.x,f.z+f.hallZ-1.52,2.841));

  const read=courtRoute('court-bulletins',notice.x,1,f.z+37.16,f.z+30.282,
    [[0,.786,f.z+37.16],[0,.786,f.z+30.282]],3,.809);
  add(stop(read,true,notice.x,notice.z,3.834));
  const south=f.z+36.466,east=hearing.x+6.226,west=hearing.x-6.872;
  const listen=courtRoute('court-listeners',south,1,east,west,[[0,.71,east],[0,.71,west]],4,.852,true);
  listen.watch={at:east-hearing.x,x:hearing.x,z:hearing.z,seconds:1.746};
  add(listen);
  for(const side of [-1,1]){
    const far=f.x+side*18.416,near=f.x+side*5.186;
    const [v,u]=side<0?[near,far]:[far,near];
    const z=f.z+f.sideZ;
    const r=courtRoute('court-files',z,side,v,u,[[0,.627,v],[0,.627,u]],3,.901,true);
    add(stop(r,side<0,f.x+side*f.sideX,z+side*5.063,2.497));
    const [q,p]=side<0?[f.x-4.221,f.x-13.34]:[f.x+13.34,f.x+4.221];
    add(courtRoute('court-wait',f.z+16.258,1,q,p,[[0,.768,q],[0,.768,p]],3,.684,true));
  }
  // Both returns are too narrow to pass abreast. Use a single loop with
  // one-way traffic by the steps, crossing the rear court above the stairs.
  const x=13.384,north=-20.571;
  const corners=[[x,2.916],[x,north],[-x,north],[-x,2.916]];
  const poly=roundCircuit(corners.map(([x,z])=>[x+f.x,z+f.z]),.827);
  add({id:'court-dispatch',poly,count:7,pace:1.161},true);
  return routes.concat(streetCircuits());
}

export function prefectureVisitors(small){
  const people=courtRoster(small,prefectureRoutes());
  for(const [i,p] of people.entries()){
    const phase=i*2.39996;
    const clerk=p.court.office;
    p.role=clerk?'courtClerk':neighbours[i%neighbours.length];
    p.scale=1.284+.044*sin(phase);
    p.phase=phase%(2*PI);
    p.tint=robes[clerk?i%2?5:4:i%robes.length];
    p.carryLantern=clerk&&i%2===0;
  }
  return people;
}
