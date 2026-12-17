import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,MeshStandardMaterial,Raycaster,Vector3} from 'three/webgpu';
import {coveredCrossings,crossingGeometry,roofedBridges} from '../src/world/covered-crossing.js';
import {moatWalk} from '../src/world/moat-walk.js';
import {plantMoat} from '../src/world/moat-verge.js';

function terrain(x,z){
  return 4.738+1.428*Math.sin(.0623*x)+1.321*Math.sin(.048*z);
}

test('the paved bank on all four walls meets the corners but never spans either mouth',()=>{
  const parent=new Group(),{runs,sample}=moatWalk(parent,terrain);
  assert.equal(runs.length,10);
  assert.equal(parent.children.length,runs.reduce((n,run)=>n+Math.ceil((run.pts.length-1)/114),0));
  let n=0;
  for(const {pts} of runs){
    for(let i=0;i<pts.length-1;i++){
      const p=pts[i], q=pts[i+1];
      for(const t of [0,.215,.41,.923,1]){
        const [x,y,z]=p.lip.map((v,j)=>v+(q.lip[j]-v)*t);
        assert.ok(Math.abs(y-sample(x,z))<.00001);
        n++;
      }
      assert.ok(Math.abs(p.height-q.height)<.24);
    }
  }
  assert.ok(n>2600);
  for(let i=-49;i<=49;i++){
    for(let j=0;j<=16;j++){
      assert.equal(sample(138+i*.1,970+j),-Infinity);
      assert.equal(sample(282+j,842+i*.1),-Infinity);
    }
  }
});

test('the outer bank plants above water, leaves bridge approaches clear and streams the shallows',()=>{
  const root=new Group(),colliders=[];
  const grade=(x,z)=>Math.min(6.676,Math.max(-.318,
    Math.min(Math.abs(x-59),Math.abs(x-297),Math.abs(z-787),Math.abs(z-985))-5));
  const verge=plantMoat(root,grade,null,colliders),{willows,shrubs,grasses}=verge.stats;
  // Four banks in two lengths each plus the four round corners and
  // two creek margins. The channel cuts may empty a whole section.
  assert.ok(verge.stats.sectors<=4*2+4+2);
  assert.equal(verge.stats.sectors,root.children.filter(m=>m.name.startsWith('qingxi-outer-strata-')).length);
  assert.ok(willows>=24&&shrubs>150&&grasses>1200);
  assert.equal(willows,colliders.length);
  const mouths=[[120,787],[178,787],[297,886],[297,932],[138,985],[178,985],[59,846],[59,886]];
  for(const c of colliders){
    const x=(c.min[0]+c.max[0])*.5,z=(c.min[2]+c.max[2])*.5;
    assert.ok(grade(x,z)>.9);
    for(const [u,v] of mouths){
      const along=u===59||u===297?Math.abs(z-v):Math.abs(x-u);
      assert.ok(Math.hypot(x-u,z-v)>18||along>3.7);
    }
  }
  const pos=new Vector3(55,5,806);
  verge.update(null);
  verge.update(pos);
  assert.ok(root.getObjectByName('qingxi-willow-branches-close').count>0);
  let n=0;
  const collect=()=>n++;
  verge.submit(pos,null,()=>true,collect);
  assert.ok(n>0);
  n=0;
  verge.submit(pos,null,()=>false,collect);
  verge.update(pos.set(1215,18,-34));
  verge.submit(pos,null,()=>true,collect);
  assert.equal(n,0);
  for(const m of root.children){
    if(m.isInstancedMesh)assert.equal(m.count,0);
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
  }
});

test('each gallery has a continuous plank floor, room to walk under both headers and a level seat bay',()=>{
  const bridges=coveredCrossings.map(p=>crossingGeometry(p,terrain));
  const parent=new Group(),mat=new MeshStandardMaterial({vertexColors:true});
  const lights=[],boxes=[];
  const update=roofedBridges(parent,{roof:mat,darkWood:mat},bridges,lights,boxes);
  parent.updateMatrixWorld(true);
  assert.equal(lights.length,24);
  assert.equal(boxes.filter(c=>c.tag==='gallery-roof').length,3);
  assert.equal(boxes.filter(c=>c.tag==='gallery-seat').length,6);
  const ray=new Raycaster(),down=new Vector3(0,-1,0),up=new Vector3(0,1,0);
  const point=new Vector3();
  for(const b of bridges){
    update(point.set(b.cx,b.peak+1,b.cz));
    assert.equal(parent.getObjectByName('qingxi-gallery-tiles').count,1);
    assert.ok(Math.abs(b.floor(-b.span*.5)-b.ay)<1e-6);
    assert.ok(Math.abs(b.floor( b.span*.5)-b.by)<1e-6);
    for(const z of [-1.348,-.33,1.347])assert.equal(b.floor(z),b.peak);
    const deck=parent.getObjectByName(b.name).getObjectByName('gallery-trusses');
    for(let j=0;j<60;j++){
      const z=((j+.5)/60-.5)*b.span;
      const y=b.floor(z)+.075;
      const p=point.fromArray(b.world(j%2?-.868:.734,y+1,z));
      ray.set(p,down);
      const hit=ray.intersectObject(deck,false)[0];
      assert.ok(hit&&Math.abs(hit.distance-1)<.016,b.name+' plank '+j);
    }
    for(const z of [-6.287,-5.988,-1.91,0,5.988,6.287]){
      // Start just clear of the bevel on a sloping plank.
      ray.set(point.fromArray(b.world(.214,b.floor(z)+.101,z)),up);
      const hit=ray.intersectObject(parent,true)[0];
      assert.ok(hit&&hit.distance>2.156,b.name+' roof '+z);
    }
  }
});
