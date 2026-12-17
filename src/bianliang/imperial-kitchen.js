import * as T from 'three/webgpu';
import {joinery,signs,PI,half,gum,ink,brass,STONE,METAL,LIME,PAINT,LIGHT,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {nameBoard} from './palace-timber.js';
import {longRoof} from './court-walls.js';
import {shelf,footed,tea} from './court-cabinetry.js';
import {kitchen} from './meal-route.js';

const {sin,cos,sqrt}=Math;
const red=0x803524,pine=0x274945,charcoal=0x443e37,lead=0x4d4943;
const cylinder=new T.CylinderGeometry(1,1,1,18);
const rivet=new T.SphereGeometry(1,8,5);
const pot=new T.LatheGeometry([[0,0],[.19,0],[.243,.101],[.309,.32],[.317,.574],
  [.285,.69],[.17,.742],[.171,.792],[.137,.776],[.124,.751],[0,.694]]
  .map(a=>new T.Vector2(...a)),16);

function steamer(m,x,y,z){
  const {box,part}=m;
  for(let i=0;i<3;i++){
    const t=y+.087+i*.179;
    part(cylinder,0xac7840,x,t,z,.384,.17,.384);
    for(const s of signs)part(cylinder,0x7d532f,x,t+.058*s,z,.39,.017,.39);
    for(const s of signs)box(0x5c3e25,x+.382*s,t,z,.063,.062,.189);
  }
  part(cylinder,0x76522c,x,y+.551,z,.367,.064,.367);
  for(let i=-7;i<=7;i++){
    const t=i*.044;
    box(i%2?0x98723a:0xb08245,x+t,y+.594,z,.041,.022,2*sqrt(.115-t*t));
  }
  box(ink,x,y+.667,z,.086,.057,.269);
  for(const s of signs)box(ink,x,y+.628,z+s*.101,.067,.121,.051);
}

function stoves(m){
  const {box,part}=m;
  box(0x736550,5.574,.556,-1.319,5.82,1.162,2.133,STONE);
  box(lead,5.574,1.157,-1.319,5.92,.11,2.224,STONE);
  m.solid(5.574,0,-1.319,5.945,1.762,2.317,'stove');
  for(let i=0;i<3;i++){
    const x=3.637+i*1.936;
    box(0x2f241e,x,.461,-.231,1.182,.638,.071);
    for(const s of signs)box(charcoal,x+.623*s,.461,-.154,.142,.773,.18,STONE);
    box(charcoal,x,.822,-.141,1.357,.092,.206,STONE);
    for(let j=0;j<6;j++){
      part(rivet,j%2?0x8d3e24:0x4b2a20,x-.423+j*.166,.25+.037*sin(j),-.172,
        .128,.083,.073,0,0,0,j%2?LIGHT:PAINT);
    }
    part(cylinder,0x393832,x,1.247,-1.211,.571,.108,.571,0,0,0,METAL);
    if(i===1)part(pot,0x60432d,x,1.3,-1.211,.974,.836,.971);
    else steamer(m,x,1.307,-1.211);
  }
  // Smoke hood, flue and a rack of long handled ladles.
  box(lead,5.572,3.814,-1.482,6.112,.304,2.423,STONE);
  for(let j=0;j<3;j++){
    box(0x554638,5.573,4.082+j*.229,-1.532-j*.183,5.587-j*1.294,.231,2.349-j*.314,STONE);
  }
  box(ink,5.433,3.371,-.481,5.214,.086,.083);
  for(let j=0;j<5;j++){
    const x=3.537+j*.243;
    part(cylinder,gum,x,3.058,-.478,.025,.701,.025);
    part(rivet,0x775531,x,2.712,-.457,.117,.124,.048,0,0,0,METAL);
  }
}

function larder(m){
  shelf(m,-5.418,0,-3.316,4.937,3,true);
  shelf(m,-.126,0,-3.316,4.646,2,true);
  for(let j=0;j<4;j++){
    const x=-7.93+j*.734;
    m.part(pot,j%2?0x653f2b:0x49534d,x,0,-1.913,1,1,1);
    m.part(cylinder,0x8b3926,x,.786,-1.913,.228,.067,.228);
  }
  m.solid(-6.834,0,-1.913,2.91,.886,.684,'pantry');
  footed(m,0,0,0,3.684,1.282,.972,true);
  tea(m,-.503,.987,.032,1,true);
  steamer(m,1.281,.988,.034);
  footed(m,-5.546,1.128,0,4.579,1.365,.934,true);
  for(let i=0;i<3;i++){
    const x=-7.113+i*1.462;
    m.part(cylinder,0x795536,x,.993,1.15,.588,.112,.588);
    m.part(cylinder,0x533525,x,1.016,1.15,.54,.11,.54);
    for(let j=0;j<26;j++){
      const angle=j*2.3981,t=.088*sqrt(j);
      m.part(rivet,[0xb9852c,0x667843,0xa04629][i],x+t*sin(angle),1.309-.393*t,
        1.15+t*cos(angle),.118,.104,.121);
    }
  }
}

export function imperialKitchen(kit,baseY){
  const {x,z,width:w,depth:d}=kitchen;
  const h=4.523,e=5.946,y=baseY+.104;
  const plan={x,z,w,d,red,label:'御廚'};
  const entry=kit.landmark(x,y,z,0,13,'palace-kitchen',details=>{
    const m=joinery(true),{box}=m;
    // Keep the rough footing beneath courtyard level. The finished stone
    // course alone breaks the surface, flush with the walkable platform.
    box(0x6b6556,0,-.291,0,w+.95,.234,d+.956,STONE);
    box(0x9b8d78,0,-.087,0,w+1.114,.174,d+1.123,PAVING);
    box(0x403022,0,h+.251,0,w+.637,.147,d+.791);
    m.solid(0,h+.073,0,w+.817,4.164,d+.732,'roof');
    for(let k=0;k<4;k++){
      const angle=k*half,n=k%2?2:3,depth=k%2?w:d,span=k%2?d:w;
      const gap=span/n;
      const ox=sin(angle)*depth*.5,oz=cos(angle)*depth*.5;
      m.frame(ox,0,oz,angle);details.face(ox,0,oz,angle);
      box(red,0,h-.186,0,span+.387,.452,.368,PAINT);
      box(pine,0,h+.453,0,span+.367,.829,.345,PAINT);
      box(gum,0,h-.448,0,span+.499,.113,.439);
      box(gum,0,e-.629,.721,span+1.48,.148,.217);
      for(let i=0;i<=n;i++){
        const a=i*gap-span*.5;
        if(!(k%2&&(i===0||i===n))){
          m.post(a,0,0,h,.22,red);
          details.add('columnBase',a,0,0,.25);
          details.add('corbel',a,h,0,.666);
        }
        if(i===n)break;
        const mid=a+gap*.5;
        details.add('beam',mid,h-.187,.193,(gap-.372)/6,.654,.516);
        if(k){
          box(0xa2957d,mid,.218,0,gap,.521,.47,STONE);
          box(0xb69c78,mid,1.178,0,gap,1.433,.252,LIME);
          box(red,mid,1.841,0,gap,.17,.44,PAINT);
          m.screen(mid,2.959,0,gap-.361,2.143,0x987749);
          m.solid(mid,-.021,0,gap,h,.364,'wall');
        }else if(i===1){
          nameBoard(m,plan,0,h-.26,.283,2.571,1.139);
        }else{
          box(gum,mid,h-.471,.375,.097,.157,1.136);
          box(brass,mid,h-.563,.842,.179,.056,.121,METAL);
          details.add('lantern',mid,h-1.377,.842,.36);
          m.site.lights.push([mid,h-1.377,d*.5+.842,.36]);
        }
      }
    }
    m.reset();
    stoves(m);
    larder(m);
    longRoof(m,details,e,w+3.21,d+3.732,3.151);
    // The flue emerges on the back slope, safely clear of the ridge.
    box(charcoal,5.622,6.872,-2.359,1.309,5.193,1.099,STONE);
    box(0x695641,5.622,9.358,-2.359,1.681,.209,1.363,STONE);
    box(0x2e2720,5.622,9.464,-2.359,1.154,.066,.874);
    return {geometry:m.finish(),site:m.site,plan};
  });
  registerWalkablePlatform(entry,{width:w+1.114,depth:d+1.123,topY:0,baseY:-.421,exact:true});
  return entry;
}
