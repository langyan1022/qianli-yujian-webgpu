import * as THREE from 'three/webgpu';
import { uploadPrefix } from '../instance-upload.js';
import { attribute, cameraPosition, cameraViewMatrix, float, mix, positionWorld, smoothstep, vec3 } from 'three/tsl';
import { CANOPIES } from './canopy-bounds.js';
import { woodlandTrunks } from './woodland-trunks.js';
import { loadUnderstory } from './woodland-floor.js';
import {outdoorBlocks,plantAtlas} from '../tsl/outdoor-blocks.js';
import { forestSightline } from '../tsl/forest-sightline.js';

const CELL = 64, FAR = 790, STEP = 10;
const key = (u, v) => u * 65536 + v;
const capacities = [2560, 1536, 3584, 2560, 384];
const range = Math.ceil(FAR / CELL) + 1;
const offsets = [];
for (let u = -range; u <= range; u++) {
  for (let v = -range; v <= range; v++) {
    if (Math.hypot(u, v) < range + 1) offsets.push([u, v]);
  }
}
// Nearest cells take priority when looking down into a very dense valley.
offsets.sort(([a, b], [c, d]) => a*a + b*b - c*c - d*d);

export function readHillside(buffer) {
  const data = new DataView(buffer);
  const cells = new Map();
  if (data.byteLength < 8 || data.getUint32(0, true) !== 0x31574c51) throw Error('Invalid woodland data');
  const n = data.getUint32(4, true);
  let p = 8, total = 0;
  for (let i = 0; i < n; i++) {
    const u = data.getInt16(p, true), v = data.getInt16(p + 2, true);
    const count = data.getUint16(p + 4, true);
    p += 6;
    const start = p, end = start + STEP * count;
    if (!count || end > data.byteLength || cells.has(key(u, v))) throw Error('Invalid woodland cell');
    let lo = Infinity, hi = -Infinity;
    for (; p < end; p += STEP) {
      if (data.getUint8(p + 6) >= CANOPIES.length) throw Error('Invalid tree index');
      const y = data.getUint16(p + 4, true) * .01;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y + data.getUint8(p + 7) / 16);
    }
    cells.set(key(u, v), { x: u * CELL, z: v * CELL, y: (lo + hi) * .5,
      radius: Math.hypot(CELL * .7072, (hi - lo) * .5) + 9, start, end });
    total += count;
  }
  if (p !== buffer.byteLength) throw Error('Unexpected woodland data');
  return { data, cells, total };
}

