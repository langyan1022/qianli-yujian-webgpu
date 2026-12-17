import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createWardVisibility } from '../src/bianliang/ward-visibility.js';

test('高处看近景构件时按实际斜距裁剪，不重复扣除街区高度',()=>{
  const root=new THREE.Group();
  const panel=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),2);
  panel.name='bianliang-ward-inst-panel';
  panel.userData.detail=true;
  panel.userData.wardRange=[120,165];
  panel.setMatrixAt(0,new THREE.Matrix4().makeTranslation(70,0,0));
  panel.setMatrixAt(1,new THREE.Matrix4().makeTranslation(90,0,0));
  root.add(panel);
  const view=createWardVisibility(root);
  view.refresh({x:0,y:156,z:0}); // include the common 12 m rooftop allowance
  assert.equal(panel.count,1);
  assert.equal(panel.instanceMatrix.getComponent(0,12),70);
  view.refresh({x:0,y:4,z:0});
  assert.equal(panel.count,2);
});

test('Courtyard parts change together with the far skyline on the same frame', () => {
  const root = new THREE.Group(), geo = new THREE.BoxGeometry(), mat = new THREE.MeshStandardMaterial();
  const make = (name, n = 2) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.name = name;
    return m;
  };
  const wall = make('bianliang-ward-inst-courtyards-1');
  const roof = make('bianliang-ward-inst-courtyards-2');
  const pot = make('urban-grass');
  for (const o of [wall, pot]) {
    o.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-365, 3, 304));
    o.setMatrixAt(1, new THREE.Matrix4().makeTranslation(1225, 3, 570));
  }
  pot.setColorAt(0, new THREE.Color(1, 0, 0));
  pot.setColorAt(1, new THREE.Color(0, 1, 0));
  roof.instanceMatrix = wall.instanceMatrix;
  const far = {
    wallInst: make('far'), roofInst: make('far'),
    baseMat: wall.instanceMatrix.array.slice(),
  };
  far.wallInst.instanceMatrix.array.set(far.baseMat);
  far.roofInst.instanceMatrix = far.wallInst.instanceMatrix;
  const skyline=new THREE.Group();
  skyline.add(far.wallInst,far.roofInst);
  root.add(wall, roof, pot);
  const visibility = createWardVisibility(root,skyline);
  assert.equal(visibility.batchCount, 2);
  for (const [x, z, farX] of [[-365, 304, 1225], [1225, 570, -365]]) {
    visibility.refresh({ x, y: 5, z });
    for (const m of [roof, wall, pot]) {
      assert.equal(m.count, 1);
      assert.equal(m.boundingSphere.center.x,x);
      assert.equal(m.boundingSphere.center.z,z);
      assert.ok(m.boundingSphere.radius>1&&m.boundingSphere.radius<6);
      assert.equal(m.instanceMatrix.array[12], x);
    }
    assert.equal(pot.instanceColor.array[0], x < 0 ? 1 : 0);
    for (const m of [far.wallInst, far.roofInst]) {
      assert.equal(m.count, 1);
      assert.equal(m.instanceMatrix.array[12], farX);
    }
  }
  const version=wall.instanceMatrix.version;
  const farVersion=far.wallInst.instanceMatrix.version;
  visibility.refresh({x:1204,y:5,z:585},true);
  assert.equal(wall.instanceMatrix.version,version);
  assert.equal(far.wallInst.instanceMatrix.version,farVersion);
  visibility.restore();
  assert.deepEqual(wall.instanceMatrix.array, far.baseMat);
  assert.equal(roof.count, 2);
  assert.ok(roof.boundingSphere.containsPoint(new THREE.Vector3(-365,3,304)));
  assert.ok(roof.boundingSphere.containsPoint(new THREE.Vector3(1225,3,570)));
  assert.equal(far.wallInst.visible, false);
  assert.equal(pot.instanceColor.array[0], 1);
  visibility.refresh({x:1225,y:5,z:570},false);
  assert.equal(wall.instanceMatrix.array[12],1225);
  assert.equal(pot.instanceColor.array[0],0);
});

test('俯瞰、落地与镜头调头时，远近屋舍按同一条边界交接',()=>{
  const near=new THREE.Group(),far=new THREE.Group();
  const xs=[-3630,-860,-540,-236,0,236,540,860,3650];
  const walls=new THREE.InstancedMesh(new THREE.BoxGeometry(25,9,25),new THREE.MeshBasicMaterial(),xs.length);
  walls.name='bianliang-ward-inst-pocket-1';
  for(const [i,x] of xs.entries())walls.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,2.6,0));
  const roofs=walls.clone();
  near.add(walls);
  far.add(roofs);
  const view=createWardVisibility(near,far);
  function centres(mesh){
    return Array.from({length:mesh.count},(_,n)=>mesh.instanceMatrix.array[n*16+12]);
  }
  function check(y,all,close){
    view.refresh({x:0,y,z:0});
    view.selectSkyline(()=>true);
    assert.deepEqual(centres(walls),close);
    assert.deepEqual(centres(roofs),all.filter(x=>!close.includes(x)));
    const version=roofs.instanceMatrix.version;
    view.selectSkyline(()=>true);
    assert.equal(roofs.instanceMatrix.version,version);
    for(const side of [-1,1]){
      view.selectSkyline(box=>side<0?box.min.x<0:box.max.x>0);
      assert.deepEqual(centres(roofs),all.filter(x=>!close.includes(x)&&x*side>=0));
    }
  }
  check(700,xs,[]);
  check(38,xs.slice(1,-1),xs.slice(2,-2));
  check(7,xs.slice(1,-1),xs.slice(3,-3));
  view.restore();
  assert.equal(far.visible,false);
  assert.deepEqual(centres(walls),xs);
  check(700,xs,[]);
});

test('牌匾、同座灯笼各自的字格和颜色随街区切换，恢复时保留原始位置',()=>{
  const root=new THREE.Group();
  const make=()=>new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),3);
  const frame=make(),letters=make(),lanterns=make();
  const slots=new THREE.InstancedBufferAttribute(new Float32Array([3,1,0,5,4,1,8,2,0]),3);
  letters.geometry.setAttribute('nameSlot',slots);
  letters.instanceMatrix=lanterns.instanceMatrix=frame.instanceMatrix;
  for(let i=0;i<3;i++){
    frame.setMatrixAt(i,new THREE.Matrix4().makeTranslation(450*i,6,0));
    lanterns.setColorAt(i,new THREE.Color(i/2,0,0));
  }
  root.add(frame,letters,lanterns);
  const visibility=createWardVisibility(root);
  for(const i of [1,2,0,2,1]){
    visibility.refresh({x:450*i,y:4,z:0});
    assert.equal(letters.count,1);
    assert.equal(letters.instanceMatrix.getComponent(0,12),450*i);
    assert.equal(lanterns.instanceColor.getX(0),i/2);
    assert.equal(slots.getX(0),[3,5,8][i]);
    assert.equal(slots.getY(0),[1,4,2][i]);
    assert.equal(slots.getZ(0),i%2);
    assert.equal(slots.version,frame.instanceMatrix.version);
  }
  visibility.restore();
  assert.deepEqual([...slots.array],[3,1,0,5,4,1,8,2,0]);
  assert.equal(lanterns.instanceColor.getX(0),0);
  assert.equal(letters.count,3);
});
