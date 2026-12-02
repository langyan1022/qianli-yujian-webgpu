import * as THREE from 'three/webgpu';
import {
  createSimpleBambooWindTSLMaterial,
  createCropWindTSLMaterial,
} from './tsl/terrain-foliage-node.js';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure, buildSongWaterBuffalo } from './song-creatures.js';
import { createIrrigationCanalMaterial } from './song-shaders.js';
import { createWaterwheelStreamTSLMaterial, createWaterwheelFoamRingTSLMaterial } from './tsl/water-node.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash(a, b = 0) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// ============================================================================
// 1. 宋画潇湘修竹几何（细竿分节微拱 + 四层放射下垂披针竹叶簇，彻底取代飞碟圆盘竹）
// ============================================================================
let cachedBambooGeoms = null;
let cachedShootGeo = null;
export function getSongBambooGeometries() {
  if (cachedBambooGeoms) return cachedBambooGeoms;

  // 单株修竹竿（高 1.0 单位，底径 0.011 -> 梢径 0.0045，带 4 处竹节环微鼓与自然梢部微弯）
  const stalkPts = [], stalkUvs = [], stalkIdx = [];
  const segsY = 7, radial = 5;
  for (let iy = 0; iy <= segsY; iy++) {
    const t = iy / segsY;
    const bendX = 0.085 * Math.pow(t, 2.15);
    const nodeBump = (iy > 0 && iy < segsY && iy % 2 === 1) ? 1.22 : 1.0;
    const r = THREE.MathUtils.lerp(0.0115, 0.0042, t) * nodeBump;
    for (let ir = 0; ir < radial; ir++) {
      const a = (ir / radial) * TAU;
      stalkPts.push(bendX + Math.cos(a) * r, t, Math.sin(a) * r);
      stalkUvs.push(ir / radial, t * 4.0);
    }
  }
  for (let iy = 0; iy < segsY; iy++) {
    for (let ir = 0; ir < radial; ir++) {
      const a = iy * radial + ir;
      const b = iy * radial + ((ir + 1) % radial);
      const c = (iy + 1) * radial + ir;
      const d = (iy + 1) * radial + ((ir + 1) % radial);
      stalkIdx.push(a, c, b, b, c, d);
    }
  }
  const stalkGeometry = new THREE.BufferGeometry();
  stalkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(stalkPts, 3));
  stalkGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(stalkUvs, 2));
  stalkGeometry.setIndex(stalkIdx);
  stalkGeometry.computeVertexNormals();

  // 六层放射状「个字/介字」潇湘披针垂叶簇（3 截面精致拱垂叶片：减面 40% 同时完整保留竹影轮廓）
  const leafPts = [], leafColors = [], leafIdx = [];
  const cBase = new THREE.Color(0x285436);
  const cMid = new THREE.Color(0x3f7548);
  const cTip = new THREE.Color(0x689f56);
  const cTmp = new THREE.Color();

  const addLanceLeaf = (ox, oy, oz, yaw, pitch, len, width, shadeBias = 0) => {
    const base = leafPts.length / 3;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const dirX = Math.cos(pitch) * cy, dirY = Math.sin(pitch), dirZ = Math.cos(pitch) * sy;
    const sideX = -sy, sideZ = cy;
    // 3 个纵向截面（根柄 -> 宽腹 -> 垂尖），每叶 3 个紧凑三角面
    const stations = [
      [0.0, 0.16, 0.0, 0.0],
      [0.42, 1.0, 0.010, 0.45],
      [1.0, 0.0, -0.14, 1.0],
    ];
    for (const [s, wFrac, droop, grad] of stations) {
      const cx = ox + dirX * len * s;
      const cyPos = oy + dirY * len * s + droop * len;
      const cz = oz + dirZ * len * s;
      const hw = width * wFrac * 0.5;
      if (grad < 0.5) cTmp.copy(cBase).lerp(cMid, grad * 2);
      else cTmp.copy(cMid).lerp(cTip, (grad - 0.5) * 2);
      cTmp.offsetHSL(0, 0, shadeBias);
      if (wFrac === 0) {
        leafPts.push(cx, cyPos, cz);
        leafColors.push(cTmp.r, cTmp.g, cTmp.b);
      } else {
        leafPts.push(cx - sideX * hw, cyPos, cz - sideZ * hw);
        leafColors.push(cTmp.r, cTmp.g, cTmp.b);
        leafPts.push(cx + sideX * hw, cyPos, cz + sideZ * hw);
        leafColors.push(cTmp.r, cTmp.g, cTmp.b);
      }
    }
    leafIdx.push(
      base + 0, base + 2, base + 1,
      base + 1, base + 2, base + 3,
      base + 2, base + 4, base + 3,
    );
  };

  const tiers = [
    { t: 0.44, branches: 5, reach: 0.13, leafLen: 0.060, pitchBase: 0.16 },
    { t: 0.56, branches: 6, reach: 0.17, leafLen: 0.068, pitchBase: 0.22 },
    { t: 0.67, branches: 7, reach: 0.20, leafLen: 0.072, pitchBase: 0.26 },
    { t: 0.77, branches: 7, reach: 0.19, leafLen: 0.068, pitchBase: 0.30 },
    { t: 0.87, branches: 6, reach: 0.15, leafLen: 0.062, pitchBase: 0.36 },
    { t: 0.96, branches: 5, reach: 0.10, leafLen: 0.054, pitchBase: 0.44 },
  ];
  tiers.forEach((tier, tIdx) => {
    const stemX = 0.085 * Math.pow(tier.t, 2.15);
    const stemY = tier.t;
    const shadeBias = (tIdx / (tiers.length - 1) - 0.35) * 0.045;
    for (let b = 0; b < tier.branches; b++) {
      const baseYaw = (b / tier.branches) * TAU + tIdx * 0.74;
      for (const subR of [0.46, 0.88]) {
        const bx = stemX + Math.cos(baseYaw) * tier.reach * subR;
        const by = stemY + 0.018 * subR;
        const bz = Math.sin(baseYaw) * tier.reach * subR;
        // 每处竹梢结「个字/介字」5 片疏密有致披针竹叶
        const fans = subR > 0.7 ? [-0.52, -0.24, 0, 0.24, 0.52] : [-0.34, 0, 0.34];
        for (const fan of fans) {
          addLanceLeaf(
            bx, by, bz,
            baseYaw + fan,
            tier.pitchBase - Math.abs(fan) * 0.28,
            tier.leafLen * (fan === 0 ? 1.12 : (Math.abs(fan) > 0.4 ? 0.84 : 0.96)),
            0.0118,
            shadeBias,
          );
        }
      }
    }
  });

  const foliageGeometry = new THREE.BufferGeometry();
  foliageGeometry.setAttribute('position', new THREE.Float32BufferAttribute(leafPts, 3));
  foliageGeometry.setAttribute('color', new THREE.Float32BufferAttribute(leafColors, 3));
  foliageGeometry.setIndex(leafIdx);
  foliageGeometry.computeVertexNormals();

  cachedBambooGeoms = { stalkGeometry, foliageGeometry };
  return cachedBambooGeoms;
}

let sharedBambooLeafMat = null;
let activeBambooCollector = null;
const _bPos = new THREE.Vector3();
const _bQuat = new THREE.Quaternion();
const _bEuler = new THREE.Euler();
const _bScale = new THREE.Vector3();
const _bMat = new THREE.Matrix4();

export function beginBambooCollector() {
  activeBambooCollector = { tiles: new Map() };
}

export function flushBambooCollector(root, mats) {
  const col = activeBambooCollector;
  activeBambooCollector = null;
  if (!col || col.tiles.size === 0 || !root) return;
  const { stalkGeometry, foliageGeometry } = getSongBambooGeometries();
  if (!sharedBambooLeafMat) sharedBambooLeafMat = createSimpleBambooWindTSLMaterial();
  if (!cachedShootGeo) cachedShootGeo = new THREE.ConeGeometry(0.065, 0.42, 5);
  const oldMat = mats.woodLight ?? mats.reed;
  const youngMat = mats.reed;
  const shootMat = mats.darkWood ?? mats.wood;

  for (const [tileKey, b] of col.tiles.entries()) {
    const pushInst = (name, geo, mat, matsFlat, castSh = false) => {
      const cnt = matsFlat.length / 16;
      if (cnt <= 0) return;
      const im = new THREE.InstancedMesh(geo, mat, cnt);
      im.name = `${name}-${tileKey}`;
      im.instanceMatrix.array.set(matsFlat);
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = castSh;
      im.receiveShadow = true;
      im.frustumCulled = true;
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      im.computeBoundingSphere();
      root.add(im);
    };
    pushInst('bamboo-stalks-old', stalkGeometry, oldMat, b.oldStalks, false);
    pushInst('bamboo-stalks-young', stalkGeometry, youngMat, b.youngStalks, false);
    pushInst('bamboo-crowns', foliageGeometry, sharedBambooLeafMat, b.crowns, false);
    pushInst('bamboo-shoots', cachedShootGeo, shootMat, b.shoots, false);
  }
  col.tiles.clear();
}

export function addSongBambooClump(parent, x, z, seedVal, mats, groundAt, detailScale = 1) {
  const { stalkGeometry, foliageGeometry } = getSongBambooGeometries();
  if (!sharedBambooLeafMat) {
    sharedBambooLeafMat = createSimpleBambooWindTSLMaterial();
  }
  if (!cachedShootGeo) {
    cachedShootGeo = new THREE.ConeGeometry(0.065, 0.42, 5);
  }
  const canCollect = Boolean(activeBambooCollector);
  let bucket = null;
  let parentHasXform = false;
  if (canCollect) {
    if (parent && (parent.position.x !== 0 || parent.position.y !== 0 || parent.position.z !== 0 || parent.rotation.y !== 0 || parent.rotation.x !== 0 || parent.rotation.z !== 0 || parent.scale.x !== 1)) {
      parentHasXform = true;
      parent.updateWorldMatrix(true, false);
    }
    const tx = parentHasXform ? (x + parent.matrixWorld.elements[12]) : x;
    const tz = parentHasXform ? (z + parent.matrixWorld.elements[14]) : z;
    const tKey = `${Math.floor(tx / 840)},${Math.floor(tz / 840)}`;
    bucket = activeBambooCollector.tiles.get(tKey);
    if (!bucket) {
      bucket = { oldStalks: [], youngStalks: [], crowns: [], shoots: [] };
      activeBambooCollector.tiles.set(tKey, bucket);
    }
  }
  const clumpMood = hash(seedVal, 19); // 整丛竹林气质偏差（老竹高耸丛 vs 新篁低翠丛）
  const count = Math.max(6, Math.round((8 + hash(seedVal, 1) * 6) * detailScale));
  for (let k = 0; k < count; k++) {
    const angle = hash(seedVal, k * 3 + 2) * TAU;
    const radius = 0.22 + hash(seedVal, k * 5 + 3) * (1.55 + clumpMood * 0.75);
    const px = x + Math.cos(angle) * radius;
    const pz = z + Math.sin(angle) * radius;
    const gy = groundAt(px, pz);
    if (gy < 0.62) continue;

    // 多树龄多形态分层：百年高拱老竿(5.6~7.4m) / 壮盛修竹(3.6~5.4m) / 稚龄幼篁(1.8~3.0m)
    const ageRoll = hash(seedVal, k * 13 + 7);
    let height, diamMul, lean, stalkMat;
    if (ageRoll < 0.24) {
      height = (5.5 + hash(seedVal, k * 7 + 5) * 1.9) * (0.90 + clumpMood * 0.22);
      diamMul = 1.24;
      lean = 0.12 + (radius / 2.2) * 0.16;
      stalkMat = mats.woodLight ?? mats.reed; // 老竹微泛苍黄琥珀色
    } else if (ageRoll < 0.74) {
      height = (3.5 + hash(seedVal, k * 7 + 5) * 1.8) * (0.92 + clumpMood * 0.16);
      diamMul = 1.0;
      lean = 0.04 + (radius / 2.2) * 0.09;
      stalkMat = mats.reed;
    } else {
      height = 1.75 + hash(seedVal, k * 7 + 5) * 1.25;
      diamMul = 0.78;
      lean = 0.07 + hash(seedVal, k * 17) * 0.10;
      stalkMat = mats.reed;
    }
    const outwardYaw = Math.atan2(pz - z, px - x) + (hash(seedVal, k * 11) - 0.5) * 0.68;
    const crownSpread = ageRoll < 0.24 ? 1.18 : (ageRoll >= 0.74 ? 0.85 : 1.02);

    if (bucket) {
      _bEuler.set(0, -outwardYaw, -lean, 'XYZ');
      _bQuat.setFromEuler(_bEuler);
      _bPos.set(px, gy - 0.05, pz);
      _bScale.set(height * diamMul, height, height * diamMul);
      _bMat.compose(_bPos, _bQuat, _bScale);
      if (parentHasXform) _bMat.premultiply(parent.matrixWorld);
      const targetArr = ageRoll < 0.24 ? bucket.oldStalks : bucket.youngStalks;
      for (let m = 0; m < 16; m++) targetArr.push(_bMat.elements[m]);

      _bScale.set(height * crownSpread, height, height * crownSpread);
      _bMat.compose(_bPos, _bQuat, _bScale);
      if (parentHasXform) _bMat.premultiply(parent.matrixWorld);
      for (let m = 0; m < 16; m++) bucket.crowns.push(_bMat.elements[m]);
    } else {
      const stalk = new THREE.Mesh(stalkGeometry, stalkMat);
      stalk.name = 'bamboo-stalk';
      stalk.position.set(px, gy - 0.05, pz);
      stalk.scale.set(height * diamMul, height, height * diamMul);
      stalk.rotation.set(0, -outwardYaw, -lean);
      stalk.castShadow = true;
      stalk.receiveShadow = true;
      parent.add(stalk);

      const leaves = new THREE.Mesh(foliageGeometry, sharedBambooLeafMat);
      leaves.name = 'bamboo-crown';
      leaves.position.set(px, gy - 0.05, pz);
      leaves.scale.set(height * crownSpread, height, height * crownSpread);
      leaves.rotation.set(0, -outwardYaw, -lean);
      leaves.castShadow = true;
      leaves.receiveShadow = true;
      parent.add(leaves);
    }
  }
  // 林缘点缀 2~3 株破土褐箨「春笋」新芽，增强老中青幼生态真实感
  const shootCount = 2 + (Math.round(seedVal) % 2);
  for (let s = 0; s < shootCount; s++) {
    const sa = hash(seedVal, 61 + s * 7) * TAU;
    const sr = 0.85 + hash(seedVal, 73 + s * 5) * 1.35;
    const sx = x + Math.cos(sa) * sr, sz = z + Math.sin(sa) * sr;
    const sg = groundAt(sx, sz);
    if (sg < 0.62) continue;
    const shScale = 0.65 + hash(seedVal, 89 + s * 3) * 0.75;
    if (bucket) {
      _bEuler.set(0, 0, (hash(seedVal, 97 + s) - 0.5) * 0.18, 'XYZ');
      _bQuat.setFromEuler(_bEuler);
      _bPos.set(sx, sg + 0.16 * shScale, sz);
      _bScale.set(shScale, shScale, shScale);
      _bMat.compose(_bPos, _bQuat, _bScale);
      if (parentHasXform) _bMat.premultiply(parent.matrixWorld);
      for (let m = 0; m < 16; m++) bucket.shoots.push(_bMat.elements[m]);
    } else {
      const shoot = new THREE.Mesh(cachedShootGeo, mats.darkWood ?? mats.wood);
      shoot.position.set(sx, sg + 0.16 * shScale, sz);
      shoot.scale.set(shScale, shScale, shScale);
      shoot.rotation.z = (hash(seedVal, 97 + s) - 0.5) * 0.18;
      parent.add(shoot);
    }
  }
}

// ============================================================================
// 2. 差异化自然大陆岸线、扇形三角洲、内陆湖荡与斜贯水系地形引擎（彻底杜绝矩形块与重复河道）
// ============================================================================
const compiledWaterCache = new WeakMap();

export function compilePlainWater(spec) {
  if (!spec) return { channels: [], lakes: [] };
  if (compiledWaterCache.has(spec)) return compiledWaterCache.get(spec);

  const seed = spec.seed ?? 17;
  const compiledChannels = [];
  const rawChannels = spec.water?.channels ?? [];
  rawChannels.forEach((ch, cIdx) => {
    const ctrl = ch.points || [];
    if (ctrl.length < 2) return;
    // 用 Catmull-Rom 样条平滑采样 56 段自然弯曲河道，并叠加非对称河曲微摆
    const curvePts = ctrl.map(([px, pz]) => new THREE.Vector3(px, 0, pz));
    const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal');
    const samples = [];
    const segCount = 52;
    const amp = ch.meanderAmp ?? 18;
    for (let i = 0; i <= segCount; i++) {
      const t = i / segCount;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const nx = -tan.z, nz = tan.x;
      const endFade = Math.sin(t * Math.PI);
      const wave = (
        Math.sin(t * Math.PI * 3.1 + seed * 0.7 + cIdx * 2.1) * 0.68 +
        Math.cos(t * Math.PI * 5.7 - seed * 0.4) * 0.32
      ) * amp * endFade;
      samples.push({
        t,
        x: pt.x + nx * wave,
        z: pt.z + nz * wave,
        tx: tan.x,
        tz: tan.z,
        nx,
        nz,
      });
    }
    compiledChannels.push({
      ...ch,
      samples,
      halfWidth: ch.halfWidth ?? 52,
    });
  });

  const compiledLakes = (spec.water?.lakes ?? []).map((lk, lIdx) => ({
    ...lk,
    cosA: Math.cos(lk.angle ?? 0),
    sinA: Math.sin(lk.angle ?? 0),
    seed: seed + lIdx * 31,
  }));

  const result = { channels: compiledChannels, lakes: compiledLakes };
  compiledWaterCache.set(spec, result);
  return result;
}

export function samplePlainWater(spec, wx, wz) {
  const { channels, lakes } = compilePlainWater(spec);
  let maxCarve = 0;
  let maxLevee = 0;
  let bankTint = 0;

  for (const ch of channels) {
    const pts = ch.samples;
    let bestD2 = Infinity;
    let bestT = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const abx = b.x - a.x, abz = b.z - a.z;
      const len2 = abx * abx + abz * abz || 1;
      const proj = clamp(((wx - a.x) * abx + (wz - a.z) * abz) / len2, 0, 1);
      const cx = a.x + abx * proj, cz = a.z + abz * proj;
      const d2 = (wx - cx) * (wx - cx) + (wz - cz) * (wz - cz);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestT = (i - 1 + proj) / (pts.length - 1);
      }
    }
    const dist = Math.sqrt(bestD2);
    // 上游出山口自然收窄发源，入江口展宽成喇叭形河口（分汊/湖口支流设 openUpstream: true 保持连通）
    const widthProfile = ch.openUpstream
      ? (0.84 + 0.38 * Math.pow(bestT, 1.4))
      : (0.28 + 1.08 * Math.pow(bestT, 1.25));
    const headFade = ch.openUpstream ? 1.0 : smoothstep(0.0, 0.075, bestT);
    const localHalf = ch.halfWidth * widthProfile * (1 + 0.16 * Math.sin(bestT * 17.0 + (spec.seed ?? 1)));
    if (dist < localHalf * 2.35 && headFade > 0.001) {
      const carve = (1 - smoothstep(localHalf * 0.56, localHalf * 1.28, dist)) * headFade;
      const levee = 0.42 * Math.exp(-Math.pow((dist - localHalf * 1.52) / (localHalf * 0.54), 2)) * headFade;
      const tint = smoothstep(localHalf * 1.98, localHalf * 0.80, dist) * headFade;
      if (carve > maxCarve) maxCarve = carve;
      if (levee > maxLevee) maxLevee = levee;
      if (tint > bankTint) bankTint = tint;
    }
  }

  for (const lk of lakes) {
    const dx = wx - lk.cx, dz = wz - lk.cz;
    const lx = (dx * lk.cosA + dz * lk.sinA) / lk.rx;
    const lz = (-dx * lk.sinA + dz * lk.cosA) / lk.rz;
    const ang = Math.atan2(lz, lx);
    const r = Math.hypot(lx, lz);
    const shoreWave =
      1 +
      0.16 * Math.sin(ang * 3 + lk.seed) +
      0.11 * Math.cos(ang * 5 - lk.seed * 0.6) +
      0.06 * Math.sin(ang * 8 + 1.3);
    const normR = r / shoreWave;
    if (normR < 1.35) {
      let lakeCarve = 1 - smoothstep(0.76, 1.04, normR);
      // 湖心青螺小屿（若配置 island / subIslands，则在湖中隆起苍翠小岛与水阁附屿，同时屏蔽河汊切蚀！）
      let islandKeep = 0;
      if (lk.island) {
        const [ix, iz, irx, irz] = lk.island;
        const ir = Math.hypot((wx - ix) / irx, (wz - iz) / irz);
        const islandMask = 1 - smoothstep(0.68, 0.98, ir * (1 + 0.08 * Math.sin(Math.atan2(wz - iz, wx - ix) * 4)));
        lakeCarve *= (1 - islandMask);
        if (islandMask > islandKeep) islandKeep = islandMask;
      }
      if (Array.isArray(lk.subIslands)) {
        for (const [six, siz, sirx, sirz] of lk.subIslands) {
          const sir = Math.hypot((wx - six) / sirx, (wz - siz) / sirz);
          const subMask = 1 - smoothstep(0.68, 0.98, sir * (1 + 0.07 * Math.cos(Math.atan2(wz - siz, wx - six) * 3)));
          lakeCarve *= (1 - subMask);
          if (subMask > islandKeep) islandKeep = subMask;
        }
      }
      const tint = smoothstep(1.22, 0.86, normR) * (1 - islandKeep * 0.92);
      if (lakeCarve > maxCarve) maxCarve = lakeCarve;
      if (islandKeep > 0.001) {
        maxCarve *= (1 - islandKeep);
        maxLevee = Math.max(maxLevee, islandKeep * 0.36);
      }
      if (tint > bankTint) bankTint = tint;
    }
  }

  return { carve: maxCarve, levee: maxLevee, bankTint };
}

export function plainRiverZAt(spec, wx) {
  if (spec?.river) {
    const { zOffset = 0, amp = 95, freq = 1.4, phase = 0 } = spec.river;
    const u = (wx - spec.x) / spec.rx;
    return (
      spec.z +
      zOffset +
      amp * Math.sin(u * Math.PI * freq + phase) +
      amp * 0.26 * Math.cos(u * Math.PI * freq * 2.1 - phase * 0.7)
    );
  }
  const { channels } = compilePlainWater(spec);
  if (!channels.length) return null;
  let best = null, bestDx = Infinity;
  for (const s of channels[0].samples) {
    const d = Math.abs(s.x - wx);
    if (d < bestDx) { bestDx = d; best = s.z; }
  }
  return best;
}

function computeOrganicLandEnvelope(spec, u, v) {
  const seed = spec.seed ?? 13;
  const shape = spec.shape ?? {};
  const skewX = shape.skewX ?? 0;
  const taper = shape.taper ?? 0;
  const spineBend = shape.spineBend ?? 0;

  // 1) 非对称斜向轴、沙嘴渐缩与海岸弧线弯曲（彻底打破水平长方形！）
  const su = u + skewX * v * 0.55;
  const widthScale = clamp(1 + taper * u * 0.48, 0.46, 1.38);
  const vCenter = spineBend * (u * u - 0.32) + 0.09 * Math.sin(u * 2.7 + seed * 0.5);
  const sv = (v - vCenter) / widthScale;

  const theta = Math.atan2(sv, su);
  const baseR = Math.hypot(su * 1.16, sv * 1.22);

  // 2) 多阶低频自然岬角与海湾谐波（让海岸线在网格内部自然闭合收束，绝不触碰矩形网格边产生平切直线！）
  const harmonicShore =
    0.86 +
    0.14 * Math.cos(theta * 2 + seed * 1.1) +
    0.11 * Math.sin(theta * 3 - seed * 0.7) +
    0.07 * Math.cos(theta * 5 + seed * 1.9) +
    0.04 * Math.sin(theta * 7 - seed * 1.3);

  let field = harmonicShore - baseR;

  // 3) 叠加定制伸展半岛沙嘴（lobes）与内凹避风深澳（bays）
  for (const [lu, lv, lrx, lrz, weight = 0.65] of (shape.lobes ?? [])) {
    const d = Math.hypot((u - lu) / lrx, (v - lv) / lrz);
    field += weight * Math.max(0, 1 - d * d) * 0.38;
  }
  for (const [bu, bv, brx, brz, depth = 0.95] of (shape.bays ?? [])) {
    const d = Math.hypot((u - bu) / brx, (v - bv) / brz);
    field -= depth * Math.pow(Math.max(0, 1 - d), 1.55) * 0.52;
  }

  // 4) 径向安全潜入水下保护（用椭圆径向平滑取代矩形切边，100% 满足 coastlineClosed 且绝无直边）
  const radialEdge = Math.max(Math.hypot(u * 0.96, v * 0.96), Math.max(Math.abs(u), Math.abs(v)));
  const boxGuard = 1 - smoothstep(0.91, 0.995, radialEdge);
  return smoothstep(-0.02, 0.20, field) * boxGuard;
}

