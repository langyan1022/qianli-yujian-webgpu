import {stairCuts} from './fanlou-plan.js';

export const musicCourt={x:335,y:2.6,z:-10,stageZ:-4,stageFloor:3.94,ground:.14};
export const gallery={axis:40.5,z:-6,halfWidth:23.4,halfDepth:6.2,
  lower:.72,upper:6.52,balcony:5.368,wing:22.935,landing:2.344,back:51.141,
  stair:49.466,rail:1.441};
// Leave the north-south gangway open while both ensembles perform.
export const pondBand=[
  [-4.689,-4.517,.614,'zheng','woman-tan',0],
  [-1.958,-5.671,.267,'pipa','woman',1],
  [1.935,-5.716,-.259,'flute','woman-tan',4],
  [4.727,-4.637,-.712,'drum','commoner',2],
].map(([x,z,yaw,kind,role,color])=>({x:musicCourt.x+x,z:musicCourt.stageZ+z,
  y:musicCourt.stageFloor,yaw,kind,role,color}));
export const hallRacks=[-1,1].map(s=>({
  u:s*6.487,v:-5.701,yaw:-s*.776,kind:s===-1?'bell':'stone',strike:1.316,
}));
const {x:cx,y}=musicCourt,g=gallery;
const stair=(high,count,tread,rest=0)=>({
  ...stairCuts(high,musicCourt.ground,count,tread,rest),base:y,yard:musicCourt.ground,name:'music-stair',
});
export const frontSteps=stair(g.lower,4,.361);
export const loftStairs=stair(g.upper,42,.307,1.251);

// The gallery above the rehearsal rooms must not catch someone walking
// on the ground floor or looking for the ground from flight.
export function musicDeckAt(x,z,foot){
  const top=y+g.upper;
  if(!Number.isFinite(foot)||foot<top-.441)return null;
  const u=Math.abs(z-g.z),v=Math.abs(x-cx);
  if(v<g.axis-g.balcony-.04||v>g.back+.04)return null;
  if(u<=g.wing+.04&&v<g.axis+g.balcony+.04)return top;
  if(u<=g.landing+.039&&v>=g.axis)return top;
  return null;
}
