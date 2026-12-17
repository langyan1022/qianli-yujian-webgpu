import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { home, canMeet, chimes, frameMeeting, meetingLength, words } from '../src/world/lizhu-score.js';
import { eastSea } from '../src/realm-links.js';
import { Simulation } from '../src/simulation.js';
import { createXianxiaTouringController } from '../src/xianxia-touring-modes.js';
import { terrain } from '../src/world/world-terrain-merge.js';
import { lizhu as l, lizhuSurface, longxuLevel, streamLine, isLizhuGlen, longxuBed, poolWidth } from '../src/world/lizhu-plan.js';
import { buildLizhuBridge } from '../src/world/lizhu-bridge.js';
import { buildLongxuPool } from '../src/world/longxu-pool.js';
import { bridgeVisitors } from '../src/world/lizhu-visitors.js';
import { courtyardActors } from './helpers/courtyard-actors.js';

const colliders=[],material=new T.MeshStandardMaterial();
const land=terrain(new T.Group(),{
  x:440,z:-200,rx:119,rz:110,height:105,channel:true,seedIndex:6,
},{mountain:material,earth:material},colliders,true);
const gallery=buildLizhuBridge(colliders,null);
const ground=(x,z)=>land.heightAt(x,z);
const surface=(x,z,h)=>Math.max(longxuBed(x,z,ground(x,z)),lizhuSurface(x,z,h));


const tracks=[
 [-16.16,0,16.34,0],[16.14,0,-16.2,0],
 [12.76,0,12.76,17.31],[12.76,17.39,12.76,.06],
 [12.7,17.33,5.22,17.33],[5.22,17.51,12.69,17.51],
 [5.15,17.59,5.15,-3.64],[5.15,-3.76,5.15,17.56],
];
function walkStream(surface,colliders,dt,offset=0){
 const sim=new Simulation(colliders),p=sim.state.player;
 const floor=(x,z)=>surface(x,z,p.position[1]+1.6);
 const tour=createXianxiaTouringController({
   scene:new T.Scene(),sim,heroPlayer:new T.Group(),surfaceYAt:floor,
   isWaterAt:()=>false,isWalkWaterAt:(x,z)=>Number.isFinite(longxuLevel(x,z)),
   waterYAt:longxuLevel,
 });
 const out=[];
 for(const [aa,bb,cc,dd]of tracks){
   const x=aa+(aa===cc?offset:0),z=bb+(bb===dd?offset:0);
   const len=Math.hypot(cc-aa,dd-bb);
   const sx=l.x+x,sz=l.z+z;
   tour.setMode('flight',{silent:true});
   p.position=[sx,surface(sx,sz,aa===5.15?14:Infinity)+.56,sz];
   p.yaw=Math.atan2(cc-aa,bb-dd); p.pitch=0;p.velocity=[0,0,0];
   sim.forwardSpeed=0;
   tour.setMode('walk',{silent:true});
   const dir=[Math.sin(p.yaw),-Math.cos(p.yaw)];
   let prev=p.position[1],rise=0,water=false,travel=0,landing=0,air=0;
   for(let k=0;k<(len+3)/dt;k++){
     tour.update(dt,k*dt,{forward:1,turn:0,jump:false});
     const [a,y,b]=p.position;
     water||=tour.isWaterWalking;
     if(p.walkAirborne)air++;
     rise=Math.max(rise,Math.abs(prev-y));
     prev=y;
     landing=Math.max(landing,Math.abs(y-floor(a,b)));
     travel=(a-sx)*dir[0]+(b-sz)*dir[1];
     if(travel>=len)break;
   }
   const [a,y,b]=p.position;
   out.push({from:[x,z],to:[cc,dd],arrival:[a-l.x,y,b-l.z],short:len-travel,rise,landing,water,air});
 }
 return out;
}

test('骊珠桥面、石阶、下层观潭台、拱内石径，双向不同帧率和偏移均无断阶、穿桥和落水',()=>{
  const u=l.x+5.15;
  assert.equal(surface(u,l.z,20),l.deck);
  assert.ok(Math.abs(surface(u,l.z,14)-12.69)<.001);
  for(const dt of [1/20,1/60])for(const offset of [-.34,0,.34]){
    const trips=walkStream(surface,colliders,dt,offset);
    assert.equal(trips.length,8);
    for(const trip of trips){
      assert.ok(trip.short>-.22&&trip.short<=0&&trip.rise<.18&&trip.landing<.03
        &&trip.air===0&&!trip.water,JSON.stringify(trip));
    }
  }
});

