import * as T from 'three/webgpu';
import {joinery,signs,PI,half,ink,brass,cedar,jade,PAINT,STONE,METAL,LIME} from '../world/landmark-joinery.js';
import {registerWalkablePlatform,registerWalkableRamp} from '../walkable-surfaces.js';
import {addBatteredBrickBlock} from '../song-city-wall-kit.js';
import {lantern} from './portal-light.js';
import {drainContacts,stonework,outletOffset} from './wing-masonry.js';
import {wallFacing} from '../tsl/city-brick.js';
import {gatehouseBounds} from './city-gatehouse.js';

const lacquer=0x903223,teal=0x24534b,tile=0x665438;
const ground=2.75,deck=.589,w=7.678,d=6.194;
const colX=3.095,colZ=2.414;
const stairs=[[0,d/2,3.784],[half,w/2,2.756],[-half,w/2,2.756]];
const rise=deck/4,run=.339;

function porch(near){
  const m=joinery(near);
  const lights=[];
  m.dais(0,deck,0,w,d,0x908a7b);
  for(const [turn,start,width] of stairs){
    m.frame(0,0,0,turn);
    for(let i=0;i<4;i++){
      const y=deck-rise*i-.006;
      const front=start+(i+1)*run;
      m.box(i%2?0x877e6c:0x938978,0,(y-.245)*.5,front-run*.51,width,y+.245,run+.013,STONE);
      if(near)m.box(0xa09885,0,y-.049,front-.014,width+.013,.076,.081,STONE);
    }
    for(const side of signs){
      const x=side*(width*.5+.081);
      m.box(0x6b6556,x,deck*.52+.131,start+run*2,.188,.192,4*Math.hypot(rise,run)+.23,
        STONE,Math.atan2(rise,run));
      m.solid(x,0,start+run*2,.195,deck+.07,run*4,'cheek');
    }
    m.reset();
  }
  // An open guard station. Low screens back the bench and leave all
  // three stairs clear through the middle of the four main columns.
  for(const s of signs){
    for(const k of signs){
      m.post(s*colX,k*colZ,deck,3.743,.191,0x903525);
      if(near)for(const y of [deck+.33,deck+3.133])
        m.box(0xa68246,s*colX,y,k*colZ,.396,.049,.397,METAL);
    }
    m.frame(0,deck,s*colZ,s>0?0:PI);
    const length=colX*2;
    m.box(lacquer,0,3.351,0,length+.026,.323,.269);
    m.box(teal,0,3.564,.152,length+.494,.186,.189,PAINT);
    m.box(ink,0,3.845,.523,length+1.388,.189,.207);
    m.box(0x79412e,0,3.926,1.039,length+2.234,.173,.149);
    for(const h of signs){
      m.bracket(h*colX,3.777,0,lacquer,teal);
      m.bracket(h*1.126,3.777,0,lacquer,teal);
      if(near){
        m.box(jade,h*2.107,3.337,.151,1.774,.183,.053,PAINT);
        m.box(brass,h*2.107,3.326,.186,.18,.156,.032,PAINT,0,0,PI*.25);
        m.strut([h*colX,2.629,.072],[h*2.261,3.258,.072],.113,.105,lacquer);
        m.strut([h*colX,3.471,0],[h*(colX+.936),3.901,1.132],.196,.151,cedar);
      }
      if(s>0){
        m.rail(h*2.584,0,.184,1.167,lacquer,.854);
        m.post(h*2.003,.184,0,.944,.08,lacquer);
        m.box(ink,h*2.524,3.602,.461,.128,.15,1.271);
        const lampY=3.504-.259*2.42;
        lantern(m,h*2.524,lampY,1.013,.259);
        lights.push({channel:1,x:h*2.524,z:colZ+1.013,y:deck+lampY,r:6.81,value:1.061});
      }
    }
    if(s<0){
      m.rail(0,0,.062,length,lacquer,1.155);
      for(const h of signs)m.post(h*1.039,.063,0,1.24,.093,lacquer);
      m.box(0x522e1e,0,.428,-.427,4.536,.127,.594);
      m.solid(0,0,-.41,4.554,.537,.628,'bench');
      for(const h of [-2.046,0,2.046])m.box(cedar,h,.187,-.431,.164,.409,.437);
    }
    if(near)for(let j=0;j<=30;j++){
      const x=(j-15)*.237;
      m.box(cedar,x,3.949,.58,.099,.115,1.533,0,.069);
      m.box(0xdfb777,x,3.895,1.354,.087,.087,.028,PAINT);
    }
    m.frame(s*colX,deck,0,s*half);
    m.box(lacquer,0,3.274,0,2*colZ,.279,.253);
    m.box(teal,0,3.474,.12,2*colZ+.559,.174,.183,PAINT);
    m.box(ink,0,3.846,.522,2*colZ+1.46,.198,.2);
    m.box(0x7c3b29,0,3.926,1.014,2*colZ+2.277,.168,.148);
    m.bracket(0,3.754,0,lacquer,teal);
    for(const k of signs){
      m.bracket(k*colZ,3.754,0,lacquer,teal);
      m.rail(k*1.951,0,.18,.971,lacquer,.857);
      m.post(k*1.486,.18,0,.938,.08,lacquer);
    }
    if(near)for(let j=-10;j<=10;j++)m.box(cedar,j*.244,3.951,.533,.098,.11,1.582,0,.069);
    m.reset();
  }
  m.box(0x462b1c,0,deck+3.999,0,7.131,.161,5.763);
  m.roof(0,deck+4.023,0,9.623,8.396,2.317,{tone:0x444e48,trim:0x3b3d34,edge:near});
  return {site:m.site,geometry:m.finish(),lights};
}

