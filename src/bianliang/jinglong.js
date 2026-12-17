import {joinery,ink,gum,brass,half,signs,PAINT,METAL,STONE,LIME,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform,registerWalkableRamp} from '../walkable-surfaces.js';
import {abutments,crossing as b,deckLevel,stairPlan} from './jinglong-deck.js';
import {hippedRoof} from './palace-roofs.js';

const {cos,sin,abs,ceil}=Math;
const red=0x8a3927, dark=0x552a20, jade=0x28524c, warm=0x894d32;
const ash=0x847d6c, edge=0xb0a389, shade=0x665d50;
function landingRoof(m,detail,central){
  const {box}=m;
  const y=central?deckLevel(0):b.top;
  const w=central?7.12:11.52, d=central?5.49:11.28;
  const h=central?4.517:5.078,top=h-1.17;
  const plan=central?{label:'景龍門復道'}:{};
  for(let i=0;i<4;i++){
    const side=i%2,angle=i*half,s=sin(angle),c=cos(angle);
    const len=side?d:w,z=(side?w:d)*.5;
    const x0=s*z,z0=c*z;
    m.frame(x0,y,z0,angle);
    detail.face(x0,y,z0,angle);
    const outer=central&&side?1:3;
    for(let j=0;j<=outer;j++){
      const u=(j/outer-.5)*len,span=len/outer;
      if(!side||j>0&&j<outer){
        m.post(u,0,0,top+.07,.224,red);
        detail.add('columnBase',u,0,0,.246);
      }
      detail.add('corbel',u,top,0,.526);
      if(j===outer)continue;
      const x=u+span*.5;
      detail.add('beam',x,top-.221,.169,(span-.292)/6,.545,.545);
      if(!side&&j!==1){
        const v=top-1.128;
        box(dark,x,top-.431,.212,.086,.126,1.176);
        detail.add('lantern',x,v,.694,.302);
        m.site.lights.push([x0+c*x+s*.694,y+v,z0-s*x+c*.694,.302]);
      }
    }
    box(red,0,top-.211,0,len+.458,.393,.318,PAINT);
    box(jade,0,top+.437,-.052,len+.554,.889,.36,PAINT);
    box(gum,0,top-.46,0,len+.395,.106,.427);
    box(dark,0,top+.939,.731,len+1.776,.174,.242);
    if(!side&&central){
      const vy=top-.342;
      box(ink,0,vy,.309,3.109,.944,.181);
      for(const k of signs){
        box(brass,0,vy+k*.39,.419,3.041,.062,.079,METAL);
        box(brass,k*1.454,vy,.42,.061,.823,.076,METAL);
        box(red,k*1.009,vy+.548,.271,.144,.412,.131,PAINT);
      }
      plan.board={localY:y+vy,localZ:z+.441,width:2.84,height:.72,reverse:true};
    }
  }
  m.reset();
  box(dark,0,y+h-.154,0,w+2.556,.311,d+2.617);
  for(let i=-3;i<=3;i++)box(jade,i*w/8,y+h-.392,0,.182,.229,d+.11,PAINT);
  m.solid(0,y+h-.436,0,w+2.553,3.52,d+2.602,'roof');
  hippedRoof(m,detail,y+h,w+4.092,d+4.094,central?2.551:3.829,0x364e4e,0x2c6257);
  return plan;
}