// 临江观景小高地（翠微台基直临江岸，供北宋八角观景木塔与登高揽胜亭台落座）
export const SCENIC_RIVERSIDE_KNOLLS = Object.freeze([
  // 1. 清溪县城西侧临江翠微小高地（西瞰浩荡大江，东临县城西护城河与通津桥，顶筑望江木塔）
  { id: 'qingxi-pagoda-knoll', plainId: 'south-central-headland', x: -8, z: 798, rx: 58, rz: 46, lift: 12.4, crownR: 13.5 },
  // 2. 柳溪月牙澳临江望月高台（俯瞰月牙深澳溪口与柳溪草市）
  { id: 'liuxi-bluff-knoll', plainId: 'south-central-headland', x: 618, z: 836, rx: 58, rz: 46, lift: 10.4, crownR: 11.5 },
  // 3. 沧浪曲江口临江高台（俯瞰沧浪大河入江口与沧浪古镇）
  { id: 'canglang-pagoda-knoll', plainId: 'south-east-grand-plain', x: 2618, z: 822, rx: 66, rz: 50, lift: 12.0, crownR: 13.0 },
  // 4. 云梦泽曲港临江高台（俯瞰云梦内湖通江港与樟树集）
  { id: 'yunmeng-pagoda-knoll', plainId: 'south-cloud-lake-basin', x: -3985, z: 820, rx: 62, rz: 48, lift: 11.4, crownR: 12.5 },
]);

// 清溪大县城「环城护城河（东西双口通大江）+ 清溪穿城河（南水门入城、穿虹桥与州桥、经状元楼前出东水门汇入护城河）」权威水系折线
export const COUNTY_WATERWAY_POLYLINES = Object.freeze({
  westMoat: [[52, 718], [56, 756], [59, 787], [59, 985]],
  southMoat: [[59, 985], [297, 985]],
  eastMoat: [[297, 985], [297, 787], [300, 756], [305, 718]],
  northMoat: [[59, 787], [297, 787]],
  throughCanal: [
    [132, 1044], [136, 1012], [138, 985], [138, 968],
    [138, 922], [138, 886], [142, 858], [156, 843],
    [178, 840], [218, 840], [254, 842], [280, 842], [297, 842],
  ],
});

function distToPolyline2D(wx, wz, pts) {
  let bestD2 = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][1];
    const bx = pts[i][0], bz = pts[i][1];
    const vx = bx - ax, vz = bz - az;
    const len2 = vx * vx + vz * vz || 1e-6;
    const t = clamp(((wx - ax) * vx + (wz - az) * vz) / len2, 0, 1);
    const dx = wx - (ax + vx * t), dz = wz - (az + vz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) bestD2 = d2;
  }
  return Math.sqrt(bestD2);
}

function sampleCountyWaterways(wx, wz) {
  if (wx < 34 || wx > 322 || wz < 712 || wz > 1052) return null;
  const dWest = distToPolyline2D(wx, wz, COUNTY_WATERWAY_POLYLINES.westMoat);
  const dSouth = distToPolyline2D(wx, wz, COUNTY_WATERWAY_POLYLINES.southMoat);
  const dEast = distToPolyline2D(wx, wz, COUNTY_WATERWAY_POLYLINES.eastMoat);
  const dNorth = distToPolyline2D(wx, wz, COUNTY_WATERWAY_POLYLINES.northMoat);
  const dMoat = Math.min(dWest, dSouth, dEast, dNorth);
  const moatCarve = 1 - smoothstep(5.4, 9.1, dMoat);
  const moatTint = 1 - smoothstep(6.2, 11.5, dMoat);

  const dCanal = distToPolyline2D(wx, wz, COUNTY_WATERWAY_POLYLINES.throughCanal);
  const headFade = 1 - smoothstep(1030, 1046, wz);
  const inWalledTown = wx > 78 && wx < 278 && wz > 806 && wz < 966;
  const canalCarve = (1 - smoothstep(inWalledTown ? 5.65 : 4.4, 7.5, dCanal)) * headFade;
  const canalTint = inWalledTown ? 0 : (1 - smoothstep(4.8, 9.8, dCanal)) * headFade;

  // 清溪县城西南内坊宏阔「翠微内湖 + 湖心芳洲」（45m × 57m 满坊碧水，东辟阔水口直通 x=138 清溪穿城河，直立条石驳岸绝不露黄泥滩！）
  let innerLakeCarve = 0;
  let innerLakeTint = 0;
  if (wx > 79 && wx < 142 && wz > 898 && wz < 964) {
    const qx = Math.abs(wx - 106.0) - (22.5 - 8.5);
    const qz = Math.abs(wz - 931.0) - (28.5 - 8.5);
    const lAng = Math.atan2(wz - 931.0, wx - 106.0);
    const sdLake = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 8.5
      + 0.75 * Math.sin(lAng * 3 + 0.6);
    const rawLakeCarve = 1 - smoothstep(-0.35, 2.15, sdLake);
    const dFeed = distToPolyline2D(wx, wz, [[120.5, 929.0], [139.0, 929.0]]);
    const feedCarve = 1 - smoothstep(6.2, 8.4, dFeed);
    const dIsle = Math.hypot((wx - 104.2) / 6.6, (wz - 931.0) / 8.2);
    const isleKeep = smoothstep(0.82, 0.99, dIsle);
    innerLakeCarve = Math.max(rawLakeCarve * isleKeep, feedCarve);
    innerLakeTint = 0;
  }

  const carve = Math.max(moatCarve, canalCarve, innerLakeCarve);
  const bankTint = Math.max(moatTint, canalTint, innerLakeTint);
  if (carve <= 0 && bankTint <= 0) return null;
  const targetDepth = innerLakeCarve > 0.35 ? -0.82 : (moatCarve >= canalCarve ? -0.62 : -0.56);
  return { carve, bankTint, targetDepth };
}

// 江南自然蜿蜒水乡体系 ——「锦溪州城」（单源共享曲水样条：地形开凿 + 弧形驳岸 + 切向古桥 + 曲水画舫航道 100% 精准同步！）
// 告别生硬横平竖直网格：五纵五横水巷自然蛇行蜿蜒、宽窄随势呼吸，城心化作有机莲叶形水心荡，西南辟多弯半岛「烟雨翠湖」，外护城河顺水势柔弯环抱！
export const JINXI_LONG_CANAL_BASE_X = Object.freeze([4192, 4296, 4360, 4424, 4528]);
export const JINXI_CROSS_CANAL_BASE_Z = Object.freeze([884, 954, 1010, 1066, 1136]);

export function evalJinxiLongCanalX(idx, z) {
  const dz = z - 960;
  // 严格在 z=960 归零穿过基准点，其余段各具异频异相的自然江河曲率（绝非死板平行复制正弦！）
  switch (idx) {
    case 0: // 远西水巷 (4192)
      return 4192 + 11.2 * Math.sin(dz * 0.0172) + 3.6 * Math.sin(dz * 0.0345);
    case 1: // 西内水巷 (4296)
      return 4296 - 8.6 * Math.sin(dz * 0.0162) + 3.0 * Math.sin(dz * 0.0324);
    case 2: // 中央御河 (4360)
      return 4360 - 8.8 * Math.sin(dz * 0.0182) + 3.2 * Math.sin(dz * 0.0364);
    case 3: // 东内水巷 (4424)
      return 4424 + 8.4 * Math.sin(dz * 0.0156) + 2.5 * Math.sin(dz * 0.0312);
    case 4: // 远东水巷 (4528)
      return 4528 - 10.2 * Math.sin(dz * 0.0170) + 3.4 * Math.sin(dz * 0.0340);
    default:
      return 4360;
  }
}

export function evalJinxiLongCanalHalfW(idx, z) {
  return 6.85 + 0.92 * Math.sin(z * 0.023 + idx * 1.45) + 0.42 * Math.cos(z * 0.047 - idx * 0.85);
}

export function evalJinxiCrossCanalZ(idx, x) {
  const dx = x - 4330;
  // 严格在 x=4330 归零穿过基准点，自然蜿蜒穿行城郭并避让知州牙城/文庙/尚書第/太師第宏大院落
  switch (idx) {
    case 0: // 远北横涌 (884)
      return 884 + 9.4 * Math.sin(dx * 0.0136) - 3.0 * Math.sin(dx * 0.0272);
    case 1: // 北横涌 (954)
      return 954 - 8.0 * Math.sin(dx * 0.0150) + 2.6 * Math.sin(dx * 0.0300);
    case 2: // 中横涌 (1010，东西联结画舫水心荡)
      return 1010 + 8.2 * Math.sin(dx * 0.0182) + 2.4 * Math.sin(dx * 0.0364);
    case 3: // 南横涌 (1066)
      return 1066 - 8.2 * Math.sin(dx * 0.0142) - 2.6 * Math.sin(dx * 0.0284);
    case 4: // 远南横涌 (1136)
      return 1136 + 9.4 * Math.sin(dx * 0.0195) - 2.8 * Math.sin(dx * 0.0390);
    default:
      return 1010;
  }
}

export function evalJinxiCrossCanalHalfW(idx, x) {
  return 6.55 + 0.88 * Math.sin(x * 0.021 + idx * 1.6) + 0.38 * Math.cos(x * 0.043 + idx * 0.7);
}

export function evalJinxiWestMoatX(z) {
  // 在 z=920 与 z=1010 稳过 4111.5，其余段自然随水势蜿蜒曲折
  return 4111.5 - 6.4 * Math.sin(((z - 920) / 90) * Math.PI) * (1 - smoothstep(1185, 1228, z));
}

export function evalJinxiEastMoatX(z) {
  return 4608.5 + 6.4 * Math.sin(((z - 920) / 90) * Math.PI) * (1 - smoothstep(1185, 1228, z));
}

export function evalJinxiSouthMoatZ(x) {
  return 1220.5 + 6.2 * Math.sin((x - 4280) * 0.0145) * smoothstep(4106, 4136, x) * (1 - smoothstep(4584, 4614, x));
}

export function evalJinxiCentralBasinR(ang) {
  // 城心有机莲叶弯「锦溪画舫水心荡」（告别呆板矩形方池！）
  return 20.6 + 3.4 * Math.cos(ang * 2 - 0.52) + 2.6 * Math.sin(ang * 3 + 0.48) + 1.3 * Math.cos(ang * 5 - 0.25);
}

export const JINXI_INNER_LAKE_CENTER = Object.freeze([4274.5, 1136.0]);
export function evalJinxiInnerLakePt(ang) {
  // 有机多湾江南自然湖岸「烟雨翠湖」（西北与东南深探莲湾、东北与西南柳岬婉转内收，彻底告别直角圆角矩形！）
  const [lx0, lz0] = JINXI_INNER_LAKE_CENTER;
  const mod =
    1.0
    + 0.18 * Math.cos(ang * 2 - 1.32)
    + 0.052 * Math.sin(ang * 3 + 0.62)
    - 0.030 * Math.cos(ang * 5 - 0.38);
  const rx = 75.5 * mod;
  const rz = 69.5 * mod;
  return [
    clamp(lx0 + Math.cos(ang) * rx, 4204.5, 4345.5),
    clamp(lz0 + Math.sin(ang) * rz, 1079.5, 1192.5),
  ];
}

function sampleCurvePolyline(evalFn, t0, t1, steps, isLong = true) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = t0 + (t1 - t0) * (i / steps);
    pts.push(isLong ? [evalFn(t), t] : [t, evalFn(t)]);
  }
  return pts;
}

export const JINXI_WATER_CITY_POLYLINES = Object.freeze({
  westMoat: sampleCurvePolyline(evalJinxiWestMoatX, 742, 1220.5, 28, true),
  eastMoat: sampleCurvePolyline(evalJinxiEastMoatX, 742, 1220.5, 28, true),
  southMoat: sampleCurvePolyline(evalJinxiSouthMoatZ, 4111.5, 4608.5, 28, false),
  northWestMoat: [[4111.5, 799.5], [4150, 796.5], [evalJinxiLongCanalX(0, 799.5), 799.5]],
  northEastMoat: [[evalJinxiLongCanalX(4, 799.5), 799.5], [4570, 796.5], [4608.5, 799.5]],
  farWestCanal: sampleCurvePolyline(z => evalJinxiLongCanalX(0, z), 680, 1222, 32, true),
  westCanal: sampleCurvePolyline(z => evalJinxiLongCanalX(1, z), 680, 1222, 32, true),
  centralCanal: sampleCurvePolyline(z => evalJinxiLongCanalX(2, z), 680, 1222, 32, true),
  eastCanal: sampleCurvePolyline(z => evalJinxiLongCanalX(3, z), 680, 1222, 32, true),
  farEastCanal: sampleCurvePolyline(z => evalJinxiLongCanalX(4, z), 680, 1222, 32, true),
  farNorthCrossCanal: sampleCurvePolyline(x => evalJinxiCrossCanalZ(0, x), 4108, 4612, 32, false),
  northCrossCanal: sampleCurvePolyline(x => evalJinxiCrossCanalZ(1, x), 4108, 4612, 32, false),
  midCrossCanal: sampleCurvePolyline(x => evalJinxiCrossCanalZ(2, x), 4246, 4474, 20, false),
  southCrossCanal: sampleCurvePolyline(x => evalJinxiCrossCanalZ(3, x), 4108, 4612, 32, false),
  farSouthCrossCanal: sampleCurvePolyline(x => evalJinxiCrossCanalZ(4, x), 4108, 4612, 32, false),
});

export function isPointInJinxiWater(wx, wz, pad = 0) {
  // 检查有机曲水纵横运河、水心荡及烟雨翠湖（供驳岸、桥台、建筑与街巷精准判水）
  if (wx < 4088 || wx > 4632 || wz < 670 || wz > 1244) return false;
  if (wz <= 1223 && wz >= 675) {
    for (let k = 0; k < 5; k++) {
      const cxK = evalJinxiLongCanalX(k, wz);
      const hwK = evalJinxiLongCanalHalfW(k, wz) + pad;
      if (Math.abs(wx - cxK) < hwK) return true;
    }
  }
  if (wx >= 4108 && wx <= 4612) {
    for (let m = 0; m < 5; m++) {
      if (m === 2 && (wx < 4246 || wx > 4474)) continue;
      const czM = evalJinxiCrossCanalZ(m, wx);
      const hwM = evalJinxiCrossCanalHalfW(m, wx) + pad;
      if (Math.abs(wz - czM) < hwM) return true;
    }
  }
  const bDx = wx - 4360, bDz = wz - 1010;
  const bR = Math.hypot(bDx, bDz);
  if (bR < evalJinxiCentralBasinR(Math.atan2(bDz, bDx)) + pad) return true;

  const [lx0, lz0] = JINXI_INNER_LAKE_CENTER;
  const lDx = wx - lx0, lDz = wz - lz0;
  if (Math.abs(lDx) < 76 && Math.abs(lDz) < 62) {
    const lAng = Math.atan2(lDz, lDx);
    const [ex, ez] = evalJinxiInnerLakePt(lAng);
    const edgeR = Math.hypot(ex - lx0, ez - lz0);
    const curR = Math.hypot(lDx, lDz);
    if (curR < edgeR + pad) {
      const dIsleMain = Math.hypot((wx - 4248.0) / 14.2, (wz - 1106.0) / 10.2);
      const dIsleSub = Math.hypot((wx - 4322.0) / 8.8, (wz - 1164.0) / 7.2);
      if (dIsleMain > 0.96 && dIsleSub > 0.96) return true;
    }
  }
  return false;
}

function sampleWaterCityWaterways(wx, wz) {
  if (wx < 4076 || wx > 4644 || wz < 665 || wz > 1258) return null;

  // 1) 环抱锦溪四门城垣的柔弯「平江环城护城大河」
  const dOuterMoat = Math.min(
    distToPolyline2D(wx, wz, JINXI_WATER_CITY_POLYLINES.westMoat),
    distToPolyline2D(wx, wz, JINXI_WATER_CITY_POLYLINES.eastMoat),
    distToPolyline2D(wx, wz, JINXI_WATER_CITY_POLYLINES.southMoat),
    distToPolyline2D(wx, wz, JINXI_WATER_CITY_POLYLINES.northWestMoat),
    distToPolyline2D(wx, wz, JINXI_WATER_CITY_POLYLINES.northEastMoat),
  );
  const moatCarve = 1 - smoothstep(6.8, 9.4, dOuterMoat);
  const moatTint = (wx > 4125 && wx < 4595 && wz > 813 && wz < 1207) ? 0 : (1 - smoothstep(7.4, 11.8, dOuterMoat));

  // 2) 五道自然蛇行纵运河（解析法求精确曲率法向距离 + 随势呼吸河宽！）
  const inWalledCity = wx > 4124 && wx < 4596 && wz > 756 && wz < 1208;
  const southFade = 1 - smoothstep(1221, 1236, wz);
  let longCarve = 0;
  let longTint = 0;
  for (let k = 0; k < 5; k++) {
    const cxK = evalJinxiLongCanalX(k, wz);
    const slope = (evalJinxiLongCanalX(k, wz + 0.5) - evalJinxiLongCanalX(k, wz - 0.5));
    const perpD = Math.abs(wx - cxK) / Math.hypot(1, slope);
    const hwK = evalJinxiLongCanalHalfW(k, wz);
    const c = (1 - smoothstep(inWalledCity ? hwK - 0.25 : hwK - 1.25, hwK + 1.55, perpD)) * southFade;
    if (c > longCarve) longCarve = c;
    if (!inWalledCity) {
      const t = (1 - smoothstep(hwK - 0.9, hwK + 3.6, perpD)) * southFade;
      if (t > longTint) longTint = t;
    }
  }

  // 3) 五道自然蜿蜒横水巷（精确法向距离 + 动态河宽）
  const crossFade = smoothstep(4102, 4114, wx) * (1 - smoothstep(4606, 4618, wx));
  let crossCarve = 0;
  let crossTint = 0;
  for (let m = 0; m < 5; m++) {
    let segMask = crossFade;
    if (m === 2) {
      segMask = smoothstep(4238, 4248, wx) * (1 - smoothstep(4472, 4482, wx));
      if (segMask <= 0.001) continue;
    }
    const czM = evalJinxiCrossCanalZ(m, wx);
    const slope = (evalJinxiCrossCanalZ(m, wx + 0.5) - evalJinxiCrossCanalZ(m, wx - 0.5));
    const perpD = Math.abs(wz - czM) / Math.hypot(1, slope);
    const hwM = evalJinxiCrossCanalHalfW(m, wx);
    const c = (1 - smoothstep(inWalledCity ? hwM - 0.25 : hwM - 1.35, hwM + 1.50, perpD)) * segMask;
    if (c > crossCarve) crossCarve = c;
    if (!inWalledCity) {
      const t = (1 - smoothstep(hwM - 0.8, hwM + 3.4, perpD)) * segMask;
      if (t > crossTint) crossTint = t;
    }
  }

  // 4) 城心有机莲叶弯「锦溪画舫水心荡」（自然弧岸供画舫回旋竞渡！）
  const bDx = wx - 4360, bDz = wz - 1010;
  const bDist = Math.hypot(bDx, bDz);
  const bRad = evalJinxiCentralBasinR(Math.atan2(bDz, bDx));
  const basinCarve = 1 - smoothstep(bRad - 2.6, bRad + 1.4, bDist);
  const basinTint = 1 - smoothstep(bRad - 1.2, bRad + 3.4, bDist);

  // 5) 西南有机多湾大湖「烟雨翠湖 + 蓬莱烟雨洲 + 小瀛洲翠屿」
  let innerLakeCarve = 0;
  const innerLakeTint = 0;
  const [lx0, lz0] = JINXI_INNER_LAKE_CENTER;
  if (wx > 4200 && wx < 4352 && wz > 1074 && wz < 1198) {
    const lDx = wx - lx0, lDz = wz - lz0;
    const lAng = Math.atan2(lDz, lDx);
    const [ex, ez] = evalJinxiInnerLakePt(lAng);
    const edgeR = Math.hypot(ex - lx0, ez - lz0);
    const curR = Math.hypot(lDx, lDz);
    const rawLakeCarve = 1 - smoothstep(edgeR - 1.2, edgeR + 2.2, curR);
    // 有机不定形湖心双岛（非呆板正椭圆）
    const i1Ang = Math.atan2(wz - 1106.0, wx - 4248.0);
    const i1Mod = 1.0 + 0.11 * Math.cos(i1Ang * 2 + 0.6) + 0.08 * Math.sin(i1Ang * 3 - 0.4);
    const dIsleMain = Math.hypot((wx - 4248.0) / (14.0 * i1Mod), (wz - 1106.0) / (10.0 * i1Mod));
    const i2Ang = Math.atan2(wz - 1164.0, wx - 4322.0);
    const i2Mod = 1.0 + 0.10 * Math.sin(i2Ang * 2 - 0.5) + 0.07 * Math.cos(i2Ang * 3 + 0.7);
    const dIsleSub = Math.hypot((wx - 4322.0) / (8.5 * i2Mod), (wz - 1164.0) / (7.0 * i2Mod));
    const isleKeep = smoothstep(0.78, 0.99, dIsleMain) * smoothstep(0.78, 0.99, dIsleSub);
    innerLakeCarve = rawLakeCarve * isleKeep;
  }

  // 6) 北水关外通江港湾水面（z ∈ [670, 756]）
  let harbourCarve = 0;
  if (wz < 758 && wx > 4096 && wx < 4624) {
    harbourCarve = (1 - smoothstep(738, 758, wz)) * (1 - smoothstep(242, 262, Math.abs(wx - 4360)));
  }

  const carve = Math.max(moatCarve, longCarve, crossCarve, basinCarve, innerLakeCarve, harbourCarve);
  const bankTint = Math.max(moatTint, longTint, crossTint, basinTint, innerLakeTint);
  if (carve <= 0 && bankTint <= 0) return null;
  const targetDepth = innerLakeCarve > 0.35 ? -0.84 : (moatCarve > 0.35 ? -0.98 : -0.68);
  return { carve, bankTint, targetDepth };
}

function sampleYunshuoWaterways(wx, wz) {
  if (wx < -2785 || wx > -2465 || wz < -1768 || wz > -1315) return null;
  // 1) 东侧「飞云入海深涧峡湾」（介于云朔东城崖 x=-2526 与望海孤峰西崖 x=-2482 之间，碧波直通北山大水道！）
  const fjordCurveX = -2504 + 4.5 * Math.sin((wz + 1560) * 0.016);
  const dFjord = Math.abs(wx - fjordCurveX);
  const fjordZMask = smoothstep(-1756, -1732, wz) * (1 - smoothstep(-1345, -1318, wz));
  const fjordCarve = (1 - smoothstep(10.5, 18.5, dFjord)) * fjordZMask;
  const fjordTint = (1 - smoothstep(13.0, 24.0, dFjord)) * fjordZMask;

  // 2) 下城北面「半月避风宝船深澳」（z ∈ [-1440, -1325]，双灯塔环抱深水海澳供五桅宝船泊靠！）
  const coveDx = (wx - (-2640)) / 96;
  const coveArchZ = -1440 + 18 * coveDx * coveDx;
  let coveCarve = 0;
  let coveTint = 0;
  if (Math.abs(wx - (-2640)) < 112 && wz > coveArchZ - 10) {
    const xMask = 1 - smoothstep(84, 108, Math.abs(wx - (-2640)));
    coveCarve = smoothstep(coveArchZ - 2, coveArchZ + 14, wz) * xMask;
    coveTint = smoothstep(coveArchZ - 9, coveArchZ + 6, wz) * xMask;
  }

  const carve = Math.max(fjordCarve, coveCarve);
  const bankTint = Math.max(fjordTint, coveTint);
  if (carve <= 0 && bankTint <= 0) return null;
  return { carve, bankTint, targetDepth: -0.88 };
}

// 县城、山阴三叠台山城、江南锦溪水城与特色古镇所在的微盆地（保留自然缓坡起伏，同时避免随机噪波翘起城垣街市屋基）
const TOWN_SETTLEMENT_BASINS = Object.freeze([
  { plainId: 'south-central-headland', x: 178, z: 886, rx: 144, rz: 118 },
  { plainId: 'south-central-headland', x: 178, z: 758, rx: 112, rz: 36 },
  { plainId: 'south-central-headland', x: 515, z: 1085, rx: 66, rz: 58 },
  { plainId: 'south-cloud-lake-basin', x: -4160, z: 980, rx: 66, rz: 58 },
  { plainId: 'south-east-grand-plain', x: 3160, z: 1060, rx: 66, rz: 58 },
  { plainId: 'south-east-grand-plain', x: 4360, z: 1010, rx: 274, rz: 242 },
  { plainId: 'south-tail-plain', x: 7180, z: 1060, rx: 66, rz: 58 },
  { plainId: 'north-back-central-plain', x: 1840, z: -1640, rx: 66, rz: 58 },
  // 新增山阴与两侧水道特色城邑盆地 + 城郊禁厢大营校场、白鹿松风书院山麓三级礼制台地、苍云古木密林与六座城外地主老财大庄园平缓台基
  { plainId: 'south-central-headland', x: 112, z: 1114, rx: 88, rz: 78 },
  { plainId: 'south-central-headland', x: 1320, z: 952, rx: 104, rz: 114 },
  { plainId: 'south-central-headland', x: -620, z: 1210, rx: 174, rz: 138 },
  { plainId: 'south-east-grand-plain', x: 4736, z: 1018, rx: 88, rz: 84 },
  { plainId: 'south-central-headland', x: 388, z: 1036, rx: 58, rz: 62 },
  { plainId: 'south-east-grand-plain', x: 3985, z: 985, rx: 58, rz: 62 },
  { plainId: 'south-cloud-lake-basin', x: -3985, z: 1015, rx: 58, rz: 62 },
  { plainId: 'south-east-grand-plain', x: 3005, z: 1035, rx: 58, rz: 62 },
  { plainId: 'south-tail-plain', x: 7015, z: 1045, rx: 58, rz: 62 },
  { plainId: 'north-back-central-plain', x: 1995, z: -1635, rx: 58, rz: 62 },
  { plainId: 'north-source-levee', x: -8610, z: -435, rx: 66, rz: 48 },
  { plainId: 'north-back-gorge-basin', x: -2615, z: -1625, rx: 225, rz: 215 },
  { plainId: 'north-back-gorge-basin', x: -2836, z: -1596, rx: 98, rz: 88 },
  { plainId: 'north-back-gorge-basin', x: -1120, z: -1635, rx: 82, rz: 74 },
  { plainId: 'north-back-tail-plain', x: 8120, z: -1585, rx: 78, rz: 66 },
]);

