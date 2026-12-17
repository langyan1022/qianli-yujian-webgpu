import { walkRounds } from './stable-rounds.js';

// Short, dry routes from an actual wicket to a neighbour, lane or verge.
// No render-time searches. Keep an independent seed so a new errand never
// changes vegetation, smoke or the original cast.
export function homeGate(building) {
  const { footprint: f, courtyardFootprint: c, group } = building;
  const pair = c?.length === 10 ? [c[4], c[5]] : [f[2], f[3]];
  const x = (pair[0][0] + pair[1][0]) * .5;
  const z = (pair[0][1] + pair[1][1]) * .5;
  return { x, z, fx: Math.sin(group.rotation.y), fz: Math.cos(group.rotation.y) };
}

function nearestRoad(x,z,roads) {
  let best = 19 ** 2, result = null;
  for (const {samples,width} of roads) {
    for (let i=1; i<samples.length; i++) {
      const a=samples[i-1], b=samples[i];
      const vx=b[0]-a[0], vz=b[2]-a[2];
      const t=Math.max(0,Math.min(1,((x-a[0])*vx+(z-a[2])*vz)/(vx*vx+vz*vz || 1)));
      const dx=a[0]+vx*t-x, dz=a[2]+vz*t-z;
      const d2=dx*dx+dz*dz;
      if (d2>=best || d2<12.25) continue;
      const length=Math.sqrt(d2);
      best=d2;
      result={ ux:dx/length, uz:dz/length, length:length-Math.min(1.65,(width??2)*.28) };
    }
  }
  return result;
}

export function homeErrands(buildings, { groundAt, surfaceAt=groundAt, occupied, nearbyRoads, clear }) {
  const paths = [], guard=groundAt.collisionGuard;
  const used=new Map();
  const key=(x,z)=>Math.floor(x/12)*65536+Math.floor(z/12);
  function reserve(x,z) {
    const cell=key(x,z);
    if(!used.has(cell))used.set(cell,[]);
    used.get(cell).push([x,z]);
  }
  for(const {position:p} of occupied)reserve(p.x,p.z);
  function covered(x,z,d) {
    const cell=key(x,z);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const list=used.get(cell+i*65536+j);
      if(list?.some(([px,pz])=>(px-x)**2+(pz-z)**2<d*d))return true;
    }
    return false;
  }
  function safe(x,z) {
    if(guard?.pointInObstacle(x,z,.46,'walker') || groundAt.isInPaddy?.(x,z,.3))return;
    const ground=groundAt(x,z);
    if(!(ground>.62))return;
    const y=surfaceAt(x,z);
    if(y-ground>.44||!clear(x,y,z))return;
    // Both feet need support, even on the outside of a curved quay.
    for(const side of [-.19,.19]){
      const across=surfaceAt(x+side,z)-y;
      const along=surfaceAt(x,z+side)-y;
      if(across>.18||across<-.29||along>.18||along<-.29)return;
    }
    return y;
  }
  let seed=916533;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const house of buildings) {
    if(!house.group || house.footprint?.length<4 || house.isWatermill || house.group.name.includes('watermill'))continue;
    const {x,z,fx,fz}=homeGate(house);
    if(covered(x,z,8.75))continue;
    let sx,sz,y;
    for (const d of [.83,1.48,2.36,3.42]) {
      sx=x+d*fx; sz=z+d*fz;
      y=safe(sx,sz);
      if(y!==undefined)break;
    }
    if(y===undefined || covered(sx,sz,7.6))continue;
    const road=nearestRoad(sx,sz,nearbyRoads(sx,sz));
    const sign=rnd()>.5?1:-1;
    const directions=[0,sign*1.44,-sign*1.44,sign*.72,-sign*.72];
    let best=null;
    for(let k=road?-1:0;k<directions.length;k++) {
      const angle=directions[k] || 0;
      const ux=k<0?road.ux:fx*Math.cos(angle)+fz*Math.sin(angle);
      const uz=k<0?road.uz:fz*Math.cos(angle)-fx*Math.sin(angle);
      const length=k<0?road.length:5.8+rnd()*6.7;
      const count=Math.ceil(length/.4);
      const points=[[sx,y,sz]], distances=[0];
      let py=y;
      for(let j=1;j<=count;j++) {
        const d=length*j/count;
        const px=sx+ux*d,pz=sz+uz*d,h=safe(px,pz);
        if(h===undefined || Math.abs(h-py)>.295 || covered(px,pz,1.58))break;
        if(guard?.segmentHitsObstacle(points.at(-1)[0],points.at(-1)[2],px,pz,.43,'walker'))break;
        points.push([px,h,pz]);distances.push(d);py=h;
      }
      const actual=distances.at(-1);
      if(actual>3.45 && (!best||actual>best.length)) {
        best={points,distances,length:actual,purpose:k<0&&actual>length-.5?'market':'neighbour'};
      }
      if(actual>5.15)break;
    }
    if(!best)continue;
    reserve(sx,sz);
    const last=best.points.at(-1);
    reserve(last[0],last[2]);
    best.carrying=best.length>6 && rnd()<(best.purpose==='market'?.48:.16);
    best.phase=rnd();
    best.speed=(best.carrying?.82:.94)+rnd()*.24;
    best.pause=2.4+rnd()*5.2;
    best.opens=5.2+2.05*rnd();
    best.closes=18.3+rnd()*3.45;
    paths.push(best);
  }
  return paths;
}

