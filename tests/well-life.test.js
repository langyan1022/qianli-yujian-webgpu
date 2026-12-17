import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { courtyardActors } from './helpers/courtyard-actors.js';
import { cornerCourts, wellLaneVisit } from '../src/bianliang/corner-courts.js';
import { wellLife, drawWater } from '../src/bianliang/well-life.js';
import { GRIP, TURN, BAIL, SHAFT, WRAP } from '../src/bianliang/windlass.js';
import { PALM_FORWARD, PALM_DEPTH } from '../src/world/household-grip.js';

test('Bucket line is tangent to the axle, taut, and shortens exactly as the crank turns',()=>{
  const initial=drawWater(0,0);
  let high=0,low=Infinity;
  for(let i=1;i<=624;i++){
    const {lift,angle}=drawWater(i*.031,0);
    low=Math.min(low,lift);
    high=Math.max(high,lift);
    assert.ok(Math.abs(lift-initial.lift+(angle-initial.angle)*WRAP)<1e-6);
    assert.ok(lift+BAIL<SHAFT-WRAP-.03);
  }
  assert.ok(low>0&&low<.09&&high>.71);
});

test('井巷导览跟随实际院落及其朝向，从巷口向前走就能和汲水人搭话',async()=>{
  const pack=await courtyardActors();
  assert.equal(wellLaneVisit([]),null);
  for(let i=0;i<4;i++){
    const c=cornerCourts([],[]);
    c.add(0,2.65,0,0,1,10);
    const target=c.add(-181+i*11,2.6,305,i*Math.PI/2,.94,600+i);
    const life=wellLife(new T.Group(),new T.Group(),c,new T.MeshBasicMaterial(),pack);
    const {x,z,yaw,site}=wellLaneVisit(c.sites);
    assert.equal(site,target);
    assert.equal(c.at(x,z),target);
    const hero=new T.Vector3(x+5.19*Math.sin(yaw),site.y,z-5.19*Math.cos(yaw));
    const cam=new T.Vector3(x,site.y+2,z);
    life.update(0,10.23,cam,hero);
    const {position:q}=life.active.get(target).actor;
    const player={position:hero.toArray(),yaw:Math.atan2(q.x-hero.x,hero.z-q.z)};
    assert.ok(life.nearby(player));
    assert.ok(life.nearby(player,true));
    assert.ok((q.x-hero.x)*Math.cos(yaw)+(q.z-hero.z)*Math.sin(yaw)>0);
    life.update(1,23,cam,hero);
    assert.equal(life.nearby(player),undefined);
  }
});

test('All four well keepers retain their grip through rotation, a wave, a night and a camera jump',async()=>{
  const pack=await courtyardActors();
  const root=new T.Group(),group=new T.Group(),c=cornerCourts([],[]);
  for(let i=0;i<4;i++)c.add(-64+i*22,2.6,410,i*Math.PI*.5,.941+.042*i,5908+i);
  const life=wellLife(root,group,c,new T.MeshBasicMaterial(),pack);
  const cam=new T.Vector3(-31,4,410);
  const reel=root.getObjectByName('well-reel'),line=root.getObjectByName('well-line');
  for(let i=0;i<4;i++)life.update(0,11,cam,cam);
  assert.equal(life.stats.tending,4);
  const person=life.active.get(c.sites[1]);
  const hero=person.actor.position.clone();
  hero.x-=1.752;
  const p={position:hero.toArray(),yaw:Math.PI/2};
  const talk=life.nearby(p);
  assert.ok(talk.label.includes('柳嫂'));
  assert.equal(life.answerWave(p,()=>{}),true);
  const palm=new T.Vector3(),handle=palm.clone(),m=new T.Matrix4();
  const joint=palm.clone(),fore=palm.clone(),hand=palm.clone();
  for(let i=0;i<=400;i++){
    const t=i*.04671;
    life.update(t,11,cam,hero);
    if(i===33)assert.equal(talk.respond(()=>{}),true);
    let j=0;
    for(const actor of life.active.values()){
      const {wrist,elbow}=actor.rig.arms[actor.side===1?0:1];
      wrist.localToWorld(palm.set(0,PALM_FORWARD,-PALM_DEPTH));
      wrist.getWorldPosition(fore);
      elbow.getWorldPosition(joint);
      hand.set(0,1,0).transformDirection(wrist.matrixWorld);
      assert.ok(fore.sub(joint).angleTo(hand)<.75,actor.key+' wrist at '+t);
      reel.getMatrixAt(j,m);
      handle.set(GRIP,TURN,0).applyMatrix4(m);
      assert.ok(palm.distanceTo(handle)<.0001,actor.key+' at '+t);
      line.getMatrixAt(j++,m);
      assert.ok(Math.abs(m.elements[5]+m.elements[13]-actor.site.y-SHAFT)<1e-5);
    }
  }
  assert.equal(life.stats.replies,1);
  assert.equal(life.stats.visits,1);
  assert.equal(life.nearby({...p,yaw:-p.yaw},true),undefined);
  life.update(21,23,cam,hero);
  assert.equal(life.stats.tending,0);
  assert.equal(reel.count,4);
  assert.equal(talk.respond(()=>{}),false);
  const size=root.getObjectByName('capital-common-wells').children.length;
  life.update(22,8,cam,hero);
  assert.equal(life.stats.tending,4);
  assert.equal(root.getObjectByName('capital-common-wells').children.length,size);
  life.update(23,9,new T.Vector3(15,206,318),hero);
  assert.equal(reel.count,0);
  assert.equal(life.active.size,0);
});
