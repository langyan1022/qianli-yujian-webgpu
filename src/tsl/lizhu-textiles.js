import {CompressedTexture,LinearFilter,LinearMipmapLinearFilter,RGBA_BPTC_Format,
  SRGBColorSpace,NoColorSpace} from 'three/webgpu';

export function supportsSilk(renderer){
  const gpu=renderer?.backend?.device;
  return gpu?.limits?.maxTextureDimension2D>=8192&&renderer.hasFeature('texture-compression-bc');
}

export async function loadFabrics(renderer,signal){
  // A single dress, fetched only in the bridge neighbourhood. No resizing
  // down to the diffuse budget of the crowd. The GLB also has 4K/WebP for
  // offline viewing or a device unable to sample BC7.
  if(signal?.aborted||!supportsSilk(renderer))return null;
  const fabric={moon:{},cloud:{}},maps=[];
  let worker,abort;
  try{
    const base=new URL('./assets/humans/lizhu/',document.baseURI).href;
    worker=new Worker(new URL('./lizhu-fabric-worker.js',import.meta.url),{type:'module'});
    await new Promise((resolve,reject)=>{
      abort=()=>reject(signal.reason);
      signal?.addEventListener('abort',abort,{once:true});
      worker.onerror=e=>reject(new Error(e.message));
      worker.onmessageerror=()=>reject(new Error('Invalid silk data'));
      worker.onmessage=({data:{error,done,roll,kind,mipmaps}})=>{
        if(error){reject(new Error(error));return;}
        if(done){resolve();return;}
        try{
          const tex=new CompressedTexture(mipmaps,8192,8192,RGBA_BPTC_Format);
          tex.name='Lizhu '+roll+' '+kind;
          tex.colorSpace=kind==='pigment'?SRGBColorSpace:NoColorSpace;
          tex.magFilter=LinearFilter;
          tex.minFilter=LinearMipmapLinearFilter;
          tex.anisotropy=8;
          tex.flipY=false;
          tex.needsUpdate=true;
          maps.push(tex);
          fabric[roll][kind]=tex;
          renderer.initTexture(tex);
        }catch(reason){reject(reason);}
      };
      worker.postMessage({base});
    });
    return fabric;
  }catch(error){
    for(const m of maps)m.dispose();
    if(!signal?.aborted)console.warn('Lizhu uses the embedded fabric',error);
    return null;
  }finally{
    worker?.terminate();
    if(abort)signal?.removeEventListener('abort',abort);
  }
}

export function releaseFabrics(fabric){
  if(fabric)for(const roll of Object.values(fabric))for(const tex of Object.values(roll))tex.dispose();
}
