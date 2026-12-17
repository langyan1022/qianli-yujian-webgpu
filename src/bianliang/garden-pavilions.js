import * as T from 'three/webgpu';
import {joinery,half,PI,signs,STONE,PAVING,PAINT,METAL,LIME,gum,ink,red,brass} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {pavilionFrame} from './garden-frame.js';
import {pondHouses} from './garden-decks.js';
import {peakApron,peakLip} from './garden-hills.js';
import {pavementTop} from './creek-crossings.js';
import {goTable,stoneTones,opening} from './weiqi-study.js';

const {sin,cos,round,ceil,max}=Math;
const post=new T.CylinderGeometry(1,1,1,12);
const stone=new T.SphereGeometry(1,7,4);
const leg=new T.LatheGeometry([[.168,0],[.186,.037],[.146,.099],[.109,.134],[.097,.512],
  [.127,.623],[.264,.681],[.272,.721]].map(([a,b])=>new T.Vector2(a,b)),10);
const cup=new T.LatheGeometry([[.024,0],[.03,.009],[.033,.022],[.046,.038],
  [.055,.064],[.056,.075],[.05,.075],[.045,.051],[.021,.02],[0,.02]].map(p=>new T.Vector2(...p)),12);

const bowl=new T.LatheGeometry([[.052,0],[.057,.008],[.057,.014],[.069,.021],[.084,.043],[.09,.064],
  [.086,.081],[.078,.09],[.072,.09],[.075,.077],[.078,.053],[.065,.03],[0,.03]].map(p=>new T.Vector2(...p)),16);

export function weiqi(m,at){
  const {part,box}=m;
  const g=goTable;
  m.frame(at,0,-at,g.yaw);
  part(leg,0x877c67,0,0,0,1,1,1,0,0,0,STONE);
  part(post,0xaca28c,0,.743,0,.527,.096,.527,0,0,0,STONE);
  part(post,0x807b72,0,.696,0,.499,.052,.499,0,0,0,STONE);
  m.solid(0,0,0,.958,.796,.958,'go-table');
  box(0x633f24,0,.828,0,.512,.081,.536);
  box(0xc48842,0,.869,0,.517,.045,.542);
  for(let i=-9;i<=9;i++){
    box(ink,i*g.file,.892,0,.00159,.0018,.474);
    box(ink,0,.892,i*g.rank,.454,.0017,.00171);
  }
  for(const x of [-6,0,6])for(const z of [-6,0,6])part(stone,ink,g.file*x,.893,g.rank*z,.004,.002,.004);
  for(const [i,[a,b]] of opening.entries()){
    part(stone,stoneTones[i%2],a*g.file,g.stoneY,b*g.rank,.012,.007,.012,0,0,0,LIME);
  }
  for(const s of signs){
    const x=g.bowlX*s,z=g.bowlZ*s,tone=stoneTones[s<0?0:1];
    part(bowl,0x653c26,x,g.top,z,1,1,1);
    part(post,0x97683e,x,.814,z,.073,.004,.073);
    part(post,tone,x,.858,z,.074,.018,.074,0,0,0,LIME);
    for(let i=0;i<18;i++){
      const r=.0143*Math.sqrt(i);
      part(stone,tone,x+r*sin(2.4*i),.874-r*.072,z+r*cos(2.4*i),.012,.007,.012,0,0,0,LIME);
    }
    part(cup,0x759f90,-x,g.top,z,1,1,1,0,0,0,LIME);
    part(post,0x703616,-x,.849,z,.048,.004,.048);
    part(leg,0x847e71,0,0,g.seat*s,1.063,.604,1.063,0,0,0,STONE);
    part(post,0xaea58e,0,.442,g.seat*s,.263,.083,.263,0,0,0,STONE);
    m.solid(0,0,g.seat*s,.487,g.height,.487,'seat');
  }
  m.reset();
}
function landing(m,p,h){
  const width=1.584,edge=5.7;
  const length=(p.north?p.z:p.x)-p.end-edge;
  const {box,part}=m;
  m.frame(0,0,0,p.north?0:half);
  const centre=-edge-length*.5,n=ceil(length/.338),bay=ceil(length/2.533);
  // Landing platform on stone piers, open below the beams.
  for(const k of [-1,0,1])for(const j of [-1,0,1]){
    const x=k*4.718,z=j*4.718;
    part(post,0x716858,x,-.5*h-.489,z,.516,h+.714,.516,0,0,0,STONE);
    box(0x8c836e,x,-.726,z,1.09,.372,1.09,STONE);
    m.solid(x,-h-.6,z,.931,h+.341,.931,'water-pier');
  }
  for(const s of signs){
    box(gum,s*4.778,-.413,0,.335,.381,11.164);
    box(gum,0,-.443,s*4.778,11.182,.342,.331);
    box(ink,s*1.174,-.333,centre,.32,.393,length+.073);
    for(let j=0;j<=bay;j++){
      const z=-edge-j*length/bay,x=s*1.449;
      box(red,x,.448,z,.142,.952,.161,PAINT);
      box(ink,x,.944,z,.18,.112,.184);
      part(stone,brass,x,1.007,z,.068,.069,.068,0,0,0,METAL);
      if(j<bay){
        const span=length/bay;
        box(red,x,.823,z-.5*span,.095,.109,span,PAINT);
        box(gum,x,.201,z-.5*span,.089,.091,span);
        m.solid(x,-.104,z-.5*span,.151,1.085,span,'bridge-rail');
        for(let i=0;i<5;i++)box(0x974131,x,.511,z-span*(i+.5)/5,.055,.578,.051,PAINT);
      }
      if(j>0&&(j%2===0||j===bay)){
        part(post,0x796e5e,s*1.176,-.526-.5*h,z,.247,h+.412,.247,0,0,0,STONE);
        box(0x877862,s*1.176,-.618,z,.582,.333,.647,STONE);
        m.solid(s*1.176,-h-.4,z,.45,h+.105,.45,'water-pier');
      }
    }
  }
  for(let i=0;i<n;i++){
    const z=-edge-length*(i+.5)/n;
    box(i%3?0x71472f:0x805139,0,-.085,z,width*2,.17,length/n);
  }
  box(ink,0,-.201,centre,width*2-.233,.133,length);
  m.reset();
  for(let k=0;k<4;k++){
    const turn=k*half;
    m.frame(sin(turn)*5.464,0,cos(turn)*5.464,turn);
    if(k===(p.north?2:3)){
      for(const f of signs)m.rail(f*3.492,0,0,3.869,red,.885);
    }else m.rail(0,0,0,10.961,red,.885);
  }
  m.reset();
  box(0x8a7e6b,0,-.164,0,11.4,.328,11.4,PAVING);
  return {x:p.north?0:centre,z:p.north?centre:0,width:p.north?width*2:length,
    depth:p.north?length:width*2,topY:0,baseY:-.35,exact:true};
}

