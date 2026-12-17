import assert from 'node:assert/strict';
import test from 'node:test';
import { createEastMarketLife } from '../src/bianliang/east-market-life.js';
import { EAST_MARKET_STALLS } from '../src/bianliang/east-market-layout.js';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Keep the actual animation tracks and joint hierarchy. Node needs neither
// browser image decoding nor the Draco render mesh to check the reach solver.
async function loadRig(id) {
  const glb = readFileSync(new URL('../public/assets/humans/' + id + '.glb', import.meta.url));
  const length = glb.readUInt32LE(12);
  const doc = JSON.parse(glb.toString('utf8', 20, 20 + length));
  for (const n of doc.nodes) { delete n.mesh; delete n.skin; }
  for (const k of ['extensionsUsed', 'extensionsRequired', 'meshes', 'textures', 'images', 'materials']) delete doc[k];
  const data = Buffer.from(JSON.stringify(doc));
  const padded = Math.ceil(data.length / 4) * 4;
  const bytes = Buffer.concat([glb.subarray(0, 20), data, Buffer.alloc(padded - data.length, 32), glb.subarray(20 + length)]);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(padded, 12);
  const rig = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  const clip = name => rig.animations.find(c => c.name === name);
  return { sourceScene: rig.scene, idleClip: clip('Idle'), walkClip: clip('Walk') };
}

const camera = new THREE.Vector3(109, 4.5, 612);
const groundY = 2.72;
function market(stalls = EAST_MARKET_STALLS, options = {}) {
  return createEastMarketLife({ parent: new THREE.Group(), groundY, stalls, ...options });
}

test('营业时段、两侧朝向和站位与街面一致，远处不显示商户', () => {
  const scene = market();
  scene.update(0, 0, 12, null);
  assert.equal(scene.stats.open, 14);
  assert.equal(scene.actors.length, 0);
  scene.update(.016, 1, 12, camera);
  assert.ok(scene.stats.active > 0 && scene.stats.active < 28);
  for (const person of scene.actors) {
    const { x, y, z } = person.getWorldPosition(new THREE.Vector3());
    assert.equal(y, groundY);
    assert.ok(Number.isFinite(x) && Number.isFinite(z));
    assert.ok(person.name === 'shopkeeper' ? Math.abs(z - 612) > 5.75 : Math.abs(z - 612) < 4.7);
  }
  scene.update(.016, 2, 21, camera);
  assert.ok(scene.isOpen(0) && scene.isOpen(1));
  assert.equal(scene.isOpen(2), false);
  assert.equal(scene.isOpen(3), false);
  assert.equal(scene.greet(2), false);
  scene.update(.016, 3, 3, camera);
  assert.equal(scene.root.getObjectByName('reed-blind').visible, true);
  assert.equal(scene.root.getObjectByName('shopkeeper').visible, false);
  assert.equal(scene.stats.active, 0);
  assert.equal(scene.actors.length, 0);
});

test('近身招呼一次，摊主看向来客，空中飞越不触发', () => {
  const life = market(EAST_MARKET_STALLS.slice(0, 1));
  life.update(.02, 0, 9, camera, [110, 31, 608]);
  assert.equal(life.stats.greetings, 0);
  const head = life.actors[0].getObjectByName('head');
  const initial = head.quaternion.clone();
  for (let i = 1; i < 34; i++) life.update(.02, i * .02, 9, camera, { x: 110, y: 3, z: 608 });
  assert.equal(life.stats.greetings, 1);
  assert.ok(head.quaternion.angleTo(initial) > .3);
  assert.equal(life.greet(0), true);
  assert.equal(life.greet(-1), false);
});

test('商贩与书生用实际 GLB 骨架递茶，两双手同时够到碗，顾客接碗后携走', async () => {
  const humanPack = { 'song-merchant': await loadRig('song-merchant'), 'song-scholar': await loadRig('song-scholar') };
  const events = [];
  const life = market(EAST_MARKET_STALLS.slice(0, 1), { humanPack, onTrade: s => events.push(s.index) });
  const dish = life.root.getObjectByName('goods-tea');
  const tick = phase => life.update(1 / 60, phase * 12.8, 11, camera);
  tick(.31);
  tick(.38);
  assert.equal(life.stats.skinned, 2);
  const point = dish.getWorldPosition(new THREE.Vector3());
  assert.ok(Math.abs(point.y - groundY - .88) < .015);
  for (const person of life.actors) {
    for (const name of ['handL', 'handR']) {
      const hand = person.getObjectByName(name).getWorldPosition(new THREE.Vector3());
      assert.ok(hand.distanceTo(point) < .18, name + ' too far from the cup');
    }
  }
  tick(.442);
  tick(.443);
  tick(.79);
  assert.deepEqual(events, [0]);
  assert.ok(dish.position.x > 4 && dish.position.y > 1);
  const buyer = life.actors[1];
  tick(.99999);
  const p = buyer.position.clone(), rot = buyer.quaternion.clone();
  tick(1.00001);
  assert.ok(buyer.position.distanceTo(p) < .01);
  assert.ok(buyer.quaternion.angleTo(rot) < .01);
});

