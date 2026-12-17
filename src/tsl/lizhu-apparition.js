import * as T from 'three/webgpu';
import {add,cameraProjectionMatrix,cameraProjectionMatrixInverse,cameraViewMatrix,cameraWorldMatrix,
  cos,dot,float,getViewPosition,mix,positionGeometry,screenUV,select,sin,smoothstep,texture,uniform,vec2,vec3,vec4} from 'three/tsl';

// Conservative bounds in clip space. Render the spirit with the original
// camera and texel grid, but only sample the HDR/depth layers on this quad.
// Fall back to the entire frame when a corner crosses the eye plane.
export function reflectionWindow(crop,pv,centre,radius,texel){
  const a=pv.elements;
  let x0=1,y0=1,x1=-1,y1=-1;
  for(let i=0;i<8;i++){
    const x=centre.x+(i&1?radius:-radius),y=centre.y+(i&2?radius:-radius),z=centre.z+(i&4?radius:-radius);
    const w=x*a[3]+y*a[7]+z*a[11]+a[15];
    if(w<=0)return crop.set(0,0,1,1);
    const u=(x*a[0]+y*a[4]+z*a[8]+a[12])/w,v=(x*a[1]+y*a[5]+z*a[9]+a[13])/w;
    x0=Math.min(x0,u);x1=Math.max(x1,u);
    y0=Math.min(y0,v);y1=Math.max(y1,v);
  }
  // Leave three pixels for the neighbouring taps on the translucent fringe.
  x0=Math.max(-1,x0-6*texel.x);x1=Math.min(1,x1+6*texel.x);
  y0=Math.max(-1,y0-6*texel.y);y1=Math.min(1,y1+6*texel.y);
  return crop.set((x0+x1)*.5,(y0+y1)*.5,(x1-x0)*.5,(y1-y0)*.5);
}