function sampleRegionalSpecialTerrain(specId, wx, wz) {
  // 0a) 清溪南郊「振武禁厢大营」演武平畴与东麓「白鹿松风书院」依山三级礼制台地（北临江 7.20m -> 中院大成明伦 8.45m -> 后山尊经高阁 10.15m！）
  if (specId === 'south-central-headland') {
    if (wx > 18 && wx < 206 && wz > 1038 && wz < 1192) {
      const dCamp = Math.max(Math.abs(wx - 112) / 66, Math.abs(wz - 1114) / 58);
      if (dCamp < 1.22) {
        const m = 1 - smoothstep(0.92, 1.20, dCamp);
        return { targetY: 4.65, blend: m, rockTint: 0 };
      }
    }
    if (wx > 1228 && wx < 1412 && wz > 856 && wz < 1048) {
      const dAcad = Math.max(Math.abs(wx - 1320) / 76, Math.abs(wz - 952) / 86);
      if (dAcad < 1.18) {
        const m = (1 - smoothstep(0.80, 1.16, dAcad)) * 0.96;
        const stepMid = smoothstep(919, 928, wz);
        const stepRear = smoothstep(976, 986, wz);
        const targetY = 7.20 + 1.25 * stepMid + 1.70 * stepRear + (wz - 952) * 0.002;
        const riser = Math.max(Math.sin(stepMid * Math.PI), Math.sin(stepRear * Math.PI));
        return { targetY, blend: m, rockTint: m * riser * 0.36 };
      }
    }
  }

  // 0) 江南《平江图》州府规制「锦溪州城」(464m×388m + 环城护城大河 + 北关山塘)、东郊驻泊大营及西侧姑苏「燕子坞五岛群庄」低平烟波水屿基准面
  if (specId === 'south-east-grand-plain' && wx > 3435 && wx < 4835 && wz > 736 && wz < 1268) {
    const mxCity = (1 - smoothstep(268, 296, Math.abs(wx - 4360))) * smoothstep(740, 755, wz) * (1 - smoothstep(1238, 1265, wz));
    const dCamp = Math.max(Math.abs(wx - 4736) / 64, Math.abs(wz - 1010) / 68);
    const mCamp = dCamp < 1.22 ? (1 - smoothstep(0.92, 1.20, dCamp)) : 0;
    const dYanzi = Math.hypot((wx - 3632) / 188, (wz - 1102) / 132);
    const mYanzi = dYanzi < 1.18 ? (1 - smoothstep(0.76, 1.16, dYanzi)) : 0;
    const blend = Math.max(mxCity * 0.98, mCamp, mYanzi * 0.96);
    if (blend > 0.001) {
      return { targetY: 2.34 + (wz - 1010) * 0.0005, blend, rockTint: 0, forceEnvelope: Math.max(mxCity, mCamp) };
    }
  }

  // 1) 北山山阴「云朔山城」与西门外「朔方神武大营」13.85m 平整贯通军州台地
  if (specId === 'north-back-gorge-basin') {
    // 优先处理西关神武大营（中心 -2836, -1596，包络直抵镇西门 -2745，100% 强制 13.85m 平整陆地包络！）
    if (wx > -2960 && wx < -2742 && wz > -1710 && wz < -1485) {
      const dCamp = Math.max(Math.abs(wx - (-2828)) / 86, Math.abs(wz - (-1596)) / 74);
      if (dCamp < 1.32) {
        const m = 1 - smoothstep(0.88, 1.30, dCamp);
        if (m > 0.55 || wx <= -2772) {
          return { targetY: 13.85, blend: m, rockTint: 0.08 * m, forceEnvelope: m };
        }
      }
    }

    if (wx > -2820 && wx < -2385 && wz > -1880 && wz < -1380) {
      const dxC = wx - (-2640);
      const smoother = (e0, e1, v) => {
        const t = clamp((v - e0) / (e1 - e0), 0, 1);
        return t * t * t * (t * (t * 6 - 15) + 10);
      };
      const arch = 12.0 * (1 - Math.min(1.35, (dxC / 136) * (dxC / 136)));
      // 宽幅 C2 五次平滑过渡带（城垣内部 100% 严整平顺直抵城根，城外缓坡柔和过渡零三角折痕！）
      const cityXMask = (1 - smoother(112, 168, Math.max(0, -dxC))) * (1 - smoother(108, 134, Math.max(0, dxC)));
      const cityZMask = smoother(-1872, -1790, wz) * (1 - smoother(-1445, -1410, wz));
      const cityMask = cityXMask * cityZMask;

      const step1Edge = -1546 + arch * 0.35;
      const step2Edge = -1664 + arch * 0.50;
      const onLowerRamp = 1 - smoothstep(8.5, 14.5, Math.abs(dxC));
      const onUpperRamp = 1 - smoothstep(8.0, 13.8, Math.abs(dxC + 6));
      const w1 = THREE.MathUtils.lerp(6.8, 16.2, onLowerRamp);
      const w2 = THREE.MathUtils.lerp(6.8, 15.6, onUpperRamp);

      const tMid = 1 - smoother(step1Edge - w1, step1Edge + w1, wz);
      const tUpper = (1 - smoother(step2Edge - w2, step2Edge + w2, wz)) * (1 - smoother(109, 146, Math.abs(dxC)));
      let targetY = 5.15 + (13.85 - 5.15) * tMid + (24.65 - 13.85) * tUpper;
      targetY += (wz + 1620) * -0.0008;

      const riser1 = Math.sin(clamp((wz - (step1Edge - w1)) / (2 * w1), 0, 1) * Math.PI) * (1 - onLowerRamp * 0.65);
      const riser2 = Math.sin(clamp((wz - (step2Edge - w2)) / (2 * w2), 0, 1) * Math.PI) * (1 - onUpperRamp * 0.65);
      let blend = cityMask;
      let rockTint = cityMask * clamp(Math.max(riser1, riser2) * 0.94, 0, 0.92);

      // 飞云深涧源头断崖（z ∈ [-1815, -1742], x ≈ -2504，高 36.5m 陡落入海涧，承托云涧大瀑布！）
      const headwallMask = (1 - smoothstep(14, 28, Math.abs(wx - (-2504)))) * smoothstep(-1825, -1798, wz) * (1 - smoothstep(-1756, -1732, wz));
      if (headwallMask > 0.01) {
        targetY = THREE.MathUtils.lerp(targetY, 36.8, headwallMask);
        blend = Math.max(blend, headwallMask * 0.96);
        rockTint = Math.max(rockTint, headwallMask * 0.92);
      }

      // 东翼孤峰「望海岩」（中心 -2450, -1658，顶坪 42.8m，隔飞云入海深涧与上城遥相对峙！）
      const cragDx = wx - (-2450), cragDz = wz - (-1658);
      const cragDist = Math.hypot(cragDx / 33, cragDz / 36);
      if (cragDist < 1.22) {
        const rawR = Math.hypot(cragDx, cragDz);
        const dome = Math.pow(Math.max(0, 1 - cragDist * cragDist * 0.72), 1.45);
        const flatTop = 1 - smoothstep(10.5, 16.2, rawR);
        const cragShape = THREE.MathUtils.lerp(dome, 0.988 + 0.01 * Math.cos(rawR * 0.15), flatTop * 0.92);
        const cragY = 4.2 + 38.6 * cragShape;
        const cragMask = 1 - smoothstep(0.84, 1.20, cragDist);
        targetY = THREE.MathUtils.lerp(targetY, cragY, cragMask);
        blend = Math.max(blend, cragMask * 0.97);
        rockTint = Math.max(rockTint, cragMask * (1 - flatTop * 0.70) * 0.94);
      }
      if (blend > 0.001) return { targetY, blend, rockTint };
    }

    // 2) 「叠翠梯田集」：南下台 6.45m -> 镇心上台 10.95m -> 后山七叠随等高线弧曲环抱山梁的真实梯田水阶（12.35m ~ 21.65m）
    if (wx > -1240 && wx < -1000 && wz > -1805 && wz < -1545) {
      const dxT = wx - (-1120);
      const d = Math.hypot(dxT / 98, (wz - (-1668)) / 108);
      if (d < 1.16) {
        const m = (1 - smoothstep(0.78, 1.15, d)) * 0.96;
        if (wz >= -1674) {
          const step1 = 1 - smoothstep(-1643, -1627, wz);
          const targetY = 6.45 + (10.95 - 6.45) * step1 + (wz + 1635) * -0.0012;
          const rockTint = m * Math.sin(step1 * Math.PI) * 0.65;
          return { targetY, blend: m, rockTint };
        }
        // 后山弧形等高线梯田（随山脊向两侧自然向北环弯，带微幅山势波折，彻底告别生硬直线！）
        const contourProg = (-wz - 1676.0) - 13.5 * Math.pow(dxT / 88, 2) + 2.2 * Math.sin(dxT * 0.065) + 1.1 * Math.cos(dxT * 0.14);
        if (contourProg <= 0) {
          const targetY = THREE.MathUtils.lerp(10.95, 11.85, clamp((contourProg + 8) / 8, 0, 1));
          return { targetY, blend: m, rockTint: 0.15 * m };
        }
        const tierSpan = 13.2;
        const maxTiers = 7;
        const clampedProg = clamp(contourProg, 0, maxTiers * tierSpan);
        const tierIdx = Math.min(maxTiers - 1, Math.floor(clampedProg / tierSpan));
        const localU = (clampedProg - tierIdx * tierSpan) / tierSpan;
        // 前 24% 为泥石田埂斜坡，后 76% 为水平蓄水镜面梯田台面
        const benchRise = smoothstep(0.0, 0.24, localU);
        const baseTierY = 11.85 + tierIdx * 1.55;
        const targetY = baseTierY + 1.55 * benchRise + Math.max(0, contourProg - maxTiers * tierSpan) * 0.16;
        const onRiser = Math.sin(benchRise * Math.PI);
        return { targetY, blend: m, rockTint: m * onRiser * 0.42 };
      }
    }
  }

  // 3) 东北海隅「海门望潮镇」：临海迎风高崖台地（顶高 10.45m）+ 崖前自然入海渔港石埠缓滩
  if (specId === 'north-back-tail-plain' && wx > 8010 && wx < 8230 && wz > -1665 && wz < -1445) {
    const dBluff = Math.hypot((wx - 8120) / 68, (wz - (-1585)) / 54);
    if (dBluff < 1.18) {
      const m = (1 - smoothstep(0.74, 1.16, dBluff)) * 0.95;
      const targetY = 10.45 + (wz + 1585) * -0.0015;
      const rockTint = (1 - smoothstep(0.68, 1.12, dBluff)) * smoothstep(0.52, 0.85, dBluff) * 0.78;
      return { targetY, blend: m, rockTint };
    }
    const dHarborShore = Math.hypot((wx - 8120) / 74, (wz - (-1492)) / 34);
    if (dHarborShore < 1.12) {
      const m = (1 - smoothstep(0.70, 1.10, dHarborShore)) * 0.90;
      const targetY = 0.85 + clamp((-1464 - wz) * 0.042, -0.55, 2.35);
      return { targetY, blend: m, rockTint: 0 };
    }
  }

  // 4) 西塞通津海峡畔「西塞船驿镇」：平顺船坞高埠台基（4.35m）
  if (specId === 'north-source-levee' && wx > -8688 && wx < -8532 && wz > -492 && wz < -378) {
    const d = Math.hypot((wx - (-8610)) / 62, (wz - (-435)) / 44);
    if (d < 1.14) {
      const m = (1 - smoothstep(0.74, 1.12, d)) * 0.94;
      return { targetY: 4.35 + (wz + 435) * -0.002, blend: m, rockTint: 0 };
    }
  }
  return null;
}