test('真实骨架闲时抬手、递茶时转头点头，双手轨迹及成交时刻不变', async () => {
  const humanPack = { 'song-merchant': await loadRig('song-merchant'), 'song-scholar': await loadRig('song-scholar') };
  const player = { position: [110, groundY, 609], yaw: 0 };
  const cam = new THREE.PerspectiveCamera(62, 16 / 9, .22, 6800);
  cam.position.set(110, groundY + 2.3, 614.2);
  cam.lookAt(110, groundY + 1.42, 585);
  const point = (life, name) => life.actors[0].getObjectByName(name).getWorldPosition(new THREE.Vector3());
  for (const start of [0, 3.93]) {
    const replies = [];
    const live = market(EAST_MARKET_STALLS.slice(0, 1), { humanPack });
    const control = market(EAST_MARKET_STALLS.slice(0, 1), { humanPack });
    for (let i = 0; i <= 126; i++) {
      for (const life of [live, control]) life.update(1 / 60, start + i / 60, 10, cam.position, player.position);
      if (!i) assert.ok(live.answerWave(player, cam, text => replies.push(text)));
      if (start && i <= 111) {
        for (const name of ['handL', 'handR']) {
          assert.ok(point(live, name).distanceTo(point(control, name)) < 1e-6);
        }
        assert.equal(live.stats.transactions, control.stats.transactions);
      }
      if (i === 55) {
        assert.equal(live.stats.skinned, 2);
        assert.match(replies[0], start ? /容我招呼/ : /吃盏茶/);
        if (!start) assert.ok(point(live, 'handL').y - groundY > 1.49);
        const head = life => life.actors[0].getObjectByName('head').quaternion;
        assert.ok(head(live).angleTo(head(control)) > .13);
      }
    }
    assert.equal(replies.length, 1);
    assert.equal(live.stats.transactions, start ? 1 : 0);
  }
});

test('跳时或重返街区不补发上一轮成交声，井绳随水桶同步收放', () => {
  const life = market();
  life.update(.016, 0, 10, camera);
  life.update(.016, 10, 10, camera);
  assert.equal(life.stats.transactions, 0);
  const wellCam = new THREE.Vector3(248, 4, 618);
  life.update(.016, 0, 10, wellCam);
  const well = life.root.getObjectByName('east-market-well');
  const bucket = well.getObjectByName('well-bucket');
  const rope = well.getObjectByName('well-rope');
  const bottom = bucket.position.y, length = rope.scale.y;
  life.update(.016, 6, 10, wellCam);
  assert.ok(bucket.position.y > bottom + .75);
  assert.ok(rope.scale.y < length - .68);
  assert.ok(Math.abs(rope.position.y - bucket.position.y - .53) < .001);
  life.update(.016, 8, 22, wellCam);
  assert.equal(well.visible, false);
});

test('玩家占据交接位时顾客留出位置，离开后继续，打烊落帘', () => {
  const life = market(EAST_MARKET_STALLS.slice(0, 1));
  const stall = life.root.getObjectByName('east-market-stall-0');
  const blind = stall.getObjectByName('reed-blind');
  for (let i = 0; i < 210; i++) life.update(1 / 30, i / 30, 9, camera, [109, 2.72, 607.69]);
  assert.equal(life.stats.transactions, 0);
  assert.equal(stall.userData.phase, 'waiting');
  assert.ok(Math.abs(life.actors[1].position.x) > .8);
  for (let i = 210; i < 330; i++) life.update(1 / 30, i / 30, 9, camera);
  assert.equal(life.stats.transactions, 1);
  life.update(.016, 11, 22.35, camera);
  assert.equal(stall.userData.phase, 'closing');
  assert.ok(blind.scale.y > 0 && blind.scale.y < 1);
  life.update(.016, 12, 22.5, camera);
  assert.equal(stall.userData.phase, 'closed');
  assert.equal(blind.scale.y, 1);
});
