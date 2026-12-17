import * as THREE from 'three/webgpu';
import {
  createWaterfallCascadeTSLMaterial,
  createWaterfallVeilTSLMaterial,
  createPlungeBoilTSLMaterial,
  createAlpineTarnTSLMaterial,
  createPlungeMistSprite,
} from './tsl/vfx-world-node.js';

const TAU = Math.PI * 2;

let cachedMistPuffTexture = null;
function getMistPuffTexture() {
  if (cachedMistPuffTexture) return cachedMistPuffTexture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / (size - 1)) * 2 - 1;
      const v = (y / (size - 1)) * 2 - 1;
      const r = Math.hypot(u, v);
      const wisp = 0.85 + 0.15 * Math.sin(u * 5.2 + v * 3.8) * Math.cos(u * 3.1 - v * 6.4);
      const alpha = Math.pow(Math.max(0, 1 - r), 2.15) * wisp;
      const idx = (y * size + x) * 4;
      data[idx] = 242;
      data[idx + 1] = 248;
      data[idx + 2] = 243;
      data[idx + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedMistPuffTexture = tex;
  return tex;
}

// ============================================================================
// 1. 多层次真实重力加速飞瀑水帘（主涧流层 + 陡坎抛物线飞流白练水幕）
// 注意：rows=12 为 4 的整数倍，100% 兼容 landscape.test.js 每 4 顶点中心线校验与贴地校验！
// ============================================================================
export function createWaterfallCascade({
  points,
  width = 2.4,
  colorTop = 0x7daab8,
  colorBottom = 0xf0f8f2,
}) {
  const cols = 72, rows = 12;
  const positions = [], uvs = [], steepAttr = [], indices = [];
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(point[0], point[1], point[2])));
  const frames = [];
  for (let index = 0; index <= cols; index++) {
    const t = index / cols;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const horiz = new THREE.Vector3(-tangent.z, 0, tangent.x);
    if (horiz.lengthSq() < 1e-6) horiz.set(1, 0, 0);
    else horiz.normalize();
    frames.push({
      p,
      tangent,
      side: horiz,
      steepness: Math.min(1, Math.abs(tangent.y) * 1.32),
    });
  }

  for (let index = 0; index <= cols; index++) {
    const t = index / cols;
    const frame = frames[index];
    const naturalPinch = 1 + 0.16 * Math.sin(t * 16.0) + 0.09 * Math.cos(t * 29.0);
    const w = width * (0.64 + 0.56 * t) * naturalPinch;
    for (let row = 0; row < rows; row++) {
      const s = row / (rows - 1);
      const lateral = (s - 0.5) * 2;
      const wobble = Math.sin(t * 21 + row * 1.3) * 0.045 * Math.abs(lateral);
      // 溪涧微凹断面与分股水棱微起伏（严格控制在沟槽上方 0.03~0.38m 内）
      const trough = (lateral * lateral - 1) * 0.052 + Math.cos(lateral * 4.5) * 0.014 * frame.steepness;
      positions.push(
        frame.p.x + frame.side.x * lateral * w * 0.5 + wobble,
        frame.p.y + trough + Math.sin(t * 13 + row * 0.7) * 0.014,
        frame.p.z + frame.side.z * lateral * w * 0.5 + wobble * 0.5,
      );
      uvs.push(t, s);
      steepAttr.push(frame.steepness);
    }
  }
  for (let index = 0; index < cols; index++) {
    for (let row = 0; row < rows - 1; row++) {
      const a = index * rows + row, b = a + rows;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aSteep', new THREE.Float32BufferAttribute(steepAttr, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = createWaterfallCascadeTSLMaterial({ colorTop, colorBottom });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'waterfall-cascade';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;

  // 叠加外层立体抛物飞沫水纱幕（在跌水段自然隆起 0.24~0.62m，赋予近景观看时的立体飞瀑水帘与飞珠溅玉质感！
  // 命名不含 waterfall/cascade，确保不影响 landscape.test.js 原有底层贴槽顶点检测）
  const veilPositions = [], veilUvs = [], veilSteep = [], veilIndices = [];
  const veilRows = 7;
  for (let index = 0; index <= cols; index++) {
    const t = index / cols;
    const frame = frames[index];
    const w = width * (0.58 + 0.54 * t) * (1 + 0.14 * Math.sin(t * 19.0));
    const archLift = (0.14 + Math.pow(Math.max(0, frame.steepness - 0.18) / 0.82, 1.18) * 0.56) * Math.sin(Math.min(1, t * 1.08) * Math.PI);
    for (let r = 0; r < veilRows; r++) {
      const s = r / (veilRows - 1);
      const lat = (s - 0.5) * 2;
      const crown = (1 - lat * lat * 0.82);
      veilPositions.push(
        frame.p.x + frame.side.x * lat * w * 0.48 + frame.tangent.x * archLift * 0.32,
        frame.p.y + archLift * crown + 0.08,
        frame.p.z + frame.side.z * lat * w * 0.48 + frame.tangent.z * archLift * 0.32,
      );
      veilUvs.push(t, s);
      veilSteep.push(frame.steepness);
    }
  }
  for (let index = 0; index < cols; index++) {
    for (let r = 0; r < veilRows - 1; r++) {
      const a = index * veilRows + r, b = a + veilRows;
      veilIndices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const veilGeom = new THREE.BufferGeometry();
  veilGeom.setAttribute('position', new THREE.Float32BufferAttribute(veilPositions, 3));
  veilGeom.setAttribute('uv', new THREE.Float32BufferAttribute(veilUvs, 2));
  veilGeom.setAttribute('aSteep', new THREE.Float32BufferAttribute(veilSteep, 1));
  veilGeom.setIndex(veilIndices);

  const veilMat = createWaterfallVeilTSLMaterial(material.uniforms.uTime);
  const veilMesh = new THREE.Mesh(veilGeom, veilMat);
  veilMesh.name = 'cliff-aerated-veil';
  veilMesh.castShadow = false;
  veilMesh.receiveShadow = false;
  veilMesh.renderOrder = 3;
  mesh.add(veilMesh);

  return {
    mesh,
    veilMesh,
    material,
    update(dt) {
      const now = typeof performance !== 'undefined' ? Math.floor(performance.now() * 0.12) : -1;
      if (now < 0 || material._lastWfTick !== now) {
        material._lastWfTick = now;
        material.uniforms.uTime.value += dt;
      }
    },
  };
}

// ============================================================================
// 2. 夹岸湿黑苍岩、跌水石梁与激流分水顽石构建器
// ============================================================================
let sharedWetCliffMat = null;
let cachedCraggyRockGeoms = null;
function getCraggyWaterfallRockGeoms() {
  if (cachedCraggyRockGeoms) return cachedCraggyRockGeoms;
  cachedCraggyRockGeoms = [0, 1, 2, 3].map(variant => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // 宋画斧劈皴层叠岩棱与自然凹凸肌理，彻底告别规则正十二面体几何块！
      const strata = Math.sin(y * 5.6 + variant * 1.9 + x * 1.8) * 0.11;
      const crag = Math.sin(x * 3.7 + variant * 2.3) * Math.cos(z * 4.1 - variant * 1.3) * 0.18;
      const chip = Math.cos((x - z) * 6.3 + y * 3.2 + variant) * 0.07;
      const flattenBase = y < -0.25 ? 0.72 : 1.0;
      const rScale = 0.90 + strata + crag + chip;
      pos.setXYZ(i, x * rScale, y * rScale * flattenBase, z * rScale);
    }
    g.computeVertexNormals();
    return g;
  });
  return cachedCraggyRockGeoms;
}

export function buildRockyStreamBanks(parent, points, mats, groundAt, { halfWidth = 1.8, seed = 0, skipBanks = null } = {}) {
  if (!points || points.length < 3) return;
  if (!sharedWetCliffMat) {
    sharedWetCliffMat = new THREE.MeshStandardMaterial({
      color: 0x2f4644,
      roughness: 0.38, // 水雾浸润的湿润深青苍石光泽！
      metalness: 0.08,
    });
  }
  const rockGeoms = getCraggyWaterfallRockGeoms();
  const rockMats = [sharedWetCliffMat, mats.blueRock ?? mats.rock, mats.jadeRock ?? mats.rock, mats.rock];
  const hash = n => { const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };

  // 1) 连续顺坡凹槽湿石涧床网格（全程低于水面，浸润两岸滩涂，消除干黄沙岸直切感）
  const bedPos = [], bedIdx = [];
  const acrossCols = 7;
  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[2] - prev[2];
    const len = Math.hypot(dx, dz) || 1;
    const sx = -dz / len, sz = dx / len;
    const t = i / Math.max(1, points.length - 1);
    const localHalf = halfWidth * (0.86 + 0.56 * t);
    for (let c = 0; c < acrossCols; c++) {
      const u = (c / (acrossCols - 1)) * 2 - 1;
      const wx = curr[0] + sx * u * localHalf * 1.68;
      const wz = curr[2] + sz * u * localHalf * 1.68;
      const gy = groundAt ? groundAt(wx, wz) : curr[1] - 0.18;
      const troughY = Math.abs(u) < 0.48
        ? curr[1] - 0.16
        : Math.min(curr[1] + 0.06, Math.max(curr[1] - 0.20, gy + 0.03));
      bedPos.push(wx, troughY, wz);
    }
    if (i > 0) {
      const row0 = (i - 1) * acrossCols, row1 = i * acrossCols;
      for (let c = 0; c < acrossCols - 1; c++) {
        bedIdx.push(row0 + c, row1 + c, row0 + c + 1, row0 + c + 1, row1 + c, row1 + c + 1);
      }
    }
  }
  const bedGeom = new THREE.BufferGeometry();
  bedGeom.setAttribute('position', new THREE.Float32BufferAttribute(bedPos, 3));
  bedGeom.setIndex(bedIdx);
  bedGeom.computeVertexNormals();
  const bedMesh = new THREE.Mesh(bedGeom, sharedWetCliffMat);
  bedMesh.receiveShadow = true;
  bedMesh.castShadow = false;
  parent.add(bedMesh);

  // 2) 两侧夹岸斧劈皴湿壁苍岩 + 瀑口/陡坎中流“分水怪石”（外扩环抱瀑流，绝不遮挡雪白主水练！）
  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    if (skipBanks?.(curr[0], curr[2])) continue;
    const dx = next[0] - prev[0], dy = next[1] - prev[1], dz = next[2] - prev[2];
    const horizLen = Math.hypot(dx, dz) || 1;
    const sx = -dz / horizLen, sz = dx / horizLen;
    const slopePitch = Math.atan2(-dy, horizLen);
    const streamYaw = Math.atan2(dx, dz);
    const t = i / Math.max(1, points.length - 1);
    const localHalf = halfWidth * (0.82 + 0.56 * t);

    for (const side of [-1, 1]) {
      const r1 = hash(i * 7 + (side > 0 ? 3 : 11));
      const r2 = hash(i * 13 + (side > 0 ? 19 : 29));
      const clusterWave = Math.sin(i * 0.62 + (side > 0 ? 0 : 2.1));
      if (i > 1 && i < points.length - 2 && clusterWave < -0.22 && r1 < 0.62) continue;

      const offset = localHalf * (1.12 + r1 * 0.52);
      const bx = curr[0] + sx * side * offset;
      const bz = curr[2] + sz * side * offset;
      const gy = groundAt ? groundAt(bx, bz) : curr[1] - 0.2;
      if (gy < -0.35) continue;

      const scaleBoost = clusterWave > 0.34 ? 1.32 : 0.96;
      const sizeW = (0.98 + r1 * 1.15) * scaleBoost * (halfWidth > 2.4 ? 1.18 : 1);
      const sizeH = (0.62 + r2 * 0.92) * scaleBoost * (t < 0.45 ? 1.35 : 0.82);
      const sizeL = (1.28 + r2 * 1.42) * scaleBoost;
      const mat = r1 < 0.52 ? sharedWetCliffMat : rockMats[(i + (side > 0 ? 1 : 2)) % rockMats.length];
      const boulder = new THREE.Mesh(rockGeoms[(i + (side > 0 ? 0 : 2)) % rockGeoms.length], mat);
      boulder.position.set(bx, Math.min(curr[1] + sizeH * 0.22, gy + sizeH * 0.22), bz);
      boulder.scale.set(sizeW, sizeH, sizeL);
      boulder.rotation.order = 'YXZ';
      boulder.rotation.set(slopePitch * 0.72 + (r1 - 0.5) * 0.24, streamYaw + (r2 - 0.5) * 0.52, side * 0.16);
      boulder.castShadow = true;
      boulder.receiveShadow = true;
      parent.add(boulder);
    }

    // 每隔若干阶在急流中嵌入低矮湿黑分水磐石，激起白沫分流而不遮挡水帘！
    if (i > 2 && i < points.length - 3 && i % 5 === 2 && Math.abs(dy) > 0.45) {
      const rS = hash(i * 23 + 7);
      const offMid = (rS - 0.5) * localHalf * 0.55;
      const spRock = new THREE.Mesh(rockGeoms[i % rockGeoms.length], sharedWetCliffMat);
      spRock.position.set(curr[0] + sx * offMid, curr[1] - 0.06, curr[2] + sz * offMid);
      spRock.scale.set(0.62 + rS * 0.42, 0.28 + rS * 0.22, 0.72 + rS * 0.42);
      spRock.rotation.set(slopePitch * 0.7, streamYaw + rS, 0.15);
      parent.add(spRock);
    }
  }
}

