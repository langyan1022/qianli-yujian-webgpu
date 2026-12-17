// Offline only. Retarget one verified CMU Wave Hello take onto the existing hero.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from 'three/webgpu';
import { readTake, loadRig, pose } from './cmu-walk.mjs';
import { calibrateHead } from './cmu-head.mjs';

const take = {
  id: '141_16', frames: 299,
  sources: {
    '141.asf': 'e32993b8079c0914ed4d865ad53f7b9646398808855233e6f650d4f4417df2bb',
    '141_16.amc': '755f065106adb3b40ba6bd118d6aa6f66858e2553851fa40b530705b12dee1ca',
  },
};

// Weighted quaternion average around a fractional source frame. Align signs
// before summation so that equivalent q and -q never cancel at the wrap.
function smoothRotation(samples, name, frame, sigma) {
  const centre = Math.round(frame);
  const ref = samples[centre][name];
  const out = new T.Quaternion(0, 0, 0, 0);
  const r = Math.ceil(3 * sigma);
  for (let i = Math.max(0, centre - r); i <= Math.min(samples.length - 1, centre + r); ++i) {
    const q = samples[i][name];
    const w = Math.exp(-.5 * ((i - frame) / sigma) ** 2) * (ref.dot(q) < 0 ? -1 : 1);
    out.set(out.x + w * q.x, out.y + w * q.y, out.z + w * q.z, out.w + w * q.w);
  }
  return out.normalize();
}

export async function retargetWave(dir) {
  const source = readTake(dir, take);
  const { rig, model, modelSha256 } = await loadRig();
  const start = 0, end = 240, fps = 30, frames = 72;
  const samples = source.frames.slice(start, end + 1).map(f => pose(f, source, rig));
  // Leave yaw, ground contact, and cloak simulation to the current hero pose.
  const moving = rig.filter(b => !/^(Hips|.*Leg|.*Foot)$/.test(b.name));
  const times = Array.from({ length: frames + 1 }, (_, i) => i / fps);
  const idle = model.animations.find(a => a.name === 'Idle');
  const tracks = moving.map(bone => {
    const name = bone.name;
    const key = name + '.quaternion';
    const idleTrack = idle.tracks.find(t => t.name === key);
    const neutral = new T.Quaternion().fromArray(idleTrack.values);
    const torso = /^(Spine|Neck|Head)/.test(name);
    const strength = torso ? .42 : name.startsWith('Left') ? .48 : 1;
    const sigma = name.endsWith('Hand') ? 3.9 : 2.65;
    const values = [];
    const previous = neutral.clone();
    for (let i = 0; i <= frames; i++) {
      const sourceTime = i * (end - start) / frames;
      const q = smoothRotation(samples, name, sourceTime, sigma).slerp(neutral, 1 - strength);
      if (previous.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      values.push(...q.toArray());
      previous.copy(q);
    }
    return new T.QuaternionKeyframeTrack(key, times, values);
  });
  const headCalibration = calibrateHead(tracks, idle);
  const clip = new T.AnimationClip('CMU_141_16_WaveHello', -1, tracks);
  if (tracks.length !== 13 || !clip.validate()) throw new Error('Unexpected upper-body hierarchy');
  const result = T.AnimationClip.toJSON(clip);
  delete result.uuid;
  for (const track of result.tracks) {
    for (const field of ['times', 'values']) track[field] = track[field].map(v => Number(v.toFixed(6)));
  }
  return {
    source: {
      database: 'CMU Graphics Lab Motion Capture Database', grant: 'NSF EIA-0196217',
      url: 'https://mocap.cs.cmu.edu/subjects/141/', sources: take.sources,
      firstFrame: start + 1, lastFrame: end + 1, fps: 120, description: 'Wave Hello',
    },
    target: { modelSha256, bodyJoints: tracks.length, fps, durationSeconds: frames / fps, headCalibration },
    clip: result,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Usage: node tools/cmu-gesture.mjs <directory-with-141.asf-and-141_16.amc>');
  const result = await retargetWave(process.argv[2]);
  writeFileSync(new URL('../public/assets/motion/cmu-wave.json', import.meta.url), JSON.stringify(result) + '\n', 'utf8');
  console.log(result.source, result.target);
}
