import assert from 'node:assert/strict';
import test from 'node:test';
import {computePedestrianYieldTarget} from '../src/world-solid-grounding.js';
import * as THREE from 'three/webgpu';
import {createXianxiaTouringController} from '../src/xianxia-touring-modes.js';
function contact(dt=1/60){
  const player={position:[0,1,0],velocity:[0,0,0],speed:0,yaw:0,pitch:0,bank:0};
  let calls=0,near=false;
  const ctrl=createXianxiaTouringController({
  scene:new THREE.Scene(),sim:{state:{player}},heroPlayer:new THREE.Group(),groundAt:()=>1,
  surfaceYAt:()=>1,isWaterAt:()=>false,waterYAt:()=>-20,colliders:[],
  resolveActorCollision(x,y,z){if(!near)return null;calls++;return {x:x+.12,z:z-.19,hit:true}}
  });
  ctrl.setMode('walk',{silent:true});
  for(let i=0;i<40;i++)ctrl.update(dt,dt*i,{});
  near=true;
  ctrl.update(dt,dt*40,{});
  const {speed,velocity}=player;
  const at=player.position.slice();
  near=false;
  for(let i=41;i<101;i++)ctrl.update(dt,dt*i,{});
  return {calls,speed,velocity,at,rest:player.position};
}

test('passive separation never starts an unrequested stride or interrupts a stationary action',()=>{
  for(const fps of [15,24,30,60,90,120]){
    const {calls,speed,velocity,at,rest}=contact(1/fps);
    assert.equal(calls,1);
    assert.deepEqual(velocity,[0,0,0]);
    assert.equal(speed,0);
    assert.deepEqual(at,[.12,1,-.19]);
    assert.deepEqual(rest,at);
  }
});

function approach({fps=30,yaw=0,side=0,speed=1.52,wet=()=>false,wall=()=>false}={}){
  const p={},pedGrid=new Map(),walk=[];
  const waterGuard={isOnForbiddenWater:wet};
  const solidGrounder={hitsSolidWall:wall,findSlabSwallowingFeet:()=>null};
  const heroPos={x:0,y:1,z:0,active:true};
  const n=Math.ceil(4.5*fps/speed);
  for(let k=-n;k<=n;k++){
    const d=k*speed/fps,s=Math.sin(yaw),c=Math.cos(yaw);
    const x=d*s+side*c,z=d*c-side*s;
    const a=computePedestrianYieldTarget({
      p,x,y:1,z,yaw,heroPos,pedGrid,pedCell:8,grpDt:1/fps,waterGuard,surfaceYAt:()=>1,solidGrounder,
    });
    const nx=a?.x??x,nz=a?.z??z;
    assert.ok(Math.abs(nx-x-(p._cOffX??0))<1e-7);
    assert.ok(Math.abs(nz-z-(p._cOffZ??0))<1e-7);
    assert.ok(!wet(nx,nz,.35)&&!wall(nx,1,nz,.24));
    walk.push({x:nx,z:nz});
  }
  return walk;
}

test('head-on walkers clear the player in every direction and smoothly rejoin their lane',()=>{
  for(const fps of [15,24,30,60])for(const yaw of [0,Math.PI/2,-Math.PI/2,Math.PI,.467])
    for(const side of [-.83,-.319,-.057,0,.058,.625])for(const speed of [.98,1.334,1.91]){
      const walk=approach({fps,yaw,side,speed});
      const nearest=Math.min(...walk.map(({x,z})=>Math.hypot(x,z)));
      assert.ok(nearest>.78,nearest);
      for(let i=1;i<walk.length;i++){
        const dt=Math.hypot(walk[i].x-walk[i-1].x,walk[i].z-walk[i-1].z)*fps;
        assert.ok(dt<2.81,dt);
      }
      const {x,z}=walk.at(-1);
      assert.ok(Math.abs(x*Math.cos(yaw)-z*Math.sin(yaw)-side)<.009);
    }
});

test('take the opposite shoulder beside a wall or water, and discard invalid body offsets',()=>{
  for(const config of [{wall:x=>x>.158},{wet:x=>x>.221}]){
    const walk=approach(config);
    assert.ok(Math.min(...walk.map(p=>p.x))<-.79);
    assert.ok(Math.min(...walk.map(p=>Math.hypot(p.x,p.z)))>.781);
  }
  const p={_cOffX:.4,_cOffZ:.16};
  const blocked=computePedestrianYieldTarget({p,x:0,y:1,z:0,yaw:0,heroPos:{x:0,y:1,z:0,active:true},
    pedGrid:new Map(),pedCell:6,grpDt:.035,waterGuard:{isOnForbiddenWater:()=>true}});
  assert.equal(blocked,null);
  assert.equal(p._cOffX,0);
  assert.equal(p._cOffZ,0);
});
