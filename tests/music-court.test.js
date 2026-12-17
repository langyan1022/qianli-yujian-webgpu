import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {palaceService} from '../src/bianliang/palace-service.js';
import {outsideDance,insideDance,silkTroupe} from '../src/bianliang/silk-troupe.js';
import {beatSeconds} from '../src/bianliang/water-dance.js';

import {musicPeriod,parts,phraseAt} from '../src/bianliang/music-score.js';
import {stickLength,stickTip,drumAt,pipaZ,pluckY,pipaNote,zhengStrings} from '../src/bianliang/music-instruments.js';
import {HEAD,SHAFT} from '../src/bianliang/ritual-score.js';
import {BianliangAudioSystem} from '../src/bianliang-audio.js';

const pack=Object.assign(await courtyardActors(),await courtyardActors('assets/humans/palace/manifest.json'),
  await courtyardActors('assets/humans/music/manifest.json'));
const eye=new T.Vector3(335,5,-21),v=new T.Vector3();
const marks=outsideDance.concat(insideDance);
function court(){
  return palaceService(new T.Group(),{halls:[],pavilions:[],liyuan:true},()=>2.74,pack);
}

test('教坊司 · 双台七人每拍留一足，转身不滑移，袖边离地、布料接在腕下',()=>{
  const troupe=silkTroupe(new T.Group());
  const actors=[],previous=[],first=[];
  let high=0;
  for(let i=0;i<=32*18;i++){
    const time=i/18*beatSeconds;
    actors.length=0;
    troupe.update(time,12,eye,pack,actors);
    assert.equal(actors.length,7);
    for(const [j,p] of troupe.cast.entries()){
      const mark=marks[j];
      const feet=p.dance.feet;
      assert.ok(Math.min(...feet.map(f=>f.lift))<1e-8);
      for(const [k,f] of feet.entries()){
        f.end.getWorldPosition(v);
        assert.ok(v.distanceTo(f.pin)<.00001);
        assert.ok(v.y-f.height>=mark.y-.00001);
        const old=previous[2*j+k];
        if(f.lift<1e-8&&old){
          assert.ok(v.distanceTo(old.point)<.00001);
          assert.ok(f.end.getWorldQuaternion(new T.Quaternion()).normalize().angleTo(old.q)<.00001);
        }
        previous[2*j+k]=f.lift<1e-8?{point:v.clone(),q:f.end.getWorldQuaternion(new T.Quaternion()).normalize()}:null;
        const cloth=p.sleeves.cloth[k],a=cloth.nodes;
        p.rig.arms[k].wrist.getWorldPosition(v);
        high=Math.max(high,v.y-mark.y);
        assert.ok(Math.abs(v.distanceTo(a[0].p)-.032)<.00001);
        for(let b=1;b<a.length;b++){
          assert.ok(a[b].p.distanceTo(a[b-1].p)<cloth.link*1.21);
          assert.ok(a[b].p.y>=mark.y+.048);
        }
      }
      const attr=p.sleeves.attr;
      for(let k=0;k<attr.count;k++){
        v.fromBufferAttribute(attr,k);
        assert.ok(v.y>.022&&v.y<2.03);
        const r=Math.hypot(v.x,v.z);
        assert.ok(r<1.77);
        if(v.y<.4)assert.ok(r>.42);
      }
      if(i===0)first.push(p.actor.position.clone());
      if(i===32*18)assert.ok(first[j].distanceTo(p.actor.position)<1e-5);
      for(let b=0;b<j;b++)assert.ok(p.actor.position.distanceTo(actors[b].position)>2.97);
    }
  }
  assert.ok(high>1.64);
});

test('梨園正殿 · 观众入席，换场与跳时后不拉长水袖，散场清空碰撞',()=>{
  const duty=court();
  duty.update(0,12,eye);
  assert.deepEqual(duty.troupe.stats,{indoor:3,pond:4});
  assert.deepEqual(duty.listeners.stats,{guests:12,players:2});
  const away=new T.Vector3(170,6,-21);
  for(const time of [359.4,12.75,12.75]){
    duty.update(time,12,away);
    assert.equal(duty.actors.length,0);
    duty.update(time,12,eye);
    for(const p of duty.troupe.cast){
      assert.ok(p.actor.visible&&duty.actors.includes(p.actor));
      for(const c of p.sleeves.cloth){
        assert.ok(c.pin.distanceTo(c.nodes[0].p)<.0001);
        assert.ok(c.nodes.at(-1).p.distanceTo(c.pin)<1.34);
      }
    }
  }
  duty.update(425,2,eye);
  assert.equal(duty.actors.length,0);
  assert.deepEqual(duty.troupe.stats,{indoor:0,pond:0});
});

