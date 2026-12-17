import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { BIANLIANG_SPEC } from '../src/bianliang-terrain-water.js';
import { createBianliangPortal } from '../src/bianliang/return-portal.js';

function makePortal() {
  const scene = new Scene();
  const entered = [];
  const completed = [];
  const titles = [];
  const portal = createBianliangPortal({
    scene,
    position: BIANLIANG_SPEC.returnPortal,
    onEnter: node => entered.push(node.id),
    onComplete: id => completed.push(id),
    onInscription: (place, progress, phase) => titles.push({ place, progress, phase }),
  });
  return { scene, portal, entered, completed, titles };
}

test('朱雀门和御街上方无悬空小阵，靠近才显现，远处仍可召唤', () => {
  const { scene, portal } = makePortal();
  const gate = scene.getObjectByName('teleport-formation-bianliang');
  const camera = new PerspectiveCamera();
  const player = { position: [...BIANLIANG_SPEC.startPosition] };
  assert.equal(gate.visible,false);
  portal.update(.05,player,camera);
  assert.equal(gate.visible,false);
  player.position = [0, 15, 530];
  portal.update(.05,player,camera);
  assert.equal(gate.visible,false);
  player.position = [0, 96, 342];
  portal.update(.05,player,camera);
  const face = gate.getObjectByName('jade-heaven-dial');
  assert.ok(gate.visible && face.material.opacity > 0 && face.material.opacity < .61);
  player.position = [105, 3.1, 611];
  portal.update(.05,player,camera);
  assert.equal(gate.visible,false);
  assert.equal(portal.start('ferry'),true);
  assert.ok(gate.visible && face.material.opacity > .9);
});

test('宣德门上空只有本地阵，入阵停留只弹一次，取消后飞出再入才重开', () => {
  const { scene, portal, entered, completed } = makePortal();
  const camera = new PerspectiveCamera();
  const player = { position: [0, 98, 298] };
  const gate = scene.getObjectByName('teleport-formation-bianliang');
  assert.deepEqual(gate.position.toArray(), BIANLIANG_SPEC.returnPortal);
  assert.equal(scene.getObjectByName('teleport-formation-ferry'), undefined);
  portal.update(0.05, player, camera);
  assert.equal(scene.getObjectByName('formation-guardian').visible, true);
  assert.equal(portal.inside, false);
  player.position = [...BIANLIANG_SPEC.returnPortal];
  portal.update(0.05, player, camera, false);
  assert.deepEqual(entered, []);
  for (let i = 0; i < 6; i++) portal.update(0.05, player, camera);
  assert.equal(portal.inside, true);
  assert.deepEqual(entered, ['bianliang']);
  player.position[2] += 38;
  portal.update(0.05, player, camera);
  player.position[2] -= 38;
  portal.update(0.05, player, camera);
  assert.deepEqual(entered, ['bianliang', 'bianliang']);
  assert.deepEqual(completed, []);
});

test('从东市呼出金阵，龙首与主角共同升空，跨界只交接一次', () => {
  for (const [target, aspect] of [['crimsonLoong', 16 / 9], ['ferry', 9 / 16], ['bianliang', 1]]) {
    const { scene, portal, entered, completed, titles } = makePortal();
    const player = { position: [105, 3.1, 611] };
    const camera = new PerspectiveCamera(62, aspect, 0.1, 6000);
    portal.update(0.1, player, camera);
    assert.equal(portal.start('unknown'), false);
    assert.equal(portal.active, false);
    assert.equal(portal.start(target), true);
    assert.equal(portal.start('jinxi'), false);
    const head = scene.getObjectByName('loong-head-anchor');
    const headPosition = new Vector3();
    for (let i = 0; i < 25; i++) {
      portal.update(0.1, player, camera);
      camera.updateMatrixWorld();
      head.getWorldPosition(headPosition).project(camera);
      assert.ok(Math.abs(headPosition.x) < 1 && Math.abs(headPosition.y) < 1 && headPosition.z < 1);
    }
    assert.equal(scene.getObjectByName('teleport-ritual-3d-fx').visible, true);
    assert.ok(player.position[1] > BIANLIANG_SPEC.returnPortal[1] + 20);
    assert.deepEqual(completed, []);
    portal.update(0.1, player, camera);
    portal.update(0.1, player, camera);
    assert.deepEqual(completed, [target]);
    const expected = { crimsonLoong: '丹枫赤龙谷', ferry: '望江津', bianliang: '千里江山' };
    assert.equal(titles[0].phase, 'gather');
    assert.deepEqual(titles.at(-1), { place: expected[target], progress: 1, phase: 'rainbow' });
    assert.equal(titles.filter(item => item.progress === 1).length, 1);
    for (const [i, item] of titles.entries()) {
      assert.equal(item.place, expected[target]);
      assert.ok(item.progress >= (titles[i-1]?.progress ?? 0) && item.progress <= 1);
    }
    assert.deepEqual(entered, []);
  }
});
