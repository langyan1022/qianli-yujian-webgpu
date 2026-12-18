import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import test from 'node:test';
import * as THREE from 'three/webgpu';
import { loadRig } from '../tools/measure-rig.mjs';
import { paceWalker, sampleFootsteps } from '../src/world/walker-pace.js';

const root = 'public/assets/humans';
const { humans } = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));

test('石街步态 · 以实际绕行路程计步，停步、瞬移和切换远近景不空踩', () => {
  for (const hz of [24, 60, 120]) {
    const a = { phase: 0 }, b = { phase: 0, sc: .8, dna: { heightScale: 1.2 } };
    function step(t, x, z) {
      b.wx = x;
      b.wz = z;
      paceWalker(b, t, 1.25);
      const clock = sampleFootsteps(a, t, x, z, 1.2);
      assert.ok(Math.abs(b.gait - clock.gait) < .00001);
      return clock;
    }
    step(0, 0, 0);
    for (let i = 1; i <= hz; i++) step(i / hz, Math.min(i / hz, .5), Math.max(0, i / hz - .5));
    const { gait } = a.footsteps;
    assert.ok(Math.abs(gait - 1 / 1.2) < .00001);
    for (let i = 1; i <= hz; i++) step(1 + i / hz, .5, .5);
    assert.equal(a.footsteps.effort, 0);
    assert.equal(step(2.01, 84, 32).gait, gait);
    assert.equal(step(5, 85, 32).gait, gait);
    assert.ok(Math.abs(step(5.1, 85.12, 32).gait - gait - .1) < .00001);
  }
});

test('甲板步态 · 船体平移和转动不计入脚程，甲板内走动按人物尺度计步', () => {
  const boat = new THREE.Group(), deck = new THREE.Group();
  boat.add(deck);
  deck.position.set(.5, 0, 2);
  deck.scale.setScalar(.8);
  const rec = { phase: 0, onDeck: true, placeholder: deck, dna: { heightScale: 1.25 } };
  const p = new THREE.Vector3();
  for (let i = 0; i <= 120; i++) {
    boat.position.x = i * .027;
    boat.rotation.y = .011 * i;
    if (i > 60) deck.position.z += .01;
    deck.getWorldPosition(p);
    rec.wx = p.x;
    rec.wz = p.z;
    paceWalker(rec, i / 60, 1.2);
    if (i <= 60) assert.equal(rec.gait, 0);
  }
  assert.ok(Math.abs(rec.gait - .5) < .00001);
});

// Sample the weighted shoe vertices after Draco decoding. Following the
// ankle bone alone would miss sliding caused by a robe or a soft toe weight.
async function inspectSoles(file, stride) {
  const { sourceScene: scene, walkClip } = await loadRig(join(root, basename(file)));
  const body = scene.getObjectByProperty('isSkinnedMesh', true);
  const { position } = body.geometry.attributes;
  const soles = [[], []], mixer = new THREE.AnimationMixer(scene);
  const p = new THREE.Vector3(), planted = [[], []], clearance = [0, 0];
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < .035) soles[position.getX(i) > 0 ? 0 : 1].push(i);
  }
  assert.ok(soles.every(side => side.length));
  mixer.clipAction(walkClip).play();
  for (let i = 0; i < 128; i++) {
    mixer.setTime(i * walkClip.duration / 128);
    scene.updateMatrixWorld(true);
    body.skeleton.update();
    for (const [side, sole] of soles.entries()) {
      let y = Infinity, z = 0;
      for (const k of sole) {
        body.applyBoneTransform(k, p.fromBufferAttribute(position, k)).applyMatrix4(body.matrixWorld);
        z += p.z;
        y = Math.min(y, p.y);
      }
      clearance[side] = Math.max(clearance[side], y);
      // Touchdown on samples 8 and 24 of the 32-interval clip.
      const u = (i / 4 + 32 - (side ? 24 : 8)) % 32;
      assert.ok(y >= -.004 && (u > 18 || y <= .006), file + ' 鞋底离地 ' + y);
      if (u >= 4 && u <= 12) planted[side].push(z / sole.length + u * stride / 32);
    }
  }
  for (const zs of planted) assert.ok(Math.max(...zs) - Math.min(...zs) < .002, file + ' 支撑脚打滑');
  assert.ok(Math.min(...clearance) > .021, file + ' 抬脚过低');
  return walkClip.duration;
}

test('石街步态 · 两档人物都能抬脚，单脚支撑时鞋底纵向滑移不足 2 毫米', async () => {
  for (const cfg of Object.values(humans)) {
    if (cfg.tailoring === 'courtyard') continue;
    assert.equal(cfg.walkSource, 'CMU 07_01');
    const period = await inspectSoles(cfg.url, cfg.strideMeters);
    assert.equal(await inspectSoles(cfg.lod1Url, cfg.strideMeters), period);
  }
});
