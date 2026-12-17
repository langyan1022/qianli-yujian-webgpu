import * as T from 'three/webgpu';
import {pose} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {fingerHoles,pipaNote,pipaZ,pluckY,zhengStrings,drumAt,stickLength,stickTip} from './music-instruments.js';
import {phraseAt,musicPeriod,parts} from './music-score.js';
import {playChimes} from './ritual-ensemble.js';

const {sin,cos,min,max,PI,sqrt,round,abs}=Math,{lerp,smoothstep}=T.MathUtils;
const finger=[new T.Vector3(.02915,.1072,-.06578),new T.Vector3(-.02915,.1072,-.06578)];
const pole=new T.Vector3(),cross=new T.Vector3(),axis=new T.Vector3();
const basis=new T.Matrix4();

function touch(p,k,x,y,z,dx,dy,dz,slope,drop){
  p.contacts[k].set(x,y,z);
  hold(p,k,x,y,z,dx,dy,dz,null,slope,drop,finger[k]);
}

function playZheng(p,t,s){
  const a=zhengStrings[s.event.step],b=zhengStrings[s.next.step];
  const change=1-smoothstep(s.remain,0,.284);
  const pluck=sin(PI*min(1,s.elapsed/.218)),lift=sin(PI*change);
  const z=lerp(a.z,b.z,change);
  const x=lerp(a.bridge,b.bridge,change)+.228;
  const r=-.341+.012*pluck;
  const press=.013*(1-Math.exp(-s.elapsed*11));
  const h=u=>lerp(a.heightAt(u),b.heightAt(u),change);
  pose(p,t,0,0,.269+.029*sin(t*2.41),-.147+.163*sin(t*.911),.371+.043*pluck,0);
  touch(p,0,x,h(x)+.002+.033*lift+press,z,-1,0,0,-.163,-1.12);
  touch(p,1,r,h(r)+.001+.044*lift+.022*pluck+press,z+.018*pluck,1,0,0,-.163,-1.19);
}

const face=new T.Vector3(0,0,1);
const hands=[
  {fingers:new T.Vector3(),pole:new T.Vector3(1,-.61,.38)},
  {fingers:new T.Vector3(),pole:new T.Vector3(-1,1.02,1.67)},
];

function playPipa(p,t,s){
  const a=pipaNote(s.event.step),b=pipaNote(s.next.step);
  const change=1-smoothstep(s.remain,0,.247);
  const stroke=sin(PI*min(1,s.elapsed/.203)),reset=sin(PI*change);
  const turn=-.59+.031*sin(t*1.258);
  pose(p,t,0,0,.079+.022*stroke,.286+.068*cos(t*1.87),.294+.042*sin(3.331*t),0);
  const prop=p.instrument;
  prop.position.set(-.124,.511,.265);
  prop.rotation.set(-.107,0,turn);
  prop.updateMatrix();
  // Turn both wrists into the plane of the soundboard. The right
  // forearm wraps around the bowl with its elbow forward of the rim.
  function point(k,x,y,h){
    pole.set(x,y,pipaZ+h).applyMatrix4(prop.matrix);
    const grip=hands[k];
    grip.fingers.set(k?1:-1,-.622,k?.07:.617);
    axis.crossVectors(grip.fingers,face).multiplyScalar(k?-1:1).transformDirection(prop.matrix);
    grip.fingers.transformDirection(prop.matrix);
    p.contacts[k].copy(pole);
    hold(p,k,pole.x,pole.y,pole.z,axis.x,axis.y,axis.z,null,0,0,finger[k],grip);
  }
  point(0,lerp(a.x,b.x,change),lerp(a.y,b.y,change),.013*reset);
  point(1,lerp(a.pick,b.pick,change)+.038*stroke,pluckY+.012*stroke,.009*stroke+.055*reset);
}

function playFlute(p,t,s){
  const rest=s.event.frequency?0:smoothstep(s.elapsed,0,.25)*smoothstep(s.remain,0,.29);
  const angle=.589+.091*cos(t*1.54);
  pose(p,t,0,0,.017+.026*rest,angle,.06+.044*sin(t*2.781)+.169*rest,0);
  // The embouchure stays under the lower lip. Move the whole flute
  // away between phrases, taking the hands down with it.
  const {head}=p.rig.nodes;
  const prop=p.instrument;
  head.updateWorldMatrix(true,false);
  prop.position.set(0,-.02,.139);
  p.actor.worldToLocal(head.localToWorld(prop.position));
  prop.position.y-=.131*rest;
  prop.position.z+=.072*rest;
  axis.set(-cos(angle),-.153+.045*sin(3.634*t)-.173*rest,sin(angle)).normalize();
  cross.set(0,1,0).cross(axis).normalize();
  pole.crossVectors(axis,cross);
  prop.quaternion.setFromRotationMatrix(basis.makeBasis(axis,pole,cross.negate()));
  for(let k=0;k<2;k++){
    const shift=(s.event.step??5)-5,open=k?shift:shift-3;
    const fingerChange=smoothstep(s.elapsed,0,.056)*smoothstep(s.remain,0,.086);
    const hole=fingerHoles[k?4:1];
    pole.copy(prop.position).addScaledVector(axis,hole);
    const tilt=open>0?.214*fingerChange:0;
    const sign=k?-1:1;
    p.contacts[k].copy(pole);
    hold(p,k,pole.x,pole.y,pole.z,axis.x*sign,axis.y*sign,axis.z*sign,null,1.262+tilt,-.563);
  }
}

function playDrum(p,t){
  let bow=0;
  for(let k=0;k<2;k++){
    let delta=Infinity;
    for(const beat of parts.drum)if(beat.hand===k){
      const x=t-beat.at,dt=x-round(x/musicPeriod)*musicPeriod;
      if(abs(dt)<abs(delta))delta=dt;
    }
    const r=p.strokes[k];
    r.tap=1-smoothstep(abs(delta),0,delta<0?.143:.21);
    r.lift=1-smoothstep(abs(delta+.159),0,.137);
    bow+=r.tap;
  }
  pose(p,t,0,0,.082+.048*bow,.072*sin(1.729*t),.191+.047*bow,0);
  for(const [k,{tap,lift}] of p.strokes.entries()){
    const side=k?-1:1;
    const dx=-side*.694,dy=.256+.342*lift-.583*tap,dz=sqrt(1-dx*dx-dy*dy);
    const x=side*(.159-.046*tap);
    const y=drumAt.y+stickTip+.002+.267*(1-tap)+lift*.211;
    const z=drumAt.z-.032*lift;
    p.contacts[k].set(x,y,z);
    hold(p,k,x-dx*stickLength,y-dy*stickLength,z-dz*stickLength,
      dx,dy,dz,p.batons[k],.832,-2.83);
  }
}

export function playMusic(p,t,d2){
  if(p.rack)return playChimes(p,t,d2);
  if(p.kind==='drum')return playDrum(p,t);
  const state=phraseAt(p.notes??parts[p.kind],t,p.phrase,p.period);
  if(p.kind==='pipa')playPipa(p,t,state);
  if(p.kind==='zheng')playZheng(p,t,state);
  if(p.kind==='flute')playFlute(p,t,state);
}
