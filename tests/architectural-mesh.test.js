import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { architecturalMesh, partEnds, PLANK } from '../src/world/architectural-mesh.js';

test('梁柱、窗棂与瓦面在缓冲区扩展后保留边界、法线、纹理和旧快照', () => {
  const kit = architecturalMesh(null, true);
  assert.equal(kit.finish(), null);
  kit.frame(14, 5, 2, Math.PI / 2);
  kit.box(0xff0000, 0, 0, 0, 4, 3, 2, 0, 0, 0, PLANK);
  const first = kit.finish();
  const expected = new THREE.BoxGeometry(4,3,2).rotateY(Math.PI / 2).translate(14,5,2);
  for (const attr of ['position','normal','uv']) {
    assert.deepEqual(first.attributes[attr].array, expected.attributes[attr].array);
  }
  kit.panel(0x00ff00,0,0,0,1,1,1,6);
  kit.surface(new THREE.PlaneGeometry(2,3).toNonIndexed(),0x0000ff,true);
  const result=kit.finish(), attrs=result.attributes;
  assert.equal(first.attributes.position.count,24);
  assert.equal(first.index.count,36);
  assert.equal(attrs.position.count,54);
  assert.equal(result.index.count,78);
  assert.ok(result.index.array instanceof Uint16Array);
  assert.deepEqual([...result.index.array.slice(-6)], [48,49,50,51,52,53]);
  assert.deepEqual([...partEnds.get(result)], [72,36,144,72,162,78]);
  assert.deepEqual([0,24,48].map(i=>attrs.finishId.getX(i)),[PLANK,2,1]);
  assert.equal(Math.max(...attrs.uv.array.slice(48,96)),6);
  assert.deepEqual([...attrs.uv.array.slice(96,100)],[0,16,0,0]);
  assert.deepEqual([...attrs.color.array.slice(-3)], [0,0,1]);
});

test('大型建筑跨过 16 位索引边界时不会折返到第一根梁', () => {
  const kit = architecturalMesh();
  for (let i=0; i<2731; i++) kit.box(0xffffff,i,0,0);
  const geo=kit.finish();
  assert.ok(geo.index.array instanceof Uint32Array);
  assert.equal(geo.attributes.position.count,65544);
  assert.equal(Math.max(...geo.index.array.slice(-36)),65543);
  assert.equal(partEnds.has(geo),false);
});

test('交错扩容时不同建筑独立，包围体与 Three 的计算一致', () => {
  const kits=[architecturalMesh(),architecturalMesh(null,true)];
  for(let i=0;i<317;i++){
    const kit=kits[i%2];
    kit.frame(i%2?150:-150,9,i*.11,.042*i);
    kit.box(0x73928c,0,i*.003,0,1.2,2,.7,.1,.06,.02);
  }
  for(const [i,kit] of kits.entries()){
    const g=kit.finish();
    const box=g.boundingBox.clone(),sphere=g.boundingSphere.clone();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    assert.deepEqual(g.boundingBox,box);
    assert.deepEqual(g.boundingSphere,sphere);
    assert.ok(i?box.min.x>140:box.max.x<-140);
    assert.ok(g.index.array.every(k=>k<g.attributes.position.count));
  }
});
