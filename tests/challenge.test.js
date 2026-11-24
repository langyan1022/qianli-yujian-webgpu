import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWorld} from '../src/world.js';
import {Simulation} from '../src/simulation.js';
import {FLIGHT} from '../src/config.js';
import {FlightChallenge,createFlightCourse,createFlightRoutes} from '../src/challenge.js';
import {createChallengePilot,runChallenge} from './challenge-pilot.js';

const world=createWorld(new THREE.Scene(),{textures:false});
const dt=1/60;

function startBridgeRoute(onStep=()=>{}){
  const sim=new Simulation(world.colliders),challenge=new FlightChallenge(createFlightCourse(world));
  const pilot=createChallengePilot(sim,challenge,onStep),departure=challenge.course[0];
  pilot.vertical(departure.position[1]);pilot.crossGate(departure);
  assert.equal(challenge.state.target.id,'bridge');
  return {sim,challenge,pilot,target:challenge.state.target};
}

test('五道光门可连续真实穿越并逐次计数，桥洞须在可通行高度通过',async context=>{
  const sim=new Simulation(world.colliders),challenge=new FlightChallenge(createFlightCourse(world));
  const crossings=[],counts=[];let contactFrames=0,lastIndex=0;
  for(let i=0;i<600;i++){sim.update(1/60,{});challenge.update(1/60,sim.state.player);}
  assert.equal(challenge.state.elapsed,0);
  assert.equal(challenge.state.phase,'ready');
  assert.equal(challenge.state.comboRemaining,0);
  const result=await runChallenge(sim,challenge,(target,snapshot,state)=>{
    if(target.id==='bridge'){
      assert.ok(snapshot.player.position[2]<world.landscape.bridge.center[2]-4);
      assert.ok(snapshot.player.position[1]+2.62<world.landscape.bridge.centerClearance);
    }
    assert.equal(state.splits.length,challenge.course.findIndex(item=>item.id===target.id)+1);
  },(previous,state,courseState)=>{
    const p=state.player.position,gate=challenge.course[1].crossing;
    assert.ok(Math.hypot(...p.map((value,axis)=>value-previous[axis]))<=(FLIGHT.boostSpeed+FLIGHT.liftSpeed)*dt+.001);
    assert.equal(state.events.some(event=>event.type==='return'),false);
    if(state.contact)contactFrames++;
    if(courseState.index!==lastIndex){
      assert.equal(courseState.index,lastIndex+1);
      counts.push(courseState.index);lastIndex=courseState.index;
    }
    if(previous[2]>=gate.z&&p[2]<gate.z){
      const fraction=(previous[2]-gate.z)/(previous[2]-p[2]);
      crossings.push({x:previous[0]+(p[0]-previous[0])*fraction,y:previous[1]+(p[1]-previous[1])*fraction});
    }
  });
  assert.equal(result.phase,'finished');
  assert.equal(result.splits.length,5);
  assert.deepEqual(counts,[1,2,3,4,5]);
  assert.ok(result.elapsed>0);
  assert.equal(result.best,result.elapsed);
  assert.equal(result.newBest,true);
  assert.equal(result.comboRemaining,0);
  assert.equal(contactFrames,0);
  assert.ok(crossings.some(point=>Math.abs(point.x-world.landscape.bridge.center[0])<1&&point.y>1.7&&point.y+2.62<world.landscape.bridge.centerClearance));
  const ending=[...sim.state.player.position],elapsed=result.elapsed;
  challenge.update(10,sim.state.player);
  assert.equal(challenge.state.elapsed,elapsed);
  assert.deepEqual(sim.state.player.position,ending);
  challenge.explore();
  assert.equal(challenge.state.phase,'exploring');
  challenge.reset();
  assert.equal(challenge.state.phase,'ready');
  assert.equal(challenge.state.best,elapsed);
  assert.equal(challenge.state.splits.length,0);
  assert.equal(challenge.state.comboRemaining,0);
  context.diagnostic(JSON.stringify({time:elapsed,splits:result.splits,counts,contactFrames,crossings}));
});

