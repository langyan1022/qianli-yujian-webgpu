import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {PALM_FORWARD,PALM_DEPTH} from '../src/world/household-grip.js';
import {racks,TICK,STRIKE,RAIL,SHAFT,HEAD,PERIOD,MEASURE} from '../src/bianliang/ritual-score.js';
import {chimes} from '../src/bianliang/court-bells.js';
import {ritualEnsemble} from '../src/bianliang/ritual-ensemble.js';
import {squareRoutes,templeRoutes,walkVisit} from '../src/bianliang/academy-visitors.js';
import {BianliangAudioSystem} from '../src/bianliang-audio.js';

test('礼乐广场的十六个击点落在钟身或磬石上，四架乐悬留出仪道',()=>{
  for(const rack of racks){
    const {geometry,site}=chimes(rack);
    const target=new T.Mesh(geometry,new T.MeshBasicMaterial());
    assert.equal(site.blocks.length,1);
    for(const note of rack.notes){
      assert.ok(Math.abs(note.x-220)>7.3);
      const ray=new T.Raycaster(new T.Vector3(note.u,STRIKE,0),new T.Vector3(0,0,1));
      const hit=ray.intersectObject(target)[0];
      assert.ok(Math.abs(hit.distance+note.depth-RAIL)<.00001);
    }
  }
});

test('四部钟磬两手握槌，击奏与触面同步。重返、快进、夜间和远景无补奏',async()=>{
  const life=ritualEnsemble(new T.Group(),await courtyardActors());
  const cam=new T.Vector3(220,4.96,1355);
  const u=cam.clone(),v=u.clone();
  const tones=[];
  let contacts=0;
  life.setSound((x,y,z,kind,frequency)=>tones.push([x,z,kind,frequency]));
  const samples=12;
  for(let j=0;j<=MEASURE*samples;j++){
    const time=j*TICK/samples;
    life.update(time,11,cam);
    assert.equal(life.actors.length,racks.length);
    for(const p of life.cast){
      const r=p.rack;
      p.actor.updateMatrixWorld(true);
      for(const [k,b] of p.batons.entries()){
        p.rig.arms[k].wrist.localToWorld(u.set(0,PALM_FORWARD,-PALM_DEPTH));
        assert.ok(b.getWorldPosition(v).distanceTo(u)<.002);
        const tip=p.actor.worldToLocal(b.localToWorld(v.set(0,0,SHAFT)));
        const t=j===MEASURE*samples?0:time;
        const hit=r.score.find(a=>Math.abs(a.at-t)<1e-5&&a.hand===k);
        if(hit&&j){
          contacts++;
          assert.ok(tip.distanceTo(u.set(hit.note.u,STRIKE,RAIL-hit.note.depth-HEAD))<.00001);
        }
        for(const n of r.notes)if(Math.abs(tip.x-n.u)<.18)assert.ok(tip.z+HEAD+n.depth<=RAIL+.00001);
      }
    }
  }
  assert.equal(contacts,racks.reduce((n,r)=>n+r.score.length,0));
  assert.equal(tones.length,contacts);
  for(const rack of racks)for(const note of rack.notes){
    const count=rack.score.filter(h=>h.note===note).length;
    assert.equal(tones.filter(([x,z,k,hz])=>note.x===x&&note.z===z&&rack.kind===k&&note.frequency===hz).length,count);
  }
  life.update(PERIOD*9,14,cam);
  life.update(PERIOD*7-.02,17,cam);
  life.update(PERIOD*7-.01,23,cam);
  assert.equal(life.actors.length,0);
  life.update(PERIOD*7+.01,14,cam);
  life.update(PERIOD*8-.01,16,new T.Vector3(220,183,1355));
  assert.equal(life.root.visible,false);
  life.update(PERIOD*8+.01,15,cam);
  assert.equal(life.stats.beats,contacts);
});

test('钟磬共用音量总线，听者转身后左右翻转，静音或离场不分配音源',()=>{
  const sound=new BianliangAudioSystem();
  const pans=[],voices=[],stops=[];
  let nodes=0;
  const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
  function node(props){
    nodes++;
    return {...props,connect(n){return n;},disconnect(){nodes--;}};
  }
  sound.ctx={
    currentTime:1,
    createOscillator(){
      const osc=node({frequency:{},start(){},stop(t){stops.push(t);}});
      voices.push(osc);return osc;
    },
    createGain(){return node({gain:param});},
    createStereoPanner(){const channel=node({pan:{}});pans.push(channel);return channel;},
  };
  sound.master={};
  sound.unlocked=true;
  sound.muted=false;
  const tone=(kind,x,yaw)=>sound.ritualNote(x,1.54,0,kind,440,.87,{position:[0,0,0]},yaw);
  tone('stone',7,0);
  const stoneDecay=Math.max(...stops);
  tone('bell',7,Math.PI);
  assert.ok(Math.max(...stops)>stoneDecay);
  tone('bell',49,0);
  sound.muted=true;
  tone('stone',7,0);
  assert.deepEqual(pans.map(p=>p.pan.value),[1,-1]);
  for(const v of voices)v.onended();
  assert.equal(nodes,0);
});

test('礼乐广场四角读碑、四处听乐，等候后沿原路径走开，跨一周仍回到同一处',()=>{
  const paths=squareRoutes();
  assert.equal(paths.filter(p=>p.watch).length,8);
  assert.equal(paths.reduce((n,p)=>n+p.count,0),165);
  const school=templeRoutes();
  assert.equal(school.reduce((n,p)=>n+p.count,0),76);
  assert.equal(school.filter(r=>r.watch).length,3);
  for(const r of paths.concat(school).filter(p=>p.watch)){
    const p={court:r,distance:r.assembly(0,r.count),segment:0};
    assert.equal(walkVisit(p,0,1,{}),0);
    const {curX:x,curZ:z,curYaw:yaw}=p;
    assert.ok(Math.cos(Math.atan2(r.watch.x-x,r.watch.z-z)-yaw)>.999);
    const lap=r.poly.totalLen/r.pace+r.watch.seconds;
    assert.equal(walkVisit(p,r.watch.seconds,1,{}),r.pace);
    assert.ok(Math.hypot(x-p.curX,z-p.curZ)>.35);
    assert.equal(walkVisit(p,lap*3-r.watch.seconds,1,{}),0);
    assert.ok(Math.hypot(x-p.curX,z-p.curZ)<.001);
  }
});
