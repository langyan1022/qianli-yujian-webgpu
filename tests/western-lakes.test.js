import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {goldIsland,raceBridge,raceDeck,raceBoat,dock,onWharf,wharfPiers} from '../src/bianliang/western-lakes.js';
import {lakeDuty,lakeVisitors,walkLake} from '../src/bianliang/lake-visitors.js';
import {riverWakes} from '../src/bianliang/river-wakes.js';

test('骆驼虹起于水心五殿，过三脊缓落东岸。奥屋六栈五泊不占水道',()=>{
  assert.ok(Math.abs(raceDeck(raceBridge.x0)-goldIsland.y)<1e-6);
  let peaks=0,ascent=true;
  for(let x=raceBridge.x0+.05;x<raceBridge.x1;x+=.05){
    const d=raceDeck(x)-raceDeck(x-.05);
    assert.ok(Math.abs(d)<.017,'桥面坡度不连续 '+x);
    if(d<-.00001&&ascent){ascent=false;peaks++;}
    if(d>.00001)ascent=true;
  }
  assert.equal(peaks,3);
  for(const p of wharfPiers){
    for(const f of [-.499,0,.499])assert.ok(onWharf(dock.x+p.x+p.width*f,dock.front-.11));
  }
  for(let i=-2;i<=2;i++){
    const x=dock.x+dock.pitch*i;
    assert.ok(onWharf(x,dock.back));
    assert.ok(!onWharf(x,dock.back+.1));
    assert.ok(onWharf(x,dock.back+.1,1.63));
    for(let z=dock.back+1.64;z<=dock.front;z+=.513)assert.ok(!onWharf(x,z,1.63));
  }
});

test('竞渡船错开航道和相位，水纹跟随航向与船速，靠岸船不产生行驶尾波',()=>{
  const boats=Array.from({length:12},(_,i)=>{
    const group=new T.Group();
    group.userData.speed=1.474;
    return {group,kind:'lakeOrbit',...raceBoat(i)};
  });
  const arrays=()=>Array.from({length:6},()=>new T.Vector4());
  const centres=arrays(),axes=arrays();
  const update=riverWakes({uBoatRipples:{value:centres},uBoatHeadings:{value:axes}});
  const idle={kind:'mooredCreek',group:new T.Group()};
  idle.group.position.set(-1710,0,385);
  idle.group.userData.speed=1;
  for(let t=0;t<660;t+=1.3){
    for(const [i,b] of boats.entries()){
      b.angle=raceBoat(i).angle+t*b.speed;
      b.group.position.set(b.cx+b.rx*Math.cos(b.angle),.16,b.cz+b.rz*Math.sin(b.angle));
      b.group.rotation.y=Math.atan2(b.speed*b.rx*Math.sin(b.angle),-b.speed*b.rz*Math.cos(b.angle));
      for(let j=0;j<i;j++)assert.ok(b.group.position.distanceTo(boats[j].group.position)>8.8);
    }
    update([idle,...boats],-1710,385);
    assert.ok(centres.every(p=>p.w>0));
    for(const [i,p] of centres.entries()){
      const b=boats.find(o=>o.group.position.x===p.x&&o.group.position.z===p.y);
      assert.ok(b);
      const h=axes[i];
      assert.ok(Math.abs(Math.hypot(h.x,h.y)-1)<1e-6);
      assert.equal(Math.sign(h.z),Math.sign(b.speed));
      assert.ok(h.x*(-b.rx*Math.sin(b.angle)*b.speed)+h.y*b.rz*Math.cos(b.angle)*b.speed>0);
    }
  }
  update([idle],-1710,385);
  assert.ok(centres.every(p=>p.w===0));
});

test('白天赴宴、入夜散场，行人的远近切换不打散同伴',()=>{
  const guests=lakeVisitors(),coarse=lakeVisitors();
  assert.ok(guests.length>=90);
  for(const p of guests){
    assert.equal(lakeDuty(p,13,false),true);
    assert.equal(lakeDuty(p,23,true),true);
    assert.equal(lakeDuty(p,23,false),false);
  }
  const sample={};
  for(let i=0;i<=600;i++){
    const t=i*.68;
    const cells=new Map();
    for(const [n,p] of guests.entries()){
      walkLake(p,t,sample);
      const x=p.curX,z=p.curZ;
      const key=(u,v)=>Math.floor(u)*4000+Math.floor(v);
      for(const dx of [-1,0,1])for(const dz of [-1,0,1]){
        const q=cells.get(key(x+dx,z+dz));
        if(q)assert.ok(Math.hypot(q.curX-x,q.curZ-z)>.9,[t,x,z,n]);
      }
      cells.set(key(x,z),p);
      if(i%15===0){
        const q=coarse[n];
        walkLake(q,t,sample);
        assert.ok(Math.hypot(q.curX-x,q.curZ-z)<.0001);
      }
    }
  }
});
