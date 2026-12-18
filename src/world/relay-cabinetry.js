import * as T from 'three/webgpu';
import {ink,oak,cedar,gum,half,signs,brass,STONE,CLOTH,METAL,STRAW,PAINT} from './landmark-joinery.js';
import {PLANK} from './architectural-mesh.js';
import {creel,crock} from './fish-work.js';
import {stop} from './relay-plan.js';

const {sin,cos,PI}=Math;
const stem=new T.CylinderGeometry(.95,1,1,12);
const dome=new T.SphereGeometry(1,11,8);
const ring=new T.TorusGeometry(1,.084,5,22);
const bowl=new T.LatheGeometry([[0,0],[.036,0],[.041,.016],[.069,.038],[.095,.106],
  [.096,.12],[.084,.123],[.079,.107],[.061,.064],[.031,.035],[0,.035]].map(([x,y])=>new T.Vector2(x,y)),18);
const teaGreen=0x93a698,mist=0x96825d,amber=0x75472b;

export function table(m,x,z,w,d,h,tag){
  m.solid(x,0,z,w,h,d,tag);
  m.box(gum,x,h-.074,z,w-.016,.052,d-.018);
  const n=Math.max(2,Math.round(d/.227));
  for(let i=0;i<n;i++)m.box(i%3?0x845536:0x8d6248,x,h-.031,z+d*((i+.5)/n-.5),w,.062,d/n-.005,PLANK);
  for(const s of signs){
    const u=x+s*(w/2-.122);
    m.box(ink,u,.157,z,.063,.057,d-.113);
    for(const t of signs)m.box(0x5b341f,u,(h-.092)/2,z+t*(d/2-.098),.076,h-.058,.078);
    m.box(gum,x,h-.119,z+s*(d/2-.094),w-.25,.085,.066);
    if(m.near){
      m.box(oak,u,h-.126,z,.072,.076,d-.164);
      m.box(gum,x,.123,z+s*(d/2-.099),w-.181,.057,.062);
    }
  }
}

export function cakes(m,x,y,z){
  m.part(stem,0xbba277,x,y+.031,z,.197,.039,.176,0,0,0,STRAW);
  m.part(ring,mist,x,y+.054,z,.189,.165,.162,half);
  for(let i=0;i<5;i++){
    const t=PI*.4*i;
    m.part(dome,i%3?0xcf9861:0xd7ac67,x+.11*sin(t),y+.094,z+.092*cos(t),.071,.048,.057);
  }
  m.part(dome,0xb77643,x-.017,y+.14,z-.018,.067,.045,.067);
}

export function kettle(m,x,y,z,glaze){
  m.part(dome,glaze,x,y+.125,z,.159,.117,.142,0,0,0,PAINT);
  m.part(stem,ink,x,y+.015,z,.075,.027,.075);
  m.part(stem,glaze,x,y+.221,z,.095,.034,.095,0,0,0,PAINT);
  m.part(dome,glaze,x,y+.261,z,.031,.026,.032,0,0,0,PAINT);
  m.part(ring,glaze,x-.168,y+.139,z,.082,.082,.124,0,0,0,PAINT);
  m.part(stem,glaze,x+.165,y+.157,z,.035,.177,.035,0,0,-.832,PAINT);
  m.part(stem,glaze,x+.217,y+.224,z,.028,.058,.031,0,0,-.315,PAINT);
}

