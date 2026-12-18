// Refit the original street cast without re-exporting the textured meshes.
// node tools/fit-street-walk.mjs [output-directory]
// The source walk was obtained from mocap.cs.cmu.edu. The database was
// created with funding from NSF EIA-0196217. See assets/motion/SOURCE.md.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, join } from 'node:path';
import assert from 'node:assert/strict';
import { Quaternion, Vector3, MathUtils } from 'three/webgpu';
import { loadRig } from './measure-rig.mjs';

const assets = fileURLToPath(new URL('../public/assets/', import.meta.url));
const output = process.argv[2] || join(assets, 'humans');
const json = file => JSON.parse(readFileSync(join(assets, file), 'utf8'));
const header = data => JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
const sides = [['L', 'Left', 1, 8], ['R', 'Right', -1, 24]];
const smooth = (v, a, b) => MathUtils.smoothstep(v, a, b);
const up = new Vector3(0, 1, 0);
const xAxis = new Vector3(1, 0, 0);
const diff = (a, b) => a.clone().sub(b);
const delta = (a, b) => a.clone().multiply(b.clone().invert());
const direction = q => up.clone().applyQuaternion(q);
const cmu = json('motion/cmu-walk.json');
assert.equal(cmu.clip.name, 'CMU_07_01_InPlace');

// Use the same Y-up source, heel strikes and contact interval as
// courtyard_walk.py. Only read the source hierarchy, never its mesh.
function sourcePoses() {
  const { nodes } = header(readFileSync(join(assets, 'hero-lixiaoyao.glb')));
  const byName = new Map(nodes.map(n => [n.name, n]));
  const parents = new Map();
  for (const n of nodes) for (const child of n.children || []) parents.set(nodes[child].name, n.name);
  const tracks = new Map(cmu.clip.tracks.filter(t => t.name.endsWith('.quaternion') && !t.name.startsWith('Cloak'))
    .map(t => [t.name.split('.')[0], t.values]));
  function pose(frame) {
    const world = {};
    function read(key) {
      if (!tracks.has(key)) return new Quaternion();
      if (!world[key]) {
        const q = new Quaternion();
        if (frame >= 0) q.fromArray(tracks.get(key), frame * 4);
        else if (byName.get(key).rotation) q.fromArray(byName.get(key).rotation);
        world[key] = q.normalize().premultiply(read(parents.get(key)));
      }
      return world[key];
    }
    for (const key of tracks.keys()) read(key);
    return world;
  }
  return { rest: pose(-1), poses: Array.from({length: 32}, (_, i) => pose(i)) };
}
const source = sourcePoses();

// A few early meshes have both shoes weighted to the skirt, including
// vertices influenced by the *opposite* leg. Fade to the authored ankle.
function fitShoes(skin, points) {
  const { skinWeight, skinIndex, position } = skin.geometry.attributes;
  const idx = name => skin.skeleton.bones.findIndex(b => b.name === name);
  const soles = { L: [], R: [] };
  const p = new Vector3();
  const left = idx('footL');
  const hasBoots = skinIndex.array.some((j, i) => i % 4 === 0 && j === left && position.getY(i / 4) < .025);
  let changed = false;
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(skin.matrixWorld);
    const side = p.x > 0 ? 'L' : 'R';
    const foot = points['foot' + side];
    if (p.y > foot.y * .98) continue;
    const joint = idx('foot' + side);
    if (p.y < .34 * foot.y) soles[side].push(diff(p, foot));
    if (hasBoots || skinIndex.getX(i) !== idx('calf' + side)) continue;
    const amount = 1 - smooth(p.y / foot.y, .48, .98);
    skinIndex.setXYZW(i, joint, idx('calf' + side), 0, 0);
    skinWeight.setXYZW(i, amount, 1 - amount, 0, 0);
    changed = true;
  }
  return { soles, changed };
}

