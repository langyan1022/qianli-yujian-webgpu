import * as THREE from 'three/webgpu';
import { createWoodlandWindTSLMaterial } from './tsl/terrain-foliage-node.js';
import { createPeachPetalSprite } from './tsl/vfx-world-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { worldToScrollX } from './scroll-world.js';
import { GLOBAL_WIND_UNIFORMS, getGlobalWindState } from './wind-field.js';

const TAU = Math.PI * 2;

function hash2(a, b = 0) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function paintGeometry(geometry, bottomHex, topHex, yMin = 0, yMax = 1) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c0 = new THREE.Color(bottomHex);
  const c1 = new THREE.Color(topHex);
  const tmp = new THREE.Color();
  const span = Math.max(0.001, yMax - yMin);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
    tmp.copy(c0).lerp(c1, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function joinParts(parts) {
  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

function limbSegment(a, b, rBottom, rTop, radial = 6, colorBottom = 0x564636, colorTop = 0x695744) {
  const vA = new THREE.Vector3(...a);
  const vB = new THREE.Vector3(...b);
  const dir = vB.clone().sub(vA);
  const len = Math.max(0.01, dir.length());
  const cyl = new THREE.CylinderGeometry(rTop, rBottom, len, radial, 1);
  cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  const mid = vA.add(vB).multiplyScalar(0.5);
  cyl.translate(mid.x, mid.y, mid.z);
  return paintGeometry(cyl, colorBottom, colorTop, Math.min(a[1], b[1]), Math.max(a[1], b[1]) + 0.05);
}

// 构造单枚北宋「攒三聚五 / 夹叶点」弧形尖叶（2 个三角面，轻盈透气，绝不用任何圆球叶垫！）
function pushPointedLeaf(posArr, colArr, idxArr, ox, oy, oz, yaw, pitch, len, width, baseHex, tipHex, roll = 0) {
  const start = posArr.length / 3;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const dx = cp * cy, dy = sp, dz = cp * sy;
  const sx = -sy * Math.cos(roll), syRoll = Math.sin(roll), sz = cy * Math.cos(roll);
  const hw = width * 0.5;
  posArr.push(
    ox, oy, oz,
    ox + dx * len * 0.46 - sx * hw, oy + dy * len * 0.46 + width * 0.16 - syRoll * hw, oz + dz * len * 0.46 - sz * hw,
    ox + dx * len, oy + dy * len - len * 0.11, oz + dz * len,
    ox + dx * len * 0.46 + sx * hw, oy + dy * len * 0.46 + width * 0.16 + syRoll * hw, oz + dz * len * 0.46 + sz * hw,
  );
  const c0 = new THREE.Color(baseHex);
  const c1 = new THREE.Color(tipHex);
  const cm = c0.clone().lerp(c1, 0.58);
  colArr.push(
    c0.r, c0.g, c0.b,
    cm.r, cm.g, cm.b,
    c1.r, c1.g, c1.b,
    cm.r, cm.g, cm.b,
  );
  idxArr.push(start, start + 1, start + 2, start, start + 2, start + 3);
}

// 构造立体微拢五瓣春桃/山茶花朵（花心胭脂深晕 -> 花瓣粉白清透，5 瓣共 10 个三角面，疏影横斜绝不成团球！）
function pushFivePetalBlossom(posArr, colArr, idxArr, cx, cy, cz, nx, ny, nz, radius, heartHex, midHex, tipHex, rot0 = 0) {
  const nVec = new THREE.Vector3(nx, ny, nz).normalize();
  const ref = Math.abs(nVec.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const uVec = new THREE.Vector3().crossVectors(ref, nVec).normalize();
  const vVec = new THREE.Vector3().crossVectors(nVec, uVec).normalize();

  const cHeart = new THREE.Color(heartHex);
  const cMid = new THREE.Color(midHex);
  const cTip = new THREE.Color(tipHex);

  for (let p = 0; p < 5; p++) {
    const a = rot0 + (p / 5) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    const dirX = uVec.x * ca + vVec.x * sa;
    const dirY = uVec.y * ca + vVec.y * sa;
    const dirZ = uVec.z * ca + vVec.z * sa;
    const perpX = -uVec.x * sa + vVec.x * ca;
    const perpY = -uVec.y * sa + vVec.y * ca;
    const perpZ = -uVec.z * sa + vVec.z * ca;

    const L = radius * (0.92 + ((p * 3) % 2) * 0.10);
    const W = L * 0.52;
    const cupMid = L * 0.22;
    const cupTip = L * 0.14;
    const start = posArr.length / 3;

    posArr.push(
      cx - nVec.x * L * 0.05, cy - nVec.y * L * 0.05, cz - nVec.z * L * 0.05,
      cx + dirX * L * 0.56 - perpX * W + nVec.x * cupMid,
      cy + dirY * L * 0.56 - perpY * W + nVec.y * cupMid,
      cz + dirZ * L * 0.56 - perpZ * W + nVec.z * cupMid,
      cx + dirX * L + nVec.x * cupTip,
      cy + dirY * L + nVec.y * cupTip,
      cz + dirZ * L + nVec.z * cupTip,
      cx + dirX * L * 0.56 + perpX * W + nVec.x * cupMid,
      cy + dirY * L * 0.56 + perpY * W + nVec.y * cupMid,
      cz + dirZ * L * 0.56 + perpZ * W + nVec.z * cupMid,
    );
    colArr.push(
      cHeart.r, cHeart.g, cHeart.b,
      cMid.r, cMid.g, cMid.b,
      cTip.r, cTip.g, cTip.b,
      cMid.r, cMid.g, cMid.b,
    );
    idxArr.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
}

function buildCustomFloraBuffer(posArr, colArr, idxArr) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((posArr.length / 3) * 2), 2));
  geo.setIndex(idxArr);
  geo.computeVertexNormals();
  // 法线微朝天光柔化，避免薄花瓣/叶片背光死黑
  const nrm = geo.attributes.normal;
  const v = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nrm.count; i++) {
    v.fromBufferAttribute(nrm, i);
    if (v.y < 0) v.negate();
    v.lerp(up, 0.45).normalize();
    nrm.setXYZ(i, v.x, v.y, v.z);
  }
  const nonIdx = geo.toNonIndexed();
  geo.dispose();
  return nonIdx;
}

// 在枝梢周围生成北宋「攒三聚五 / 胡椒介字点」全疏叶簇（三层错落共 18 枚独立尖叶，0 圆球衬垫，枝影与天光清透可见！）
function addSongFoliageRosette(_padParts, posArr, colArr, idxArr, cx, cy, cz, spread, bottomHex, topHex, seed) {
  // 下层舒展披拂叶圈（8 枚微垂宽尖叶）
  for (let f = 0; f < 8; f++) {
    const yaw = (f / 8) * TAU + seed * 0.73 + (f % 2) * 0.14;
    const pitch = -0.06 - (f % 3) * 0.11;
    const roll = ((f % 2) - 0.5) * 0.36;
    const ox = cx + Math.cos(yaw) * spread * 0.14;
    const oz = cz + Math.sin(yaw) * spread * 0.14;
    pushPointedLeaf(posArr, colArr, idxArr, ox, cy - spread * 0.06 + (f % 2) * 0.012, oz, yaw, pitch, spread * 1.04, spread * 0.42, bottomHex, topHex, roll);
  }
  // 中层横斜簇生叶圈（6 枚微扬夹叶）
  for (let m = 0; m < 6; m++) {
    const yaw = (m / 6) * TAU + seed * 1.31 + 0.32;
    const pitch = 0.22 + (m % 2) * 0.14;
    const roll = ((m % 3) - 1) * 0.28;
    const ox = cx + Math.cos(yaw) * spread * 0.08;
    const oz = cz + Math.sin(yaw) * spread * 0.08;
    pushPointedLeaf(posArr, colArr, idxArr, ox, cy + spread * 0.06, oz, yaw, pitch, spread * 0.88, spread * 0.38, bottomHex, topHex, roll);
  }
  // 顶梢攒聚嫩叶芽（4 枚向上挑空新叶）
  for (let t = 0; t < 4; t++) {
    const yaw = (t / 4) * TAU + seed * 1.97 + 0.55;
    const pitch = 0.54 + (t % 2) * 0.16;
    pushPointedLeaf(posArr, colArr, idxArr, cx, cy + spread * 0.14, cz, yaw, pitch, spread * 0.68, spread * 0.32, bottomHex, topHex, (t - 1.5) * 0.2);
  }
}

// 1. 混交阔叶乔木（古樟/青冈/枫香）：鹿角分叉露干虬枝 + 疏朗分层「攒三聚五」点叶云冠（绝非实心大圆球！）
function createBroadleafGeometries() {
  const branchSpecs = [
    [[0, -0.06, 0], [0.02, 0.28, -0.01], 0.074, 0.058],
    [[0.02, 0.26, -0.01], [-0.02, 0.50, 0.02], 0.056, 0.042],
    // 五大主枝斜逸伸展，中留透光天窗
    [[0.01, 0.38, -0.01], [-0.30, 0.68, 0.14], 0.040, 0.022],
    [[-0.30, 0.68, 0.14], [-0.48, 0.84, 0.22], 0.021, 0.010],
    [[-0.26, 0.64, 0.12], [-0.22, 0.92, 0.34], 0.018, 0.009],
    [[0.02, 0.40, -0.01], [0.32, 0.72, -0.12], 0.040, 0.022],
    [[0.32, 0.72, -0.12], [0.50, 0.88, -0.18], 0.021, 0.010],
    [[0.28, 0.68, -0.10], [0.24, 0.95, 0.18], 0.018, 0.009],
    [[-0.01, 0.44, 0.01], [0.08, 0.82, 0.30], 0.034, 0.018],
    [[0.08, 0.82, 0.30], [0.14, 0.98, 0.44], 0.017, 0.008],
    [[-0.02, 0.46, 0.01], [-0.14, 0.84, -0.28], 0.034, 0.018],
    [[-0.14, 0.84, -0.28], [-0.26, 1.00, -0.40], 0.017, 0.008],
    // 顶部主冠双叉梢枝
    [[-0.02, 0.48, 0.02], [-0.12, 0.96, 0.02], 0.032, 0.015],
    [[-0.12, 0.96, 0.02], [-0.22, 1.14, -0.06], 0.015, 0.008],
    [[-0.01, 0.50, 0.01], [0.14, 1.02, -0.04], 0.030, 0.014],
    [[0.14, 1.02, -0.04], [0.04, 1.22, 0.04], 0.014, 0.007],
  ];
  const trunkParts = branchSpecs.map(([a, b, r0, r1], idx) =>
    limbSegment(a, b, r0, r1, idx < 2 ? 7 : 5, 0x493b2d, 0x695642),
  );

  // 22 簇轻盈错落的扁平叶丛（围绕各分叉细梢排布，簇与簇之间留出枝影与天光呼吸感）
  const nodes = [
    [-0.48, 0.85, 0.22, 0.17], [-0.36, 0.78, 0.10, 0.15], [-0.22, 0.94, 0.35, 0.16],
    [0.50, 0.89, -0.18, 0.17], [0.36, 0.80, -0.06, 0.15], [0.25, 0.96, 0.19, 0.16],
    [0.14, 0.99, 0.44, 0.16], [0.02, 0.88, 0.30, 0.15],
    [-0.26, 1.01, -0.40, 0.16], [-0.08, 0.90, -0.28, 0.15], [0.16, 0.86, -0.28, 0.15],
    [-0.30, 1.04, -0.08, 0.16], [-0.16, 1.15, -0.05, 0.17], [-0.04, 1.06, 0.14, 0.15],
    [0.24, 1.06, -0.05, 0.16], [0.12, 1.16, -0.08, 0.16], [0.04, 1.23, 0.04, 0.17],
    [-0.08, 1.20, 0.06, 0.15],
  ];
  const padParts = [];
  const lPos = [], lCol = [], lIdx = [];
  nodes.forEach(([nx, ny, nz, sp], i) => {
    const bHex = i % 2 === 0 ? 0x7ea984 : 0x86b28b;
    const tHex = ny > 1.05 ? 0xecf8e4 : 0xdcf0d6;
    addSongFoliageRosette(padParts, lPos, lCol, lIdx, nx, ny, nz, sp, bHex, tHex, i + 1);
  });
  padParts.push(buildCustomFloraBuffer(lPos, lCol, lIdx));
  return { trunk: joinParts(trunkParts), crown: joinParts(padParts) };
}

