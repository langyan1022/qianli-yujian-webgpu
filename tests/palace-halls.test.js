import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {palaceHalls} from '../src/bianliang/palace-halls.js';
import {resetStairAuditLog,sampleWalkableArchitectureY} from '../src/walkable-surfaces.js';
import {astronomicalClock} from '../src/bianliang/clepsydra.js';
import {clockPhases} from '../src/bianliang/clepsydra-motion.js';
import {courtDuty,courtRoster,walkCourt} from '../src/bianliang/court-procession.js';
import {patrolLoop,patrolSample} from '../src/bianliang/patrol-paths.js';

resetStairAuditLog();
const root=new T.Group(),kit=palaceHalls(root,null,[]);
for(const [x,z,width,depth,wallH,terraceH,role,bays,doubleEave] of [
  [0,-18,78,36,11.2,5.8,'state',9,true],[0,70,56,18,6.8,2.6,'gate',7,true],
  [-54,-18,26,22,7.4,3.6,'wing',5,false],[24,-372,46,22,6.8,2.8,'garden',5,false],
]){
  kit.add({x,z,width,depth,wallH,terraceH,role,bays,doubleEave,label:role,baseY:3.4,tiers:width>=58?3:2});
}
const clock=kit.landmark(162,3.51,-380,0,12,'water-clock',astronomicalClock);
kit.finish();
root.updateMatrixWorld(true);

test('御道、踏步鼻端和台阶外的落地石与脚底采样对齐',()=>{
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,1.4);
  let n=0;
  for(const {entry,terrace,plan,paths} of kit.halls){
    for(const {top,end,stairs,mid,span,side} of paths){
      const step=(end-top)/stairs;
      function check(u,d){
        const x=entry.position.x+u,z=entry.position.z+side*(top+d);
        const y=sampleWalkableArchitectureY(x,z);
        assert.ok(Number.isFinite(y),[x,z].join(','));
        ray.ray.origin.set(x,y+.399,z);
        const hit=ray.intersectObject(terrace,true)[0];
        assert.ok(hit&&Math.abs(hit.point.y-y)<.0006,JSON.stringify({x,z,y,mesh:hit?.point.y}));
        n++;
      }
      for(const x of [0,mid?mid+.943:span*.31]){
        check(x,-.131);
        for(let i=0;i<stairs;i++){
          check(x,(i+.5)*step);
          // The continuous central carving ends flush, without a nosing.
          check(x,(i+1)*step+(x===0&&mid?-.005:.016));
          if(i+1<stairs)check(x,(i+1)*step+.023);
        }
        if(plan.label==='garden'&&side<0)check(x,end-top+1.128);
      }
    }
  }
  assert.ok(n>900);
});

test('仪象台按游戏时辰开合两扇顶板、报时，拉远后近景构件可恢复',()=>{
  const here=new T.Vector3(162,9,-363);
  const shutters=clock.children.filter(q=>q.name==='clepsydra-shutter');
  const wheel=clock.getObjectByName('clepsydra-waterwheel');
  const hand=clock.getObjectByName('clepsydra-jack');
  const counts=()=>kit.details.batches.map(b=>b.mesh.count);
  assert.equal(shutters.length,2);
  kit.update(here,0,12);
  assert.ok(shutters.every(b=>b.position.x===0));
  const before=counts(),angle=wheel.rotation.z;
  assert.ok(before.some(n=>n>0));
  kit.update(here,1,22+.173/8);
  assert.ok(Math.abs(shutters[0].position.x)>2.6&&shutters[0].position.x===-shutters[1].position.x);
  assert.ok(hand.rotation.x>.26&&wheel.rotation.z>angle);
  assert.ok(Math.abs(clockPhases(24,1).globe-2*Math.PI)<1e-7);
  kit.update(new T.Vector3(1040,12,-58),0,7);
  assert.ok(!wheel.visible&&counts().every(n=>n===0));
  kit.update(here,0,9);
  assert.ok(wheel.visible);
  assert.deepEqual(counts(),before);
});

test('朝班交替不在眼前消失，单圈回到出发点，夜晚保留值守',()=>{
  const roster=courtRoster(false);
  assert.equal(roster.length,84);
  assert.ok(roster.every(p=>courtDuty(p,8,false)&&courtDuty(p,23,true)));
  const count=roster.filter(p=>courtDuty(p,23,false)).length;
  assert.ok(count>0&&count<roster.length/2);
  for(const p of roster){
    const {curX,curZ}=p;
    walkCourt(p,p.len/p.court.pace,1,{});
    assert.ok(Math.hypot(curX-p.curX,curZ-p.curZ)<.00001);
  }
});

test('巡逻去程、回程和两侧半圆始终匀速，朝向与行进方向一致',()=>{
  for(const loop of [patrolLoop(-31,5,132,5),patrolLoop(11,13,11,-30),patrolLoop(0,1,-18,24,.52)]){
    const a={},b={};
    for(let i=0;i<2048;i++){
      const t=loop.loopLen*i/2048;
      patrolSample(loop,t,a);
      patrolSample(loop,(t+.001)%loop.loopLen,b);
      const dx=b.x-a.x,dz=b.z-a.z;
      assert.ok(Math.abs(Math.hypot(dx,dz)-.001)<.000001);
      assert.ok(dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw)>.000999);
    }
  }
});
