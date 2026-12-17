import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createEastMarketSchedule, eastMarketAlley } from '../src/bianliang/east-market-layout.js';
import { createBianliangGroundAt, BIANLIANG_SPEC } from '../src/bianliang-terrain-water.js';
import { createBianliangLivingCrowd } from '../src/bianliang-living-crowd.js';
import { createStaticPersonGrid } from '../src/world-solid-grounding.js';

test('静态看客面朝戏台，打烊后移出碰撞格，路网和同格其他居民保持原样', () => {
  const audience = { x: 398, z: 608, mode: 'idle', phase: 1, eastMarket: 'stage' };
  const neighbor = { x: 398.5, z: 608, mode: 'idle', phase: 2, yaw: 1 };
  const walker = { mode: 'walk', phase: 1, eastMarket: true };
  const through = { ...walker, isGraph: true };
  const groups = [{ role: 'child', list: [audience, neighbor, walker, through] }];
  const index = createStaticPersonGrid(groups);
  const cell = [...index.grid.values()][0];
  const schedule = createEastMarketSchedule(groups, index);
  schedule(12);
  assert.ok(Math.cos(audience.yaw) < -.98);
  assert.equal(neighbor.yaw, 1);
  assert.deepEqual(cell, [audience, neighbor]);
  schedule(21);
  assert.deepEqual(cell, [neighbor]);
  assert.ok(walker.offStreet);
  assert.ok(!through.offStreet);
  schedule(12);
  assert.deepEqual(cell, [audience, neighbor]);
  assert.ok(!walker.offStreet);
  assert.equal(eastMarketAlley(145, 615), 'shops');
  assert.equal(eastMarketAlley(145, 640), null);
});

test('东市日间集市、夜市与深夜人流分时，旗座落地，提灯跟随可见行人', () => {
  const parent = new THREE.Group();
  const crowd = createBianliangLivingCrowd({ parent, groundAt: createBianliangGroundAt() });
  const cam = new THREE.Vector3(161, 3.5, 612);
  const m = new THREE.Matrix4();
  function positions(mesh) {
    const out = [];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      out.push(new THREE.Vector3().setFromMatrixPosition(m));
    }
    return out;
  }
  const flags = positions(parent.getObjectByName('bianliang-wind-banners'))
    .filter(p => Math.abs(p.z - 612) === 6.25);
  assert.equal(flags.length, 24);
  assert.ok(flags.every(p => Math.abs(p.y - BIANLIANG_SPEC.cityGroundY - .12) < .001));

  function sample(hour) {
    const dark = hour < 6 || hour >= 20;
    crowd.update(.016, 0, Number(dark), null, cam, { hour });
    const people = [], street = [], children = [];
    for (const mesh of crowd.root.children) {
      if (!mesh.name.startsWith('bianliang-sculpted-crowd-')) continue;
      for (const p of positions(mesh)) {
        people.push(p);
        if (p.x > 88 && p.x < 218 && Math.abs(p.z - 612) < 6) {
          street.push(p);
          if (mesh.name.endsWith('child')) children.push(p);
        }
      }
    }
    const lamps = positions(parent.getObjectByName('bianliang-hand-lanterns'));
    assert.equal(lamps.length > 0, dark);
    for (const l of lamps) {
      assert.ok(people.some(p => Math.hypot(l.x - p.x, l.z - p.z) < .5 && Math.abs(l.y - p.y - .96) < .18));
    }
    return { street, children };
  }
  const day = sample(12), evening = sample(21), late = sample(2.5);
  assert.ok(day.children.length > 0);
  assert.equal(late.children.length + evening.children.length, 0);
  assert.ok(day.street.length > evening.street.length && evening.street.length > late.street.length);
  assert.ok(late.street.length < day.street.length * .2);
  const former = day.street.filter(p => late.street.every(q => p.distanceTo(q) > 1.5));
  assert.ok(former.length > 5);
  for (const p of former) assert.ok(!crowd.resolveHeroActorCollision(p.x, p.y, p.z).hit);
  assert.equal(sample(12).street.length, day.street.length);
});
