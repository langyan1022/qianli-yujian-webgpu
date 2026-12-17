import * as T from 'three/webgpu';
import {deskOffset} from './manuscript.js';
import {PI,half,signs,gum,ink,brass,METAL,CLOTH,LIGHT,PAINT} from '../world/landmark-joinery.js';

const {sin,cos}=Math;
const elm=0x6c3b22,dark=0x41291e,lacquer=0x72291c;
const paper=0xcdba8d,wraps=[0x464748,0x2d4949,0x633a24,0x273846,0xaa8d57,0x6b3c31];
const porcelain=[0x739588,0x547c76,0x99a798,0xbcad8c],copper=0x8e6844;
const cylinder=new T.CylinderGeometry(1,1,1,10);
const dowel=new T.CylinderGeometry(1,1,1,7);
const sphere=new T.SphereGeometry(1,8,6);
const lathe=pts=>new T.LatheGeometry(pts.map(([x,y])=>new T.Vector2(x,y)),12);
const cup=lathe([[0,.017],[.092,.014],[.141,.097],[.176,.162],[.156,.161],[.119,.091],[.061,.025],[0,.027]]);
const urn=lathe([[0,0],[.107,0],[.114,.024],[.097,.056],[.183,.279],[.17,.357],
  [.092,.412],[.068,.497],[.086,.518],[.094,.534],[.074,.541],[.047,.479],[.038,.387],[0,.356]]);

export function footed(m,x,z,y,w,d,h,table=false,solid=true,kneehole=false){
  const {box}=m;
  const t=table?.109:.084;
  box(gum,x,y+h-.058,z,w,.116,d);
  box(dark,x,y+h-.114,z,w-.039,.041,d-.033);
  box(elm,x,y+h-.013,z,w-.114,.041,d-.121);
  for(const a of signs){
    const u=x+a*(w*.5-.118);
    box(dark,u,y+.189,z,t,.076,d-.203);
    box(elm,u,y+h-.171,z,t,.129,d-.209);
    const v=z+a*(d*.5-.109);
    if(kneehole&&(a<0||kneehole==='both')){
      for(const b of signs)box(gum,x+b*(w*.25+.147),y+h-.178,v,w*.5-.504,.137,t);
    }else box(gum,x,y+h-.178,v,w-.209,.137,t);
    for(const b of signs){
      const l=x+b*(w*.5-.121);
      box(dark,l,y+h*.497,v,t,h*.994,t);
      box(ink,l,y+.038,v,t*1.176,.076,t*1.176);
      box(copper,l,y+.089,v,t*1.07,.019,t*1.069,METAL);
      if(table)m.strut([l,y+h-.367,v],[l-b*.307,y+h-.218,v],.065,.061,gum);
    }
  }
  if(solid)m.solid(x,y,z,w,h+.016,d,'furniture');
}

export function scroll(m,x,y,z,length,turn=0,color=paper){
  const {part}=m;
  part(dowel,color,x,y,z,.059,length,.059,half,turn,0,CLOTH);
  part(dowel,dark,x,y,z,.022,length+.121,.022,half,turn);
  part(cylinder,lacquer,x,y,z,.064,.048,.064,half,turn);
}

function folios(m,x,y,z,seed,w=.431){
  for(let i=0;i<3;i++){
    const shade=wraps[(seed+i)%wraps.length],u=x+.021*sin(i+seed);
    const a=y+i*.086;
    m.box(paper,u,a+.043,z,w,.063,.333,CLOTH);
    m.box(shade,u,a+.078,z,w+.019,.017,.354,CLOTH);
    m.box(shade,u,a+.01,z,w+.017,.017,.352,CLOTH);
    m.box(shade,u-w*.5,a+.045,z,.033,.064,.355,CLOTH);
  }
  m.box(0xc7b084,x-.018,y+.264,z-.034,w*.713,.008,.073,CLOTH);
}

export function shelf(m,x,y,z,w,seed,jars=false){
  const {box,part}=m;
  const h=jars?2.28:2.824,n=jars?3:4;
  box(ink,x,y+.113,z,w+.119,.226,.645);
  box(elm,x,y+.674,z,w,1.028,.539);
  box(ink,x,y+1.173,z,w+.164,.103,.744);
  box(dark,x,y+h-.052,z,w+.164,.115,.711);
  box(gum,x,y+h+.043,z,w+.276,.091,.766);
  box(0x35241d,x,y+(h+1.14)*.5,z-.235,w,h-1.14,.083);
  const bay=w/n;
  for(let i=0;i<=n;i++){
    const u=x-w*.5+i*bay;
    box(gum,u,y+h*.5,z,.082,h,.62);
    if(i===n)continue;
    const c=u+bay*.5,a=(i+seed)%6;
    box(dark,c,y+.662,z+.273,bay-.107,.844,.046);
    box(gum,c,y+.663,z+.297,bay-.182,.749,.047);
    box(0x69341e,c,y+.663,z+.333,bay*.706,.621,.031);
    part(cylinder,copper,c+.171,y+.824,z+.355,.056,.029,.056,half,0,0,METAL);
    if(jars){
      for(let j=0;j<3;j++){
        const k=.842+.369*sin(1.3984*(i*3+j+seed));
        part(urn,porcelain[(a+j)%4],c+(j-1)*bay*.287,y+1.229,z,.854,k,.842,0,0,0,PAINT);
      }
      continue;
    }
    // Alternate bound volumes, wrapped archives with paper title slips
    // and rolled scrolls. Leave a few cubbies empty for the librarians.
    for(let j=0;j<3;j++){
      const t=y+1.226+j*.493;
      if(j)box(elm,c,t-.041,z,bay,.076,.596);
      if(j===1&&a===0)continue;
      if((a+j)%4===1){
        for(let q=0;q<5;q++)scroll(m,c+(q-2)*.136,t+.061,z,.414,0,q%2?0xb38e5c:paper);
      }else if(a===3||j===0){
        const l=bay*.697;
        box(wraps[(a+j)%6],c,t+.185,z,l,.372,.448,CLOTH);
        box(paper,c-.083,t+.221,z+.231,l*.423,.113,.019,CLOTH);
        box(0x4e3126,c+l*.304,t+.185,z,.059,.381,.462,CLOTH);
      }else folios(m,c,t,z,a,bay*.647);
    }
  }
  m.solid(x,y,z,w+.147,h+.088,.713,'cabinet');
}