// Two-link legs constrained by the real shoe envelope. Solving in world
// space lets the adults and children retain their different bind poses.
function fitCycle(skin, id) {
  const points = {}, rest = {}, bones = {};
  for (const b of skin.skeleton.bones) {
    bones[b.name] = b;
    points[b.name] = b.getWorldPosition(new Vector3());
    rest[b.name] = b.getWorldQuaternion(new Quaternion());
  }
  const { soles, changed } = fitShoes(skin, points);
  const legs = sides.map(([s, side, sign, strike]) => {
    const ankle = points['foot' + s], shin = points['calf' + s], thigh = points['thigh' + s];
    const sole = soles[s];
    assert.ok(sole.length > 2, id);
    const low = Math.min(...sole.map(v => v.y));
    const bottom = sole.filter(v => v.y < low + .022);
    const heel = Math.min(...bottom.map(v => v.z)), toe = Math.max(...bottom.map(v => v.z));
    return { s, side, sign, strike, ankle, thigh, sole, heel, toe, low,
      a: thigh.distanceTo(shin), b: shin.distanceTo(ankle) };
  });
  const scale = (legs[0].a + legs[0].b) / .762;
  const short = /lady|girl|toddler|monk|official/.test(id);
  const stride = +(cmu.strideMeters * scale * (short ? .81 : .93)).toFixed(5);
  const transfer = (pose, from, to, weight) => new Quaternion()
    .slerp(delta(pose[from], source.rest[from]), weight).multiply(rest[to]);
  const aim = (from, to, v) => new Quaternion().setFromUnitVectors(
    diff(points[to], points[from]).normalize(), v.normalize()).multiply(rest[from]);

  const frames = source.poses.map((pose, i) => {
    const pelvis = transfer(pose, 'Hips', 'pelvis', .68);
    const pos = points.pelvis.clone();
    pos.x += scale * .022 * Math.cos(Math.PI * (i / 16 + .07));
    pos.y -= scale * (.018 - .009 * Math.cos(Math.PI * i / 8));
    const targets = legs.map(({s, side, sign, strike, ankle, thigh, sole, heel, toe, low, a, b}) => {
      const u = (i - strike + 32) % 32;
      const foot = direction(pose[side + 'Foot']);
      const upper = direction(pose[side + 'UpLeg']), lower = direction(pose[side + 'Leg']);
      const roll = MathUtils.clamp((-Math.asin(MathUtils.clamp(foot.y, -1, 1)) - .29) * .71, -.227, .815);
      const pitch = roll * (u >= 12 ? smooth(u, 12, 19) : 1 - smooth(u, 0, 4));
      const angle = new Quaternion().setFromAxisAngle(xAxis, pitch);
      const pivot = new Vector3(0, low, pitch < 0 ? heel : toe);
      const swing = smooth(u, 18, 23) * (1 - smooth(u, 26, 32));
      const floor = -Math.min(...sole.map(v => v.clone().applyQuaternion(angle).y));
      const clearance = MathUtils.clamp(points.pelvis.y - .016 * scale + a * upper.y + b * lower.y - floor,
        .028 * scale, .101 * scale);
      const plant = (8.38 - u) * stride / 32 + pivot.z - pivot.applyQuaternion(angle).z;
      const z = MathUtils.lerp(plant + (u >= 24 ? stride : 0), a * upper.z + b * lower.z, swing);
      const goal = new Vector3(ankle.x * .86 + sign * .008 * scale * swing, floor + clearance * swing, z);
      const hip = diff(thigh, points.pelvis).applyQuaternion(delta(pelvis, rest.pelvis));
      const reach = diff(goal, pos).sub(hip);
      const max = goal.y - hip.y + Math.sqrt(Math.max(0, (a + b - .003 * scale) ** 2 - reach.x ** 2 - reach.z ** 2));
      pos.y = Math.min(pos.y, max);
      return { goal, hip, rotation: angle.multiply(rest['foot' + s]) };
    });
    return { pose, pos, pelvis, targets };
  });
  const heights = frames.map(f => f.pos.y);
  const samples = frames.map(({ pose, pos, pelvis, targets }, i) => {
    const envelope = [1, 4, 6, 4, 1].reduce((v, w, j) => v + w * heights[(i + j + 30) % 32], 0) / 16;
    pos.y = Math.min(pos.y, envelope);
    const world = { root: rest.root, pelvis };
    for (const [name, key] of [['spine','Spine'], ['chest','Spine2'], ['head','Head'], ['neck','Neck']]) {
      world[name] = transfer(pose, key, name, .8);
    }
    legs.forEach(({s, side, sign, a, b}, j) => {
      const {goal, hip, rotation} = targets[j];
      const span = diff(goal, pos).sub(hip), d = span.length();
      assert.ok(d > Math.abs(a - b) && d < a + b, id);
      const axis = span.clone().normalize(), pole = new Vector3(.09 * sign, 0, 1);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const adj = (a * a - b * b + d * d) / (2 * d);
      const knee = axis.multiplyScalar(adj).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - adj * adj)));
      world['thigh' + s] = aim('thigh' + s, 'calf' + s, knee.clone());
      world['calf' + s] = aim('calf' + s, 'foot' + s, span.sub(knee));
      world['foot' + s] = rotation;
      world['clavicle' + s] = world.chest.clone().multiply(bones['clavicle' + s].quaternion);
      const arm = direction(pose[side + 'Arm']), forearm = direction(pose[side + 'ForeArm']);
      arm.x = .21 * sign + .26 * arm.x;
      forearm.x = .52 * forearm.x + .02 * sign;
      arm.z *= short ? .75 : .9;
      forearm.z *= short ? .75 : .9;
      world['upperarm' + s] = aim('upperarm' + s, 'forearm' + s, arm);
      world['forearm' + s] = aim('forearm' + s, 'hand' + s, forearm);
    });
    const local = { translation: bones.pelvis.parent.worldToLocal(pos) };
    for (const [name, q] of Object.entries(world)) {
      if (name === 'root') continue;
      local[name] = world[bones[name].parent.name].clone().invert().multiply(q).normalize();
    }
    return local;
  });
  return { samples, stride, changed };
}

