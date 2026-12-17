import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {rampartView} from '../src/world/rampart-view.js';
import {createDistrictView} from '../src/world/district-view.js';
import {createFoliageView} from '../src/world/foliage-view.js';

const walls=[
  {x0:40,x1:40,z0:-100,z1:-6,walkTopY:10,baseBot:0},
  {x0:40,x1:40,z0:6,z1:100,walkTopY:10,baseBot:0},
  {x0:-100,x1:-6,z0:-40,z1:-40,walkTopY:10,baseBot:0},
];

test('县墙投影视线越过门洞、水关、女墙和两侧边缘时保留整组构件',()=>{
  const view=rampartView(walls);
  view.update({x:0,y:4,z:0});
  assert.ok(view.covered(80,4,70,3,1,3));
  assert.ok(view.covered(-70,4,-80,3,1,3));
  assert.ok(!view.covered(80,4,0,3,1,3));
  assert.ok(!view.covered(80,4,42,3,1,36));
  assert.ok(!view.covered(80,4,70,3,14,3));
  assert.ok(!view.covered(40,4,70,3,1,3));
  assert.ok(!view.covered(22,4,70,3,1,3));
  assert.ok(!view.covered(80,4,214,3,1,3));
  view.update({x:95,y:4,z:28});
  assert.ok(view.covered(12,4,33,3,1,3));
  assert.ok(!view.update({x:0,y:10,z:0}));
  assert.ok(!view.covered(80,4,70,3,1,3));
});

test('不会削掉照进街道的阴影，从城外到门内会恢复景物图层',()=>{
  const mesh=new T.Mesh(new T.BoxGeometry(3,1,3));
  mesh.name='long-scroll-static-chunk';
  mesh.position.set(80,4,70);
  mesh.layers.enable(4);
  mesh.updateMatrixWorld(true);
  const mask=mesh.layers.mask,view=createDistrictView(rampartView(walls));
  view.add(mesh);
  const update=createFoliageView(view);
  const camera=new T.PerspectiveCamera(52,1.78,.1,1500);
  camera.position.y=4;
  camera.lookAt(mesh.position);
  update([],camera);
  assert.equal(mesh.layers.mask,0);
  assert.equal(view.stats.sheltered,1);
  mesh.castShadow=true;
  update([],camera,new T.Vector3(80,2,70).normalize(),17);
  assert.equal(mesh.layers.mask,mask);
  update([],camera,new T.Vector3(0,1,0),17);
  assert.equal(mesh.layers.mask,0);
  camera.position.set(50,4,45);
  camera.lookAt(mesh.position);
  update([],camera);
  assert.equal(mesh.layers.mask,mask);
  camera.position.set(0,4,0);
  update([],camera);
  assert.equal(mesh.layers.mask,0);
  update([],null);
  assert.equal(mesh.layers.mask,mask);
});

test('街道载入或阴影开关变化后，即使镜头静止也重新判断城墙两侧',()=>{
  const mesh=new T.Mesh(new T.BoxGeometry(3,1,3));
  mesh.name='long-scroll-static-chunk';
  mesh.position.set(80,4,70);
  mesh.layers.enable(6);
  mesh.updateMatrixWorld(true);
  const original=mesh.layers.mask,camera=new T.PerspectiveCamera(52,1.78,.1,1500);
  camera.position.set(0,4,0);
  camera.lookAt(mesh.position);
  const view=createDistrictView(rampartView(walls));
  view.add(mesh);
  const update=createFoliageView(view);
  const sun=new T.Vector3(80,2,70).normalize();
  const refresh=()=>update([],camera,sun,17);
  mesh.visible=false;
  refresh();
  mesh.visible=true;
  refresh();
  assert.equal(mesh.layers.mask,0);
  assert.equal(view.stats.sheltered,1);
  mesh.castShadow=true;
  refresh();
  assert.equal(mesh.layers.mask,original);
  assert.equal(view.stats.sheltered,0);
  mesh.castShadow=false;
  refresh();
  assert.equal(mesh.layers.mask,0);
  mesh.visible=false;
  camera.position.set(50,4,45);
  camera.lookAt(mesh.position);
  refresh();
  mesh.visible=true;
  refresh();
  assert.equal(mesh.layers.mask,original);
  assert.equal(view.stats.sheltered,0);
});
