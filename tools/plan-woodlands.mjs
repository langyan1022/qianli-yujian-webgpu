// Generate compact placements from the same terrain, river and street data
// as the game. No procedural search is needed on the loading screen.
import * as THREE from 'three/webgpu';
import { woodlandPlanner,cellKey,clamp,rnd,noise } from './woodland-index.mjs';
import { isLizhuGlen } from '../src/world/lizhu-plan.js';
import { createWorld } from '../src/world.js';
import { sampleVillagePaths } from './woodland-paths.mjs';

const world=createWorld(new THREE.Scene(),{textures:false});
const {groundAt,buildings,surfaces,collisionGuard:guard}=world.landscape;
const {isInsideUrbanCityZone:urban}=world.livingWorld;
const {counts,place,close,reserve,write}=woodlandPlanner();
const surveyed=new Set();

// The streamed forest mounts later than the village and its inhabitants.
// Reserve both the walk and the swept end of a shoulder load at each bend.
const lanes=woodlandPlanner();
// Include errands to neighbouring houses that never touch a main road.
sampleVillagePaths(world.villageLife.villagers,.77,(x,y,z)=>lanes.reserve(x,z));
for(const w of world.wayfarers.list){
  if(!w.route)continue;
  let last=-Infinity;
  for(const p of w.route.path){
    if(p.d-last<.798&&p.d<w.route.length)continue;
    lanes.reserve(p.x,p.z);
    last=p.d;
  }
}

// Plan against the current quay survey. A trunk just outside a footprint
// may still put the entire crown through a low tiled roof.
const porches=world.fishingVillages.piers.map(p=>({
  x:p.x,z:p.z,c:p.c,s:p.s,width:p.covered?2.957:1.748,
  rear:p.foot-1.109,front:p.front+1,
}));
function onPorch(x,z,r){
  for(const p of porches){
    const a=x-p.x,b=z-p.z;
    if(Math.abs(a)>21||Math.abs(b)>21)continue;
    const depth=a*p.s+b*p.c;
    if(depth>p.rear-r&&depth<p.front+r&&Math.abs(a*p.c-b*p.s)<p.width+r)return true;
  }
  return false;
}
function clear(x,z,r){
  return !isLizhuGlen(x,z) && !urban(x,z) && !lanes.close(x,z,r<1?1.996:3.314) && !groundAt.isInPaddy?.(x,z,r+.6) && !groundAt.isNearWaterfall?.(x,z,4.5)
    && !groundAt.isInPavedZone?.(x,z,r) && !guard.pointNearRoad(x,z,r+.6)
    && !guard.pointInObstacle(x,z,r,'all')
    && !groundAt.nearFishingWharf(x,z,r+.831) && !onPorch(x,z,r+.761);
}
guard.syncRoads();
for(const a of world.villageLife.forest)reserve(a.x,a.z);
const step=4.95;
for(const s of surfaces){
  if(!s.components)continue;
  for(let i=Math.floor(s.min[0]/step);i*step<s.max[0];i++){
    for(let j=Math.floor(s.min[2]/step);j*step<s.max[2];j++){
      const x=(i+.11+.78*rnd(i,j,1))*step, z=(j+.11+.78*rnd(i,j,2))*step;
      const k=cellKey(i,j);
      if(surveyed.has(k) || ((x-s.x)/s.rx)**2+((z-s.z)/s.rz)**2>1)continue;
      const density=noise(x*.018,z*.018,4)*.59+noise(x*.056,z*.056,5)*.26+rnd(i,j,6)*.15;
      if(density<.37)continue;
      const y=s.heightAt(x,z);
      if(y<1.42||y>300||y<groundAt(x,z)-.03)continue;
      surveyed.add(k);
      const elevation=y/s.max[1];
      if(density<.41+.18*elevation||!clear(x,z,1.83)||close(x,z,2.48))continue;
      const rise=Math.hypot(s.heightAt(x+1,z)-s.heightAt(x-1,z),s.heightAt(x,z+1)-s.heightAt(x,z-1))*.5;
      if(rise>1.38 || density<.28+.30*rise)continue;
      const damp=noise(x*.009,z*.009,8);
      const b=rnd(i,j,10),c=rnd(i,j,11);
      const cold=clamp((y-21)/82+.35*elevation+.24*rise);
      const conifer=b<.14+.66*cold;
      const type=rise>1.04?2:conifer?(c<damp*.6?1:2):(c<damp?0:3);
      const scale=(type===1?11.9:type===2?7.5:6.6)*(.68+.67*rnd(i,j,12));
      const height=scale*(1-.37*elevation)*(1-.18*rise)*clamp(.54+density*.82);
      place(x,y,z,type,height,rnd(i,j,13));
    }
  }
}
const woodlandTotal=counts.reduce((a,b)=>a+b,0);
for(const {group} of buildings){
  const {x,z}=group.position;
  if(urban(x,z))continue;
  // Irregular groves around the edges of a settlement. Keep clearings
  // between yards, towpaths, bridgeheads and working fields.
  for(let i=0;i<24;i++){
    const theta=rnd(x|0,z|0,93+i)*6.283185;
    const dist=9+Math.sqrt(rnd(z|0,x|0,i+142))*52;
    const px=x+Math.cos(theta)*dist,pz=z+Math.sin(theta)*dist;
    const y=groundAt(px,pz);
    if(y<.78||y>15||noise(px*.043,pz*.043,30)<.455)continue;
    if(!clear(px,pz,2.75)||close(px,pz,3.89))continue;
    if(Math.abs(y-groundAt(px+1,pz))>.39||Math.abs(y-groundAt(px,pz-1))>.39)continue;
    const type=rnd(px|0,pz|0,44)<.46?0:3;
    const height=3.72+rnd(px|0,pz|0,45)*4.63;
    place(px,y,pz,type,height,rnd(px|0,pz|0,46));
    for(let j=0;j<3;j++){
      const a=theta+2.4*j;
      const sx=px+Math.cos(a)*2.25,sz=pz+Math.sin(a)*2.25;
      const sy=groundAt(sx,sz);
      if(sy<.54||Math.abs(y-sy)>.73||!clear(sx,sz,.82)||close(sx,sz,.87))continue;
      place(sx,sy,sz,4,.69+1.13*rnd(px|0,pz|0,j+68),rnd(px|0,pz|0,j+69));
    }
  }
}

await write('hillside.bin',woodlandTotal);
