// Discs in the axle frame. Include the rear panel, both wheels,
// shafts, harness and muzzle. Avoid a single very large circle that
// would also block the footpath on either side of the carriage.
const coach = [[-.74,1.08],[0,1.16],[.54,1.095],[1.37,.689],[2.16,.56],[2.87,.508],[3.26,.407]];
const horse = [[-.657,.496],[0,.621],[.733,.49],[1.04,.345]];
const donkey = [[-.599,.434],[0,.532],[.605,.397]];
const shape = v => v.kind === 'carriage' ? coach : v.kind === 'donkey' ? donkey : horse;

function size(v) {
  const s = v.scale ?? 1;
  if (v.kind === 'carriage') return s*(v._bodyScale ?? .96);
  if (v.kind === 'donkey') return Math.min(1.22,s);
  return Math.max(1.01,Math.min(1.12,.829*s));
}

export function collectTraffic(v,y,add) {
  const scale = size(v);
  for (const [d,r] of shape(v)) {
    add(v.curX+d*scale*v.ux,y,v.curZ+d*scale*v.uz,r*scale,v.kind==='donkey'?1.65:2.66);
  }
}

// Same outline as the player's contact solver, evaluated on an upcoming
// pose. Positive distances are clear of both bodies (in metres).
export function trafficGap(v,x,z,ux,uz,p) {
  const dx=p.x-x,dz=p.z-z;
  const scale=size(v);
  const u=dx*ux+dz*uz, h=dx*uz-dz*ux;
  let gap=Infinity;
  for (const [d,r] of shape(v)) {
    const a=u-d*scale;
    gap=Math.min(gap,Math.sqrt(a*a+h*h)-r*scale);
  }
  return gap-.34;
}

// Sample the route, not the current heading: on the return arc a
// horse sweeps across the street even when the axle barely moves.
// readPose(offsetSeconds) may reuse a single scratch object.
export function yieldPace(v,p,speed,readPose) {
  const braking=.54*speed+.48;
  const horizon=(braking+.93)/speed;
  const steps=Math.ceil(horizon*speed/.38);
  let prev=Infinity;
  for(let i=0;i<=steps;i++){
    const t=horizon*i/steps;
    const q=readPose(t);
    const gap=trafficGap(v,q.x,q.z,q.ux,q.uz,p);
    if(i && gap < .478 && gap < prev-.00001){
      // Interpolate the point at which the remaining buffer runs out.
      const frac=Math.min(1,Math.max(0,(prev-.478)/(prev-gap)));
      const free=(i-1+frac)*horizon*speed/steps;
      if(free<.086)return 0;
      return Math.min(1,free/braking);
    }
    prev=gap;
  }
  return 1;
}
