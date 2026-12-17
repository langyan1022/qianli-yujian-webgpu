import {chimeSize} from '../world/chime-stand.js';

// 《双阙》· original interlocking phrases for the plaza. One score drives
// the surfaces, wrist targets and audio contacts, even after a time seek.
export const orchestra={x:220,z:1355,y:3.348};
export const HEAD=.045, SHAFT=.417, RAIL=.915, STRIKE=1.239;
export const TICK=3/7, MEASURE=64, PERIOD=TICK*MEASURE;
const {sin,cos,atan2}=Math;

// The rows look inwards, leaving both processional lanes free.
function rack(i,role,color,kind,pitches,phrase){
  const dx=(i%2?1:-1)*9.793,dz=(i<2?-1:1)*4.223;
  const yaw=atan2(-dx,-dz),x=orchestra.x+dx,z=orchestra.z+dz;
  const notes=pitches.map((frequency,j)=>{
    const {u,girth,depth}=chimeSize(kind==='bell',j,i===1||i===2);
    return {u,girth,depth,frequency,x:x+cos(yaw)*u+sin(yaw)*RAIL,
      z:z-sin(yaw)*u+cos(yaw)*RAIL};
  });
  const score=phrase.map(([beat,j,accent])=>({
    at:beat*TICK,note:notes[j],hand:j>>1,level:accent??(.75+.061*sin(i*4+beat*.787)),
  }));
  return {i,x,z,yaw,kind,role:'song-'+role,color,notes,score};
}

export const racks=[
  rack(0,'commoner',2,'bell',[146.83,196,220,261.63],[
    [0,0,1],[6,1],[10,2],[16,0],[20,3],[24,2],[30,1],
    [32,0,.97],[37,2],[40,1],[46,0],[48,2],[52,3],[56,1],[60,0,.99],
  ]),
  rack(1,'woman-tan',0,'stone',[392,440,523.25,587.33],[
    [2,0],[3,1],[5,2],[8,1],[12,0],[18,1],[21,0],[22,2],[26,3],[28,2],
    [35,0],[38,1],[41,0],[42,1],[44,2],[49,3],[51,2],[54,1],[58,0],[60,3,.52],
  ]),
  rack(2,'woman',4,'stone',[523.25,587.33,659.25,783.99],[
    [4,1],[7,2],[9,1],[11,0],[14,1],[17,2],[19,3],[23,0],[27,2],[29,1],
    [33,1],[34,2],[36,3],[39,2],[43,1],[45,0],[50,1],[53,0],[55,1],[57,3],[59,2],
  ]),
  rack(3,'commoner',3,'bell',[261.63,293.66,329.63,392],[
    [0,1,.59],[4,2],[8,3],[13,0],[16,1],[20,2],[24,3],[28,1],
    [32,3,1],[36,2],[40,1],[44,0],[47,1],[48,3],[52,2],[56,0],[60,1,.79],
  ]),
];

const clamp=t=>Math.min(1,Math.max(0,t));
function ease(t){
  t=clamp(t);
  return t*t*(3-2*t);
}

export function stroke(rack,time,hand){
  const side=hand?-1:1;
  const period=rack.period??PERIOD;
  const modulo=time-Math.floor(time/period)*period;
  let hit,dt=Infinity;
  for(const event of rack.score){
    if(event.hand!==hand)continue;
    const t=modulo-event.at;
    const delay=t-period*Math.round(t/period);
    if(Math.abs(delay)<Math.abs(dt)){dt=delay;hit=event.note;}
  }
  // A subdivision lasts 429 ms. Return fully to guard before the
  // next blow on this hand, even across a bar line.
  const up=ease(1-Math.abs(dt+.104)/.104);
  const tap=ease(1-Math.abs(dt)/(dt<0?.124:.207));
  const aim=ease(1-Math.abs(dt)/.213);
  const breath=sin(time*1.872+side+rack.i*1.523)*.016;
  const u=hit.u;
  const dx=side*.082+(u*.821-side*.22)*aim;
  const dy=.661+up*.242-tap*.53;
  const dz=Math.sqrt(1-dx*dx-dy*dy);
  const tx=side*.271+(u-side*.271)*aim;
  const ty=(rack.strike??STRIKE)+(.157+breath)*(1-tap)+up*.114;
  const rest=.569+breath;
  const tz=rest+((rack.rail??RAIL)-hit.depth-HEAD-rest)*tap-up*.072;
  return {hand,x:tx-dx*SHAFT,y:ty-dy*SHAFT,z:tz-dz*SHAFT,dx,dy,dz,tap,aim};
}

// Trigger once when crossing a strike. Seeking or resuming a suspended
// tab never plays the missed bars as a single cluster.
export function sounded(rack,last,time,emit){
  if(!(time>last)||time-last>.29)return;
  const start=Math.floor(time/PERIOD)*PERIOD;
  for(const hit of rack.score){
    let at=start+hit.at;
    if(at>time)at-=PERIOD;
    if(at>last)emit(hit);
  }
}
