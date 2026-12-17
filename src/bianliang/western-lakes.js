// East-to-west access follows the two existing roads on the city map.
// The side faces of each octagon are perpendicular to these approaches.
export const goldIsland={x:-1710,z:385,r:34.5,y:2.773,gate:4.02};
export const jadeIsland={x:-1690,z:700,r:28.5,y:2.724,gate:3.352};
export const dock={x:-1710,z:260,y:2.286,pitch:15.4,bay:5.929,back:248,front:280,edge:40.31};
export const wharfPiers=Array.from({length:6},(_,i)=>{
  const x=(i-2.5)*dock.pitch;
  const a=i===0?-dock.edge:x-dock.pitch*.5+dock.bay;
  const b=i===5?dock.edge:x+dock.pitch*.5-dock.bay;
  return {x:(a+b)*.5,width:b-a};
});
export const berths=[-2,-1,1,2].map(i=>{
  const size=i===-1?1.54:1.17,side=Math.sign(i);
  const x=dock.x+i*dock.pitch+side*(dock.bay-size*1.23);
  const z=dock.z+(i+2)*2.48-2.315;
  return {i,side,x,z,size};
});
export function onWharf(x,z,pad=0){
  if(z<238-pad||z>dock.front+pad||Math.abs(x-dock.x)>dock.edge+pad)return false;
  const dx=Math.abs(x-dock.x), nearest=Math.min(2,Math.round(dx/dock.pitch));
  return z<=dock.back+pad||Math.abs(dx-nearest*dock.pitch)>=dock.bay-pad;
}
export const raceBridge={x0:goldIsland.x+goldIsland.r,x1:-1529.5,z:goldIsland.z,w:goldIsland.gate};
export const banquetBridge={x0:jadeIsland.x+jadeIsland.r,x1:-1530.5,z:jadeIsland.z,w:jadeIsland.gate};

// The three crests are connected by monotone cubic segments. Avoid a
// break in slope at the thresholds or while crossing the main navigation bays.
const levels=[
  [-1675.5,goldIsland.y,0],[-1665.9,3.692,0],[-1659.35,3.513,0],
  [-1645,6.373,.166],[-1634,7.784,.074],[-1620,8.226,0],
  [-1610,7.963,-.062],[-1593,5.358,-.159],[-1580,4.061,0],
  [-1562,4.777,0],[-1541,3.019,-.099],[-1529.5,2.259,0],
];
const {abs,ceil,floor,max,min,SQRT1_2}=Math;

function arch(x){
  let i=1;
  while(x>levels[i][0]&&i<levels.length-1)i++;
  const [a,lo,m]=levels[i-1],[b,hi,n]=levels[i];
  const l=b-a,t=(x-a)/l,v=1-t;
  return lo+(hi-lo)*t*t*(3-2*t)+l*t*v*(m*v-n*t);
}

// Match the actual plank tops, including both end grain joints.
const planks=ceil((raceBridge.x1-raceBridge.x0)/.351);
export const plankPitch=(raceBridge.x1-raceBridge.x0)/planks;
export const raceKnots=Array.from({length:planks+1},(_,i)=>arch(raceBridge.x0+plankPitch*i));
export function raceDeck(x){
  const u=max(0,min(planks,(x-raceBridge.x0)/plankPitch)),i=min(planks-1,floor(u));
  return raceKnots[i]+(u-i)*(raceKnots[i+1]-raceKnots[i]);
}

export function islandDistance(p,x,z){
  const u=abs(x-p.x),v=abs(z-p.z);
  return max(u,v,(u+v)*SQRT1_2)-p.r;
}

export function onWesternPlatform(x,z){
  if(x> -1529||x< -1751)return false;
  if(z<=dock.front)return onWharf(x,z);
  return abs(z-385)<36&&(
    islandDistance(goldIsland,x,z)<=0||x>=raceBridge.x0&&x<=raceBridge.x1&&abs(z-385)<=raceBridge.w
  )||abs(z-700)<30&&islandDistance(jadeIsland,x,z)<=0;
}

// Equal angular velocities within a lane keep the faster stern from
// catching the vessel in front, even after hours of unattended sailing.
export function raceBoat(i){
  const large=i%4===0;
  const lane=large?i/4:i-1-floor(i/4);
  return {cx:-1710,cz:385,rx:large?88:71,rz:large?56:47,
    angle:2*Math.PI*(large?lane/3:(lane+.518)/9),speed:large?.023:-.028};
}
export const pleasureBoats=[
  {cx:-230,cz:-650,rx:64.4,rz:30.95,speed:.023,angle:.4},
  {cx:268,cz:-596,rx:28,rz:20,speed:-.034,angle:2.1},
  {cx:755,cz:-1040,rx:36,rz:38,speed:.030,angle:1.1},
  {cx:jadeIsland.x,cz:jadeIsland.z,rx:(banquetBridge.x0+banquetBridge.x1)*.5-jadeIsland.x,
    rz:58,speed:-.017,angle:3.1}
];
