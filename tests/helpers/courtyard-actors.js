import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
const base=new URL('../../public/',import.meta.url);
export async function courtyardActors(manifest='assets/humans/manifest.json'){
  const {humans}=JSON.parse(await readFile(new URL(manifest,base),'utf8'));
  const pack={};
  for(const [key,cfg] of Object.entries(humans)){
   if(cfg.tailoring!=='courtyard')continue;
   const raw=await readFile(new URL(cfg.lod1Url,base));
   const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'');
   pack[key]={sourceScene:scene,distantGeometry:scene.getObjectByProperty('isSkinnedMesh',true).geometry.clone(),walkClip:animations.find(c=>c.name==='Walk'),idleClip:animations.find(c=>c.name==='Idle'),strideMeters:cfg.strideMeters};
  }
  return pack;
}
