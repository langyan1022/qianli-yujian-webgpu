import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';
import {loadRig} from '../tools/measure-rig.mjs';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {dyeCourt as g,hangingSilk,railRadius} from '../src/bianliang/dye-plan.js';
import {silkGeometry} from '../src/bianliang/drying-silk.js';
import {liquor} from '../src/bianliang/dye-tools.js';
import {bambooGrips} from '../src/bianliang/dip-silk.js';
import {dyeworks} from '../src/bianliang/dyeworks.js';
import {palaceHalls} from '../src/bianliang/palace-halls.js';
import {palaceService} from '../src/bianliang/palace-service.js';
import {dyerVisitors} from '../src/bianliang/dyer-visitors.js';
import {walkVisit} from '../src/bianliang/academy-visitors.js';
import {clothDeliveries} from '../src/bianliang/dye-delivery.js';
import {warp,breast,harness,seatAdvance} from '../src/bianliang/loom-frame.js';
import {loomCycle} from '../src/bianliang/loom-motion.js';

const pack=await courtyardActors();
for(const role of ['laborer','peasant-woman','woman','woman-tan']){
  const key='song-'+role;
  const full=await loadRig(new URL('../public/assets/humans/courtyard/'+key+'.glb',import.meta.url));
  pack[key]={...full,distantGeometry:pack[key].distantGeometry};
}

const group=new T.Group(),colliders=[],palaces=palaceHalls(group,null,colliders);
dyeworks({palaces,groundAt:{},staticGroup:group},()=>{});
palaces.finish();
const camera=new T.Vector3(g.x,4,g.z);
const person=new T.Vector3();
const staff=()=>palaceService(new T.Group(),palaces,()=>g.y,pack);

test('瑞锦染坊 · 连续绕杆的三十匹绸，两档都压住折顶，风只动自由端',()=>{
  assert.equal(hangingSilk.length,30);
  for(const fine of [true,false]){
    const geo=silkGeometry(fine),a=geo.attributes.position;
    const stride=a.count/hangingSilk.length;
    assert.ok(Number.isInteger(stride));
    const waves=geo.morphAttributes.position??[];
    let moving=0;
    for(const [j,{h,v}] of hangingSilk.entries()){
      let front=0,back=0,crown=0;
      for(let k=0;k<stride;k++){
        const i=j*stride+k,y=a.getY(i),z=a.getZ(i)-v;
        if(y<h-.001){
          if(z>0)front++;else back++;
          if(waves.length&&Math.abs(waves[0].getZ(i))>.018)moving++;
        }else{
          crown++;
          const r=Math.hypot(y-h,z);
          assert.ok(r>=railRadius&&r<railRadius+.007);
          for(const w of waves)assert.ok(person.fromBufferAttribute(w,i).length()<1e-7);
        }
      }
      assert.ok(front&&back&&crown);
    }
    if(fine)assert.ok(moving>300);
  }
});

test('瑞锦染坊 · 双掌夹杆，布端在液面下，脚踩踏板，梭子不打筘',()=>{
  const service=staff();
  const grips=bambooGrips(true);
  const shoes=new Map(),v=new T.Vector3();
  for(let k=0;k<=88;k++){
    const t=k*5.782/88;
    service.update(t,11,camera);
    for(const p of service.dyer.cast.slice(0,4)){
      p.actor.updateMatrixWorld(true);
      const {rig,skin}=p;
      const local=(bone,point)=>p.actor.worldToLocal(bone.localToWorld(point));
      if(p.dipping){
        const {stick,silk,grips}=p.dipping;
        for(let i=0;i<2;i++){
          const palm=local(rig.arms[i].wrist,v.copy(grips[i].center));
          palm.sub(stick.position);
          assert.ok(Math.hypot(palm.y,palm.z)<.0004&&Math.abs(Math.abs(palm.x)-.305)<.0004);
        }
        const edge=silk.geometry.attributes.position;
        assert.ok(edge.getY(0)<liquor&&edge.getY(edge.count-1)<liquor);
        continue;
      }
      const q=p.footrests;
      const a=skin.geometry.attributes;
      skin.skeleton.update();
      for(let i=0;i<2;i++){
        const s=i?-1:1;
        const foot=i?rig.nodes.footR:rig.nodes.footL;
        if(!shoes.has(foot)){
          const index=skin.skeleton.bones.indexOf(foot),ids=[];
          for(let j=0;j<a.position.count;j++)if(a.skinIndex.getX(j)===index)ids.push(j);
          shoes.set(foot,ids);
        }
        let bottom=Infinity;
        for(const j of shoes.get(foot)){
          skin.applyBoneTransform(j,v.fromBufferAttribute(a.position,j)).applyMatrix4(skin.matrixWorld);
          bottom=Math.min(bottom,v.y);
        }
        assert.ok(Math.abs(bottom-g.y-(i?q.right:q.left))<.003);
        const palm=local(rig.arms[i].wrist,v.copy(grips[i].center));
        if(q.f>.58&&q.f<.865){
          assert.ok(palm.distanceTo(person.set(s*.396,warp+.143,q.reed-seatAdvance))<.001);
        }else if(q.f<.148&&q.side===s){
          assert.ok(palm.distanceTo(person.set(q.x+s*.027,warp,.599-seatAdvance))<.001);
        }
      }
    }
  }
  for(let i=0;i<=480;i++){
    const {shed,reed,x}=loomCycle(i/120);
    if(Math.abs(x)>.404)continue;
    const space=Math.abs(shed)*.164*(.599-.016-breast)/(harness[1]-breast);
    assert.ok(space>.016+.00436&&reed-.599>.016+.021);
  }
});

