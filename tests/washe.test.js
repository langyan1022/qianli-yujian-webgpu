import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {palaceService} from '../src/bianliang/palace-service.js';
import {playhouses,playerLine,stageY} from '../src/bianliang/washe-plan.js';
import {sampleCascade,period,radius,centre} from '../src/bianliang/ball-cascade.js';
import {stringPeriod} from '../src/bianliang/washe-strings.js';
import {fablePeriod} from '../src/bianliang/shadow-figures.js';
import {stageCues} from '../src/bianliang/washe-rhythm.js';
import {BianliangAudioSystem} from '../src/bianliang-audio.js';

const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'),
  await courtyardActors('assets/humans/washe/manifest.json'));
const point=()=>new T.Vector3();
const v=point(),w=point(),m=new T.Matrix4();
const camera=site=>new T.Vector3(site.x,stageY,site.z+2.41);
function theatre(){
  return palaceService(new T.Group(),{halls:[],pavilions:[],playhouses},()=>2.6,pack);
}
function castAt(site){
  const service=theatre();
  service.update(.13,18,camera(site));
  const show=service.plays.shows.get(site);
  assert.equal(show.cast.length,2);
  return show;
}

test('桑家瓦子 · 六丸交换时每球只属于一只手或一段抛物线，整轮无相碰、跳位',()=>{
  const balls=Array.from({length:6},point),palms=Array.from({length:4},point);
  const previous=balls.map(point),start=balls.map(point);
  let crossing=0;
  const samples=6000,dt=period/samples;
  for(let n=0;n<=samples;n++){
    for(const b of balls)b.set(NaN,NaN,NaN);
    for(const p of palms)p.set(NaN,NaN,NaN);
    sampleCascade(n*dt,balls,palms);
    for(const p of palms)assert.ok(p.length()>0);
    for(const [i,b] of balls.entries()){
      assert.ok(b.y>1&&b.y<2.935);
      assert.equal(palms.filter(p=>p.ball===i).length,b.air?0:1);
      if(n){
        assert.ok(b.distanceTo(previous[i])<6*dt);
        if(b.x*previous[i].x<0)crossing++;
      }else start[i].copy(b);
      for(let j=0;j<i;j++)assert.ok(b.distanceTo(balls[j])>radius*2+.057);
      previous[i].copy(b);
    }
  }
  assert.equal(crossing,12);
  for(const [i,b] of balls.entries())assert.ok(b.distanceTo(start[i])<1e-6);
});

test('百戏台与莲花棚 · 真实骨架的手跟随接球位和操纵杆，线头随关节转动，抬脚不入地',()=>{
  const ball=castAt(playhouses[0]),dolls=castAt(playhouses[1]);
  const pos=point(),dir=point();
  for(let i=0;i<=148;i++){
    ball.act.update(i/148*period,ball.cast);
    dolls.act.update(i/148*stringPeriod,dolls.cast);
    for(const [k,p] of ball.cast.entries()){
      m.copy(p.actor.matrixWorld).invert();
      for(const [j,{wrist}] of p.rig.arms.entries()){
        v.copy(ball.act.grip).applyMatrix4(wrist.matrixWorld).applyMatrix4(m);
        v.x+=centre[k];
        assert.ok(v.distanceTo(ball.act.palms[2*k+j])<.003);
      }
    }
    for(const [k,p] of dolls.cast.entries()){
      const {bar,lines,puppet}=dolls.act.pieces[k];
      assert.equal(lines.mesh.count,8);
      for(const [j,{wrist}] of p.rig.arms.entries()){
        v.copy(dolls.act.grip).applyMatrix4(wrist.matrixWorld);
        w.set((j?-1:1)*dolls.act.width,0,0).applyMatrix4(bar.matrixWorld);
        assert.ok(v.distanceTo(w)<.003);
        const {s,wrist:tip,foot}=puppet.limbs[j];
        lines.mesh.getMatrixAt(j*4,m);
        pos.set(0,.5,0).applyMatrix4(m).applyMatrix4(lines.mesh.matrixWorld);
        dir.set(s*.043,-.116,0).applyMatrix4(tip.matrixWorld);
        assert.ok(pos.distanceTo(dir)<.0001);
        assert.ok(foot.matrixWorld.elements[13]>=stageY+.05299);
      }
    }
  }
});

