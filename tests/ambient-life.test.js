import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, CatmullRomCurve3, Vector3 } from 'three/webgpu';
import { createAmbientLife } from '../src/ambient-life.js';
import { updateGlobalWind } from '../src/wind-field.js';

function sail(x) {
  const boat = new Group();
  const curve = new CatmullRomCurve3(Array.from({length:12},(_,i) => {
    const a = i * Math.PI / 6;
    return new Vector3(x+40*Math.cos(a),0,40*Math.sin(a));
  }),true);
  const route = {curve, length:curve.getLength(), phase:0, speed:1.5};
  boat.userData = {speed:route.speed, hasSail:true, precomputedRoute:route};
  return boat;
}
const river = boats => createAmbientLife(new Group(), boats, () => -2, []);

test('the flock draws through three meshes and the visible transforms follow its flight',()=>{
  const life=river([sail(0)]),body=life.root.getObjectByName('flock-body');
  const bird=life.birds[0];
  assert.ok(life.birds.length>100);
  assert.equal(bird.parent,null);
  assert.equal(body.count,life.birds.length);
  const before=bird.position.clone();
  life.update(.36);
  assert.ok(before.distanceTo(bird.position)>.3);
  assert.ok(bird.matrix.elements.every((x,i)=>Math.abs(x-body.instanceMatrix.array[i])<.001));
  assert.equal(life.root.children.filter(o=>o.isInstancedMesh).length,3);
});

test('only nearby hulls upload foam, even after a camera jump with an upload pending',()=>{
  const a=sail(0), b=sail(2100), life=river([a,b]), {wakes}=life;
  const geo=wakes.geometry, attr=geo.attributes.position;
  for(const boat of [b,a,b]){
    life.update(.02,boat.position);
    assert.equal(geo.drawRange.count, geo.index.count/2);
    assert.deepEqual(attr.updateRanges,[{start:0,count:attr.array.length/2}]);
    assert.ok(Math.abs(attr.getX(0)-boat.position.x)<5);
  }
  life.update(.02,new Vector3(-3000,0,0));
  assert.equal(geo.drawRange.count,0);
  assert.equal(wakes.visible,false);
  life.update(.02);
  assert.equal(geo.drawRange.count, geo.index.count);
  assert.equal(wakes.visible,true);
});

test('wind changes advance sails continuously and the wake stays centred behind the stern',()=>{
  const boat=sail(0), life=river([boat]);
  const {route}=boat.userData;
  life.update(300);
  const p=new Vector3(), stern=new Vector3(), v=life.wakes.geometry.attributes.position;
  for(let i=0;i<60;i++){
    updateGlobalWind(.03,{angleBias:i%2?0:Math.PI,targetStrength:1,immediate:true});
    const before=boat.userData.travel, last=boat.position.clone();
    life.update(.03);
    const travel=boat.userData.travel-before;
    assert.ok(travel>=route.speed*.03*.749 && travel<=route.speed*.03*1.481);
    assert.ok(Math.hypot(last.x-boat.position.x,last.z-boat.position.z)<.08);
    route.curve.getPointAt(((boat.userData.routeDistance-3.1)/route.length+1)%1,stern);
    p.set(0,0,0);
    for(const j of [0,1,38,39]) p.add(new Vector3().fromBufferAttribute(v,j));
    p.multiplyScalar(.25);
    assert.ok(p.distanceTo(stern)<.006);
  }
});

test('large ships with their own navigation do not spawn duplicate fishing boat wakes',()=>{
  const ship=sail(150), boat=sail(0);
  ship.userData.isGrandTreasureShip=true;
  const life=river([ship,boat]);
  assert.equal(life.routes.length,1);
  assert.equal(life.wakes.geometry.attributes.position.count,76);
  assert.equal(ship.userData.route,undefined);
  assert.equal(ship.userData.travel,undefined);
});

test('distant boats can sail into a stationary camera radius',()=>{
  const boat=sail(0), life=river([boat]), {route}=boat.userData;
  boat.userData.hasSail=false;
  const camera=new Vector3(-40,0,0);
  life.update(.01,camera,20);
  assert.equal(boat.visible,false);
  life.update(.5*route.length/route.speed-.01,camera,20);
  assert.equal(boat.visible,true);
  assert.ok(boat.position.distanceTo(camera)<1);
  assert.equal(life.wakes.visible,true);
});
