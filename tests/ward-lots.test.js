import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CELL_X, CELL_Z, surveyWard, wardLots, wardPosition } from '../src/bianliang/ward-lots.js';
import { GARDEN_ENTRY, clearGardenGate } from '../src/bianliang/ward-floorplan.js';
import { householdPlan } from '../src/bianliang/ward-household.js';
import { hangingLine } from '../src/bianliang/ward-cloth.js';

function fixture(yaw,key='courtyards'){
  const lots=wardLots();
  const measure=surveyWard(70,380,69.2,381.4,yaw,1.01,.98);
  const site=lots.add(measure,{y:2.62,sy:1.037,key});
  return {site,lots};
}

test('Rotated urban blocks retain floor area and a walkable lane on every side',()=>{
  for(const turn of [-2,-1,0,1,2])for(const skew of [-.17,-.076,0,.093,.211]){
    for(const a of [.943,1.01,1.039])for(const b of [.969,1,1.037]){
      const w=surveyWard(-56,380,-54.61,378.82,turn*Math.PI/2+skew,a,b);
      assert.ok(Math.abs(w.scX*w.scZ-a*b)<1e-8);
      assert.ok(Math.abs(w.x-w.gx)+w.hw<CELL_X*.5-1.039);
      assert.ok(Math.abs(w.z-w.gz)+w.hd<CELL_Z*.5-1.039);
    }
  }
});

test('Floor, lower stair, lane and infill all use the fitted footprint',()=>{
  for(const yaw of [.062,-1.45,Math.PI,Math.PI/2]){
    const {site:w,lots}=fixture(yaw);
    for(const sign of [-1,1]){
      for(const [u,v,h] of [[19.09,0,.28],[19.236,2,.14],[0,17.095,.28],[2,17.29,.14]]){
        const {x,z}=wardPosition(w,sign*u,sign*v);
        assert.equal(lots.at(x,z),h===.28?w:undefined);
        assert.equal(lots.floorAt(x,z),w.y+h*w.sy);
      }
      const p=wardPosition(w,0,17.46*sign);
      assert.equal(lots.floorAt(p.x,p.z),undefined);
    }
    const [x,z]=lots.fitCorner(w.x+w.hw+9.156,w.z,9.1);
    assert.ok(Math.max(Math.abs(x-w.x)-w.hw,Math.abs(z-w.z)-w.hd)>9.841);
    assert.ok(Math.abs(x-w.x-w.hw-9.156)<1.825);
  }
});

test('The chase camera clears both lintels, without forcing down a high or unrelated view',()=>{
  for(const yaw of [0,Math.PI/2,-.043,3.189])for(const s of [-1,1]){
    const {site:w,lots}=fixture(yaw);
    const a=wardPosition(w,15*s,GARDEN_ENTRY),b=wardPosition(w,20.46*s,GARDEN_ENTRY);
    for(const [p,c] of [[a,b],[b,a]]){
      const cam={...c,y:6};
      clearGardenGate(lots,[p.x,w.floor,p.z],cam);
      assert.ok(cam.y-w.floor>1.64&&cam.y-w.floor<1.93);
      cam.y=6;
      clearGardenGate(lots,[p.x,w.floor+4,p.z],cam);
      assert.equal(cam.y,6);
      const low={...c,y:3};
      clearGardenGate(lots,[p.x,w.floor,p.z],low);
      assert.equal(low.y,3);
      w.key='artisan';
      clearGardenGate(lots,[p.x,w.floor,p.z],cam);
      assert.equal(cam.y,6);
      w.key='courtyards';
    }
  }
});

test('Furnishings reserve their actual footprints, with open space under the elevated dye racks',()=>{
  const floor=[];
  const home=householdPlan('courtyards',floor);
  for(const kind of ['well','wash','table','crops'])assert.equal(home.filter(p=>p.type===kind).length,2);
  assert.equal(floor.filter(p=>p[5]==='seat').length,8);
  const shop=[];
  householdPlan('artisan',shop);
  assert.equal(shop.filter(p=>p[5]==='post').length,6);
  assert.ok(!shop.some(p=>p[5]==='loom'));
  for(const production of [false,true]){
    const {linen,timber}=hangingLine(production);
    const p=linen.attributes.position,uv=linen.attributes.uv;
    let fixed=0,free=0;
    for(let i=0;i<p.count;i++){
      assert.ok(Number.isFinite(p.getY(i))&&p.getY(i)>(production?2.16:.6));
      if(uv.getY(i)===0)fixed++;
      if(uv.getY(i)>1)free++;
    }
    assert.ok(fixed>100&&free>100);
    linen.dispose();timber.dispose();
  }
});
