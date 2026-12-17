import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadRig } from '../tools/cmu-walk.mjs';
import { createHero, updateHero } from '../src/hero.js';
import { bindWave, greetHero, loadWaveClip, resetGreeting } from '../src/hero-gesture.js';
import { repairHeroBelt } from '../src/hero-skinning.js';

const data = JSON.parse(readFileSync(new URL('../public/assets/motion/cmu-wave.json', import.meta.url), 'utf8'));
const response = { ok: true, json: async () => data };

test('CMU 招手只驱动上身，抬手不拉扯腰带', async t => {
  t.mock.method(globalThis, 'fetch', async () => response);
  const clip = await loadWaveClip();
  const { model, mesh, modelSha256 } = await loadRig();
  assert.equal(data.target.modelSha256, modelSha256);
  assert.equal(clip.tracks.length, 13);
  assert.ok(Math.abs(clip.duration - 2.4) < .001);
  for (const track of clip.tracks) {
    assert.doesNotMatch(track.name, /Hips|Leg|Foot|Cloak|position/);
    assert.equal(track.times.length, 73);
    const prev = new T.Quaternion().fromArray(track.values);
    for (let i = 4; i < track.values.length; i += 4) {
      const next = new T.Quaternion().fromArray(track.values, i);
      assert.ok(Math.abs(next.length() - 1) < .00001 && prev.dot(next) > 0);
      assert.ok(prev.angleTo(next) < .44);
      prev.copy(next);
    }
  }
  const { skinIndex } = mesh.geometry.attributes;
  const original = skinIndex.array.slice();
  repairHeroBelt(mesh);
  const changed = new Set();
  for (let i = 0; i < original.length; i++) {
    if (original[i] !== skinIndex.array[i]) changed.add(Math.floor(i / 4));
  }
  assert.equal(changed.size, 28);
  const indices = mesh.geometry.index;
  const edges = [];
  for (let i = 0; i < indices.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = indices.getX(i + j), b = indices.getX(i + (j+1)%3);
      if (changed.has(a) || changed.has(b)) edges.push([a,b]);
    }
  }
  const mixer = new T.AnimationMixer(model.scene);
  mixer.clipAction(model.animations.find(c => c.name === 'Idle')).play();
  const layer = bindWave(model.scene, clip);
  const v = new T.Vector3(), w = new T.Vector3();
  const length = ([a,b]) => mesh.getVertexPosition(a,v).distanceTo(mesh.getVertexPosition(b,w));
  function measure() {
    let reference, worst = 0;
    for (let i = 0; i <= 72; i++) {
      layer.restore();
      mixer.setTime(i / 30);
      layer.pose(i / 30);
      model.scene.updateMatrixWorld(true);
      if (!i) reference = edges.map(length);
      edges.forEach((e, k) => { worst = Math.max(worst, length(e) - reference[k]); });
    }
    return worst;
  }
  const after = measure();
  skinIndex.array.set(original);
  const before = measure();
  assert.ok(before > .15 && after < .004);
  t.diagnostic('招手时腰带最大额外拉伸 ' + (before*1000).toFixed(1) + ' → ' + (after*1000).toFixed(1) + ' mm');
});

test('站稳后招手一次，移动、跳跃和换乘时渐退，加载期间不重复触发', async t => {
  const { model, mesh } = await loadRig();
  const previous = globalThis.window;
  const loader = t.mock.method(GLTFLoader.prototype, 'load', (url, ready) => ready(model));
  let actor;
  try {
    globalThis.window = { location: { search: '' } };
    actor = createHero();
    assert.ok(await actor.userData.hero.glbReadyPromise);
  } finally {
    loader.mock.restore();
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
  const hero = actor.userData.hero;
  const player = { yaw: 0, pitch: 0, bank: 0, speed: 0, velocity: [0,0,0] };
  let time = 0;
  function tick(frames, { mode = 'walk', speed = 0, air = false, water = false } = {}) {
    player.speed = speed;
    player.walkAirborne = air;
    for (let i = 0; i < frames; ++i) {
      time += 1/60;
      updateHero(actor, 1/60, time, { player, touringMode: mode, waterWalking: water });
      actor.updateMatrixWorld(true);
    }
  }
  let resolveFetch;
  const requests = t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { resolveFetch = resolve; }));
  tick(60, { mode:'flight' });
  assert.equal(await greetHero(actor), false);
  assert.equal(requests.mock.callCount(), 0);
  tick(60);
  const pending = greetHero(actor);
  assert.equal(await greetHero(actor), false);
  tick(3, { speed: 1.62 });
  resetGreeting(actor);
  tick(4);
  assert.equal(hero.canGreet,true);
  resolveFetch(response);
  assert.equal(await pending, false);
  tick(60);
  assert.equal(await greetHero(actor), true);
  assert.equal(await greetHero(actor), false);
  assert.equal(hero.gestureActive, true);
  const hand = () => mesh.skeleton.getBoneByName('RightHand').getWorldPosition(new T.Vector3());
  const low = hand().y;
  let high = low, last = hand(), maxTravel = 0;
  for (let i = 0; i < 150; i++) {
    tick(1);
    const point = hand();
    maxTravel = Math.max(maxTravel, point.distanceTo(last));
    last = point;
    high = Math.max(high,point.y);
    if (i === 34) assert.ok(hero.gestureWeight > .99 && point.y > low + .55);
  }
  assert.ok(high > low + .60 && Math.abs(last.y - low) < .025 && maxTravel < .10);
  assert.ok(hero.canGreet && !hero.gestureActive && hero.gestureWeight === 0);
  // Leave the storyteller mid-wave, arrive at the tea stall, greet again.
  assert.ok(await greetHero(actor));
  tick(28);
  assert.ok(hero.gestureWeight>.9);
  resetGreeting(actor);
  assert.equal(hero.gestureWeight,0);
  assert.equal(hero.gestureActive,false);
  assert.equal(hero.canGreet,false);
  tick(1);
  assert.equal(await greetHero(actor),true);
  resetGreeting(actor);
  for (const change of [{ speed:1.62 }, { air:true }, { water:true }, { mode:'flight' }, { mode:'carriage' }]) {
    tick(60);
    assert.ok(await greetHero(actor));
    tick(44);
    tick(4, change);
    assert.ok(!hero.canGreet && hero.gestureWeight < 1 && hero.gestureWeight > 0);
    tick(12, change);
    assert.ok(!hero.gestureActive && hero.gestureWeight === 0);
    assert.equal(await greetHero(actor), false);
  }
  assert.equal(requests.mock.callCount(), 1);
});
