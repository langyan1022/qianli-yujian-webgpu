import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {serveRiverMirror} from '../src/bianliang/river-mirror.js';
import {createBianliangGroundAt} from '../src/bianliang-terrain-water.js';

function bank(){
  const scene=new THREE.Scene(),root=new THREE.Group(),omitted=new THREE.Group();
  const camera=new THREE.PerspectiveCamera(62,1.68,.22,3100);
  camera.position.set(-86,8.56,449);
  camera.lookAt(0,4,460);
  camera.updateMatrixWorld(true);
  const clock={now:0};
  const frame={camera,renderer:{shadowMap:{autoUpdate:true}}};
  const uniform={uMirrorVP:{value:new THREE.Matrix4()},uMirrorMix:{value:0},uNightFactor:{value:0}};
  const detail=new THREE.Group(),wasHidden=new THREE.Group();
  detail.name='wharf-porter';
  wasHidden.visible=false;
  scene.add(root,omitted,wasHidden);
  root.add(detail);
  const base={runs:0,updateBefore(){
    this.runs++;
    assert.equal(frame.renderer.shadowMap.autoUpdate,false);
    assert.equal(camera.far,294);
    for(const obj of [omitted,wasHidden,detail])assert.equal(obj.visible,false);
    this.inspect?.();
    if(this.fail)throw Error('driver failed');
  }};
  const material={uniforms:uniform,userData:{reflector:{reflector:base}}};
  const control=serveRiverMirror({material,scene,groundAt:createBianliangGroundAt(),root,
    omit:[omitted,wasHidden],clock:()=>clock.now});
  return {camera,frame,uniform,clock,base,control,omitted,wasHidden,detail};
}

test('镜像按镜头转动和水岸距离更新，静止时保留上次采集投影',()=>{
  const {camera,frame,uniform,clock,base,control}=bank();
  control.defer(2);
  for(let i=0;i<3;i++)base.updateBefore(frame);
  assert.equal(base.runs,1);
  const matrix=uniform.uMirrorVP.value.clone();
  clock.now=22;
  camera.position.x+=.09;
  camera.updateMatrixWorld(true);
  base.updateBefore(frame);
  assert.equal(base.runs,1);
  assert.ok(matrix.equals(uniform.uMirrorVP.value));
  camera.rotation.y+=.38;
  camera.updateMatrixWorld(true);
  base.updateBefore(frame);
  assert.equal(base.runs,2);
  assert.ok(!matrix.equals(uniform.uMirrorVP.value));
  control.enable(false);
  clock.now=499;
  base.updateBefore(frame);
  assert.equal(uniform.uMirrorMix.value,0);
  control.enable(true);
  camera.position.y=196;
  base.updateBefore(frame);
  assert.equal(base.runs,2);
  camera.position.y=12;
  base.updateBefore(frame);
  assert.equal(base.runs,3);
  assert.equal(uniform.uMirrorMix.value,1);
});

test('倒影绘制中断后仍还原主视野、阴影及先前可见状态',()=>{
  const {camera,frame,base,omitted,wasHidden,detail}=bank();
  const projection=camera.projectionMatrix.clone();
  base.fail=true;
  assert.throws(()=>base.updateBefore(frame),/driver failed/);
  assert.equal(frame.renderer.shadowMap.autoUpdate,true);
  assert.equal(camera.far,3100);
  assert.ok(camera.projectionMatrix.equals(projection));
  assert.ok(omitted.visible&&detail.visible&&!wasHidden.visible);
});

test('变焦、宽高比变化时立即刷新倒影，静止时继续复用',()=>{
  const {camera,frame,base}=bank();
  base.updateBefore(frame);
  camera.zoom=2.5;camera.updateProjectionMatrix();
  base.updateBefore(frame);
  camera.aspect=1;camera.updateProjectionMatrix();
  base.updateBefore(frame);
  base.updateBefore(frame);
  assert.equal(base.runs,3);
});

test('斜裁剪后的倒影仍受原有限视锥约束，先前隐藏的物件保持原状',()=>{
  const {camera,frame,base,control}=bank();
  const all=[];
  function item(x,y,z,span=1){
    const m=new THREE.Mesh(new THREE.BoxGeometry(span,1,1));
    m.position.set(x,y,z);
    m.layers.enable(29);
    all.push({m,box:new THREE.Box3().setFromObject(m)});
    return m;
  }
  const near=item(-63,4,454),submerged=item(-53,-3,451);
  const remote=item(1200,15,570),wide=item(316,6,484,480);
  const hidden=item(-40,2,450),corner=item(-71,2,244);
  hidden.layers.disable(0);
  control.setBounds(all);
  const check=all.map(({m})=>m.layers.mask);
  const lookAt=camera.quaternion.clone();
  const orig=control.stats;
  base.inspect=()=>{
    for(const m of [wide,near])assert.ok(m.layers.isEnabled(0));
    for(const m of [submerged,remote,hidden,corner])assert.ok(!m.layers.isEnabled(0));
  };
  // Inspect the layer while a draw is in progress, in addition to checking
  // recovery on failure and the virtual camera's downstream draw budget.
  base.fail=true;
  assert.throws(()=>base.updateBefore(frame),/driver failed/);
  assert.equal(orig.excluded,3);
  assert.deepEqual(all.map(({m})=>m.layers.mask),check);
  assert.ok(camera.quaternion.equals(lookAt));
  assert.ok(near.layers.isEnabled(29)&&remote.layers.isEnabled(29)&&corner.layers.isEnabled(29));
  assert.ok(wide.layers.isEnabled(0)&&submerged.layers.isEnabled(0)&&!hidden.layers.isEnabled(0));
});
