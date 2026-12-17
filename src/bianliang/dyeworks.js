import * as T from 'three/webgpu';
import {ink,cedar,oak,gum,half,signs,STONE,PAVING,METAL,CLOTH}
  from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {atDyer,dyeCourt as g,racks,railRadius} from './dye-plan.js';
import {dryingSilk} from './drying-silk.js';
import {plaque,verandah} from './estate-joinery.js';
import {workshop} from './workshop.js';
import {receivingCourt} from './dyer-receiving.js';
import {loomFrames} from './loom-frame.js';
import {handLoom} from './loom-motion.js';
import {dyeTools,dyeLiquid} from './dye-tools.js';
import {loomScroll,hangScroll,clothStore,showSamples} from './dye-store.js';

const tone={wood:0x643824,red:0x85341e,trim:0x315855,roof:0x41494b};
const culm=new T.CylinderGeometry(1,1,1,16);
const tie=new T.TorusGeometry(.094,.013,5,12).rotateY(half);
const ends=[0x996433,0x985f36,0x805629];
const sill=5.459;

function dryingRacks(m){
  const {part,box}=m;
  for(const {u,v,h,bolts} of racks){
    m.frame(u,0,v);
    if(m.near){
      part(culm,0xad8045,0,h,0,railRadius,11.863,railRadius,0,0,half);
      for(let j=-9;j<=9;j++){
        const x=j*.607;
        if(bolts.some(b=>Math.abs(x+u-b.u)<b.w/2+.095))continue;
        part(culm,0x84521f,x,h,0,.091,.046,.091,0,0,half);
      }
    }else box(0xaa783b,0,h,0,11.863,.151,.151);
    for(const s of signs){
      const x=s*sill;
      m.post(x,0,0,h-.127,.124,gum);
      box(oak,x,h-.136,0,.47,.141,.297);
      m.solid(x,0,0,.323,.313,.386,'dyer-foot');
      if(!m.near)continue;
      for(let i=-3;i<=3;i++){
        part(tie,0xcdad78,x+i*.026,h,0,1,1,1,0,0,0,CLOTH);
      }
      for(const a of signs){
        m.strut([x+a*.163,h+.014,.097],[x-a*.124,h-.402,.09],.035,.023,0x9e7b4c,CLOTH);
        m.strut([x,.292,a*.679],[x,1.327,0],.092,.098,cedar);
      }
      box(ink,x,.238,0,.243,.14,1.77);
      box(0x77705d,x,.11,0,.346,.222,1.878,STONE);
      m.solid(x,0,0,.282,.92,1.723,'dyer-brace');
    }
    // The cloth yields a little at the hem. Leave the middle and
    // both side aisles open, with true headroom under the short pieces.
    for(const b of bolts){
      m.solid(b.u-u,b.hem-.083,.153,b.w+.113,h-b.hem+.089,.498,'silk');
    }
    m.solid(0,h-.09,0,11.809,.179,.174,'drying-rail');
    m.reset();
  }
}

function yard(m){
  const {box}=m;
  box(0x736954,0,-.234,0,g.w-.13,.344,g.d-.118,STONE);
  box(0x918472,0,-.066,0,g.w,.132,g.d,PAVING);
  if(!m.near)return;
  for(const s of signs){
    for(let j=-12;j<=12;j++){
      const d=2.941*s,z=j*1.776;
      box(j%3?0x796954:0x867a63,d,.005,z,.279,.028,1.768,STONE);
      box(0x62503f,d+s*.15,.004,z,.023,.019,1.746,STONE);
    }
    for(let j=-7;j<=7;j++){
      const z=j*1.429,u=-20.837+s*2.109;
      box(0x5b5750,u,.011,z,.259,.05,1.42,STONE);
      for(let i=-4;i<=4;i++)box(0x373730,u,.037,z+i*.143,.174,.009,.054,METAL);
    }
    for(let j=-13;j<=13;j++){
      box(0x766a58,2.014*j,-.118,s*23.996,2.003,.227,.196,STONE);
    }
  }
}

function portico(m,detail){
  const {box}=m;
  const h=4.316,plan={d:0,red:tone.red,label:'瑞錦染坊'};
  verandah(m,detail,tone,0,6.287,1.316,h,3);
  plaque(m,plan,h-.854,1.619,3.173,.881);
  m.roof(0,h+.318,0,15.497,5.874,2.262,{tone:tone.roof,trim:tone.trim});
  for(const s of signs){
    box(cedar,s*4.18,2.874,1.426,3.952,.104,.119);
    for(let i=0;i<4;i++){
      const x=s*(2.744+.939*i);
      box(i%2?0x425960:0x344d57,x,2.567,1.482,.902,.671,.042,CLOTH);
      if(m.near){
        box(0xc79d63,x,2.336,1.507,.893,.027,.017,CLOTH);
        box(0xc8a56a,x,2.621,1.508,.181,.181,.023,CLOTH,0,0,half*.5);
      }
    }
    m.solid(s*4.18,2.232,1.481,3.741,.71,.064,'valance');
  }
  return plan;
}

