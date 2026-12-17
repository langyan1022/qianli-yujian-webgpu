import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {palaceService} from '../src/bianliang/palace-service.js';
import {mealAt,mealRoute} from '../src/bianliang/meal-route.js';
import {brushLength} from '../src/bianliang/palace-props.js';
import {deskOffset,paperTop} from '../src/bianliang/manuscript.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';
import {courtyardActors} from './helpers/courtyard-actors.js';

test('传膳在两处交接点停步、转身，步幅随服装骨架，交错不相撞',()=>{
  const {period,pace,poly}=mealRoute();
  const steps=10000,dt=period/steps,samples=Array.from({length:12},()=>({}));
  let prev=mealAt(0,0),stops=0;
  for(let i=1;i<=steps;i++){
    const p=mealAt(dt*i,0,{},1.217);
    const delta=(p.distance-prev.distance+poly.totalLen)%poly.totalLen;
    const yaw=p.yaw-prev.yaw;
    assert.ok(Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))/dt<2.54);
    assert.ok(Math.abs(delta/dt-pace*p.walk)<.04);
    if(p.walk===0&&prev.walk>0)stops++;
    if(i%10===0){
      for(let a=0;a<samples.length;a++){
        const q=mealAt(dt*i,a,samples[a]);
        for(let b=0;b<a;b++)assert.ok(Math.hypot(q.x-samples[b].x,q.z-samples[b].z)>1.81);
      }
      const stride=Math.round(poly.totalLen/1.217)*p.distance/poly.totalLen;
      assert.ok(Math.abs(Math.sin(Math.PI*(stride-p.stride)))<1e-6);
    }
    prev=p;
  }
  assert.equal(stops,2);
});

// Checking the IK target alone missed a pair of old costumes whose hand
// bones moved without their fingers. Measure the skinned vertices as well.
function checkGrip(p,k,brush,checkSkin){
  const wrist=p.rig.arms[k].wrist;
  const goal=p.prop.position.clone();
  const axis=new T.Vector3();
  if(brush)axis.set(0,0,1).applyQuaternion(p.prop.quaternion);
  else{
    axis.x=k?-1:1;
    goal.x+=axis.x*.297;
    goal.y+=.033;
  }
  const palm=new T.Vector3(0,PALM_FORWARD,-PALM_DEPTH);
  p.actor.worldToLocal(wrist.localToWorld(palm));
  assert.ok(palm.distanceTo(goal)<.001,p.key+' 脱手');
  if(!checkSkin)return;
  const m=p.skin,{skinIndex,skinWeight,position}=m.geometry.attributes;
  const local=p.actor.matrixWorld.clone().invert().multiply(m.matrixWorld);
  const idx=m.skeleton.bones.indexOf(wrist);
  let nearby=0,count=0;
  for(let i=0;i<position.count;i++){
    let weight=0;
    for(let j=0;j<4;j++){
      if(skinIndex.getComponent(i,j)===idx)weight+=skinWeight.getComponent(i,j);
    }
    if(weight<.44)continue;
    count++;
    m.applyBoneTransform(i,palm.fromBufferAttribute(position,i)).applyMatrix4(local).sub(goal);
    const offset=palm.dot(axis);
    if(Math.abs(offset)<.058&&palm.addScaledVector(axis,-offset).length()<(brush?.014:.024))nearby++;
  }
  assert.ok(count>85&&nearby>4,p.key+' 手部网格未握住道具');
}

test('宫中三套文吏与十二位传膳人握住笔和托柄，落笔在纸内，夜间散值',async()=>{
  const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'));
  const inside=new T.Group(),desks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),6);
  desks.name='palace-furniture-writing';
  inside.add(desks);
  for(let i=0;i<6;i++)desks.setMatrixAt(i,new T.Matrix4().makeRotationY(i*.97).setPosition(126+i*4,4,-146));
  const halls=[{plan:{room:'office',label:'公廨'},inside}];
  const duty=palaceService(new T.Group(),{halls},()=>4,pack);
  const camera=new T.Vector3(136,6,-142);
  const {period}=mealRoute();
  const actors=new Set(),tip=new T.Vector3();
  let touch=0,lift=0;
  for(let j=0;j<192;j++){
    duty.update(period*j/192,12,camera);
    assert.deepEqual(duty.stats,{writers:6,bearers:12});
    for(const p of duty.cast){
      p.actor.updateMatrixWorld(true);
      if(p.i<12){
        for(const k of [0,1])checkGrip(p,k,false,j%24===0);
        continue;
      }
      actors.add(p.key);
      checkGrip(p,1,true,j%24===0);
      p.actor.worldToLocal(p.prop.localToWorld(tip.set(0,0,brushLength)));
      assert.ok(tip.y>=paperTop-.0001);
      assert.ok(Math.abs(tip.x)<.475&&Math.abs(tip.z-deskOffset)<.302);
      if(tip.y<paperTop+.002)touch++;
      if(tip.y>paperTop+.09)lift++;
    }
  }
  assert.deepEqual([...actors].sort(),['song-copyist','song-reader','song-registrar']);
  assert.ok(touch>330&&lift>51);
  duty.update(291,23,new T.Vector3(164,11,-68));
  duty.update(292,23,camera);
  assert.equal(duty.actors.length,0);
});
