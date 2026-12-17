import * as T from 'three/webgpu';
import {joinery,half,signs,ink,gum,cedar,brass,jade,STONE,PAVING,METAL,CLOTH,PAINT} from '../world/landmark-joinery.js';
import {registerWalkablePlatform,registerWalkableRamp} from '../walkable-surfaces.js';
import {podium,tiers,terraceFlags,drumStep} from './race-podium.js';

const spindle=new T.CylinderGeometry(1,1,1,24);
const bead=new T.SphereGeometry(1,8,5);
const stoneBud=new T.LatheGeometry([[.121,0],[.137,.043],[.102,.066],[.139,.122],[.129,.18],[.052,.239],[0,.266]]
  .map(p=>new T.Vector2(...p)),10);
const barrel=new T.LatheGeometry([[.569,-.601],[.632,-.548],[.698,-.304],[.722,0],[.698,.304],[.632,.548],[.569,.601]]
  .map(p=>new T.Vector2(...p)),32);
const oak=0x663527,lacquer=0x83291b,lip=0xa39680,grey=0x70685a;
const coursing=[0x837b6b,0x766e60,0x867c68,0x938877,0x897c68,0x948571];

// Both hides are stretched over a convex shell. The drum rests on two
// crossed trestles with a visible axle and metal bearing at either end.
function drum(m,x,z,base){
  const {box,part,strut}=m;
  m.frame(x,base,z);
  for(const s of signs){
    const u=s*.841;
    box(0x5b3021,u,.097,0,.263,.188,1.798);
    box(ink,u,.147,0,.278,.052,1.829);
    for(const f of signs){
      strut([u-.016*f,.19,f*.682],[u+.012*f,1.33,-f*.231],.132,.146,oak,PAINT);
      box(0x936340,u,.225,f*.691,.201,.121,.211);
    }
    box(lacquer,u,1.338,0,.223,.166,.778,PAINT);
    box(ink,u,1.46,0,.154,.102,.327);
    part(spindle,brass,u+s*.144,1.518,0,.115,.061,.115,0,0,half,METAL);
    part(bead,0x765426,u+s*.178,1.518,0,.036,.061,.061,0,0,0,METAL);
    box(0x6c3522,0,.386,.431*s,1.778,.122,.115);
  }
  part(spindle,0x4d3120,0,1.52,0,.081,1.961,.081,0,0,half);
  part(barrel,0x9a2716,0,1.52,0,1,1,1,half,0,0,PAINT);
  for(const s of signs){
    part(spindle,0x4e2014,0,1.52,s*.55,.648,.076,.648,half,0,0,PAINT);
    part(spindle,0xbd976a,0,1.52,s*.585,.611,.071,.611,half,0,0,CLOTH);
    part(spindle,0xd5b880,0,1.52,s*.618,.552,.012,.552,half,0,0,CLOTH);
    part(spindle,0x9a4026,0,1.52,s*.625,.227,.008,.227,half,0,0,PAINT);
    part(spindle,0xc3925b,0,1.52,s*.631,.199,.008,.199,half,0,0,CLOTH);
    for(let j=0;j<28;j++){
      const a=j*Math.PI/14;
      part(bead,brass,.585*Math.sin(a),1.52+.585*Math.cos(a),s*.623,.017,.017,.012,0,0,0,METAL);
    }
  }
  m.solid(0,0,0,1.974,2.242,1.709,'drum');
  m.reset();
}

