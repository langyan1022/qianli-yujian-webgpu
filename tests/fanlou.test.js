import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {palaceService} from '../src/bianliang/palace-service.js';
import {tableService,servicePeriod} from '../src/bianliang/wine-life.js';
import {wineDeckAt,wineCourt as f,skyways,skyLevel,lodges} from '../src/bianliang/fanlou-plan.js';
import {wineVisitors} from '../src/bianliang/wine-visitors.js';
import {courtDuty} from '../src/bianliang/court-procession.js';
import {sampleArcPolyline} from '../src/bianliang-traffic-graph.js';
import {dining,tables,lute} from '../src/bianliang/wine-tables.js';
import {qinPeriod,qinNotes} from '../src/bianliang/wine-qin.js';
import {courtyardActors} from './helpers/courtyard-actors.js';

test('白礬樓六道飞廊和四角外廊连成环，桥下行人不上楼',()=>{
  const deckY=f.base+f.second;
  for(const p of skyways){
    for(let i=-50;i<=50;i++){
      const z=p.length*i/100,x=p.x+p.s*z,y=p.z+p.c*z;
      const height=f.base+skyLevel(p,z);
      assert.ok(Math.abs(wineDeckAt(x,y,height)-height)<.0001);
      for(const foot of [undefined,Infinity,f.base+f.yard])assert.equal(wineDeckAt(x,y,foot),null);
    }
  }
  for(const {dx,dz,u,v} of lodges){
    assert.equal(wineDeckAt(f.x+dx,f.z+dz,deckY),null);
    for(const side of [-1,1]){
      assert.equal(wineDeckAt(f.x+dx+side*(u-.61),f.z+dz,deckY),deckY);
      assert.equal(wineDeckAt(f.x+dx,f.z+dz+side*(v-.61),deckY),deckY);
    }
  }
  const visitors=wineVisitors(false);
  const circuits=new Set(visitors.map(p=>p.court).filter(r=>r.floor));
  assert.equal(circuits.size,3);
  for(const {floor,poly} of circuits){
    let last=deckY;
    for(let d=0;d<poly.totalLen;d+=.032){
      const {x,z}=sampleArcPolyline(poly,d,{});
      const y=floor(x,z);
      assert.equal(wineDeckAt(x,z,last),y);
      assert.ok(y>=deckY&&Math.abs(y-last)<.01);
      last=y;
    }
  }
  const count=(hour,near=false)=>visitors.filter(p=>courtDuty(p,hour,near)).length;
  assert.equal(count(3),0);
  assert.ok(count(9)<count(19));
  assert.equal(count(19),visitors.length);
  assert.equal(count(0,true),visitors.length);
  assert.equal(count(0),0);
});

test('传菜两列各走三桌，桌前停稳，回到起点时位置和朝向连续',()=>{
  for(const side of [-1,1]){
    const served=new Set();
    let last=tableService(0,side);
    for(let j=1;j<=4096;j++){
      const p=tableService(j*servicePeriod/4096,side);
      assert.ok(Math.hypot(p.x-last.x,p.z-last.z)<.023);
      assert.ok(Math.abs(p.yaw-last.yaw)<.055);
      if(p.greet>.9){
        assert.equal(p.walk,0);
        const spot=tables.find(a=>Math.sign(a.x)===side&&Math.abs(a.z+f.z-p.z)<.003);
        assert.ok(spot);
        assert.ok(Math.abs(spot.x+f.x-p.x)>1.39);
        served.add(spot);
      }
      last=p;
    }
    assert.equal(served.size,3);
  }
});

test('樊楼满座时手指按弦、杯沿到口，一轮琴曲每拍只响一次，远离后清场',async()=>{
  const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'));
  const hall={halls:[],pavilions:[],wine:{position:{y:f.base+f.plinth+.056}}};
  const duty=palaceService(new T.Group(),hall,()=>f.base,pack),{inn}=duty;
  const eye=new T.Vector3(f.x,5.33,f.z),frame=new T.Matrix4(),wrist=new T.Vector3(),target=new T.Vector3();
  const drink=new Set();
  let sounds=0;
  inn.setSound((x,y,z,hz)=>{
    assert.ok(hz>60&&hz<200);
    assert.ok(Math.abs(z-f.z-lute.z)<.09);
    sounds++;
  });
  for(let j=0;j<=576;j++){
    duty.update(qinPeriod*j/576,12,eye);
    assert.deepEqual(inn.stats,{guests:12,servers:2,playing:true});
    for(const p of inn.cast){
      if(!p.note&&!(p.sip>.999))continue;
      p.actor.updateMatrixWorld(true);
      frame.copy(p.actor.matrixWorld).invert();
      if(p.note){
        const s=p.note;
        for(const k of [0,1]){
          wrist.set(k?-.02915:.02915,.1072,-.06578).applyMatrix4(p.rig.arms[k].wrist.matrixWorld).applyMatrix4(frame);
          target.set(k?s.rx:s.lx,k?s.ry:s.ly,k?s.rz:s.lz);
          assert.ok(wrist.distanceTo(target)<.0005);
        }
        assert.ok(s.ly>=lute.high&&s.ry>=lute.high);
      }else{
        drink.add(p);
        wrist.set(0,.085,-.032).applyMatrix4(p.rig.arms[0].wrist.matrixWorld).applyMatrix4(frame);
        assert.ok(wrist.distanceTo(p.teaCup.position)<.0005);
        wrist.set(0,-.018,.14).applyMatrix4(p.bones.head.matrixWorld).applyMatrix4(frame);
        target.set(0,.036,-.042).applyMatrix4(p.teaCup.matrix);
        assert.ok(wrist.distanceTo(target)<.0015);
        assert.ok(p.teaCup.position.y>dining.table);
      }
    }
  }
  assert.equal(sounds,qinNotes);
  assert.equal(drink.size,12);
  duty.update(39,1,eye);
  assert.equal(inn.stats.guests,12);
  duty.update(40,1,new T.Vector3(f.x,4,f.z+70));
  duty.update(41,1,eye);
  assert.equal(duty.actors.length,0);
  assert.deepEqual(inn.stats,{guests:0,servers:0,playing:false});
  assert.equal(sounds,qinNotes);
});