test('教坊司 · 茶客应答，展扇合掌随乐句，散场后无人挡路',()=>{
  const duty=court(),{patrons}=duty;
  duty.update(0,12,eye);
  assert.deepEqual(patrons.stats,{seated:8,gallery:12,hosting:4});
  const seat=patrons.cast[0],{x,y,z}=seat.actor.position;
  const visitor={position:[x+1.05,y,z+.376],yaw:Math.atan2(-1.05,.376)};
  const choice=duty.nearby(visitor);
  assert.equal(choice?.label,'问曲名');
  let line='';
  assert.ok(choice.respond(s=>line=s));
  assert.match(line,/《隔水听春》/);
  duty.update(.549,12,eye,visitor.position);
  assert.equal(seat.reply.focus,1);
  const a=new T.Vector3(),b=new T.Vector3(),m=new T.Matrix4(),actors=[];
  const hand=(p,k,target)=>target.set(0,.085,-.032)
    .applyMatrix4(p.rig.arms[k].wrist.matrixWorld).applyMatrix4(m);
  const closeness=new Map(),drinking=new Set();
  for(let j=1;j<=32*12;j++){
    actors.length=0;
    patrons.update(j/12*beatSeconds,12,eye,pack,actors);
    assert.equal(actors.length,24);
    for(const p of patrons.cast){
      if(p.drink){
        if(p.sip>.99)drinking.add(p);
        continue;
      }
      m.copy(p.actor.matrixWorld).invert();
      hand(p,1,a);
      if(p.prop){
        assert.ok(a.distanceTo(p.prop.position)<.00001);
      }else if(p.actor.name==='gallery-listener'){
        hand(p,0,b);
        const span=a.distanceTo(b);
        assert.ok(span>.049);
        closeness.set(p,Math.min(span,closeness.get(p)??Infinity));
      }
    }
  }
  assert.equal(drinking.size,8);
  assert.equal(closeness.size,6);
  for(const d of closeness.values())assert.ok(d<.066,String(d));
  duty.update(43,3,eye);
  assert.equal(duty.actors.length,0);
  assert.ok(patrons.cast.every(p=>!p.actor.visible));
  assert.equal(duty.nearby(visitor),undefined);
});

