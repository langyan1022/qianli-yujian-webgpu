import * as T from 'three/webgpu';
import {joinery,half} from '../world/landmark-joinery.js';
import {chimeStand} from '../world/chime-stand.js';
import {racks,orchestra,STRIKE,RAIL,SHAFT,HEAD} from './ritual-score.js';

export function chimes(rack){
  return chimeStand(rack.kind==='bell',{notes:rack.notes,z:RAIL,strike:STRIKE});
}

export function courtBells(kit){
  for(const r of racks)kit.landmark(r.x,orchestra.y,r.z,r.yaw,2,'ritual-'+r.kind,()=>chimes(r));
}

export function mallet(){
  const m=joinery(true),post=new T.CylinderGeometry(1,1,1,12);
  const gilt=0xb28b48,knob=new T.SphereGeometry(1,10,6);
  m.part(post,0x7c3720,0,0,.154,.015,.531,.015,half);
  m.part(post,0x352528,0,0,0,.017,.154,.017,half);
  for(const z of [-.089,.079,.358])m.part(post,gilt,0,0,z,.019,.027,.019,half);
  m.part(knob,0xbe9051,0,0,SHAFT,HEAD,HEAD,HEAD);
  return m.finish();
}