test('龙须溪水面接续山瀑，深潭低于桥面，石岸与植被避开石径',()=>{
  let prev=Infinity;
  for(const [,y] of land.channelPoints){
    assert.ok(y<=prev+.0001);
    prev=y;
  }
  for(let v=-12.7;v<13.49;v+=.07){
    const x=l.x+streamLine(v),z=l.z+v,y=longxuLevel(x,z);
    assert.ok(isLizhuGlen(x,z));
    if(Math.abs(v)<7.5){
      assert.equal(y,l.pool);
      assert.ok(ground(x,z)<y-1.15);
    }
  }
  assert.equal(longxuLevel(l.x+14,l.z+6),-Infinity);
  const pool=buildLongxuPool(ground,gallery.wood);
  const near=new T.Vector3(l.x,20,l.z);
  pool.update(near);
  assert.ok(pool.stream.visible&&pool.shallows.visible);
  assert.ok(pool.blocksView(new T.Vector3(l.x,17.13,l.z)));
  assert.ok(!pool.blocksView(new T.Vector3(l.x,15.43,l.z)));
  for(let v=-10;v<=11.7;v+=.16){
    for(const sign of [-1,1]){
      // No exposed vertical flank at either side of the tailrace.
      const offset=poolWidth(v)*sign;
      const x=l.x+streamLine(v)+offset,z=l.z+v;
      if(x-l.x>3.77&&v> -4.79)continue;
      assert.ok(longxuBed(x,z,ground(x,z))>longxuLevel(x,z)-.151);
    }
  }
  const p=pool.shallows.geometry.getAttribute('position');
  for(let i=0;i<p.count;i++){
    if(p.getX(i)<4.15||p.getX(i)>6.34||p.getZ(i)<-4.29)continue;
    assert.ok(p.getY(i)<lizhuSurface(l.x+p.getX(i),l.z+p.getZ(i),14));
  }
  for(const z of [l.z,898]){
    const view=new T.Vector3(l.x,l.deck,z);
    gallery.update(view);
    const mesh=gallery.root.getObjectByName('lizhu-timber-and-ashlar');
    for(const g of [mesh.geometry,pool.stream.geometry,pool.shallows.geometry]){
      assert.ok(g.index.count>192);
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
    }
  }
  pool.update(new T.Vector3(1000,15,654));
  assert.ok(!pool.stream.visible&&!pool.shallows.visible);
});

test('老剑条吊于拱心，潭上可听、桥上不可听，回声与涟漪只触发一次',()=>{
  const {relic}=gallery;
  const bounds=new T.Box3().setFromObject(relic.mesh);
  assert.ok(Math.abs(bounds.min.y-l.pool-1.221)<.01&&bounds.max.y>17.2);
  assert.ok(Math.abs(bounds.getCenter(new T.Vector3()).x-l.x)<.004);
  assert.ok(colliders.some(b=>b.tag==='lizhu-votive'&&b.min[1]>l.pool+1&&b.max[1]<l.deck));
  const visitor={position:[l.x,l.deck,l.z]},eyes=new T.Vector3(l.x+5.07,12.69,l.z+1.72);
  let rings=0;
  assert.equal(relic.listen(visitor),undefined);
  visitor.position=eyes.toArray();
  assert.equal(relic.canListen(visitor),true);
  assert.equal(relic.canListen(visitor),true);
  assert.match(relic.listen(visitor,()=>rings++),/老剑条/);
  relic.update(.3,eyes);
  assert.ok(relic.pulse.value>.52&&relic.mesh.visible);
  assert.equal(relic.listen(visitor,()=>rings++),undefined);
  assert.equal(rings,1);
  relic.update(5,eyes);
  assert.equal(relic.pulse.value,0);
});

test('骊珠桥廊，日间读书与歇脚，入夜巡灯，桥底不能隔层交谈',async()=>{
  const company=bridgeVisitors(gallery.root,gallery.wood,await courtyardActors());
  const eye=new T.Vector3(l.x-5.934,l.deck,l.z+.348);
  company.update(.02,10,eye,eye);
  assert.equal(company.active.size,2);
  for(let i=0;i<3;i++){
    assert.equal(company.greet({position:eye.toArray(),yaw:0},false,true),true);
  }
  assert.match(company.greet({position:eye.toArray(),yaw:0}),/石阶/);
  assert.equal(company.greet({position:[eye.x,l.pool,eye.z],yaw:0}),undefined);
  company.update(.02,19,eye,eye);
  assert.equal(company.active.size,1);
  const [watch]=company.active.keys();
  assert.equal(watch.role,'watch');
  assert.ok(watch.q.hands.watch.visible);
  assert.match(company.greet({position:[watch.x-1,l.deck,watch.z],yaw:Math.PI/2},true),/回礼/);
  company.update(.02,23,eye,eye);
  company.collectActors({add(){assert.fail('桥廊打烊');}});
});

