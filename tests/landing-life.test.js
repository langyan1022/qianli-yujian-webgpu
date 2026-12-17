import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {buildQuays} from '../src/world/canal-quay.js';
import {qingxiCanal} from '../src/world/canal-runs.js';
import {landingLife} from '../src/world/landing-life.js';
import {PALM_DEPTH,PALM_FORWARD} from '../src/world/household-grip.js';

const root=new THREE.Group(),walls=new THREE.Group(),colliders=[];
const banks=buildQuays(walls,qingxiCanal(),x=>2.16+(x-130)*.0128,()=>-Infinity,[],colliders);
root.add(walls);
const ferry=new THREE.Group();
const life=landingLife(root,walls,banks,[{boat:ferry}]);

test('three wash platforms lie beside the central treads and have accessible floors',()=>{
  const seats=banks.steps.filter(s=>s.bench);
  assert.equal(seats.length,3);
  assert.equal(colliders.filter(c=>c.tag==='wash-tub').length,3);
  for(const site of seats){
    const [x,y,z,yaw]=site.bench;
    const [cx,,cz]=banks.banks[0].spot(site.i,3.28);
    assert.ok(y>.248&&y<.55);
    assert.ok(Math.abs(banks.sample(x,z)-y)<1e-5);
    assert.ok(Math.abs(banks.sample(x+.992*Math.sin(yaw),z+.992*Math.cos(yaw))-y)<1e-5);
    assert.ok(banks.sample(cx,cz)<y);
  }
});

test('seated workers hold both cloth corners, the reader holds both pages and foot height stays fixed',async()=>{
  life.dress(await courtyardActors());
  const {people}=life;
  const palm=new THREE.Vector3(),target=new THREE.Vector3(),foot=new THREE.Vector3();
  assert.equal(people.length,5);
  let checks=0;
  for(let k=0;k<516;k++){
    life.update(k/23,null,11);
    for(const {base,rig,linen,book} of people){
      assert.ok(base.visible&&rig);
      if(!linen&&!book)continue;
      for(const [i,arm] of rig.arms.entries()){
        arm.wrist.localToWorld(palm.set(0,PALM_FORWARD,-PALM_DEPTH));
        if(linen){
          const g=linen.geometry;
          linen.localToWorld(target.fromBufferAttribute(g.attributes.position,i===0?g.parameters.widthSegments:0));
        }else book.localToWorld(target.set(i?-.169:.169,-.082,0));
        assert.ok(palm.distanceTo(target)<.002);
        const shoe=rig.nodes[i?'footR':'footL'];
        shoe.getWorldPosition(foot);
        assert.ok(Math.abs(foot.y-base.position.y-.085)<.002);
        checks++;
      }
    }
  }
  assert.equal(checks,4128);
  life.update(56,null,20);
  assert.deepEqual(people.filter(p=>p.base.visible).map(p=>p.role),['scholar','traveler']);
  const guest=people.at(-1);
  ferry.position.copy(guest.base.position);
  life.update(57,null,12);
  assert.ok(guest.reply.raise>.7);
  life.update(60,{x:-560,z:30},12);
  assert.equal(life.root.visible,false);
});