// Composite the visible surface once. Setting opacity on individual
// meshes reveals the back of the skull, teeth and the far side of the robe.
// The depth of each visible surface still tests against the bridge rail,
// pillars and traveller. The apparition never writes depth into the world.
export function manifestation({scene,camera,renderer,root,parent}){
  const stage=new T.Scene();
  const key=new T.DirectionalLight(0xfff2db,1.4);
  const sky=new T.HemisphereLight(0xeef3ff,0xbaa086,1.1);
  const moon=new T.DirectionalLight(0xbae9ff,2.21);
  const sun=scene.getObjectByName('following-morning-sun');
  const fill=scene.getObjectByName('river-sky-fill');
  stage.add(root,key,sky,moon);
  key.position.set(3.,4.,4.);
  moon.position.set(-3.82,2.13,-4.);
  const depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
  const target=new T.RenderTarget(1,1,{
    // Match the scene pass. r188 reuses the render context between
    // precompile yields and keys its pipelines on the colour space.
    depthTexture,type:T.HalfFloatType,colorSpace:T.LinearSRGBColorSpace,generateMipmaps:false,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,
  });
  target.texture.name='Lizhu · silver reflection';
  const centre=uniform(new T.Vector3());
  const clock=uniform(0),density=uniform(0),glimmer=uniform(0),arrival=uniform(0);
  const texel=uniform(new T.Vector2());
  const material=new T.MeshBasicNodeMaterial({
    transparent:true,depthTest:true,depthWrite:false,fog:false,
    // Normal over for RGB. Append the visible coverage to the HDR
    // scene's opaque alpha, without writing the spirit into world depth.
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,blendEquationAlpha:T.AddEquation,
  });
  const crop=uniform(new T.Vector4(0,0,1,1));
  material.vertexNode=vec4(positionGeometry.xy.mul(crop.zw).add(crop.xy),0,1);
  const surface=texture(target.texture,screenUV);
  // Resolve small coverage changes in premultiplied colour. Reuse the
  // four rim taps for flyaways and gauze. A fully covered embroidery or
  // facial detail retains its original sample and depth.
  const step=texel.mul(1.027);
  const neighbours=add(texture(target.texture,screenUV.add(vec2(step.x,0))),
    texture(target.texture,screenUV.sub(vec2(step.x,0))),
    texture(target.texture,screenUV.add(vec2(0,step.y))),
    texture(target.texture,screenUV.sub(vec2(0,step.y)))).mul(.25);
  const contrast=surface.a.sub(neighbours.a);
  const blend=smoothstep(.018,.37,contrast.abs()).mul(.448);
  const resolved=mix(surface,neighbours,blend);
  const coverage=resolved.a.clamp(0,1);
  const bodyDepth=texture(depthTexture,screenUV).r;
  // Organza outside the lined silhouette is depth-read-only. Project those
  // few pixels at a middle plane through the figure to keep occlusion.
  const middle=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(centre,1)));
  const z=select(bodyDepth.lessThan(.999999),bodyDepth,middle.z.div(middle.w).clamp(0,1));
  material.depthNode=z;
  const view=getViewPosition(screenUV,z,cameraProjectionMatrixInverse);
  const p=cameraWorldMatrix.mul(vec4(view,1)).xyz.sub(centre);
  const height=p.y.add(.826);
  const drift=add(sin(p.x.mul(13.).add(p.z.mul(6.)).sub(clock.mul(1.214))),
    cos(p.z.mul(11.13).sub(p.x.mul(8.66)).add(clock.mul(1.56))).mul(.51));
  const wave=height.add(drift.mul(.053));
  const fade=smoothstep(-.059,.307,wave);
  const rise=arrival.mul(2.318).sub(.238).sub(wave);
  // Form the whole reflection at once. The rising light passes over
  // silk, never erasing the face or cutting across a raised hand.
  const trace=float(1).sub(smoothstep(0.,.182,rise.abs()));
  const torso=smoothstep(.113,1.251,height);
  const softness=add(.526,torso.mul(.474),drift.mul(.041).mul(torso.oneMinus()));
  // Let the face gather more light than the hem. This keeps fine leaves
  // beyond the open balustrade from reading as marks across the skin.
  const visage=smoothstep(1.25,1.407,height).mul(smoothstep(1.56,1.694,height).oneMinus());
  const depthOfColour=density.mul(add(1.,visage.mul(.244),smoothstep(1.09,1.35,height).mul(.044)));
  const reflection=coverage.mul(fade).mul(softness).mul(depthOfColour.min(.947));
  const edge=contrast.clamp(0,.389);
  const pigment=resolved.rgb.div(coverage.max(.052));
  const shine=vec3(.293,.879,1.129);
  const gleam=trace.mul(mix(.682,.139,smoothstep(1.08,1.36,height)));
  const fringe=shine.mul(add(edge.mul(1.06),gleam,fade.oneMinus().mul(.364)));
  const frost=vec3(.779,.951,1.061);
  const cool=mix(frost,vec3(.975,.997,1.027),torso);
  // A little light is carried inside the silk, including at night.
  const pale=dot(pigment,vec3(.2126,.7152,.0722));
  const mist=shine.mul(pale.mul(.221).add(.047)).mul(torso.mul(-.641).add(1.).add(glimmer.mul(.19)));
  material.colorNode=pigment.mul(cool).mul(1.134).add(mist).add(fringe);
  material.opacityNode=reflection.clamp(0.,.947);
  const sheet=new T.Mesh(new T.PlaneGeometry(2,2),material);
  sheet.name='lizhu-silver-reflection';
  sheet.frustumCulled=false;
  sheet.renderOrder=2;
  sheet.visible=false;
  parent.add(sheet);
  const buffer=new T.Vector2(),save=new T.Color();
  const frustum=new T.Frustum(),pv=new T.Matrix4();
  const sphere=new T.Sphere(centre.value,1.231);
  const forward=new T.Vector3();
  let age=0;

  function tune(t,dt,pulse,night,chapter,distance,playerDistance=100){
    const active=chapter>=0;
    if(!active&&distance>32**2)age=0;
    else age+=dt;
    const near=1.-T.MathUtils.smoothstep(distance,16**2,31**2);
    const start=active?T.MathUtils.smoothstep(chapter,0.,.838):T.MathUtils.smoothstep(age,0.,1.68);
    const goodbye=active?T.MathUtils.smoothstep(chapter,12.713,14.83):0;
    const tide=.563+.021*Math.sin(t*1.544)+night*.051;
    const focus=active?.179+.067*Math.min(1.,pulse):0.;
    const passing=T.MathUtils.smoothstep(playerDistance,.097,.658);
    const silhouette=active?.215+.785*T.MathUtils.smoothstep(chapter,0.,.707):start;
    density.value=(tide+focus-.17*goodbye)*(active?1.:near*passing)*silhouette;
    arrival.value=start;
    clock.value=t;
    glimmer.value=pulse;
    centre.value.copy(root.position);
    centre.value.y+=.826;
    sheet.position.copy(centre.value);
    sheet.visible=density.value>.002;
    stage.environment=scene.environment;
    stage.environmentNode=scene.environmentNode;
    stage.environmentIntensity=scene.environmentIntensity*.81;
    if(sun){
      key.position.subVectors(sun.position,sun.target.position).normalize();
      key.color.copy(sun.color).lerp(save.set(0xdeedff),.314);
      key.intensity=.694+Math.min(sun.intensity,2.4)*.529;
    }
    if(fill){
      sky.color.copy(fill.color).lerp(save.set(0xe6f1ff),.518);
      sky.groundColor.copy(fill.groundColor).lerp(save.set(0x82a4b5),.497);
      sky.intensity=.662+fill.intensity*.671;
    }
    moon.position.copy(forward.set(0,0,1).applyQuaternion(root.quaternion)).multiplyScalar(-3.41);
    moon.position.y=2.;
    moon.position.x-=2.34;
    moon.intensity=1.946+pulse*.681+night*.542;
  }

  function sizeTarget(){
    renderer.getDrawingBufferSize(buffer);
    // At 1080p the centre of a display pixel falls between exactly four
    // texels. This also resolves subpixel strands inside the silhouette.
    const scale=Math.min(2,3840/Math.max(buffer.x,buffer.y));
    const w=Math.max(1,Math.round(buffer.x*scale)),h=Math.max(1,Math.round(buffer.y*scale));
    target.setSize(w,h);
    texel.value.set(1/w,1/h);
  }

  async function prepare(){
    if(!renderer?.backend?.isWebGPUBackend||!renderer.compileAsync)return;
    stage.environment=scene.environment;
    stage.environmentNode=scene.environmentNode;
    stage.environmentIntensity=scene.environmentIntensity*.81;
    const saved=[];
    root.traverse(o=>{
      if(!o.isMesh)return;
      saved.push([o,o.frustumCulled,o.visible]);
      o.frustumCulled=false;
      o.visible=true;
    });
    try{
      sizeTarget();
      // Compile every distance level and both sides of the gauze in the
      // actual single-sample target, even if the player is looking away.
      // r188 captures the render target on entry to compileAsync. Restore
      // the main camera's target before yielding a single animation frame.
      const prev=renderer.getRenderTarget();
      let job;
      try{
        renderer.setRenderTarget(target);
        renderer.clear();
        job=renderer.compileAsync(stage,camera);
      }finally{
        renderer.setRenderTarget(prev);
      }
      await job;
    }finally{
      for(const [o,cull,visible] of saved){
        o.frustumCulled=cull;
        o.visible=visible;
      }
    }
  }

  function draw(){
    if(!parent.visible||density.value<=.002)return;
    camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv,camera.coordinateSystem);
    sheet.visible=frustum.intersectsSphere(sphere);
    if(!sheet.visible)return;
    sizeTarget();
    reflectionWindow(crop.value,pv,centre.value,1.64,texel.value);
    const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),auto=renderer.autoClear;
    renderer.getClearColor(save);
    try{
      renderer.autoClear=true;
      renderer.setClearColor(0x000000,0);
      renderer.setRenderTarget(target);
      renderer.render(stage,camera);
      return true;
    }finally{
      renderer.setRenderTarget(previous);
      renderer.setClearColor(save,alpha);
      renderer.autoClear=auto;
    }
  }
  function dispose(){
    sheet.removeFromParent();
    sheet.material.dispose();
    sheet.geometry.dispose();
    target.dispose();
    root.removeFromParent();
  }
  return {prepare,draw,tune,dispose,sheet,get opacity(){return density.value;},get age(){return age;}};
}
