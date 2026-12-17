import {quayPoint} from './fishing-plan.js';

export const stop={
  width:10.574,back:-3.209,front:2.495,run:.339,rise:.159,stepW:2.421,
  door:1.118,horse:-4.082,manger:.842,seat:3.556,table:-.615,top:.772,
  counter:-1.493,service:-.818,side:-2.827,roof:3.306,
};

// The survey frame faces out to the road. Compute the height of the full
// rotated footprint, including the bay where the post horse is tethered.
export function relayStation(x,z,yaw,seed,ground){
  const {front,back,width,door,run,rise}=stop;
  const p={x,z,yaw,s:Math.sin(yaw),c:Math.cos(yaw),seed,id:'song-post-station-'+(seed+1)};
  const height=(u,v)=>{
    const q=quayPoint(p,u,v);
    return ground(q.x,q.z);
  };
  let high=-Infinity;
  for(let j=0;j<=10;j++)for(let i=-7;i<=7;i++)
    high=Math.max(high,height(width*i/14,back+(front-back)*j/10));
  p.y=Math.ceil((high+.084)*40)/40;
  p.steps=0;
  // On a cross slope it is the lower corner of the last stone, not
  // its centre, that decides whether we need one more buried tread.
  for(;p.steps<9;p.steps++){
    const z=front+run*p.steps;
    const base=Math.min(height(door-.944,z),height(door,z),height(door+.944,z));
    if(p.y-p.steps*rise-base<=.171)break;
  }
  p.approach=front+p.steps*run;
  return p;
}

export function relayHeight(p,v){
  return p.y-stop.rise*Math.min(p.steps,Math.max(0,Math.ceil((v-stop.front)/stop.run)));
}

export function remount(p){
  const size=.956+.025*(p.seed%3);
  const at=quayPoint(p,stop.horse,stop.manger-1.046*size);
  return {...at,y:p.y,yaw:p.yaw,size,phase:p.seed*1.482,posture:p.seed%3===1?'Feed':'Rest'};
}

export function reserveStation(p,ground){
  const {front,back,width,stepW,door}=stop;
  const reserve=(u,v,w,d)=>{
    const {x,z}=quayPoint(p,u,v);
    const ex=(w*Math.abs(p.c)+d*Math.abs(p.s))*.5+.228;
    const ez=(w*Math.abs(p.s)+d*Math.abs(p.c))*.5+.228;
    ground.addPavedZone?.(x-ex,x+ex,z-ez,z+ez);
    ground.collisionGuard?.registerObstacle({x,z,width:w,depth:d,yaw:p.yaw,
      kind:'post-station',ref:{userData:{hasPhysicalWalls:true}}});
  };
  reserve(0,(front+back)/2,width,front-back);
  if(p.steps)reserve(door,(front+p.approach)/2,stepW,p.approach-front);
}
