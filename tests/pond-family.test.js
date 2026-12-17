import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {pondFamily} from '../src/world/pond-family.js';
import {mallards} from '../src/world/pond-mallards.js';

function pond(seed,r=4.71){
  const site={
    x:0,z:0,water:2.03,seed,
    banks:[[[-r,-r],[r,-r],[r*.91,r],[.1*r,r*.87],[-r,r]]],
    stage:{x:0,z:r+2,kit:{end:1.521,reach:.56}},
  };
  site.family=pondFamily(site);
  return site;
}

test('鱼塘按湿岸和末级踏板留空，太小的池塘不放野鸭',()=>{
  assert.equal(pond(75,1.93).family,null);
  assert.equal(pond(76).family,null);
  assert.equal(pond(75).family.flock.length,4);
  assert.ok(pond(75).family.limit<4.71*Math.hypot(.87,.1)-.47);
  assert.deepEqual(pond(78).family.flock.map(b=>b.kind),['hen','drake']);
});

test('飞行和原地观望都能看见游动、低头觅食和抬头。暂停不再积累波纹',()=>{
  const sites=[pond(75),pond(78)],root=new THREE.Group();
  const birds=mallards(root,sites),hero={x:7,y:2.12,z:3};
  const {family:g,water}=sites[0];
  const [hen]=g.flock;
  for(const walker of [null,hero]){
    let wet=false,dry=false;
    const start=hen.travel;
    for(let i=0;i<300;i++){
      birds.step(hero,1/30,walker);
      for(const b of g.flock)assert.ok(Math.hypot(b.x,b.z)<g.limit+.0001);
      if(hen.tip.y<water-.015)wet=true;
      if(hen.tip.y>water+.115)dry=true;
    }
    assert.equal(hen.panic,0);
    assert.ok(wet&&dry);
    assert.ok(hen.travel>start+1.63);
    const before=hen.forms[1].matrix.clone();
    birds.step(hero,0,walker);
    assert.ok(hen.forms[1].matrix.equals(before));
    const head=root.getObjectByName('pond-hen-head');
    assert.equal(head.count,2);
    const m=new THREE.Matrix4();
    head.getMatrixAt(0,m);
    assert.ok(hen.tip.distanceTo(new THREE.Vector3(0,.163,.295).applyMatrix4(m))<.0001);
  }
  for(const m of birds.layers){
    assert.equal(m.visible,true);
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite));
  }
  birds.step({x:124,y:4,z:67},1/24,null);
  assert.ok(birds.layers.every(m=>!m.visible&&!m.count));
  assert.equal(g.active,false);
});

test('主角跑过鸭群时给鞋和衣摆留空，幼鸟不会相互挤到堤上',()=>{
  for(const hz of [12,30,60])for(const seed of [75,78])for(const r of [2.747,3.794,6.103]){
    const {family:g,water}=pond(seed,r);
    const h={x:0,y:water-.122,z:0};
    for(let i=0;i<36*hz;i++){
      const t=i/hz;
      h.x=Math.sin(t*3.35/r)*r;
      h.z=Math.cos(t*3.94/r)*r;
      g.step(1/hz,h);
      for(const [j,b] of g.flock.entries()){
        assert.ok(Math.hypot(b.x-h.x,b.z-h.z)>.398+.365*b.size);
        assert.ok(Math.hypot(b.x,b.z)<g.limit+1e-5);
        for(let k=0;k<j;k++){
          const a=g.flock[k];
          assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.316*(a.size+b.size));
        }
      }
    }
  }
});
