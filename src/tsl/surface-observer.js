import { NodeMaterialObserver, RenderObjectRefreshType } from 'three/webgpu';

// These finishes have no per-object time uniforms. Their light, wind,
// rain and snow inputs are in renderGroup, which r188 refreshes once per
// pass. Leave transforms, attributes, streamed indices and material changes
// to the stock observer. Also watch the texture nodes outside material.map:
// on a portal return the texture can be disposed and re-uploaded in place.
export class SurfaceObserver extends NodeMaterialObserver {
  containsNode({context:c}){
    // Only the material itself was audited. Respect custom render passes.
    return !!(c.modelViewMatrix||c.modelNormalViewMatrix||c.ao||c.shadow||c.indirectDiffuse||c.indirectSpecular);
  }

  needsRefresh(object,frame){
    const mode=super.needsRefresh(object,frame);
    const state=this.renderObjects.get(object);
    if(!state)return mode;
    if(!state.fields){
      state.fields=[];
      for(const group of object.getBindings()){
        for(const b of group.bindings){
          if(!b.isSampledTexture || !b.textureNode)continue;
          const texture=b.textureNode.value;
          if(!texture){
            state.fields=null;
            return RenderObjectRefreshType.FULL;
          }
          const data=this.getTextureData(texture);
          state.fields.push({node:b.textureNode,texture,data,version:texture.version,disposed:data._version});
        }
      }
      return RenderObjectRefreshType.FULL;
    }
    let changed=false;
    for(const field of state.fields){
      const current=field.node.value;
      if(current!==field.texture){
        if(!current)return RenderObjectRefreshType.FULL;
        field.texture=current;
        field.data=this.getTextureData(current);
        changed=true;
      }
      if(current.version!==field.version||field.disposed!==field.data._version){
        field.version=current.version;
        field.disposed=field.data._version;
        changed=true;
      }
    }
    return changed?RenderObjectRefreshType.FULL:mode;
  }
}
