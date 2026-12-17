import * as THREE from 'three/webgpu';
import {fieldImage,fieldProjection,fieldRings,fieldMix} from '../tsl/field-reflection.js';
import {part} from './painted-part.js';
import {mulberryTree} from './riverbank-trees.js';
import {gardenFoliage} from './riverbank-foliage.js';
import {mulberryTransform} from './riverbank-pool.js';

const {abs,min,max,hypot}=Math;
const {smoothstep}=THREE.MathUtils;
const mirrors=new WeakMap();

export function drawFieldImage(renderer,scene,camera) {
  mirrors.get(scene)?.render(renderer,camera);
}

// A stamp is tied to a real joint. Trigger on water entry, or at intervals
// along a dragged contact, with no new disturbance from a stationary foot.
export function rippleStamps(rings=fieldRings) {
  const feet=new WeakMap();
  let next=0,total=0;
  function contact(id,x,z,height,strength=1) {
    let prev=feet.get(id);
    if(!prev) {
      prev={wet:false,x,z};
      feet.set(id,prev);
    }
    if(height>.046||height<-.266||!Number.isFinite(height)){
      prev.wet=false;
      return;
    }
    const moved=(x-prev.x)**2+(z-prev.z)**2;
    if(height>.022||(prev.wet&&moved<.17**2))return;
    rings[next].set(x,z,0,strength*(prev.wet?.52:1));
    next=(next+1)%rings.length;
    prev.wet=true;prev.x=x;prev.z=z;
    total++;
  }
  function tick(dt) {
    for(const ring of rings) {
      if(!ring.w)continue;
      ring.z+=dt*.742;
      ring.w=ring.z>=1?0:ring.w*Math.exp(-1.96*dt);
    }
  }
  return {contact,tick,get total(){return total;}};
}

// A low-frequency version of the actual walls, openings, eaves and ridge.
// At these glancing angles foliage and small details dissolve in the waves.
function outline(d,offset) {
  return part((box)=>{
    const hw=d.width*.5,front=d.depth*.5;
    const timber=0x493328;
    box(d.width,d.top+offset,d.depth,d.thatch?0xa08055:0xb2a081,0,(d.top-offset)*.5,0);
    for(const sign of [-1,1]){
      const h=hypot(d.rd*.5,d.roofRise);
      box(d.rw,.244,h,d.thatch?0x715532:0x343136,0,d.top+.5*d.roofRise,
        d.rz+sign*d.rd*.25,sign*Math.atan2(d.roofRise,d.rd*.5));
      box(d.width,.196,.184,timber,0,d.top-.144,sign*front);
      for(let i=0;i<=4;i++)box(.142,d.top,.139,timber,hw*(i/2-1),d.top*.5,front*sign);
      for(let i=0;i<d.stories;i++){
        for(const s of [-1,1]){
          box(d.width*.16,1.15,.098,timber,s*hw*.635,1.574+i*2.57,front*sign);
          box(.12,1.1,front*.48,timber,sign*hw,1.57+i*2.57,s*front*.57);
        }
      }
    }
    box(d.doorWidth,d.doorHeight,.12,0x35291f,0,d.doorHeight/2,front);
  });
}

function belts(ground,buildings) {
  const plans=[];
  for(const site of [...ground.riceWork??[],...ground.mulberryPonds??[]]){
    const {x,z}=site,water=site.water??ground.fields.sample(x,z,true);
    if(!Number.isFinite(water))continue;
    let x0=x,x1=x,z0=z,z1=z;
    for(const line of site.banks)for(const [a,b] of line){
      x0=min(x0,a);x1=max(x1,a);z0=min(z0,b);z1=max(z1,b);
    }
    const homes=buildings.filter(b=>{
      const d=b.metrics?.design,p=b.group?.position;
      return p&&Number.isFinite(d?.rw+d?.rd+d?.top+d?.rz)&&abs(b.baseY-water)<3.1&&
        p.x>x0-38&&p.x<x1+38&&p.z>z0-38&&p.z<z1+38;
    });
    const box=new THREE.Box3(new THREE.Vector3(x0,water-.24,z0),new THREE.Vector3(x1,water+.24,z1));
    plans.push({x0,x1,z0,z1,water,homes,box,pond:site.stage?site:null});
  }
  return plans;
}

