import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';

test('低画质减少远景植被但保留地形与碰撞', () => {
  const high = createWorld(new THREE.Scene(), {textures: false});
  const low = createWorld(new THREE.Scene(), {textures: false, quality: 'low'});
  const countMoss = world => { let count = 0; world.root.traverse(object => { if (object.name === 'painted-moss-dots') count += object.count; }); return count; };
  const highMoss = countMoss(high), lowMoss = countMoss(low);
  assert.ok(highMoss > 200, `高画质苔点不足：${highMoss}`);
  assert.ok(lowMoss < highMoss * .6, `低画质苔点未明显减少：${lowMoss} vs ${highMoss}`);
  assert.ok(low.colliders.length > 400, '低画质仍需保留碰撞体');
  assert.ok(low.landscape.surfaces.length > 140, '低画质仍需保留地形');
});
