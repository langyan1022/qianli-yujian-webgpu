import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { courtyardActors } from './helpers/courtyard-actors.js';
import { fieldHands } from '../src/bianliang/field-hands.js';
import { createWardLife } from '../src/bianliang/ward-life.js';
import { sampleBend,vergeLife } from '../src/bianliang/verge-life.js';
import { closeStalks,tillers } from '../src/world/field-plants.js';
import { vergeCrops } from '../src/bianliang/verge-crops.js';
import { vergePlots } from '../src/bianliang/east-verge.js';
import { vergeTerrain } from '../src/bianliang/verge-earth.js';

test('镶入地面的田埂、车辙与庄稼位置对应，连根运动的叶簇和近景穗头有完整法线',()=>{
  const groundAt={meshGroundAt:(x,z)=>2.201+.00021*(x+z-2510)};
  const root=new THREE.Group(),instancedGroup=new THREE.Group();
  const crop=vergeCrops({groundAt,root,instancedGroup},vergePlots);
  const paths=vergeTerrain(groundAt);
  assert.equal(crop.beds,29);
  assert.equal(instancedGroup.children.length,6);
  assert.ok(crop.counts.wheat>9000&&crop.counts.rape>2000);
  assert.ok(paths.at(1675,1008.8)>2.2);
  assert.equal(paths.at(1656,1007),undefined);
  for(const [name,x0,x1,z0,z1] of vergePlots){
    assert.ok(crop.counts[name]>0);
    for(let x=x0+.65;x<=x1-.65;x+=.75)for(let z=z0+.65;z<=z1-.65;z+=.71){
      const dy=crop.at(x,z)-groundAt.meshGroundAt(x,z);
      assert.ok(dy>.015&&dy<.128);
      assert.ok(paths.clearance(x,z)>.15);
    }
  }
  for(const kind of ['wheat','rape','greens'])for(const g of [closeStalks(kind),tillers(kind)]){
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
    assert.ok(g.index.count>6&&g.index.array.every(i=>i<g.attributes.position.count));
    const n=new THREE.Vector3(),attr=g.attributes.normal;
    for(let i=0;i<attr.count;i++)assert.ok(n.fromBufferAttribute(attr,i).length()>.99);
  }
});

test('农户起身答话后恢复手上活计，入夜收筐，远处居民与近景角色不重复占位',async()=>{
  const root=new THREE.Group(),cam=new THREE.Vector3(1672.927,3.87,995.379);
  const events=vergeLife();
  const life=createWardLife([],{events,heightAt:()=>2.225,clear:()=>true,palette:[0x743254]});
  const crew=fieldHands(root,life.active,()=>2.225,await courtyardActors());
  const player={position:[cam.x,2.225,cam.z],yaw:2.694};
  function step(t,night=false){
    life.update(cam,t,night);
    crew.update(cam,t,cam);
    const seen=new Set();
    for(const [route,{p,person}] of crew.slots){
      assert.ok(route.field&&person.bin.visible&&person.actor.visible);
      assert.equal(p,life.active.get(route));
      assert.ok(p.inField&&!seen.has(p));
      seen.add(p);
      person.actor.updateMatrixWorld(true);
      for(const b of person.skin.skeleton.bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite));
    }
  }
  for(let i=0;i<25;i++)step(1+i*.1);
  assert.ok(crew.stats.working>0);
  const first=crew.nearby(player);
  assert.equal(first.label,'问麦收');
  assert.equal(crew.nearby({...player,yaw:player.yaw+Math.PI}),undefined);
  const lines=[];
  assert.ok(first.respond(text=>lines.push(text)));
  assert.ok(crew.answerWave(player,text=>lines.push(text)));
  assert.equal(first.respond(()=>{}),false);
  assert.equal(crew.answerWave(player,()=>{}),false);
  step(4.72);
  step(6.43);
  assert.ok(crew.nearby(player).respond(text=>lines.push(text)));
  assert.equal(new Set(lines).size,3);
  step(13,true);
  assert.equal(crew.stats.working,0);
  assert.ok(![...life.active.values()].some(p=>p.inField));
  assert.equal(crew.nearby(player),undefined);
  assert.ok(!crew.root.children.some(o=>o.visible));
});

test('曲线路线按弧长匀速经过岔口，面向随路径连续转动',()=>{
  for(const {plans:[{path,field}]} of vergeLife()){
    if(field)continue;
    let prev=sampleBend(path,0);
    for(let i=1;i* .125<=path.length;i++){
      const q=sampleBend(path,i*.125);
      const d=Math.hypot(q.x-prev.x,q.z-prev.z);
      assert.ok(Math.abs(d-.125)<.012);
      assert.ok(q.ux*prev.ux+q.uz*prev.uz>.938);
      prev=q;
    }
  }
});
