import * as THREE from 'three/webgpu';
import { bridgeHeight } from './bridge-profile.js';
import { stoneVault } from './bridge-vault.js';
import { stonePost,railing } from './zhouqiao.js';
import { lanternKit, paperLights } from '../world/paper-lights.js';
import { carve,copies,solid,paintedStone,paintedWood,cedar,cinnabar,brass,bark,dark,granite } from '../world/river-craft.js';
import { architecturalMesh } from './ward-mesh.js';

function lacquerPost(){
  return carve(({block,post,turn})=>{
    block(.456,.171,.457,dark,0,.042,0,.021);
    block(.341,.19,.341,bark,0,.201,0,.023);
    block(.253,1.266,.253,cinnabar,0,.839,0,.024);
    for(const y of [.271,1.291,1.37])block(.276,.046,.276,brass,0,y,0,.008);
    block(.381,.118,.381,bark,0,1.461,0,.026);
    post(.11,.093,brass,0,1.544,0);
    turn([[.067,1.581],[.134,1.624],[.156,1.71],[.151,1.784],[.087,1.849],[.041,1.883],[0,1.952]],
      0xad6628,0,0,0,12);
  });
}

function timberPanel(length){
  return carve(({block,box,span})=>{
    block(.292,.191,length+.02,bark,0,.073,0,.034);
    block(.181,.147,length,cinnabar,0,.282,0,.027);
    block(.138,.139,length,cinnabar,0,.982,0,.024);
    block(.224,.167,length+.012,bark,0,1.172,0,.053);
    for(const y of [.36,.902])box(.165,.024,length-.168,cedar,0,y,0);
    const bay=length*.291;
    for(const dir of [-1,1]){
      box(.111,.671,.089,cinnabar,0,.664,dir*bay);
      for(const end of [-1,1]){
        span([0,.658,dir*bay],[0,.655+.307*end,0],.077,.078,cinnabar);
        box(.078,.603,.059,bark,0,.648,dir*bay+dir*(end>0?.164:.352));
      }
    }
  });
}

function bracket(){
  return carve(({box,block,span,post})=>{
    block(.242,.557,.241,bark,0,1.765,0,.018);
    block(.326,.081,.326,brass,0,2.017,0,.018);
    post(.122,.138,0x9d5b29,0,2.095,0);
    box(1.323,.124,.121,bark,.516,1.824,0);
    span([.081,1.396,0],[.726,1.793,0],.095,.088,cinnabar);
    box(.083,.176,.173,brass,1.151,1.824,0);
  });
}

function approachPost(){
  return carve(({block,box,post,turn,span})=>{
    block(.989,.31,.989,granite,0,.104,0,.069);
    block(.811,.611,.811,0xa69c88,0,.54,0,.076);
    block(.916,.153,.916,granite,0,.911,0,.06);
    post(.184,6.742,cinnabar,0,4.219,0,12,.272);
    for(const y of [1.147,5.73,6.142,7.267,7.519]){
      post(.298,.123,bark,0,y,0,12);
      post(.296,.033,brass,0,y+.038,0,12);
    }
    for(const z of [-.174,.174])box(2.129,.161,.118,bark,.532,6.693,z);
    box(.622,.239,.524,dark,-.189,6.885,0);
    box(.29,.227,.567,0xbc7e2a,1.526,6.704,0);
    box(.121,.08,.431,brass,1.274,6.653,0);
    span([.034,5.772,0],[1.248,6.594,0],.131,.132,cinnabar);
    span([.14,7.447,0],[1.532,6.771,0],.029,.029,brass);
    block(.734,.178,.735,dark,0,7.719,0,.051);
    turn([[.524,7.771],[.556,7.82],[.314,7.914],[.122,8.21],[.066,8.28],[0,8.31]],0x4e4942,0,0,0,8);
    post(.071,.349,brass,0,8.34,0,8,.127);
  });
}

