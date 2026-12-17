import {joinery,PI,half,ink,cedar,gum,brass,signs,STONE,PAVING,METAL,PAINT,CLOTH}
  from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {stairsAt} from './fanlou-galleries.js';
import {chamber,plaque,verandah} from './estate-joinery.js';
import {hippedRoof} from './palace-roofs.js';
import {residence as g,formalFlight,rearFlight,loftFlight,atEstate} from './estate-plan.js';

const {axis,centre,hallX,hallZ,libraryX,libraryZ,rear,landing,ascent,deck}=g;
const plank=[0x825036,0x774029,0x895137,0x855537,0x764526];
const whole=(m,plan)=>({geometry:m.finish(),site:m.site,plan});

function apron(m,u,v,y,back=false){
  const {box}=m;
  const w=u*2,d=v*2;
  box(0x696052,0,(y-.538)*.5,0,w-.174,y+.183,d-.159,STONE);
  box(0x988973,0,y-.087,0,w,.174,d,PAVING);
  m.solid(0,-.152,0,w-.167,y+.152,d-.167,'estate-stylobate');
  if(!m.near)return;
  for(const s of signs){
    box(0x8a7e6d,0,y-.187,v*s-s*.044,w-.033,.092,.138,STONE);
    if(back)continue;
    box(0x7e7668,0,.269,v*s-s*.063,w-.022,.128,.179,STONE);
    for(let i=0;i<22;i++){
      const x=w*((i+.5)/22-.5);
      box(i%4?0x817664:0x8d7d6e,x,.497,v*s-s*.096,w/22-.018,.324,.105,STONE);
    }
    box(0x89806d,s*(u-.045),.257,0,.163,.121,d-.117,STONE);
  }
}

function reception(near,detail,p){
  const m=joinery(near),{box}=m;
  const {tone,style}=p;
  const plan={d:0,red:tone.red};
  apron(m,hallX,hallZ,g.rise);
  const h=5.058,eaves=h+g.rise;
  chamber(m,tone,g.rise,10.167,3.886,h,5,style,true);
  verandah(m,detail,tone,g.rise,hallX-.451,hallZ-.436,h,5);
  plaque(m,plan,eaves-.966,hallZ+.283,3.712,1.111);
  if(style===1){
    hippedRoof(m,detail,eaves+.316,27.491,15.309,.974,tone.roof,tone.trim,21.682,9.517);
    box(tone.trim,0,eaves+1.45,0,21.825,.737,9.573,PAINT);
    box(ink,0,eaves+1.879,0,22.459,.182,10.043);
    m.roof(0,eaves+1.988,0,24.423,11.784,3.221,{tone:tone.roof,trim:tone.trim});
    m.solid(0,eaves+.278,0,27.043,1.769,14.747,'eave');
  }else{
    m.roof(0,eaves+.329,0,27.217,15.482,style===2?3.796:4.161,
      {gable:style===2,tone:tone.roof,trim:tone.trim});
  }
  if(near){
    for(const s of signs){
      for(const z of [-hallZ+.391,hallZ-.391]){
        for(let j=0;j<2;j++)m.rail(s*(4.811+j*4.764),g.rise,z,4.499,tone.wood,.847);
      }
    }
    box(tone.drape,0,g.rise+.012,0,3.159,.022,7.613,CLOTH);
    for(const s of signs){
      box(0xba9049,s*1.371,g.rise+.018,0,.054,.016,7.614,CLOTH);
      box(0x987444,s*1.479,g.rise+.021,0,.037,.009,7.614,CLOTH);
    }
  }
  return whole(m,plan);
}

