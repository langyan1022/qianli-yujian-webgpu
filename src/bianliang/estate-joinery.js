import * as T from 'three/webgpu';
import {signs,PI,half,ink,gum,oak,brass,cedar,STONE,LIME,PAINT,METAL}
  from '../world/landmark-joinery.js';
import {hang} from './music-gate.js';
import {nameBoard} from './palace-timber.js';

const {cos,sin,abs,ceil}=Math;
const ring=new T.TorusGeometry(.108,.019,6,18);
const boss=new T.CylinderGeometry(1,1,1,12);
const indigo=0x435650,shade=0x3e3025;

export function plaque(m,plan,y,z,width,height){
  if(m.near)nameBoard(m,plan,0,y,z,width,height);
  else m.box(ink,0,y,z,width+.268,height+.243,.244);
}

// A pair of timber leaves held against the inside of the passage.
// Each hinge is at the jamb. Clear space between the leaves continues
// beneath the lintel. Handles, studs and braces use the leaf frame.
function openLeaves(m,tone,w,h,gate){
  const {box,part}=m;
  const depth=gate?2.207:.696;
  const height=h-1.014;
  const at=w*.5-.274;
  for(const s of signs){
    box(gum,s*at,height*.5,0,.213,height+.117,.346);
    box(tone.wood,s*(at-.108),height*.5,-depth*.5,.167,height-.042,depth);
    m.solid(s*(at-.112),0,-depth*.5,.263,height+.114,depth+.058,'house-door');
    if(!m.near)continue;
    for(const v of [.138,.407,.739,.937]){
      box(gum,s*(at-.194),v*height,-depth*.5,.061,.153,depth-.016);
      for(let i=0;i<(gate?6:2);i++){
        part(boss,gate?brass:ink,s*(at-.238),v*height,-(i+.5)*depth/(gate?6:2),.031,.033,.031,0,0,half,METAL);
      }
    }
    const x=s*(at-.261),y=1.445,z=-depth+.253;
    part(boss,0x756342,x,y,z,.158,.023,.158,0,0,half,METAL);
    part(boss,brass,x-.018*s,y,z,.051,.091,.051,0,0,half,METAL);
    part(ring,brass,x-.061*s,y-.071,z,1,1,1,0,half,0,METAL);
  }
  box(ink,0,height,0,w,.181,.353);
  box(tone.trim,0,height+.224,0,w-.077,.281,.234,PAINT);
  m.solid(0,height-.079,0,w,h-height+.086,.347,'house-lintel');
}

function bay(m,tone,x,width,h,pattern){
  const {box,strut}=m;
  const sill=.923,crown=h-.884;
  const middle=(sill+crown)*.5;
  const a=width-.094;
  box(tone.wall,x,sill*.5,0,a,sill,.198,LIME);
  box(0x796956,x,.133,0,a,.265,.243,STONE);
  box(tone.wood,x,sill-.028,0,a,.134,.311);
  box(tone.trim,x,(h+crown)*.5,0,a,h-crown,.197,PAINT);
  m.screen(x,middle,0,a-.025,crown-sill,pattern===2?0xb49765:0xb4935f);
  m.solid(x,0,0,width,h,.243,'house-sash');
  if(!m.near)return;
  const panels=Math.max(2,Math.round(width/1.083)),step=a/panels;
  for(const s of signs){
    const z=.096*s;
    for(let i=0;i<panels;i++){
      const u=x-a*.5+step*(i+.5);
      box(gum,u-step*.5,middle,z,.074,crown-sill+.122,.089);
      if(i===panels-1)box(gum,u+step*.5,middle,z,.074,crown-sill+.122,.089);
      if(pattern===0){
        const count=Math.max(2,Math.round(step/.228));
        for(let j=1;j<count;j++)box(cedar,u+step*(j/count-.5),middle,z,.032,crown-sill,.034);
      }else{
        const radius=Math.min(.368,step*.377);
        const centre=pattern===1?crown-.46:middle;
        for(const t of signs){
          for(const f of signs)strut([u+t*radius,centre,z],[u,centre+f*.347,z],.042,.043,shade);
          box(cedar,u+t*radius,middle,z,.033,crown-sill,.046);
          box(gum,u,centre+t*.347,z,step,.039,.051);
        }
        box(pattern===1?brass:oak,u,centre,z,.096,.096,.093,pattern===1?METAL:PAINT,0,0,PI*.25);
      }
    }
    for(const off of [.14,.498,.874])box(gum,x,sill+off*(crown-sill),z,a,.046,.063);
    box(0xaa8851,x,crown+.179,s*.11,a,.047,.039,PAINT);
    box(gum,x,crown+.331,s*.124,a,.133,.126);
  }
}