test('飞泉两侧湿壁与真实三角面重合，中心水道不长石笋',()=>{
  const {ledges:{mesh,field}}=buildLongxuPool(ground,gallery.wood);
  const {position}=mesh.geometry.attributes;
  const {index}=mesh.geometry;
  const v=new T.Vector3(),point=new T.Vector3();
  let open=0;
  for(let i=0;i<index.count;i+=3){
    point.set(0,0,0);
    for(let j=0;j<3;j++)point.add(v.fromBufferAttribute(position,index.getX(i+j)));
    point.multiplyScalar(1/3).add(mesh.position);
    const y=field.heightAt(point.x,point.z);
    assert.ok(Math.abs(y-point.y)<.0001);
    const d=point.x-l.x-streamLine(point.z-l.z);
    const gy=ground(point.x,point.z);
    if(Math.abs(d)<1.2)assert.ok(y<gy);
    if(y>gy+.12)open++;
  }
  assert.ok(open>index.count/12);
  assert.equal(field.heightAt(l.x,l.z),-Infinity);
});

test('同一坐标分桥面和溪岸，东海阵另有地名，离开后沿用画卷地名',()=>{
  const sim=new Simulation();
  const at=(x,y,z)=>{
    sim.state.player.position=[x,y,z];
    return sim.getLocation().name;
  };
  assert.equal(at(l.x-16.12,l.deck,l.z),'骊珠廊桥');
  assert.equal(at(l.x+5.17,12.69,l.z),'龙须溪');
  assert.notEqual(at(l.x,82,l.z),'骊珠廊桥');
  assert.equal(at(eastSea.x-eastSea.approach,eastSea.altitude,eastSea.z),'东海尽头');
  assert.notEqual(at(0,10,0),'东海尽头');
});

test('廊桥听溪只能在同层近身或朝向仙子时开始，跳跃与溪下不抢交互键',()=>{
  const p={position:[home.x-3.63,home.y,l.z],yaw:Math.PI/2};
  assert.equal(canMeet(p),true);
  p.yaw*=-1;
  assert.equal(canMeet(p),false);
  p.position=[home.x,home.y,l.z];
  assert.equal(canMeet(p),true);
  p.walkAirborne=true;
  assert.equal(canMeet(p),false);
  p.walkAirborne=false;
  p.position[1]=l.pool;
  assert.equal(canMeet(p),false);
});

test('听剑八个镜位，人物与剑条在画面内，镜头不穿桥底，琴声与字幕都在时长内',()=>{
  for(const aspect of [21/9,16/9,4/3,9/16,9/20]){
    const camera=new T.PerspectiveCamera(36,aspect,.075,100);
    const shots=new Set();
    for(let n=0;n<meetingLength*60;n++){
      const t=n/60;
      const shot=frameMeeting(camera,t);
      shots.add(shot);
      camera.updateMatrixWorld(true);
      const check=(x,y,z,margin=1)=>{
        const v=new T.Vector3(l.x+x,l.deck+y,l.z+z).project(camera);
        assert.ok(v.z>0&&v.z<1&&Math.abs(v.x)<margin&&Math.abs(v.y)<.927,
          JSON.stringify({aspect,t,shot,object:[x,y,z],project:v}));
      };
      if(shot===2){
        assert.ok(camera.position.y>l.pool&&camera.position.y<l.deck-1.72);
        check(0,15.44-l.deck,0);
      }else{
        assert.ok(camera.position.y>l.deck+1);
        if(shot!==3)check(.784,1.445,-.053,.84);
        if(shot!==1&&shot!==5)check(-.823,1.565,.091,.84);
        if(shot===6)check(-.17,1.48,.153);
      }
    }
    assert.equal(shots.size,8);
  }
  assert.ok(words.every(([start,end],i)=>start>=0&&end<=meetingLength&&end-start>1&&(i===0||start>words[i-1][1])));
  assert.ok(chimes.every(([t],i)=>t>=0&&t<meetingLength&&(!i||t>chimes[i-1][0])));
  assert.equal(chimes.filter(([,hz])=>!hz).length,1);
});
