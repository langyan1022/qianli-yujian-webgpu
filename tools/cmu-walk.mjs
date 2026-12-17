// Offline retarget: CMU walking and running -> the game's actual hero.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { calibrateHead } from './cmu-head.mjs';

const rootDir = fileURLToPath(new URL('../', import.meta.url));
const takes = {
  walk: {
    id: '07_01', frames: 316, original: 'Walk', shift: 8, period: [104, 152],
    sources: {
      '07.asf': 'c29414591d76a34885bff0b04a2666bf9659f869751a2549591c55277cf95b04',
      '07_01.amc': '3ca8e8b834481c97c32e9dd555f8c9023e33b6c52d93c9d556c83570204bf3f2',
    },
  },
  run: {
    id: '09_04', frames: 137, original: 'Run', shift: 3, period: [64, 100],
    sources: {
      '09.asf': 'be10dbce393fd60a2d322410032d618757afcc5bb2f7a508d887c5b0213f1897',
      '09_04.amc': '8dab7838b13302ba49183cb506c25832d9ae398c229c690a6cdb580551064771',
    },
  },
};
const mapping = {
  Hips: 'root', Spine: 'lowerback', Spine1: 'upperback', Spine2: 'thorax', Neck: 'lowerneck', Head: 'head',
};
for (const side of ['Left', 'Right']) {
  const prefix = side[0].toLowerCase();
  for (const [key, source] of Object.entries({
    Shoulder: 'clavicle', Arm: 'humerus', ForeArm: 'radius', Hand: 'hand', UpLeg: 'femur', Leg: 'tibia', Foot: 'foot',
  })) mapping[side + key] = prefix + source;
}

