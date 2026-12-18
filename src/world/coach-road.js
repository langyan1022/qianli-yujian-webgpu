import {wheelTracks} from './coach-dimensions.js';

// The player stands 46 cm ahead of the axle. The front and rear hooves
// straddle the hitch centre 1.99 m ahead (see player-coach, road-horses).
const halfTrack=wheelTracks['carriage-noble-pavilion']*1.10;
const axle=-.46, hind=1.42, fore=2.46;
export const coachNose=3.19;

// Sample finite ground heights along the body, both tracks and the team.
// The slope allowance is per interval, so a rounded arch remains drivable
// while a short drop to dry ground cannot pass the river test by mistake.
export function coachRoad(sample){
  function fits(x,z,yaw,opts){
    const u=Math.sin(yaw),v=-Math.cos(yaw);
    const y=sample(x,z,1.14,opts);
    if(!Number.isFinite(y))return false;
    const ax=x+u*axle,az=z+v*axle;
    const mid=sample(ax,az,1.17,opts);
    if(!(Math.abs(y-mid)<=.26))return false;
    const left=sample(ax+v*halfTrack,az-u*halfTrack,.14,opts);
    const right=sample(ax-v*halfTrack,az+u*halfTrack,.14,opts);
    if(!(Math.abs(left-right)<=.34&&Math.abs(mid-left)<=.26&&Math.abs(mid-right)<=.26))return false;
    const tail=sample(x-1.5*u,z-1.5*v,.97,opts);
    if(!(Math.abs(mid-tail)<=.44))return false;
    const hitch=sample(x+u*.72,z+v*.72,.79,opts);
    const back=sample(x+u*hind,z+v*hind,.68,opts);
    if(!(Math.abs(hitch-y)<=.34&&Math.abs(back-hitch)<=.34))return false;
    const front=sample(x+u*fore,z+v*fore,.61,opts);
    const head=sample(x+u*coachNose,z+v*coachNose,.41,opts);
    return Math.abs(front-back)<=.45&&Math.abs(head-front)<=.35;
  }

  function run(x,z,yaw,steps){
    const dx=Math.sin(yaw)*2.28,dz=-Math.cos(yaw)*2.28;
    let i=0;
    while(i<steps&&fits(x+dx*i,z+dz*i,yaw))i++;
    return i;
  }

  // Keep the current view on a clear stretch. At a jetty or a gate, try
  // turning on the spot before looking farther away for a staging area.
  function start(x,z,heading){
    let best=null;
    for(const radius of [0,6,12,20,32,48,72,105,145,200]){
      for(let i=0;i<(radius?16:1);i++){
        const angle=i*Math.PI/8;
        const tx=x+radius*Math.cos(angle),tz=z+radius*Math.sin(angle);
        if(!Number.isFinite(sample(tx,tz,1.17)))continue;
        for(const yaw of [heading,0,Math.PI,-Math.PI/2,Math.PI/2,-Math.PI/4,Math.PI/4,-3*Math.PI/4,3*Math.PI/4]){
          const open=run(tx,tz,yaw,11);
          if(open>0&&(!best||open>best.open))best={x:tx,z:tz,yaw,open};
          if(open===11)return best;
        }
        if(best?.open>=5)return best;
      }
      if(best?.open>=2)return best;
    }
    return best;
  }

  return {fits,start,run};
}
