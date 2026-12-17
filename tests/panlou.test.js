import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {palaceService} from '../src/bianliang/palace-service.js';
import {wardVendors} from '../src/bianliang/market-vendors.js';
import {buildPanlouMarket} from '../src/bianliang/rainbow-fair.js';
import {houses,hall} from '../src/bianliang/panlou-plan.js';
import {riverTrio,riverParts,riverPeriod} from '../src/bianliang/river-score.js';

const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'));
const camera=s=>new T.Vector3(s.x,8,s.z);
const staff=()=>palaceService(new T.Group(),{halls:[],pavilions:[],riverHouses:houses},()=>2.6,pack);

test('潘楼花市 · 伞下有摊主和递花动作，收摊后撤走鲜花与交互点',()=>{
  const scene=new T.Group(),blocks=[];
  const fair=buildPanlouMarket(scene,null,blocks);
  assert.equal(fair.stalls.length,8);
  assert.equal(blocks.length,8);
  const route=fair.lanes.flatMap(l=>l.plans).find(a=>a.counter.trade==='flower');
  assert.ok(route&&!route.night);
  const {x,z,ux,uz}=route.path,y=hall.base+hall.yard;
  const active=new Map([[route,{curX:x,curY:y,curZ:z}]]);
  const sellers=wardVendors(scene,active,pack);
  const visitor={position:[x+3.439*ux,y,z+3.439*uz],yaw:Math.atan2(-ux,uz)};
  const cam=new T.Vector3(...visitor.position);
  fair.update(.4,0,cam,11);
  sellers.update(cam,.4);
  const opt=sellers.nearby(visitor);
  assert.equal(opt.label,'赏牡丹');
  let words;
  assert.ok(opt.respond(line=>{words=line;}));
  assert.match(words,/洛陽名花/);
  const obj=sellers.root.getObjectByName('sample-flower');
  const rest=obj.position.clone();
  sellers.update(cam,1.32);
  assert.ok(obj.position.y>rest.y&&obj.position.z>rest.z);
  const day=scene.getObjectByName('panlou-day'),night=scene.getObjectByName('panlou-night');
  assert.ok(day.visible&&!night.visible);
  active.clear();sellers.update(cam,8.19);
  fair.update(8.19,1,cam,21);
  assert.ok(!day.visible&&night.visible);
  assert.equal(sellers.nearby(visitor),undefined);
});

test('三楼分班 · 展簪过柜不穿台面，掌心随动，二楼和一楼各自落座',()=>{
  const service=staff(),{shops}=service;
  for(const [j,site] of houses.entries()){
    service.update(0,12,camera(site));
    const {jobs,cast}=shops.lists[j];
    assert.equal(cast.filter(p=>p?.actor.visible).length,jobs.length);
    for(const [i,p] of cast.entries()){
      assert.equal(p.actor.position.y,hall.base+jobs[i].level);
    }
  }
  const hand=new T.Vector3(),end=new T.Vector3();
  const {jobs,cast}=shops.lists[0];
  const p=cast[jobs.findIndex(j=>j.kind==='counter')];
  const cam=camera(houses[0]);
  let highest=0;
  for(let i=0;i<400;i++){
    service.update(i/400*10.824,12,cam);
    const {prop,actor}=p;
    actor.worldToLocal(p.rig.arms[1].wrist.localToWorld(hand.set(0,.074,-.059)));
    assert.ok(hand.distanceTo(prop.position)<.001);
    for(const s of [-1,1]){
      actor.worldToLocal(prop.localToWorld(end.set(0,0,s*.158)));
      assert.ok(end.y>.935);
      highest=Math.max(highest,end.y);
    }
  }
  assert.ok(highest>1.305);
  service.update(12,2,cam);
  assert.ok(!p.actor.visible);
});

test('汴水归舟 · 完整合奏按曲谱逐音触发，离场再返回不补弹旧拍',()=>{
  const service=staff(),{shops}=service;
  const cam=camera(houses[2]);
  const heard=[];
  shops.trio.setSound((...note)=>heard.push(note));
  for(let i=0;i<=560;i++)service.update(riverPeriod*i/560,15,cam);
  assert.equal(shops.trio.stats.players,3);
  for(const mark of riverTrio){
    const emitted=heard.filter(n=>n[3]===mark.kind);
    const score=riverParts[mark.kind].filter(n=>n.frequency);
    assert.equal(emitted.length,score.length);
    for(const [x,y,z,,hz,level,span] of emitted){
      assert.ok(Math.hypot(x-mark.x,z-mark.z)<1.5&&y>mark.y);
      assert.ok(score.some(n=>n.frequency===hz&&n.level===level&&n.span===span));
    }
  }
  assert.equal(heard.length,154);
  service.update(riverPeriod+.5,15,camera(houses[0]));
  assert.equal(shops.stats.players,0);
  service.update(riverPeriod*4+.01,15,cam);
  assert.equal(heard.length,154);
  service.update(210,3,cam);
  assert.equal(shops.trio.stats.players,0);
});
