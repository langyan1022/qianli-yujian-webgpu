import * as THREE from 'three/webgpu';
import {diffuseColor,vec3} from 'three/tsl';
import {SONG_MOUNTAIN_LIGHT_UNIFORMS} from '../tsl/terrain-foliage-node.js';
import {createSongGLTFLoader} from '../gltf-loader-factory.js';
import {herdLevels,herdSkin} from './herd-skin.js';
import {grazerRig,grazingHerd} from './grazing-herd.js';

const claw={heel:.155,rim:[[-.064,-.025],[.064,-.025],[-.064,.144],[.064,.144]]};
let pack;

export async function prepareBuffalo(gltf) {
  const skin=gltf.scene.getObjectByProperty('isSkinnedMesh',true);
  const base=skin.geometry;
  // Warm ground and cool sky bounce on the dark wet coat. The muzzle,
  // ivory horns and charcoal hair keep their painted relative values.
  const hide=new THREE.MeshStandardNodeMaterial({vertexColors:true});
  hide.name='lake-buffalo-hide';
  hide.color.copy(skin.material.color).multiplyScalar(1.37);
  const sun=SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor.mul(-.94).add(1);
  hide.emissiveNode=diffuseColor.rgb.mul(vec3(.293,.305,.303)).mul(sun);
  skin.material=hide;
  const [mid,shadow]=await herdLevels(gltf);
  const {instance,clips}=herdSkin(gltf,[base],mid,shadow,.562);
  return grazerRig({instance,clips},{
    name:'binhu-water-buffalo',stance:.682,lead:.235,stride:1.08,claw,
    fore:.49,aft:.61,width:.21,reach:.935
  });
}

function loadBuffalo(){
  return pack??=createSongGLTFLoader().loadAsync('./assets/creatures/lake-buffalo.glb')
    .then(prepareBuffalo).catch(error=>{
      console.warn('滨湖水牛加载失败，保留远景模型',error);
      return null;
    });
}

export function buffaloHerd(parent,list,heightAt,load=loadBuffalo) {
  return grazingHerd(parent,list,heightAt,load,{name:'lake-buffalo-herd'});
}
