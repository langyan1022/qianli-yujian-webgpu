import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {insideCollider} from '../src/simulation.js';
import {lake,lakeSurvey,shorePoint} from '../src/world/cuiwei-plan.js';
import {lakeStones} from '../src/world/cuiwei-shore.js';
import {lakePavilions} from '../src/world/cuiwei-pavilion.js';
import {lakeCompany} from '../src/world/cuiwei-company.js';
import {lakeTune} from '../src/world/cuiwei-music.js';
import {strings} from '../src/world/qin.js';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {resetStairAuditLog} from '../src/walkable-surfaces.js';

const ground=(x,z)=>2.731+.022*(z-931)+.263*Math.sin(x*.263);

test('湖岸的折角、九曲桥、湖心岛精确按石板踏面判定，桥与水榭均留通道',()=>{
  const colliders=[],root=new T.Group();
  const lights=[];
  const {sample,survey}=lakeStones(root,ground,null,colliders,lights);
  assert.ok(root.getObjectByName('cuiwei-shore').material.userData.isSongRoad);
  assert.equal(lights.length,15);
  assert.equal(lights.filter(l=>l[3]<.656).length,4);
  assert.equal(root.getObjectByName('cuiwei-bank-light-posts').count,lights.length);
  const {bank,turns,level,hall}=survey;
  const check=([x,y,z])=>{
    assert.ok(Math.abs(sample(x,z)-y)<.006,JSON.stringify([x,y,z,sample(x,z)]));
    assert.ok(!colliders.some(b=>insideCollider([x,y+.889,z],b,.371)),x+','+z);
  };
  assert.equal(turns.length,10);
  for(const [i,b] of bank.entries()){
    check(shorePoint(b,1.61));
    if(i)assert.ok(Math.abs(b.y-bank[i-1].y)<.184);
  }
  for(let i=1;i<turns.length;i++){
    const a=turns[i-1],b=turns[i];
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    for(let k=0;k<=8;k++){
      const u=k/8;
      for(const v of [-.33,0,.33]){
        check([a.x+u*(b.x-a.x)+v*(b.z-a.z)/len,level,a.z+u*(b.z-a.z)-v*(b.x-a.x)/len]);
      }
    }
  }
  check([lake.island,level,lake.bridge]);
  check([lake.house,hall,lake.north]);
  assert.equal(sample(85.5,933.6),-Infinity);
  assert.equal(sample(90,929),-Infinity);
  assert.equal(sample(98.162,938.41),-Infinity);
  assert.equal(sample(128.5,929),-Infinity);
  assert.ok(colliders.some(b=>insideCollider([86.558,level+.621,929],b,.21)));
});

test('琴师面向西岸，两个指尖贴弦，一轮琴谱没有重音与漏音，离席后撤销碰撞',async()=>{
  resetStairAuditLog();
  const pack=await courtyardActors(),survey=lakeSurvey(ground);
  const halls=lakePavilions({survey},[],null);
  const concert=lakeCompany(halls.root,halls,pack);
  const at=new T.Vector3(102,survey.level,931);
  const sounds=[];
  concert.setSound((x,y,z,hz,force)=>{
    sounds.push(hz);
    assert.ok(hz>61&&hz<203&&force>0);
    assert.ok(Math.abs(x-104.76)<.099&&Math.abs(z-930.662)<.01);
  });
  const tip=new T.Vector3(),goal=new T.Vector3();
  const n=654;
  let worst=0;
  for(let i=0;i<=n;i++){
    concert.update(i?lakeTune.period/n:0,14,at,at);
    assert.equal(concert.active.size,5);
    const q=concert.jobs[0].q,s=q.note;
    for(const k of [0,1]){
      q.rig.arms[k].wrist.localToWorld(tip.set(k?-.02915:.02915,.1072,-.06578));
      q.actor.worldToLocal(tip);
      goal.set(k?s.rx:s.lx,k?s.ry:s.ly,k?s.rz:s.lz);
      worst=Math.max(worst,goal.distanceTo(tip));
      assert.ok(goal.y>=strings.high);
    }
  }
  assert.ok(worst<.001,worst);
  assert.equal(sounds.length,lakeTune.count);
  const facing={position:at.toArray(),yaw:Math.PI/2};
  assert.match(concert.greet(facing),/汀洲晚照/);
  concert.update(.001,23.38,at,at);
  assert.equal(concert.active.size,0);
  concert.collectActors({add:()=>assert.fail('已散场')});
  concert.update(12,16,at,at);
  assert.equal(sounds.length,lakeTune.count);
  resetStairAuditLog();
});