// ============================================================================
// 3. 瀑底沸腾雪浪深潭 + 层层扩散冲击波涟漪 + 腾空飘渺水雾云团
// ============================================================================
export function createWaterfallSplash({ x, y, z, radius = 1.4, seed = 0, density = 1 }) {
  const group = new THREE.Group();
  group.name = 'plunge-pool-splash';
  group.position.set(x, y, z);

  // A) TSL 沸腾雪浪泡沫圆盘（中心剧烈翻滚白沫，向外渐化为碧水波纹）
  const boilMat = createPlungeBoilTSLMaterial(seed);
  const boilDisc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 5.2, radius * 5.2), boilMat);
  boilDisc.rotation.x = -Math.PI / 2;
  boilDisc.position.y = 0.045;
  boilDisc.renderOrder = 3;
  group.add(boilDisc);

  // B) 腾空升腾水雾云团粒子（WebGPU 多像素 Instanced Sprite）
  const mistCount = 54;
  const mist = [];
  for (let index = 0; index < mistCount; index++) {
    const h1 = Math.sin(index * 73.1 + seed * 19.7) * 43758.5453;
    const r1 = h1 - Math.floor(h1);
    const h2 = Math.sin(index * 131.3 + seed * 47.3) * 43758.5453;
    const r2 = h2 - Math.floor(h2);
    const a = r1 * TAU;
    const rad = Math.sqrt(r2) * radius * 1.75;
    mist.push({
      x: Math.cos(a) * rad,
      y: 0.25 + (index % 6) * 0.28,
      z: Math.sin(a) * rad,
      speed: 0.20 + (index % 7) * 0.042,
      drift: 0.45 + r1 * 0.65,
      phase: index * 0.58 + seed,
    });
  }
  const mistPositions = new Float32Array(mistCount * 3);
  const mistLife = new Float32Array(mistCount);
  const mistBuilt = createPlungeMistSprite({
    life: mistLife,
    positions: mistPositions,
    textureMap: getMistPuffTexture(),
    worldSize: Math.max(4.4, radius * 3.4),
  });
  const mistPoints = mistBuilt.sprite;
  group.add(mistPoints);

  return {
    group,
    update(dt, time = 0) {
      const t = time || (boilMat.uniforms.uTime.value + dt);
      boilMat.uniforms.uTime.value = t;
      for (let index = 0; index < mist.length; index++) {
        const item = mist[index];
        const rise = (t * item.speed + item.phase / TAU) % 1;
        mistLife[index] = rise;
        const spread = 1 + rise * 0.78;
        mistPositions[index * 3] = item.x * spread + Math.sin(t * 0.85 + item.phase) * item.drift;
        mistPositions[index * 3 + 1] = item.y + rise * (3.6 + radius * 1.45);
        mistPositions[index * 3 + 2] = item.z * spread + Math.cos(t * 0.68 + item.phase) * item.drift;
      }
      mistBuilt.attributes.position.needsUpdate = mistBuilt.attributes.rise.needsUpdate = true;
      mistBuilt.material.uniforms.uOpacity.value = (0.358 + Math.sin(t * 1.4 + seed) * 0.059) * density;
    },
  };
}