// 2. 宋画奇秀侧柏/翠柏（微曲苍干 + 横出短虬枝 + 层层透空平披翠叶簇，告别糖葫芦圆球堆叠！）
function createCypressGeometry() {
  const parts = [
    limbSegment([0, -0.05, 0], [0.02, 0.42, -0.01], 0.048, 0.032, 6, 0x483a2c, 0x5c4a38),
    limbSegment([0.02, 0.40, -0.01], [-0.02, 0.82, 0.02], 0.031, 0.018, 5, 0x4e3f30, 0x62503d),
    limbSegment([-0.02, 0.80, 0.02], [0.01, 1.18, 0], 0.018, 0.007, 5, 0x524334, 0x665440),
  ];
  const padParts = [];
  const lPos = [], lCol = [], lIdx = [];
  const tiers = [
    [-0.16, 0.42, 0.08, 0.15], [0.17, 0.46, -0.07, 0.15], [0.02, 0.50, -0.16, 0.14],
    [-0.14, 0.64, -0.08, 0.14], [0.14, 0.68, 0.10, 0.14], [-0.03, 0.74, 0.14, 0.13],
    [0.11, 0.86, -0.06, 0.13], [-0.11, 0.92, 0.05, 0.12],
    [0.06, 1.05, 0.04, 0.11], [-0.04, 1.13, -0.03, 0.10], [0.01, 1.22, 0.0, 0.09],
  ];
  tiers.forEach(([tx, ty, tz, sp], idx) => {
    const stemY = Math.max(0.28, ty - 0.06);
    parts.push(limbSegment([0, stemY, 0], [tx * 0.85, ty, tz * 0.85], 0.016, 0.007, 4, 0x4c3d2f, 0x604e3c));
    addSongFoliageRosette(padParts, lPos, lCol, lIdx, tx, ty, tz, sp, 0x1e4233, 0x487c5a, 20 + idx);
  });
  parts.push(...padParts, buildCustomFloraBuffer(lPos, lCol, lIdx));
  return joinParts(parts);
}

// 3. 万竿潇湘修竹（带竹节微弯青竹竿 + 15 簇羽状竹叶 + 林间春笋）
function createBambooGroveGeometries() {
  const culmParts = [];
  const nodes = [0, 0.22, 0.45, 0.68, 0.88, 1.06];
  for (let i = 0; i < nodes.length - 1; i++) {
    const y0 = nodes[i], y1 = nodes[i + 1];
    const x0 = y0 * y0 * 0.11, x1 = y1 * y1 * 0.11;
    const z0 = y0 * y0 * 0.04, z1 = y1 * y1 * 0.04;
    const r0 = THREE.MathUtils.lerp(0.022, 0.009, i / (nodes.length - 1));
    const r1 = THREE.MathUtils.lerp(0.022, 0.009, (i + 1) / (nodes.length - 1));
    culmParts.push(limbSegment([x0, y0, z0], [x1, y1, z1], r0, r1, 6, 0x5c7d47, 0x7fa15d));
    if (i > 0) {
      const ring = new THREE.CylinderGeometry(r0 * 1.28, r0 * 1.28, 0.014, 6);
      ring.translate(x0, y0, z0);
      culmParts.push(paintGeometry(ring, 0x466236, 0x8ab068, y0 - 0.01, y0 + 0.01));
    }
  }

  // 潇湘披拂竹叶羽簇（自中段至竹梢错落舒展）
  const leafPos = [], leafCol = [], leafIdx = [];
  const cBase = new THREE.Color(0x36643c);
  const cTip = new THREE.Color(0x6c9958);
  const tmp = new THREE.Color();
  for (let b = 0; b < 15; b++) {
    const t = b / 14;
    const by = 0.40 + t * 0.68;
    const bx = by * by * 0.11;
    const bz = by * by * 0.04;
    const az = b * 2.39996;
    const dx = Math.cos(az), dz = Math.sin(az);
    const reach = (0.34 - t * 0.09) * (0.88 + (b % 3) * 0.12);
    // 每簇三枚交错披针竹叶
    for (const fan of [-0.34, 0, 0.34]) {
      const ca = az + fan;
      const fx = Math.cos(ca), fz = Math.sin(ca);
      const len = reach * (fan === 0 ? 1.08 : 0.86);
      const droop = fan === 0 ? -0.045 : -0.03;
      const w = 0.028;
      const start = leafPos.length / 3;
      leafPos.push(
        bx + dx * 0.02, by, bz + dz * 0.02,
        bx + fx * len * 0.48 - fz * w, by + 0.032, bz + fz * len * 0.48 + fx * w,
        bx + fx * len, by + droop, bz + fz * len,
        bx + fx * len * 0.48 + fz * w, by + 0.032, bz + fz * len * 0.48 - fx * w,
      );
      for (const mix of [0.15, 0.55, 0.95, 0.55]) {
        tmp.copy(cBase).lerp(cTip, mix * (0.7 + t * 0.3));
        leafCol.push(tmp.r, tmp.g, tmp.b);
      }
      leafIdx.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(leafPos, 3));
  leafGeo.setAttribute('color', new THREE.Float32BufferAttribute(leafCol, 3));
  leafGeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((leafPos.length / 3) * 2), 2));
  leafGeo.setIndex(leafIdx);
  leafGeo.computeVertexNormals();
  culmParts.push(leafGeo.toNonIndexed());
  leafGeo.dispose();

  // 林缘破土春笋
  const shootCone = new THREE.ConeGeometry(0.11, 0.46, 7);
  shootCone.translate(0, 0.22, 0);
  const shootGeo = paintGeometry(shootCone, 0x6b5635, 0xa89d60, 0, 0.45);
  shootGeo.computeVertexNormals();

  return { culm: joinParts(culmParts), shoot: shootGeo };
}

