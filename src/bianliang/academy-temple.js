import * as T from 'three/webgpu';
import {joinery,signs,half,STONE,PAINT} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {furnishConfucianDachengHall} from '../song-interiors.js';
import {getSongCityLandmarkMaterials} from '../landmarks/song-landmark-materials.js';
import {gardenBoundary} from './garden-boundary.js';
import {arcadeTimber} from './palace-arcades.js';
import {sanctuaryHall} from './sanctuary-hall.js';
import {templeGate} from './temple-gate.js';
import {courtyardTrees} from './court-groves.js';
import {academy} from './academy-water.js';
import {academyPaving} from './academy-paving.js';
import {scholarBridge} from './academy-bridge.js';

const {x,z,floor}=academy;
const precinct='taixue',finish={red:0x7c3427,jade:0x295656,tile:0x364440,glaze:0x486757,paper:0xbd9d6b};

function sidePortal(detail){
  const m=joinery(true);
  for(const f of signs){
    m.post(2.56*f,0,.234,3.573,.261,0x703326);
    detail.add('columnBase',2.56*f,.236,0,.273);
    m.box(0x958c79,2.56*f,.105,0,.886,.235,1.549,STONE);
    m.solid(2.56*f,0,0,.856,.326,1.544,'threshold');
    detail.add('corbel',2.56*f,3.596,0,.52);
    m.strut([2.56*f,2.787,0],[1.662*f,3.48,0],.173,.157,0x633820);
  }
  m.box(0x643321,0,3.62,0,6.281,.336,.498,PAINT);
  m.box(0x32534d,0,4.126,0,6.397,.722,1.469,PAINT);
  m.solid(0,3.421,0,6.23,1.091,1.57,'gate-beam');
  m.roof(0,4.287,0,7.423,4.447,1.919,{tone:finish.tile,trim:finish.glaze});
  return {geometry:m.finish(),site:m.site};
}

function walls(kit){
  const side=42.06,north=1008.74,south=1099.341;
  templeGate(kit,x,floor,south,'太學');
  gardenBoundary(kit,x,north,floor,true,2*side,4.124,true);
  for(const s of signs){
    const u=x+s*side;
    for(const [a,b] of [[north,1059.211],[1064.665,south]]){
      gardenBoundary(kit,u,(a+b)*.5,floor,false,b-a,3.942,true);
    }
    kit.landmark(u,floor,1061.938,s*half,4.7,'academy-side-portal',sidePortal);
    gardenBoundary(kit,x+s*28.865,south,floor,true,26.341,3.981,true);
  }
}

function dacheng(ctx){
  // Keep the five original sculpted figures and offering table. Scale
  // the chamber around the actual furnishing dimensions and register its
  // floor relative to the raised paving, including the stone facing.
  const scale=1.8,cz=z-6.8*scale,terraceH=2,top=terraceH+.009;
  const width=26.512,depth=16.394,wallH=8.734;
  const plan=sanctuaryHall(ctx.palaces,floor,{
    x,z:cz,width,depth,terraceH,wallH,precinct,finish,centreBay:1.352,
    label:'大成寶殿',doubleEave:true,bays:5,stairWidth:8.322,
  });
  const room=new T.Group();
  room.name='taixue-interior';
  room.position.set(x,floor,cz);
  room.scale.setScalar(scale);
  ctx.staticGroup.add(room);
  furnishConfucianDachengHall(room,{
    cx:0,cz:0,floorY:(terraceH-.004)/scale-.05,paved:true,
    plaqueMat:getSongCityLandmarkMaterials().plaqueDachengDian,colliders:ctx.colliders,
    colliderTransform:{ox:x,oz:cz,baseY:floor,scale,yaw:0},
  });
  ctx.buildings.push({x,z:cz,width,depth,kind:'taixue-hall'});
  const door=plan.d*.5-plan.walk;
  return {x,z,y:floor,yaw:0,scale,doorPos:[x,floor+top,cz+door+.371],
    arrivalPos:[x,floor+top+.14,cz+door+1.357],
    labelPos:[x,floor+plan.eaves+plan.lift+plan.high+1.622,cz]};
}

function annexes(ctx){
  const kit=ctx.palaces;
  sanctuaryHall(kit,floor,{x,z:1017.123,width:21.367,depth:8.472,terraceH:1.131,
    wallH:4.991,wing:true,bays:5,label:'尊經閣',doubleEave:true,precinct,finish});
  for(const f of signs){
    const yaw=-f*half;
    sanctuaryHall(kit,floor,{
      x:x+32.694*f,z:1041.836,width:23.763,depth:9.259,terraceH:1,wallH:5.057,
      wing:true,bays:5,label:f>0?'明倫堂':'崇文堂',yaw,precinct,finish,
    });
    const spec={w:24.588,d:6.307,bays:5,back:true};
    const gallery=kit.landmark(x+33.35*f,floor,1083.551,yaw,14.37,
      'taixue-arcade',detail=>arcadeTimber(spec,detail));
    registerWalkablePlatform(gallery,{width:spec.w+1.22,depth:spec.d+1.18,
      topY:.154,baseY:-.294,exact:true});
    for(const bed of [
      [[34.656,1016.577,1.957],[23.51,1017.964,1.872,'apricot'],[17.92,1021.714,1.189,'broadleaf']],
      [[18.117,1032.036,1.364],[18.653,1049.898,1.458,'apricot'],[33.211,1057.167,1.448,'peach']],
      [[11.074,1057.823,1.584],[26.611,1067.719,1.931,'apricot'],[27.12,1078.393,1.561]],
      [[13.863,1083.298,1.561,'broadleaf'],[19.624,1094.911,1.628,'apricot'],[27.927,1091.632,1.841]],
    ])courtyardTrees(kit,ctx.staticGroup,floor,bed.map(([u,v,a,k])=>[x+u*f,v,a,k]));
    for(const [u,v] of [[5.506,1086.376],[16.772,1080.934],[13.619,1065.279],
      [7.023,1056.471],[19.409,1037.828],[10.838,1024.184],[26.217,1058.34],[25.732,1085.782]]){
      ctx.lanternSites.push({x:x+u*f,z:v,yaw:f<0?0:Math.PI,gold:true,base:floor});
    }
  }
}

export function academyTemple(ctx){
  academyPaving(ctx);
  scholarBridge(ctx.palaces);
  walls(ctx.palaces);
  annexes(ctx);
  return dacheng(ctx);
}