// Set the boards on five linked polygonal ribs. The ribs dive deeper into
// the abutments than the walking surface, with transverse ties at every bay.
function span(detail){
  const m=joinery(true),{box,strut}=m;
  const n=18,run=(b.half-b.flat)/8;
  const cuts=Array.from({length:n+1},(_,i)=>{
    const u=i-9;
    const x=u?Math.sign(u)*(b.flat+(abs(u)-1)*run):0;
    return {x,y:deckLevel(x),rib:deckLevel(x)-1.214-2.684*(x/b.half)**4};
  });
  for(let j=0;j<cuts.length;j++){
    const {x,y,rib}=cuts[j];
    box(dark,x,rib+.114,0,.331,.379,b.width+.493);
    box(0x713c29,x,y-.384,0,.32,.333,b.width+.437);
    for(const k of signs){
      const z=k*2.967;
      box(red,x,y+.288,z,.183,1.819,.181,PAINT);
      box(ink,x,y+1.159,z,.231,.107,.22);
      box(brass,x,y+1.242,z,.163,.106,.161,METAL);
      box(jade,x,y-.392,k*3.233,.379,.318,.234,PAINT);
      box(brass,x,y-.388,k*3.363,.159,.131,.053,METAL);
    }
    for(const z of [-2.74,0,2.74]){
      box(0x6f3423,x,(y+rib-.282)*.5,z,.292,y-rib-.278,.28);
    }
    if(j===n)break;
    const p=cuts[j+1],length=p.x-x,cx=x+length*.5,low=Math.min(y,p.y),high=Math.max(y,p.y);
    const joist=(z,h,w,d,c)=>strut([x,y+h,z],[p.x,p.y+h,z],w,d,c);
    for(const z of [-2.739,-1.41,0,1.41,2.739]){
      strut([x,rib,z],[p.x,p.rib,z],.577,.398,dark);
      joist(z,-.404,.454,.297,warm);
      if(abs(x)>10||abs(p.x)>10){
        const left=x<0;
        strut([x,left?rib:y-.392,z],[p.x,left?p.y-.392:p.rib,z],.212,.278,0x6b3626);
      }
    }
    const planks=ceil(length/.291);
    for(let i=0;i<planks;i++){
      const w=length/planks,u=x+w*i,v=u+w;
      strut([u-.003,deckLevel(u)-.092,0],[v+.003,deckLevel(v)-.092,0],.179,b.width,
        [0x996f4c,0x9f7957,0x906949,0x916b4c][(j*3+i)%4]);
    }
    m.solid(cx,low-.553,0,length,high-low+.54,b.width,'deck');
    m.site.blocks.at(-1).deck=true;
    for(const k of signs){
      const z=k*2.967;
      m.solid(cx,low-.12,z,length,high-low+1.29,.137,'rail');
      joist(k*3.04,-.251,.284,.181,red);
      joist(k*3.064,-.093,.064,.218,0x633622);
      joist(z,1.047,.113,.142,red);
      joist(z,.796,.091,.084,dark);
      joist(z,.183,.132,.121,red);
      const count=ceil(length/.337);
      for(let i=1;i<count;i++){
        const u=x+length*i/count;
        box(i%3?red:dark,u,deckLevel(u)+.478,z,.055,.572,.065,PAINT);
      }
    }
  }
  const plan=landingRoof(m,detail,true);
  return {geometry:m.finish(),site:m.site,plan};
}

function pier(m,a){
  const {box}=m,{width:w,depth:d,ground:y,sign,stair:u}=a;
  const base=b.top;
  const core=(h,top,over,c,finish=STONE)=>box(c,0,(top+h)*.5,0,w+over,top-h,d+over,finish);
  core(y-1,y+.71,.062,0x514f46);
  core(y+.71,y+1.213,-.094,shade);
  core(y+1.213,b.top-3.3,-.464,ash);
  core(b.top-3.3,base-.382,-.713,0xb59b76,LIME);
  core(base-3.514,base-3.233,-.289,0x97876d);
  core(base-3.22,base-2.917,-.403,dark);
  core(base-.594,base-.284,-.174,0x5a3225);
  core(base-.285,base-.094,.119,shade);
  core(base-.094,base-.008,0,0xa6947a,PAVING);
  // Stagger the exposed facing stones. Window panels are inset between
  // the beams below the floor of the open upper storey.
  for(let j=0;j<4;j++){
    const side=j%2,angle=half*j,v=(side?w:d)*.5,len=side?d:w;
    m.frame(v*sin(angle),0,v*cos(angle),angle);
    for(let i=0;i<6;i++){
      const h=(base-3.51-y-1.213)/6;
      for(let n=0;n<10;n++){
        const offset=(i%2)*.5;
        const x0=Math.max(0,(n-offset)/9),x1=Math.min(1,(n+1-offset)/9);
        if(x1<=x0)continue;
        box([0x787164,0x8e8472,0x877969][(i*7+n*5)%3],(x0+x1-1)*(len-.372)*.5,
          y+1.213+h*(i+.5),-.212,(x1-x0)*(len-.372)-.014,h-.017,.109,STONE);
      }
    }
    for(let i=0;i<=4;i++){
      const x=(i*.25-.5)*(len-.772);
      box(red,x,base-1.783,-.277,.259,2.596,.313,PAINT);
      m.bracket(x,base-.821,-.226,red,jade);
      if(i===4)continue;
      const p=x+(len-.772)/8;
      box(ink,p,base-1.809,-.312,2.227,1.434,.203);
      m.screen(p,base-1.789,-.167,1.942,1.141,0xa18558);
      box(jade,p,base-2.649,-.233,2.479,.155,.288,PAINT);
    }
    box(red,0,base-.728,-.078,len-.19,.206,.293,PAINT);
    const rail=(lo,hi)=>m.rail((lo+hi)*.5,base,-.158,hi-lo,red,1.032);
    if(j===0){
      rail(-len*.5,u-a.flight*.5);
      rail(u+a.flight*.5,len*.5);
    }else if((j===1&&sign<0)||(j===3&&sign>0)){
      rail(-len*.5,-2.962);
      rail(2.962,len*.5);
    }else rail(-len*.5,len*.5);
  }
  m.reset();
}

