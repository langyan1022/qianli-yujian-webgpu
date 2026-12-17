import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {waysideInns,innPoint,inn,innFlight,innDeckAt,innCourtAt} from '../src/bianliang/wayside-plan.js';
import {porchRound} from '../src/bianliang/wayside-life.js';
import {palaceService} from '../src/bianliang/palace-service.js';
import {courtyardActors} from './helpers/courtyard-actors.js';

const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'));
const level=inn.base+inn.high;
const floor=inn.base+inn.low;

test('虹桥脚店楼面只在上层接脚，东西两侧只有梯口可出挑',()=>{
  assert.equal(innFlight.cuts.length,28);
  assert.ok(innFlight.rise<.176);
  for(const p of waysideInns){
    const test=(u,v,y)=>{
      const {x,z}=innPoint(p,u,v);
      return innDeckAt(x,z,y);
    };
    assert.equal(test(0,0),null);
    assert.equal(test(0,0,floor),null);
    assert.equal(test(0,0,level-.12),level);
    assert.equal(test(p.stair*inn.flightX,0,level),level);
    assert.equal(test(-p.stair*inn.flightX,0,level),null);
    assert.equal(test(p.stair*inn.flightX,2,level),null);
    assert.equal(innCourtAt(p.x,p.z),p);
    assert.equal(innCourtAt(p.x+inn.flightX,p.z+p.sign*9),p);
  }
});

test('两店各有六桌食客、一名掌柜及一位能停步应答的堂倌，离店后归还碰撞和对话',()=>{
  const service=palaceService(new T.Group(),{halls:[],wayside:waysideInns},()=>2.2,pack);
  assert.ok(service.wayside);
  let t=0;
  for(const p of waysideInns){
    const cam=new T.Vector3(p.x,4,p.z);
    service.update(t+=18,12,cam);
    const {cast}=service.wayside.staff.find(q=>q.site===p);
    assert.equal(service.actors.length,14);
    assert.equal(service.actors.filter(a=>a.name==='wayside-guest').length,12);
    for(const person of cast){
      const a=person.actor;
      assert.ok(a.visible);
      const y=a.position.y;
      assert.ok(y===level||y===floor);
    }
    const {actor}=cast.at(-1),pos=actor.position.clone();
    const player={position:[pos.x+1.36*Math.sin(actor.rotation.y),floor,pos.z+1.36*Math.cos(actor.rotation.y)]};
    const [x,y,z]=player.position;
    player.yaw=Math.atan2(pos.x-x,z-pos.z);
    const r=service.nearby(player);
    assert.equal(r?.kind,'palace-hostel');
    let words;
    assert.ok(r.respond(s=>{words=s;}));
    assert.ok(words.includes(p.label));
    for(let i=0;i<25;i++){
      service.update(t+=.04,12,cam,{x,y,z});
      assert.ok(pos.distanceTo(actor.position)<.002);
    }
    service.update(t+=3,12,new T.Vector3(1122,5,332));
    assert.equal(service.actors.length,0);
    assert.equal(service.nearby(player),undefined);
    service.update(t+=1,2,cam);
    assert.equal(service.actors.length,0);
  }
});

test('回廊转身不滑步，托盘始终在两列廊柱之间',()=>{
  let prev;
  for(let i=0;i<2300;i++){
    const p=porchRound(i*.016,1.32);
    if(prev){
      assert.ok(Math.abs(p.x-prev.x)<.017&&Math.abs(p.yaw-prev.yaw)<.044);
      assert.ok(Math.abs(Math.abs(p.x-prev.x)-(p.stride-prev.stride)*1.32)<.0001);
    }
    assert.ok(p.x+.421*Math.sin(p.yaw)>-5.96+.692);
    const z=5.762+.423*Math.cos(p.yaw);
    assert.ok(z>4.612+.52&&z<6.728-.514);
    prev=p;
  }
});