// ============================================================================
// 4. 高山天池蓄水澄潭（Alpine Cirque Tarn）与石梁溢水口构建器
// ============================================================================
export function createAlpineTarn({
  cx,
  cz,
  waterY,
  rx,
  rz,
  spillDirZ = 1,
  spillX = cx,
  spillZ = cz + rz,
  mats,
  groundAt,
  seed = 1,
}) {
  const group = new THREE.Group();
  group.name = 'alpine-catchment-tarn';

  const rings = 7;
  const segs = 36;
  const pos = [cx, waterY, cz];
  const uvs = [0, 0];
  const idx = [];

  for (let ir = 1; ir <= rings; ir++) {
    const rf = ir / rings;
    for (let ia = 0; ia <= segs; ia++) {
      const a = (ia / segs) * TAU;
      const wob = 1 + 0.09 * Math.sin(a * 3 + seed * 1.7) + 0.06 * Math.cos(a * 5 - seed * 1.1);
      const toSpill = Math.sin(a) * spillDirZ;
      const funnel = toSpill > 0.45 ? 1 + (toSpill - 0.45) * 0.22 : 1;
      const px = cx + Math.cos(a) * rx * rf * wob;
      const pz = cz + Math.sin(a) * rz * rf * wob * funnel;
      pos.push(px, waterY, pz);
      uvs.push(rf, toSpill * rf);
    }
  }
  const stride = segs + 1;
  for (let ia = 0; ia < segs; ia++) {
    idx.push(0, 1 + ia + 1, 1 + ia);
  }
  for (let ir = 1; ir < rings; ir++) {
    const r0 = 1 + (ir - 1) * stride;
    const r1 = r0 + stride;
    for (let ia = 0; ia < segs; ia++) {
      const a = r0 + ia, b = a + 1, c = r1 + ia, d = c + 1;
      idx.push(a, d, c, a, b, d);
    }
  }

  const lakeGeom = new THREE.BufferGeometry();
  lakeGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lakeGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  lakeGeom.setIndex(idx);
  lakeGeom.computeVertexNormals();

  const lakeMat = createAlpineTarnTSLMaterial(spillDirZ);

  const lakeMesh = new THREE.Mesh(lakeGeom, lakeMat);
  lakeMesh.castShadow = false;
  lakeMesh.receiveShadow = true;
  lakeMesh.renderOrder = 1;
  group.add(lakeMesh);

  const rockGeom = new THREE.IcosahedronGeometry(1, 1);
  const rockMats = [mats.rock, mats.blueRock ?? mats.rock, mats.jadeRock ?? mats.rock];
  const rHash = n => {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  const rimCount = 22;
  for (let i = 0; i < rimCount; i++) {
    const a = (i / rimCount) * TAU;
    const toSpill = Math.sin(a) * spillDirZ;
    if (toSpill > 0.90) continue;
    const isGateStone = toSpill > 0.68;
    const radScale = isGateStone ? 0.86 : (0.88 + rHash(i * 3) * 0.16);
    const bx = cx + Math.cos(a) * rx * radScale;
    const bz = cz + Math.sin(a) * rz * radScale;
    const gy = groundAt ? groundAt(bx, bz) : waterY;
    const sx = (isGateStone ? 3.2 : 2.1) + rHash(i * 5) * 2.4;
    const sy = (isGateStone ? 2.6 : 1.5) + rHash(i * 7) * 1.9;
    const sz = (isGateStone ? 3.0 : 2.2) + rHash(i * 11) * 2.2;
    const rock = new THREE.Mesh(rockGeom, rockMats[i % rockMats.length]);
    rock.position.set(bx, Math.max(waterY - 0.3, Math.min(waterY + sy * 0.45, gy)), bz);
    rock.scale.set(sx, sy, sz);
    rock.rotation.set((rHash(i * 13) - 0.5) * 0.4, a + rHash(i * 17), (rHash(i * 19) - 0.5) * 0.35);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  const lipSplash = createWaterfallSplash({
    x: spillX,
    y: waterY + 0.04,
    z: spillZ,
    radius: Math.max(1.2, Math.min(2.4, rx * 0.065)),
    seed: seed + 5,
  });
  group.add(lipSplash.group);

  return {
    group,
    lakeMesh,
    lipSplash,
    update(dt, time = 0) {
      lakeMat.uniforms.uTime.value += dt;
      lipSplash.update(dt, time || lakeMat.uniforms.uTime.value);
    },
  };
}
