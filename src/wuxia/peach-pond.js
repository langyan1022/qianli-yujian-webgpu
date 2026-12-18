import * as THREE from 'three/webgpu';
import { abs, cameraPosition, clamp, dot, float, mix, normalize, positionWorld, pow, sin, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { SongStandardNodeMaterial, tslNoise2 } from '../tsl/material-base.js';
import { SONG_MOUNTAIN_LIGHT_UNIFORMS } from '../tsl/terrain-foliage-node.js';
import { canalStone } from '../tsl/canal-stone.js';
import { surfaceNormal } from '../tsl/surface-maps.js';
import { copingProfile } from '../world/coping-profile.js';
import { populateOrganicLotusDrifts } from '../waterfront-kit.js';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { createVignetteCritterTSLMaterial } from '../tsl/crowd-fauna-node.js';
import { riverKoi } from '../world/river-koi.js';
import { registerWalkablePatch } from '../walkable-surfaces.js';
import { bambooBridge } from './bamboo-bridge.js';
import { villaX, villaZ, pond, bridge, inPond } from './peach-terrace.js';

const { halfWidth: w, halfDepth: d } = pond;
const { uWindTime: time, uRainIntensity: rain } = GLOBAL_WIND_UNIFORMS;

function pondWater() {
  const mat = new SongStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: .21 });
  mat.name = 'qingyin-pond-water';
  // Local coordinates keep the fine ripples stable 10 km from the origin.
  const p = uv().sub(.5).mul(vec2(w * 2, d * 2));
  const a = tslNoise2(p.mul(2.13).add(vec2(time.mul(.25), 0))).sub(.5);
  const b = tslNoise2(p.mul(4.87).sub(vec2(0, time.mul(.51)))).sub(.5);
  const rings = sin(p.x.mul(8.3).add(p.y.mul(23)).add(a.mul(14)).sub(time.mul(1.34)));
  const wave = vec2(a.mul(.14), b.mul(.11).add(rings.mul(.021))).mul(rain.add(1));
  const normal = normalize(vec3(wave.x, 1, wave.y));
  const v = normalize(cameraPosition.sub(positionWorld));
  const grazing = pow(float(1).sub(clamp(dot(v, normal), 0, 1)), 3);
  const sky = smoothstep(-.48, .61, a.add(b.mul(.48)).add(v.z.mul(.47)));
  const reflected = mix(vec3(.051, .119, .087), vec3(.46, .66, .70), sky);
  const shade = smoothstep(.74, 1.68, abs(p.x)).mul(.5).add(.5);
  mat.colorNode = mix(vec3(.046, .189, .161), reflected, grazing.mul(.77).add(.2)).mul(shade);
  // Intersect the reflected viewing ray with the plane of the four lamps.
  const projection = positionWorld.xz.sub(vec2(villaX, villaZ + pond.z))
    .sub(v.xz.mul(float(1.33 + pond.freeboard).div(clamp(v.y,.12,1)))).add(wave.mul(3.1));
  const offset = abs(projection).sub(vec2(bridge.halfWidth - .053, bridge.halfRun)).mul(vec2(4.4,1.45));
  const trail = float(1).div(dot(offset,offset).add(1));
  mat.emissiveNode = vec3(1.08,.471,.113).mul(trail).mul(SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor);
  mat.normalNode = surfaceNormal(vec3(wave.x, 0, wave.y));
  mat.opacityNode = grazing.mul(.36).add(.59);
  return mat;
}

function edging(villa, grade, colliders) {
  const stone = canalStone(true, grade - pond.freeboard);
  const cuts = Array.from({ length: 6 }, (_, i) => copingProfile(i));
  const lip = .129, width = .42;
  let seed = 8;
  // Leave the central opening clear all the way down to the abutments.
  function bank(x, z, length, across) {
    const blocks = Math.ceil(length / .892);
    for (let i = 0; i < blocks; i++) {
      const along = length * ((i + .5) / blocks - .5);
      const block = new THREE.Mesh(cuts[seed % cuts.length], stone);
      block.position.set(x + (across ? along : 0), grade + lip + Math.cos(seed * 1.72) * .007,
        z + (across ? 0 : along));
      block.scale.set(length / blocks - .005, pond.depth + lip, width);
      block.rotation.y = (across ? 0 : Math.PI / 2) + (seed % 2) * Math.PI;
      block.castShadow = block.receiveShadow = true;
      villa.add(block);
      seed++;
    }
    const dx = (across ? length : width) / 2, dz = (across ? width : length) / 2;
    registerWalkablePatch(villa, 2 * dx, 2 * dz, () => grade + lip, x, z);
    colliders?.push({
      type: 'box',
      min: [villaX + x - dx, grade - pond.depth, villaZ + z - dz],
      max: [villaX + x + dx, grade + lip, villaZ + z + dz],
    });
  }
  for (const side of [-1, 1]) {
    const cap = w - width / 2 - bridge.halfWidth;
    for (const end of [-1, 1]) bank(side * (bridge.halfWidth + cap / 2), pond.z + end * d, cap, true);
    bank(side * w, pond.z, 2 * d + width, false);
  }
}

function lotusAndKoi(parent, y) {
  // The common lotus builder uses local water level zero.
  const life = new THREE.Group();
  life.name = 'qingyin-lotus-and-koi';
  life.position.set(villaX, y, villaZ + pond.z);
  parent.add(life);
  populateOrganicLotusDrifts({
    root: life, timeUniform: time, seedBase: 10607,
    coves: [
      { cx: -4.65, cz: 1.46, rx: 2.64, rz: 1.04, count: 21, scaleMul: .59 },
      { cx: 5.68, cz: -.98, rx: 1.47, rz: 1.21, count: 15, scaleMul: .55 },
      { cx: 2.77, cz: 1.54, rx: 1.07, rz: .68, count: 9, scaleMul: .52 },
    ],
    avoidFn: (x, z) => Math.abs(x) < 1.66 || Math.abs(x) > w - .64 || Math.abs(z) > d - .64,
  });
  const geometry = riverKoi();
  // Account for the radius of the swimming path in the vertex shader.
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += .92;
  const school = new THREE.InstancedMesh(geometry, createVignetteCritterTSLMaterial(time, 5), 8);
  school.name = 'qingyin-koi';
  const pose = new THREE.Object3D();
  for (let i = 0; i < school.count; i++) {
    pose.position.set((i < 4 ? -1 : 1) * [2.25, 3.32, 4.29, 5.66][i % 4],
      -.16 - (i % 3) * .052, Math.sin(i * 8.27) * 1.06);
    pose.rotation.y = i * 2.38;
    pose.scale.setScalar(.63 + .19 * Math.cos(i * 4.36));
    pose.updateMatrix();
    school.setMatrixAt(i, pose.matrix);
  }
  life.add(school);
}

export function peachPond(villa, dynamicGroup, localGround, colliders) {
  const grade = localGround(0, pond.z - bridge.halfRun), waterY = grade - pond.freeboard;
  edging(villa, grade, colliders);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, d * 2).rotateX(-Math.PI / 2), pondWater());
  sheet.position.set(0, waterY, pond.z);
  sheet.name = 'qingyin-pond';
  sheet.receiveShadow = true;
  villa.add(sheet);
  bambooBridge(villa, grade, colliders);
  lotusAndKoi(dynamicGroup, waterY);
  return (x, z) => inPond(x, z) ? waterY : -Infinity;
}
