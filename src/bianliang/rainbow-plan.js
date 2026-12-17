import { bridgeHeight } from './bridge-profile.js';
import { PAVING, TABLE } from './market-plan.js';

const trades=['fruit','steam','silk','tea'];
const colors=[0xb76731,0x36585e,0x9f4025,0xd2b57d,0x47604b,0x8b342d,0xce9345,0x3a686a];
const kinds={tea:'lady',steam:'hawker',fruit:'merchant',silk:'townsfolk'};
const shore=[-28.31,-20.83,-13.38,-4.46,4.76,13.12,20.13,28.46];

// Long tables stand across the slope. Each owner faces the carriageway,
// with room for a customer and sight lines between stalls to the river.
export function rainbowMarket(spec){
  const stalls=[],plans=[],colliders=[];
  const {bx,bz,width}=spec;
  for(const side of [-1,1]){
    const ux=-side;
    for(let i=0;i<shore.length;i++){
      const serial=81000+stalls.length;
      const x=side*(width*.5-2.718+(i%3)*.117);
      const z=shore[i]+side*.391*Math.sin(i*4.37+.381);
      const trade=trades[(side<0?i:6-i+8)%4];
      const dye=colors[(i+(side<0?1:4))%colors.length];
      const scX=.812,scZ=.741,sy=1.034;
      const y=bridgeHeight(spec,z,x)-PAVING*sy;
      const w=3.315,distance=1.854;
      const site={x:x+bx,z:z+bz,y,scX,scZ,sy};
      const standAt=trade==='silk'?.238:.327;
      const counter={trade,standAt,serial,site,distance,dye,r:2.33,w,side};
      stalls.push(counter);
      const path={x:site.x-ux*scZ*distance,z:site.z+side*scX*standAt,ux,uz:0,length:1};
      plans.push({kind:kinds[trade],path,counter,speed:0,pause:0,night:trade!=='fruit',phase:i/8});
      const r=scZ*1.06,d=w*scX/2;
      colliders.push({type:'box',tag:'rainbow-stall',
        min:[site.x-r,Math.min(bridgeHeight(spec,z-d),bridgeHeight(spec,z+d))-.053,site.z-d],
        max:[site.x+r,y+TABLE*sy+.112,site.z+d]});
    }
    for(const [i,z] of [-24.73,-8.615,0,8.893,24.38].entries()){
      const path={x:bx+side*(width/2-1.263),z:bz+z,ux:side*.979795897,uz:i%2?.2:-.2,length:1};
      plans.push({kind:['scholar','lady','porter','townsfolk','child'][i],path,
        speed:0,pause:0,night:i===1||i===3,phase:.318*i+side*.423});
    }
  }
  return {lanes:[{x:bx,z:bz,plans}],stalls,colliders};
}
