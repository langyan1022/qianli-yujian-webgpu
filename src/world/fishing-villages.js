import {timberSites} from './timber-sites.js';
import {registerWalkableRamp} from '../walkable-surfaces.js';
import {wharf,quayPoint,tideStep} from './fishing-plan.js';
import {buildWharf,pierBay,approach,skiffZ} from './fishing-wharf.js';
import {passengerPier} from './passenger-pier.js';
import {cottage} from './fishing-cottage.js';
import {createBoat} from '../boat.js';

const {front,deck,access,tread,steps,landing,stair}=wharf;

// Reserve the real hull before ferries and crossing traffic are planned.
export function moorSkiffs(sites,root,boats,materials){
  for(const p of sites){
    const {x,z}=quayPoint(p,p.berth,skiffZ);
    const boat=createBoat(materials,{canopy:p.houses>2||p.seed%4<2,action:'idle'});
    boat.position.set(x,.25,z);
    boat.scale.setScalar(.837);
    boat.rotation.y=p.yaw+Math.PI/2;
    Object.assign(boat.userData,{origin:boat.position.clone(),phase:p.seed,speed:0});
    root.add(boat);
    boats.push(boat);
  }
}

function village(p,group,place){
  for(const {u,v,design} of p.rooms){
    place('porch-'+v,d=>pierBay(v,d),u);
    place('hut-'+design,d=>cottage(design,d),u,deck,v);
  }
  place('dock-'+p.houses,d=>buildWharf(p,d));
  place('ramp-'+p.end+'-'+p.endY,d=>approach(p,d));
  registerWalkableRamp(group,{width:access-.28,zStart:front,zEnd:p.end,yStart:deck,yEnd:p.endY,stepPad:0});
  registerWalkableRamp(group,{x:p.berth,width:stair-.28,zStart:front,zEnd:front+steps*tread,
    yStart:deck,yEnd:landing,stepPad:0,treadHeight:(_,v)=>tideStep(v)});
}

function kind(p){
  return p.rooms?{label:'song-stilt-water-village',prefix:'fishing',draw:village}:
    {label:'song-passenger-ferry',prefix:'ferry',draw:passengerPier};
}

export function fishingWharves(sites,colliders,lighting,piers=[]){
  const kit=timberSites('fishing-villages',[...sites,...piers],colliders,lighting,kind);
  return {...kit,sites,piers};
}