export function buildAlluvialPlainSurface(parent, spec, mats, colliders, { coastGeometry, coastHeight }, detail = false, foothillAnchors = []) {
  const { x, z, rx, rz, baseY = 2.1, piedmontDir = 1, piedmontRise = 7.0 } = spec;
  const seed = spec.seed ?? 17;
  const isCountyPlain = spec.id === 'south-central-headland';
  const isYunshuoPlain = spec.id === 'north-back-gorge-basin';
  const isWaterCityPlain = spec.id === 'south-east-grand-plain';
  const baseDiv = detail ? 156 : 128;
  // 清溪大县城、北山云朔三叠山城与江南锦溪曲水州城均采用分段线性加密网格（全网格无裂缝、顺滑地形且三角形精确反查！）
  const xSegs = isCountyPlain
    ? [[0, 58, x - rx, 36], [58, 190, 36, 322], [190, 224, 322, 1244], [224, 252, 1244, 1396], [252, 268, 1396, x + rx]]
    : isYunshuoPlain
      ? [[0, 26, x - rx, -2925], [26, 56, -2925, -2795], [56, 224, -2795, -2390], [224, 276, -2390, x + rx]]
      : isWaterCityPlain
        ? [[0, 46, x - rx, 3455], [46, 84, 3455, 3810], [84, 92, 3810, 4088], [92, 276, 4088, 4632], [276, 310, 4632, x + rx]]
        : [[0, baseDiv, x - rx, x + rx]];
  const zSegs = isCountyPlain
    ? [[0, 24, z - rz, 728], [24, 164, 728, 1036], [164, 224, 1036, z + rz]]
    : isYunshuoPlain
      ? [[0, 28, z - rz, -1875], [28, 212, -1875, -1320], [212, 232, -1320, z + rz]]
      : isWaterCityPlain
        ? [[0, 16, z - rz, 675], [16, 208, 675, 1252], [208, 252, 1252, z + rz]]
        : [[0, baseDiv, z - rz, z + rz]];
  const divX = xSegs[xSegs.length - 1][1];
  const divZ = zSegs[zSegs.length - 1][1];

  const evalAxis = (idx, segs) => {
    for (let s = 0; s < segs.length; s++) {
      const [i0, i1, w0, w1] = segs[s];
      if (idx <= i1 || s === segs.length - 1) {
        return w0 + ((idx - i0) / (i1 - i0)) * (w1 - w0);
      }
    }
    return segs[0][2];
  };
  const invAxis = (w, segs) => {
    for (let s = 0; s < segs.length; s++) {
      const [i0, i1, w0, w1] = segs[s];
      if (w <= w1 || s === segs.length - 1) {
        return i0 + ((w - w0) / (w1 - w0)) * (i1 - i0);
      }
    }
    return 0;
  };

  const positions = [], colors = [], uvs = [], indices = [];

  const soilOchre = new THREE.Color(0xb29e70);
  const meadowLight = new THREE.Color(0x74995c);
  const meadowRich = new THREE.Color(0x4f7849);
  const hillCrownTint = new THREE.Color(0x638e58);
  const piedmontJade = new THREE.Color(0x3f7258);
  const cliffSlate = new THREE.Color(0x556c69);
  const foothillOchre = new THREE.Color(0x887d56);

  const plainKnolls = SCENIC_RIVERSIDE_KNOLLS.filter(k => k.plainId === spec.id);
  // 预筛选与当前平原邻接或交叠的群山锚点，用于生成真实“山脚支脉余脉 -> 山前坡积扇 -> 层叠缓丘岗垄”过渡带
  const localAnchors = foothillAnchors.filter(([mx, mz, mrx, mrz]) =>
    mx + mrx * 2.35 > x - rx &&
    mx - mrx * 2.35 < x + rx &&
    mz + mrz * 2.35 > z - rz &&
    mz - mrz * 2.35 < z + rz,
  );

  const basins = [];
  for (const tb of TOWN_SETTLEMENT_BASINS) {
    if (tb.plainId === spec.id) basins.push([tb.x, tb.z, tb.rx, tb.rz, 0.94]);
  }
  for (const kn of plainKnolls) {
    basins.push([kn.x, kn.z, kn.rx * 1.05, kn.rz * 1.05, 0.92]);
  }
  for (const [vx, vz] of (spec.villages ?? [])) {
    basins.push([vx, vz, 56, 50, 0.88]);
  }
  for (const [px, pz, prx = 100, prz = 68] of (spec.paddies ?? [])) {
    basins.push([px, pz, prx * 0.98, prz * 0.98, 0.90]);
  }

  const evalMacroRoll = (px, pz) => {
    const wxp = px + 130 * Math.sin(pz * 0.0023 + seed * 0.7) + 62 * Math.cos(px * 0.0039 - seed);
    const wzp = pz + 112 * Math.cos(px * 0.0021 - seed * 0.5) + 54 * Math.sin(pz * 0.0044 + seed * 1.3);
    return (
      3.55 * (0.5 + 0.5 * Math.sin(wxp * 0.0033 + wzp * 0.0028 + seed * 1.1)) +
      2.75 * (0.5 + 0.5 * Math.cos(wxp * 0.0022 - wzp * 0.0037 - seed * 0.8))
    );
  };

  for (let j = 0; j <= divZ; j++) {
    const wz = evalAxis(j, zSegs);
    const v = (wz - z) / rz;
    for (let i = 0; i <= divX; i++) {
      const wx = evalAxis(i, xSegs);
      const u = (wx - x) / rx;

      const envelope = computeOrganicLandEnvelope(spec, u, v);
      const hydro = samplePlainWater(spec, wx, wz);

      // 多尺度自然缓丘、草甸微漫坡、冈阜斜脊与浅谷坡陀
      const warpX = wx + 130 * Math.sin(wz * 0.0023 + seed * 0.7) + 62 * Math.cos(wx * 0.0039 - seed);
      const warpZ = wz + 112 * Math.cos(wx * 0.0021 - seed * 0.5) + 54 * Math.sin(wz * 0.0044 + seed * 1.3);
      const macroRoll = evalMacroRoll(wx, wz);
      const ridgeWave = 0.5 + 0.5 * Math.sin(warpX * 0.0076 - warpZ * 0.0062 + seed * 1.9) * Math.cos(warpX * 0.0051 + warpZ * 0.0081 - seed * 0.6);
      const hillockLift = Math.pow(ridgeWave, 1.50) * 6.8 + Math.pow(0.5 + 0.5 * Math.sin(warpX * 0.0115 + warpZ * 0.0094 - seed * 1.4), 1.9) * 3.6;
      const midRoll =
        1.05 * (0.5 + 0.5 * Math.sin(warpX * 0.021 - warpZ * 0.018 + seed * 2.3)) +
        0.78 * (0.5 + 0.5 * Math.cos(warpX * 0.016 + warpZ * 0.023 - seed * 1.7));
      const fineRoll =
        0.54 * Math.sin(wx * 0.019 + wz * 0.016 + seed) +
        0.36 * Math.cos(wx * 0.031 - wz * 0.025 - seed * 0.4);

      // 聚落、县城与梯田小盆地仅在核心边界内柔化，确保屋基平整而外围紧接层叠山麓缓丘
      let calm = 0;
      let basinAnchorRoll = macroRoll;
      for (let b = 0; b < basins.length; b++) {
        const [bx, bz, brx, brz, strength] = basins[b];
        const d = Math.hypot((wx - bx) / brx, (wz - bz) / brz);
        if (d < 1.12) {
          const w = (1 - smoothstep(0.64, 1.12, d)) * strength;
          if (w > calm) {
            calm = w;
            basinAnchorRoll = evalMacroRoll(bx, bz) * 0.56;
          }
        }
      }

      const shoreSafe = smoothstep(0.18, 0.56, envelope) * (1 - smoothstep(0.08, 0.58, hydro.bankTint));
      const effectiveMacro = THREE.MathUtils.lerp(macroRoll, basinAnchorRoll, calm);
      const effectiveLocal = hillockLift * (1 - calm * 0.88) + (midRoll + fineRoll) * (1 - calm * 0.72);

      // 山前冲积扇与波状支脉麓坡（取代原先沿 X 轴一刀切的单调斜面，呈现前山余脉犬牙交错入平畴）
      const piedmontSpurWave =
        0.62 +
        0.46 * Math.pow(0.5 + 0.5 * Math.sin(warpX * 0.0068 + seed * 1.3), 1.55) +
        0.32 * Math.pow(0.5 + 0.5 * Math.cos(warpX * 0.0124 - warpZ * 0.0052 - seed * 0.9), 1.75);
      const piedmontT = smoothstep(0.10, 0.86, v * piedmontDir);
      let piedmontLift = piedmontRise * 1.95 * Math.pow(piedmontT, 1.32) * piedmontSpurWave * (1 - calm * 0.84);
      // 山阴平川南缘隔水遥对千里主脉，亦赋予错落起伏的临水冈阜余脉
      if (spec.side === 'north-back') {
        const southRimT = smoothstep(0.28, 0.82, v);
        const southSpur = 0.5 + 0.5 * Math.sin(warpX * 0.0085 - seed * 1.7);
        piedmontLift += 5.4 * Math.pow(southRimT, 1.35) * (0.45 + 0.75 * southSpur) * (1 - calm * 0.88);
      }

      // 真实群山山脚衔接层：围绕每座山体延伸出放射状支脉余脉（12~34m）、山前坡积扇与前缘连绵岗垄缓丘（4~18m）
      let anchorFoothill = 0;
      for (let a = 0; a < localAnchors.length; a++) {
        const [mx, mz, mrx, mrz, mh] = localAnchors[a];
        const du = (wx - mx) / mrx;
        const dv = (wz - mz) / mrz;
        const dM = Math.hypot(du, dv);
        if (dM > 0.48 && dM < 2.28) {
          const ang = Math.atan2(dv, du) + 0.24 * Math.sin(dM * 2.9 + mh * 0.027);
          const spurComb =
            Math.pow(0.5 + 0.5 * Math.cos(ang * 6.0 + mx * 0.0067 - mz * 0.0049), 1.6) * 0.66 +
            Math.pow(0.5 + 0.5 * Math.sin(ang * 9.0 - mx * 0.0113 + seed), 1.85) * 0.34;
          const spurProfile = smoothstep(0.48, 0.84, dM) * Math.pow(1 - smoothstep(0.82, 1.90, dM), 1.36);
          const spurLift = Math.min(34, mh * 0.145) * spurProfile * (0.38 + 0.94 * spurComb);

          const apronProfile = smoothstep(0.54, 0.88, dM) * Math.pow(1 - smoothstep(0.92, 2.28, dM), 1.52);
          const knollField =
            (0.5 + 0.5 * Math.sin(wx * 0.0165 + wz * 0.0135 + mx * 0.009)) *
            (0.5 + 0.5 * Math.cos(wx * 0.0122 - wz * 0.0182 - mz * 0.008));
          const apronLift = Math.min(17.5, mh * 0.072) * apronProfile * (0.46 + 0.90 * Math.pow(knollField, 1.2));

          const combined = spurLift + apronLift;
          if (combined > anchorFoothill) anchorFoothill = combined;
        }
      }
      const foothillRelief = anchorFoothill * (1 - calm * 0.94) * (1 - smoothstep(0.04, 0.52, hydro.carve));

      // 叠加临江观景小高地（如清溪县城西侧临江望江木塔小高地，顶坪微拱平顺以承托须弥座）
      let knollLift = 0;
      for (let k = 0; k < plainKnolls.length; k++) {
        const kn = plainKnolls[k];
        const dNorm = Math.hypot((wx - kn.x) / kn.rx, (wz - kn.z) / kn.rz);
        if (dNorm < 1.18) {
          const rawDist = Math.hypot(wx - kn.x, wz - kn.z);
          const dome = Math.pow(Math.max(0, 1 - dNorm * dNorm * 0.72), 1.58);
          const crownFlat = 1 - smoothstep(kn.crownR * 0.55, kn.crownR * 1.25, rawDist);
          const shaped = THREE.MathUtils.lerp(dome, 0.94 + 0.04 * Math.cos((rawDist / kn.crownR) * 1.4), crownFlat * 0.86);
          knollLift = Math.max(knollLift, kn.lift * shaped * smoothstep(0.24, 0.64, envelope));
        }
      }

      let landHeight = baseY + (effectiveMacro + effectiveLocal + piedmontLift + foothillRelief) * shoreSafe + knollLift;
      let specialRockTint = 0;
      const special = sampleRegionalSpecialTerrain(spec.id, wx, wz);
      const effectiveEnvelope = special?.forceEnvelope ? Math.max(envelope, special.forceEnvelope) : envelope;
      if (special) {
        const safeSpecial = special.blend * smoothstep(0.22, 0.62, effectiveEnvelope);
        landHeight = THREE.MathUtils.lerp(landHeight, special.targetY, safeSpecial);
        specialRockTint = special.rockTint * smoothstep(0.22, 0.62, effectiveEnvelope);
      }

      let y = THREE.MathUtils.lerp(-0.28, landHeight, effectiveEnvelope);

      // 内嵌差异化自然水系：双汊三角洲、斜贯曲江、或葫芦内湖与湖心小屿
      if (hydro.carve > 0 || hydro.levee > 0) {
        y = THREE.MathUtils.lerp(y + hydro.levee * envelope, -0.36, hydro.carve);
      }

      // 清溪大县城河网、云朔山城深澳峡湾与锦溪水城平江三纵三横水巷精雕开凿（直通浩荡大江主水体！）
      let countyBankTint = 0;
      if (i > 0 && i < divX && j > 0 && j < divZ) {
        const cw = isCountyPlain
          ? sampleCountyWaterways(wx, wz)
          : isYunshuoPlain
            ? sampleYunshuoWaterways(wx, wz)
            : isWaterCityPlain
              ? sampleWaterCityWaterways(wx, wz)
              : null;
        if (cw) {
          countyBankTint = cw.bankTint;
          if (cw.carve > 0) {
            y = THREE.MathUtils.lerp(y, cw.targetDepth, cw.carve);
          }
        }
      }

      // 确保近水面三角面严格倾斜，杜绝水平退化面及 coastGeometry 裁剪阈值边界退化狭片
      let rawY = y + (y < 0.48 ? (u * 0.0023 + v * 0.0017) : 0);
      for (const clipLvl of [0.35, 0.20, 0.05, -0.12]) {
        if (Math.abs(rawY - clipLvl) < 2.5e-4) {
          rawY = clipLvl + (rawY >= clipLvl ? 3e-4 : -3e-4);
        }
      }

      // 宋画缓丘与山脚余脉设色：水际沙汀赭黄 -> 谷底浓绿草甸 -> 冈脊暖翠坡陀 -> 山脚苍黛石绿与叠台青岩
      const patch = 0.5 + 0.3 * Math.sin(wx * 0.008 + wz * 0.007) + 0.2 * Math.cos(wx * 0.018 - wz * 0.014);
      const color = meadowLight.clone().lerp(meadowRich, patch * 0.65);
      color.lerp(hillCrownTint, clamp((effectiveLocal + knollLift + foothillRelief * 0.55) / 10.5, 0, 0.76));
      color.lerp(foothillOchre, clamp((foothillRelief - 3.5) / 26.0, 0, 0.34));
      color.lerp(piedmontJade, clamp(piedmontT * 0.58 + foothillRelief * 0.022 + knollLift * 0.025, 0, 0.78));
      if (specialRockTint > 0.01) {
        color.lerp(cliffSlate, clamp(specialRockTint, 0, 0.85));
      }
      const shoreTint = Math.max(1 - smoothstep(0.35, 1.55, y), Math.max(hydro.bankTint, countyBankTint) * 0.58);
      color.lerp(soilOchre, clamp(shoreTint * 0.82, 0, 0.88));

      positions.push(wx, rawY, wz);
      colors.push(color.r, color.g, color.b);
      uvs.push((u * rx) / 28, (v * rz) / 28);
    }
  }

  const strideX = divX + 1;
  for (let j = 0; j < divZ; j++) {
    for (let i = 0; i < divX; i++) {
      const a = j * strideX + i;
      const b = a + strideX;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geometry = coastGeometry(positions, colors, indices, uvs);
  const surfaceMesh = new THREE.Mesh(geometry, mats.earth);
  surfaceMesh.castShadow = true;
  surfaceMesh.receiveShadow = true;
  surfaceMesh.name = `alluvial-plain-${spec.id}`;
  parent.add(surfaceMesh);

  function heightAt(px, pz) {
    if (px < x - rx || px > x + rx || pz < z - rz || pz > z + rz) return coastHeight(-0.28);
    const gx = clamp(invAxis(px, xSegs), 0, divX);
    const gz = clamp(invAxis(pz, zSegs), 0, divZ);
    const ix = Math.min(divX - 1, Math.floor(gx));
    const iz = Math.min(divZ - 1, Math.floor(gz));
    const fx = gx - ix, fz = gz - iz;
    const a = (iz * strideX + ix) * 3;
    const down = a + strideX * 3;
    const h00 = positions[a + 1], h10 = positions[a + 4], h01 = positions[down + 1], h11 = positions[down + 4];
    return coastHeight(
      fx + fz <= 1
        ? h00 + fx * (h10 - h00) + fz * (h01 - h00)
        : h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11),
    );
  }
  const highest = positions.reduce((peak, val, idx) => (idx % 3 === 1 ? Math.max(peak, val) : peak), 0);

  const record = {
    mesh: surfaceMesh,
    heightAt,
    components: null,
    isAlluvialPlain: true,
    plainSpec: spec,
    x, z, rx, rz,
    min: [x - rx, -16, z - rz],
    max: [x + rx, highest + 1, z + rz],
  };
  colliders.push({ type: 'heightfield', min: record.min, max: record.max, heightAt });
  return record;
}

// ============================================================================
// 3. 宋式写实沧桑木栈埠头（逐块旧木横板、双纵梁、X 斜撑浸水桩、缠绳系船柱、竹编鱼篓与弯钩风灯）
// ============================================================================
let sharedPierTorusGeom = null;
let sharedPierTrapBodyGeom = null;
let sharedPierTrapConeGeom = null;
let sharedPierLanternCapGeom = null;

export function buildCompactTimberPier(root, shore, mats, { box, beam }) {
  if (!sharedPierTorusGeom) {
    sharedPierTorusGeom = new THREE.TorusGeometry(0.125, 0.024, 6, 12);
    sharedPierTorusGeom.rotateX(Math.PI * 0.5);
    sharedPierTrapBodyGeom = new THREE.CylinderGeometry(0.15, 0.21, 0.68, 8);
    sharedPierTrapBodyGeom.rotateZ(Math.PI * 0.5);
    sharedPierTrapConeGeom = new THREE.ConeGeometry(0.15, 0.26, 8);
    sharedPierTrapConeGeom.rotateZ(-Math.PI * 0.5);
    sharedPierLanternCapGeom = new THREE.ConeGeometry(0.24, 0.16, 6);
  }

  const dx = shore.waterX - shore.edgeX, dz = shore.waterZ - shore.edgeZ;
  const rawLen = Math.hypot(dx, dz) || 1;
  const dirX = dx / rawLen, dirZ = dz / rawLen;
  const sideX = -dirZ, sideZ = dirX;
  const pierLen = clamp(rawLen, 7.8, 11.8);
  const startX = shore.edgeX - dirX * 1.4, startZ = shore.edgeZ - dirZ * 1.4;
  const deckY = Math.max(1.22, Math.min(1.68, shore.edgeY + 0.22));
  const yaw = Math.atan2(dirX, dirZ);

  const group = new THREE.Group();
  group.name = 'song-timber-pier';
  group.position.set(startX + dirX * (pierLen * 0.5), deckY, startZ + dirZ * (pierLen * 0.5));
  group.rotation.y = yaw;
  root.add(group);

  const timberMat = mats.timber ?? mats.wood;
  const ropeMat = mats.thatch ?? mats.woodLight;
  const wetBandMat = mats.foliage ?? mats.darkWood;

  // 下方暗色承重底衬 + 两侧粗厚纵梁（waling beams）与横梁枕木
  box(group, [2.16, 0.10, pierLen - 0.18], [0, -0.06, 0], mats.darkWood);
  box(group, [0.18, 0.28, pierLen], [-1.06, -0.08, 0], mats.darkWood);
  box(group, [0.18, 0.28, pierLen], [1.06, -0.08, 0], mats.darkWood);

  // 逐块沧桑风化横向木踏板（宽窄错落、微倾包浆、留出真实板缝阴影）
  const plankCount = Math.max(14, Math.round(pierLen / 0.48));
  const plankPitch = pierLen / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const zLocal = -pierLen * 0.5 + (p + 0.5) * plankPitch;
    const h1 = hash(p * 3 + 1, Math.round(shore.edgeX));
    const h2 = hash(p * 5 + 2, Math.round(shore.edgeZ));
    const boardW = 2.38 + (h1 - 0.5) * 0.14;
    const boardD = plankPitch * (0.83 + h2 * 0.09);
    const boardH = 0.075 + (p % 3) * 0.012;
    const plankMat = p % 3 === 0 ? mats.wood : (p % 5 === 1 ? timberMat : mats.woodLight);
    const plank = box(
      group,
      [boardW, boardH, boardD],
      [(h2 - 0.5) * 0.05, boardH * 0.5 - 0.01, zLocal],
      plankMat,
    );
    plank.rotation.y = (h1 - 0.5) * 0.032;
    plank.rotation.z = (h2 - 0.5) * 0.014;
  }

  // 岸头青石条阶衔接块（贴地稳固不悬空）
  const stepDrop = Math.max(0.28, deckY - shore.edgeY + 0.26);
  box(group, [2.52, stepDrop, 1.65], [0, -stepDrop * 0.5 + 0.03, -pierLen * 0.5 + 0.52], mats.rock);
  box(group, [2.68, stepDrop * 0.55, 0.85], [0, -stepDrop * 0.72 + 0.03, -pierLen * 0.5 - 0.18], mats.rock);

  // 三排深入水底的沧桑圆木桩 + 水位潮湿青苔箍带 + 排架 X 斜撑 + 缠绳系船木桩
  const pileFracs = [-0.28, 0.10, 0.45];
  for (let idx = 0; idx < pileFracs.length; idx++) {
    const frac = pileFracs[idx];
    const zLocal = frac * pierLen;
    const isHead = idx === pileFracs.length - 1;
    const postTop = isHead ? 0.78 : 0.12;
    // 横向枕梁
    beam(group, [-1.18, -0.16, zLocal], [1.18, -0.16, zLocal], 0.085, timberMat, 6);
    for (const sx of [-1.04, 1.04]) {
      beam(group, [sx, -deckY - 1.35, zLocal], [sx, postTop, zLocal], isHead ? 0.115 : 0.098, mats.darkWood, 7);
      // 水面浸湿深色水草箍带（y ≈ 0 水线附近）
      if (frac > -0.1) {
        beam(group, [sx, -deckY - 0.22, zLocal], [sx, -deckY + 0.24, zLocal], isHead ? 0.128 : 0.11, wetBandMat, 7);
      }
      // 埠头系船桩缠绕三圈粗麻缆绳
      if (isHead) {
        for (let r = 0; r < 3; r++) {
          const coil = new THREE.Mesh(sharedPierTorusGeom, ropeMat);
          coil.position.set(sx, 0.36 + r * 0.055, zLocal);
          coil.rotation.z = (r - 1) * 0.08;
          coil.castShadow = true;
          group.add(coil);
        }
      }
    }
    // 水下木排架 X 形斜撑
    if (frac > -0.05) {
      beam(group, [-1.02, -0.18, zLocal], [1.02, -deckY + 0.12, zLocal], 0.052, timberMat, 5);
      beam(group, [1.02, -0.18, zLocal], [-1.02, -deckY + 0.12, zLocal], 0.052, timberMat, 5);
    }
  }

  // 埠头板面叠放竹编鱼篓（Eel / Fish Traps）与捆扎芦柴束
  for (let t = 0; t < 2; t++) {
    const ty = 0.19 + t * 0.29;
    const tx = -0.66 + t * 0.08;
    const tz = pierLen * 0.18 - t * 0.12;
    const trap = new THREE.Mesh(sharedPierTrapBodyGeom, ropeMat);
    trap.position.set(tx, ty, tz);
    trap.rotation.y = 0.22 - t * 0.35;
    trap.castShadow = true;
    group.add(trap);
    const snout = new THREE.Mesh(sharedPierTrapConeGeom, mats.wood);
    snout.position.set(tx + 0.38, ty, tz + (t === 0 ? 0.08 : -0.06));
    snout.rotation.y = 0.22 - t * 0.35;
    group.add(snout);
  }

  // 埠头弯钩铁臂暖光风灯（Swan-neck Pier Lantern）
  const lx = 0.98, lz = pierLen * 0.34;
  beam(group, [lx, 0.02, lz], [lx, 1.62, lz], 0.052, mats.darkWood, 6);
  beam(group, [lx, 1.58, lz], [lx - 0.18, 1.84, lz + 0.16], 0.028, mats.slate ?? mats.darkWood, 5);
  beam(group, [lx - 0.18, 1.84, lz + 0.16], [lx - 0.34, 1.72, lz + 0.28], 0.024, mats.slate ?? mats.darkWood, 5);
  box(group, [0.24, 0.32, 0.24], [lx - 0.34, 1.50, lz + 0.28], mats.window);
  const lCap = new THREE.Mesh(sharedPierLanternCapGeom, mats.darkWood);
  lCap.position.set(lx - 0.34, 1.70, lz + 0.28);
  group.add(lCap);

  return {
    endX: startX + dirX * pierLen,
    endZ: startZ + dirZ * pierLen,
    deckY,
    yaw,
    sideX,
    sideZ,
  };
}

// ============================================================================
// 4. 三维立体青翠秧苗丛实例化系统 + 江南成片阡陌镜面水田带（新插翠秧 / 青禾盈畴 / 春水明镜 + 草垛守田寮）
// ============================================================================
let cachedRiceSeedlingGeom = null;
export function getRiceSeedlingGeometry() {
  if (cachedRiceSeedlingGeom) return cachedRiceSeedlingGeom;

  const positions = [], colors = [], indices = [];
  const rootColor = [0.42, 0.60, 0.34];
  const midColor = [0.82, 0.98, 0.64];
  const tipColor = [1.10, 1.16, 0.74];

  const addRiceBlade = (yaw, height, reach, width) => {
    const base = positions.length / 3;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const sideX = -sy * width * 0.5, sideZ = cy * width * 0.5;
    const midReach = reach * 0.44, midY = height * 0.68;
    const tipY = height * 0.94;

    // 0: 入水茎基, 1/2: 舒展中叶腹, 3: 微垂嫩叶尖（每叶仅 2 个三角面，七叶共 14 面，立体饱满且极轻量）
    positions.push(
      cy * 0.015, -0.045, sy * 0.015,
      cy * midReach - sideX, midY, sy * midReach - sideZ,
      cy * midReach + sideX, midY, sy * midReach + sideZ,
      cy * reach, tipY, sy * reach,
    );
    colors.push(
      ...rootColor,
      ...midColor,
      ...midColor,
      ...tipColor,
    );
    indices.push(base + 0, base + 1, base + 3, base + 0, base + 3, base + 2);
  };

  // 中央拔节主心叶 + 外圈六叶放射披拂青秧
  addRiceBlade(0.35, 0.52, 0.09, 0.048);
  for (let b = 0; b < 6; b++) {
    const yaw = (b / 6) * TAU + (b % 2 ? 0.19 : -0.14);
    const h = 0.38 + (b % 3) * 0.045;
    const reach = 0.23 + ((b + 1) % 3) * 0.038;
    addRiceBlade(yaw, h, reach, 0.052);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  cachedRiceSeedlingGeom = geom;
  return geom;
}

const seedlingMaterialCache = new WeakMap();
function getRiceSeedlingMaterial(timeUniform) {
  const keyObj = timeUniform || getRiceSeedlingGeometry();
  if (seedlingMaterialCache.has(keyObj)) return seedlingMaterialCache.get(keyObj);
  const mat = createCropWindTSLMaterial(timeUniform, {
    ampX: 0.095,
    ampZ: 0.068,
    minY: 0.0,
    maxY: 0.85,
    roughness: 0.78,
  });
  seedlingMaterialCache.set(keyObj, mat);
  return mat;
}

export function createRiceSeedlingInstancedMesh(parent, placements, timeUniform = null) {
  if (!placements || placements.length === 0) return null;
  const geom = getRiceSeedlingGeometry();
  const mat = getRiceSeedlingMaterial(timeUniform);
  const inst = new THREE.InstancedMesh(geom, mat, placements.length);
  inst.name = 'rice-seedling-instances';
  inst.castShadow = false;
  inst.receiveShadow = true;
  const dummyMat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();

  for (let i = 0; i < placements.length; i++) {
    const [x, y, z, sxz, sy, yaw, hex, jitterL] = placements[i];
    pos.set(x, y, z);
    quat.setFromAxisAngle(yAxis, yaw);
    scl.set(sxz, sy, sxz);
    dummyMat.compose(pos, quat, scl);
    inst.setMatrixAt(i, dummyMat);
    color.setHex(hex).offsetHSL(0, 0, jitterL);
    inst.setColorAt(i, color);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  parent.add(inst);
  return inst;
}

export function addRusticHaystack(parent, x, z, scale, mats, groundAt, { beam }) {
  const g = groundAt(x, z);
  if (g < 0.85) return false;
  const strawLight = mats.thatch;
  const strawDark = mats.thatchDark ?? mats.thatch;
  const poleMat = mats.timber ?? mats.wood;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92 * scale, 1.16 * scale, 1.24 * scale, 9), strawLight);
  base.position.set(x, g + 0.62 * scale, z);
  base.castShadow = true;
  base.receiveShadow = true;
  parent.add(base);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.26 * scale, 1.32 * scale, 9), strawDark);
  cap.position.set(x, g + 1.88 * scale, z);
  cap.castShadow = true;
  cap.receiveShadow = true;
  parent.add(cap);
  beam(parent, [x, g, z], [x, g + 2.76 * scale, z], 0.052 * scale, poleMat, 5);
  return true;
}

export function addBambooFence(parent, x0, z0, x1, z1, mats, groundAt, { beam }) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 1.8 || len > 24) return false;
  const g0 = groundAt(x0, z0), g1 = groundAt(x1, z1), gm = groundAt((x0 + x1) * 0.5, (z0 + z1) * 0.5);
  if (Math.min(g0, g1, gm) < 0.85 || Math.max(g0, g1, gm) - Math.min(g0, g1, gm) > 0.85) return false;
  const posts = Math.max(3, Math.round(len / 1.15));
  const stakeMat = mats.reed ?? mats.woodLight;
  const railMat = mats.woodLight;
  let prevA = null, prevB = null;
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const px = THREE.MathUtils.lerp(x0, x1, t);
    const pz = THREE.MathUtils.lerp(z0, z1, t);
    const gy = groundAt(px, pz);
    beam(parent, [px, gy - 0.06, pz], [px, gy + 0.92, pz], 0.032, stakeMat, 5);
    const curA = [px, gy + 0.36, pz], curB = [px, gy + 0.74, pz];
    if (prevA) {
      beam(parent, prevA, curA, 0.025, railMat, 5);
      beam(parent, prevB, curB, 0.025, railMat, 5);
    }
    prevA = curA;
    prevB = curB;
  }
  return true;
}

let cachedOrganicBundMat = null;
function getOrganicBundMaterial() {
  if (!cachedOrganicBundMat) {
    cachedOrganicBundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.01,
    });
    cachedOrganicBundMat.userData.noCastShadow = true;
  }
  return cachedOrganicBundMat;
}

const cachedCanalMats = new WeakMap();
function getSharedCanalMaterial(timeUniform) {
  const key = timeUniform || cachedOrganicBundMat || {};
  if (timeUniform && cachedCanalMats.has(timeUniform)) return cachedCanalMats.get(timeUniform);
  const mat = createIrrigationCanalMaterial(timeUniform ?? { value: 0 });
  if (timeUniform) cachedCanalMats.set(timeUniform, mat);
  return mat;
}

// 构造圆弧覆草泥埂连续网格（外侧缓坡青草护坡自然融入平坝草甸，内侧湿泥入水，埂顶覆草微拱，0 方盒子水泥墙！）
function appendSculptedBundRibbon(bundAcc, pts, {
  hasNegPaddy = false,
  hasPosPaddy = false,
  negWaterY = 0,
  posWaterY = 0,
  crownBaseY = 1,
  crownWidth = 0.28,
  groundAt,
  seed = 1,
}) {
  if (!pts || pts.length < 2) return;
  const { pos, col, idx } = bundAcc;
  const cMeadow = new THREE.Color(0x4a6f3d);
  const cMossSlope = new THREE.Color(0x556c3b);
  const cWetMud = new THREE.Color(0x463f2a);
  const cLoamCrown = new THREE.Color(0x696541);
  const cGrassCrown = new THREE.Color(0x53733c);
  const cTmp = new THREE.Color();

  // 首尾微微外延并压低收圆，确保鱼鳞三岔口柔和咬合无折角裂口
  const extPts = [];
  {
    const d0x = pts[1][0] - pts[0][0], d0z = pts[1][1] - pts[0][1];
    const l0 = Math.hypot(d0x, d0z) || 1;
    extPts.push([pts[0][0] - (d0x / l0) * 0.26, pts[0][1] - (d0z / l0) * 0.26, true]);
    for (let i = 0; i < pts.length; i++) extPts.push([pts[i][0], pts[i][1], false]);
    const n = pts.length - 1;
    const d1x = pts[n][0] - pts[n - 1][0], d1z = pts[n][1] - pts[n - 1][1];
    const l1 = Math.hypot(d1x, d1z) || 1;
    extPts.push([pts[n][0] + (d1x / l1) * 0.26, pts[n][1] + (d1z / l1) * 0.26, true]);
  }

  const baseVert = pos.length / 3;
  const ringCount = 7;
  for (let i = 0; i < extPts.length; i++) {
    const [px, pz, isCap] = extPts[i];
    const prev = extPts[Math.max(0, i - 1)];
    const next = extPts[Math.min(extPts.length - 1, i + 1)];
    let tx = next[0] - prev[0], tz = next[1] - prev[1];
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen; tz /= tLen;
    const nx = -tz, nz = tx;

    const wobble = (hash(Math.round(px * 2) + seed, Math.round(pz * 2)) - 0.5);
    const capDrop = isCap ? -0.045 : 0;
    const crownY = crownBaseY + 0.088 + wobble * 0.018 + capDrop;
    const shoulderDrop = 0.024;

    // -n 侧（左侧）：若邻接水田则作湿泥缓趾入水；若面向外侧草甸则作 1.0~1.8m 覆草缓坡泥塍融入原野！
    const gNegProbe = groundAt(px - nx * 1.15, pz - nz * 1.15);
    const negSkirtW = hasNegPaddy
      ? 0.44
      : clamp(0.88 + Math.max(0, crownY - gNegProbe) * 1.45, 0.88, 1.92);
    const gNegToe = groundAt(px - nx * negSkirtW, pz - nz * negSkirtW);
    const negToeY = hasNegPaddy ? (negWaterY - 0.11) : (Math.min(gNegToe, crownY - 0.08) - 0.12);
    const negMidW = hasNegPaddy ? (crownWidth + 0.09) : (crownWidth + (negSkirtW - crownWidth) * 0.46);
    const negMidY = hasNegPaddy ? (negWaterY + 0.016) : THREE.MathUtils.lerp(crownY - shoulderDrop, negToeY + 0.10, 0.48);

    // +n 侧（右侧）同理
    const gPosProbe = groundAt(px + nx * 1.15, pz + nz * 1.15);
    const posSkirtW = hasPosPaddy
      ? 0.44
      : clamp(0.88 + Math.max(0, crownY - gPosProbe) * 1.45, 0.88, 1.92);
    const gPosToe = groundAt(px + nx * posSkirtW, pz + nz * posSkirtW);
    const posToeY = hasPosPaddy ? (posWaterY - 0.11) : (Math.min(gPosToe, crownY - 0.08) - 0.12);
    const posMidW = hasPosPaddy ? (crownWidth + 0.09) : (crownWidth + (posSkirtW - crownWidth) * 0.46);
    const posMidY = hasPosPaddy ? (posWaterY + 0.016) : THREE.MathUtils.lerp(crownY - shoulderDrop, posToeY + 0.10, 0.48);

    const cw = crownWidth * (isCap ? 0.68 : (1 + wobble * 0.12));
    const grassMix = clamp(0.45 + 0.45 * Math.sin(px * 0.27 - pz * 0.21 + seed), 0.12, 0.88);

    const profile = [
      [-negSkirtW, negToeY, hasNegPaddy ? cWetMud : cMeadow],
      [-negMidW, negMidY, hasNegPaddy ? cWetMud : cMossSlope],
      [-cw, crownY - shoulderDrop, cTmp.copy(cLoamCrown).lerp(cGrassCrown, grassMix * 0.65).clone()],
      [0, crownY, cTmp.copy(cLoamCrown).lerp(cGrassCrown, grassMix).clone()],
      [cw, crownY - shoulderDrop, cTmp.copy(cLoamCrown).lerp(cGrassCrown, grassMix * 0.65).clone()],
      [posMidW, posMidY, hasPosPaddy ? cWetMud : cMossSlope],
      [posSkirtW, posToeY, hasPosPaddy ? cWetMud : cMeadow],
    ];

    for (let k = 0; k < ringCount; k++) {
      const [off, py, c] = profile[k];
      pos.push(px + nx * off, py, pz + nz * off);
      col.push(c.r, c.g, c.b);
    }
    if (i > 0) {
      const r0 = baseVert + (i - 1) * ringCount;
      const r1 = baseVert + i * ringCount;
      for (let k = 0; k < ringCount - 1; k++) {
        idx.push(r0 + k, r1 + k, r0 + k + 1);
        idx.push(r0 + k + 1, r1 + k, r1 + k + 1);
      }
    }
  }
}

