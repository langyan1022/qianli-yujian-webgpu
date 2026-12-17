// A shared profile for the timberwork, actor shoes and landing from flight.
// Road traffic has no height hint and must always stay below the bridge.
export const crossing={x:125,z:-630,top:10.34,rise:2.88,half:23.36,flat:3.84,width:6.16};
export const abutments=[-1,1].map(sign=>({
  sign,x:crossing.x+sign*30,z:crossing.z,stair:sign*3.84,
  ground:sign<0?2.62:3.12,steps:sign<0?45:42,
  width:13.32,depth:12.72,flight:3.21,tread:.329,rest:1.384,
}));
export function deckLevel(dx){
  const b=crossing;
  const t=Math.max(0,Math.abs(dx)-b.flat)/(b.half-b.flat);
  return b.top+b.rise*Math.max(0,1-t*t);
}
export function upperCrossing(x,z,foot){
  const b=crossing;
  if(!Number.isFinite(foot)||foot<b.top-.58||Math.abs(z-b.z)>b.width*.5||Math.abs(x-b.x)>b.half+.013)return null;
  const y=deckLevel(x-b.x);
  return foot>=y-.58?y:null;
}

// The long landing replaces one tread between each flight of fifteen.
export function stairPlan(a){
  const cuts=[],rise=(crossing.top-a.ground)/a.steps;
  let z=a.depth*.5;
  for(let i=0;i<a.steps;i++){
    const d=i===14||i===29?a.rest:a.tread;
    const y=crossing.top-rise*i;
    cuts.push({z,d,y});
    z+=d;
  }
  // The two level landings are much longer than one tread. Treat them
  // separately so a single long incline never cuts across their risers.
  const runs=[];
  for(const cut of cuts){
    const rest=cut.d>a.tread;
    if(!runs.length||rest!==runs.at(-1).rest)runs.push({start:cut.z,high:cut.y,rest});
    const run=runs.at(-1);
    run.end=cut.z+cut.d;
    run.low=cut.y;
  }
  return {cuts,end:z,rise,runs};
}
