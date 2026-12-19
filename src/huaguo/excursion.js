import {MathUtils,Vector3} from 'three/webgpu';
import {frameSharedSword} from '../shared-flight.js';
import {SONG_METRICS} from '../song-metrics.js';
import {createXianxiaTouringController,travelKeys} from '../xianxia-touring-modes.js';
import {clipBoom,insideRider} from '../world/hero-clearance.js';
import {insideCollider} from '../simulation.js';
import {IslandFlight,terraces,ceiling} from './footing.js';
import {curtainZ,isle,inCave,needle,needleDistance} from './survey.js';

const {sin,cos,abs,hypot}=Math;
const {clamp}=MathUtils;

export function createExcursion(scene,land,colliders,heroPlayer,onToast,wildlife=null){
  const sim=new IslandFlight(land,colliders);
  const p=sim.state.player;
  const tour=createXianxiaTouringController({
    scene,sim,heroPlayer,
    surfaceYAt:(x,z,y)=>land.surface(x,z,y??p.position[1]),
    waterYAt:(x,z)=>land.waterLevel(x,z,p.position[1]),
    isWaterAt:(x,z)=>land.surface(x,z,p.position[1])<land.waterLevel(x,z,p.position[1]),
    extraObstacleAt:(x,z,y,r)=>land.blocked(x,y,z,r)||Boolean(wildlife?.(x,y,z,r)),
    maxBounds:[-207,207,-219,207],onToast,
  });
  let pitch=0;
  const quiet={silent:true};
  function arrive(x,y,z,yaw,tilt,walk=false){
    tour.setMode('flight',{silent:true,relocate:true});
    Object.assign(p,{position:[x,y,z],velocity:[0,0,0],walkAirborne:false,bank:0,speed:0,boosting:false,energy:100,yaw,pitch:tilt});
    pitch=tilt;
    sim.forwardSpeed=0;
    sim.state.contact=null;
    if(walk&&!tour.setMode('walk',quiet))return false;
    return true;
  }
  function visit(id){
    const site=terraces.find(r=>r.id===id);
    if(!site)return false;
    return arrive(site.x,site.fly?isle.gate[1]:land.surface(site.x,site.z,site.underground?isle.floor:Infinity),
      site.z,site.yaw,site.pitch,!site.fly);
  }
  function look(yaw,up){
    p.yaw+=yaw;
    if(tour.isWalking)p.pitch=clamp(p.pitch+up,-.85,.85);
    else pitch=clamp(pitch+up,-.95,.95);
  }
  function toggle(){
    if(tour.setMode(tour.isWalking?'flight':'walk',quiet)){
      pitch=p.pitch;
      onToast(tour.isWalking?tour.isWaterWalking?'踏水凌波':'落地漫步':'御剑乘风');
    }else onToast(tour.isWalking?'上方空间不足，走到开阔处再御剑':'稍移开山石再落地');
  }
  function advance(dt,t,keys,nightFactor=0){
    const {turn,pitch:tilt,boost,forward,brake,jump,lift}=travelKeys(keys,!tour.isWalking);
    if(tour.isWalking){
      tour.update(dt,t,{turn,pitchInput:tilt*.65,forward,boost,jump,nightFactor,speedScale:sim.speedScale});
    }else{
      look(0,tilt*dt*1.05);
      sim.update(dt,{forward,turn,pitch:pitch/.95,lift,boost,brake});
      tour.update(dt,t,{nightFactor});
    }
  }
  function locationName(){
    const [x,y,z]=p.position;
    if(inCave(x,z-1.72)&&y<ceiling(x,z)+.67)return z< -51?'水帘洞 · 神针潭':'水帘洞';
    if(hypot(x-4.5,z+11)<9&&y<29)return '水帘';
    if(y>181&&hypot(x-isle.summitX,z-isle.summitZ)<35)return '齐天峰';
    if(z<24&&abs(x)<21&&y<42&&z> -21)return '观瀑台';
    if(z>17&&z<64&&abs(x-4.5)<20&&y<39)return '蟠桃林';
    if(hypot(x-isle.gate[0],z-isle.gate[2])<21&&abs(y-isle.gate[1])<14)return '东海金阵';
    if(land.ground(x,z)<.2)return '东海';
    if(tour.isWalking&&y>15)return '登云径';
    return '花果山';
  }
  return {sim,tour,p,visit,arrive,look,toggle,advance,locationName};
}

