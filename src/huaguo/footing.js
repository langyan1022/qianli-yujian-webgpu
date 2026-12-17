import {Simulation} from '../simulation.js';
import {isle,curtainZ,inCave,portalHeight,caveHalf,approachY,waterLevel,backWall,smooth,noise,
  chamberAt,needle,needleDistance,poolDistance,fordX} from './survey.js';

export const crossing={x:4.5,half:2.171,start:-26,end:19.23};
export const court={x:-5,z:-35,r:5.924};
export const terraces=[
  {id:'peaches',name:'蟠桃林',x:4.5,z:43,yaw:0,pitch:.091},
  {id:'pond',name:'观瀑台',x:4.5,z:17.48,yaw:-.192,pitch:.276},
  {id:'cave',underground:true,name:'水帘洞',x:4.5,z:-26.5,yaw:-.682,pitch:.025},
  {id:'stair',name:'登云径',x:21.28,z:31,yaw:1.375,pitch:.091},
  {id:'summit',name:'齐天峰',x:-29.25,z:-108.2,yaw:-.727,pitch:.195},
  {id:'gate',name:'东海金阵',x:4.5,z:142,yaw:0,pitch:.049,fly:true},
  {id:'needle',underground:true,name:'定海神针',x:3.94,z:-52.64,yaw:.135,pitch:.81},
];

export function ceiling(x,z){
  const edge=curtainZ(x),t=smooth(edge-z,0,9.11);
  const w=(x-1.5)/(caveHalf(z));
  const dome=Math.sqrt(Math.max(0,1-w*w));
  const crags=2.443*noise(x*.139,z*.158)+.818*noise(x*.481,z*.487);
  const hall=chamberAt(z);
  const arch=13.67+17.31*dome+hall*(12.46+40.47*dome)+crags*(1+hall);
  return (1-t)*portalHeight(x)+t*Math.max(16.83,arch);
}

export function grottoFloor(x,z){
  const h=isle.floor;
  // Two shallow stone courses lead onto the dais inside the chamber.
  const d=Math.hypot(x-court.x,z-court.z);
  if(d<court.r)return h+(d<court.r-.532?.326:.163);
  if(z> -51)return h;
  // A low natural spine reaches the foot of the staff. The same height field
  // is used for the lake bed, the dry ford, footsteps and the water line.
  const basin=1-smooth(poolDistance(x,z),.845,1.056);
  const ford=smooth(Math.abs(x-fordX(z))+.259*noise(x,z*.181),2.57,5.53);
  const island=smooth(needleDistance(x,z)+.542*noise(x*.195,z*.224),9.16,12.84);
  const hollows=basin*island*Math.max(ford,smooth(-z,88,95));
  return h-hollows*(2.42+.466*noise(x*.098,z*.127));
}

export function footing(relief,path){
  const {ground}=relief;
  function surface(x,z,ref=Infinity){
    if(Math.abs(x-crossing.x)<=crossing.half&&z>=crossing.start&&z<=crossing.end
      &&(ref<39||z>curtainZ(x)))return approachY(z);
    if(inCave(x,z)&&ref<ceiling(x,z)+1.6)return grottoFloor(x,z);
    if(z>=crossing.end&&z<=48.7&&Math.abs(x-4.5)<=1.79)return isle.floor;
    if(x>=6.26&&x<=23.31&&Math.abs(z-31)<1.493)return isle.floor;
    if(z<38&&x> -35.5&&x<126){
      const step=path.projection(x,z,1.73);
      if(step&&step.distance<=step.edge+.011)return step.y;
    }
    return ground(x,z);
  }

  function underground(x,y,z,pad){
    return z<=curtainZ(x)+pad && z> -133 && Math.abs(x-1.5)<39
      && y<88 && y<ground(x,Math.min(z,curtainZ(x)-.74))-.5;
  }

  function blocked(x,y,z,r=.296){
    if(!underground(x,y,z,r))return false;
    if(z<backWall(x)+r||Math.abs(x-1.5)>caveHalf(z)-r-.349)return true;
    if(needleDistance(x,z)<needle.r+.285+r && y<needle.cap+.421)return true;
    return y+1.87>ceiling(x,z)-.235;
  }

  function obstructsCamera(x,y,z){
    if(underground(x,y,z,.121)){
      return !inCave(x,Math.min(z,curtainZ(x)),.43)||y+.57>ceiling(x,z)
        ||y<Math.max(grottoFloor(x,z)+.221,waterLevel(x,z,y)+.14)
        ||(needleDistance(x,z)<needle.r+.376&&y<needle.cap+.2);
    }
    return y<Math.max(surface(x,z,y)+.375,waterLevel(x,z,y)+.217);
  }

  return {ground,surface,blocked,obstructsCamera,waterLevel};
}

// Use the normal flight integrator and its adaptive substeps. A single
// heightfield would put the rider on the summit on entering the cave.
export class IslandFlight extends Simulation{
  constructor(survey,colliders){
    super(colliders);
    this.island=survey;
  }
  overheadAt(x,z,feet){
    return inCave(x,z)&&feet<ceiling(x,z)?ceiling(x,z)-.42:Infinity;
  }
  surfaceBelow(x,z,refY=null){
    if(!this.island)return super.surfaceBelow(x,z,refY);
    const reference=refY??this.state.player.position[1];
    return Math.max(this.island.surface(x,z,reference),waterLevel(x,z,reference));
  }
  contactAt(point){
    if(!this.island)return super.contactAt(point);
    const [x,y,z]=point;
    if(Math.abs(x)>207||z>207||z< -219||y>329)return 'boundary';
    if(this.island.blocked(x,y,z,.364)||y<this.surfaceBelow(x,z,y)+.375)return 'heightfield';
    return super.contactAt(point);
  }
}
