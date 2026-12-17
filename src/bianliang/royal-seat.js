import * as T from 'three/webgpu';
import {signs,PI,ink,brass,gum,PAINT,METAL,CLOTH,STONE} from '../world/landmark-joinery.js';
import {batch} from '../world/roof-carpentry.js';
import {footed,writing} from './court-cabinetry.js';

const {min,max,sin,cos}=Math;
const red=0x7d281c,vermilion=0x9b462c,elm=0x512616,honey=0xa27842,bronze=0x916034;
const orb=new T.SphereGeometry(1,10,6);
const ring=new T.TorusGeometry(1,.055,6,22);
const medallion=new T.CylinderGeometry(1,1,1,32);

export function carpet(m,x,z,w,d,tone){
  const {box}=m;
  box(tone,x,.018,z,w,.027,d,CLOTH);
  for(const s of signs){
    const u=x+s*(w*.5-.268);
    box(0x583526,u,.031,z,.358,.013,d-.095,CLOTH);
    for(const f of signs)box(0xb48c54,u+f*.132,.043,z,.029,.009,d-.244,CLOTH);
    const count=Math.max(1,Math.round((d-.167)/.394));
    for(let i=0;i<count;i++){
      const v=z+(d-.282)*((i+.5)/count-.5);
      box(i%2?0x985536:0xb68951,u,.043,v,.147,.009,.151,CLOTH,0,PI/4);
    }
  }
}

function silk(m,mesh,color){
  const geo=mesh.finish();
  m.surface(geo,color,false,1,CLOTH);
  geo.dispose();
}

export function canopy(m,z,h,w,d,tone,bed=false){
  const {box}=m;
  const drop=bed?.719:1;
  box(ink,0,h,z,w+.382,.184,d+.184);
  box(honey,0,h-.095,z,w+.237,.057,d+.192,METAL);
  box(tone,0,h-.156,z,w+.124,.124,d+.114,CLOTH);
  for(const s of signs){
    const x=s*w*.5;
    for(const f of signs){
      const v=z+f*d*.5;
      box(elm,x,h*.5,v,.162,h,.162);
      box(bronze,x,h-.313,v,.182,.229,.182,METAL);
      box(brass,x,.113,v,.195,.208,.195,METAL);
      m.part(orb,brass,x,h+.169,v,.081,.148,.081,0,0,0,METAL);
      m.solid(x,.004,v,.204,h,.204,'canopy-post');
    }
    const side=batch(),hem=batch();
    const point=(a,b)=>{
      const gather=sin(a*PI);
      return [s*(w*.5+.038+.039*cos(44*b)+.085*gather),h-.141-(h-.39)*a,
        z+d*(b-.5)-b*d*(bed?.25:.634)*gather];
    };
    side.strip(12,32,(i,j)=>point(i/12,j/32),s===1);
    hem.strip(12,1,(i,j)=>{
      const [x,y,b]=point(i/12,1-.024*j);
      return [x,y,b+.011];
    },s===-1);
    silk(m,side,tone);
    silk(m,hem,honey);
  }
  const valance=batch(),trim=batch();
  const curve=(x,t)=>[w*(x-.5),h-.139-drop*t*(.41+.391*sin(x*PI*3)**2+.028*sin(x*PI*36)),
    z+d*.5+.045+.049*cos(44*PI*x)+.101*t];
  valance.strip(6,108,(i,j)=>curve(j/108,i/6),true);
  trim.strip(1,108,(i,j)=>{
    const [x,y,v]=curve(j/108,.843+.1*i);
    return [x,y,v+.008];
  },true);
  silk(m,valance,tone);
  silk(m,trim,brass);
  m.solid(0,h-.92*drop-.173,z,w+.216,drop+.317,d+.209,'canopy-top');
}

