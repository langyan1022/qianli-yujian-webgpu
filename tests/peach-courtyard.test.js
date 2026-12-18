import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { buildPeachTerrain } from '../src/wuxia/peach-terrain.js';
import { terrainRibbons } from '../src/world/world-builders.js';
import { getSongArchKitMaterials } from '../src/song-architecture-kit.js';
import { getWonderMaterials } from '../src/wuxia/wuxia-shared-kit.js';
import { buildPeachBlossomIsland } from '../src/wuxia/wuxia-peach-island.js';
import { consolidate } from '../src/world/world-terrain-merge.js';
import { sampleWalkableArchitectureY } from '../src/walkable-surfaces.js';
import { clipBoom } from '../src/world/hero-clearance.js';
import { Simulation } from '../src/simulation.js';
import { createXianxiaTouringController } from '../src/xianxia-touring-modes.js';

// The garden is on a cross-slope. A flat mock island hides the buried bridge.
const ox = 10420, oz = 146;
const root = new THREE.Group(), staticGroup = new THREE.Group(), dynamicGroup = new THREE.Group();
const colliders = [], mats = { earth: new THREE.MeshStandardMaterial() };
const coast = buildPeachTerrain(root, mats, colliders);
const groundAt = (x, z) => Math.max(-.32, coast.heightAt(x, z));
const ribbon = terrainRibbons(groundAt);
const peach = buildPeachBlossomIsland({
  staticGroup, dynamicGroup, mats, groundAt, colliders, cover: coast.cover,
  wm: getWonderMaterials(), km: getSongArchKitMaterials(), builders: { ribbon },
});
// The same trunk layout used by world.js, including separate collision radii.
const cells = new Map(), mat = new THREE.Matrix4();
dynamicGroup.traverse(o => {
  const spec = o.userData.trunkProfile;
  if (!spec) return;
  for (let i = 0; i < o.count; i++) {
    o.getMatrixAt(i, mat);
    const v = mat.elements, [x, y, z] = v.slice(12);
    const key = Math.floor(x / 16) + ',' + Math.floor(z / 16);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(x, z, y - .5, y + spec.height * v[5], Math.min(1.1, spec.radius * Math.hypot(v[0], v[1], v[2])));
  }
});
colliders.push({ type: 'trunkGrid', cell: 16, cells });
staticGroup.updateMatrixWorld(true);

const entrance = staticGroup.getObjectByName('qingyin-entrance');
// Preserve the visible eaves for a camera test after static consolidation.
const canopy = entrance.children.find(o => o.isMesh && !Array.isArray(o.material)).clone();
canopy.applyMatrix4(entrance.matrixWorld);
canopy.updateMatrixWorld();
const guide = staticGroup.getObjectByName('peach-ferry-guide');
const pier = staticGroup.getObjectByName('peach-ferry-pier');
const landing = pier.position.clone();
const sight = new THREE.Raycaster(landing.clone().add(new THREE.Vector3(0, 1.6, 14)));
sight.ray.direction.subVectors(guide.getWorldPosition(new THREE.Vector3()), sight.ray.origin).normalize();
const seenFromBoat = sight.intersectObject(pier, true)[0]?.object.name;
const aisle = new THREE.Box3(new THREE.Vector3(ox - .61, 0, oz + 10), new THREE.Vector3(ox + .61, 40, oz + 22));
const meshes = [], gardens = [];
staticGroup.traverse(obj => {
  if (obj.name === 'qingyin-rock-garden') gardens.push(new THREE.Box3().setFromObject(obj));
  if (!obj.isMesh || !aisle.intersectsBox(new THREE.Box3().setFromObject(obj))) return;
  if (obj.isInstancedMesh) return meshes.push(obj);
  // A merged batch can cover the whole island. Crop triangles once so
  // hundreds of foot-height rays need only intersect the strip under test.
  const { index, attributes: { position } } = obj.geometry;
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const box = new THREE.Box3(), vertices = [];
  for (let i = 0; i < (index || position).count; i += 3) {
    for (let j = 0; j < 3; j++) {
      corners[j].fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(obj.matrixWorld);
    }
    if (aisle.intersectsBox(box.setFromPoints(corners))) {
      for (const v of corners) vertices.push(v.x, v.y, v.z);
    }
  }
  if (!vertices.length) return;
  const strip = new THREE.BufferGeometry();
  strip.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  meshes.push(new THREE.Mesh(strip, new THREE.MeshBasicMaterial({side: THREE.DoubleSide})));
});
// Consolidation must preserve the world positions of all registered stairs.
consolidate(staticGroup);
const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
function visibleY(x, z) {
  ray.ray.origin.set(x, 38, z);
  return Math.max(groundAt(x, z), ray.intersectObjects(meshes, false)[0]?.point.y ?? -Infinity);
}

