import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { getCurvedXieshanRoofGeometries as roof, getCurvedXuanshanRoofGeometries as gable } from '../src/song-architecture-kit.js';
import { makeGableTrim } from '../src/world/gable-joinery.js';
import { pavilionTiles } from '../src/world/roof-tiles.js';
import { part } from '../src/world/painted-part.js';
import { TILE_PITCH, TILE_RUN } from '../src/world/roof-carpentry.js';
import { xieshanProfile } from '../src/world/xieshan-roof.js';

const spans=[[10.8,9.6,2.5],[16.3,24.8,4.5],[6.1,5.5,1.74],[18,3.2,2.04],[4,4,.95]];

// Match *positions* across the seams, irrespective of material/UV breaks.
// Two equal but opposite directed edges rule out holes and folded panels.
function checkGeometry(g,boundary,isTile) {
  const {position,uv,normal}=g.attributes;
  for(const arr of [position,uv,normal]){
    assert.equal(arr.count,position.count);
    assert.ok(arr.array.every(Number.isFinite));
  }
  const keys=[];
  for(let i=0;i<position.count;i++){
    keys.push(new THREE.Vector3().fromBufferAttribute(position,i).toArray().join(','));
    assert.ok(Math.abs(new THREE.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5);
    if(isTile)assert.ok(normal.getY(i)>.15);
  }
  const count=isTile?g.index.count:g.userData.shellIndices;
  assert.ok(count && count<=g.index.count);
  const v=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  for(let i=0;i<g.index.count;i+=3){
    for(let j=0;j<3;j++){
      const a=g.index.getX(i+j);
      v[j].fromBufferAttribute(position,a);
      if(i>=count) continue;
      const b=g.index.getX(i+(j+1)%3);
      const forward=keys[a]<keys[b];
      const id=forward?keys[a]+' '+keys[b]:keys[b]+' '+keys[a];
      const edge=boundary.get(id)??{n:0,dir:0};
      edge.n++;
      edge.dir+=forward?1:-1;
      boundary.set(id,edge);
    }
    assert.ok(v[1].sub(v[0]).cross(v[2].sub(v[0])).length()>1e-8);
  }
}

test('歇山顶的主坡、裙坡、两山、四檐和檐底闭合且朝外',()=>{
  for(const dimensions of spans){
    const r=roof(...dimensions);
    assert.equal(r,roof(...dimensions));
    assert.ok((r.tileGeom.index.count+r.trimGeom.index.count)/3<=1500);
    const boundary=new Map();
    checkGeometry(r.tileGeom,boundary,true);
    checkGeometry(r.trimGeom,boundary,false);
    for(const [key,edge] of boundary){
      assert.equal(edge.n,2,key);
      assert.equal(edge.dir,0,key);
    }
  }
});

test('悬山瓦舍的封檐、山墙及屋底随八种开间变化，瓦当不超出地块预留',()=>{
  const plans=[
    [9.16,8.01,1.74],[8.52,7.54,1.67],[7.96,7.07,1.61],[7.42,6.73,1.56],
    [6.92,6.36,1.52],[6.38,5.9,1.45],[5.9,5.58,1.42],[5.52,5.23,1.37],
  ];
  for(const [rw,rd,roofRise] of plans){
    const r=gable(rd,rw,roofRise,.739);
    const boundary=new Map();
    checkGeometry(r.tileGeom,boundary,true);
    checkGeometry(r.trimGeom,boundary,false);
    for(const [key,edge] of boundary){
      assert.equal(edge.n,2,key);
      assert.equal(edge.dir,0,key);
    }
    const {normal,position}=r.gableGeom.attributes;
    for(let j=0;j<position.count;j++){
      assert.ok(Math.abs(normal.getZ(j))>.99);
      assert.ok(normal.getZ(j)*position.getZ(j)>0);
    }
    const near=makeGableTrim({rw,rd,roofRise});
    assert.ok(near.index.count/3<7500);
    checkDimensions(near,rw*.5+.43,rd*.5+.242);
  }
  const pavilion=pavilionTiles(part);
  assert.ok(pavilion.index.count/3<46000);
  checkDimensions(pavilion,6.03,5.5);
});

function checkDimensions(g,x,z){
  for(const attr of Object.values(g.attributes)){
    assert.ok(attr.array.every(Number.isFinite));
    assert.equal(attr.count,g.attributes.position.count);
  }
  g.computeBoundingBox();
  for(const pt of [g.boundingBox.min,g.boundingBox.max]){
    assert.ok(Math.abs(pt.x)<x && Math.abs(pt.z)<z);
  }
}

test('瓦垄间距以米标定，四条戗脊沿两相邻瓦面的共边起翘',()=>{
  for(const spans3 of spans){
    const p=xieshanProfile(...spans3);
    const {position,uv}=roof(...spans3).tileGeom.attributes;
    for(const x of [-1,1]) for(const z of [-1,1]){
      for(let j=0;j<=48;j++){
        const a=p.sidePlane(x,p.spring+(1-p.spring)*j/48,z);
        const b=p.endPlane(z,j/48,x);
        assert.ok(a.every((n,i)=>Math.abs(n-b[i])<1e-10));
      }
      assert.ok(p.endPlane(z,1,x)[1]>p.endPlane(z,1,0)[1]);
    }
    const step=(uv.getX(1)-uv.getX(0))*48;
    assert.ok(Math.abs((position.getZ(1)-position.getZ(0))/step-TILE_PITCH)<1e-6);
    const row=9;
    const actual=(uv.getY(row)-uv.getY(0))*16*TILE_RUN;
    assert.ok(Math.abs(actual-(p.run(p.mainStep(1))-p.run(0)))<1e-6);
  }
});