test('隔水听春 · 八个声部走完一轮，指尖、打击点与音符同步，跳时不补响',()=>{
  const {band,listeners}=court(),actors=[];
  const inv=new T.Matrix4(),pt=new T.Vector3(),arm=new T.Vector3(),local=new T.Matrix4();
  const counts=Object.fromEntries(Object.keys(parts).map(k=>[k,0]));
  let now=-.253;
  const emit=(x,y,z,kind,hz,force,span)=>{
    assert.ok(hz>60&&hz<688&&force>0&&span>.32);
    assert.ok(x>318&&x<352&&z<0&&z>-47&&y>4&&y<8);
    const e=parts[kind].filter(n=>n.frequency)[counts[kind]++];
    assert.ok(Math.abs(now-e.at)<.00001);
    const p=band.cast.find(a=>a?.kind===kind);
    if(!p)return;
    if(p.rack||kind==='drum'){
      const baton=p.batons[e.hand];
      baton.updateMatrix();
      pt.set(0,0,p.rack?SHAFT:stickLength).applyMatrix4(baton.matrix);
      if(p.rack){
        assert.ok(Math.abs(pt.x-e.note.u)<.00001);
        assert.ok(Math.abs(pt.y-p.rack.strike)<.00001);
        assert.ok(Math.abs(pt.z+HEAD+e.note.depth-p.rack.rail)<.00001);
      }else{
        assert.ok(Math.abs(pt.y-stickTip-drumAt.y)<.003);
        assert.ok(Math.hypot(pt.x,pt.z-drumAt.z)<.192);
      }
    }else if(kind==='pipa'){
      const pos=pipaNote(e.step);
      pt.copy(p.contacts[1]).applyMatrix4(local.copy(p.instrument.matrix).invert());
      assert.ok(pt.distanceTo(v.set(pos.pick,pluckY,pipaZ))<.0001);
    }else if(kind==='zheng'){
      const s=zhengStrings[e.step],point=p.contacts[1];
      assert.ok(Math.abs(point.z-s.z)<.0001);
      assert.ok(Math.abs(point.y-s.heightAt(point.x))<.0011);
    }
  };
  const frame=()=>{
    actors.length=0;
    for(const b of [listeners,band])b.update(now,12,eye,pack,actors);
  };
  frame();
  for(const b of [listeners,band])b.setSound(emit);
  for(let j=0;j<64*24;j++){
    now=j/24*beatSeconds;
    frame();
    assert.equal(actors.length,20);
    for(const p of band.cast){
      inv.copy(p.actor.matrixWorld).invert();
      for(const [k,{wrist,elbow}] of p.rig.arms.entries()){
        if(p.kind==='pipa'||p.kind==='zheng')v.set(k?-.02915:.02915,.1072,-.06578);
        else v.set(0,.085,-.032);
        v.applyMatrix4(wrist.matrixWorld).applyMatrix4(inv);
        const target=p.batons?p.batons[k].position:p.contacts[k];
        assert.ok(v.distanceTo(target)<.00001,p.kind);
        if(p.kind==='pipa'&&k){
          local.copy(p.instrument.matrix).invert().multiply(inv);
          assert.ok(v.setFromMatrixPosition(wrist.matrixWorld).applyMatrix4(local).z>.064);
          assert.ok(v.setFromMatrixPosition(elbow.matrixWorld).applyMatrix4(local).z>.048);
        }
        arm.setFromMatrixPosition(wrist.matrixWorld).sub(v.setFromMatrixPosition(elbow.matrixWorld));
        assert.ok(arm.angleTo(v.set(0,1,0).transformDirection(wrist.matrixWorld))<1.364,p.kind);
      }
    }
  }
  for(const [k,notes] of Object.entries(parts)){
    assert.equal(counts[k],notes.filter(e=>e.frequency).length);
    for(const t of [0,.128,21.37]){
      assert.equal(phraseAt(notes,t,{}).event,phraseAt(notes,t+musicPeriod,{}).event);
    }
  }
  for(const b of [listeners,band])b.setSound(()=>assert.fail('seek'));
  for(const t of [now,now+11,-20,301,301]){now=t;frame();}
});

test('教坊八声部 · 空间收声、静音与释放音源',()=>{
  const audio=new BianliangAudioSystem();
  const voices=[],pan=[],listener={position:[330,4,-10]};
  let live=0;
  function node(props){
    live++;
    return {...props,connect(m){return m;},disconnect(){live--;}};
  }
  const param={linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setValueAtTime(){}};
  audio.ctx={
    currentTime:17,
    createOscillator(){
      const voice=node({frequency:{...param},start(){},stop(t){assert.ok(t>17);}});
      voices.push(voice);
      return voice;
    },
    createGain:()=>node({gain:param}),
    createStereoPanner(){
      const channel=node({pan:{}});
      pan.push(channel);
      return channel;
    },
  };
  audio.master={};
  audio.unlocked=true;
  const play=(x,angle)=>Object.keys(parts).forEach(k=>audio.courtNote(x,5.54,-10,k,220,.61,.662,listener,angle));
  audio.muted=true;
  play(332,0);
  audio.muted=false;
  play(408,0);
  assert.equal(live,0);
  play(333,0);
  play(333,Math.PI);
  assert.equal(pan.length,16);
  for(let i=0;i<8;i++){
    assert.ok(pan[i].pan.value>0&&pan[i+8].pan.value<0);
    assert.ok(Math.abs(pan[i].pan.value+pan[i+8].pan.value)<1e-6);
  }
  for(const osc of voices)osc.onended();
  assert.equal(live,0);
});