// 构造田间引水/灌排活水沟渠（逐站加密 <= 2.0m 采样两岸与沟心包络高程，两岸圆润青草泥堤与活水沟面严格随坡贴地，100% 根除悬空尖刺三角面与草坡吞水！）
function appendFlowingDitchChannel(canalAcc, bundAcc, spinePts, {
  waterWidth = 1.42,
  groundAt,
  fixedWaterY = null,
  seed = 1,
}) {
  if (!spinePts || spinePts.length < 2) return;

  // 1) 将沟渠折线按 <= 1.85m 加密采样，按连续干燥地面分段，严防沟渠悬空飞渡水湾/湖海或切入凸起坡脊
  const fullDensePts = [spinePts[0]];
  for (let i = 1; i < spinePts.length; i++) {
    const a = spinePts[i - 1], b = spinePts[i];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (segLen > 14) continue;
    const steps = Math.max(1, Math.ceil(segLen / 1.85));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      fullDensePts.push([
        THREE.MathUtils.lerp(a[0], b[0], t),
        THREE.MathUtils.lerp(a[1], b[1], t),
      ]);
    }
  }

  const hw = waterWidth * 0.5;
  const dryRuns = [];
  let activeRun = [];
  for (let i = 0; i < fullDensePts.length; i++) {
    const [px, pz] = fullDensePts[i];
    const prev = fullDensePts[Math.max(0, i - 1)];
    const next = fullDensePts[Math.min(fullDensePts.length - 1, i + 1)];
    const jump = i > 0 ? Math.hypot(px - fullDensePts[i - 1][0], pz - fullDensePts[i - 1][1]) : 0;
    let tx = next[0] - prev[0], tz = next[1] - prev[1];
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen; tz /= tLen;
    const nx = -tz, nz = tx;
    const gMid = groundAt(px, pz);
    const gSideMin = Math.min(
      groundAt(px - nx * (hw + 0.45), pz - nz * (hw + 0.45)),
      groundAt(px + nx * (hw + 0.45), pz + nz * (hw + 0.45)),
    );
    const dryOk = fixedWaterY !== null ? gMid >= 0.08 : (gMid >= 0.16 && gSideMin >= 0.02);
    if (!dryOk || jump > 6.5) {
      if (activeRun.length >= 2) dryRuns.push(activeRun);
      activeRun = dryOk ? [[px, pz]] : [];
    } else {
      activeRun.push([px, pz]);
    }
  }
  if (activeRun.length >= 2) dryRuns.push(activeRun);
  if (dryRuns.length === 0) return;

  const cMeadow = new THREE.Color(0x4a6f3d);
  const cMossSlope = new THREE.Color(0x556c3b);
  const cWetMud = new THREE.Color(0x463f2a);
  const cLoamCrown = new THREE.Color(0x696541);
  const cGrassCrown = new THREE.Color(0x53733c);
  const cTmp = new THREE.Color();
  const ringCount = 5;

  const emitDryRun = densePts => {
    const baseVert = canalAcc.pos.length / 3;
    const bundLeftBase = bundAcc.pos.length / 3;
    const rawWy = new Float64Array(densePts.length);
    const normals = [];
    for (let i = 0; i < densePts.length; i++) {
      const [px, pz] = densePts[i];
      const prev = densePts[Math.max(0, i - 1)];
      const next = densePts[Math.min(densePts.length - 1, i + 1)];
      let tx = next[0] - prev[0], tz = next[1] - prev[1];
      const tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen; tz /= tLen;
      const nx = -tz, nz = tx;
      normals.push([nx, nz]);

      const gMid = groundAt(px, pz);
      const gL = groundAt(px - nx * (hw + 0.32), pz - nz * (hw + 0.32));
      const gR = groundAt(px + nx * (hw + 0.32), pz + nz * (hw + 0.32));
      const envG = Math.max(gMid, Math.min(gMid + 0.34, Math.max(gL, gR)));
      rawWy[i] = fixedWaterY !== null
        ? Math.max(envG + 0.05, fixedWaterY)
        : Math.max(0.28, envG + 0.085);
    }

    const smoothWy = new Float64Array(densePts.length);
    for (let i = 0; i < densePts.length; i++) {
      const yPrev = rawWy[Math.max(0, i - 1)];
      const yNext = rawWy[Math.min(densePts.length - 1, i + 1)];
      smoothWy[i] = Math.max(rawWy[i], yPrev * 0.22 + rawWy[i] * 0.56 + yNext * 0.22);
    }

    for (let i = 0; i < densePts.length; i++) {
      const [px, pz] = densePts[i];
      const [nx, nz] = normals[i];
      const wy = smoothWy[i];

      const offs = [-hw - 0.18, -hw * 0.55, hw * 0.55, hw + 0.18];
      const depths = [0.0, 1.0, 1.0, 0.0];
      for (let k = 0; k < 4; k++) {
        canalAcc.pos.push(px + nx * offs[k], wy, pz + nz * offs[k]);
        canalAcc.col.push(0.5, depths[k], 0.5);
      }
      if (i > 0) {
        const r0 = baseVert + (i - 1) * 4;
        const r1 = baseVert + i * 4;
        for (let k = 0; k < 3; k++) {
          canalAcc.idx.push(r0 + k, r1 + k, r0 + k + 1);
          canalAcc.idx.push(r0 + k + 1, r1 + k, r1 + k + 1);
        }
      }

      const grassMix = clamp(0.45 + 0.45 * Math.sin(px * 0.27 - pz * 0.21 + seed), 0.15, 0.86);
      const crownCol = cTmp.copy(cLoamCrown).lerp(cGrassCrown, grassMix).clone();
      const lCx = px - nx * (hw + 0.36), lCz = pz - nz * (hw + 0.36);
      const gOutL = groundAt(px - nx * (hw + 1.25), pz - nz * (hw + 1.25));
      const lCrownY = wy + 0.11;
      const lOuterToeY = clamp(Math.min(gOutL, lCrownY - 0.06) - 0.14, lCrownY - 1.35, lCrownY - 0.08);
      const leftProf = [
        [-0.92, lOuterToeY, cMeadow],
        [-0.45, THREE.MathUtils.lerp(lCrownY, lOuterToeY, 0.46), cMossSlope],
        [0.0, lCrownY, crownCol],
        [0.22, wy + 0.02, cWetMud],
        [0.34, wy - 0.12, cWetMud],
      ];
      for (let k = 0; k < ringCount; k++) {
        const [off, py, c] = leftProf[k];
        bundAcc.pos.push(lCx + nx * off, py, lCz + nz * off);
        bundAcc.col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 1; i < densePts.length; i++) {
      const r0 = bundLeftBase + (i - 1) * ringCount;
      const r1 = bundLeftBase + i * ringCount;
      for (let k = 0; k < ringCount - 1; k++) {
        bundAcc.idx.push(r0 + k, r1 + k, r0 + k + 1);
        bundAcc.idx.push(r0 + k + 1, r1 + k, r1 + k + 1);
      }
    }

    const bundRightBase = bundAcc.pos.length / 3;
    for (let i = 0; i < densePts.length; i++) {
      const [px, pz] = densePts[i];
      const [nx, nz] = normals[i];
      const wy = smoothWy[i];
      const grassMix = clamp(0.45 + 0.45 * Math.sin(px * 0.23 + pz * 0.19 + seed), 0.15, 0.86);
      const crownCol = cTmp.copy(cLoamCrown).lerp(cGrassCrown, grassMix).clone();
      const rCx = px + nx * (hw + 0.36), rCz = pz + nz * (hw + 0.36);
      const gOutR = groundAt(px + nx * (hw + 1.25), pz + nz * (hw + 1.25));
      const rCrownY = wy + 0.11;
      const rOuterToeY = clamp(Math.min(gOutR, rCrownY - 0.06) - 0.14, rCrownY - 1.35, rCrownY - 0.08);
      const rightProf = [
        [-0.34, wy - 0.12, cWetMud],
        [-0.22, wy + 0.02, cWetMud],
        [0.0, rCrownY, crownCol],
        [0.45, THREE.MathUtils.lerp(rCrownY, rOuterToeY, 0.46), cMossSlope],
        [0.92, rOuterToeY, cMeadow],
      ];
      for (let k = 0; k < ringCount; k++) {
        const [off, py, c] = rightProf[k];
        bundAcc.pos.push(rCx + nx * off, py, rCz + nz * off);
        bundAcc.col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 1; i < densePts.length; i++) {
      const r0 = bundRightBase + (i - 1) * ringCount;
      const r1 = bundRightBase + i * ringCount;
      for (let k = 0; k < ringCount - 1; k++) {
        bundAcc.idx.push(r0 + k, r1 + k, r0 + k + 1);
        bundAcc.idx.push(r0 + k + 1, r1 + k, r1 + k + 1);
      }
    }
  };

  for (const runPts of dryRuns) emitDryRun(runPts);
}

// 建造宋代《王祯农书》临江提水竹木大筒车 + 架空接水木枧槽 + 岸上接水石陂池
function buildRiverScoopWaterwheel(root, {
  wheelX, wheelZ, bankX, bankZ, mats, groundAt, canalMat, builders: { box, beam },
}) {
  const grp = new THREE.Group();
  grp.name = 'river-irrigation-waterwheel';
  root.add(grp);

  const timberMat = mats.timber ?? mats.darkWood;
  const bambooMat = mats.bamboo ?? mats.wood ?? timberMat;
  const stoneMat = mats.stone ?? mats.rock ?? timberMat;

  const dx = bankX - wheelX, dz = bankZ - wheelZ;
  const span = Math.hypot(dx, dz) || 1;
  const dirX = dx / span, dirZ = dz / span;
  const yaw = Math.atan2(dirX, dirZ); // +Z 指向岸上接水池

  // 1) 河床隐伏条石沉桩础脚（严格沉没水面 y <= -0.22m 之下，杜绝方盒子石台突出水面）+ 杉木排架双人字斜撑直插水底
  const riverBedY = Math.min(-0.48, groundAt(wheelX, wheelZ));
  const submergedFootTop = Math.min(-0.22, riverBedY + 0.24);
  const footH = Math.max(0.55, submergedFootTop - (riverBedY - 0.40));
  const footBaseY = riverBedY - 0.16;

  // 2) 静态双排杉木水车架（直接入水底石桩） + 独立旋转 wheelSpinner（直径 4.1m 十二辐竹筒大水车）
  const wheelR = 2.05;
  const axleY = 2.02; // 轮底 y = -0.03m 真实浸入江水提水！
  const wheelRig = new THREE.Group();
  wheelRig.position.set(wheelX, 0, wheelZ);
  wheelRig.rotation.y = yaw;
  grp.add(wheelRig);

  for (const lx of [-0.56, 0.56]) {
    for (const lz of [-1.22, 1.22]) {
      const foot = box(wheelRig, [0.36, footH, 0.36], [lx, submergedFootTop - footH * 0.5, lz], stoneMat);
      foot.castShadow = false;
    }
    beam(wheelRig, [lx, footBaseY, -1.22], [lx, axleY + 0.24, 0], 0.088, timberMat, 6);
    beam(wheelRig, [lx, footBaseY, 1.22], [lx, axleY + 0.24, 0], 0.088, timberMat, 6);
    beam(wheelRig, [lx, 0.92, -0.78], [lx, 0.92, 0.78], 0.062, timberMat, 5);
    beam(wheelRig, [lx, -0.26, -1.06], [lx, -0.26, 1.06], 0.058, timberMat, 5);
  }
  beam(wheelRig, [-0.80, axleY, 0], [0.80, axleY, 0], 0.095, timberMat, 8);

  const wheelSpinner = new THREE.Group();
  wheelSpinner.name = 'river-scoop-wheel-spinner';
  wheelSpinner.position.set(0, axleY, 0);
  wheelSpinner.rotation.x = hash(Math.round(wheelX), Math.round(wheelZ)) * TAU;
  wheelSpinner.userData.noConsolidate = true;
  wheelRig.add(wheelSpinner);

  for (const rimX of [-0.34, 0.34]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.055, 6, 20), timberMat);
    rim.rotation.y = Math.PI * 0.5;
    rim.position.set(rimX, 0, 0);
    wheelSpinner.add(rim);
  }
  const spokeCount = 12;
  for (let s = 0; s < spokeCount; s++) {
    const a = (s / spokeCount) * TAU;
    const cy = Math.sin(a) * wheelR;
    const cz = Math.cos(a) * wheelR;
    for (const rimX of [-0.34, 0.34]) {
      beam(wheelSpinner, [rimX, 0, 0], [rimX, cy, cz], 0.035, timberMat, 4);
    }
    // 受水竹叶刮板 + 斜缚提水竹筒
    const paddle = box(wheelSpinner, [0.66, 0.04, 0.32], [0, cy, cz], bambooMat);
    paddle.rotation.x = -a;
    const tube = beam(
      wheelSpinner,
      [-0.32, cy + Math.cos(a) * 0.14, cz - Math.sin(a) * 0.14],
      [0.32, cy - Math.cos(a) * 0.14, cz + Math.sin(a) * 0.14],
      0.052,
      bambooMat,
      6,
    );
    tube.castShadow = false;
  }
  (groundAt.scoopWaterwheels ??= []).push({
    spinner: wheelSpinner,
    x: wheelX,
    z: wheelZ,
    speed: 0.66 + hash(Math.round(wheelZ), Math.round(wheelX)) * 0.28,
  });

  // 3) 岸上条石接水陂池（升级原生 WebGPU TSL 同心涟漪活水面与沸腾落水飞沫！）
  const bankG = Math.max(0.45, groundAt(bankX, bankZ));
  const basinTopY = bankG + 0.26;
  const basin = box(grp, [2.7, basinTopY + 0.55, 2.7], [bankX, (basinTopY - 0.55) * 0.5, bankZ], stoneMat);
  basin.rotation.y = yaw;
  const scoopBasinMat = createWaterwheelStreamTSLMaterial({ mode: 'basin', speed: 2.35, repeatAlong: 2.6 });
  const scoopChuteMat = createWaterwheelStreamTSLMaterial({ mode: 'chute', speed: 2.75, flowAxis: 'v', flowSign: 1, repeatAlong: 3.4 });
  const scoopCascadeMat = createWaterwheelStreamTSLMaterial({ mode: 'cascade', speed: 3.7, repeatAlong: 3.2 });
  const scoopSplashMat = createWaterwheelFoamRingTSLMaterial({ isRiverChurn: false });
  const poolPane = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.05, 10, 10), scoopBasinMat);
  poolPane.rotation.order = 'YXZ';
  poolPane.rotation.y = yaw;
  poolPane.rotation.x = -Math.PI * 0.5;
  poolPane.position.set(bankX, basinTopY + 0.03, bankZ);
  poolPane.castShadow = false;
  poolPane.receiveShadow = true;
  poolPane.userData.noConsolidate = true;
  grp.add(poolPane);

  // 4) 高架木枧引水槽（自筒车顶部接水槽斜向引流注入岸上石陂池，槽内 TSL 顺坡奔流 + 槽口飞瀑 + 涟漪！）
  const startX = wheelX + dirX * 0.72, startZ = wheelZ + dirZ * 0.72;
  const startY = axleY + wheelR * 0.76;
  const endX = bankX - dirX * 0.65, endZ = bankZ - dirZ * 0.65;
  const endY = basinTopY + 0.34;
  beam(grp, [startX - dirZ * 0.24, startY, startZ + dirX * 0.24], [endX - dirZ * 0.24, endY, endZ + dirX * 0.24], 0.065, timberMat, 5);
  beam(grp, [startX + dirZ * 0.24, startY, startZ - dirX * 0.24], [endX + dirZ * 0.24, endY, endZ - dirX * 0.24], 0.065, timberMat, 5);
  beam(grp, [startX, startY - 0.05, startZ], [endX, endY - 0.05, endZ], 0.14, bambooMat, 5);
  // 槽内流动水带（使用 YXZ 欧拉序确保沿 yaw 航向精准下斜贴合枧槽内底，绝不水平横伸！）
  const troughHoriz = Math.hypot(endX - startX, endZ - startZ);
  const troughLen = Math.hypot(troughHoriz, startY - endY);
  const troughWaterGrp = new THREE.Group();
  troughWaterGrp.rotation.order = 'YXZ';
  troughWaterGrp.position.set((startX + endX) * 0.5, (startY + endY) * 0.5 + 0.04, (startZ + endZ) * 0.5);
  troughWaterGrp.rotation.y = yaw;
  troughWaterGrp.rotation.x = Math.atan2(startY - endY, Math.max(0.4, troughHoriz));
  const troughStream = new THREE.Mesh(new THREE.PlaneGeometry(0.36, Math.max(0.5, troughLen - 0.08), 4, 16), scoopChuteMat);
  troughStream.rotation.x = -Math.PI * 0.5;
  troughStream.rotation.z = Math.PI; // 使 uv.y=0 对应 -Z(水车端)，uv.y=1 对应 +Z(岸池端)
  troughStream.castShadow = false;
  troughStream.userData.noConsolidate = true;
  troughWaterGrp.add(troughStream);
  grp.add(troughWaterGrp);
  // 枧槽木排架支柱与槽口飞瀑落水柱
  for (const f of [0.28, 0.68]) {
    const px = THREE.MathUtils.lerp(startX, endX, f);
    const pz = THREE.MathUtils.lerp(startZ, endZ, f);
    const py = THREE.MathUtils.lerp(startY, endY, f);
    const pg = Math.min(py - 0.5, groundAt(px, pz));
    for (const s of [-0.24, 0.24]) {
      beam(grp, [px + dirZ * s, pg - 0.25, pz - dirX * s], [px + dirZ * s, py, pz - dirX * s], 0.06, timberMat, 5);
    }
  }
  const scoopDropH = Math.max(0.38, endY - basinTopY);
  const scoopSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.18, scoopDropH, 10, 6, true), scoopCascadeMat);
  scoopSpout.position.set((endX + bankX) * 0.5, basinTopY + scoopDropH * 0.5, (endZ + bankZ) * 0.5);
  scoopSpout.userData.noConsolidate = true;
  grp.add(scoopSpout);
  const scoopSplash = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), scoopSplashMat);
  scoopSplash.rotation.x = -Math.PI * 0.5;
  scoopSplash.position.set((endX + bankX) * 0.5, basinTopY + 0.05, (endZ + bankZ) * 0.5);
  scoopSplash.userData.noConsolidate = true;
  grp.add(scoopSplash);
}