function loomHouse(m,detail){
  const {box}=m;
  const h=4.953,u=14.76,v=4.228;
  const plan={d:0,red:tone.red,label:'織雲堂'};
  verandah(m,detail,tone,0,u,v,h,7);
  plaque(m,plan,h-.937,v+.284,3.121,.964);
  m.roof(0,h+.292,0,32.953,11.582,3.552,{gable:true,tone:tone.roof,trim:tone.trim});
  m.wall({w:2*u,h,bays:7,z:-v,turn:Math.PI,blank:true});
  m.solid(0,0,-v+.1,2*u,h,.279,'weaving-hall');
  for(const s of signs){
    m.wall({w:2*v,h,bays:3,x:s*u,turn:s*half});
    m.solid(s*(u-.091),0,0,.299,h,2*v,'weaving-hall');
    for(let i=0;i<3;i++){
      const x=(i+1)*u/3.5*s;
      if(i===0)continue;
      box(ink,x,.382,-v+.311,4.156,.162,.307);
      box(cedar,x,3.681,-v+.327,4.15,.176,.318);
      if(m.near)m.screen(x,2.091,-v+.221,3.834,2.767,0x806844);
    }
    if(m.near){
      for(let j=0;j<7;j++){
        const x=s*(2.688+j*.512);
        box(ends[j%3],x,3.449,v-.021,.473,1.418,.021,CLOTH);
        box(0xdeb37d,x,2.831,v+.013,.473,.041,.027,CLOTH);
      }
    }
  }
  box(0x523322,0,h+.091,0,2*u,.196,2*v);
  loomScroll(m);
  return plan;
}

function coveredWing(m,detail,store){
  const h=3.934,w=25.97,d=6.954;
  verandah(m,detail,tone,0,w*.5,d*.5,h,7);
  m.wall({z:-d*.5,w,h,bays:7,turn:Math.PI,blank:true});
  m.solid(0,0,-d*.5+.105,w,h,.276,'dye-shed');
  m.roof(0,h+.323,0,w+2.893,d+3.094,2.618,{gable:true,tone:tone.roof,trim:tone.trim});
  m.box(ink,0,h+.075,0,w,.198,d);
  if(store){
    const plan={d:0,red:tone.red,label:'綵帛鋪'};
    plaque(m,plan,h-.893,d*.5+.323,2.838,.817);
    return plan;
  }
}

export function dyeworks(ctx,reserve){
  const {palaces:kit,groundAt,settlementLight:light}=ctx;
  reserve(g.x,g.z,32,28);
  groundAt.addPavedZone?.(g.x-29,g.x+29,g.z-25,g.z+25);
  const site=atDyer(0,0);
  const court=workshop(kit,'dyer-yard',site,0,yard,65);
  registerWalkablePlatform(court,{width:g.w,depth:g.d,topY:0,baseY:-.482,exact:true});
  groundAt.collisionGuard?.registerObstacle({x:g.x,z:g.z,width:g.w,depth:g.d,yaw:0,kind:'dye-court',ref:court});
  receivingCourt(ctx);
  const racks=workshop(kit,'drying-frames',site,0,dryingRacks,75);
  const cloth=dryingSilk(racks,light);
  workshop(kit,'dyer-gate',atDyer(0,g.gate),0,portico);
  const hall=workshop(kit,'loom-hall',atDyer(0,g.hall),0,loomHouse);
  const picture=hangScroll(hall,light);
  const frames=workshop(kit,'hand-looms',site,0,loomFrames,64);
  const machines=[handLoom(frames,0),handLoom(frames,1)];
  const baths=workshop(kit,'pigment-and-vats',site,0,dyeTools,46);
  const water=dyeLiquid(baths);
  const store=workshop(kit,'cloth-and-bolts',site,0,clothStore,43);
  const samples=showSamples(store,cloth.mat);
  for(const s of signs){
    workshop(kit,s===1?'silk-shop':'dipping-shed',atDyer(g.wing*s,0),-s*half,
      (m,d)=>coveredWing(m,d,s===1));
  }
  kit.dyer={machines,silk:cloth.mat,stir:water.stir,update(t,eye,wind){
    if(!eye)return;
    const d=Math.hypot(eye.x-g.x,eye.z-g.z,(eye.y??4)-g.y);
    for(const m of machines)m.root.visible=d<88;
    picture.visible=d<117;
    samples.visible=d<97;
    water.surface.visible=d<76;
    cloth.update(t,d,Math.min(1,.583+.62*(wind?.strength??.3)));
  }};
}