test('已进入目标半径但停在门前不计数，实际穿过才增加一次',()=>{
  const sim=new Simulation(world.colliders),challenge=new FlightChallenge(createFlightCourse(world)),pilot=createChallengePilot(sim,challenge),target=challenge.state.target;
  pilot.vertical(target.position[1]);
  pilot.horizontal([target.position[0],target.position[1],target.position[2]+6]);
  assert.ok(Math.hypot(...sim.state.player.position.map((value,axis)=>value-target.position[axis]))<target.radius);
  for(let frame=0;frame<120;frame++)pilot.step({brake:true});
  assert.equal(challenge.state.index,0);
  assert.equal(challenge.state.splits.length,0);
  pilot.crossGate(target);
  assert.equal(challenge.state.index,1);
  assert.deepEqual(challenge.state.splits.map(split=>split.id),['departure']);
  for(let frame=0;frame<120;frame++)pilot.step({brake:true});
  assert.equal(challenge.state.index,1);
});

test('从光门侧面绕过不计数，返回门内双向穿越可通过',()=>{
  const sim=new Simulation(world.colliders),challenge=new FlightChallenge(createFlightCourse(world)),pilot=createChallengePilot(sim,challenge),target=challenge.state.target;
  const outsideX=target.position[0]+target.radius+4;
  pilot.vertical(target.position[1]);
  pilot.horizontal([outsideX,target.position[1],target.position[2]+24]);
  pilot.horizontal([outsideX,target.position[1],target.position[2]-24]);
  assert.equal(challenge.state.index,0);
  pilot.horizontal([target.position[0],target.position[1],target.position[2]-24]);
  assert.equal(challenge.state.index,0);
  pilot.crossGate(target,{reverse:true});
  assert.equal(challenge.state.index,1);
  assert.deepEqual(challenge.state.splits.map(split=>split.id),['departure']);
});

test('从光门椭圆外缘飞过不计数，即使分别处于宽度和高度范围内',()=>{
  const sim=new Simulation(world.colliders),challenge=new FlightChallenge(createFlightCourse(world)),pilot=createChallengePilot(sim,challenge),target=challenge.state.target;
  const x=target.position[0]+target.radius*.85,y=target.position[1]+target.height*.85;
  pilot.vertical(y);
  pilot.horizontal([x,y,target.position[2]+24]);
  pilot.horizontal([x,y,target.position[2]-24]);
  assert.equal(challenge.state.index,0);
  assert.equal(challenge.state.splits.length,0);
});

test('越过桥顶再下降到桥后目标不会完成，正向穿越桥洞才完成',()=>{
  const {sim,challenge,pilot,target}=startBridgeRoute();
  const gate=target.crossing,front=[gate.x,34,gate.z+24];
  pilot.horizontal(front);
  pilot.horizontal(target.position);
  assert.ok(sim.state.player.position[1]>world.landscape.bridge.centerClearance);
  assert.equal(challenge.state.target.id,'bridge');
  pilot.vertical(target.position[1]);
  assert.ok(Math.hypot(sim.state.player.position[0]-target.position[0],sim.state.player.position[2]-target.position[2])<1);
  assert.equal(challenge.state.target.id,'bridge');

  pilot.horizontal([gate.x,target.position[1],gate.z-24]);
  pilot.horizontal(target.position);
  assert.equal(challenge.state.target.id,'bridge');
  pilot.horizontal(front);
  assert.ok(sim.state.player.position[2]>gate.z);
  assert.equal(challenge.state.target.id,'bridge');
  pilot.crossGate(target);
  assert.equal(challenge.state.target.id,'peak');
  assert.deepEqual(challenge.state.splits.map(split=>split.id),['departure','bridge']);
});

