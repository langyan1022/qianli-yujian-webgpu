import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {launchRiverLights} from '../src/world/river-lanterns.js';
import {lightDrift} from '../src/world/light-drift.js';
import {scrollDrifts,riverHeight} from '../src/world/scroll-drifts.js';
import {capitalDrifts} from '../src/bianliang/capital-drifts.js';
import {canalReaches} from '../src/bianliang/creek-crossings.js';
import {createBianliangGroundAt} from '../src/bianliang-terrain-water.js';

test('街巷、宫河两岸的河灯跟随本段水位，廊桥附近持续有灯',()=>{
  const routes=capitalDrifts(createBianliangGroundAt());
  const q={};
  for(const [i,reach] of canalReaches.entries()){
    const drifts=routes.filter(r=>r.id==='canal-'+i);
    assert.equal(drifts.length,2);
    for(let t=0;t<1760;t+=13){
      let close=0;
      for(const d of drifts)for(const lamp of d.lamps){
        assert.ok(d.project(lamp,t,q));
        assert.equal(q.y,reach.waterY);
        const cross=reach.x0===reach.x1?q.x-reach.x0:q.z-reach.z0;
        assert.ok(Math.abs(cross)+.4<reach.width*.5);
        if(Math.abs(q.z-222)<16)close++;
      }
      if(!i)assert.ok(close>=4);
    }
  }
  const system=launchRiverLights(new T.Group(),routes);
  const fine=system.root.getObjectByName('paper-lotus-close');
  for(const [x,z,y] of [[530,222,2.94],[48,112,3.68],[11,812,2.96]]){
    system.update(151,1,{x,y:5,z});
    assert.ok(system.stats.near>2);
    const a=fine.instanceMatrix.array;
    for(let i=0;i<fine.count;i++){
      const h=a[16*i+13];
      assert.ok(h>y&&h<y+.017,'water '+y+' vs '+h);
    }
  }
});

test('天亮、远空、旱地无灯，灯和倒影同船头、船舷保持距离',()=>{
  const cam=new T.Vector3(0,2,0);
  const dry=launchRiverLights(new T.Group(),scrollDrifts(()=>1));
  dry.update(5,1,cam.set(178,2,714));
  assert.equal(dry.root.visible,false);
  const boat=new T.Group(),cam2=new T.Vector3(0,1,12);
  const path=lightDrift('test',30,(u,v,p)=>{p.x=0;p.z=-4.05;});
  const lights=launchRiverLights(new T.Group(),[path],{boats:[{group:boat}]});
  lights.update(1,1,cam2);
  assert.equal(lights.stats.visible,0);
  boat.position.set(.92,0,-4);
  lights.update(1,1,cam2);
  assert.equal(lights.stats.visible,0);
  boat.rotation.y=Math.PI/2;
  boat.position.set(4.05,0,-4.05);
  lights.update(1,1,cam2);
  assert.equal(lights.stats.visible,0);
  boat.position.set(10,0,12);
  lights.update(1,1,cam2);
  assert.ok(lights.stats.near>0);
  const {near}=lights.stats;
  for(const layer of ['paper-lotus-close','lotus-candle-halo','lotus-candle-reflections']){
    assert.equal(lights.root.getObjectByName(layer).count,near);
  }
  lights.update(1,0,cam2);
  assert.equal(lights.root.visible,false);
  lights.update(1,1,cam2.set(0,275,0));
  assert.equal(lights.stats.visible,0);
});

test('主世界浮灯在两片水面三角形上插值，随波浪变化，重复采样没有漂移',()=>{
  const time={value:1};
  const surface=riverHeight({position:{x:0,y:-.06,z:0},geometry:{parameters:{
    width:80,height:60,widthSegments:2,heightSegments:2,
  }},material:{uniforms:{time,uWindDir:{value:{x:1,y:0}},uWindStrength:{value:.4}}}});
  const a=surface(0,0),b=surface(0,30),c=surface(40,0),d=surface(40,30);
  assert.ok(Math.abs(surface(10,7.5)-(.5*a+.25*(b+c)))<1e-10);
  assert.ok(Math.abs(surface(30,22.5)-(.5*d+.25*(b+c)))<1e-10);
  assert.equal(surface(0,0),a);
  time.value+=.718;
  assert.notEqual(surface(0,0),a);
});
