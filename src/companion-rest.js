import {MathUtils,Vector3} from 'three/webgpu';
import {atHome,clears,homeRoute,nearestHomePoint,turnTowards} from './companion-path.js';
import {bed,home} from './world/retreat-plan.js';
import {reposeSeconds} from './bed-rest.js';

const {PI,hypot}=Math;
const {lerp,smoothstep,clamp}=MathUtils;
const outerEdge=home.z+bed.z+bed.width/2;
const stand=outerEdge+.412;

export function partnerPose(t,at,pose,actor){
  const sit=pose.seat=smoothstep(t,0,.686);
  const pivot=smoothstep(t,.662,1.573);
  const lie=at.recline=smoothstep(t,.927,2.057);
  at.legs=smoothstep(t,.523,1.462);
  at.cover=smoothstep(t,1.819,reposeSeconds);
  at.lids=smoothstep(t,1.764,2.432);
  at.ready=t>=reposeSeconds;
  pose.repose=at;
  pose.height=bed.top;
  pose.look=null;
  pose.speaking=false;
  pose.wind=0;
  actor.rotation.y=-PI+pivot*PI/2;
  actor.position.set(home.x+bed.x-.171*lie,home.floor,
    lerp(lerp(stand,outerEdge-.136,sit),home.z+bed.z-bed.side,pivot));
}

// The home route leads around the footboard. Leaving uses the same aisle,
// including when a nap was interrupted before either actor had lain down.
export function restTogether(actor,pose,sim,ground,advanceTo){
  const target=new Vector3();
  let current,route=[],last;
  function reset(){
    current=null;route=[];last=null;
  }
  function begin(session){
    current=session;
    const a=actor.position;
    last=nearestHomePoint(a);
    route=[last,...homeRoute(last,'farSide')];
    // When already inside, join at the furthest unobstructed turn.
    // This also avoids backing up to a door after walking in together.
    for(let i=route.length-1;i>0;i--){
      atHome(route[i],target);
      if(hypot(a.x-target.x,a.z-target.z)>4.36)continue;
      if(clears(sim,a.x,a.z,a.y,target.x,target.z,home.floor)){
        route.splice(0,i);break;
      }
    }
    session.company={progress:0,cover:0};
  }
  function next(dt){
    const at=route[0];
    atHome(at,target);
    target.y=ground(target.x,target.z,home.y);
    const d=advanceTo(target,dt,1.827);
    if(d<.03)last=route.shift();
  }
  function step(s,dt,joined,arrive){
    pose.repose=null;
    if(s?.kind==='sleep'&&s.shared){
      if(s!==current)begin(s);
      const at=s.company;
      if(route.length){
        if(!s.rising)next(dt);
        return true;
      }
      target.set(home.x+bed.x,home.floor,stand);
      if(!at.progress){
        if(s.rising||advanceTo(target,dt,1.253)>.025)return true;
        const yaw=actor.rotation.y=turnTowards(actor.rotation.y,-PI,dt*6.37);
        if(Math.cos(yaw)>-.999)return true;
      }
      at.progress=clamp(at.progress+dt*(s.rising?-1.81:1),0,reposeSeconds);
      partnerPose(at.progress,at,pose,actor);
      return true;
    }
    if(current){
      current=null;
      route=last==='farSide'||last==='farTurn'||last==='foot'?homeRoute(last,'alcove'):[];
    }
    if(!last)return false;
    if(route.length){
      next(dt);
      return true;
    }
    if(!joined)arrive(last);
    reset();
    return false;
  }
  return {step,reset};
}
