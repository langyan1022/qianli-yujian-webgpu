import {kaibao,tianqing} from './pagoda-profile.js';
import {pagodaSteps} from './pagoda-steps.js';
import {raisePagoda} from './pagoda-frame.js';
import {paveCourt,kaibaoPaving} from './outer-courts.js';
import {courtyardTrees} from './court-groves.js';
import {gardenBoundary} from './garden-boundary.js';

function precinct(ctx,p,trees,lights){
  pagodaSteps(ctx,p);
  raisePagoda(ctx,p);
  courtyardTrees(ctx.palaces,ctx.staticGroup,p.viewing,
    trees.map(([u,v,...rest])=>[p.x+u,p.z+v,...rest]));
  for(const [u,v] of lights)ctx.lanternSites.push({
    x:p.x+u,z:p.z+v,yaw:u<0?0:Math.PI,gold:true,base:p.viewing,
  });
}

function kaibaoCourt(ctx,py){
  const {palaces,staticGroup,km,addBox,groundChecks}=ctx;
  const {x,z,viewing:y}=kaibao;
  addBox(staticGroup,[105.947,5.2,113.947],[x,py-2,z],km.ashlarDark,null,5);
  paveCourt(addBox,staticGroup,ctx.songStonePave,py,kaibaoPaving);
  groundChecks.push({name:'kaibao-iron-pagoda-base',x,z,baseY:py-4.6});
  gardenBoundary(palaces,x-52.437,z,y,false,112.794,3.82,true);
  gardenBoundary(palaces,x,z-56.368,y,true,104.22,3.82,true);
  precinct(ctx,kaibao,[
    [-34,24,2.331],[34,24,2.193],[-41,38,1.72,'apricot'],[44,36,1.57,'peach'],
    [41,11,1.914,'broadleaf'],[-38,3,2.41,'broadleaf'],[-44,-18,2.16],
    [35,-17,1.953],[-34,-36,1.845,'peach'],[-29,-43,2.337,'broadleaf'],
    [-12,-32,2.27],[13,-41,2.231,'broadleaf'],[41,-36,2.046,'apricot'],
    [31,-32,1.554,'peach'],[2,-44,1.876,'apricot'],
  ],[[-22,24],[22,24],[-26,-24],[26,-24],[48,-12],[48,12],
    [-17,12],[17,12],[-13,-20],[13,-20],[-8,-42],[7,-42],[-36,47],[36,47]]);
  ctx.buildSongImperialHall({role:'gate',label:'開寶寺',x,z:z+44,width:34,depth:16,
    terraceH:2.0,tiers:2,wallH:5.4,doubleEave:false,tileMat:ctx.songPalaceTile,
    forecourt:py+.02,groundLanding:1,rearCourt:y,baseY:y});
  for(const side of [-1,1])palaces.censer(x+side*11.95,y,z+29,.973);
  ctx.addSongGardenPavilion(710,-1040,{size:11.5,tileMat:ctx.songEmeraldGlaze,overWater:true});
}

export function pagodaCourts(ctx,reserveBox,py){
  reserveBox(kaibao.x,kaibao.z,68,72);
  kaibaoCourt(ctx,py);
  const {x,z}=tianqing;
  reserveBox(x,z,52,52);
  ctx.groundChecks.push({name:'tianqing-fanta-pagoda',x,z,baseY:tianqing.viewing-4.4845});
  precinct(ctx,tianqing,[
    [-16.391,16.736,1.737],[17.234,16.423,1.843,'broadleaf'],
    [-16.176,-17.871,1.349,'apricot'],[16.382,-16.346,2.132],
  ],[[-8,18],[8,18],[-9,-18],[9,-18],[-20.713,-8],[20.713,8]]);
}
