import test from 'node:test';
import assert from 'node:assert/strict';
import { homeGate, homeErrands, walkVillagePath } from '../src/world/home-errands.js';
import { populateHomeAnimals, sampleAnimalPath } from '../src/world/home-animals.js';
import { clearPetRoutes, createAnimalEncounters } from '../src/world/doorstep-animals.js';
import { actorContact } from '../src/world/actor-contact.js';
import { startTownTraffic } from '../src/world/town-traffic.js';

const home = {
  group: { position:{x:0,z:0}, rotation:{y:0}, name:'' },
  footprint:[[-2,-1],[2,-1],[2,1],[-2,1]],
  courtyardFootprint:[[0,0],[-3,0],[-3,4],[-2,6],[-1,6],[1,6],[2,6],[3,4],[3,0],[0,0]],
};

test('有围墙的住户从院门出发，沿干地到巷口，水边和障碍物不生成路线',()=>{
  assert.deepEqual(homeGate(home),{x:0,z:6,fx:0,fz:1});
  assert.equal(homeGate({...home,courtyardFootprint:null}).z,1);
  const options = {
    occupied:[],groundAt:()=>2,clear:()=>true,
    nearbyRoads:()=>[{samples:[[-5,2,17],[5,2,17]],width:3}],
  };
  const paths=homeErrands([home,home], options);
  assert.equal(paths.length,1);
  assert.equal(paths[0].purpose,'market');
  assert.ok(paths[0].points[0][2]>6);
  assert.ok(paths[0].points.at(-1)[2]<17);
  assert.equal(homeErrands([home], {...options,groundAt:()=>.17}).length,0);
  assert.equal(homeErrands([home], {...options,clear:()=>false}).length,0);
  assert.equal(homeErrands([home], {...options,occupied:[{position:{x:1,z:6}}]}).length,0);
});

test('担夫往返时朝行进方向转身，路口停步不滑脚',()=>{
  const path={points:[[0,2,0],[0,2,10]],distances:[0,10],length:10,pause:4};
  const data={path,speed:1,heading:0,phase:0};
  const actor={userData:data,position:{set(x,y,z){Object.assign(this,{x,y,z});}}};
  const at=t=>walkVillagePath(actor,t,0,()=>2);
  assert.equal(at(1),1);
  assert.equal(actor.position.z,1);
  assert.equal(at(11),0);
  const stride=data.stride;
  assert.equal(at(13.5),0);
  assert.equal(data.stride,stride);
  assert.equal(actor.position.z,10);
  assert.equal(at(15),1);
  assert.equal(actor.position.z,9);
  assert.ok(Math.cos(data.heading)<-.99);
  assert.ok(data.stride>stride);
  data.restTime=3;
  at(18);
  assert.equal(actor.position.z,9);
});

test('城镇只为住宅补猫狗，完整圆弧需要可走，狭小位置保留原地休息',()=>{
  const records=[];
  const emit=(kind,a)=>records.push([kind,a]);
  assert.equal(populateHomeAnimals([home,home],{},()=>2,emit,true),1);
  assert.ok(['dog','cat'].includes(records[0][0]));
  assert.equal(records[0][1].mode,'orbit');
  assert.equal(populateHomeAnimals([home],{},()=>null,emit),0);
  let calls=0;
  assert.equal(populateHomeAnimals([home],{},()=>++calls===1?2:null,emit,true),1);
  assert.equal(records.at(-1)[1].mode,'static');
  assert.equal(populateHomeAnimals([home],{cat:[{x:0,z:6,mode:'static'}]},()=>2,emit),0);
});

test('走停时位置、速度和动作相位连续，野外动物保留原路线',()=>{
  const item={mode:'orbit',cx:3,cz:6,rx:1.91,rz:1.42,phase:2.93,speed:.83,forage:true};
  let prev=sampleAnimalPath(item,0),still=0,moving=0;
  for(let i=1;i<=3000;i++){
    const p=sampleAnimalPath(item,i*.01);
    const step=Math.hypot(p.x-prev.x,p.z-prev.z);
    assert.ok(p.motion>=0&&p.motion<=1 && step<=.011 && p.travel>=prev.travel);
    assert.ok(Math.abs(step/.01-p.speed)<.025);
    if(!p.motion&&!prev.motion){assert.ok(step<1e-8);still++;}
    if(p.motion>.98)moving++;
    prev=p;
  }
  assert.ok(still>700&&moving>750);
  const wild=sampleAnimalPath({...item,forage:false},4);
  assert.equal(wild.motion,1);
  assert.equal(wild.x,item.cx+item.rx*Math.cos(item.phase+4*item.speed/1.8));
});

test('猫狗避开车轮和车辕，近处还有可以走动的地方就不改成静态',()=>{
  const cat={mode:'orbit',cx:175.14,cz:814,rx:1.03,rz:.744,phase:.19,speed:.7,scale:1.05};
  const dog={mode:'static',x:177,z:764,phase:.52,y:2,yaw:1,scale:1.1};
  const road={pts:[[178,754],[178,1020]],cum:[0,266],totalLen:266,phase:1,speed:2.37,kind:'carriage'};
  const streets=startTownTraffic([road]);
  const stats=clearPetRoutes(streets,{cat:[cat],dog:[dog]},x=>x<171.5?null:2);
  assert.deepEqual(stats,{moved:2,unplaced:0,resting:0});
  for(let i=0;i<160;i++){
    const p=sampleAnimalPath(cat,i*.25);
    assert.ok(Math.abs(p.x-178)>3.44 && p.x>171.49);
  }
  assert.ok(Math.abs(dog.x-178)>5.4 || dog.z<755);
  assert.equal(dog.mode,'static');
});

test('宠物停下让人，走开后续走，主角跳过动物时不会被水平推开',()=>{
  const cat={mode:'orbit',cx:0,cz:0,rx:1.1,rz:.89,speed:.71,phase:0};
  const encounter=createAnimalEncounters({cat:[cat]},()=>2);
  const hero={x:1.1,y:2,z:.94};
  for(let i=0;i<50;i++)encounter.update(i*.04,.04,hero);
  const waiting=sampleAnimalPath(cat,2);
  assert.equal(waiting.motion,0);
  assert.ok(Math.hypot(waiting.x-hero.x,waiting.z-hero.z)>.6);
  function collide(y) {
    const q=actorContact(waiting.x,y,waiting.z);
    encounter.collect(q,2);
    return q.solve().hit;
  }
  assert.equal(collide(2),true);
  assert.equal(collide(2.73),false);
  encounter.update(2,.04,{x:1,y:2,z:-2.7});
  const active=sampleAnimalPath(cat,2.04);
  assert.equal(active.motion,1);
  assert.ok(Math.hypot(active.x-waiting.x,active.z-waiting.z)<.06);
});
