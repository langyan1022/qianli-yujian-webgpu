import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {travelingParty} from '../src/world/wayfarers.js';
import {createWalkerPassing} from '../src/world/walker-passing.js';
import {insideCollider} from '../src/simulation.js';
import {actorContact} from '../src/world/actor-contact.js';

const ground=()=>1.733;
function start(loaded,colliders=[]){
  const w={samples:[0,.37,.88,1.02,5,5.83,9.81,11,27].map(x=>[x,1.733,0]),
    index:2,lane:.696,speed:1.28,loaded,group:new T.Group()};
  const passing=createWalkerPassing(colliders,ground,()=>0);
  const party=travelingParty({river:[],shore:[],road:[w]},ground,colliders,passing);
  const pos=w.group.position;
  return {party,w,pos,passing};
}

test('路点间隔不影响步速，桥端横栏前减速、转身再走',()=>{
  for(const fps of [15,60,120]){
    const stop={type:'box',min:[23.41,1,-.7],max:[25,4,2]};
    const {party,w,pos}=start(true,[stop]);
    const dt=1/fps;
    let peak=0,nearest=1e3,footfalls=0;
    for(let i=0;i<fps*24;i++){
      const {x}=pos,last=w.yaw;
      party.update(dt);
      peak=Math.max(peak,pos.x);
      assert.ok(Math.abs(w.yaw-last)<2.35*dt);
      const v=Math.abs(pos.x-x)*fps;
      assert.ok(v<=1.306);
      if(x>9&&x<19){
        assert.ok(Math.abs(v-w.speed)<.002);
        footfalls++;
      }
      nearest=Math.min(nearest,stop.min[0]-pos.x);
      assert.ok(!insideCollider([pos.x,pos.y+.87,pos.z],stop,.339));
    }
    assert.ok(peak>20&&nearest>1.41);
    assert.ok(footfalls>6*fps&&w.dir<0);
  }
});

test('乡人对向让路，放慢脚步回礼，接着沿原路走；前后箩筐参与碰撞',()=>{
  for(const loaded of [false,true]){
    const {party,w,pos,passing}=start(loaded),hero={x:12,y:1.733,z:.696};
    const face={position:[pos.x+2,1.733,pos.z],yaw:-Math.PI/2};
    assert.equal(party.greet({...face,yaw:Math.PI/2}),undefined);
    assert.match(party.greet(face,true),loaded?/扁担/:/挥/);
    const x0=pos.x;
    for(let k=0;k<90;k++)party.update(1/60);
    assert.equal(pos.x,x0);
    assert.equal(w.group.userData.welcome.motion,loaded?'porter-nod':'wave-back');
    let closest=100;
    for(let k=0;k<579;k++){
      passing.begin(hero,1/60);
      party.update(1/60);
      closest=Math.min(closest,Math.hypot(pos.x-hero.x,pos.z-hero.z));
    }
    assert.ok(pos.x>13);
    assert.ok(closest>(loaded?1.198:.857));
    for(const sign of [-1,1]){
      const q=actorContact(pos.x+sign*.746,pos.y,pos.z+.153,.214);
      party.collectActors(q);
      assert.equal(q.solve().hit,loaded);
    }
  }
});
