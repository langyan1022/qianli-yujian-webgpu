import {roadLift} from './road-profile.js';

const {sin,cos,atan2,hypot,abs,max,min,PI}=Math;
const mix=(a,b,t)=>a+t*(b-a);
function ease(x){
  const t=max(0,min(1,x));
  return t*t*(3-2*t);
}

// At a roadside relay the horse needs a clear approach, a return lane
// and enough room to put its head around a bend. A short feeder ending
// at the water is served from the stable instead of circling in place.
export function postalRoute({samples,width,site},ground){
  if(width<2.1)return;
  const pts=[];
  let dist=0,nearest=Infinity,gate=0;
  for(const [x,y,z] of samples){
    const last=pts.at(-1);
    if(last){
      const d=hypot(x-last.x,z-last.z);
      if(d<.012)continue;
      dist+=d;
    }
    const delta=hypot(x-site.x,z-site.z);
    if(delta<nearest){nearest=delta;gate=dist;}
    pts.push({x,y,z,dist});
  }
  if(dist<34)return;
  const lane=min(1.29,.208*width),radius=min(1.78,width*.474);
  const margin=radius+1.84;
  const run=dist-2*margin;
  const half=run+PI*radius;
  const route={site,pts,gate:gate-margin,run,margin,lane,radius,half,length:2*half,
    speed:3.592+(site.seed*1.137)%1.56};
  // A full horse profile clears the side of the road and its surroundings.
  for(const p of pts){
    const y=ground(p.x,p.z);
    if(y<.43||abs(y-p.y)>.145||ground.collisionGuard?.pointInObstacle(p.x,p.z,radius+.527))return;
  }
  return route;
}

function center(route,u,out){
  const {pts,margin}=route;
  const d=margin+u;
  let a=0,b=pts.length-1;
  while(a+1<b){
    const mid=(a+b)>>1;
    if(pts[mid].dist>d)b=mid;
    else a=mid;
  }
  const from=pts[a],to=pts[b],len=to.dist-from.dist;
  const f=(d-from.dist)/len;
  out.x=mix(from.x,to.x,f);
  out.z=mix(from.z,to.z,f);
  out.tx=(to.x-from.x)/len;
  out.tz=(to.z-from.z)/len;
  return out;
}

function point(route,s,swerve,out){
  const {run,radius,half,lane}=route;
  const forward=s<half;
  const phase=forward?s:s-half;
  const sign=forward?1:-1;
  const u=min(run,phase);
  const {x,z,tx,tz}=center(route,forward?u:run-u,out);
  const r=max(0,min(u,run-u));
  const turn=max(0,(phase-run)/radius);
  const tangent=sign*sin(turn)*radius;
  const lateral=sign*cos(turn)*mix(radius,lane+swerve,ease(r/5.23));
  out.x=x+tx*tangent+tz*lateral;
  out.z=z+tz*tangent-tx*lateral;
  out.toBend=r;
  out.toGate=abs((forward?u:run-u)-route.gate);
  return out;
}

export function dispatchRider(route,ground){
  const {site,run,gate}=route;
  const start=min(run-1.863,max(1.863,gate+(site.seed%2?2.953:-3.262)));
  const state={route,distance:start,scale:1.246+.016*(site.seed%3),
    speed:0,phase:.243+site.seed*.163,swerve:0,passSide:0,cruiseSpeed:0,moving:false,
    near:{},before:{},after:{},heightFn:(x,z)=>ground(x,z)+roadLift};
  sample(state);
  return state;
}

function sample(v){
  const {route,distance:d,swerve}=v;
  const p=point(route,d,swerve,v.near);
  const q=point(route,(d-.194+route.length)%route.length,swerve,v.before);
  const r=point(route,(d+.194)%route.length,swerve,v.after);
  v.curX=p.x;
  v.curZ=p.z;
  v.yaw=atan2(r.x-q.x,r.z-q.z);
  v.fx=sin(v.yaw);
  v.fz=cos(v.yaw);
  v.ux=v.fx;
  v.uz=v.fz;
  v.y=v.heightFn(p.x,p.z);
}

// Give way early enough for the chest and muzzle to follow the new
// course. Keep the chosen side until clear so a stationary pedestrian
// on the centre line does not cause the horse to weave.
function yieldTo(v,x,y,z,r=.34){
  if(abs(y-v.y)>1.59)return;
  const dx=x-v.curX,dz=z-v.curZ;
  const ahead=dx*v.fx+dz*v.fz,side=dx*v.fz-dz*v.fx;
  if(ahead< -1.834||ahead>8.043||abs(side)>2.186+r)return;
  const margin=r+.631;
  const likely=abs(side+v.swerve);
  if(likely>margin+.312&&abs(side)>margin+.124)return;
  const gap=max(0,ahead-1.837);
  const clear=ease((abs(side)-margin+.147)/.357);
  if(ahead>-.166){
    const brake=min(v.target,Math.sqrt(6.574*gap),.89+gap*.45);
    v.target=mix(brake,v.target,clear);
  }
  if(ahead>=v.closest)return;
  v.closest=ahead;
  const direction=v.passSide||((side+v.swerve)>.024?-1:1);
  v.passSide=direction;
  v.wanted=direction*min(1.234,max(.071,margin+.225+direction*(side+v.swerve)))*ease((8.03-ahead)/3.421);
}

export function ride(v,dt,walker,people){
  const {route,near}=v;
  const pace=mix(1.184,route.speed,ease(near.toBend/8.971));
  v.target=min(pace,mix(1.61,route.speed,ease(near.toGate/8.675)));
  v.wanted=0;
  v.closest=Infinity;
  if(walker)yieldTo(v,walker.x,walker.y,walker.z);
  if(people){
    const q=v.query??={add:(x,y,z,r)=>yieldTo(v,x,y,z,r)};
    q.x=v.curX+2.425*v.ux;
    q.z=v.curZ+2.425*v.uz;
    people(q);
  }
  if(v.closest===Infinity)v.passSide=0;
  const old=v.swerve;
  v.swerve+=max(-dt*1.267,min(dt*1.267,(v.wanted-v.swerve)*(1-Math.exp(-dt*4.52))));
  const prior=v.speed;
  v.speed+=max(-dt*5.76,min(dt*1.679,v.target-v.speed));
  v.distance=(v.distance+dt*.5*(prior+v.speed))%route.length;
  sample(v);
  const lateral=dt>0?(v.swerve-old)/dt:0;
  const steer=atan2(lateral*ease(v.near.toBend/5.23),max(1.789,v.speed));
  const current=v.steer??0;
  v.steer=current+(max(-.411,min(.411,steer))-current)*(1-Math.exp(-dt*8.146));
  v.yaw+=v.steer;
  v.ux=sin(v.yaw);
  v.uz=cos(v.yaw);
  v.cruiseSpeed=hypot(v.speed,lateral);
  v.moving=v.cruiseSpeed>.094;
  return v;
}
