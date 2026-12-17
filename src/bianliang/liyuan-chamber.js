import * as T from 'three/webgpu';
import {half,PI,signs,gum,ink,cedar,brass,PAINT,CLOTH,METAL}
  from '../world/landmark-joinery.js';
import {registerWalkableRamp,registerWalkablePlatform} from '../walkable-surfaces.js';
import {mountPaintings} from './liyuan-silk.js';
import {swag,streamer,beadFringe} from './wine-drapery.js';
import {feastSetting,musicTable,dining} from './wine-tables.js';
import {hang} from './music-gate.js';
import {nameBoard} from './palace-timber.js';
import {hallRacks} from './music-plan.js';
import {chimeStand} from '../world/chime-stand.js';

const {cos,sin}=Math;
const pine=0x1e4c4a,blue=0x273a3b,teal=0x3c6256,red=0x853223,silk=0x982820;
const gold=0xc69d56,pale=0xd2b17b;
const bloom=new T.SphereGeometry(1,12,8);
const disc=new T.CylinderGeometry(1,1,1,64);
const eight=new T.CylinderGeometry(1,1,1,8);
const tube=new T.CylinderGeometry(1,1,1,14);
const band=new T.TorusGeometry(1,.015,5,64);

const planks=[0x835137,0x77442c,0x885035,0x784329,0x855039];
const rooms=[-17.72,-9.911,9.911,17.72];
// Leave a level transverse aisle between the audience rug and first
// riser. The back line stays against the folding screen.
const boards=.065,proscenium=-1.446,level=.636,step=.354;
const center=(proscenium-8.363)*.5;
const seats=signs.flatMap(s=>[
  [s*6.137,2.167],[s*7.572,6.097],[s*14.114,1.744],
]);

export const indoorStage={x:335,z:-38.5,floor:5+boards,top:5+boards+level,center,level,seats,proscenium,step};

function caisson(m,x,y,z,r){
  const {part}=m;
  m.frame(x,y,z);
  for(const [i,tone] of [red,pine,gold,blue,teal].entries()){
    const w=r*(1-i*.117);
    part(eight,tone,0,-.131*i,0,w,.168,w,0,PI/8,0,i===2?METAL:PAINT);
  }
  for(const [i,tone] of [0x49271d,silk,pine].entries()){
    const w=r*(.477-i*.066);
    part(disc,tone,0,-.618-i*.081,0,w,.125,w,0,0,0,PAINT);
    part(band,gold,0,-.682-i*.081,0,w,w,w,half,0,0,METAL);
  }
  for(let j=0;j<24;j++){
    const a=2*PI*j/24;
    part(bloom,j%2?gold:teal,.733*r*sin(a),-.361,.733*r*cos(a),
      .068*r,.081,.174*r,0,a,0,PAINT);
    part(bloom,j%2?red:pale,.25*r*sin(a),-.858,.25*r*cos(a),.033*r,.116,.088*r,0,a,0,PAINT);
    part(bloom,brass,.389*r*sin(a),-.818,.389*r*cos(a),.038,.034,.038,0,0,0,METAL);
  }
  part(bloom,gold,0,-.911,0,.146*r,.189,.146*r,0,0,0,METAL);
  m.reset();
}

function rafters(m,detail){
  const {box}=m,h=7.788;
  box(0x49291e,0,h+.222,0,47.123,.377,18.221);
  for(let j=-6;j<=6;j++){
    const z=j*1.478;
    box(j%3?ink:gum,0,h-.009,z,47.145,j%3?.177:.437,.123);
    if(j%3===0)box(j===0?red:pine,0,h-.292,z,47.11,.223,.369,PAINT);
  }
  for(let i=-15;i<=15;i++)box(ink,i*1.528,h-.017,0,.116,.186,17.992);
  for(const x of rooms){
    box(red,x,h-.295,0,.462,.543,18.116,PAINT);
    box(pine,x,h-.589,0,.513,.176,18.116,PAINT);
    box(gold,x,h-.693,0,.486,.042,18.116,PAINT);
    for(const s of signs){
      const z=s*5.152;
      m.post(x,z,0,7.279,.314,red);
      detail.add('columnBase',x,0,z,.337);
      for(const up of [6.411,6.663,6.929]){
        const w=.343+(up-6.403)*.338;
        box(pine,x,up,z,2*w,.151,2*w,PAINT);
        box(gold,x,up-.088,z,1.964*w,.041,1.946*w,METAL);
      }
      for(const f of signs)m.strut([x,6.29,z],[x+f*1.44,7.273,z],.186,.249,red);
    }
  }
  for(const s of signs){
    box(gum,0,6.542,s*8.516,46.689,.361,.396);
    for(const z of [-6.992,0,6.692]){
      hang(m,13.737*s,h-.132,z,.366,1.212);
      hang(m,20.338*s,h-.134,z,.287,1.024);
    }
    hang(m,4.236*s,h-.193,4.43,.397,1.171);
  }
  caisson(m,0,h-.226,3.432,3.327);
  caisson(m,0,h-.278,-4.314,3.039);
}

