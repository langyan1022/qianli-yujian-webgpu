import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {shopPlan,shopColliders,shopFloor,shopPoint,sideAisle,counterY} from '../src/world/shop-plan.js';
import {insideCollider} from '../src/simulation.js';
import {shopkeepers} from '../src/world/shopkeepers.js';
import {trayPalm,gripY,gripZ} from '../src/world/shop-wares.js';
import {rollScreens} from '../src/world/shop-screens.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';

const sites=shopPlan(178,886,(x,z)=>3.074+.012*(x-178)+.0067*(z-886));

test('all six open shops have three clear entrances, two risers, a protected counter and a solid upper floor',()=>{
  assert.equal(new Set(sites.map(site=>site.trade)).size,6);
  const colliders=[];
  for(const site of sites)shopColliders(site,colliders);
  for(const site of sites){
    const hits=(x,y,z)=>colliders.some(c=>insideCollider(shopPoint(site,x,y,z).slice(0,3),c,.345));
    const floor=(x,z)=>{
      const [a,,b]=shopPoint(site,x,0,z);
      return shopFloor(sites,a,b);
    };
    for(let i=0;i<35;i++)assert.equal(hits(0,1,.559+i*.098),false,site.sign);
    for(const offset of [-.685,.685]){
      const u=offset/site.scale;
      assert.equal(floor(u,3.06),site.y-.157*site.scale);
      for(let i=0;i<32;i++){
        const p=shopPoint(site,u,.92,1.02+i*.098).slice(0,3);
        assert.ok(!colliders.some(c=>insideCollider(p,c,.46)),site.sign+' '+offset);
      }
    }
    for(let i=-38;i<=38;i++)assert.equal(hits(i*.1,1,sideAisle),false,site.sign);
    assert.ok(hits(0,.78,-.126)&&hits(0,3.752,0)&&hits(0,1.03,-2.213)&&hits(-3.162,.73,0));
    assert.equal(floor(0,2.94),site.y);
    assert.equal(floor(0,3.06),site.y-.157*site.scale);
    for(const s of [-1,1]){
      assert.equal(floor(s*3.42,sideAisle),site.y);
      assert.equal(floor(s*3.572,sideAisle),site.y-.157*site.scale);
    }
  }
});

test('the full set of shopkeepers carry their samples without grip slip or foot drift, reply across the counter and go home at night',async()=>{
  const life=shopkeepers(new THREE.Group(),sites);
  life.dress(await courtyardActors());
  const palm=new THREE.Vector3(),goal=new THREE.Vector3(),foot=new THREE.Vector3();
  const player=(site,z=1.314,yaw=-site.yaw)=>({position:shopPoint(site,0,0,z).slice(0,3),yaw});
  let checks=0;
  for(let k=0;k<540;k++){
    const s=sites[k%6];
    const a=player(s);
    const [x,y,z]=a.position;
    life.update(k/26,null,12);
    if(k>=351&&k<357){
      life.update(k/26,{x,y,z},12);
      assert.equal(life.greet(player(s,-2.941,Math.PI-s.yaw)),null);
      assert.equal(life.greet(player(s,1.314,Math.PI-s.yaw)),null);
      assert.ok(life.greet(a,true).includes('点了点头'));
      const line=life.greet(a);
      assert.ok(line.startsWith(s.sign)&&life.greet(a)!==line);
      life.update(k/26,null,12);
    }
    for(const {rig,actor,sample,site} of life.people){
      assert.ok(actor.visible&&rig);
      assert.ok(sample.position.y+.004>=counterY*site.scale-1e-6);
      for(const [i,arm] of rig.arms.entries()){
        arm.wrist.localToWorld(palm.set(0,PALM_FORWARD,-PALM_DEPTH));
        sample.localToWorld(goal.set(i?-trayPalm:trayPalm,gripY,gripZ));
        assert.ok(palm.distanceTo(goal)<.001);
        rig.nodes[i?'footR':'footL'].getWorldPosition(foot);
        assert.ok(Math.abs(foot.y-actor.position.y-.085)<.002);
        checks++;
      }
    }
  }
  assert.equal(checks,6480);
  life.update(34,null,1);
  assert.ok(life.people.every(p=>!p.actor.visible));
  assert.equal(life.greet(player(sites[0])),null);
});

test('bamboo blinds settle on the counter when a store closes, without changing the other shops',()=>{
  const {update,reeds}=rollScreens(new THREE.Group(),new THREE.Group(),sites,new THREE.MeshBasicMaterial());
  update(12);
  assert.equal(reeds.visible,false);
  const [tea,,,,wine]=sites;
  update(tea.closed-.078);
  assert.ok(tea.drop>.49&&tea.drop<.51);
  assert.equal(wine.drop,0);
  update(22);
  assert.equal(tea.drop,1);
  assert.equal(wine.drop,0);
  assert.equal(reeds.count,5*51);
  const matrix=new THREE.Matrix4();
  reeds.getMatrixAt(0,matrix);
  assert.ok(Math.abs(matrix.elements[13]-tea.y-(counterY+(2.762-counterY)/102)*tea.scale)<.00001);
  update(2);
  assert.equal(reeds.count,6*51);
  update(12);
  assert.ok(sites.every(s=>!s.drop));
  assert.equal(reeds.visible,false);
});
