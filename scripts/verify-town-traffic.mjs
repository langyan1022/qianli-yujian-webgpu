// Run using node scripts/verify-town-traffic.mjs [seconds] [samples per second] [--yield].
// Tests the same routes as the full scroll, without initializing a GPU.
import assert from 'node:assert/strict';
import {Scene} from 'three/webgpu';
import {createWorld} from '../src/world.js';
import {townAxle,townVehiclePose} from '../src/world/town-traffic.js';
import {walkingPoint,promenadeTime} from '../src/world/town-footways.js';
import {createStreetDriver} from '../src/world/town-yield.js';
import {sampleAnimalPath} from '../src/world/home-animals.js';
import {deliveryAt} from '../src/world/handcart.js';

const seconds=Number(process.argv[2]??460),rate=Number(process.argv[3]??16);
assert.ok(Number.isFinite(seconds*rate)&&rate>=8&&seconds>=60);
const world=createWorld(new Scene(),{textures:false});
const {vehicles,avenues,crowdBuckets}=world.livingWorld;
const blocked=process.argv.includes('--yield');
const drive=createStreetDriver(vehicles);
const holds=[[176.49,886,3.4,65],[176.53,879.1,82,145],[176.64,759.71,151,177],
  [179.31,767,195,219],[176.5,975,242,277],[249,884.52,312,378]];
const guard=world.collisionGuard??world.landscape.groundAt.collisionGuard;
const people=Object.values(crowdBuckets).flat();
const stats={
  seconds, rate, blocked, petRoutes:world.livingWorld.petRoutes, avenues:avenues.length, vehicles:vehicles.length, walkers:people.filter(p=>p.moving).length,
  walkerSamples:0, waits:0, longestWait:0, maxSpeed:0, minGap:Infinity, routeSamples:0,
};
assert.ok(avenues.length>=16&&vehicles.length>=122&&stats.walkers>=1600);

// Sweep every handle and load through both turnarounds on the built quays.
const {deliveries,walkSurfaceYAt,lanes,arches}=world.landscape.countyTown;
assert.equal(lanes.shops.length,new Set(lanes.shops.map(s=>s.sign)).size,'Two shops share a sign');
assert.equal(arches.feet.length,8);
stats.laneHouses=lanes.sites.length;
stats.shopfronts=lanes.shops.length;
stats.staffed=lanes.working.length;
stats.gateClearance=Infinity;
for(const p of people){
  const check=({x,z})=>{
    if(x<115||x>250||z<837||z>940)return;
    for(const [a,,b] of arches.feet){
      if(Math.abs(x-a)>3||Math.abs(z-b)>3)continue;
      const gap=Math.hypot(x-a,z-b)-Math.hypot(.714,.797)/2-.273;
      if(gap<0)assert.fail(`Footpath meets gateway near ${x},${z}`);
      stats.gateClearance=Math.min(stats.gateClearance,gap);
    }
  };
  if(!p.moving)check(p);
  else if(p.pts.some(([x,z])=>x>65&&x<303&&z>761&&z<1010)){
    for(let d=0;d<p.totalLen;d+=.16)for(const dir of [-1,1])check(walkingPoint(p,d,dir));
  }
}
assert.ok(Number.isFinite(stats.gateClearance));
stats.carts=deliveries.merchants.length;
stats.cartSamples=0;
stats.maxBankRise=0;
assert.ok(stats.carts>=9);
for(const {route,id} of deliveries.merchants){
  let prev;
  for(let t=0;t<route.half*2;t+=1/rate){
    const a=deliveryAt(route,t,walkSurfaceYAt);
    const {x,y,z,yaw,footX,footY,footZ}=a;
    const h=Math.abs(footY-y);
    assert.ok(Number.isFinite(x+y+z+footX+footY+footZ+yaw));
    stats.maxBankRise=Math.max(h,stats.maxBankRise);
    if(h>.245)assert.fail(`Cart ${id} tilts ${h} m at ${x},${z}`);
    if(prev){
      assert.ok(Math.hypot(prev.x-x,prev.z-z)*rate<1.19);
      assert.ok(Math.hypot(prev.footX-footX,prev.footZ-footZ)*rate<1.62);
    }
    for(const [u,r] of [[.22,.53],[-.28,.53],[-.812,.433],[-1.392,.333]]){
      const px=x+u*Math.sin(yaw),pz=z+u*Math.cos(yaw);
      const hit=guard.pointInObstacle(px,pz,r,'walker');
      if(hit)assert.fail(`Cart ${id} touches ${hit.kind} near ${px},${pz}`);
      const diff=Math.abs(walkSurfaceYAt(px,pz)-world.surfaceYAt(px,pz));
      if(diff>.135)assert.fail(`Cart ${id} leaves towpath by ${diff} at ${px},${pz}`);
      stats.cartSamples++;
    }
    prev=a;
  }
}


