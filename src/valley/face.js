import { FrontSide, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from 'three/webgpu';
import { bindSkinSwatches } from '../hero-complexion.js';

// The film owns its atmospheric light and fog. Go through the same patch
// helper as the cliff and maples so all four face materials inherit daylight.
export async function valleyFace(skin, patch) {
  if (await bindSkinSwatches(skin)) {
    patch(skin.material, edit => {
      edit.vHead('attribute vec4 seamColor; varying vec4 vSkinJoin;');
      edit.v('#include <begin_vertex>', '#include <begin_vertex>\nvSkinJoin = seamColor;');
      edit.fHead('varying vec4 vSkinJoin;');
      edit.f('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = diffuseColor.rgb * (1.0 - vSkinJoin.a) + vSkinJoin.rgb;`);
      if (skin.geometry.attributes.seamFinish) {
        edit.vHead('attribute vec4 seamFinish; varying vec4 vHairJoin;');
        edit.v('#include <begin_vertex>', '#include <begin_vertex>\nvHairJoin = seamFinish;');
        edit.fHead('varying vec4 vHairJoin;');
        edit.f('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          #ifdef USE_ROUGHNESSMAP
          roughnessFactor = roughnessFactor * (1.0 - vHairJoin.a) + roughness * vHairJoin.r;
          #endif`);
        edit.f('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          #ifdef USE_METALNESSMAP
          metalnessFactor = metalnessFactor * (1.0 - vHairJoin.a) + metalness * vHairJoin.g;
          #endif`);
      }
    }, 'valley-skin-join');
  }

  function coverage(mat, attr) {
    return patch(mat, edit => {
      edit.vHead(`attribute float ${attr}; varying float vCoverage;`);
      edit.v('#include <begin_vertex>', `#include <begin_vertex>\nvCoverage = ${attr};`);
      edit.fHead('varying float vCoverage;');
      edit.f('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vCoverage;');
    }, 'valley-' + attr);
  }

  return {
    lid(map) {
      return coverage(new MeshStandardMaterial({
        map, roughness:.774, vertexColors:true, transparent:true, depthWrite:false, side:FrontSide,
      }), 'lidCoverage');
    },
    lash() {
      return coverage(new MeshBasicMaterial({
        color:0x301d16, transparent:true, depthWrite:false, side:DoubleSide, forceSinglePass:true,
      }), 'strength');
    },
    cornea(offset, closure, map) {
      const mat = new MeshStandardMaterial({
        map, roughness:.31, transparent:true, depthWrite:false, side:FrontSide,
      });
      return patch(mat, edit => {
        edit.sh.uniforms.irisOffset = offset;
        edit.sh.uniforms.blink = closure;
        edit.vHead(`attribute vec4 orbital; attribute float heightInEye;
          varying vec4 vOrbit; varying float vEyeHeight;`);
        edit.v('#include <begin_vertex>', `#include <begin_vertex>
          vOrbit = orbital; vEyeHeight = heightInEye;`);
        edit.fHead(`uniform vec2 irisOffset; uniform float blink;
          varying vec4 vOrbit; varying float vEyeHeight;`);
        edit.f('#include <map_fragment>', `
          vec3 iris = texture2D(map, vMapUv - irisOffset).rgb;
          float shade = 1.0 - smoothstep(.64,.956,vEyeHeight + blink * .87) * (blink * .84);
          diffuseColor *= vec4(iris * vOrbit.rgb * shade, vOrbit.a);`);
        edit.f('#include <emissivemap_fragment>', `
          vec3 h = normalize(normalize(vViewPosition) + vec3(-.318,.319,.894));
          float s = saturate(dot(normal,h));
          totalEmissiveRadiance += iris * .063 + vec3(.97,1.,1.09) * shade
            * (1.26 * pow(s,1128.) + .137 * pow(s,86.));`);
      }, 'valley-cornea');
    },
  };
}
