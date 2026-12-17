import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {batchRotor,distantPagoda} from '../src/world/rigid-batch.js';
import {createViewpoints} from '../src/viewpoints.js';

test('预先读入游历记录，只有靠近取景点才显示光圈并触发一次',()=>{
  const scene=new THREE.Scene();
  const view=createViewpoints({scene});
  const first=view.items[0];
  view.setVisited([first.id]);
  assert.equal(first.visited,true);
  view.setVisible(true);
  view.update(.03,[30000,20,30000]);
  assert.equal(first.ring.visible,false);
  let visits=0;
  for(let i=0;i<2;i++)view.update(.03,first.position,p=>{if(p===first)visits++;});
  assert.equal(first.ring.visible,true);
  assert.equal(visits,1);
});

test('筒车合并后仍以轴心旋转，木辐与竹筒各绘制一次',()=>{
  const rotor=new THREE.Group();
  rotor.position.set(2200,8,-735);
  const timber=new THREE.MeshStandardMaterial(),bamboo=timber.clone();
  const box=new THREE.BoxGeometry(.12,.14,.12);
  for(let i=0;i<12;i++){
    const spoke=new THREE.Mesh(box,i%2?timber:bamboo);
    spoke.position.set(0,1+.1*i,0);
    rotor.add(spoke);
  }
  batchRotor(rotor);
  assert.equal(rotor.children.length,2);
  rotor.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(rotor,true);
  assert.ok(bounds.min.y>8.9);
  rotor.rotation.x=Math.PI/2;
  rotor.updateMatrixWorld(true);
  bounds.setFromObject(rotor,true);
  assert.ok(bounds.min.z>-734.1 && bounds.max.y<8.08);
  assert.equal(rotor.children[0].geometry.attributes.position.count,216);
});

test('远塔留下原屋檐轮廓和灯火，临近时恢复各层独立变换',()=>{
  const root=new THREE.Group();
  root.position.set(4681,5,-288);
  root.rotation.y=.81;
  const tier=new THREE.Group();
  const tile=new THREE.MeshStandardMaterial({color:0x357877});
  const glow=new THREE.MeshStandardMaterial({color:0xffcd82,emissive:0xff8c21,emissiveIntensity:.66});
  for(const material of [tile,tile,glow])tier.add(new THREE.Mesh(new THREE.BoxGeometry(4,.3,3),material));
  tier.position.y=17;
  root.add(tier);
  const update=distantPagoda(root,glow);
  update(501);
  const far=root.getObjectByName('pagoda-skyline');
  assert.ok(far.visible && !tier.visible);
  assert.equal(far.children.length,2);
  const eaves=far.getObjectByName('skyline-eaves');
  assert.ok(Math.abs(eaves.geometry.attributes.position.getY(0)-17)<.16);
  assert.equal(eaves.geometry.attributes.position.count,72);
  update(395);
  assert.ok(far.visible);
  update(144);
  assert.ok(tier.visible && !far.visible);
  update(408);
  assert.ok(tier.visible);
  update(144,false);
  const rest=root.getObjectByName('pagoda-at-rest');
  assert.ok(rest.visible&&!tier.visible&&!far.visible);
  assert.equal(rest.children.length,2);
  assert.equal(rest.children[0].material,tile);
  assert.equal(rest.children[1].material,glow);
  assert.ok(rest.children.every(m=>m.receiveShadow&&m.castShadow));
  assert.equal(rest.children[0].geometry.attributes.uv.count,72);
  assert.ok(Math.abs(rest.children[0].geometry.attributes.position.getY(0)-17)<.16);
  update(144,true);
  assert.ok(tier.visible&&!rest.visible);
  update(288,false);
  update(39,false);
  assert.ok(tier.visible&&!rest.visible&&!far.visible);
});
