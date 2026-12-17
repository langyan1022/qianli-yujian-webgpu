import {joinery,signs,half,STONE,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform,registerWalkableRamp,STAIR_AUDIT_LOG} from '../walkable-surfaces.js';
import {pavementTop} from './creek-crossings.js';

const {max,min,abs,round,ceil,sin,cos,hypot}=Math;
const ivory=0xc7c1af, pale=0xbcb6a9,blue=0x948f83,overcast=0xaba597,deep=0x716d61;

export function terraceLayout({width,depth,doubleEave,tiers=2,terraceH}){
  const count=Math.max(2, tiers);
  const compact=!doubleEave&&width<=56;
  const margin=count>=3?(width>=70?5.2:4.2):(compact?2.8:3.8);
  const setback=count>=3?(width>=70?3:2.4):(compact?1.8:2.2);
  const triple=count>=3||width>=54;
  const span=triple?min(22,width*.30):min(10.5,width*.34);
  const upperZ=depth*.5+margin+.28;
  const run=max(terraceH/.499,(count-1)*setback+(count>=3?6.4:compact?3.4:4.8)-.28);
  return {count,margin,setback,triple,span,upperZ,run};
}

export function addStoneBalustradeSeg(m,detail,x,y,z,yaw,start,end,ornate,skipEnds){
  const len=end-start;
  if(len<.96)return;
  m.frame(x,y,z,yaw);detail.face(x,y,z,yaw);
  const {box}=m;
  const n=max(1,round(len/(ornate?3.464:3.142)));
  const centre=(start+end)*.5;
  box(overcast,centre,.102,0,len,.206,.379,STONE);
  if(!m.near){
    box(pale,centre,.298,0,len,.211,.201,STONE);
    box(ivory,centre,.977,0,len,.217,.248,STONE);
    for(let i=0;i<=n;i++)box(pale,start+i*len/n,.612,0,.323,1.224,.323,STONE);
    m.reset();
    return;
  }
  box(pale,centre,.285,0,len,.165,.191,STONE);
  box(blue,centre,.37,0,len,.062,.167,STONE);
  box(pale,centre,.894,0,len,.083,.189,STONE);
  box(ivory,centre,1.012,0,len,.164,.248,STONE);
  m.solid(centre,-.22,0,len,1.482,.355,'stone-rail');
  for(let i=0;i<=n;i++){
    const u=start+i*len/n;
    if(i<n)detail.add('fret',u+.5*len/n,.629,0,(len/n-.29)/2.94,1,1);
    if(skipEnds&&(i===0||i===n))continue;
    box(pale,u,.587,0,.313,1.175,.313,STONE);
    box(ivory,u,1.176,0,.378,.093,.377,STONE);
    detail.add('pierCap',u,1.213,0,.842);
    if(ornate&&i%2===0){
      box(blue,u,-.163,.398,.249,.221,.851,STONE);
      box(pale,u,-.117,.726,.313,.126,.447,STONE);
    }
  }
  m.reset();
}

