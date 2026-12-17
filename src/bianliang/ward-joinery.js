import * as THREE from 'three/webgpu';
import { architecturalMesh } from './ward-mesh.js';
import { wardRoofPlan } from './ward-roofs.js';

const half=Math.PI*.5, sides=[-1,1];
const timber=0x69402b,heart=0x4b3023,ink=0x302520,trim=0x815439;
const jade=0x45534a,stone=0x77766d;
const paper=[0xc9b390,0x675e50,0xa79b80,0xb79970,0x575448,0xa59778];
const plug=new THREE.CylinderGeometry(1,1,1,9);

function frameAt(mesh,house,offset,turn){
  const a=house.rotY+turn;
  mesh.frame(house.x+Math.sin(a)*offset,0,house.z+Math.cos(a)*offset,a);
}

// Let the tall panels share a sill and split transom. Preserve the true
// thickness of the stiles where an oblique camera sees along the street.
function windowBank(m,close,x,y,w,h,panels,pick,shelf){
  const gap=.066;
  const bay=w/panels;
  m.box(heart,x,y,.031,w+.142,h+.159,.091);
  for(let i=0;i<panels;i++){
    const u=x+(i+.5)*bay-w*.5;
    const bars=Math.max(5,2*Math.round((bay-gap)/.245));
    m.panel(paper[pick%paper.length],u,y,.087,bay-gap,h,.031,bars);
    if(i)m.box(timber,u-bay*.5,y,.119,.059,h+.015,.083);
  }
  m.box(timber,x,y+.5*h+.046,.101,w+.27,.104,.162);
  m.box(trim,x,y-.5*h-.053,.115,w+.256,.095,.237);
  const lower=y-h*.5-.142;
  close.box(heart,x,lower,.103,w+.05,.095,.133);
  for(const sign of sides){
    const u=x+(w*.5+.032)*sign;
    close.box(heart,u,y,.106,.104,h+.112,.106);
    close.box(timber,u,lower-.071,.159,.103,.165,.238);
    close.strut([u,lower-.247,.047],[u,lower,.239],.061,.057,timber);
    if(shelf){
      const side=u+sign*.17;
      close.box(timber,side,y,.086,.248,h+.021,.074);
      for(let j=0;j<4;j++)close.box(j%2?trim:heart,side+(j-1.5)*.054,y,.136,.045,h-.025,.029);
      for(const a of sides)close.box(ink,side,y+a*h*.346,.152,.259,.043,.039);
    }
  }
}

function raisedRail(m,x,y,w,bays){
  const top=y+.61;
  m.box(heart,x,y-.037,.294,w+.235,.118,.576);
  m.box(trim,x,top,.537,w+.19,.091,.104);
  m.box(timber,x,y+.162,.537,w,.072,.064);
  for(let i=0;i<=bays;i++){
    const u=x+(i/bays-.5)*w;
    m.box(heart,u,y+.321,.537,.094,.779,.098);
    m.box(trim,u,top+.097,.537,.124,.06,.124);
    m.strut([u,y-.43,.074],[u,y-.093,.501],.109,.104,timber);
    if(i===bays)continue;
    const gap=w/bays;
    for(let k=1;k<6;k++)m.box(timber,u+gap*k/6,y+.389,.537,.043,.412,.043);
    m.box(jade,u+gap/2,y+.401,.571,gap-.1,.041,.039);
  }
}

// Flank walls have stone plinths. A workshop has high ventilation lights
// while an upper dwelling opens through shuttered, divided windows.
function sideWall(m,close,h,id){
  const w=h.d;
  const n=w>=7.85?2:1;
  const base=h.thatch?.481:.621;
  m.box(stone,0,(base+.257)*.5,.032,w-.081,base-.252,.081);
  m.box(0x544e45,0,base,.09,w+.101,.084,.166);
  for(const s of sides){
    const u=s*w*(n===1?.297:.394);
    m.box(h.thatch?timber:heart,u,h.eave*.5+.21,.034,.145,h.eave-.366,.142);
    close.box(0x737066,u,base-.021,.076,.235,.29,.221);
    close.strut([u,h.eave-.842,.102],[u-s*.61,h.eave-.226,.102],.091,.101,timber);
  }
  if(n===2)m.box(heart,0,h.eave*.5+.21,.026,.171,h.eave-.366,.147);
  for(let f=0;f<h.stories;f++){
    const y=f?5.11+3.093*(f-1):h.thatch?1.772:1.936;
    const top=f?y+1.011:h.thatch?2.623:2.906;
    const moss=f?jade:heart;
    m.box(moss,0,top,.063,w+.01,.129,.143);
    const width=w/n;
    const narrow=!f&&id%3===0;
    const widthOfLight=Math.min(narrow?1.24:2.317,width*(h.thatch?.256:.432));
    for(let i=0;i<n;i++){
      const x=(i+.5-n*.5)*width*(n===1?1:.83);
      const height=h.thatch||narrow?.767:f?1.154:.964;
      windowBank(m,close,x,y,widthOfLight,height,narrow||h.thatch?1:2,
        id+f*4+i,!narrow&&!h.thatch&&width>4.64&&((id+f)%2===0));
      if(!h.thatch&&!narrow&&f&&n===1&&(id+f)%3===0)
        raisedRail(close,x,y-.765,widthOfLight+.217,2);
    }
  }
}

