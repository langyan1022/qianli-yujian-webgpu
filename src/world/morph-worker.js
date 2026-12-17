import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {bakeCrowdPose} from './morph-bake.js';
import {sendPose} from './morph-packet.js';

// Standalone low-detail GLBs only. Their material comes from the close
// model, so avoid decoding and then discarding copies of its textures.
export async function sampleCrowdFile(bytes,cfg,animal){
  const loader=new GLTFLoader();
  loader.register(parser=>({
    name:'geometry-only',
    beforeRoot(){
      for(const mesh of parser.json.meshes)for(const p of mesh.primitives)delete p.material;
    },
  }));
  const {scene,animations}=await loader.parseAsync(bytes,'');
  let skin;
  scene.traverse(o=>{if(o.isSkinnedMesh&&!skin)skin=o;});
  const name=animal?cfg.clipName:cfg.walkClip||'Walk';
  const clip=animations.find(a=>a.name===name)||animations[0];
  if(!clip||!skin)throw new Error('No skinned motion');
  const idle=animal?null:animations.find(a=>a.name===(cfg.idleClip||'Idle'));
  const baked=bakeCrowdPose(scene,skin,clip,cfg,idle,animal);
  return sendPose(baked,cfg.tailoring==='courtyard'?skin:null);
}

if(typeof self!=='undefined'&&typeof document==='undefined'){
  self.onmessage=async({data:{id,url,cfg,animal}})=>{
    try{
      const response=await fetch(url);
      if(!response.ok)throw new Error('LOD fetch '+response.status);
      const {result,transfer}=await sampleCrowdFile(await response.arrayBuffer(),cfg,animal);
      self.postMessage({id,result},transfer);
    }catch(error){
      self.postMessage({id,error:error.message});
    }
  };
}
