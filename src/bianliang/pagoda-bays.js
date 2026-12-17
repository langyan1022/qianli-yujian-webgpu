import * as T from 'three/webgpu';
import {PI,signs,STONE,PAINT,METAL,ink} from '../world/landmark-joinery.js';
import {batch} from '../world/roof-carpentry.js';

const {sin,cos,sqrt,acos}=Math;
const shaft=new T.CylinderGeometry(.892,1,1,10);
const drum=new T.CylinderGeometry(1,1,1,10);
const wallDepth=.982;
export const innerFace=p=>p.radius-wallDepth;

// The intrados of each arched opening has depth. The lower entrance
// continues through to the chamber, the windows end in recessed screens.
function archedOpening(m,p,level,passage){
  const {radius:r,doorway,spring:y,unit:u,i}=level;
  const a=.5*doorway;
  const d=passage?wallDepth:i?.432*u:.634;
  const sill=i?.211*u:.071;
  const w=(i?.242:.381)*u;
  const h=y*.5;
  const recess=r-d;
  const lining=batch(),frame=batch();
  const sample=(j,radius,z)=>{
    const t=acos(1-j/9);
    return [radius*cos(t),y+radius*sin(t),z];
  };
  lining.strip(1,18,(k,j)=>sample(j,a,recess+k*d),true);
  frame.strip(1,18,(k,j)=>sample(j,a+w*k,r+.016),true);
  for(const side of signs){
    m.box(p.beam,side*(a+w*.5),h,r-d*.5,w,y,d+.025,STONE);
    m.box(p.post,side*(a+w*.523),h,r+.077,w*1.144,y,.174*u,STONE);
    m.box(p.arch,side*(a+w*.519),h,r+.139,w*.819,y,.118*u,STONE);
    for(const k of [0,1]){
      m.box(p.beam,side*(a+w*.541),.132*u+k*(y-.177*u),r+.098,w*1.447,.282*u,.379*u,STONE);
      m.box(p.arch,side*(a+w*.541),.295*u+k*(y-.233*u),r+.146,w*1.468,.08*u,.398*u,STONE);
    }
  }
  m.surface(lining.finish(),p.beam,false,.824,STONE);
  m.surface(frame.finish(),p.post,false,.557,STONE);
  // Joint gaps stop at the underlying masonry.
  const n=i?11:19;
  const blocks=batch();
  for(let j=0;j<n;j++){
    const keystone=j===(n-1)/2;
    const depth=(keystone?.294:.196+.011*(j%3))*u;
    const profile=[[0,.009],[0,depth],[w*(keystone?1.32:1),depth],[w*(keystone?1.32:1),.009]];
    const pt=(k,b)=>{
      const t=PI*(j+.024+.952*b)/n;
      const [dr,z]=profile[k];
      return [(a+dr)*cos(t),y+(a+dr)*sin(t),r+z];
    };
    blocks.strip(3,1,(k,b)=>pt(k,b),true);
    if(!i)for(const end of [0,1])blocks.strip(1,1,(k,b)=>pt(3*k+b*(1-2*k),end),!end);
  }
  m.surface(blocks.finish(),p.arch,false,1,STONE);
  if(passage){
    // No threshold across the route. A dark reveal frames the interior.
    for(const side of signs)m.box(ink,side*(a+.099),h,recess,.246,y,.143);
    return;
  }
  const dark=batch();
  dark.strip(1,18,(k,j)=>{
    const [x,t]=sample(j,a,recess);
    return [x,k?t:y,recess];
  },true);
  m.surface(dark.finish(),0x261b16,false,1,PAINT);
  m.box(ink,0,h,recess,doorway+.041,y,.057,PAINT);
  m.screen(0,h+sill*.5,recess+.073,doorway-.053,y-sill,i?0x453829:0x6d3620,.064*u);
  for(let k=-2;k<=2;k++){
    const x=k*a/3,t=sqrt(a*a-x*x);
    m.box(p.post,x,y+t*.5,recess+.103,.058*u,t,.083*u);
  }
  if(!i){
    for(const side of signs){
      m.box(p.beam,side*a*.5,y*.55,recess+.128,a-.184,y*.76,.068,PAINT);
      for(let k=0;k<3;k++)m.box(p.post,side*a*.5,y*(.173+k*.379),recess+.156,a-.072,.142,.138);
      m.part(drum,p.bronze,side*.212,y*.462,recess+.209,.076,.132,.076,PI/2,0,0,METAL);
    }
  }
  m.box(p.beam,0,sill*.5,r-.47*d,doorway+.03,sill,d+.147,STONE);
}

export function bay(m,skin,p,level,angle,index){
  const {i,y,radius:r,halfWidth:w,unit:u,eave:h}=level;
  const opening=(index+i)%2===0;
  const door=i===0&&index===0;
  skin.face(angle,level,r,opening);
  if(!i)skin.face(angle,level,innerFace(p),door,true);
  m.frame(0,y,0,angle);
  if(opening)archedOpening(m,p,level,door);
  const postR=(p.sides===8?.281:.387)*u;
  m.part(shaft,p.post,w,h*.5,r,postR,h,postR,0,0,0,STONE);
  for(const k of [.142,.355,h/u-1.723]){
    const s=postR*(k>.2?1.179:1.41);
    m.part(drum,p.arch,w,k*u,r,s,.167*u,s,0,0,0,STONE);
  }
  if(door){
    for(const side of signs){
      const sideW=w-.5*level.doorway;
      m.box(p.beam,side*(w-.5*sideW),.167,r,sideW,.334,.542,STONE);
    }
  }else{
    m.box(p.beam,0,.157*u,r,2*w,.314*u,.533*u,STONE);
    m.box(p.arch,0,.354*u,r,2*w,.083*u,.341*u,STONE);
  }
}
