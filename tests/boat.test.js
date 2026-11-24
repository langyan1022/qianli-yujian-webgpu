import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BOAT_ACTIONS, createBoat, createBoatMaterials } from '../src/boat.js';

const materials = createBoatMaterials();

function makeBoat(action) {
  const boat = createBoat(materials, {canopy: action !== 'row', action});
  boat.position.set(12, .25, -8);
  boat.rotation.y = 1.1;
  boat.userData.speed = 1.4;
  boat.updateMatrixWorld(true);
  return boat;
}

function meshesOf(object) {
  const meshes = [];
  object.traverse(child => { if (child.isMesh) meshes.push(child); });
  return meshes;
}

test('船体长度、宽度与吃水符合实际渔船比例', () => {
  const boat = makeBoat('pole');
  const box = new THREE.Box3();
  for (const mesh of meshesOf(boat)) {
    mesh.geometry.computeBoundingBox();
    box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrix.clone().premultiply(new THREE.Matrix4())));
  }
  const localBox = new THREE.Box3();
  for (const mesh of meshesOf(boat)) {
    mesh.geometry.computeBoundingBox();
    localBox.union(mesh.geometry.boundingBox);
  }
  assert.ok(localBox.max.z - localBox.min.z > 7.0 && localBox.max.z - localBox.min.z < 7.6);
  assert.ok(localBox.max.x - localBox.min.x > 1.6 && localBox.max.x - localBox.min.x < 2.1);
  assert.ok(localBox.min.y < -.45);
  assert.ok(localBox.max.y > 1.4);
  assert.ok(box.isEmpty() === false);
});

test('三种船夫动作都能连续更新且不产生无效坐标', () => {
  for (const action of BOAT_ACTIONS) {
    const boat = makeBoat(action);
    const rig = boat.userData.rig;
    for (let step = 0; step < 40; step++) {
      boat.userData.travel = step * .37;
      boat.userData.animate(step * .29, null);
      boat.updateMatrixWorld(true);
      for (const object of [rig.head, rig.torso, rig.hips, ...rig.legs.map(leg => leg.foot), ...rig.hands.map(hand => hand.node)]) {
        const point = object.getWorldPosition(new THREE.Vector3());
        assert.ok([point.x, point.y, point.z].every(Number.isFinite), `${action} 骨架坐标必须有效`);
      }
    }
  }
});

test('撑篙时篙尖入水、回程抬离水面，篙沿船侧移动', () => {
  const boat = makeBoat('pole');
  const rig = boat.userData.rig;
  const cycle = 1.4 * 3.1;
  const power = [], recovery = [], all = [];
  for (let step = 0; step < 40; step++) {
    const phase = step / 40;
    boat.userData.travel = phase * cycle;
    boat.userData.animate(phase * cycle, null);
    boat.updateMatrixWorld(true);
    const tip = rig.pole.position.clone();
    all.push(tip);
    assert.ok(tip.x > .9, '篙尖必须位于船体侧外');
    if (phase < .75) power.push(tip);
    if (phase > .82 && phase < .97) recovery.push(tip);
  }
  assert.ok(power.every(tip => tip.y < -.4), '推船阶段篙尖保持在水下');
  assert.ok(recovery.some(tip => tip.y > -.2), '回程抬篙离水');
  assert.ok(all.at(-1).z !== all[0].z, '篙尖沿船体纵向移动');
});

test('船夫双脚位于甲板高度，行走时左右脚交替离地', () => {
  for (const action of BOAT_ACTIONS) {
    const boat = makeBoat(action);
    const rig = boat.userData.rig;
    const deckWorld = boat.position.y + .168;
    const lifts = [];
    for (let step = 0; step < 24; step++) {
      boat.userData.travel = step * .18;
      boat.userData.animate(step * .16, null);
      boat.updateMatrixWorld(true);
      const heights = rig.legs.map(leg => leg.foot.getWorldPosition(new THREE.Vector3()).y);
      for (const height of heights) assert.ok(Math.abs(height - deckWorld) < .16, `${action} 脚必须贴近甲板`);
      lifts.push(Math.max(...heights) - Math.min(...heights));
    }
    if (action === 'pole') assert.ok(Math.max(...lifts) > .02, '行走时两只脚高度必须不同');
  }
});

test('远处船只隐藏船夫骨架，近处恢复显示', () => {
  const boat = makeBoat('pole');
  const crew = boat.getObjectByName('boat-crew');
  boat.userData.animate(1, new THREE.Vector3(5000, 0, 0));
  assert.equal(crew.visible, false);
  boat.userData.animate(1.2, boat.position.clone().add(new THREE.Vector3(4, 0, 0)));
  assert.equal(crew.visible, true);
});

test('摇橹的橹在水面以下划动且左右扫动', () => {
  const boat = makeBoat('row');
  const rig = boat.userData.rig;
  const blades = [];
  for (let step = 0; step < 20; step++) {
    boat.userData.travel = step * .24;
    boat.userData.animate(step * .21, null);
    boat.updateMatrixWorld(true);
    blades.push(rig.oar.position.clone());
  }
  assert.ok(blades.every(blade => blade.y + .25 < .8), '橹柄与橹叶必须在低处');
  assert.ok(Math.max(...blades.map(blade => blade.x)) - Math.min(...blades.map(blade => blade.x)) > .1, '摇橹时橹叶横向扫动');
});

