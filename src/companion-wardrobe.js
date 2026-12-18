import {createSongGLTFLoader} from './gltf-loader-factory.js';
import {residentMotion} from './companion-motion.js';
import {home} from './world/retreat-plan.js';

// This private resident is optional in public source checkouts. No URL is
// requested when the owner hasn't built a local copy of the fitted mesh.
const sources=import.meta.env?import.meta.glob([
  './local-residents/tinglan.glb',
  './local-residents/tinglan-garden.glb',
  './local-residents/tinglan-voyage.glb',
],{query:'?url',import:'default',eager:true}):{};
export const asset=sources['./local-residents/tinglan.glb'];
const variants={
  garden:sources['./local-residents/tinglan-garden.glb'],
  voyage:sources['./local-residents/tinglan-voyage.glb'],
};
let activeReaders=0;

export async function loadResident(url=asset){
  const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js');
  const workers=typeof Worker==='function'&&typeof window!=='undefined';
  if(workers&&activeReaders++===0)MeshoptDecoder.useWorkers(2);
  try{
    return await createSongGLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  }finally{
    if(workers&&--activeReaders===0)MeshoptDecoder.useWorkers(0);
  }
}
// A local companion gets a short head start over background crowds.
// On a slow connection the player can enter before she arrives.
export async function residentPriority(pending,timeout=4000){
  let timer;
  try{
    await Promise.race([pending,new Promise(resolve=>{timer=setTimeout(resolve,timeout);})]);
  }finally{clearTimeout(timer);}
}
// Fitted materials reference some of the original textures through nodes.
// Keep the source references until the realm closes, even after a late load.
function releaseResident(root,maps){
  root.removeFromParent();
  const skeletons=new Set();
  root.traverse(o=>{
    if(o.skeleton)skeletons.add(o.skeleton);
    o.geometry?.dispose();
    o.material?.dispose();
  });
  for(const s of skeletons)s.dispose();
  for(const tex of maps){
    tex.dispose();tex.image?.close?.();
  }
  maps.clear();
}
export function dressFor(away,joined,mode,[x,,z],hour=12,last){
  if(joined){
    if(mode==='flight')return 'voyage';
    if(away==='bianliang')return 'blossom';
    // The returning boat crosses the tip of the pier before disembarkation.
    // Leave a little distance between the two sides of the shoreline trigger.
    const radius=last==='voyage'?31:37;
    if(away||mode!=='walk'||(x-home.x)**2+(z-home.z)**2>radius**2)return 'voyage';
  }
  return hour>=18.5||hour<6?'blossom':'garden';
}

function collect(body,maps){
  body.traverse(o=>{
    if(o.material)for(const tex of Object.values(o.material))if(tex?.isTexture)maps.add(tex);
  });
}

// Garments are separate downloads. A single skin, face, expression set,
// skeleton and groom keep playing throughout, even on a late wardrobe swap.
export function createWardrobe({actor,prepare,finish,signal}){
  const maps=new Set(),pending=new Map();
  let motion,requested,closed=false;
  async function warm(body){
    if(!prepare)return;
    try{await prepare(body);}
    catch(error){if(!closed)console.warn('同游衣料将在首次显示时准备',error);}
  }
  function request(key){
    if(!variants[key]||pending.has(key))return pending.get(key);
    const done=loadResident(variants[key]).then(async({scene})=>{
      const textures=new Set();
      collect(scene,textures);
      try{
        if(closed)return;
        const add=motion.fit(scene,key);
        // Compile off camera with the temporary skeleton. The live skeleton
        // can be animated or disposed while this promise is in flight.
        await warm(scene);
        if(closed)return;
        add();
        for(const tex of textures)maps.add(tex);
        textures.clear();
        return true;
      }finally{
        if(!scene.parent)releaseResident(scene,textures);
      }
    }).catch(error=>{
      // A failed transfer may be retried the next time this look is
      // requested. Keep 'requested' intact to avoid retrying every frame.
      pending.delete(key);
      if(!closed)console.warn('未能装配衣裙，保留当前造型',key,error);
    });
    pending.set(key,done);
    return done;
  }
  function select(key){
    if(closed||!motion)return;
    key=variants[key]?key:'blossom';
    if(key===requested)return;
    requested=key;
    if(motion.wear(key))return;
    request(key)?.then(ok=>{
      if(ok&&!closed&&key===requested)motion.wear(key);
    });
  }
  async function load(key){
    const {scene:body}=await loadResident();
    const textures=new Set();
    collect(body,textures);
    try{
      if(closed)return;
      motion=residentMotion(body,finish);
      // First yield to the complete native look. If a remote cloth pack
      // stalls, the native dress is always available.
      const baseReady=warm(body);
      select(key);
      await baseReady;
      if(pending.has(key))await residentPriority(pending.get(key),1800);
      if(closed)return;
      actor.add(body);
      for(const tex of textures)maps.add(tex);
      return motion;
    }finally{
      if(!body.parent)releaseResident(body,textures);
    }
  }
  signal?.addEventListener('abort',()=>{
    closed=true;
    releaseResident(actor,maps);
  },{once:true});
  return {load,select,get look(){return motion?.look;}};
}