export function fieldMirror(scene,ground,buildings,hero,village,herd,stream=null) {
  const pass=new THREE.Scene();
  pass.name='field-silhouettes';
  pass.matrixWorldAutoUpdate=false;
  const plans=belts(ground,buildings),pool=new WeakMap();
  if(stream)plans.push(stream);
  const stamps=rippleStamps();
  const flip=new THREE.Matrix4().makeScale(1,-1,1);
  const leaf=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const body=new THREE.MeshBasicMaterial({color:0x26221e,side:THREE.DoubleSide});
  const point=new THREE.Vector3(),clear=new THREE.Color();
  const frustum=new THREE.Frustum(),bounds=new THREE.Sphere();
  const stats={captures:0,actors:0,houses:0,contacts:0};
  let initialized=false;
  let bed=0;
  const passInfo={stats,render,prepare,step:stamps.tick};
  mirrors.set(scene,passInfo);

  function place(mesh,height) {
    flip.elements[13]=2*height;
    mesh.matrixWorld.premultiply(flip);
    mesh.frustumCulled=false;
    // These are unparented, already committed render proxies.
    pass.children.push(mesh);
  }

  const onScreen=[];
  let model,canopy,wood;
  // One pair of batched silhouettes per visible pond. They retain the
  // crown contours and actual root heights of the far orchard.
  function reflectPond(p) {
    const {trees,stage,water}=p;
    let proxies=pool.get(p);
    if(!proxies){
      proxies=[];
      const platform=new THREE.Mesh(stage.kit.geom,leaf);
      platform.name='reflected-fishing-stage';
      proxies.push(platform);
      for(const {geometry,transforms} of p.margins??[]){
        const fringe=new THREE.InstancedMesh(geometry,leaf,transforms.length);
        fringe.name='reflected-pond-margin';
        transforms.forEach((m,i)=>fringe.setMatrixAt(i,m));
        proxies.push(fringe);
      }
      if(trees.length){
        model??=mulberryTree(true);
        canopy??=new THREE.MeshBasicMaterial({
          map:gardenFoliage().map,alphaTest:.182,side:THREE.DoubleSide,vertexColors:true,color:0x748964,
        });
        wood??=new THREE.MeshBasicMaterial({color:0x392e22});
        const trunk=new THREE.InstancedMesh(model.trunk,wood,trees.length);
        const crown=new THREE.InstancedMesh(model.crown,canopy,trees.length);
        const m=new THREE.Matrix4();
        trees.forEach((t,i)=>{
          mulberryTransform(m,t);
          trunk.setMatrixAt(i,m);
          crown.setMatrixAt(i,m);
        });
        proxies.push(trunk,crown);
      }
      pool.set(p,proxies);
    }
    const m=proxies[0].matrixWorld;
    m.makeRotationY(stage.yaw).setPosition(stage.x,stage.y,stage.z);
    for(const mesh of proxies) {
      if(mesh.isInstancedMesh)mesh.matrixWorld.identity();
      place(mesh,water);
    }
    if(!p.family?.active)return;
    for(const b of p.family.flock){
      for(const form of b.forms){
        let mesh=pool.get(form);
        if(!mesh){
          mesh=new THREE.Mesh(form.geometry,leaf);
          mesh.name='reflected-'+b.kind;
          pool.set(form,mesh);
        }
        mesh.matrixWorld.copy(form.matrix);
        place(mesh,water);
      }
      const tip=b.tip;
      stamps.contact(tip,tip.x,tip.z,tip.y-water,.411*b.size);
      stats.ducks++;
    }
  }

  function house(b,reserve=false) {
    const p=b.group.position,dy=b.baseY-bed;
    bounds.center.set(p.x,bed-dy-2,p.z);bounds.radius=9;
    if(!reserve&&!frustum.intersectsSphere(bounds))return;
    let mesh=pool.get(b);
    if(!mesh) {
      mesh=new THREE.Mesh(outline(b.metrics.design,Math.max(.4,dy+.15)),leaf);
      pool.set(b,mesh);
    }
    mesh.matrixWorld.makeRotationY(b.group.rotation.y).setPosition(p.x,b.baseY,p.z);
    place(mesh,bed);
    stats.houses++;
  }

  function reflect(source,water) {
    if(!source.isSkinnedMesh||!source.visible||!source.geometry.index)return;
    let proxy=pool.get(source);
    if(!proxy) {
      proxy=new THREE.SkinnedMesh(source.geometry,body);
      proxy.skeleton=source.skeleton;
      proxy.bindMode=THREE.DetachedBindMode;
      proxy.bindMatrix.copy(source.bindMatrix);
      pool.set(source,proxy);
    }
    proxy.geometry=source.geometry;
    proxy.bindMatrixInverse.copy(source.bindMatrixInverse);
    proxy.matrixWorld.copy(source.matrixWorld);
    place(proxy,water);
    stats.actors++;
  }
  function splash(bone,y,offset,size=1) {
    point.set(0,0,0).applyMatrix4(bone.matrixWorld);
    stamps.contact(bone,point.x,point.z,point.y-y-offset,size);
  }
  function actor(root,kind,ox=null) {
    if(!root?.visible)return;
    const p=root.matrixWorld.elements;
    const surface=ground.fields.sample(p[12],p[14],true);
    const water=Number.isFinite(surface)?surface:bed;
    if(abs(water-p[13])>1.5)return;
    bounds.center.set(p[12],2*water-p[13]-.636,p[14]);bounds.radius=2.44;
    if(!frustum.intersectsSphere(bounds))return;
    root.traverseVisible(child=>reflect(child,water));
    if(!Number.isFinite(surface))return;
    if(ox) {
      for(const leg of ox.legs.feet)splash(leg.foot,water,.147*ox.ref.scale,.865);
      const jaw=root.getObjectByName('Jaw');
      if(jaw) {
        point.set(0,.666,1.341);
        const skin=root.getObjectByProperty('isSkinnedMesh',true);
        const index=skin.skeleton.bones.indexOf(jaw);
        point.applyMatrix4(skin.skeleton.boneInverses[index]).applyMatrix4(jaw.matrixWorld);
        stamps.contact(jaw,point.x,point.z,point.y-water,.737);
      }
    }else if(kind==='resident'){
      const size=root.scale.y;
      for(const name of ['footL','footR','handR']){
        const bone=root.getObjectByName(name);
        if(bone)splash(bone,water,(name==='handR'?.108:.079)*size,name==='handR'?.522:.89);
      }
    }else for(const {bone,points} of hero.userData.hero?.motion?.soles??[]) {
      if(points.length<18)continue;
      point.copy(points[9]).lerp(points[17],.5).applyMatrix4(bone.matrixWorld);
      stamps.contact(bone,point.x,point.z,point.y-water,1.09);
    }
  }

  // A field can be just behind the arrival camera. Warm its own render
  // target while presentation is suspended, even if no rice is in view yet.
  async function prepare(renderer,camera){
    if(!renderer.compileAsync)return;
    const {x,y,z}=camera.position;
    const nearby=plans.find(b=>hypot(max(0,b.x0-x,x-b.x1),max(0,b.z0-z,z-b.z1),y-b.water)<55);
    if(!nearby)return;
    const previous=renderer.getRenderTarget(),level=bed;
    const {houses,actors}=stats;
    try{
      bed=nearby.water;
      const home=nearby.homes[0];
      if(home)house(home,true);
      hero?.traverse(child=>reflect(child,bed));
      if(!pass.children.length)return;
      renderer.setRenderTarget(fieldImage);
      await renderer.compileAsync(pass,camera);
    }finally{
      renderer.setRenderTarget(previous);
      pass.children.length=0;
      stats.houses=houses;
      stats.actors=actors;
      bed=level;
    }
  }

  function render(renderer,camera) {
    if(!initialized){
      renderer.initRenderTarget(fieldImage);
      initialized=true;
    }
    fieldMix.value=0;
    stats.actors=stats.houses=stats.ponds=stats.ducks=0;
    const {x,y,z}=camera.position;
    let best=null,range=39,prepared=false;
    onScreen.length=0;
    for(const b of plans){
      const d=hypot(max(0,b.x0-x,x-b.x1),max(0,b.z0-z,z-b.z1),y-b.water);
      if(d>=39)continue;
      if(!prepared){
        camera.updateMatrixWorld();
        fieldProjection.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(fieldProjection.value,camera.coordinateSystem,camera.reversedDepth);
        prepared=true;
      }
      if(!frustum.intersectsBox(b.box))continue;
      if(d<range){best=b;range=d;}
      if(b.pond&&d<32)onScreen.push(b.pond);
    }
    if(!best)return;
    bed=best.water;
    pass.children.length=0;
    if(best.gallery){
      // Reuse the existing field target at the holding pool's own elevation.
      // The gallery switches detail in place, so renew the shared geometry.
      for(const source of [best.gallery,best.relic]){
        if(!source?.visible)continue;
        let image=pool.get(source);
        if(!image){
          image=new THREE.Mesh(source.geometry,leaf);
          image.name='reflection-'+source.name;
          pool.set(source,image);
        }
        image.geometry=source.geometry;
        image.matrixWorld.copy(source.matrixWorld);
        place(image,bed);
      }
    }
    for(const b of best.homes)house(b);
    for(const p of onScreen)reflectPond(p);
    stats.ponds=onScreen.length;
    actor(hero,'hero');
    for(const h of herd?.pool??[])if(h.ref)actor(h.obj,'ox',h);
    for(const group of village.root.children)if(group.visible&&group.name.startsWith('village-human-skinned-')){
      for(const holder of group.children)actor(holder,'resident');
    }
    stats.contacts=stamps.total;
    if(!pass.children.length)return;
    const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    const auto=renderer.autoClear;
    try {
      renderer.setRenderTarget(fieldImage);
      renderer.setClearColor(0,0);
      renderer.autoClear=true;
      renderer.render(pass,camera);
      fieldMix.value=1-smoothstep(range,22,39);
      stats.captures++;
    } finally {
      renderer.autoClear=auto;
      renderer.setClearColor(clear,alpha);
      renderer.setRenderTarget(previous);
      pass.children.length=0;
    }
  }
  return passInfo;
}
