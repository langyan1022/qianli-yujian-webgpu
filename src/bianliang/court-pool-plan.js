import {BIANLIANG_SPEC} from '../bianliang-terrain-water.js';
import {estates,residenceAt} from './estate-plan.js';
import {innerGardens} from './court-parcels.js';
import {yujinPools} from './outer-plan.js';
import {pavementTop} from './creek-crossings.js';

// Shared optically wet edge for stonework, lilies, carp and foot probes.
// The paving remains under the raised basins and never crosses the water.
export const pools=innerGardens.water.map(([x,z,w,d])=>{
  const y=BIANLIANG_SPEC.palaceGroundY+pavementTop(x,z);
  return {x,z,w,d,y,cut:Math.min(w,d)*.221,water:y+.455,bed:y+.053,lip:y+.659};
});

export function inPool(pool,x,z,pad=0){
  const a=pool.w*.5-Math.abs(x-pool.x),b=pool.d*.5-Math.abs(z-pool.z);
  const edge=.416-pad;
  if(pool.circular)return Math.hypot(x-pool.x,z-pool.z)<pool.w*.5-edge;
  return a>edge&&b>edge&&a+b>pool.cut+edge*Math.SQRT2;
}

const west=Math.min(...pools.map(p=>p.x-p.w*.5)),east=Math.max(...pools.map(p=>p.x+p.w*.5));
const north=Math.min(...pools.map(p=>p.z-p.d*.5)),south=Math.max(...pools.map(p=>p.z+p.d*.5));

export const householdPools=estates.map(p=>p.pond);
export const allPools=[...pools,...householdPools,...yujinPools];

export function courtPoolAt(x,z,pad=0){
  if(z>1690-pad&&z<1771+pad){
    for(const pool of yujinPools)if(inPool(pool,x,z,pad))return pool;
    return null;
  }
  const garden=residenceAt(x,z)?.pond;
  if(garden&&inPool(garden,x,z,pad))return garden;
  if(z>south+pad||z<north-pad||x<west-pad||x>east+pad)return null;
  for(const pool of pools)if(inPool(pool,x,z,pad))return pool;
  return null;
}

export function poolCarp(){
  const fish=[];
  for(const {x,z,w,d,water} of allPools){
    for(let j=0;j<7;j++){
      // Two concentric shoals leave the shallows under the leaves clear.
      const inner=j>=4;
      const a=(inner?(j-4)/3:j*.25)*2*Math.PI;
      const radius=inner?.142:.304;
      fish.push({motion:'orbit',cx:x,cz:z,rx:radius*w,rz:radius*d,water,
        y:water-(inner?.231:.163),angle:a+.15,angSpeed:inner?-.218:.163,
        scale:.833+.191*Math.cos(j*2.331),phase:a+z,rate:3.27,gaitAmp:.139,nodAmp:.03});
    }
  }
  return fish;
}
