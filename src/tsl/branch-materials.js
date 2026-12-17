import * as THREE from 'three/webgpu';
import {visibleShoot} from './canopy-sight.js';
import {
  cameraViewMatrix, diffuseColor, length, mix, normalMap, normalWorldGeometry, positionView,
  smoothstep, uv, vec2, vec3,
} from 'three/tsl';
import { scan } from './surface-maps.js';
import { SongLambertNodeMaterial, SongStandardNodeMaterial } from './material-base.js';
import { twigWind } from './orchard-node.js';

export function branchMaterials(map) {
  const bark = new SongStandardNodeMaterial({vertexColors:true,snowProfile:'rock'});
  const scanBark = scan('chinese_cedar_bark',uv());
  bark.name = 'bark-in-relief';
  bark.colorNode = scanBark.albedo.mul(vec3(.93,.845,.72));
  bark.normalNode = normalMap(vec3(scanBark.xy.mul(.5).add(.5),1),vec2(.70));
  bark.roughnessNode = scanBark.roughness;
  map.name = 'forest-shoots';
  map.flipY = false;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const leaves = new SongLambertNodeMaterial({
    snowProfile:'leaves',
    vertexColors:true, map, alphaTest:.29, side:THREE.DoubleSide,
  });
  leaves.name = 'forest-shoots';
  leaves.maskNode=visibleShoot;
  leaves.alphaTestNode = mix(.31,.177,smoothstep(5,23,length(positionView)));
  leaves.positionNode = twigWind();
  // Scattered light on the back of the shoot softens the cut-out edge.
  const normal = mix(vec3(0,1,0),normalWorldGeometry,.34).normalize();
  leaves.normalNode = normal.transformNormalByViewMatrix(cameraViewMatrix);
  leaves.emissiveNode = diffuseColor.rgb.mul(vec3(.087,.071,.058));
  return {bark, leaves};
}
