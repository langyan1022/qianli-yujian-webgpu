import { BufferAttribute, StaticDrawUsage } from 'three/webgpu';

// Convert only the static lighting inputs, after all transforms, paint
// and merges. The GPU expands them to float in the vertex fetch. Keep
// positions, metre UVs, depth, skinning and texture sources untouched.
export function compactShading(g){
  const Half=globalThis.Float16Array;
  if(!Half||!g?.attributes.position||g.morphAttributes?.position?.length)return;
  for(const key of ['normal','color']){
    const a=g.attributes[key];
    if(!a||a.isInterleavedBufferAttribute||a.isInstancedBufferAttribute||a.normalized||
       a.usage!==StaticDrawUsage||a.itemSize!==3||!(a.array instanceof Float32Array))continue;
    const packed=new BufferAttribute(new Half(a.array),3);
    packed.name=a.name;
    g.setAttribute(key,packed);
  }
}
