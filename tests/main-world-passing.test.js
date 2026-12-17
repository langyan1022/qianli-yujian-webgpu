import test from 'node:test';
import assert from 'node:assert/strict';
import {createWalkerPassing} from '../src/world/walker-passing.js';
import {insideCollider} from '../src/simulation.js';

test('A porter and a visitor can pass each other on both approaches to a postern',()=>{
  for(const fps of [15,30,60,120])for(const sign of [-1,1])for(const speed of [0,1.62,3.6]){
    const dt=1/fps,walker={},hero={x:0,y:2.44,z:926};
    const pass=createWalkerPassing([],()=>2.44,()=>-.024);
    let last=926,closest=Infinity,side=0;
    const count=Math.ceil(5.2*fps/(1.02+speed));
    for(let i=-count;i<=count;i++){
      const t=i*dt;
      hero.x=4128+sign*t*speed;
      pass.begin(hero,dt);
      const x=4128-sign*t*1.02;
      const step=pass.pass(walker,x,2.44,926,-sign*Math.PI/2,true);
      const z=step?.z??926;
      closest=Math.min(closest,Math.hypot(x-hero.x,z-hero.z));
      if(Math.abs(z-926)>.05){
        if(!side)side=Math.sign(z-926);
        assert.equal(Math.sign(z-926),side);
      }
      assert.ok(Math.abs(z-last)<.19);
      last=z;
    }
    assert.ok(closest>.966,`clearance ${closest}, fps ${fps}, speed ${speed}`);
    assert.ok(Math.abs(last-926)<.02);
  }
});

test('Side street traffic crosses without a sudden metre-wide jump to the opposite shoulder',()=>{
  for(const yaw of [-2.28,-1.571,-.879,.947,1.571,2.18]){
    for(const speed of [.49,1.21])for(const fps of [15,24,60])for(const carry of [true,false]){
      const p={speed},dt=1/fps,passing=createWalkerPassing([],()=>2.41,()=>-.023);
      let previous,min=99;
      for(let k=-6*fps;k<6*fps;k++){
        const t=k*dt;
        const hero={x:t*1.62,y:2.41,z:0};
        passing.begin(hero,dt);
        const x=.15+t*speed*Math.cos(yaw),z=t*speed*Math.sin(yaw);
        const a=passing.pass(p,x,2.41,z,Math.PI/2-yaw,carry)??{x,z};
        if(previous){
          const step=Math.hypot(a.x-previous.x,a.z-previous.z);
          assert.ok(step<dt*3.43,`jump at ${t} of ${step}`);
        }
        min=Math.min(min,Math.hypot(a.x-hero.x,a.z));
        previous=a;
      }
      assert.ok(min>.794,`close pass ${min}`);
    }
  }
});

test('追越时相对速度换向，行人保留同一侧的让路位置',()=>{
  for(const fps of [24,60,120]){
    const dt=1/fps,passing=createWalkerPassing([],()=>1.329,()=>0);
    const walker={speed:.827};
    let last=.687;
    for(let i=0;i<Math.ceil(fps*2.1);i++){
      const t=i*dt;
      // A standing visitor starts walking as a fisherman draws level.
      passing.begin({x:1.248-1.62*t,y:1.329,z:0},dt);
      const step=passing.pass(walker,-t*.827,1.329,.687,-Math.PI/2);
      const v=step?.z??.687;
      assert.ok(v>=.686);
      assert.ok(Math.abs(v-last)<.24);
      last=v;
    }
  }
});

test('A village pedestrian avoids the high bank, fence, and exposed water at a bridge',()=>{
  const fence={type:'box',min:[-2,1,-5],max:[-.535,3,5]};
  const ground=(x,z)=>z<0&&x>.61?.026:1.5;
  const passing=createWalkerPassing([fence],ground,()=>0);
  const p={};
  let deviation=0;
  for(let f=-5*30;f<5*30;f++){
    const z=f/30;
    passing.begin({x:0,y:1.5,z:0},1/30);
    const a=passing.pass(p,0,1.5,z,0);
    if(!a)continue;
    assert.ok(a.y>1);
    assert.ok(!insideCollider([a.x,a.y+.7,a.z],fence,.24));
    deviation=Math.max(deviation,a.x);
  }
  assert.ok(deviation>.72);
  passing.begin(null,.016);
  assert.equal(passing.pass(p,0,1.5,0,0),null);
  assert.equal(p._cOffX,0);
});