// Share the selection between the HUD and the key handler. A monkey near
// a viewpoint must not steal the action when looking straight at the stele.
export function islandAction(p,monkeys,peak,tablet){
  const [x,y,z]=p.position;
  const facing=(a,b)=>{
    const dx=a-x,dz=b-z;
    return (dx*sin(p.yaw)-dz*cos(p.yaw))/Math.max(.001,hypot(dx,dz));
  };
  if(needleDistance(x,z)<13.5&&abs(y-needle.foot)<5.6&&facing(needle.x,needle.z)>.45)return '叩神针';
  const monkey=monkeys.target;
  const aim=monkey?facing(monkey.x,monkey.z):-2;
  if(peak.nearby(p)&&aim<=facing(peak.centre[0],peak.centre[2])+.09)return '听石';
  if(abs(y-isle.floor)<2.46&&hypot(x-tablet.x,z-tablet.z)<14.71
    &&aim<=facing(tablet.x,tablet.z)+.09)return '读碑';
  return monkeys.action;
}

export function followRider(camera,land,{sim,tour,p,companion}){
  const pivot=new Vector3(),want=new Vector3(),eye=new Vector3(),focus=new Vector3(),probe=[0,0,0];
  let zoom=1,first=false,firstFrame=false,obscured=false;
  function frame(){
    const walk=tour.isWalking;
    const [x,y,z]=p.position;
    const dx=sin(p.yaw),dz=-cos(p.yaw);
    const pair=companion?.joined&&companion.ready;
    const shared=pair&&(tour.mode==='flight'||tour.isWaterWalking);
    const radius=(walk?4.54:9.83)*zoom;
    const angle=p.pitch-(walk?.101:.182);
    const length=radius*cos(angle);
    pivot.set(x,y+(walk?1.346:1.172),z);
    const close=walk&&companion?.embracing;
    firstFrame=first&&!close;
    const fov=firstFrame?67:walk?57:62;
    if(camera.fov!==fov){
      camera.fov=fov;
      camera.updateProjectionMatrix();
    }
    if(firstFrame){
      const forward=shared?1.136:.082;
      camera.position.set(x+dx*forward,y+(walk?SONG_METRICS.HERO_EYE_HEIGHT_M:shared?1.64:1.474),z+dz*forward);
      camera.lookAt(camera.position.x+dx*cos(p.pitch),camera.position.y+sin(p.pitch),camera.position.z+dz*cos(p.pitch));
      return;
    }
    // As the boom meets the ground when looking up, move the lens over
    // the right shoulder. Clip the offset as part of the same swept boom.
    const shoulder=walk?MathUtils.smoothstep(p.pitch,.215,.69)*length*.318+(pair?.363:0):0;
    if(shared)frameSharedSword(want,focus,p.position,p.yaw,p.pitch,p.speed,zoom);
    else want.set(x-dx*length-dz*shoulder,pivot.y-sin(angle)*radius+.666,z-dz*length+dx*shoulder);
    if(close){
      focus.set(x+dx*.27-dz*shoulder,pivot.y+.067,z+dz*.27+dx*shoulder);
      companion.framePair(want,focus,zoom);
    }
    clipBoom(sim,pivot.x,pivot.y,pivot.z,want,.163);
    // Clip the whole boom, including against a concave ceiling and trees.
    const steps=Math.ceil(pivot.distanceTo(want)/.205);
    for(let j=1;j<=steps;j++){
      eye.lerpVectors(pivot,want,j/steps);
      eye.toArray(probe);
      if(!land.obstructsCamera(eye.x,eye.y,eye.z)&&!sim.trunkGridColliders.some(c=>insideCollider(probe,c,.157)))continue;
      want.lerpVectors(pivot,want,(j-1)/steps);
      break;
    }
    camera.position.copy(want);
    obscured=insideRider(want,p.position,obscured);
    if(shared||close){camera.lookAt(focus);return;}
    const offset=shoulder&&walk?dx*(want.z-z)-dz*(want.x-x):0;
    camera.lookAt(pivot.x+dx*.27-dz*offset,pivot.y+.067,pivot.z+dz*.27+dx*offset);
  }
  return {
    frame,
    get first(){return first;},
    get hideRider(){return firstFrame||obscured;},
    change(){first=!first;},
    zoom(d){zoom=clamp(zoom*Math.exp(d*.0012),.497,1.769);},
  };
}