function registerPorch(root,colliders,x,z,site){
  const entry=new T.Group();
  entry.name='xuande-pavilion-floor';
  entry.position.set(x,ground,z);
  root.add(entry);
  registerWalkablePlatform(entry,{width:w,depth:d,topY:deck,baseY:0,exact:true});
  for(const [turn,start,width] of stairs){
    const anchor=new T.Group();
    anchor.rotation.y=turn;
    entry.add(anchor);
    registerWalkableRamp(anchor,{width,zStart:start,zEnd:start+4*run,yStart:deck,yEnd:.015,stepPad:0,
      treadHeight(u,v){
        const index=Math.floor((v-start)/run);
        return Math.abs(u)<=width*.5+.029&&index>=0&&index<4?deck-index*rise:null;
      },
    });
  }
  for(const b of site.blocks){
    const x0=x+b.x,z0=z+b.z,y0=ground+b.y;
    colliders.push({type:'box',tag:'xuande-pavilion-'+b.tag,
      min:[x0-b.w*.5,y0,z0-b.d*.5],max:[x0+b.w*.5,y0+b.h,z0+b.d*.5]});
  }
  // Lintel and brackets beneath the roof. No invisible box across the doors.
  for(const s of signs)for(const axis of [0,1]){
    const a=axis?s*colX:0,b=axis?0:s*colZ,dx=axis?.274:colX,dz=axis?colZ:.274;
    colliders.push({type:'box',tag:'xuande-pavilion-beam',
      min:[x+a-dx,ground+deck+3.064,z+b-dz],max:[x+a+dx,ground+deck+4.117,z+b+dz]});
  }
}

function passage(m,x,z,len,turn,span,bays,screened){
  const pitch=len/bays;
  const centre=span*.5;
  const xo=Math.cos(turn),zo=Math.sin(turn);
  const at=(u,v)=>[x+xo*u+zo*v,0,z-zo*u+xo*v];
  m.frame(x,0,z,turn);
  m.box(0x786f60,0,.151,0,len,.151,span+.996,STONE);
  m.box(ink,0,4.021,0,len,.169,span+.314);
  for(const s of signs){
    m.frame(...at(0,s*centre),turn+(s>0?0:PI));
    m.box(lacquer,0,3.465,0,len,.309,.337);
    m.box(teal,0,3.679,.063,len,.166,.24,PAINT);
    m.box(ink,0,3.953,.439,len,.176,.158);
    m.box(cedar,0,4.07,.991,len,.158,.152);
    for(let j=0;j<=bays;j++){
      const u=j*pitch-len*.5;
      m.post(u,0,.211,3.476,.174,lacquer);
      m.bracket(u,3.772,0,lacquer,teal);
      if(j===bays)continue;
      const a=u+pitch*.5;
      m.rail(a,.199,.125,pitch-.299,lacquer,.886);
      if(screened||j===(bays>>1)){
        m.box(0xb59c7c,a,1.648,-.411,pitch,2.885,.146,LIME);
        m.screen(a,2.187,-.319,pitch-.55,1.529,0x865233);
        m.box(ink,a,1.294,-.238,pitch-.293,.179,.249);
      }
      m.box(teal,a,3.463,.169,pitch-.419,.216,.069,PAINT);
      if(!m.near)continue;
      for(const k of signs){
        m.strut([a+k*(pitch*.5-.142),2.912,0],[a+k*(pitch*.5-.611),3.357,0],.135,.093,lacquer);
        m.box(0xb69964,a+k*.159,3.463,.216,.343,.058,.035,PAINT,0,0,k*.262);
      }
      if(j%2===0){
        m.box(cedar,a,3.838,.472,.126,.159,1.43);
        lantern(m,a,3.76-2.441*.228,1.081,.228);
      }
    }
    if(m.near){
      const n=Math.round(len/.251);
      for(let i=0;i<n;i++){
        const u=len*((i+.5)/n-.5);
        m.box(cedar,u,4.073,.575,.089,.131,1.62,0,.113);
        m.box(0xd6b275,u,3.984,1.382,.08,.087,.033,PAINT);
      }
    }
  }
  m.reset();
  m.roof(x,4.146,z,len+.433,span+3.17,1.574,{turn,gable:true,tone:tile,end:.14,edge:m.near});
}

