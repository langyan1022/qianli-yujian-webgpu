import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {harborLife,tallyTrip} from '../src/bianliang/harbor-life.js';
import {dock,landingSites,cargoRoute} from '../src/bianliang/harbor-plan.js';
import {createBianliangGroundAt} from '../src/bianliang-terrain-water.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';
async function crew(){
  const pack=await courtyardActors();
  const root=new T.Group();
  const sites=landingSites(createBianliangGroundAt());
  const origin=sites[0];
  for(const s of sites){
   s.stage=new T.Group();s.boat=new T.Group();root.add(s.stage);s.stage.add(s.boat);s.stage.position.set(s.ox,0,s.oz);s.stage.rotation.y=s.yaw;s.boat.position.set(0,dock.deck,dock.vesselZ);
  }
  const colliders=[];
  const life=harborLife(root,sites,new T.MeshBasicMaterial(),colliders,pack);
  const cam=new T.Vector3(origin.ox,3,origin.oz);
  for(let i=0;i<16;i++)life.update(-.01,11,cam,cam,0);
  return {life,colliders,origin,cam,sites};
}

test('双手在起箱、转身、搬运和落箱时握在木箱两侧，换班后船工留守',async()=>{
  const {life,colliders,origin,cam}=await crew();
  assert.equal(life.stats.staff,50);
  assert.ok(life.stats.serving>0&&life.stats.active<28);
  assert.equal(colliders.length,16);
  const porter=origin.crew.porter;
  const {chest}=origin.crew;
  const distant=new T.Vector3(origin.ox+31.5,1,origin.oz);
  const p=new T.Vector3(),q=new T.Vector3();
  let max=0,num=0;
  const before=new T.Vector3();
  for(let i=0;i<=464;i++){
   const t=i*.05;
   const far=i%22>=11;
   life.update(t,11,far?distant:cam,cam,0);
   const {mesh,near,far:low}=porter.costume;
   assert.equal(mesh.geometry,far?low:near);
   const trip=origin.crew.trip;
   if(i>0)assert.ok(before.distanceTo(chest.position)<.086,'转身或交接时货物跳变');
   before.copy(chest.position);
   if(trip.hold<1)continue;
   for(const [index,{wrist}] of porter.rig.arms.entries()){
     wrist.localToWorld(p.set(0,PALM_FORWARD,-PALM_DEPTH));
     chest.localToWorld(q.set((index?-1:1)*.301,.006,0));
     const d=p.distanceTo(q);
     max=Math.max(max,d);
     num++;
   }
  }
  assert.ok(num>700&&max<.002);
  life.update(23.25,2,cam,cam,1);
  assert.ok(life.actors.length>0);
  assert.ok(life.actors.every(a=>a.name==='wharf-boatman'));
  life.update(25,10,new T.Vector3(-136,27,-692),cam,0);
  assert.equal(life.actors.length,0);
});

test('木箱到达小桌，提起后转身，来回距离按步幅计相位',()=>{
  const {left,right,reach,shelf}=cargoRoute;
  const a=tallyTrip(0),b=tallyTrip(11.6),c=tallyTrip(23.2);
  assert.equal(a.x,left);
  assert.equal(b.x,right);
  assert.equal(a.carryZ,reach);
  assert.equal(a.y,shelf+.178);
  assert.equal(c.x,a.x);
  assert.equal(c.yaw,a.yaw);
  assert.ok(tallyTrip(2.5).hold===1&&tallyTrip(2.5).walk===0);
  assert.ok(tallyTrip(5).walk===1&&tallyTrip(5).y>shelf);
});

test('招手有距离、朝向和高度限制，岗位交接后不隔着船舱搭话',async()=>{
  const {life,origin,cam}=await crew();
  const [x,z]=origin.fromLocal(dock.gangX,7.51);
  const p={position:[x,dock.deck,z],yaw:1.621-origin.yaw};
  const heard=[];
  const say=msg=>heard.push(msg);
  life.update(12,10,cam,p.position,0);
  const boatman=life.nearby(p);
  assert.equal(boatman?.kind,'harbor-boatman');
  assert.ok(boatman.respond(say));
  assert.ok(!boatman.respond(say));
  assert.equal(heard.length,1);
  p.yaw+=Math.PI;
  assert.equal(life.nearby(p,true),undefined);
  p.yaw-=Math.PI;
  // Two distinct inputs in a single slow frame. Neither can repeat yet.
  assert.ok(life.answerWave(p,say));
  assert.equal(life.answerWave(p,say),false);
  assert.equal(boatman.respond(say),false);
  life.update(12.71,10,cam,p.position,0);
  assert.ok(boatman.staff.reply?.raise>.9);
  life.update(13,10,cam,p.position,0);
  assert.ok(life.answerWave(p,say));
  life.update(13.71,10,cam,p.position,0);
  assert.ok(boatman.staff.reply?.raise>.9);
  assert.equal(heard.length,3);
  assert.ok(heard.every(msg=>msg.startsWith('船家')));
  p.position[1]=dock.rim;
  assert.equal(life.nearby(p),undefined);
  p.position=[-45,dock.deck,399];
  life.update(14.1,10,cam,p.position,0);
  assert.equal(boatman.staff.reply,null);
  const [u,v]=origin.fromLocal(-2.954,3.227);
  p.position=[u,dock.deck,v];
  p.yaw=-origin.yaw;
  assert.equal(life.nearby(p)?.kind,'harbor-merchant');
  life.update(198,2,cam,p.position,1);
  assert.equal(life.nearby(p),undefined);
});