test('在规定桥洞宽度之外穿越后接近目标不会完成',()=>{
  const {challenge,pilot,target}=startBridgeRoute();
  const gate=target.crossing,x=gate.x+gate.halfWidth+2.5;
  pilot.horizontal([x,34,gate.z+24]);pilot.vertical(target.position[1]);
  pilot.horizontal([x,target.position[1],gate.z-12]);
  pilot.horizontal(target.position);
  assert.equal(challenge.state.target.id,'bridge');
  assert.deepEqual(challenge.state.splits.map(split=>split.id),['departure']);
});

for(const route of createFlightRoutes(world)){
  test(`${route.name}全部光门可持续御剑到达，连续计分并补充剑气`,async context=>{
    const sim=new Simulation(world.colliders),challenge=new FlightChallenge(route.course,null,{routeId:route.id,medalTimes:route.medalTimes});
    assert.deepEqual(challenge.state.medalTargets,{金:{time:route.medalTimes.gold,score:route.course.length*500},银:{time:route.medalTimes.silver,score:route.course.length*250},铜:{time:route.medalTimes.bronze,score:route.course.length*100}});
    const events=[];let contactFrames=0,maxHeight=0,previousScore=0;
    const result=await runChallenge(sim,challenge,()=>{},(previous,state,courseState)=>{
      const p=state.player;
      assert.ok(Math.hypot(...p.position.map((value,axis)=>value-previous[axis]))<=(FLIGHT.boostSpeed+FLIGHT.liftSpeed)*dt+.001);
      assert.ok(p.position[1]>=world.landscape.groundAt(p.position[0],p.position[2])+2.39);
      assert.ok(p.energy>=0&&p.energy<=100);
      assert.equal(state.events.some(event=>event.type==='return'),false);
      if(state.contact)contactFrames++;
      maxHeight=Math.max(maxHeight,p.position[1]);
      if(courseState.event){
        const event=structuredClone(courseState.event);
        assert.equal(courseState.comboRemaining,event.type==='finish'?0:courseState.target.legDistance/42+7);
        assert.equal(event.totalScore,previousScore+event.score);
        assert.equal(event.combo,courseState.combo);
        assert.ok(['穿心','流畅','通过'].includes(event.quality));
        assert.equal(event.energyReward,event.quality==='穿心'?35:event.quality==='流畅'?25:15);
        assert.deepEqual(event.tags,[event.quality,...(event.wind?['凌风']:[])]);
        assert.ok(p.energy>=event.energyReward);
        previousScore=event.totalScore;events.push(event);
      }
    });
    assert.equal(contactFrames,0);
    assert.equal(result.routeId,route.id);
    assert.equal(result.index,route.course.length);
    assert.equal(events.length,route.course.length);
    assert.equal(events.at(-1).type,'finish');
    assert.ok(events.slice(0,-1).every(event=>event.type==='pass'));
    assert.equal(result.score,events.reduce((sum,event)=>sum+event.score,0));
    assert.equal(result.maxCombo,Math.max(...events.map(event=>event.combo)));
    assert.ok(result.maxCombo<=5);
    assert.equal(result.lastPass.name,route.course.at(-1).name);
    assert.equal(result.lastPass.totalScore,result.score);
    const expectedMedal=result.elapsed<=route.medalTimes.gold&&result.score>=route.course.length*500?'金':result.elapsed<=route.medalTimes.silver&&result.score>=route.course.length*250?'银':result.elapsed<=route.medalTimes.bronze&&result.score>=route.course.length*100?'铜':'完成';
    assert.equal(result.medal,expectedMedal);
    if(route.id==='cloudsea')assert.ok(maxHeight>549);
    if(route.id==='waterside')assert.equal(result.maxCombo,5);
    context.diagnostic(JSON.stringify({route:route.id,time:result.elapsed,score:result.score,medal:result.medal,maxCombo:result.maxCombo,maxHeight,contactFrames}));
  });
}