function curtain(m,s){
  const {box,part}=m;
  const x=s*8.288,z=proscenium-.594;
  m.post(x,z,level,5.832,.278,red);
  for(const h of [1.056,5.601]){
    part(tube,brass,x,h,z,.309,.084,.309,0,0,0,METAL);
    part(tube,ink,x,h+.117,z,.315,.117,.315);
  }
  // Gather two layers of damask around a cord, then release the folds
  // in a fan below the knot. The scallops are sewn into the cut edge.
  const cols=28,rows=32;
  const pos=[],uv=[],tri=[];
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
    const t=i/rows,p=j/cols,f=cos(PI*10*p-.486*t);
    const k=Math.abs(t-.645);
    const w=.389+3.114*k**.909;
    const u=7.563+(.535-1.439*k)+(p-.5)*w;
    pos.push(s*u,5.737-4.758*t-.13*f*t*t,z+.581+.128*f*w);
    uv.push(p,t);
    if(i&&j){
      const a=i*(cols+1)+j,b=a-cols-1;
      if(s>0)tri.push(b-1,a-1,b,b,a-1,a);else tri.push(b-1,b,a-1,b,a,a-1);
    }
  }
  const fabric=new T.BufferGeometry();
  fabric.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  fabric.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  fabric.setIndex(tri);fabric.computeVertexNormals();
  m.surface(fabric,silk,false,1,CLOTH);
  const reverse=fabric.clone().setIndex(tri.slice().reverse());reverse.computeVertexNormals();
  m.surface(reverse,0x70201c,false,1,CLOTH);
  box(brass,s*8.08,2.638,z+.636,.536,.135,.195,METAL);
  for(const f of signs){
    const u=s*8.081+f*.129;
    box(gold,u,2.414,z+.736,.023,.421,.024,CLOTH);
    part(tube,gold,u,2.108,z+.744,.048,.294,.067,0,0,0,CLOTH);
  }
  m.solid(x,0,z+.324,.946,6.107,1.033,'curtain');
}

function boardsAndStairs(m,picture,sign){
  const {box}=m;
  const depth=(proscenium-center)*2,width=17.712;
  box(ink,0,level*.5,center,width-.052,level-.006,depth-.052);
  m.solid(0,-.061,center,width-.076,level-.018,depth-.075,'music-stage');
  m.floor(0,level,center,width,depth);
  for(let j=0;j<26;j++){
    const z=center+depth*((j+.5)/26-.5);
    box(planks[j%5],0,level-.048,z,width,.096,depth/26-.007);
  }
  for(const h of [.061,.514]){
    box(red,0,h,proscenium,width+.031,.106,.088,PAINT);
    box(brass,0,h+.029,proscenium+.056,width+.042,.024,.024,METAL);
  }
  for(let j=-9;j<=9;j++){
    const x=.911*j;
    box(gum,x,.283,proscenium,.838,.315,.039);
    box(pine,x,.28,proscenium+.028,.673,.21,.023,PAINT);
    box(gold,x,.289,proscenium+.048,.108,.108,.026,METAL,0,0,PI*.25);
  }
  for(let i=0;i<3;i++){
    const y=level*(3-i)*.25,v=proscenium+(i+.5)*step;
    box(red,0,y*.5,v,4.44,y,step+.005);
    box(cedar,0,y-.033,v,4.473,.066,step+.026);
    box(gold,0,y-.065,v+step*.5,4.426,.029,.027,METAL);
    for(const f of signs)box(ink,f*2.208,y-.047,v,.061,.095,step+.038);
  }
  for(const f of signs){
    m.rail(f*5.428,level,proscenium-.125,5.828,red,.672);
    m.frame(f*8.596,level,center,half);
    m.rail(0,0,0,depth-.278,red,.71);
    m.reset();
    for(const z of [-2.723,-5.692]){
      box(ink,f*8.596,level+.377,z,.124,.893,.139);
      m.part(bloom,gold,f*8.596,level+.857,z,.093,.118,.093,0,0,0,METAL);
    }
    m.post(f*2.571,proscenium-.145,level,.917,.093,red);
    m.part(bloom,gold,f*2.571,level+.942,proscenium-.145,.102,.14,.099,0,0,0,METAL);
    m.strut([f*2.23,.12,proscenium+step*3],[f*2.23,level,proscenium],.113,.16,gum);
    curtain(m,f);
  }
  picture(0,level,-7.774,13,4.29);
  m.box(ink,0,6.383,proscenium-.583,17.98,.723,.839);
  m.box(pine,0,6.363,proscenium-.128,17.771,.493,.166,PAINT);
  m.box(brass,0,6.183,proscenium-.039,17.817,.059,.038,METAL);
  m.box(red,0,5.911,proscenium-.306,17.984,.274,.542,PAINT);
  for(let j=-2;j<=2;j++){
    const x=3.291*j;
    swag(m,x,5.883,proscenium-.094,3.319,.835,silk);
    if(j)beadFringe(m,x,5.711,proscenium-.229,3.202,.704);
  }
  for(const f of signs){
    streamer(m,f*8.176,5.843,proscenium+.181,.494,3.23,teal);
    hang(m,f*5.264,5.814,proscenium-.593,.287,.547);
    hang(m,f*7.319,5.923,-5.663,.322,.524);
  }
  nameBoard(m,sign,0,6.084,proscenium+.272,3.893,1.031);
}

