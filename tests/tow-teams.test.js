import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {createBianliangGroundAt} from '../src/bianliang-terrain-water.js';
import {cityFleet} from '../src/bianliang/city-boats.js';
import {dock} from '../src/bianliang/harbor-plan.js';
import {towTeams} from '../src/bianliang/tow-teams.js';
import {warp,warpAt} from '../src/bianliang/tow-plan.js';
import {courtyardActors} from './helpers/courtyard-actors.js';

const models=await courtyardActors();
function build(){
  const colliders=[],group=new T.Group();
  const make=cityFleet(new T.MeshBasicMaterial());
  return {...towTeams(group,createBianliangGroundAt(),make,colliders,null,models),colliders,group};
}
const close=(a,b,eps=.00002)=>assert.ok(Math.abs(a-b)<eps,`${a} / ${b}`);

test('十六名纤夫实握同一条绳，转向收放时线长随桅杆和水面联动',()=>{
  const haul=build(),eye=new T.Vector3(),hand=eye.clone();
  assert.equal(haul.teams.length,3);
  assert.equal(haul.people.length,16);
  assert.equal(haul.colliders.length,9);
  const travel=haul.teams.map(()=>0),directions=new Set();
  for(let i=0;i<=131;i++){
    haul.update(.15*i,10.5,null);
    for(const {hands,frame:f,lead,pin,boat,motion:m} of haul.teams){
      assert.ok(m.distance+1e-7>=travel[f.id]);
      travel[f.id]=m.distance;
      directions.add(Math.sign(m.speed)||0);
      const bob=boat.localToWorld(eye.set(...warp.eye));
      close(bob.distanceTo(f.eye),0);
      close(pin.distanceTo(f.eye),m.length);
      close(lead.localToWorld(eye.set(0,.5,0)).distanceTo(f.eye),0);
      close(lead.localToWorld(eye.set(0,-.5,0)).distanceTo(pin),0);
      close(m.advance+m.length,Math.hypot(13.662,f.channel-warp.line,1.526));
      let last=-Infinity;
      for(const p of hands){
        assert.ok(p.active);
        p.rig.rig.arms[p.side].wrist.localToWorld(hand.set(0,.085,-.032));
        close((hand.x-f.ox)*f.s+(hand.z-f.oz)*f.c,warp.line,.012);
        close(hand.y,dock.rim+warp.rise,.012);
        const u=f.axis*((p.x-f.ox)*f.c-(p.z-f.oz)*f.s);
        assert.ok(u>warp.fore+.69&&u<warp.roller-.69&&u>last+2);
        last=u;
      }
    }
  }
  assert.equal(directions.size,3);
});

test('主角拦路时整队减速，收工后船停靠岸边，绳眼仍随浪运动',()=>{
  const h=build(),q=h.teams[0],f=q.frame;
  const cam=new T.Vector3(f.ox,4.51,f.oz);
  h.update(1.05,11,cam);
  const p=q.hands[0],a=q.motion.advance;
  const hero={x:p.x-.94*f.c*f.axis,y:dock.rim,z:p.z+.94*f.s*f.axis};
  for(let i=1;i<=26;i++)h.update(1.05+i/30,11,cam,hero);
  close(q.motion.advance,a);
  h.update(1.95,11,cam);
  assert.ok(q.motion.advance>a);
  const far=cam.clone();far.x+=61;
  h.update(2,22,far);
  const before=q.motion.advance,y=q.boat.position.y;
  for(let i=1;i<=44;i++)h.update(2+i*.1,22,cam);
  close(q.motion.advance,before);
  assert.notEqual(q.boat.position.y,y);
  assert.equal(q.boat.userData.rig.root.visible,false);
  assert.ok(!h.people.some(p=>p.active||p.rig?.actor.visible));
  h.update(6.5,8,far);
  h.update(6.7,8,cam);
  assert.ok(q.hands.every(p=>p.active));
  assert.ok(q.boat.userData.rig.root.visible);
  const start=warpAt(0,0),end=warpAt(17.325,0);
  close(start.advance,end.advance);
  close(end.distance,2*warp.draw);
});
