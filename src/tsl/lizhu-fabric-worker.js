// Raw, prefiltered BC7. Decode one sheet at a time away from the render
// thread. The WASM heap is reclaimed when the four sheets have transferred.
import {read,KHR_SUPERCOMPRESSION_ZSTD,VK_FORMAT_BC7_SRGB_BLOCK,
  VK_FORMAT_BC7_UNORM_BLOCK} from 'three/addons/libs/ktx-parse.module.js';
import {ZSTDDecoder} from 'three/addons/libs/zstddec.module.js';

self.onmessage=async({data:{base}})=>{
  try{
    const decoder=new ZSTDDecoder();
    await decoder.init();
    for(const roll of ['moon','cloud']){
      for(const kind of ['pigment','surface']){
        const name=roll+'-'+kind+'.ktx2';
        const response=await fetch(new URL(name,base));
        if(!response.ok)throw new Error(name+' '+response.status);
        const c=read(new Uint8Array(await response.arrayBuffer()));
        const format=kind==='pigment'?VK_FORMAT_BC7_SRGB_BLOCK:VK_FORMAT_BC7_UNORM_BLOCK;
        if(c.vkFormat!==format||c.pixelWidth!==8192||c.pixelHeight!==8192||
           c.supercompressionScheme!==KHR_SUPERCOMPRESSION_ZSTD||c.levels.length!==14){
          throw new Error('Invalid silk KTX2 '+name);
        }
        const mipmaps=c.levels.map(({levelData,uncompressedByteLength},i)=>{
          const width=8192>>i;
          if(uncompressedByteLength!==Math.max(4,width)**2)throw new Error('Invalid BC7 mip size '+i);
          const data=decoder.decode(levelData,uncompressedByteLength);
          if(data.length!==uncompressedByteLength)throw new Error('Truncated silk '+name+' mip '+i);
          return {width,height:width,data};
        });
        self.postMessage({roll,kind,mipmaps},mipmaps.map(m=>m.data.buffer));
      }
    }
    self.postMessage({done:true});
  }catch(error){
    self.postMessage({error:String(error)});
  }
};
