import * as THREE from 'three/webgpu';
import { architecturalMesh } from './architectural-mesh.js';

// All dimensions in metres, measured from the dressed stone floor.
const PI=Math.PI, HALF=PI/2, TAU=PI*2;
export const SHAFT=1.392;
export const WRAP=.115;
export const TURN=.202;
export const GRIP=1.289;
export const BAIL=.457;
const stone=[0x958e7a,0x999584,0x828074,0x797b73,0x82857f,0x918875];
const cedar=0x72472d,oak=0x4d3324,hemp=0xb08b59,iron=0x383433,brass=0xba9255;
const round=new THREE.CylinderGeometry(1,1,1,14);
const thin=new THREE.CylinderGeometry(1,1,1,7);
const ring=new THREE.CylinderGeometry(1,1,1,16,1,true);

function band(inner,outer,y,h,bevel,n,count,gap){
  const profile=[[inner,y+bevel],[inner+bevel,y],[outer-bevel,y],[outer,y+bevel],
    [outer,y+h-bevel],[outer-bevel,y+h],[inner+bevel,y+h],[inner,y+h-bevel],[inner,y+bevel]];
  return new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),n,gap*.5,TAU/count-gap);
}

// Three staggered courses around a real opening. The shaft is dark enough
// to see the dipping bucket even under overcast lighting.
function stonework(){
  const m=architecturalMesh();
  const blocks=[[.914,.003,.172,.021,10],[.858,.18,.219,.013,12],[.855,.405,.171,.013,12],[.932,.58,.128,.018,8]];
  for(const [k,[r,y,h,b,count]] of blocks.entries()){
    const g=band(.637,r,y,h,b,4,count,.009);
    for(let j=0;j<count;j++)m.part(g,stone[(j*7+k*2)%stone.length],0,0,0,1,1,1,0,(j+k*.43)*TAU/count);
    g.dispose();
  }
  m.part(ring,0x454237,0,.317,0,.734,.613,.734);
  m.part(round,0x23504c,0,.106,0,.654,.021,.654);
  for(const side of [-1,1]){
    const x=.746*side;
    m.box(oak,x,1.106,0,.143,.918,.185);
    m.box(cedar,x,.785,0,.188,.176,.231);
    m.box(0x785640,x,1.553,0,.181,.056,.214);
    for(const d of [-1,1]){
      m.strut([x,.703,d*.295],[x,1.224,d*.067],.08,.074,cedar);
      m.part(thin,brass,x,1.097,d*.104,.021,.07,.021,HALF);
    }
    for(const h of [.836,1.244,1.501])m.box(iron,x,h,0,.15,.039,.192);
    m.part(round,iron,x+side*.072,SHAFT,0,.093,.048,.093,0,0,HALF);
    m.part(round,brass,x+side*.099,SHAFT,0,.069,.012,.069,0,0,HALF);
  }
  m.part(round,oak,.106,SHAFT,0,.046,2.037,.046,0,0,HALF);
  m.part(round,cedar,0,SHAFT,0,.099,1.261,.099,0,0,HALF);
  return m.finish();
}

function spindle(){
  const m=architecturalMesh();
  function axle(hex,x,y,z,r,w){
    m.part(round,hex,x,y,z,r,w,r,0,0,HALF);
  }
  const rope=new THREE.TorusGeometry(WRAP-.009,.0124,5,18);
  for(let i=-7;i<=7;i++)m.part(rope,(i+7)%3?hemp:0x9a7543,i*.024,0,0,1,1,1,0,HALF);
  rope.dispose();
  for(const s of [-1,1]){
    axle(cedar,s*.215,0,0,.155,.051);
    axle(iron,s*.606,0,0,.106,.049);
    for(let j=0;j<7;j++){
      const a=TAU*j/7;
      m.part(thin,j%2?0x875338:0x6c442b,s*.421,.078*Math.cos(a),.078*Math.sin(a),.033,.363,.032,0,0,HALF);
    }
  }
  m.box(oak,1.083,TURN*.412,0,.071,TURN+.134,.071);
  axle(brass,1.12,0,0,.032,.039);
  axle(iron,1.234,TURN,0,.018,.393);
  axle(0x976032,GRIP,TURN,0,.024,.256);
  for(const d of [-.124,.124])axle(brass,GRIP+d,TURN,0,.032,.018);
  return m.finish();
}

function pail(){
  const m=architecturalMesh();
  const stave=band(.14,.164,.012,.282,.005,2,14,.011);
  for(let i=0;i<14;i++)m.part(stave,[0x946844,0x8a5e37,0x775135][i%3],0,0,0,1,1,1,0,TAU*i/14);
  stave.dispose();
  for(const h of [.059,.231])m.part(ring,iron,0,h,0,.168,.029,.168);
  m.part(round,oak,0,.018,0,.162,.02,.162);
  m.part(round,0x42695e,0,.233,0,.144,.013,.144);
  const bail=new THREE.TorusGeometry(.171,.009,6,16,PI);
  m.part(bail,iron,0,BAIL-.171,0);
  bail.dispose();
  for(const s of [-1,1])m.part(thin,brass,.159*s,BAIL-.171,0,.018,.065,.018,0,0,HALF);
  m.part(thin,hemp,0,BAIL,0,.024,.066,.024,0,0,HALF);
  return m.finish();
}

export function wellKit(){
  const line=architecturalMesh();
  line.part(thin,hemp,0,.5,0,.0109,1,.0109);
  return {base:stonework(),reel:spindle(),bucket:pail(),line:line.finish()};
}
