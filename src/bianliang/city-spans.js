import * as THREE from 'three/webgpu';
import { deckSurface, timberApron, deckMaterial, avenueSurface, ditchWings } from './bridge-deck.js';
import { AVENUE_SPANS, DITCH_CROSSINGS } from './bridge-profile.js';
import { solid } from '../world/river-craft.js';
import { balustradeKit,mountParapet } from './bridge-rail.js';
import { BIANLIANG_SPEC } from '../bianliang-terrain-water.js';

export function createCitySpans(parent,light,bridges,zhouqiao){
  const group=new THREE.Group();
  group.name='bian-river-crossings';
  parent.add(group);
  const finishes=new Map();
  function finish(timber,alongZ){
    const key=Number(timber)*2+Number(alongZ);
    if(!finishes.has(key))finishes.set(key,deckMaterial(timber,alongZ,light));
    return finishes.get(key);
  }
  const stone=finish(false,true);
  for(const [a,b] of AVENUE_SPANS){
    solid(group,'imperial-carriageway',avenueSurface(a,b,bridges),stone,false);
  }
  for(const [z,h] of DITCH_CROSSINGS){
    for(const geo of ditchWings(z,h))solid(group,'imperial-ditch-apron',geo,stone,false);
  }
  const sections=[],sources=[];
  const kit=balustradeKit(light);
  for(const spec of bridges){
    const {bx,bz,alongZ,style}=spec;
    const axis=new THREE.Group();
    axis.name='bridge-assembly';
    axis.position.set(bx,0,bz);
    if(!alongZ)axis.rotation.y=Math.PI*.5;
    group.add(axis);
    solid(axis,'arched-roadbed',deckSurface(spec),finish(style==='rainbow',alongZ),false);
    if(spec.heroRainbow)for(const side of [-1,1]){
      solid(axis,'rainbow-mooring-apron',timberApron(spec,side),stone,false);
    }
    if(zhouqiao&&bx===0&&bz===BIANLIANG_SPEC.bianRiverZ&&alongZ)continue;
    const update=mountParapet(group,axis,spec,kit,light,sources);
    sections.push({bx,bz,axis,update});
  }
  return {
    sources,
    update(time,night,cam){
      for(const entry of sections){
        const distance=cam?Math.hypot(cam.x-entry.bx,cam.z-entry.bz,cam.y*.47):0;
        entry.axis.visible=distance<914;
        entry.update(time,night,distance);
      }
    },
  };
}