test('瑞锦染坊 · 三案各有六色，歇业清除动态碰撞，隔日可以再进',()=>{
  const service=staff();
  service.update(1,11,camera);
  assert.equal(service.actors.length,13);
  for(const [i,mark] of service.dyer.jobs.entries()){
    if(mark.job!=='silk')continue;
    const player={position:[mark.x-2.366,mark.y,mark.z],yaw:Math.PI/2};
    const lines=new Set(),samples=new Set();
    for(let j=0;j<6;j++){
      const t=i*28+j*3.342;
      service.update(t,11,camera,player);
      const offer=service.nearby(player);
      assert.equal(offer.kind,'palace-silk');
      assert.equal(offer.respond(msg=>lines.add(msg)),true);
      assert.equal(offer.respond(()=>{}),false);
      service.update(t+1.271,11,camera,player);
      const {sample,dye}=service.dyer.cast[i].selling;
      assert.ok(sample.geometry.attributes.position.getY(0)>1.37);
      samples.add(dye);
    }
    assert.equal(samples.size,6);
    assert.equal(lines.size,6);
  }
  service.update(220,23,new T.Vector3(0,5,0));
  assert.equal(service.dyer.root.visible,false);
  service.update(223,23,camera);
  assert.equal(service.actors.length,0);
  service.update(225,11,camera);
  assert.equal(service.actors.length,13);
});

test('瑞锦染坊 · 两辆独轮车会在玩家面前刹停，清路后再起步',()=>{
  const line=clothDeliveries(new T.Group());
  for(const [i,p] of line.merchants.entries()){
    const cam={x:g.x+(i?16.128:-16.45),y:g.y,z:g.z+18.647};
    let stopped=0,passed=false;
    for(let j=0;j<576;j++){
      const t=j/30-p.route.offset+2*p.route.half;
      const actors=[];
      const blocking=j<402;
      line.update(t,11,cam,blocking?cam:null,pack,actors);
      const d=Math.hypot(cam.x-p.at.x,cam.z-p.at.z);
      if(blocking){
        assert.ok(d>1.07);
        if(p.speed<.03)stopped++;
      }else if(p.speed>.8&&d<.2)passed=true;
    }
    assert.ok(stopped>79&&passed);
    assert.equal(p.actor.userData.clearance.length,2);
  }
});

test('瑞锦染坊 · 巷道、廊柱和看样位置都留出回程空间',()=>{
  const guests=dyerVisitors();
  assert.equal(guests.length,26);
  const seen=new Set(),sample={};
  for(let t=0;t<1800;t++){
    for(const [i,p] of guests.entries()){
      if(walkVisit(p,.126,1,sample)===0)seen.add(p.court.id);
      for(let j=0;j<i;j++){
        const a=guests[j];
        const d=(p.curX-a.curX)**2+(p.curZ-a.curZ)**2;
        assert.ok(d>.91**2);
      }
      if(t%4!==0)continue;
      for(const b of colliders){
        if((b.min?.[1]??b.minY)>g.y+1.87)continue;
        const x=p.curX-b.cx,z=p.curZ-b.cz;
        const u=b.min?Math.max(b.min[0]-p.curX,p.curX-b.max[0]):Math.abs(x*b.cos-z*b.sin)-b.hx;
        const v=b.min?Math.max(b.min[2]-p.curZ,p.curZ-b.max[2]):Math.abs(z*b.cos+x*b.sin)-b.hz;
        assert.ok(Math.max(0,u)**2+Math.max(0,v)**2>.625**2);
      }
    }
  }
  assert.equal(seen.size,5);
});