function library(near,detail,p){
  const m=joinery(near),{box}=m;
  const {tone,style}=p;
  const plan={red:tone.red,d:0};
  apron(m,libraryX,libraryZ,g.low,true);
  const floor=g.high,lower=floor-g.low-.493,upper=4.415;
  chamber(m,tone,g.low,8.476,3.491,lower,5,style,false);
  verandah(m,detail,tone,g.low,libraryX-.35,libraryZ-.348,lower,5,{underDeck:true});
  hippedRoof(m,detail,floor-.468,24.267,13.821,.417,tone.roof,tone.trim,
    2*libraryX,2*libraryZ);
  box(ink,0,floor-.177,0,2*libraryX+.125,.186,2*libraryZ+.127);
  for(const s of signs){
    box(tone.trim,0,floor-.136,s*(libraryZ+.065),2*libraryX+.168,.062,.052,PAINT);
    box(tone.trim,s*(libraryX+.065),floor-.136,0,.052,.062,2*libraryZ+.083,PAINT);
  }
  if(near){
    for(let j=0;j<38;j++){
      const x=2*libraryX*((j+.5)/38-.5);
      for(const s of signs)box(plank[(j*3+2+s)%5],x,floor-.042,s*libraryZ*.5,2*libraryX/38-.006,.084,libraryZ-.004);
    }
  }else box(cedar,0,floor-.042,0,2*libraryX,.084,2*libraryZ);
  m.solid(0,floor-.211,0,2*libraryX,.211,2*libraryZ,'estate-loft');
  chamber(m,tone,floor,8.459,3.349,upper,5,(style+2)%3,false,true);
  verandah(m,detail,tone,floor,libraryX-.323,libraryZ-.331,upper,5,{balcony:true,sideEntry:true});
  const eaves=floor+upper+.316;
  plaque(m,plan,eaves-1.26,libraryZ+.137,3.572,.959);
  if(style===2){
    hippedRoof(m,detail,eaves,24.445,13.661,1.082,tone.roof,tone.trim,14.917,7.122);
    box(tone.wood,0,eaves+2.178,0,15.066,2.416,7.172);
    for(const s of signs){
      for(let k=-2;k<=2;k++){
        m.screen(k*2.982,eaves+2.351,3.597*s,2.543,1.414,0xb08046);
        box(gum,k*2.982+1.459,eaves+2.079,3.597*s,.159,2.474,.217);
      }
    }
    box(ink,0,eaves+3.417,0,15.49,.284,7.544);
    m.solid(0,eaves-.021,0,23.793,3.589,13.119,'roof');
    m.roof(0,eaves+3.513,0,17.746,9.979,2.982,{tone:tone.roof,trim:tone.trim});
  }else{
    m.roof(0,eaves,0,24.688,13.686,3.731,{gable:style===0,tone:tone.roof,trim:tone.trim});
  }
  return whole(m,plan);
}


// The return at the head of the stair is a true bridge. Someone in
// the yard below can pass under it without snapping to the upper floor.
function stairHead(near,s){
  const m=joinery(near),{box}=m;
  const y=g.high,w=deck-libraryX,mid=(deck+libraryX)*.5;
  const rail=(libraryZ-.331)*2/3;
  m.frame(-s*(libraryX-.323),y,0,half);
  m.rail(0,.022,0,rail-.154,gum,.973);
  m.reset();
  const count=near?14:1;
  for(let i=0;i<count;i++){
    const z=2*landing*((i+.5)/count-.5);
    box(plank[i%5],s*mid,y-.062,z,w,.124,2*landing/count-.004);
  }
  m.solid(s*mid,y-.233,0,w,.233,2*landing,'estate-loft');
  for(const t of signs){
    const z=t*(landing-.161);
    box(ink,s*mid,y-.263,z,w+.218,.318,.26);
    m.post(s*(deck-.217),z,g.yard,y-g.yard-.352,.183,gum);
    if(near){
      m.strut([s*(deck-.217),y-1.603,z],[s*(deck-1.493),y-.367,z],.218,.19,cedar);
      box(gum,s*(deck-.157),y+.481,z,.154,1.151,.149);
      box(brass,s*(deck-.157),y+1.061,z,.172,.07,.172,METAL);
    }
  }
  box(gum,s*(deck-.217),y-.329,0,.298,.297,landing*2+.213);
  m.rail(s*mid,y,-landing+.159,w-.066,gum,.991);
  const end=ascent-g.rail;
  m.rail(s*(libraryX+end)*.5,y,landing-.036,end-libraryX,gum,.968);
  m.frame(s*(deck-.157),y,0,half);
  m.rail(0,0,0,2*landing-.276,gum,.991);
  return whole(m);
}

export function estateHalls(kit,build,p){
  function dais(v,name,form,x,z,y,board){
    const entry=build(p,axis,0,v,0,name,p.style,(near,detail)=>form(near,detail,p),board);
    registerWalkablePlatform(entry,{width:2*x,depth:2*z,topY:y,baseY:-.092,exact:true});
  }
  dais(centre,'hall',reception,hallX,hallZ,g.rise,p.hall);
  dais(rear,'library',library,libraryX,libraryZ,g.low,p.library);
  const stair=(u,v,flight,yaw=0,width=4.267,wood=false)=>{
    const {x,z}=atEstate(p,u,v);
    stairsAt(kit,x,z,yaw,flight,width,wood);
  };
  for(const s of signs)stair(axis,centre+s*hallZ,formalFlight,s===1?0:PI);
  stair(axis,rear+libraryZ,rearFlight,0,3.477);
  stair(axis-ascent,rear+landing,loftFlight,0,2*g.rail,true);
  build(p,axis,0,rear,0,'landing',p.sign,near=>stairHead(near,-p.sign));
}