function streetFace(m,close,h,id,front,overhang){
  const w=h.w,door=Math.min(3.4,w*.357);
  const height=h.thatch?2.138:2.481;
  m.box(heart,0,height+.035,.068,door+.446,.176,.196);
  for(const s of sides){
    const u=(door+.231)*.5*s;
    m.box(heart,u,.5*height+.151,.071,.153,height-.177,.189);
    if(w>=5.5&&!h.thatch){
      const span=(w-door)*.5-.853;
      if(span>1.103){
        const bank=Math.min(span-.29,4.851);
        windowBank(m,close,(u+s*(w*.5-.39))*.5,1.884,bank,1.304,Math.ceil(bank/1.423),
          id+(s>0?2:0),false);
      }
    }
  }
  if(!h.thatch&&w>5.51){
    m.panel(paper[(id+2)%6],0,2.799,.074,door-.042,.373,.047,Math.round(door*7));
    m.box(heart,0,3.054,.071,w+.063,.138,.137);
    for(const s of sides)m.box(heart,(door+.101)*s*.5,2.794,.067,.123,.534,.144);
  }
  for(let f=1;f<h.stories;f++){
    const y=5.103+(f-1)*3.093;
    const bays=w>=14.4?5:w>=6.96?3:2;
    const gap=(w-.834)/bays;
    for(let j=0;j<bays;j++){
      const u=(j+.5-bays*.5)*gap;
      const rail=front&&overhang>.604&&j===Math.floor(bays*.5)&&w>=7.23&&f===1;
      const size=gap-.475;
      windowBank(m,close,u,y,size,1.224,Math.max(1,Math.round(size/1.084)),
        id+f*3+(j===1?2:0),false);
      if(rail)raisedRail(close,u,y-.805,size+.251,Math.max(2,Math.ceil(size/1.084)));
      if(j)m.box(heart,u-gap*.5,y,.059,.174,2.629,.192);
    }
    m.box(timber,0,y+.926,.067,w,.124,.144);
    m.box(heart,0,y-.983,.065,w,.114,.155);
  }
  if(h.withAwning&&front){
    const span=w*.84;
    // Lower edge of the tent sheet, with triangular cantilevers.
    close.box(heart,0,2.371,2.019,span+.2,.103,.097);
    for(const s of sides){
      const x=w*.4*s;
      close.box(0x777162,x,.432,2.017,.213,.308,.213);
      close.strut([x,1.845,2.02],[x-s*.485,2.373,2.02],.087,.071,timber);
      close.strut([x,2.023,2.02],[x,2.596,1.273],.092,.091,timber);
    }
  }
}

function timberGable(m,close,h,plan){
  const {profile:p,yaw}=plan;
  for(const s of sides){
    const a=yaw+(s<0?Math.PI:0);
    for(const mesh of [m,close])mesh.frame(h.x+Math.sin(a)*p.inset,h.eave,h.z+Math.cos(a)*p.inset,a);
    const z=p.inset/p.half;
    const top=p.low(0,z)[1];
    m.box(heart,0,-.008,.071,p.run*1.691,.156,.168);
    m.box(timber,0,top*.48,.091,.148,top,.114);
    for(let i=-4;i<=4;i++){
      const u=i*.19;
      const [x,y]=p.low(u,z);
      if(y<.06)continue;
      if(i)m.box(timber,x,y*.48,.055,.094,y,.11);
      close.part(plug,heart,x,y-.013,.152,.087,.371,.087,half);
      close.part(plug,trim,x,y-.013,.344,.066,.021,.066,half);
    }
    for(const sign of sides){
      for(let i=0;i<8;i++){
        const a=p.low(sign*.106*i,z),b=p.low(sign*.106*(i+1),z);
        close.strut([a[0],a[1]-.038,.156],[b[0],b[1]-.038,.156],.089,.106,heart);
      }
      close.strut([sign*p.run*.373,.064,.107],[0,top*.558,.107],.083,.066,timber);
    }
  }
}

export function wardJoinery(houses){
  const frame=architecturalMesh(),close=architecturalMesh();
  for(const [k,h] of houses.entries()){
    const plan=wardRoofPlan(h,houses);
    for(const s of sides){
      const id=k*3+(s>0?0:1)+h.stories;
      for(const mesh of [frame,close])frameAt(mesh,h,h.w*.5,s*half);
      sideWall(frame,close,h,id);
      for(const mesh of [frame,close])frameAt(mesh,h,h.d*.5,s>0?0:Math.PI);
      streetFace(frame,close,h,id,s>0,plan.pz);
    }
    if(plan.gable)timberGable(frame,close,h,plan);
  }
  return {frame:frame.finish(),fittings:close.finish()};
}
