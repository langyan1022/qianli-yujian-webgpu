import {joinery,signs,STONE,PAVING} from '../world/landmark-joinery.js';
import {batch} from '../world/roof-carpentry.js';
import {registerWalkableRamp} from '../walkable-surfaces.js';
import {scholarBridge as span,academy,archLevel} from './academy-water.js';

const soft=0xb6ae95,blue=0x839086,stone=0x989280,deep=0x675f52;
const voussoirs=[0xb9af99,0xabaa99,0xa99e88,0xb0a692,0xbeb39f,0xb6ac94];
const {abs,min,max,sin,cos,PI}=Math;
const edge=span.side,run=span.half,opening=7.153,drop=1.819;
const lower=v=>max(-.577,1.113-drop*(v/opening)**2);

// A continuous soffit sits behind the dressed arch stones. Neither
// the walking surface nor the outer spandrels are made from stepped boxes.
function vault(m){
  const n=96,top=batch(),under=batch(),face=batch();
  const along=i=>(i/n*2-1)*run;
  const strip=(b,fn,flip)=>b.strip(n,1,(i,j)=>fn(along(i),j),flip);
  strip(top,(z,j)=>[(j*2-1)*edge,archLevel(z)-.021,z],true);
  strip(under,(z,j)=>[(j*2-1)*edge,lower(z),z]);
  for(const s of signs){
    strip(face,(z,j)=>[edge*s,j?archLevel(z)-.021:lower(z),z],s<0);
  }
  m.surface(top.finish(),deep,false,1,STONE);
  m.surface(under.finish(),0x605f58,false,1,STONE);
  m.surface(face.finish(),0x8a887a,false,1,STONE);
  const cuts=31;
  for(let j=0;j<cuts;j++){
    const mid=(j+.5-cuts*.5)*2*run/cuts;
    const tangent=-2*span.rise*mid/(run*run);
    const len=2*run/cuts*Math.hypot(1,tangent);
    const y=archLevel(mid);
    m.box(j%4===0?0xb3aa95:0xbdb49e,0,y-.074,mid,edge*2+.331,.143,len-.009,PAVING,-Math.atan(tangent));
    for(const s of signs){
      const block=[0x827d6d,0x918671,0x888274,0x8f8b7d][j%4];
      m.box(block,s*edge,y-.188,mid,.103,.167,len-.02,STONE,-Math.atan(tangent));
    }
  }
}

function arch(m){
  // Each joint turns around the curve. The slightly proud keystone
  // covers the centre joint of the spandrels and carries a stone boss.
  const n=29;
  for(const f of signs){
    for(let i=0;i<n;i++){
      const delta=2.612/n,t=-1.306+(i+.5)*delta;
      const key=i===(n-1)/2,c=key?.423:.346;
      const section=batch();
      function at(j,k,x){
        const a=t+(j-.5)*(delta-.0026);
        const z=opening*sin(a);
        const tilt=Math.atan(2*drop*z/(opening*opening));
        return [x*f,lower(z)+k*c*cos(tilt)-.018,z+k*c*sin(tilt)];
      }
      section.strip(1,1,(u,v)=>at(u,v,edge+(key?.147:.079)),f<0);
      for(const k of [0,1])section.strip(1,1,(u,v)=>at(u,k,edge+v*(key?.147:.079)),k?f>0:f<0);
      m.surface(section.finish(),key?0xc0b59c:voussoirs[(i*5+2)%6],false,1,STONE);
    }
    const x=f*(edge+.153);
    for(const [w,d,color] of [[.059,.261,blue],[.076,.153,soft]]){
      m.box(color,x,1.307,0,w,d,d,STONE,PI/4);
    }
  }
}

function rail(m,detail,s){
  const bays=12,inc=run*2/bays,x=s*(edge-.074),limit=run-.073;
  for(let j=0;j<=bays;j++){
    const z=j*inc-run,y=archLevel(z);
    const post=min(limit,max(-limit,z));
    m.box(blue,x,y+.148,post,.417,.444,.451,STONE);
    m.box(soft,x,y+.564,post,.303,1.183,.311,STONE);
    for(const h of [.301,.951,1.073]){
      m.box(stone,x,y+h,post,.336,.061,.352,STONE);
    }
    detail.add('pierCap',x,y+1.102,post,.968);
    if(j===bays)continue;
    const next=archLevel(z+inc);
    const slope=(next-y)/inc,tilt=-Math.atan(slope),len=Math.hypot(inc,next-y);
    for(const [h,w,d,colour] of [[.116,.39,.231,stone],[.241,.306,.097,soft],
      [.801,.151,.121,blue],[.889,.207,.1,soft]]){
      m.box(colour,x,(y+next)*.5+h,z+.5*inc,w,d,len+.036,STONE,tilt);
    }
    for(let k=-1;k<=1;k++){
      const mid=inc*(.5+k*.214);
      const u=y+slope*mid+.526;
      m.box(stone,x,u,z+mid,.112,.531,.091,STONE);
      m.box(blue,x,u,z+mid,.144,.219,.219,STONE,PI/4);
      m.box(soft,x,u,z+mid,.157,.111,.111,STONE,PI/4);
    }
    // The low opening is too small for a pedestrian. Close the cheek
    // down to the pool bed, including the gaps behind the rail spindles.
    m.solid(x,-.531,z+inc*.5,.378,max(y,next)+1.634,inc+.009,'pan-rail');
  }
}

export function scholarBridge(kit){
  const entry=kit.landmark(academy.x,academy.floor,span.z,0,11.71,'pan-stone-arch',detail=>{
    const m=joinery(true);
    vault(m);
    arch(m);
    for(const f of signs)rail(m,detail,f);
    return {geometry:m.finish(),site:m.site};
  });
  registerWalkableRamp(entry,{width:2*edge,zStart:-run,zEnd:run,yStart:0,yEnd:0,stepPad:0,
    treadHeight(u,v){return abs(u)<=edge&&abs(v)<=run?archLevel(v):null;}});
  return entry;
}