// Two profiles follow the actual trunk lean. The overhead view forms a
// shallow crown, visible from a mountainside, high flight or a reflection.
export function canopyGeometry(id) {
  const { size, center: [cx, cy, cz], lean, views } = CANOPIES[id];
  const pos = [], uv = [], shade = [], overhead = [], idx = [];
  const bend = (curve, y) => {
    const t = Math.max(0, Math.min(y * 6 - .5, 4.999));
    const k = Math.floor(t);
    return curve[k] + (curve[k + 1] - curve[k]) * (t - k);
  };
  for (let side = 0; side < 3; side++) {
    const [left, right, bottom, top] = views[side];
    const tile = id * 3 + side;
    const wide = side === 2, nx = wide ? 2 : 1, ny = wide ? 2 : 4;
    const first = pos.length / 3;
    for (let r = 0; r <= ny; r++) {
      for (let c = 0; c <= nx; c++) {
        const u = left + c / nx * (right - left), v = bottom + r / ny * (top - bottom);
        const x = cx + (u - .5) * size, y = cz + (v - .5) * size;
        const z = -(cy + ((wide ? v : u) - .5) * size);
        const rim = wide ? ((c - 1) ** 2 + (r - 1) ** 2) * .5 : 0;
        if (wide) pos.push(x, (id === 1 ? .85 : id === 2 ? .8 : .76) - rim * .36, z);
        else if (side === 0) pos.push(x, y, -bend(lean[1], v));
        else pos.push(bend(lean[0], v), y, z);
        uv.push((tile % 4 * 512 + 6 + u * 500) / 2048,
          1 - (Math.floor(tile / 4) * 512 + 6 + (1 - v) * 500) / 2048);
        const light = wide ? 1.16 - rim * .37 : .61 + v * .55;
        shade.push(light, light, light * 1.08);
        overhead.push(wide ? 1 : 0);
        if (c < nx && r < ny) {
          const a = first + r * (nx + 1) + c;
          idx.push(a, a + 1, a + nx + 1, a + nx + 1, a + 1, a + nx + 2);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  g.setAttribute('overhead', new THREE.Float32BufferAttribute(overhead, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function canopyMaterial(map) {
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertNodeMaterial({
    map, side: THREE.DoubleSide, vertexColors: true, alphaTest: .175,
  });
  // Bake contains indirect occlusion. Use a broad, up-facing response so
  // that rotated planes never flash in and out of the sun as the view turns.
  mat.normalNode = vec3(0, 1, 0).transformNormalByViewMatrix(cameraViewMatrix);
  const angle = cameraPosition.sub(positionWorld).normalize().y.abs();
  const show = smoothstep(.23, .66, angle);
  const top = attribute('overhead', 'float');
  mat.alphaTestNode = mix(float(.175), mix(1.01, .18, show), top);
  return mat;
}

function visible(planes, x, y, z, margin) {
  for (let k = 0; k < 6; k++) {
    const { normal: n, constant } = planes[k];
    if (x * n.x + Math.abs(y * n.y) + z * n.z + constant < -margin) return false;
  }
  return true;
}

function makeBatch(root, geometry, mat, id) {
  geometry.setAttribute('branchCoverage',new THREE.InstancedBufferAttribute(
    new Float32Array(capacities[id]),1).setUsage(THREE.StreamDrawUsage));
  const mesh = new THREE.InstancedMesh(geometry, mat, capacities[id]);
  mesh.name = 'hillside-' + CANOPIES[id].id;
  mesh.instanceMatrix.setUsage(THREE.StreamDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacities[id] * 3), 3).setUsage(THREE.StreamDrawUsage);
  mesh.count = 0;
  mesh.visible = mesh.frustumCulled = false;
  mesh.userData.woodlandBatch = true;
  root.add(mesh);
  return mesh;
}

export function hillsideView(root, index, map, floor = null) {
  const { cells, data } = index;
  const material = canopyMaterial(map);
  const sight = forestSightline();
  material.maskNode = sight.coarse;
  material.maskShadowNode = sight.coarseShadow;
  floor?.mask(sight);
  const batches = CANOPIES.map((_, i) => makeBatch(root, canopyGeometry(i), material, i));
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3();
  const frustum = new THREE.Frustum(), clip = new THREE.Matrix4();
  const last = new THREE.Vector3(Infinity, Infinity, Infinity), q = new THREE.Quaternion();
  const stats = { total: index.total, visible: 0, clipped: 0, detail: floor?.stats };
  let fov = 0, aspect = 0, zoom = 0;
  function update(camera, feet) {
    if (!camera?.isPerspectiveCamera) return;
    const eye = camera.position;
    sight.update(eye, feet);
    if (last.distanceToSquared(eye) < (floor?.stats.relief ? .081 : 1.6) && Math.abs(q.dot(camera.quaternion)) > .99992 &&
        fov === camera.fov && aspect === camera.aspect && zoom === camera.zoom) return;
    last.copy(eye); q.copy(camera.quaternion);
    fov = camera.fov; aspect = camera.aspect; zoom = camera.zoom;
    camera.updateWorldMatrix(true, false);
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
    for (const mesh of batches) mesh.count = 0;
    stats.visible = stats.clipped = 0;
    floor?.begin();
    const cx = Math.floor(eye.x / CELL), cz = Math.floor(eye.z / CELL);
    for (let i = 0; i < offsets.length; i++) {
      const cell = cells.get(key(cx + offsets[i][0], cz + offsets[i][1]));
      if (!cell || !visible(frustum.planes, cell.x + 32, cell.y, cell.z + 32, cell.radius + 26)) continue;
      for (let p = cell.start; p < cell.end; p += STEP) {
        const x = cell.x + data.getUint16(p, true) / 1024, z = cell.z + data.getUint16(p + 2, true) / 1024;
        const y = data.getUint16(p + 4, true) * .01;
        const distSq = (x - eye.x)**2 + (z - eye.z)**2 + (y - eye.y)**2;
        const id = data.getUint8(p + 6), tone = data.getUint8(p + 9) / 255;
        const cutoff = id === 4 ? 100 + 95 * tone : 285 + (FAR - 285) * tone * tone;
        if (distSq > cutoff * cutoff) continue;
        const d = Math.sqrt(distSq);
        const height = data.getUint8(p + 7) / 16;
        if (!visible(frustum.planes, x, y + height * .5, z, height + 3 + d * .032)) continue;
        const mesh = batches[id];
        const seed = data.getUint8(p + 8) / 256;
        const h = height * Math.min(1, (cutoff - d) * .02);
        const w = h * (.89 + seed * .31);
        matrix.makeRotationY(seed * Math.PI * 2).scale(scale.set(w, h, w)).setPosition(x, y - .055 * height - .04, z);
        const ratio = floor?.stem(id, d, matrix, tone, seed) ?? 0;
        if (ratio === 1) { stats.visible++; continue; }
        if (mesh.count >= capacities[id]) { stats.clipped++; continue; }
        const k = mesh.count++;
        mesh.setMatrixAt(k, matrix);
        mesh.geometry.attributes.branchCoverage.setX(k,ratio);
        const l = (1.19 + .83 * seed) * (1 + .00076 * d);
        mesh.instanceColor.setXYZ(k, l * (1.105 - tone * .26), l * (1.055 + tone * .098), l * (1.05 + tone * .34));
      }
    }
    floor?.finish(camera, frustum.planes, visible);
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      stats.visible += mesh.count;
      uploadPrefix(mesh.instanceMatrix, mesh.count);
      uploadPrefix(mesh.instanceColor, mesh.count);
      uploadPrefix(mesh.geometry.attributes.branchCoverage,mesh.count);
    }
  }
  function dispose() {
    for (const mesh of batches) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    floor?.dispose();
    material.dispose();
    map.dispose();
  }
  return { update, stats, dispose };
}

export function createWoodlandBelt(root, land, layout = './assets/woodlands/hillside.bin') {
  let view, distant, disposed = false;
  const trunks=land.colliders?woodlandTrunks():null;
  if(trunks)land.colliders.push(trunks.collider);
  const stats = { total: 0, visible: 0, clipped: 0 };
  const ready = fetch(layout)
    .then(response => {
      if (!response.ok) throw Error('Woodland HTTP ' + response.status);
      return response.arrayBuffer();
    })
    .then(readHillside)
    .then(async index => {
      if (disposed) return;
      const map = plantAtlas('canopies') ?? await outdoorBlocks('canopies')
        ?? await new THREE.TextureLoader().loadAsync('./assets/woodlands/canopies.webp');
      if (disposed) { map.dispose(); return; }
      const floor = await loadUnderstory(root, land).catch(error => {
        console.warn('Understory unavailable', error);
        return null;
      });
      if (disposed) { map.dispose(); floor?.dispose(); return; }
      view = hillsideView(root, index, map, floor);
      trunks?.mount(index);
      distant=land.horizon?.(root,index,map);
    }).catch(error => {
      stats.error = String(error);
      console.warn('Woodland layer unavailable', error);
    });
  return {
    ready,trunks:trunks?.collider, get stats() { return view?.stats ?? stats; },
    update(camera, feet) { view?.update(camera, feet); distant?.update?.(camera); },
    dispose() {
      disposed=true;
      trunks?.clear();
      distant?.dispose(); distant=null;
      view?.dispose(); view=null;
    },
  };
}