export function buildPaddyMosaicBelt(root, {
  cx, cz, rx = 56, rz = 38, angle = 0, seed = 1,
  paddyMaterial, bundMat, mats, groundAt, buildings,
  timeUniform = null,
  builders: { box, beam, roof, ribbon = null },
}) {
  // 空间索引现有房舍及庭院外围折角包络，精准阻止水田田格/水沟切入任何已建宅院与篱笆小院
  const BLD_CELL = 32;
  const bldBuckets = new Map();
  const bldBoxes = [];
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const bx = b?.group?.position?.x, bz = b?.group?.position?.z;
    if (!Number.isFinite(bx) || !Number.isFinite(bz)) continue;
    const pts = [[bx, bz], ...(b.footprint || []), ...(b.courtyardFootprint || [])];
    let minX = bx - 5.5, maxX = bx + 5.5, minZ = bz - 5.5, maxZ = bz + 5.5;
    for (let k = 0; k < pts.length; k++) {
      const px = pts[k][0], pz = pts[k][1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    const rec = { cx: bx, cz: bz, minX, maxX, minZ, maxZ, pts };
    bldBoxes.push(rec);
    const c0 = Math.floor((minX - 6) / BLD_CELL), c1 = Math.floor((maxX + 6) / BLD_CELL);
    const r0 = Math.floor((minZ - 6) / BLD_CELL), r1 = Math.floor((maxZ + 6) / BLD_CELL);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = `${c},${r}`;
        let list = bldBuckets.get(key);
        if (!list) { list = []; bldBuckets.set(key, list); }
        list.push(rec);
      }
    }
  }
  const isPointNearBuilding = (px, pz, pad = 2.5) => {
    const c0 = Math.floor((px - pad) / BLD_CELL), c1 = Math.floor((px + pad) / BLD_CELL);
    const r0 = Math.floor((pz - pad) / BLD_CELL), r1 = Math.floor((pz + pad) / BLD_CELL);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const list = bldBuckets.get(`${c},${r}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (px >= b.minX - pad && px <= b.maxX + pad && pz >= b.minZ - pad && pz <= b.maxZ + pad) return true;
        }
      }
    }
    return false;
  };
  const ptInQuad2D = (px, pz, p0, p1, p2, p3) => {
    const tri = (ax, az, bx, bz, cx0, cz0) => {
      const s1 = (bx - ax) * (pz - az) - (bz - az) * (px - ax);
      const s2 = (cx0 - bx) * (pz - bz) - (cz0 - bz) * (px - bx);
      const s3 = (ax - cx0) * (pz - cz0) - (az - cz0) * (px - cx0);
      return !((s1 < 0 || s2 < 0 || s3 < 0) && (s1 > 0 || s2 > 0 || s3 > 0));
    };
    return tri(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]) || tri(p0[0], p0[1], p2[0], p2[1], p3[0], p3[1]);
  };
  const quadOverlapsBuilding = (q0, q1, q2, q3, pad = 2.0) => {
    const qMinX = Math.min(q0[0], q1[0], q2[0], q3[0]) - pad;
    const qMaxX = Math.max(q0[0], q1[0], q2[0], q3[0]) + pad;
    const qMinZ = Math.min(q0[1], q1[1], q2[1], q3[1]) - pad;
    const qMaxZ = Math.max(q0[1], q1[1], q2[1], q3[1]) + pad;
    const c0 = Math.floor(qMinX / BLD_CELL), c1 = Math.floor(qMaxX / BLD_CELL);
    const r0 = Math.floor(qMinZ / BLD_CELL), r1 = Math.floor(qMaxZ / BLD_CELL);
    const seen = new Set();
    const probes = [
      q0, q1, q2, q3,
      [(q0[0] + q1[0] + q2[0] + q3[0]) * 0.25, (q0[1] + q1[1] + q2[1] + q3[1]) * 0.25],
      [(q0[0] + q1[0]) * 0.5, (q0[1] + q1[1]) * 0.5],
      [(q1[0] + q2[0]) * 0.5, (q1[1] + q2[1]) * 0.5],
      [(q2[0] + q3[0]) * 0.5, (q2[1] + q3[1]) * 0.5],
      [(q3[0] + q0[0]) * 0.5, (q3[1] + q0[1]) * 0.5],
    ];
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const list = bldBuckets.get(`${c},${r}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (seen.has(b)) continue;
          seen.add(b);
          if (b.maxX < qMinX || b.minX > qMaxX || b.maxZ < qMinZ || b.minZ > qMaxZ) continue;
          for (let k = 0; k < probes.length; k++) {
            const [qx, qz] = probes[k];
            if (qx >= b.minX - pad && qx <= b.maxX + pad && qz >= b.minZ - pad && qz <= b.maxZ + pad) return true;
          }
          for (let k = 0; k < b.pts.length; k++) {
            if (ptInQuad2D(b.pts[k][0], b.pts[k][1], q0, q1, q2, q3)) return true;
          }
        }
      }
    }
    return false;
  };

  // 仅在田带核心正压房舍时跳过；边缘个别田格由下方逐格碰撞检测精准退让，从而允许百亩连片大田环村铺展！
  if (isPointNearBuilding(cx, cz, 16)) {
    return 0;
  }

  // 采样局部地形等高线切线方向：若地处河岸缓坡或山脚余脉，水田长轴自动顺应等高线/岸线蜿蜒铺展！
  const probeSpan = 26;
  const gx = (groundAt(cx + probeSpan, cz) - groundAt(cx - probeSpan, cz)) / (probeSpan * 2);
  const gz = (groundAt(cx, cz + probeSpan) - groundAt(cx, cz - probeSpan)) / (probeSpan * 2);
  const gradMag = Math.hypot(gx, gz);
  let resolvedAngle = angle;
  if (gradMag > 0.012) {
    let contourYaw = Math.atan2(gx, -gz);
    if (Math.cos(contourYaw - angle) < 0) contourYaw += Math.PI;
    const blend = clamp((gradMag - 0.012) / 0.038, 0.25, 0.92);
    resolvedAngle = Math.atan2(
      THREE.MathUtils.lerp(Math.sin(angle), Math.sin(contourYaw), blend),
      THREE.MathUtils.lerp(Math.cos(angle), Math.cos(contourYaw), blend),
    );
  }

  // 更细腻的自然小丘分格（单丘 13m~19m），使每丘水田顺坡微降仅 10~35cm，彻底杜绝高耸假矮墙！
  const cols = rx >= 140 ? 9 : rx >= 105 ? 8 : rx >= 76 ? 7 : 5;
  const rows = rz >= 88 ? 7 : rz >= 62 ? 6 : 4;
  const ca = Math.cos(resolvedAngle), sa = Math.sin(resolvedAngle);
  const toWorld = (lx, lz) => [cx + lx * ca - lz * sa, cz + lx * sa + lz * ca];

  // 探测大河/支流/湖泊取水岸线（32 向扫描至 320m，并在入水点 0.75m 精定位真实水陆交界）：紧贴干岸筑水车与石陂池
  const riverCandidates = [];
  for (let a = 0; a < 32; a++) {
    const ang = resolvedAngle + Math.PI * 0.5 + ((a % 2 === 0 ? 1 : -1) * Math.ceil(a / 2) / 32) * TAU;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    let lastDryDist = -1;
    for (let d = Math.min(rx, rz) * 0.42; d <= 420; d += 3.5) {
      const px = cx + dx * d, pz = cz + dz * d;
      const g = groundAt(px, pz);
      if (g > 15.5) break;
      if (isPointNearBuilding(px, pz, 5.5)) break;
      if (g >= 0.36) {
        lastDryDist = d;
      } else if (g < -0.10 && lastDryDist > 0) {
        let shoreDist = lastDryDist;
        for (let sd = lastDryDist; sd <= d; sd += 0.7) {
          if (groundAt(cx + dx * sd, cz + dz * sd) < 0.0) {
            shoreDist = sd;
            break;
          }
        }
        const wheelD = shoreDist + 2.4;
        const bankD = Math.max(8, shoreDist - 3.0);
        const wheelX = cx + dx * wheelD, wheelZ = cz + dz * wheelD;
        const bankX = cx + dx * bankD, bankZ = cz + dz * bankD;
        const wg = groundAt(wheelX, wheelZ);
        const bg = groundAt(bankX, bankZ);
        const nearWaterfall = groundAt.waterfallStreams?.some(ws =>
          ws.points?.some(wp => Math.hypot(wp[0] - wheelX, wp[2] - wheelZ) < 12),
        );
        if (
          wg <= -0.14 &&
          bg >= 0.42 &&
          !nearWaterfall &&
          !isPointNearBuilding(bankX, bankZ, 4.5) &&
          !groundAt.isInPaddy?.(bankX, bankZ, 2.0) &&
          !groundAt.collisionGuard?.pointNearRoad(bankX, bankZ, 2.4)
        ) {
          riverCandidates.push({
            dist: bankD,
            wheelX,
            wheelZ,
            bankX,
            bankZ,
          });
        }
        break;
      }
    }
  }
  riverCandidates.sort((a, b) => a.dist - b.dist);
  const hasCanalNetwork = rx >= 28;
  const midRowIdx = Math.floor(rows * 0.5);
  const branchColIndices = cols >= 7
    ? [Math.max(1, Math.floor(cols * 0.33)), Math.min(cols - 1, Math.ceil(cols * 0.67))]
    : [Math.floor(cols * 0.5)];

  // 非均匀列宽与行深权重
  const colFracs = [0];
  {
    let sum = 0;
    const weights = [];
    for (let c = 0; c < cols; c++) {
      const w = 0.72 + hash(seed * 11 + c * 17, 3) * 0.64;
      weights.push(w);
      sum += w;
    }
    let acc = 0;
    for (let c = 0; c < cols; c++) {
      acc += weights[c] / sum;
      colFracs.push(c === cols - 1 ? 1 : acc);
    }
  }
  const rowFracs = [0];
  {
    let sum = 0;
    const weights = [];
    for (let r = 0; r < rows; r++) {
      const w = 0.74 + hash(seed * 19 + r * 23, 9) * 0.58;
      weights.push(w);
      sum += w;
    }
    let acc = 0;
    for (let r = 0; r < rows; r++) {
      acc += weights[r] / sum;
      rowFracs.push(r === rows - 1 ? 1 : acc);
    }
  }

  const spineBow = (hash(seed, 5) - 0.5) * rz * 0.52;
  const sWaveAmp = (hash(seed, 13) - 0.5) * rz * 0.24;
  const fanSkew = (hash(seed, 29) - 0.5) * 0.26;
  const lobePhase = hash(seed, 37) * TAU;
  const avgCellW = (rx * 2) / cols;
  const avgCellD = (rz * 2) / rows;

  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const rowPts = [];
    const vNorm = rowFracs[r];
    const vSigned = vNorm * 2 - 1;
    // 主灌渠所在行不作剧烈错齿，以便百亩主沟渠顺畅贯通；其余行保持自然鱼鳞三岔口
    const isCanalRow = hasCanalNetwork && r === midRowIdx;
    const rowStagger = isCanalRow
      ? 0
      : ((r % 2 === 1 ? 0.20 : -0.10) + (hash(seed + r * 7, 41) - 0.5) * 0.12) * avgCellW;
    for (let c = 0; c <= cols; c++) {
      const uNorm = colFracs[c];
      const uSigned = uNorm * 2 - 1;
      const crescentEnv = 0.58 + 0.42 * Math.pow(Math.max(0.04, Math.sin(uNorm * Math.PI)), 0.62);
      const lobeMod = 1.0 + 0.16 * Math.sin(uNorm * Math.PI * 2 + lobePhase);
      const localHalfZ = rz * crescentEnv * lobeMod;

      const spineZ = (1 - uSigned * uSigned) * spineBow + Math.sin(uSigned * Math.PI) * sWaveAmp;
      const fanScaleX = 1.0 + vSigned * fanSkew;
      const edgeScale = (c === 0 || c === cols || r === 0 || r === rows) ? 0.68 : 1.0;
      const staggerHere = (c === 0 || c === cols) ? rowStagger * 0.35 : rowStagger;

      const baseLx = uSigned * rx * fanScaleX + staggerHere;
      const baseLz = spineZ + vSigned * localHalfZ;
      const jScale = isCanalRow ? 0.18 : 0.34;
      const jx = (hash(seed * 17 + r * 7, c * 13) - 0.5) * avgCellW * jScale * edgeScale;
      const jz = (hash(seed * 23 + c * 11, r * 19) - 0.5) * avgCellD * jScale * edgeScale;
      rowPts.push(toWorld(baseLx + jx, baseLz + jz));
    }
    grid.push(rowPts);
  }

  const getEdgeKeyAndSign = (pA, pB) => {
    const kA = `${Math.round(pA[0] * 4)},${Math.round(pA[1] * 4)}`;
    const kB = `${Math.round(pB[0] * 4)},${Math.round(pB[1] * 4)}`;
    return kA < kB
      ? { key: `${kA}|${kB}`, canonA: pA, canonB: pB, reversed: false }
      : { key: `${kB}|${kA}`, canonA: pB, canonB: pA, reversed: true };
  };
  const evalSharedCurvedEdge = (pA, pB, t) => {
    const { canonA, canonB, reversed } = getEdgeKeyAndSign(pA, pB);
    const tc = reversed ? 1 - t : t;
    const dx = canonB[0] - canonA[0], dz = canonB[1] - canonA[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    const hBow = hash(Math.round(canonA[0] * 0.7 + canonB[1] * 0.3) + seed * 13, Math.round(canonA[1] * 0.7 - canonB[0] * 0.3));
    const hWave = hash(Math.round(canonB[0] * 0.5 + seed * 7), Math.round(canonA[0] * 0.5 + canonB[1] * 0.5));
    const bowAmp = (hBow - 0.5) * Math.min(3.2, len * 0.18);
    const waveAmp = (hWave - 0.5) * Math.min(1.2, len * 0.06);
    const lateral = Math.sin(tc * Math.PI) * bowAmp + Math.sin(tc * Math.PI * 2) * waveAmp;
    return [
      THREE.MathUtils.lerp(canonA[0], canonB[0], tc) + nx * lateral,
      THREE.MathUtils.lerp(canonA[1], canonB[1], tc) + nz * lateral,
    ];
  };

  const evalCurvedQuad = (q00, q10, q11, q01, u, v, shrinkMidX, shrinkMidZ, insetDist = 0) => {
    const top = evalSharedCurvedEdge(q00, q10, u);
    const bottom = evalSharedCurvedEdge(q01, q11, u);
    const left = evalSharedCurvedEdge(q00, q01, v);
    const right = evalSharedCurvedEdge(q10, q11, v);
    const biX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(q00[0], q10[0], u), THREE.MathUtils.lerp(q01[0], q11[0], u), v);
    const biZ = THREE.MathUtils.lerp(THREE.MathUtils.lerp(q00[1], q10[1], u), THREE.MathUtils.lerp(q01[1], q11[1], u), v);
    const rawX = THREE.MathUtils.lerp(top[0], bottom[0], v) + THREE.MathUtils.lerp(left[0], right[0], u) - biX;
    const rawZ = THREE.MathUtils.lerp(top[1], bottom[1], v) + THREE.MathUtils.lerp(left[1], right[1], u) - biZ;
    if (insetDist <= 0) return [rawX, rawZ];
    const distM = Math.max(3.2, Math.hypot(rawX - shrinkMidX, rawZ - shrinkMidZ));
    const f = Math.min(0.22, insetDist / distM);
    return [
      THREE.MathUtils.lerp(rawX, shrinkMidX, f),
      THREE.MathUtils.lerp(rawZ, shrinkMidZ, f),
    ];
  };

  let builtPlots = 0;
  let lastValidPlot = null;
  let plantedFocusPlot = null;
  const seedlingPlacements = [];
  const sharedEdges = new Map();
  const builtCellFlags = Array.from({ length: rows }, () => Array(cols).fill(false));

  const registerBundEdge = (p0, p1, cellMidX, cellMidZ, waterY) => {
    const { key, canonA, canonB } = getEdgeKeyAndSign(p0, p1);
    const dx = canonB[0] - canonA[0], dz = canonB[1] - canonA[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    const emx = (canonA[0] + canonB[0]) * 0.5, emz = (canonA[1] + canonB[1]) * 0.5;
    const sideDot = (cellMidX - emx) * nx + (cellMidZ - emz) * nz;

    let entry = sharedEdges.get(key);
    if (!entry) {
      entry = {
        p0: canonA,
        p1: canonB,
        maxTopY: waterY,
        hasNegPaddy: false,
        hasPosPaddy: false,
        negWaterY: waterY,
        posWaterY: waterY,
      };
      sharedEdges.set(key, entry);
    }
    entry.maxTopY = Math.max(entry.maxTopY, waterY);
    if (sideDot >= 0) {
      entry.hasPosPaddy = true;
      entry.posWaterY = waterY;
    } else {
      entry.hasNegPaddy = true;
      entry.negWaterY = waterY;
    }
  };

  const shiftToward = (pt, target, dist) => {
    const dx = target[0] - pt[0], dz = target[1] - pt[1];
    const len = Math.hypot(dx, dz) || 1;
    const move = Math.min(dist, len * 0.28);
    return [pt[0] + (dx / len) * move, pt[1] + (dz / len) * move];
  };

  const paddyPosArr = [], paddyColArr = [], paddyIdxArr = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isCorner = (r === 0 || r === rows - 1) && (c === 0 || c === cols - 1);
      if (isCorner && hash(seed + r * 31, c * 17 + 5) > 0.62) continue;

      let p00 = grid[r][c], p10 = grid[r][c + 1], p11 = grid[r + 1][c + 1], p01 = grid[r + 1][c];
      // 若本圩配有灌排水道，紧邻主灌渠（midRowIdx）与各分水支渠（branchColIndices）的田格自动退让留出真实活水沟槽！
      if (hasCanalNetwork) {
        if (r === midRowIdx - 1) {
          p01 = shiftToward(p01, p00, 1.15);
          p11 = shiftToward(p11, p10, 1.15);
        } else if (r === midRowIdx) {
          p00 = shiftToward(p00, p01, 1.15);
          p10 = shiftToward(p10, p11, 1.15);
        }
        for (const bCol of branchColIndices) {
          if (c === bCol - 1) {
            p10 = shiftToward(p10, p00, 0.85);
            p11 = shiftToward(p11, p01, 0.85);
          } else if (c === bCol) {
            p00 = shiftToward(p00, p10, 0.85);
            p01 = shiftToward(p01, p11, 0.85);
          }
        }
      }

      const midX = (p00[0] + p10[0] + p11[0] + p01[0]) * 0.25;
      const midZ = (p00[1] + p10[1] + p11[1] + p01[1]) * 0.25;
      if (quadOverlapsBuilding(p00, p10, p11, p01, 2.0)) continue;
      if (groundAt.collisionGuard?.pointNearRoad(midX, midZ, 3.6)) continue;

      // 5×5 全包络地形采样，单丘水田高差严控 <= 0.68m，彻底杜绝山包刺穿水面或田埂变高墙！
      let minG = Infinity, maxG = -Infinity, roadHit = false;
      for (const su of [0, 0.25, 0.5, 0.75, 1]) {
        for (const sv of [0, 0.25, 0.5, 0.75, 1]) {
          const [sx, sz] = evalCurvedQuad(p00, p10, p11, p01, su, sv, midX, midZ, 0.04);
          if ((su === 0 || su === 1) && (sv === 0 || sv === 1) && groundAt.collisionGuard?.pointNearRoad(sx, sz, 2.4)) {
            roadHit = true;
            break;
          }
          const g = groundAt(sx, sz);
          if (g < minG) minG = g;
          if (g > maxG) maxG = g;
        }
        if (roadHit) break;
      }
      if (roadHit || minG < 0.88 || maxG - minG > 0.68) continue;

      const waterY = maxG + 0.052;
      const inset = 0.12;
      const plotRoll = hash(seed * 31 + r * 7, c * 13 + 3);
      const plotTint = hash(seed * 13 + c * 19, r * 29 + 7);
      const isMirrorWater = plotRoll < 0.16;
      const stage = isMirrorWater
        ? 0.12 + plotRoll * 0.4
        : 0.42 + (plotRoll - 0.16) / 0.84 * 0.56;

      // 24 段圆角曲边水田轮廓（四角二次平滑倒角，消除尖锐三角形船头折角！）
      const edgeSegs = 6;
      const rawRing = [];
      for (let s = 0; s < edgeSegs; s++) rawRing.push(evalCurvedQuad(p00, p10, p11, p01, s / edgeSegs, 0, midX, midZ, inset));
      for (let s = 0; s < edgeSegs; s++) rawRing.push(evalCurvedQuad(p00, p10, p11, p01, 1, s / edgeSegs, midX, midZ, inset));
      for (let s = 0; s < edgeSegs; s++) rawRing.push(evalCurvedQuad(p00, p10, p11, p01, 1 - s / edgeSegs, 1, midX, midZ, inset));
      for (let s = 0; s < edgeSegs; s++) rawRing.push(evalCurvedQuad(p00, p10, p11, p01, 0, 1 - s / edgeSegs, midX, midZ, inset));

      const ringPts = rawRing.map((pt, i) => {
        const prev = rawRing[(i - 1 + rawRing.length) % rawRing.length];
        const next = rawRing[(i + 1) % rawRing.length];
        const isCornerVert = (i % edgeSegs) === 0;
        const w = isCornerVert ? 0.34 : 0.14;
        return [
          pt[0] * (1 - 2 * w) + (prev[0] + next[0]) * w,
          pt[1] * (1 - 2 * w) + (prev[1] + next[1]) * w,
        ];
      });

      // 双环网格：中心(g=1) -> 内环(g=0.82) -> 泥岸水际(g=0.0)，实现浅水映泥柔和晕染
      const centerIdx = paddyPosArr.length / 3;
      paddyPosArr.push(midX, waterY, midZ);
      paddyColArr.push(stage, 1.0, plotTint);
      const nRing = ringPts.length;
      for (let k = 0; k < nRing; k++) {
        const ix = THREE.MathUtils.lerp(midX, ringPts[k][0], 0.78);
        const iz = THREE.MathUtils.lerp(midZ, ringPts[k][1], 0.78);
        paddyPosArr.push(ix, waterY, iz);
        paddyColArr.push(stage, 0.85, plotTint);
      }
      for (let k = 0; k < nRing; k++) {
        paddyPosArr.push(ringPts[k][0], waterY, ringPts[k][1]);
        paddyColArr.push(stage, 0.0, plotTint);
      }
      for (let k = 0; k < nRing; k++) {
        const kn = (k + 1) % nRing;
        const inCurr = centerIdx + 1 + k;
        const inNext = centerIdx + 1 + kn;
        const outCurr = centerIdx + 1 + nRing + k;
        const outNext = centerIdx + 1 + nRing + kn;
        paddyIdxArr.push(centerIdx, inNext, inCurr);
        paddyIdxArr.push(inCurr, inNext, outNext);
        paddyIdxArr.push(inCurr, outNext, outCurr);
      }

      groundAt.addPaddyPlot?.(p00, p10, p11, p01);
      builtCellFlags[r][c] = true;

      registerBundEdge(p00, p10, midX, midZ, waterY);
      registerBundEdge(p10, p11, midX, midZ, waterY);
      registerBundEdge(p11, p01, midX, midZ, waterY);
      registerBundEdge(p01, p00, midX, midZ, waterY);

      // 秧苗顺应弯曲田埂自然插植
      const wPlot = 0.5 * (Math.hypot(p10[0] - p00[0], p10[1] - p00[1]) + Math.hypot(p11[0] - p01[0], p11[1] - p01[1]));
      const dPlot = 0.5 * (Math.hypot(p01[0] - p00[0], p01[1] - p00[1]) + Math.hypot(p11[0] - p10[0], p11[1] - p10[1]));
      if (isMirrorWater) {
        for (let k = 0; k < 6; k++) {
          const edgeU = k < 3 ? 0.12 + k * 0.09 : 0.86 - (k - 3) * 0.08;
          const edgeV = 0.12 + hash(seed + r, k * 13 + c) * 0.22;
          const [sx, sz] = evalCurvedQuad(p00, p10, p11, p01, edgeU, edgeV, midX, midZ, inset + 0.22);
          seedlingPlacements.push([sx, waterY, sz, 0.95, 0.88, hash(k, r + c) * TAU, 0x5aa340, 0]);
        }
      } else {
        const lush = plotRoll >= 0.58;
        const ripening = plotRoll >= 0.86;
        const baseHex = ripening ? 0x87a43e : lush ? 0x3f8b39 : 0x5ba642;
        const targetStepU = lush ? 1.88 : 2.18;
        const targetStepV = lush ? 1.68 : 1.98;
        const colsU = clamp(Math.round(wPlot / targetStepU), 5, 16);
        const rowsV = clamp(Math.round(dPlot / targetStepV), 4, 13);
        const flipAxis = hash(seed + c * 5, r * 11) > 0.5;
        const halfPlanted = !lush && hash(seed * 13 + r, c * 19) < 0.24;
        const maxRowRatio = halfPlanted ? 0.62 : 1.0;

        for (let iv = 0; iv < rowsV; iv++) {
          if (iv / rowsV > maxRowRatio) break;
          const vBase = 0.11 + (iv / Math.max(1, rowsV - 1)) * 0.78;
          const rowBow = Math.sin((iv / rowsV) * Math.PI) * 0.025 * (hash(seed + iv, r) - 0.5);
          for (let iu = 0; iu < colsU; iu++) {
            const hCell = hash(seed * 47 + r * 19 + iu * 7, c * 23 + iv * 11);
            if (hCell < 0.05) continue;
            const uBase = 0.11 + (iu / Math.max(1, colsU - 1)) * 0.78;
            const uWave = Math.sin((iu / Math.max(1, colsU - 1)) * Math.PI) * 0.018 * (hash(seed + c, r * 3) - 0.5);
            const u = clamp((flipAxis ? vBase : uBase) + (hCell - 0.5) * 0.028, 0.09, 0.91);
            const v = clamp((flipAxis ? uBase : vBase) + rowBow + uWave + (hash(iu * 13, iv * 17 + seed) - 0.5) * 0.028, 0.09, 0.91);
            const [sx, sz] = evalCurvedQuad(p00, p10, p11, p01, u, v, midX, midZ, inset + 0.18);
            const sxz = (lush ? 1.24 : 1.06) + hCell * 0.32;
            const sy = (lush ? 1.22 : 0.96) + hash(iu + r, iv + c) * 0.36;
            const yaw = hCell * TAU;
            const jitterL = (hash(iu * 29 + c, iv * 31 + r) - 0.5) * 0.07;
            seedlingPlacements.push([sx, waterY, sz, sxz, sy, yaw, baseHex, jitterL]);
          }
        }
        plantedFocusPlot = { midX, midZ, waterY };
      }

      builtPlots++;
      const bundMidPt = evalSharedCurvedEdge(p00, p10, 0.5);
      lastValidPlot = { midX, midZ, waterY, bundMidPt };
    }
  }

  if (builtPlots === 0 || !lastValidPlot) return 0;

  // 合并生成整片水田水面网格
  {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(paddyPosArr, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(paddyColArr, 3));
    geom.setIndex(paddyIdxArr);
    geom.computeVertexNormals();
    const pane = new THREE.Mesh(geom, paddyMaterial);
    pane.castShadow = false;
    pane.receiveShadow = true;
    pane.name = 'mirror-paddy-pane';
    root.add(pane);
  }

  // 生成圆润覆草泥埂与野草丛点缀
  const bundAcc = { pos: [], col: [], idx: [] };
  const bundSegs = 6;
  let edgeCounter = 0;
  for (const edge of sharedEdges.values()) {
    const pts = [];
    for (let s = 0; s <= bundSegs; s++) {
      pts.push(evalSharedCurvedEdge(edge.p0, edge.p1, s / bundSegs));
    }
    // 软化两端折角，避免尖角突刺
    pts[0] = [pts[0][0] * 0.82 + pts[1][0] * 0.18, pts[0][1] * 0.82 + pts[1][1] * 0.18];
    pts[bundSegs] = [pts[bundSegs][0] * 0.82 + pts[bundSegs - 1][0] * 0.18, pts[bundSegs][1] * 0.82 + pts[bundSegs - 1][1] * 0.18];

    appendSculptedBundRibbon(bundAcc, pts, {
      hasNegPaddy: edge.hasNegPaddy,
      hasPosPaddy: edge.hasPosPaddy,
      negWaterY: edge.negWaterY,
      posWaterY: edge.posWaterY,
      crownBaseY: edge.maxTopY,
      crownWidth: (edge.hasNegPaddy && edge.hasPosPaddy) ? 0.25 : 0.31,
      groundAt,
      seed: seed + edgeCounter * 7,
    });
    // 埂顶零星野草穗点缀，增强泥埂自然肌理
    if (edgeCounter % 2 === 0) {
      for (const f of [0.28, 0.72]) {
        const gp = evalSharedCurvedEdge(edge.p0, edge.p1, f);
        seedlingPlacements.push([gp[0], edge.maxTopY + 0.08, gp[1], 0.78, 0.72, hash(edgeCounter, f * 10) * TAU, 0x4f7838, 0]);
      }
    }
    edgeCounter++;
  }

  // ==========================================================================
  // 水利灌排系统（全卷水田普遍配备）：大河筒车/陂塘翻车取水 -> 主干渠 -> 多条纵横分水支渠小沟 + 木闸涵口 + 田间小桥
  // ==========================================================================
  const resolvedTime = timeUniform ?? mats.water?.uniforms?.time ?? null;
  let hasBuiltCanal = false;
  let hasBuiltScoopWheel = false;
  if (hasCanalNetwork && builtPlots >= 2) {
    const canalMat = getSharedCanalMaterial(resolvedTime);
    const canalAcc = { pos: [], col: [], idx: [] };
    const timberMat = mats.timber ?? mats.darkWood;
    const stoneMat = mats.stone ?? mats.rock ?? timberMat;

    // 1) 圩内中央主灌渠（若 midRowIdx 因地形局部未建田，自动择取相邻建成最多的一行贯通主沟渠！）
    let activeCanalRow = midRowIdx;
    let bestRowHits = -1;
    for (const candR of [midRowIdx, Math.max(1, midRowIdx - 1), Math.min(rows - 1, midRowIdx + 1)]) {
      let hits = 0;
      for (let c = 0; c < cols; c++) {
        if ((candR > 0 && builtCellFlags[candR - 1][c]) || (candR < rows && builtCellFlags[candR][c])) hits++;
      }
      if (hits > bestRowHits) {
        bestRowHits = hits;
        activeCanalRow = candR;
      }
    }

    const mainSegments = [];
    let activeMainSeg = [];
    for (let c = 0; c < cols; c++) {
      const hasAdj = (activeCanalRow > 0 && builtCellFlags[activeCanalRow - 1][c]) || (activeCanalRow < rows && builtCellFlags[activeCanalRow][c]);
      if (!hasAdj) {
        if (activeMainSeg.length >= 3) mainSegments.push(activeMainSeg);
        activeMainSeg = [];
        continue;
      }
      const pa = grid[activeCanalRow][c], pb = grid[activeCanalRow][c + 1];
      const steps = 4;
      for (let s = (activeMainSeg.length === 0 ? 0 : 1); s <= steps; s++) {
        const pt = evalSharedCurvedEdge(pa, pb, s / steps);
        const pg = groundAt(pt[0], pt[1]);
        const validPt = pg >= 0.75 && !groundAt.collisionGuard?.pointNearRoad(pt[0], pt[1], 2.2) && !isPointNearBuilding(pt[0], pt[1], 2.5);
        if (!validPt) {
          if (activeMainSeg.length >= 3) mainSegments.push(activeMainSeg);
          activeMainSeg = [];
        } else {
          activeMainSeg.push(pt);
        }
      }
    }
    if (activeMainSeg.length >= 3) mainSegments.push(activeMainSeg);

    let mainCanalPts = [];
    for (const seg of mainSegments) {
      if (seg.length > mainCanalPts.length) mainCanalPts = seg;
      appendFlowingDitchChannel(canalAcc, bundAcc, seg, {
        waterWidth: 1.52,
        groundAt,
        seed: seed + 101,
      });
      for (let i = 1; i < seg.length; i++) {
        const a = seg[i - 1], b = seg[i];
        const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        const nx = (-dz / l) * 1.5, nz = (dx / l) * 1.5;
        groundAt.addPaddyPlot?.([a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz]);
      }
    }

    if (mainCanalPts.length >= 3) {
      // 田间跨渠青石/杉木小平桥与木板分水闸门（涵口）
      for (const frac of [0.32, 0.70]) {
        const bi = clamp(Math.floor(mainCanalPts.length * frac), 1, mainCanalPts.length - 2);
        const pPrev = mainCanalPts[bi - 1], pMid = mainCanalPts[bi], pNext = mainCanalPts[bi + 1];
        const yaw = Math.atan2(pNext[0] - pPrev[0], pNext[1] - pPrev[1]);
        const bg = groundAt(pMid[0], pMid[1]);
        const slab = box(root, [2.85, 0.14, 1.22], [pMid[0], bg + 0.22, pMid[1]], frac < 0.5 ? stoneMat : timberMat);
        slab.rotation.y = yaw;
      }

      // 2) 圩内多条横向分水支渠小水沟（与主灌渠十字/丁字交汇，并在交汇口设木板分水小闸门！）
      const canalTargets = [];
      for (const seg of mainSegments) {
        canalTargets.push(seg[0], seg[seg.length - 1], seg[Math.floor(seg.length * 0.5)]);
      }
      branchColIndices.forEach((bColIdx, bIdx) => {
        const branchSegments = [];
        let activeBranchSeg = [];
        for (let r = 0; r < rows; r++) {
          const hasAdj = (bColIdx > 0 && builtCellFlags[r][bColIdx - 1]) || (bColIdx < cols && builtCellFlags[r][bColIdx]);
          if (!hasAdj) {
            if (activeBranchSeg.length >= 3) branchSegments.push(activeBranchSeg);
            activeBranchSeg = [];
            continue;
          }
          const pa = grid[r][bColIdx], pb = grid[r + 1][bColIdx];
          for (let s = (activeBranchSeg.length === 0 ? 0 : 1); s <= 3; s++) {
            const pt = evalSharedCurvedEdge(pa, pb, s / 3);
            if (groundAt(pt[0], pt[1]) >= 0.75 && !groundAt.collisionGuard?.pointNearRoad(pt[0], pt[1], 2.0) && !isPointNearBuilding(pt[0], pt[1], 2.5)) {
              activeBranchSeg.push(pt);
            } else {
              if (activeBranchSeg.length >= 3) branchSegments.push(activeBranchSeg);
              activeBranchSeg = [];
            }
          }
        }
        if (activeBranchSeg.length >= 3) branchSegments.push(activeBranchSeg);
        for (const branchPts of branchSegments) {
          canalTargets.push(branchPts[0], branchPts[branchPts.length - 1]);
          appendFlowingDitchChannel(canalAcc, bundAcc, branchPts, {
            waterWidth: 1.02,
            groundAt,
            seed: seed + 211 + bIdx * 37,
          });
          for (let i = 1; i < branchPts.length; i++) {
            const a = branchPts[i - 1], b = branchPts[i];
            const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
            const nx = (-dz / l) * 1.1, nz = (dx / l) * 1.1;
            groundAt.addPaddyPlot?.([a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz]);
          }
        }
        if (branchSegments.length > 0) {
          // 支渠分水木板小水闸
          const jPt = grid[activeCanalRow]?.[bColIdx];
          if (jPt && beam) {
            const jg = groundAt(jPt[0], jPt[1]);
            if (jg >= 0.75 && !isPointNearBuilding(jPt[0], jPt[1], 2.5)) {
              beam(root, [jPt[0] - 0.52, jg - 0.05, jPt[1]], [jPt[0] - 0.52, jg + 0.58, jPt[1]], 0.048, timberMat, 5);
              beam(root, [jPt[0] + 0.52, jg - 0.05, jPt[1]], [jPt[0] + 0.52, jg + 0.58, jPt[1]], 0.048, timberMat, 5);
              beam(root, [jPt[0] - 0.58, jg + 0.52, jPt[1]], [jPt[0] + 0.58, jg + 0.52, jPt[1]], 0.045, timberMat, 5);
              box(root, [0.96, 0.34, 0.06], [jPt[0], jg + 0.22, jPt[1]], timberMat);
            }
          }
        }
      });

      // 3) 水源连接：优先尝试所有临河取水点架设竹筒水车 + 引水沟渠接入最近主/支渠口；若地处内陆则必设蓄水陂塘 + 龙骨翻车！
      const headA = mainCanalPts[0];
      const headB = mainCanalPts[mainCanalPts.length - 1];
      let builtRiverFeeder = false;

      if (riverCandidates.length > 0 && beam) {
        for (const cand of riverCandidates) {
          let targetHead = headA;
          let intakeSpan = Infinity;
          for (const tgt of canalTargets) {
            const dT = Math.hypot(cand.bankX - tgt[0], cand.bankZ - tgt[1]);
            if (dT < intakeSpan) {
              intakeSpan = dT;
              targetHead = tgt;
            }
          }
          if (intakeSpan > 320) continue;

          const fSteps = clamp(Math.ceil(intakeSpan / 2.2), 6, 150);
          const fvx = targetHead[0] - cand.bankX, fvz = targetHead[1] - cand.bankZ;
          const flen = Math.hypot(fvx, fvz) || 1;
          const fnx = -fvz / flen, fnz = fvx / flen;
          const baseBow = (hash(seed, 73) - 0.5) * Math.min(9.5, flen * 0.12);

          let feederPts = [];
          let feederOk = false;
          for (const bowTry of [baseBow, 0, -baseBow * 0.6]) {
            const ptsTry = [];
            let ok = true;
            let prevG = groundAt(cand.bankX, cand.bankZ);
            for (let i = 0; i <= fSteps; i++) {
              const t = i / fSteps;
              const sway = Math.sin(t * Math.PI) * bowTry;
              const fx = THREE.MathUtils.lerp(cand.bankX, targetHead[0], t) + fnx * sway;
              const fz = THREE.MathUtils.lerp(cand.bankZ, targetHead[1], t) + fnz * sway;
              const fg = groundAt(fx, fz);
              if (fg < 0.28 || fg > 16.0 || Math.abs(fg - prevG) > 1.25) { ok = false; break; }
              if (isPointNearBuilding(fx, fz, 4.5)) { ok = false; break; }
              prevG = fg;
              ptsTry.push([fx, fz]);
            }
            if (ok && ptsTry.length >= 3) {
              feederPts = ptsTry;
              feederOk = true;
              break;
            }
          }

          if (feederOk && feederPts.length >= 3) {
            buildRiverScoopWaterwheel(root, {
              wheelX: cand.wheelX,
              wheelZ: cand.wheelZ,
              bankX: cand.bankX,
              bankZ: cand.bankZ,
              mats,
              groundAt,
              canalMat,
              builders: { box, beam },
            });
            groundAt.addPavedZone?.(cand.bankX - 2.6, cand.bankX + 2.6, cand.bankZ - 2.6, cand.bankZ + 2.6);
            appendFlowingDitchChannel(canalAcc, bundAcc, feederPts, {
              waterWidth: 1.38,
              groundAt,
              seed: seed + 307,
            });
            // 注册引水干渠与接水石陂池禁草带，彻底杜绝野花荒草长入引水活水沟与接水槽中！
            for (let i = 1; i < feederPts.length; i++) {
              const a = feederPts[i - 1], b = feederPts[i];
              const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
              const nx = (-dz / l) * 1.65, nz = (dx / l) * 1.65;
              groundAt.addPaddyPlot?.([a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz]);
            }
            for (let i = 1; i < feederPts.length - 1; i++) {
              const fp = feederPts[i];
              if (groundAt.collisionGuard?.pointNearRoad(fp[0], fp[1], 2.4)) {
                const cYaw = Math.atan2(feederPts[i + 1][0] - feederPts[i - 1][0], feederPts[i + 1][1] - feederPts[i - 1][1]);
                const culv = box(root, [2.8, 0.18, 3.2], [fp[0], groundAt(fp[0], fp[1]) + 0.14, fp[1]], stoneMat);
                culv.rotation.y = cYaw;
                i += 2;
              }
            }
            builtRiverFeeder = true;
            hasBuiltScoopWheel = true;
            break;
          }
        }
      }

      if (!builtRiverFeeder && beam) {
        // 内陆大田或沿岸房舍阻隔带：渠首必设蓄水陂塘 + 宋代龙骨翻车提水入沟！
        const gA = groundAt(headA[0], headA[1]), gB = groundAt(headB[0], headB[1]);
        const pondBase = gA >= gB ? headA : headB;
        const nextPt = gA >= gB ? mainCanalPts[1] : mainCanalPts[mainCanalPts.length - 2];
        const pdx = pondBase[0] - nextPt[0], pdz = pondBase[1] - nextPt[1];
        const plen = Math.hypot(pdx, pdz) || 1;
        const pondX = pondBase[0] + (pdx / plen) * 4.6;
        const pondZ = pondBase[1] + (pdz / plen) * 4.6;
        const pondG = groundAt(pondX, pondZ);
        if (pondG > 0.85 && !isPointNearBuilding(pondX, pondZ, 5.5)) {
          const pondR = 4.5;
          const pondPts = [];
          for (let k = 0; k <= 14; k++) {
            const a = (k / 14) * TAU;
            const rMod = pondR * (0.9 + 0.14 * Math.sin(a * 3 + seed));
            pondPts.push([pondX + Math.cos(a) * rMod, pondZ + Math.sin(a) * rMod]);
          }
          appendSculptedBundRibbon(bundAcc, pondPts, {
            hasNegPaddy: false,
            hasPosPaddy: true,
            posWaterY: pondG + 0.08,
            crownBaseY: pondG + 0.10,
            crownWidth: 0.30,
            groundAt,
            seed: seed + 409,
          });
          const pondDisc = new THREE.Mesh(new THREE.CircleGeometry(pondR * 0.88, 16), canalMat);
          pondDisc.rotation.x = -Math.PI * 0.5;
          pondDisc.position.set(pondX, pondG + 0.07, pondZ);
          const pCols = new Float32Array(17 * 3);
          for (let v = 0; v < 17; v++) { pCols[v * 3] = 0.5; pCols[v * 3 + 1] = v === 0 ? 1 : 0.2; pCols[v * 3 + 2] = 0.5; }
          pondDisc.geometry.setAttribute('color', new THREE.BufferAttribute(pCols, 3));
          root.add(pondDisc);
          const troughMidX = (pondX + pondBase[0]) * 0.5, troughMidZ = (pondZ + pondBase[1]) * 0.5;
          beam(root, [pondX - (pdx / plen) * 1.4, pondG + 0.04, pondZ - (pdz / plen) * 1.4], [pondBase[0], pondG + 0.42, pondBase[1]], 0.16, timberMat, 5);
          beam(root, [troughMidX - 0.5, pondG, troughMidZ - 0.5], [troughMidX - 0.5, pondG + 1.15, troughMidZ - 0.5], 0.06, timberMat, 5);
          beam(root, [troughMidX + 0.5, pondG, troughMidZ + 0.5], [troughMidX + 0.5, pondG + 1.15, troughMidZ + 0.5], 0.06, timberMat, 5);
          beam(root, [troughMidX - 0.6, pondG + 1.05, troughMidZ - 0.6], [troughMidX + 0.6, pondG + 1.05, troughMidZ + 0.6], 0.055, timberMat, 5);
        }
      }
    }

    if (canalAcc.idx.length > 0) {
      hasBuiltCanal = true;
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.Float32BufferAttribute(canalAcc.pos, 3));
      cGeo.setAttribute('color', new THREE.Float32BufferAttribute(canalAcc.col, 3));
      cGeo.setIndex(canalAcc.idx);
      cGeo.computeVertexNormals();
      const cMesh = new THREE.Mesh(cGeo, canalMat);
      cMesh.name = 'paddy-irrigation-canal';
      cMesh.receiveShadow = true;
      root.add(cMesh);
    }
  }

  if (bundAcc.idx.length > 0) {
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bundAcc.pos, 3));
    bGeo.setAttribute('color', new THREE.Float32BufferAttribute(bundAcc.col, 3));
    bGeo.setIndex(bundAcc.idx);
    bGeo.computeVertexNormals();
    const bMesh = new THREE.Mesh(bGeo, getOrganicBundMaterial());
    bMesh.name = 'paddy-organic-bunds';
    bMesh.receiveShadow = true;
    root.add(bMesh);
  }

  (groundAt.paddyBeltStats ??= []).push({
    cx,
    cz,
    builtPlots,
    hasBunds: bundAcc.idx.length > 0,
    hasCanals: hasBuiltCanal,
    hasScoopWheel: hasBuiltScoopWheel,
  });

  createRiceSeedlingInstancedMesh(root, seedlingPlacements, resolvedTime);

  // 田头茅檐守田草寮 + 农家双谷草垛 + 潇湘修竹点缀
  const [hutX, hutZ] = toWorld(-rx - 4.2, spineBow - rz * 0.35);
  const hutG = groundAt(hutX, hutZ);
  if (hutG > 1.05 && Math.abs(hutG - lastValidPlot.waterY) < 1.5 && !isPointNearBuilding(hutX, hutZ, 5.0)) {
    const hut = new THREE.Group();
    hut.position.set(hutX, hutG, hutZ);
    hut.rotation.y = resolvedAngle + (hash(seed, 61) - 0.5) * 0.3;
    root.add(hut);
    box(hut, [3.2, 0.18, 2.8], [0, 0.09, 0], mats.mudWall ?? mats.sand);
    for (const px of [-1.25, 1.25]) for (const pz of [-1.05, 1.05]) {
      beam(hut, [px, 0.2, pz], [px, 2.15, pz], 0.08, mats.timber ?? mats.darkWood, 6);
    }
    roof(hut, 4.2, 3.7, 1.05, [0, 2.12, 0], mats, mats.thatch, mats.mudWall ?? mats.sand);
    addRusticHaystack(root, hutX + ca * 3.8 - sa * 1.4, hutZ + sa * 3.8 + ca * 1.4, 0.92, mats, groundAt, { beam });
    addRusticHaystack(root, hutX + ca * 5.6 + sa * 0.8, hutZ + sa * 5.6 - ca * 0.8, 0.74, mats, groundAt, { beam });
    addSongBambooClump(root, hutX - ca * 3.4, hutZ - sa * 3.4, seed * 19 + 3, mats, groundAt, 0.75);
  }

  // 春耕水牛、巡埂农夫与水田插秧农人
  const ox = buildSongWaterBuffalo({ scale: 0.98, grazing: seed % 2 === 0 });
  ox.group.position.set(lastValidPlot.midX, lastValidPlot.waterY - 0.03, lastValidPlot.midZ);
  ox.group.rotation.y = hash(seed, 41) * TAU;
  root.add(ox.group);

  const [bundMidX, bundMidZ] = lastValidPlot.bundMidPt;
  const farmer = buildSongFigure({ role: 'traveler', hat: true, cape: true, scale: 1.04, seed: seed + 17 });
  farmer.position.set(bundMidX, lastValidPlot.waterY + 0.11, bundMidZ);
  farmer.rotation.y = resolvedAngle + Math.PI * 0.5;
  root.add(farmer);

  if (plantedFocusPlot) {
    const planter = buildSongFigure({ role: 'fisherman', hat: true, strawCape: false, rod: false, scale: 1.02, seed: seed + 29 });
    planter.position.set(plantedFocusPlot.midX + 1.8, plantedFocusPlot.waterY - 0.06, plantedFocusPlot.midZ - 1.2);
    planter.rotation.y = resolvedAngle + 0.6;
    root.add(planter);
  }

  return builtPlots;
}

