import {blossom, shed} from './seasonal-foliage.js';
import {SongStandardNodeMaterial} from './material-base.js';
import * as THREE from 'three/webgpu';
import {plantAtlas} from './outdoor-blocks.js';
import {visibleShoot} from './canopy-sight.js';
import {
  Fn, abs, clamp, diffuseColor, dot, float, fract, length, mix, normalMap, normalViewGeometry,
  positionLocal, positionView, sin, smoothstep, texture, uv, vec2, vec3,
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
  const crown = new SongStandardNodeMaterial({
    snowProfile:'orchard',
    side: THREE.DoubleSide, map, alphaTest: .31, roughness: .86, vertexColors: true,
  });
  crown.name = 'orchard-shoots';
  // Peach shoots occupy the first atlas row. The corresponding tile in the
  // second row carries summer leaves. Blend both alphas with the textures.
  const shoot = uv();
  const summer = vec2(shoot.x,fract(shoot.y.mul(2)).mul(.5).add(.5));
  crown.colorNode = mix(texture(map,summer),texture(map,shoot),blossom);
  crown.maskNode=visibleShoot;
  crown.normalNode = normalViewGeometry;
  // Fine twigs cover less than a pixel in the canopy's coarsest mips.
  const cutout = mix(float(.34), float(.115), smoothstep(12, 110, length(positionView)));
  // Shed the crown in stages, without cutting into the separate woody trunk.
  const thinning = mix(float(1),float(.67),smoothstep(.49,.51,shoot.y));
  crown.alphaTestNode = cutout.add(shed.mul(thinning).mul(shoot.x.mul(.403).add(.809)));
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
