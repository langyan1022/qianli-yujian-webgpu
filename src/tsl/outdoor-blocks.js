import {TextureLoader} from 'three/webgpu';
import {decodeBlocks} from './surface-blocks.js';

// The authored ground plants and the painterly pine crowns use opposite
// UV directions. Each compressed source is stored in its sampling order.
const shapes=new Map([
  ['canopies',[2048,2048,true]],['understory',[2048,2048,true]],
  ['tillers',[2048,1024,true]],['sprays',[2048,1024,true]],
  ['riverbank',[2048,1024,true]],['branchlets',[2048,1024,true]],
  ['pine-sprays',[2048,1024,true]],
  ['coach-grain',[2048,2048,true]],['coach-arm',[1024,1024,false]],['coach-normal',[1024,1024,false]],
]);
const ready=new Map();
let supported=false;

export async function outdoorBlocks(key){
  if(!supported||!shapes.has(key))return null;
  const [w,h,srgb]=shapes.get(key);
  try{
    const response=await fetch('./assets/surfaces/bc7/'+key+'.ktx2');
    if(response.ok)return decodeBlocks(new Uint8Array(await response.arrayBuffer()),w,srgb,null,h);
  }catch{
    // A missing or damaged optional pack falls through to the original WebP.
  }
  return null;
}

// Only the plant materials constructed synchronously need the atlas at
// boot. In the capital the distant streets and forest belt share a map.
export async function prepareOutdoor(renderer,realm){
  supported=Boolean(renderer?.backend?.isWebGPUBackend&&renderer.hasFeature?.('texture-compression-bc'));
  if(realm==='capital'&&!ready.has('canopies')){
    const map=await outdoorBlocks('canopies');
    if(map)ready.set('canopies',map);
    else if(typeof Image!=='undefined')ready.set('canopies',new TextureLoader().load('./assets/woodlands/canopies.webp'));
  }
  if(!supported)return;
  const ids=['riverbank','sprays'];
  if(realm!=='island')ids.push('tillers');
  if(realm==='scroll')ids.push('pine-sprays');
  for(const key of ids){
    if(ready.has(key))continue;
    const map=await outdoorBlocks(key);
    if(map)ready.set(key,map);
  }
}

export function plantAtlas(key){
  return ready.get(key);
}

export function coachBlocks(loader){
  loader.register(parser=>{
    const original=parser.loadImageSource.bind(parser);
    parser.loadImageSource=async(index,imageLoader)=>{
      const uri=parser.json.images?.[index]?.uri;
      const key=/^(coach-(?:grain|normal|arm))\.webp$/.exec(uri)?.[1];
      if(key&&parser.json.materials?.some(m=>m.extras?.coachWheelMask)){
        const map=await outdoorBlocks(key);
        if(map)return map;
      }
      return original(index,imageLoader);
    };
    return {name:'song-coach-blocks'};
  });
}
