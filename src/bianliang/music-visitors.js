import {courtRoster,courtRoute} from './court-procession.js';
import {watchAt} from './academy-visitors.js';
import {gallery as g,musicCourt as court} from './music-plan.js';

const roles=['scholar','lady','merchant','lady','townsfolk','lady','scholar','child'];

// Retain the street population budget. Guests enter the two floors on
// separate, rounded circuits. Only the file next to the open side pauses
// for a phrase. Everyone on one loop advances by the same musical time.
export function musicVisitors(side,count){
  const upper=Math.max(1,Math.floor(.41*count));
  const routes=[false,true].map(top=>{
    const height=top?g.upper:g.lower,axis=g.axis-(top?1.91:2.52);
    const south=g.z+20.895,north=g.z-20.895,r=.463;
    const route=courtRoute(top?'music-loft':'music-porch',court.x,side,south,north,
      [[axis,r,south],[axis,r,north]],top?upper:count-upper,top?.813:.921);
    route.floor=()=>court.y+height;
    route.shift=opening;
    route.music=true;
    return watchAt(route,south-(top?-1.64:-13.5),court.x,court.stageZ,top?5.18:3.87);
  });
  return courtRoster(false,routes).map((p,i)=>({
    ...p,role:roles[(i+(side>0?1:4))%roles.length],socialClass:i%2?'scholar':'lady',
  }));
}

const robe=[0x96664a,0x347568,0x697176,0xab6e56,0x677b61,0x924440,0x435769];
function opening(hour){
  if(hour<6.67||hour>23.58)return -1;
  if(hour<7.41||hour>23.17)return 0;
  if(hour<8.7||hour>22.42)return 1;
  return hour>14.173&&hour<16.331?2:3;
}

export function pondVisitors(small=false){
  const routes=[];
  for(const s of [-1,1]){
    const gate=courtRoute('music-arrival',court.x,s,38.71,12.281,
      [[2.313,.649,38.71],[2.187,.679,29.537],[2.832,.661,12.281]],9,s<0?1.119:1.053);
    watchAt(gate,25.275,court.x,court.stageZ,3.441);
    const bank=courtRoute('music-water',court.x,s,16.525,-20.337,
      [[17.217,.68,16.525],[17.187,.671,7.832],[17.316,.704,-9.343],[17.059,.641,-20.337]],12,s<0?.886:.937);
    watchAt(bank,s<0?18.134:22.088,court.x,court.stageZ,4.275);
    const stroll=courtRoute('music-flowers',court.x,s,39.26,19.388,
      [[8.729,.711,39.26],[8.727,.689,29.606],[15.111,.692,19.388]],6,s<0?.823:.928);
    watchAt(stroll,stroll.poly.totalLen*.5,court.x+s*23.5,15,3.257);
    routes.push(gate,bank,stroll);
  }
  for(const route of routes){
    route.shift=opening;
    route.music=true;
  }
  return courtRoster(small,routes).map((p,i)=>{
    const t=(i+.51)*2.39996;
    const role=roles[(i+Math.floor(i/7))%roles.length];
    return {...p,role,scale:(role==='child'?1.155:1.291)+.044*Math.sin(t),
      phase:t%(2*Math.PI),tint:robe[i%robe.length],carryLantern:i%5===1};
  });
}
