import assert from 'node:assert/strict';
import {innStalls} from '../../src/world/inn-stalls.js';

export function checkInnHorses(world,list){
  const expected=innStalls(world.songBuildingInstancer.placements);
  assert.ok(expected.length>=8);
  assert.equal(expected.length,list.length);
  for(const e of expected){
    const {x,y,z,size,yaw}=e,c=Math.cos(yaw),s=Math.sin(yaw);
    const actual=list.find(p=>Math.abs(p.x-x)+Math.abs(p.z-z)<.01);
    assert.ok(actual&&Math.abs(actual.y-y)<.009);
    assert.ok(world.resolveHeroActorCollision(x,y,z).hit);
    // The four outer hoof corners and the middle of the barrel.
    for(const u of [-.23,.23])for(const v of [-.594,0,.591]){
      const a=x+size*(u*c+v*s),b=z+size*(v*c-u*s);
      assert.ok(Math.abs(world.songBuildingInstancer.floorAt(a,b)-y)<.01);
      assert.ok(Math.abs(world.surfaceYAt(a,b)-y)<.015);
      assert.ok(!world.solidGrounder?.hitsColliderAtChest(a,y,b,.071));
    }
  }
}