const deg = T.MathUtils.degToRad;
const quat = ([x, y, z]) => new T.Quaternion().setFromEuler(new T.Euler(deg(x), deg(y), deg(z), 'ZYX'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const compact = value => Number(value.toFixed(6));

export function readTake(dir, take) {
  function read(name) {
    const raw = readFileSync(join(dir, name));
    if (hash(raw) !== take.sources[name]) throw new Error('Expected unmodified CMU data: ' + name);
    return raw.toString('utf8').replaceAll('\r', '');
  }
  // This importer deliberately accepts just the verified XYZ, degree-based, 120 Hz recording.
  const asf = read(take.id.split('_')[0] + '.asf');
  const bones = {};
  for (const section of asf.split(':bonedata')[1].split(':hierarchy')[0].matchAll(/\bbegin\s+([\s\S]+?)\bend\b/g)) {
    const fields = Object.fromEntries(section[1].trim().split('\n').map(line => {
      const [key, ...values] = line.trim().split(/\s+/);
      return [key, values];
    }));
    bones[fields.name[0]] = {
      axis: quat(fields.axis.slice(0, 3).map(Number)),
      dir: new T.Vector3(...fields.direction.map(Number)).normalize(),
      dof: fields.dof || [],
    };
  }
  const order = [];
  for (const line of asf.split(':hierarchy')[1].split('\n')) {
    const [parent, ...children] = line.trim().split(/\s+/);
    for (const child of children) order.push({ parent, child });
  }
  const frames = [];
  for (const row of read(take.id + '.amc').split('\n')) {
    const [key, ...values] = row.trim().split(/\s+/);
    if (/^\d+$/.test(key)) frames.push({});
    else if (/^[a-z]+$/.test(key)) frames.at(-1)[key] = values.map(Number);
  }
  if (frames.length !== take.frames) throw new Error('CMU frame count mismatch: ' + take.id);
  return { bones, order, frames };
}

export async function loadRig() {
  const data = readFileSync(join(rootDir, 'public/assets/hero-lixiaoyao.glb'));
  const loader = new GLTFLoader().register(() => ({
    name: 'no-image-decoder', loadMaterial: async () => new T.MeshStandardMaterial(),
  }));
  const model = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  const mesh = model.scene.getObjectByProperty('isSkinnedMesh', true);
  const rig = mesh.skeleton.bones.filter(b => mapping[b.name]);
  if (rig.length !== 20 || rig.some(b => b.name !== 'Hips' && !mapping[b.parent.name])) {
    throw new Error('Expected a 20-joint humanoid under Hips');
  }
  model.scene.updateMatrixWorld();
  return { model, mesh, rig, modelSha256: hash(data) };
}

export function pose(frame, source, rig) {
  const global = { root: quat(frame.root.slice(3)) };
  for (const { parent, child } of source.order) {
    const { dof, axis } = source.bones[child];
    const xyz = [0, 0, 0];
    dof.forEach((key, i) => { xyz['xyz'.indexOf(key[1])] = frame[child][i]; });
    global[child] = global[parent].clone().multiply(axis).multiply(quat(xyz)).multiply(axis.clone().invert());
  }
  const target = {}, sample = {};
  for (const bone of rig) {
    const name = bone.name, key = mapping[name], src = global[key];
    const parent = target[bone.parent.name] || new T.Quaternion();
    const rest = parent.clone().multiply(bone.quaternion);
    if (/Arm$|Hand$|Leg$|Foot$/.test(name)) {
      // 逐骨对齐方向，将张臂的源姿态映射至垂臂模型，不直接复制欧拉角。
      const from = new T.Vector3(0, 1, 0).applyQuaternion(rest);
      const to = source.bones[key].dir.clone().applyQuaternion(src);
      const change = new T.Quaternion().setFromUnitVectors(from, to);
      if (name.endsWith('Hand')) change.slerp(new T.Quaternion(), 0.6);
      target[name] = change.multiply(rest);
    } else {
      // 头部包含多出来的 upperneck 旋转。肩线使用目标绑定姿态。
      target[name] = src.clone().multiply(bone.getWorldQuaternion(new T.Quaternion()));
    }
    sample[name] = parent.clone().invert().multiply(target[name]).normalize();
  }
  return sample;
}

function chooseCycle(poses, [minPeriod, maxPeriod]) {
  let best = { error: Infinity };
  // 同侧脚的两个连续接触相位，按整个人体姿态及邻近帧的差异选窗。
  for (let start = 12; start <= Math.min(176, poses.length - minPeriod); start += 2) {
    for (let span = minPeriod; span <= maxPeriod && start + span + 8 < poses.length; span += 4) {
      let error = 0;
      for (const offset of [-8, 0, 8]) {
        const a = poses[start + offset], b = poses[start + span + offset];
        for (const key of Object.keys(mapping)) error += a[key].angleTo(b[key]) ** 2;
      }
      if (error < best.error) best = { start, span, error };
    }
  }
  return best;
}

function fitRunContacts(positions, height, travel, stride) {
  // Align the median hip height during stance. Keep the source's two flight
  // intervals instead of pulling the lowest boot onto the floor every frame.
  const n = height.length;
  const residual = height.map((y, i) => y - positions[3 * i + 1]);
  const datum = [...residual].sort((a, b) => a - b)[Math.floor(n / 2)] + .006;
  const lift = residual.map(r => Math.max(0, r - datum));
  const start = lift.indexOf(Math.max(...lift));
  const stance = i => lift[i % n] < .005;
  if (stance(start)) throw new Error('No airborne frames in run');
  const contacts = [];
  for (let i = start; i < start + n; ++i) {
    if (!stance(i)) continue;
    const begin = i, offset = [0];
    while (stance(i + 1)) {
      const distance = travel[i % n];
      if (!Number.isFinite(distance)) throw new Error('Missing contact sample');
      offset.push(offset.at(-1) + (distance - stride) / n);
      ++i;
    }
    // Keep the root motion local. The controller still covers the entire
    // stride. Only compensate the difference while that foot is planted.
    const centre = (Math.min(...offset) + Math.max(...offset)) * .5;
    offset.forEach((z, j) => contacts.push({ frame: begin + j, z: z - centre }));
  }
  if (contacts.length < 6) throw new Error('Insufficient run stance frames');
  for (let j = 0; j < contacts.length; ++j) {
    const from = contacts[j], to = contacts[j + 1] || { ...contacts[0], frame: contacts[0].frame + n };
    for (let i = from.frame; i < to.frame; ++i) {
      const k = i % n;
      positions[3 * k + 1] += lift[k];
      positions[3 * k + 2] += T.MathUtils.lerp(from.z, to.z, T.MathUtils.smoothstep(i, from.frame, to.frame));
    }
  }
  positions.splice(n * 3, 3, ...positions.slice(0, 3));
}

export async function retarget(dir, gait = 'walk') {
  if (!Object.hasOwn(takes, gait)) throw new Error('Expected walk or run');
  const take = takes[gait];
  const source = readTake(dir, take);
  const { rig, model, mesh, modelSha256 } = await loadRig();
  const poses = source.frames.map(frame => pose(frame, source, rig));
  const { start, span, error } = chooseCycle(poses, take.period);
  const times = Array.from({ length: span / 4 + 1 }, (_, i) => i / 30);
  // 对齐同名原版片段的左右踝和手腕前后位置，步跑与 L 切换共用相位。
  const { shift, sources } = take;
  const tracks = rig.map(b => {
    const samples = times.map((_, i) => poses[start + i * 4][b.name].clone());
    const midpoint = samples[0].clone().slerp(samples.at(-1), 0.5);
    for (let i = 0; i < 4; ++i) {
      for (const [edge, direction] of [[0, 1], [samples.length - 1, -1]]) {
        const q = samples[edge + direction * i];
        // 使用未校正的首尾样本计算差值，保留足踝穿过接缝时的速度。
        const original = poses[start + edge * 4][b.name];
        const delta = midpoint.clone().multiply(original.clone().invert());
        q.premultiply(delta.slerp(new T.Quaternion(), T.MathUtils.smoothstep(i, 0, 4)));
      }
    }
    const values = [];
    let last;
    for (let i = 0; i < times.length; ++i) {
      const q = samples[(i + shift) % (times.length - 1)].clone();
      if (last && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      values.push(...q.toArray());
      last = q;
    }
    return new T.QuaternionKeyframeTrack(b.name + '.quaternion', times, values);
  });
  const base = model.animations.find(c => c.name === take.original);
  const headCalibration = calibrateHead(tracks, base);
  for (const original of base.tracks.filter(t => /^Cloak.+\.quaternion$/.test(t.name))) {
    const interpolate = original.createInterpolant();
    const begin = original.times[0];
    const values = [];
    const last = new T.Quaternion();
    for (const t of times) {
      const q = new T.Quaternion().fromArray(interpolate.evaluate(begin + (base.duration - begin) * t / times.at(-1)));
      if (values.length && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      values.push(...q.toArray());
      last.copy(q);
    }
    tracks.push(new T.QuaternionKeyframeTrack(original.name, times, values));
  }
  // 原地走路由控制器推进。用目标模型靴底重建竖直髋位，排除捕捉者身高差。
  const clip = new T.AnimationClip('CMU_' + take.id + '_InPlace', -1, tracks);
  const mixer = new T.AnimationMixer(model.scene);
  mixer.clipAction(clip).play();
  const hips = model.scene.getObjectByName('Hips').position.clone();
  const footIndices = [];
  const v = new T.Vector3();
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    if (mesh.geometry.attributes.position.getY(i) < 0.2) footIndices.push(i);
  }
  const positions = [], boots = [];
  for (const t of times) {
    mixer.setTime(t);
    model.scene.updateMatrixWorld();
    let floor = Infinity;
    const points = footIndices.map(i => {
      const p = mesh.localToWorld(mesh.getVertexPosition(i, v));
      floor = Math.min(floor, p.y);
      return { z: p.z, y: p.y };
    });
    boots.push(points.map(p => ({ z: p.z, y: p.y - floor })));
    positions.push(hips.x, hips.y - floor, hips.z);
  }
  positions[positions.length - 2] = positions[1];
  // 支撑期内追踪同一靴底顶点，取后移速度中位数估算每个完整步态周期的推进距离。
  const travel = [];
  for (let i = 1; i < boots.length; ++i) {
    const distances = [];
    for (let k = 0; k < footIndices.length; ++k) {
      const prev = boots[i - 1][k], next = boots[i][k];
      if (Math.max(prev.y, next.y) < 0.006) distances.push((prev.z - next.z) * (times.length - 1));
    }
    travel.push(distances.sort((a, b) => a - b)[Math.floor(distances.length / 2)]);
  }
  const a = source.frames[start].root, b = source.frames[start + span].root;
  const stride = Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.0254 / 0.45;
  const speeds = travel.filter(Number.isFinite).sort((a, b) => a - b);
  const strideMeters = gait === 'run' ? stride : speeds[Math.floor(speeds.length / 2)];
  if (!(strideMeters > 0.9 && strideMeters < (gait === 'run' ? 3.5 : 1.9))) throw new Error('Unexpected stride: ' + strideMeters);
  if (gait === 'run') {
    const height = travel.map((_, i) => source.frames[start + ((i + shift) % travel.length) * 4].root[1] * 0.0254 / 0.45);
    fitRunContacts(positions, height, travel, strideMeters);
  }
  tracks.push(new T.VectorKeyframeTrack('Hips.position', times, positions));
  if (!clip.validate()) throw new Error('Invalid clip');
  const result = T.AnimationClip.toJSON(clip);
  delete result.uuid;
  for (const track of result.tracks) {
    track.values = track.values.map(compact);
    track.times = track.times.map(compact);
  }
  return {
    source: { database: 'CMU Graphics Lab Motion Capture Database', grant: 'NSF EIA-0196217',
      url: 'https://mocap.cs.cmu.edu/subjects/' + take.id.slice(0, 2) + '/', sources,
      firstFrame: start + 1, lastFrame: start + span + 1, fps: 120, measuredSourceStrideM: compact(stride) },
    target: { modelSha256, bodyJoints: rig.length, cloakJoints: 3, fps: 30, phaseShiftFrames: shift, headCalibration,
      seamRmsBeforeBlendDeg: compact(T.MathUtils.radToDeg(Math.sqrt(error / 60))) },
    strideMeters: compact(strideMeters),
    clip: result,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Usage: node tools/cmu-walk.mjs <source-directory> [walk|run]');
  const gait = process.argv[3] || 'walk';
  const sample = await retarget(process.argv[2], gait);
  const out = join(rootDir, 'public/assets/motion');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'cmu-' + gait + '.json'), JSON.stringify(sample, null, 2) + '\n', 'utf8');
  console.log(sample.source, sample.target, sample.clip.duration, sample.strideMeters);
}
