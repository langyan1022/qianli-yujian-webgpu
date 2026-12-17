import * as T from 'three/webgpu';
import {joinery,PI,half,signs,ink,gum,brass,cedar,jade} from '../world/landmark-joinery.js';
import {footed} from './court-cabinetry.js';
import {musicSeat} from './wine-tables.js';
import {semitones} from './music-score.js';

const {sin,cos}=Math;
const ebony=0x301819,rose=0x7e3024,pearl=0xe4dbc2,silk=0xe0c28d;
const rod=new T.CylinderGeometry(1,1,1,20),disc=new T.CylinderGeometry(1,1,1,36);
const bead=new T.SphereGeometry(1,12,8);
const turned=points=>new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),36);
const zhengZ=.447,zhengHeight=.861;
export const zhengStrings=Array.from({length:13},(_,i)=>{
  const z=zhengZ+(6-i)*.0215,bridge=.098-.036*i;
  const y=zhengHeight-.013*((i-6)/6)**2;
  const heightAt=x=>y-.043*Math.abs((x-bridge)/((x<bridge?-.746:.746)-bridge));
  return {z,y,bridge,heightAt};
});

export function stool(){
  const m=joinery(true);
  musicSeat(m,0,0,-.064,0);
  return m.finish();
}

// The arched soundboard carries thirteen staggered bridges. Each hand
// follows the two real slopes of the corresponding string.
export function zheng(){
  const m=joinery(true),{box,part,strut}=m,z=zhengZ;
  musicSeat(m,0,0,-.064,0);
  footed(m,0,z,0,1.627,.394,.713,true,true,'both');
  for(const s of signs){
    box(ink,s*.691,.73,z,.106,.041,.337);
    box(rose,s*.819,.77,z,.152,.073,.367);
    box(ebony,s*.822,.805,z,.155,.018,.374);
    box(brass,s*.891,.81,z,.006,.012,.376);
    box(ink,0,.75,z+s*.167,1.638,.087,.022);
    box(rose,0,.779,z+s*.167,1.632,.018,.025);
    box(brass,0,.764,z+s*.18,1.629,.006,.004);
    for(let i=-3;i<=3;i++){
      const u=s*.837;
      part(bead,brass,u,.815,z+i*.043,.014,.0027,.014);
      for(const f of signs)part(bead,jade,u+f*.016,.815,z+i*.043,.008,.0017,.008);
    }
  }
  for(const [i,{y,z:u,bridge:b}] of zhengStrings.entries()){
    box([0xa96738,0xb87847,0xb3753d][i%3],0,y-.079,u,1.51,.048,.022);
    for(const s of signs){
      strut([b+s*.021,y-.058,u],[b,y-.004,u],.009,.012,gum);
      strut([s*.746,.818,u],[b,y,u],.0018,.0018,i%5?silk:pearl);
      strut([s*.746,.818,u],[s*.788,.815,u],.0018,.0018,brass);
      part(rod,brass,s*.788,.816,u,.004,.011,.004);
    }
    box(ebony,b,y-.008,u,.029,.011,.014);
    box(pearl,b,y-.003,u,.023,.005,.013);
  }
  return m.finish();
}

// The body is a carved pear, with a separate soundboard, hooked neck,
// frets, bridge, four pegs and individually spaced silk strings.
export const pipaZ=.023,pluckY=.222;
export const fret=n=>.116+.623*(1-2**(-n/12));
const open=[-8,-3,0,2];
export const course=(i,y)=>(i-1.5)*(.022-.009*(y-.116)/.623);
export function pipaNote(step){
  const pitch=semitones(step);
  const index=pitch<11?0:pitch<15?1:pitch<19?2:3;
  const n=pitch-open[index];
  const y=fret(n)-.0065;
  return {x:course(index,y),y,pick:course(index,pluckY),index};
}
export function pipa(){
  const m=joinery(true),{box,part,strut}=m;
  const pear=turned([[.001,0],[.061,.003],[.101,.019],[.135,.056],[.148,.101],
    [.148,.153],[.135,.207],[.113,.269],[.082,.317],[.049,.389],[.033,.451],[.028,.552],[0,.554]]);
  part(pear,0x6c321e,0,0,-.044,1,1,.367);
  part(pear,0x421b13,0,.002,-.003,1.015,.992,.068);
  part(pear,0xb97842,0,.007,.003,.969,.965,.056);
  box(ebony,0,.547,-.006,.057,.445,.041);
  box(rose,0,.514,.006,.063,.393,.014);
  box(ink,0,.113,.016,.147,.021,.015);
  box(pearl,0,.116,.023,.103,.006,.003);
  box(gum,0,.749,-.004,.075,.062,.042);
  box(pearl,0,.739,.018,.067,.008,.011);
  for(let j=3;j<=20;j++){
    const h=fret(j);
    box(j%4?0xd5ac6f:pearl,0,h,.017,.081-.026*(h-.29),.005,.007);
  }
  for(const s of signs){
    part(bead,0x4e2815,s*.098,.206,.009,.013,.039,.003,0,0,.418*s);
    part(bead,brass,s*.092,.205,.011,.01,.031,.002,0,0,.418*s);
    for(let j=0;j<2;j++){
      const h=.623+.072*j;
      part(rod,ink,s*.052,h,-.012,.008,.076,.008,0,0,half);
      part(bead,ebony,s*.097,h,-.012,.027,.014,.018);
      part(rod,brass,s*.079,h,-.012,.013,.008,.013,0,0,half);
    }
  }
  strut([0,.751,-.009],[0,.803,-.098],.068,.051,gum);
  part(bead,0x98582b,0,.797,-.089,.038,.032,.044);
  for(let i=0;i<4;i++)strut([course(i,.116),.116,pipaZ],[course(i,.739),.739,pipaZ],.0019,.0019,silk);
  for(let i=0;i<8;i++){
    const angle=i*PI/4;
    part(bead,brass,.04*sin(angle),.052+.027*cos(angle),.01,.013,.008,.002,0,0,angle);
  }
  part(bead,jade,0,.052,.01,.014,.014,.002);
  return m.finish();
}

