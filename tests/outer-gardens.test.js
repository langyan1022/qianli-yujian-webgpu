import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {palaceService} from '../src/bianliang/palace-service.js';
import {palaceHalls} from '../src/bianliang/palace-halls.js';
import {grounds,yard,gardenPoint,gardenLocal,yujinPools} from '../src/bianliang/outer-plan.js';
import {buildOuterGardens} from '../src/bianliang/outer-gardens.js';
import {poolCarp,inPool} from '../src/bianliang/court-pool-plan.js';
import {writingDesk} from '../src/bianliang/outer-furnish.js';
import {deskOffset} from '../src/bianliang/manuscript.js';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {goTable} from '../src/bianliang/weiqi-study.js';

test('三园亭堂的茶席、书案、棋盘随朝向落座，园吏能对话，夜间收席后不留碰撞',async()=>{
  const stage=new T.Group(),kit=palaceHalls(stage,null,[]);
  const groundAt={meshGroundAt:()=>yard.y,isWater:()=>false};
  buildOuterGardens({groundAt,palaces:kit,groundChecks:[],root:stage,staticGroup:stage,
    instancedGroup:stage,ditchWaterMat:new T.MeshStandardMaterial()},()=>{});
  kit.finish();
  const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'));
  const service=palaceService(stage,kit,()=>yard.y,pack);
  assert.equal(service.games.boards.length,3);
  const names=new Set(kit.landmarks.map(q=>q.plan.label));
  let t=0,count=0;
  for(const [i,p] of grounds.entries()){
    assert.ok(names.has(p.room)&&names.has(p.label));
    const cam=new T.Vector3(p.x,4,p.z);
    service.update(t+=13,12,cam);
    assert.equal(service.actors.length,7-i*2);
    count+=service.actors.length;
    const clerk=service.actors.find(o=>o.name==='palace-copyist');
    const {u,v}=gardenLocal(p,clerk.position.x,clerk.position.z);
    assert.ok(Math.abs(u-writingDesk.u)<.001);
    assert.ok(Math.abs(v-yard.axis-writingDesk.v+deskOffset)<.001);
    assert.ok(Math.abs(clerk.position.y-yard.y-yard.terrace)<.001);
    const q=gardenPoint(p,u,v+1.841);
    const player={position:[q.x,clerk.position.y,q.z],yaw:p.yaw};
    const opt=service.nearby(player);
    assert.equal(opt?.kind,'palace-'+p.id);
    let text;
    assert.ok(opt.respond(s=>{text=s;}));
    assert.ok(text.includes(p.label));
    for(const b of service.games.boards.filter(q=>q.live)){
      const {x,y,z}=b.stones.position;
      assert.ok(y>yard.y);
      assert.ok(Math.abs(b.stones.rotation.y-goTable.yaw-p.yaw)<.0001);
      for(const {actor:a} of b.players){
        assert.ok(Math.abs(Math.hypot(a.position.x-x,a.position.z-z)-goTable.hip)<.001);
        assert.ok(Math.abs(a.position.y-y)<.001);
      }
    }
    service.update(t+=5,12,new T.Vector3(-530,20,1533));
    assert.equal(service.actors.length,0);
    assert.equal(service.nearby(player),undefined);
    assert.ok(service.games.boards.every(b=>!b.live&&!b.stones?.visible));
    service.update(t+=8,23,cam);
    assert.equal(service.actors.length,0);
    assert.ok(service.gardens.teams.every(team=>team.actors.every(o=>!o.actor.visible)));
  }
  assert.equal(count,15);
});

test('方圆池两群鱼在各自池内游动，水下活动范围不碰岸',()=>{
  const fish=poolCarp();
  for(const p of yujinPools){
    const shoal=fish.filter(f=>f.cx===p.x&&f.cz===p.z);
    assert.equal(shoal.length,7);
    for(const f of shoal){
      assert.ok(f.y>p.bed+.127&&f.y<p.water-.112);
      for(let i=0;i<72;i++){
        const a=i*Math.PI/36;
        assert.ok(inPool(p,p.x+f.rx*Math.cos(a),p.z+f.rz*Math.sin(a),-.6));
      }
    }
  }
});
