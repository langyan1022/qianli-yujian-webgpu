import * as T from 'three/webgpu';
import {PI,half,joinery,signs,ink,cedar,brass,gum,STONE,METAL,PAINT,LIME}
  from '../world/landmark-joinery.js';
import {gardenBoundary} from './garden-boundary.js';
import {nameBoard} from './palace-timber.js';
import {swag,streamer} from './wine-drapery.js';
import {lantern} from './portal-light.js';
import {carving} from './stone-chisel.js';

const stone=0x948775,red=0x8d3528,pine=0x1f514b,green=0x426d61,tile=0x394a46;
const cylinder=new T.CylinderGeometry(1,1,1,32);
const pip=new T.SphereGeometry(1,8,5);
const foot=.14,throat=5.073,end=12.423;
const lip=1.751,axis=44.5,top=8.933;

// All pendant lights use their actual tie point for the cloth and for
// the pool of warm light on the floor below.
export function hang(m,x,y,z,r,drop=.255){
  m.box(ink,x,y-drop*.5,z,.026,drop+.052,.026);
  const h=y-drop-r*2.434;
  lantern(m,x,h,z,r);
  m.source(x,h,z,r);
}

export function musicBeam(m,w,y,z,n,drop=0){
  const {box}=m;
  box(ink,0,y+.263,z,w+.418,.272,.389);
  box(red,0,y-.065,z,w+.217,.357,.361);
  box(pine,0,y+.028,z+.179,w+.121,.223,.061,PAINT);
  box(0xaba36a,0,y-.092,z+.179,w+.023,.035,.036,PAINT);
  box(green,0,y+.14,z+.219,w+.201,.055,.071,PAINT);
  for(let i=0;i<=n;i++){
    const u=w*(i/n-.5);
    m.bracket(u,y+.449,z,red,pine);
    box(red,u,y+.354,z+.354,.237,.246,1.395);
    box(pine,u,y+.495,z+.841,.953,.149,.239,PAINT);
    box(0xd1ac6f,u,y+.354,z+1.061,.171,.172,.028,PAINT);
    for(const s of signs)box(red,u+.343*s,y+.598,z+.662,.148,.166,.936);
    if(i===n)continue;
    const a=u+w/(2*n);
    box(0xb8925b,a,y+.018,z+.234,.126,.116,.031,PAINT,0,0,PI/4);
    for(const s of signs)box(0x8a8a59,a+s*.216,y+.021,z+.233,.209,.046,.022,PAINT,0,0,-s*.261);
    if(drop&&i%2===0)hang(m,u,y+.202,z+.962,.236,drop);
  }
  box(ink,0,y+.687,z+.908,w+1.49,.168,.208);
  box(cedar,0,y+.74,z+1.339,w+2.346,.154,.149);
  const count=Math.ceil((w+1.418)/.225);
  for(let i=0;i<count;i++){
    const x=(w+1.425)*((i+.5)/count-.5);
    box(cedar,x,y+.835,z+.71,.085,.127,1.914,0,.102);
    box(0xdfbc85,x,y+.729,z+1.672,.079,.105,.018,PAINT);
  }
}

function doorStone(m,x,z){
  m.frame(x,0,z);
  m.box(0x72695a,0,.126,0,1.039,.277,1.253,STONE);
  m.box(stone,0,.324,0,.922,.223,1.139,STONE);
  m.box(0x786f62,0,.541,0,.697,.273,.894,STONE);
  m.box(stone,0,.657,0,.772,.121,1.002,STONE);
  m.box(0x7b7163,0,1.018,-.468,.615,1.006,.316,STONE);
  m.part(cylinder,0x8f8676,0,1.141,.035,.548,.56,.548,0,0,half,STONE);
  m.solid(0,0,0,.934,1.699,1.139,'threshold-drum');
  for(const s of signs){
    m.frame(x,0,z,half*s);
    m.part(cylinder,0xa69b81,-s*.035,1.141,.274,.465,.103,.465,half,0,0,STONE);
    const {curl}=carving(m,-s*.035,1.141,.329,.745,s);
    curl(0,0,.433,.014,s,0xa79b84);
    for(let i=0;i<24;i++){
      const a=PI*i/12;
      m.part(pip,0xab9d80,.505*Math.cos(a)-s*.035,1.141+.505*Math.sin(a),.272,
        .025,.026,.026,0,0,0,STONE);
    }
  }
  m.reset();
}

