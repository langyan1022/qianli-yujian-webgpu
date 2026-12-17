import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {streetAddress,streetFrame,screenDrop} from '../src/world/street-address.js';
import {townHouses} from '../src/world/town-houses.js';
import {shopPoint} from '../src/world/shop-plan.js';
import {trayPalm,gripY,gripZ} from '../src/world/shop-wares.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';
import {paperLights} from '../src/world/paper-lights.js';

const addresses=Array.from({length:32},(_,i)=>streetAddress({
  x:101+(i%8)*9,z:814+Math.floor(i/8)*11,y:3.32,yaw:Math.PI*.5*(i%4),
  scale:.86+.03*(i%5),commercial:i%5!==1,main:true,flag:i%3!==0,variant:i%3===1?3:0,
},i));
const wall=new THREE.MeshStandardMaterial();
const market=townHouses(addresses,{
  detailed:new THREE.Group(),townRoot:new THREE.Group(),streetLights:[],
  mats:{wall,roof:wall,darkWood:wall},
});
const mesh=key=>market.body.getObjectByName('qingxi-house-'+key);
const viewer=(site,z=3.025)=>({position:shopPoint(site,0,0,z).slice(0,3),yaw:-site.yaw});
const coord=location=>new THREE.Vector3().fromArray(location.position);

test('灯架在远近切换和跨坊传送时仍与绢面及吊绳对齐',()=>{
  const group=new THREE.Group(),lamps=[];
  const places=[0,11,36,48,121].map((x,i)=>[x,4,i,1,i%2===0]);
  const light=paperLights(group,places,wall,null,lamps,{detailRadius:18});
  assert.equal(lamps.length,places.length);
  const frame=group.getObjectByName('bian-lantern-rims');
  assert.equal(frame.userData.reflectionDetail,true);
  const cloth=group.getObjectByName('bian-lantern-silk'),cords=group.getObjectByName('hanging-cords');
  assert.equal(cloth.count,places.length);
  assert.equal(cords.count,places.length);
  const matrix=new THREE.Matrix4();
  for(const x of [0,48,123,200,7,37,0]){
    const viewer=new THREE.Vector3(x,4,0);
    light(x,.8,Math.abs(x-60),viewer);
    const local=lamps.filter(v=>v.distanceTo(viewer)<=18);
    assert.equal(frame.count,local.length);
    assert.equal(frame.visible,local.length>0);
    for(const [i,v] of local.entries()){
      frame.getMatrixAt(i,matrix);
      assert.ok(new THREE.Vector3().setFromMatrixPosition(matrix).equals(v));
    }
    const version=frame.instanceMatrix.version;
    light(x+1,.95,Math.abs(x-60),viewer);
    assert.equal(frame.instanceMatrix.version,version);
  }
});

test('narrow plots keep world-space frame heights and fit the street apron',()=>{
  assert.equal(mesh('lower').count,addresses.length);
  assert.equal(mesh('loft').count,addresses.filter(site=>site.upper).length);
  assert.ok(streetFrame.doorHeight>2.2);
  const matrix=new THREE.Matrix4();
  for(const [index,site] of addresses.entries()){
    mesh('lower').getMatrixAt(index,matrix);
    const p=new THREE.Vector3(0,streetFrame.wallHeight,0).applyMatrix4(matrix);
    assert.ok(Math.abs(p.y-site.y-streetFrame.wallHeight)<.00001);
    assert.ok(Math.abs(matrix.getMaxScaleOnAxis()-1)<.00001);
  }
  for(const name of ['cabinet','residents']){
    const g=mesh(name).geometry;
    g.computeBoundingBox();
    assert.ok(g.boundingBox.max.z<=1.96&&g.boundingBox.min.z>=-1.81);
    assert.ok(g.boundingBox.max.x<2.3&&g.boundingBox.min.x>-2.3);
  }
  const g=mesh('cloth').geometry;
  g.computeBoundingBox();
  assert.ok(g.boundingBox.min.y>2.31);
  assert.ok(g.boundingBox.max.z<3.27);
});

test('shop blinds and local merchandise update on closing, distance and return',()=>{
  const [a]=market.working;
  assert.ok(market.working.length>=10);
  const shutter=mesh('wooden-shop-blinds');
  const stocks=market.body.children.filter(o=>o.name.includes('stock-'));
  const count=()=>stocks.reduce((total,m)=>total+m.count,0);
  assert.equal(screenDrop(a,12),0);
  assert.equal(screenDrop(a,2),1);
  assert.ok(screenDrop(a,a.opened)>.25&&screenDrop(a,a.opened)<.9);
  market.update(1,null,12,0);
  assert.equal(count(),market.working.length);
  market.update(2,coord(viewer(a)),12,0);
  assert.ok(count()>0&&count()<market.working.length);
  market.update(3,new THREE.Vector3(810,2,810),12,0);
  assert.equal(count(),0);
  assert.equal(mesh('tiles-0').count,0);
  market.update(4,null,2,1);
  assert.equal(shutter.count,market.working.length);
  assert.equal(count(),0);
  market.update(5,null,12,0);
  assert.equal(shutter.visible,false);
  assert.equal(count(),market.working.length);
  for(const draw of market.body.children){
    if(!draw.geometry.boundingSphere)draw.geometry.computeBoundingSphere();
    assert.ok(Number.isFinite(draw.geometry.boundingSphere.radius),draw.name);
  }
});

test('keepers stand on the floor, present above the counter, greet from the street and leave at night',async()=>{
  market.dress(await courtyardActors());
  const suit=market.people[0].costume;
  for(const tier of [suit.near,suit.far,suit.near]){
    suit.mesh.geometry=tier;
    suit.mesh.onBeforeShadow();
    assert.equal(suit.mesh.geometry,suit.far);
    suit.mesh.onAfterShadow();
    assert.equal(suit.mesh.geometry,tier);
  }
  const palm=new THREE.Vector3(),goal=palm.clone(),foot=palm.clone();
  let checks=0;
  for(let k=0;k<240;k++){
    const s=market.working[k%market.working.length],a=viewer(s);
    if(k<market.working.length){
      market.update(k/21,coord(a),12,0);
      assert.ok(market.greet(a)?.startsWith(s.sign));
      assert.equal(market.greet(viewer(s,-1.381)),null);
    }
    market.update(k/21,null,12,0);
    for(const p of market.people){
      const {actor,sample,site,rig}=p;
      assert.ok(actor.visible&&rig,site.sign);
      assert.ok(sample.position.y+actor.position.y+.004>=site.y+.956-1e-6);
      for(const [i,arm] of rig.arms.entries()){
        arm.wrist.localToWorld(palm.set(0,PALM_FORWARD,-PALM_DEPTH));
        sample.localToWorld(goal.set(i?-trayPalm:trayPalm,gripY,gripZ));
        assert.ok(palm.distanceTo(goal)<.001);
        rig.nodes[i?'footR':'footL'].getWorldPosition(foot);
        assert.ok(Math.abs(foot.y-site.y-.185)<.002);
        checks++;
      }
    }
  }
  assert.equal(checks,market.working.length*480);
  market.update(30,null,2,1);
  assert.ok(market.people.every(p=>!p.actor.visible));
  assert.equal(market.greet(viewer(market.working[0])),null);
});