export const fingerHoles=[.157,.191,.223,.262,.294,.327];

export function flute(){
  const m=joinery(true);
  const band=(x,h,r,color)=>m.part(rod,color,x,0,0,r,h,r,0,0,half);
  band(.165,.528,.0134,0x985720);
  for(const x of [-.083,.046,.139,.246,.348,.391,.417]){
    band(x,.007,.0142,ebony);
    for(const s of signs)band(x+s*.005,.0019,.0146,brass);
  }
  for(const x of [-.099,.429]){
    band(x,.014,.0147,pearl);
    band(x,.015,.009,0x231611);
  }
  for(const x of [0,.082,...fingerHoles,.372]){
    m.part(rod,x===.082?silk:ebony,x,.0131,0,.0057,.0017,.0043);
  }
  return m.finish();
}

export const drumAt={z:.512,y:1.032};
export const stickLength=.297,stickTip=.023;

export function drumstick(){
  const m=joinery(true);
  m.part(rod,0xa66c3c,0,0,.098,.012,.373,.012,half);
  m.part(rod,rose,0,0,-.019,.0134,.129,.0134,half);
  for(const z of [-.082,.043,.264])m.part(rod,brass,0,0,z,.014,.012,.014,half);
  m.part(bead,0x77281b,0,0,stickLength,stickTip,stickTip,stickTip);
  return m.finish();
}

export function drum(){
  const m=joinery(true),{box,strut,part}=m;
  const {z,y:h}=drumAt;
  const bent=turned([[.207,0],[.235,.071],[.253,.191],[.253,.292],[.235,.397],[.207,.468]]);
  part(bent,rose,0,h-.487,z);
  for(const i of signs){
    box(ink,.178*i,.032,z,.079,.063,.523);
    box(cedar,.178*i,.544,z,.082,.053,.493);
    for(const s of signs){
      const x=i*.178,v=z+s*.157;
      box(gum,x,.277,v,.051,.514,.052);
      box(brass,x,.112,v,.057,.02,.057);
      strut([x,.172,v],[0,.49,v],.036,.038,cedar);
      strut([x,.19,v],[x,.501,z],.034,.035,cedar);
    }
    box(ink,0,.509,z+.159*i,.389,.068,.062);
  }
  for(const y of [h-.458,h-.043]){
    part(disc,ink,0,y,z,.23,.053,.23);
    for(const s of signs)part(disc,brass,0,y+.025*s,z,.232,.006,.232);
    for(let i=0;i<24;i++){
      const a=i*PI/12;
      part(bead,brass,.231*sin(a),y,z+.231*cos(a),.008,.008,.008);
    }
  }
  for(let i=0;i<20;i++){
    const a=i*PI/10;
    const p=(u,y,r)=>[sin(u)*r,y,z+cos(u)*r];
    strut(p(a,h-.433,.231),p(a+.059,h-.248,.256),.007,.009,0x531c11);
    strut(p(a+.059,h-.248,.256),p(a,h-.071,.231),.007,.009,0x531c11);
    part(bead,brass,...p(a+.059,h-.248,.256),.007,.019,.007);
  }
  part(disc,0xbd9160,0,h-.012,z,.224,.024,.224);
  part(disc,0xd8b880,0,h-.002,z,.194,.005,.194);
  part(disc,0xc19b66,0,h+.0006,z,.086,.001,.086);
  return m.finish();
}
