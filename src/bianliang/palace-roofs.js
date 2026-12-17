import * as T from 'three/webgpu';
import {batch,rib,TILE_PITCH,TILE_RUN} from '../world/roof-carpentry.js';
import {PI,half,signs,PAINT,METAL} from '../world/landmark-joinery.js';

const {sin,cos,min,max,abs,hypot,round}=Math;
const gold=0xb18d55,lead=0x39423e;
const eye=new T.SphereGeometry(1,9,5);
const crown=new T.CylinderGeometry(.107,.141,.282,8);
const rim=0x29514a;

// Both ends touch the very same ridge points as the long sides. On a
// compound roof the lower roof is a skirt, open around the clerestory.
export function palaceSlope(w,d,h,innerW=0,innerD=0){
  const u=w*.5,v=d*.5;
  const upper=innerD===0;
  const a=upper?max(.68,u-v*.836):innerW*.5-.092;
  const b=upper?0:innerD*.5-.092;
  const up=min(2.14,h*.237);
  const pitch=(t,k)=>h*(1-t)**1.436+up*t**3.35*k+.124*k*(1-t)**4;
  const rise=(t,s)=>pitch(t,abs(s)**3.65);
  const x=t=>a+(u-a)*t,z=t=>b+(v-b)*t;
  function point(side,t,s){
    const reach=side?x(t):z(t),run=side?z(t):x(t);
    const flare=.214*t**3*abs(s)**5;
    return [s*(run+flare),rise(t,s),reach+flare];
  }
  return {upper,a,b,point};
}

function skin(m,g,color,tiles=false,finish=0){
  const geo=g.finish();
  m.surface(geo,color,tiles,1,finish);
  geo.dispose();
}

function sidePlane(m,p,side,h,width,depth,tile,glaze){
  const clay=batch(),trim=batch(),wood=batch(),lines=batch();
  const rows=m.near===false?4:p.upper?10:6,cols=m.near===false?8:side?12:20;
  const pt=(i,j)=>p.point(side,i/rows,2*j/cols-1);
  const first=pt(0,cols),end=pt(rows,cols);
  const reach=side?p.a:p.b;
  const spread=side?depth*.5:width*.5;
  const run=(side?width:depth)*.5-reach;
  clay.strip(rows,cols,(i,j)=>{
    const [x,y,z]=pt(i,j);
    return [x,y,z,x/(48*TILE_PITCH),hypot(z-reach,h-y)/(16*TILE_RUN)];
  },true);
  wood.strip(rows,cols,(i,j)=>{
    const [x,y,z]=pt(i,j);
    return [x,y-.226,z];
  });
  for(const [height,drop,forward,b] of [[.182,.047,.007,trim],[.071,.216,.01,lines],[.088,.279,-.022,wood]]){
    b.strip(1,cols,(i,j)=>{
      const [x,y,z]=pt(rows,j);
      return [x,y-drop-i*height,z+forward];
    },true);
  }
  const points=Array.from({length:rows+1},(_,i)=>pt(i,cols));
  // The next side contributes the other hip. Extend the projecting hip
  // rafter into a curved tail without a second, floating strip.
  const [x,y,z]=end;
  const dx=x-first[0],dz=z-first[2],len=hypot(dx,dz);
  points.push([x+.42*dx/len,y+.218,z+.42*dz/len],[x+.67*dx/len,y+.514,z+.67*dz/len]);
  rib(trim,points,p.upper?.237:.189,p.upper?.313:.261);
  const helm=points.at(-1);
  m.part(crown,gold,helm[0],helm[1]+.262,helm[2],1,1,1,0,0,0,METAL);
  // A pair of stepped verge bands in green glaze.
  for(const t of [1-.306/run,1-.746/run]){
    trim.strip(1,cols,(i,j)=>{
      const [x,y,z]=p.point(side,t+i*.116/run,j*2/cols-1);
      return [x,y+.079,z];
    },true);
  }
  skin(m,clay,tile,true);
  skin(m,wood,0x3f2922);
  skin(m,trim,glaze,false,PAINT);
  skin(m,lines,0x9d7442,false,PAINT);
  return spread;
}

