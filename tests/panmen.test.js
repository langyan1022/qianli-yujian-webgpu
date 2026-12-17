import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { insideCollider } from '../src/simulation.js';
import { panmenVault } from '../src/world/panmen.js';

test('锦溪砖券两面和拱腹连续，券石沿水道收口，旧台阶不再挡船',()=>{
  const site=panmenVault(10.72);
  const pier=new T.Group();
  site.place(pier,[]);
  const ring=site.finish(new T.Group());
  const shell=new T.Mesh(site.shell);
  const ray=new T.Raycaster(),up=new T.Vector3(0,1,0);
  assert.equal(ring.count,1);
  for(let i=-55;i<=55;i++){
    const x=i*.1;
    const ceiling=2.36+(4.45-2.36)*Math.sqrt(1-(x/site.half)**2);
    for(const z of [-2.1,-.87,.5,2.09]){
      ray.set(new T.Vector3(x,-.5,z),up);
      const hits=ray.intersectObject(shell,false);
      assert.ok(hits.length>0);
      assert.ok(Math.abs(hits[0].point.y-ceiling)<.027);
      const stones=ray.intersectObject(ring,false);
      assert.ok(stones.length>0);
      assert.ok(Math.abs(stones[0].point.y-ceiling)<.129);
    }
    for(const sign of [-1,1]){
      const forward=new T.Vector3(0,0,-sign);
      const origin=new T.Vector3(x,ceiling+.18,sign*4);
      ray.set(origin,forward);
      assert.ok(ray.intersectObject(shell,false).length);
      origin.y=ceiling-.12;
      ray.set(origin,forward);
      assert.equal(ray.intersectObject(shell,false).length,0);
      assert.equal(ray.intersectObject(ring,false).length,0);
    }
  }
});

test('锦溪两种朝向水关共用一组券石，留出乌篷船和两侧摇橹空间',()=>{
  const site=panmenVault(10.72),colliders=[];
  for(let i=0;i<18;i++){
    const group=new T.Group();
    group.position.set(4128+i*35,0,952);
    group.rotation.y=i<10?0:-Math.PI/2;
    group.updateMatrixWorld();
    site.place(group,colliders);
    const blocked=(x,y,z,margin=0)=>{
      const p=new T.Vector3(x,y,z).applyMatrix4(group.matrixWorld).toArray();
      return colliders.some(c=>insideCollider(p,c,margin));
    };
    for(let x=-2.4;x<=2.4;x+=.2)for(let z=-3;z<=3;z+=.4)
      assert.ok(!blocked(x,3.55,z,.32));
    for(const x of [-5.2,5.2]){
      assert.ok(blocked(x,3.4,0));
      assert.ok(!blocked(x,1.94,0,.21));
      assert.ok(!blocked(x,3.7,3.16));
    }
    assert.ok(blocked(0,4.45,0));
    assert.ok(!blocked(0,4.19,0));
  }
  const group=new T.Group(),batch=site.finish(group);
  assert.equal(batch.count,18);
  assert.equal(group.children.length,1);
  assert.ok(batch.geometry.index.count/3<3200);
});
