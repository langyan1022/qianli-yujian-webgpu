import * as T from 'three/webgpu';
import {upgrade} from '../world/citizen-pose.js';
import {captureClipPose} from '../world/clip-pose.js';
import {sitOnBench} from '../world/bench-pose.js';
import {seatCloth} from '../world/seat-cloth.js';

// One private skeleton and clip snapshot per person, with a shared
// costume and prop geometry. Seat height is measured from the same
// floor that supports their shoes.
export function indoorActor(i,role,entry,parent,{name,height,geo,material,prop,color,front,tintStrength}){
  if(!entry?.sourceScene||!entry.idleClip||!entry.walkClip)return;
  const actor=new T.Group();
  actor.name=name;
  const p={i,actor,tintStrength,key:'song-'+role,color:color??[5,2,1,0,4,3][i%6],last:-Infinity};
  upgrade(p,entry);
  if(!p.rig)return;
  p.skin=p.model.getObjectByProperty('isSkinnedMesh',true);
  p.advance=captureClipPose(Object.values(p.rig.nodes).filter(node=>node.isBone));
  if(height)p.seatPose=()=>{
    p.model.updateWorldMatrix(true,true);
    sitOnBench(p.model,p.rig.nodes,height,p.footrests);
    if(front)seatCloth(p,height,front);
  };
  if(geo){
    p.prop=new T.Mesh(geo,material);
    p.prop.name=prop;
    p.prop.receiveShadow=true;
    actor.add(p.prop);
  }
  parent.add(actor);
  return p;
}