export function balustradeKit(light){
  return {
    stone:paintedStone(light),wood:paintedWood(light),
    lights:lanternKit(),bracket:bracket(),tower:approachPost(),
    stonePost:stonePost(),timberPost:lacquerPost(),panels:new Map(),
  };
}

// The panel matrix shears along the deck tangent while leaving the
// balusters plumb. Pitched panels would miss the posts at the crest.
export function mountParapet(parent,axis,s,kit,light,sources){
  const timber=s.style==='rainbow',gate=timber||s.width>=44;
  const {width,span,bx,bz,alongZ}=s;
  const count=2*Math.ceil(span/(timber?5.12:5.47));
  const len=span/count;
  const key=String(timber)+'/'+len;
  if(!kit.panels.has(key))kit.panels.set(key,timber?timberPanel(len):railing(count,span));
  const close=new THREE.Group(),lamps=new THREE.Group(),silhouette=architecturalMesh();
  axis.add(close);parent.add(lamps);
  const posts=[],supports=[],bulbs=[],gates=[],panels=[];
  const mat=timber?kit.wood:kit.stone;
  const primary=timber?cinnabar:granite;
  const worldLight=(x,y,z,k,amber)=>bulbs.push(alongZ?[bx+x,y,bz+z,k,amber]:[bx+z,y,bz-x,k,amber]);
  const interval=timber?3:4;
  for(const sign of [-1,1]){
    const x=sign*(width*.5-.27),yaw=sign>0?0:Math.PI;
    for(let i=0;i<=count;i++){
      const z=(i-count/2)*len;
      const y=bridgeHeight(s,z,x)-.038;
      const atGate=gate&&(i===1||i===count-1);
      const atLamp=(i-count/2)%interval===0&&i>1&&i<count-1;
      if(atGate){
        gates.push([x,y,z,yaw+Math.PI]);
        worldLight(x-sign*1.274,y+5.738,z,1.296,!timber);
      }else{
        posts.push([x,y,z]);
        if(atLamp){
          supports.push([x,y,z,yaw]);
          worldLight(x+sign*.975,y+1.097,z,.985,!timber);
        }
      }
      silhouette.box(primary,x,y+.693,z,.364,1.533,.352);
      if(i===count)continue;
      const y1=bridgeHeight(s,z+len,x)-.038;
      const cy=(y+y1)*.5;
      const pitch=-Math.atan2(y1-y,len);
      const d=Math.hypot(y1-y,len);
      panels.push([x,cy,z+.5*len,(y1-y)/len]);
      silhouette.box(primary,x,cy+(timber?.211:.426),z,.24,timber?.366:.837,d+.018,pitch);
      silhouette.box(primary,x,cy+1.137,z,.231,.179,d+.027,pitch);
    }
  }
  const far=solid(axis,'bridge-rail-silhouette',silhouette.finish(),mat,false);
  const screen=new THREE.InstancedMesh(kit.panels.get(key),mat,panels.length);
  const matrix=new THREE.Matrix4();
  for(let i=0;i<panels.length;i++){
    const [x,y,z,slope]=panels[i];
    screen.setMatrixAt(i,matrix.set(1,0,0,x, 0,1,slope,y, 0,0,1,z, 0,0,0,1));
  }
  screen.name=timber?'rainbow-openwork':'bridge-stone-balustrade';
  screen.castShadow=screen.receiveShadow=true;
  close.add(screen);
  copies(close,'bridge-finials',timber?kit.timberPost:kit.stonePost,mat,posts);
  copies(close,'bridge-light-brackets',kit.bracket,kit.wood,supports);
  if(gates.length)copies(axis,'bridge-gate-poles',kit.tower,kit.wood,gates);
  const glow=paperLights(lamps,bulbs,kit.wood,light,sources,{kit:kit.lights});
  if(!timber)solid(axis,'bridge-vault-stones',stoneVault(s),kit.stone);
  return (time,night,distance)=>{
    const near=distance<span/2+102;
    close.visible=near;far.visible=!near;
    lamps.visible=distance<span/2+264;
    if(lamps.visible)glow(time,night,distance);
  };
}
