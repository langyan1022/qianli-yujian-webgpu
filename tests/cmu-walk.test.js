import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { loadRig } from '../tools/cmu-walk.mjs';

test('走跑重定向的骨架层级、关节连续性、片段首尾与披风', async t => {
  const { mesh, modelSha256 } = await loadRig();
  const chains = [
    ['Hero_Armature', 'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'],
    ['Spine2', 'CloakUpper', 'CloakMid', 'CloakLower'],
  ];
  for (const s of ['Left', 'Right']) {
    chains.push(['Hips', s + 'UpLeg', s + 'Leg', s + 'Foot']);
    chains.push(['Spine2', s + 'Shoulder', s + 'Arm', s + 'ForeArm', s + 'Hand']);
  }
  for (const chain of chains) {
    for (let i = 1; i < chain.length; ++i) {
      assert.equal(mesh.skeleton.getBoneByName(chain[i]).parent.name, chain[i - 1]);
    }
  }
  for (const gait of ['walk', 'run']) {
    const data = JSON.parse(readFileSync(new URL('../public/assets/motion/cmu-' + gait + '.json', import.meta.url), 'utf8'));
    const clip = T.AnimationClip.parse(data.clip);
    assert.ok(clip.validate());
    assert.equal(data.target.modelSha256, modelSha256);
    assert.equal(clip.tracks.length, 24);
    if (gait === 'run') {
      assert.ok(Math.abs(clip.duration - 88 / 120) < .00001);
      assert.ok(data.strideMeters > 2.5 && data.strideMeters < 2.8);
    }
    let maxAngle = 0;
    for (const bone of mesh.skeleton.bones) {
      const track = clip.tracks.find(t => t.name === bone.name + '.quaternion');
      const first = new T.Quaternion().fromArray(track.values);
      let prev = first;
      for (let i = 4; i < track.values.length; i += 4) {
        const q = new T.Quaternion().fromArray(track.values, i);
        assert.ok(Math.abs(q.length() - 1) < .00001 && prev.dot(q) > 0, track.name);
        maxAngle = Math.max(maxAngle, prev.angleTo(q));
        prev = q;
      }
      assert.ok(first.angleTo(prev) < .005, track.name);
    }
    const pos = clip.tracks.find(t => t.name === 'Hips.position').values;
    assert.deepEqual(pos.slice(0, 3), pos.slice(-3));
    assert.ok(maxAngle < Math.PI / 6);
    t.diagnostic(gait + ' 30 Hz 最大相邻关节角差 ' + T.MathUtils.radToDeg(maxAngle).toFixed(2) + '°');
  }
});

test('CMU 07_01 在发布版骨架上可循环并保留披风动作', async t => {
  const { model, mesh, modelSha256 } = await loadRig();
  const sample = JSON.parse(readFileSync(new URL('../public/assets/motion/cmu-walk.json', import.meta.url), 'utf8'));
  const clip = T.AnimationClip.parse(sample.clip);
  assert.equal(sample.target.modelSha256, modelSha256);
  assert.equal(clip.name, 'CMU_07_01_InPlace');
  assert.ok(clip.validate() && Math.abs(clip.duration - 128 / 120) < 0.00001);
  assert.ok(sample.strideMeters > 1.2 && sample.strideMeters < 1.55);
  assert.deepEqual(new Set(clip.tracks.map(track => track.name)), new Set([
    ...mesh.skeleton.bones.map(b => b.name + '.quaternion'), 'Hips.position',
  ]));
  for (const track of clip.tracks) {
    assert.ok(track.values.every(Number.isFinite));
    assert.equal(track.times.length, 33);
    assert.equal(track.times[0], 0);
    const width = track.getValueSize();
    const first = track.values.slice(0, width), last = track.values.slice(-width);
    if (width === 4) {
      const q = new T.Quaternion().fromArray(first);
      assert.ok(q.angleTo(new T.Quaternion().fromArray(last)) < 0.005, track.name);
    } else {
      assert.deepEqual(first, last);
      for (let i = 0; i < track.values.length; i += 3) {
        assert.equal(track.values[i], first[0]);
        assert.equal(track.values[i + 2], first[2]);
      }
    }
  }
  const mixer = new T.AnimationMixer(model.scene);
  mixer.clipAction(clip).play();
  const footVertices = [], vertex = new T.Vector3();
  const { position } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; ++i) if (position.getY(i) < 0.2) footVertices.push(i);
  let low = Infinity, high = -Infinity, leftAhead = 0, rightAhead = 0;
  for (let i = 0; i <= 64; ++i) {
    mixer.setTime(i / 60);
    model.scene.updateMatrixWorld();
    let floor = Infinity;
    for (const j of footVertices) floor = Math.min(floor, mesh.localToWorld(mesh.getVertexPosition(j, vertex)).y);
    low = Math.min(low, floor);
    high = Math.max(high, floor);
    const z = name => mesh.skeleton.getBoneByName(name).getWorldPosition(vertex).z;
    const delta = z('LeftFoot') - z('RightFoot');
    leftAhead = Math.max(leftAhead, delta);
    rightAhead = Math.max(rightAhead, -delta);
  }
  assert.ok(leftAhead > 0.45 && rightAhead > 0.45);
  t.diagnostic('60 Hz 靴底高度范围 ' + (low * 1000).toFixed(1) + ' 至 ' + (high * 1000).toFixed(1) + ' mm');
  assert.ok(low >= -0.012 && high < 0.012);
});
