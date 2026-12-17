import * as T from 'three/webgpu';
import {joinery,signs,half,PI,STONE,PAVING} from '../world/landmark-joinery.js';
import {batch} from '../world/roof-carpentry.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {parapet,staircaseSet,supportSteps} from './stone-approach.js';
import {stelePavilion} from './stele-pavilion.js';
import {arcadeTimber} from './palace-arcades.js';
import {courtyardTrees} from './court-groves.js';
import {plazaGate} from './plaza-gate.js';
import {sageAltar,altar} from './sage-altar.js';
import {orchestra} from './ritual-score.js';
import {courtBells} from './court-bells.js';

const {sin,cos}=Math;
const place={x:altar.x,z:1300,viewing:altar.viewing,id:'plaza'};

const pale=0xb7b198,ochre=0x9b815b,ink=0x5f6258,celadon=0x627a70;

function procession(m){
  const {box}=m;
  function aisle(x,z,yaw,len,w){
    m.frame(x,0,z,yaw);
    for(const side of signs){
      box(ink,side*(w*.5+.246),.002,0,.428,.023,len,STONE);
      box(pale,side*(w*.5+.219),.007,0,.127,.021,len,STONE);
      box(ochre,side*(w*.5+.562),.003,0,.163,.026,len,STONE);
    }
    const n=Math.ceil(len/2.383),d=len/n;
    for(let i=0;i<n;i++){
      const v=(i+.5)*d-len*.5;
      box(i%4===2?0xbdb39e:0xb6ad99,0,.002,v,w,.018,d-.024,PAVING);
      if(i%3===2)for(const side of signs){
        box(celadon,side*w*.419,.006,v,.44,.026,.44,STONE,0,PI/4);
      }
    }
  }
  aisle(0,56.626,0,112.646,14.213);
  aisle(0,-93.326,PI,38.693,12.16);
  for(const f of signs){
    aisle(f*46,7.234,half,71.896,7.442);
    aisle(f*49.672,50.323,0,76.416,5.387);
    aisle(f*49.672,-47.711,0,98.031,5.387);
    for(const v of [-89.862,89.862]){
      aisle(f*32.013,v,half,40.773,5.223);
    }
  }
  m.reset();
}

function court(ctx){
  const {x,z,viewing}=place;
  let stairs;
  const entry=ctx.palaces.landmark(x,viewing,z,0,141,'ceremonial-square',detail=>{
    const m=joinery(true),{add,stairs:flights}=staircaseSet(m,detail,ctx,place);
    stairs=flights;
    m.box(0x746e62,0,-1.214,0,163.743,2,225.731,STONE);
    m.box(0x9a9282,0,-.125,0,164,.25,226,PAVING);
    procession(m);
    for(let j=0;j<4;j++){
      const yaw=j*half;
      const edge=j%2?82:113;
      const w=j===0?37.617:j===2?17.512:21.636;
      const reach=(j%2?113:82)-.47;
      const offset=j%2?-(j===1?1:-1)*7.234:0;
      add(yaw,0,edge,viewing-2.62,3,1.226,w,offset);
      const a=offset-w*.5-.207,b=offset+w*.5+.207;
      parapet(m,detail,ctx,place,yaw,edge-.337,0,-reach,a);
      parapet(m,detail,ctx,place,yaw,edge-.337,0,b,reach);
    }
    return {geometry:m.finish(),site:m.site,plan:{stairs}};
  });
  registerWalkablePlatform(entry,{width:164,depth:226,topY:0,baseY:-2.13,exact:true});
  supportSteps(entry,stairs);
}

