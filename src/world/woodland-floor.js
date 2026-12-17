import * as THREE from 'three/webgpu';
import { uploadPrefix } from '../instance-upload.js';
import { cameraViewMatrix, vec3 } from 'three/tsl';
import { createSongGLTFLoader } from '../gltf-loader-factory.js';
import { createVillagePlantWindTSLMaterial } from '../tsl/terrain-foliage-node.js';
import { branchMaterials } from '../tsl/branch-materials.js';
import {outdoorBlocks} from '../tsl/outdoor-blocks.js';
import {fitPatch,swardLayer} from './sward.js';

// Only nearby forms need to stand up to a knee-height camera. Shapes are
// normalized to unit height in Blender. Stems and relief trees share a pose.
const LIMIT = {
  grove: 65, fir: 65, pine: 80, alder: 65, thicket: 38,
  tuft: 690, sprig: 570, sedge: 166, fern: 76, moss: 38, stone: 38, crag: 31,
};
const plants = new Set(['tuft', 'sprig', 'sedge', 'fern', 'thicket']);
const rocks = ['stone', 'moss', 'crag'];
const species = ['grove', 'fir', 'pine', 'alder', 'thicket'];
const groundCover = Object.keys(LIMIT).filter(name => !species.includes(name));
const spacing = 1.45, width = 18, tau = Math.PI * 2;
const indices = [];
for (let i = -width; i <= width; i++) for (let j = -width; j <= width; j++) {
  if (i * i + j * j <= width * width) indices.push([i, j]);
}
indices.sort(([i,j], [a,b]) => i*i+j*j-a*a-b*b);

function hash(i, j, k) {
  let n = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791);
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

function sample(land, i, j) {
  const x = (i + hash(i,j,1)) * spacing, z = (j + hash(i,j,2)) * spacing;
  const { groundAt: height, isClearForMeadow, urban } = land;
  const y = height(x,z);
  // groundAt bottoms out at -.32 even in the middle of a shipping
  // channel. Never mistake that lower bound for a shallow, rocky shore.
  if (y <= -.319 || y > 124 || urban(x,z)) return;
  if (y < 2 && (height.nearFishingWharf?.(x,z,1.712) || height.nearFerry?.(x,z,1.68))) return;
  const damp = y < .95, r = hash(i,j,3);
  const group = Math.sin(x * .64 + Math.sin(z * .91)) + Math.sin(z * .37 + x * .24);
  if ((!damp && r > .73 + group * .235) || !isClearForMeadow(x,z)) return;
  const dx = height(x + .55,z) - y, dz = height(x,z + .55) - y;
  const rise = Math.max(Math.abs(dx), Math.abs(dz));
  if (rise > .56) return;
  const v = hash(i,j,4), a = hash(i,j,5) * tau, tint = hash(i,j,6);
  if (r < (damp ? .39 : rise > .155 ? .43 : .025)) {
    if (height.isNearWaterfall?.(x,z,1.65)) return;
    return { x, z, y, a, tint, kind: rocks[Math.floor(v * 3)],
      height: (.24 + hash(i,j,7) * (damp ? .77 : .38)) * (y < -.07 ? 1.27 : 1), spread: 1, dx, dz };
  }
  if (y < .04 || rise > .29) return;
  const kind = v < (damp ? .53 : .084) ? 'fern' : v < (damp ? .86 : .24) ? 'sedge' : v < .64 ? 'tuft' : 'sprig';
  const h = (.235 + .245 * hash(i,j,7)) * (kind === 'fern' ? 1.21 : kind === 'sprig' ? .82 : 1.03);
  return { x, z, y, a, tint, kind, height: h, spread: kind === 'tuft' ? 2.24 : 1.26, dx, dz };
}