// 4. 十里桃花林（北宋“疏影横斜、花间见枝”画意：曲铁苍褐分叉细枝 + 近百朵独立五瓣春桃与胭脂花苞 + 初抽嫩柳绿桃叶尖 + 零星细碎落瓣！）
function createPeachBlossomGeometries() {
  // 20 段曲折分叉的苍褐老桃干与横斜细花枝（完全不使用任何圆球，枝干贯穿花丛清晰可见！）
  const trunkBranches = [
    [[0, -0.05, 0], [0.04, 0.22, 0.01], 0.066, 0.048],
    [[0.04, 0.20, 0.01], [-0.02, 0.38, -0.02], 0.046, 0.034],
  ];
  const floralTwigs = [
    // 左前横逸长花枝及分梢
    [[-0.01, 0.32, 0.0], [-0.28, 0.56, 0.14], 0.032, 0.017],
    [[-0.28, 0.56, 0.14], [-0.54, 0.72, 0.26], 0.017, 0.007],
    [[-0.24, 0.52, 0.12], [-0.36, 0.80, -0.02], 0.014, 0.006],
    // 右后斜挑主花枝及双分梢
    [[0.02, 0.34, -0.01], [0.30, 0.60, -0.12], 0.032, 0.017],
    [[0.30, 0.60, -0.12], [0.56, 0.78, -0.22], 0.017, 0.007],
    [[0.26, 0.56, -0.10], [0.40, 0.86, 0.08], 0.014, 0.006],
    // 前向探水花枝及细梢
    [[0.0, 0.35, 0.01], [0.08, 0.62, 0.30], 0.026, 0.014],
    [[0.08, 0.62, 0.30], [0.18, 0.78, 0.50], 0.014, 0.006],
    [[0.06, 0.58, 0.25], [-0.12, 0.82, 0.40], 0.012, 0.005],
    // 后向清疏花枝及细梢
    [[-0.02, 0.36, -0.02], [-0.12, 0.64, -0.28], 0.026, 0.014],
    [[-0.12, 0.64, -0.28], [-0.26, 0.82, -0.46], 0.014, 0.006],
    [[-0.08, 0.60, -0.24], [0.12, 0.84, -0.38], 0.012, 0.005],
    // 树冠中上挑空清枝（高低错落，留出大片疏朗天光）
    [[-0.02, 0.38, -0.01], [-0.14, 0.78, 0.06], 0.024, 0.012],
    [[-0.14, 0.78, 0.06], [-0.26, 1.02, 0.14], 0.012, 0.005],
    [[-0.10, 0.74, 0.04], [0.02, 1.12, -0.04], 0.011, 0.005],
    [[-0.01, 0.37, 0.0], [0.16, 0.82, 0.04], 0.022, 0.011],
    [[0.16, 0.82, 0.04], [0.28, 1.05, -0.06], 0.011, 0.005],
  ];

  const trunkParts = [...trunkBranches, ...floralTwigs].map(([a, b, r0, r1], idx) =>
    limbSegment(a, b, r0, r1, idx < 2 ? 6 : 4, 0x38251e, 0x593e33),
  );

  // 沿 17 条细桃枝贴梗缀生独立五瓣春桃（攒三聚五、疏密有致）+ 含苞胭脂花蕾 + 嫩柳绿桃叶新芽
  const bPos = [], bCol = [], bIdx = [];
  const budParts = [];
  const blossomPalettes = [
    [0xb23f59, 0xe5869a, 0xfeeef2], // 绯桃正色
    [0xc2526b, 0xee9eb0, 0xfff6f8], // 浅绛粉白
    [0xa4354e, 0xdc758b, 0xfbe2e8], // 胭脂深晕
  ];

  floralTwigs.forEach(([a, b], tIdx) => {
    const isOuterTwig = b[3] === undefined && Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.12;
    const clustersOnTwig = tIdx % 3 === 0 ? 5 : 6;
    for (let k = 0; k < clustersOnTwig; k++) {
      const frac = 0.20 + (k / Math.max(1, clustersOnTwig - 1)) * 0.84;
      const bx = THREE.MathUtils.lerp(a[0], b[0], frac);
      const by = THREE.MathUtils.lerp(a[1], b[1], frac);
      const bz = THREE.MathUtils.lerp(a[2], b[2], frac);
      const seed = tIdx * 17 + k * 7;

      // 每个枝节簇生 1~2 朵朝向各异的立体五瓣桃花（梢头单朵更显清疏，中段双朵簇拥）
      const flowersAtNode = (k === clustersOnTwig - 1 || k === 0) ? 1 : 2;
      for (let f = 0; f < flowersAtNode; f++) {
        const ang = hash2(seed + f * 3, 1) * TAU;
        const offR = 0.016 + hash2(seed + f * 5, 2) * 0.032;
        const fx = bx + Math.cos(ang) * offR;
        const fy = by + (hash2(seed + f * 7, 3) - 0.35) * 0.036;
        const fz = bz + Math.sin(ang) * offR;
        const nx = Math.cos(ang) * 0.65 + (bx > 0 ? 0.25 : -0.25);
        const ny = 0.55 + hash2(seed, f + 9) * 0.65;
        const nz = Math.sin(ang) * 0.65 + (bz > 0 ? 0.25 : -0.25);
        const rad = (0.044 + hash2(seed + f, 11) * 0.026) * (isOuterTwig ? 1.0 : 0.92);
        const pal = blossomPalettes[(tIdx + k + f) % blossomPalettes.length];
        pushFivePetalBlossom(bPos, bCol, bIdx, fx, fy, fz, nx, ny, nz, rad, pal[0], pal[1], pal[2], ang);
      }

      // 梢头点缀深胭脂未开桃蕾，并抽出 1~2 枚嫩柳绿尖桃叶，红绿相映、灵气逼人
      if (k === clustersOnTwig - 1) {
        const bud = new THREE.ConeGeometry(0.016, 0.042, 5);
        bud.translate(bx + (b[0] - a[0]) * 0.08, by + 0.02, bz + (b[2] - a[2]) * 0.08);
        budParts.push(paintGeometry(bud, 0x9e2f48, 0xe87d94, by, by + 0.04));
      }
      if ((k + tIdx) % 2 === 0) {
        const leafYaw = hash2(seed, 21) * TAU;
        pushPointedLeaf(bPos, bCol, bIdx, bx, by + 0.008, bz, leafYaw, 0.32, 0.068, 0.024, 0x48733c, 0x8ebc6c);
      }
    }
  });

  const blossomGeo = joinParts([buildCustomFloraBuffer(bPos, bCol, bIdx), ...budParts]);

  // 树下芳草间零星散落的细小单枚花瓣（半径仅 0.018~0.028，彻底取代过去大圆粉饼！）
  const pPos = [], pCol = [], pIdx = [];
  for (let p = 0; p < 28; p++) {
    const a = hash2(p * 13, 1) * TAU;
    const r = 0.08 + Math.sqrt(hash2(p * 17, 2)) * 0.56;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const yaw = hash2(p * 23, 3) * TAU;
    const len = 0.028 + (p % 3) * 0.008;
    pushPointedLeaf(pPos, pCol, pIdx, px, 0.012, pz, yaw, 0.08, len, len * 0.72, 0xd8748a, 0xfff0f4);
  }

  return {
    trunk: joinParts(trunkParts),
    crown: blossomGeo,
    petals: buildCustomFloraBuffer(pPos, pCol, pIdx),
  };
}

// 5. 农家果树林（开心形修剪分枝 + 透气簇叶 + 枝梢垂挂累累丹柿/金枇杷 + 竹编果箩筐）
function createOrchardGeometries() {
  const limbs = [
    [[0, -0.05, 0], [0, 0.34, 0], 0.064, 0.046],
    [[0, 0.32, 0], [-0.26, 0.60, 0.14], 0.035, 0.018],
    [[-0.26, 0.60, 0.14], [-0.42, 0.78, 0.22], 0.018, 0.009],
    [[0, 0.32, 0], [0.28, 0.62, -0.12], 0.035, 0.018],
    [[0.28, 0.62, -0.12], [0.44, 0.80, -0.20], 0.018, 0.009],
    [[0, 0.34, 0], [0.06, 0.66, -0.26], 0.032, 0.016],
    [[0.06, 0.66, -0.26], [0.10, 0.84, -0.40], 0.016, 0.008],
    [[0, 0.34, 0], [-0.06, 0.66, 0.26], 0.032, 0.016],
    [[-0.06, 0.66, 0.26], [-0.10, 0.84, 0.40], 0.016, 0.008],
    [[0, 0.35, 0], [-0.10, 0.86, -0.04], 0.026, 0.012],
    [[0, 0.35, 0], [0.12, 0.90, 0.06], 0.024, 0.011],
  ];
  const trunkParts = limbs.map(([a, b, r0, r1], idx) =>
    limbSegment(a, b, r0, r1, idx === 0 ? 6 : 5, 0x503e2d, 0x6c5640),
  );

  const padParts = [];
  const lPos = [], lCol = [], lIdx = [];
  const foliageNodes = [
    [-0.42, 0.80, 0.22, 0.15], [-0.28, 0.72, 0.08, 0.14],
    [0.44, 0.82, -0.20, 0.15], [0.28, 0.74, -0.06, 0.14],
    [0.10, 0.86, -0.40, 0.15], [0.24, 0.80, -0.26, 0.14],
    [-0.10, 0.86, 0.40, 0.15], [-0.24, 0.80, 0.26, 0.14],
    [0.20, 0.82, 0.24, 0.14], [-0.20, 0.82, -0.24, 0.14],
    [-0.12, 0.94, -0.04, 0.16], [0.14, 0.96, 0.06, 0.16], [0.0, 1.02, 0.0, 0.15],
  ];
  foliageNodes.forEach(([nx, ny, nz, sp], i) => {
    addSongFoliageRosette(padParts, lPos, lCol, lIdx, nx, ny, nz, sp, 0x2b5637, 0x609158, 40 + i);
  });
  padParts.push(buildCustomFloraBuffer(lPos, lCol, lIdx));

  // 枝头垂挂的 22 颗饱满果实（自然悬垂于外围枝叶之下，使用亮白底色以便通过 instanceColor 染作丹柿红、枇杷金或雪梨白）
  const fruitParts = [];
  for (let f = 0; f < 22; f++) {
    const a = (f / 22) * TAU + (f % 2) * 0.16;
    const tier = f % 3;
    const rad = tier === 0 ? 0.44 : tier === 1 ? 0.34 : 0.22;
    const fy = tier === 0 ? 0.68 : tier === 1 ? 0.80 : 0.93;
    const fx = Math.cos(a) * rad * (0.90 + hash2(f, 3) * 0.18);
    const fz = Math.sin(a) * rad * (0.90 + hash2(f, 7) * 0.18);
    const orb = new THREE.SphereGeometry(0.042 + (f % 2) * 0.008, 7, 5);
    orb.scale(1.06, 0.90, 1.06);
    orb.translate(fx, fy, fz);
    fruitParts.push(paintGeometry(orb, 0xd8d2c5, 0xffffff, fy - 0.05, fy + 0.05));
  }

  // 树下满载鲜果的竹编果箩筐
  const basketCyl = new THREE.CylinderGeometry(0.24, 0.18, 0.30, 8);
  basketCyl.translate(0, 0.15, 0);
  const basketPile = new THREE.SphereGeometry(0.21, 7, 5);
  basketPile.scale(1, 0.55, 1);
  basketPile.translate(0, 0.29, 0);
  const basketGeo = joinParts([
    paintGeometry(basketCyl, 0x8b7042, 0xb59862, 0, 0.30),
    paintGeometry(basketPile, 0xd45a28, 0xeb8d34, 0.22, 0.38),
  ]);

  return {
    trunk: joinParts(trunkParts),
    crown: joinParts(padParts),
    fruits: joinParts(fruitParts),
    basket: basketGeo,
  };
}

