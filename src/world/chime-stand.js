import * as T from 'three/webgpu';
import {joinery,half,signs,STONE,PAINT,METAL,CLOTH} from './landmark-joinery.js';

const ink=0x382321,lacquer=0x822816,gilt=0xb28b48,bronze=0x776139,pine=0x284e43;
const knob=new T.SphereGeometry(1,8,6);
const ring=new T.TorusGeometry(1,.175,5,16);
const post=new T.CylinderGeometry(1,1,1,12);
const bell=new T.LatheGeometry([
  [.87,-1],[1,-1],[1,-.914],[.947,-.886],[.93,-.184/.239],[.914,-.468],
  [.927,-.422],[.918,-.397],[.83,.262],[.846,.369],[.767,.45],[.36,.522],[0,.531],
].map(([r,y])=>new T.Vector2(r,y)),16);
// Suspended bent stone. Give both faces a flat striking area and cut
// bevels where the sawn face turns into the worn edge.
const face=new T.Shape();
face.moveTo(-.169,.043);
for(const [x,y] of [[-.069,.204],[.018,.193],[.167,-.136],[.069,-.181],[-.045,.038],[-.097,-.024]])
  face.lineTo(x,y);
face.closePath();
const eye=new T.Path();
eye.absarc(-.032,.139,.014,0,2*Math.PI);
face.holes.push(eye);
const stone=new T.ExtrudeGeometry(face,{depth:.052,bevelThickness:.005,
  bevelSize:.004,bevelSegments:1,curveSegments:6}).translate(0,0,-.026);

export function chimeSize(metal,j,small=false){
  const girth=1-j*.06-(small?.059:0);
  return {u:(1.5-j)*.36,girth,depth:metal?.123*girth:.031};
}

function note(m,{u,girth:s,depth},metal,j,t,z,bar){
  const {part,box,strut}=m;
  const top=t+(metal?.363:.139)*s;
  const x=u-(metal?0:.032)*s;
  // One suspension per plate, with the return visible on its far side.
  for(const f of signs){
    strut([x,top,z+.04*f],[x+f*.032,bar,z+f*.052],.009,.009,0x663422,CLOTH);
  }
  part(post,gilt,x,bar-.043,z,.016,.043,.016,0,0,0,METAL);
  if(!metal){
    part(stone,[0x507265,0x446857,0x6e8773,0x728578][j],u,t,z,s,s,1,0,0,0,STONE);
    part(post,bronze,x,top,z,.009,.085,.009,half,0,0,METAL);
    return;
  }
  const r=.148*s,h=.239*s,y=t+.184*s;
  part(bell,bronze,u,y,z,r,h,depth/.93,0,0,0,METAL);
  part(ring,bronze,u,y+h*.567,z,.047*s,.058*s,.057*s,0,half,0,METAL);
  part(post,gilt,u,y-h*.45,z,r*.938,h*.053,depth,0,0,0,METAL);
  part(post,gilt,u,y+h*.354,z,.853*r,h*.054,depth*.921,0,0,0,METAL);
  for(const f of signs){
    box(gilt,u,y-.006*s,z+f*depth*.937,.016*s,h*.696,.011,METAL);
    for(const i of signs)for(let b=0;b<3;b++){
      part(knob,b===2?gilt:0x947740,u+i*r*.48,y+(b-1)*h*.249,z+f*depth*(.823-.04*b),
        r*.095,h*.065,depth*.158,0,0,0,METAL);
    }
  }
}

export function chimeStand(metal,{notes,z=0,strike=1.316,double=false}={}){
  const m=joinery(true);
  const {box,strut,part}=m;
  for(const f of signs){
    const x=f*.889;
    box(ink,x,.069,z,.234,.129,.668,PAINT);
    box(lacquer,x,.136,z,.191,.059,.627,PAINT);
    box(lacquer,x,.997,z,.118,1.847,.126,PAINT);
    box(ink,x,.997,z,.068,1.568,.13,PAINT);
    for(const y of [.209,.474,1.635,1.789,1.998])box(gilt,x,y,z,.135,.037,.147,METAL);
    for(const s of signs){
      strut([x,.145,z+s*.24],[x,.444,z+s*.039],.063,.054,ink,PAINT);
      part(knob,gilt,x,.201,z+s*.254,.032,.043,.032,0,0,0,METAL);
      part(knob,gilt,x,1.883,z+s*.097,.031,.033,.018,0,0,0,METAL);
    }
    strut([x,1.49,z],[f*.572,1.845,z],.062,.089,ink,PAINT);
    strut([x,1.551,z],[f*.667,1.845,z],.027,.107,gilt,METAL);
    strut([f*1.064,1.916,z],[f*1.279,2.054,z],.127,.143,ink,PAINT);
    strut([f*1.037,1.965,z],[f*1.337,2.154,z],.042,.156,gilt,METAL);
    part(knob,pine,f*1.118,1.975,z,.062,.061,.084,0,0,0,PAINT);
    part(post,gilt,f*1.118,1.975,z,.024,.192,.024,half,0,0,METAL);
    box(gilt,f*1.047,1.723,z,.014,.248,.014,METAL);
    part(knob,gilt,f*1.047,1.593,z,.037,.045,.037,0,0,0,METAL);
    part(post,0xa12f16,f*1.047,1.441,z,.039,.243,.039,0,0,0,CLOTH);
  }
  box(ink,0,.474,z,1.845,.103,.087,PAINT);
  box(lacquer,0,.474,z,1.725,.069,.097,PAINT);
  box(ink,0,1.891,z,2.198,.166,.172,PAINT);
  box(lacquer,0,1.892,z,2.082,.096,.181,PAINT);
  box(gilt,0,1.965,z,2.127,.022,.182,METAL);
  for(let i=-5;i<=5;i++){
    box(gilt,.148*i,1.89,z,.047,.047,.19,METAL,0,0,half*.5);
  }
  if(double){
    const bar=metal?1.207:1.049;
    box(lacquer,0,bar,z,1.874,.072,.094,PAINT);
    box(gilt,0,bar,z,1.882,.022,.099,METAL);
    for(let i=0;i<4;i++)note(m,chimeSize(metal,i),metal,i,metal?.719:.784,z,bar);
  }
  for(let i=0;i<4;i++)note(m,notes?.[i]??chimeSize(metal,i,true),metal,i,strike,z,1.826);
  m.solid(0,0,z,2.298,2.153,.573,'chimes');
  return {geometry:m.finish(),site:m.site};
}