// A compass of contrasting stone with paired leaf inlays. The stage
// cannot sit on the same plane as either the avenue or the flagstones.
function musicTerrace(ctx){
  const {x,z,y}=orchestra;
  const edges=[18.764,18.314],n=96;
  const entry=ctx.palaces.landmark(x,y,z,0,20,'music-terrace',()=>{
    const m=joinery(true);
    const cylinder=new T.CylinderGeometry(1,1,1,n);
    for(const [i,r] of edges.entries()){
      m.part(cylinder,i?0x9e947d:0x736e60,0,i?-.082:-.259,0,r,i?.164:.22,r,0,PI/n,0,PAVING);
    }
    function ring(start,end,tone,up=.011){
      const b=batch();
      b.strip(1,n,(i,j)=>{
        const a=(j+.5)*PI*2/n,r=i?end:start;
        return [r*sin(a),up,r*cos(a)];
      },true);
      m.surface(b.finish(),tone,false,1,STONE);
    }
    for(const [a,b,tone] of [[1.93,2.16,ink],[2.22,2.329,pale],[5.276,5.406,pale],
      [5.433,5.784,celadon],[5.828,5.921,ink],[11.53,11.797,ink],[12.007,12.124,pale],
      [16.843,16.989,ink],[17.031,17.476,pale],[17.616,17.891,celadon]])ring(a,b,tone);
    for(let i=0;i<48;i++){
      const a=i*PI/24;
      m.frame(0,0,0,a);
      for(const s of signs){
        m.box(i%3===2?ochre:ink,s*.237,-.016,17.259,.699,.078,.132,STONE,0,.498*s);
        if(i%3===0)m.box(celadon,s*.279,-.007,3.644,.243,.044,2.676,STONE,0,.252*s);
      }
      if(i%3===0)m.box(ochre,0,-.01,4.719,.346,.055,.346,STONE,0,PI/4);
      m.box(pale,0,-.005,11.681,.273,.058,.273,STONE,0,PI/4);
    }
    return {geometry:m.finish(),site:m.site};
  });
  for(const [i,r] of edges.entries())registerWalkablePlatform(entry,{
    width:2*r,depth:2*r,sides:n,topY:i?0:-.149,baseY:-.327,exact:true,
  });
}

function gardens(ctx){
  const {x,viewing:y}=place,kit=ctx.palaces;
  let season=0;
  for(const f of signs){
    const u=x+f*62.493,yaw=-f*half;
    for(const z of [1210.138,1389.862]){
      stelePavilion(kit,u,y,z,yaw,season++);
    }
    for(const z of [1251.627,1350.298]){
      const spec={w:43.547,d:6.163,bays:9,back:true};
      const entry=kit.landmark(u,y,z,yaw,24,'plaza-gallery',detail=>arcadeTimber(spec,detail));
      registerWalkablePlatform(entry,{width:spec.w+1.22,depth:spec.d+1.18,topY:.154,baseY:-.27,exact:true});
    }
    const trees=[
      [73.43,1195.58,2.483],[71.181,1221.56,1.817,'apricot'],[47.233,1196.187,1.871,'broadleaf'],
      [31.562,1201.415,2.163,'apricot'],[19.119,1213.673,2.364],
      [47.271,1221.883,1.786,'apricot'],[43.764,1241.479,1.953,'broadleaf'],
      [73.492,1257.52,2.474],[52.785,1267.319,1.766,'apricot'],[45.287,1281.60,2.385],
      [68.333,1287.179,1.921,'broadleaf'],[60.421,1299.725,1.534,'apricot'],
      [61.884,1319.517,2.163],[17.763,1317.037,2.246,'broadleaf'],[32.681,1323.786,2.307],
      [41.151,1332.376,1.729,'peach'],[72.372,1334.687,1.982],[73.282,1365.347,1.679,'apricot'],
      [44.107,1357.132,1.957,'apricot'],[43.871,1377.692,2.331],[30.418,1384.046,1.736,'broadleaf'],
      [22.153,1398.479,2.25,'apricot'],[54.447,1402.168,2.335],[73.481,1391.63,1.671,'peach'],
    ];
    for(let i=0;i<trees.length;i+=6) courtTrees(trees.slice(i,i+6));
    function courtTrees(group){
      courtyardTrees(kit,ctx.staticGroup,y,group.map(([v,z,s,k])=>[x+f*v,z,s,k]));
    }
    for(const [d,z] of [[11.427,1197],[26.377,1220],[42.346,1232],[42.346,1262],
      [42.346,1294],[73.122,1300],[70.137,1314],[10.912,1312],[20.877,1339.268],
      [24.932,1355],[20.877,1370.721],[16.833,1391.281],[54.667,1223],[54.667,1278],[54.667,1328],
      [54.667,1375],[37.681,1398]]){
      ctx.lanternSites.push({x:x+d*f,z,yaw:f<0?0:PI,gold:true,base:y});
    }
  }
}

export function ceremonialSquare(ctx){
  court(ctx);
  const altarTopY=sageAltar(ctx);
  const {x,z,viewing:plazaY}=altar;
  plazaGate(ctx.palaces,x,plazaY,1404.876);
  ctx.palaces.censer(x,plazaY+.011,1312,1.48);
  musicTerrace(ctx);
  courtBells(ctx.palaces);
  gardens(ctx);
  return {x,z,plazaY,altarTopY,statueHeight:99,doorPos:[x,orchestra.y,1372],
    labelPos:[x,altarTopY+105,z],arrivalPos:[x,plazaY+.14,1388],arrivalYaw:0};
}