test('清音竹庄 · 两岸、拱桥与花径之间没有挡墙或被池基淹没的踏板', () => {
  for (const lane of [0, -.54, .54]) {
    const x = ox + lane;
    let previous = visibleY(x, oz + 11);
    for (let i = 1; i <= 200; i++) {
      const z = oz + 11 + i * .05;
      const actual = visibleY(x, z);
      assert.ok(Math.abs(actual - previous) < .16, `z=${z} 立面突变 ${previous} → ${actual}`);
      previous = actual;
    }
  }
});

function travel(x, z, yaw, boost, hz) {
  const sim = new Simulation(colliders), p = sim.state.player;
  const h = groundAt(ox + x, oz + z);
  p.position = [ox + x, Math.max(h, sampleWalkableArchitectureY(ox + x, oz + z, h + .96)), oz + z];
  p.yaw = yaw;
  const tour = createXianxiaTouringController({
    scene: new THREE.Scene(), heroPlayer: new THREE.Group(), sim,
    maxBounds: [10000, 11000, -200, 500], isWaterAt: () => false,
    waterYAt: (u, v) => Math.max(0, peach.pondWaterAt(u, v)),
    isWalkWaterAt: (u, v) => groundAt(u, v) < peach.pondWaterAt(u, v) + .04,
    surfaceYAt: (u, v, feet) => Math.max(groundAt(u, v), ribbon.banks.sample(u, v),
      sampleWalkableArchitectureY(u, v, feet), sim.boxSurfaceBelow(u, v, feet, .58)),
  });
  assert.ok(tour.setMode('walk', { silent: true }));
  assert.deepEqual([p.position[0], p.position[2]], [ox + x, oz + z]);
  return { p, tour, step: i => tour.update(1 / hz, i / hz, { forward: 1, boost }) };
}

for (const dir of [1, -1]) {
  test('清音竹庄 · ' + (dir > 0 ? '从月洞门出庄' : '从南门进庄') + '可连续步行和疾跑过桥', () => {
    for (const [boost, hz, lane] of [[false, 30, 0], [true, 24, .39], [true, 60, -.39]]) {
      const start = dir > 0 ? 1 : 36.2, end = dir > 0 ? 36.2 : 1;
      const { p, step } = travel(lane, start, dir > 0 ? Math.PI : 0, boost, hz);
      for (let i = 0; i < 26 * hz && dir * (p.position[2] - oz - end) < 0; i++) {
        const before = p.position[1];
        step(i);
        const [x, y, z] = p.position;
        assert.ok(!p.walkAirborne && Math.abs(y - before) < .24, `在 z=${z} 掉落或跳高 ${before} → ${y}`);
        if (z >= oz + 12 && z <= oz + 19.6) {
          assert.ok(Math.abs(visibleY(x, z) - y) < .06, `z=${z} 脚底 ${y} 桥面 ${visibleY(x, z)}`);
        }
      }
      assert.ok(dir * (p.position[2] - oz - end) >= 0, `卡在 z=${p.position[2]}，目标 ${oz + end}`);
    }
  });
}

// Follow each curve using the walk controller, including the turn at a
// branch. Teleporting between samples would miss a step or a solid trunk.
function follow(points) {
  const [[x, , z]] = points;
  const { p, step } = travel(x - ox, z - oz, 0, true, 30);
  let frame = 0;
  for (const [u, , v] of points.slice(1)) {
    let previous = Infinity;
    for (let i = 0; ; i++) {
      const [px, y, pz] = p.position;
      const d = Math.hypot(u - px, v - pz);
      if (d < .161) break;
      assert.ok(i < 180 && (i < 10 || previous - d > .0001), '卡在 ' + [px, pz] + '，目标 ' + [u, v]);
      p.yaw = Math.atan2(u - px, pz - v);
      step(frame++);
      assert.ok(!p.walkAirborne && Math.abs(p.position[1] - y) < .33, '脚下高度跳变 ' + [px, pz]);
      previous = d;
    }
  }
  return p;
}

test('清音竹庄 · 从荷池回望南门，跟随镜头停在飞檐之外', () => {
  const sim = new Simulation(colliders);
  const eye = new THREE.Vector3(ox, groundAt(ox, oz + 9.33) + 1.15, oz + 9.33);
  let blocked = 0;
  for (const dx of [-6.24, -5.616, -4.75, 0, 4.75, 5.616, 6.24]) {
    const bearing = new THREE.Vector3(ox + dx, 32.879, oz + 25.886).sub(eye).normalize();
    const first = new THREE.Raycaster(eye, bearing).intersectObject(canopy)[0];
    if (!first) continue;
    const end = eye.clone().addScaledVector(bearing, 24);
    clipBoom(sim, eye.x, eye.y, eye.z, end);
    assert.ok(eye.distanceTo(end) + .11 < first.distance, '镜头撞入南门挑檐 ' + dx);
    blocked++;
  }
  assert.ok(blocked >= 5);
});

