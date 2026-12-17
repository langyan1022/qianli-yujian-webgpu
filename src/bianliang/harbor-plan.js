import { pushAlignedOrObbCollider } from '../song-metrics.js';

// Use the exact chords used to build the stone river wall. At a bend the
// simulated curve can be a hand's width away from the face of the masonry.
export const riverReach = Object.freeze({u0:-1860,u1:1960,segs:152});
export const caiReach=Object.freeze({u0:-475,u1:485,segs:40});
export const northReach=Object.freeze({u0:-1850,u1:840,segs:96});
export const dock=Object.freeze({
  rim:2.99, deck:1.076, length:21.6, depth:5.75,
  steps:11, run:3.41, stairX:3.48, clear:3.08,
  vesselZ:7.971, gangWidth:1.64, gangX:4.369, bridge:1.126, start:5.714, end:6.687,
  nearEdge:6.258, holdEnd:.816, stern:-8.96, bow:8.895, beam:3.51,
});
const {steps,run,rim,deck,stairX,clear,length,depth,vesselZ,gangWidth,gangX,bridge,holdEnd,beam}=dock;
export const riser=(rim-deck)/steps, tread=run/steps;
export const stage=r=>rim-riser*Math.max(0,Math.min(steps,Math.ceil(r/tread)));
const stops=[
  [71,-1,'freight','汴河米行',0x445e60],
  [70,1,'passage','金明客渡',0x993c29],
  [68,-1,'freight','永豐布莊',0x9e492e],
  [67,1,'passage','西水門渡',0x506779],
  [77,-1,'passage','東角樓渡',0x355964],
  [76,1,'freight','陳家茶棧',0x8b482d],
  [77,1,'passage','順風客渡',0x984b23],
  [80,-1,'freight','汴東貨行',0x495e7c],
  [67,-1,'freight','西市綢棧',0x3b6e68],
  [99,1,'passage','東關渡口',0x845e3b,'东角门'],
  [136,-1,'freight','虹橋酒棧',0x813522,'虹桥'],
  [143,1,'passage','城東客渡',0x48717b,'虹桥'],
  [11,1,'freight','惠民米行',0xa87d40,'蔡河',caiReach],
  [77,1,'freight','五丈麻行',0x596745,'五丈河',northReach],
];

// u follows the quay. v always points out from the stone lip towards the
// navigation channel. The same transform places stalls, feet and boats.
export function bankFrame(groundAt,segment,bank,reach=riverReach){
  const centre=reach===riverReach?groundAt.bianRiverCenterZ:reach===caiReach?()=>860:groundAt.wuzhangNorthCenterZ;
  const halfWidth=reach===riverReach?groundAt.bianRiverHalfWAt:()=>17.5;
  const interval=(reach.u1-reach.u0)/reach.segs;
  const a=reach.u0+segment*interval;
  const bankLine=x=>centre(x)+bank*(halfWidth(x)+1.5);
  const slope=bankLine(a+interval)-bankLine(a);
  const yaw=(bank===1?Math.PI:0)-Math.atan2(slope,interval);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const ox=a+.5*interval+s*1.75;
  const oz=bankLine(a)+slope*.5+c*1.75;
  const fromLocal=(u,v)=>[ox+u*c+v*s,oz-u*s+v*c];
  return {ox,oz,yaw,c,s,fromLocal,segment,bank,centre,halfWidth};
}

export function landingSites(groundAt){
  return stops.map(([segment,bank,kind,sign,dye,area='州桥',reach],id)=>
    ({...bankFrame(groundAt,segment,bank,reach),kind,sign,dye,id,area}));
}

// Limit rolling to under 1.5 degrees. The step across the gangboard then
// stays shorter than one riser even at the outer edge of the boat.
export function vesselMotion(site,time){
  const a=site.id*7.51+time*.761;
  const lift=.024*Math.sin(a)+.009*Math.sin(2.56*a);
  const roll=.014*Math.cos(1.51*a)+.006*Math.cos(3.21*a);
  const pitch=.0047*Math.cos(.91*a-.3);
  return {lift,roll,pitch};
}

export const vesselFloor=(site,u,v)=>{
  const {lift=0,pitch=0,roll=0}=site.motion||{};
  return deck+lift+Math.tan(pitch)*u/Math.cos(roll)-Math.tan(roll)*(v-vesselZ);
};

