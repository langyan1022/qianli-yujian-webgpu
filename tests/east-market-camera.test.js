import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { createMarketCamera } from '../src/bianliang/east-market-camera.js';

const ground = 2.72;
const resolve = createMarketCamera(ground);
const follow = ([x, y, z], yaw) => new Vector3(x - 5.2 * Math.sin(yaw), y + 2.3, z + 5.2 * Math.cos(yaw));

test('the morning view at the tea stall clips before the awning and recovers through the camera lerp', () => {
  const p = [114, 2.74, 611];
  const desired = follow(p, 2.41);
  const cam = desired.clone();
  const chest = new Vector3(p[0], p[1] + 1.48, p[2]);
  assert.equal(resolve(p, cam, 'walk', 'follow'), cam);
  assert.ok(desired.z < 607.41 && cam.z > 607.78 && cam.z < 607.9);
  assert.ok(cam.distanceTo(chest) > 4);
  assert.ok(Math.abs(cam.distanceTo(desired) + cam.distanceTo(chest) - chest.distanceTo(desired)) < 1e-8);
  const contact = cam.clone();
  const alpha = 1 - Math.exp(-8.5 / 60);
  for (let i = 0; i < 60; i++) resolve(p, cam.lerp(desired, alpha), 'walk', 'follow');
  assert.ok(cam.distanceTo(contact) < 1e-6, 'no chatter while still obstructed');
  const clear = follow(p, Math.PI / 2);
  let remaining = cam.distanceTo(clear);
  for (let i = 0; i < 60; i++) {
    resolve(p, cam.lerp(clear, alpha), 'walk', 'follow');
    assert.ok(cam.distanceTo(clear) < remaining);
    remaining = cam.distanceTo(clear);
  }
  assert.ok(remaining < .001);
});

test('the second row faces the other way, with side view and low counter occlusion', () => {
  const p = [123, 2.74, 613];
  const high = resolve(p, new Vector3(123, 5.26, 618), 'walk', 'side');
  assert.ok(high.z < 616.3 && high.z > 615.9);
  const low = resolve(p, new Vector3(123, 3.45, 618), 'walk', 'follow');
  assert.ok(low.z < 617.05 && low.z > 616.6);
});

test('a stall stays clear below the awning until the reed blind actually drops', () => {
  let drop = 0;
  const clip = createMarketCamera(ground, [], i => i === 0 ? drop : 0);
  const across = () => clip([109, 2.74, 610], new Vector3(109, 4.22, 605), 'walk', 'follow');
  assert.equal(across().z, 605);
  drop = .2;
  assert.equal(across().z, 605);
  drop = 2.263;
  assert.ok(across().z > 607.4);
});

test('shop porch bounds respect the scaled shop and leave the street entrance open', () => {
  const clip = createMarketCamera(ground, [{ id: 'song-two-story-shop', x: 102, y: ground,
    z: 599, scaleXZ: 1, scaleY: 1, region: 'urban' }]);
  const throughPost = clip([105.02, 2.74, 609], new Vector3(105.02, 4.22, 604), 'walk', 'follow');
  assert.ok(throughPost.z > 605.2 && throughPost.z < 605.4);
  for (const [p, yaw] of [[[105, 2.74, 611], .85], [[109, 2.74, 608.5], 0]]) {
    const cam = follow(p, yaw);
    assert.deepEqual(clip(p, cam.clone(), 'walk', 'follow'), cam);
  }
});

test('first person, aerial, carriage, sword flight and cameras outside the market are unchanged', () => {
  const p = [114, 2.74, 611], desired = follow(p, 2.41);
  for (const [mode, view] of [['walk', 'first'], ['walk', 'aerial'], ['carriage', 'follow'], ['flight', 'side']]) {
    assert.deepEqual(resolve(p, desired.clone(), mode, view), desired);
  }
  const remote = [114, 2.74, 400];
  assert.deepEqual(resolve(remote, follow(remote, 2.41), 'walk', 'follow'), follow(remote, 2.41));
});