export function teaStand(m,style){
  const {counter:x,service:v,seat,table:z,top}=stop;
  table(m,seat,z,1.714,1.168,top,'table');
  for(const s of signs)table(m,seat,z+s*1.008,1.325,.405,.368,'bench');
  table(m,x,v,2.119,.737,.908,'table');
  m.box(0x6f452c,x,.412,v+.242,1.931,.651,.136);
  if(!m.near)return;
  for(let i=-4;i<=4;i++)
    m.box(i%2?0x71452c:0x694028,x+.208*i,.42,v+.322,.201,.609,.029);
  for(const s of signs)m.box(gum,x,.42+.298*s,v+.347,1.888,.054,.069);
  const glaze=[teaGreen,0xb69e7a,0x4c6050][style];
  // Leave the two places directly in front of the guests free for their
  // animated cups. The host keeps the kettle on the right end of the bar.
  kettle(m,seat+.354,top,z,glaze);
  cakes(m,seat-.297,top,z);
  m.part(bowl,0x768376,seat-.629,top+.006,z+.019,.71,.63,.71,0,0,0,PAINT);
  kettle(m,x+.724,.908,v-.041,amber);
  for(const s of signs){
    m.part(bowl,glaze,x+.238+s*.149,.911,v+.073,.754,.756,.754,0,0,0,PAINT);
    m.part(bowl,0xb0afa0,x+.238+s*.149,.911,v-.124,.742,.743,.742,0,0,0,PAINT);
  }
  // A bamboo tally book bound on the right and a dark ink stone.
  m.box(0x684730,x-.551,.923,v-.178,.509,.032,.32);
  m.box(0xc9b493,x-.551,.949,v-.178,.459,.021,.284,CLOTH);
  for(let i=0;i<7;i++)
    m.box(amber,x-.707+.054*i,.961,v-.177,.004,.003,.235);
  m.box(ink,x-.551,.964,v-.176,.374,.012,.011);
  m.box(0x3c3733,x-.878,.957,v-.106,.115,.073,.137,STONE);
  m.box(ink,x-.878,.994,v-.106,.083,.005,.096,STONE);
  provisions(m,style);
}

function provisions(m,style){
  // Shelves in the rear service bay leave a person-sized working aisle.
  const x=-1.487,z=-2.586;
  m.solid(x,0,z,2.351,2.19,.364,'cupboard');
  for(const side of signs){
    m.box(ink,x+side*1.081,1.053,z,.094,2.106,.358);
    m.part(stem,brass,x+side*.849,.71,z+.198,.031,.046,.031,half,0,0,METAL);
  }
  m.box(gum,x,.402,z,2.215,.819,.369);
  for(const y of [.824,1.433,2.106]){
    m.box(cedar,x,y-.033,z,2.29,.066,.399);
    for(let i=0;i<5;i++){
      const u=x+.411*(i-2),s=.624+.113*((i+style)%3);
      m.frame(0,y,z);
      if(y>2)m.part(stem,mist,u,.102,0,.104,.204,.104,0,0,0,STRAW);
      else if(i===2)for(let k=0;k<4;k++)m.part(bowl,teaGreen,u,.007+k*.051,0,1.12,1.07,1.12,0,0,0,PAINT);
      else crock(m,u,0,s,i%3?0x6c6045:0x4a523f,i%2===0);
      m.reset();
    }
  }
  crock(m,4.561,-2.157,1.204,0x4e513e);
  crock(m,4.474,-1.589,1.027,0x825535);
  m.solid(-2.074,0,1.766,.581,.761,.47,'basket');
  creel(m,-2.074,1.766);
  m.part(stem,amber,-2.074,.512,1.766,.067,.75,.077,-.351);
  m.part(stem,amber,-2.063,.496,1.802,.053,.817,.065,.116,.2,.336);
}

export function horseBay(m){
  const {horse:x,manger:z}=stop;
  m.solid(x,0,z,1.781,.707,.602,'manger');
  for(const s of signs){
    m.box(0x646053,x+s*.617,.214,z,.187,.429,.398,STONE);
    m.box(0x615e55,x+s*.836,.511,z,.119,.405,.547,STONE);
    m.box(0x8a7e66,x,.504,z+.237*s,1.627,.334,.094,STONE);
  }
  m.box(0x94836a,x,.362,z,1.748,.15,.514,STONE);
  m.box(0x726443,x,.553,z,1.546,.23,.379,STRAW);
  if(!m.near)return;
  for(let i=0;i<35;i++){
    const u=x+.685*sin(i*1.713),v=z+.134*sin(i*11.62);
    m.box(i%2?0x858044:0xb39753,u,.69+.016*sin(i*.29),v,.159,.035,.054,STRAW,i*.198,cos(i*6.28)*.617,i*.092);
  }
  for(let j=0;j<2;j++){
    const u=x+(j?-.455:.452);
    m.box(0x846739,u,.418,-2.197,.828,.818,.935,STRAW);
    for(const s of signs)m.box(gum,u+s*.247,.416,-2.196,.024,.852,.972);
  }
}
