import * as THREE from 'three/webgpu';
import {createGroundShade} from '../ground-shade.js';
import {roadMount} from './road-horses.js';
import {tackKit} from './riding-tack.js';
import {coachCabins,coachSeat} from './coach-dimensions.js';

// The player's carriage faces -Z, the road library faces +Z. Read the
// actual axle transform, with the road's bank and the offset from the
// character pivot, rather than estimating the traces from player yaw.
export function mountPlayerTeam(asset,mesh,entry,horses,people,surface){
  const {root,seat,horseRig,driverGroup,lanternPivot}=asset;
  const kind=entry.id;
  const sc=mesh.scale.x,[deck]=coachSeat(kind),[rear]=coachCabins[kind];
  seat.position.set(0,(deck+.225)*sc-.3,mesh.position.z-(rear+.405)*sc);
  // The new bench is already part of the carriage. Retain its reference
  // frame for applyHeroPose and the first-person camera.
  for(const obj of seat.children)obj.visible=false;
  root.add(seat);
  lanternPivot.position.set(.949,2.574,mesh.position.z-.825);
  root.add(lanternPivot);
  if(!horses||!people?.['song-laborer']||!people?.['song-commoner'])return;

  const group=new THREE.Group();
  group.name='player-harness';
  group.matrixAutoUpdate=false;
  root.add(group);
  const shade=createGroundShade(group,8,'player-axle-contacts',{opacity:.68});
  const team=roadMount(group,horses,people,tackKit(),6,surface);
  const vc={kind:'carriage',scale:sc,_bodyScale:1,_axleZ:entry.wheelCenterZ,
    _carriageStyle:kind,phase:.37,privateCoach:true};
  const position=new THREE.Vector3(),direction=new THREE.Vector3();
  horseRig.group.visible=false;
  driverGroup.visible=false;
  asset.team=team;
  asset.syncTeam=(dt,time,speed)=>{
    // Keep visibility inherited from the vehicle while the contact solver
    // and terrain sampler both work in world metres.
    root.updateWorldMatrix(true,false);
    group.matrix.copy(root.matrixWorld).invert();
    group.matrixWorldNeedsUpdate=true;
    mesh.getWorldPosition(position);
    mesh.getWorldDirection(direction);
    const yaw=Math.atan2(direction.x,direction.z);
    vc.curX=position.x;vc.curZ=position.z;vc.carriageY=position.y;
    vc.ux=Math.sin(yaw);vc.uz=Math.cos(yaw);vc.yaw=yaw;
    vc.carriagePitch=-Math.asin(THREE.MathUtils.clamp(direction.y,-1,1));
    vc.cruiseSpeed=Math.abs(speed);
    vc.moving=vc.cruiseSpeed>.04;
    vc.reverse=speed<0;
    team.update(vc,dt,time,0,shade);
    shade.commit();
  };
  if(root.visible)asset.syncTeam(0,0,0);
}
