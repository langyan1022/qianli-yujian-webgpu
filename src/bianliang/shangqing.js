import * as T from 'three/webgpu';
import {joinery,half,signs,STONE,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {furnishTianwangOrLingguanHall,furnishDaoistSanqingHall,furnishRearSanctumHall} from '../song-interiors.js';
import {createSongPlaqueTexture} from '../song-city-landmarks.js';
import {sanctuaryHall} from './sanctuary-hall.js';
import {gardenBoundary} from './garden-boundary.js';
import {courtyardTrees} from './court-groves.js';

const base=3.24,axis=190,centre=-666;
const ash=0x827c6e,pale=0xb4ab97,deep=0x686456;
const naves=[
  {label:'靈官寶殿',z:-632,width:22,depth:10,terraceH:1,wallH:4.8,through:true,bays:3},
  {label:'三清寶殿',z:centre,width:32,depth:17,terraceH:2,wallH:6.6,doubleEave:true,bays:5},
  {label:'玉皇寶閣',z:-700,width:26,depth:13,terraceH:2,wallH:5.4,doubleEave:true,bays:5},
];

function court(kit){
  const entry=kit.landmark(axis,base,centre,0,56,'shangqing-court',()=>{
    const m=joinery(true);
    m.box(ash,0,-.565,0,56,1.022,96,STONE);
    m.box(0x948a76,0,-.037,0,55.967,.068,95.99,PAVING);
    // Lay the lighter ceremonial path in panels, with paired border strips.
    for(const f of signs){
      m.box(deep,f*4.221,.003,0,.331,.027,95.973,STONE);
      m.box(pale,f*4.11,.009,0,.063,.031,95.965,STONE);
    }
    for(let i=0;i<40;i++){
      const z=48-(i+.5)*2.4;
      m.box(i%3?0xada18a:0xa69986,0,.002,z,8.123,.029,2.385,PAVING);
    }
    return {site:m.site,geometry:m.finish()};
  });
  registerWalkablePlatform(entry,{width:56,depth:96,exact:true,topY:.014,baseY:-1.085});
  for(const k of signs)gardenBoundary(kit,axis+k*27.5,centre,base,false,95,4.08,true);
  gardenBoundary(kit,axis,centre-47.5,base,true,54.9,4.08,true);
}

function shrine(ctx,spec,plaqueMat){
  const {z,terraceH,width,depth,wallH}=spec;
  const room=new T.Group();
  room.position.set(axis,base,z);
  ctx.staticGroup.add(room);
  const interior={
    cx:0,cz:0,floorY:terraceH,width:width-1.1,depth:depth-1.1,height:wallH,
    colliders:ctx.colliders,colliderTransform:{ox:axis,oz:z,baseY:base,yaw:0,scale:1},
    withPointLight:!spec.through,
  };
  if(spec.through)furnishTianwangOrLingguanHall(room,{...interior,mode:'daoist'});
  else if(z===centre)furnishDaoistSanqingHall(room,{...interior,plaqueMat,statueScale:1.30});
  else furnishRearSanctumHall(room,{...interior,mode:'yuhuang'});
  ctx.buildings.push({x:axis,z,width,depth,kind:'shangqing-daoist-hall'});
}

export function shangqing(ctx,kit){
  court(kit);
  const plaque=ctx.makePlaqueMat(createSongPlaqueTexture({
    bgRgb:[20,42,54],borderRgb:[246,210,102],glyphs:['道','法','自','然'],
  }));
  for(const spec of naves){
    sanctuaryHall(kit,base,{x:axis,...spec});
    shrine(ctx,spec,plaque);
  }
  for(const k of signs)sanctuaryHall(kit,base,{
    x:axis+k*21.618,z:-647.25,width:14.8,depth:6.482,terraceH:.5,wallH:4.217,
    label:k>0?'斗姆殿':'三官殿',bays:3,yaw:-k*half,wing:true,
  });
  kit.censer(axis,base+.016,-648,.86);
  // The back lanes around the main terrace and both lines of steps are
  // left clear. Tree wells define the quiet corners of each courtyard.
  const wells=[
    [172.413,-624.528,1.271,'apricot'],[208.774,-626.356,1.364,'broadleaf'],
    [181.12,-620.795,1.176,'peach'],[200.976,-621.255,1.201],
    [179.127,-646.383,1.352],[200.692,-643.826,1.24,'apricot'],
    [165.214,-663.157,1.411,'broadleaf'],[214.588,-667.36,1.398],
    [166.296,-678.042,1.536],[213.766,-682.458,1.49,'peach'],
    [180.13,-682.818,1.257,'broadleaf'],[199.858,-682.865,1.251,'apricot'],
    [168.371,-699.325,1.639,'apricot'],[211.774,-703.479,1.766,'broadleaf'],
  ];
  courtyardTrees(kit,ctx.staticGroup,base,wells);
  for(const k of signs)for(const [x,z] of [[5.739,-620.735],[6.654,-643.387],[13.477,-651.168],
    [14.713,-685.764],[5.889,-682.452]]){
    ctx.lanternSites.push({x:axis+x*k,z,yaw:k>0?Math.PI:0,gold:true,base});
  }
  return {
    x:axis,y:base,z:centre,mainDoorPos:[axis,base+2,-657.1],
    mainLabelPos:[axis,base+22,centre],arrivalPos:[axis,base+.03,-650.5],
  };
}