// 6. 三类山野与水岸灌木丛（多枝丛生羽叶灌丛 / 映山红五瓣山茶花灌丛 / 临水杞柳垂叶灌丛）
function createShrubGeometries() {
  // 常绿叠叶灌木丛
  const cushionPads = [];
  const cPos = [], cCol = [], cIdx = [];
  const shrubNodes = [
    [0, 0.26, 0, 0.16], [-0.22, 0.19, 0.12, 0.14], [0.23, 0.20, -0.10, 0.14],
    [0.06, 0.20, -0.22, 0.13], [-0.08, 0.21, 0.22, 0.13], [-0.06, 0.34, -0.03, 0.14], [0.10, 0.32, 0.08, 0.13],
  ];
  shrubNodes.forEach(([nx, ny, nz, sp], i) => {
    cushionPads.push(limbSegment([0, -0.02, 0], [nx * 0.85, ny * 0.85, nz * 0.85], 0.016, 0.008, 4, 0x4e4030, 0x665440));
    addSongFoliageRosette(cushionPads, cPos, cCol, cIdx, nx, ny, nz, sp, 0x74a376, 0xe2f5dc, 60 + i);
  });
  cushionPads.push(buildCustomFloraBuffer(cPos, cCol, cIdx));

  // 山茶/映山红点绛花灌丛（深翠尖叶枝丛间缀满 16 朵立体五瓣朱砂山茶/杜鹃！）
  const flowerBushParts = [];
  const fPos = [], fCol = [], fIdx = [];
  shrubNodes.forEach(([nx, ny, nz, sp], i) => {
    flowerBushParts.push(limbSegment([0, -0.02, 0], [nx * 0.85, ny * 0.85, nz * 0.85], 0.016, 0.008, 4, 0x48392b, 0x5f4d3b));
    addSongFoliageRosette(flowerBushParts, fPos, fCol, fIdx, nx, ny, nz, sp * 0.95, 0x204731, 0x48784d, 80 + i);
  });
  for (let b = 0; b < 16; b++) {
    const a = (b / 16) * TAU + 0.22;
    const rad = b < 11 ? 0.24 + (b % 3) * 0.06 : 0.11;
    const by = b < 11 ? 0.24 + (b % 3) * 0.05 : 0.38;
    const bx = Math.cos(a) * rad, bz = Math.sin(a) * rad;
    pushFivePetalBlossom(fPos, fCol, fIdx, bx, by, bz, Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6, 0.055, 0xa82e36, 0xde6169, 0xf9b2b8, a);
  }
  flowerBushParts.push(buildCustomFloraBuffer(fPos, fCol, fIdx));

  // 水岸披拂杞柳灌丛（9 枝拱弯垂柳细条 + 54 枚狭长披针柳叶，清逸临水绝无圆球）
  const watersideParts = [];
  const wPos = [], wCol = [], wIdx = [];
  for (let s = 0; s < 9; s++) {
    const a = (s / 9) * TAU + 0.18;
    const dx = Math.cos(a), dz = Math.sin(a);
    const midX = dx * 0.20, midY = 0.26 + (s % 2) * 0.06, midZ = dz * 0.20;
    const tipX = dx * 0.42, tipY = 0.22 + (s % 3) * 0.05, tipZ = dz * 0.42;
    watersideParts.push(limbSegment([0, -0.04, 0], [midX, midY, midZ], 0.018, 0.011, 4, 0x524532, 0x6b5c42));
    watersideParts.push(limbSegment([midX, midY, midZ], [tipX, tipY, tipZ], 0.011, 0.005, 4, 0x5c4e38, 0x766848));
    for (let k = 0; k < 6; k++) {
      const kt = (k + 1) / 6;
      const lx = THREE.MathUtils.lerp(midX * 0.6, tipX, kt);
      const ly = THREE.MathUtils.lerp(midY * 0.8, tipY, kt);
      const lz = THREE.MathUtils.lerp(midZ * 0.6, tipZ, kt);
      const side = (k % 2 === 0 ? 1 : -1) * 0.55;
      pushPointedLeaf(wPos, wCol, wIdx, lx, ly, lz, a + side, -0.18, 0.12, 0.028, 0x426a3d, 0x88b26e);
    }
  }
  watersideParts.push(buildCustomFloraBuffer(wPos, wCol, wIdx));

  return {
    cushion: joinParts(cushionPads),
    flowering: joinParts(flowerBushParts),
    waterside: joinParts(watersideParts),
  };
}

function createWindFoliageMaterial(_windUniform, options = {}) {
  return createWoodlandWindTSLMaterial(options);
}

