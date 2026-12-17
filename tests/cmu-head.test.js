import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { loadRig } from '../tools/cmu-walk.mjs';
import { calibrateHead } from '../tools/cmu-head.mjs';
import { bindWave } from '../src/hero-gesture.js';

function capture(name) {
  const data = JSON.parse(readFileSync(new URL('../public/assets/motion/cmu-' + name + '.json', import.meta.url), 'utf8'));
  return T.AnimationClip.parse({ ...data.clip, uuid: T.MathUtils.generateUUID() });
}

const deg = T.MathUtils.radToDeg;
const worldQ = bone => bone.getWorldQuaternion(new T.Quaternion()).normalize();

test('走、跑、招手的平均视线与原动作一致，保留点头并限制下巴蒙皮拉伸', async t => {
  const { model, mesh } = await loadRig();
  const head = mesh.skeleton.getBoneByName('Head'), neck = head.parent;
  const bind = worldQ(head).invert();
  // The most forward vertex in the chin band is influenced by both bones.
  const { position } = mesh.geometry.attributes;
  let chin = -1;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 1.505 && position.getY(i) < 1.525 &&
        (chin < 0 || position.getZ(i) > position.getZ(chin))) chin = i;
  }
  assert.ok(chin >= 0);
  const rigid = head.worldToLocal(mesh.localToWorld(new T.Vector3().fromBufferAttribute(position, chin)));
  const mixer = new T.AnimationMixer(model.scene);
  function measure(clip, overlay) {
    mixer.clipAction(clip).play();
    const layer = overlay && bindWave(model.scene, overlay);
    const begin = clip.tracks[0].times[0];
    const pitches = [], rolls = [];
    let drift = 0;
    for (let i = 0; i < 120; i++) {
      layer?.restore();
      mixer.setTime(begin + (clip.duration - begin) * i / 120);
      layer?.pose(overlay.duration * i / 120);
      model.scene.updateMatrixWorld(true);
      const q = worldQ(head).multiply(bind);
      pitches.push(deg(Math.asin(new T.Vector3(0, 0, 1).applyQuaternion(q).y)));
      rolls.push(deg(Math.asin(new T.Vector3(1, 0, 0).applyQuaternion(q).y)));
      const p = mesh.localToWorld(mesh.getVertexPosition(chin, new T.Vector3()));
      drift = Math.max(drift, p.distanceTo(head.localToWorld(rigid.clone())) * 1000);
      const length = head.getWorldPosition(p).distanceTo(neck.getWorldPosition(new T.Vector3()));
      assert.ok(Math.abs(length - .106819) < .00001);
    }
    layer?.restore();
    mixer.stopAllAction();
    const mean = values => values.reduce((a,b) => a+b) / values.length;
    return { pitch: mean(pitches), roll: mean(rolls), span: Math.max(...pitches) - Math.min(...pitches), drift };
  }
  for (const [name, original, limit] of [['walk','Walk',5], ['run','Run',11], ['wave','Idle',6]]) {
    const clip = model.animations.find(a => a.name === original);
    const reference = measure(clip);
    const result = name === 'wave' ? measure(clip, capture(name)) : measure(capture(name));
    t.diagnostic(name + ' 平均俯仰 ' + result.pitch.toFixed(2) + '°，平均侧倾 ' + result.roll.toFixed(2) +
      '°，下巴相对头骨刚性位置最大偏移 ' + result.drift.toFixed(2) + ' mm');
    assert.ok(Math.abs(result.pitch - reference.pitch) < .3 && Math.abs(result.roll - reference.roll) < .3);
    assert.ok(result.span > 2 && result.span < 8);
    assert.ok(result.drift < limit);
  }
});

test('头颈校准仅改变中性朝向，保留每帧相对旋转与其他轨道', async () => {
  const { model } = await loadRig();
  const reference = model.animations.find(c => c.name === 'Run');
  const source = capture('run');
  for (const [joint, pitch] of [['Neck', .41], ['Head', -.68]]) {
    const { values } = source.tracks.find(t => t.name === joint + '.quaternion');
    const offset = new T.Quaternion().setFromEuler(new T.Euler(pitch, .05, .1));
    for (let i = 0; i < values.length; i += 4) {
      new T.Quaternion().fromArray(values, i).multiply(offset).toArray(values, i);
    }
  }
  const fixed = source.clone();
  calibrateHead(fixed.tracks, reference);
  for (const [i, track] of source.tracks.entries()) {
    if (!/^(Neck|Head)\./.test(track.name)) assert.deepEqual(track.values, fixed.tracks[i].values);
  }
  const mixer = new T.AnimationMixer(model.scene);
  const bones = ['Neck','Head'].map(name => model.scene.getObjectByName(name));
  function sample(clip) {
    const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1).play();
    action.clampWhenFinished = true;
    const result = Array.from(clip.tracks[0].times, time => {
      mixer.setTime(time);
      return bones.map(worldQ);
    });
    mixer.stopAllAction();
    return result;
  }
  const before = sample(source), after = sample(fixed);
  for (const i of [0, 1]) {
    const correction = after[0][i].clone().multiply(before[0][i].clone().invert());
    assert.ok(deg(correction.angleTo(new T.Quaternion())) > 10);
    for (let j = 1; j < before.length; j++) {
      const expected = before[j][i].clone().premultiply(correction);
      assert.ok(deg(expected.angleTo(after[j][i])) < .001);
    }
  }
});
