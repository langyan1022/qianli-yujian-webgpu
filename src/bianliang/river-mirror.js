import * as THREE from 'three/webgpu';

const smallDetails=/^(wharf-(?:porter|traveller|bookkeeper|clerk|merchant|boatman|tea-chest|tally-table|silks|grain|pallets-and-crocks|grounding)|bian-lantern-rims|zhouqiao-cranes-and-water-horses|barge-rigging)$/;

// Avoid routing every crowd actor, prop, weather particle and temple interior
// through the mirrored view. Keep the moving hulls, sails and lamps on the banks.
// The main camera retains all of its culling and shadow state after this pass.
export function serveRiverMirror({material,scene,groundAt,root,omit=[],chooseLevel=null,clock=()=>performance.now()}){
  const reflector=material.userData.reflector?.reflector;
  const {uMirrorVP:project,uMirrorMix:gain,uNightFactor}=material.uniforms;
  const stats={updates:0,skipped:0,visible:false};
  let defer=0,enabled=true;
  let fixed=[];
  const view=new THREE.Frustum(),plane=new THREE.Matrix4(),vp=new THREE.Matrix4();
  const outside=[];
  const control={
    stats,
    setBounds:entries=>{fixed=entries;},
    defer:n=>{defer=Math.max(0,n|0);},
    enable:on=>{enabled=!!on;},
  };
  if(!reflector||!project||!gain)return control;
  const original=reflector.updateBefore;
  const position=new THREE.Vector3(),rotation=new THREE.Quaternion();
  const terrain=root.getObjectByName('bianliang-terrain');
  let lastLevel=-1;
  let lastTime=-Infinity,lastLight=-1,fov=0,zoom=0,aspect=0,numChildren=-1;
  const hidden=[],shadowless=new Set(omit.filter(Boolean));
  root.traverse(o=>{if(smallDetails.test(o.name))shadowless.add(o);});
  const background=[];
  function hide(o){
    if(o?.visible){o.visible=false;hidden.push(o);}
  }
  reflector.updateBefore=function(frame){
    const cam=frame.camera;
    if(!cam?.isPerspectiveCamera||defer>0||!enabled){
      if(defer>0)defer--;
      gain.value=0;stats.skipped++;stats.visible=false;
      return;
    }
    const {x,y,z}=cam.position;
    const weight=chooseLevel?chooseLevel(cam):1-THREE.MathUtils.smoothstep(y,54,187);
    const level=material.uniforms.uMirrorLevel?.value??0;
    const near=y>0&&weight>.004&&(chooseLevel||groundAt.isWater(x,z,142));
    if(!near){
      gain.value=0;stats.skipped++;stats.visible=false;
      return;
    }
    const now=clock();
    const delta=cam.position.distanceToSquared(position);
    const angle=1-Math.abs(rotation.dot(cam.quaternion));
    const night=uNightFactor.value;
    const interval=chooseLevel?(delta>.3||angle>.00012?72:286):delta>.54||angle>.00018?52:delta>.04||angle>.000024?98:159;
    gain.value=weight;
    if(stats.visible&&level===lastLevel&&now-lastTime<interval&&delta<5&&angle<.0028&&
      Math.abs(night-lastLight)<.06&&Math.abs(cam.fov-fov)<3&&Math.abs(cam.zoom-zoom)<.02&&Math.abs(cam.aspect-aspect)<.02){
      stats.skipped++;
      return;
    }
    if(scene.children.length!==numChildren){
      numChildren=scene.children.length;
      background.length=0;
      for(const ch of scene.children){
        const nm=ch.name||'';
        if(ch.userData?.hero||/^(sword-|wind-gust|compact-rain|pooled-world-human|hero-)/.test(nm))
          background.push(ch);
      }
    }
    const far=cam.far;
    const shadow=frame.renderer.shadowMap,auto=shadow?.autoUpdate;
    const limit=chooseLevel?151:294;
    const clip=far>limit;
    try{
      for(const o of background)hide(o);
      for(const o of shadowless)hide(o);
      if(chooseLevel||Math.abs(x)<184&&Math.abs(z-groundAt.bianRiverCenterZ(x))<45)hide(terrain);
      if(clip){cam.far=limit;cam.updateProjectionMatrix();}
      // ReflectorNode replaces the projection's depth row with the water
      // plane. Its new far plane can then admit walls *kilometres* away.
      // Test the original finite frustum against the reflected world first.
      // Use each component's own bounds, never a parent's geometry as a
      // bound on its children (a terrace can extend well past its hall).
      plane.makeScale(1,-1,1).setPosition(0,level*2,0);
      vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(plane);
      view.setFromProjectionMatrix(vp,cam.coordinateSystem,cam.reversedDepth);
      for(const {m,box} of fixed){
        if(!m.visible||!(m.layers.mask&1))continue;
        if(box.max.y>=level-.15&&view.intersectsBox(box))continue;
        m.layers.disable(0);
        outside.push(m);
      }
      stats.excluded=outside.length;
      if(shadow)shadow.autoUpdate=false;
      const result=original.call(this,frame);
      // Matrices encode where the shoreline was in the last capture. Project
      // today's water fragments into that image until the next capture.
      project.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
      position.copy(cam.position);
      rotation.copy(cam.quaternion);
      lastLight=night;lastTime=now;fov=cam.fov;zoom=cam.zoom;aspect=cam.aspect;
      stats.visible=true;stats.updates++;
      lastLevel=level;stats.level=level;
      return result;
    }finally{
      for(let i=0;i<outside.length;i++)outside[i].layers.enable(0);
      outside.length=0;
      if(shadow)shadow.autoUpdate=auto;
      if(clip){cam.far=far;cam.updateProjectionMatrix();}
      for(const o of hidden)o.visible=true;
      hidden.length=0;
    }
  };
  return control;
}