function cloisters(near){
  const m=joinery(near);
  for(const s of signs){
    passage(m,s*36.017,0,20.154,0,4.675,5,false);
    passage(m,s*55.68,14.826,18.928,half,4.304,5,true);
  }
  return m.finish();
}

export function buildImperialWings(ctx,layouts,y,z0){
  const {staticGroup,root,colliders,songPalaceWallBrick,songStonePave,addBox}=ctx;
  const h=y-2.6;
  const leading=wallFacing(true,false,{x:56,z:z0+30,y:y-1.079,offset:outletOffset});
  const solid=(x,z,w,d,lo,hi,tag)=>colliders.push({type:'box',tag:'xuande-'+tag,
    min:[x-w/2,lo,z-d/2],max:[x+w/2,hi,z+d/2]});
  // The rear towers formerly straddled the end of the gate and the
  // 2.4 m lower city wall. Their masonry now carries the entire footprint.
  function bearing(x,z,w,d,wearing,top=.11){
    addBatteredBrickBlock(staticGroup,[w,h+2,d],[x,y-(h+2)*.5,z],z===z0+30?leading:songPalaceWallBrick,
      {batterRatio:.9,uvTileMeters:3.06});
    addBox(staticGroup,[w+.069,wearing,d*.948],[x,y+top-wearing*.5,z],songStonePave,null,4);
    solid(x,z,w+.151,d+.028,.54,y+top+.009,'pier');
  }
  drainContacts(solid,y,z0);
  const near=porch(true),far=porch(false);
  for(const s of signs){
    const front=s*56,back=s*53.46;
    bearing(back,z0,16.674,15.72,.334,.147);
    bearing(front,z0+30,18.5,18.5,.38);
    bearing(s*55.68,z0+14.824,11.2,17.26,.349,.091);
    solid(front,z0+30,18.877,18.902,2.41,4.061,'foot');
    solid(s*55.68,z0+14.85,11.68,16.18,2.39,4.041,'foot');
    for(const [x,z,width,depth,shape] of [[back,z0,14.79,10.768,'return'],[front,z0+30,14.666,11.715,'twin']]){
      const plan={x,z,y,width,depth,shape,tall:true,yaw:0};
      layouts.push(plan);
      gatehouseBounds(plan,(w,d,a,b,tag)=>solid(x,z,w,d,y+a,y+b,tag));
    }
    solid(s*36.017,z0,20.552,5.21,y,y+4.052,'gallery');
    solid(s*36.017,z0,20.61,7.633,y+4.024,y+5.771,'gallery-eaves');
    solid(s*55.68,z0+14.826,4.754,19.232,y,y+4.052,'gallery');
    solid(s*55.68,z0+14.826,7.233,19.353,y+4.024,y+5.771,'gallery-eaves');
    const z=z0+44.686;
    registerPorch(root,colliders,front,z,near.site);
    layouts.push({x:front,y:ground,z,yaw:0,shape:'pavilion',lights:near.lights,near:near.geometry,far:far.geometry});
  }
  layouts.push({x:0,y,z:z0,yaw:0,shape:'gallery',near:cloisters(true),far:cloisters(false)},
    {x:0,y,z:z0,yaw:0,shape:'piers',near:stonework(true,h),far:stonework(false,h)});
}
