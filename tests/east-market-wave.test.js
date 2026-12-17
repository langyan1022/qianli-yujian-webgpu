import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3, PerspectiveCamera } from 'three/webgpu';
import { createEastMarketLife } from '../src/bianliang/east-market-life.js';
import { createMarketCamera } from '../src/bianliang/east-market-camera.js';
import { EAST_MARKET_STALLS } from '../src/bianliang/east-market-layout.js';

const groundY = 2.72;
function view(x = 109, z = 610, yaw = 0, start = 0, hour = 8) {
  const life = createEastMarketLife({
    parent: new Group(), stalls: EAST_MARKET_STALLS.slice(0, 2), groundY, humanPack: {},
  });
  const camera = new PerspectiveCamera(62, 16 / 9, .22, 6800);
  const player = { position: [x, groundY, z], yaw };
  camera.position.set(x - 5.2 * Math.sin(yaw), groundY + 2.3, z + 5.2 * Math.cos(yaw));
  camera.lookAt(x + 24 * Math.sin(yaw), groundY + 1.42, z - 24 * Math.cos(yaw));
  const { clearSight } = createMarketCamera(groundY, [], life.blindDrop);
  const replies = [];
  const wave = () => life.answerWave(player, camera, text => replies.push(text), clearSight);
  let elapsed = 0;
  const advance = (frames, h = hour) => {
    for (let i = 0; i < frames; i++) {
      elapsed += 1 / 60;
      life.update(1 / 60, start + elapsed, h, camera.position, player.position);
    }
  };
  life.update(0, start, hour, camera.position, player.position);
  return { life, camera, player, replies, advance, wave };
}
function wrist(person) {
  const p = new Vector3();
  return Math.max(...['handL', 'handR'].map(id => person.getObjectByName(id).getWorldPosition(p).y - groundY));
}

test('只让近处顾客回应一次，等主角抬手再答话，脚步照常', () => {
  const { life, wave, advance, replies } = view(106, 610);
  const [seller, buyer] = life.actors;
  const before = buyer.position.x;
  assert.equal(wave(), true);
  assert.equal(wave(), false);
  advance(22);
  assert.equal(replies.length, 0);
  advance(40);
  assert.match(replies[0], /^顾客.*茶/);
  assert.ok(wrist(buyer) > 1.49 && wrist(seller) < 1.24);
  assert.ok(buyer.position.x > before + .15);
  assert.equal(life.stats.replies, 1);
  advance(82);
  assert.equal(replies.length, 1);
  assert.ok(wrist(buyer) < 1.3);
});

test('主角起手时顾客已走过，仍在视野内的茶博士接话，南侧晚市换蒸饼摊主回应', () => {
  const north = view(105, 611, .85);
  assert.ok(north.wave());
  north.advance(62);
  assert.match(north.replies[0], /^茶博士.*早/);
  const south = view(123, 614, Math.PI, 3.5, 19);
  assert.ok(south.wave());
  south.advance(62);
  assert.match(south.replies[0], /^蒸饼摊主.*夜市/);
});

test('背身、镜头外、远处、棚柱遮挡、跳跃和打烊时不隔空回应', () => {
  const away = view();
  away.player.yaw = Math.PI;
  assert.equal(away.wave(), false);
  const offscreen = view();
  offscreen.camera.lookAt(130, 4, 620);
  assert.equal(offscreen.wave(), false);
  assert.equal(view(87, 611).wave(), false);
  const behindPost = view(113.3, 609, -.92);
  assert.equal(behindPost.wave(), false);
  assert.equal(behindPost.life.answerWave(behindPost.player, behindPost.camera), true, 'only the post blocks the view');
  const airborne = view();
  airborne.player.walkAirborne = true;
  assert.equal(airborne.wave(), false);
  assert.equal(view(109, 610, 0, 0, 2.5).wave(), false);
});

test('招手后离开、转身或跳时收摊会取消待回应，不补发对白', () => {
  for (const action of ['move', 'turn', 'close']) {
    const { player, wave, advance, replies } = view();
    assert.ok(wave());
    if (action === 'move') player.position[0] += 1.5;
    if (action === 'turn') player.yaw = Math.PI;
    advance(60, action === 'close' ? 22.5 : 9);
    advance(60, 10);
    assert.deepEqual(replies, []);
  }
});

test('排队时回应不推动交接，玩家让开后只成交一次', () => {
  const { life, wave, player, replies, advance } = view(109, 607.69, 0, 3.6);
  assert.ok(wave());
  advance(145);
  assert.equal(replies.length, 1);
  assert.equal(life.root.getObjectByName('east-market-stall-0').userData.phase, 'waiting');
  assert.equal(life.stats.transactions, 0);
  player.position[2] = 610;
  advance(150);
  assert.equal(life.stats.transactions, 1);
});