test('桃花渡 · 登岛时能直接看到路引，白桃和四道阵灯连续指向南门', () => {
  assert.equal(seenFromBoat, 'peach-ferry-guide');
  assert.ok(Math.abs(guide.position.x) > 1.5);
  assert.equal(dynamicGroup.getObjectByName('桃花渡接引人').position.y, landing.y);
  const { paths, gates } = peach.maze;
  const guided = paths.filter(path => path.guided);
  let id = 'pier';
  while (guided.length) {
    const i = guided.findIndex(({ from, to }) => from === id || to === id);
    assert.ok(i >= 0, '路标中断 ' + id);
    const [p] = guided.splice(i, 1);
    id = id === p.from ? p.to : p.from;
  }
  assert.equal(id, 'court');
  assert.deepEqual(gates.filter(g => g.guided).map(g => g.ring), [0, 1, 2, 3]);
});

test('桃阵 · 每道阵门的灯光与林间路面贴在同一片地形上', () => {
  const { origin, size, map } = coast.cover;
  const { width, height, data } = map.image;
  function sample(x, z, channel) {
    const u = Math.floor((x - origin.x) / size.x * width);
    const v = Math.floor((z - origin.y) / size.y * height);
    return data[(u + v * width) * 4 + channel];
  }
  for (const { at: [x, z], yaw } of peach.maze.gates) {
    assert.ok(sample(x, z, 0) > 215, '门下缺路');
    for (const s of [-2.91, 2.91]) {
      assert.ok(sample(x + s * Math.cos(yaw), z - s * Math.sin(yaw), 1) > 235, '灯下缺光');
    }
  }
  for (const { trace, guided } of peach.maze.paths) {
    if (!guided) continue;
    for (const [x, y, z] of trace) {
      assert.ok(sample(x, z, 0) > 220, '白桃引路中断');
      assert.equal(y, coast.heightAt(x, z));
    }
  }
});

test('桃阵 · 自渡口可达二十四个方位、竹庄和两处海岬，所有分岔双向可行', () => {
  const { paths } = peach.maze;
  const visited = new Set(['pier']);
  for (const k of visited) for (const { from, to } of paths) {
    if (to === null) continue;
    if (from === k) visited.add(to);
    if (to === k) visited.add(from);
  }
  for (const id of ['court', 'view3', 'view6', ...Array.from({ length: 24 }, (_, i) => i)]) {
    assert.ok(visited.has(id), '不可达 ' + id);
  }
  for (const { trace } of paths) {
    follow(trace);
    follow(trace.slice().reverse());
  }
  follow(Array.from({ length: 37 }, (_, i) => [ox, 0, 438 - i]));
});

test('竹庄 · 左右景石与池沿、花径和竹梯保持间隔，五座楼的实梯均可登廊', () => {
  assert.equal(gardens.length, 2);
  for (const bounds of gardens) {
    assert.ok(bounds.max.z < oz + 12.41, '景石占用池岸或侧路');
    assert.ok(bounds.min.x > ox + 3.4 || bounds.max.x < ox - 3.4, '景石伸入桥头');
  }
  for (const s of [-1, 1]) for (const [z, end] of [[14.45, 13.98], [-6.48, 15.42]]) {
    const line = Array.from({ length: 13 }, (_, i) => [ox + s * (8 + i * (end - 8) / 12), 0, oz + z]);
    const p = follow(line);
    assert.ok(p.position[1] > groundAt(ox + s * end, oz + z) + .86);
    follow(line.reverse());
  }
  const main = Array.from({ length: 18 }, (_, i) => [ox, 0, oz - i * .81]);
  assert.ok(follow(main).position[1] > groundAt(ox, oz - 13.76) + .96);
  follow(main.reverse());
});

test('荷池 · 桥上不能横穿护栏，池边能踏水再回岸，水面只在池内生效', () => {
  const rim = groundAt(ox + 3, oz + 12.18);
  const water = peach.pondWaterAt(ox + 3, oz + 15.8);
  assert.ok(water < rim && water - groundAt(ox + 3, oz + 15.8) > .55);
  assert.equal(peach.pondWaterAt(ox + 3, oz + 18.57), -Infinity);
  const across = travel(0, 15.8, Math.PI / 2, true, 30);
  const wet = travel(3.31, 12.11, Math.PI, false, 30);
  let afloat = 0;
  for (let i = 0; i < 152; i++) {
    across.step(i);
    wet.step(i);
    if (wet.tour.isWaterWalking) {
      afloat++;
      const clearance = wet.p.position[1] - water;
      // Retain the brief descent from the coping before the water gait takes over.
      assert.ok(clearance >= .108 && clearance <= (afloat <= 2 ? .30 : .215));
    }
  }
  assert.ok(across.p.position[0] - ox > .31 && across.p.position[0] - ox < .76);
  assert.ok(!across.tour.isWaterWalking);
  assert.ok(afloat >= 23 && !wet.tour.isWaterWalking && wet.p.position[2] > oz + 19.45);
});
