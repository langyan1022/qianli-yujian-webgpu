import * as THREE from 'three/webgpu';
import {plantAtlas} from './outdoor-blocks.js';
import {
  Fn, abs, cameraViewMatrix, clamp, diffuseColor, dot, length, mix, normalWorldGeometry,
  positionGeometry, positionLocal, positionView, sin, smoothstep, vec3,
} from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';

// Base coordinates are preserved for root stiffness. positionLocal is already
// instanced here, so a gust crosses the whole plot instead of moving in unison.
export function grainWind() {
  const {uWindDir,uWindTime,uWindStrength}=GLOBAL_WIND_UNIFORMS;
  return Fn(()=>{
    const p=positionLocal;
    const raised=smoothstep(.035,.86,positionGeometry.y);
    const v=dot(p.xz,uWindDir);
    const swell=sin(v.mul(.79).sub(uWindTime.mul(1.84)).add(sin(p.z.mul(.53))));
    const shake=sin(p.x.mul(4.43).add(p.z.mul(3.18)).sub(uWindTime.mul(3.63)));
    const tilt=swell.mul(.071).add(shake.mul(.023)).add(.049);
    const lean=tilt.mul(raised).mul(clamp(uWindStrength.mul(1.44).add(.21),.21,1.56));
    return p.add(vec3(uWindDir.x.mul(lean),abs(lean).mul(-.19),uWindDir.y.mul(lean)));
  })();
}

let grainAtlas;
function tillerMap(){
  if(grainAtlas)return grainAtlas;
  const map=typeof Image==='undefined'
    ?new THREE.DataTexture(new Uint8Array([168,153,84,255]),1,1)
    :plantAtlas('tillers') ?? new THREE.TextureLoader().load('./assets/woodlands/tillers.webp');
  if(map.isDataTexture)map.needsUpdate=true;
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  map.name='tillers';
  grainAtlas=map;
  return map;
}

export function fieldMaterials() {
  const map=tillerMap();
  const fine=new THREE.MeshLambertNodeMaterial({side:THREE.DoubleSide,vertexColors:true});
  const grain=new THREE.MeshLambertNodeMaterial({map,alphaTest:.31,side:THREE.DoubleSide,vertexColors:true});
  const distance=length(positionView);
  grain.alphaTestNode=mix(.327,.113,smoothstep(4,49,distance));
  const normal=mix(vec3(0,1,0),normalWorldGeometry,.29).normalize();
  grain.normalNode=normal.transformNormalByViewMatrix(cameraViewMatrix);
  grain.positionNode=fine.positionNode=grainWind();
  fine.emissiveNode=grain.emissiveNode=diffuseColor.rgb.mul(vec3(.082,.074,.052));
  grain.name='hongqiao-field-plants';
  fine.name='hongqiao-grain-ears';
  return {fine,grain};
}
