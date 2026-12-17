import * as THREE from 'three/webgpu';
import {plantAtlas} from '../tsl/outdoor-blocks.js';
import { createBianliangFoliageTSLMaterial } from '../tsl/terrain-foliage-node.js';

let leaves;
export function gardenFoliage() {
  if (leaves) return leaves;
  const map=typeof Image==='undefined'
    ?new THREE.DataTexture(new Uint8Array([113,135,65,255]),1,1)
    :plantAtlas('riverbank') ?? new THREE.TextureLoader().load('./assets/woodlands/riverbank.webp');
  if(map.isDataTexture)map.needsUpdate=true;
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  map.name='canal-botanical-atlas';
  leaves=createBianliangFoliageTSLMaterial(map);
  leaves.name='riverbank-shoots';
  return leaves;
}
