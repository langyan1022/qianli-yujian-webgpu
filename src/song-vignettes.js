import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import {
  createVignetteCanopyTSLMaterial,
  createTavernBannerTSLMaterial,
  createVignetteCritterTSLMaterial,
} from './tsl/crowd-fauna-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  buildSongFigure,
  buildSongPastoralScene,
  buildSongOldAngler,
  buildSongDonkey,
  createMenagerieGeometries,
} from './song-creatures.js';
import { compilePlainWater } from './plains-and-basins.js';
import { createRealisticLotusSystem } from './waterfront-kit.js';
import { createWaterwheelStreamTSLMaterial, createWaterwheelFoamRingTSLMaterial } from './tsl/water-node.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hash(a, b = 0) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// ============================================================================
// 几何构建器：迎风招展宋式酒旗、点叶簇花山桃冠、村口百年国槐冠、曲项白鹅、农家芦花鸡
// ============================================================================
function createTavernBannerGeometry() {
  // 宋式青镶边素白底朱砂印「酒/茶」望子招幌（分段网格支持随风飘拂）
  const cols = 8, rows = 4;
  const len = 1.55, height = 0.62;
  const positions = [], colors = [], indices = [];
  const borderRGB = [0.19, 0.34, 0.42]; // 宋瓷靛青镶边
  const clothRGB = [0.93, 0.89, 0.78];  // 素绢米白旗面
  const sealRGB = [0.72, 0.25, 0.20];   // 朱砂印章红心

  for (let ix = 0; ix <= cols; ix++) {
    const u = ix / cols;
    // 旗尾燕尾分叉造型
    const swallowCut = u > 0.82 ? (u - 0.82) * 0.85 : 0;
    for (let iy = 0; iy <= rows; iy++) {
      const v = iy / rows;
      const midDist = Math.abs(v - 0.5) * 2;
      const x = u * len * (1 - swallowCut * (1 - midDist));
      const y = -v * height;
      positions.push(x, y, 0);

      const isBorder = u < 0.08 || u > 0.86 || v < 0.14 || v > 0.86;
      const isEmblem = u >= 0.32 && u <= 0.58 && v >= 0.28 && v <= 0.72;
      const rgb = isBorder ? borderRGB : isEmblem ? sealRGB : clothRGB;
      colors.push(...rgb);
    }
  }
  const stride = rows + 1;
  for (let ix = 0; ix < cols; ix++) {
    for (let iy = 0; iy < rows; iy++) {
      const a = ix * stride + iy, b = a + 1, c = a + stride, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createPeachBlossomClusterGeometry() {
  // 宋院体《桃花春禽》点叶簇花法：24 朵五瓣粉红碗状桃花 + 绛红花心 + 10 芽嫩绿桃叶 + 细乌木花枝，彻底告别光滑粉圆球！
  const positions = [], colors = [], indices = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tmpN = new THREE.Vector3();
  const tmpU = new THREE.Vector3();
  const tmpV = new THREE.Vector3();

  // 内部细枝骨架（防近看空洞）
  const addTwig = (x0, y0, z0, x1, y1, z1, r = 0.028) => {
    const b = positions.length / 3;
    positions.push(
      x0 - r, y0, z0, x0 + r, y0, z0,
      x1 - r * 0.65, y1, z1, x1 + r * 0.65, y1, z1,
    );
    for (let k = 0; k < 4; k++) colors.push(0.27, 0.19, 0.15);
    indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  };
  addTwig(-0.55, -0.18, -0.15, 0.58, 0.26, 0.18);
  addTwig(-0.22, -0.22, 0.52, 0.28, 0.34, -0.48);
  addTwig(0.0, -0.32, 0.0, 0.08, 0.52, 0.05);

  // 单朵五瓣碗状山桃花（绛红花萼心 -> 胭脂绯粉花瓣腹 -> 素粉花尖 + 鹅黄花蕊）
  const addBlossom = (cx, cy, cz, dirX, dirY, dirZ, radius, rotOffset, toneShift) => {
    tmpN.set(dirX, dirY, dirZ).normalize();
    if (Math.abs(tmpN.y) > 0.92) tmpU.set(1, 0, 0).cross(tmpN).normalize();
    else tmpU.copy(up).cross(tmpN).normalize();
    tmpV.copy(tmpN).cross(tmpU).normalize();

    const heartRGB = [0.74, 0.21 + toneShift * 0.06, 0.31 + toneShift * 0.05];
    const midRGB = [0.95, 0.58 + toneShift * 0.14, 0.65 + toneShift * 0.12];
    const tipRGB = [0.99, 0.83 + toneShift * 0.08, 0.86 + toneShift * 0.07];

    for (let p = 0; p < 5; p++) {
      const a = rotOffset + (p / 5) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const radX = tmpU.x * ca + tmpV.x * sa;
      const radY = tmpU.y * ca + tmpV.y * sa;
      const radZ = tmpU.z * ca + tmpV.z * sa;
      const sideX = -tmpU.x * sa + tmpV.x * ca;
      const sideY = -tmpU.y * sa + tmpV.y * ca;
      const sideZ = -tmpU.z * sa + tmpV.z * ca;

      const w = radius * 0.36;
      const midL = radius * 0.58;
      const cupMid = radius * 0.12;
      const cupTip = radius * 0.24;
      const b = positions.length / 3;
      positions.push(
        cx, cy, cz,
        cx + radX * midL - sideX * w + tmpN.x * cupMid,
        cy + radY * midL - sideY * w + tmpN.y * cupMid,
        cz + radZ * midL - sideZ * w + tmpN.z * cupMid,
        cx + radX * midL + sideX * w + tmpN.x * cupMid,
        cy + radY * midL + sideY * w + tmpN.y * cupMid,
        cz + radZ * midL + sideZ * w + tmpN.z * cupMid,
        cx + radX * radius + tmpN.x * cupTip,
        cy + radY * radius + tmpN.y * cupTip,
        cz + radZ * radius + tmpN.z * cupTip,
      );
      colors.push(...heartRGB, ...midRGB, ...midRGB, ...tipRGB);
      indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
    }

    // 中央鹅黄花蕊点
    const sb = positions.length / 3;
    const sr = radius * 0.14;
    const lift = radius * 0.16;
    positions.push(
      cx + tmpN.x * lift + tmpU.x * sr, cy + tmpN.y * lift + tmpU.y * sr, cz + tmpN.z * lift + tmpU.z * sr,
      cx + tmpN.x * lift - tmpU.x * sr * 0.6 + tmpV.x * sr, cy + tmpN.y * lift - tmpU.y * sr * 0.6 + tmpV.y * sr, cz + tmpN.z * lift - tmpU.z * sr * 0.6 + tmpV.z * sr,
      cx + tmpN.x * lift - tmpU.x * sr * 0.6 - tmpV.x * sr, cy + tmpN.y * lift - tmpU.y * sr * 0.6 - tmpV.y * sr, cz + tmpN.z * lift - tmpU.z * sr * 0.6 - tmpV.z * sr,
    );
    for (let k = 0; k < 3; k++) colors.push(0.95, 0.80, 0.30);
    indices.push(sb, sb + 1, sb + 2);
  };

  // 用黄金螺旋在扁球云冠表面疏密有致地排布 24 朵山桃花（外大内小，朝向各异）
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 24; i++) {
    const t = (i + 0.5) / 24;
    const ny = 1 - 1.58 * t; // y ∈ [-0.58, +0.97]，底部略收，顶部舒展
    const ringR = Math.sqrt(Math.max(0.05, 1 - ny * ny));
    const theta = i * goldenAngle;
    const shell = 0.68 + 0.34 * hash(i, 7);
    const px = Math.cos(theta) * ringR * shell;
    const py = ny * (0.76 + 0.24 * hash(i, 11));
    const pz = Math.sin(theta) * ringR * shell;
    const flRadius = 0.25 + 0.11 * hash(i, 19);
    addBlossom(
      px, py, pz,
      px + (hash(i, 23) - 0.5) * 0.35,
      Math.max(0.15, py + 0.45),
      pz + (hash(i, 29) - 0.5) * 0.35,
      flRadius,
      hash(i, 31) * TAU,
      hash(i, 37),
    );
  }

  // 穿插 10 片新绿柳叶形春桃嫩叶芽（桃红柳绿相映成趣）
  for (let l = 0; l < 10; l++) {
    const a = (l / 10) * TAU + 0.27;
    const r = 0.62 + 0.28 * hash(l, 43);
    const lx = Math.cos(a) * r;
    const ly = -0.18 + 0.72 * hash(l, 47);
    const lz = Math.sin(a) * r;
    const outX = Math.cos(a + 0.2), outZ = Math.sin(a + 0.2);
    const sideX = -outZ * 0.065, sideZ = outX * 0.065;
    const len = 0.28 + 0.08 * hash(l, 53);
    const b = positions.length / 3;
    positions.push(
      lx, ly, lz,
      lx + outX * len * 0.48 - sideX, ly + 0.07, lz + outZ * len * 0.48 - sideZ,
      lx + outX * len * 0.48 + sideX, ly + 0.07, lz + outZ * len * 0.48 + sideZ,
      lx + outX * len, ly - 0.03, lz + outZ * len,
    );
    colors.push(
      0.34, 0.54, 0.26,
      0.46, 0.69, 0.35,
      0.46, 0.69, 0.35,
      0.58, 0.79, 0.42,
    );
    indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createSophoraCanopyClusterGeometry() {
  // 村口百年国槐疏朗羽状复叶翠冠（0 球体团块！26 簇横斜枝梢 × 7~9 枚尖卵形羽状复叶 + 14 串垂挂素白淡黄槐花穗，见枝见叶、通透自然）
  const positions = [];
  const colors = [];
  const indices = [];
  const cDeep = new THREE.Color(0x1f452d);
  const cMid = new THREE.Color(0x366942);
  const cTip = new THREE.Color(0x619658);
  const cBaseTmp = new THREE.Color();
  const cTipTmp = new THREE.Color();
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  const pushLeaflet = (ox, oy, oz, dx, dy, dz, sx, sy, sz, len, halfW, shade01) => {
    cBaseTmp.copy(cDeep).lerp(cMid, shade01 * 0.72);
    cTipTmp.copy(cMid).lerp(cTip, 0.35 + shade01 * 0.65);
    const v0 = positions.length / 3;
    positions.push(
      ox, oy, oz,
      ox + dx * len * 0.44 - sx * halfW, oy + dy * len * 0.44 - sy * halfW + 0.014, oz + dz * len * 0.44 - sz * halfW,
      ox + dx * len * 0.44 + sx * halfW, oy + dy * len * 0.44 + sy * halfW + 0.014, oz + dz * len * 0.44 + sz * halfW,
      ox + dx * len * 0.82 - sx * halfW * 0.52, oy + dy * len * 0.82 - 0.008, oz + dz * len * 0.82 - sz * halfW * 0.52,
      ox + dx * len * 0.82 + sx * halfW * 0.52, oy + dy * len * 0.82 - 0.008, oz + dz * len * 0.82 + sz * halfW * 0.52,
      ox + dx * len, oy + dy * len - 0.024, oz + dz * len,
    );
    colors.push(
      cBaseTmp.r, cBaseTmp.g, cBaseTmp.b,
      cBaseTmp.r * 1.05, cBaseTmp.g * 1.05, cBaseTmp.b * 1.04,
      cBaseTmp.r * 1.05, cBaseTmp.g * 1.05, cBaseTmp.b * 1.04,
      cTipTmp.r * 0.96, cTipTmp.g * 0.96, cTipTmp.b * 0.95,
      cTipTmp.r * 0.96, cTipTmp.g * 0.96, cTipTmp.b * 0.95,
      cTipTmp.r, cTipTmp.g, cTipTmp.b,
    );
    indices.push(
      v0, v0 + 1, v0 + 2,
      v0 + 1, v0 + 3, v0 + 4,
      v0 + 1, v0 + 4, v0 + 2,
      v0 + 3, v0 + 5, v0 + 4,
    );
  };

  for (let i = 0; i < 28; i++) {
    const t = (i + 0.5) / 28;
    const ny = 0.92 - 1.52 * t;
    const ringR = Math.sqrt(Math.max(0.08, 1 - ny * ny * 0.85));
    const theta = i * goldenAngle;
    const rad = 0.62 + 0.42 * hash(i, 13);
    const hx = Math.cos(theta) * ringR * rad * 1.24;
    const hy = ny * 0.64 + 0.10;
    const hz = Math.sin(theta) * ringR * rad * 1.24;
    const shade = THREE.MathUtils.clamp((ny + 0.68) / 1.62, 0.06, 1.0);

    // 每个复叶冠簇由 5 支放射羽状复叶小枝组成，每支对生 5 枚卵尖小叶 + 1 枚顶生叶
    for (let s = 0; s < 5; s++) {
      const sa = theta + (s / 5) * TAU + hash(i * 7 + s, 19) * 0.45;
      const pitch = 0.24 - 0.36 * (s % 2) + (ny * 0.16);
      const ca = Math.cos(sa), sn = Math.sin(sa);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const axisX = ca * cp, axisY = sp, axisZ = sn * cp;
      const latX = -sn, latZ = ca;
      const rachisLen = 0.46 + 0.16 * hash(i + s, 23);

      for (const pairU of [0.28, 0.62]) {
        const px = hx + axisX * rachisLen * pairU;
        const py = hy + axisY * rachisLen * pairU;
        const pz = hz + axisZ * rachisLen * pairU;
        for (const side of [-1, 1]) {
          const lx = axisX * 0.52 + latX * side * 0.84;
          const ly = axisY * 0.35 - 0.12;
          const lz = axisZ * 0.52 + latZ * side * 0.84;
          const inv = 1 / Math.hypot(lx, ly, lz);
          pushLeaflet(
            px, py, pz,
            lx * inv, ly * inv, lz * inv,
            axisX * side * 0.82, 0.18, axisZ * side * 0.82,
            0.26 + 0.06 * hash(s, i),
            0.095,
            shade,
          );
        }
      }
      // 羽状复叶顶生小叶
      pushLeaflet(
        hx + axisX * rachisLen * 0.86,
        hy + axisY * rachisLen * 0.86,
        hz + axisZ * rachisLen * 0.86,
        axisX, axisY - 0.14, axisZ,
        latX, 0.12, latZ,
        0.29,
        0.105,
        Math.min(1, shade + 0.10),
      );
    }
  }

  // 14 串垂挂素白淡黄国槐圆锥花序穗（由多层小蝶形花瓣十字簇成，告别生硬倒圆锥）
  for (let f = 0; f < 14; f++) {
    const a = (f / 14) * TAU + 0.31;
    const r = 0.72 + 0.34 * hash(f, 29);
    const fx = Math.cos(a) * r;
    const fy = -0.06 + 0.44 * hash(f, 31);
    const fz = Math.sin(a) * r;
    for (let tier = 0; tier < 4; tier++) {
      const ty = fy - tier * 0.068;
      const tr = (4 - tier) * 0.022 + 0.016;
      for (let p = 0; p < 3; p++) {
        const pa = a + tier * 0.9 + (p / 3) * Math.PI;
        const ca = Math.cos(pa) * tr, sa = Math.sin(pa) * tr;
        const v0 = positions.length / 3;
        positions.push(
          fx - ca, ty + 0.028, fz - sa,
          fx + ca, ty + 0.028, fz + sa,
          fx + ca * 0.45, ty - 0.036, fz + sa * 0.45,
          fx - ca * 0.45, ty - 0.036, fz - sa * 0.45,
        );
        const warm = 0.92 + tier * 0.018;
        for (let k = 0; k < 4; k++) {
          colors.push(warm, warm * 0.99, 0.78 + tier * 0.03);
        }
        indices.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const nrm = geom.attributes.normal;
  const vTmp = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nrm.count; i++) {
    vTmp.fromBufferAttribute(nrm, i);
    if (vTmp.y < 0) vTmp.negate();
    vTmp.lerp(up, 0.42).normalize();
    nrm.setXYZ(i, vTmp.x, vTmp.y, vTmp.z);
  }
  const nonIdx = geom.toNonIndexed();
  geom.dispose();
  return nonIdx;
}

function createChickenGeometry() {
  // 农家啄米芦花鸡/红冠公鸡轻量雕塑（身体 + 翘尾 + 曲颈 + 朱冠）
  const parts = [];
  const pushBox = (sx, sy, sz, ox, oy, oz, r, g, b, rotX = 0) => {
    const gBox = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
    if (rotX) gBox.rotateX(rotX);
    gBox.translate(ox, oy, oz);
    const count = gBox.attributes.position.count;
    const cArr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cArr[i * 3] = r; cArr[i * 3 + 1] = g; cArr[i * 3 + 2] = b;
    }
    gBox.setAttribute('color', new THREE.Float32BufferAttribute(cArr, 3));
    parts.push(gBox);
  };
  // 饱满椭球鸡身 + 翘尾 + 颈首 + 红鸡冠 + 双足
  const body = new THREE.SphereGeometry(0.16, 7, 6).toNonIndexed();
  body.scale(0.82, 0.86, 1.22);
  body.translate(0, 0.22, 0);
  const bCount = body.attributes.position.count;
  const bCols = new Float32Array(bCount * 3);
  for (let i = 0; i < bCount; i++) {
    bCols[i * 3] = 0.88; bCols[i * 3 + 1] = 0.76; bCols[i * 3 + 2] = 0.56;
  }
  body.setAttribute('color', new THREE.Float32BufferAttribute(bCols, 3));
  parts.push(body);

  pushBox(0.07, 0.16, 0.15, 0, 0.31, -0.17, 0.26, 0.32, 0.28, -0.55); // 青墨翘尾羽
  pushBox(0.08, 0.15, 0.09, 0, 0.32, 0.14, 0.90, 0.78, 0.58, 0.32);   // 鸡颈与头
  pushBox(0.025, 0.055, 0.065, 0, 0.41, 0.16, 0.78, 0.22, 0.18, 0);   // 朱砂红冠
  pushBox(0.022, 0.022, 0.055, 0, 0.35, 0.21, 0.85, 0.68, 0.24, 0);   // 黄喙
  pushBox(0.02, 0.14, 0.02, -0.05, 0.07, 0.01, 0.76, 0.58, 0.24, 0);  // 左足
  pushBox(0.02, 0.14, 0.02, 0.05, 0.07, 0.01, 0.76, 0.58, 0.24, 0);   // 右足

  const totalVerts = parts.reduce((s, p) => s + p.attributes.position.count, 0);
  const posOut = new Float32Array(totalVerts * 3);
  const normOut = new Float32Array(totalVerts * 3);
  const colOut = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const p of parts) {
    posOut.set(p.attributes.position.array, offset * 3);
    normOut.set(p.attributes.normal.array, offset * 3);
    colOut.set(p.attributes.color.array, offset * 3);
    offset += p.attributes.position.count;
    p.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normOut, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colOut, 3));
  return merged;
}

let cachedGooseGeom = null;
let sharedGooseMat = null;
function buildSwimmingGooseMesh(_whiteMat, _billMat, _palmMat, scale = 1) {
  // 「白毛浮绿水，红掌拨清波」宋画曲项白鹅（合并为单网格顶点着色几何，大幅降低数百次绘制调用！）
  if (!cachedGooseGeom) {
    const parts = [];
    const pushPart = (geom, r, g, b) => {
      const nonIdx = geom.index ? geom.toNonIndexed() : geom;
      const cnt = nonIdx.attributes.position.count;
      const cols = new Float32Array(cnt * 3);
      for (let i = 0; i < cnt; i++) {
        cols[i * 3] = r; cols[i * 3 + 1] = g; cols[i * 3 + 2] = b;
      }
      nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      parts.push(nonIdx);
    };
    const body = new THREE.SphereGeometry(0.24, 9, 7);
    body.scale(0.84, 0.72, 1.42); body.translate(0, 0.07, 0);
    pushPart(body, 0.96, 0.95, 0.91);

    const tail = new THREE.ConeGeometry(0.11, 0.24, 6);
    tail.rotateX(-Math.PI * 0.36); tail.translate(0, 0.14, -0.32);
    pushPart(tail, 0.94, 0.93, 0.89);

    const neck1 = new THREE.CylinderGeometry(0.052, 0.075, 0.22, 7);
    neck1.rotateX(0.28); neck1.translate(0, 0.20, 0.24);
    pushPart(neck1, 0.96, 0.95, 0.91);

    const neck2 = new THREE.CylinderGeometry(0.044, 0.052, 0.22, 7);
    neck2.rotateX(-0.16); neck2.translate(0, 0.38, 0.27);
    pushPart(neck2, 0.97, 0.96, 0.92);

    const head = new THREE.SphereGeometry(0.062, 8, 6);
    head.scale(0.88, 0.92, 1.22); head.translate(0, 0.50, 0.26);
    pushPart(head, 0.97, 0.96, 0.92);

    const knob = new THREE.SphereGeometry(0.028, 6, 5);
    knob.translate(0, 0.545, 0.32);
    pushPart(knob, 0.85, 0.42, 0.16);

    const bill = new THREE.ConeGeometry(0.032, 0.11, 6);
    bill.rotateX(Math.PI * 0.52); bill.translate(0, 0.495, 0.37);
    pushPart(bill, 0.85, 0.42, 0.16);

    for (const sx of [-0.11, 0.11]) {
      const paddle = new THREE.BoxGeometry(0.08, 0.02, 0.11);
      paddle.translate(sx, -0.02, -0.08);
      pushPart(paddle, 0.78, 0.29, 0.22);
    }
    cachedGooseGeom = mergeGeometries(parts, false);
    parts.forEach(p => p.dispose());
  }
  if (!sharedGooseMat) {
    sharedGooseMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });
  }
  const gooseMesh = new THREE.Mesh(cachedGooseGeom, sharedGooseMat);
  gooseMesh.scale.setScalar(scale);
  gooseMesh.castShadow = false;
  gooseMesh.receiveShadow = true;
  return gooseMesh;
}

// ============================================================================
// 主入口：createSongVignettes — 全卷十大北宋风物小景系统
// ============================================================================
export function createSongVignettes({
  root,
  mats,
  plains = [],
  islandSurfaces = [],
  buildings = [],
  roads = [],
  groundAt,
  detailScale = 1,
  builders: { box, beam, roof },
}) {
  const dynamic = [];
  const vignetteTime = uniform(0);

  const peachBlossomPlacements = [];
  const sophoraCanopyPlacements = [];
  const fallenPetalPlacements = [];
  const lotusPadPlacements = [];
  const lotusFlowerPlacements = [];
  const lotusBudPlacements = [];
  const bannerPlacements = [];
  const chickenPlacements = [];
  const dogPlacements = [];
  const catPlacements = [];
  const goatPlacements = [];
  const egretPlacements = [];
  const mallardPlacements = [];
  const deerPlacements = [];
  const koiPlacements = [];
  const butterflyPlacements = [];
  const dragonflyPlacements = [];
  const turtlePlacements = [];
  const bambooWaterwheels = [];
  const donkeyMills = [];
  const gooseFlocks = [];
  const pastoralStrollers = [];

  // 空间避让辅助：避开既有房屋与道路中心线，保证所有点景稳立平实干岸且不挡路穿墙（空间网格 O(1) 查询）
  const VCELL = 24;
  const vKey = (cx, cz) => cx * 65536 + cz;
  const buildingPtGrid = new Map();
  for (const b of buildings) {
    const bx = b.group.position.x, bz = b.group.position.z;
    const k = vKey(Math.floor(bx / VCELL), Math.floor(bz / VCELL));
    let bucket = buildingPtGrid.get(k);
    if (!bucket) { bucket = []; buildingPtGrid.set(k, bucket); }
    bucket.push([bx, bz]);
  }
  const roadPtGrid = new Map();
  for (const r of roads) {
    const s = r.samples || [];
    for (let i = 0; i < s.length; i += 3) {
      const p = s[i];
      const k = vKey(Math.floor(p[0] / VCELL), Math.floor(p[2] / VCELL));
      let bucket = roadPtGrid.get(k);
      if (!bucket) { bucket = []; roadPtGrid.set(k, bucket); }
      bucket.push([p[0], p[2]]);
    }
  }
  const hasPointNear = (grid, x, z, minDist) => {
    const rSq = minDist * minDist;
    const span = Math.ceil(minDist / VCELL);
    const cx0 = Math.floor(x / VCELL), cz0 = Math.floor(z / VCELL);
    for (let dx = -span; dx <= span; dx++) {
      for (let dz = -span; dz <= span; dz++) {
        const bucket = grid.get(vKey(cx0 + dx, cz0 + dz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const ddx = bucket[i][0] - x, ddz = bucket[i][1] - z;
          if (ddx * ddx + ddz * ddz < rSq) return true;
        }
      }
    }
    return false;
  };
  const isNearBuilding = (x, z, minDist = 4.8) =>
    hasPointNear(buildingPtGrid, x, z, minDist) ||
    Boolean(groundAt.collisionGuard?.pointInObstacle(x, z, minDist, 'all')) ||
    Boolean(groundAt.isInPavedZone?.(x, z, Math.min(2.2, minDist * 0.5)));
  const isNearRoad = (x, z, minDist = 2.8) =>
    hasPointNear(roadPtGrid, x, z, minDist) ||
    Boolean(groundAt.collisionGuard?.pointNearRoad(x, z, Math.max(0.8, minDist - 1.0)));
  const isFlatDrySpot = (x, z, radius = 2.2, minY = 0.95, maxSlope = 0.75) => {
    const c = groundAt(x, z);
    if (c < minY || c > 65) return false;
    let lo = c, hi = c;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      const h = groundAt(x + Math.cos(a) * radius, z + Math.sin(a) * radius);
      if (h < minY * 0.85) return false;
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return hi - lo <= maxSlope;
  };
  const isCalmWater = (x, z, radius = 3.2, maxG = -0.14) => {
    const c = groundAt(x, z);
    if (c > maxG || c < -8.5) return false;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      if (groundAt(x + Math.cos(a) * radius, z + Math.sin(a) * radius) > maxG + 0.06) return false;
    }
    return true;
  };

  // 古画矿物颜料材质（合并进 root，零额外 Draw Call）
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a382c, roughness: 0.93 });
  const jarClayMat = new THREE.MeshStandardMaterial({ color: 0x6e4736, roughness: 0.82 });
  const jarSealMat = new THREE.MeshStandardMaterial({ color: 0xa63c32, roughness: 0.88 });
  const grainGoldMat = new THREE.MeshStandardMaterial({ color: 0xd4ad52, roughness: 0.92 });
  const jujubeRedMat = new THREE.MeshStandardMaterial({ color: 0xb04838, roughness: 0.88 });
  const teaJadeMat = new THREE.MeshStandardMaterial({ color: 0x547c48, roughness: 0.90 });
  const indigoClothMat = new THREE.MeshStandardMaterial({ color: 0x33536b, roughness: 0.88, side: THREE.DoubleSide });
  const celadonClothMat = new THREE.MeshStandardMaterial({ color: 0x6f968d, roughness: 0.86, side: THREE.DoubleSide });
  const silkIvoryMat = new THREE.MeshStandardMaterial({ color: 0xe3dbc4, roughness: 0.88, side: THREE.DoubleSide });
  const hempNetMat = new THREE.MeshStandardMaterial({ color: 0xc4b792, roughness: 0.94, transparent: true, opacity: 0.62, side: THREE.DoubleSide });
  hempNetMat.userData.noCastShadow = true;
  const gooseWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf3efe2, roughness: 0.80 });
  const gooseBillMat = new THREE.MeshStandardMaterial({ color: 0xd86b28, roughness: 0.72 });
  const goosePalmMat = new THREE.MeshStandardMaterial({ color: 0xc84b38, roughness: 0.82 });
  const flumeWaterMat = new THREE.MeshStandardMaterial({ color: 0x6ea8ad, roughness: 0.24, metalness: 0.08 });

  // --------------------------------------------------------------------------
  // 小景构建器 A：绯粉春岸山桃树（虬曲乌木枝干 + 点叶簇花树冠实例 + 落英花瓣）
  // --------------------------------------------------------------------------
  const PEACH_TONES = [0xffffff, 0xfff4f5, 0xfdebed, 0xfff8f3];
  const addPeachBlossomTree = (x, z, scale = 1, seed = 1) => {
    const gy = groundAt(x, z);
    if (gy < 0.88 || isNearBuilding(x, z, 3.6) || isNearRoad(x, z, 2.2)) return false;
    const leanX = (hash(seed, 1) - 0.5) * 0.42 * scale;
    const leanZ = (hash(seed, 2) - 0.5) * 0.42 * scale;
    const trunkTop = [x + leanX, gy + 1.85 * scale, z + leanZ];
    beam(root, [x, gy - 0.08, z], trunkTop, 0.115 * scale, barkMat, 6);

    // 三至四条斜逸虬枝 + 层叠点叶簇花团
    const boughCount = 4;
    for (let b = 0; b < boughCount; b++) {
      const bYaw = (b / boughCount) * TAU + hash(seed, b + 5) * 0.8;
      const reach = (0.95 + hash(seed, b + 11) * 0.55) * scale;
      const tipX = trunkTop[0] + Math.cos(bYaw) * reach;
      const tipY = trunkTop[1] + (0.65 + hash(seed, b + 17) * 0.48) * scale;
      const tipZ = trunkTop[2] + Math.sin(bYaw) * reach;
      beam(root, trunkTop, [tipX, tipY, tipZ], 0.058 * scale, barkMat, 5);

      const hex = PEACH_TONES[(Math.abs(Math.round(seed)) + b) % PEACH_TONES.length];
      peachBlossomPlacements.push([
        tipX, tipY + 0.14 * scale, tipZ,
        (0.82 + hash(seed, b + 23) * 0.28) * scale,
        (0.56 + hash(seed, b + 29) * 0.18) * scale,
        bYaw, hex,
      ]);
      // 副花簇烘托宋画云霞感
      peachBlossomPlacements.push([
        (trunkTop[0] + tipX) * 0.5, tipY - 0.10 * scale, (trunkTop[2] + tipZ) * 0.5,
        0.64 * scale, 0.46 * scale, bYaw + 1.1,
        PEACH_TONES[(Math.abs(Math.round(seed)) + b + 1) % PEACH_TONES.length],
      ]);
    }
    peachBlossomPlacements.push([
      trunkTop[0], trunkTop[1] + 0.92 * scale, trunkTop[2],
      0.94 * scale, 0.62 * scale, seed, PEACH_TONES[Math.abs(Math.round(seed)) % PEACH_TONES.length],
    ]);

    // 树下落英缤纷花瓣点缀
    for (let p = 0; p < 7; p++) {
      const pa = hash(seed + p, 41) * TAU;
      const pr = (0.45 + hash(seed + p, 47) * 1.85) * scale;
      const px = x + Math.cos(pa) * pr, pz = z + Math.sin(pa) * pr;
      const py = groundAt(px, pz);
      if (py > 0.75) fallenPetalPlacements.push([px, py + 0.03, pz, 0.16 + hash(p, seed) * 0.12, pa]);
    }
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 B：「水村山郭酒旗风」野渡茶肆酒寮 + 迎风飘拂青白酒旗
  // --------------------------------------------------------------------------
  const addWaysideWineTavern = (x, z, yaw = 0, seed = 1) => {
    if (!isFlatDrySpot(x, z, 3.0, 1.0, 0.72) || isNearBuilding(x, z, 5.8) || isNearRoad(x, z, 3.1)) return false;
    const gy = groundAt(x, z);
    const stall = new THREE.Group();
    stall.position.set(x, gy, z);
    stall.rotation.y = yaw;
    root.add(stall);

    const timber = mats.timber ?? mats.wood;
    // 敞轩茅草茶酒棚（四柱竹木梁架 + 厚黄茅草顶 + 酒柜酒坛 + 户外茶桌歇脚客）
    box(stall, [3.6, 0.18, 3.0], [0, 0.09, 0], mats.rock);
    for (const px of [-1.52, 1.52]) for (const pz of [-1.22, 1.22]) {
      beam(stall, [px, 0.15, pz], [px, 2.28, pz], 0.078, timber, 6);
    }
    box(stall, [3.2, 0.82, 0.56], [0, 0.52, -0.88], mats.wood); // 酒肆柜台
    box(stall, [3.32, 0.07, 0.68], [0, 0.95, -0.88], mats.woodLight);
    roof(stall, 4.5, 3.9, 1.08, [0, 2.26, 0], mats, mats.thatch, mats.mudWall ?? mats.sand);

    // 红泥封口宋代酒坛堆（柜台旁与台面）
    for (const [jx, jy, jz, js] of [[-1.12, 1.18, -0.88, 0.9], [-0.74, 1.16, -0.86, 0.82], [1.28, 0.44, -0.78, 1.12], [1.62, 0.42, -0.42, 1.0]]) {
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.20 * js, 8, 6), jarClayMat);
      belly.scale.set(1, 1.22, 1);
      belly.position.set(jx, jy, jz);
      stall.add(belly);
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * js, 0.09 * js, 0.08 * js, 7), jarSealMat);
      seal.position.set(jx, jy + 0.24 * js, jz);
      stall.add(seal);
    }

    // 棚外竹木茶桌、条凳与青瓷茶盏
    box(stall, [1.06, 0.07, 0.78], [-0.35, 0.68, 1.95], mats.woodLight);
    for (const tx of [-0.78, 0.08]) for (const tz of [1.65, 2.25]) {
      beam(stall, [tx, 0.02, tz], [tx, 0.68, tz], 0.04, timber, 5);
    }
    for (const bz of [1.38, 2.52]) {
      box(stall, [0.96, 0.055, 0.24], [-0.35, 0.42, bz], mats.wood);
      beam(stall, [-0.72, 0.02, bz], [-0.72, 0.42, bz], 0.032, timber, 5);
      beam(stall, [0.02, 0.02, bz], [0.02, 0.42, bz], 0.032, timber, 5);
    }
    // 对饮歇脚茶客与店主人（茶肆掌柜不挑担）
    const host = buildSongFigure({ role: 'vendor', carrying: false, hat: false, scale: 1.0, seed: seed + 3 });
    host.position.set(0.35, 0.18, -0.35);
    stall.add(host);
    const guest = buildSongFigure({ role: 'scholar', hat: false, scale: 1.02, seed: seed + 9 });
    guest.position.set(0.55, 0.02, 2.02);
    guest.rotation.y = -Math.PI * 0.5;
    stall.add(guest);

    // 高耸青竹酒旗望竿（5.2m）+ 悬挑横竹竿 + 迎风飘拂青白望子招幌
    const poleLocalX = 2.15, poleLocalZ = 1.55;
    beam(stall, [poleLocalX, -0.05, poleLocalZ], [poleLocalX, 5.25, poleLocalZ], 0.052, mats.reed, 6);
    beam(stall, [poleLocalX - 0.15, 5.12, poleLocalZ], [poleLocalX + 1.68, 5.12, poleLocalZ], 0.032, mats.woodLight, 5);
    // 计算旗面在世界空间的悬挂起点与朝向
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const bx = x + (poleLocalX + 0.06) * cy + poleLocalZ * sy;
    const bz = z - (poleLocalX + 0.06) * sy + poleLocalZ * cy;
    bannerPlacements.push([bx, gy + 5.08, bz, yaw]);
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 C：农家五彩晒秋圆竹匾架 & 江南草木染青蓝晒布架
  // --------------------------------------------------------------------------
  const addHarvestDryingRack = (x, z, yaw = 0, seed = 1) => {
    if (!isFlatDrySpot(x, z, 2.2, 0.95, 0.72) || isNearBuilding(x, z, 4.2) || isNearRoad(x, z, 2.6)) return false;
    const gy = groundAt(x, z);
    const grp = new THREE.Group();
    grp.position.set(x, gy, z);
    grp.rotation.y = yaw;
    root.add(grp);
    const timber = mats.timber ?? mats.wood;

    // 竹木斜晒台架 + 四面圆竹匾（盛满金黄稻谷、朱红晒枣/辣椒、翠绿新茶）
    for (const sx of [-1.65, 0, 1.65]) {
      beam(grp, [sx, 0, -0.58], [sx, 0.96, -0.58], 0.045, timber, 5);
      beam(grp, [sx, 0, 0.58], [sx, 0.64, 0.58], 0.045, timber, 5);
      beam(grp, [sx, 0.94, -0.62], [sx, 0.62, 0.62], 0.038, mats.woodLight, 5);
    }
    beam(grp, [-1.75, 0.88, -0.36], [1.75, 0.88, -0.36], 0.034, mats.woodLight, 5);
    beam(grp, [-1.75, 0.68, 0.36], [1.75, 0.68, 0.36], 0.034, mats.woodLight, 5);

    const traySpecs = [
      [-1.12, 0.83, -0.02, grainGoldMat],
      [0.0, 0.83, 0.02, jujubeRedMat],
      [1.12, 0.83, -0.02, (seed % 2 === 0) ? grainGoldMat : teaJadeMat],
    ];
    for (const [tx, ty, tz, cropMat] of traySpecs) {
      const trayRim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.48, 0.07, 12), mats.woodLight);
      trayRim.position.set(tx, ty, tz);
      trayRim.rotation.x = 0.24;
      grp.add(trayRim);
      const cropHeap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.14, 11), cropMat);
      cropHeap.position.set(tx, ty + 0.06, tz + 0.01);
      cropHeap.rotation.x = 0.24;
      grp.add(cropHeap);
    }
    // 架旁散群啄米农家芦花鸡/公鸡
    for (let c = 0; c < 4; c++) {
      const ca = hash(seed + c, 19) * TAU;
      const cr = 1.15 + hash(seed + c, 23) * 1.45;
      const cx = x + Math.cos(ca) * cr, cz = z + Math.sin(ca) * cr;
      const cy = groundAt(cx, cz);
      if (cy > 0.85) chickenPlacements.push([cx, cy, cz, 0.88 + (c % 2) * 0.18, ca + 1.2, c]);
    }
    return true;
  };

  const addIndigoDyeRack = (x, z, yaw = 0, seed = 1) => {
    if (!isFlatDrySpot(x, z, 2.2, 0.95, 0.72) || isNearBuilding(x, z, 4.4) || isNearRoad(x, z, 2.6)) return false;
    const gy = groundAt(x, z);
    const grp = new THREE.Group();
    grp.position.set(x, gy, z);
    grp.rotation.y = yaw;
    root.add(grp);
    const timber = mats.timber ?? mats.wood;

    // 高低双层竹木晒布架 + 自然悬垂弧面靛蓝/天青/素绢布匹
    for (const sx of [-1.75, 1.75]) for (const sz of [-0.62, 0.62]) {
      beam(grp, [sx, 0, sz], [sx, sz < 0 ? 2.55 : 2.18, sz], 0.052, timber, 6);
    }
    beam(grp, [-1.88, 2.52, -0.62], [1.88, 2.52, -0.62], 0.038, mats.reed, 6);
    beam(grp, [-1.88, 2.15, 0.62], [1.88, 2.15, 0.62], 0.038, mats.reed, 6);

    const boltMats = [indigoClothMat, silkIvoryMat, celadonClothMat];
    for (let b = 0; b < 3; b++) {
      const bx = (b - 1) * 1.05;
      const clothMat = boltMats[(b + Math.abs(Math.round(seed))) % boltMats.length];
      // 悬垂长布幅（前后两垂幅越过顶竿）
      const drapeFront = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.65, 1, 5), clothMat);
      const posAttr = drapeFront.geometry.attributes.position;
      for (let k = 0; k < posAttr.count; k++) {
        const py = posAttr.getY(k); // +0.825 .. -0.825
        const t = (0.825 - py) / 1.65;
        posAttr.setZ(k, Math.sin(t * Math.PI) * 0.16);
      }
      drapeFront.geometry.computeVertexNormals();
      drapeFront.position.set(bx, b % 2 === 0 ? 1.66 : 1.32, b % 2 === 0 ? -0.58 : 0.64);
      grp.add(drapeFront);
    }
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 D：苍松石案·高士抚琴对弈台（观景矶头清雅人文点景）
  // --------------------------------------------------------------------------
  const addScholarStoneTableScene = (x, z, yaw = 0, seed = 1) => {
    if (!isFlatDrySpot(x, z, 2.4, 1.1, 0.72) || isNearBuilding(x, z, 4.8) || isNearRoad(x, z, 2.8)) return false;
    const gy = groundAt(x, z);
    const grp = new THREE.Group();
    grp.position.set(x, gy, z);
    grp.rotation.y = yaw;
    root.add(grp);

    // 青绿天然石案 + 双石鼓凳 + 焦尾古琴/楸枰棋盘
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.64, 7), mats.jadeRock);
    pedestal.position.set(0, 0.32, 0);
    grp.add(pedestal);
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.72, 0.13, 9), mats.blueRock);
    slab.scale.set(1.18, 1, 0.84);
    slab.position.set(0, 0.68, 0);
    grp.add(slab);
    // 案上焦尾古琴与博山香炉
    box(grp, [0.86, 0.045, 0.22], [0, 0.77, -0.04], mats.darkWood);
    const censer = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 6), celadonClothMat);
    censer.position.set(0.32, 0.79, 0.18);
    grp.add(censer);

    for (const sx of [-0.95, 0.95]) {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 8), mats.rock);
      stool.position.set(sx, 0.21, 0);
      grp.add(stool);
    }
    // 两位宽袍高士临案清谈论道
    const s1 = buildSongFigure({ role: 'scholar', hat: false, scale: 1.05, seed: seed + 5 });
    s1.position.set(-1.18, 0, 0.12);
    s1.rotation.y = Math.PI * 0.48;
    grp.add(s1);
    const s2 = buildSongFigure({ role: 'scholar', hat: false, scale: 1.03, seed: seed + 13 });
    s2.position.set(1.18, 0, -0.08);
    s2.rotation.y = -Math.PI * 0.52;
    grp.add(s2);
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 E：渔浦临水晒网竹架 + 渡口八角青石经幢/指路石碣
  // --------------------------------------------------------------------------
  const addFishingNetRack = (x, z, yaw = 0) => {
    const gy = groundAt(x, z);
    if (gy < 0.55 || gy > 4.5 || isNearBuilding(x, z, 4.0) || isNearRoad(x, z, 2.4)) return false;
    const grp = new THREE.Group();
    grp.position.set(x, gy, z);
    grp.rotation.y = yaw;
    root.add(grp);
    for (const sx of [-2.1, 0, 2.1]) {
      beam(grp, [sx, -0.1, 0], [sx, 2.45, 0], 0.048, mats.reed, 5);
    }
    beam(grp, [-2.25, 2.38, 0], [2.25, 2.38, 0], 0.036, mats.woodLight, 5);
    for (const cx of [-1.05, 1.05]) {
      const net = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 1.68, 4, 4), hempNetMat);
      const pa = net.geometry.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const u = (pa.getX(i) + 0.99) / 1.98;
        const v = (0.84 - pa.getY(i)) / 1.68;
        pa.setY(i, pa.getY(i) - Math.sin(u * Math.PI) * 0.24 * v);
        pa.setZ(i, Math.sin(u * Math.PI) * 0.22 * Math.sin(v * Math.PI));
      }
      net.geometry.computeVertexNormals();
      net.castShadow = false;
      net.position.set(cx, 1.48, 0.04);
      grp.add(net);
    }
    // 架下竹编鱼篓
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.52, 8), mats.woodLight);
    basket.position.set(1.55, 0.26, 0.35);
    grp.add(basket);
    return true;
  };

  const addStoneSutraPillar = (x, z) => {
    if (!isFlatDrySpot(x, z, 1.5, 0.95, 0.65) || isNearBuilding(x, z, 4.0) || isNearRoad(x, z, 2.2)) return false;
    const gy = groundAt(x, z);
    const grp = new THREE.Group();
    grp.position.set(x, gy, z);
    root.add(grp);
    // 宋式八角青石经幢（须弥莲座 + 八棱幢身 + 重层石宝盖相轮）
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.42, 8), mats.rock);
    base.position.y = 0.21;
    grp.add(base);
    const lotus = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 0.26, 8), mats.jadeRock);
    lotus.position.y = 0.55;
    grp.add(lotus);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 1.65, 8), mats.rock);
    shaft.position.y = 1.48;
    grp.add(shaft);
    const eave1 = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.36, 8), mats.slate);
    eave1.position.y = 2.45;
    grp.add(eave1);
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.42, 8), mats.rock);
    tier.position.y = 2.78;
    grp.add(tier);
    const eave2 = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.32, 8), mats.slate);
    eave2.position.y = 3.10;
    grp.add(eave2);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mats.jadeRock);
    finial.position.y = 3.34;
    grp.add(finial);
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 F：浅湾十里荷塘（分叉叶脉碧荷浮叶 + 亭亭立叶 + 含苞荷箭 + 三层重瓣菡萏 + 鱼戏莲叶间 + 早有蜻蜓立上头 + 白鹅绿头鸭）
  // --------------------------------------------------------------------------
  const addLotusPatch = (wx, wz, radius = 9.5, seed = 1, withGeese = false) => {
    if (!isCalmWater(wx, wz, 2.2, -0.10)) return false;
    const padCount = Math.max(14, Math.round((22 + hash(seed, 3) * 16) * detailScale));
    let placedPads = 0;
    for (let i = 0; i < padCount; i++) {
      const ang = hash(seed, i * 3 + 7) * TAU;
      const dist = Math.pow(hash(seed, i * 5 + 11), 0.58) * radius;
      const px = wx + Math.cos(ang) * dist;
      const pz = wz + Math.sin(ang) * dist * 0.80;
      const wg = groundAt(px, pz);
      if (wg > -0.07 || wg < -5.2) continue;
      const emergent = i % 3 === 0;
      const py = emergent ? 0.14 + hash(seed + i, 19) * 0.24 : 0.026;
      const ps = 0.78 + hash(seed + i, 23) * 0.64;
      lotusPadPlacements.push([px, py, pz, ps, ang + i * 0.7, hash(i, seed)]);
      placedPads++;

      if (i % 4 === 1) {
        const fy = 0.18 + hash(seed + i, 31) * 0.28;
        lotusFlowerPlacements.push([px + 0.16, fy, pz - 0.11, 0.96 + hash(i, 37) * 0.38, ang * 1.7]);
      } else if (i % 4 === 3) {
        const by = 0.15 + hash(seed + i, 43) * 0.26;
        lotusBudPlacements.push([px - 0.14, by, pz + 0.13, 0.88 + hash(i, 47) * 0.32, ang * 2.1]);
        // 「小荷才露尖尖角，早有蜻蜓立上头」
        if (i % 8 === 3) {
          dragonflyPlacements.push([px - 0.14, by + 0.26, pz + 0.13, 1.05, ang * 1.9, i % 3]);
        }
      }
      // 「江南可采莲，莲叶何田田，鱼戏莲叶间」
      if (i % 5 === 2 && wg < -0.16) {
        koiPlacements.push([px + 0.28, -0.025, pz + 0.22, 0.82 + hash(i, 59) * 0.45, ang + 1.2, i % 4]);
      }
    }
    // 荷湾春江绿头野鸭对游
    if (placedPads >= 5 && seed % 2 === 1) {
      for (let d = 0; d < 3; d++) {
        const dx = wx + (d - 1) * 1.35 + (hash(seed, d + 81) - 0.5) * 0.9;
        const dz = wz - radius * 0.52 + d * 0.68;
        if (groundAt(dx, dz) < -0.15) {
          mallardPlacements.push([dx, 0.015, dz, 0.96 + (d % 2) * 0.12, 0.65 + d * 0.24]);
        }
      }
    }
    if (placedPads >= 6 && withGeese) {
      const gx = wx + (hash(seed, 61) - 0.5) * 4;
      const gz = wz + radius * 0.65;
      if (isCalmWater(gx, gz, 3.8, -0.18)) {
        const flockGroup = new THREE.Group();
        flockGroup.name = 'song-goose-flock';
        flockGroup.position.set(gx, 0.02, gz);
        root.add(flockGroup);
        const count = 4 + (Math.abs(Math.round(seed)) % 2);
        const members = [];
        for (let m = 0; m < count; m++) {
          const goose = buildSwimmingGooseMesh(gooseWhiteMat, gooseBillMat, goosePalmMat, m === 0 ? 1.08 : 0.92 + (m % 2) * 0.08);
          const ma = (m / count) * TAU;
          const mr = m === 0 ? 0.2 : 1.05 + (m % 3) * 0.55;
          goose.position.set(Math.cos(ma) * mr, 0, Math.sin(ma) * mr);
          goose.rotation.y = 0.4 + (m - 1) * 0.18;
          flockGroup.add(goose);
          members.push({ mesh: goose, phase: m * 1.3 });
        }
        gooseFlocks.push({
          group: flockGroup,
          members,
          originX: gx,
          originZ: gz,
          orbitR: 2.2,
          phase: hash(seed, 71) * TAU,
          speed: 0.22 + (Math.abs(Math.round(seed)) % 3) * 0.04,
        });
        dynamic.push(flockGroup);
      }
    }
    return placedPads > 0;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 G：宋式高架竹筒提水大筒车（2.86m 浸水巨轮 + 沉水青石礅立架 + 活水枧槽 + 飞瀑水珠 + 涟漪蓄池 + 流动引水石渠！）
  // --------------------------------------------------------------------------
  const chuteWaterMat = createWaterwheelStreamTSLMaterial({ timeUniform: vignetteTime, mode: 'chute', speed: 2.85, flowAxis: 'u', flowSign: 1, repeatAlong: 3.8 });
  const basinWaterMat = createWaterwheelStreamTSLMaterial({ timeUniform: vignetteTime, mode: 'basin', speed: 2.4, repeatAlong: 2.6 });
  const ditchWaterMat = createWaterwheelStreamTSLMaterial({ timeUniform: vignetteTime, mode: 'ditch', speed: 2.35, flowAxis: 'v', flowSign: 1, repeatAlong: 3.2 });
  const topPourMat = createWaterwheelStreamTSLMaterial({ timeUniform: vignetteTime, mode: 'cascade', speed: 3.2, repeatAlong: 3.0, pulseRate: 4.4 });
  const spoutCascadeMat = createWaterwheelStreamTSLMaterial({ timeUniform: vignetteTime, mode: 'cascade', speed: 3.9, repeatAlong: 3.6 });
  const scoopDripMat = createWaterwheelStreamTSLMaterial({ timeUniform: vignetteTime, mode: 'drip', speed: 3.1, repeatAlong: 4.5 });
  const basinSplashMat = createWaterwheelFoamRingTSLMaterial({ timeUniform: vignetteTime, isRiverChurn: false });
  const riverChurnMat = createWaterwheelFoamRingTSLMaterial({ timeUniform: vignetteTime, isRiverChurn: true });
  const splashDropMat = new THREE.MeshBasicMaterial({
    color: 0xe6f8f5,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  splashDropMat.userData.noCastShadow = true;
  splashDropMat.userData.noConsolidate = true;
  const sharedDropGeo = new THREE.SphereGeometry(0.055, 6, 5);

  const addRiverBambooWaterwheel = (bankX, bankZ, waterX, waterZ, seed = 1) => {
    const bankG = groundAt(bankX, bankZ);
    const waterG = groundAt(waterX, waterZ);
    if (bankG < 0.72 || bankG > 5.2 || waterG > -0.22) return false;
    const dx = waterX - bankX, dz = waterZ - bankZ;
    const d = Math.hypot(dx, dz) || 1;
    const toWaterX = dx / d, toWaterZ = dz / d;
    const alongX = -toWaterZ, alongZ = toWaterX;
    const wheelX = bankX + toWaterX * (d * 0.68);
    const wheelZ = bankZ + toWaterZ * (d * 0.68);
    const wheelBedG = groundAt(wheelX, wheelZ);
    if (wheelBedG > -0.18) return false;

    const timber = mats.timber ?? mats.darkWood;
    const stone = mats.stone ?? mats.stoneDark ?? mats.cliff ?? timber;
    const radius = 2.86;
    // 轮轴压低至 2.12m -> 轮底深入水面下 0.74m，真正破水汲水旋转而非悬空干转！
    const hubY = 2.12;
    const pierFootY = Math.min(-3.6, wheelBedG - 1.6);

    // 水中双 A 字重木立架 + 水面沉水青石礅墩基础 + 水平拉枋与剪刀斜撑（绝不截断浮空！）
    for (const side of [-1.06, 1.06]) {
      const px = wheelX + alongX * side, pz = wheelZ + alongZ * side;
      for (const legS of [-1.05, 1.05]) {
        const fx = px + toWaterX * legS, fz = pz + toWaterZ * legS;
        beam(root, [fx, pierFootY, fz], [px, hubY + 0.24, pz], 0.115, timber, 7);
        // 水线青石桩礅基础（深插河床至水面 +0.26m，视觉扎实落地！）
        box(root, [0.46, Math.max(1.8, 0.30 - pierFootY), 0.46], [fx, (0.30 + pierFootY) * 0.5, fz], stone);
      }
      beam(root, [px - toWaterX * 0.78, 0.52, pz - toWaterZ * 0.78], [px + toWaterX * 0.78, 0.52, pz + toWaterZ * 0.78], 0.082, timber, 6);
      beam(root, [px - toWaterX * 0.44, 1.38, pz - toWaterZ * 0.44], [px + toWaterX * 0.44, 1.38, pz + toWaterZ * 0.44], 0.070, timber, 6);
    }
    // 轮轴两端横木枕梁
    beam(root, [wheelX - alongX * 1.18, hubY - 0.12, wheelZ - alongZ * 1.18], [wheelX + alongX * 1.18, hubY - 0.12, wheelZ + alongZ * 1.18], 0.085, timber, 6);

    const landAnchorX = bankX - toWaterX * 2.05;
    const landAnchorZ = bankZ - toWaterZ * 2.05;
    const landAnchorG = Math.max(bankG, groundAt(landAnchorX, landAnchorZ));
    const startX = wheelX - toWaterX * 0.36, startZ = wheelZ - toWaterZ * 0.36;
    const startY = hubY + radius - 0.32;
    const endY = Math.min(startY - 0.36, Math.max(landAnchorG + 1.12, hubY + 1.15));
    const flumeHoriz = Math.hypot(landAnchorX - startX, landAnchorZ - startZ);
    const flumeLen = Math.hypot(flumeHoriz, startY - endY) + 0.55;
    const flumeMidX = (startX + landAnchorX) * 0.5;
    const flumeMidY = (startY + endY) * 0.5;
    const flumeMidZ = (startZ + landAnchorZ) * 0.5;

    const flumeGrp = new THREE.Group();
    flumeGrp.position.set(flumeMidX, flumeMidY, flumeMidZ);
    flumeGrp.rotation.y = Math.atan2(toWaterZ, -toWaterX);
    flumeGrp.rotation.z = -Math.atan2(startY - endY, Math.max(0.5, flumeHoriz));
    root.add(flumeGrp);
    box(flumeGrp, [flumeLen, 0.10, 0.58], [0, 0, 0], mats.woodLight);
    box(flumeGrp, [flumeLen, 0.28, 0.075], [0, 0.14, -0.26], mats.wood);
    box(flumeGrp, [flumeLen, 0.28, 0.075], [0, 0.14, 0.26], mats.wood);
    // 槽内深碧底层 + 高细分 TSL 顺坡奔流活水面（uv.x=0 筒车端 -> uv.x=1 槽口端，水纹与白沫沿槽疾流而下！）
    box(flumeGrp, [flumeLen - 0.16, 0.045, 0.42], [0, 0.068, 0], flumeWaterMat);
    const chuteWater = new THREE.Mesh(new THREE.PlaneGeometry(flumeLen - 0.08, 0.43, 24, 4), chuteWaterMat);
    chuteWater.rotation.x = -Math.PI * 0.5;
    chuteWater.position.set(0.02, 0.118, 0);
    chuteWater.castShadow = false;
    chuteWater.receiveShadow = true;
    flumeGrp.add(chuteWater);
    dynamic.push(chuteWater);

    // 岸畔扎实落地的「青石蓄水承水池 + 石砌引水灌溉水渠」（蓄池动态同心涟漪 + 石渠活水长流！）
    const basinGrp = new THREE.Group();
    basinGrp.position.set(landAnchorX, landAnchorG, landAnchorZ);
    basinGrp.rotation.y = Math.atan2(alongX, alongZ);
    root.add(basinGrp);
    // 沉地石基座 + 四周青石池帮 + 动态同心涟漪蓄水面
    box(basinGrp, [1.85, 0.95, 1.85], [0, -0.26, 0], stone);
    box(basinGrp, [1.56, 0.10, 1.56], [0, 0.25, 0], flumeWaterMat);
    const basinWater = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.56, 12, 12), basinWaterMat);
    basinWater.rotation.x = -Math.PI * 0.5;
    basinWater.position.set(0, 0.345, 0);
    basinWater.castShadow = false;
    basinWater.receiveShadow = true;
    basinGrp.add(basinWater);
    dynamic.push(basinWater);
    box(basinGrp, [1.85, 0.44, 0.22], [0, 0.22, -0.82], stone);
    box(basinGrp, [1.85, 0.44, 0.22], [0, 0.22, 0.82], stone);
    box(basinGrp, [0.22, 0.44, 1.44], [-0.82, 0.22, 0], stone);
    box(basinGrp, [0.22, 0.44, 1.44], [0.82, 0.22, 0], stone);
    // 向岸内延伸 2.6m 的青石引水灌溉浅渠（uv.y=0 池口 -> uv.y=1 渠尾，溪流潺潺流出！）
    box(basinGrp, [0.92, 0.52, 2.6], [0, -0.10, -2.05], stone);
    box(basinGrp, [0.54, 0.08, 2.55], [0, 0.16, -2.05], flumeWaterMat);
    const ditchWater = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 2.56, 4, 16), ditchWaterMat);
    ditchWater.rotation.x = -Math.PI * 0.5;
    ditchWater.position.set(0, 0.228, -2.05);
    ditchWater.castShadow = false;
    ditchWater.receiveShadow = true;
    basinGrp.add(ditchWater);
    dynamic.push(ditchWater);
    box(basinGrp, [0.16, 0.28, 2.6], [-0.38, 0.14, -2.05], stone);
    box(basinGrp, [0.16, 0.28, 2.6], [0.38, 0.14, -2.05], stone);

    // 竹筒车顶倾泻入槽脉冲水瀑 + 槽口飞瀑直落双层流动水柱（细柔自然，零生硬白团！）
    const basinWaterY = landAnchorG + 0.35;
    const pourCurtain = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.16, 0.52, 12, 6, true), topPourMat);
    pourCurtain.castShadow = false;
    pourCurtain.position.set(startX, startY + 0.14, startZ);
    root.add(pourCurtain);
    dynamic.push(pourCurtain);

    const dropH = Math.max(0.46, endY - basinWaterY + 0.06);
    const tailPour = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.175, dropH, 12, 8, true), spoutCascadeMat);
    tailPour.castShadow = false;
    tailPour.position.set(landAnchorX, basinWaterY + dropH * 0.5 - 0.02, landAnchorZ);
    root.add(tailPour);
    dynamic.push(tailPour);

    // 内层浓白高速跌水芯柱（增强槽口飞瀑垂直坠落动势！）
    const tailCore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.092, dropH * 0.98, 10, 6, true), topPourMat);
    tailCore.castShadow = false;
    tailCore.position.set(landAnchorX, basinWaterY + dropH * 0.49 - 0.02, landAnchorZ);
    root.add(tailCore);
    dynamic.push(tailCore);

    // 筒车上升半圆轻盈滴水细帘（模拟竹筒离水上升沿途零星滴水回江，轻透不挡辐条！）
    const dripArcA = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.95, 8, 5, true), scoopDripMat);
    dripArcA.castShadow = false;
    dripArcA.position.set(wheelX - toWaterX * 1.65, hubY + 0.48, wheelZ - toWaterZ * 1.65);
    root.add(dripArcA);
    dynamic.push(dripArcA);

    const dripArcB = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.65, 8, 5, true), scoopDripMat);
    dripArcB.castShadow = false;
    dripArcB.position.set(wheelX + toWaterX * 1.55, hubY + 0.30, wheelZ + toWaterZ * 1.55);
    root.add(dripArcB);
    dynamic.push(dripArcB);

    // 蓄水池落水沸腾飞沫环 & 水轮入水破浪激花垫（TSL 同心扩散白沫，零生硬多边形硬边！）
    const basinSplash = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), basinSplashMat);
    basinSplash.rotation.x = -Math.PI * 0.5;
    basinSplash.position.set(landAnchorX, basinWaterY + 0.025, landAnchorZ);
    root.add(basinSplash);
    dynamic.push(basinSplash);

    const wheelChurn = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), riverChurnMat);
    wheelChurn.rotation.x = -Math.PI * 0.5;
    wheelChurn.rotation.z = -Math.atan2(alongX, alongZ);
    wheelChurn.position.set(wheelX, 0.05, wheelZ);
    root.add(wheelChurn);
    dynamic.push(wheelChurn);

    // 槽口入池与筒车入槽处飞溅跳动水珠（轻量化 InstancedMesh 14 颗抛物线水珠，每帧律动飞溅！）
    const DROPLET_COUNT = 14;
    const dropletsMesh = new THREE.InstancedMesh(sharedDropGeo, splashDropMat, DROPLET_COUNT);
    dropletsMesh.name = 'waterwheel-splash-droplets';
    dropletsMesh.castShadow = false;
    dropletsMesh.receiveShadow = false;
    dropletsMesh.frustumCulled = false;
    root.add(dropletsMesh);
    dynamic.push(dropletsMesh);
    const dropletSeeds = [];
    for (let di = 0; di < DROPLET_COUNT; di++) {
      const isTop = di >= 9;
      dropletSeeds.push({
        isTop,
        angle: (di / (isTop ? 5 : 9)) * TAU + hash(seed, di + 71) * 0.9,
        radius: isTop ? (0.14 + hash(seed, di + 83) * 0.22) : (0.16 + hash(seed, di + 83) * 0.36),
        peakH: isTop ? (0.20 + hash(seed, di + 97) * 0.24) : (0.26 + hash(seed, di + 97) * 0.34),
        speed: 1.55 + hash(seed, di + 109) * 0.95,
        phase: hash(seed, di + 127),
        scale: 0.65 + hash(seed, di + 139) * 0.65,
      });
    }

    // 水陆过渡双 A 字支枧木架（深扎河床/岸土 -2.6m，带横枕与底部石礅，零浮空截断！）
    for (const frac of [0.38, 0.72, 0.96]) {
      const tx = THREE.MathUtils.lerp(startX, landAnchorX, frac);
      const ty = THREE.MathUtils.lerp(startY, endY, frac) - 0.05;
      const tz = THREE.MathUtils.lerp(startZ, landAnchorZ, frac);
      const localG = groundAt(tx, tz);
      const baseG = Math.min(ty - 0.65, Math.min(localG - 0.65, localG < 0.15 ? -2.8 : localG - 0.65));
      beam(root, [tx + alongX * 0.50, baseG, tz + alongZ * 0.50], [tx + alongX * 0.22, ty, tz + alongZ * 0.22], 0.082, timber, 6);
      beam(root, [tx - alongX * 0.50, baseG, tz - alongZ * 0.50], [tx - alongX * 0.22, ty, tz - alongZ * 0.22], 0.082, timber, 6);
      beam(root, [tx - alongX * 0.44, ty - 0.04, tz - alongZ * 0.44], [tx + alongX * 0.44, ty - 0.04, tz + alongZ * 0.44], 0.072, timber, 6);
    }

    const holder = new THREE.Group();
    holder.name = 'river-bamboo-waterwheel';
    holder.position.set(wheelX, hubY, wheelZ);
    holder.rotation.y = Math.atan2(alongX, alongZ);
    root.add(holder);

    const spinner = new THREE.Group();
    holder.add(spinner);
    const reedGeoms = [], lightWoodGeoms = [], woodGeoms = [], timberGeoms = [];
    const addBaked = (arr, geom, m4) => {
      const g = (geom.index ? geom.toNonIndexed() : geom.clone()).applyMatrix4(m4);
      geom.dispose();
      arr.push(g);
    };
    const tmpObj = new THREE.Object3D();
    for (const sx of [-0.66, 0.66]) {
      tmpObj.position.set(sx, 0, 0);
      tmpObj.rotation.set(0, Math.PI * 0.5, 0);
      tmpObj.updateMatrix();
      addBaked(reedGeoms, new THREE.TorusGeometry(radius, 0.098, 9, 32), tmpObj.matrix);
      tmpObj.position.set(sx, 0, 0);
      tmpObj.rotation.set(0, Math.PI * 0.5, 0);
      tmpObj.updateMatrix();
      addBaked(lightWoodGeoms, new THREE.TorusGeometry(radius * 0.66, 0.056, 7, 26), tmpObj.matrix);
      tmpObj.position.set(sx, 0, 0);
      tmpObj.rotation.set(0, Math.PI * 0.5, 0);
      tmpObj.updateMatrix();
      addBaked(timberGeoms, new THREE.TorusGeometry(radius * 0.30, 0.052, 6, 18), tmpObj.matrix);
    }
    tmpObj.position.set(0, 0, 0);
    tmpObj.rotation.set(0, 0, Math.PI * 0.5);
    tmpObj.updateMatrix();
    addBaked(timberGeoms, new THREE.CylinderGeometry(0.17, 0.17, 2.38, 10), tmpObj.matrix);

    const spokeCount = 16;
    for (let k = 0; k < spokeCount; k++) {
      const a = (k / spokeCount) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const sx of [-0.64, 0.64]) {
        tmpObj.position.set(sx, 0, 0);
        tmpObj.rotation.set(a, 0, 0);
        tmpObj.updateMatrix();
        addBaked(lightWoodGeoms, new THREE.CylinderGeometry(0.036, 0.042, radius * 2, 6), tmpObj.matrix);
      }
      // 受水竹编刮板（推动轮子旋转）
      tmpObj.position.set(0, sa * radius, ca * radius);
      tmpObj.rotation.set(-a, 0, 0);
      tmpObj.updateMatrix();
      addBaked(woodGeoms, new THREE.BoxGeometry(1.30, 0.48, 0.062), tmpObj.matrix);

      // 斜绑青竹汲水长筒（王祯《农书》标准斜缚角度：入水舀满、升顶倾注入枧！）
      tmpObj.position.set(0, sa * (radius - 0.18), ca * (radius - 0.18));
      tmpObj.rotation.set(-a + 0.35, 0.28, Math.PI * 0.38);
      tmpObj.updateMatrix();
      addBaked(reedGeoms, new THREE.CylinderGeometry(0.088, 0.082, 1.18, 8), tmpObj.matrix);
    }
    for (const [arr, mat] of [[reedGeoms, mats.reed], [lightWoodGeoms, mats.woodLight], [woodGeoms, mats.wood], [timberGeoms, timber]]) {
      const merged = mergeGeometries(arr, false);
      arr.forEach(g => g.dispose());
      if (merged) {
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        spinner.add(m);
      }
    }
    bambooWaterwheels.push({
      holder,
      spinner,
      basinSplash,
      wheelChurn,
      dropletsMesh,
      dropletSeeds,
      basinOrigin: [landAnchorX, basinWaterY + 0.03, landAnchorZ],
      topOrigin: [startX, startY + 0.10, startZ],
      seed,
      speed: 0.26 + (seed % 3) * 0.045,
    });
    dynamic.push(holder);
    return true;
  };

  // 自动在岛屿或河湾周边探测水陆落差岸段架设大筒车
  const addAutoShoreTongche = (cx, cz, rx, rz, seed = 1) => {
    for (let step = 0; step < 20; step++) {
      const a = (step / 20) * TAU + seed * 0.37;
      const dirX = Math.cos(a), dirZ = Math.sin(a);
      const bx = cx + dirX * rx * 0.78, bz = cz + dirZ * rz * 0.78;
      const bg = groundAt(bx, bz);
      if (bg < 0.85 || bg > 3.8 || isNearBuilding(bx, bz, 6.0) || isNearRoad(bx, bz, 3.5)) continue;
      for (let dist = 7; dist <= 24; dist += 2.5) {
        const wx = bx + dirX * dist, wz = bz + dirZ * dist;
        if (groundAt(wx, wz) < -0.28 && groundAt(bx + dirX * (dist * 0.68), bz + dirZ * (dist * 0.68)) < -0.20) {
          if (addRiverBambooWaterwheel(bx, bz, wx, wz, seed)) return true;
          break;
        }
      }
    }
    return false;
  };

  const addDragonSpinePump = (x, z, yaw = 0, seed = 1) => {
    const gy = groundAt(x, z);
    if (gy < 0.88 || gy > 4.2 || isNearBuilding(x, z, 4.2)) return false;
    const grp = new THREE.Group();
    grp.position.set(x, gy, z);
    grp.rotation.y = yaw;
    root.add(grp);
    const timber = mats.timber ?? mats.wood;
    // 《耕织图》斜置木槽龙骨水车 + 链条刮水龙骨叶片 + 拨轮齿轮轴 + 扶手踏架 + 扶横木踏车农夫
    const trough = box(grp, [0.42, 0.24, 3.45], [0, 0.62, 0], mats.wood);
    trough.rotation.x = 0.28;
    for (let p = -4; p <= 4; p++) {
      const paddle = box(grp, [0.32, 0.16, 0.045], [0, 0.70 - p * 0.09, p * 0.32], mats.woodLight);
      paddle.rotation.x = 0.28;
    }
    const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 8), timber);
    sprocket.rotation.z = Math.PI * 0.5;
    sprocket.position.set(0, 1.02, -0.62);
    grp.add(sprocket);
    for (const sx of [-0.56, 0.56]) {
      beam(grp, [sx, -0.08, -0.62], [sx, 1.62, -0.62], 0.050, timber, 5);
      beam(grp, [sx, -0.08, 0.78], [sx, 1.38, 0.78], 0.050, timber, 5);
    }
    beam(grp, [-0.66, 1.58, -0.62], [0.66, 1.58, -0.62], 0.044, mats.woodLight, 5);
    beam(grp, [-0.62, 1.02, -0.62], [0.62, 1.02, -0.62], 0.055, timber, 6);
    if (seed % 2 === 0) {
      const farmer = buildSongFigure({ role: 'farmer', hat: true, scale: 1.0, seed: seed + 17 });
      farmer.position.set(0, 0.02, -0.95);
      grp.add(farmer);
    }
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 H：宋画《牧牛图》牧童点景（骑牛横笛 / 骑牛遥指杏花村 / 牵牛草坡牧放 + 缓步巡行）
  // --------------------------------------------------------------------------
  const addPastoralShepherdScene = (x, z, yaw = 0, mode = 'ridingFlute', seed = 1, strollRadius = 0) => {
    let chosenX = null, chosenZ = null;
    const probes = [[0, 0], [3.5, 0], [-3.5, 0], [0, 3.5], [0, -3.5], [5.5, 4.0], [-5.5, -4.0]];
    for (const [dx, dz] of probes) {
      const px = x + dx, pz = z + dz;
      if (isFlatDrySpot(px, pz, 2.2, 0.78, 0.85) && !isNearBuilding(px, pz, 4.2) && !isNearRoad(px, pz, 2.0)) {
        chosenX = px;
        chosenZ = pz;
        break;
      }
    }
    if (chosenX === null) return false;

    const animated = strollRadius > 1.5;
    if (animated) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * TAU;
        const tx = chosenX + Math.cos(ang) * strollRadius;
        const tz = chosenZ + Math.sin(ang) * strollRadius * 0.65;
        if (groundAt(tx, tz) < 0.68 || isNearBuilding(tx, tz, 3.6)) return addPastoralShepherdScene(chosenX, chosenZ, yaw, mode, seed, 0);
      }
    }

    const pastoral = buildSongPastoralScene({
      mode,
      animated,
      scale: 0.98 + (seed % 3) * 0.04,
      seed,
    });
    const gy = groundAt(chosenX, chosenZ);
    pastoral.group.position.set(chosenX, gy, chosenZ);
    pastoral.group.rotation.y = yaw;
    root.add(pastoral.group);

    if (animated) {
      dynamic.push(pastoral.group);
      pastoralStrollers.push({
        group: pastoral.group,
        legs: pastoral.legs,
        cx: chosenX,
        cz: chosenZ,
        rx: strollRadius,
        rz: strollRadius * 0.65,
        phase: (seed % 7) * 0.9,
        speed: 0.46,
        walkDist: 0,
      });
    }
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 I：村头百年盘根大槐树（虬曲板根巨干 + 层叠翠盖槐花冠 + 八角青石树围 + 祈福红绸 + 槐荫石桌对弈老者 + 卧犬）
  // --------------------------------------------------------------------------
  const prayerRibbonMat = new THREE.MeshStandardMaterial({ color: 0xb8362a, roughness: 0.78, side: THREE.DoubleSide });
  const addAncientSophoraTree = (x, z, scale = 1.0, seed = 1, withElders = true) => {
    let tx = null, tz = null;
    const probes = [[0, 0], [3.5, -2.5], [-3.5, 2.5], [0, 4.5], [0, -4.5], [6, 0], [-6, 0]];
    for (const [dx, dz] of probes) {
      const px = x + dx, pz = z + dz;
      if (isFlatDrySpot(px, pz, 2.6, 0.85, 0.82) && !isNearBuilding(px, pz, 4.6) && !isNearRoad(px, pz, 2.4)) {
        tx = px;
        tz = pz;
        break;
      }
    }
    if (tx === null) return false;
    const gy = groundAt(tx, tz);
    const s = scale;

    // 1. 八角青石围树古坛（深扎入地杜绝悬空）
    const curb = new THREE.Mesh(new THREE.CylinderGeometry(1.58 * s, 1.72 * s, 0.56, 8), mats.rock);
    curb.position.set(tx, gy + 0.12, tz);
    root.add(curb);
    const soilMound = new THREE.Mesh(new THREE.CylinderGeometry(1.38 * s, 1.50 * s, 0.22, 8), mats.mudWall ?? mats.sand);
    soilMound.position.set(tx, gy + 0.30, tz);
    root.add(soilMound);

    // 2. 盘根错节粗壮古槐主干 + 五道抓地板根 + 五大虬曲主枝 + 副枝
    const crownBase = [tx + 0.14 * s, gy + 3.45 * s, tz - 0.10 * s];
    beam(root, [tx, gy - 0.15, tz], crownBase, 0.44 * s, barkMat, 8);
    for (let r = 0; r < 5; r++) {
      const ra = (r / 5) * TAU + seed * 0.4;
      beam(
        root,
        [tx + Math.cos(ra) * 1.18 * s, gy + 0.18, tz + Math.sin(ra) * 1.18 * s],
        [tx + Math.cos(ra) * 0.28 * s, gy + 1.35 * s, tz + Math.sin(ra) * 0.28 * s],
        0.16 * s,
        barkMat,
        6,
      );
    }

    const boughCount = 5;
    for (let b = 0; b < boughCount; b++) {
      const ba = (b / boughCount) * TAU + hash(seed, b + 3) * 0.55;
      const reach = (2.35 + hash(seed, b + 7) * 0.85) * s;
      const midPt = [
        crownBase[0] + Math.cos(ba) * reach * 0.52,
        crownBase[1] + (1.05 + hash(seed, b + 11) * 0.45) * s,
        crownBase[2] + Math.sin(ba) * reach * 0.52,
      ];
      const tipPt = [
        crownBase[0] + Math.cos(ba) * reach,
        crownBase[1] + (1.85 + hash(seed, b + 13) * 0.65) * s,
        crownBase[2] + Math.sin(ba) * reach,
      ];
      beam(root, crownBase, midPt, 0.22 * s, barkMat, 7);
      beam(root, midPt, tipPt, 0.13 * s, barkMat, 6);

      // 主枝浓荫槐冠团 + 外围垂枝冠团
      sophoraCanopyPlacements.push([tipPt[0], tipPt[1] + 0.42 * s, tipPt[2], 1.65 * s, 1.18 * s, ba]);
      sophoraCanopyPlacements.push([midPt[0], midPt[1] + 0.68 * s, midPt[2], 1.48 * s, 1.05 * s, ba + 1.2]);

      // 低垂虬枝悬挂村社祈福红绸带
      if (b < 2) {
        const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.92 * s), prayerRibbonMat);
        ribbon.position.set(midPt[0], midPt[1] - 0.48 * s, midPt[2]);
        ribbon.rotation.y = ba;
        root.add(ribbon);
      }
    }
    // 顶部浑厚伞盖主冠
    sophoraCanopyPlacements.push([crownBase[0], crownBase[1] + 2.55 * s, crownBase[2], 2.25 * s, 1.42 * s, seed]);

    // 3. 古槐树下石桌对弈老者 + 看家大黄狗 + 飞舞彩蝶
    if (withElders) {
      const tableX = tx + 2.45 * s, tableZ = tz + 0.65 * s;
      const tgy = groundAt(tableX, tableZ);
      if (tgy > 0.8 && Math.abs(tgy - gy) < 0.55 && !isNearBuilding(tableX, tableZ, 3.6)) {
        const stPed = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.58, 7), mats.rock);
        stPed.position.set(tableX, tgy + 0.29, tableZ);
        root.add(stPed);
        const stTop = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 0.10, 9), mats.blueRock);
        stTop.position.set(tableX, tgy + 0.61, tableZ);
        root.add(stTop);
        for (const side of [-0.78, 0.78]) {
          const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.38, 8), mats.rock);
          stool.position.set(tableX + side, tgy + 0.19, tableZ);
          root.add(stool);
        }
        const elder1 = buildSongFigure({ role: 'scholar', hat: false, scale: 1.02, seed: seed + 21 });
        elder1.position.set(tableX - 0.95, tgy, tableZ + 0.12);
        elder1.rotation.y = Math.PI * 0.46;
        root.add(elder1);
        const elder2 = buildSongFigure({ role: 'villager', carrying: false, hat: false, scale: 1.0, seed: seed + 29 });
        elder2.position.set(tableX + 0.95, tgy, tableZ - 0.10);
        elder2.rotation.y = -Math.PI * 0.52;
        root.add(elder2);
      }
    }
    const dogX = tx - 1.92 * s, dogZ = tz + 0.95 * s;
    const dgy = groundAt(dogX, dogZ);
    if (dgy > 0.75) {
      dogPlacements.push([dogX, dgy, dogZ, 1.02, seed * 1.3, seed % 4]);
    }
    butterflyPlacements.push([tx + 1.4 * s, gy + 1.35, tz - 1.2 * s, 1.05, seed, 0]);
    butterflyPlacements.push([tx - 1.5 * s, gy + 1.55, tz + 1.1 * s, 0.95, seed + 2, 1]);
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 J：农家青石大石磨（毛驴蒙眼拉磨动态转圈 / 农妇推磨 + 出浆石槽接面木盆 + 粮袋卧猫）
  // --------------------------------------------------------------------------
  const soyPasteMat = new THREE.MeshStandardMaterial({ color: 0xf0ead8, roughness: 0.65 });
  const addVillageStoneMillScene = (x, z, yaw = 0, seed = 1, withDonkey = true) => {
    let mx = null, mz = null;
    const probes = [[0, 0], [3.2, 0], [-3.2, 0], [0, 3.2], [0, -3.2], [4.8, 3.2], [-4.8, -3.2]];
    for (const [dx, dz] of probes) {
      const px = x + dx, pz = z + dz;
      if (isFlatDrySpot(px, pz, 2.3, 0.85, 0.62) && !isNearBuilding(px, pz, 4.4) && !isNearRoad(px, pz, 2.4)) {
        mx = px;
        mz = pz;
        break;
      }
    }
    if (mx === null) return false;
    const gy = groundAt(mx, mz);

    const grp = new THREE.Group();
    grp.name = 'song-stone-mill';
    grp.position.set(mx, gy, mz);
    grp.rotation.y = yaw;
    root.add(grp);

    const timber = mats.timber ?? mats.wood;
    // 1. 青石碎拼圆形拉磨踏道 + 磨台石墩 + 带出浆槽的下扇磨盘底座 + 接浆木盆
    const track = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 1.96, 0.14, 18), mats.sand);
    track.position.y = -0.02;
    grp.add(track);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.62, 12), mats.rock);
    pedestal.position.y = 0.28;
    grp.add(pedestal);
    const lowerPan = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.14, 16), mats.slate);
    lowerPan.position.y = 0.64;
    grp.add(lowerPan);
    // 出浆石嘴与木接盆
    box(grp, [0.22, 0.08, 0.28], [0, 0.61, 0.80], mats.slate);
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.23, 0.28, 10), mats.wood);
    tub.position.set(0, 0.14, 0.92);
    grp.add(tub);
    const paste = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 10), soyPasteMat);
    paste.position.set(0, 0.26, 0.92);
    grp.add(paste);
    // 旁置两袋饱满麦谷麻袋与晒太阳小猫
    for (const [sx, sz, rot] of [[-1.35, -1.12, 0.25], [-1.02, -1.32, -0.3]]) {
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), silkIvoryMat);
      sack.scale.set(0.95, 1.28, 0.88);
      sack.position.set(sx, 0.24, sz);
      sack.rotation.z = rot;
      grp.add(sack);
    }
    if (seed % 2 === 0) {
      catPlacements.push([mx - 1.18, gy + 0.02, mz + 1.15, 1.05, seed * 0.9]);
    }

    // 2. 上扇旋转青石磨盘 + 双磨眼 + 木制 T 形推拉磨担
    const rotor = new THREE.Group();
    rotor.position.y = 0.78;
    grp.add(rotor);

    const upperStone = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.60, 0.24, 16), mats.rock);
    upperStone.castShadow = true;
    upperStone.receiveShadow = true;
    rotor.add(upperStone);
    for (const hx of [-0.16, 0.16]) {
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 7), mats.darkWood);
      eye.position.set(hx, 0.01, 0);
      rotor.add(eye);
    }
    // 横向出挑木磨担
    beam(rotor, [-0.52, 0.02, 0], [1.56, 0.02, 0], 0.042, timber, 6);
    beam(rotor, [1.52, 0.02, -0.45], [1.52, 0.02, 0.45], 0.038, mats.woodLight, 6);

    if (withDonkey) {
      // 长耳小灰驴套辕绕石磨缓步转圈！
      const donkey = buildSongDonkey({ scale: 0.92, harnessed: true, animated: true, seed });
      donkey.group.position.set(1.48, -0.78, 0);
      // 磨盘逆时针旋转(+Y)时，(1.48,0,0) 切线朝向 -Z（即 rotation.y = Math.PI）
      donkey.group.rotation.y = Math.PI;
      rotor.add(donkey.group);
      donkeyMills.push({
        rotor,
        legs: donkey.legs,
        angularSpeed: 0.34,
        walkDist: (seed % 7) * 1.1,
      });
      dynamic.push(grp);
    } else {
      const woman = buildSongFigure({ role: 'washer', hat: false, scale: 1.02, seed: seed + 13 });
      woman.position.set(1.42, 0, 0.56);
      woman.rotation.y = Math.PI;
      grp.add(woman);
    }
    return true;
  };

  // --------------------------------------------------------------------------
  // 小景构建器 K：寒江/溪石银须垂纶钓叟（自动寻觅临水青石钓矶，竹竿垂丝苇漂精准点水 + 晒背石龟）
  // --------------------------------------------------------------------------
  const rippleRingMat = new THREE.MeshBasicMaterial({
    color: 0xe6f2ee,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  rippleRingMat.userData.noCastShadow = true;

  const addOldAnglerScene = (anchorX, anchorZ, searchR = 24, seed = 1) => {
    for (let step = 0; step < 24; step++) {
      const a = (step / 24) * TAU + seed * 0.53;
      const r = step === 0 ? 0 : 4 + (step % 6) * (searchR / 6);
      const bx = anchorX + Math.cos(a) * r;
      const bz = anchorZ + Math.sin(a) * r;
      const bg = groundAt(bx, bz);
      if (bg < 0.45 || bg > 2.25 || isNearBuilding(bx, bz, 4.2) || isNearRoad(bx, bz, 2.2)) continue;

      // 探测四周哪个方向 3.1m 外是平静水面
      for (let dStep = 0; dStep < 12; dStep++) {
        const da = (dStep / 12) * TAU + seed * 0.2;
        const dirX = Math.cos(da), dirZ = Math.sin(da);
        const floatDist = 3.18;
        const wx = bx + dirX * floatDist;
        const wz = bz + dirZ * floatDist;
        if (groundAt(wx, wz) < -0.18 && groundAt(bx + dirX * 1.9, bz + dirZ * 1.9) < 0.15) {
          // 铺设临水扁平青石钓矶（深扎岸泥）
          const rockH = 0.26;
          const perchRock = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.15, rockH + 0.35, 9), mats.jadeRock);
          perchRock.scale.set(1.12, 1, 0.94);
          perchRock.position.set(bx, bg + rockH * 0.5 - 0.15, bz);
          root.add(perchRock);

          const seatBaseY = bg + rockH - 0.12;
          const scale = 1.05;
          const dropToWaterY = (0.02 - seatBaseY) / scale;
          const angler = buildSongOldAngler({
            onStool: seed % 2 === 0,
            hat: true,
            cape: seed % 3 !== 1,
            rodLength: 2.68,
            dropToWaterY,
            scale,
            seed,
          });
          angler.mesh.position.set(bx, seatBaseY, bz);
          angler.mesh.rotation.y = Math.atan2(dirX, dirZ);
          root.add(angler.mesh);

          // 苇漂落水点微漾水纹圈 + 游近鱼漂的锦鲤 + 岸石晒背水龟
          const fX = bx + dirX * angler.floatOffsetZ;
          const fZ = bz + dirZ * angler.floatOffsetZ;
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.10, 0.18, 16), rippleRingMat);
          ring.rotation.x = -Math.PI * 0.5;
          ring.position.set(fX, 0.032, fZ);
          ring.castShadow = false;
          root.add(ring);

          koiPlacements.push([fX + dirZ * 0.35, -0.025, fZ - dirX * 0.35, 0.92, da + 1.8, seed % 4]);
          if (seed % 2 === 1) {
            turtlePlacements.push([bx - dirZ * 0.72, seatBaseY - 0.02, bz + dirX * 0.72, 1.0, Math.atan2(dirX, dirZ) + 0.4]);
          }
          return true;
        }
      }
    }
    return false;
  };

  // 小动物群落辅助：草坡白山羊群、水田涉水白鹭群、松林梅花鹿群
  const addGoatHerd = (cx, cz, count = 4, seed = 1) => {
    for (let i = 0; i < count; i++) {
      const a = hash(seed, i * 5 + 3) * TAU;
      const r = 1.2 + hash(seed, i * 7 + 9) * 3.6;
      const gx = cx + Math.cos(a) * r, gz = cz + Math.sin(a) * r;
      const gy = groundAt(gx, gz);
      if (gy > 0.9 && gy < 28 && !isNearBuilding(gx, gz, 3.5) && !isNearRoad(gx, gz, 2.0)) {
        const kid = i === count - 1;
        goatPlacements.push([gx, gy, gz, kid ? 0.68 : 0.94 + (i % 2) * 0.10, hash(seed + i, 19) * TAU]);
      }
    }
  };

  const addWadingEgrets = (cx, cz, rx, rz, count = 4, seed = 1) => {
    let placed = 0;
    for (let attempt = 0; attempt < count * 5 && placed < count; attempt++) {
      const a = hash(seed, attempt * 3 + 11) * TAU;
      const r = 0.25 + hash(seed, attempt * 5 + 17) * 0.65;
      const ex = cx + Math.cos(a) * rx * r;
      const ez = cz + Math.sin(a) * rz * r;
      const gy = groundAt(ex, ez);
      if (gy >= -0.26 && gy <= 2.4 && !isNearBuilding(ex, ez, 4.0) && !isNearRoad(ex, ez, 2.2)) {
        const standY = Math.max(0.02, gy);
        egretPlacements.push([ex, standY, ez, 0.96 + (placed % 3) * 0.08, hash(seed + attempt, 29) * TAU]);
        placed++;
      }
    }
  };

  const addSikaDeerGroup = (cx, cz, count = 3, seed = 1) => {
    for (let i = 0; i < count; i++) {
      const a = hash(seed, i * 7 + 5) * TAU;
      const r = 1.4 + hash(seed, i * 11 + 13) * 3.8;
      const dx = cx + Math.cos(a) * r, dz = cz + Math.sin(a) * r;
      const dy = groundAt(dx, dz);
      if (dy > 1.2 && dy < 55 && !isNearBuilding(dx, dz, 4.5) && !isNearRoad(dx, dz, 2.5)) {
        const fawn = i === count - 1 && count >= 3;
        deerPlacements.push([dx, dy, dz, fawn ? 0.66 : 0.95 + (i % 2) * 0.08, hash(seed + i, 31) * TAU]);
      }
    }
  };

  // ==========================================================================
  // 1. 起飞核心区（虹桥村舍、码头浅湾、水磨村洲、四大洲渚村落）精细点景布局
  // ==========================================================================
  // 虹桥西头野渡茶酒肆 + 村口百年大槐树 + 毛驴拉青石磨 + 大竹筒提水车 + 寒江银须钓叟 + 牧童遥指/横笛 + 十里荷塘百兽生灵
  addWaysideWineTavern(-372, -26, 0.18, 11);
  // 酒肆旁拴系驮粮长耳小灰驴
  {
    const donkeyX = -367.2, donkeyZ = -23.5, dgy = groundAt(donkeyX, donkeyZ);
    if (dgy > 0.75) {
      const packDonkey = buildSongDonkey({ scale: 0.92, packSacks: true, animated: false, seed: 12 });
      packDonkey.group.position.set(donkeyX, dgy, donkeyZ);
      packDonkey.group.rotation.y = -0.85;
      root.add(packDonkey.group);
    }
  }
  // 桥村村头百年盘根大槐树（树下石桌对弈老者 + 大黄狗 + 彩蝶）
  addAncientSophoraTree(-392, -39, 1.12, 13, true);
  // 桥村农家毛驴蒙眼拉青石大磨 & 东岸农妇推磨
  addVillageStoneMillScene(-412, -80, 0.25, 15, true);
  addVillageStoneMillScene(556, 166, -0.35, 18, true);
  // 起飞核心洲渚水陆交界架设高架大竹筒提水筒车（让玩家起飞即见转动竹筒车倾水入槽！）
  addAutoShoreTongche(-390, -50, 61, 44, 21);
  addAutoShoreTongche(-260, -45, 31, 25, 25);
  addAutoShoreTongche(560, 180, 95, 37, 27);
  // 起飞核心区临水矶石银须蓑笠钓叟（码头芦苇湾、虹桥东矶、水磨澄湾）
  addOldAnglerScene(-408, -14, 18, 31);
  addOldAnglerScene(-272, -36, 16, 35);
  addOldAnglerScene(586, 156, 18, 39);

  addPeachBlossomTree(-426, -33, 1.15, 17);
  addPeachBlossomTree(-362, -41, 1.08, 23);
  addPeachBlossomTree(-419, -71, 1.02, 29);
  addHarvestDryingRack(-408, -79, 0.35, 31);
  addIndigoDyeRack(-375, -80, -0.25, 37);
  addStoneSutraPillar(-364, -30);
  // 起飞桥村牧童双景：酒肆桃林旁「牧童遥指杏花村」+ 村西草甸动态漫步「牧童归去横牛背，短笛无腔信口吹」！
  addPastoralShepherdScene(-380, -21, 1.18, 'ridingPointing', 19, 0);
  addPastoralShepherdScene(-434, -48, 0.55, 'ridingFlute', 23, 5.2);
  addPastoralShepherdScene(-264, -44, -0.85, 'tendingGrazing', 29, 0);
  addPastoralShepherdScene(576, 173, 0.65, 'ridingFlute', 33, 4.8);
  // 起飞核心区百兽生灵：草坡白山羊群、芦苇浅滩涉水白鹭、半山古寺与山林梅花鹿、村巷看家犬与卧猫
  addGoatHerd(-438, -56, 4, 41);
  addGoatHerd(88, -64, 4, 43);
  addWadingEgrets(-390, -8, 24, 14, 4, 45);
  addWadingEgrets(-318, -28, 22, 14, 3, 47);
  addSikaDeerGroup(-388, -118, 3, 51);
  addSikaDeerGroup(1072, -232, 4, 53);
  dogPlacements.push([-386, Math.max(0.85, groundAt(-386, -33)), -33, 1.0, 0.6, 0]);
  dogPlacements.push([-402, Math.max(0.85, groundAt(-402, -52)), -52, 0.94, -1.2, 1]);
  catPlacements.push([-374, Math.max(0.85, groundAt(-374, -27)), -27, 1.02, 0.8]);
  // 码头与虹桥两侧分叉叶脉写实荷塘（含苞荷箭 + 三层重瓣红莲 + 浮水白鹅 + 锦鲤 + 红蜻蜓）
  addLotusPatch(-375, 14, 10.5, 41, true);
  addLotusPatch(-404, 10, 9.5, 43, false);
  addLotusPatch(-336, -23, 8.8, 47, false);
  addLotusPatch(-284, -44, 8.8, 53, true);
  addLotusPatch(652, 168, 9.5, 59, false);
  addLotusPatch(592, 149, 8.2, 61, false);

  // 东侧与四大核心洲渚聚落点缀大槐树、毛驴拉石磨、大筒车、银须钓叟、酒肆、晒秋、染坊、桃花与石案雅集
  const coreIslands = [[-1430, 280], [-1730, 410], [1490, 300], [2700, 400]];
  coreIslands.forEach(([cx, cz], idx) => {
    addAncientSophoraTree(cx - 8, cz - 2, 1.15, 91 + idx * 11, true);
    addVillageStoneMillScene(cx + 8, cz + 18, idx * 0.7, 95 + idx * 13, true);
    addAutoShoreTongche(cx, cz, 155, 82, 97 + idx * 17);
    addOldAnglerScene(cx + 58, cz + 26, 28, 99 + idx * 19);
    addGoatHerd(cx - 54, cz - 18, 4, 103 + idx * 7);
    addWaysideWineTavern(cx + 36, cz - 14, -0.25 + idx * 0.2, 101 + idx * 13);
    addPeachBlossomTree(cx - 43, cz - 4, 1.18, 111 + idx * 7);
    addPeachBlossomTree(cx + 43, cz + 12, 1.06, 121 + idx * 11);
    addHarvestDryingRack(cx - 32, cz + 23, 0.4, 131 + idx * 5);
    addIndigoDyeRack(cx + 28, cz + 23, -0.3, 141 + idx * 9);
    addScholarStoneTableScene(cx + 52, cz - 4, idx * 0.6, 151 + idx * 17);
    addStoneSutraPillar(cx - 44, cz - 9);
    addPastoralShepherdScene(
      cx - 48,
      cz + 14,
      idx * 0.8 + 0.4,
      idx % 2 === 0 ? 'ridingFlute' : 'ridingPointing',
      161 + idx * 13,
      idx === 0 ? 5.0 : 0,
    );
  });

  // 洲渚浅湾与水村周边：遍植十里荷风、银须钓叟、涉水白鹭、草坡山羊、晒鱼网架与观江高士石案
  islandSurfaces.forEach((surf, idx) => {
    if (surf.rx < 58) return;
    for (const side of [1, -1]) {
      const probeZ = surf.z + side * (surf.rz * 0.88 + 5);
      const probeX = surf.x + (hash(idx, side + 5) - 0.5) * surf.rx * 0.55;
      if (isCalmWater(probeX, probeZ, 3.0, -0.14) && idx % 2 === 0) {
        addLotusPatch(probeX, probeZ, 8.5 + (idx % 3) * 2.5, 200 + idx * 7 + side, idx % 4 === 0);
        break;
      }
    }
    if (idx % 3 === 0) {
      const nx = surf.x + surf.rx * 0.54, nz = surf.z + surf.rz * 0.36;
      addFishingNetRack(nx, nz, hash(idx, 19) * TAU);
      addOldAnglerScene(surf.x - surf.rx * 0.68, surf.z, 22, 240 + idx);
    }
    if (idx % 3 === 1) {
      addPeachBlossomTree(surf.x - surf.rx * 0.35, surf.z + surf.rz * 0.22, 1.08, 300 + idx);
      addWadingEgrets(surf.x + surf.rx * 0.76, surf.z, 18, 14, 3, 340 + idx);
    }
    if (idx % 4 === 2) {
      addGoatHerd(surf.x, surf.z, 3, 380 + idx);
    }
    if (idx % 5 === 2) {
      addScholarStoneTableScene(surf.x + surf.rx * 0.32, surf.z - surf.rz * 0.18, idx * 0.9, 400 + idx);
    }
  });

  // ==========================================================================
  // 2. 南北十一处差异化大陆地貌（扇形双汊三角洲、云梦大泽、月湾岬角、斜贯曲江、沙嘴半岛与北山盆谷）人文小景与百兽生灵
  // ==========================================================================
  plains.forEach((spec, pIdx) => {
    // 每个平川聚落配置村口百年大槐树、青石石磨（毛驴拉磨/农妇推磨）、看家黄犬卧猫、酒肆、晒秋、染坊、春桃与石经幢
    const villages = spec.resolvedVillages || spec.villages || [];
    villages.forEach(([vx, vz], vIdx) => {
      const seed = pIdx * 53 + vIdx * 19 + 7;
      addAncientSophoraTree(vx - 30, vz - 2.5, 1.08 + (vIdx % 2) * 0.10, seed + 8, vIdx === 0);
      addVillageStoneMillScene(vx + 28, vz + 14.5, seed * 0.4, seed + 9, vIdx === 0);
      addPeachBlossomTree(vx - 34, vz + 6.5, 1.14, seed + 1);
      addPeachBlossomTree(vx + 35, vz - 8.5, 1.05, seed + 2);
      const dgy = groundAt(vx + 12, vz - 3.2);
      if (dgy > 0.8) dogPlacements.push([vx + 12, dgy, vz - 3.2, 0.96, seed, (pIdx + vIdx) % 4]);
      if (vIdx === 0) {
        addWaysideWineTavern(vx + 36, vz - 5.5, -0.35, seed + 3);
        addStoneSutraPillar(vx - 35, vz - 3.2);
      }
      if (vIdx % 2 === 0) {
        addHarvestDryingRack(vx - 26, vz + 22.5, 0.25, seed + 4);
        addIndigoDyeRack(vx + 25, vz - 22.5, -0.22, seed + 5);
      } else {
        addIndigoDyeRack(vx - 34, vz - 15.5, 0.38, seed + 6);
        addHarvestDryingRack(vx + 34, vz + 15.5, -0.32, seed + 7);
      }
    });

    // 平原镜面水田畔：踏水龙骨水车 + 田头牧童牧牛 + 「漠漠水田飞白鹭」涉水白鹭群 + 草坡白山羊群！
    const paddies = spec.resolvedPaddies || spec.paddies || [];
    const pastoralModes = ['ridingFlute', 'tendingGrazing', 'ridingPointing'];
    paddies.forEach(([px, pz, prx, prz], fIdx) => {
      addDragonSpinePump(px + prx * 0.65, pz - prz * 0.82, fIdx * 0.8 + 0.4, pIdx * 11 + fIdx);
      addWadingEgrets(px, pz, prx * 0.72, prz * 0.72, 4, 520 + pIdx * 17 + fIdx * 5);
      if (fIdx % 2 === 0) {
        addGoatHerd(px + prx * 0.92, pz + prz * 0.55, 4, 560 + pIdx * 13 + fIdx);
      }
      addPastoralShepherdScene(
        px - prx * 0.76,
        pz + prz * 0.68,
        (pIdx + fIdx) * 1.1,
        pastoralModes[(pIdx + fIdx) % pastoralModes.length],
        600 + pIdx * 23 + fIdx * 7,
        fIdx === 0 && pIdx % 2 === 0 ? 5.5 : 0,
      );
    });

    // 样条斜贯水道与分汊河口：高架大竹筒车、寒江独钓老叟、浅湾红莲白鹅与桃花溪坞梅花鹿
    const { channels, lakes } = compilePlainWater(spec);
    channels.forEach((ch, cIdx) => {
      const pts = ch.samples || [];
      if (pts.length < 10) return;

      // 1) 河湾水陆交界架设宋代高架大竹筒水车（每条主河道可设 1~2 座）
      let placedWheels = 0;
      for (const frac of [0.32, 0.68, 0.22, 0.78]) {
        if (placedWheels >= (cIdx === 0 ? 2 : 1)) break;
        if (ch.bridgeT != null && Math.abs(frac - ch.bridgeT) < 0.14) continue;
        const s = pts[Math.floor(pts.length * frac)];
        if (!s) continue;
        for (const side of [1, -1]) {
          if (placedWheels >= (cIdx === 0 ? 2 : 1)) break;
          for (let d = ch.halfWidth * 0.62; d <= ch.halfWidth * 1.48; d += 3) {
            const bx = s.x + s.nx * side * (d + 8.5);
            const bz = s.z + s.nz * side * (d + 8.5);
            const wx = s.x + s.nx * side * (d - 5.0);
            const wz = s.z + s.nz * side * (d - 5.0);
            if (groundAt(bx, bz) > 1.0 && groundAt(wx, wz) < -0.25) {
              if (addRiverBambooWaterwheel(bx, bz, wx, wz, pIdx * 7 + cIdx + placedWheels + 1)) {
                placedWheels++;
                break;
              }
            }
          }
        }
      }

      // 河湾垂柳芦苇畔点缀银须钓叟
      const anglerSample = pts[Math.floor(pts.length * 0.54)];
      if (anglerSample) {
        addOldAnglerScene(
          anglerSample.x + anglerSample.nx * (ch.halfWidth + 4),
          anglerSample.z + anglerSample.nz * (ch.halfWidth + 4),
          22,
          680 + pIdx * 9 + cIdx,
        );
      }

      // 2) 斜向曲流内侧浅湾点缀碧荷红莲与曲项白鹅
      for (const frac of [0.28, 0.72]) {
        const s = pts[Math.floor(pts.length * frac)];
        if (!s) continue;
        for (const side of [-1, 1]) {
          const lx = s.x + s.nx * side * (ch.halfWidth * 0.72);
          const lz = s.z + s.nz * side * (ch.halfWidth * 0.72);
          if (isCalmWater(lx, lz, 3.2, -0.15)) {
            addLotusPatch(lx, lz, 10.5, pIdx * 31 + cIdx * 11 + (frac > 0.5 ? 9 : 3), frac < 0.5);
            break;
          }
        }
      }

      // 3) 武陵桃花溪坞 + 林间梅花鹿 + 翩跹彩蝶
      if (
        cIdx === 0 &&
        (spec.id === 'south-east-grand-plain' || spec.id === 'south-source-delta' || spec.id === 'north-back-central-plain')
      ) {
        const s = pts[Math.floor(pts.length * 0.48)];
        if (s) {
          for (const side of [1, -1]) {
            const baseDist = ch.halfWidth * 1.38 + 10;
            const gx = s.x + s.nx * side * baseDist;
            const gz = s.z + s.nz * side * baseDist;
            if (groundAt(gx, gz) > 1.15) {
              for (let t = 0; t < 8; t++) {
                const along = (t - 3.5) * 8.2 + (hash(pIdx, t) - 0.5) * 3;
                const back = (t % 3) * 5.2;
                const tx = gx + s.tx * along + s.nx * side * back;
                const tz = gz + s.tz * along + s.nz * side * back;
                addPeachBlossomTree(tx, tz, 1.05 + (t % 3) * 0.14, 700 + pIdx * 20 + t);
                butterflyPlacements.push([tx, groundAt(tx, tz) + 1.45, tz, 1.05, t + pIdx, t % 3]);
              }
              addSikaDeerGroup(gx + s.nx * side * 18, gz + s.nz * side * 18, 4, 740 + pIdx);
              addScholarStoneTableScene(
                gx + s.nx * side * 13,
                gz + s.nz * side * 13,
                Math.atan2(-s.nx * side, -s.nz * side),
                760 + pIdx,
              );
              break;
            }
          }
        }
      }
    });

    // 内陆湖泊：湖湾十里荷风、湖畔钓叟、涉水白鹭与湖心芳洲梅花鹿
    lakes.forEach((lk, lIdx) => {
      const lcx = lk.cx ?? lk.x, lcz = lk.cz ?? lk.z;
      addOldAnglerScene(lcx + lk.rx * 0.92, lcz, 26, 800 + pIdx * 13 + lIdx);
      addWadingEgrets(lcx - lk.rx * 0.85, lcz, 24, 24, 4, 810 + pIdx * 13 + lIdx);
      for (let aIdx = 0; aIdx < 8; aIdx++) {
        const a = (aIdx / 8) * TAU + 0.35;
        for (const rFrac of [0.68, 0.80, 0.56]) {
          const lx = lcx + Math.cos(a) * lk.rx * rFrac;
          const lz = lcz + Math.sin(a) * lk.rz * rFrac;
          if (isCalmWater(lx, lz, 3.6, -0.15)) {
            addLotusPatch(lx, lz, 11.5, pIdx * 43 + lIdx * 13 + aIdx, aIdx % 2 === 0);
            break;
          }
        }
      }
      if (lk.island) {
        const [ix, iz, irx, irz] = lk.island;
        addPeachBlossomTree(ix - irx * 0.36, iz + irz * 0.24, 1.12, 820 + pIdx * 11);
        addPeachBlossomTree(ix + irx * 0.38, iz - irz * 0.26, 1.04, 825 + pIdx * 11);
        addSikaDeerGroup(ix - irx * 0.48, iz - irz * 0.38, 3, 828 + pIdx * 11);
        addScholarStoneTableScene(ix + irx * 0.38, iz + irz * 0.36, 0.4, 830 + pIdx * 11);
      }
    });
  });

  // ==========================================================================
  // 3. 批量生成高性能 InstancedMesh（点叶簇花桃冠、落英、荷叶、荷花、酒旗、农家鸡群）
  // ==========================================================================
  const dummy = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tmpColor = new THREE.Color();

  // (1) 宋院体点叶簇花春桃树冠与生灵动作 TSL 材质
  const createVignetteCanopyMat = (ampX = 0.045, ampZ = 0.035, freq = 1.35) =>
    createVignetteCanopyTSLMaterial(vignetteTime, ampX, ampZ, freq);

  const createUnifiedCritterMat = (modeCode) =>
    createVignetteCritterTSLMaterial(vignetteTime, modeCode);

  if (peachBlossomPlacements.length > 0) {
    const blossomGeom = createPeachBlossomClusterGeometry();
    const blossomMat = createVignetteCanopyMat(0.045, 0.035, 1.35);
    const inst = new THREE.InstancedMesh(blossomGeom, blossomMat, peachBlossomPlacements.length);
    inst.name = 'song-peach-blossoms';
    inst.castShadow = true;
    inst.receiveShadow = true;
    peachBlossomPlacements.forEach(([x, y, z, rxz, ry, yaw, hex], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(rxz, ry, rxz);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
      inst.setColorAt(i, tmpColor.setHex(hex));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  // (2) 树下落英花瓣 InstancedMesh
  if (fallenPetalPlacements.length > 0) {
    const petalGeom = new THREE.CircleGeometry(1, 5);
    petalGeom.rotateX(-Math.PI * 0.5);
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xe4a5a6, roughness: 0.92, side: THREE.DoubleSide });
    petalMat.userData.noCastShadow = true;
    const inst = new THREE.InstancedMesh(petalGeom, petalMat, fallenPetalPlacements.length);
    inst.name = 'song-fallen-petals';
    inst.castShadow = false;
    inst.receiveShadow = true;
    fallenPetalPlacements.forEach(([x, y, z, r, yaw], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(r, 1, r * 0.72);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  // (3) & (4) 写实双分叉辐射叶脉碧荷（含嫩叶古铜晕、盛叶翠碧、老叶金边、叶心水膜映天）、含苞荷箭与三层重瓣菡萏
  if (lotusPadPlacements.length > 0 || lotusFlowerPlacements.length > 0 || lotusBudPlacements.length > 0) {
    createRealisticLotusSystem({
      root,
      padPlacements: lotusPadPlacements,
      flowerPlacements: lotusFlowerPlacements,
      budPlacements: lotusBudPlacements,
      timeUniform: vignetteTime,
    });
  }

  // (5) 迎风飘拂宋式酒旗招幌 InstancedMesh（全卷仅 1 次 Draw Call！）
  if (bannerPlacements.length > 0) {
    const bannerGeom = createTavernBannerGeometry();
    const bannerMat = createTavernBannerTSLMaterial(vignetteTime);
    const inst = new THREE.InstancedMesh(bannerGeom, bannerMat, bannerPlacements.length);
    inst.name = 'song-tavern-banners';
    inst.castShadow = true;
    inst.receiveShadow = true;
    bannerPlacements.forEach(([x, y, z, yaw], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(1, 1, 1);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  // (6) 农家篱落啄米鸡群 InstancedMesh（统一轻量生灵着色器）
  if (chickenPlacements.length > 0) {
    const chkGeom = createChickenGeometry();
    const chkMat = createUnifiedCritterMat(0);
    const inst = new THREE.InstancedMesh(chkGeom, chkMat, chickenPlacements.length);
    inst.name = 'song-courtyard-chickens';
    inst.castShadow = false;
    inst.receiveShadow = false;
    const henPalette = [0xffffff, 0xd8b48a, 0xa87c54, 0xeae0cc];
    chickenPlacements.forEach(([x, y, z, s, yaw, variant], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(s, s, s);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
      inst.setColorAt(i, tmpColor.setHex(henPalette[variant % henPalette.length]));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  // (7) 村口百年大槐树翠盖槐花树冠 InstancedMesh（与桃花树冠共享同一着色器）
  if (sophoraCanopyPlacements.length > 0) {
    const sophoraGeom = createSophoraCanopyClusterGeometry();
    const sophoraMat = createVignetteCanopyMat(0.055, 0.042, 1.15);
    const inst = new THREE.InstancedMesh(sophoraGeom, sophoraMat, sophoraCanopyPlacements.length);
    inst.name = 'song-sophora-canopies';
    inst.castShadow = true;
    inst.receiveShadow = true;
    sophoraCanopyPlacements.forEach(([x, y, z, rxz, ry, yaw], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(rxz, ry, rxz);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
      inst.setColorAt(i, tmpColor.setHex(0xffffff));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  // (8) 宋画百兽翎毛草虫生灵 InstancedMesh 合批（统一轻量生灵着色器，共享 1 个 GPU Program！）
  const menagerie = createMenagerieGeometries();
  const animModeCodeMap = { dog: 1, graze: 2, egret: 3, duck: 4 };
  const buildStaticAnimalBatch = (name, geom, list, palette = null, castShadow = true, animMode = null) => {
    if (!list.length) return;
    const mat = animMode
      ? createUnifiedCritterMat(animModeCodeMap[animMode] ?? 4)
      : new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.86 });
    const inst = new THREE.InstancedMesh(geom, mat, list.length);
    inst.name = name;
    inst.castShadow = castShadow;
    inst.receiveShadow = !animMode;
    list.forEach(([x, y, z, s, yaw, variant = 0], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(s, s, s);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
      if (palette) inst.setColorAt(i, tmpColor.setHex(palette[variant % palette.length]));
      else if (animMode) inst.setColorAt(i, tmpColor.setHex(0xffffff));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    if (animMode === 'duck' && inst.boundingSphere) inst.boundingSphere.radius += 2.0;
    root.add(inst);
  };

  buildStaticAnimalBatch('song-village-dogs', menagerie.dog, dogPlacements, [0xffffff, 0x8e7252, 0x5c5348, 0xe8dec8], true, 'dog');
  buildStaticAnimalBatch('song-courtyard-cats', menagerie.cat, catPlacements, null, false, null);
  buildStaticAnimalBatch('song-grazing-goats', menagerie.goat, goatPlacements, [0xffffff, 0xf2ebd9, 0xdfd6c3], true, 'graze');
  buildStaticAnimalBatch('song-wading-egrets', menagerie.egret, egretPlacements, null, true, 'egret');
  buildStaticAnimalBatch('song-mallard-ducks', menagerie.mallard, mallardPlacements, null, false, 'duck');
  buildStaticAnimalBatch('song-sika-deer', menagerie.deer, deerPlacements, null, true, 'graze');
  buildStaticAnimalBatch('song-basking-turtles', menagerie.turtle, turtlePlacements, null, false, null);

  // 荷间游鱼锦鲤（统一轻量生灵着色器 mode=5）
  if (koiPlacements.length > 0) {
    const koiMat = createUnifiedCritterMat(5);
    const inst = new THREE.InstancedMesh(menagerie.koi, koiMat, koiPlacements.length);
    inst.name = 'song-swimming-koi';
    inst.castShadow = false;
    inst.receiveShadow = false;
    const koiPalette = [0xffffff, 0xffd27d, 0xf5efe6, 0x6ea094];
    koiPlacements.forEach(([x, y, z, s, yaw, variant = 0], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(s, s, s);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
      inst.setColorAt(i, tmpColor.setHex(koiPalette[variant % koiPalette.length]));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.boundingSphere.radius += 3;
    root.add(inst);
  }

  // 桃林花间翩跹彩蝶（统一轻量生灵着色器 mode=6）
  if (butterflyPlacements.length > 0) {
    const bfMat = createUnifiedCritterMat(6);
    const inst = new THREE.InstancedMesh(menagerie.butterfly, bfMat, butterflyPlacements.length);
    inst.name = 'song-butterflies';
    inst.castShadow = false;
    inst.receiveShadow = false;
    const bfPalette = [0xffffff, 0xffe4b8, 0xfbd7df];
    butterflyPlacements.forEach(([x, y, z, s, yaw, variant = 0], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(s, s, s);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
      inst.setColorAt(i, tmpColor.setHex(bfPalette[variant % bfPalette.length]));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.boundingSphere.radius += 3;
    root.add(inst);
  }

  // 荷尖立荷红蜻蜓（统一轻量生灵着色器 mode=7）
  if (dragonflyPlacements.length > 0) {
    const dfMat = createUnifiedCritterMat(7);
    const inst = new THREE.InstancedMesh(menagerie.dragonfly, dfMat, dragonflyPlacements.length);
    inst.name = 'song-red-dragonflies';
    inst.castShadow = false;
    inst.receiveShadow = false;
    dragonflyPlacements.forEach(([x, y, z, s, yaw], i) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(yAxis, yaw);
      scl.set(s, s, s);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
      inst.setColorAt(i, tmpColor.setHex(0xffffff));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  const dropDummy = new THREE.Object3D();
  function update(dt) {
    if (!(dt > 0)) return;
    vignetteTime.value += dt;
    const tNow = vignetteTime.value;
    for (const wheel of bambooWaterwheels) {
      wheel.spinner.rotation.x += dt * wheel.speed;
      if (wheel.basinSplash) {
        const pulse = 0.90 + 0.16 * Math.sin(tNow * 4.4 + (wheel.seed || 0));
        wheel.basinSplash.scale.setScalar(pulse);
      }
      if (wheel.wheelChurn) {
        const churn = 0.92 + 0.12 * Math.sin(tNow * 3.1 + (wheel.seed || 0) * 1.7);
        wheel.wheelChurn.scale.set(churn, churn, 1);
      }
      if (wheel.dropletsMesh && wheel.dropletSeeds) {
        const [bx, by, bz] = wheel.basinOrigin;
        const [tx, ty, tz] = wheel.topOrigin;
        const seeds = wheel.dropletSeeds;
        for (let di = 0; di < seeds.length; di++) {
          const s = seeds[di];
          const life = (tNow * s.speed + s.phase) % 1.0;
          const arcY = 4.0 * life * (1.0 - life) * s.peakH;
          const rad = s.radius * (0.18 + life * 0.95);
          const ox = s.isTop ? tx : bx;
          const oy = s.isTop ? ty : by;
          const oz = s.isTop ? tz : bz;
          dropDummy.position.set(
            ox + Math.cos(s.angle) * rad,
            oy + arcY,
            oz + Math.sin(s.angle) * rad,
          );
          const sc = s.scale * Math.sin(life * Math.PI);
          dropDummy.scale.set(sc * 0.85, sc * 1.25, sc * 0.85);
          dropDummy.updateMatrix();
          wheel.dropletsMesh.setMatrixAt(di, dropDummy.matrix);
        }
        wheel.dropletsMesh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const mill of donkeyMills) {
      mill.rotor.rotation.y += dt * mill.angularSpeed;
      mill.walkDist += dt * mill.angularSpeed * 1.48;
      const swing = Math.sin(mill.walkDist * 3.1) * 0.26;
      if (mill.legs.length === 4) {
        mill.legs[0].rotation.x = swing;
        mill.legs[1].rotation.x = -swing;
        mill.legs[2].rotation.x = -swing;
        mill.legs[3].rotation.x = swing;
      }
    }
    for (const flock of gooseFlocks) {
      flock.phase += dt * flock.speed;
      const gx = flock.originX + Math.cos(flock.phase) * flock.orbitR;
      const gz = flock.originZ + Math.sin(flock.phase) * flock.orbitR * 0.65;
      if (groundAt(gx, gz) < -0.14) {
        flock.group.position.x = gx;
        flock.group.position.z = gz;
        flock.group.rotation.y = Math.atan2(-Math.sin(flock.phase) * flock.orbitR, Math.cos(flock.phase) * flock.orbitR * 0.65);
      }
      for (const m of flock.members) {
        m.mesh.position.y = Math.sin(vignetteTime.value * 2.1 + m.phase) * 0.016;
      }
    }
    for (const herd of pastoralStrollers) {
      const angRate = herd.speed / Math.max(3.5, herd.rx * 0.84);
      herd.phase += dt * angRate;
      herd.walkDist += dt * herd.speed;
      const hx = herd.cx + Math.cos(herd.phase) * herd.rx;
      const hz = herd.cz + Math.sin(herd.phase) * herd.rz;
      const hy = Math.max(0.75, groundAt(hx, hz));
      herd.group.position.set(hx, hy, hz);
      herd.group.rotation.y = Math.atan2(-Math.sin(herd.phase) * herd.rx, Math.cos(herd.phase) * herd.rz);
      const legSwing = Math.sin(herd.walkDist * 2.2) * 0.22;
      if (herd.legs.length === 4) {
        herd.legs[0].rotation.x = legSwing;
        herd.legs[1].rotation.x = -legSwing;
        herd.legs[2].rotation.x = -legSwing;
        herd.legs[3].rotation.x = legSwing;
      }
    }
  }

  return {
    dynamic,
    update,
    counts: {
      peachBlossoms: peachBlossomPlacements.length,
      sophoraCanopies: sophoraCanopyPlacements.length,
      lotusPads: lotusPadPlacements.length,
      lotusFlowers: lotusFlowerPlacements.length,
      tavernBanners: bannerPlacements.length,
      chickens: chickenPlacements.length,
      dogs: dogPlacements.length,
      cats: catPlacements.length,
      goats: goatPlacements.length,
      egrets: egretPlacements.length,
      mallards: mallardPlacements.length,
      deer: deerPlacements.length,
      koi: koiPlacements.length,
      butterflies: butterflyPlacements.length,
      dragonflies: dragonflyPlacements.length,
      waterwheels: bambooWaterwheels.length,
      donkeyMills: donkeyMills.length,
      gooseFlocks: gooseFlocks.length,
    },
  };
}