for(const [ratio,quality,base,energyReward] of [[0,'穿心',300,35],[.5,'流畅',200,25],[.85,'通过',100,15]]){
  test(`真实穿门位置产生${quality}评分和对应剑气奖励`,()=>{
    const sim=new Simulation(world.colliders),challenge=new FlightChallenge(createFlightCourse(world)),events=[];
    const pilot=createChallengePilot(sim,challenge,(_previous,_state,courseState)=>{if(courseState.event)events.push(structuredClone(courseState.event));});
    const target=challenge.state.target,x=target.position[0]+target.radius*ratio,y=target.position[1];
    pilot.vertical(y);
    pilot.horizontal([x,y,target.position[2]+24]);
    pilot.horizontal([x,y,target.position[2]-24]);
    assert.equal(challenge.state.index,1);
    assert.equal(events.length,1);
    assert.equal(events[0].quality,quality);
    assert.equal(events[0].score,base);
    assert.equal(events[0].energyReward,energyReward);
    assert.equal(events[0].combo,1);
  });
}

test('真实疾飞穿门产生凌风加分',()=>{
  const sim=new Simulation(world.colliders),challenge=new FlightChallenge(createFlightCourse(world)),events=[];
  const pilot=createChallengePilot(sim,challenge,(_previous,_state,courseState)=>{if(courseState.event)events.push(structuredClone(courseState.event));});
  pilot.vertical(challenge.state.target.position[1]);
  for(let frame=0;frame<600&&challenge.state.index===0;frame++)pilot.step({forward:1,boost:true});
  assert.equal(challenge.state.index,1);
  assert.equal(events.length,1);
  assert.equal(events[0].quality,'穿心');
  assert.equal(events[0].wind,true);
  assert.deepEqual(events[0].tags,['穿心','凌风']);
  assert.equal(events[0].score,400);
});

test('连续穿门累加倍率，超出路段时间后立即清空连击',()=>{
  const {sim,challenge,pilot,target}=startBridgeRoute();
  pilot.horizontal([target.crossing.x,sim.state.player.position[1],target.crossing.z+24]);
  pilot.vertical(target.position[1]);pilot.crossGate(target);
  assert.equal(challenge.state.combo,2);
  assert.equal(challenge.state.maxCombo,2);
  assert.equal(challenge.state.lastPass.score,600);
  const waitSeconds=challenge.state.target.legDistance/42+7;
  assert.ok(challenge.state.comboRemaining>waitSeconds-2*dt);
  const remaining=challenge.state.comboRemaining;
  for(let frame=0;frame<60;frame++)pilot.step({brake:true});
  assert.ok(Math.abs(challenge.state.comboRemaining-(remaining-1))<1e-9);
  assert.equal(challenge.state.combo,2);
  for(let frame=0;frame<Math.ceil(waitSeconds/dt)+1;frame++)pilot.step({brake:true});
  assert.equal(challenge.state.combo,0);
  assert.equal(challenge.state.comboRemaining,0);
  assert.equal(challenge.state.maxCombo,2);
  assert.equal(challenge.state.index,2);
  assert.equal(challenge.state.score,900);
});

test('自由飞行停止连击倒计时，重新挑战恢复待出发状态与奖牌目标',()=>{
  const {challenge,pilot}=startBridgeRoute();
  const targets=structuredClone(challenge.state.medalTargets);
  assert.ok(challenge.state.comboRemaining>0);
  challenge.explore();
  for(let frame=0;frame<60;frame++)pilot.step({brake:true});
  assert.equal(challenge.state.comboRemaining,0);
  challenge.reset();
  assert.equal(challenge.state.phase,'ready');
  assert.equal(challenge.state.combo,0);
  assert.equal(challenge.state.comboRemaining,0);
  assert.deepEqual(challenge.state.medalTargets,targets);
});

