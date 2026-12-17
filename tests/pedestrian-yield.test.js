import assert from 'node:assert/strict';
import test from 'node:test';
import {computePedestrianYieldTarget} from '../src/world-solid-grounding.js';
import * as THREE from 'three/webgpu';
import {createXianxiaTouringController} from '../src/xianxia-touring-modes.js';
import {actorContact} from '../src/world/actor-contact.js';
import {collectTraffic} from '../src/world/traffic-contacts.js';

test('收剑落在州桥车列上时，能在护栏和车轮之间站稳起步',()=>{
  // Two axle positions can leave a narrow gap just at the intended landing.
  for(const axle of [490.7,491.4,492.2,493.7,494.86])for(const fps of [16,30,60]){
    const player={position:[16,11.5,492],velocity:[0,0,0],speed:0,yaw:-.34,pitch:0,bank:0};
    const carts=[axle,axle-7.46].map(curZ=>({
      curZ,curX:15.8,ux:0,uz:1,kind:'carriage',scale:1.26,_bodyScale:1,
    }));
    const surface=(_,z)=>3.7+(492-z)*.213;
    const contact=(x,y,z,r)=>{
      const c=actorContact(x,y,z,r);
      for(const cart of carts)collectTraffic(cart,surface(cart.curX,cart.curZ),c.add);
      return c.solve();
    };
    const ctrl=createXianxiaTouringController({
      scene:new THREE.Scene(),sim:{state:{player}},heroPlayer:new THREE.Group(),
      surfaceYAt:surface,isWaterAt:x=>x>18.85,waterYAt:()=>0,
      extraObstacleAt:(x,z,y,r)=>Math.abs(x-18.54)<r+.1,
      resolveActorCollision:contact,
    });
    assert.ok(ctrl.setMode('walk',{silent:true}));
    const [x,y,z]=player.position;
    assert.ok(!contact(x,y,z,.34).hit&&x<18.1&&Math.hypot(x-16,z-492)<3);
    for(let i=0;i<fps*2;i++){
      ctrl.update(1/fps,i/fps,{forward:1});
      assert.ok(!contact(...player.position,.34).hit,player.position.join(' '));
    }
    assert.ok(Math.hypot(player.position[0]-x,player.position[2]-z)>1.4,[axle,fps,x,z,player.position]);
  }
});

test('落点四周被占时保持御剑，不跨过栏杆、不把主角挪到水里',()=>{
  const player={position:[0,5,0],velocity:[0,0,0],speed:0,yaw:0,pitch:0,bank:0};
  const ctrl=createXianxiaTouringController({
    scene:new THREE.Scene(),sim:{state:{player}},heroPlayer:new THREE.Group(),
    surfaceYAt:x=>x<-.8?-2:2,isWaterAt:x=>x<-.8,waterYAt:()=>0,
    extraObstacleAt:(x,z,y,r)=>Math.abs(x-.76)<r+.05,
    resolveActorCollision:(x,y,z,r)=>({x,y,z,hit:Math.abs(x)<r+.5}),
  });
  assert.equal(ctrl.setMode('walk',{silent:true}),false);
  assert.equal(ctrl.mode,'flight');
  assert.deepEqual(player.position,[0,5,0]);
});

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

test('从栈道上方收剑时不会为避开行人而瞬移到高层',()=>{
  const player={position:[0,12,0],velocity:[0,0,0],speed:0,yaw:0,pitch:0,bank:0};
  const ctrl=createXianxiaTouringController({
    scene:new THREE.Scene(),sim:{state:{player}},heroPlayer:new THREE.Group(),
    surfaceYAt:(x,z,foot)=>x<-.5&&foot>6?7:1,isWaterAt:()=>false,
    resolveActorCollision:(x,y,z,r)=>({x,y,z,hit:Math.abs(x)<r+.3}),
  });
  assert.ok(ctrl.setMode('walk',{silent:true}));
  assert.ok(player.position[0]>.8);
  assert.equal(player.position[1],1);
});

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
