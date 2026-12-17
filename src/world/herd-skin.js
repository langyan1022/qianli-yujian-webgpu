import * as THREE from 'three/webgpu';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {skinnedShadow} from './skinned-shadow.js';

// A repeatable microtexture overlaid across the paint (shared UVs).
// Slender highlights follow the direction of the short hairs.
function hairGrain() {
  const n=512, data=new Uint8Array(n*n*4);
  let state=56721;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  for(let j=0;j<n;j++) {
    let light=0;
    for(let i=0;i<n;i++) {
      light=light*.69+random()*.31;
      const k=(j*n+i)*4;
      data[k]=data[k+1]=data[k+2]=Math.min(255,166+light*125);
      data[k+3]=255;
    }
  }
  const tex=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.repeat.set(3.7,5);
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex;
}

export async function herdLevels(glb) {
  const extra=glb.parser.json.extras;
  const levels=extra?.herdLevels??extra?.horseLevels;
  return levels?.length===2
    ? await Promise.all(levels.map(id=>glb.parser.getDependency('accessor',id))) : [];
}

function surfaceTier(base,index) {
  if(!index)return base;
  const geometry=new THREE.BufferGeometry();
  Object.assign(geometry.attributes,base.attributes);
  geometry.setIndex(index);
  geometry.boundingSphere=base.boundingSphere;
  geometry.boundingBox=base.boundingBox;
  return geometry;
}

// One skinned draw per animal. Share paint and mesh buffers and only
// duplicate the joints, action state and sun-shadow skin.
export function herdSkin(glb,coats,mid,shadow,roughness=.66) {
  const model=glb.scene;
  const skin=model.getObjectByProperty('isSkinnedMesh',true);
  const medium=coats.map(base=>surfaceTier(base,mid));
  const silhouette=shadow?surfaceTier(skin.geometry,shadow):null;
  const mat=skin.material;
  mat.map??=hairGrain();
  mat.roughness=roughness;
  const clips=Object.fromEntries(glb.animations.map(c=>[c.name,c]));
  function instance(kind) {
    const obj=clone(model);
    const surface=obj.getObjectByName(skin.name);
    surface.geometry=coats[kind];
    surface.castShadow=surface.receiveShadow=true;
    surface.layers.enable(30);
    surface.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1,0),1.81);
    skinnedShadow(surface,silhouette);
    const mixer=new THREE.AnimationMixer(obj);
    let close=true;
    function detail(d2,variant=kind) {
      if(d2>23*23)close=false;
      else if(d2<20*20)close=true;
      surface.geometry=close?coats[variant]:medium[variant];
    }
    return {obj,mixer,detail};
  }
  return {clips,instance};
}
