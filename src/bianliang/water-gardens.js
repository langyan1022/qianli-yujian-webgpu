import {DITCH_SPANS,DITCH_CROSSINGS} from './bridge-profile.js';

// Shared by the carp and lotus beds. A lake ellipse is just a search
// area. Only samples on the actual wetted mesh can be occupied.
export const lakes=[
  [-165,-468,92,30,185], [-230,-648,74,50,185],
  [265,-692,38,20,90], [268,-596,48,34,135], [268,-474,50,26,120],
  [755,-1040,60,64,165], [-1710,385,140,88,240], [-1690,700,112,100,180],
];
export const canals=[
  ['z',530,-64,512,4.28,2.94,[42,62,110,222,295,350,472]],
  ['z',-560,10,368,4.05,2.94,[85,105,229,290]],
  ['x',985,-492,-44,4.05,2.94,[-310,-295,-160,-120]],
  ['x',985,44,500,4.05,2.94,[165,285,325]],
  ['z',-214,-445,111,2.63,3.68,[-420,-310,-162,-90,-18,58]],
  ['x',112,-213,185,2.73,3.68,[-150,-48,0,48,150]],
];
export const avenueGaps=[...DITCH_CROSSINGS,[740,10]];

// Reserve the entire length of a fish's path on either side of each
// landing. Intervals are closed, so a span can't cross a bridge corner.
function openings(a,b,gaps){
  let start=a;
  const out=[];
  for(const [x,half] of [...gaps].sort((p,q)=>p[0]-q[0])){
    if(x+half<=start||x-half>=b)continue;
    if(x-half>start)out.push([start,x-half]);
    start=Math.max(start,x+half);
  }
  if(start<b)out.push([start,b]);
  return out;
}
export const ditchOpenings=DITCH_SPANS.flatMap(([a,b])=>openings(a,b,avenueGaps));
export const channelOpenings=canals.map(([,,a,b,,,crossings])=>
  openings(a,b,crossings.map(x=>[x,6.65])));
