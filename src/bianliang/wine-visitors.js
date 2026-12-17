import {courtRoster,courtRoute,roundCircuit} from './court-procession.js';
import {wineCourt as f,lodges,wineDeckAt} from './fanlou-plan.js';

const {PI,sin}=Math;
const robes=[0x9b4435,0x305955,0x967454,0x625556,0xae863f,0x3f555d,0x645042,0x954e41];
const roles=['lady','scholar','merchant','lady','townsfolk','scholar','merchant','townsfolk','merchant'];
const deck=(x,z)=>wineDeckAt(x,z,f.base+f.second+1.3);
export function wineHour(hour){
  return hour<6||hour>=23.5?-1:hour<8.8?0:hour<10.8?1:hour<14.2?3:
    hour<16.8?2:hour<21.4?3:hour<22.35?2:1;
}

// Round the turns *inside* the galleries. At a three-way landing the
// outbound lane takes the first turn, the returning lane the second.
// The two files never weave through one another at the head of the stairs.
function gallery(side){
  const {branch:x,offset:z}=f;
  const [hall,wing]=lodges;
  const u=(wing.u+wing.roomX)/2,v=(wing.v+wing.roomZ)/2;
  const start=(hall.u+hall.roomX)/2;
  const lane=.621;
  const corners=[[start,lane],[start,-lane],[x-lane,-lane],[x-lane,-z+v],
    [x-u,-z+v],[x-u,-z-v],[x+u,-z-v],[x+u,-z+v],[x+lane,-z+v],
    [x+lane,z-v],[x+u,z-v],[x+u,z+v],[x-u,z+v],[x-u,z-v],[x-lane,z-v],[x-lane,lane]];
  const poly=roundCircuit(corners.map(([a,b])=>[f.x+side*a,f.z+b]));
  return {id:'wine-gallery',poly,count:15,pace:side<0?.846:.894,floor:deck,
    watch:{at:0,x:f.x,z:f.z,seconds:2.161}};
}

export function wineRoutes(){
  const routes=[];
  for(const s of [-1,1]){
    routes.push(gallery(s));
    const a=f.z+61.19,b=f.z+11.122;
    const arrival=courtRoute('wine-door',f.x,s,a,b,
      [[3.15,.762,a],[1.28,.619,f.z+49.78],[1.28,.619,b]],10,s<0?.978:1.043);
    routes.push(arrival);
    const market=courtRoute('wine-stalls',f.x+s*10.673,s,f.z+45.277,f.z+19.733,[
      [0,.718,f.z+45.277],[0,.718,f.z+19.733],
    ],7,s<0?.748:.822);
    market.watch={at:market.poly.totalLen*.5+6.327,x:f.x+s*15.486,z:f.z+25.342,seconds:2.076};
    routes.push(market);
    const lodge=courtRoute('wine-lodge',f.x+s*f.branch,s,f.z+49.131,f.z+35.854,
      [[0,.681,f.z+49.131],[0,.681,f.z+35.854]],4,.847);
    routes.push(lodge);
    routes.push(courtRoute('wine-service',f.x+s*19.123,s,f.z+15.44,f.z-30.011,
      [[0,.637,f.z+15.44],[0,.637,f.z-30.011]],5,.994));
  }
  const porch=courtRoute('wine-veranda',f.z+10.626,1,f.x+9.794,f.x-9.794,[
    [0,.534,f.x+9.794],[0,.534,f.x-9.794],
  ],5,.722,true);
  porch.floor=deck;
  porch.watch={at:porch.poly.totalLen*.5+9.794,x:f.x,z:f.z+42,seconds:3.289};
  routes.push(porch);
  for(const route of routes)route.shift=wineHour;
  return routes;
}

export function wineVisitors(small){
  const guests=courtRoster(small,wineRoutes());
  for(const [i,p] of guests.entries()){
    const t=i*2.39996;
    p.role=roles[i%roles.length];
    p.scale=1.277+sin(t)*.047;
    p.phase=t%(PI*2);
    p.tint=robes[i%robes.length];
    p.carryLantern=i%4===0;
  }
  return guests;
}