function southernGate(){
  const m=joinery(true),{box}=m;
  const plan={label:'大宋教坊司',red,d:lip*2};
  // Four pairs of columns carry three separate roofs. The outer two
  // gables terminate against the tall middle span below its brackets.
  for(const s of signs){
    for(const k of signs){
      const z=k*lip;
      for(const [r,h,x] of [[.288,top-.384,throat],[.247,5.685,end]]){
        const u=x*s;
        box(0x746b5c,u,.267,z,r*3.779,.434,r*3.779,STONE);
        box(stone,u,.514,z,r*3.47,.133,r*3.47,STONE);
        m.solid(u,0,z,r*3.765,.756,r*3.765,'gate-socket');
        m.post(u,z,.568,h-.49,r,red);
        for(const y of [.918,4.571,5.197])
          m.part(cylinder,0x94754b,u,y,z,r*1.068,.088,r*1.068,0,0,0,METAL);
      }
      box(ink,s*8.761,4.706,z,7.682,.284,.512);
      box(pine,s*8.764,4.961,z,7.474,.237,.43,PAINT);
    }
    m.frame(s*throat,0,0,s*half);
    box(red,0,4.876,0,lip*2+.171,.453,.457);
    box(0xa3926e,0,7.038,-.096,lip*2,2.021,.251,LIME);
    for(const y of [5.763,6.137,7.936])box(red,0,y,0,lip*2+.309,.193,.489);
    musicBeam(m,lip*2,top-.966,0,2);
    m.frame(s*end,0,0,s*half);
    musicBeam(m,lip*2,5.027,0,2);
    m.reset();
  }
  for(const s of signs){
    m.frame(0,0,s*lip,s>0?0:PI);
    musicBeam(m,throat*2,top-.966,0,6);
    box(0x4c3326,0,6.912,-.089,2*throat,2.644,.261);
    box(red,0,5.774,.037,10.537,.537,.587);
    box(green,0,5.51,.139,10.364,.122,.481,PAINT);
    for(const k of signs){
      box(pine,k*3.782,6.852,.059,2.12,1.931,.234,PAINT);
      for(let i=-3;i<=3;i++){
        box(0xac8951,k*3.871+i*.244,6.94,.211,.061,1.551,.065,PAINT);
      }
      for(const v of signs)box(gum,k*3.847,6.839+v*.714,.238,2.343,.115,.146);
      m.strut([k*throat,4.307,.017],[k*(throat-1.479),5.699,.017],.258,.291,red);
      m.strut([k*throat,4.702,.068],[k*(throat-.739),5.696,.068],.177,.122,pine);
      box(cedar,k*4.044,5.531,.407,.152,.166,1.428);
      hang(m,k*4.044,5.471,1.015,.33,.31);
      if(s>0)streamer(m,k*5.11,5.604,.331,.394,2.114,0x9a432b);
    }
    nameBoard(m,plan,0,6.949,.301,5.127,1.355);
    swag(m,0,5.461,.366,7.521,.845,0x873126);
    for(const k of signs){
      const pos=k*(end+throat)*.5;
      m.frame(pos,0,s*lip,s>0?0:PI);
      musicBeam(m,end-throat,5.031,0,4);
      for(const j of signs){
        m.strut([j*3.496,3.944,.012],[j*2.538,4.662,.012],.183,.151,cedar);
        box(cedar,j*2.343,4.832,.343,.117,.119,1.637);
        hang(m,2.343*j,4.797,.946,.247,.151);
      }
      swag(m,0,4.656,.347,6.879,.714,0x335d53);
    }
    m.reset();
    m.roof((throat+end)*.5*s,5.994,0,9.847,7.164,2.098,{tone:tile,trim:0x463328});
    doorStone(m,s*throat,3.219);
  }
  plan.board.reverse=true;
  m.solid(0,5.334,0,throat*2+.26,3.775,lip*2+.441,'music-lintel');
  for(const k of signs)m.solid(k*(end+throat)*.5,4.524,0,end-throat,1.62,lip*2+.463,'music-lintel');
  box(0x432d22,0,5.851,0,10.682,.257,3.611);
  m.roof(0,top,0,14.584,7.462,3.119,{tone:0x40564e,trim:0x432d21});
  return {geometry:m.finish(),site:m.site,plan};
}

export function encloseMusicCourt(ctx,x,y,z){
  const kit=ctx.palaces;
  for(const s of signs){
    gardenBoundary(kit,x+s*52.5,z,y+foot,false,88.894,4.32,true);
    gardenBoundary(kit,x+s*32.589,z+axis,y+foot,true,39.586,4.181,true);
  }
  gardenBoundary(kit,x,z-axis,y+foot,true,105.68,4.32,true);
  return kit.landmark(x,y,z+axis,0,16.83,'jiaofangsi-south-gate',southernGate);
}