export function writing(m,x,y,z,seed){
  const {box,part}=m;
  // Open scroll, overlapping ink stone and its well, brush stand.
  box(0x464035,x,y+.011,z,1.166,.014,.756,CLOTH);
  box(paper,x,y+.022,z,.992,.016,.628,CLOTH);
  for(const s of signs)scroll(m,x+s*.497,y+.077,z,.624);
  part(cylinder,0x372e29,x+.761,y+.057,z,.124,.087,.19);
  part(cylinder,0x1c1811,x+.761,y+.101,z+.028,.089,.018,.107);
  part(cylinder,0x754524,x+.871,y+.169,z-.293,.088,.302,.088);
  for(let i=-1;i<=1;i++){
    const u=x+.871+.057*i;
    part(dowel,brass,u,y+.337,z-.283,.013,.46,.013,.062,0,-.199*i);
    part(dowel,ink,u+.051*i,y+.582,z-.271,.022,.095,.022,.062,0,-.199*i);
  }
  folios(m,x-.978,y+.012,z-.067,seed,.52);
}

export function tea(m,x,y,z,seed,guests=false){
  const {part}=m;
  const glaze=porcelain[seed%4];
  part(cylinder,0x4f2419,x,y+.044,z,.461,.057,.371);
  part(urn,glaze,x,y+.078,z,.791,.719,.79,0,0,0,PAINT);
  part(cylinder,copper,x,y+.466,z,.077,.025,.077,0,0,0,METAL);
  for(const s of signs)part(cup,glaze,x+s*.275,y+.078,z+.105,.68,.833,.68,0,0,0,PAINT);
  if(!guests)return;
  for(const s of signs){
    const u=x+s*.83;
    part(cup,0x8c9385,u,y+.021,z,1.564,.866,1.564,0,0,0,PAINT);
    for(let i=0;i<6;i++){
      part(sphere,i%2?0xb78632:0x9f5729,u+.122*sin(i*1.048),y+.151,z+.122*cos(i*1.048),.071,.073,.068);
    }
    part(sphere,0xc8873a,u,y+.229,z,.076,.073,.074);
  }
}

export function desk(m,x,y,z,seed,kind='ink'){
  const width=kind==='ink'?2.846:2.73,d=kind==='ink'?.974:1.116;
  footed(m,x,z,y,width,d,.848,true,true,kind==='ink');
  if(kind==='ink')writing(m,x,y+.847,z,seed);
  else tea(m,x,y+.847,z,seed,true);
  for(const s of kind==='ink'?[0]:signs){
    const u=x+s*.714;
    const seatZ=z-(kind==='ink'?deskOffset+.051:.991);
    footed(m,u,seatZ,y,.634,.517,.47);
    m.box(kind==='ink'?0x526052:lacquer,u,y+.495,seatZ,.572,.058,.453,CLOTH);
  }
}

export function lamp(m,x,y,z){
  const {part,box}=m;
  part(cylinder,ink,x,y+.047,z,.25,.104,.25);
  part(cylinder,copper,x,y+.149,z,.156,.239,.156,0,0,0,METAL);
  part(cylinder,dark,x,y+.724,z,.059,1.274,.059);
  part(cylinder,brass,x,y+1.274,z,.221,.057,.221,0,0,0,METAL);
  part(cylinder,0xf4bc68,x,y+1.542,z,.164,.522,.164,0,0,0,LIGHT);
  for(let k=0;k<6;k++){
    const a=k*PI/3;
    box(ink,x+.157*sin(a),y+1.54,z+.157*cos(a),.024,.521,.025);
  }
  part(cylinder,copper,x,y+1.812,z,.218,.061,.218,0,0,0,METAL);
  part(sphere,brass,x,y+1.874,z,.061,.109,.061,0,0,0,METAL);
  m.solid(x,y,z,.431,1.83,.431,'lamp');
  m.site.lights.push([x,y+1.521,z,.295]);
}
