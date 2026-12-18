import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three/webgpu';
import {coachRoad} from '../src/world/coach-road.js';
import {ferryQuay} from '../src/world/qingxi-ferry.js';
import {home,homeSeats,onRetreatIsland} from '../src/world/retreat-plan.js';

test('小院、客船石阶和两旁货栈留给行人，车马能在渡口平台转身',()=>{
  for(const {x,z} of homeSeats)assert.ok(onRetreatIsland(x,z));
  assert.ok(onRetreatIsland(home.x,home.z-5.627));
  const x=178;
  const q=ferryQuay(new Group(),x,()=>0,()=>{});
  assert.ok(!onRetreatIsland(x,q.z));
  const path=coachRoad((u,v,r)=>q.landing(u,v,r)?NaN:Math.max(1.1,q.sample(u,v)));
  for(const dx of [0,11.543,-16,16]){
    assert.equal(path.fits(x+dx,q.bank+3.5,0),false);
    assert.equal(path.fits(x+dx,q.bank+3.7,0),true);
    assert.equal(path.fits(x+dx,q.z,Math.PI/2),true);
  }
  for(const t of q.steps){
    const z=(t.hi+t.lo)/2;
    assert.equal(q.sample(x,z),t.level);
    assert.equal(path.fits(x,z,0),false);
  }
});

test('清溪渡头的干燥岸坎也要刹车，不能等车身掉下去才拦',()=>{
  const road=coachRoad((x,z)=>z< -16?.46:2.5);
  assert.notEqual(road.start(0,0,0).yaw,0);
  assert.equal(road.fits(0,-12.7,0),true);
  assert.equal(road.fits(0,-13,0),false);
  assert.equal(road.fits(0,-11.9,0),true);
  assert.equal(road.fits(0,-15,Math.PI),false);
});

test('车轴、内外轮、前蹄、车尾和掉头时的马首均需留在路上',()=>{
  const rim=coachRoad((x,z)=>x>1&&z>0?NaN:2);
  assert.equal(rim.fits(0,0,0),false);
  assert.equal(rim.fits(-.3,0,0),true);
  assert.equal(coachRoad(x=>x< -1?.7:2).fits(0,0,0),false);
  assert.equal(coachRoad((x,z)=>z< -2.3?.8:2).fits(0,0,0),false);
  assert.equal(coachRoad((x,z)=>z>1?NaN:2).fits(0,0,0),false);
  const gate=coachRoad(x=>x>3?NaN:2);
  assert.equal(gate.fits(0,0,0),true);
  assert.equal(gate.fits(0,0,Math.PI/2),false);
  assert.equal(coachRoad(()=>NaN).start(0,0,0),null);
});

test('桥坡和开阔官道保持来向，静态边界在礼让仪仗时仍生效',()=>{
  const road=coachRoad((x,z,r,opts)=>{
    if(Math.abs(x)+r>2)return NaN;
    if(z>29&&!opts?.ignoreDynamic)return NaN;
    return 1+Math.max(0,3-Math.abs(13-z)*.297);
  });
  assert.equal(road.start(0,0,Math.PI).yaw,Math.PI);
  for(let z=0;z<=25;z+=.22)assert.ok(road.fits(0,z,Math.PI));
  assert.equal(road.fits(0,27,Math.PI),false);
  assert.equal(road.fits(0,27,Math.PI,{ignoreDynamic:true}),true);
  assert.equal(road.fits(.94,27,Math.PI,{ignoreDynamic:true}),false);
});