function stairs(m,a,st){
  const {box}=m,{flight:w,ground:floor,stair:x}=a;
  for(let i=0;i<st.cuts.length;i++){
    const {y,z,d}=st.cuts[i];
    const h=y-floor+.682,v=z+d*.5;
    box(i%3?ash:0x8a8271,x,y-h*.5-.085,v,w,h,d+.002,STONE);
    box(i%2?0xaa9f88:0x9e947f,x,y-.0595,v,w+.021,.119,d+.009,STONE);
    for(const f of signs){
      const u=x+f*w*.5;
      box(shade,u,y-h*.5,v,.31,h+.142,d+.009,STONE);
      m.solid(u,floor-.52,v,.236,h+.94,d+.004,'stair-cheek');
      const rest=d>a.tread+.1;
      const y0=y+(rest?0:st.rise*.5),y1=y+(rest?0:-st.rise*.5);
      const cap=(delta,h,w,c)=>m.strut([u,y0+delta,z],[u,y1+delta,z+d],w,h,c);
      cap(.133,.184,.373,edge);
      cap(.992,.117,.155,red);
      cap(.786,.066,.106,dark);
      cap(.343,.107,.146,red);
      const n=ceil(d/.377);
      for(let j=0;j<n;j++){
        const post=j===0&&((i%5===0||rest)||i===st.cuts.length-1);
        const v=z+d*j/n,level=y0+(y1-y0)*j/n;
        if(post){
          box(red,u,level+.687,v,.151,1.156,.15,PAINT);
          box(ink,u,level+1.188,v,.206,.08,.186);
          box(brass,u,level+1.263,v,.121,.094,.136,METAL);
        }else box(dark,u,level+.581,v,.053,.414,.062);
      }
    }
  }
}
function tower(kit,a){
  const st=stairPlan(a);
  const entry=kit.landmark(a.x,0,a.z,0,23.7,'jinglong-watch',detail=>{
    const m=joinery(true);
    pier(m,a);
    m.solid(0,a.ground-.681,0,a.width-.361,b.top-a.ground+.213,a.depth-.364,'plinth');
    stairs(m,a,st);
    landingRoof(m,detail,false);
    return {geometry:m.finish(),site:m.site};
  });
  registerWalkablePlatform(entry,{width:a.width,depth:a.depth,topY:b.top,exact:true,baseY:a.ground-.823});
  // A toe may reach the next flight while the heel still sits on the
  // landing. Every run shares the same tread lookup across those joints.
  function treadHeight(u,v){
    if(abs(u-a.stair)>a.flight*.5||v<a.depth*.5-.00001||v>st.end+.0045)return null;
    return st.cuts.find(t=>v<=t.z+t.d+.0045)?.y??a.ground;
  }
  for(const run of st.runs)registerWalkableRamp(entry,{
    x:a.stair,width:a.flight,zStart:run.start,zEnd:run.end,
    yStart:run.high,yEnd:run.low,stepPad:0,treadHeight,
  });
}
export function jinglong(kit){
  for(const a of abutments)tower(kit,a);
  kit.landmark(b.x,0,b.z,0,b.half+1,'jinglong-span',span);
}
