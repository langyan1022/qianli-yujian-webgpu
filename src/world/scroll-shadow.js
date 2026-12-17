import * as THREE from 'three/webgpu';
import { stationaryBranch } from './visible-matrices.js';

// A shadow pass needs the already-committed world transforms. Borrow just
// the rendering leaves, keeping every Object3D parented in the main scene.
function casters(name) {
  const scene=new THREE.Scene();
  scene.name=name;
  scene.matrixWorldAutoUpdate=false;
  return scene;
}

function fixed(o){
  return !o.isSkinnedMesh && !o.morphTargetInfluences &&
    (!o.matrixWorldAutoUpdate || o.userData.shadowOnly ||
      (o.isInstancedMesh&&o.instanceMatrix.usage===THREE.StaticDrawUsage&&o.matrixAutoUpdate===false));
}

function gather(o,mask,live,still) {
  if(!o.visible || (!still && o.updateMatrixWorld === stationaryBranch))return;
  if(o.isMesh&&o.castShadow&&(o.layers.mask&mask)){
    // An articulated mesh can have attached descendants. Pass the complete
    // branch to Three exactly once in that case.
    if(!o.children.length && fixed(o))still?.push(o);
    else live.push(o);
    return;
  }
  for(let i=0;i<o.children.length;i++)gather(o.children[i],mask,live,still);
}

// A full resolution depth image, not a second shadow attenuation term.
// A cart crossing a roof's shadow stays in shade until it exits. The PCF,
// bias, UV transform and texture precision are shared with the standard node.
export class ScrollShadow extends THREE.ShadowNode {
  constructor(light){
    super(light);
    this.land=casters('stationary-casters');
    this.life=casters('moving-casters');
    this.centre=new THREE.Vector3();
    this.direction=new THREE.Vector3();
    this.now=new THREE.Vector3();
    this.cache=null;
    this.age=0;
    this.mask=0;
    this.half=0;
    this.branches=[];
    this.sourceScene=null;
    this.stats={updates:0,reuses:0,live:0,buildings:0};
  }

  // compileAsync for the colour camera does not include depth-only draws.
  // Keep the first grove and village shadows out of the flight's critical
  // path. Borrow a small example of each common vertex layout for this sun.
  async prepareDepth(renderer,root,hdr=true){
    const target=this.shadowMap, camera=this.shadow?.camera;
    if(!target || !renderer.compileAsync || !camera || !root)return;
    const layouts=new Map(),was=[];
    root.traverse(o=>{
      if(!o.isMesh || o.isSkinnedMesh || o.morphTargetInfluences || o.children.length ||
         !(o.castShadow || o.userData.willCastShadow || o.userData.woodlandBatch) || !o.layers.test(camera.layers))return;
      const m=o.material,g=o.geometry;
      if(!m || Array.isArray(m) || m.transparent || !m.visible || !g?.attributes.position ||
        (o.isInstancedMesh && !o.instanceMatrix.count) || !g.drawRange.count)return;
      const p=g.attributes.position;
      const vegetation=/^(?:bamboo-grove-culms|scroll-pine-[0-9]+-close-|understory-)/.test(o.name);
      const key=[!!o.isInstancedMesh,m.side,m.shadowSide,m.alphaTest>0,!!m.alphaMap,
        vegetation?m.id:0,!!o.instanceColor,!!m.map,!!m.vertexNode,
        !!m.positionNode,!!m.castShadowNode,!!m.localPositionNode,
        !!o.userData.shadowOnly,o.instanceMatrix?.usage,p.itemSize,p.array?.constructor.name,
        p.data?.stride,g.attributes.normal?.data?.stride,g.index?.array?.BYTES_PER_ELEMENT].join('/');
      const old=layouts.get(key);
      if(!old || p.count<old.geometry.attributes.position.count)layouts.set(key,o);
    });
    if(!layouts.size)return;
    const list=this.land,previous=renderer.getRenderTarget();
    try{
      list.overrideMaterial=this.getShadowMaterial();
      for(const object of layouts.values()){
        was.push([object,object.visible,object.frustumCulled,object.count]);
        object.visible=true;
        object.frustumCulled=false;
        if(object.isInstancedMesh)object.count=1;
        list.children.push(object);
      }
      renderer.setRenderTarget(target);
      // In r188 compileAsync captures the render context synchronously.
      // A sun pass runs inside the scene, itself inside the HDR composite.
      const outer=renderer._callDepth===-1;
      const depth=hdr?1:0;
      let ready;
      try{
        if(outer)renderer._callDepth=depth;
        ready=renderer.compileAsync(list,camera);
      }finally{
        if(outer)renderer._callDepth=-1;
      }
      await ready;
      // compileAsync saves the side but not each caster’s temporary
      // mask / wind nodes on the override material. Exercise the real
      // depth path once for these layouts under the loading cover.
      const samples=list.children.filter(o=>o.userData.woodlandBatch||o.userData.shadowOnly||
        o.name==='long-scroll-static-chunk'||o.name.startsWith('bamboo-grove-culms'));
      if(samples.length&&renderer.render){
        list.children.length=0;
        list.children.push(...samples);
        try{
          if(outer)renderer._callDepth=depth;
          renderer.render(list,camera);
        }finally{
          if(outer)renderer._callDepth=-1;
          this.mask=0;
          this.shadow.needsUpdate=true;
        }
        await renderer.backend.device.queue.onSubmittedWorkDone();
      }
    }finally{
      renderer.setRenderTarget(previous);
      list.overrideMaterial=null;
      list.children.length=0;
      for(const [o,visible,cull,count] of was){
        o.visible=visible;
        o.frustumCulled=cull;
        if(o.isInstancedMesh)o.count=count;
      }
    }
  }

