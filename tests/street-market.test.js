import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {streetMarket} from '../src/world/street-market.js';
import {shopPoint} from '../src/world/shop-plan.js';
import {insideCollider} from '../src/simulation.js';
import {PALM_DEPTH,PALM_FORWARD} from '../src/world/household-grip.js';

const root=new THREE.Group(),parent=new THREE.Group(),colliders=[],lamps=[];
const walk=(x,z)=>3+(x-178)*.0134-(z-886)*.036;
const fair=streetMarket(root,parent,walk,null,colliders,lamps);

test('trestles, canopies and parasols block the camera without closing the two main footways',()=>{
  assert.equal(fair.sites.length,18);
  for(const site of fair.sites){
    const hit=(u,v,h,r=.16)=>colliders.some(c=>insideCollider(shopPoint(site,u,h,v).slice(0,3),c,r));
    assert.ok(hit(0,0,.58)&&hit(0,0,2.461));
    assert.ok(!hit(.45,.935,1.44,.34));
    if(site.index>=14)continue;
    for(let i=-12;i<=12;i++){
      const [x,y,z]=shopPoint(site,i*.134,1,0);
      const lane=site.index<=6?[178+3.61*Math.sign(x-178),y,z]:[x,y,886+3.61*Math.sign(z-886)];
      assert.ok(!colliders.some(c=>insideCollider(lane,c,.696)),site.index);
    }
  }
});

test('all 27 market actors keep their grip while offering food, waving and paying',async()=>{
  fair.dress(await courtyardActors());
  const hand=new THREE.Vector3(),goal=new THREE.Vector3();
  assert.equal(fair.people.length,27);
  let grips=0;
  for(let i=0;i<300;i++){
    fair.update(i/26,null,12);
    if(i===7){
      for(const site of fair.sites){
        const pl={position:shopPoint(site,0,0,1.577).slice(0,3),yaw:-site.yaw};
        assert.ok(fair.greet(pl,true)?.includes('挥了挥手'));
      }
    }
    for(const p of fair.people){
      const {rig,item,armIndex,actor}=p;
      assert.ok(actor.visible&&rig);
      const q=actor.position;
      assert.equal(q.y,walk(q.x,q.z));
      rig.arms[armIndex].wrist.localToWorld(hand.set(0,PALM_FORWARD,-PALM_DEPTH));
      item.getWorldPosition(goal);
      assert.ok(goal.distanceTo(hand)<.002,p.site.kind);
      grips++;
    }
  }
  assert.equal(grips,8100);
});

test('market goes quiet at night and the morning steamer reopens to customers',()=>{
  const site=fair.sites[10];
  const position=shopPoint(site,0,0,2.3).slice(0,3),eye=new THREE.Vector3().fromArray(position);
  const guest={position,yaw:-site.yaw};
  fair.update(30,eye,1);
  assert.equal(fair.greet(guest),null);
  assert.ok(fair.people.every(p=>!p.actor.visible));
  assert.ok(fair.sites.every(s=>!s.stock.visible));
  assert.equal(fair.steam.steam.visible,false);
  fair.update(31,eye,10);
  assert.ok(fair.greet(guest)?.includes('新蒸包子'));
  assert.ok(fair.steam.steam.count>=10);
  assert.equal(fair.greet({...guest,yaw:Math.PI-site.yaw}),null);
});