function stoneRail(m,x,z,y,span,turn){
  if(span<.01)return;
  m.frame(x,y,z,turn);
  const {box,part}=m,n=Math.ceil(span/2.431),pitch=span/n;
  box(grey,0,.088,0,span+.11,.17,.264,STONE);
  box(0x908778,0,.201,0,span+.079,.074,.291,STONE);
  box(0xa29886,0,.843,0,span,.117,.132,STONE);
  for(let i=0;i<=n;i++){
    const u=i*pitch-span*.5;
    box(0x9b9281,u,.524,0,.191,1.045,.194,STONE);
    box(0x736e64,u,.933,0,.236,.053,.232,STONE);
    box(lip,u,1.007,0,.247,.077,.25,STONE);
    part(stoneBud,0x9b9385,u,1.045,0,1,1,1,0,0,0,STONE);
    if(i===n)continue;
    const c=u+pitch*.5;
    box(0x8f8777,c,.554,0,pitch-.123,.081,.114,STONE);
    for(const f of signs){
      box(grey,c+f*pitch*.295,.368,0,.104,.318,.098,STONE);
      box(0x969081,c+f*pitch*.196,.694,0,.106,.233,.094,STONE);
    }
  }
  m.solid(0,-.118,0,span+.182,1.192,.216,'parapet');
  m.reset();
}

function plinth(m,t){
  const {width:w,depth:d,z,topY:y,baseY:b,opening}=t;
  const {box}=m;
  const bottom=b+.012,face=z+d*.5;
  box(0x635e54,0,(y+bottom)*.5-.147,z,w-.257,y-bottom-.294,d-.257,STONE);
  box(0x827869,0,y-.228,z,w-.124,.144,d-.124,STONE);
  box(lip,0,y-.128,z,w+.006,.063,d+.006,STONE);
  box(0x8c8473,0,y-.049,z,w,.098,d,PAVING);
  const start=Math.max(-.219,b),rise=y-start-.314;
  for(let j=0;j<4;j++){
    const a=j*half,span=j%2?d:w,radius=(j%2?w:d)*.5-.093;
    m.frame(Math.sin(a)*radius,start,z+Math.cos(a)*radius,a);
    const n=Math.ceil(span/1.231);
    for(let row=0;row<4;row++){
      const pieces=row%2?n+1:n;
      for(let col=0;col<pieces;col++){
        const u=span*((col+.5)/pieces-.5);
        box(coursing[(col*5+row*7+j)%6],u,rise*(row+.5)/4,0,span/pieces-.012,rise/4-.011,.103,STONE);
      }
    }
    box(0x5d5a50,0,.068,.023,span-.11,.177,.162,STONE);
    box(grey,0,rise+.038,.019,span-.097,.089,.145,STONE);
  }
  m.reset();
  const gap=opening*.5+.083,railSpan=w*.5-.234-gap;
  for(const s of signs){
    stoneRail(m,s*(gap+railSpan*.5),face-.213,y,railSpan,0);
    stoneRail(m,s*(w*.5-.234),z,y,d-.854,half);
  }
  stoneRail(m,0,z-d*.5+.214,y,w-.468,0);
}

function staircase(m,t){
  const {box}=m;
  const {opening:w,bottom:foot,steps:n,tread,topY:y}=t;
  const start=t.z+t.depth*.5,run=tread*(n+1);
  const ang=Math.atan2(y-foot,run),length=Math.hypot(y-foot,run);
  for(let j=0;j<=n;j++){
    const v=start+(j+.5)*tread,h=drumStep(t,v);
    box(0x74695a,0,(h+foot)*.5-.163,v,w,h-foot+.192,tread,STONE);
    for(let i=-1;i<=1;i++){
      box(coursing[(j+3*i+6)%6],i*w/3,h-.033,v,w/3-.004,.066,tread,STONE);
    }
  }
  for(const s of signs){
    const u=s*(w*.5-.062);
    box(0x72695c,u,(foot+y)*.5-.082,start+run*.5,.258,.377,length,STONE,ang);
    box(lip,u,(foot+y)*.5+.114,start+run*.5,.257,.066,length,STONE,ang);
    box(ink,u,(foot+y)*.5+.905,start+run*.5,.087,.117,length,0,ang);
    box(cedar,u,(foot+y)*.5+.729,start+run*.5,.069,.067,length,0,ang);
    for(let j=0;j<=4;j++){
      const h=y+(foot-y)*j/4,v=start+j*run/4;
      box(0x785b3f,u,h+.52,v,.087,.816,.084);
      if(j<4)m.solid(u,h-.72,v+run*.125,.226,1.756,run/4+.025,'stair-side');
      if(j!==4)continue;
      box(grey,u,foot+.501,v,.239,1.009,.236,STONE);
      box(0xa89b81,u,foot+1.036,v,.264,.083,.267,STONE);
      m.part(stoneBud,lip,u,foot+1.078,v,1,1,1,0,0,0,STONE);
    }
  }
}