export function gardenHouse(kit,ground,checks,x,z,{size=10.4,stories=1,green=false,label,peak=false,yaw=0,schedule}={}){
  const water=pondHouses.find(p=>p.x===x&&p.z===z);
  const apron=pavementTop(x,z);
  const base=ground.meshGroundAt(x,z);
  const y=water?.y??(base+apron+(peak?peakLip:.107));
  const width=water?11.4:size+(peak?peakApron:1.09);
  const postSpan=water?8.881:size-.719;
  const h=water?y+2.422:peak?12.63:1.11;
  let ramp;
  const group=kit.landmark(x,y,z,yaw,width*.86,peak?'garden-peak':'garden-pavilion',detail=>{
    const m=joinery(true),{box}=m;
    if(water)ramp=landing(m,water,h);
    else{
      box(0x726a5d,0,-h*.5-.214,0,width-.41,h-.241,width-.41,STONE);
      box(0xa09986,0,-.277,0,width-.113,.21,width-.113,STONE);
      box(0xaca18b,0,-.096,0,width,.192,width,PAVING);
      if(peak){
        for(let i=0;i<4;i++)box(0x766f64,0,-.951-2.438*i,0,width-.1,.162,width-.1,STONE);
      }
    }
    weiqi(m,postSpan*.283);
    const plan=pavilionFrame(m,detail,{size:postSpan,stories,green,label:label??water?.label});
    return {geometry:m.finish(),site:m.site,plan};
  });
  registerWalkablePlatform(group,{width,depth:width,topY:0,baseY:-h,exact:true});
  if(ramp)registerWalkablePlatform(group,ramp);
  checks.push({name:'song-garden-pavilion-'+x+'-'+z,x,z,baseY:y-h});
  (kit.pavilions??=[]).push({x,y,z,width,water,ramp,group,at:postSpan*.283,label,schedule,yaw});
  return group;
}
