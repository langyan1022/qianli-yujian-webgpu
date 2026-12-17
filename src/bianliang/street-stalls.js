import {PAVING,TABLE} from './market-plan.js';

const owners={steam:'hawker',fruit:'merchant',tea:'lady',silk:'townsfolk',
  ink:'scholar',book:'scholar',scent:'lady',flower:'lady',porcelain:'merchant'};
const cloth=[0x9c412b,0x42605e,0x9c6130,0xb99866,0x344858,0xa04538,0x50614a,0x98703e];
export function rowsOfStalls({x:bx,z:bz},base,rows,stock,firstId,tag){
  const lanes=[],stalls=[],colliders=[];
  for(const side of [-1,1])for(const [u,depths] of rows){
    const plans=[],row=lanes.length;
    for(const [i,z] of depths.entries()){
      const [trade,...vendor]=stock[row][i];
      const serial=firstId+stalls.length;
      const dye=cloth[(3*row+i*5)%cloth.length];
      const scX=.907+.065*Math.sin(serial),scZ=.898,sy=1.051;
      const x=bx+side*(u+.37*Math.cos(serial*1.73));
      const site={x,y:base-PAVING*sy,z,scX,scZ,sy};
      const distance=1.854,standAt=trade==='flower'?.513:i%2?.331:-.312,w=3.315;
      const counter={trade,vendor,serial,site,standAt,distance,dye,r:2.331+.086*Math.cos(serial),w,side};
      const path={x:x+side*distance*scZ,z:z+side*scX*standAt,ux:-side,uz:0,length:1};
      const night=trade==='steam'||trade==='tea';
      plans.push({kind:owners[trade],path,counter,speed:0,pause:0,night,phase:serial*.618%1});
      stalls.push(counter);
      const h=scZ*1.06,d=w*scX/2;
      colliders.push({type:'box',tag:tag+'-stall',min:[x-h,base-.042,z-d],
        max:[x+h,site.y+TABLE*sy+.105,z+d]});
    }
    lanes.push({x:bx+side*u,z:(depths[0]+depths.at(-1))*.5,plans});
  }
  return {bx,bz,lanes,stalls,colliders};
}
