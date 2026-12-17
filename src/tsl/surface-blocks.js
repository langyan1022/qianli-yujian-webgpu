import {CompressedTexture,RGBA_BPTC_Format,SRGBColorSpace} from 'three/webgpu';
import {read,VK_FORMAT_BC7_SRGB_BLOCK,VK_FORMAT_BC7_UNORM_BLOCK} from 'three/addons/libs/ktx-parse.module.js';

export function decodeBlocks(bytes,side,colour,digest,rows=side){
  const ktx=read(bytes);
  if(ktx.supercompressionScheme!==0 || side%4 || rows%4 ||
      ktx.levels.length!==Math.floor(Math.log2(Math.max(side,rows)))+1 ||
      ktx.vkFormat!==(colour?VK_FORMAT_BC7_SRGB_BLOCK:VK_FORMAT_BC7_UNORM_BLOCK) ||
      ktx.pixelWidth!==side || ktx.pixelHeight!==rows || ktx.faceCount!==1)
    throw new Error('Unexpected BC7 texture layout');
  if(digest){
    const hash=ktx.keyValue.qianliSource;
    if(hash?.length!==32||!digest.every((byte,i)=>byte===hash[i]))
      throw new Error('Original image has changed');
  }
  const levels=ktx.levels.map(({levelData},i)=>{
    const width=Math.max(1,side>>i),height=Math.max(1,rows>>i);
    const size=16*Math.ceil(width/4)*Math.ceil(height/4);
    if(levelData.byteLength!==size)throw new Error('Incomplete BC7 level');
    return {data:levelData,width,height};
  });
  const map=new CompressedTexture(levels,side,rows,RGBA_BPTC_Format);
  if(colour)map.colorSpace=SRGBColorSpace;
  map.needsUpdate=true;
  return map;
}

const sizes={hero:[4096,4096,2048],sage:[2048,2048,2048]};

// Replace only the embedded image decode, preserving glTF texture indices,
// UV orientation, samplers and the standard WebP and material extensions.
// A changed model must not silently pick up an atlas from an older export.
export function modelBlocks(loader,kind){
  const dimensions=sizes[kind];
  if(!dimensions||!globalThis.crypto?.subtle)return;
  loader.register(parser=>{
    const fallback=parser.loadImageSource?.bind(parser);
    if(fallback && (kind!=='hero'||parser.json.extras?.heroLevels)){
      parser.loadImageSource=async(index,imageLoader)=>{
        const source=parser.json.images?.[index];
        const side=dimensions[index];
        if(side&&source?.bufferView!=null){
          try{
            const [bytes,hash]=await Promise.all([
              fetch('./assets/surfaces/bc7/'+kind+'-'+index+'.ktx2')
                .then(r=>r.ok?r.arrayBuffer():null),
              parser.getDependency('bufferView',source.bufferView)
                .then(raw=>crypto.subtle.digest('SHA-256',raw)),
            ]);
            if(bytes)return decodeBlocks(new Uint8Array(bytes),side,index===1,new Uint8Array(hash));
          }catch{
            // Keep previews and artist replacements usable from their GLB.
          }
        }
        return fallback(index,imageLoader);
      };
    }
    return {name:'qianli-model-blocks'};
  });
}
