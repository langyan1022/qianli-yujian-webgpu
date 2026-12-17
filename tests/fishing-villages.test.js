import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {fishingPlan,quayPoint,wharf} from '../src/world/fishing-plan.js';
import {fishingWharves} from '../src/world/fishing-villages.js';
import {fishingResidents} from '../src/world/fishing-residents.js';
import {fishers,wharfWalk} from '../src/world/fishing-day.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {insideCollider} from '../src/simulation.js';
import {finalizeWalkableArchitectureSurfaces,sampleWalkableArchitectureY,resetStairAuditLog} from '../src/walkable-surfaces.js';

const dir=.531;
const shore={x:0,z:0,direction:dir,distance:42};
const bank=(x,z)=>Math.max(-.32,(x*Math.cos(dir)+z*Math.sin(dir)-35.3)*.153);
const first=fishingPlan(shore,6,0,bank);

test('长滩上的水村从干岸反推栈桥位置，彼此让开并避开已停靠的船',()=>{
  assert.ok(first.end<=24.5);
  assert.equal(first.rooms.length,6);
  const {x,z}=quayPoint(first,0,first.end);
  assert.ok(Math.abs(bank(x,z)-first.endY)<.083);
  const peer=fishingPlan(shore,4,1,bank,[first]);
  assert.ok(Math.hypot(peer.x-first.x,peer.z-first.z)>peer.half+first.half);
  const occupied=fishingPlan(shore,6,4,bank,[],[],[{position:first}]);
  assert.ok(Math.hypot(occupied.x-first.x,occupied.z-first.z)>first.half+4);
  assert.equal(fishingPlan(shore,6,0,()=>-.32),undefined);
  assert.equal(fishingPlan(shore,6,0,()=>1.13),undefined);
});

test('细部切换不改变栈桥高度，重复的水村共用挑廊、屋架和下层踏步',()=>{
  resetStairAuditLog();
  const p={...first,x:first.x+210};
  const f=fishingWharves([first,p],[],null);
  finalizeWalkableArchitectureSurfaces();
  const [a,b]=f.root.children;
  const g=a.children.map(m=>m.geometry);
  const q=quayPoint(first,0,5.47);
  const foot=()=>sampleWalkableArchitectureY(q.x,q.z);
  const y=foot();
  assert.ok(y>.72&&y<wharf.deck);
  f.update(first);
  assert.ok(a.visible&&b.visible);
  for(const [i,m] of a.children.entries()){
    assert.ok(m.geometry.boundingSphere.radius>0);
    assert.notEqual(m.geometry,g[i]);
    assert.equal(b.children[i].geometry,g[i]);
  }
  const near=a.children.map(m=>m.geometry);
  f.update(p);
  assert.ok(b.children.every((m,i)=>m.geometry===near[i]));
  assert.equal(foot(),y);
  f.update({x:1000,z:500});
  assert.ok(!a.visible&&!b.visible);
  resetStairAuditLog();
});

test('送鱼绕开登船口，孩子在廊尾转身时脚步连续',()=>{
  const jobs=fishers(first,0);
  const tray=jobs.find(j=>j.role==='carry');
  assert.ok(tray.b<first.berth-wharf.stair/2-.51);
  for(const j of jobs.filter(j=>j.speed)){
    let prev;
    for(let i=0;i<4600;i++){
      const a=wharfWalk(j,i/24);
      assert.ok(a.u>=j.a-.0001&&a.u<=j.b+.0001);
      assert.ok(Math.abs(a.v)<1.43);
      if(prev){
        assert.ok(Math.abs(prev.u-a.u)<=j.speed/24+.00001);
        assert.ok(Math.cos(prev.yaw-a.yaw)>.958);
      }
      prev=a;
    }
  }
});

test('渔家手掌贴住实物，交谈时停步，日落后收工回屋，夜深不留隐形碰撞',async()=>{
  resetStairAuditLog();
  const pack=await courtyardActors(),colliders=[];
  const wharves=fishingWharves([first],colliders,null);
  const life=fishingResidents(wharves.root,[first],wharves.wood,null,pack);
  const viewer=new T.Vector3(first.x,wharf.deck,first.z);
  const hand=new T.Vector3(),roles=new Set();
  for(const hour of [10,20]){
    for(let i=0;i<120;i++){
      life.update(.097,hour,viewer,viewer);
      for(const [job,p] of life.active){
        const a=p.actor.position;
        assert.equal(a.y,wharf.deck);
        roles.add(job.role);
        if(job.role==='dinner')continue;
        assert.ok(!colliders.some(b=>insideCollider([a.x,a.y+.895,a.z],b,.214)),job.role);
        for(const [j,{wrist}] of p.rig.arms.entries()){
          if(job.role==='watch'&&j===0)continue;
          wrist.localToWorld(hand.set(0,PALM_FORWARD,-PALM_DEPTH));
          assert.ok(hand.distanceTo(p.grips[j])<.005,job.role+' '+job.key);
        }
      }
    }
    if(hour===10){
      const [j,q]=[...life.active].find(([task])=>task.role==='carry');
      const a=q.actor.position.clone();
      const x=a.x-first.s*1.52,z=a.z-first.c*1.52;
      const player={position:[x,a.y,z],yaw:Math.atan2(a.x-x,z-a.z)};
      assert.match(life.greet(player),/送鱼人/);
      life.update(.317,hour,viewer,viewer);
      assert.equal(j.visits,1);
      assert.ok(a.distanceTo(q.actor.position)<.0001);
    }
  }
  for(const role of ['mend','sort','dry','carry','dinner','watch'])assert.ok(roles.has(role),role);
  life.update(.017,23.99,viewer,viewer);
  assert.equal(life.active.size,0);
  life.collectActors({add:()=>assert.fail('night collision')});
  assert.ok(life.root.children.every(c=>!c.visible));
  resetStairAuditLog();
});
