import {gardenAt} from './outer-plan.js';
import {shoreDistance} from './lake-shores.js';

// Use the same exclusions for the offline tree plan and the small plants
// near the camera. The latter grow between, but never across, the plots.
export function capitalLand(world){
  const {groundAt:ground,roads,solidGrounder:g,roadCorridorGuard:guard,lots,courts}=world;
  const blocks=new Map();
  const cell=(x,z)=>Math.floor(x/32)*65536+Math.floor(z/32);
  for(const {samples,width} of roads){
    for(let i=1;i<samples.length;i++){
      const [x,,z]=samples[i-1],[x1,,z1]=samples[i];
      if(Math.max(Math.abs(x),Math.abs(x1))<1410&&Math.max(Math.abs(z),Math.abs(z1))<1490)continue;
      const r=width/2;
      const road=[Math.min(x,x1)-r,Math.min(z,z1)-r,Math.max(x,x1)+r,Math.max(z,z1)+r];
      for(let a=Math.floor((road[0]-6)/32);a<=Math.floor((road[2]+6)/32);a++)
        for(let b=Math.floor((road[1]-6)/32);b<=Math.floor((road[3]+6)/32);b++){
          const key=a*65536+b;
          if(!blocks.has(key))blocks.set(key,[]);
          blocks.get(key).push(road);
        }
    }
  }
  const urban=(x,z)=>Math.abs(x)<1534&&Math.abs(z)<1657;
  const mesh=ground.meshGroundAt;
  function clear(x,z,r=.249){
    // Each garden plants its own beds and lawn, including the long approach
    // beyond its front wall. Keep both baked trees and runtime ferns out.
    if(urban(x,z)||gardenAt(x,z))return false;
    if(x< -1440&&x> -1910&&z>139&&z<913){
      // The two courts have their own trees, plinths and saw-cut paths.
      // Bring the woods behind them, leaving direct views from the gates.
      if(x> -1574-r||Math.abs(x+1710)<47+r&&z>211-r&&z<292+r)return false;
      if(shoreDistance(x,z)<19+r||Math.abs(z-385)<12+r||Math.abs(z-700)<9+r)return false;
      if(Math.abs(ground.bianRiverCenterZ(x)-z)<ground.bianRiverHalfWAt(x)+13+r)return false;
    }
    if(ground.isWater(x,z,r+1.45)||guard.isBlocked(x,z,r+.18))return false;
    const street=blocks.get(cell(x,z));
    if(street)for(const [x0,z0,x1,z1] of street)if(x>x0-r&&x<x1+r&&z>z0-r&&z<z1+r)return false;
    if(Math.abs(x)>1980||Math.abs(z)>2110)return true;
    // Reserve the two approach markets, paths and irrigated beds.
    if(Math.abs(x-1660)<139&&Math.abs(z-1060)<211)return false;
    if(Math.abs(ground.bianRiverCenterZ(x)-z)<ground.bianRiverHalfWAt(x)+12)return false;
    const y=mesh(x,z);
    if(y<1.87||lots.at(x,z)||courts.at(x,z)||g.hitsColliderAtChest(x,y,z,r))return false;
    return !g.hitsSolidWall(x,y,z,r)&&!g.findSlabSwallowingFeet(x,y,z);
  }
  return {groundAt:mesh,isClearForMeadow:clear,urban};
}
