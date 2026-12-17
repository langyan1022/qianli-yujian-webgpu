import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createFoliageView, snapshotMeadow, updateNearbyInstances } from '../src/world/foliage-view.js';

function grove(points) {
  const obj = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), points.length);
  const attr = new THREE.InstancedBufferAttribute(new Float32Array(points.length * 2), 2);
  for (const [i, [x, y, z]] of points.entries()) {
    obj.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z));
    obj.setColorAt(i, new THREE.Color(i + 1, .2, .3));
    attr.setXY(i, i + 2, i + 3);
  }
  const axis = j => Float32Array.from(points, p => p[j]);
  return {
    obj, xs: axis(0), ys: axis(1), zs: axis(2), radii: new Float32Array(points.length).fill(1),
    cx: 0, cz: 0, outerR2: 500 ** 2, cullR2: 100 ** 2, total: obj.count,
    baseMat: obj.instanceMatrix.array.slice(), baseCol: obj.instanceColor.array.slice(),
    instAttrs: [{ attr, base: attr.array.slice(), itemSize: 2 }], near: new Uint32Array(0),
  };
}

test('原地回头立即恢复另一侧林木，保留矩阵、颜色和风摆属性顺序', () => {
  const b = grove([[0,0,60], [0,0,-50], [0,0,45], [0,0,-30], [0,0,-175]]);
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 800);
  const view = createFoliageView();
  updateNearbyInstances(b, 0, 0, b.cullR2);
  view([b], camera);
  assert.equal(b.obj.count, 2);
  assert.equal(b.obj.instanceMatrix.getComponent(0, 14), -50);
  assert.equal(b.obj.instanceColor.getX(1), 4);
  assert.equal(b.instAttrs[0].attr.getX(1), 5);
  const version = b.obj.instanceMatrix.version;
  camera.rotation.y = .12;
  view([b], camera);
  assert.equal(b.obj.instanceMatrix.version, version);
  camera.rotation.y = Math.PI;
  view([b], camera);
  assert.equal(b.obj.count, 2);
  assert.equal(b.obj.instanceMatrix.getComponent(1, 14), 45);
  assert.equal(b.obj.instanceColor.getX(0), 1);
  assert.equal(b.instAttrs[0].attr.getY(1), 5);
  view([b]);
  assert.equal(b.obj.count, 4);
});

test('倒影落在镜头内的树木保留，改变横纵比后立即更新视野', () => {
  const b = grove([[0, 34, -42], [53, 34, -42]]);
  const camera = new THREE.PerspectiveCamera(50, .65, .1, 800);
  camera.coordinateSystem = THREE.WebGPUCoordinateSystem;
  camera.position.set(0, 3, 0);
  camera.lookAt(0, -34, -42);
  const view = createFoliageView();
  updateNearbyInstances(b, 0, 0, b.cullR2);
  view([b], camera);
  assert.equal(b.obj.count, 1);
  camera.aspect = 2.4;
  camera.updateProjectionMatrix();
  view([b], camera);
  assert.equal(b.obj.count, 2);
});

test('背光屋檐仍能投影，换日照方向立即更新，转身恢复原灯色', () => {
  const batch=grove([[0,3,89],[0,3,28],[0,3,-49]]);
  batch.street=true;
  batch.obj.castShadow=true;
  const camera=new THREE.PerspectiveCamera(60,1,.1,800);
  const view=createFoliageView();
  updateNearbyInstances(batch,0,0,batch.cullR2);
  const sun=new THREE.Vector3(0,1,0);
  view([batch],camera,sun,51);
  assert.equal(batch.obj.count,2);
  assert.equal(batch.obj.instanceColor.getX(0),2);
  sun.set(0,.25,1).normalize();
  view([batch],camera,sun,51);
  assert.equal(batch.obj.count,3);
  sun.set(0,1,0);
  camera.rotation.y=Math.PI;
  view([batch],camera,sun,51);
  assert.equal(batch.obj.instanceColor.getX(0),1);
  assert.equal(batch.obj.instanceMatrix.getComponent(0,14),89);
});

test('跨区后不残留旧实例，返程重建近处列表', () => {
  const b = grove(Array.from({length: 65}, (_, i) => [i, 0, -20]));
  const view = createFoliageView();
  for (const [x, n] of [[0, 65], [900, 0], [0, 65]]) {
    updateNearbyInstances(b, x, 0, b.cullR2);
    view([b]);
    assert.equal(b.obj.visible, n > 0);
    assert.equal(b.obj.count, n);
  }
});

test('花草环隐藏与重播种后恢复完整的矩阵和颜色，转身不用重采地面', () => {
  const { obj } = grove([[0,0,-45], [0,0,45]]);
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 800);
  const view = createFoliageView(), batch = {obj};
  snapshotMeadow(batch);
  view([batch], camera);
  assert.equal(obj.count, 1);
  assert.equal(obj.instanceColor.getX(0), 1);
  camera.rotation.y = Math.PI;
  view([batch],camera);
  assert.equal(obj.instanceColor.getX(0), 2);
  obj.count = 0;
  snapshotMeadow(batch);
  view([batch],camera);
  assert.equal(obj.visible,false);
  obj.count = 1;
  obj.setMatrixAt(0, new THREE.Matrix4().makeTranslation(2,0,52));
  obj.setColorAt(0, new THREE.Color(.25,.5,1));
  snapshotMeadow(batch);
  view([batch],camera);
  assert.equal(obj.visible,true);
  assert.equal(obj.instanceColor.getX(0),.25);
  assert.equal(obj.instanceMatrix.getComponent(0,14),52);
});
