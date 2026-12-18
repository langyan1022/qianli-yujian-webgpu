import { DoubleSide, RepeatWrapping } from 'three/webgpu';

// The film supplies a daylight-aware material patcher. Interpret exactly
// the same per-panel thread masks, metal and gauze density as the TSL path.
export function valleySilk(mesh, patch) {
  const mat = mesh.material;
  if (mesh.name === 'Eyes') {
    mat.roughness = .19;
    patch(mat, edit => {
      edit.f('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float sky = pow(saturate(dot(normal,vec3(-.253,.238,.938))),357.);
        float edge = pow(saturate(dot(normal,vec3(.273,-.158,.948))),920.);
        totalEmissiveRadiance += vec3(sky * .816 + edge * .38);`);
    }, 'valley-miaoyi-eyes');
  }
  if (!mesh.geometry.getAttribute('_weave')) return;
  const veil = mesh.name === 'Gauze' || mesh.userData.veil;
  const shades=mesh.userData.silk??[[.479,.0685,.122],[1,.847,.799],[.503,.191,.0545]];
  const [leaf,petal,thread]=shades.map(rgb=>rgb.map(v=>v.toFixed(6)).join(','));
  mat.side = DoubleSide;
  if (veil) {
    mat.transparent = true;
    mat.depthWrite = false;
    mesh.renderOrder = 3;
  }
  for (const map of [mat.aoMap,mat.normalMap]) {
    if (!map) continue;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.anisotropy = 4;
    map.needsUpdate = true;
  }
  mat.aoMapIntensity = 0;
  mat.normalScale.set(.835,.835);
  patch(mat, edit => {
    edit.vHead('attribute vec4 _weave; varying vec4 vWeave;');
    edit.v('#include <begin_vertex>', '#include <begin_vertex>\nvWeave = _weave;');
    edit.fHead('varying vec4 vWeave;');
    edit.f('#include <color_fragment>', `#include <color_fragment>
      float wire = 0.;
      #ifdef USE_AOMAP
        vec3 motif = saturate(texture2D(aoMap,vAoMapUv).rgb * vWeave.x * vec3(1.13,1.21,1.14));
        wire = motif.r;
        float rim = pow(saturate(1. - abs(dot(normalize(vNormal),normalize(vViewPosition)))),3.6);
        vec3 dye = diffuseColor.rgb;
        dye = mix(dye + (dye + .063)*rim*.085,vec3(${leaf}),motif.g);
        dye = mix(dye,vec3(${petal}),motif.b);
        diffuseColor.rgb = mix(dye,vec3(${thread}),wire);
        ${veil?'diffuseColor.a = mix(vWeave.w + rim*.15,.91,saturate(dot(motif,vec3(1.))));':''}
      #endif`);
    edit.f('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vWeave.z,.266,wire);');
    edit.f('#include <metalnessmap_fragment>', 'float metalnessFactor = saturate(vWeave.y + wire*.59);');
    edit.f('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${veil?'.028':'metalnessFactor * .156'};`);
  }, 'valley-miaoyi-' + mesh.name);
}
