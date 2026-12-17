import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {createWardLife} from '../src/bianliang/ward-life.js';
import {wardVendors} from '../src/bianliang/market-vendors.js';
import {buildTempleFair} from '../src/bianliang/rainbow-fair.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';

test('相国寺庙市的名号、出样、招呼与收摊跟随同一个摊主',async()=>{
  const root=new T.Group(),colliders=[];
  const fair=buildTempleFair(root,3,null,colliders);
  const life=createWardLife([],{events:fair.lanes,heightAt:()=>3,palette:[0x854336]});
  const vendors=wardVendors(root,life.active,await courtyardActors());
  const names=new Set(),serials=new Set(),trades=new Set();
  const cam=new T.Vector3(),p=new T.Vector3(),q=new T.Vector3();
  let time=0;
  function update(hour=10){
    const closed=hour>=21||hour<5.5;
    time+=.174;
    fair.update(time,Number(closed),cam,hour);
    life.update(cam,time,closed);
    vendors.update(cam,time,cam);
  }
  assert.equal(fair.stalls.length,24);
  assert.equal(colliders.length,24);
  assert.equal(fair.sources.length,24);
  for(const {plans} of fair.lanes)for(const route of plans){
    const {x,z,ux,uz}=route.path,{trade,vendor,serial}=route.counter;
    names.add(vendor[0]);serials.add(serial);trades.add(trade);
    const position=[x+ux*3.43,3,z+uz*3.43];
    const player={position,yaw:Math.atan2(-ux,uz)};
    cam.fromArray(position);cam.y+=1.614;
    for(let i=0;i<9;i++)update();
    const slot=vendors.slots.get(route);
    assert.ok(slot&&slot.p===life.active.get(route),vendor[0]);
    const {item,rig}=slot.person;
    assert.equal(item.name,'sample-'+trade);
    const message=[];
    for(let j=0;j<2;j++){
      assert.ok(vendors.nearby(player).respond(line=>message.push(line)));
      assert.ok(message[j].includes(vendor[0])&&message[j].includes(vendor[j+1]));
      for(let i=0;i<23;i++){
        update();
        rig.arms[0].wrist.localToWorld(p.set(0,PALM_FORWARD,-PALM_DEPTH));
        assert.ok(item.getWorldPosition(q).distanceTo(p)<.001);
      }
    }
  }
  assert.deepEqual([names.size,serials.size,trades.size],[24,24,8]);
  assert.equal(vendors.stats.visits,48);
  cam.set(265,5,305);
  for(const hour of [20.99,21,5.499,5.5]){
    update(hour);
    const open=hour>=5.5&&hour<21;
    assert.equal(life.active.size,open?24:5);
    for(const r of life.active.keys())assert.ok(open||['tea','steam'].includes(r.counter.trade));
    assert.equal(root.getObjectByName('xiangguo-day').visible,open);
    assert.equal(root.getObjectByName('xiangguo-night').visible,!open);
  }
  cam.set(0,136,0);
  update();
  assert.equal(life.active.size,0);
  assert.equal(vendors.slots.size,0);
  assert.equal(root.getObjectByName('xiangguo-fair').visible,false);
});