function plinth(m,detail,spec,plan,entry){
  const {width,depth,terraceH}=spec;
  const {margin,setback,count,span}=plan;
  const {box}=m;
  for(let i=0;i<count;i++){
    const border=margin+(count-i-1)*setback,w=width+2*border,d=depth+2*border;
    const th=terraceH/count,base=i*th,y=base+th;
    const foot=i===0?2.2:.18;
    // Attached wings end at the face of the taller central terrace. Avoid
    // running their stone fills and inner rails through the shared wall.
    const joint=spec.joint?.[i]??0;
    const trim=joint?w*.5-abs(joint):0;
    const dx=-Math.sign(joint)*trim*.5;
    // Stack the courses rather than leaving full-width stone slabs inside
    // the cap. Short terraces get the same mouldings in lower relief.
    const k=min(1,th/.914);
    const course=(tint,a,b,lip,finish=STONE)=>box(tint,dx,(a+b)*.5,0,w-trim+lip,b-a,d+lip,finish);
    course(blue,base-foot,base+.207*k,.35);
    course(pale,base+.207*k,base+.302*k,.24);
    course(blue,base+.302*k,y-.374*k,-.238);
    course(overcast,y-.374*k,y-.221*k,.136);
    course(deep,y-.221*k,y-.155*k,.321);
    course(i===count-1?0xaca89c:0xbab4a6,y-.155*k,y,.56,PAVING);
    if(m.near)registerWalkablePlatform(entry,{x:dx,z:0,width:w-trim+.56,depth:d+.56,topY:y,baseY:base-foot,exact:true});
    const edgeX=w*.5-.196,edgeZ=d*.5-.196;
    for(let k=0;k<4;k++){
      const side=k%2===1,turn=k*half;
      const a=side?edgeZ:edgeX,b=side?edgeX:edgeZ;
      if(side&&joint*sin(turn)>0)continue;
      const join=joint*cos(turn);
      const left=join<0?join:-a,right=join>0?join:a;
      const splits=side?[[-a,a]]:[[left,-span*.5-.39],[span*.5+.39,right]];
      for(const [lo,hi] of splits){
        addStoneBalustradeSeg(m,detail,b*sin(turn),y,b*cos(turn),turn,lo,hi,count>2,side);
      }
      if(!m.near)continue;
      // Recessed waist panels and separate, slightly projecting corner stones.
      const reach=(side?w:d)*.5;
      m.frame(reach*sin(turn),base,reach*cos(turn),turn);
      const spacing=round(2*a/3.911);
      for(let j=0;j<spacing;j++){
        const u=a*((j+.5)*2/spacing-1);
        if(!side&&(u<left||u>right))continue;
        if(!side&&abs(u)<span/2-1.5)continue;
        box((j+i)%4===1?0x999488:0xa49e90,u,th*.5-.036*k,-.087,2*a/spacing-.026,th-.671*k,.133,STONE);
      }
      for(const f of signs)if(side||f*join<=0)box(pale,f*(a-.197),th*.5-.036*k,-.16,.928,th-.622*k,.519,STONE);
      m.reset();
    }
  }
}

function sideRail(m,detail,x,z,y,run,drop,inner){
  const pitch=Math.atan2(drop,run),length=hypot(run,drop),at=z+.5*run;
  const n=ceil(run/1.839);
  const {box}=m;
  const size=inner?.303:.381;
  box(overcast,x,y-drop*.5+.053,at,size,.283,length+.051,STONE,pitch);
  box(ivory,x,y-drop*.5+.19,at,size+.026,.062,length+.047,STONE,pitch);
  box(pale,x,y-drop*.5+.874,at,.156,.167,length+.079,STONE,pitch);
  for(let i=0;i<=n;i++){
    const h=y-drop*i/n,t=z+run*i/n,anchor=i===0||i===n;
    const r=anchor?.287:.181;
    box(pale,x,h+.552,t,r,.942,r,STONE);
    if(anchor){
      box(ivory,x,h+.996,t,.318,.082,.318,STONE);
      detail.add('pierCap',x,h+1.022,t,.72);
    }
    if(i<n)m.solid(x,h-drop/n-.174,t+run/(2*n),size,1.321+drop/n,run/n+.046,'stair-rail');
  }
}