// The small, open pavilion leaves a view through the frame to the lake.
// Keep the front intercolumniation free for the upper stair and attendants.
function canopy(m,top){
  const x=4.374,z=-5.061,h=4.262,y=top+h,d=2.989;
  const {box,strut}=m;
  for(const s of signs){
    const v=z+s*d;
    box(oak,0,y-.436,v,x*2+.868,.272,.258);
    box(jade,0,y-.278,v,x*2+.863,.081,.292,PAINT);
    box(gum,s*x,y-.424,z,.25,.293,2*d+.628);
    for(const f of signs){
      const u=f*x;
      m.post(u,v,top,h-.47,.203,lacquer);
      m.frame(u,y-.253,v,s===1?0:Math.PI);
      m.bracket(0,0,0,0x6c3823,jade);
      m.reset();
      strut([u,top+2.954,v],[u-f*1.191,y-.459,v],.118,.119,oak);
      strut([u,top+2.992,v],[u,y-.425,v-s*1.044],.124,.121,oak);
    }
    box(0x4d3125,0,y-.026,v,10.635,.156,.262);
    for(const k of [-1,0,1]){
      m.frame(k*2.157,y-.245,v,s===1?0:Math.PI);
      m.bracket(0,0,0,gum,jade);
      m.reset();
    }
  }
  for(const s of signs){
    box(0x663221,s*3.558,y-.473,z+d+.421,.132,.104,.901);
    m.light(s*3.558,y-1.22,z+d+.691,.287);
  }
  box(ink,0,y-.573,z+d+.184,2.752,.911,.133);
  box(0x503325,0,y-.067,z,9.473,.137,6.572);
  m.solid(0,y-1.04,z+d+.184,2.795,.943,.161,'lintel');
  m.roof(0,y,z,12.044,8.963,2.184,{tone:0x3a4642});
  return {width:2.688,height:.851,localY:y-.573,localZ:z+d+.269};
}

function build(){
  const m=joinery(true);
  for(const t of tiers){
    plinth(m,t);
    staircase(m,t);
  }
  const upper=tiers[1].topY;
  for(const s of signs)drum(m,s*2.879,-5.384,upper);
  const board=canopy(m,upper);
  for(const {x,z,scale} of terraceFlags){
    const y=tiers[0].topY;
    m.solid(x,y,z,.335*scale,4.784*scale,.335*scale,'flag');
  }
  return {site:m.site,geometry:m.finish(),plan:{label:'金明鼓亭',board}};
}

export function raceTerrace({palaces,groundAt}){
  const {x,z}=podium;
  const baseY=groundAt.meshGroundAt(x,z);
  const entry=palaces.landmark(x,baseY,z,0,18.8,'jinming-podium',build);
  for(const t of tiers){
    const zStart=t.z+t.depth*.5,zEnd=zStart+(t.steps+1)*t.tread;
    registerWalkablePlatform(entry,{...t,exact:true});
    registerWalkableRamp(entry,{width:t.opening,zStart,zEnd,yStart:t.topY,yEnd:t.bottom,stepPad:0,
      treadHeight(u,v){
        if(Math.abs(u)>t.opening*.5+.014||v<zStart-.00001||v>zEnd+.00001)return null;
        return drumStep(t,v);
      }});
  }
  return entry;
}
