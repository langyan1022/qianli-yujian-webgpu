import * as THREE from 'three/webgpu';
import { createEntrances } from './yard-entrance.js';
import { workTools } from './yard-provisions.js';
import { growVegetables } from './garden-plants.js';
import { yardJars } from './porch-props.js';

function herbBasket(part) {
  return part((box,place)=>{
    const profile=[[.134,.01],[.18,.069],[.222,.189],[.218,.212],[.21,.2]]
      .map(([r,y])=>new THREE.Vector2(r,y));
    place(new THREE.LatheGeometry(profile,13),0x97744e,0,0,0);
    for (let i=0;i<5;i++) place(new THREE.TorusGeometry(.167+.014*i,.009,4,13),0xc19662,0,.054+i*.039,0,Math.PI*.5);
    const shades=[0x966134,0xb98927,0x923d21,0xcf9131,0xb66027];
    for (let i=0;i<10;i++) {
      const a=i*2.39996, r=Math.sqrt(i)*.049;
      place(new THREE.SphereGeometry(.065,7,5),shades[i%5],r*Math.cos(a),.271-.011*i,r*Math.sin(a));
    }
  });
}

export function createKitchenGarden(part, recipes) {
  function item(name,geometry){
    const record={name:'yard-'+name,geometry,matrices:[]};
    recipes.push(record);
    return record;
  }
  const plant=growVegetables(part,item);
  const ware=yardJars(part);
  const jars=item('pottery',ware.geometry);
  jars.material=ware.material;
  const herbs=item('basket',herbBasket(part));
  const entrance=createEntrances(part,recipes);
  const tools=workTools(item);
  return function dressGarden(place,d) {
    entrance(place,d);
    tools(place,d);
    plant(place,d);
    if(d.jars) place(jars,...d.jars);
    if(d.basket) place(herbs,...d.basket);
  };
}
