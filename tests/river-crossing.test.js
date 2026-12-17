import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {planLanding,dockHeight,pier,surveyGallery} from '../src/world/ferry-plan.js';
import {quayPoint,onWharf} from '../src/world/fishing-plan.js';
import {fishingWharves} from '../src/world/fishing-villages.js';
import {dockWorkers,onLanding} from '../src/world/ferry-day.js';
import {ferryMotion,oppositeBank,passageClear,ferryTraffic} from '../src/world/river-crossing.js';
import {finalizeWalkableArchitectureSurfaces,sampleWalkableArchitectureY,resetStairAuditLog} from '../src/walkable-surfaces.js';

const level=(x,z)=>Math.max(-.32,.932-z*.144,.871+(z-193)*.138);
const jetty={tipX:0,tipZ:14,dirX:0,dirZ:1};
const find=ground=>oppositeBank(jetty,{ground,boats:[],blocked:()=>false,piers:[],shuttles:[]});

test('避开航道中的暗滩与其他航线，允许缓坡岸的一段浅水留在桩下',()=>{
  const q=find(level);
  assert.ok(q&&q.length>128);
  assert.ok(level(q.shoreX,q.shoreZ)>.78&&level(q.tipX,q.tipZ)<-.22);
  assert.ok(q.shoreZ-q.tipZ>9);
  assert.ok(passageClear(q.from,q.to,level));
  assert.equal(find((x,z)=>z>42&&z<61?.18:level(x,z)),undefined);
  assert.ok(!passageClear(q.from,q.to,(x,z)=>Math.abs(x)>1.262&&z>64&&z<71?0:level(x,z)));
  assert.ok(!passageClear(q.from,q.to,(x,z)=>x>4.31?.02:level(x,z)));
  ferryTraffic(level,[],[{...route(q)}]);
  assert.equal(level.nearFerry(3,121),true);
  assert.equal(level.nearFerry(14,121),false);
});

function route(q){
  const boat=new T.Group();
  boat.scale.setScalar(.94);
  return {boat,from:q.from,to:q.to,linearSpeed:1.36,routeLen:q.length,phase:0,
    startDock:planLanding(0,0,0,14,level,2),endDock:planLanding(q.shoreX,q.shoreZ,q.tipX,q.tipZ,level,7)};
}

test('船头朝航向，泊岸时贴近踏板，退回深水再连续掉头，远处的时刻表也一致',()=>{
  const q=find(level),a=route(q),b=route(q);
  let prev,wait=0;const seen=new Set();
  const ticks=24;
  for(let i=0;i<350*ticks;i++){
    ferryMotion(a,1/ticks);
    const {position:p,rotation:r}=a.boat;
    const dx=-Math.sin(r.y),dz=-Math.cos(r.y);
    if(prev){
      assert.ok(p.distanceTo(prev.p)<.059);
      assert.ok(Math.abs(r.y-prev.yaw)<.084);
      if(a.wake>.904)assert.ok((p.x-prev.p.x)*dx+(p.z-prev.p.z)*dz>0);
      assert.ok(a.boat.userData.travel>=prev.distance-.00001);
    }
    if(a.waiting){
      const dock=a.berth;
      assert.ok(dock&&!a.wake);
      const bow=onWharf(dock,p.x+dx*.94*4.05,p.z+dz*.94*4.05);
      assert.ok(Math.abs(bow.u)<.001);
      assert.ok(Math.abs(bow.v-dock.d-pier.bow-.286)<.001);
      wait++;
      seen.add(dock);
    }
    prev={p:p.clone(),yaw:r.y,distance:a.boat.userData.travel};
  }
  assert.equal(seen.size,2);
  assert.ok(wait>=16*ticks);
  ferryMotion(b,350);
  assert.ok(b.boat.position.distanceTo(a.boat.position)<.00001);
  assert.ok(Math.abs(a.boat.rotation.y-b.boat.rotation.y)<.00001);
});

test('亭门、石阶、斜栈、船埠、水榭共用脚下高程，切换细节不改变行走面',()=>{
  const ramp=(x,z)=>Math.max(-.32,.863+.141*x-.112*z);
  const a=planLanding(0,0,-9,16,ramp,3);
  const b=surveyGallery(70,-3,70,18,level,44);
  assert.ok(b?.lookout);
  assert.equal(surveyGallery(0,0,8,8,()=>1,11),undefined);
  resetStairAuditLog();
  const blocks=[],site=fishingWharves([],blocks,null,[a,b]);
  finalizeWalkableArchitectureSurfaces();
  for(const p of [a,b]){
    for(const camera of [p,{x:421,z:200}]){
      site.update(camera);
      for(let v=p.foot+.03;v<p.d+.995;v+=.056){
        const {x,z}=quayPoint(p,.138,v);
        assert.ok(Math.abs(sampleWalkableArchitectureY(x,z)-dockHeight(p,v))<.001);
      }
    }
    for(const j of dockWorkers(p,1)){
      for(let k=0;k<323;k++){
        const {x,y,z}=onLanding(j,k*.122);
        assert.ok(Math.abs(sampleWalkableArchitectureY(x,z)-y)<.001);
      }
    }
  }
  assert.ok(blocks.some(o=>o.tag==='ferry-bench'));
  assert.ok(blocks.some(o=>o.tag==='ferry-rail'));
  resetStairAuditLog();
});
