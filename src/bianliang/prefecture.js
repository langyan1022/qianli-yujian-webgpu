import * as T from 'three/webgpu';
import {signs} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {prefecture as f,offices,yardY} from './prefecture-plan.js';
import {terrace,yardStones} from './prefecture-stones.js';
import {courtDecor} from './prefecture-rooms.js';
import {petitionYard} from './petition-yard.js';
import {palaceProfile,palaceTimber} from './palace-timber.js';
import {courtGate,crossGate} from './court-gates.js';
import {wallLine} from './court-walls.js';

const {hypot,cos,sin}=Math;

function office(kit,description){
  const {dx,dz,w,d,b,yaw=0,room,wallH,label,role,centreBay,bays,levels}=description;
  const x=f.x+dx,z=f.z+dz;
  const hall=room==='judgment';
  const plan=palaceProfile({x,z,width:(w-1.514)/.955,depth:(d-(hall?1.461:.957))/.955,
    terraceH:b,wallH,role,room,label,centreBay,bays,levels});
  Object.assign(plan,{walk:hall?1.969:.876,high:hall?4.529:3.143,red:hall?0x742d1f:0x663626,
    jade:hall?0x2f4b47:0x345252,tile:hall?0x32433e:0x424945,glaze:0x3c5551});
  const entry=kit.landmark(x,f.base,z,yaw,hypot(w,d)*.5+3,'prefecture-'+room,detail=>({
    ...palaceTimber(plan,detail),plan,
  }));
  const plinth=terrace(kit,x,z,yaw,description);
  const inside=kit.room(kit.landmark,plan,f.base,yaw,courtDecor(plan));
  kit.openings??=[];
  const c=cos(yaw),s=sin(yaw);
  for(const side of signs){
    const u=side*(plan.w*.5-plan.walk-1.467);
    kit.openings.push({pos:new T.Vector3(x+u*c,f.base+b+wallH*.54,z-u*s),
      color:new T.Color(0xffe4c5),power:hall?19.843:11.826,range:hall?10.672:8.794,decay:1.543});
  }
  if(hall)kit.openings.push({pos:new T.Vector3(x,f.base+b+3.321,z+1.318),
    color:new T.Color(0xffe9d2),power:12.568,range:7.472,decay:1.519});
  return {plan,entry,plinth,inside};
}

function enclosure(kit){
  for(const [dz,label,w,gap,d] of [[f.outer,'開封府',16.18,6.617,6.262],[f.inner,'儀門',12.291,5.873,4.583]]){
    const z=f.z+dz;
    const plan=Object.assign(crossGate(f.x,z,label,false),{w,gap,d});
    const entry=kit.landmark(f.x,yardY,z,0,11,'prefecture-gate',detail=>courtGate(plan,detail));
    registerWalkablePlatform(entry,{width:gap+.571,depth:d+1.013,topY:.071,baseY:-.36,exact:true});
    wallLine(kit,yardY,false,z,f.x-f.edge,f.x+f.edge,[[f.x,w*.5-.279]],true,dz===f.inner);
  }
  for(const side of signs)wallLine(kit,yardY,true,f.x+side*f.edge,f.z+f.back,f.z+f.outer,[],true,true);
  wallLine(kit,yardY,false,f.z+f.back,f.x-f.edge,f.x+f.edge,[],true);
}

export function capitalPrefecture(ctx){
  const {groundAt,palaces:kit}=ctx;
  const group=yardStones(kit);
  enclosure(kit);
  petitionYard(ctx);
  kit.offices=offices.map(spec=>office(kit,spec));
  groundAt.addPavedZone?.(f.x-34.76,f.x+34.76,f.z-34.76,f.z+34.76);
  groundAt.collisionGuard?.registerObstacle({x:f.x,z:f.z,width:50.72,depth:66.32,
    yaw:0,kind:'yamen-compound',ref:group});
  return {group,x:f.x,y:f.base,z:f.z,scale:f.scale,yaw:0,kind:'yamen-compound'};
}
