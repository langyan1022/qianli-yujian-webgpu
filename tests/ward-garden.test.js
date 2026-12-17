import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three/webgpu';
import { mulberryTree, riverbankPlants, riverbankTree } from '../src/world/riverbank-trees.js';
import { collectTrees, markTree, plantWards } from '../src/bianliang/ward-garden.js';
import { createWardVisibility } from '../src/bianliang/ward-visibility.js';

test('柳、槐、银杏和桑树的远近树冠保留同一轮廓，叶簇与竹竿各自采样', async()=>{
  const bank=await readFile(new URL('../public/assets/woodlands/riverbank.webp',import.meta.url));
  assert.equal(bank.subarray(8,12).toString(),'WEBP');
  for(const species of ['willow','ginkgo','broadleaf','mulberry']){
    const model=far=>species==='mulberry'?mulberryTree(far):riverbankTree(species,far);
    const detailed=model(false), distant=model(true);
    for(const asset of [detailed,distant]){
      for(const geom of [asset.trunk,asset.crown]){
        for(const a of Object.values(geom.attributes))assert.ok(a.array.every(Number.isFinite));
        assert.ok(geom.index.array.every(v=>v<geom.attributes.position.count));
      }
      assert.ok(asset.crown.boundingBox.min.y>(species==='mulberry'?.92:2));
      assert.ok(asset.trunk.boundingBox.min.y<0);
    }
    const near=detailed.crown.attributes.position,far=distant.crown.attributes.position;
    assert.equal(near.count/9,far.count/4);
    for(let i=0;i<near.count/9;i++)for(let j=0;j<4;j++){
      const a=new THREE.Vector3().fromBufferAttribute(near,i*9+[0,2,6,8][j]);
      const b=new THREE.Vector3().fromBufferAttribute(far,i*4+j);
      assert.ok(a.equals(b));
    }
    assert.ok((distant.crown.index.count+distant.trunk.index.count)/3<850);
  }
  for(const kind of ['bamboo','grass','shrub']){
    const g=riverbankPlants(kind);
    const {uv}=g.attributes;
    let solid=0,foliage=0;
    for(let i=0;i<uv.count;i++) {
      if(uv.getX(i)<0)solid++;
      else foliage++;
    }
    assert.ok(foliage>0);
    assert.equal(solid>0,kind==='bamboo');
    const indices=g.index.array;
    assert.equal(new Set(indices).size,uv.count,kind+' 孤立顶点');
    function tile(j){
      return uv.getX(j)<0?-1:Math.floor(uv.getX(j)*4)+4*Math.floor(uv.getY(j)*2);
    }
    for(let i=0;i<indices.length;i+=3){
      const t=tile(indices[i]);
      assert.equal(tile(indices[i+1]),t,kind+' 叶面连接到其他图块或竹节');
      assert.equal(tile(indices[i+2]),t,kind+' 叶面连接到其他图块或竹节');
    }
  }
});

test('古树仅在一个距离层出现，树影、倒影与实例颜色跟随同一变换',()=>{
  const root=new THREE.Group(),instancedGroup=new THREE.Group(),staticGroup=new THREE.Group();
  root.add(instancedGroup,staticGroup);
  const prototype=new THREE.Group(),court=new THREE.Group();
  court.position.set(0,0,3);
  prototype.add(court);
  markTree(court,0,.13,2,1.1,false,'willow');
  const trees=collectTrees(prototype);
  assert.equal(court.children.length,0);
  assert.equal(trees[0].matrix.elements[14],5);
  const groundAt={isWater:x=>x===80,meshGroundAt:()=>2.6};
  const samples=[0,80,100,106,220,517].map(x=>new THREE.Matrix4().makeTranslation(x,2.6,-5));
  const {detailed,counts}=plantWards({root,instancedGroup,staticGroup,groundAt},[{trees}],[samples]);
  assert.equal(counts.willow,5);
  const view=createWardVisibility(instancedGroup,null,detailed);
  function expect(group,wanted){
    const [wood,crown]=group.children;
    assert.equal(wood.instanceMatrix,crown.instanceMatrix);
    assert.equal(wood.instanceColor,crown.instanceColor);
    assert.equal(wood.castShadow,group===detailed);
    for(const m of [wood,crown]){
      const xs=[];
      for(let i=0;i<m.count;i++)xs.push(m.instanceMatrix.array[i*16+12]);
      assert.deepEqual(xs,wanted);
      assert.equal(m.visible,wanted.length>0);
    }
  }
  expect(detailed,[]);
  expect(instancedGroup,[0,100,106,220,517]);
  for(let j=0;j<3;j++){
    view.refresh({x:0,z:0,y:4});
    expect(detailed,[0,100]);
    expect(instancedGroup,[106,220]);
    view.refresh({x:0,z:0,y:37});
    expect(detailed,[0]);
    expect(instancedGroup,[100,106,220]);
    view.refresh({x:517,z:0,y:4});
    expect(detailed,[517]);
    expect(instancedGroup,[]);
  }
  view.restore();
  expect(detailed,[]);
  expect(instancedGroup,[0,100,106,220,517]);
});