function approach(m,detail,entry,spec,plan,side){
  const {x,z,terraceH:high,baseY}=spec;
  const {upperZ:top,triple,span}=plan;
  const court=side>0?spec.forecourt:(spec.rearCourt??spec.forecourt);
  const run=max(plan.run,Number.isFinite(court)?(high+baseY-court)/.499:0);
  const end=top+run;
  const yaw=spec.yaw??0;
  const apronY=pavementTop(x+side*end*sin(yaw),z+side*end*cos(yaw));
  // A dressed landing at a garden stair sits proud of both bare soil and
  // the extended palace pavement. Keep it off the raised axial paths.
  const gardenSlab=spec.role==='garden'&&apronY>0&&apronY<.17&&baseY>=3.3&&!Number.isFinite(court);
  const y=Number.isFinite(court)?court-baseY:apronY&&baseY>=3.3?3.4+apronY-baseY+(gardenSlab?.019:0):.02;
  const foot=min(y,0)-.21;
  const drop=high-y,stairs=ceil(drop/(m.near?.154:.48)),rise=drop/stairs,step=run/stairs;
  const mid=triple?span*.17:0;
  const shoulder=triple?mid+.492:0;
  const topAt=i=>high-rise*(i+.5);
  const pitch=Math.atan2(drop,run);
  const {box}=m;
  const turn=side>0?0:Math.PI;
  m.frame(0,0,0,turn);detail.face(0,0,0,turn);
  const slope=d=>high-drop*max(0,min(1,d/run));
  const width=triple?span*.5-shoulder:span;
  const slopeDeg=pitch*180/Math.PI;
  if(m.near&&STAIR_AUDIT_LOG.length<2500)STAIR_AUDIT_LOG.push({
    parentName:entry.name,drop,run,slopeDeg,stepCount:stairs,
  });
  // Extend under the nosing so a foot crossing it always has support.
  if(gardenSlab||!apronY&&(!Number.isFinite(court)||spec.groundLanding===side)){
    const depth=1.86,cz=end+depth*.5-.042;
    box(overcast,0,y-.118,cz,span+.948,.236,depth,PAVING);
    if(m.near)registerWalkablePlatform(entry,{width:span+.948,depth,z:side*cz,topY:y,baseY:y-.236,exact:true});
  }
  const apron=triple?mid+.178:0;
  if(triple){
    // The carved strip and the narrow bordering stones land flush at both ends.
    function slab(cx,w,colour,h){
      box(colour,cx,y+drop*.5-.5*h*cos(pitch),top+run*.5-.5*h*sin(pitch),
        w,h,hypot(run,drop),STONE,pitch);
    }
    // The central relief stone is fitted separately by palaceReliefs.
    if(!m.near)slab(0,2*mid,overcast,.327);
    for(const f of signs){
      slab(f*(mid+.089),.178,blue,.336);
      sideRail(m,detail,f*(apron+.157),top,high,run,drop,true);
    }
    for(let j=0;j<stairs;j+=3){
      const count=min(3,stairs-j);
      const height=max(.12,topAt(j+count-1)-.347);
      box(blue,0,height*.5-.104,top+step*(j+.5*count),shoulder*2-.109,height,step*count+.015,STONE);
    }
  }
  for(const s of signs)sideRail(m,detail,s*(span*.5+.184),top,high,run,drop,false);
  for(const f of triple?signs:[0]){
    const centre=f*(shoulder+width*.5);
    for(let j=0;j<stairs;j++){
      const h=topAt(j),v=top+step*(j+.5);
      box(j%4===1?overcast:pale,centre,(h+foot)*.5,v,width,h-foot,step+.012,PAVING);
      if(m.near)box(ivory,centre,h-.036,v+step*.5,width,.071,.039,STONE);
    }
  }
  m.reset();
  if(m.near)registerWalkableRamp(entry,{
    width:span,zStart:side*top,zEnd:side*end,yStart:high,yEnd:y,stepPad:0,
    treadHeight:(u,v)=>{
      const d=v*side-top;
      if(d<-.006||d>run+.01951||abs(u)>span*.5)return null;
      if(triple&&abs(u)<=shoulder)return slope(d);
      return topAt(max(0,min(stairs-1,Math.floor((d-.01951)/step))));
    },
  });
  return {top,end,side,high,low:y,mid,span,pitch,stairs};
}

export function palaceTerrace(spec,entry,detail){
  const plan=terraceLayout(spec);
  if(spec.joint)plan.span=min(plan.span,2*abs(spec.joint[0])-2.46);
  // A distant copy is visual only. It cannot register duplicate steps,
  // platform heights, decorative instances or collision audit records.
  const m=joinery(!!entry);
  plinth(m,detail,spec,plan,entry);
  const paths=signs.map(s=>approach(m,detail,entry,spec,plan,s));
  return {geometry:m.finish(),site:m.site,paths};
}