test('映月棚 · 两人在幕后一一操杆，鹬蚌咬合共用一个落点，影人脚底不穿水岸',()=>{
  const {act,cast}=castAt(playhouses[2]);
  const {head,lower,feet}=act.cast;
  for(let j=0;j<182;j++){
    const t=fablePeriod*j/182;
    act.update(t,cast);
    if(t>7.39&&t<10.58){
      v.set(.514,-.024,0).applyMatrix4(head.matrixWorld);
      w.set(-.701,0,-.027).applyMatrix4(lower.matrixWorld);
      assert.ok(v.distanceTo(w)<.0001);
    }
    for(const {toe} of feet)assert.ok(toe.matrixWorld.elements[13]>=stageY+1.0209);
    for(let k=0;k<4;k++){
      const {wrist}=cast[k>>1].rig.arms[k%2];
      act.rods.mesh.getMatrixAt(k*2,m);
      w.setFromMatrixPosition(m).applyMatrix4(act.rods.mesh.matrixWorld);
      assert.ok(v.copy(act.stick).applyMatrix4(wrist.matrixWorld).distanceTo(w)<.003);
    }
  }
});

test('三处瓦舍 · 只用一组坐席，开门有演出和应答，散场不留碰撞、旧角色或声音',()=>{
  const duty=theatre(),{plays}=duty,events=[];
  plays.setSound((...args)=>events.push(args));
  const seats=new Set();
  for(const [i,site] of playhouses.entries()){
    const eye=camera(site);
    duty.update(0,18.24,eye);
    const {stats,shows}=plays;
    const {guests}=plays.seats;
    assert.equal(stats.players,2);
    assert.ok(stats.tea>=13&&stats.bench>=21);
    assert.equal(stats.host,4);
    assert.equal([...shows.values()].filter(r=>r.layer.visible).length,1);
    const guest=guests.find(p=>p?.actor.visible&&p.actor.name==='washe-bench');
    const {x,y,z}=guest.actor.position;
    if(i)assert.ok(seats.has(guest.actor));
    for(const p of guests)if(p)seats.add(p.actor);
    const visitor={position:[x,y,z-1.292],yaw:Math.PI};
    const talk=duty.nearby(visitor);
    assert.equal(talk?.kind,'palace-'+site.kind);
    let line;
    assert.ok(talk.respond(s=>line=s));
    assert.ok(line.includes(site.name));
    duty.update(.54,18,eye,visitor.position);
    assert.equal(guest.reply.focus,1);
    const stamp=[2.281,11.441,11.814][i];
    for(let j=0;j<=13;j++)duty.update(stamp+j*.041,18,eye);
    assert.ok(events.some(a=>a[3]==='clap'));
    events.length=0;
    duty.update(42.407,18,eye);
    duty.update(5.397,18,eye);
    assert.equal(events.length,0);
    duty.update(6,2,eye);
    assert.deepEqual(stats,{players:0,tea:0,host:0,bench:0});
    assert.ok(!shows.get(site).layer.visible);
    assert.ok(!duty.nearby(visitor));
    assert.ok(!duty.actors.some(a=>a.name.startsWith('washe-')));
    duty.update(7,18,eye);
    duty.update(8,18,new T.Vector3(1800,33,830));
    assert.equal(stats.players,0);
    assert.ok(!shows.get(site).layer.visible);
  }
  assert.ok(seats.size<=44);
});

test('瓦舍 · 咬合与击板同时，跳时不追拍，远处与静音无掌声，近处复用并释放声源',()=>{
  const events=[],record=(...e)=>events.push(e);
  stageCues(playhouses[2],6.402,7.451,record);
  stageCues(playhouses[2],7.503,7.347,record);
  assert.equal(events.length,0);
  stageCues(playhouses[2],7.358,7.417,record);
  assert.equal(events[0][3],'clapper');
  const audio=new BianliangAudioSystem(),listener={position:[-315,stageY,1270+playerLine]};
  let buffers=0,live=0;
  const notes=[];
  function node(obj){
    live++;
    return {...obj,connect(other){return other;},disconnect(){live--;}};
  }
  audio.ctx={
    sampleRate:44100,currentTime:8,
    createBuffer(c,n){buffers++;return {getChannelData:()=>new Float32Array(n)};},
    createBufferSource(){
      const a=node({playbackRate:{},start(){}});
      notes.push(a);return a;
    },
    createGain:()=>node({gain:{}}),
    createStereoPanner:()=>node({pan:{}}),
  };
  audio.master={};
  audio.unlocked=true;
  const clap=x=>audio.courtNote(x,4,1271,'clap',.971,.55,.09,listener,0);
  audio.muted=true;
  clap(-316);
  audio.muted=false;
  clap(-347);
  assert.equal(live,0);
  clap(-316);
  clap(-312);
  assert.equal(buffers,1);
  assert.equal(notes.length,2);
  for(const n of notes)n.onended();
  assert.equal(live,0);
  audio.dispose();
  assert.equal(audio.clapBuffer,null);
});