function seat(m,z,y){
  const {box,part}=m;
  footed(m,0,z,y,1.741,1.124,.539,true,false);
  box(red,0,y+.614,z,1.58,.133,.986,CLOTH);
  box(elm,0,y+1.259,z-.471,1.467,1.631,.141,PAINT);
  box(honey,0,y+1.362,z-.384,1.28,1.277,.082,METAL);
  box(red,0,y+1.381,z-.334,1.189,1.184,.063,PAINT);
  part(ring,brass,0,y+1.427,z-.28,.486,.486,.422,0,0,0,METAL);
  part(medallion,bronze,0,y+1.427,z-.293,.233,.054,.233,PI/2,0,0,METAL);
  for(let j=0;j<12;j++){
    const a=j*PI/6;
    part(orb,honey,.324*sin(a),y+1.427+.324*cos(a),z-.266,.046,.11,.048,0,0,-a,METAL);
  }
  box(elm,0,y+2.094,z-.471,1.713,.148,.186);
  box(brass,0,y+2.006,z-.379,1.657,.055,.062,METAL);
  for(const s of signs){
    box(elm,s*.766,y+1.017,z,.122,.137,1.127);
    box(brass,s*.766,y+1.094,z+.059,.169,.032,1.132,METAL);
    for(const f of signs)box(gum,s*.766,y+.811,z+f*.413,.101,.476,.11);
    part(orb,brass,s*.766,y+1.043,z+.581,.094,.097,.097,0,0,0,METAL);
  }
  m.solid(0,y,z-.459,1.661,2.192,.206,'seat');
  m.solid(0,y,z,1.742,1.12,1.118,'seat');
}

// Use the same three slabs to render the rise and register the treads.
// The broad strips to either side of the seat are fully walkable.
export function royalSeat(m,p,v,set,picture,ceremonial){
  const {box}=m;
  const z=-v+4.467,width=ceremonial?13.604:11.73,depth=6.497;
  const tone=ceremonial?0x833021:0x304e4c;
  const count=ceremonial?4:3,rise=.147,y=count*rise;
  for(let j=0;j<count;j++){
    const w=width-.642*j,d=depth-.39*j,c=z-.195*j,t=j*rise;
    box(j%2?0x554331:0x685139,0,t+.062,c,w,.131,d,STONE);
    box(0x927352,0,t+.121,c,w+.037,.052,d+.02,STONE);
    m.floor(0,t+rise,c,w+.04,d+.02);
  }
  const back=z-depth*.5+.566;
  picture(0,y,back,ceremonial?11:9,ceremonial?4.383:3.556);
  seat(m,back+1.12,y);
  const deskZ=back+2.496;
  footed(m,0,deskZ,y,3.6,1.16,.93,true);
  writing(m,0,y+.934,deskZ,3);
  set.manuscript(0,y+.966,deskZ);
  box(tone,0,y+.517,deskZ+.553,2.936,.743,.086,CLOTH);
  for(const s of signs)box(brass,s*1.332,y+.517,deskZ+.606,.063,.724,.024,CLOTH);
  const h=min(p.wallH-1.4,ceremonial?6.81:5.27);
  canopy(m,back+2.202,h,ceremonial?9.55:7.653,3.41,tone);
  for(const s of signs){
    set.put('lamp',s*(ceremonial?4.174:3.13),y,deskZ+.417);
    const a=(width*.5-count*.33-.07)*s;
    for(const t of signs)box(elm,a,y+.477,z+t*1.953,.189,1.011,.188);
    box(vermilion,a,y+.926,z,.16,.137,4.189,PAINT);
    box(honey,a,y+.992,z,.196,.043,4.212,METAL);
    for(let j=-5;j<=5;j++)box(elm,a,y+.449,z+j*.323,.082,.861,.086);
    m.solid(a,y,z,.188,1.059,4.24,'rail');
  }
  const end=z+depth*.5-.056;
  const from=v+.44;
  carpet(m,0,(from+end)*.5,ceremonial?5.426:4.385,max(1,from-end),tone);
}
