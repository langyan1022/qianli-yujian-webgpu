import {joinery,signs,PAVING,STONE} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {wineHouses} from './fanlou-towers.js';
import {forecourt} from './wine-yard.js';
import {wineHall} from './wine-hall.js';
import {flyingGalleries} from './fanlou-galleries.js';
import {wineCourt as f} from './fanlou-plan.js';

function pavement(){
  const m=joinery(true),{box}=m;
  box(0x928776,0,f.yard-.415,0,118.67,.83,104.73,PAVING);
  for(const s of signs){
    box(0x645d51,59.049*s,f.yard-.174,0,.636,.355,104.82,STONE);
    box(0x645d51,0,f.yard-.174,52.057*s,117.497,.355,.687,STONE);
    box(0x766958,s*5.84,f.yard-.049,33.427,.397,.127,36.623,STONE);
    box(0x786c57,s*6.317,f.yard-.048,33.427,.254,.103,36.623,STONE);
    for(let j=0;j<=27;j++){
      const u=15.612+1.298*j;
      box(j%2?0x8a7964:0x716354,5.539*s,f.yard-.042,u,.211,.105,1.293,STONE);
    }
  }
  return {geometry:m.finish(),site:m.site};
}

export function fanlou(ctx){
  const kit=ctx.palaces;
  const base=kit.landmark(f.x,f.base,f.z,0,81.77,'fanlou-pavement',pavement);
  registerWalkablePlatform(base,{width:118.67,depth:104.73,topY:f.yard,baseY:-.694,exact:true});
  forecourt(ctx);
  wineHouses(kit);
  kit.wine=wineHall(ctx);
  flyingGalleries(kit);
  return f.plinth;
}
