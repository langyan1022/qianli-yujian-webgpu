import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {palaceService} from '../src/bianliang/palace-service.js';
import {estates,atEstate,groundY,homeFrame,residence,estateDeckAt,estateSpanAt}
  from '../src/bianliang/estate-plan.js';
import {estateVisitors} from '../src/bianliang/estate-visitors.js';
import {walkVisit} from '../src/bianliang/academy-visitors.js';
import {courtPoolAt,poolCarp,householdPools} from '../src/bianliang/court-pool-plan.js';
import {computePedestrianYieldTarget} from '../src/world-solid-grounding.js';

const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'));
const camera=p=>new T.Vector3(p.x,5,p.z);
const staff=()=>palaceService(new T.Group(),{halls:[],estates},()=>2.6,pack);

test('宅院 · 庭院水位、鱼群和桥面使用同一份边界',()=>{
  assert.equal(estates.length,12);
  assert.equal(householdPools.length,12);
  const fish=poolCarp();
  for(const p of estates){
    const {x,z,water,bed,lip,w,d}=p.pond;
    assert.ok(groundY<bed&&bed<water&&water<lip);
    assert.equal(courtPoolAt(x,z),p.pond);
    assert.equal(courtPoolAt(x+w*.446,z+d*.46),null);
    assert.equal(estateSpanAt(x,z+2),null);
    const group=fish.filter(f=>f.cx===x&&f.cz===z);
    assert.equal(group.length,7);
    for(const f of group)assert.ok(f.y>bed&&f.y<water);
    for(const s of [-1,1]){
      let last=groundY;
      for(let i=0;i<=128;i++){
        const t=i/128,y=estateSpanAt(x+s*p.span*(1-t),z);
        assert.ok(y>=last-1e-9&&y-last<.039);
        last=y;
      }
      assert.ok(Math.abs(last-groundY-p.arch)<.001);
    }
  }
});

test('后楼 · 行人侧让时保持二层高度，楼下仍能独立通行',()=>{
  const {axis,rear,high,base}=residence;
  const top=base+high;
  for(const p of estates){
    const {x,z}=atEstate(p,axis,rear+4.165);
    const guest={court:{floor:(a,b)=>estateDeckAt(a,b,top)}};
    assert.equal(estateDeckAt(x,z,groundY),null);
    const result=computePedestrianYieldTarget({p:guest,x,y:top,z,yaw:Math.PI/2,
      heroPos:{active:true,x:x+.987,y:top,z:z-.523},grpDt:.08,surfaceYAt:()=>groundY});
    assert.ok(result&&result.y===top&&result.z>z);
  }
});

test('访客 · 两股人流交叉时先等后走，离场后不会一直堵门',()=>{
  for(const small of [true,false]){
    const people=estateVisitors(small),sample={};
    let yieldCount=0;
    for(const site of estates){
      const group=people.filter(p=>p.court.site===site&&['call','arrival'].includes(p.court.id));
      const run=group.filter(p=>p.court.id==='arrival');
      for(let j=0;j<1800;j++){
        for(const p of group){
          const speed=walkVisit(p,.114,1,sample);
          if(p.court.id==='arrival'){
            p.advanced=(p.advanced??0)+speed*.114;
            if(!speed&&Math.abs(p.curX-site.x-site.sign*residence.axis)<2.7)yieldCount++;
          }
        }
        for(const a of run)for(const b of group){
          if(a===b)continue;
          assert.ok((a.curX-b.curX)**2+(a.curZ-b.curZ)**2>.735**2);
        }
      }
      assert.ok(run.every(p=>p.advanced>147));
    }
    assert.ok(yieldCount>0);
  }
});

test('住户 · 接待、品茶、写字、刺绣各有座位，出城入夜后不留下白天的碰撞',()=>{
  const service=staff(),{homes}=service;
  for(const {site,jobs,cast} of homes.homes){
    service.update(2.534,11,camera(site));
    assert.equal(service.actors.length,jobs.length);
    assert.equal(homes.stats.letters,2);
    assert.equal(homes.stats.needle,1);
    assert.ok(homes.stats.tea>=4);
    for(const [i,{x,y,z}] of jobs.entries()){
      const p=cast[i];
      assert.ok(p.actor.visible);
      assert.deepEqual(p.actor.position.toArray(),[x,y,z]);
      const facing=new T.Vector3(Math.sin(p.actor.rotation.y),0,Math.cos(p.actor.rotation.y));
      const at=p.actor.position.clone().addScaledVector(facing,1.606);
      const option=service.nearby({position:at.toArray(),yaw:-p.actor.rotation.y});
      assert.ok(option?.p===p,[site.label,i,jobs[i].job,option?.kind]);
    }
    service.update(4,13,{x:-1650,y:6,z:1520});
    assert.equal(service.actors.length,0);
    assert.ok(!homes.root.visible);
    assert.ok(cast.every(p=>!p.actor.visible));
    service.update(8,2,cast.at(-1).actor.position);
    assert.equal(service.actors.length,0);
  }
});

test('绣架 · 针不脱手，丝线从绣面拉到针眼，近处举针后会再次落针',()=>{
  const service=staff(),{homes}=service;
  const hand=new T.Vector3(),tip=new T.Vector3(),eye=new T.Vector3(),end=new T.Vector3();
  const piece=new T.Matrix4();
  for(const home of homes.homes.slice(0,2)){
    const job=home.jobs.at(-1),cam=camera(job);
    let low=10,high=-1;
    for(let i=0;i<118;i++){
      service.update(i*.014,11.73,cam);
      const {actor,pin,floss,rig}=home.cast.at(-1);
      assert.ok(floss.visible&&pin.visible);
      actor.updateMatrixWorld(true);
      actor.worldToLocal(rig.arms[1].wrist.localToWorld(hand.set(-.019,.1075,-.0473)));
      assert.ok(hand.distanceTo(pin.position)<.001);
      actor.worldToLocal(pin.localToWorld(tip.set(0,0,.049)));
      actor.worldToLocal(pin.localToWorld(eye.set(0,0,-.007)));
      low=Math.min(low,tip.y);high=Math.max(high,tip.y);
      floss.getMatrixAt(0,piece);
      end.set(0,-.5,0).applyMatrix4(piece);
      assert.ok(Math.abs(end.y-homeFrame.table)<.003);
      floss.getMatrixAt(floss.count-1,piece);
      end.set(0,.5,0).applyMatrix4(piece);
      assert.ok(end.distanceTo(eye)<.001);
    }
    assert.ok(low>=homeFrame.table&&low<homeFrame.table+.003&&high>homeFrame.table+.211);
  }
});
