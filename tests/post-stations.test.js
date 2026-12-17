import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {relayBuildings} from '../src/world/relay-station.js';
import {relayLife} from '../src/world/relay-life.js';
import {stop,relayStation,relayHeight,remount} from '../src/world/relay-plan.js';
import {onWharf,quayPoint} from '../src/world/fishing-plan.js';
import {waymarks} from '../src/world/waymarks.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';
import {insideCollider} from '../src/simulation.js';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {finalizeWalkableArchitectureSurfaces,sampleWalkableArchitectureY,resetStairAuditLog} from '../src/walkable-surfaces.js';

import {postalRoute,dispatchRider,ride} from '../src/world/postal-route.js';
import {bedRoad} from '../src/world/road-profile.js';
import {roadsideBanks} from '../src/world/roadside-banks.js';

const slope=(x,z)=>10.39-x*.024-z*.119;
const station=relayStation(-4,6,.32,3,slope);
const beacon={x:130,z:30,index:2,yaw:0};

test('驿站台明、斜坡石阶和江灯检修台共用踏面，细部切换不改变碰撞',()=>{
  resetStairAuditLog();
  const colliders=[];
  const p=station;
  const buildings=relayBuildings({postStations:[p],riverBeacons:[beacon]},colliders,null);
  const m=buildings.root.children[0].children[0],far=m.geometry;
  finalizeWalkableArchitectureSurfaces();
  assert.ok(p.steps>=3);
  const check=(u,v)=>{
    const {x,z}=quayPoint(p,u,v);
    const y=sampleWalkableArchitectureY(x,z);
    assert.ok(Math.abs(y-relayHeight(p,v))<.002);
    assert.ok(!colliders.some(b=>insideCollider([x,y+.941,z],b,.448)));
    return y;
  };
  for(const u of [stop.door-.635,stop.door,stop.door+.635]){
    for(let i=-11;i<=p.steps;i++)check(u,stop.front+stop.run*(i-.5));
    const v=p.approach-.002;
    const {x,z}=quayPoint(p,u,v);
    assert.ok(check(u,v)-slope(x,z)<.18);
  }
  const horse=remount(p);
  const {u,v}=onWharf(p,horse.x,horse.z);
  assert.ok(Math.abs(u-stop.horse)<.002);
  assert.ok(Math.abs(v+1.046*horse.size-stop.manger)<.002);
  const count=colliders.length;
  buildings.update(p);
  assert.notEqual(m.geometry,far);
  assert.ok(m.geometry.attributes.position.count>far.attributes.position.count);
  buildings.update(beacon);
  assert.equal(m.geometry,far);
  assert.equal(colliders.length,count);
  assert.ok(Math.abs(sampleWalkableArchitectureY(beacon.x,beacon.z)-2.801)<.001);
  assert.equal(check(stop.door,0),p.y);
  resetStairAuditLog();
});

test('津驿幌子两面排字各自可读，幌头在风中仍缝在横梁上',()=>{
  const f=waymarks(new T.Group());
  f.hang(8,5,30,1.73,.47,true);
  const {mesh}=f.flags[0];
  const {position,uv,normal}=mesh.geometry.attributes;
  const i=position.count/2;
  assert.equal(uv.getX(0),0);
  assert.equal(uv.getX(i),1);
  assert.ok(normal.getZ(0)>.9&&normal.getZ(i)<-.9);
  const p=new T.Vector3().fromBufferAttribute(position,5);
  const q=mesh.localToWorld(p.clone());
  f.update(.357,q,.54);
  assert.ok(Math.abs(mesh.rotation.x)>.022);
  assert.ok(q.distanceTo(mesh.localToWorld(p))<.001);
  f.update(3,{x:-500,z:100},.624);
  assert.equal(mesh.visible,false);
});

