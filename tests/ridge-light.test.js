import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {bakeRidgeLight, rockReliefTexture} from '../src/world/rock-relief.js';
import {coastlineClosed, mergeEntriesDirect} from '../src/world/world-terrain-merge.js';

test('斜面不会自遮挡，谷底比山脊暗，沿海裁剪新增的顶点保留中性亮度',()=>{
  const n=16;
  const sample=fn=>{
    const xyz=[];
    for(let z=-8;z<=8;z++) for(let x=-8;x<=8;x++)xyz.push(x*2,fn(x,z),z);
    xyz.push(0,0,0);
    return bakeRidgeLight(new THREE.Float32BufferAttribute(xyz,3),n,16,8);
  };
  const plane=sample((x,z)=>40+x*2+z), ridge=sample(x=>40-Math.abs(x)), valley=sample(x=>40+Math.abs(x));
  assert.ok(plane.every(x=>x===1));
  const center=8*17+8;
  assert.ok(ridge[center]>1&&valley[center]<.85);
  for(const a of [valley,ridge]){
    assert.equal(a.at(-1),1);
    assert.ok(a.every(x=>x>.39 && x<1.22));
  }
});

test('地形分块保留沟谷遮光，单边开裂只允许在深水下',()=>{
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0, 0,2,1, 1,1,0],3));
  geom.setAttribute('ridgeLight',new THREE.Float32BufferAttribute([.5,1,.75],1));
  geom.setIndex([0,1,2,2,1,0]);
  assert.equal(coastlineClosed(geom),true);
  const entry={geom,me:new THREE.Matrix4().elements,start:0,count:6};
  const tile=mergeEntriesDirect([entry,entry]);
  assert.deepEqual([...tile.attributes.ridgeLight.array],[.5,1,.75,.5,1,.75]);
  geom.setIndex([0,1,2]);
  assert.equal(coastlineClosed(geom),false);
  geom.translate(0,-18,0);
  assert.equal(coastlineClosed(geom),true);
  const t=rockReliefTexture();
  assert.equal(t,rockReliefTexture());
  assert.ok(t.generateMipmaps && t.wrapS===THREE.RepeatWrapping && t.wrapT===THREE.RepeatWrapping);
});
