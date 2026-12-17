import * as T from 'three/webgpu';
import {joinery,PI,half,STONE,PAVING,signs} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {staircaseSet,supportSteps,parapet} from './stone-approach.js';
const {sin,cos,tan,ceil}=Math;
const curb=0x978d78,base=0x786e5f,trim=0xbbb099;

const edge=22;
function tianqingCourt(m,detail,ctx,p,add){
  const {x,z,viewing}=p;
  const w=5.164,run=6.353,landing=edge+run;
  m.reset();
  m.box(0x7c776b,0,-2.416,0,43.68,4.137,43.68,STONE);
  m.box(0x777064,0,-.373,0,43.932,.149,43.932,STONE);
  m.box(0xa09883,0,-.156,0,44,.312,44,PAVING);
  for(let i=0;i<4;i++){
    const angle=i*half;
    const low=ctx.groundAt.meshGroundAt(x+sin(angle)*landing,z+cos(angle)*landing)+.018;
    add(angle,0,edge,viewing-low,17,run,w);
    const at=edge-.332;
    for(const s of signs)parapet(m,detail,ctx,p,angle,at,0,
      s<0?-at+.103:w*.5+.231,s<0?-w*.5-.231:at-.104);
    m.frame(0,0,0,angle);
    for(let k=0;k<8;k++){
      const len=43.656/20;
      for(let j=0;j<20;j++){
        const center=(j-9.5)*len+(k%2?.267:-.267);
        if(Math.abs(center)<2.1)continue;
        const tone=[0x7a6c59,0x776c5f,0x716657,0x817563][(j+3*k)%4];
        m.box(tone,center,-.667-.464*k,21.864,len-.031,.441,.088,STONE);
      }
    }
  }
}

function baseOfTower(m,detail,ctx,p,add){
  const {sides,lift,apron,run,stairW:w}=p;
  const angle=2*PI/sides,q=cos(angle*.5);
  const drum=new T.CylinderGeometry(1,1,1,sides);
  m.reset();
  for(const [a,b,offset,hex] of [
    [-.061,.131,.024,base],[.131,.221,-.051,curb],[.221,.711,-.202,base],
    [.711,.809,-.124,curb],[.809,.883,-.047,base],[.883,1,0,trim],
  ]){
    const r=(apron+offset)/q;
    m.part(drum,hex,0,(a+b)*lift*.5,0,r,(b-a)*lift,r,0,angle*.5,0,b===1?PAVING:STONE);
  }
  const rz=apron-.311;
  const halfW=rz*tan(angle*.5);
  for(let i=0;i<sides;i++){
    const turn=i*angle;
    m.frame(0,0,0,turn);
    const n=ceil(halfW/1.117);
    for(let j=0;j<n;j++){
      const u=2*halfW/n;
      const x=(j+.5)*u-halfW;
      m.box(curb,x,lift*.453,apron-.164,u-.143,.353*lift,.107,STONE);
      m.box(base,x,lift*.453,apron-.113,u-.311,.269*lift,.036,STONE);
    }
    if(i===0||i===sides/2){
      add(turn,lift,apron,lift,p.steps,run,w);
      parapet(m,detail,ctx,p,turn,rz,lift,-halfW+.112,-w*.5-.212);
      parapet(m,detail,ctx,p,turn,rz,lift,w*.5+.212,halfW-.111);
    }else parapet(m,detail,ctx,p,turn,rz,lift,-halfW+.105,halfW-.105);
  }
}

export function pagodaSteps(ctx,p){
  const fan=p.sides===6;
  let stairs;
  const entry=ctx.palaces.landmark(p.x,p.viewing,p.z,0,fan?27:57,p.id+'-terrace',detail=>{
    const m=joinery(true);
    const set=staircaseSet(m,detail,ctx,p);
    stairs=set.stairs;
    const {add}=set;
    if(fan)tianqingCourt(m,detail,ctx,p,add);
    else{
      add(half,0,53,.83,5,1.836,7.423);
      for(const side of signs)add(0,0,57,.83,5,1.836,6.789,side*31);
    }
    baseOfTower(m,detail,ctx,p,add);
    return {geometry:m.finish(),site:m.site,plan:{stairs}};
  });
  const diameter=2*p.apron/cos(PI/p.sides);
  registerWalkablePlatform(entry,{width:diameter,depth:diameter,sides:p.sides,faceAngle:half,
    topY:p.lift,baseY:-.2,exact:true});
  registerWalkablePlatform(entry,{width:fan?44:106,depth:fan?44:114,topY:0,baseY:-4.5,exact:true});
  supportSteps(entry,stairs);
  return entry;
}
