import { Lighting, LightsNode } from 'three/webgpu';

// r188 mixes material nodes (IBL, light map, AO) and scene lights in a
// single numeric ID sort. Node IDs and Object3D IDs have independent
// counters. In a long session the environment can cross a sun or lamp ID,
// changing the WGSL bindings even for a mesh we have already compiled.
// Keep the material's own order, then the renderer's ordered scene lights.
class SceneLights extends LightsNode {
  setupLightsNode(builder){
    const nodes=super.setupLightsNode(builder);
    const local=builder.context.materialLightings;
    if(!local.length || nodes.length===local.length)return nodes;
    const order=node=>{
      const index=local.indexOf(node);
      return index<0?local.length:index;
    };
    return nodes.sort((a,b)=>order(a)-order(b));
  }
}

export class StableLighting extends Lighting {
  createNode(lights=[]){
    return new SceneLights().setLights(lights);
  }
}
