import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {Simulation} from '../src/simulation.js';
import {createXianxiaTouringController} from '../src/xianxia-touring-modes.js';
import {pushAlignedOrObbCollider} from '../src/song-metrics.js';
import {garmentSpace} from '../src/world/hero-clearance.js';

function walk(boxes=[],surface=()=>0,point=[0,0,0]){
  const sim=new Simulation(boxes);
  const p=sim.state.player;
  p.position=point.slice();p.yaw=0;p.pitch=0;
  const tour=createXianxiaTouringController({
    scene:new THREE.Scene(),heroPlayer:new THREE.Group(),sim,
    surfaceYAt:surface,isWaterAt:()=>false,waterYAt:()=>-4,
  });
  assert.ok(tour.setMode('walk',{silent:true}));
  let clock=0;
  const tick=(input={},dt=1/60)=>{clock+=dt;tour.update(dt,clock,input);};
  return {p,tick,sim,tour};
}

test('原地连跳碰到矮梁时落回原处，不能穿屋顶或被挪到相邻房间',()=>{
  for(const dt of [1/120,1/30,.076]){
    const beams=[];
    pushAlignedOrObbCollider(beams,{ox:24,oz:-24,ly0:2.347,w:2.13,h:.096,d:2.31,yaw:.64});
    const {p,tick}=walk(beams,()=>0,[24,0,-24]);
    let peak=0;
    for(let i=0;i<2.37/dt;i++){
      tick({jump:i===0||i===Math.floor(.153/dt)},dt);
      peak=Math.max(peak,p.position[1]);
      assert.ok(p.position[1]+1.82<=2.348,'head passed through beam');
      assert.ok(Math.hypot(p.position[0]-24,p.position[2]+24)<.001,'vertical contact moved player sideways');
    }
    assert.ok(peak>.245&&p.position[1]===0&&!p.walkAirborne);
  }
});

test('头顶上方有屋檐时拦住向前的跳跃，离开檐口后恢复跳高',()=>{
  const beam={type:'box',min:[-2,2.125,-2.8],max:[2,2.238,-1.142]};
  const {tick,p}=walk([beam]);
  let peak=0;
  for(let i=0;i<118;i++){
    tick({forward:1,jump:i===0,boost:true},1/60);
    const [x,y,z]=p.position;
    peak=Math.max(peak,y);
    if(z<-.98&&z>-2.91)assert.ok(y+1.82<=2.126,'overlap above forehead');
    assert.ok(Math.abs(x)<.01);
  }
  assert.ok(peak>1&&p.position[2]<-3.1);
});

test('短阶下行保持着地，离开高台仍要下落',()=>{
  const surface=(_x,z)=>z< -3.77?-1.82:-.169*Math.floor(Math.max(0,-z)/.516);
  const {tick,p}=walk([],surface);
  let steps=0,air=false;
  for(let i=0;i<198;i++){
    const old=p.position[1];
    tick({forward:1});
    const [x,y,z]=p.position;
    if(z>=-3.77){
      if(old>y)steps++;
      assert.ok(!p.walkAirborne);
      assert.ok(Math.abs(y-surface(x,z))<.012,'floating above stair tread');
    }else air||=p.walkAirborne;
  }
  assert.ok(steps>=5&&air);
});

test('最远镜头距也不会穿过细柱或斜墙，背贴墙壁时不强行维持距离',()=>{
  for(const len of [5.2,11.75,24])for(const distance of [.484,1.149,2.521,4.26]){
    const bars=[];
    pushAlignedOrObbCollider(bars,{ox:23.997,oz:distance-24,ly0:0,w:1.28,h:7,d:.023,yaw:Math.PI*.139});
    const {tour,sim}=walk(bars,()=>0,[23.997,0,-24]);
    const camera=new THREE.Vector3(23.997,1.89,len-24);
    tour.resolveCameraCollision(23.997,1.447,-24,camera);
    assert.ok(camera.z+24<distance-.14,'boom crossed wall at '+distance+' m, len '+len);
    assert.ok(!sim.pointHitsCollider(camera.x,camera.y,camera.z,.123));
  }
});

test('披风余量按主角方向计算，跨分格的斜墙生效，桥面和高梁不限制动作',()=>{
  const room={};
  for(const yaw of [0,.41,-1.53,2.19]){
    const bars=[
      {type:'box',min:[22,0,-26],max:[23.84,2,-23],isBridgeDeck:true},
      {type:'box',min:[22,2.87,-26],max:[23.89,2.99,-23]},
      {type:'box',min:[22,0,-26],max:[23.88,1.13,-23]},
    ];
    pushAlignedOrObbCollider(bars,{ox:24+Math.sin(yaw)*.574,oz:-24+Math.cos(yaw)*.574,
      ly0:0,w:2.18,h:4.3,d:.148,yaw});
    const sim=new Simulation(bars);
    const p={position:[24,1,-24],yaw:-yaw};
    garmentSpace(sim,p,room);
    assert.ok(Math.abs(room.behind-.5)<1e-5);
    assert.equal(room.ahead,2);
    assert.equal(room.left,2);
    assert.equal(room.right,2);
    p.yaw+=Math.PI/2;
    garmentSpace(sim,p,room);
    assert.ok(Math.abs(room.right-.5)<1e-5);
    p.position=[0,0,0];
    garmentSpace(sim,p,room);
    assert.deepEqual(room,{ahead:2,behind:2,left:2,right:2});
  }
});
