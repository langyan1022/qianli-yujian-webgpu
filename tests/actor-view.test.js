import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createActorView } from '../src/world/actor-view.js';

function lens(){
  const camera=new THREE.PerspectiveCamera(90,1,.1,200);
  camera.coordinateSystem=THREE.WebGPUCoordinateSystem;
  camera.updateProjectionMatrix();
  return camera;
}

test('a turn in photo mode swaps visible actors without using the simulation clock',()=>{
  const camera=lens(), view=createActorView();
  assert.equal(view.sees(0,0,32),true);
  view.update(camera);
  assert.ok(view.changed);
  assert.equal(view.sees(0,0,32),false);
  assert.equal(view.sees(0,0,-32),true);
  assert.equal(view.sees(0,0,5),true);
  view.update(camera);
  assert.ok(!view.changed);
  camera.rotation.y=Math.PI;
  view.update(camera);
  assert.ok(view.changed);
  assert.equal(view.sees(0,0,32),true);
  assert.equal(view.sees(0,0,-32),false);
  view.update(null);
  assert.ok(view.changed);
  assert.equal(view.sees(0,0,-32),true);
});

test('offscreen sunward actor remains if the shadow can cross the edge of frame',()=>{
  const camera=lens(), view=createActorView();
  view.update(camera);
  assert.equal(view.sees(38,0,-32),false);
  view.update(camera,new THREE.Vector3(1,.25,0).normalize());
  assert.equal(view.sees(38,0,-32),true);
  assert.equal(view.sees(-38,0,-32),false);
  assert.equal(view.sees(54,0,-32),false);
});

test('a banking flight camera and zoom use the actual clip planes',()=>{
  const camera=lens(), view=createActorView();
  camera.position.set(14,90,-8);
  camera.rotation.set(-Math.PI/2,0,.43);
  view.update(camera);
  assert.equal(view.sees(14,0,-8),true);
  assert.equal(view.sees(82,0,-8),true);
  assert.equal(view.sees(14,-130,-8),false);
  camera.zoom=2;
  camera.updateProjectionMatrix();
  view.update(camera);
  assert.ok(view.changed);
  assert.equal(view.sees(82,0,-8),false);
});
