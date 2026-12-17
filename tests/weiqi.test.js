import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {palaceService} from '../src/bianliang/palace-service.js';
import {goTable,studyAt,studyLength,opening,variation} from '../src/bianliang/weiqi-study.js';
import {courtyardActors} from './helpers/courtyard-actors.js';

test('亭中棋盘全程无重子、无须提子，摆与收严格互逆',()=>{
  const occupied=new Map();
  const key=(x,z)=>x*32+z;
  function liberties(x,z,color,visited){
    const here=key(x,z);
    if(Math.abs(x)>9||Math.abs(z)>9||visited.has(here))return false;
    if(!occupied.has(here))return true;
    if(occupied.get(here)!==color)return false;
    visited.add(here);
    return liberties(x-1,z,color,visited)||liberties(x+1,z,color,visited)
      ||liberties(x,z+1,color,visited)||liberties(x,z-1,color,visited);
  }
  const moves=[...opening,...variation];
  for(const [j,[x,z]] of moves.entries()){
    assert.equal(occupied.has(key(x,z)),false);
    occupied.set(key(x,z),j%2);
    for(let i=0;i<=j;i++)assert.ok(liberties(...moves[i],i%2,new Set()),'dead stone '+i+' after '+j);
  }
  const sequence=[];
  let previous=studyAt(0);
  for(let j=1;j<=8000;j++){
    const m=studyAt(j*studyLength/8000);
    if(m.landed&&!previous.landed)sequence.push(m.index);
    if(m.pick)assert.ok(m.visible&&Math.abs(1-m.reach)<1e-8);
    const delta=m.index+Number(m.visible)-previous.index-Number(previous.visible);
    assert.ok(Math.abs(delta)<=1);
    if(delta)assert.ok(Math.abs(Math.abs(m.x)-goTable.bowlX)<.00001);
    previous=m;
  }
  const indices=variation.map((_,i)=>i);
  assert.deepEqual(sequence,[...indices,...indices.reverse()]);
  assert.deepEqual(previous,studyAt(0));
});

test('两位棋客按时入席，收放时指尖贴棋子，搭话不松手，切走或跳时不补响',async()=>{
  const pack=await courtyardActors('assets/humans/palace/manifest.json');
  const group=new T.Group(),x=-46,z=-313;
  const palaces={halls:[],pavilions:[{x:x-3,y:3.617,z:z+3,at:3,label:'聽竹'}]};
  const service=palaceService(group,palaces,()=>3.617,pack);
  const [b]=service.games.boards;
  const ear=new T.Vector3(x+2,5,z),hero={position:[x+1.5,3.617,z],yaw:-Math.PI*.5};
  const sounds=[];
  service.games.setSound((...args)=>sounds.push(args));
  const tick=t=>service.update(t,12,ear,hero.position);
  service.update(0,2,ear);
  assert.equal(service.actors.length,0);
  tick(1.311);
  assert.equal(service.actors.length,2);
  let line='';
  assert.equal(service.nearby({...hero,yaw:Math.PI*.5}),undefined);
  assert.equal(service.nearby({...hero,position:[x,6,z]}),undefined);
  assert.equal(service.answerWave(hero,s=>{line=s;}),true);
  assert.match(line,/聽竹.*棋客/);
  assert.equal(service.answerWave(hero,()=>{}),false);
  tick(1.721);
  assert.ok(b.players.some(p=>p.reply?.focus>.9));
  const finger=new T.Vector3(),stone=new T.Vector3(),matrix=new T.Matrix4();
  const sample=new Set();
  for(let j=0;j<1150;j++){
    tick(1.79+j*studyLength/1150);
    const m=b.move;
    if(!m.pick)continue;
    const p=b.players[m.index%2];
    sample.add(Number(m.reverse)*variation.length+m.index);
    p.actor.updateMatrixWorld(true);
    finger.set(-.03165,.11623,-.07102).applyMatrix4(p.rig.arms[1].wrist.matrixWorld);
    b.stones.getMatrixAt(m.index,matrix);
    stone.setFromMatrixPosition(matrix).applyMatrix4(b.stones.matrix);
    stone.y+=.007;
    assert.ok(finger.distanceTo(stone)<.00005);
    assert.equal(b.stones.count,m.index+1);
  }
  assert.equal(sample.size,variation.length*2);
  assert.equal(sounds.length,variation.length*2);
  assert.equal(sounds.filter(s=>s[3]).length,variation.length);
  assert.ok(b.players.every(p=>!p.reply));
  tick(1.01);
  tick(3.45);
  assert.equal(sounds.length,variation.length*2);
  // Never drop the cast while the camera is right beside their table.
  service.update(4,21,ear);
  assert.equal(service.actors.length,2);
  service.update(4.2,21,new T.Vector3(x+29,6,z));
  assert.equal(service.actors.length,0);
  assert.equal(b.stones.visible,false);
  assert.equal(service.nearby(hero),undefined);
});