export function chamber(m,tone,y,u,v,h,n,style,back=true,sideEntry=false){
  for(let side=0;side<4;side++){
    const angle=side*half,short=side%2;
    const span=short?v:u,depth=short?u:v;
    const bays=short?3:n,w=span*2/bays;
    const door=side===0||side===2&&back||short&&sideEntry;
    m.frame(depth*sin(angle),y,depth*cos(angle),angle);
    for(let i=0;i<bays;i++){
      const x=(i-(bays-1)*.5)*w;
      if(door&&abs(x)<.01)openLeaves(m,tone,w,h,false);
      else bay(m,tone,x,w,h,style);
    }
    for(let i=0;i<=bays;i++){
      const x=(i-bays*.5)*w;
      m.box(tone.wood,x,h*.5,0,.194,h,.319);
      m.solid(x,0,0,.211,h,.327,'house-jamb');
    }
    m.box(ink,0,h-.194,0,2*span+.056,.429,.385);
  }
  m.reset();
}

export function passage(m,tone,w,h){
  openLeaves(m,tone,w,h,true);
  for(const s of signs){
    m.post(s*(w*.5+.029),0,0,h,.187,tone.red);
    m.box(gum,s*(w*.5+.036),.194,.1,.554,.391,.547);
  }
}

// The beam line and roof have matching bearing dimensions. Keep the
// walkway below the eaves open at the front and rear of the hall.
export function verandah(m,detail,tone,y,u,v,h,n,{balcony=false,lamps=true,sideEntry=false,underDeck=false}={}){
  const {box}=m;
  for(let side=0;side<4;side++){
    const short=side%2,angle=side*half,span=short?v:u,depth=short?u:v;
    const bays=short?3:n,step=span*2/bays;
    const x=depth*sin(angle),z=depth*cos(angle);
    m.frame(x,y,z,angle);
    detail.face(x,y,z,angle);
    for(let i=0;i<=bays;i++){
      const a=step*(i-bays/2);
      if(!short||i>0&&i<bays){
        const r=balcony?.126:.174;
        m.post(a,0,0,h-.16,r,tone.wood);
        if(m.near){
          detail.add('columnBase',a,0,0,r*1.254);
          // The bracket is 1.718 high. Its head sits below the skirt
          // and never emerges through the adjacent stair landing.
          detail.add('corbel',a,h-.394,0,.553,underDeck?.304:.371,.579);
        }
      }
      if(i===bays)continue;
      const mid=a+step*.5;
      if(balcony&&(!short||abs(mid)>.01)){
        m.rail(mid,.022,.012,step-.174,tone.wood,.973);
        if(m.near){
          for(let k=-1;k<=1;k++){
            box(tone.trim,mid+step*.276*k,.532,.069,.203,.209,.054,PAINT,0,0,PI/4);
          }
        }
      }
      if(!m.near)continue;
      if(side===0||!short&&i%2)detail.add('beam',mid,h-.214,.118,(step-.196)/6,.61,.56);
      if(side===0&&lamps&&abs(mid)>.011&&(i===0||i===bays-1)){
        box(gum,mid,h-.154,.265,.082,.116,.977);
        hang(m,mid,h-.201,.674,.228,.297);
      }
      if(!short&&abs(mid)>.011){
        box(ink,mid,h-.486,.058,step-.185,.128,.199);
        box(0xb29158,mid,h-.438,.157,step-.263,.039,.052,PAINT);
      }
    }
    box(tone.wood,0,h-.145,0,2*span+.303,.351,.316);
    box(tone.trim,0,h-.173,.136,2*span+.262,.202,.105,PAINT);
    if(m.near){
      box(ink,0,h+.083,.163,2*span+.884,.122,.597);
      const k=ceil((span+.256)*2/.274);
      for(let j=0;j<k;j++){
        const a=(span+.256)*2*((j+.5)/k-.5);
        box(j%3?tone.wood:gum,a,h+.137,.302,.072,.106,1.181);
        box(0x957348,a,h+.121,.886,.082,.086,.043,PAINT);
      }
      if(sideEntry&&!short)box(tone.red,0,h-.32,.189,step,.116,.068,PAINT);
    }
  }
  m.reset();
  detail.face(0,0,0,0);
  if(underDeck){
    // The loft already supplies joists and a continuous floor. Give the
    // projecting border its own fascia instead of burying two full ceilings.
    for(const s of signs){
      box(gum,0,y+h+.131,s*(v+.258),u*2+.846,.198,.222);
      box(gum,s*(u+.307),y+h+.131,0,.232,.198,v*2+.294);
      box(ink,0,y+h+.212,s*(v+.218),u*2+.628,.104,.191);
      box(ink,s*(u+.231),y+h+.212,0,.166,.104,v*2+.245);
    }
  }else{
    box(gum,0,y+h+.131,0,u*2+.846,.198,v*2+.738);
    box(ink,0,y+h+.212,0,u*2+.628,.104,v*2+.627);
  }
  m.solid(0,y+h-.067,0,u*2,.328,v*2,'timber-ceiling');
  if(m.near){
    for(let i=1;i<n;i++)box(tone.wood,u*2*(i/n-.5),y+h-.077,0,.195,.287,v*2+.431);
    for(const s of signs)box(tone.wood,0,y+h-.067,s*v*.813,u*2,.274,.183);
  }
}
