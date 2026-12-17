import {goldIsland,jadeIsland,islandDistance,dock} from './western-lakes.js';

// Positive distances lie on the bank. Pond edges, landing sites, water
// tests and the local terrain grid all use these same shore contours.
const {min,max,abs,hypot,atan2,sin,cos}=Math;
function join(a,b,k=6){
  const h=max(k-abs(a-b),0);
  return min(a,b)-h*h/(4*k);
}
function cove(x,z,cx,cz,w,d,seed,amp){
  const dx=x-cx,dz=z-cz;
  const a=dx/w,b=dz/d,r=Math.sqrt(a*a+b*b);
  let rim=1;
  if(amp){
    const t=atan2(dz,dx);
    rim+=amp*(.125*sin(2*t+seed)+.095*cos(3*t-.75*seed)
      +.055*sin(5*t+seed*1.35)+.032*cos(4*t-seed*.4));
  }
  // Local linear approximation measured in metres, independent of
  // the aspect ratio. Avoid inflating the shore at the end of a bay.
  const slope=Math.sqrt((a/w)**2+(b/d)**2);
  return (r-rim)*(r<.0001?min(w,d):r/slope);
}
const slot=(x,z,cx,half,start,end)=>max(abs(x-cx)-half,start-z,z-end);

function jade(x,z){
  const rim=cove(x,z,-165,-468,96,34,2.5,1.10);
  const channel=slot(x,z,-215+1.26*sin((z+540)*.084),15.7,-617,-468);
  // The covered foot of the central terrace stays inside the masonry.
  return max(join(rim,channel,9),13.87-hypot(x+165,z+468));
}
function ming(x,z){
  const rim=cove(x,z,-230,-648,80,54,1.2,1.12);
  const channel=slot(x,z,-230+1.93*sin((z+732)*.076),16.5,-784,-681);
  return max(join(rim,channel,10),16.83-hypot(x+230,z+650));
}
function genyue(x,z){
  let margin=slot(x,z,265+1.94*sin((z+638)*.081),16.5,-784,-474);
  if(z<-646)margin=join(margin,cove(x,z,265,-692,42,24,.8,1.15),8);
  if(z>-659&&z<-527)margin=join(margin,cove(x,z,268,-596,x>268?42:52,38,2.1,1.15),8);
  if(z>-533)margin=join(margin,cove(x,z,268,-474,x>268?45:54,30,3.3,1.15),8);
  return margin;
}
function pagoda(x,z){
  const rim=cove(x,z,755,-1040,64,68,1.4,1.15);
  return join(rim,slot(z,x,-1040,18,740,864));
}
function jinming(x,z){
  const rim=cove(x,z,-1710,385,124,92,1.35,1.48);
  let north=cove(x,z,-1710,294,68,26);
  if(z<296&&abs(x-dock.x)<52){
    const dx=abs(x-dock.x),nearest=min(2,Math.round(dx/dock.pitch));
    const margin=max(abs(dx-nearest*dock.pitch)-dock.bay-.736,dock.back-.714-z,z-290);
    north=join(north,margin,2.5);
  }
  const west=cove(x,z,-1785,452,52,34);
  const channel=slot(z,x,316,16,-1668,-1438);
  const island=islandDistance(goldIsland,x,z)+1.143;
  return max(join(join(join(rim,north),west),channel),-island);
}
function qionglin(x,z){
  const rim=cove(x,z,-1690,700,124,104,1.85,1.05);
  const channel=slot(z,x,636,15,-1624,-1438);
  const island=islandDistance(jadeIsland,x,z)+1.143;
  return max(join(rim,channel),-island);
}

// Keep the hot water test cheap for streets far from any garden.
function bounded(calculate,x0,z0,x1,z1){
  const fn=(x,z,pad=0)=>x>=x0-pad&&x<=x1+pad&&z>=z0-pad&&z<=z1+pad&&calculate(x,z)<=pad;
  fn.margin=calculate;
  fn.box=[x0,z0,x1,z1];
  return fn;
}
export const isInPalacePond=bounded(jade,-305,-619,-32,-414);
export const isInYanfuLake=bounded(ming,-343,-785,-116,-569);
export const isInGenyueLakes=bounded(genyue,187,-785,348,-425);
export const isInIronPagodaLake=bounded(pagoda,656,-1140,865,-940);
export const isInJinmingLake=bounded(jinming,-1905,242,-1436,529);
export const isInQionglinLake=bounded(qionglin,-1868,549,-1436,851);

export const ponds=[isInPalacePond,isInYanfuLake,isInGenyueLakes,isInIronPagodaLake,isInJinmingLake,isInQionglinLake];

export function shoreDistance(x,z){
  let d=48;
  for(const pond of ponds){
    const [x0,z0,x1,z1]=pond.box;
    if(x>=x0-22&&x<=x1+22&&z>=z0-22&&z<=z1+22)d=min(d,pond.margin(x,z));
  }
  return d;
}
