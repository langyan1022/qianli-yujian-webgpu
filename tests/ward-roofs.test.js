import test from 'node:test';
import assert from 'node:assert/strict';
import { wardRoofs, wardRoofPlan } from '../src/bianliang/ward-roofs.js';
import { wardJoinery } from '../src/bianliang/ward-joinery.js';
import { wardTrimGeometry } from '../src/bianliang/ward-trim.js';
import { gateCanopy, wallCopings } from '../src/bianliang/ward-gates.js';

const house={x:-4.2,z:-4.2,w:7.6,d:6.2,stories:2,eave:6.5,rise:2.18,gable:true,rotY:0,withLantern:true};
const neighbours=[house,{...house,x:4.5,z:-4,w:6.6,d:6,stories:1,eave:2.87,rise:1.85,thatch:true},
  {...house,x:3.6,z:4.4,w:8.4,d:6,gable:false,withAwning:true}];

function finite(geo){
  assert.ok(geo.index.count>0);
  const n=geo.getAttribute('position').count;
  for(const v of Object.values(geo.attributes)){
    assert.equal(v.count,n);
    assert.ok(v.array.every(Number.isFinite));
  }
  assert.ok(geo.index.array.every(i=>i<n));
}

test('Corner court roofs leave an alley clear in both orientations',()=>{
  for(const q of [0,1]){
    const houses=q?neighbours.map(h=>({...h,rotY:Math.PI/2,x:h.z,z:-h.x})):neighbours;
    const plans=houses.map(h=>wardRoofPlan(h,houses));
    const gap=plans[0].px+plans[1].px;
    assert.ok(gap<1.42&&gap>1.39);
    const a=wardRoofs(houses,true),b=wardRoofs(houses,false);
    for(const g of [a.roof,b.roof,a.eaves])finite(g);
    assert.ok(!b.eaves&&b.roof.index.count<a.roof.index.count*.5);
    const {frame,fittings}=wardJoinery(houses);
    for(const g of [frame,fittings])finite(g);
    assert.ok(frame.index.count/3<5400);
    assert.ok(fittings.index.count/3<11500);
    assert.ok(frame.attributes.uv.array.some(t=>t>4));
    for(const s of ['x','z']){
      const d=frame.boundingBox.max[s]-frame.boundingBox.min[s];
      assert.ok(d>14&&d<18);
    }
  }
});

test('Both corners of a small gate roof meet their tile ends and underside',()=>{
  for(const rise of [.35,.49]){
    const c=gateCanopy(rise);
    finite(c.roof);finite(c.fascia);
    const p=c.roof.attributes.position,f=c.fascia.attributes.position;
    for(let i=0;i<p.count;i++){
      assert.equal(p.getX(i),f.getX(i));
      assert.equal(p.getZ(i),f.getZ(i));
      assert.ok(Math.abs(p.getY(i)-f.getY(i)-.104)<.0001);
    }
    for(const a of c.tiles){
      const y=a.y+Math.cos(a.angle)*a.length*.5;
      const z=a.z+Math.sin(a.angle)*a.length*.5;
      assert.ok(Math.hypot(a.tipZ-z,a.tipY-y)<.03);
    }
    assert.ok(c.tiles[0].tipY-c.tiles[10].tipY>.09);
  }
  finite(wallCopings(34.7));
  for(const style of ['courtyards','richEstate','officialMansion','pocket']){
    const lamps=[];
    finite(wardTrimGeometry(style,neighbours,lamps));
    assert.ok(lamps.some(l=>l.channel===1&&l.r>4));
  }
});
