import test from 'node:test';
import assert from 'node:assert/strict';
import { createWardLife, wardLanes, walkableStretch } from '../src/bianliang/ward-life.js';

const wards = [];
for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) {
  wards.push({ gx:i*42, gz:j*38, x:i*42+.6*Math.sin(j), z:j*38+.4*Math.cos(i), isPoor: i<1 });
}
const heightAt = (x,z) => 2.6 + Math.sin(x*.2 + z*.12) * .09;

test('Alley discovery follows staggered blocks, deduplicates shared edges and splits on walls', () => {
  const lanes = wardLanes(wards);
  assert.equal(lanes.length, 9 * 10 * 2);
  const middle = lanes.find(p=>p.key===21*65536);
  assert.ok(middle.shared && middle.x===21);
  assert.notEqual(middle.z,0);
  const leg = walkableStretch(middle, 0, (_x,_y,z)=>z<3||z>5, heightAt);
  assert.ok(leg.z + leg.length < 3 && leg.length>15);
  assert.equal(walkableStretch(middle,0,()=>false,heightAt), null);
});

test('Residents and pets stay grounded, turn at obstructions, and give back their slots at night and in flight', () => {
  const level = createWardLife(wards,{heightAt,clear:(x,y,z)=>Math.abs(z-22)>2.7,palette:[0xaa7733]});
  const actors = Object.values(level.pools).flat();
  const camera = {x:21,y:5,z:0};
  const points = new Map();
  let moved = 0;
  for(let i=0;i<=180;i++) {
    level.update(camera,i/15,false);
    for (const p of actors) {
      if(p.offStreet)continue;
      assert.ok(Math.abs(p.curZ-22)>2.69);
      assert.equal(p.curY,heightAt(p.curX,p.curZ));
      assert.ok(Number.isFinite(p.curYaw));
      const prev = points.get(p);
      if (prev) {
        const d = Math.hypot(prev.x-p.curX,prev.z-p.curZ);
        assert.ok(d<.1);
        if(d>.035)moved++;
      }
      points.set(p,{x:p.curX,z:p.curZ});
    }
  }
  assert.ok(moved>200 && level.stats.activePeople>16 && level.stats.activeAnimals>4);
  const day = level.stats.activePeople;
  assert.ok(level.pools.chicken.some(p=>!p.offStreet));
  level.update(camera,12,true);
  assert.ok(level.stats.activePeople<day && level.stats.activePeople>0);
  assert.ok(level.pools.child.concat(level.pools.chicken).every(p=>p.offStreet));
  level.update({x:2000,y:5,z:3000},13,false);
  assert.equal(level.stats.activePeople+level.stats.activeAnimals,0);
  level.update(camera,20,false);
  assert.equal(level.stats.activePeople,day);
  level.update({...camera,y:195},21,false);
  assert.ok(actors.every(p=>p.offStreet));
});
