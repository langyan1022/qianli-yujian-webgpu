import {atEstate,residence as g} from './estate-plan.js';

import {buildingSeries} from './workshop.js';

export function familyBuildings(kit){
  const add=buildingSeries(kit);
  return (p,u,y,v,yaw,name,key,create,label,range)=>{
    const {x,z}=atEstate(p,u,v);
    return add({x,y:g.base+y,z},yaw,'estate-'+name,key,create,label,range);
  };
}
