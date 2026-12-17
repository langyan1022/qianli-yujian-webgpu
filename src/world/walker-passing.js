import {computePedestrianYieldTarget} from '../world-solid-grounding.js';
import {insideCollider} from '../simulation.js';

// One local set of obstacles for both pedestrian systems. A bridge is dry
// whenever its walking surface clears the water, regardless of the riverbed.
export function createWalkerPassing(colliders,surfaceYAt,waterAt){
  const heroPos={x:0,y:0,z:0,active:false};
  let gx=Infinity,gz=Infinity,grpDt=0;
  const obstacles=[];
  function cache(x,z){
    if(Math.abs(x-gx)<8&&Math.abs(z-gz)<8)return;
    gx=x;gz=z;
    obstacles.length=0;
    for(const b of colliders){
      if(b.type==='box'){
        if(x<b.min[0]-10||x>b.max[0]+10||z<b.min[2]-10||z>b.max[2]+10)continue;
      }else if(b.type==='obb'){
        if(Math.max(Math.abs(x-b.cx),Math.abs(z-b.cz))>b.hx+b.hz+10)continue;
      }else if(b.type!=='trunkGrid')continue;
      obstacles.push(b);
    }
  }

  function canMove(x,y,z){
    if(y<waterAt(x,z)+.084)return false;
    cache(x,z);
    const point=[x,0,z];
    for(const b of obstacles){
      point[1]=y+.531;
      if(insideCollider(point,b,.285))return false;
      point[1]=y+1.39;
      if(insideCollider(point,b,.265))return false;
    }
    return true;
  }
  let vx=0,vz=0;
  function begin(hero,dt){
    grpDt=dt;
    if(heroPos.active&&hero&&dt>0){
      const dx=(hero.x-heroPos.x)/dt,dz=(hero.z-heroPos.z)/dt;
      if(dx*dx+dz*dz<144){
        const gain=1-Math.exp(-dt*15);
        vx+=(dx-vx)*gain;
        vz+=(dz-vz)*gain;
      }else vx=vz=0;
    }else vx=vz=0;
    heroPos.active=!!hero;
    if(hero){
      heroPos.x=hero.x;
      heroPos.y=hero.y;
      heroPos.z=hero.z;
    }
  }
  function pass(p,x,y,z,yaw,carrying=false){
    if(!heroPos.active||(x-heroPos.x)**2+(z-heroPos.z)**2>26){
      if(p._cOffX||p._cOffZ||p._passSide)p._cOffX=p._cOffZ=p._passSide=0;
      return null;
    }
    // In a crossing, following the pedestrian's own facing direction can
    // lock the wrong shoulder, then switch by a metre as the player passes.
    // Project along the relative trajectory instead. A lateral step here
    // both makes room and lets the faster walker go first.
    const pace=p.waiting?0:p.speed??1.02;
    const dx=pace*Math.sin(yaw)-vx,dz=pace*Math.cos(yaw)-vz;
    const approach=dx*dx+dz*dz>.046?Math.atan2(dx,dz):yaw;
    // During an overtake the hero's pace passes through the walker's.
    // The relative heading can reverse. Preserve the shoulder in world
    // space rather than mirroring the sidestep across the path.
    if(p._passSide&&Math.cos(approach-p._passHeading)<0)p._passSide*=-1;
    p._passHeading=approach;
    return computePedestrianYieldTarget({
      p,x,y,z,yaw:approach,heroPos,grpDt,surfaceYAt,canMove,
      clearance:carrying?1.342:.991,lead:carrying?4.06:3.716,
    });
  }
  return {begin,pass};
}