export function makeUnderstory(root, land, gltf, map, branches = null) {
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  const solid = new THREE.MeshLambertNodeMaterial({ map, vertexColors: true });
  const leaf = new THREE.MeshLambertNodeMaterial({
    map, vertexColors: true, side: THREE.DoubleSide, alphaTest: .31,
  });
  leaf.positionNode = createVillagePlantWindTSLMaterial().positionNode;
  leaf.normalNode = vec3(0, 1, 0).transformNormalByViewMatrix(cameraViewMatrix);
  const slots = {};
  const timber = new THREE.MeshLambertNodeMaterial({ map, vertexColors:true });
  const relief = branches && branchMaterials(branches.map);
  const names = branches ? species.slice(0,4).flatMap(id=>[id+'Bark',id+'Leaves']) : [];
  const trees = [...species,...names];
  const limits = { ...LIMIT };
  if(land?.fringe){
    Object.assign(limits,{moss:117,stone:117,crag:117,sedge:364,fern:136});
  }
  for (const name of names) limits[name] = 48;
  const color = new THREE.Color();
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3();
  const stats = { stems: 0, floor: 0, relief: 0, overlap: 0 };
  const meshes = Object.keys(limits).map(id => {
    const detailed = names.includes(id);
    const source = (detailed ? branches.gltf : gltf).scene.getObjectByName(id);
    if (!source?.isMesh) throw Error('Missing geometry: ' + id);
    const g = source.geometry;
    const leafy = plants.has(id) || id.endsWith('Leaves');
    const tree = trees.includes(id);
    const pos = g.getAttribute('position');
    const tones = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.smoothstep(y, -.17, leafy ? .74 : .28);
      let c = (leafy ? .37 : .49) + t * (leafy ? .91 : .63);
      if (detailed && leafy) {
        const radius = Math.hypot(pos.getX(i),pos.getZ(i));
        const outer = THREE.MathUtils.smoothstep(radius,.07,.41);
        const high = THREE.MathUtils.smoothstep(y,.25,1);
        c = .47 + .55*high + .29*outer;
      }
      tones.setXYZ(i, c, c, c * (1.12 - t * .12));
    }
    g.setAttribute('color', tones);
    if (tree) g.setAttribute('branchCoverage',new THREE.InstancedBufferAttribute(
      new Float32Array(limits[id]),1).setUsage(THREE.StreamDrawUsage));
    const mat = detailed ? (leafy ? relief.leaves : relief.bark) : leafy ? leaf : tree ? timber : solid;
    const mesh = new THREE.InstancedMesh(g, mat, limits[id]);
    mesh.name = 'understory-' + id;
    mesh.userData.woodlandBatch = true;
    mesh.frustumCulled = mesh.visible = false;
    mesh.receiveShadow = true;
    mesh.castShadow = detailed || !leafy;
    mesh.instanceMatrix.setUsage(THREE.StreamDrawUsage);
    mesh.setColorAt(0,color);
    mesh.instanceColor.setUsage(THREE.StreamDrawUsage);
    mesh.count = 0;
    slots[id] = mesh;
    root.add(mesh);
    return mesh;
  });
  const floorNames=groundCover.slice();
  if(land?.playerWake){
    limits.sward=590;
    slots.sward=swardLayer(root,limits.sward,land.playerWake);
    meshes.push(slots.sward);
    floorNames.push('sward');
  }
  const last = new THREE.Vector3(Infinity, Infinity, Infinity);
  const cache = new Map();
  function submit(kind, m, r, g, b, coverage = 0) {
    const mesh = slots[kind];
    if (mesh.count >= limits[kind]) return;
    mesh.setMatrixAt(mesh.count, m);
    mesh.geometry.attributes.branchCoverage?.setX(mesh.count,coverage);
    mesh.instanceColor.setXYZ(mesh.count++, r, g, b);
  }
  function begin() {
    stats.stems = stats.relief = stats.overlap = 0;
    for (const key of trees) slots[key].count = 0;
  }
  function stem(id, d, m, tint, seed) {
    if (d > (id === 4 ? 19 : 45)) return 0;
    const name = species[id], f = 1.06 + tint * .23;
    const edge = 20.5 + seed * 4.5;
    let mix = 0;
    if (id < 4 && relief && d < edge && slots[name+'Bark'].count < limits[name+'Bark']) {
      mix = 1 - THREE.MathUtils.smoothstep(d, edge-7, edge);
      const l = 1.025 + seed*.43;
      submit(name+'Bark',m,f,f,f,mix);
      submit(name+'Leaves',m,l*(1.157-tint*.22),l*(1.07+tint*.12),l*(1.35+tint*.55),mix);
      stats.relief++;
      if (mix < 1) stats.overlap++;
    }
    if (mix < 1) submit(name, m, f, f, f, mix);
    stats.stems++;
    return mix;
  }
  function upload(mesh) {
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    for (const a of [mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.attributes.branchCoverage]) {
      if (a) uploadPrefix(a, mesh.count);
    }
  }
  function finish(camera, planes, visible) {
    for (const name of trees) upload(slots[name]);
    if (!land) return;
    const eye = camera.position;
    const i0 = Math.floor(eye.x / spacing), j0 = Math.floor(eye.z / spacing);
    const far = eye.y - Math.max(0, land.groundAt(eye.x, eye.z)) > 32;
    for (const name of floorNames) slots[name].count = 0;
    stats.floor = 0;
    if (!far) {
      if (last.distanceToSquared(eye) > 56**2 || cache.size > 4100) cache.clear();
      last.copy(eye);
      land.fringe?.submit(eye,planes,visible,submit);
      for (let k = 0; k < indices.length; k++) {
        const i = indices[k][0] + i0, j = indices[k][1] + j0;
        const key = 65536 * i + j;
        if (!cache.has(key)) cache.set(key, sample(land, i, j) ?? null);
        const s = cache.get(key);
        if (!s) continue;
        const { x,y,z,kind,a,tint,dx,dz } = s;
        const d2 = (eye.x-x)**2 + (eye.y-y)**2 + (eye.z-z)**2;
        if (d2 > 23**2 || !visible(planes, x, y, z, 3.2)) continue;
        const ratio = 1 - THREE.MathUtils.smoothstep(d2, 16**2, 23**2);
        const h = s.height * ratio, w = s.spread * h;
        if (!plants.has(kind)) {
          matrix.makeRotationY(a).scale(scale.set(w, h, w)).setPosition(x,y-.075,z);
          submit(kind, matrix, .74 + tint * .35, .82 + tint * .29, .75 + tint * .27);
          continue;
        }
        if(slots.sward&&kind!=='sedge'&&y>.643&&d2<22**2){
          const fade=1-THREE.MathUtils.smoothstep(d2,15**2,22**2);
          const wisp=(.691+.486*tint)*fade;
          fitPatch(matrix,x,y-.008,z,-a,1.039-.294*tint,wisp,dx/.55,dz/.55);
          submit('sward',matrix,.873+tint*.236,.894+tint*.15,.879+tint*.204);
        }
        const clump = kind === 'fern' ? 1 : 2 + (tint > .36 ? 1 : 0);
        for (let n = 0; n < clump; n++) {
          const yaw = a + n * 2.39996;
          const ox = Math.sin(yaw) * .185 * n, oz = Math.cos(yaw) * .185 * n;
          const size = 1 - .174 * n;
          const sub = n ? (n === 2 ? 'sprig' : 'tuft') : kind;
          matrix.makeRotationY(yaw).scale(scale.set(w,h*size,w))
            .setPosition(x+ox, y + (ox*dx + oz*dz) / .55 - .045, z+oz);
          submit(sub, matrix, .89 + tint*.45, 1.15 + tint*.33, 1.25 - tint*.46);
        }
      }
    }
    for (const name of floorNames) {
      const mesh = slots[name];
      upload(mesh);
      stats.floor += mesh.count;
    }
  }
  function dispose() {
    for (const m of meshes) {
      m.removeFromParent();
      m.geometry.dispose();
      m.dispose();
    }
    solid.dispose(); leaf.dispose(); timber.dispose(); map.dispose(); cache.clear();
    slots.sward?.material.dispose();
    relief?.leaves.dispose(); relief?.bark.dispose(); branches?.map.dispose();
  }
  function mask(sight) {
    timber.maskNode = sight.coarse;
    timber.maskShadowNode = sight.coarseShadow;
    if (relief) {
      relief.leaves.maskNode = relief.bark.maskNode = sight.fine;
      relief.leaves.maskShadowNode = relief.bark.maskShadowNode = sight.fineShadow;
    }
  }
  return { begin, stem, finish, dispose, stats, mask };
}

export async function loadUnderstory(root, land) {
  const read = async (model, surface) => {
    const base = './assets/woodlands/';
    const gltf = await createSongGLTFLoader().loadAsync(base+model+'.glb');
    const map = await outdoorBlocks(surface) ?? await new THREE.TextureLoader().loadAsync(base+surface+'.webp');
    return { gltf, map };
  };
  const [{gltf,map},branches] = await Promise.all([
    read('understory','understory'),
    read('branches','branchlets').catch(error=>{
      console.warn('Forest branches unavailable',error);
      return null;
    }),
  ]);
  return makeUnderstory(root, land, gltf, map, branches);
}
