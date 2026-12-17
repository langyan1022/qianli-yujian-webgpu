import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {scrollBands} from '../src/world/scroll-bands.js';
import {fieldSurfaces} from '../src/world/field-surfaces.js';
import {createWorldCollisionGuard} from '../src/world-collision-guard.js';
import {coastGeometry,coastHeight} from '../src/world/world-terrain-merge.js';

function surface(x,z,x1,z1,y) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([x,y,z,x1,y,z,x,y,z1,x1,y,z1],3));
  g.setIndex([0,2,1,2,3,1]);
  return g;
}

test('Field acceleration preserves all sixteen subcells, wet footings and plot reservations',()=>{
  for (const [x,z] of [[-4,-4],[0,0],[4120,924],[-8020,424]]){
    const fields=fieldSurfaces();
    fields.add(surface(x-.25,z-.25,x+4.25,z+4.25,2));
    const reserved=fields.reserveExisting();
    for(let u=0;u<4;u++)for(let v=0;v<4;v++){
      const y=2+u*4+v;
      fields.add(surface(x+u+.125,z+v+.125,x+u+.875,z+v+.875,y),true,.125);
      assert.equal(fields.sample(x+u+.5,z+v+.5,true),y);
      assert.equal(fields.sample(x+u+.125,z+v+.875),y);
      assert.equal(fields.footing(x+u+.5,z+v+.5),Math.max(2,y-.125));
      assert.ok(fields.flooded(x+u+.5,z+v+.5));
      assert.equal(fields.sample(x+u,z+v,true),-Infinity);
      assert.equal(fields.footing(x+u,z+v),2);
    }
    assert.equal(fields.footing(x-.1,z+4.1),2);
    fields.add(surface(x+21,z,x+24,z+5,9));
    assert.equal(reserved(x+22,z),false);
    assert.equal(reserved(x+2,z+2),true);
  }
});

test('Landmark spacing still sees rotated walls with open gates across grid boundaries',()=>{
  const ledger=createWorldCollisionGuard();
  const wall=ledger.registerObstacle({x:31,z:33,width:180,depth:3,yaw:Math.PI/4,hasOpenPortal:true,blocksWalker:false});
  const far=ledger.registerObstacle({x:-140,z:120,width:12,depth:8});
  for(const u of [-89,0,89]){
    const x=wall.x+u*wall.cosY+3*wall.sinY,z=wall.z-u*wall.sinY+3*wall.cosY;
    const near=ledger.nearbyObstacles(x,z,9);
    assert.ok(near.includes(wall));
    assert.ok(!near.includes(far));
    assert.equal(new Set(near).size,near.length);
  }
});

test('Coastal bands share one cut per edge and retain their colour and UV coordinates',()=>{
  const g=coastGeometry([0,-1,0, 2,1,0, 0,-1,2, 2,1,2],
    [0,0,0, 1,0,0, 0,0,0, 1,0,0],[0,2,1,1,2,3],[0,0,1,0,0,1,1,1]);
  const {position,uv,color}=g.attributes;
  for(const h of [-.12,.05,.2,.35]){
    const x=1+h;
    const found=[];
    for(let i=0;i<position.count;i++){
      if(Math.abs(position.getX(i)-x)<1e-5 && Math.abs(position.getZ(i)-(2-x))<1e-5)found.push(i);
    }
    assert.equal(found.length,1);
    const [i]=found;
    assert.ok(Math.abs(position.getY(i)-coastHeight(h))<1e-5);
    assert.ok(Math.abs(color.getX(i)-x/2)<1e-5 && Math.abs(uv.getY(i)-(2-x)/2)<1e-5);
    assert.ok(g.index.array.includes(i));
  }
});

test('Scroll construction includes newly added roads and houses on both sides of band boundaries',()=>{
  const bands=scrollBands(), items=[];
  function add(x,z,r=0) {
    const item={x,z,r};
    items.push(item);
    bands.add(item,x-r,x+r);
  }
  function compare(){
    for(const x of [-128,-96.01,-64,-31.99,-.04,0,.11,31.999,32,64,99.8,160]){
      for(const z of [-10,0,3.7,24])for(const pad of [0,.04,7,42]){
        const hit=p=>Math.hypot(p.x-x,p.z-z)<p.r+pad;
        assert.equal(bands.some(x,pad,hit),items.some(hit));
      }
    }
  }
  compare();
  add(-32,-10);
  add(0,1,7.25);
  add(32,0);
  compare();
  add(-127,24,68);
  add(121,-10,51);
  compare();
});