// Patch only sampled Walk tracks. Idle and static tracks share accessors.
// For Draco leave topology, UVs and normals compressed and store the new
// weight streams in decoded vertex order (glTF mixed attributes).
async function fitFile(file, id) {
  const src = join(assets, 'humans', basename(file));
  const { sourceScene: scene } = await loadRig(src);
  scene.updateMatrixWorld(true);
  const skin = scene.getObjectByProperty('isSkinnedMesh', true);
  const { stride, samples, changed } = fitCycle(skin, id);
  const input = readFileSync(src), glb = header(input);
  let bin = input.subarray(28 + input.readUInt32LE(12));
  const walk = glb.animations.find(a => a.name === 'Walk');
  const used = new Set(glb.animations.filter(a => a !== walk).flatMap(a => a.samplers.map(s => s.output)));
  // Some LOD files start their clock one frame late, freezing both feet
  // at every loop. Put both tiers on the same zero-based CMU timeline.
  for (const index of new Set(walk.samplers.map(s => s.input))) {
    const acc = glb.accessors[index], view = glb.bufferViews[acc.bufferView];
    assert.ok(!glb.animations.some(a => a !== walk && a.samplers.some(s => s.input === index)));
    assert.ok(!view.byteStride && acc.type === 'SCALAR' && acc.componentType === 5126);
    acc.min = [0];
    acc.max = [32 / 30];
    let offset = (view.byteOffset || 0) + (acc.byteOffset || 0);
    for (let i = 0; i < acc.count; i++) offset = bin.writeFloatLE(acc.max[0] * i / (acc.count - 1), offset);
  }
  let written = 0;
  for (const { sampler, target } of walk.channels) {
    const { output: index } = walk.samplers[sampler];
    const acc = glb.accessors[index], view = glb.bufferViews[acc.bufferView];
    if (acc.count === 2) continue;
    const key = target.path === 'translation' ? 'translation' : glb.nodes[target.node].name.replace('.', '');
    assert.ok(samples[0][key] && !used.has(index) && !view.byteStride && acc.componentType === 5126, id + ' ' + key);
    used.add(index);
    let offset = (view.byteOffset || 0) + (acc.byteOffset || 0);
    let previous;
    for (let frame = 0; frame < acc.count; frame++) {
      const t = 32 * frame / (acc.count - 1), i = Math.floor(t);
      const value = samples[i % 32][key].clone(), next = samples[(i + 1) % 32][key];
      if (value.isQuaternion) value.slerp(next, t - i);
      else value.lerp(next, t - i);
      const array = value.toArray();
      if (previous && value.isQuaternion && previous.dot(value) < 0) {
        value.fromArray(array.map(v => -v));
      }
      previous = value;
      for (const v of value.toArray()) {
        assert.ok(Number.isFinite(v));
        offset = bin.writeFloatLE(v, offset);
      }
    }
    assert.ok(!acc.min && !acc.max);
    written++;
  }
  assert.equal(written, 16);
  if (changed) {
    const p = glb.meshes[0].primitives[0], draco = p.extensions?.KHR_draco_mesh_compression;
    for (const [semantic, name] of [['JOINTS_0', 'skinIndex'], ['WEIGHTS_0', 'skinWeight']]) {
      const acc = glb.accessors[p.attributes[semantic]], attr = skin.geometry.attributes[name];
      const bytes = Buffer.from(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength);
      assert.equal(attr.count, acc.count);
      assert.equal(attr.array.BYTES_PER_ELEMENT, acc.componentType === 5121 ? 1 : 4);
      if (draco) {
        delete draco.attributes[semantic];
        acc.bufferView = glb.bufferViews.push({buffer: 0, byteOffset: bin.length, byteLength: bytes.length, target: 34962}) - 1;
        bin = Buffer.concat([bin, bytes]);
      } else {
        const view = glb.bufferViews[acc.bufferView];
        assert.equal(view.byteLength, bytes.length);
        bytes.copy(bin, view.byteOffset || 0);
      }
    }
  }
  glb.buffers[0].byteLength = bin.length;
  const metadata = Buffer.from(JSON.stringify(glb));
  const meta = Buffer.concat([metadata, Buffer.alloc(-metadata.length & 3, 32)]);
  const head = Buffer.from(input.subarray(0, 20)), body = Buffer.alloc(8);
  head.writeUInt32LE(28 + meta.length + bin.length, 8);
  head.writeUInt32LE(meta.length, 12);
  body.writeUInt32LE(bin.length);
  body.write('BIN', 4);
  const data = Buffer.concat([head, meta, body, bin]);
  writeFileSync(join(output, basename(file)), data);
  return { stride, size: +(data.length / 1024).toFixed(1) };
}

mkdirSync(output, { recursive: true });
const manifest = json('humans/manifest.json');
for (const [id, cfg] of Object.entries(manifest.humans)) {
  if (cfg.tailoring === 'courtyard') continue;
  const near = await fitFile(cfg.url, id);
  const far = await fitFile(cfg.lod1Url, id);
  assert.ok(Math.abs(near.stride - far.stride) < .0001, id);
  Object.assign(cfg, { sizeKB: near.size, lod1SizeKB: far.size, walkSource: 'CMU 07_01', strideMeters: near.stride });
}
manifest.version = 5;
writeFileSync(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