export function gangRise(site){
  return vesselFloor(site,gangX,dock.end)+.068-bridge;
}

export function restGangway(site,board){
  const rise=gangRise(site),span=dock.end-dock.start;
  board.position.set(gangX,bridge,dock.start);
  board.rotation.x=-Math.atan2(rise,span);
  board.scale.z=Math.hypot(span,rise)/span;
}
export function localSurface(site,u,v){
  if(Math.abs(u)>length*.5+.042||v< -3.49||v>vesselZ+beam*.5)return;
  if(v<=0)return rim;
  if(v<=run&&Math.abs(u-stairX)<=clear*.5+.225)return stage(v);
  if(v>=dock.start&&v<=dock.end&&Math.abs(u-gangX)<gangWidth*.5+.01)
    return bridge+gangRise(site)*(v-dock.start)/(dock.end-dock.start);
  if(v<=depth)return deck;
  if(u>holdEnd-.179&&u<6.877&&Math.abs(v-vesselZ)<beam*.5)return vesselFloor(site,u,v);
}

export function landingProfile(sites,x,z){

  for(const site of sites){
    const dx=x-site.ox,dz=z-site.oz;
    if(Math.abs(dx)>15||Math.abs(dz)>15)continue;
    const y=localSurface(site,site.c*dx-site.s*dz,site.s*dx+site.c*dz);
    if(y!=null)return {surfaceY:y+.018,isWalkWater:false,waterY:0,onDryBridgeOrArch:true};
  }
}

export const cargoRoute={left:-7.13,right:-.59,aisle:3.526,reach:.421,shelf:.849};
export function cargoTableCollider({ox,oz,yaw},colliders,lx){
  pushAlignedOrObbCollider(colliders,{ox,oz,yaw,lx,lz:cargoRoute.aisle,w:.672,d:.766,
    ly0:deck,h:cargoRoute.shelf+.348,tag:'quay-tally'});
}

export const lampsAt=[-9.79,.94,9.79];
export const fendersAt=[-9.56,-5.79,-.61,7.37,9.56];

export function landingColliders(site,colliders){
  const add=(lx,lz,w,d,ly0,h,tag)=>pushAlignedOrObbCollider(colliders,{
    ox:site.ox,oz:site.oz,yaw:site.yaw,lx,ly0,lz,w,h,d,tag:'quay-'+tag,
  });
  for(const side of [-1,1]){
    add(stairX+side*(clear*.5+.089),run*.5,.166,run+.134,deck,rim-deck+.849,'rail');
    const end=stairX+side*(clear*.5+.17);
    // The change of level at the rear is taller than a person.
    const edge=side*(length*.5-.089);
    add((edge+end)*.5,.004,Math.abs(end-edge),.117,deck,rim-deck+.842,'parapet');
    add(side*10.57,2.979,.124,5.432,deck,.874,'end');
    add(gangX+side*(gangWidth*.5+.056),6.059,.093,.733,deck,.817,'gang-rail');
    const gate=gangX+side*(gangWidth*.5+.105);
    const corner=side*(length*.5-.298);
    add((corner+gate)*.5,5.577,Math.abs(gate-corner),.13,deck,.909,'mooring');
    const point=side>0?6.777:holdEnd;
    add((gate+point)*.5,6.318,Math.abs(gate-point),.104,deck,.812,'gunwale');
  }
  for(const x of lampsAt)add(x,.717,.187,.184,deck,4.633,'lamp');
  for(const x of fendersAt)add(x,5.481,.337,.344,deck,.976,'post');
  add(-7.174,1.629,3.825,1.799,deck,1.164,'cargo');
  add(7.882,1.705,2.36,2.064,deck,1.438,'cargo');
  add(-2.988,1.215,4.11,.955,deck,1.065,'counter');
  add((holdEnd-8.805)/2,vesselZ,8.805+holdEnd,3.407,-.698,4.56,'hold');
  add(7.773,vesselZ,2.134,2.69,-.6,2.496,'stem');
  add(3.81,vesselZ+1.577,6.074,.171,deck,.945,'gunwale');
  for(const x of [2.59,5.985])add(x,vesselZ-1.536,.155,.153,deck,2.857,'canopy');
}