function floorDetails(root,rug){
  registerWalkableRamp(root,{width:4.44,zStart:proscenium,zEnd:proscenium+step*3,
    yStart:level,yEnd:0,stepPad:0,
    treadHeight:(x,z)=>{
      const t=(z-proscenium)/step;
      if(Math.abs(x)>2.223||t<0||t>=3)return null;
      return (3-Math.floor(t))*level*.25;
    }});
  for(const [radius,z,y,teal] of [[3.234,4.142,0,true],[2.573,-4.231,level,false]]){
    registerWalkablePlatform(root,{z,width:radius*2,depth:radius*2,topY:y+.019,baseY:y,exact:true,sides:64});
    rug(root,0,y+.019,z,radius,teal);
  }
}

function wings(m,set){
  for(const [i,[x,z]] of seats.entries()){
    m.frame(x,0,z);
    feastSetting(m,i%3);
  }
  m.reset();
  for(const f of signs){
    set.put('shelf',f*19.377,0,-7.851);
    set.put('crockery',f*13.655,0,-7.86);
    set.put('lamp',f*21.953,0,-6.817);
    set.put('meal',f*19.792,0,1.938,-f*half);
    set.put('writing',f*14.116,0,6.411,-PI);
    set.put('lamp',f*10.675,0,7.694);
    // Each of the rehearsal tables faces the other across the hall.
    const u=14.512*f-dining.stageZ*(-f);
    m.frame(u,-dining.dais,-3.384,-f*half);
    musicTable(m);
    m.reset();
    const a=f*9.911;
    for(const z of [-6.72,6.72]){
      m.frame(a,0,z+.32*Math.sign(z),half);
      swag(m,0,6.704,0,3.873,1.43,z>0?pine:silk);
      m.box(red,0,6.933,0,4.163,.493,.321,PAINT);
      m.box(gold,0,6.811,0,4.19,.037,.392,METAL);
      m.reset();
    }
    m.frame(f*21.341,0,-2.079,half);
    m.rail(0,0,0,4.357,red);
    m.reset();
  }
}

export function musicRoom(kit,plan,baseY,rug){
  const sign={d:0,red,label:'大曲霓裳'};
  let mount;
  const interior=kit.room(kit.landmark,plan,baseY,0,{
    name:'jiaofang-music-hall-interior',sign,ceiling:rafters,page:17,
    fit(m,set,p,picture){
      boardsAndStairs(m,picture,sign);
      wings(m,set);
      mount=mountPaintings(m);
    },
    bind(root,material,light){
      floorDetails(root,rug);
      mount(root,light);
    },
  });
  for(const {u,v,yaw,kind,strike} of hallRacks){
    const bronze=kind==='bell';
    kit.landmark(plan.x+u,indoorStage.top,plan.z+v,yaw,2.06,
      bronze?'liyuan-bronze-bells':'liyuan-jade-chimes',()=>chimeStand(bronze,{double:true,strike}));
  }
  return interior;
}
