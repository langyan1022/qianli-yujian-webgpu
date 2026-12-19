export { createAlmanac } from './src/almanac.js';
export { worldTime, clockLabel, rateText } from './src/world-time.js';
export { valleyLight } from './src/valley/daylight.js';
// One package for both renderers. The film keeps its custom WebGL2 render passes.
import * as THREE from 'three';
import { threeBuild } from './src/engine-build.js';
import { paintDial } from './src/formation-art.js';

export { createRealmInscription } from './src/portal/cloud-flight.js';

export function valleyDial() {
  const map = new THREE.CanvasTexture(paintDial(true));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(23.2,23.2), new THREE.MeshBasicMaterial({
    map, transparent: true, opacity: .82, side: THREE.DoubleSide,
    forceSinglePass: true, depthWrite: false, fog: false, toneMapped: false,
  }));
  face.name = 'jade-heaven-dial';
  return face;
}

export { THREE };
export { clearApproach } from './src/valley/bridge-approaches.js';
export { fitCrown } from './src/valley/joinery.js';
export { buildValleyPlaces } from './src/valley/places.js';
export { prepareValleyRider } from './src/valley/rider.js';
export { frameSharedSword, trackSharedSword } from './src/shared-flight.js';
export const THREE_BUILD = threeBuild(THREE.REVISION);

// The virtual gold reflects towards the viewer. World-locked wavelets break
// the streak into small highlights even when the camera circles the gate.
export function bindLakeReflection(root, waterY) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uBoost: { value: 1 } },
    vertexShader: `
      varying vec2 offset;
      varying vec2 direction;
      void main() {
        vec3 centre = modelMatrix[3].xyz;
        vec3 toEye = cameraPosition - centre;
        direction = toEye.xz / max(length(toEye), .01);
        vec4 p = modelMatrix * vec4(position, 1.);
        offset = p.xz - centre.xz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying vec2 direction;
      uniform float uTime, uBoost;
      float cell(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
      float wave(vec2 p) {
        vec2 u = floor(p);
        vec2 t = fract(p);
        t = t*t*(3.-2.*t);
        return mix(mix(cell(u), cell(u+vec2(1.,0.)), t.x),
                   mix(cell(u+vec2(0.,1.)), cell(u+vec2(1.)), t.x), t.y);
      }
      void main() {
        float glancing = length(direction);
        float longitudinal = dot(offset, direction);
        vec2 v = offset * vec2(1.45, 6.9);
        float crossWave = wave(offset*.92 + vec2(-.27,.21)*uTime);
        float ripple = wave(v + vec2(.23,1.81)*uTime + crossWave*1.82);
        float cap = wave(v*vec2(-.73,1.53) + vec2(.57,-1.27)*uTime);
        vec2 lobe = offset - direction * (longitudinal*.61 + 1.48);
        lobe += (crossWave - .5) * .74;
        float area = exp(-.195*dot(lobe,lobe)) * (1.-smoothstep(6.7,9.95,length(offset)));
        float filterWidth = clamp(length(fwidth(v))*.37, .02, 1.);
        float sparkle = smoothstep(.64-.12*filterWidth,.93,ripple*.63 + cap*.37);
        float light = mix(sparkle,.073,filterWidth);
        float opacity = area * (.018 + .038*crossWave + light*.69) * uBoost;
        vec3 colour = mix(vec3(.98,.433,.092),vec3(1.28,.948,.476),light);
        gl_FragColor = vec4(colour, min(opacity*(.75+.25*glancing), .87));
      }`,
  });
  const geometry = new THREE.PlaneGeometry(20, 20);
  geometry.rotateX(-Math.PI * .5);
  const patch = new THREE.Mesh(geometry, material);
  // Sharing the portal's visibility also removes its reflection in film mode.
  patch.name = 'gold-on-water';
  patch.position.y = (waterY - root.position.y) / root.scale.y;
  patch.scale.set(1 / root.scale.x, 1, 1 / root.scale.z);
  patch.renderOrder = 8;
  root.add(patch);
  return material;
}
