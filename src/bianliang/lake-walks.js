import {stoneDeck} from './creek-crossings.js';
import {jadeIsland,banquetBridge} from './western-lakes.js';

export const taiqing={x:-165,z:-468,y:3.532,r:15.83,stories:3,label:'太清樓'};
export const yanchun={x:-230,z:-650,y:2.984,r:18.52,stories:3,label:'宴春閣',green:true};

// Width, level at either end and local openings of each causeway. The
// central bay is longer on a multi-span bridge. Piers share one seat.
const walks=[
  ['jade-north',-165,true,-514.8,taiqing.z-taiqing.r,3.454,taiqing.y,2.81,[1],1.66],
  ['jade-south',-165,true,taiqing.z+taiqing.r,-432.6,taiqing.y,3.454,2.81,[1],1.13],
  ['ming',-650,false,yanchun.x+yanchun.r,-118.56,yanchun.y,2.671,2.65,[1,1.08,1.36,1.08,1],1.41],
  ['mirror',-638,false,232.24,298.3,3.153,3.153,2.38,[1,1.32,1],1.31],
  ['geese',-521.96,false,237.04,298.79,3.153,3.153,2.31,[1,1.42,1],1.53],
  ['banquet',jadeIsland.z,false,banquetBridge.x0,banquetBridge.x1,jadeIsland.y,2.258,
    banquetBridge.w,[1,1.06,1.18,1.636,1.18,1.06,1],1.966],
  ['race-inlet',-1524,true,293,339,2.239,2.239,2.842,[1,1.629,1],1.939],
  ['orchard-inlet',-1526,true,613,659,2.239,2.239,2.625,[1,1.546,1],1.773],
];

export const lakeCrossings=walks.map(([name,axis,alongZ,start,end,y0,y1,halfWidth,ratios,crown])=>{
  const grade=(y1-y0)/(end-start),unit=(end-start)/ratios.reduce((a,b)=>a+b,0);
  let cursor=start;
  const spans=ratios.map((ratio,i)=>{
    const half=ratio*unit*.5,mid=cursor+half;
    cursor+=half*2;
    const central=i===(ratios.length-1)*.5;
    return {
      name,alongZ,x:alongZ?axis:mid,z:alongZ?mid:axis,water:0,half,halfWidth,royal:true,
      grade,shore:y0+grade*(mid-start),channel:2*half-(central?4.21:3.92),
      rise:central?crown:.606+.112*Math.min(i,ratios.length-1-i),
      bays:Math.max(8,Math.round(2*half/1.96)),footing:-2.77,
    };
  });
  return {name,axis,alongZ,start,end,y0,y1,halfWidth,spans};
});

export function lakeBridgeYAt(x,z){
  const west=x>=banquetBridge.x0-1e-6&&x<=-1521&&z>=292&&z<=jadeIsland.z+banquetBridge.w;
  if(!west&&(z> -426||z< -660||x< -217||x>304))return -Infinity;
  for(const run of lakeCrossings){
    const across=run.alongZ?x:z,along=run.alongZ?z:x;
    if(Math.abs(across-run.axis)>run.halfWidth||along<run.start-1e-6||along>run.end+1e-6)continue;
    for(const s of run.spans){
      const u=along-(s.alongZ?s.z:s.x);
      if(Math.abs(u)<=s.half+.00001)return stoneDeck(s,u);
    }
  }
  return -Infinity;
}