export function createSongWoodlands({
  root,
  surfaces,
  plains,
  islandSurfaces,
  buildings,
  roads,
  groundAt,
  stiltSites = [],
  detailScale = 1,
}) {
  const woodlandRoot = new THREE.Group();
  woodlandRoot.name = 'song-woodlands-groves-shrubs';
  root.add(woodlandRoot);

  const windTime = { value: 0 };
  let petalTime = 0;

  // ── 构建建筑/院落与道路 O(1) 空间避让哈希表，确保林木竹石绝不穿房、穿院或挡路 ──
  const CELL = 24;
  const bldgBuckets = new Map();
  const pushBoxBucket = (minX, maxX, minZ, maxZ) => {
    const cx0 = Math.floor((minX - 6) / CELL), cx1 = Math.floor((maxX + 6) / CELL);
    const cz0 = Math.floor((minZ - 6) / CELL), cz1 = Math.floor((maxZ + 6) / CELL);
    const rec = { minX, maxX, minZ, maxZ };
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = cx * 16384 + cz;
        let arr = bldgBuckets.get(k);
        if (!arr) { arr = []; bldgBuckets.set(k, arr); }
        arr.push(rec);
      }
    }
  };

  for (const b of buildings) {
    const pts = b.courtyardFootprint?.length ? [...b.footprint, ...b.courtyardFootprint] : b.footprint;
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    pushBoxBucket(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs));
  }

  const roadBuckets = new Map();
  const pushRoadDisc = (px, pz, halfW) => {
    const cx = Math.floor(px / 12), cz = Math.floor(pz / 12);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const k = (cx + dx) * 32768 + (cz + dz);
        let arr = roadBuckets.get(k);
        if (!arr) { arr = []; roadBuckets.set(k, arr); }
        arr.push([px, pz, halfW]);
      }
    }
  };
  for (const r of roads) {
    const halfW = (r.width ?? 2.4) * 0.5;
    const pts = r.samples ?? [];
    for (let i = 0; i < pts.length; i++) {
      pushRoadDisc(pts[i][0], pts[i][2], halfW);
      if (i + 1 < pts.length) {
        const ax = pts[i][0], az = pts[i][2];
        const bx = pts[i + 1][0], bz = pts[i + 1][2];
        const segLen = Math.hypot(bx - ax, bz - az);
        const steps = Math.max(1, Math.ceil(segLen / 1.6));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          pushRoadDisc(ax + (bx - ax) * t, az + (bz - az) * t, halfW);
        }
      }
    }
  }

  const hitsBuildingOrYard = (x, z, pad = 1.4) => {
    if (groundAt.collisionGuard?.pointInObstacle(x, z, pad + 2.2, 'all')) return true;
    const arr = bldgBuckets.get(Math.floor(x / CELL) * 16384 + Math.floor(z / CELL));
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const r = arr[i];
      if (x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad) return true;
    }
    return false;
  };

  const hitsRoad = (x, z, pad = 2.0) => {
    if (groundAt.collisionGuard?.pointNearRoad(x, z, pad)) return true;
    const arr = roadBuckets.get(Math.floor(x / 12) * 32768 + Math.floor(z / 12));
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const dx = arr[i][0] - x, dz = arr[i][1] - z;
      const rad = arr[i][2] + pad;
      if (dx * dx + dz * dz < rad * rad) return true;
    }
    return false;
  };

  // 清溪大县城 + 云朔山城及西大营 + 锦溪江南水城及外护城河范围（内部景观树由各自城池模块专属布置）
  const insideWalledCounty = (x, z) =>
    (x > 38 && x < 318 && z > 742 && z < 1010) ||
    (x > -2915 && x < -2415 && z > -1810 && z < -1385) ||
    (x > 4088 && x < 4632 && z > 740 && z < 1242);
  // 三大壮观芳甸花海核心开阔视野（外缘保留林木相拥，中心留出漫山花海开阔天光！）
  const insideGrandFlowerSeaCore = (x, z) =>
    Math.hypot((x + 112) / 116, (z - 886) / 78) < 1.0 ||
    Math.hypot((x - 425) / 96, (z - 945) / 64) < 1.0 ||
    Math.hypot((x - 2820) / 104, (z - 945) / 68) < 1.0;
  const nearPagodaCrown = (x, z) =>
    Math.hypot(x + 8, z - 798) < 15.5 ||
    Math.hypot(x - 2618, z - 822) < 14.5 ||
    Math.hypot(x + 3985, z - 820) < 14.5;
  const nearMainBridgeOrDock = (x, z) =>
    (x > -396 && x < -384 && z > -24 && z < 16) ||
    (x > -372 && x < -250 && z > -43 && z < -27);
  const inStiltGateClearing = (x, z) => {
    for (let i = 0; i < stiltSites.length; i++) {
      const s = stiltSites[i];
      const [gdx, gdz] = s.gateDir ?? [0, 1];
      const clearX = s.x + gdx * ((s.yardRadius ?? 7.5) + 4.2);
      const clearZ = s.z + gdz * ((s.yardRadius ?? 7.5) + 4.2);
      if ((x - clearX) * (x - clearX) + (z - clearZ) * (z - clearZ) < 34.0) return true;
    }
    return false;
  };

  const canPlant = (x, z, {
    minG = 0.85,
    maxG = 120,
    maxSlope = 3.2,
    bldgPad = 1.8,
    roadPad = 2.0,
    waterfallPad = 8.0,
    allowFlowerSea = false,
  } = {}) => {
    if (insideWalledCounty(x, z) || nearPagodaCrown(x, z) || nearMainBridgeOrDock(x, z) || inStiltGateClearing(x, z)) return null;
    if (!allowFlowerSea && insideGrandFlowerSeaCore(x, z)) return null;
    if (groundAt.isInPaddy?.(x, z, 2.2) || groundAt.isInPavedZone?.(x, z, 1.8)) return null;
    const g = groundAt(x, z);
    if (g < minG || g > maxG) return null;
    if (hitsBuildingOrYard(x, z, bldgPad) || hitsRoad(x, z, roadPad)) return null;
    if (groundAt.isNearWaterfall?.(x, z, waterfallPad)) return null;
    const gL = groundAt(x - 2.2, z), gR = groundAt(x + 2.2, z);
    const gD = groundAt(x, z - 2.2), gU = groundAt(x, z + 2.2);
    const min4 = Math.min(gL, gR, gD, gU), max4 = Math.max(gL, gR, gD, gU);
    if (min4 < minG - 0.35 || max4 - min4 > maxSlope) return null;
    return g;
  };

  // 实例采集表
  const broadleafList = [];
  const cypressList = [];
  const bambooList = [];
  const bambooShootList = [];
  const peachList = [];
  const peachPetalGroundList = [];
  const peachAirSources = [];
  const orchardList = [];
  const orchardBasketList = [];
  const cushionShrubList = [];
  const floweringShrubList = [];
  const watersideShrubList = [];
  const placedSites = [];

  const broadleafTints = [0x26523d, 0x2f6346, 0x3b6e4a, 0x224838, 0x4c794e, 0x6b6c3e];
  const peachTints = [0xffffff, 0xfde6ea, 0xf7cbd4, 0xffeef0, 0xf5bfc9];
  const cushionTints = [0x2f5f42, 0x3b6d49, 0x28533b, 0x48794f, 0x5c7c48];

  // ── A. 精心布局全卷「十里桃花林 (Peach Blossom Groves)」──
  const peachGroveSpecs = [
    // 开局近岸芳洲桃林与长桥春岸桃坞（起飞即见绯桃映水！）
    { x: -348, z: -69, rx: 22, rz: 16, count: 26, landmark: true },
    { x: -592, z: 184, rx: 36, rz: 22, count: 44, landmark: true },
    // 清溪县城东护城河外「春郊十里桃林」与西侧望江木塔小高地绯桃坡（宋人跨迎春护城桥踏青赏桃胜地！）
    { x: 356, z: 862, rx: 48, rz: 36, count: 68, landmark: true },
    { x: -36, z: 804, rx: 22, rz: 20, count: 26, landmark: false },
    // 五大草市乡镇郊野桃花溪岸
    { x: 428, z: 1072, rx: 38, rz: 28, count: 48, landmark: true },
    { x: -4068, z: 966, rx: 42, rz: 30, count: 50, landmark: true },
    { x: 3068, z: 1048, rx: 40, rz: 28, count: 46, landmark: true },
    { x: 7090, z: 1048, rx: 38, rz: 26, count: 42, landmark: false },
    { x: 1752, z: -1628, rx: 40, rz: 28, count: 46, landmark: true },
    // 全卷江南水湾与山阴世外桃源谷
    { x: -7880, z: 505, rx: 38, rz: 24, count: 40, landmark: false },
    { x: -5580, z: 412, rx: 40, rz: 26, count: 42, landmark: false },
    { x: -2285, z: 392, rx: 44, rz: 28, count: 48, landmark: true },
    { x: -1415, z: 318, rx: 34, rz: 22, count: 36, landmark: false },
    { x: 1125, z: 108, rx: 36, rz: 24, count: 40, landmark: false },
    { x: 2045, z: 345, rx: 44, rz: 28, count: 48, landmark: true },
    { x: 3985, z: 336, rx: 42, rz: 26, count: 44, landmark: false },
    { x: 7865, z: 355, rx: 42, rz: 28, count: 46, landmark: true },
  ];

  peachGroveSpecs.forEach((spec, gIdx) => {
    const target = Math.max(8, Math.round(spec.count * detailScale));
    let placed = 0;
    for (let attempt = 0; attempt < target * 5 && placed < target; attempt++) {
      const a = hash2(gIdx * 31 + attempt, 1) * TAU;
      const r = Math.sqrt(hash2(gIdx * 31 + attempt, 2));
      const px = spec.x + Math.cos(a) * spec.rx * r;
      const pz = spec.z + Math.sin(a) * spec.rz * r;
      const py = canPlant(px, pz, { minG: 0.78, maxG: 55, maxSlope: 2.6, bldgPad: 1.9, roadPad: 2.6 });
      if (py === null) continue;
      const scale = 3.1 + hash2(attempt, gIdx + 5) * 1.85;
      const rot = hash2(attempt, gIdx + 9) * TAU;
      const tint = peachTints[(attempt + gIdx) % peachTints.length];
      peachList.push({ x: px, y: py - 0.04, z: pz, scale, angle: rot, tint });
      if (placed % 2 === 0) {
        peachPetalGroundList.push({
          x: px + (hash2(attempt, 13) - 0.5) * 1.4,
          y: py + 0.01,
          z: pz + (hash2(attempt, 17) - 0.5) * 1.4,
          scale: 1.6 + hash2(attempt, 19) * 1.4,
          angle: rot,
          tint,
        });
      }
      if (placed % 3 === 0) {
        peachAirSources.push([px, py + scale * 0.85, pz, scale]);
      }
      // 桃林边缘伴生翠绿野灌丛，红绿相映成趣
      if (placed % 4 === 1) {
        const sx = px + Math.cos(a + 0.5) * 2.4, sz = pz + Math.sin(a + 0.5) * 2.4;
        const sy = canPlant(sx, sz, { minG: 0.72, maxG: 55, maxSlope: 2.8, bldgPad: 1.2, roadPad: 2.0 });
        if (sy !== null) {
          cushionShrubList.push({ x: sx, y: sy - 0.03, z: sz, scale: 1.05 + hash2(attempt, 23) * 0.65, angle: a, tint: cushionTints[attempt % cushionTints.length] });
        }
      }
      placed++;
    }
    if (placed >= 8 && spec.landmark) {
      placedSites.push({ kind: 'peachGrove', scrollX: Math.round(worldToScrollX(spec.x)), x: spec.x, z: spec.z, houses: 0 });
    }
  });

  // ── B. 精心布局「万竿潇湘翠竹海 (Dense Bamboo Groves)」──
  const bambooGroveSpecs = [
    // 桥村西畔修竹林与东岸翠竹湾（开局视野与低空穿林体验极佳！）
    { x: -436, z: -74, rx: 19, rz: 15, culms: 68, landmark: true },
    { x: -252, z: -64, rx: 16, rz: 13, culms: 52, landmark: false },
    // 清溪县城西护城河外修竹海与柳溪草市东侧大竹海
    { x: 20, z: 856, rx: 26, rz: 34, culms: 115, landmark: true },
    { x: 604, z: 1096, rx: 36, rz: 30, culms: 130, landmark: true },
    // 潇湘竹洲与半山古寺竹径、各大乡镇竹海
    { x: -1122, z: 68, rx: 46, rz: 26, culms: 145, landmark: true },
    { x: -1862, z: 540, rx: 38, rz: 20, culms: 110, landmark: false },
    { x: -3070, z: 318, rx: 48, rz: 30, culms: 140, landmark: true },
    { x: -4248, z: 992, rx: 36, rz: 28, culms: 118, landmark: false },
    { x: 1142, z: -186, rx: 28, rz: 22, culms: 88, landmark: true },
    { x: 2520, z: -368, rx: 30, rz: 22, culms: 92, landmark: false },
    { x: 3248, z: 1072, rx: 36, rz: 28, culms: 115, landmark: false },
    { x: 8320, z: 242, rx: 40, rz: 26, culms: 115, landmark: true },
    { x: -1620, z: -1580, rx: 44, rz: 32, culms: 125, landmark: false },
  ];

  bambooGroveSpecs.forEach((spec, bIdx) => {
    const target = Math.max(18, Math.round(spec.culms * detailScale));
    let placed = 0;
    for (let attempt = 0; attempt < target * 4 && placed < target; attempt++) {
      // 子母竹丛簇生分布：先选竹丛母点，再在周围 1.2~3.6m 密集抽竿，还原真实竹鞭蔓延肌理！
      const clusterId = Math.floor(attempt / 6);
      const ca = hash2(bIdx * 53 + clusterId, 3) * TAU;
      const cr = Math.sqrt(hash2(bIdx * 53 + clusterId, 4));
      const ox = (hash2(attempt * 7, bIdx + 1) - 0.5) * 4.2;
      const oz = (hash2(attempt * 11, bIdx + 2) - 0.5) * 4.2;
      const bx = spec.x + Math.cos(ca) * spec.rx * cr + ox;
      const bz = spec.z + Math.sin(ca) * spec.rz * cr + oz;
      const by = canPlant(bx, bz, { minG: 0.72, maxG: 78, maxSlope: 3.4, bldgPad: 1.2, roadPad: 2.0 });
      if (by === null) continue;
      const heightScale = 5.4 + hash2(attempt, bIdx + 8) * 3.8;
      const rot = hash2(attempt, bIdx + 14) * TAU;
      const bambooTint = attempt % 4 === 0 ? 0xdde8b8 : attempt % 2 === 0 ? 0xeef5d8 : 0xffffff;
      bambooList.push({ x: bx, y: by - 0.05, z: bz, scale: heightScale, angle: rot, tint: bambooTint });
      if (placed % 8 === 0) {
        bambooShootList.push({
          x: bx + (hash2(attempt, 31) - 0.5) * 1.1,
          y: by - 0.02,
          z: bz + (hash2(attempt, 37) - 0.5) * 1.1,
          scale: 0.85 + hash2(attempt, 41) * 0.65,
          angle: rot,
          tint: 0xffffff,
        });
      }
      placed++;
    }
    if (placed >= 20 && spec.landmark) {
      placedSites.push({ kind: 'bambooGrove', scrollX: Math.round(worldToScrollX(spec.x)), x: spec.x, z: spec.z, houses: 0 });
    }
  });

  // ── C. 精心布局「硕果累累农家果树林 (Contoured Persimmon, Loquat & Pear Orchards)」──
  const orchardSpecs = [
    // 桥村南坡丹柿园（村舍篱落外红柿累累）
    { x: -404, z: -87, rows: 3, cols: 5, spacingX: 4.4, spacingZ: 4.2, yaw: 0.12, fruitHex: 0xe25624, landmark: true },
    // 清溪县城西南郊金枇杷果林（避开南郊踏青放纸鸢草坪与军营官道）& 东南郊丹柿林
    { x: 56, z: 1034, rows: 4, cols: 7, spacingX: 5.2, spacingZ: 4.8, yaw: 0.14, fruitHex: 0xe6a429, landmark: true },
    { x: 254, z: 1032, rows: 4, cols: 6, spacingX: 5.2, spacingZ: 4.8, yaw: -0.10, fruitHex: 0xde5222, landmark: false },
    // 五大乡镇周边的成行果木园（丹柿、枇杷柑橘、春雪梨园交替）
    { x: 525, z: 1152, rows: 4, cols: 7, spacingX: 5.2, spacingZ: 4.8, yaw: 0.14, fruitHex: 0xe25624, landmark: true },
    { x: -4165, z: 1052, rows: 4, cols: 7, spacingX: 5.2, spacingZ: 4.8, yaw: -0.12, fruitHex: 0xe8a82c, landmark: true },
    { x: 3168, z: 1134, rows: 4, cols: 7, spacingX: 5.2, spacingZ: 4.8, yaw: 0.10, fruitHex: 0xdf5524, landmark: true },
    { x: 7185, z: 1132, rows: 4, cols: 6, spacingX: 5.2, spacingZ: 4.8, yaw: -0.08, fruitHex: 0xe6a429, landmark: false },
    { x: 1845, z: -1712, rows: 4, cols: 7, spacingX: 5.2, spacingZ: 4.8, yaw: 0.08, fruitHex: 0xde5222, landmark: true },
    // 沿江四大聚族村落与平原田园果林
    { x: -1432, z: 244, rows: 3, cols: 6, spacingX: 4.8, spacingZ: 4.5, yaw: 0.05, fruitHex: 0xe25624, landmark: false },
    { x: -1732, z: 372, rows: 3, cols: 6, spacingX: 4.8, spacingZ: 4.5, yaw: -0.09, fruitHex: 0xf4eee0, landmark: false },
    { x: 1492, z: 262, rows: 3, cols: 6, spacingX: 4.8, spacingZ: 4.5, yaw: 0.11, fruitHex: 0xe6a429, landmark: false },
    { x: 2702, z: 362, rows: 3, cols: 6, spacingX: 4.8, spacingZ: 4.5, yaw: -0.06, fruitHex: 0xde5222, landmark: true },
    { x: -2450, z: 1020, rows: 4, cols: 7, spacingX: 5.4, spacingZ: 4.8, yaw: 0.18, fruitHex: 0xe25624, landmark: false },
    { x: 4725, z: 1210, rows: 4, cols: 7, spacingX: 5.4, spacingZ: 4.8, yaw: -0.15, fruitHex: 0xe8a82c, landmark: false },
  ];

  orchardSpecs.forEach((spec, oIdx) => {
    const cos = Math.cos(spec.yaw), sin = Math.sin(spec.yaw);
    let placed = 0;
    for (let r = 0; r < spec.rows; r++) {
      for (let c = 0; c < spec.cols; c++) {
        if (detailScale < 0.6 && (r + c) % 2 === 1) continue;
        // 梅花桩随坡错列 + 弧形等高线微曲 + 14% 自然空隙，彻底告别机械方阵果园！
        if (hash2(oIdx * 31 + r * 7, c * 13 + 5) < 0.14) continue;
        const staggerU = (r % 2 === 1 ? 0.48 : -0.12) * spec.spacingX;
        const normU = (c - (spec.cols - 1) * 0.5) / Math.max(1, spec.cols - 1);
        const contourArc = (1 - normU * normU * 4) * 1.45 * (oIdx % 2 === 0 ? 1 : -1);
        const lu = (c - (spec.cols - 1) * 0.5) * spec.spacingX + staggerU * 0.55 + (hash2(oIdx * 17 + r, c) - 0.5) * 1.65;
        const lv = (r - (spec.rows - 1) * 0.5) * spec.spacingZ + contourArc + (hash2(oIdx * 23 + c, r) - 0.5) * 1.45;
        const ox = spec.x + cos * lu - sin * lv;
        const oz = spec.z + sin * lu + cos * lv;
        const oy = canPlant(ox, oz, { minG: 0.85, maxG: 48, maxSlope: 2.2, bldgPad: 2.4, roadPad: 3.0 });
        if (oy === null) continue;
        const scale = 2.95 + hash2(r * 7 + c, oIdx + 3) * 0.95;
        const angle = hash2(c * 11 + r, oIdx + 9) * TAU;
        orchardList.push({ x: ox, y: oy - 0.04, z: oz, scale, angle, tint: spec.fruitHex });
        if (placed % 5 === 1) {
          orchardBasketList.push({
            x: ox + Math.cos(angle) * 0.95,
            y: oy,
            z: oz + Math.sin(angle) * 0.95,
            scale: 0.95 + (placed % 2) * 0.18,
            angle,
            tint: 0xffffff,
          });
        }
        placed++;
      }
    }
    if (placed >= 6 && spec.landmark) {
      placedSites.push({ kind: 'orchard', scrollX: Math.round(worldToScrollX(spec.x)), x: spec.x, z: spec.z, houses: 0 });
    }
  });

  // ── D. 全卷「苍翠山麓松阔混交大森林 (Contiguous Mountain & Foothill Forests)」──
  const mountainSurfaces = surfaces.filter(s => s.components && s.max[1] > 38);
  mountainSurfaces.forEach((surf, mIdx) => {
    // 每座山体在山麓、山坳与半山缓坡生成 3~5 片郁郁葱葱的成片混交林群落！
    const groveClusters = Math.max(2, Math.round(4 * detailScale));
    for (let g = 0; g < groveClusters; g++) {
      const baseAngle = hash2(mIdx * 19 + g, 1) * TAU;
      const baseRad = 0.42 + hash2(mIdx * 19 + g, 2) * 0.36;
      const gx = surf.x + Math.cos(baseAngle) * surf.rx * baseRad;
      const gz = surf.z + Math.sin(baseAngle) * surf.rz * baseRad;
      const treesInStand = Math.max(7, Math.round((18 + hash2(mIdx, g + 7) * 14) * detailScale));

      for (let t = 0; t < treesInStand; t++) {
        const ta = hash2(mIdx * 97 + g * 31 + t, 3) * TAU;
        const tr = Math.sqrt(hash2(mIdx * 97 + g * 31 + t, 4)) * (26 + hash2(g, t) * 22);
        const tx = gx + Math.cos(ta) * tr;
        const tz = gz + Math.sin(ta) * tr;
        const ty = canPlant(tx, tz, { minG: 2.2, maxG: Math.min(135, surf.max[1] * 0.72), maxSlope: 3.6, bldgPad: 2.4, roadPad: 3.0 });
        if (ty === null) continue;

        const rot = hash2(t * 13, mIdx + g) * TAU;
        if ((t + g) % 4 === 0) {
          cypressList.push({
            x: tx,
            y: ty - 0.08,
            z: tz,
            scale: 5.2 + hash2(t, mIdx * 3) * 3.8,
            angle: rot,
            tint: 0xffffff,
          });
        } else {
          broadleafList.push({
            x: tx,
            y: ty - 0.08,
            z: tz,
            scale: 4.8 + hash2(t, mIdx * 5) * 4.2,
            angle: rot,
            tint: broadleafTints[(mIdx + g + t) % broadleafTints.length],
          });
        }

        // 林下与林缘伴生常绿灌木与映山红山花灌丛（构建乔—灌立体复层森林生态！）
        if (t % 2 === 0) {
          const sa = ta + 0.8, sr = 2.6 + hash2(t, 61) * 2.4;
          const sx = tx + Math.cos(sa) * sr, sz = tz + Math.sin(sa) * sr;
          const sy = canPlant(sx, sz, { minG: 1.6, maxG: 135, maxSlope: 3.8, bldgPad: 1.4, roadPad: 2.2 });
          if (sy !== null) {
            if ((t + mIdx) % 5 === 0) {
              floweringShrubList.push({ x: sx, y: sy - 0.03, z: sz, scale: 1.15 + hash2(t, 71) * 0.75, angle: rot, tint: 0xffffff });
            } else {
              cushionShrubList.push({ x: sx, y: sy - 0.03, z: sz, scale: 1.10 + hash2(t, 73) * 0.85, angle: rot, tint: cushionTints[(t + g) % cushionTints.length] });
            }
          }
        }
      }
    }
  });

  // ── D2. 十六片连绵浩瀚「苍山深谷与原野大森林 (Vast Contiguous Deep Forests & Bamboo Seas)」──
  const autumnAccentTints = [0xd8a838, 0xc8832c, 0x9e4b30, 0x3b6e4a, 0x26523d, 0x2f6346];
  const grandContiguousForestSpecs = [
    // 1~4. 云朔山城背山苍莽林海 + 北境长半岛连绵大森林（彻底覆盖山阴半岛裸地！）
    { name: '云朔后山苍莽松阔林海', x: -2640, z: -1895, rx: 320, rz: 105, trees: 260, mix: 'pine-broadleaf' },
    { name: '云朔西岭层峦大森林', x: -2940, z: -1680, rx: 185, rz: 155, trees: 185, mix: 'pine-broadleaf' },
    { name: '北溟翠屏长半岛大森林', x: -2060, z: -1560, rx: 310, rz: 145, trees: 280, mix: 'mixed-autumn' },
    { name: '叠翠西麓连绵苍松竹海', x: -1520, z: -1565, rx: 285, rz: 145, trees: 265, mix: 'bamboo-mixed' },
    { name: '叠翠后山云雾大林海', x: -1120, z: -1845, rx: 270, rz: 96, trees: 210, mix: 'pine-broadleaf' },
    // 6~8. 中央主峰深山古寺/道观幽谷原始森林（开局后山灵岩古刹与青城道宫苍木摩天！）
    { name: '灵岩青城深山原始林海', x: -430, z: -295, rx: 295, rz: 145, trees: 275, mix: 'mixed-autumn' },
    { name: '云林观瀑东岭大竹木海', x: 385, z: -280, rx: 265, rz: 135, trees: 245, mix: 'bamboo-mixed' },
    // 9~11. 清溪县城南山山麓连绵大森林 & 东西腹地平畴大林海
    { name: '清溪南麓千亩苍翠大林海', x: 185, z: 1315, rx: 340, rz: 135, trees: 285, mix: 'pine-broadleaf' },
    { name: '云梦泽南岸枫樟混交大林海', x: -3680, z: 1185, rx: 320, rz: 145, trees: 240, mix: 'mixed-autumn' },
    { name: '千峰峡南麓幽深松竹林海', x: -2150, z: 720, rx: 290, rz: 135, trees: 230, mix: 'bamboo-mixed' },
    // 12~14. 锦溪江南水城腹地与东南平原连绵森林
    { name: '锦溪西郊烟雨樟竹大林海', x: 3760, z: 1245, rx: 285, rz: 140, trees: 245, mix: 'bamboo-mixed' },
    { name: '锦溪东郊平畴万木林', x: 4860, z: 1165, rx: 275, rz: 145, trees: 235, mix: 'pine-broadleaf' },
    { name: '沧海尾闾迎风海防松林带', x: 7560, z: 1185, rx: 310, rz: 135, trees: 225, mix: 'pine-broadleaf' },
    // 15~16. 山阴东段与西塞大森林
    { name: '山阴望松原大松林海', x: 2260, z: -1765, rx: 310, rz: 125, trees: 225, mix: 'pine-broadleaf' },
    { name: '海门后岭苍翠松枫林海', x: 8120, z: -1785, rx: 265, rz: 98, trees: 195, mix: 'mixed-autumn' },
    { name: '西塞苍山戍边大森林', x: -8220, z: -620, rx: 280, rz: 135, trees: 210, mix: 'pine-broadleaf' },
  ];

  let grandForestBuiltCount = 0;
  grandContiguousForestSpecs.forEach((spec, fIdx) => {
    const target = Math.max(45, Math.round(spec.trees * detailScale));
    let placed = 0;
    for (let attempt = 0; attempt < target * 5 && placed < target; attempt++) {
      // 双高斯团簇叠加均匀林冠，形成外疏内密、连绵成片的自然森林天际线！
      const subCluster = attempt % 5;
      const ca = hash2(fIdx * 71 + subCluster, 1) * TAU;
      const cr = subCluster === 0 ? 0 : (0.38 + hash2(fIdx * 71 + subCluster, 2) * 0.42);
      const a = hash2(fIdx * 131 + attempt, 3) * TAU;
      const r = Math.sqrt(hash2(fIdx * 131 + attempt, 4)) * (subCluster === 0 ? 0.96 : 0.56);
      const tx = spec.x + (Math.cos(ca) * cr + Math.cos(a) * r) * spec.rx * 0.78;
      const tz = spec.z + (Math.sin(ca) * cr + Math.sin(a) * r) * spec.rz * 0.78;
      const ty = canPlant(tx, tz, { minG: 1.15, maxG: 165, maxSlope: 4.2, bldgPad: 2.2, roadPad: 2.8 });
      if (ty === null) continue;

      const rot = hash2(attempt * 17, fIdx + 5) * TAU;
      if (spec.mix === 'bamboo-mixed' && attempt % 3 === 0) {
        bambooList.push({
          x: tx,
          y: ty - 0.05,
          z: tz,
          scale: 5.8 + hash2(attempt, fIdx + 9) * 3.9,
          angle: rot,
          tint: attempt % 2 === 0 ? 0xe6f2c6 : 0xffffff,
        });
      } else if (attempt % 3 === 1) {
        cypressList.push({
          x: tx,
          y: ty - 0.08,
          z: tz,
          scale: 5.6 + hash2(attempt, fIdx + 11) * 4.4,
          angle: rot,
          tint: 0xffffff,
        });
      } else {
        const tintPool = spec.mix === 'mixed-autumn' ? autumnAccentTints : broadleafTints;
        broadleafList.push({
          x: tx,
          y: ty - 0.08,
          z: tz,
          scale: 5.2 + hash2(attempt, fIdx + 13) * 4.6,
          angle: rot,
          tint: tintPool[(attempt + fIdx) % tintPool.length],
        });
      }

      // 林下伴生灌木层
      if (placed % 3 === 0) {
        const sx = tx + Math.cos(a + 1.1) * 2.5;
        const sz = tz + Math.sin(a + 1.1) * 2.5;
        const sy = canPlant(sx, sz, { minG: 1.0, maxG: 165, maxSlope: 4.4, bldgPad: 1.4, roadPad: 2.2 });
        if (sy !== null) {
          cushionShrubList.push({
            x: sx,
            y: sy - 0.03,
            z: sz,
            scale: 1.15 + hash2(attempt, 81) * 0.85,
            angle: rot,
            tint: cushionTints[(attempt + fIdx) % cushionTints.length],
          });
        }
      }
      placed++;
    }
    if (placed >= 30) {
      grandForestBuiltCount++;
      placedSites.push({
        kind: 'grand-forest',
        name: spec.name,
        scrollX: Math.round(worldToScrollX(spec.x)),
        x: spec.x,
        z: spec.z,
        trees: placed,
      });
    }
  });

  // 平原腹地与村镇外围的平畴风水杂木林 & 翠竹小林盘（令广袤大平原高低掩映、绿树成荫！）
  for (let pIdx = 0; pIdx < plains.length; pIdx++) {
    const p = plains[pIdx];
    const patches = Math.max(4, Math.round(((p.rx * 2) / 520) * detailScale));
    for (let k = 0; k < patches; k++) {
      const cx = p.x + ((k + 0.5) / patches - 0.5) * p.rx * 1.68 + (hash2(pIdx, k * 3) - 0.5) * 90;
      const cz = p.z + (hash2(pIdx * 11, k * 7) - 0.5) * p.rz * 1.25;
      const mode = (pIdx + k) % 3; // 0: 阔叶风水林, 1: 翠竹林盘, 2: 花果灌木林盘
      const count = mode === 1 ? Math.round(34 * detailScale) : Math.round(16 * detailScale);
      for (let i = 0; i < count; i++) {
        const a = hash2(k * 41 + i, pIdx) * TAU;
        const r = Math.sqrt(hash2(k * 41 + i, pIdx + 9)) * (mode === 1 ? 18 : 26);
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        const y = canPlant(x, z, { minG: 1.35, maxG: 36, maxSlope: 2.2, bldgPad: 2.6, roadPad: 3.2 });
        if (y === null) continue;
        const rot = hash2(i, k * 13) * TAU;
        if (mode === 1) {
          bambooList.push({ x, y: y - 0.05, z, scale: 5.2 + hash2(i, 7) * 3.2, angle: rot, tint: i % 3 === 0 ? 0xe4efc2 : 0xffffff });
        } else if (mode === 0) {
          broadleafList.push({ x, y: y - 0.06, z, scale: 4.5 + hash2(i, 11) * 3.4, angle: rot, tint: broadleafTints[(k + i) % broadleafTints.length] });
          if (i % 2 === 0) {
            const sx = x + Math.cos(a) * 2.8, sz = z + Math.sin(a) * 2.8;
            const sy = canPlant(sx, sz, { minG: 1.2, maxG: 36, maxSlope: 2.4, bldgPad: 1.5, roadPad: 2.2 });
            if (sy !== null) cushionShrubList.push({ x: sx, y: sy - 0.03, z: sz, scale: 1.15 + hash2(i, 19) * 0.7, angle: rot, tint: cushionTints[i % cushionTints.length] });
          }
        } else {
          if (i % 3 === 0) {
            peachList.push({ x, y: y - 0.04, z, scale: 3.2 + hash2(i, 23) * 1.4, angle: rot, tint: peachTints[i % peachTints.length] });
          } else {
            floweringShrubList.push({ x, y: y - 0.03, z, scale: 1.25 + hash2(i, 29) * 0.75, angle: rot, tint: 0xffffff });
          }
        }
      }
    }
  }

  // ── E. 农家大院篱落外、乡道拐角与江心洲渚水岸的「自然灌木丛 & 屋后护宅修竹」──
  buildings.forEach((b, idx) => {
    const bx = b.group.position.x, bz = b.group.position.z;
    if (insideWalledCounty(bx, bz)) return;
    const yaw = b.group.rotation.y;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);

    // 1) 农舍屋后「屋后三五竿修竹 / 护宅树」（仅在屋后空旷干岸生成，严避前院柴门与道路！）
    if (idx % 3 === 0) {
      const backDist = 3.2 * (b.group.scale.x || 1) + 1.8;
      const sideShift = ((idx % 2) * 2 - 1) * 2.4;
      const gx = bx - sin * backDist + cos * sideShift;
      const gz = bz - cos * backDist - sin * sideShift;
      for (let c = 0; c < (idx % 6 === 0 ? 7 : 1); c++) {
        const px = gx + (hash2(idx, c * 3) - 0.5) * 2.6;
        const pz = gz + (hash2(idx, c * 5) - 0.5) * 2.6;
        const py = canPlant(px, pz, { minG: 0.85, maxG: 65, maxSlope: 2.6, bldgPad: 1.15, roadPad: 2.2 });
        if (py === null) continue;
        if (idx % 6 === 0) {
          bambooList.push({ x: px, y: py - 0.04, z: pz, scale: 4.8 + hash2(idx, c) * 2.4, angle: hash2(c, idx) * TAU, tint: 0xeef6d6 });
        } else {
          broadleafList.push({ x: px, y: py - 0.06, z: pz, scale: 3.9 + hash2(idx, 9) * 1.8, angle: yaw + 0.6, tint: broadleafTints[idx % broadleafTints.length] });
        }
      }
    }

    // 2) 沿着不规则大院篱笆外侧角落点缀低矮团簇野灌木与山茶花灌丛（绝不挡住正前方院门！）
    if (b.courtyardFootprint?.length >= 6 && idx % 2 === 0) {
      for (const vIdx of [1, 2, b.courtyardFootprint.length - 2]) {
        const pt = b.courtyardFootprint[vIdx];
        if (!pt) continue;
        const outX = pt[0] + (pt[0] - bx) * 0.22;
        const outZ = pt[1] + (pt[1] - bz) * 0.22;
        const sy = canPlant(outX, outZ, { minG: 0.72, maxG: 65, maxSlope: 2.6, bldgPad: 0.35, roadPad: 1.9 });
        if (sy === null) continue;
        const rot = hash2(idx, vIdx) * TAU;
        if ((idx + vIdx) % 5 === 0) {
          floweringShrubList.push({ x: outX, y: sy - 0.03, z: outZ, scale: 0.92 + hash2(vIdx, idx) * 0.48, angle: rot, tint: 0xffffff });
        } else {
          cushionShrubList.push({ x: outX, y: sy - 0.03, z: outZ, scale: 0.95 + hash2(vIdx, idx) * 0.55, angle: rot, tint: cushionTints[(idx + vIdx) % cushionTints.length] });
        }
      }
    }
  });

  // 3) 洲渚浅滩与河岸水际披拂杞柳灌丛（衔接芦苇水草与陆上树林！）
  islandSurfaces.forEach((surf, sIdx) => {
    const count = Math.max(4, Math.round(11 * detailScale));
    for (let k = 0; k < count; k++) {
      const a = hash2(sIdx * 29 + k, 5) * TAU;
      const rad = 0.66 + hash2(sIdx * 29 + k, 6) * 0.22;
      const wx = surf.x + Math.cos(a) * surf.rx * rad;
      const wz = surf.z + Math.sin(a) * surf.rz * rad;
      const wy = canPlant(wx, wz, { minG: 0.48, maxG: 2.35, maxSlope: 2.4, bldgPad: 1.4, roadPad: 2.0 });
      if (wy === null) continue;
      watersideShrubList.push({
        x: wx,
        y: wy - 0.04,
        z: wz,
        scale: 1.15 + hash2(k, sIdx) * 0.85,
        angle: a,
        tint: 0xffffff,
      });
    }
  });

  // ── F. 密林修竹环抱「树林中的高脚屋 & 篱笆小院」（令每处山居真正深藏于苍翠林海与修竹掩映之中！）──
  stiltSites.forEach((site, sIdx) => {
    const [gdx, gdz] = site.gateDir ?? [0, 1];
    const innerR = Math.max(7.2, (site.yardRadius ?? 7.8) + 1.15);
    const treeCount = Math.max(8, Math.round(14 * detailScale));
    const bambooCount = Math.max(12, Math.round(28 * detailScale));
    const shrubCount = Math.max(4, Math.round(8 * detailScale));

    // 1) 外圈高大阔叶乔木、奇秀翠柏与春桃树冠（在屋后与左右两侧浓荫覆檐，仅正对柴门留出通透林间取景小径）
    for (let t = 0; t < treeCount; t++) {
      const ang = (t / treeCount) * TAU + hash2(sIdx * 17, t) * 0.36;
      const dirX = Math.cos(ang), dirZ = Math.sin(ang);
      if (dirX * gdx + dirZ * gdz > 0.84) continue;
      const rad = innerR + 1.4 + hash2(sIdx * 31 + t, 3) * 8.6;
      const tx = site.x + dirX * rad;
      const tz = site.z + dirZ * rad;
      const ty = canPlant(tx, tz, { minG: 0.78, maxG: 90, maxSlope: 3.4, bldgPad: 0.85, roadPad: 2.4 });
      if (ty === null) continue;
      const rot = hash2(t, sIdx * 11) * TAU;
      if (site.theme === 'peach-bamboo' && t % 3 === 0) {
        peachList.push({
          x: tx,
          y: ty - 0.04,
          z: tz,
          scale: 3.4 + hash2(t, sIdx) * 1.35,
          angle: rot,
          tint: peachTints[(sIdx + t) % peachTints.length],
        });
      } else if (t % 4 === 0) {
        cypressList.push({
          x: tx,
          y: ty - 0.06,
          z: tz,
          scale: 4.9 + hash2(t, sIdx * 5) * 2.8,
          angle: rot,
          tint: 0xffffff,
        });
      } else {
        broadleafList.push({
          x: tx,
          y: ty - 0.06,
          z: tz,
          scale: 4.5 + hash2(t, sIdx * 7) * 3.1,
          angle: rot,
          tint: broadleafTints[(sIdx + t) % broadleafTints.length],
        });
      }
    }

    // 2) 贴近竹篱柴扉与高脚露台摇曳生姿的万竿青翠修竹 + 破土春笋
    for (let b = 0; b < bambooCount; b++) {
      const ang = (b / bambooCount) * TAU + (hash2(sIdx * 43, b) - 0.5) * 0.28;
      const dirX = Math.cos(ang), dirZ = Math.sin(ang);
      if (dirX * gdx + dirZ * gdz > 0.88) continue;
      const rad = innerR + 0.35 + hash2(sIdx * 53 + b, 9) * 6.8;
      const bx = site.x + dirX * rad;
      const bz = site.z + dirZ * rad;
      const by = canPlant(bx, bz, { minG: 0.72, maxG: 90, maxSlope: 3.4, bldgPad: 0.55, roadPad: 2.2 });
      if (by === null) continue;
      bambooList.push({
        x: bx,
        y: by - 0.04,
        z: bz,
        scale: 5.4 + hash2(b, sIdx * 13) * 3.1,
        angle: hash2(b * 3, sIdx) * TAU,
        tint: b % 3 === 0 ? 0xe6f2c6 : 0xffffff,
      });
      if (b % 6 === 0) {
        bambooShootList.push({
          x: bx + 0.42,
          y: by - 0.02,
          z: bz - 0.35,
          scale: 0.95 + hash2(b, 19) * 0.45,
          angle: b,
          tint: 0xffffff,
        });
      }
    }

    // 3) 篱笆墙根簇拥的山茶点绛花灌丛与青翠常绿灌木丛
    for (let s = 0; s < shrubCount; s++) {
      const ang = (s / shrubCount) * TAU + 0.25;
      const dirX = Math.cos(ang), dirZ = Math.sin(ang);
      if (dirX * gdx + dirZ * gdz > 0.86) continue;
      const rad = innerR + 0.25 + hash2(sIdx, s * 17) * 2.4;
      const sx = site.x + dirX * rad;
      const sz = site.z + dirZ * rad;
      const sy = canPlant(sx, sz, { minG: 0.68, maxG: 90, maxSlope: 3.5, bldgPad: 0.38, roadPad: 1.9 });
      if (sy === null) continue;
      if (s % 3 === 0) {
        floweringShrubList.push({ x: sx, y: sy - 0.03, z: sz, scale: 1.05 + hash2(s, sIdx) * 0.55, angle: ang, tint: 0xffffff });
      } else {
        cushionShrubList.push({ x: sx, y: sy - 0.03, z: sz, scale: 1.08 + hash2(s, sIdx) * 0.62, angle: ang, tint: cushionTints[(sIdx + s) % cushionTints.length] });
      }
    }
  });

  // ── 统一按 640m 空间扇区构建 GPU InstancedMesh，兼顾万木葱茏与超低 Draw Call ──
  const broadleafGeo = createBroadleafGeometries();
  const cypressGeo = createCypressGeometry();
  const bambooGeo = createBambooGroveGeometries();
  const peachGeo = createPeachBlossomGeometries();
  const orchardGeo = createOrchardGeometries();
  const shrubGeo = createShrubGeometries();

  const barkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 });
  const canopyMat = createWindFoliageMaterial(windTime, { swayAmp: 0.075, roughness: 0.90 });
  const bambooMat = createWindFoliageMaterial(windTime, { swayAmp: 0.115, roughness: 0.86 });
  const blossomMat = createWindFoliageMaterial(windTime, { swayAmp: 0.082, roughness: 0.84 });
  const fruitMat = createWindFoliageMaterial(windTime, { swayAmp: 0.070, roughness: 0.62 });
  const shrubMat = createWindFoliageMaterial(windTime, { swayAmp: 0.065, roughness: 0.91 });
  const staticPropMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92 });

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const SECTOR = 640;

  function buildSectorInstanced(name, geometry, material, placements, useTint = false, castShadow = true) {
    if (!placements.length) return;
    const group = new THREE.Group();
    group.name = name;
    woodlandRoot.add(group);

    const buckets = new Map();
    for (const item of placements) {
      const key = `${Math.floor(item.x / SECTOR)},${Math.floor(item.z / SECTOR)}`;
      let list = buckets.get(key);
      if (!list) { list = []; buckets.set(key, list); }
      list.push(item);
    }

    for (const [key, list] of buckets) {
      const inst = new THREE.InstancedMesh(geometry, material, list.length);
      inst.name = `${name}-${key}`;
      inst.castShadow = castShadow;
      inst.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.angle, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        if (useTint) {
          inst.setColorAt(i, tmpColor.setHex(p.tint ?? 0xffffff));
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      if (inst.boundingSphere) inst.boundingSphere.radius += 12;
      inst.frustumCulled = true;
      group.add(inst);
    }
  }

  buildSectorInstanced('broadleaf-trunks', broadleafGeo.trunk, barkMat, broadleafList, false, true);
  buildSectorInstanced('broadleaf-crowns', broadleafGeo.crown, canopyMat, broadleafList, true, true);
  buildSectorInstanced('song-cypresses', cypressGeo, canopyMat, cypressList, false, true);

  buildSectorInstanced('bamboo-grove-culms', bambooGeo.culm, bambooMat, bambooList, true, true);
  buildSectorInstanced('bamboo-grove-shoots', bambooGeo.shoot, staticPropMat, bambooShootList, false, false);

  buildSectorInstanced('peach-grove-trunks', peachGeo.trunk, barkMat, peachList, false, true);
  buildSectorInstanced('peach-grove-blossoms', peachGeo.crown, blossomMat, peachList, true, true);
  buildSectorInstanced('peach-fallen-petals', peachGeo.petals, staticPropMat, peachPetalGroundList, true, false);

  buildSectorInstanced('orchard-trunks', orchardGeo.trunk, barkMat, orchardList, false, true);
  buildSectorInstanced('orchard-crowns', orchardGeo.crown, canopyMat, orchardList, false, true);
  buildSectorInstanced('orchard-fruits', orchardGeo.fruits, fruitMat, orchardList, true, false);
  buildSectorInstanced('orchard-baskets', orchardGeo.basket, staticPropMat, orchardBasketList, false, false);

  buildSectorInstanced('cushion-shrubs', shrubGeo.cushion, shrubMat, cushionShrubList, true, false);
  buildSectorInstanced('flowering-shrubs', shrubGeo.flowering, shrubMat, floweringShrubList, false, false);
  buildSectorInstanced('waterside-shrubs', shrubGeo.waterside, shrubMat, watersideShrubList, false, false);

  // ── 桃花林漫天随风飘落绯红花瓣雨（WebGPU 多像素 Instanced Sprite！）──
  const petalsPerTree = 3;
  const totalAirPetals = peachAirSources.length * petalsPerTree;
  let petalPoints = null;
  let petalBuilt = null;
  let petalPositions = null;
  if (totalAirPetals > 0) {
    petalPositions = new Float32Array(totalAirPetals * 3);
    petalBuilt = createPeachPetalSprite(petalPositions);
    petalPoints = petalBuilt.sprite;
    woodlandRoot.add(petalPoints);
  }

  function syncPetals() {
    if (!petalPositions || !petalBuilt) return;
    const wind = getGlobalWindState();
    const wPush = 1.6 + wind.strength * 9.5;
    for (let i = 0; i < totalAirPetals; i++) {
      const src = peachAirSources[Math.floor(i / petalsPerTree)];
      const phase = (petalTime * (0.14 + wind.strength * 0.22) + (i % petalsPerTree) / petalsPerTree + (i * 0.137)) % 1;
      const fallY = src[1] - phase * (src[3] * 0.88);
      const driftX = src[0] + phase * wPush * wind.dirX + Math.sin(petalTime * 1.6 + i) * 0.65;
      const driftZ = src[2] + phase * wPush * wind.dirZ + Math.cos(petalTime * 1.3 + i * 0.7) * 0.75;
      petalPositions[i * 3] = driftX;
      petalPositions[i * 3 + 1] = fallY;
      petalPositions[i * 3 + 2] = driftZ;
    }
    petalBuilt.attributes.position.needsUpdate = true;
  }
  syncPetals();

  function update(dt) {
    if (!Number.isFinite(dt) || dt < 0) return;
    if (dt === 0) return;
    windTime.value += dt;
    petalTime += dt;
    syncPetals();
  }

  return {
    root: woodlandRoot,
    placedSites,
    stats: {
      forestTrees: broadleafList.length + cypressList.length,
      grandForests: grandForestBuiltCount,
      bambooCulms: bambooList.length,
      peachTrees: peachList.length,
      orchardTrees: orchardList.length,
      shrubs: cushionShrubList.length + floweringShrubList.length + watersideShrubList.length,
    },
    update,
  };
}

