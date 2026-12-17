import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {createBianliangGroundAt,createBianliangBridgeSpecs} from '../src/bianliang-terrain-water.js';
import {bridgeHeight} from '../src/bianliang/bridge-profile.js';
import {buildRainbowFair,rainbowKit} from '../src/bianliang/rainbow-fair.js';
import {rainbowMarket} from '../src/bianliang/rainbow-plan.js';
import {createWardLife} from '../src/bianliang/ward-life.js';

const s=createBianliangBridgeSpecs(createBianliangGroundAt()).find(b=>b.heroRainbow);
const heightAt=(x,z)=>bridgeHeight(s,z-s.bz,x-s.bx);

test('Level counters and grade-matched feet on both slopes of the Rainbow bridge',()=>{
  for(const stall of rainbowMarket(s).stalls){
    const g=rainbowKit(s,stall);
    const p=g.stand.attributes.position;
    let error=-1,contacts=0;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),z=p.getZ(i);
      const gap=y-bridgeHeight(s,z);
      if(gap<.028)contacts++;
      error=Math.max(error,-gap);
    }
    assert.ok(contacts>=8&&error<.007);
    const goods=g.goods.attributes.position;
    let top=0;
    for(let i=0;i<goods.count;i++)if(Math.abs(goods.getY(i)-stall.site.y-1.112*stall.site.sy)<.0001)top++;
    assert.ok(top>=36);
  }
});

test('The same trading hours control the fruit seller and the packed crates',()=>{
  const root=new THREE.Group(),colliders=[];
  const fair=buildRainbowFair(root,s,null,colliders);
  const crowd=createWardLife([],{events:fair.lanes,heightAt,palette:[0xc16a4e]});
  const camera=new THREE.Vector3(s.bx,13,s.bz);
  for(const hour of [14,20.9,21,5.49,5.5,23]){
    const closed=hour>=21||hour<5.5;
    fair.update(96,closed?1:0,camera,hour);
    crowd.update(camera,96,closed);
    const routes=[...crowd.active.keys()].filter(r=>r.counter);
    assert.equal(routes.length,closed?12:16);
    assert.equal(routes.some(r=>r.counter.trade==='fruit'),!closed);
    assert.equal(root.getObjectByName('rainbow-day').visible,!closed);
    assert.equal(root.getObjectByName('rainbow-night').visible,closed);
  }
});
