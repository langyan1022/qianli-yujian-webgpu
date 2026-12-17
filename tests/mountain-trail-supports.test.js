import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { addMountainTrailSupports, restPavilionClearsTrail } from '../src/song-mountain-sanctuaries.js';
import { box, beam } from '../src/world/world-terrain-merge.js';
import { resetStairAuditLog, sampleWalkableArchitectureY } from '../src/walkable-surfaces.js';

import { Simulation } from '../src/simulation.js';
import { createXianxiaTouringController } from '../src/xianxia-touring-modes.js';
import { headLimit, clipBoom } from '../src/world/hero-clearance.js';

function build(chain, groundAt, colliders = []) {
  resetStairAuditLog();
  const parent = new THREE.Group();
  const materials = {
    stoneBase: new THREE.MeshBasicMaterial(),
    cedarWarm: new THREE.MeshBasicMaterial(),
    cypressDark: new THREE.MeshBasicMaterial(),
  };
  const spans = addMountainTrailSupports(parent, chain, 2.3, groundAt, materials, { box, beam, colliders });
  const meshes = parent.children.filter(c => c.isMesh);
  const supports = meshes.filter(c => c.material === materials.cypressDark && c.geometry.type === 'BoxGeometry' && c.scale.y > .5);
  const feet = meshes.filter(c => c.material === materials.stoneBase && c.geometry.type === 'BoxGeometry');
  const braces = meshes.filter(c => c.material === materials.cedarWarm && c.geometry.type === 'CylinderGeometry');
  return { parent, spans, supports, feet, meshes, braces };
}

test('Shallow switchbacks share a continuous stone bed buried below both road edges', () => {
  const groundAt = (x, z) => 10 - .27 * x - .04 * z;
  const chain = [[0, 10.6, 0], [0, 10.5, 2.65], [1.2, 10.2, 4.6]];
  const { spans, meshes } = build(chain, groundAt);
  assert.ok(spans.every(s => !s.wood));
  assert.equal(meshes.length, 1);
  const pos = meshes[0].geometry.getAttribute('position');
  // Check the corner, both terminations and each half span on both sides.
  const buried = new Set();
  for (let i = 0; i < pos.count; ++i) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y <= groundAt(x, z) - .47) buried.add([x, z].join(','));
  }
  assert.equal(buried.size, 10);
});

test('Gorge trestles reach the rock under a 27 m drop, share piers and carry a walkable deck', () => {
  const groundAt = (x, z) => 3 + .18 * x + .05 * z;
  const chain = [[0, 30, 0], [0, 29.5, 2.65], [0, 29.2, 5.3], [2.1, 29, 7]];
  const { parent, spans, supports, feet, meshes, braces } = build(chain, groundAt);
  assert.ok(spans.every(s => s.wood));
  assert.ok(parent.getObjectByName('mountain-trail-timber-deck'));
  assert.equal(supports.length, chain.length * 2);
  assert.equal(feet.length, supports.length);
  for (const post of supports) {
    const { x, y, z } = post.position;
    const foot = feet.find(f => f.position.x === x && f.position.z === z);
    const ground = groundAt(x, z);
    assert.ok(post.scale.y > 23);
    assert.ok(foot.position.y - foot.scale.y / 2 < ground - .3);
    assert.ok(foot.position.y + foot.scale.y / 2 >= y - post.scale.y / 2);
  }
  assert.ok(braces.length >= spans.length * 2);
  for (const { mid } of spans) {
    assert.ok(Math.abs(sampleWalkableArchitectureY(mid.x, mid.z) - mid.y - .024) < 1e-5);
    assert.equal(sampleWalkableArchitectureY(mid.x, mid.z, groundAt(mid.x, mid.z)), -Infinity);
  }
  const triangles = meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0);
  assert.ok(triangles < 220 * spans.length, `excessive trestle geometry: ${triangles}`);
});

function ravine() {
  const colliders = [];
  build([[0, 10, -6], [0, 11.2, 0], [0, 12.4, 6]], () => 7.5, colliders);
  const sim = new Simulation(colliders), p = sim.state.player;
  const surfaceYAt = (x, z, y = p.position[1]) => Math.max(7.5, sampleWalkableArchitectureY(x, z, y));
  const tour = createXianxiaTouringController({
    scene: new THREE.Scene(), sim, heroPlayer: new THREE.Group(), surfaceYAt, isWaterAt: () => false,
  });
  p.position = [0, 7.5, 1.5];
  p.yaw = 0;
  return { sim, p, tour };
}