// Both the rig and the lightweight fallback use exactly the same path clock.
export function walkVillagePath(actor, elapsed, dt, surfaceAt) {
  const data=actor.userData,{path,speed}=data;
  if(data.seat) {
    actor.position.fromArray(path.points[0]);
    data.seat.turn*=Math.exp(-dt*3);
    return 0;
  }
  if(path.stations)return walkRounds(actor,elapsed,dt,surfaceAt);
  if(data.grip) {
    const diff=path.turn-data.heading;
    data.heading+=Math.atan2(Math.sin(diff),Math.cos(diff))*(dt>0?1-Math.exp(-dt*7):1);
    return 0;
  }
  const travel=path.length/speed,pause=path.pause??1.5,half=travel+pause;
  const cycle=2*half, t=(elapsed-(data.restTime??0)+data.phase*cycle)%cycle;
  const q=t%half, forward=t<half, walking=q<travel;
  let distance=Math.min(path.length,q*speed);
  if(!forward)distance=path.length-distance;
  let i=1;
  while(i<path.distances.length-1 && path.distances[i]<distance)i++;
  const a=path.points[i-1],b=path.points[i];
  const u=(distance-path.distances[i-1])/(path.distances[i]-path.distances[i-1]||1);
  const x=a[0]+u*(b[0]-a[0]),z=a[2]+u*(b[2]-a[2]);
  const turn=Math.max(0,Math.min(1,(q-half+1.18)/1.04));
  let yaw=Math.atan2(b[0]-a[0],b[2]-a[2])+(forward?0:Math.PI);
  if (data.chore) {
    // Turn into the task, then turn onto the return leg before stepping.
    const hold=Math.max(0,Math.min(1,(q-travel)/.55,(half-q)/.55));
    const towardWork=hold*hold*(3-2*hold);
    if (q>travel+pause*.5) yaw+=Math.PI;
    yaw+=Math.atan2(Math.sin(path.turn-yaw),Math.cos(path.turn-yaw))*towardWork;
    data.effort=towardWork;
    data.pose=path.twine&&!forward?'tie-beans':data.chore;
  } else yaw+=Math.PI*turn*turn*(3-2*turn);
  const deck=path.heightAt?Math.max(path.heightAt(x,z),a[1]+u*(b[1]-a[1])):-16;
  // Paddy water already has depth in surfaceAt. Never sink the soles
  // through the field bed a second time when the earth comes up under it.
  const floor=Math.max(surfaceAt(x,z),deck);
  const y=path.wade?Math.max(floor,a[1]+u*(b[1]-a[1])-path.wade)+.002:floor+.015;
  actor.position.set(x,y,z);
  data.heading+=Math.atan2(Math.sin(yaw-data.heading),Math.cos(yaw-data.heading))*(dt>0?1-Math.exp(-dt*8):1);
  data.stride=(forward?distance:2*path.length-distance)/1.24;
  return walking?1:0;
}
