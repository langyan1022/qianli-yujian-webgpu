import * as THREE from 'three/webgpu';
import {CYCLE_POLE,POWER_SHARE} from '../boat.js';
import {outAndBack} from './out-and-back.js';

export function qingxiCanal(){
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(138, 0, 963),
    new THREE.Vector3(138, 0, 924),
    new THREE.Vector3(138, 0, 886),
    new THREE.Vector3(143, 0, 857),
    new THREE.Vector3(158, 0, 842.5),
    new THREE.Vector3(178, 0, 840),
    new THREE.Vector3(216, 0, 840.2),
    new THREE.Vector3(248, 0, 841.6),
    new THREE.Vector3(274, 0, 842),
  ]);
}

// Moorings, landings and bridge piers leave four basins wide enough to
// turn a six metre sampan. Positions are measured along the stone banks.
const reaches=[
  [7,36,.276,1.216], [53,101,.725,1.31],
  [112,163,.395,1.27], [187,240,.628,1.435],
];
const tangent=new THREE.Vector3();
export function canalRuns(channel){
  const span=channel.getLength();
  return reaches.map(([first,last,phase,rate],id)=>{
    const length=last-first;
    // End on the recovery half-stroke. During the turn the lower end of
    // the pole stays out of the water until it can plant for the return.
    const strokes=Math.round(length/(CYCLE_POLE*rate));
    const speed=length/(strokes*CYCLE_POLE);
    const brake=2.743,move=length/speed+brake;
    const stop=1.25+.17*id,turn=8.35+.244*id,half=move+stop+turn+1.07;
    return {id,first,last,length,channel,span,speed,brake,move,stop,turn,half,
      offset:half*2*phase,strokes};
  });
}

export function ferryAt(run,t,position){
  const {channel,span,first,length}=run;
  const {u,back,turnAngle,travelled,walk}=outAndBack(run,t);
  const arc=(first+u*length)/span;
  channel.getPointAt(arc,position);
  channel.getTangentAt(arc,tangent);
  // The model's prow is local -Z. Swing the bow continuously through the
  // basin instead of reversing the rotation when velocity crosses zero.
  const yaw=Math.atan2(-tangent.x,-tangent.z)+Math.PI*(back?1-turnAngle:turnAngle);
  return {yaw,travelled,velocity:walk*run.speed};
}

export function sailCanal(run,t,viewer){
  const boat=run.boat;
  const {yaw,travelled}=ferryAt(run,t,boat.position);
  boat.position.y=.25+.015*Math.sin(t*1.6+run.id*1.65);
  boat.rotation.y=yaw;
  const data=boat.userData;
  data.travel=travelled;
  if(boat.visible)data.animate?.(t,viewer?.isVector3?viewer:null);
}

export function assignCanalFerry(run,boat){
  run.boat=boat;
  boat.name='qingxi-canal-shuttle-'+run.id;
  const {yaw,travelled}=ferryAt(run,0,boat.position);
  boat.position.y=.25;
  boat.rotation.y=yaw;
  Object.assign(boat.userData,{
    origin:boat.position.clone(), phase:run.id*1.65, speed:run.speed, travel:travelled,
    canalShuttle:true, strokeOffset:(1+POWER_SHARE)*.5,
  });
}
