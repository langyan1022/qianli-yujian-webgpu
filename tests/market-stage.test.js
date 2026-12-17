import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {marketPlan,SEATS,BOARDS,DRUM,counters,tabletopShadows} from '../src/bianliang/market-plan.js';
import {marketKit} from '../src/bianliang/market-stage.js';
import {showTime,crossings,drumStroke,HEAD,BATON} from '../src/bianliang/story-beat.js';
import {storyLife} from '../src/bianliang/story-life.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';

test('Six trestle benches have a central aisle, with no duplicate collider under the stage',()=>{
  const plan=[[0,-10.8,9.2,6.4,1.475,'yard']];
  marketPlan('marketPlaza',plan);
  assert.equal(plan.filter(s=>s[5]==='bench').length,SEATS.length);
  assert.equal(plan.filter(s=>s[5]==='stage'||s[5]==='yard').length,1);
  for(const [x,z,w,d] of plan)if(z+d/2> -7.53)assert.ok(Math.abs(x)-w/2>1.09);
  for(const key of ['marketPlaza','commercial']){
    const {body,wares,silk}=marketKit(key);
    for(const g of [body,wares,silk]){
      assert.ok(g.index.count>0&&g.index.count<240000);
      for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
    }
    assert.deepEqual(new Set(wares.attributes.uv.array),new Set([-1,0,1,2]));
    for(const [u,v] of tabletopShadows(key)){
      assert.ok(counters(key).some(({x,z,w})=>Math.abs(u-x)<w/2&&Math.abs(v-z)<1.062));
    }
  }
});

test('每次过鼓点仅发声一次，跳转不补播，左右槌头都在鼓皮范围内',()=>{
  const hi=[],lo=[];
  for(const [fps,list] of [[120,hi],[19,lo]]){
    for(let i=0;i<=fps*84;i++){
      const now=showTime(i/fps,4370);
      crossings(showTime((i-1)/fps,4370),now,(hand,force)=>list.push([hand,force]));
      for(const k of [0,1]){
        const {x,y,z,dx,dy,dz}=drumStroke(now,k);
        assert.ok(y+dy*BATON-HEAD>=DRUM.top-1e-7);
        assert.ok(Math.hypot(x+dx*BATON,z+dz*BATON-DRUM.stand)<DRUM.radius-HEAD);
      }
    }
  }
  assert.deepEqual(hi,lo);
  assert.ok(hi.length>95);
  crossings(0,800,()=>assert.fail());
  crossings(32,32,()=>assert.fail());
  let exact=0;
  for(let i=0;i<128;i++)crossings(i*.25-.25,i*.25,(k)=>{
    const {y,dy}=drumStroke(i*.25,k);
    assert.ok(Math.abs(y+dy*BATON-HEAD-DRUM.top)<1e-7);
    exact++;
  });
  assert.equal(exact,17);
});

function makeSite(id,yaw,x=0,sy=1){
  return {key:'marketPlaza',x,y:2.6,z:0,c:Math.cos(yaw),s:Math.sin(yaw),
    scX:.949,scZ:1.027,sy,floor:2.6+.28*sy,yaw,id};
}

test('演员握持、听众坐姿与两次换场。会话只在台前开放，时辰切换后散场',async()=>{
  const pack=await courtyardActors();
  const wards=[makeSite(4370,Math.PI,0,.94),makeSite(880,Math.PI/2,183,1.078)];
  const life=storyLife(new T.Group(),wards,pack);
  const cam=new T.Vector3(0,4,0);
  const u=cam.clone(),v=u.clone();
  let beats=0;
  life.setSound(()=>beats++);
  const opt={position:[0,wards[0].floor,2],yaw:Math.PI};
  for(const site of wards){
    cam.x=site.x;
    for(let i=0;i<6;i++)life.update(0,14,cam,cam);
    const {cast}=life.pool[0];
    assert.ok(life.stats.actors>=8);
    for(let i=0;i<=120;i++){
      life.update(i*.137,14,cam,cam);
      for(const person of cast){
        if(!person.actor.visible)continue;
        const {rig,actor}=person;
        actor.updateMatrixWorld(true);
        if(person.job==='listener'){
          const y=actor.position.y;
          for(const foot of [rig.nodes.footL,rig.nodes.footR]){
            assert.ok(Math.abs(foot.getWorldPosition(u).y-y-.085)<.005);
          }
          assert.ok(Math.abs(rig.nodes.pelvis.getWorldPosition(u).y-y-person.height-.119)<.004);
        }else{
          for(const k of person.fan?[1]:[0,1]){
            rig.arms[k].wrist.localToWorld(u.set(0,PALM_FORWARD,-PALM_DEPTH));
            const prop=person.fan??person.batons[k];
            assert.ok(prop.getWorldPosition(v).distanceTo(u)<.002);
            if(person.batons){
              const y=prop.localToWorld(v.set(0,0,BATON)).y-HEAD;
              assert.ok(y>site.y+(BOARDS+DRUM.top)*site.sy-.0001);
            }
          }
        }
      }
    }
    if(!site.x){
      assert.equal(life.nearby({...opt,yaw:0}),undefined);
      assert.equal(life.nearby({...opt,position:[0,site.floor,14]}),undefined);
      const lines=[];
      for(let j=0;j<4;j++){
        life.update(17+j,14,cam,cam);
        assert.ok(life.nearby(opt).respond(text=>lines.push(text)));
      }
      assert.equal(new Set(lines).size,4);
      life.update(21,14,cam,cam);
      assert.ok(life.answerWave(opt,()=>{}));
    }
    life.update(23,2,cam,cam);
    assert.equal(life.nearby(opt),undefined);
    assert.equal(life.stats.actors,0);
  }
  assert.ok(beats>10);
  assert.equal(life.stats.lines,4);
  assert.equal(life.stats.replies,1);
  life.update(24,14,new T.Vector3(0,158,0),cam);
  assert.equal(life.stats.actors,0);
});