  renderShadow(frame) {
    const {renderer,scene}=frame;
    const {light,shadow,shadowMap}=this;
    const camera=shadow.camera;
    if(!renderer.backend.isWebGPUBackend||renderer.shadowMap.transmitted||
       renderer.shadowMap.type!==THREE.PCFShadowMap||!camera.layers.isEnabled(30)){
      this.mask=0;
      return super.renderShadow(frame);
    }
    const {width,height}=shadow.mapSize;
    shadowMap.setSize(width,height,shadowMap.depth);
    const depth=shadowMap.depthTexture;
    if(!this.cache||this.cache.width!==width||this.cache.height!==height||this.cache.type!==depth.type){
      this.cache?.dispose();
      const cache=new THREE.DepthTexture(width,height,depth.type);
      cache.name='stationary-depth';
      cache.compareFunction=depth.compareFunction;
      renderer.initTexture(cache);
      this.cache=cache;
      this.mask=0;
    }
    const {land,life,stats}=this;
    const focus=light.target.position;
    const axis=this.now.subVectors(light.position,focus).normalize();
    // Keep the sun within 0.23 degrees of the baked view, about one texel
    // at an eight metre eave. A clock jump always invalidates that view.
    const refresh=this.mask!==camera.layers.mask||this.half!==camera.right||
      this.centre.distanceToSquared(focus)>3.61||this.direction.dot(axis)<.999992||
      this.age>=32;
    // Hold the last camera and texture matrix as a pair. Reprojecting an
    // old texture through a moving sun camera causes shadows to slide.
    if(refresh)shadow.updateMatrices(light);
    land.children.length=0;
    life.children.length=0;
    const still=refresh?land.children:null;
    if(this.sourceScene===scene) {
      for(const branch of this.branches)gather(branch,camera.layers.mask,life.children,still);
    } else {
      gather(scene,camera.layers.mask,life.children,still);
    }
    land.overrideMaterial=life.overrideMaterial=scene.overrideMaterial;
    const clear=renderer.autoClear;
    try{
      if(refresh){
        renderer.autoClear=true;
        renderer.render(land,camera);
        renderer.copyTextureToTexture(depth,this.cache);
        this.centre.copy(focus);
        this.direction.copy(axis);
        this.mask=camera.layers.mask;
        this.half=camera.right;
        this.age=0;
        stats.buildings=land.children.length;
        stats.updates++;
      }else{
        renderer.copyTextureToTexture(this.cache,depth);
        this.age++;
        stats.reuses++;
      }
      stats.live=life.children.length;
      if(life.children.length){
        renderer.autoClear=false;
        renderer.render(life,camera);
      }
    }finally{
      renderer.autoClear=clear;
      land.children.length=life.children.length=0;
      land.overrideMaterial=life.overrideMaterial=null;
    }
  }

  dispose(){
    this.cache?.dispose();
    this.cache=null;
    super.dispose();
  }
}