// ============================================================================
// 5. 广袤大平原与山北河谷高密度聚落（茅瓦相间、街巷纵横、草垛竹篱）、乡道、跨河石桥与舟楫生态布局
// ============================================================================
export function populatePlainsAndBacksideValleys({
  root, plains, mats, boatMaterials, paddyMaterial, bundMat,
  groundAt, colliders, buildings, roads, boats, distantBridges, landmarkSites,
  detailScale = 1,
  branches = null,
  builders: { house, pavilion, distantBridge, ribbon, box, beam, roof, createBoat, pine },
}) {
  const isOpenWater = (x, z, radius = 9, maxG = -0.22) => {
    if (groundAt(x, z) > maxG) return false;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * TAU;
      if (groundAt(x + Math.cos(ang) * radius, z + Math.sin(ang) * radius) > maxG) return false;
    }
    return true;
  };

  const addDryRoad = (points, width = 2.1) => {
    const ctrl = [];
    for (let i = 0; i < points.length; i++) {
      if (i > 0) {
        const a = points[i - 1], b = points[i];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const segLen = Math.hypot(dx, dz);
        if (segLen > 52) {
          const nx = -dz / segLen, nz = dx / segLen;
          const sway = (hash(a[0] * 0.13 + b[1] * 0.07, i * 11) - 0.5) * Math.min(18, segLen * 0.11);
          ctrl.push(new THREE.Vector3((a[0] + b[0]) * 0.5 + nx * sway, 0, (a[1] + b[1]) * 0.5 + nz * sway));
        }
      }
      ctrl.push(new THREE.Vector3(points[i][0], 0, points[i][1]));
    }
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
    const totalLen = curve.getLength();
    const steps = Math.max(12, Math.ceil(totalLen / 1.8));
    const sampled = [];
    for (let s = 0; s <= steps; s++) {
      const pt = curve.getPointAt(s / steps);
      const gy = groundAt(pt.x, pt.z);
      if (gy < 0.55) return null;
      sampled.push([pt.x, gy + 0.042, pt.z]);
    }
    const roadMat = width >= 2.3 ? (mats.gravelRoad ?? mats.sand) : (mats.dirtRoad ?? mats.sand);
    const chains = groundAt.collisionGuard
      ? groundAt.collisionGuard.routeRoadSamples(sampled, width, groundAt, {
          minGround: 0.55,
          maxGround: 28,
          lift: 0.042,
          maxGrade: 0.19,
          maxCrossSlope: 0.30,
        })
      : [sampled];
    if (!chains.length) return null;
    for (const chain of chains) {
      const roadMesh = ribbon(root, chain, width, roadMat);
      roads.push({ mesh: roadMesh, samples: chain, width });
    }
    groundAt.collisionGuard?.syncRoads();
    return chains[0];
  };

  const addVillageWell = (x, z) => {
    const gy = groundAt(x, z);
    if (gy < 0.95) return;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.78, 10, 1, true), mats.rock);
    ring.position.set(x, gy + 0.39, z);
    root.add(ring);
    for (const sx of [-0.82, 0.82]) {
      beam(root, [x + sx, gy, z], [x + sx, gy + 1.95, z], 0.075, mats.timber ?? mats.darkWood, 5);
    }
    beam(root, [x - 0.95, gy + 1.92, z], [x + 0.95, gy + 1.92, z], 0.065, mats.timber ?? mats.darkWood, 5);
    const wellCap = new THREE.Mesh(new THREE.ConeGeometry(1.42, 0.72, 4), mats.thatch);
    wellCap.position.set(x, gy + 2.24, z);
    wellCap.rotation.y = Math.PI * 0.25;
    root.add(wellCap);
  };

  // 乡野村落默认建筑形制序列：约 69% 为各色厚披檐茅草屋（1/2/5/6/7/8），约 31% 为粉墙黛瓦民居与单座重檐小楼（0/4/9/3）
  const RURAL_VARIANT_SEQ = [1, 2, 0, 5, 6, 4, 7, 1, 8, 9, 2, 5, 3, 6, 1, 7, 0, 8];
  const MANOR_INNER_SEQ = [0, 4, 3, 9, 0, 4, 0, 9];
  const MANOR_TENANT_SEQ = [1, 2, 5, 6, 7, 8];

  // 自适应干平地探寻器：确保在不规则海岸线、内湖与斜贯河道旁，聚落与水田 100% 落在平实开阔原野上
  const resolvePlainSpot = (spec, tx, tz, checkR = 38, minY = 1.32, maxSlope = 0.82, avoidPts = []) => {
    for (let ring = 0; ring <= 360; ring += 28) {
      const steps = ring === 0 ? 1 : 16;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * TAU + ring * 0.03;
        const cx = tx + Math.cos(ang) * ring;
        const cz = tz + Math.sin(ang) * ring * 0.85;
        if (Math.abs(cx - spec.x) > spec.rx * 0.86 || Math.abs(cz - spec.z) > spec.rz * 0.86) continue;
        // 严禁乡野村落落入清溪县城、锦溪州城、云朔军州城、三大军营校场及苍云密林辖境之内
        if (cx >= 18 && cx <= 325 && cz >= 725 && cz <= 1185) continue;
        if (cx >= 4070 && cx <= 4805 && cz >= 725 && cz <= 1260) continue;
        if (cx >= -2920 && cx <= -2380 && cz >= -1860 && cz <= -1360) continue;
        if (Math.hypot(cx - (-620), cz - 1210) < 175) continue;
        if (Math.hypot(cx - 3640, cz - 1090) < 285) continue;
        if (avoidPts.some(p => Math.hypot(p[0] - cx, p[1] - cz) < 86)) continue;
        const c = groundAt(cx, cz);
        if (c < minY || c > 9.5) continue;
        let lo = c, hi = c, ok = true;
        for (let k = 0; k < 8; k++) {
          const ka = (k / 8) * TAU;
          const h = groundAt(cx + Math.cos(ka) * checkR, cz + Math.sin(ka) * checkR);
          if (h < minY - 0.15) { ok = false; break; }
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
        if (ok && hi - lo <= maxSlope) return [cx, cz];
      }
    }
    return null;
  };

  plains.forEach((spec, pIdx) => {
    const builtVillageCenters = [];
    const builtPaddies = [];
    const { channels, lakes } = compilePlainWater(spec);

    // 1) 在大平原与山体背面谷地错落布置高密度宋代田园村落（每村 11~16 栋，随地势旋转角度，聚族成巷、茅瓦相间）
    (spec.villages || []).forEach(([rawVx, rawVz], vIdx) => {
      const spot = resolvePlainSpot(spec, rawVx, rawVz, 38, 1.32, 0.82, builtVillageCenters);
      if (!spot) return;
      const [vx, vz] = spot;
      const seedBase = pIdx * 37 + vIdx * 13 + 5;
      const isManorVillage = vIdx === 1;
      // 乡野聚落随山川走势微转街巷朝向（彻底告别横平竖直的棋盘复制感！庄园聚落保持端正小角度）
      const villageYaw = isManorVillage ? 0 : (hash(seedBase, 91) - 0.5) * 0.95;
      const cv = Math.cos(villageYaw), sv = Math.sin(villageYaw);
      const rotLocal = (lx, lz) => [vx + lx * cv - lz * sv, vz + lx * sv + lz * cv];

      // 先铺设村落十字主巷并同步碰撞网格，使后续民居与农家院落 100% 沿巷退让、绝不占道！
      addDryRoad([rotLocal(-33, -0.5), rotLocal(-12, 0.6), rotLocal(12, -0.5), rotLocal(33, 0.4)], 2.2);
      addDryRoad([rotLocal(-0.8, -23), rotLocal(0.4, 0), rotLocal(-0.6, 23)], 1.7);

      const localBuilt = [];
      const innerManorBuilt = [];

      if (isManorVillage) {
        const innerOffsets = [
          [-14.6, -8.2], [-5.8, -8.8], [6.0, -8.2], [14.8, -8.6],
          [-14.4, 8.4], [-5.6, 8.8], [6.2, 8.4], [14.6, 8.6],
        ];
        const innerWant = 6 + ((pIdx + vIdx) % 3);
        for (let i = 0; i < innerWant && i < innerOffsets.length; i++) {
          const [ox, oz] = innerOffsets[i];
          const hx = vx + ox + (hash(seedBase, i * 3) - 0.5) * 1.4;
          const hz = vz + oz + (hash(seedBase, i * 5) - 0.5) * 1.2;
          const hSize = 0.84 + hash(seedBase, i * 7) * 0.16;
          const hAngle = (oz < 0 ? 0 : Math.PI) + (hash(seedBase, i * 11) - 0.5) * 0.14;
          try {
            const rec = house(root, hx, hz, hSize, mats, colliders, groundAt, hAngle, 0.5, MANOR_INNER_SEQ[i % MANOR_INNER_SEQ.length]);
            buildings.push(rec);
            localBuilt.push([hx, hz]);
            innerManorBuilt.push([hx, hz]);
          } catch {}
        }
        const tenantOffsets = [
          [-28.2, -7.4], [-28.0, 7.6], [28.2, -7.6], [28.0, 7.4],
          [-14.2, -20.8], [14.2, 20.8],
        ];
        tenantOffsets.forEach(([ox, oz], tIdx) => {
          const hx = vx + ox + (hash(seedBase + 19, tIdx * 3) - 0.5) * 1.8;
          const hz = vz + oz + (hash(seedBase + 23, tIdx * 5) - 0.5) * 1.8;
          const hSize = 0.80 + hash(seedBase + 29, tIdx * 7) * 0.22;
          const hAngle = (hash(seedBase + 31, tIdx * 11) - 0.5) * 0.42;
          try {
            const rec = house(root, hx, hz, hSize, mats, colliders, groundAt, hAngle, 0.5, MANOR_TENANT_SEQ[tIdx % MANOR_TENANT_SEQ.length]);
            buildings.push(rec);
            localBuilt.push([hx, hz]);
          } catch {}
        });
      } else {
        const ruralSlots = [
          [-24.6, -7.2], [-16.2, -7.8], [-7.8, -7.0], [7.8, -7.4], [16.2, -7.0], [24.4, -7.6],
          [-23.8, 7.4], [-15.4, 7.0], [-7.6, 7.6], [7.8, 7.1], [16.4, 7.8], [24.6, 7.2],
          [-19.6, -15.8], [-6.8, -16.4], [14.8, -15.6],
          [-15.2, 16.0], [8.2, 16.2], [20.4, 15.6],
        ];
        const want = 12 + ((pIdx * 3 + vIdx * 2) % 5);
        for (let i = 0; i < want && i < ruralSlots.length; i++) {
          const [ox, oz] = ruralSlots[i];
          const [hx, hz] = rotLocal(
            ox + (hash(seedBase, i * 3) - 0.5) * 1.8,
            oz + (hash(seedBase, i * 5) - 0.5) * 1.4,
          );
          const hSize = 0.80 + hash(seedBase, i * 7) * 0.22;
          const faceLane = oz < 0 ? 0 : (i % 3 === 0 ? Math.PI : 0);
          const hAngle = -villageYaw + faceLane + (hash(seedBase, i * 11) - 0.5) * 0.34;
          const vType = RURAL_VARIANT_SEQ[(i + pIdx + vIdx) % RURAL_VARIANT_SEQ.length];
          try {
            const rec = house(root, hx, hz, hSize, mats, colliders, groundAt, hAngle, 0.5, vType);
            buildings.push(rec);
            localBuilt.push([hx, hz]);
          } catch {}
        }
      }

      if (localBuilt.length >= 3) {

        const haystackOffsets = [
          [-30.5, -13.5, 0.98], [30.2, 13.2, 1.04], [-26.5, 14.8, 0.86], [26.8, -14.6, 0.90],
        ];
        haystackOffsets.forEach(([hox, hoz, hs], hIdx) => {
          if (hIdx < 3 || (pIdx + vIdx) % 2 === 0) {
            const [hx0, hz0] = rotLocal(hox, hoz);
            addRusticHaystack(root, hx0, hz0, hs, mats, groundAt, { beam });
          }
        });
        if (!isManorVillage) {
          const [fa0, fz0] = rotLocal(-28.5, -11.2), [fa1, fz1] = rotLocal(-28.5, -3.6);
          const [fb0, fbz0] = rotLocal(28.5, 3.6), [fb1, fbz1] = rotLocal(28.5, 11.2);
          addBambooFence(root, fa0, fz0, fa1, fz1, mats, groundAt, { beam });
          addBambooFence(root, fb0, fbz0, fb1, fbz1, mats, groundAt, { beam });
          const [wx0, wz0] = rotLocal(3.4, -3.2);
          addVillageWell(wx0, wz0);
        } else {
          addVillageWell(vx + 24.2, vz - 2.8);
        }

        const [pavX, pavZ] = rotLocal(35, 6.2);
        if (vIdx % 2 === 0 && groundAt(pavX, pavZ) > 1.1) {
          pavilion(root, pavX, pavZ, 1.08, mats, colliders, groundAt);
        }
        const [bamA, bamAZ] = rotLocal(-32, -18), [bamB, bamBZ] = rotLocal(32, 18);
        addSongBambooClump(root, bamA, bamAZ, seedBase + 71, mats, groundAt, detailScale);
        addSongBambooClump(root, bamB, bamBZ, seedBase + 89, mats, groundAt, detailScale * 0.85);
        if (pine && branches) {
          for (let t = 0; t < Math.max(2, Math.round(4 * detailScale)); t++) {
            const [tx, tz] = rotLocal(
              (t % 2 ? 34 : -34) + (hash(seedBase, t * 17 + 3) - 0.5) * 9,
              (t < 2 ? -19 : 19) + (hash(seedBase, t * 23 + 7) - 0.5) * 7,
            );
            const ty = groundAt(tx, tz);
            if (ty > 1.15) pine(root, tx, ty - 0.06, tz, 0.92 + hash(seedBase, t * 31) * 0.55, mats, branches);
          }
        }

        let hasCourtyard = false;
        if (isManorVillage && innerManorBuilt.length >= 4) {
          const xs = innerManorBuilt.map(p => p[0]), zs = innerManorBuilt.map(p => p[1]);
          const minX = Math.min(...xs) - 4.8, maxX = Math.max(...xs) + 4.8;
          const minZ = Math.min(...zs) - 4.6, maxZ = Math.max(...zs) + 4.6;
          const corners = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]];
          const cHeights = corners.map(([cx0, cz0]) => groundAt(cx0, cz0));
          if (Math.min(...cHeights) > 1.25 && Math.max(...cHeights) - Math.min(...cHeights) < 0.65) {
            hasCourtyard = true;
            const gateHalf = 2.15;
            const wallSegs = [
              [[minX, minZ], [vx - gateHalf, minZ]],
              [[vx + gateHalf, minZ], [maxX, minZ]],
              [[minX, maxZ], [vx - gateHalf, maxZ]],
              [[vx + gateHalf, maxZ], [maxX, maxZ]],
              [[minX, minZ], [minX, vz - gateHalf]],
              [[minX, vz + gateHalf], [minX, maxZ]],
              [[maxX, minZ], [maxX, vz - gateHalf]],
              [[maxX, vz + gateHalf], [maxX, maxZ]],
            ];
            for (const [[x0, z0], [x1, z1]] of wallSegs) {
              const len = Math.hypot(x1 - x0, z1 - z0);
              if (len < 2.0) continue;
              const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
              const gy = groundAt(mx, mz);
              const yaw = Math.atan2(-(z1 - z0), x1 - x0);
              const wBody = box(root, [len, 1.62, 0.26], [mx, gy + 0.70, mz], mats.wall);
              wBody.rotation.y = yaw;
              const wCap = box(root, [len + 0.16, 0.12, 0.38], [mx, gy + 1.55, mz], mats.roof);
              wCap.rotation.y = yaw;
              groundAt.collisionGuard?.registerObstacle({
                x: mx,
                z: mz,
                width: len,
                depth: 0.48,
                yaw,
                kind: 'wall',
                ref: wBody,
              });
            }
            // 四面庄园院门皆立宋制「乌头瓦檐门楼 + 抱鼓石础 + 向内敞开双扇板门」（绝不留光秃缺口或死墙！）
            const timberGateMat = mats.darkWood ?? mats.timber ?? mats.wood;
            const leafGateMat = mats.timber ?? mats.wood ?? timberGateMat;
            for (const [gx, gz, gyaw, inSign] of [
              [vx, maxZ, 0, -1],
              [vx, minZ, 0, 1],
              [minX, vz, Math.PI * 0.5, 1],
              [maxX, vz, Math.PI * 0.5, -1],
            ]) {
              const gg = groundAt(gx, gz);
              const gateGrp = new THREE.Group();
              gateGrp.position.set(gx, gg, gz);
              gateGrp.rotation.y = gyaw;
              root.add(gateGrp);
              for (const s of [-1, 1]) {
                box(gateGrp, [0.42, 0.38, 0.56], [s * gateHalf, 0.19, 0], mats.rock);
                box(gateGrp, [0.22, 2.55, 0.24], [s * gateHalf, 1.28, 0], timberGateMat);
                // 向院内旋转敞开的木板双扇院门
                const leaf = box(
                  gateGrp,
                  [gateHalf * 0.86, 2.08, 0.07],
                  [s * (gateHalf - 0.16), 1.08, inSign * gateHalf * 0.40],
                  leafGateMat,
                );
                leaf.rotation.y = s * inSign * -1.16;
              }
              box(gateGrp, [gateHalf * 2 + 0.48, 0.18, 0.28], [0, 2.42, 0], timberGateMat);
              roof(gateGrp, gateHalf * 2 + 1.35, 1.85, 0.72, [0, 2.52, 0], mats, mats.roof);
            }
          }
        }
        builtVillageCenters.push([vx, vz, hasCourtyard, villageYaw]);

        if (spec.id !== 'north-open-levee' && vIdx === 0) {
          landmarkSites.push({
            kind: 'village',
            scrollX: Math.round(worldToScrollX(vx)),
            x: vx,
            z: vz,
            houses: localBuilt.length,
          });
        }
      }
    });
    spec.resolvedVillages = builtVillageCenters;

    // 相邻干陆聚落之间铺设自然弯曲乡间驿道（从村口外缘起算并经碰撞守卫自动绕避一切民居院落！）
    for (let i = 1; i < builtVillageCenters.length; i++) {
      const a = builtVillageCenters[i - 1], b = builtVillageCenters[i];
      const distAB = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (distAB > 82 && distAB < 960) {
        const ux = (b[0] - a[0]) / distAB, uz = (b[1] - a[1]) / distAB;
        const startPt = [a[0] + ux * 36, a[1] + uz * 36];
        const endPt = [b[0] - ux * 36, b[1] - uz * 36];
        const midX = (a[0] + b[0]) * 0.5 + (i % 2 ? 22 : -22);
        const midZ = (a[1] + b[1]) * 0.5 + (i % 2 ? 18 : -18);
        addDryRoad([startPt, [midX, midZ], endPt], 2.0);
      }
    }

    // 2) 「村田相依 · 百亩连片水田圩」：水田环拱村落外围（78~165m）铺展成 260m~340m 级连绵大圩田，外缘随水就山、内腹阡陌井然！
    const findVillageAdjacentFieldSpot = (vx, vz, prx, prz, prefAngle) => {
      const checkR = Math.min(54, Math.min(prx, prz) * 0.48);
      for (const dist of [104, 126, 86, 148, 72]) {
        for (let step = 0; step < 16; step++) {
          const dir = step % 2 === 0 ? 1 : -1;
          const ang = prefAngle + dir * Math.ceil(step / 2) * (Math.PI / 8);
          const cx = vx + Math.cos(ang) * dist;
          const cz = vz + Math.sin(ang) * dist * 0.92;
          if (Math.abs(cx - spec.x) > spec.rx * 0.92 || Math.abs(cz - spec.z) > spec.rz * 0.92) continue;
          if (cx >= 2150 && cx <= 3300 && Math.abs(cz - 1620) < 88) continue;
          if (cx >= 4096 && cx <= 4805 && cz >= 748 && cz <= 1236) continue;
          if (cx >= 15 && cx <= 170 && cz >= 1025 && cz <= 1190) continue;
          if (Math.hypot(cx - (-620), cz - 1210) < 185) continue;
          if (Math.hypot(cx - 3632, cz - 1102) < 355) continue;
          if ([
            [388, 1036], [3985, 985], [-3985, 1015], [3005, 1035], [7015, 1045], [1995, -1635],
          ].some(([ex, ez]) => Math.hypot(cx - ex, cz - ez) < 92)) continue;
          // 与所有聚落中心保持 >= 54m 避免压住村舍
          if (builtVillageCenters.some(v => Math.hypot(v[0] - cx, v[1] - cz) < 54)) continue;
          if (builtPaddies.some(p => Math.hypot(p[0] - cx, p[1] - cz) < 88)) continue;
          const c = groundAt(cx, cz);
          if (c < 1.04 || c > 13.5) continue;
          let lo = c, hi = c, dryOk = true;
          for (let k = 0; k < 8; k++) {
            const ka = (k / 8) * TAU;
            const h = groundAt(cx + Math.cos(ka) * checkR, cz + Math.sin(ka) * checkR);
            if (h < 0.92) { dryOk = false; break; }
            lo = Math.min(lo, h);
            hi = Math.max(hi, h);
          }
          if (dryOk && hi - lo <= 2.55) return [cx, cz];
        }
      }
      return null;
    };

    const paddySpecs = spec.paddies || [];
    builtVillageCenters.forEach(([vx, vz, , villageYaw = 0], vIdx) => {
      // 每个平原村落外围环拱 3 大片百亩连畴鱼鳞水田圩（单圩跨度可达 260m~340m！），并用乡间泥路与村口直接相连
      const template = paddySpecs[vIdx % Math.max(1, paddySpecs.length)] || [vx, vz, 118, 76];
      const baseRx = clamp((template[2] || 112) * 1.46, 118, 176);
      const baseRz = clamp((template[3] || 74) * 1.42, 78, 114);
      const wingAngles = [
        villageYaw + 0.28,
        villageYaw - Math.PI * 0.56,
        villageYaw + Math.PI * 0.68,
        villageYaw - Math.PI * 0.14,
      ];
      let builtWings = 0;
      wingAngles.forEach((prefAng, wIdx) => {
        if (builtWings >= 3) return;
        const spot = findVillageAdjacentFieldSpot(vx, vz, baseRx, baseRz, prefAng);
        if (!spot) return;
        const [px, pz] = spot;
        const scaleWing = wIdx === 0 ? 1.0 : (wIdx === 1 ? 0.94 : 0.88);
        const plots = buildPaddyMosaicBelt(root, {
          cx: px,
          cz: pz,
          rx: baseRx * scaleWing,
          rz: baseRz * scaleWing,
          angle: villageYaw + (hash(pIdx * 19 + vIdx, wIdx * 7) - 0.5) * 0.26,
          seed: pIdx * 31 + vIdx * 13 + wIdx * 7 + 3,
          paddyMaterial,
          bundMat,
          mats,
          groundAt,
          buildings,
          builders: { box, beam, roof, ribbon },
        });
        if (plots > 0) {
          builtWings++;
          builtPaddies.push([px, pz, baseRx * scaleWing, baseRz * scaleWing, vx, vz]);
          const dirX = px - vx, dirZ = pz - vz;
          const dLen = Math.hypot(dirX, dirZ) || 1;
          if (dLen > 56) {
            addDryRoad([
              [vx + (dirX / dLen) * 34, vz + (dirZ / dLen) * 32],
              [vx + dirX * 0.55, vz + dirZ * 0.55],
              [px - (dirX / dLen) * 22, pz - (dirZ / dLen) * 18],
            ], 1.65);
          }
          if (spec.id !== 'north-open-levee' && builtPaddies.length === 1) {
            landmarkSites.push({
              kind: 'field',
              scrollX: Math.round(worldToScrollX(px)),
              x: px,
              z: pz,
              houses: 0,
            });
          }
        }
      });
    });
    spec.resolvedPaddies = builtPaddies;

    // 3) 顺应斜向支江、双汊三角洲与内湖出口的跨河石拱桥、夹岸松竹与舟楫生态
    channels.forEach((ch, cIdx) => {
      const pts = ch.samples;
      // (a) 垂直于实际斜向/南北河道切线的跨水石拱桥
      if (ch.bridgeAt !== null && ch.bridgeAt !== undefined && pts.length > 4) {
        const sIdx = clamp(Math.round(ch.bridgeAt * (pts.length - 1)), 2, pts.length - 3);
        const sp = pts[sIdx];
        if (groundAt(sp.x, sp.z) < -0.20) {
          let bankA = null, bankB = null;
          for (let d = ch.halfWidth * 0.68; d <= ch.halfWidth * 2.15; d += 4) {
            const ax = sp.x - sp.nx * d, az = sp.z - sp.nz * d;
            const bx = sp.x + sp.nx * d, bz = sp.z + sp.nz * d;
            if (!bankA && groundAt(ax, az) > 1.18) bankA = [ax - sp.nx * 3, az - sp.nz * 3];
            if (!bankB && groundAt(bx, bz) > 1.18) bankB = [bx + sp.nx * 3, bz + sp.nz * 3];
          }
          if (bankA && bankB && Math.hypot(bankB[0] - bankA[0], bankB[1] - bankA[1]) < 235) {
            try {
              const br = distantBridge(root, bankA, bankB, mats, colliders, groundAt);
              distantBridges.push(br);
              const extA = [bankA[0] - sp.nx * 28, bankA[1] - sp.nz * 28];
              const extB = [bankB[0] + sp.nx * 28, bankB[1] + sp.nz * 28];
              addDryRoad([extA, bankA], 2.4);
              addDryRoad([bankB, extB], 2.4);
            } catch {}
          }
        }
      }

      // (b) 沿斜向/弯曲河岸错落点缀苍松与潇湘修竹
      if (pine && branches) {
        const groveCount = Math.max(3, Math.round(6 * detailScale));
        for (let g = 0; g < groveCount; g++) {
          const frac = 0.16 + (g / Math.max(1, groveCount - 1)) * 0.68;
          if (ch.bridgeAt !== null && Math.abs(frac - ch.bridgeAt) < 0.09) continue;
          const sp = pts[Math.round(frac * (pts.length - 1))];
          const side = g % 2 === 0 ? -1 : 1;
          const dist = ch.halfWidth * 1.42 + 14 + hash(pIdx + cIdx, g * 19) * 20;
          const gx = sp.x + sp.nx * side * dist;
          const gz = sp.z + sp.nz * side * dist;
          const gy = groundAt(gx, gz);
          if (gy > 1.25) {
            pine(root, gx, gy - 0.06, gz, 1.0 + hash(pIdx + 5, g * 13) * 0.55, mats, branches);
            if (g % 2 === 1) {
              addSongBambooClump(root, gx - sp.tx * 5.5, gz - sp.tz * 5.5, pIdx * 41 + g * 17, mats, groundAt, detailScale * 0.8);
            }
          }
        }
      }

      // (c) 沿斜贯支江与双汊河口布置扬帆商船、摇橹小艇与泊岸垂纶渔舟（河中有船、顺河穿行、动静相生！）
      for (const [bIdx, frac] of [0.18, 0.34, 0.48, 0.64, 0.76, 0.90].entries()) {
        if (ch.bridgeAt !== null && Math.abs(frac - ch.bridgeAt) < 0.11) continue;
        const sp = pts[Math.round(frac * (pts.length - 1))];
        const laneShift = ((bIdx % 2 === 0 ? 1 : -1) * Math.min(3.2, ch.halfWidth * 0.15));
        const bx = sp.x + sp.nx * laneShift;
        const bz = sp.z + sp.nz * laneShift;
        if (isOpenWater(bx, bz, 5.5, -0.18)) {
          let precomputedRoute = null;
          if (bIdx % 2 === 1) {
            const fA = Math.max(0.06, frac - 0.055);
            const fB = Math.min(0.94, frac + 0.055);
            const crossesBridge = ch.bridgeAt !== null && fA < ch.bridgeAt + 0.075 && fB > ch.bridgeAt - 0.075;
            if (!crossesBridge) {
              const laneOff = Math.min(2.4, ch.halfWidth * 0.14);
              const loopVerts = [];
              let allWater = true;
              for (let s = 0; s <= 4; s++) {
                const pSample = pts[Math.round(THREE.MathUtils.lerp(fA, fB, s / 4) * (pts.length - 1))];
                const vx = pSample.x - pSample.nx * laneOff;
                const vz = pSample.z - pSample.nz * laneOff;
                if (!isOpenWater(vx, vz, 2.2, -0.15)) { allWater = false; break; }
                loopVerts.push(new THREE.Vector3(vx, 0, vz));
              }
              for (let s = 4; s >= 0 && allWater; s--) {
                const pSample = pts[Math.round(THREE.MathUtils.lerp(fA, fB, s / 4) * (pts.length - 1))];
                const vx = pSample.x + pSample.nx * laneOff;
                const vz = pSample.z + pSample.nz * laneOff;
                if (!isOpenWater(vx, vz, 2.2, -0.15)) { allWater = false; break; }
                loopVerts.push(new THREE.Vector3(vx, 0, vz));
              }
              if (allWater && loopVerts.length >= 6) {
                const rCurve = new THREE.CatmullRomCurve3(loopVerts, true, 'centripetal');
                rCurve.arcLengthDivisions = 160;
                const rLen = rCurve.getLength();
                const tmpV = new THREE.Vector3();
                for (let k = 0; k < 24; k++) {
                  rCurve.getPointAt(k / 24, tmpV);
                  if (groundAt(tmpV.x, tmpV.z) > -0.12) { allWater = false; break; }
                }
                if (allWater) {
                  precomputedRoute = {
                    curve: rCurve,
                    length: rLen,
                    phase: hash(pIdx + cIdx, frac * 100 + bIdx * 7),
                    speed: 0.92 + (bIdx % 3) * 0.12,
                  };
                }
              }
            }
          }
          const moving = Boolean(precomputedRoute);
          const hasSail = ch.halfWidth >= 26 && (bIdx === 2 || bIdx === 4);
          const action = moving ? (bIdx % 4 === 1 ? 'row' : 'pole') : 'idle';
          const boat = createBoat(boatMaterials, {
            canopy: !hasSail && bIdx % 3 !== 2,
            sail: hasSail,
            action,
          });
          boat.position.set(bx, 0.25, bz);
          boat.rotation.y = Math.atan2(sp.tx, sp.tz) + (bIdx % 2 === 0 ? 0 : Math.PI);
          boat.scale.setScalar(hasSail ? 1.08 : 0.92 + (bIdx % 3) * 0.06);
          Object.assign(boat.userData, {
            action,
            origin: boat.position.clone(),
            phase: hash(pIdx + cIdx, frac * 100 + bIdx * 7) * TAU,
            speed: moving ? precomputedRoute.speed : 0,
            precomputedRoute,
            inlandWater: true,
          });
          root.add(boat);
          boats.push(boat);
        }
      }
    });

    // 4) 内陆湖荡（云梦澄湖、洄水月湖、北麓天镜澄潭）：湖心青螺小屿筑观景凉亭与松竹，湖面多舟泛波垂纶！
    lakes.forEach((lk, lIdx) => {
      if (lk.island && !lk.skipAutoPavilion) {
        const [ix, iz] = lk.island;
        const ig = groundAt(ix, iz);
        if (ig > 1.05) {
          pavilion(root, ix, iz, 1.04, mats, colliders, groundAt);
          addSongBambooClump(root, ix - 9, iz + 6, pIdx * 53 + lIdx * 19, mats, groundAt, detailScale * 0.85);
          if (pine && branches) {
            for (const [ox, oz] of [[10, -5], [-8, -7], [7, 8]]) {
              const py = groundAt(ix + ox, iz + oz);
              if (py > 0.85) pine(root, ix + ox, py - 0.05, iz + oz, 1.05, mats, branches);
            }
          }
        }
      }
      const lakeBoatSlots = [
        [-lk.rx * 0.38, -lk.rz * 0.28, false, true],
        [lk.rx * 0.36, lk.rz * 0.24, true, false],
        [-lk.rx * 0.26, lk.rz * 0.34, true, false],
        [lk.rx * 0.42, -lk.rz * 0.22, false, false],
      ];
      for (const [slotIdx, [ox, oz, moving, hasSail]] of lakeBoatSlots.entries()) {
        const bx = lk.cx + ox, bz = lk.cz + oz;
        if (isOpenWater(bx, bz, 10, -0.20)) {
          const action = moving ? (slotIdx % 2 === 1 ? 'pole' : 'row') : 'idle';
          const boat = createBoat(boatMaterials, { canopy: !hasSail, sail: hasSail, action });
          boat.position.set(bx, 0.25, bz);
          boat.rotation.y = hash(lIdx * 13 + slotIdx, pIdx * 7) * TAU;
          boat.scale.setScalar(hasSail ? 1.08 : 0.94 + (slotIdx % 2) * 0.06);
          Object.assign(boat.userData, {
            action,
            origin: boat.position.clone(),
            phase: hash(pIdx, lIdx * 31 + slotIdx * 11) * TAU,
            speed: moving ? 0.65 + lIdx * 0.10 + slotIdx * 0.06 : 0,
            inlandWater: true,
          });
          root.add(boat);
          boats.push(boat);
        }
      }
    });
  });

  // 5) 「山北沧浪长河」（北山主脉与山阴河谷之间的自然开阔北江水道）布置远帆与泊舟
  [[-5400, -1180], [-3900, -1190], [-2100, -1190], [-200, -1160], [950, -1160], [2650, -1180], [4100, -1190], [7850, -1100]].forEach(([nx, nz], bIdx) => {
    if (isOpenWater(nx, nz, 32, -0.24)) {
      const moving = bIdx % 3 === 0;
      const sail = bIdx % 2 === 0;
      const action = moving ? 'row' : 'idle';
      const boat = createBoat(boatMaterials, { canopy: !sail, sail, action });
      boat.position.set(nx, 0.25, nz);
      boat.scale.setScalar(sail ? 1.18 : 1.0);
      Object.assign(boat.userData, {
        action,
        origin: boat.position.clone(),
        phase: hash(nx, nz) * TAU,
        speed: moving ? 0.75 + hash(nz, nx) * 0.3 : 0,
      });
      root.add(boat);
      boats.push(boat);
    }
  });
}
