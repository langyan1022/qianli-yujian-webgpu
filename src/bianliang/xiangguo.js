import * as T from 'three/webgpu';
import {joinery,signs,half,STONE,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {furnishTianwangOrLingguanHall,furnishTempleBuddhaHall,furnishRearSanctumHall} from '../song-interiors.js';
import {xiangguoPaving,paveCourt} from './outer-courts.js';
import {courtyardTrees} from './court-groves.js';
import {gardenBoundary} from './garden-boundary.js';
import {sanctuaryHall} from './sanctuary-hall.js';
import {templeGate} from './temple-gate.js';

const {x:axis,z:centre}=xiangguoPaving;
const precinct='xiangguo',finish={jade:0x365354,red:0x853424,glaze:0x586048,tile:0x3e484a,paper:0xb99568};
const halls=[
  {label:'天王寶殿',z:347,width:34,depth:14,terraceH:1.5,wallH:5.6,through:true,bays:5,centreBay:1.443,stairWidth:10.663},
  {label:'大雄寶殿',z:301,width:46,depth:22,terraceH:2.6,wallH:7.4,doubleEave:true,bays:7},
  {label:'資聖藏經',z:261,width:34,depth:14,terraceH:2,wallH:5.8,doubleEave:true,bays:5},
];

function shrine(ctx,base,spec){
  const {z,width,depth,terraceH:floorY,wallH:height}=spec;
  const room=new T.Group();
  room.position.set(axis,base,z);
  ctx.staticGroup.add(room);
  const interior={cx:0,cz:0,floorY,height,width:width-1.2,depth:depth-1.2,
    colliders:ctx.colliders,withPointLight:!spec.through,
    colliderTransform:{ox:axis,oz:z,baseY:base,yaw:0,scale:1}};
  if(spec.through)furnishTianwangOrLingguanHall(room,{...interior,mode:'buddhist'});
  else if(spec===halls[1])furnishTempleBuddhaHall(room,{...interior,tripleBuddha:true,statueScale:1.48});
  else furnishRearSanctumHall(room,{...interior,mode:'sutra'});
  ctx.buildings.push({x:axis,z,width,depth,kind:'da-xiangguo-hall'});
}

function forecourt(kit,base){
  const entry=kit.landmark(axis,base,centre,0,66,'xiangguo-stone-paths',()=>{
    const m=joinery(true);
    // A broad worn approach crosses the threshold. The two narrower
    // paths turn past the censer and lead to the market under the trees.
    function path(x,z,turn,length,w){
      m.frame(x,0,z,turn);
      const n=Math.ceil(length/1.942),d=length/n;
      for(const side of signs){
        m.box(0x6c6a60,side*(w*.5+.093),.004,0,.18,.018,length,STONE);
        m.box(0xbcaf99,side*(w*.5+.217),.008,0,.053,.021,length,STONE);
      }
      for(let i=0;i<n;i++){
        const v=(i+.5)*d-length*.5;
        m.box(i%4===2?0xb6a58c:0xb8ab96,0,.006,v,w,.022,d-.016,PAVING);
      }
    }
    path(0,57.666,0,8.668,10.794);
    path(0,22.129,0,16.079,9.121);
    for(const k of signs){
      path(k*16.616,21,half,23.598,3.644);
      path(k*17.678,-24.465,half,35.357,3.458);
    }
    m.reset();
    for(let i=-10;i<=10;i++){
      const x=i*1.483;
      for(let k=0;k<2;k++){
        const y=-.124-.136*k,z=62.23+k*.462;
        m.box((i+k)%3?0x998e7b:0xa89d87,x,y-.153,z,1.473,.306,.466,STONE);
        m.box(0x7d7364,x,y-.054,z+.232,1.471,.078,.052,STONE);
      }
    }
    return {geometry:m.finish(),site:m.site};
  });
  for(let i=0;i<2;i++)registerWalkablePlatform(entry,{
    width:31.132,depth:.468,z:62.23+.462*i,topY:-.124-.136*i,baseY:-.466,exact:true,
  });
}

function gardens(ctx,base){
  const kit=ctx.palaces;
  for(const k of signs){
    const grove=(...plots)=>courtyardTrees(kit,ctx.staticGroup,base,
      plots.map(([u,z,r,s])=>[axis+k*u,z,r,s]));
    grove([20.783,359.367,1.649,'broadleaf'],[34.48,355.51,1.372,'peach'],
      [33,340,k>0?1.943:2.017],[61.074,350.813,1.913],[63.815,341.07,1.465,'broadleaf']);
    grove([37,310,k>0?1.635:1.518,'broadleaf'],[45.175,325.679,1.727,'apricot'],
      [63.46,328.765,1.589],[57.448,288.72,1.852,'broadleaf']);
    grove([23.169,278.157,1.604],[27.377,255.119,1.863,'broadleaf'],
      [40.969,249.356,1.59,'peach'],[44.359,268.519,1.653],
      [63.558,256.935,1.851,'apricot'],[64.22,275.037,2.037]);
    for(const [u,z] of [[7.983,359.677],[11.471,331.534],[10.213,320.547],
      [23.144,317.561],[43.751,316.22],[27.768,286.568],[8.193,276.359],[47.109,282.969]]){
      ctx.lanternSites.push({x:axis+k*u,z,yaw:k>0?Math.PI:0,gold:true,base});
    }
  }
}

export function xiangguo(ctx,ground){
  const {palaces:kit,staticGroup,addBox,songStonePave}=ctx;
  const base=ground+xiangguoPaving.rise;
  paveCourt(addBox,staticGroup,songStonePave,ground,xiangguoPaving);
  forecourt(kit,base);
  templeGate(kit,axis,base,363.65,'大相國寺');
  gardenBoundary(kit,axis,244,base,true,141.2,4.517,true);
  for(const k of signs){
    gardenBoundary(kit,axis+k*71,304.5,base,false,122.1,4.517,true);
    gardenBoundary(kit,axis+k*43.153,363.65,base,true,54.959,4.283,true);
    sanctuaryHall(kit,base,{
      x:axis+k*56,z:309,width:27,depth:12.9,terraceH:1.35,wallH:5.384,wing:true,bays:5,
      label:k>0?'伽藍殿':'羅漢堂',yaw:-k*half,precinct,finish,
    });
    kit.tower(axis+k*46,339,base,k>0?'drum':'bell');
  }
  for(const spec of halls){
    sanctuaryHall(kit,base,{x:axis,precinct,finish,...spec});
    shrine(ctx,base,spec);
  }
  gardens(ctx,base);
  kit.censer(axis,base+.017,326,.96);
  return {x:axis,y:base,z:centre,mainDoorPos:[axis,base+2.6,312.4],
    mainLabelPos:[axis,base+26.5,301],arrivalPos:[axis,base+.02,321.5]};
}
