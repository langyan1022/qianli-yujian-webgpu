import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createBuildingShadows } from '../src/bianliang/building-shadows.js';

function fixture(placements = []) {
  const instancer = {placements};
  const near = new THREE.Matrix4().makeRotationY(Math.PI / 2)
    .scale(new THREE.Vector3(1.02,.94,1.09)).setPosition(120,2.6,611);
  const far = new THREE.Matrix4().makeTranslation(-1100,2.6,-700);
  const proto = {houses:[{x:-6,z:5,w:8,d:5,rotY:0,eave:3.7,rise:2.18}]};
  const shadows = createBuildingShadows(new THREE.Group(), [proto], [[near,far]], instancer);
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(105,6,611);
  const sun = new THREE.DirectionalLight();
  sun.shadow.camera.layers.enable(29);
  return {...shadows,camera,sun,near};
}

test('里坊屋檐与墙身进入太阳阴影通道，主相机与默认碰撞射线忽略代理', () => {
  const { walls, roofs, update, camera, sun, near } = fixture();
  update(camera.position);
  for (const mesh of [walls,roofs]) {
    assert.equal(mesh.count,1);
    assert.equal(mesh.castShadow,true);
    assert.equal(mesh.receiveShadow,false);
    assert.equal(mesh.layers.test(camera.layers),false);
    assert.equal(mesh.layers.test(new THREE.Raycaster().layers),false);
    assert.equal(mesh.layers.test(sun.shadow.camera.layers),true);
    assert.equal(mesh.material.allowOverride,true);
    assert.equal(mesh.material.shadowSide,THREE.BackSide);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  }
  assert.equal(sun.shadow.camera.layers.isEnabled(0),true);
  const m = new THREE.Matrix4();
  roofs.getMatrixAt(0,m);
  const center = new THREE.Vector3(-6,3.7,5).applyMatrix4(near);
  assert.ok(center.distanceTo(new THREE.Vector3().setFromMatrixPosition(m))<.0001);
  const ray = new THREE.Raycaster(center.clone().add(new THREE.Vector3(0,10,0)),new THREE.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(roofs).length,0);
  ray.layers.enable(29);
  assert.ok(ray.intersectObject(roofs).length>0);
});

test('程序化屋檐首帧即投影，同一街段不重传，河桥和无效地点没有虚影', () => {
  const placements = ['song-two-story-shop','song-whitewall-courtyard','song-stone-arch-bridge','missing'].map(id => ({
    id, x:102, y:2.52, z:599, yaw:0, scaleX:1.1, scaleY:.9, scaleZ:.98,
  }));
  const {walls, roofs, camera, update} = fixture(placements);
  update(camera.position);
  assert.equal(roofs.count,5);
  assert.ok(walls.count>5);
  const version = roofs.instanceMatrix.version;
  camera.position.x += 5;
  update(camera.position);
  assert.equal(roofs.instanceMatrix.version,version);
  assert.equal(roofs.instanceMatrix.updateRanges[0].count,5*16);
  camera.position.set(2200,6,2200);
  update(camera.position);
  assert.equal(roofs.visible,false);
  assert.equal(walls.visible,false);
  camera.position.set(-1100,7,-700);
  update(camera.position);
  assert.equal(walls.count,1);
  assert.equal(roofs.count,1);
});
