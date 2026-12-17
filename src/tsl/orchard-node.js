import * as THREE from 'three/webgpu';
import {plantAtlas} from './outdoor-blocks.js';
import {visibleShoot} from './canopy-sight.js';
import {
  Fn, abs, clamp, diffuseColor, dot, float, fract, length, mix, normalMap, normalViewGeometry,
  positionLocal, positionView, sin, smoothstep, uv, vec2, vec3,
} from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { scan } from './surface-maps.js';

let kit;

export function orchardMaterials() {
  if (kit) return kit;
  const bark = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: .89 });
  const wood = scan('chinese_cedar_bark', uv());
  bark.name = 'orchard-bark';
  bark.colorNode = wood.albedo.mul(vec3(.89, .845, .78));
  bark.normalNode = normalMap(vec3(wood.xy.mul(.5).add(.5), 1), vec2(.66));
  bark.roughnessNode = wood.roughness;

  const map = typeof Image === 'undefined'
    ? new THREE.DataTexture(new Uint8Array([126,148,77,255]), 1, 1)
    : plantAtlas('sprays') ?? new THREE.TextureLoader().load('./assets/woodlands/sprays.webp');
  if (map.isDataTexture) map.needsUpdate = true;
  map.name = 'spring-shoots';
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const crown = new THREE.MeshStandardNodeMaterial({
    side: THREE.DoubleSide, map, alphaTest: .31, roughness: .86, vertexColors: true,
  });
  crown.name = 'orchard-shoots';
  crown.maskNode=visibleShoot;
  crown.normalNode = normalViewGeometry;
  // Fine twigs cover less than a pixel in the canopy's coarsest mips.
  crown.alphaTestNode = mix(float(.34), float(.115), smoothstep(12, 110, length(positionView)));
  crown.emissiveNode = diffuseColor.rgb.mul(vec3(.064,.06,.048));
  crown.positionNode = twigWind();
  kit = { bark, crown };
  return kit;
}

export function twigWind() {
  const { uWindDir, uWindTime, uWindStrength } = GLOBAL_WIND_UNIFORMS;
  return Fn(() => {
    const exposed = fract(uv().y.mul(2)).sub(.05).max(0);
    const wind = clamp(uWindStrength, .05, 1.55);
    const phase = dot(positionLocal.xz, uWindDir).mul(7).add(positionLocal.y.mul(11));
    const flutter = sin(phase.add(uWindTime.mul(2.45))).mul(.0035);
    const gust = sin(phase.mul(.27).add(uWindTime.mul(1.28))).add(.5).mul(.008);
    const bend = exposed.mul(exposed).mul(wind).mul(flutter.add(gust));
    return positionLocal.add(vec3(uWindDir.x.mul(bend), abs(bend).mul(-.24), uWindDir.y.mul(bend)));
  })();
}