function mouth(m,x,y,s,k,glaze){
  const body=batch();
  // A hollow, upswept tile termination. Thin ridges follow the narrowing
  // tail, with a dark mouth gripping the cap and a pair of inset eyes.
  const cross=[
    [-.71,-.146,.74,.43],[-.457,.288,.94,.472],[-.26,.771,.914,.427],
    [.073,1.037,.741,.383],[.283,1.47,.517,.316],[.392,1.914,.294,.259],
    [.334,2.286,.151,.199],[.204,2.598,.064,.144],[.075,2.731,.027,.048],
  ];
  const n=m.near===false?6:12;
  body.strip(cross.length-1,n,(i,j)=>{
    const [d,h,wide,r]=cross[i],a=j*2*PI/n;
    return [s*(x+k*(d+cos(a)*wide)),y+h*k,k*r*sin(a)];
  },s>0);
  skin(m,body,glaze,false,PAINT);
  if(m.near===false)return;
  for(const f of signs){
    for(let i=0;i<3;i++){
      const u=(i-.7)*.16;
      const trail=t=>[s*(x+k*(t[0]+u*t[2])),y+t[1]*k,f*(t[3]+.012)*k];
      for(let j=3;j<cross.length-1;j++)m.strut(trail(cross[j]),trail(cross[j+1]),.043*k,.064*k,i===1?0x587164:rim);
    }
    m.part(eye,lead,s*(x-.428*k),y+.834*k,f*.417*k,.241*k,.193*k,.093*k,0,0,0,PAINT);
    m.part(eye,gold,s*(x-.424*k),y+.855*k,f*.49*k,.134*k,.112*k,.061*k,0,0,0,METAL);
    for(let j=0;j<3;j++){
      const x0=s*(x-(.528+j*.166)*k);
      m.strut([x0,y+.823*k,f*.342*k],[x0-.33*k*s,y+.636*k,f*.325*k],.096*k,.097*k,glaze);
    }
  }
}

export function hippedRoof(m,details,y,w,d,h,tile,glaze,innerW=0,innerD=0){
  const p=palaceSlope(w,d,h,innerW,innerD);
  for(let k=0;k<4;k++){
    const yaw=k*half,side=k%2===1;
    m.frame(0,y,0,yaw);
    const length=sidePlane(m,p,side,h,w,d,tile,glaze)*2;
    if(m.near===false)continue;
    details.face(0,y,0,yaw);
    const n=round(length/(TILE_PITCH*1.24));
    for(let j=0;j<n;j++){
      const [x,dy,z]=p.point(side,1,2*(j+.5)/n-1);
      details.add('rafter',x,dy,z,1.127,1,1.73);
    }
    // The soffit follows the rising eaves, with a dark bevel at the joint.
    const stations=side?12:20;
    const pt=j=>p.point(side,1,2*j/stations-1);
    for(let j=0;j<stations;j++){
      const a=pt(j),b=pt(j+1);
      a[1]-=.213;b[1]-=.213;
      m.strut(a,b,.169,.217,0x76432d);
    }
  }
  m.reset();
  if(p.upper){
    const ridge=batch(),tips=Array.from({length:21},(_,i)=>{
      const [x,dy]=p.point(false,0,i/10-1);
      return [x,y+dy,0];
    });
    rib(ridge,tips,.389,.547);
    skin(m,ridge,glaze,false,PAINT);
    m.box(0x233f39,0,y+h+.212,0,p.a*2,.239,.761,PAINT);
    m.box(gold,0,y+h+.313,0,p.a*2,.041,.772,METAL);
    for(const s of signs)mouth(m,p.a,y+h+.037,s,min(1.21,max(.714,h*.146)),glaze);
  }
}
