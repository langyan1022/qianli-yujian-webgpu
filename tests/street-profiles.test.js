import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {districtCells,drawDistrict} from '../src/world/district-view.js';
import {mergeEntriesDirect} from '../src/world/world-terrain-merge.js';
import {getCurvedXieshanRoofGeometries as hip} from '../src/world/xieshan-roof.js';
import {getCurvedXuanshanRoofGeometries as gable} from '../src/world/xuanshan-roof.js';
import {clothCanopy} from '../src/world/street-bays.js';
import {streetProfiles} from '../src/world/street-pieces.js';

function outline(index){
  const edges=new Set();
  for(let i=0;i<index.length;i+=3){
    for(let j=0;j<3;j++){
      const a=index[i+j],b=index[i+(j+1)%3];
      if(!edges.delete(b+' '+a))edges.add(a+' '+b);
    }
  }
  return edges;
}

test('远景瓦面边界与近景逐边相同，檐板、屋脊与各块瓦不会错开',()=>{
  for(const build of [hip,gable]){
    for(const args of [[7,6,1.311],[14,9.4,2.6],[28,33,5.5]]){
      const roof=build(...args);
      for(const g of [roof.tileGeom,roof.trimGeom]){
        const [{indices}]=streetProfiles.get(g);
        assert.ok(indices.length<g.index.count*.9);
        assert.deepEqual(outline(indices),outline(g.index.array));
        assert.ok(indices.every(i=>i<g.attributes.position.count));
      }
    }
  }
});

test('远山屋顶保留檐底、正脊和鸱尾，变焦恢复两侧戗脊，同格的悬山顶不丢面',()=>{
  const g=hip(7,6,1.27).trimGeom,other=gable(6.1,3.4,1.13).trimGeom;
  const [{indices,crestCount}]=streetProfiles.get(g);
  assert.ok(crestCount<indices.length*.64);
  // The first triangles include the complete closed shell under the tiles.
  const shell=g.userData.shellIndices;
  assert.deepEqual(indices.slice(0,shell),g.index.array.slice(0,shell));
  assert.ok(crestCount>shell && crestCount%3===0);
  const item=(geom,x,z)=>({geom,start:0,count:geom.index.count,
    me:new T.Matrix4().makeTranslation(x,1,z).elements});
  const chunk=mergeEntriesDirect([item(g,4,6),item(other,12,5)],null,true);
  const block=mergeEntriesDirect([item(chunk,0,0),item(g,18,7)],null,true);
  const profiles=streetProfiles.get(block);
  assert.deepEqual(profiles.map(p=>p.crestCount),[crestCount,undefined,crestCount]);
  const mesh=new T.Mesh(block),camera=new T.PerspectiveCamera(62,1.8,.1,1900);
  mesh.updateMatrixWorld(true);
  const original=block.index.array.slice(),batch=districtCells(mesh);
  const mixed=batch.blocks.find(b=>b.skyline);
  assert.ok(mixed);
  assert.equal(mixed.skyline.buffer,mixed.distant.buffer);
  function verify(distance,zoom,level){
    camera.position.set(10,4,distance);
    camera.updateMatrixWorld(true);
    const planes=new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)).planes;
    drawDistrict(batch,planes,camera.position,null,0,null,zoom);
    const expected=new Set();
    function add(ids,n,base){
      for(let i=0;i<n;i+=3)expected.add([ids[i]+base,ids[i+1]+base,ids[i+2]+base].join());
    }
    if(level===0)add(original,original.length,0);
    else for(const s of profiles)add(s.indices,level===2?s.crestCount??s.indices.length:s.indices.length,s.base);
    const a=block.index.array;
    for(let i=0;i<batch.count;i+=3)assert.ok(expected.delete([a[i],a[i+1],a[i+2]].join()));
    assert.equal(expected.size,0);
  }
  verify(498,1,2);
  verify(204,1,1);
  verify(498,5,0);
  verify(448,1,2);
  verify(65,1,0);
});

test('二次合批后只改完整屋面与棚布，部分材质、近景、放大和复位完全保留',()=>{
  const shade=clothCanopy(),g=hip(7,6,1.27).tileGeom;
  const ref=streetProfiles.get(shade)[0];
  assert.ok(ref.indices.length<shade.index.count*.3);
  const item=(geom,x=0,count=geom.index.count,scale=1)=>({geom,start:0,count,
    me:new T.Matrix4().makeScale(scale,scale,scale).setPosition(x,1,0).elements});
  for(const geom of [g,shade]){
    const chunk=mergeEntriesDirect([item(geom,0,6),item(geom,5),item(geom,13)],null,true);
    const block=mergeEntriesDirect([item(chunk,-22),item(chunk,9,chunk.index.count,1.1)],null,true);
    const profiles=streetProfiles.get(block);
    assert.equal(profiles.length,4);
    const high=block.index.array.slice(),expected=new Set();
    const key=(a,i)=>a[i]+' '+a[i+1]+' '+a[i+2];
    const add=(arr,n=arr.length)=>{for(let i=0;i<n;i+=3)expected.add(key(arr,i));};
    add(high,6);
    add(high.subarray(chunk.index.count),6);
    for(const {base,indices} of profiles){
      add(indices.map(i=>i+base));
    }
    const mesh=new T.Mesh(block),camera=new T.PerspectiveCamera(54,1.8,.1,1600);
    mesh.updateMatrixWorld(true);
    const batch=districtCells(mesh);
    function look(distance,zoom=1){
      camera.position.set(0,4,distance);
      camera.updateMatrixWorld(true);
      const planes=new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)).planes;
      return drawDistrict(batch,planes,camera.position,null,0,null,zoom);
    }
    function verify(){
      assert.equal(batch.count,expected.size*3);
      for(let i=0;i<batch.count;i+=3)assert.ok(expected.has(key(block.index.array,i)));
    }
    assert.equal(look(421),true);
    verify();
    assert.equal(look(421),false);
    expected.clear();
    add(high);
    look(421,5);
    verify();
    look(61);
    verify();
    look(421);
    drawDistrict(batch,null,camera.position);
    verify();
  }
});