test('木栈下面能走通，跳跃、二段跳和御剑起飞都不能越过斜板', () => {
  const { sim, p, tour } = ravine();
  assert.ok(tour.setMode('walk'));
  assert.equal(p.position[1], 7.5);
  let highest = 0;
  for (let i=0; i<90; ++i) {
    tour.update(1/30, i/30, { jump: i===0 || i===11 });
    highest = Math.max(highest, p.position[1]);
  }
  assert.ok(highest>8.25 && highest+1.856 < 11.5-.205, 'jump apex '+highest);
  assert.equal(p.position[1], 7.5);
  assert.equal(tour.setMode('flight'), false);
  assert.equal(tour.mode, 'walk');
  assert.equal(tour.setMode('flight',{silent:true}),false);
  const saved=[...p.position];
  assert.ok(tour.setMode('flight',{relocate:true,silent:true}));
  assert.deepEqual(p.position,saved);
  assert.deepEqual(p.velocity,[0,0,0]);
  assert.ok(tour.setMode('walk',{silent:true}));
  assert.deepEqual(p.position,saved);
  assert.equal(sampleWalkableArchitectureY(0, 1.5, 10.4), -Infinity);
  for (let i=0; i<48; ++i) tour.update(1/30, i/30+3, {forward:1});
  assert.ok(p.position[2]<0);
  assert.equal(p.position[1],7.5);
  assert.ok(headLimit(sim,0,-2,7.5)<headLimit(sim,0,2,7.5)-.7);
  const end = clipBoom(sim, 0,9,0, new THREE.Vector3(0,14,0));
  assert.ok(end.y>10 && end.y<11);
});

test('横枋和斜撑遮挡跟随镜头，斜撑空隙仍可穿过，不会把人垫到上层', () => {
  const { sim }=ravine();
  const brace=sim.colliders.find(o=>o.tag==='trestle-frame'&&o.deck&&o.cx>.5);
  assert.ok(brace);
  const {cx,cz,deck}=brace,y=deck.top-deck.depth*.5;
  assert.equal(sim.pointHitsCollider(cx,y,cz,.05),true);
  assert.equal(sim.pointHitsCollider(cx,y-.71,cz,.05),false);
  assert.equal(sim.boxSurfaceBelow(cx,cz,y),-Infinity);
  const eye=clipBoom(sim,0,y,cz,new THREE.Vector3(2.3,y,cz));
  assert.ok(eye.x>.5&&eye.x<cx-.14);
  const gap=clipBoom(sim,0,y-.79,cz,new THREE.Vector3(2.3,y-.79,cz),.08);
  assert.equal(gap.x,2.3);
  const sill=clipBoom(sim,0,9,0,new THREE.Vector3(0,12,0));
  assert.ok(sill.y<10.63&&sill.y>10.43);
});

test('斜栈两面挡住疾飞，踏面仍可上下坡，转弯处按本地纵坐标测高', () => {
  const { sim, p, tour } = ravine();
  for(const lift of [1,-1]){
    p.position=[0,lift>0?7.9:17,1.5];
    p.velocity=[0,0,0];
    for(let i=0;i<36;i++)sim.update(1/20,{lift});
    assert.ok(lift>0 ? p.position[1] < 9 : p.position[1] > 11.5);
  }
  p.position=[0,13,-4.8];
  assert.ok(tour.setMode('walk'));
  p.yaw=Math.PI;
  for(let i=0;i<120;i++){
    tour.update(1/60,i/60,{forward:1,boost:true});
    assert.ok(Math.abs(p.position[1]-11.224-.2*p.position[2])<.06);
  }
  assert.ok(p.position[2]>2.8);
  assert.ok(tour.setMode('flight'));
  assert.ok(p.position[1]>14);
  const colliders=[];
  build([[4,11,4],[8,13,7]],()=>2,colliders);
  const slope = new Simulation(colliders);
  assert.ok(Math.abs(slope.boxSurfaceBelow(5,4.75,12)-11.524)<.001);
  assert.ok(Math.abs(slope.boxSurfaceBelow(7,6.25,13)-12.524)<.001);
  assert.equal(slope.contactAt([5,8,4.75]),null);
  assert.ok(slope.contactAt([5,10,4.75]));
  assert.equal(slope.contactAt([4.9,10,7.9]),null);
});

test('A narrow ravine between shallow endpoints still gets its own supported span', () => {
  const groundAt = (x, z) => x > 0 && Math.abs(z - 4) < .6 ? 2 : 15.8;
  const chain = [[0, 16, 0], [0, 16, 2.6], [0, 16, 5.4], [0, 16, 8]];
  const { spans, supports, braces } = build(chain, groundAt);
  assert.deepEqual(spans.map(s => s.wood), [false, true, false]);
  assert.equal(supports.length, 1);
  assert.ok(supports[0].position.x > 0 && supports[0].position.z === 4);
  assert.ok(braces.length >= 3, 'longitudinal and transverse bracing');
});

test('Rotated pavilion eaves clear the full width of a bend, including the inside corner', () => {
  const chain = [[-5, 20, -5], [5, 19, 5], [9, 18, 5]];
  const yaw = Math.PI / 4;
  // Both adjacent road samples are outside the roof yet the span crosses its corner.
  assert.equal(restPavilionClearsTrail(2.7, -2.7, yaw, chain, 2.3), false);
  assert.equal(restPavilionClearsTrail(4.3, -4.3, yaw, chain, 2.3), true);
  assert.equal(restPavilionClearsTrail(8, 8, yaw, chain, 2.3), false);
});
