import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createWardVisibility } from '../src/bianliang/ward-visibility.js';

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
    wallInst: make('far'), roofInst: make('far'), total: 2,
    baseMat: wall.instanceMatrix.array.slice(), xs: [-365, 1225], zs: [304, 570],
  };
  far.roofInst.instanceMatrix = far.wallInst.instanceMatrix;
  root.add(wall, roof, pot);
  const visibility = createWardVisibility(root, far);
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