// Separate wheel track, shafts and chest probes. Check the full length
// of every road and both directions against static obstacles and drops.
const pets=world.livingWorld.animalBuckets;
assert.equal(stats.petRoutes.unplaced,0);
const petGrid=new Map();
const bin=(x,z)=>Math.floor(x/8)*16384+Math.floor(z/8);
for(const name of ['cat','dog'])for(const animal of pets[name]) {
  const samples=animal.mode==='orbit'?90:1;
  for(let n=0;n<samples;n++) {
    const {x,z}=samples>1?sampleAnimalPath(animal,n*.419):animal;
    const k=bin(x,z);
    if(!petGrid.has(k))petGrid.set(k,[]);
    petGrid.get(k).push({x,z,r:(name==='cat'?.33:.52)*animal.scale,name});
  }
}
for(const street of avenues){
  const v=vehicles.find(v=>v.street===street);
  const check={...v,halfWheelbase:1.15};
  for(let t=0;t<street.beat*street.n;t+=.132) {
    const {wx,wy,wz,yaw,pitch}=townVehiclePose(check,t);
    const x=Math.sin(yaw),z=Math.cos(yaw);
    for(const [offset,width] of [[-1,1.14],[.6,1.14],[1.66,.64],[2.25,.52],[3.1,.42]]) {
      const px=wx+offset*x,pz=wz+offset*z;
      const k=bin(px,pz);
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++) {
        const list=petGrid.get(k+i*16384+j);
        if(!list)continue;
        for(const a of list) {
          if((px-a.x)**2+(pz-a.z)**2<(width+a.r+.09)**2)
            assert.fail(`${a.name} crosses the lane at ${a.x},${a.z}`);
        }
      }
      const wall=guard.pointInObstacle(px,pz,width,'walker');
      if(wall)assert.fail(`Vehicle ${v.id} touches ${wall.kind} at ${px},${pz}`);
      for(const s of [-width,0,width]){
        const ground=v.heightFn(px+s*z,pz-s*x);
        const diff=wy-Math.tan(pitch)*offset-ground;
        if(Math.abs(diff)>(offset>1.2?.96:.41))assert.fail(`Drop at ${px},${pz} (${diff})`);
      }
    }
    stats.routeSamples++;
  }
}

const key=(x,z)=>Math.floor(x/8)*16384+Math.floor(z/8);
const grid=new Map();
function checkWalker(person,k) {
  const {x,z}=person,cell=key(x,z);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const list=grid.get(cell+i*16384+j);
    if(!list)continue;
    for(const v of list) {
      const dx=x-v.x,dz=z-v.z;
      const u=dx*v.ux+dz*v.uz,w=Math.abs(dx*v.uz-dz*v.ux);
      const hit=v.kind==='rider' ? w<.834&&Math.abs(u)<1.366
        : (w<1.4&&u>-1.58&&u<1.57)||(w<.826&&u>=1.28&&u<3.68);
      if(hit)assert.fail(`Pedestrian meets ${v.id} at ${x},${z} after ${k/rate}s`);
    }
  }
}

for(const v of vehicles) {
  v.probes=(v.kind==='carriage'?[[-.71,1.14],[.51,1.14],[1.61,.622],[2.41,.57],[3.1,.46]]
    :[[-.715,.49],[0,.59],[.78,.465]]).map(([u,r])=>({u,r}));
}
for(let k=0;k<=seconds*rate;k++){
  const t=k/rate;
  if(k && blocked) {
    const hold=holds.find(([,,a,b])=>t>a && t<b);
    let hero=null;
    if(hold) {
      const [x,z]=hold;
      hero={x,y:world.surfaceYAt(x,z),z};
    }
    drive(t-1/rate,1/rate,hero);
  }
  grid.clear();
  for(const v of vehicles){
    const {wx:x,wz:z,yaw}=townAxle(v,t);
    const m=key(x,z);
    v.ux=Math.sin(yaw);v.uz=Math.cos(yaw);v.x=x;v.z=z;
    for(const p of v.probes){p.x=x+p.u*v.ux;p.z=z+p.u*v.uz;}
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const others=grid.get(m+i*16384+j);
      if(!others)continue;
      for(const other of others){
        if(Math.abs(x-other.x)>8||Math.abs(z-other.z)>8)continue;
        for(const p of v.probes)for(const q of other.probes){
          const gap=Math.hypot(p.x-q.x,p.z-q.z)-p.r-q.r;
          stats.minGap=Math.min(stats.minGap,gap);
          if(gap<0)assert.fail(`Vehicles ${v.id} and ${other.id} overlap after ${t}s`);
        }
      }
    }
    if(!grid.has(m))grid.set(m,[]);
    grid.get(m).push(v);
  }
  for(const p of people){
    if(p.moving){
      const time=p.crossings?promenadeTime(p,t):t;
      const len=p.totalLen,along=(p.progress+time*p.speed)%(2*len);
      const dir=along<=len?1:-1;
      const {x,z}=walkingPoint(p,dir>0?along:len*2-along,dir);
      if(p.waiting){
        if(p.waitStart==null){stats.waits++;p.waitStart=t;}
        stats.longestWait=Math.max(stats.longestWait,t-p.waitStart);
      }else p.waitStart=null;
      if(k)stats.maxSpeed=Math.max(stats.maxSpeed,Math.hypot(x-p.x,z-p.z)*rate);
      p.x=x;p.z=z;
      stats.walkerSamples++;
    }
    checkWalker(p,k);
  }
}
console.log(JSON.stringify(stats,null,2));
assert.ok(stats.waits>0&&stats.longestWait<12);
assert.ok(stats.maxSpeed<2.31);
