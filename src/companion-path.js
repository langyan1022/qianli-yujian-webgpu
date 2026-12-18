import {Vector3,MathUtils} from 'three/webgpu';
import {clipBoom} from './world/hero-clearance.js';
import {home} from './world/retreat-plan.js';

const {hypot,abs,cos,sin,PI}=Math;
const {clamp}=MathUtils;
const reach=new Vector3();

// The retreat's walkable centre lines. The spine goes from the landing to
// the hall. Two doglegs skirt the beds instead of cutting through them.
const routes={
  porch:[.44,1.98], gate:[.03,-4.012], steps:[.08,-1.773],
  garden:[2.668,-1.324], rose:[2.726,-5.354], east:[7.867,-2.348],
  counter:[8.274,2.127], kitchen:[11.417,2.652], meal:[10.366,3.178],
  terrace:[.59,3.529], tea:[2.285,3.772], strings:[-2.196,3.582],
  arbor:[-1.718,-4.989], shade:[-2.491,-3.371],
  west:[-7.772,-2.318],gallery:[-8.513,3.822],study:[-11.933,3.925],
  pier:[0,-11.974], landing:[0,-23.654], fishing:[.354,-24.86]
};
const lanes=[
  'pier gate steps porch terrace tea','terrace strings','steps garden east counter kitchen meal',
  'garden rose','gate arbor shade','pier landing fishing','steps west gallery study'
];
const paths=new Map(Object.keys(routes).map(k=>[k,[]]));
for(const lane of lanes){
  const row=lane.split(' ');
  for(let j=1;j<row.length;j++){
    paths.get(row[j-1]).push(row[j]);paths.get(row[j]).push(row[j-1]);
  }
}
export function atHome(id,target=new Vector3()){
  const [x,z]=routes[id];
  return target.set(home.x+x,home.y,home.z+z);
}
export function homeRoute(from,to){
  if(from===to)return [];
  const seen=new Set([from]);
  const q=[[from,[]]];
  for(const [current,path] of q){
    for(const adjacent of paths.get(current)){
      if(seen.has(adjacent))continue;
      if(adjacent===to)return [...path,to];
      seen.add(adjacent);
      q.push([adjacent,[...path,adjacent]]);
    }
  }
  return [];
}
export function nearestHomePoint(pos){
  let near,best=Infinity;
  for(const [id,[x,z]] of Object.entries(routes)){
    const d=(pos.x-x-home.x)**2+(pos.z-z-home.z)**2;
    if(d<best){near=id;best=d;}
  }
  return near;
}
export function nextRoom(hour,rain,snow){
  if(hour>=20||hour<5)return 'terrace';
  if(hour>=6&&hour<8||hour>=11.65&&hour<13.2||hour>=17.67&&hour<19.15)return 'kitchen';
  if(rain>.13||snow>.12)return 'tea';
  if(hour>=15&&hour<16)return 'landing';
  if(hour<9.8||hour>=16)return 'rose';
  return 'garden';
}
export const faces={garden:PI,rose:.34,kitchen:PI*.5,tea:0,strings:-.889,terrace:0,landing:-.56,
  shade:-1.607,meal:PI,fishing:-.41,gate:0};
export function turnTowards(a,b,k){
  const delta=Math.atan2(sin(b-a),cos(b-a));
  return a+clamp(delta,-k,k);
}

export function clears(sim,x,z,y,x2,z2,height){
  const h=Math.max(y,height);
  reach.set(x2,h+.934,z2);
  clipBoom(sim,x,h+.934,z,reach,.214);
  if(hypot(reach.x-x2,reach.z-z2)>.012)return false;
  reach.set(x2,h+.422,z2);
  clipBoom(sim,x,h+.422,z,reach,.178);
  return hypot(reach.x-x2,reach.z-z2)<.012;
}

// Use the same floor selection (including changes of level) as the walker.
// A narrow gate naturally separates hands, then releases the side position
// once the two bodies will fit again.
export function companionFooting(sim,surface,p,hand,previous,result,sideSign=1){
  const [x,y,z]=p.position;
  const c=cos(p.yaw),s=sin(p.yaw);
  const behind=hand?.022:.551;
  const width=hand?.752:.987;
  const candidates=[[width,behind],[.684,.368],[.426,.741],[.049,1.027],[-.643,.542],[-.92,.217],[.294,-.767]];
  const airborne=p.walkAirborne;
  for(const [side,back] of candidates){
    const u=x+sideSign*side*c-back*s,v=z+sideSign*side*s+back*c;
    const floor=airborne?y:surface(u,v,y);
    if(!Number.isFinite(floor)||abs(floor-y)>.438)continue;
    if(!clears(sim,x,z,y,u,v,floor))continue;
    if(sim.pointHitsCollider?.(u,floor+.713,v,.253)||sim.pointHitsCollider?.(u,floor+1.469,v,.206))continue;
    if(previous&&hypot(u-previous.x,v-previous.z)<2.63&&!clears(sim,previous.x,previous.z,previous.y,u,v,floor))continue;
    result.set(u,floor,v);
    return side===width&&hand&&abs(floor-y)<.217&&!airborne?'hold':'follow';
  }
  return 'wait';
}
