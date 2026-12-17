import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';
import {riverMarkets,bankClearance} from '../src/bianliang/river-markets.js';
import {naturalReedBeds} from '../src/bianliang/garden-reeds.js';
import {riverReach} from '../src/bianliang/harbor-plan.js';
import {landingSites,dock} from '../src/bianliang/harbor-plan.js';
import {buildFair} from '../src/bianliang/rainbow-fair.js';
import {createBianliangGroundAt} from '../src/bianliang-terrain-water.js';

const ground=createBianliangGroundAt(),markets=riverMarkets(ground);
const counters=markets.flatMap(m=>m.stalls);
const routes=markets.flatMap(m=>m.lanes.flatMap(l=>l.plans));
const clearance=bankClearance(ground,markets);

test('汴河三段岸市的店号、行业、摊主和顾客相符，避开树冠和十四处埠头台阶',()=>{
  assert.equal(counters.length,58);
  assert.equal(new Set(counters.map(c=>c.trade)).size,9);
  assert.equal(new Set(counters.map(c=>c.vendor[0])).size,counters.length);
  assert.equal(new Set(counters.map(c=>c.serial)).size,counters.length);
  assert.equal(routes.filter(r=>r.counter).length,counters.length);
  assert.ok(routes.filter(r=>r.speed).length>30);
  assert.ok(routes.filter(r=>r.night).length>=36);
  const stops=landingSites(ground);
  for(const c of counters){
    assert.match(c.vendor[0],/^\p{Script=Han}{3,5}$/u);
    assert.ok(c.vendor[1].length>=10&&c.vendor[2].length>=10);
    const {x,z,yaw,scX,scZ}=c.site;
    const {path,night}=routes.find(r=>r.counter===c);
    assert.equal(night,['tea','steam'].includes(c.trade));
    assert.ok(Math.abs(path.x-x-Math.cos(yaw)*c.standAt*scX+Math.sin(yaw)*c.distance*scZ)<.001);
    assert.ok(Math.abs(path.z-z+Math.sin(yaw)*c.standAt*scX+Math.cos(yaw)*c.distance*scZ)<.001);
    for(const b of counters)if(b!==c)assert.ok(Math.hypot(x-b.site.x,z-b.site.z)>5.8);
    assert.ok(clearance.occupied(x,z,0));
    const replacement=clearance.tree(x,z,()=>true);
    if(replacement)assert.ok(!clearance.occupied(...replacement,4.257));
    for(const stop of stops){
      const [u,v]=stop.fromLocal(dock.stairX,-9.7);
      assert.ok(Math.hypot(u-x,v-z)>4);
    }
  }
  for(const stop of stops)for(const z of [-10.15,-4,.61]){
    const [u,v]=stop.fromLocal(dock.stairX,z);
    assert.ok(clearance.occupied(u,v,0));
  }
});

test('城外菖蒲扎在石堤尽头以外的天然浅水岸',()=>{
  let n=0;
  naturalReedBeds(ground,()=>.392,(x,z,sc)=>{
    assert.ok(x>riverReach.u1+3&&Math.abs(ground.meshGroundAt(x,z))<.25&&sc>.5);
    n++;
  });
  assert.ok(n>=56);
});

test('岸市摊案、灯火和货品按距离与时辰切换，昼夜几何有限',()=>{
  const visible=(root,key)=>{
    let n=0;
    root.traverseVisible(o=>{if(o.name===key)n++;});
    return n;
  };
  for(const m of markets){
    const group=new T.Group(),colliders=[];
    const fair=buildFair(group,m,null,colliders,'shore',m);
    assert.equal(colliders.length,m.stalls.length);
    assert.equal(fair.sources.length,m.stalls.length);
    group.traverse(o=>{
      if(o.geometry)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
    });
    fair.update(1,0,null,10.5);
    assert.ok(visible(group,'shore-day'));
    assert.equal(visible(group,'shore-night'),0);
    fair.update(1,1,null,23);
    assert.ok(visible(group,'shore-night'));
    assert.equal(visible(group,'shore-day'),0);
    fair.update(1,1,new T.Vector3(m.bx+450,3,m.bz),23);
    assert.equal(visible(group,'shore-goods'),0);
  }
});
