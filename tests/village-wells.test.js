import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {fieldSurfaces} from '../src/world/field-surfaces.js';
import {chooseWell,villageWells} from '../src/world/village-wells.js';

function terrain(){
  const ground=(x,z)=>3.82+x*.067-z*.092;
  ground.fields=fieldSurfaces();
  ground.isInPaddy=(x,z,r)=>z-r<.5;
  return ground;
}

test('a raised well face meets the same walking surface as both sides of the handle',()=>{
  const soil=terrain(),colliders=[],group=new Group();
  const plans=villageWells(soil,colliders,group);
  const site=plans.build(0,0,2);
  assert.ok(site.z>2.8);
  assert.equal(colliders.length,1);
  const {x,y,z,c,s}=site;
  for(const offset of [-.364,.364]){
    const h=soil.fields.sample(x+1.65*c+s*offset,z-1.65*s+c*offset);
    assert.ok(Math.abs(h-y)<.001);
  }
  for(let i=0;i<32;i++){
    let prev=y;
    for(let r=0;r<6;r+=.08){
      const a=x+r*Math.cos(i),b=z+r*Math.sin(i);
      const h=Math.max(soil.fields.sample(a,b),soil(a,b));
      assert.ok(Math.abs(h-prev)<.142);
      prev=h;
    }
  }
  soil.isInPaddy=()=>true;
  assert.equal(chooseWell(soil,0,0,3),null);
});

test('open wells respond from the keeper side only and release actors on departure',async()=>{
  const ground=terrain(),root=new Group();
  const works=villageWells(ground,[],root);
  const site=works.build(0,0,1);
  const wells=works.mount(root,await courtyardActors());
  const cam=new Vector3(site.x,site.y+1.82,site.z+2);
  wells.update(1,11,cam,cam);
  assert.equal(wells.stats.tending,1);
  const actor=wells.actors[0].position;
  const hero={position:[actor.x+1.6,actor.y,actor.z],yaw:-Math.PI/2};
  assert.match(wells.greet(hero),/沈嫂/);
  assert.equal(wells.greet(hero),undefined);
  wells.update(3,11,cam,cam);
  assert.match(wells.greet(hero,true),/慢走/);
  const behind={position:[site.x-.45,site.y,site.z],yaw:Math.PI/2};
  wells.update(5,11,cam,cam);
  assert.equal(wells.greet(behind),undefined);
  assert.equal(wells.shell.count,1);
  wells.update(8,22,cam,null);
  assert.equal(wells.stats.tending,0);
  assert.equal(wells.shell.count,1);
  wells.update(9,11,null,null);
  assert.equal(wells.shell.count,0);
  assert.equal(wells.shell.visible,false);
  assert.equal(wells.greet(hero),undefined);
  wells.update(10,11,cam,cam);
  assert.equal(wells.stats.tending,1);
  let visitors=0;
  wells.collectActors({add(){visitors++;}});
  assert.equal(visitors,1);
});
