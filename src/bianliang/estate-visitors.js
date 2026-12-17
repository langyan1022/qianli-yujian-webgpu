import {compileArcPolyline} from '../bianliang-traffic-graph.js';
import {courtRoute,courtRoster,roundCircuit} from './court-procession.js';
import {watchAt} from './academy-visitors.js';
import {residence as g,atEstate,estates,estateDeckAt} from './estate-plan.js';

const {axis,centre,rear,water}=g;
const roles=['lady','townsfolk','lady','scholar','merchant','child','townsfolk','scholar'];
const clothes=[0x58705c,0x817055,0x8d4e3a,0x4b5a57,0x5f4544,0xa28148,0x6f5d42];
const upper=(x,z)=>estateDeckAt(x,z,g.base+g.high);

function guests(site){
  const routes=[];
  function returnWalk(name,offset,a,b,r,n,pace,look,east=false){
    const path=courtRoute(name,offset,1,a,b,[[0,r,a],[0,r,b]],n,pace,east);
    const [x,z,seconds,stop]=look;
    watchAt(path,stop??Math.abs(a-b)+Math.PI*.5*r,x,z,seconds);
    routes.push(path);
    return path;
  }
  returnWalk('call',axis,31.398,-21.153,.636,site.style===1?6:4,1.051,
    [axis+site.side*4.427,rear+.393,4.113]);
  returnWalk('arrival',20.578,27.533,-23.452,.477,3,.964,[axis,g.front,2.741],true);
  returnWalk('carp',water,39.254,.353,.497,site.variant===1?5:4,.876,
    [site.u,water-6.719,4.23,39.254-site.u],true);
  const u=axis-g.ascent;
  const stairs=returnWalk('visit',u,-6.724,rear,.544,2,.754,[axis,rear,2.853]);
  stairs.floor=upper;
  // Upstairs, follow all four sides of the open gallery. The main axis
  // remains usable below, even when a guest is directly over the door.
  const a=axis-9.37,b=axis+9.37,c=rear+4.209,d=rear-4.209;
  const balcony={id:'balcony',count:3,pace:.807,floor:upper,
    poly:roundCircuit([[a,c],[b,c],[b,d],[a,d]],.754)};
  watchAt(balcony,9.464,axis,centre,5.779);
  routes.push(balcony);
  for(const [i,line] of routes.entries()){
    line.site=site;
    line.paceClass='scholar';
    line.shift=h=>{
      const early=5.231+site.variant*.386,late=20.146+site.style*.545;
      if(h<early||h>late)return i===0&&site.variant!==0?0:-1;
      if(h<7.441||h>late-1.791)return i===1||i===2?1:0;
      return h>12.449&&h<14.38?2:3;
    };
    const xy=([u,v])=>{
      const {x,z}=atEstate(site,u,v);
      return [x,z];
    };
    line.poly=compileArcPolyline(line.poly.points.map(xy));
    const w=line.watch;
    [w.x,w.z]=xy([w.x,w.z]);
    const len=line.poly.totalLen;
    const offset=(site.i*.382+i*.713)%1;
    line.assembly=(j,n)=>(w.at+len*(j+offset)/n)%len;
  }
  return routes;
}

// A caller on the axis has priority. Before leaving the cross lane,
// compare the two times of arrival, including the return file. Start
// braking ahead of the first track, where both directions are visible.
function crossCourt(site,callers){
  const origin=site.x+axis*site.sign;
  return p=>{
    const d=(origin-p.curX)*p.ux;
    if(d<.227||d>4.426)return 1;
    for(const other of callers){
      if(other.offStreet)continue;
      const target=(other.curX-p.curX)*p.ux;
      const lead=(p.curZ-other.curZ)*other.uz;
      if(lead<-.839||lead>7.719)continue;
      const diff=lead/other.court.pace-target/p.court.pace;
      if(diff>1.323||diff< -1.374)continue;
      const t=Math.max(0,Math.min(1,(d-1.584)/.874));
      return t<.214?0:t*t*(3-2*t);
    }
    return 1;
  };
}

export function estateVisitors(small=false){
  const routes=estates.flatMap(guests);
  const people=courtRoster(small,routes).map((p,i)=>{
    const role=roles[(i+p.court.site.i)%roles.length];
    return {...p,role,tint:clothes[(i*3)%clothes.length],phase:i*2.573%(2*Math.PI),
      scale:(role==='child'?1.077:1.256)+.037*Math.cos(i*2.381),
      carryLantern:role!=='child'&&p.court.id!=='visit'&&(p.tier===0||i%5===4)};
  });
  for(const line of routes)if(line.id==='arrival'){
    line.giveWay=crossCourt(line.site,people.filter(p=>p.court.site===line.site&&p.court.id==='call'));
  }
  return people;
}
