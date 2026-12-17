import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {quayDeliveries,deliveryAt} from '../src/world/handcart.js';
import {gripWidth,gripHeight,gripBack,rimRadius} from '../src/world/handcart-art.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';
import {actorContact} from '../src/world/actor-contact.js';

const height=(x,z)=>2+.079*z-.037*x;
const banks=[-1,1].map(side=>({
  side, spot:(i,d)=>[side*d,height(side*d,-i),-i],
}));
const q=quayDeliveries(new THREE.Group(),{banks},height);

test('cargo and rotating wheel follow the same continuous arc length at both ends of a delivery',()=>{
  assert.equal(q.merchants.length,9);
  for(const {route,rolling,chassis} of q.merchants){
    assert.equal(rolling.parent,chassis.parent);
    for(const obj of [rolling,chassis]){
      const p=obj.geometry.attributes.position;
      assert.ok(p.array.every(Number.isFinite));
      assert.ok(p.count>256);
    }
    const start=deliveryAt(route,0,height);
    const end=deliveryAt(route,2*route.half,height);
    assert.ok(Math.abs(end.travelled-start.travelled-2*route.length)<1e-6);
    assert.ok(Math.hypot(start.x-end.x,start.z-end.z)<1e-6);
    assert.ok(Math.abs(start.yaw-end.yaw)<1e-6);
    const stop=route.move+route.stop+2*route.half-route.offset;
    const a=deliveryAt(route,stop,height),b=deliveryAt(route,stop+route.turn,height);
    assert.ok(Math.abs(a.travelled-b.travelled)<1e-7);
    assert.ok(Math.abs(Math.abs(b.yaw-a.yaw)-Math.PI)<1e-7);
    assert.equal(a.walk,0);
  }
});

test('both palms stay on the handles and the support shoe follows a sloping quay during turns',async()=>{
  q.dress(await courtyardActors());
  const v=new THREE.Vector3(),palm=new THREE.Vector3(),sole=new THREE.Vector3();
  let turns=0,contacts=0;
  for(let i=0;i<2050;i++){
    q.update(i/23,null);
    for(const {at,rig,legs,chassis,rolling,cart} of q.merchants){
      assert.ok(Math.abs(rolling.rotation.x*rimRadius-at.travelled)<1e-7);
      assert.ok(Math.abs(cart.position.y-rimRadius-at.y)<1e-7);
      for(let k=0;k<2;k++){
        rig.arms[k].wrist.localToWorld(palm.set(0,PALM_FORWARD,-PALM_DEPTH));
        chassis.localToWorld(v.set(k?-gripWidth:gripWidth,gripHeight,-gripBack));
        assert.ok(palm.distanceTo(v)<.005);
        contacts++;
        if(!at.pivot)continue;
        legs[k].shoe.getWorldPosition(sole);
        const lift=sole.y-height(sole.x,sole.z)-legs[k].initial.y;
        assert.ok(lift>=-.004&&lift<.082);
        turns++;
      }
    }
  }
  assert.ok(turns>5000);
  assert.equal(contacts,36900);
});

test('the player feels the chassis and porter, with no ghost collision after culling',()=>{
  q.update(7,null);
  const {at}=q.merchants[0];
  function touches(x,y,z){
    const shape=actorContact(x,y,z,.34);
    q.collectActors(shape);
    return shape.solve().hit;
  }
  assert.ok(touches(at.x,at.y,at.z));
  assert.ok(touches(at.footX,at.footY,at.footZ));
  q.update(8,{x:2000,z:1542});
  assert.equal(touches(at.x,at.y,at.z),false);
});
