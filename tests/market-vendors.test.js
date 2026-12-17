import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { courtyardActors } from './helpers/courtyard-actors.js';
import { createWardLife } from '../src/bianliang/ward-life.js';
import { wardVendors } from '../src/bianliang/market-vendors.js';
import { PALM_FORWARD,PALM_DEPTH } from '../src/world/household-grip.js';

test('摊贩只占一个居民位置，转身递物仍在掌心。收摊、远行和转过九十度的下一街区都清除旧位置',async()=>{
  const wards=['marketPlaza','commercial'].map((key,id)=>{
    const x=id*168,yaw=id*Math.PI*.5;
    return {key,id,yaw,c:Math.cos(yaw),s:Math.sin(yaw),gx:x,gz:0,x,z:0,y:2.6,sy:1,
      floor:2.88,scX:.95,scZ:1.06,open:true,hw:18.1,hd:18.2};
  });
  const life=createWardLife(wards,{heightAt:()=>2.88,clear:()=>true,palette:[0]});
  const vendors=wardVendors(new T.Group(),life.active,await courtyardActors());
  const cam=new T.Vector3(0,4,0),p=new T.Vector3(),q=p.clone();
  let time=0;
  function update(x,y=4,night=false){
    time+=.183;
    cam.set(x,y,0);
    life.update(cam,time,night);
    vendors.update(cam,time,cam);
    const seen=new Set();
    for(const [route,slot] of vendors.slots){
      assert.equal(life.active.get(route),slot.p);
      assert.equal(slot.p.atCounter,true);
      assert.ok(!seen.has(slot.p)&&slot.person.actor.visible);
      seen.add(slot.p);
      const {rig,item}=slot.person;
      rig.arms[0].wrist.localToWorld(p.set(0,PALM_FORWARD,-PALM_DEPTH));
      assert.ok(p.distanceTo(item.getWorldPosition(q))<.001);
    }
    assert.equal([...life.active.values()].filter(a=>a.atCounter).length,seen.size);
    return seen.size;
  }
  for(const site of wards){
    const n=site.id?3:4;
    update(site.x);
    assert.equal(update(site.x),n);
    for(const [route] of vendors.slots){
      const {x,z,ux,uz}=route.path;
      const player={position:[x+ux*3.398,2.88,z+uz*3.398],yaw:Math.atan2(-ux,uz)};
      const option=vendors.nearby(player);
      assert.ok(option.respond(()=>{}));
      assert.ok(!vendors.nearby({...player,yaw:player.yaw+Math.PI}));
      assert.ok(vendors.answerWave(player,()=>{}));
      assert.equal(option.respond(()=>{}),false);
      assert.equal(vendors.answerWave(player,()=>{}),false);
      for(let i=0;i<18;i++)update(site.x);
      for(let i=0;i<20;i++)update(site.x);
    }
    assert.equal(update(site.x,4,true),n-1);
    assert.equal(update(site.x,120),0);
    assert.equal(vendors.root.children.filter(o=>o.visible).length,0);
  }
  assert.equal(vendors.stats.visits,7);
  assert.equal(vendors.stats.replies,7);
});
