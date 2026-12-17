import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { localLights } from '../src/local-lights.js';

test('静态灯光按距离取样，角色灯独立，移动和入夜时复用相同光源',()=>{
  const root=new THREE.Group(), house=new THREE.Group();
  root.add(house);
  house.position.x=120;
  const fill=new THREE.PointLight(0xffffff,.4,3);
  root.add(fill);
  for(const x of [0,70,140,165]){
    const light=new THREE.PointLight(0xffeeaa,20,16);
    light.position.set(x,3,1);
    house.add(light);
  }
  const lamps=[new THREE.Vector3(0,1,0)];
  const pool=localLights(root,{capacity:2,lamps,keep:fill});
  const ids=pool.slots.map(l=>l.id);
  assert.equal(pool.count,5);
  assert.equal(ids.length,2);
  assert.equal(fill.visible,true);
  assert.ok(house.children.every(l=>!l.visible));
  pool.update(new THREE.Vector3(120,2,0),0);
  assert.equal(pool.slots[0].position.x,120);
  assert.equal(pool.slots[0].intensity,20);
  assert.equal(pool.slots[1].intensity,0);
  pool.update(new THREE.Vector3(),0);
  assert.equal(pool.slots[0].intensity,0);
  pool.update(new THREE.Vector3(),1);
  assert.ok(pool.slots[0].intensity>0);
  assert.deepEqual(pool.slots[0].position,lamps[0]);
  pool.update(new THREE.Vector3(271,0,0),1);
  assert.ok(pool.slots.every(l=>l.intensity>0));
  assert.deepEqual(pool.slots.map(l=>l.id),ids);
});

test('门前反射光和晚灯交接，天色转暗不占用额外光槽',()=>{
  const root=new THREE.Group();
  const viewer=new THREE.Vector3(153,3,893);
  const pos=viewer.clone().add(new THREE.Vector3(1.32,2.42,.13));
  const openings=[{pos,color:new THREE.Color(0xffe9ca),range:5.7,power:4,decay:1.764}];
  const streetLights=[[153,5.66,894,.71,true]];
  const {slots,update}=localLights(root,{capacity:2,openings,streetLights});
  update(viewer,0);
  assert.deepEqual(slots[0].position,pos);
  assert.equal(slots[0].intensity,4);
  assert.equal(slots[1].intensity,0);
  update(viewer,.43);
  assert.ok(slots.every(l=>l.intensity>1.65));
  update(viewer,.789);
  update(viewer,.79);
  assert.equal(slots[1].intensity,0);
  assert.equal(slots[0].intensity,.71*7.57);
  assert.equal(root.children.length,2);
});