test('驿吏记账、客人举杯饮茶时掌心跟随物件，入夜撤席不残留客人的碰撞',async()=>{
  const pack=await courtyardActors();
  const sites=[1,2,3,5,7].map((seed,i)=>relayStation(273+i*717,1162,i*.641,seed,()=>9.23));
  const life=relayLife(new T.Group(),sites,pack);
  const a=new T.Vector3(),b=new T.Vector3();
  for(const p of sites){
    const viewer=quayPoint(p,stop.door,.65);
    viewer.y=p.y;
    for(let i=0;i<145;i++){
      life.update(.087,12,viewer,viewer);
      assert.equal(life.active.size,3);
      for(const [job,q] of life.active){
        assert.equal(job.p,p);
        const {guest}=job;
        const obj=guest?q.teaCup:q.brush;
        const {wrist}=q.rig.arms[guest?0:1];
        wrist.localToWorld(a.set(0,PALM_FORWARD,-PALM_DEPTH));
        assert.ok(a.distanceTo(obj.getWorldPosition(b))<.005,q.key);
        assert.ok(obj.position.y>(guest?stop.top:.987));
        if(!guest){
          obj.localToWorld(b.set(0,0,-.132));
          q.actor.worldToLocal(b);
          assert.ok(b.y>=.969&&b.y<=1.054);
        }
      }
    }
    const [clerk]=life.active.keys();
    const player={position:[viewer.x,p.y,viewer.z],yaw:Math.atan2(clerk.x-viewer.x,viewer.z-clerk.z)};
    assert.match(life.greet(player),/驿吏/);
    life.update(.25,21.54,viewer,viewer);
    assert.equal(life.active.size,1);
    life.update(.25,23.92,viewer,viewer);
    assert.equal(life.active.size,0);
    assert.ok(life.root.children.every(a=>!a.visible));
    life.collectActors({x:viewer.x,z:viewer.z,add(){assert.fail('幽灵碰撞');}});
  }
});

const hillside=(x,z)=>16.35+x*.075+z*.232;
const samples=Array.from({length:39},(_,i)=>{
  const x=(i-19)*2,z=7.8+.32*Math.cos(x*.096);
  return [x,hillside(x,z)+.035,z];
});
const route={samples,width:2.38,site:{x:0,z:0,y:16,seed:2}};

test('山路沿横坡找地，长段中间加密，抬高的桥板保留原标高',()=>{
  const {positions,uvs,indices}=bedRoad(samples,route.width,hillside);
  assert.ok(positions.length>samples.length*6);
  assert.ok(indices.length>samples.length*12);
  for(let i=0;i<positions.length;i+=3){
    const [x,y,z]=positions.slice(i,i+3);
    const j=i/3*2;
    assert.ok(Math.abs(hillside(x,z)-y)<.046);
    if(j>0)assert.ok(uvs[j+1]>=uvs[j-1]);
  }
  const high=bedRoad([[1,20,0],[6,20,0],[21,20,0]],4,hillside);
  for(let i=1;i<high.positions.length;i+=3)assert.equal(high.positions[i],20);
  assert.ok(high.positions.length>3*3*3);
});

test('山城高差路的碰撞面覆盖实际上传的远坐标路肩顶点',()=>{
  const banks=roadsideBanks();
  const ground=(_,z)=>21.65-.96*(z+1660);
  const a=[-2634,21.689,-1660];
  const b=[-2630,21.649,-1659.95828];
  const shape=bedRoad([a,b],5,ground,banks.stone);
  const vertices=new Float32Array(shape.positions);
  for(let i=0;i<vertices.length;i+=3){
    const [x,y,z]=vertices.subarray(i,i+3);
    assert.ok(Math.abs(banks.sample(x,z)-y)<.0001,[x,y,z]);
  }
});

test('短路和被阻断的路不派马，驿骑过弯连续，绕过停在路中央的行人',()=>{
  assert.equal(postalRoute({...route,samples:samples.slice(0,9)},hillside),undefined);
  const closed=Object.assign((x,z)=>hillside(x,z),{collisionGuard:{pointInObstacle:x=>x>17}});
  assert.equal(postalRoute(route,closed),undefined);
  const r=postalRoute(route,hillside),v=dispatchRider(r,hillside);
  const walker={x:0,y:hillside(0,8.12),z:8.12};
  let prev=0,laps=0,nearest=100,fast=0;
  for(let i=0;i<8240;i++){
    const {curX,curZ,yaw}=v;
    ride(v,1/60,walker);
    const dx=v.curX-walker.x,dz=v.curZ-walker.z;
    const close=Math.min(Math.hypot(dx,dz),Math.hypot(dx+v.ux*1.11,dz+v.uz*1.11));
    nearest=Math.min(nearest,close);
    fast=Math.max(fast,v.speed);
    assert.ok(Math.hypot(v.curX-curX,v.curZ-curZ)<.105);
    assert.ok(Math.cos(v.yaw-yaw)>.995);
    if(prev>v.distance)laps++;
    prev=v.distance;
  }
  assert.ok(laps>=1);
  assert.ok(fast>3.12);
  assert.ok(nearest>.878&&nearest<1.58);
});
