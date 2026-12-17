import * as THREE from 'three/webgpu';
import { createTreasureShipSailTSLMaterial } from './tsl/terrain-foliage-node.js';
import { createBoatWakeTSLMaterial } from './tsl/vfx-world-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBoatMaterials } from './boat.js';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure } from './song-creatures.js';
import { GLOBAL_WIND_UNIFORMS, getGlobalWindState } from './wind-field.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth01 = v => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};

// 贯通地图东西海门、云门穿山峡、山阴沧溟水道及大江中游/锦溪水城外江的巨舶干线
export const GRAND_WATERWAY_ROUTES = Object.freeze([
  {
    id: 'west-strait-transmap',
    name: '西塞通津跨海航线',
    waypoints: [
      [-7480, 185],
      [-8580, 135],
      [-9290, -120],
      [-9330, -620],
      [-9270, -1155],
      [-7800, -1225],
      [-5850, -1225],
    ],
    ships: [
      { kind: 'cargo', initProgress: 0.24, speed: 3.4, scale: 1.04 },
      { kind: 'passenger', initProgress: 0.68, speed: 3.1, scale: 1.0 },
    ],
  },
  {
    id: 'east-seagate-transmap',
    name: '沧溟海门跨海航线',
    waypoints: [
      [5950, 220],
      [7750, 65],
      [9260, -110],
      [9330, -620],
      [9260, -1155],
      [8120, -1225],
      [5850, -1225],
    ],
    ships: [
      { kind: 'cargo', initProgress: 0.28, speed: 3.5, scale: 1.05 },
      { kind: 'passenger', initProgress: 0.74, speed: 3.2, scale: 1.02 },
    ],
  },
  {
    id: 'central-yunmen-gorge-strait',
    name: '云门穿山大峡口航线',
    waypoints: [
      [-3680, -1225],
      [-3680, -920],
      [-3680, -520],
      [-3680, -120],
      [-3680, 185],
    ],
    ships: [
      { kind: 'cargo', initProgress: 0.26, speed: 3.0, scale: 1.0 },
      { kind: 'passenger', initProgress: 0.74, speed: 2.85, scale: 0.98 },
    ],
  },
  {
    id: 'north-grand-trunk',
    name: '山阴沧溟东西干线',
    waypoints: [
      [-2320, -1225],
      [-750, -1225],
      [920, -1225],
      [2550, -1225],
      [4350, -1225],
    ],
    ships: [
      { kind: 'cargo', initProgress: 0.16, speed: 3.3, scale: 1.04 },
      { kind: 'passenger', initProgress: 0.56, speed: 3.1, scale: 1.0 },
      { kind: 'cargo', initProgress: 0.84, speed: 3.2, scale: 0.98 },
    ],
  },
  {
    id: 'south-open-bay-trunk',
    name: '平阔烟波江海联运线',
    waypoints: [
      [4320, 420],
      [5120, 265],
      [6180, 245],
      [7420, 145],
      [8680, 35],
      [9310, -340],
    ],
    ships: [
      { kind: 'cargo', initProgress: 0.18, speed: 3.4, scale: 1.06 },
      { kind: 'passenger', initProgress: 0.48, speed: 3.15, scale: 1.02 },
      { kind: 'passenger', initProgress: 0.80, speed: 3.05, scale: 0.98 },
    ],
  },
  {
    id: 'central-qingxi-jinxi-river',
    name: '清溪至锦溪江南主江航线',
    waypoints: [
      [-180, 165],
      [220, 215],
      [680, 125],
      [1260, 175],
    ],
    ships: [
      { kind: 'passenger', initProgress: 0.32, speed: 2.65, scale: 0.92 },
      { kind: 'cargo', initProgress: 0.74, speed: 2.80, scale: 0.94 },
    ],
  },
  {
    id: 'jinxi-bay-cruising',
    name: '锦溪水城外江商旅航线',
    waypoints: [
      [3480, 360],
      [3960, 440],
      [4380, 480],
      [4820, 360],
    ],
    ships: [
      { kind: 'passenger', initProgress: 0.25, speed: 2.75, scale: 0.96 },
      { kind: 'cargo', initProgress: 0.70, speed: 2.95, scale: 0.98 },
    ],
  },
]);

// ============================================================================
// 几何参数化曲面工具（与 boat.js 同源：连续样条放样网格 + 弧形圆管 + 顶点木纹着色合并）
// 彻底摒弃任何 BoxGeometry 积木拼船体！
// ============================================================================
function gridGeometry(rows, cols, sample) {
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const p = sample(i, j);
      positions.push(p[0], p[1], p[2]);
      uvs.push(i / (rows - 1), j / (cols - 1));
    }
  }
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = a + cols, c = a + 1, d = b + 1;
      indices.push(a, b, c, c, b, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function tubeGeometry(points, radius, radial = 7, segments = null) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, segments ?? Math.max(10, points.length * 4), radius, radial, false);
}

function boxPart(size, position, rotation = null) {
  const g = new THREE.BoxGeometry(...size);
  if (rotation) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)));
  g.translate(...position);
  return g;
}

function cylPart(rTop, rBot, h, position, rotation = null, segs = 10) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1, false);
  if (rotation) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)));
  g.translate(...position);
  return g;
}

function tintGeometry(geometry, colorHex, shadeFn = null) {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  if (!nonIndexed.attributes.normal) nonIndexed.computeVertexNormals();
  const pos = nonIndexed.attributes.position;
  const count = pos.count;
  if (!nonIndexed.attributes.uv) {
    nonIndexed.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  const colors = new Float32Array(count * 3);
  const base = new THREE.Color(colorHex);
  const tmp = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const f = shadeFn ? shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i), i) : 1;
    tmp.copy(base).multiplyScalar(f);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  nonIndexed.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return nonIndexed;
}

function assembleShipBuckets(parent, items, materialMap) {
  const buckets = new Map();
  for (const item of items) {
    if (!item?.geometry) continue;
    if (!buckets.has(item.mat)) buckets.set(item.mat, []);
    buckets.get(item.mat).push(tintGeometry(item.geometry, item.color ?? 0xffffff, item.shade ?? null));
  }
  const meshes = [];
  for (const [matKey, geoms] of buckets) {
    const merged = geoms.length === 1 ? geoms[0] : mergeGeometries(geoms, false);
    if (geoms.length > 1) geoms.forEach(g => g.dispose());
    if (!merged) continue;
    const mat = materialMap[matKey];
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = `song-ship-part-${matKey}`;
    mesh.castShadow = matKey !== 'windowGlow';
    mesh.receiveShadow = true;
    parent.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

let cachedShipExtraMats = null;
function getShipMaterialMap() {
  const boatMats = createBoatMaterials();
  if (!cachedShipExtraMats) {
    cachedShipExtraMats = {
      celadonRoof: new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.04,
        side: THREE.DoubleSide,
      }),
      windowGlow: new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: 0xffe4a8,
        emissive: 0xd4832a,
        emissiveIntensity: 0.56,
        roughness: 0.52,
      }),
      metal: new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.46,
        metalness: 0.58,
      }),
      sailCloth: createTreasureShipSailTSLMaterial(boatMats.cloth),
    };
  }
  return {
    wood: boatMats.wood,
    bamboo: boatMats.bamboo,
    cloth: boatMats.cloth,
    sailCloth: cachedShipExtraMats.sailCloth,
    straw: boatMats.straw,
    celadonRoof: cachedShipExtraMats.celadonRoof,
    windowGlow: cachedShipExtraMats.windowGlow,
    metal: cachedShipExtraMats.metal,
  };
}

// ============================================================================
// 1. 北宋福船/汴河客船连续放样鱼鳞搭接弧面船壳（局部 +Z 为船首，-Z 为船尾，y=0 为吃水水线）
// 水下船底深潜至 y = -draft (-1.50m)，船首昂起破浪斜首，船尾高翘燕尾舵楼，绝无任何积木折角！
// ============================================================================
const PLANK_TONES = [0x61462b, 0x6b4e31, 0x735537, 0x5d4329, 0x6f5234, 0x664a2e];

function createHullStationEvaluator({
  halfLen = 15.2,
  halfBeam = 3.85,
  draft = 1.48,
  midFreeboard = 1.26,
  bowLift = 1.55,
  sternLift = 1.95,
  bowTransomRatio = 0.20,
  sternTransomRatio = 0.48,
}) {
  // u = 0 为船尾 (-halfLen)，u = 1 为船首 (+halfLen)
  return function evalStation(u) {
    const z = THREE.MathUtils.lerp(-halfLen, halfLen, u);
    // 船宽包络：舯部饱满浑圆，向船首渐收为昂起破浪尖平首，向船尾微收承托舵楼
    const midBell = Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.86));
    const bowShape = smooth01(u / 0.16);
    const fwdShape = smooth01((1 - u) / 0.24);
    const widthFactor = clamp(
      sternTransomRatio * (1 - bowShape) +
      bowTransomRatio * (1 - fwdShape) +
      (0.28 + 0.72 * Math.pow(midBell, 0.72)) * bowShape * fwdShape,
      0.16,
      1.04,
    );
    const beamHere = halfBeam * widthFactor;

    // 龙骨线：舯部深吃水 -draft，向首尾平滑上扬形成破浪首滑水线与尾舵水流通道
    const sternSweep = Math.pow(Math.max(0, 0.24 - u) / 0.24, 1.85);
    const bowSweep = Math.pow(Math.max(0, u - 0.74) / 0.26, 1.95);
    const keelY = -draft * (1 - 0.76 * sternSweep - 0.88 * bowSweep) + 0.36 * bowSweep + 0.42 * sternSweep;

    // 船舷弧形舷弧线（Sheer line）：北宋船经典的“两头高翘、中腰平阔”飞凫弧线
    const sternRise = sternLift * Math.pow(Math.max(0, 0.36 - u) / 0.36, 1.72);
    const bowRise = bowLift * Math.pow(Math.max(0, u - 0.66) / 0.34, 1.78);
    const sheerY = midFreeboard + sternRise + bowRise;
    const deckY = sheerY - 0.22;

    // 外飘（Flare）：上部船舷优雅外扩压浪
    const flare = 1.0 + 0.16 * bowSweep + 0.14 * sternSweep;
    return { u, z, beam: beamHere, keelY, sheerY, deckY, flare };
  };
}

function pushLoftedSongHullItems(items, hullCfg, { hasBulwarkRail = true, hasLeeboards = true } = {}) {
  const evalStation = createHullStationEvaluator(hullCfg);
  const rows = 44;
  const strakes = 7;
  const bandEdges = [0, 0.14, 0.28, 0.43, 0.58, 0.73, 0.87, 1.0];

  // 横截面采样：v ∈ [0..1] 自龙骨中线 (0) 经圆润舭部 (bilge) 升至外飘船舷顶 (1)
  const sampleSection = (st, v, clinkerStep = 0) => {
    const s = clamp(v, 0, 1);
    let xRatio, yRatio;
    if (s < 0.46) {
      // 船底微 V 型龙骨向圆舭平滑过渡
      const t = s / 0.46;
      xRatio = Math.sin(t * Math.PI * 0.5) * 0.86;
      yRatio = Math.pow(t, 1.65) * 0.36;
    } else {
      // 圆舭向上经微鼓船腹升至外飘压浪舷顶
      const t = (s - 0.46) / 0.54;
      xRatio = 0.86 + 0.14 * Math.sin(t * Math.PI * 0.62) + 0.08 * t * (st.flare - 1);
      yRatio = 0.36 + 0.64 * Math.pow(t, 0.92);
    }
    const x = st.beam * xRatio + clinkerStep;
    const y = THREE.MathUtils.lerp(st.keelY, st.sheerY, yRatio);
    return [x, y, st.z];
  };

  // 1) 左右对称 7 道连续放样鱼鳞搭接木船板（水线以下涂北宋桐油石灰暗褐防污层，水线以上呈现温润樟木板色差）
  for (const side of [-1, 1]) {
    for (let b = 0; b < strakes; b++) {
      const v0 = bandEdges[b], v1 = bandEdges[b + 1];
      const lapOut = (b % 2) * 0.018 + b * 0.004;
      const isBottom = b <= 2;
      const plankColor = b <= 1 ? 0x35271a : b === 2 ? 0x473422 : PLANK_TONES[b % PLANK_TONES.length];
      items.push({
        mat: 'wood',
        color: plankColor,
        shade: (x, y, z) => (isBottom ? 0.86 : 0.92 + 0.08 * Math.sin(z * 0.45 + b)),
        geometry: gridGeometry(rows, 5, (i, j) => {
          const st = evalStation(i / (rows - 1));
          const v = THREE.MathUtils.lerp(v0, v1, j / 4);
          const p = sampleSection(st, v, lapOut * Math.sin((i / (rows - 1)) * Math.PI));
          return [p[0] * side, p[1], p[2]];
        }),
      });
    }

    // 船舷内壁衬板（让敞开甲板内侧也具有真实木肋板理）
    items.push({
      mat: 'wood',
      color: 0x5c4329,
      geometry: gridGeometry(rows, 4, (i, j) => {
        const st = evalStation(i / (rows - 1));
        const v = THREE.MathUtils.lerp(0.68, 1.0, j / 3);
        const p = sampleSection(st, v, -0.09);
        return [p[0] * side, Math.max(st.deckY - 0.05, p[1] - 0.03), p[2]];
      }),
    });
  }

  // 2) 船首斜昂压浪封板（北宋平首/昂首压浪板）与船尾飞翘艉封板（无缝闭合首尾，绝不漏缝）
  for (const [uEnd, tintCol] of [[0, 0x533b24], [1, 0x5b4128]]) {
    const st = evalStation(uEnd);
    items.push({
      mat: 'wood',
      color: tintCol,
      geometry: gridGeometry(9, 11, (i, j) => {
        const v = i / 8;
        const across = (j / 10) * 2 - 1;
        const edge = sampleSection(st, v, 0.01);
        const camberZ = uEnd === 1 ? (1 - across * across) * 0.28 : -(1 - across * across) * 0.34;
        return [edge[0] * across, edge[1], st.z + camberZ];
      }),
    });
  }

  // 3) 微拱木缝主甲板（带横向排水微拱 Camber 与纵向木板纹理）
  items.push({
    mat: 'wood',
    color: 0x876744,
    shade: (x, y, z) => 0.93 + 0.07 * Math.sin(x * 14.0),
    geometry: gridGeometry(rows, 11, (i, j) => {
      const st = evalStation(i / (rows - 1));
      const across = (j / 10) * 2 - 1;
      const edge = sampleSection(st, 0.84, -0.05);
      const camber = (1 - across * across) * 0.14;
      return [edge[0] * across, st.deckY + camber, st.z];
    }),
  });

  // 4) 弧形重木护舷大柁木（上下双道防撞护舷圆木 + 船舷压顶木栏 + 龙骨首尾脊木）
  for (const side of [-1, 1]) {
    const upperWalePts = [], lowerWalePts = [], capRailPts = [];
    for (let i = 0; i <= 22; i++) {
      const st = evalStation(i / 22);
      const pCap = sampleSection(st, 1.0, 0.02);
      const pUp = sampleSection(st, 0.83, 0.06);
      const pLo = sampleSection(st, 0.58, 0.06);
      capRailPts.push([pCap[0] * side, pCap[1] + 0.03, pCap[2]]);
      upperWalePts.push([pUp[0] * side, pUp[1], pUp[2]]);
      lowerWalePts.push([pLo[0] * side, pLo[1], pLo[2]]);
    }
    items.push({ mat: 'wood', color: 0x47321f, geometry: tubeGeometry(capRailPts, 0.085, 8, 44) });
    items.push({ mat: 'wood', color: 0x3e2b1b, geometry: tubeGeometry(upperWalePts, 0.105, 8, 44) });
    items.push({ mat: 'wood', color: 0x322215, geometry: tubeGeometry(lowerWalePts, 0.095, 8, 44) });

    // 甲板内侧顺弧木肋立柱（每侧 14 根真实船肋头）
    for (let r = 2; r <= 20; r += 2) {
      const st = evalStation(r / 22);
      const pIn = sampleSection(st, 0.92, -0.07);
      items.push({
        mat: 'wood',
        color: 0x4a3421,
        geometry: boxPart([0.10, Math.max(0.28, pIn[1] - st.deckY + 0.12), 0.11], [pIn[0] * side, (pIn[1] + st.deckY) * 0.5, st.z]),
      });
    }

    if (hasBulwarkRail) {
      const railPts = [];
      for (let i = 3; i <= 19; i++) {
        const st = evalStation(i / 22);
        const pCap = sampleSection(st, 1.0, 0.0);
        railPts.push([pCap[0] * side, pCap[1] + 0.42, pCap[2]]);
        if (i % 2 === 1) {
          items.push({
            mat: 'wood',
            color: 0x5c3e26,
            geometry: cylPart(0.036, 0.042, 0.44, [pCap[0] * side, pCap[1] + 0.22, pCap[2]], null, 6),
          });
        }
      }
      items.push({ mat: 'wood', color: 0x7a3328, geometry: tubeGeometry(railPts, 0.042, 7, 32) });
    }
  }

  // 弯曲龙骨与昂扬首柱、尾柱（连续弧木收边）
  const spinePts = [];
  for (let i = 0; i <= 24; i++) {
    const st = evalStation(i / 24);
    spinePts.push([0, st.keelY - 0.04, st.z]);
  }
  const stBow = evalStation(1), stStern = evalStation(0);
  spinePts.push([0, stBow.sheerY + 0.16, stBow.z + 0.30]);
  items.push({ mat: 'wood', color: 0x342417, geometry: tubeGeometry(spinePts, 0.12, 8, 50) });

  // 船首两侧宋代传统「船眼（龙目护航圆雕）」与船首系缆横梁将军柱（绝非突兀黄方块圆管！）
  for (const side of [-1, 1]) {
    const stEye = evalStation(0.93);
    const pEye = sampleSection(stEye, 0.84, 0.06);
    items.push({
      mat: 'wood',
      color: 0xd8c8a2,
      geometry: cylPart(0.24, 0.24, 0.06, [pEye[0] * side, pEye[1], pEye[2]], [0, 0, Math.PI * 0.5], 12),
    });
    items.push({
      mat: 'metal',
      color: 0x222426,
      geometry: cylPart(0.11, 0.11, 0.08, [(pEye[0] + 0.02) * side, pEye[1], pEye[2] + 0.03], [0, 0, Math.PI * 0.5], 10),
    });

    // 船首猫头吊锚架（Cathead）+ 悬垂四爪精铁锚 + 盘绕麻缆
    const stCat = evalStation(0.89);
    const pCat = sampleSection(stCat, 0.96, 0.0);
    items.push({
      mat: 'wood',
      color: 0x4a3420,
      geometry: boxPart([0.95, 0.14, 0.16], [pCat[0] * side + side * 0.30, pCat[1] + 0.06, stCat.z], [0, side * 0.25, side * 0.10]),
    });
    const ax = pCat[0] * side + side * 0.62, ay = pCat[1] - 0.58, az = stCat.z;
    items.push({ mat: 'straw', color: 0xb9a477, geometry: cylPart(0.020, 0.020, 0.68, [ax, pCat[1] - 0.24, az], null, 6) });
    items.push({ mat: 'metal', color: 0x3b3d3f, geometry: cylPart(0.038, 0.045, 0.86, [ax, ay - 0.18, az], null, 7) });
    for (let f = 0; f < 4; f++) {
      const fa = (f / 4) * TAU + 0.4;
      items.push({
        mat: 'metal',
        color: 0x36383a,
        geometry: tubeGeometry([
          [ax, ay - 0.56, az],
          [ax + Math.cos(fa) * 0.24, ay - 0.62, az + Math.sin(fa) * 0.24],
          [ax + Math.cos(fa) * 0.36, ay - 0.40, az + Math.sin(fa) * 0.36],
        ], 0.028, 6, 8),
      });
    }
  }

  // 船首双柱系缆将军柱与盘绕粗麻缆卷
  const stBitts = evalStation(0.87);
  for (const sx of [-0.46, 0.46]) {
    items.push({ mat: 'wood', color: 0x46311e, geometry: boxPart([0.16, 0.68, 0.16], [sx, stBitts.deckY + 0.34, stBitts.z]) });
  }
  items.push({ mat: 'wood', color: 0x583e26, geometry: boxPart([1.32, 0.14, 0.15], [0, stBitts.deckY + 0.54, stBitts.z]) });
  for (let c = 0; c < 3; c++) {
    const coil = new THREE.TorusGeometry(0.32 - c * 0.04, 0.048, 6, 16);
    coil.rotateX(Math.PI * 0.5);
    coil.translate(0.88, stBitts.deckY + 0.12 + c * 0.075, stBitts.z - 0.55);
    items.push({ mat: 'straw', color: 0xbba476, geometry: coil });
  }

  // 5) 船腰两侧可升降硬木披水板（Leeboards，中国古帆船抗横漂标志构件！）
  if (hasLeeboards) {
    const stLee = evalStation(0.54);
    const pLee = sampleSection(stLee, 0.78, 0.10);
    for (const side of [-1, 1]) {
      const boardPts = gridGeometry(9, 5, (i, j) => {
        const t = i / 8; // 0 = 枢轴顶, 1 = 水下圆弧板底
        const w = (0.32 + 0.56 * Math.sin(t * Math.PI * 0.82)) * ((j / 4) - 0.5);
        return [
          pLee[0] * side + side * (0.06 + t * 0.05),
          pLee[1] + 0.25 - t * 1.85,
          stLee.z - t * 0.62 + w,
        ];
      });
      items.push({ mat: 'wood', color: 0x4f3822, geometry: boardPts });
      items.push({ mat: 'metal', color: 0x42403c, geometry: cylPart(0.06, 0.06, 0.18, [pLee[0] * side + side * 0.05, pLee[1] + 0.18, stLee.z], [0, 0, Math.PI * 0.5], 8) });
    }
  }

  // 6) 船尾开孔平衡升降大木舵（北宋造船黑科技：菱形水孔减阻大舵叶 + 舵杆）与双支船尾大摇橹
  const rudderZ = stStern.z - 0.35;
  items.push({
    mat: 'wood',
    color: 0x46311e,
    geometry: cylPart(0.11, 0.12, stStern.sheerY - stStern.keelY + 1.1, [0, (stStern.sheerY + stStern.keelY) * 0.5 + 0.25, rudderZ], [0.16, 0, 0], 8),
  });
  items.push({
    mat: 'wood',
    color: 0x573d25,
    geometry: gridGeometry(8, 5, (i, j) => {
      const t = i / 7;
      const u = j / 4;
      return [
        (u === 0 || u === 1 ? 0 : (u < 0.5 ? -0.05 : 0.05)),
        THREE.MathUtils.lerp(stStern.keelY - 0.18, stStern.sheerY - 0.55, t),
        rudderZ - 0.12 - (1 - t * 0.45) * 1.45 * Math.sin(u * Math.PI * 0.5 + 0.2),
      ];
    }),
  });
  // 双支弯曲船尾大摇橹（大橹入水斜伸）
  for (const side of [-1, 1]) {
    const pSternSide = sampleSection(evalStation(0.06), 0.94, 0.04);
    items.push({
      mat: 'wood',
      color: 0x6b4e31,
      geometry: tubeGeometry([
        [side * (pSternSide[0] - 0.45), stStern.deckY + 0.72, stStern.z + 1.35],
        [side * (pSternSide[0] + 0.10), stStern.sheerY - 0.08, stStern.z + 0.35],
        [side * (pSternSide[0] + 0.65), -0.45, stStern.z - 2.35],
        [side * (pSternSide[0] + 0.85), -0.92, stStern.z - 3.95],
      ], 0.058, 7, 18),
    });
    items.push({
      mat: 'wood',
      color: 0x765738,
      geometry: boxPart([0.06, 0.34, 1.55], [side * (pSternSide[0] + 0.78), -0.74, stStern.z - 3.35], [0.28, side * -0.18, 0.22]),
    });
  }

  return evalStation;
}

// ============================================================================
// 2. 宋式弧面反宇飞檐瓦顶与精雕木构船舱（支摘格扇花窗 + 撑杆斜支窗扇 + 平坐美人靠）
// 彻底取代先前生硬白盒子与黄方块窗户！
// ============================================================================
function pushSongCurvedCabinRoof(items, cx, baseY, cz, width, length, rise, matKey = 'celadonRoof', roofColor = 0x355159) {
  const halfW = width * 0.5;
  const halfL = length * 0.5;
  // 真实北宋反宇弧面两坡悬山/歇山船楼瓦顶（带屋面凹曲与四角微翘飞檐！）
  for (const side of [-1, 1]) {
    items.push({
      mat: matKey,
      color: roofColor,
      shade: (x, y, z) => 0.88 + 0.12 * Math.sin(z * 14.0), // 模拟筒瓦垄沟明暗
      geometry: gridGeometry(15, 8, (i, j) => {
        const u = (i / 14) * 2 - 1; // -1 .. +1 沿船长
        const s = j / 7;            // 0 (正脊) -> 1 (飞檐口)
        const cornerFlip = Math.pow(Math.abs(u), 2.4) * (0.18 + 0.20 * s);
        const sagCurve = Math.pow(1 - s, 1.48); // 北宋反宇下凹屋面曲线
        const x = cx + side * s * halfW * (1 + 0.06 * Math.pow(Math.abs(u), 2));
        const y = baseY + rise * sagCurve + cornerFlip;
        const z = cz + u * halfL * (1 + 0.04 * s);
        return [x, y, z];
      }),
    });
  }
  // 瓦顶正脊、鸱吻翘角与山面博风板/悬鱼
  const ridgePts = [];
  for (let i = 0; i <= 12; i++) {
    const u = (i / 12) * 2 - 1;
    ridgePts.push([cx, baseY + rise + Math.pow(Math.abs(u), 2.4) * 0.24 + 0.05, cz + u * halfL * 1.02]);
  }
  items.push({ mat: matKey, color: 0x263b42, geometry: tubeGeometry(ridgePts, 0.075, 7, 24) });
  for (const end of [-1, 1]) {
    // 鸱吻脊兽翘尾
    items.push({
      mat: matKey,
      color: 0x2c444c,
      geometry: boxPart([0.14, 0.34, 0.24], [cx, baseY + rise + 0.36, cz + end * halfL * 1.01], [end * -0.25, 0, 0]),
    });
    // 前后山花木博风板与镂雕木隔扇山尖
    items.push({
      mat: 'wood',
      color: 0x6b4d2f,
      geometry: gridGeometry(3, 7, (i, j) => {
        const t = i / 2;
        const a = (j / 6) * 2 - 1;
        const w = (1 - t) * halfW * 0.88;
        return [cx + a * w, baseY + t * rise * 0.96, cz + end * (halfL * 0.86)];
      }),
    });
  }
  // 檐下椽子飞椽底板
  items.push({
    mat: 'wood',
    color: 0x523922,
    geometry: boxPart([width * 0.94, 0.06, length * 0.94], [cx, baseY + 0.02, cz]),
  });
}

function pushCarvedTimberDeckhouse(items, {
  cx = 0,
  baseY = 1.1,
  cz = 0,
  width = 4.6,
  height = 2.25,
  length = 11.2,
  bays = 5,
  hasProppedShutters = true,
  hasWrapBalcony = true,
  balconyExtraW = 0.72,
  balconyExtraL = 0.72,
}) {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const bayLen = length / bays;
  const waistH = height * 0.36;

  // 1) 平坐挑台木铺板与挑梁斗拱（美人靠回廊承重挑梁）
  if (hasWrapBalcony) {
    const bw = width + balconyExtraW * 2;
    const bl = length + balconyExtraL * 2;
    items.push({ mat: 'wood', color: 0x785838, geometry: boxPart([bw, 0.11, bl], [cx, baseY + 0.055, cz]) });
    for (let k = 0; k <= bays + 1; k++) {
      const bz = cz - bl * 0.46 + (k / (bays + 1)) * bl * 0.92;
      items.push({ mat: 'wood', color: 0x4b3420, geometry: boxPart([bw + 0.16, 0.10, 0.12], [cx, baseY - 0.04, bz]) });
    }
    // 四周精雕「宋式鹅颈美人靠」栏杆与望柱
    const rx = bw * 0.5 - 0.08, rz = bl * 0.5 - 0.08;
    for (const side of [-1, 1]) {
      items.push({ mat: 'wood', color: 0x7d3528, geometry: boxPart([0.07, 0.065, bl - 0.12], [cx + side * rx, baseY + 0.68, cz]) });
      items.push({ mat: 'wood', color: 0x62452b, geometry: boxPart([0.06, 0.08, bl - 0.12], [cx + side * rx, baseY + 0.34, cz]) });
      for (let p = 0; p <= bays + 2; p++) {
        const pz = cz - rz + (p / (bays + 2)) * (rz * 2);
        items.push({ mat: 'wood', color: 0x4e3621, geometry: boxPart([0.085, 0.78, 0.085], [cx + side * rx, baseY + 0.42, pz]) });
      }
    }
    for (const end of [-1, 1]) {
      items.push({ mat: 'wood', color: 0x7d3528, geometry: boxPart([bw - 0.12, 0.065, 0.07], [cx, baseY + 0.68, cz + end * rz]) });
      items.push({ mat: 'wood', color: 0x62452b, geometry: boxPart([bw - 0.12, 0.08, 0.06], [cx, baseY + 0.34, cz + end * rz]) });
      for (const px of [-rx, -rx * 0.36, rx * 0.36, rx]) {
        items.push({ mat: 'wood', color: 0x4e3621, geometry: boxPart([0.085, 0.78, 0.085], [cx + px, baseY + 0.42, cz + end * rz]) });
      }
    }
  }

  const floorTop = baseY + (hasWrapBalcony ? 0.11 : 0);

  // 2) 木构舱体：下部雕花楠木裙板 + 上部退入式透光绢纱格扇 + 外框立柱阑额普拍枋（彻底告别白墙立方体！）
  items.push({
    mat: 'wood',
    color: 0x6d4f32,
    geometry: boxPart([width - 0.14, waistH, length - 0.14], [cx, floorTop + waistH * 0.5, cz]),
  });
  // 内退暖光绢窗芯（被外层密集木棂格扇包裹）
  items.push({
    mat: 'windowGlow',
    color: 0xffdfa0,
    geometry: boxPart([width - 0.26, height - waistH - 0.24, length - 0.26], [cx, floorTop + waistH + (height - waistH - 0.24) * 0.5, cz]),
  });
  // 顶部阑额、普拍枋木梁框
  items.push({
    mat: 'wood',
    color: 0x533a23,
    geometry: boxPart([width + 0.06, 0.24, length + 0.06], [cx, floorTop + height - 0.12, cz]),
  });
  // 腰华板横枋
  items.push({
    mat: 'wood',
    color: 0x4e3620,
    geometry: boxPart([width + 0.04, 0.11, length + 0.04], [cx, floorTop + waistH, cz]),
  });

  // 3) 两侧开间木柱、精细直棂支摘格扇窗棂与斜撑开启窗扇（《清明上河图》标志性“支摘窗”！）
  for (const side of [-1, 1]) {
    const wx = cx + side * hw;
    for (let b = 0; b <= bays; b++) {
      const pz = cz - hl + b * bayLen;
      // 檐柱
      items.push({
        mat: 'wood',
        color: 0x48311d,
        geometry: cylPart(0.075, 0.082, height, [wx, floorTop + height * 0.5, pz], null, 8),
      });
      if (b < bays) {
        const midZ = pz + bayLen * 0.5;
        // 裙板浮雕框线
        items.push({
          mat: 'wood',
          color: 0x583d25,
          geometry: boxPart([0.06, waistH * 0.68, bayLen * 0.78], [wx, floorTop + waistH * 0.5, midZ]),
        });
        // 窗间三道竖向直棂木条 + 横向窗框（把绢光分隔为真实宋式花格窗，绝非整块黄贴片！）
        for (const sub of [-0.30, 0, 0.30]) {
          items.push({
            mat: 'wood',
            color: 0x4c3420,
            geometry: boxPart([0.055, height - waistH - 0.22, 0.055], [wx, floorTop + waistH + (height - waistH - 0.22) * 0.5, midZ + sub * bayLen]),
          });
        }
        items.push({
          mat: 'wood',
          color: 0x4c3420,
          geometry: boxPart([0.06, 0.055, bayLen - 0.12], [wx, floorTop + waistH + (height - waistH) * 0.48, midZ]),
        });

        // 隔间向外斜撑开启的宋式支摘窗上扇 + 细木支窗撑杆！
        if (hasProppedShutters && b % 2 === 1) {
          const hingeY = floorTop + height - 0.26;
          const shutterLen = bayLen * 0.80;
          items.push({
            mat: 'wood',
            color: 0x785838,
            geometry: boxPart([0.56, 0.045, shutterLen], [wx + side * 0.26, hingeY - 0.10, midZ], [0, 0, side * -0.38]),
          });
          items.push({
            mat: 'wood',
            color: 0x5a4027,
            geometry: cylPart(0.016, 0.016, 0.52, [wx + side * 0.24, hingeY - 0.30, midZ], [0, 0, side * 0.62], 5),
          });
        }
      }
    }
  }

  // 4) 前后山墙雕花隔扇门与牌匾木框
  for (const end of [-1, 1]) {
    const ez = cz + end * hl;
    items.push({
      mat: 'wood',
      color: 0x62462b,
      geometry: boxPart([width - 0.24, height - 0.22, 0.08], [cx, floorTop + (height - 0.22) * 0.5, ez]),
    });
    // 双扇格扇木门与门簪
    items.push({
      mat: 'wood',
      color: 0x48311d,
      geometry: boxPart([1.18, height * 0.78, 0.12], [cx, floorTop + height * 0.39, ez + end * 0.02]),
    });
    items.push({
      mat: 'wood',
      color: 0xb98d3b,
      geometry: boxPart([1.65, 0.36, 0.10], [cx, floorTop + height - 0.32, ez + end * 0.06]),
    });
  }
}

// ============================================================================
// 3. 三维鼓风弧面硬帆与竹帆骨（Lofted Billowed Junk Lug-Sail + Curved Bamboo Battens + Sheet Fan）
// ============================================================================
function pushBillowedSongJunkSail(items, {
  mastX = 0,
  deckY = 1.2,
  mastZ = 0,
  mastHeight = 13.5,
  sailWidth = 5.4,
  sailHeight = 7.8,
  sailBottomY = 3.2,
  yawAngle = 0.18,
  camber = 0.74,
  sailColor = 0xe0d3b6,
  battenCount = 7,
  hasCrowNest = false,
}) {
  // 锥形杉木大桅杆 + 夹桅木桅座（乌木鱼梁）
  items.push({
    mat: 'wood',
    color: 0x4e3722,
    geometry: cylPart(0.11, 0.21, mastHeight, [mastX, deckY + mastHeight * 0.5 - 0.2, mastZ], null, 10),
  });
  items.push({
    mat: 'wood',
    color: 0x3f2b1a,
    geometry: boxPart([0.62, 0.95, 0.78], [mastX, deckY + 0.42, mastZ]),
  });

  if (hasCrowNest) {
    // 桅顶望斗与长风招旗
    const topY = deckY + mastHeight - 0.85;
    items.push({
      mat: 'bamboo',
      color: 0x8b7044,
      geometry: cylPart(0.46, 0.34, 0.55, [mastX, topY, mastZ], null, 10),
    });
    items.push({
      mat: 'sailCloth',
      color: 0xb23b2c,
      geometry: gridGeometry(8, 3, (i, j) => {
        const t = i / 7;
        const v = (j / 2) - 0.5;
        return [
          mastX + Math.sin(t * 4.2) * 0.16,
          deckY + mastHeight + 0.15 + v * (0.28 * (1 - t * 0.65)),
          mastZ - t * 2.15,
        ];
      }),
    });
  }

  // 左右船舷稳桅支索（Shrouds）
  for (const side of [-1, 1]) {
    for (const zOff of [-0.9, 0.9]) {
      items.push({
        mat: 'straw',
        color: 0x5c503e,
        geometry: tubeGeometry([
          [mastX + side * 2.85, deckY + 0.35, mastZ + zOff],
          [mastX + side * 0.12, deckY + mastHeight * 0.84, mastZ],
        ], 0.018, 5, 8),
      });
    }
  }

  // 三维鼓风弧面帆面采样（绕桅杆微偏转 yawAngle，受风向船首鼓出圆润抛物面弧度 camber）
  const cosY = Math.cos(yawAngle), sinY = Math.sin(yawAngle);
  const evalSailPoint = (u, v) => {
    // u ∈ [0..1] 自帆底至帆顶（顶部斜挑微收呈典型宋代扇形硬帆轮廓）；v ∈ [0..1] 横跨帆面
    const topRack = u * 0.42;
    const widthScale = 1.0 - 0.16 * Math.pow(u, 1.5);
    const localAcross = ((v - 0.36) * sailWidth * widthScale);
    const localY = sailBottomY + u * sailHeight + (v - 0.36) * topRack * 1.1;
    // 鼓风凸肚曲面 + 竹骨间微百叶波纹
    const belly = Math.sin(Math.PI * clamp(v, 0, 1)) * (0.35 + 0.65 * Math.sin(Math.PI * clamp(u, 0.04, 0.96))) * camber;
    const pleat = Math.abs(Math.sin(u * Math.PI * (battenCount - 1))) * 0.055;
    const lx = localAcross * cosY + (belly + pleat) * sinY;
    const lz = -localAcross * sinY + (belly + pleat) * cosY + 0.16;
    return [mastX + lx, localY, mastZ + lz];
  };

  items.push({
    mat: 'sailCloth',
    color: sailColor,
    shade: (x, y) => 0.92 + 0.08 * Math.sin(y * 3.8),
    geometry: gridGeometry(20, 14, (i, j) => evalSailPoint(i / 19, j / 13)),
  });

  // 弧形横向竹帆骨（紧贴鼓风帆面）+ 上下木帆桁 + 尾部千斤缭绳扇形收束！
  const sheetAnchor = [mastX - sinY * 1.2, deckY + 0.85, mastZ - 4.2];
  for (let b = 0; b < battenCount; b++) {
    const u = b / (battenCount - 1);
    const pts = [];
    for (let j = 0; j <= 8; j++) {
      const p = evalSailPoint(u, j / 8);
      pts.push([p[0], p[1], p[2] + 0.02]);
    }
    const isYard = b === 0 || b === battenCount - 1;
    items.push({
      mat: isYard ? 'wood' : 'bamboo',
      color: isYard ? 0x5c4026 : 0x8f7546,
      geometry: tubeGeometry(pts, isYard ? 0.058 : 0.032, 6, 16),
    });
    // 每根竹帆骨后缘引出缭绳汇聚至甲板缭桩（中国硬帆标志性的扇形千斤缭索！）
    if (b % 2 === 0) {
      const leechPt = pts[pts.length - 1];
      items.push({
        mat: 'straw',
        color: 0x847356,
        geometry: tubeGeometry([leechPt, sheetAnchor], 0.012, 4, 6),
      });
    }
  }
}

// ============================================================================
// 4. 竹篾编织弧形拱篷（箦蓬货舱盖 / 船首茶棚，采用 boat.js 同款蔑席凹凸纹理！）
// ============================================================================
function pushArchedBambooCanopy(items, cx, baseY, cz, width, rise, length, ribCount = 6) {
  const halfW = width * 0.5;
  const halfL = length * 0.5;
  items.push({
    mat: 'bamboo',
    color: 0xa48a57,
    shade: (x, y, z) => 0.90 + 0.10 * Math.cos(z * 6.0),
    geometry: gridGeometry(16, 13, (i, j) => {
      const u = (i / 15) * 2 - 1;
      const a = (j / 12) * Math.PI;
      return [
        cx - Math.cos(a) * halfW,
        baseY + Math.sin(a) * rise,
        cz + u * halfL,
      ];
    }),
  });
  for (let r = 0; r < ribCount; r++) {
    const rz = cz - halfL + (r / (ribCount - 1)) * length;
    const ribPts = [];
    for (let j = 0; j <= 10; j++) {
      const a = (j / 10) * Math.PI;
      ribPts.push([cx - Math.cos(a) * (halfW + 0.03), baseY + Math.sin(a) * (rise + 0.03), rz]);
    }
    items.push({ mat: 'wood', color: 0x5e4328, geometry: tubeGeometry(ribPts, 0.038, 6, 16) });
  }
}

// ============================================================================
// A. 北宋五桅跨海/漕运大宝船（泉州宋代海船 + 汴河纲运巨舶，长 ~31m，0 积木流线弧壳！）
// ============================================================================
export function buildGrandCargoTreasureShip(scaleOrOpts = 1, seedArg = 1) {
  const scale = typeof scaleOrOpts === 'object' && scaleOrOpts !== null
    ? (scaleOrOpts.scale ?? 1)
    : (scaleOrOpts ?? 1);
  const seed = typeof scaleOrOpts === 'object' && scaleOrOpts !== null
    ? (scaleOrOpts.seed ?? seedArg ?? 1)
    : (seedArg ?? 1);
  const ship = new THREE.Group();
  ship.name = 'song-cargo-treasure-ship';
  const items = [];

  const evalStation = pushLoftedSongHullItems(items, {
    halfLen: 15.2,
    halfBeam: 3.95,
    draft: 1.52,
    midFreeboard: 1.32,
    bowLift: 1.68,
    sternLift: 2.15,
    bowTransomRatio: 0.22,
    sternTransomRatio: 0.50,
  });

  const midDeckY = evalStation(0.52).deckY + 0.12;
  const sternDeckY = evalStation(0.16).deckY + 0.10;
  const bowDeckY = evalStation(0.80).deckY + 0.10;

  // 1) 中舱双座竹篾拱顶「箦蓬」防水货舱 + 舱间捆扎青花瓷木箱、丝绸包袱与封泥酒坛堆！
  pushArchedBambooCanopy(items, 0, midDeckY + 0.36, 3.6, 5.1, 1.32, 4.8, 6);
  pushArchedBambooCanopy(items, 0, midDeckY + 0.36, -2.2, 5.2, 1.38, 5.0, 6);
  items.push({ mat: 'wood', color: 0x583e25, geometry: boxPart([5.2, 0.42, 4.9], [0, midDeckY + 0.18, 3.6]) });
  items.push({ mat: 'wood', color: 0x583e25, geometry: boxPart([5.3, 0.42, 5.1], [0, midDeckY + 0.18, -2.2]) });

  // 甲板露天货物：木条加固瓷器箱、麻布粮袋与宜兴陶酒瓮
  for (const [gx, gz, gw, gh, gd] of [
    [-1.65, 0.75, 1.15, 0.85, 1.05],
    [1.62, 0.72, 1.10, 0.82, 1.02],
    [-1.45, 6.75, 1.05, 0.78, 0.98],
    [1.48, 6.68, 1.02, 0.76, 0.96],
  ]) {
    items.push({ mat: 'wood', color: 0x86643f, geometry: boxPart([gw, gh, gd], [gx, midDeckY + gh * 0.5, gz], [0, gx * 0.08, 0]) });
    items.push({ mat: 'straw', color: 0xc2ac7c, geometry: boxPart([gw + 0.05, 0.07, gd + 0.05], [gx, midDeckY + gh * 0.55, gz], [0, gx * 0.08, 0]) });
  }
  for (const [jx, jz] of [[-2.05, -5.2], [-1.55, -5.5], [1.65, -5.2], [2.08, -5.5], [0, 6.9]]) {
    items.push({ mat: 'wood', color: 0x6f4833, geometry: cylPart(0.18, 0.28, 0.62, [jx, midDeckY + 0.31, jz], null, 9) });
    items.push({ mat: 'cloth', color: 0xb63c2e, geometry: cylPart(0.21, 0.19, 0.10, [jx, midDeckY + 0.64, jz], null, 9) });
  }

  // 船首卧式木绞盘（起锚起帆轳辘）
  items.push({ mat: 'wood', color: 0x4b3420, geometry: cylPart(0.22, 0.22, 2.2, [0, bowDeckY + 0.52, 9.6], [0, 0, Math.PI * 0.5], 10) });
  for (const sx of [-1.12, 1.12]) {
    items.push({ mat: 'wood', color: 0x3f2b1a, geometry: boxPart([0.22, 0.78, 0.34], [sx, bowDeckY + 0.39, 9.6]) });
  }

  // 2) 船尾双层重檐雕花舵楼官舱（一层舟师舱 + 二层司南望海官厅 + 飞檐瓦顶）
  pushCarvedTimberDeckhouse(items, {
    cx: 0,
    baseY: sternDeckY,
    cz: -8.6,
    width: 4.5,
    height: 2.18,
    length: 5.8,
    bays: 3,
    hasProppedShutters: true,
    hasWrapBalcony: true,
    balconyExtraW: 0.52,
    balconyExtraL: 0.48,
  });
  pushSongCurvedCabinRoof(items, 0, sternDeckY + 2.24, -8.6, 6.1, 7.0, 0.88, 'celadonRoof', 0x355159);

  pushCarvedTimberDeckhouse(items, {
    cx: 0,
    baseY: sternDeckY + 2.48,
    cz: -9.1,
    width: 3.35,
    height: 1.85,
    length: 4.1,
    bays: 2,
    hasProppedShutters: false,
    hasWrapBalcony: true,
    balconyExtraW: 0.45,
    balconyExtraL: 0.42,
  });
  pushSongCurvedCabinRoof(items, 0, sternDeckY + 4.42, -9.1, 4.9, 5.4, 1.05, 'celadonRoof', 0x2f4b53);

  // 3) 四道鼓风弧面竹骨扇形大硬帆（头桅斜前帆 + 前主桅 + 中大主桅带望斗 + 尾桅）
  pushBillowedSongJunkSail(items, {
    mastX: 0, deckY: bowDeckY, mastZ: 10.8, mastHeight: 9.8,
    sailWidth: 3.8, sailHeight: 5.8, sailBottomY: bowDeckY + 1.8,
    yawAngle: 0.22, camber: 0.56, sailColor: 0xd9c69f, battenCount: 6,
  });
  pushBillowedSongJunkSail(items, {
    mastX: 0, deckY: midDeckY, mastZ: 5.4, mastHeight: 13.8,
    sailWidth: 5.3, sailHeight: 8.2, sailBottomY: midDeckY + 2.9,
    yawAngle: 0.16, camber: 0.78, sailColor: 0xe3d6ba, battenCount: 8,
  });
  pushBillowedSongJunkSail(items, {
    mastX: 0, deckY: midDeckY, mastZ: -0.6, mastHeight: 15.6,
    sailWidth: 6.0, sailHeight: 9.4, sailBottomY: midDeckY + 3.1,
    yawAngle: 0.14, camber: 0.88, sailColor: 0xdfd1b2, battenCount: 9, hasCrowNest: true,
  });
  pushBillowedSongJunkSail(items, {
    mastX: 0, deckY: sternDeckY + 2.4, mastZ: -11.4, mastHeight: 8.2,
    sailWidth: 3.4, sailHeight: 5.0, sailBottomY: sternDeckY + 3.8,
    yawAngle: 0.20, camber: 0.52, sailColor: 0xd5c097, battenCount: 6,
  });

  // 船尾悬挂双宫灯
  for (const sx of [-1.75, 1.75]) {
    items.push({ mat: 'windowGlow', color: 0xffd280, geometry: cylPart(0.18, 0.16, 0.36, [sx, sternDeckY + 4.15, -11.4], null, 8) });
  }

  const matMap = getShipMaterialMap();
  assembleShipBuckets(ship, items, matMap);

  // 船员与押纲账房（挂载于 boat-crew 组，并绑定角色化动态动作：船头瞭望、舱面押纲巡视、船尾推舵摇橹！）
  const crewGroup = new THREE.Group();
  crewGroup.name = 'boat-crew';
  const crewSpecs = [
    { role: 'rafter', pos: [0, bowDeckY + 0.12, 11.8], yaw: 0, hat: true, seed: 11, job: 'lookout' },
    { role: 'villager', pos: [-1.85, midDeckY + 0.12, 1.8], yaw: 1.2, carrying: false, hat: true, seed: 23, job: 'hauler' },
    { role: 'scholar', pos: [0, sternDeckY + 2.60, -6.9], yaw: 0, carrying: false, seed: 37, job: 'overseer' },
    { role: 'rafter', pos: [1.35, sternDeckY + 0.12, -11.2], yaw: Math.PI, hat: true, seed: 49, job: 'helmsman' },
  ];
  const crewActors = [];
  for (const cs of crewSpecs) {
    const fig = buildSongFigure({
      role: cs.role,
      carrying: false,
      hat: Boolean(cs.hat),
      scale: 0.98,
      seed: cs.seed,
    });
    fig.position.set(...cs.pos);
    fig.rotation.y = cs.yaw;
    crewGroup.add(fig);
    crewActors.push({ fig, basePos: [...cs.pos], baseYaw: cs.yaw, job: cs.job, ph: cs.seed * 0.41 });
  }
  ship.add(crewGroup);

  if (scale !== 1) ship.scale.setScalar(scale);
  ship.userData = {
    shipClass: 'cargo-treasure-ship',
    hullLofted: true,
    isGrandTreasureShip: true,
    skipConsolidate: true,
    baseWaterY: 0.02,
    phase: seed * 0.71,
    action: 'row',
    speed: 0,
    animate(time) {
      const ph = ship.userData.phase ?? 0;
      const wind = getGlobalWindState();
      const wStr = wind.strength;
      const headingYaw = ship.rotation.y || 0;
      const crossWind = Math.sin(headingYaw) * wind.dirZ - Math.cos(headingYaw) * wind.dirX;
      const heel = crossWind * wStr * 0.085;
      ship.rotation.z = heel + Math.sin(time * (0.95 + wStr * 0.85) + ph) * (0.014 + wStr * 0.044);
      ship.rotation.x = Math.cos(time * (0.76 + wStr * 0.72) + ph) * (0.008 + wStr * 0.028);
      ship.position.y = Math.sin(time * (1.15 + wStr * 0.95) + ph) * (0.04 + wStr * 0.14);
      for (let i = 0; i < crewActors.length; i++) {
        const a = crewActors[i];
        const t = time + a.ph + ph;
        if (a.job === 'helmsman') {
          a.fig.rotation.x = Math.sin(t * 1.85) * 0.14;
          a.fig.rotation.z = Math.cos(t * 1.85) * 0.08;
          a.fig.rotation.y = a.baseYaw + Math.sin(t * 0.9) * 0.16;
        } else if (a.job === 'lookout') {
          a.fig.rotation.y = a.baseYaw + Math.sin(t * 0.72) * 0.42;
          a.fig.rotation.x = 0.05 + Math.sin(t * 1.4) * 0.04;
        } else if (a.job === 'hauler') {
          const pace = Math.sin(t * 0.65);
          a.fig.position.z = a.basePos[2] + pace * 1.35;
          a.fig.position.y = a.basePos[1] + Math.abs(Math.sin(t * 3.2)) * 0.045;
          a.fig.rotation.y = pace >= 0 ? 0.15 : Math.PI - 0.15;
          a.fig.rotation.x = Math.sin(t * 2.4) * 0.09;
        } else {
          a.fig.rotation.y = a.baseYaw + Math.sin(t * 0.58) * 0.28;
          a.fig.rotation.z = Math.sin(t * 1.15) * 0.04;
        }
      }
    },
  };
  return ship;
}

// ============================================================================
// B. 北宋重檐平坐客运大楼船（复刻《清明上河图》雕梁画栋双层支摘窗客船，长 ~29.5m，0 积木！）
// ============================================================================
export function buildGrandPassengerLouChuan(scaleOrOpts = 1, seedArg = 1) {
  const scale = typeof scaleOrOpts === 'object' && scaleOrOpts !== null
    ? (scaleOrOpts.scale ?? 1)
    : (scaleOrOpts ?? 1);
  const seed = typeof scaleOrOpts === 'object' && scaleOrOpts !== null
    ? (scaleOrOpts.seed ?? seedArg ?? 1)
    : (seedArg ?? 1);
  const ship = new THREE.Group();
  ship.name = 'song-passenger-louchuan';
  const items = [];

  const evalStation = pushLoftedSongHullItems(items, {
    halfLen: 14.4,
    halfBeam: 3.72,
    draft: 1.42,
    midFreeboard: 1.22,
    bowLift: 1.52,
    sternLift: 1.88,
    bowTransomRatio: 0.20,
    sternTransomRatio: 0.46,
  });

  const mainDeckY = evalStation(0.50).deckY + 0.12;
  const bowDeckY = evalStation(0.82).deckY + 0.10;
  const sternDeckY = evalStation(0.14).deckY + 0.10;

  // 1) 一层宽敞雕花楠木支摘窗大客舱（6 开间格扇窗 + 斜支开启窗扇 + 环绕平坐美人靠游廊）
  pushCarvedTimberDeckhouse(items, {
    cx: 0,
    baseY: mainDeckY,
    cz: -0.6,
    width: 4.55,
    height: 2.28,
    length: 13.2,
    bays: 6,
    hasProppedShutters: true,
    hasWrapBalcony: true,
    balconyExtraW: 0.72,
    balconyExtraL: 0.65,
  });
  // 一层四周腰檐瓦披（挑出深远，遮蔽游廊）
  pushSongCurvedCabinRoof(items, 0, mainDeckY + 2.34, -0.6, 6.55, 15.0, 0.72, 'celadonRoof', 0x35535c);

  // 2) 二层凌云雅座重楼（4 开间花窗 + 二层凭栏观江美人靠平坐 + 反宇飞檐歇山大屋顶）
  const upperBaseY = mainDeckY + 2.62;
  pushCarvedTimberDeckhouse(items, {
    cx: 0,
    baseY: upperBaseY,
    cz: -1.1,
    width: 3.48,
    height: 2.02,
    length: 8.8,
    bays: 4,
    hasProppedShutters: true,
    hasWrapBalcony: true,
    balconyExtraW: 0.68,
    balconyExtraL: 0.62,
  });
  pushSongCurvedCabinRoof(items, 0, upperBaseY + 2.08, -1.1, 5.45, 10.6, 1.18, 'celadonRoof', 0x2d4a53);

  // 3) 船首竹编遮阳敞轩凉棚（供士人凭栏品茗赏山，复刻《清明上河图》客船前轩凉棚！）
  const pavZ = 7.6;
  for (const sx of [-1.85, 1.85]) {
    for (const sz of [pavZ - 1.35, pavZ + 1.35]) {
      items.push({ mat: 'wood', color: 0x5c3e25, geometry: cylPart(0.055, 0.062, 2.05, [sx, mainDeckY + 1.05, sz], null, 7) });
    }
  }
  pushArchedBambooCanopy(items, 0, mainDeckY + 2.02, pavZ, 4.1, 0.52, 3.1, 5);
  // 凉棚下品茗长案
  items.push({ mat: 'wood', color: 0x6f4e30, geometry: boxPart([1.25, 0.56, 0.72], [0, mainDeckY + 0.34, pavZ]) });

  // 4) 四角飞檐垂挂宫灯与前后双风帆（前风帆 + 船尾辅帆，留出中段重楼完整视野！）
  for (const [lx, ly, lz] of [
    [-2.48, upperBaseY + 1.98, -6.1],
    [2.48, upperBaseY + 1.98, -6.1],
    [-2.48, upperBaseY + 1.98, 3.9],
    [2.48, upperBaseY + 1.98, 3.9],
    [-2.95, mainDeckY + 2.22, 6.6],
    [2.95, mainDeckY + 2.22, 6.6],
  ]) {
    items.push({ mat: 'windowGlow', color: 0xffd685, geometry: cylPart(0.17, 0.15, 0.34, [lx, ly, lz], null, 8) });
  }

  pushBillowedSongJunkSail(items, {
    mastX: 0, deckY: bowDeckY, mastZ: 10.3, mastHeight: 11.4,
    sailWidth: 4.3, sailHeight: 6.8, sailBottomY: bowDeckY + 2.2,
    yawAngle: -0.18, camber: 0.68, sailColor: 0xe6dac0, battenCount: 7,
  });
  pushBillowedSongJunkSail(items, {
    mastX: 0, deckY: sternDeckY, mastZ: -9.8, mastHeight: 10.4,
    sailWidth: 3.9, sailHeight: 6.1, sailBottomY: sternDeckY + 2.4,
    yawAngle: -0.16, camber: 0.60, sailColor: 0xddd0b3, battenCount: 6,
  });

  const matMap = getShipMaterialMap();
  assembleShipBuckets(ship, items, matMap);

  const crewGroup = new THREE.Group();
  crewGroup.name = 'boat-crew';
  const passengerSpecs = [
    { role: 'scholar', pos: [-0.85, mainDeckY + 0.12, pavZ + 0.2], yaw: 0.35, seed: 61, job: 'talk' },
    { role: 'scholar', pos: [0.95, mainDeckY + 0.12, pavZ - 0.1], yaw: -0.45, seed: 73, job: 'talk' },
    { role: 'scholar', pos: [2.12, upperBaseY + 0.12, -0.4], yaw: Math.PI * 0.5, seed: 89, job: 'stroll' },
    { role: 'washer', pos: [-2.12, upperBaseY + 0.12, 1.2], yaw: -Math.PI * 0.5, seed: 97, job: 'admire' },
    { role: 'rafter', pos: [0, bowDeckY + 0.12, 11.8], yaw: 0, hat: true, seed: 109, job: 'lookout' },
    { role: 'rafter', pos: [-1.2, sternDeckY + 0.12, -11.2], yaw: Math.PI, hat: true, seed: 127, job: 'helmsman' },
  ];
  const paxActors = [];
  for (const ps of passengerSpecs) {
    const fig = buildSongFigure({
      role: ps.role,
      carrying: false,
      hat: Boolean(ps.hat),
      scale: 0.98,
      seed: ps.seed,
    });
    fig.position.set(...ps.pos);
    fig.rotation.y = ps.yaw;
    crewGroup.add(fig);
    paxActors.push({ fig, basePos: [...ps.pos], baseYaw: ps.yaw, job: ps.job, ph: ps.seed * 0.37 });
  }
  ship.add(crewGroup);

  if (scale !== 1) ship.scale.setScalar(scale);
  ship.userData = {
    shipClass: 'passenger-louchuan',
    hullLofted: true,
    isGrandTreasureShip: true,
    skipConsolidate: true,
    baseWaterY: 0.02,
    phase: seed * 0.83,
    action: 'row',
    speed: 0,
    animate(time) {
      const ph = ship.userData.phase ?? 0;
      ship.rotation.z = Math.sin(time * 0.88 + ph) * 0.016;
      ship.rotation.x = Math.cos(time * 0.72 + ph) * 0.009;
      ship.position.y = Math.sin(time * 1.08 + ph) * 0.045;
      for (let i = 0; i < paxActors.length; i++) {
        const a = paxActors[i];
        const t = time + a.ph + ph;
        if (a.job === 'helmsman') {
          a.fig.rotation.x = Math.sin(t * 1.75) * 0.14;
          a.fig.rotation.z = Math.cos(t * 1.75) * 0.08;
        } else if (a.job === 'lookout') {
          a.fig.rotation.y = a.baseYaw + Math.sin(t * 0.78) * 0.38;
        } else if (a.job === 'stroll') {
          const pace = Math.sin(t * 0.55);
          a.fig.position.z = a.basePos[2] + pace * 1.45;
          a.fig.position.y = a.basePos[1] + Math.abs(Math.sin(t * 2.8)) * 0.038;
          a.fig.rotation.y = a.baseYaw + Math.sin(t * 0.55) * 0.25;
        } else {
          a.fig.rotation.y = a.baseYaw + Math.sin(t * 0.92) * 0.24;
          a.fig.rotation.x = Math.sin(t * 1.85) * 0.055;
        }
      }
    },
  };
  return ship;
}

// ============================================================================
// C. 江南丝竹雕花画舫（专供「锦溪江南水城」、内湖与沿江游赏的中型弧壳画舫，长 ~13.8m）
// ============================================================================
// Two glazes, one hull. Only the passengers and the ship transform vary
// between launches. Never clone the animated group or its callbacks.
const bargeHulls = [];
function bargeHull(glaze) {
  if (bargeHulls[glaze]) return bargeHulls[glaze];
  const items = [];

  const evalStation = pushLoftedSongHullItems(items, {
    halfLen: 6.8,
    halfBeam: 1.72,
    draft: 0.72,
    midFreeboard: 0.56,
    bowLift: 0.68,
    sternLift: 0.82,
    bowTransomRatio: 0.24,
    sternTransomRatio: 0.44,
  }, { hasBulwarkRail: false, hasLeeboards: false });

  const deckY = evalStation(0.50).deckY + 0.08;
  pushCarvedTimberDeckhouse(items, {
    cx: 0,
    baseY: deckY,
    cz: -0.2,
    width: 2.35,
    height: 1.68,
    length: 6.4,
    bays: 3,
    hasProppedShutters: true,
    hasWrapBalcony: true,
    balconyExtraW: 0.34,
    balconyExtraL: 0.42,
  });
  pushSongCurvedCabinRoof(
    items, 0, deckY + 1.74, -0.2, 3.45, 7.6, 0.68,
    'celadonRoof', glaze === 0 ? 0x34525a : 0x3b484f,
  );
  // 船头敞轩卷棚小茶台与双红灯笼
  for (const sx of [-0.95, 0.95]) {
    items.push({ mat: 'wood', color: 0x5c3e25, geometry: cylPart(0.04, 0.045, 1.55, [sx, deckY + 0.80, 4.15], null, 6) });
    items.push({ mat: 'windowGlow', color: 0xffd27d, geometry: cylPart(0.12, 0.11, 0.24, [sx * 1.25, deckY + 1.58, 3.65], null, 8) });
  }
  pushArchedBambooCanopy(items, 0, deckY + 1.52, 3.85, 2.25, 0.34, 1.85, 4);

  const parts = assembleShipBuckets(new THREE.Group(), items, getShipMaterialMap());
  const previous = bargeHulls[1 - glaze];
  if (previous) {
    for (const part of parts) {
      if (part.name === 'song-ship-part-celadonRoof') continue;
      const shared = previous.parts.find(p => p.name === part.name);
      if (shared) part.geometry = shared.geometry;
    }
  }
  return bargeHulls[glaze] = {deckY, parts};
}

export function buildJiangnanPleasureBarge(scaleOrOpts = 1, seedArg = 1) {
  const scale = typeof scaleOrOpts === 'object' && scaleOrOpts !== null
    ? (scaleOrOpts.scale ?? 1)
    : (scaleOrOpts ?? 1);
  const seed = typeof scaleOrOpts === 'object' && scaleOrOpts !== null
    ? (scaleOrOpts.seed ?? seedArg ?? 1)
    : (seedArg ?? 1);
  const ship = new THREE.Group();
  ship.name = 'jiangnan-pleasure-barge';
  const {deckY, parts} = bargeHull(seed % 2 === 0 ? 0 : 1);
  for (const part of parts) ship.add(part.clone(false));

  const crewGroup = new THREE.Group();
  crewGroup.name = 'boat-crew';
  const oarsman = buildSongFigure({ role: 'rafter', carrying: false, hat: true, scale: 0.94, seed: seed + 5 });
  oarsman.position.set(0.35, deckY + 0.08, -4.6);
  oarsman.rotation.y = Math.PI;
  const guest = buildSongFigure({ role: 'scholar', carrying: false, hat: false, scale: 0.94, seed: seed + 13 });
  guest.position.set(0, deckY + 0.08, 3.9);
  crewGroup.add(oarsman, guest);
  ship.add(crewGroup);

  if (scale !== 1) ship.scale.setScalar(scale);
  ship.userData = {
    shipClass: 'jiangnan-pleasure-barge',
    hullLofted: true,
    isGrandTreasureShip: true,
    skipConsolidate: true,
    baseWaterY: 0.02,
    action: 'row',
    phase: seed * 1.3,
    speed: 0,
    animate(time) {
      const ph = ship.userData.phase ?? 0;
      ship.rotation.z = Math.sin(time * 1.05 + ph) * 0.018;
      ship.rotation.x = Math.cos(time * 0.84 + ph) * 0.010;
      oarsman.rotation.z = Math.sin(time * 1.9 + ph) * 0.08;
      oarsman.rotation.x = Math.cos(time * 1.9 + ph) * 0.12;
      guest.rotation.y = Math.sin(time * 0.65 + ph) * 0.32;
      guest.rotation.z = Math.sin(time * 1.15 + ph) * 0.04;
    },
  };
  return ship;
}

// ============================================================================
// 主系统：跨图大航道船队编组、航标灯桩与八字破浪白沫尾迹
// ============================================================================
export function createSongTreasureShips({
  root: worldRoot,
  mats,
  groundAt,
  boats,
  builders: { box, beam, roof },
}) {
  const fleetRoot = new THREE.Group();
  fleetRoot.name = 'song-grand-treasure-fleet';
  worldRoot.add(fleetRoot);

  const activeShips = [];
  const placedSites = [];

  for (const route of GRAND_WATERWAY_ROUTES) {
    const validPts = route.waypoints
      .filter(([wx, wz]) => groundAt(wx, wz) < -0.20)
      .map(([wx, wz]) => new THREE.Vector3(wx, 0, wz));
    if (validPts.length < 3) continue;

    const curve = new THREE.CatmullRomCurve3(validPts, false, 'centripetal', 0.35);
    let safe = true;
    for (let s = 0; s <= 40; s++) {
      const pt = curve.getPoint(s / 40);
      if (groundAt(pt.x, pt.z) > -0.15) {
        safe = false;
        break;
      }
    }
    if (!safe) continue;

    const totalLen = curve.getLength();
    const midPt = curve.getPoint(0.5);
    placedSites.push({
      kind: 'ferry',
      label: route.name,
      scrollX: Math.round(worldToScrollX(midPt.x)),
      x: Math.round(midPt.x),
      z: Math.round(midPt.z),
      houses: 0,
    });

    route.ships.forEach((spec, idx) => {
      const ship = spec.kind === 'cargo'
        ? buildGrandCargoTreasureShip(spec.scale ?? 1)
        : buildGrandPassengerLouChuan(spec.scale ?? 1);
      ship.userData.phase = idx * 1.7 + route.id.length * 0.6;
      const p0 = curve.getPoint(spec.initProgress);
      // 船体水线设计在 y=0（水下深潜至 -1.5m），置于 y=0.02 自然半潜入碧波中！
      ship.position.set(p0.x, 0.02, p0.z);
      ship.userData.origin = ship.position.clone();
      fleetRoot.add(ship);
      boats.push(ship);

      activeShips.push({
        routeId: route.id,
        kind: spec.kind,
        ship,
        curve,
        length: totalLen,
        cycleProgress: spec.initProgress * totalLen,
        linearSpeed: spec.speed ?? 3.2,
      });
    });
  }

  // 海门、西塞与云门穿山峡口水上航标灯浮
  const channelBuoys = [];
  const buoyCoords = [
    [-9260, -80], [-9280, -880],
    [-3652, 165], [-3708, -280], [-3652, -780], [-3708, -1080],
    [9240, -90], [9270, -880],
    [-2560, -1350], [8060, -1360],
    [4360, 560],
  ];
  const buoyGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffdfa0,
    emissive: 0xd4832a,
    emissiveIntensity: 0.6,
    roughness: 0.5,
  });
  const celadonBuoyRoof = new THREE.MeshStandardMaterial({ color: 0x35535c, roughness: 0.80 });
  buoyCoords.forEach(([bx, bz], idx) => {
    let sx = bx, sz = bz;
    if (groundAt(sx, sz) > -0.28) {
      for (const [ox, oz] of [[28, 0], [-28, 0], [0, 28], [0, -28]]) {
        if (groundAt(bx + ox, bz + oz) < -0.28) { sx = bx + ox; sz = bz + oz; break; }
      }
    }
    if (groundAt(sx, sz) > -0.25) return;
    const buoy = new THREE.Group();
    buoy.name = `grand-channel-beacon-${idx}`;
    box(buoy, [2.1, 0.36, 2.1], [0, 0.16, 0], mats.darkWood);
    for (const cx of [-0.72, 0.72]) for (const cz of [-0.72, 0.72]) {
      beam(buoy, [cx, 0.25, cz], [cx * 0.46, 3.05, cz * 0.46], 0.065, mats.timber, 5);
    }
    box(buoy, [0.68, 0.78, 0.68], [0, 2.85, 0], buoyGlowMat);
    roof(buoy, 1.35, 1.35, 0.55, [0, 3.25, 0], mats, celadonBuoyRoof);
    buoy.position.set(sx, 0.04, sz);
    fleetRoot.add(buoy);
    channelBuoys.push({ group: buoy, phase: idx * 1.1 });
  });

  // 巨舶专属宽幅双翼八字分波白浪尾迹带
  const WAKE_SEGS = 16;
  const wakePositions = new Float32Array(activeShips.length * 2 * (WAKE_SEGS + 1) * 2 * 3);
  const wakeUvs = [], wakeIndices = [];
  for (let s = 0; s < activeShips.length; s++) {
    for (let side = 0; side < 2; side++) {
      const base = (s * 2 + side) * (WAKE_SEGS + 1) * 2;
      for (let i = 0; i <= WAKE_SEGS; i++) {
        wakeUvs.push(0, i / WAKE_SEGS, 1, i / WAKE_SEGS);
        if (i < WAKE_SEGS) {
          const n = base + i * 2;
          wakeIndices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
        }
      }
    }
  }
  const wakeGeom = new THREE.BufferGeometry();
  wakeGeom.setAttribute('position', new THREE.BufferAttribute(wakePositions, 3).setUsage(THREE.DynamicDrawUsage));
  wakeGeom.setAttribute('uv', new THREE.Float32BufferAttribute(wakeUvs, 2));
  wakeGeom.setIndex(wakeIndices);
  const wakeMat = createBoatWakeTSLMaterial({ colorHex: [0.84, 0.91, 0.82], opacity: 0.44, freq: 46.0, speed: 3.2 });
  const wakeMesh = new THREE.Mesh(wakeGeom, wakeMat);
  wakeMesh.name = 'grand-treasure-ship-wakes';
  wakeMesh.frustumCulled = false;
  wakeMesh.renderOrder = 2;
  fleetRoot.add(wakeMesh);

  const noopFleetMatrix = () => {};
  const SHIP_VIS_R2 = 1650 * 1650;
  const BUOY_VIS_R2 = 1100 * 1100;
  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  let fleetTime = 0;

  function update(dt, viewerPos = null) {
    if (dt > 0) fleetTime += dt;
    wakeMat.uniforms.time.value = fleetTime;
    const posArr = wakeGeom.attributes.position.array;
    const hasViewer = Boolean(viewerPos && Number.isFinite(viewerPos.x) && Number.isFinite(viewerPos.z));
    const vx = hasViewer ? viewerPos.x : 0;
    const vz = hasViewer ? viewerPos.z : 0;

    const wind = getGlobalWindState();
    const wStr = wind.strength;

    for (let sIdx = 0; sIdx < activeShips.length; sIdx++) {
      const entry = activeShips[sIdx];
      const cycleLen = entry.length * 2;
      const forwardPre = entry.cycleProgress <= entry.length;
      const distPre = forwardPre ? entry.cycleProgress : (cycleLen - entry.cycleProgress);
      entry.curve.getTangentAt(clamp(distPre / entry.length, 0.002, 0.998), tmpTan);
      if (!forwardPre) tmpTan.negate();
      // 四桅巨型宝船顺风乘浪加速，逆风略稳（无风帆客船受风影响较小）
      const tailwind = tmpTan.x * wind.dirX + tmpTan.z * wind.dirZ;
      const windSpeedMul = entry.kind === 'cargo'
        ? clamp(1.0 + tailwind * wStr * 0.42, 0.76, 1.52)
        : clamp(1.0 + tailwind * wStr * 0.14, 0.88, 1.18);
      if (dt > 0) {
        entry.cycleProgress = (entry.cycleProgress + dt * entry.linearSpeed * windSpeedMul) % cycleLen;
      }
      const forward = entry.cycleProgress <= entry.length;
      const dist = forward ? entry.cycleProgress : (cycleLen - entry.cycleProgress);
      const u = clamp(dist / entry.length, 0.002, 0.998);

      entry.curve.getPointAt(u, tmpPos);
      entry.curve.getTangentAt(u, tmpTan);
      if (!forward) tmpTan.negate();

      const dirX = tmpTan.x, dirZ = tmpTan.z;
      const rightX = -dirZ, rightZ = dirX;
      let laneOff = 9.0;
      if (groundAt(tmpPos.x + rightX * laneOff, tmpPos.z + rightZ * laneOff) > -0.24) {
        laneOff = groundAt(tmpPos.x + rightX * 4.5, tmpPos.z + rightZ * 4.5) <= -0.24 ? 4.5 : 0;
      }
      const shipX = tmpPos.x + rightX * laneOff;
      const shipZ = tmpPos.z + rightZ * laneOff;

      entry.ship.position.x = shipX;
      entry.ship.position.z = shipZ;
      entry.ship.rotation.y = Math.atan2(dirX, dirZ);

      const shipInRange = !hasViewer || ((shipX - vx) * (shipX - vx) + (shipZ - vz) * (shipZ - vz) <= SHIP_VIS_R2);
      if (entry.ship.visible !== shipInRange) {
        entry.ship.visible = shipInRange;
        if (!shipInRange) entry.ship.updateMatrixWorld = noopFleetMatrix;
        else if (entry.ship.updateMatrixWorld === noopFleetMatrix) {
          delete entry.ship.updateMatrixWorld;
          entry.ship.updateMatrixWorld(true);
        }
      }
      if (shipInRange) entry.ship.userData.animate?.(fleetTime);

      const bowOriginX = shipX + dirX * 14.2;
      const bowOriginZ = shipZ + dirZ * 14.2;

      for (let side = 0; side < 2; side++) {
        const sSign = side === 0 ? -1 : 1;
        const base = (sIdx * 2 + side) * (WAKE_SEGS + 1) * 2;
        for (let i = 0; i <= WAKE_SEGS; i++) {
          const t = i / WAKE_SEGS;
          const backDist = t * 40.0;
          const halfSpread = 2.6 + t * 8.8;
          const bandWidth = 0.68 + t * 1.42;
          const cx = bowOriginX - dirX * backDist;
          const cz = bowOriginZ - dirZ * backDist;
          for (let edge = 0; edge < 2; edge++) {
            const off = sSign * (halfSpread + (edge - 0.5) * bandWidth);
            const idx3 = (base + i * 2 + edge) * 3;
            posArr[idx3] = cx + rightX * off;
            posArr[idx3 + 1] = 0.035;
            posArr[idx3 + 2] = cz + rightZ * off;
          }
        }
      }
    }
    wakeGeom.attributes.position.needsUpdate = true;

    for (const buoy of channelBuoys) {
      const bInRange = !hasViewer || ((buoy.group.position.x - vx) ** 2 + (buoy.group.position.z - vz) ** 2 <= BUOY_VIS_R2);
      if (buoy.group.visible !== bInRange) {
        buoy.group.visible = bInRange;
        if (!bInRange) buoy.group.updateMatrixWorld = noopFleetMatrix;
        else if (buoy.group.updateMatrixWorld === noopFleetMatrix) {
          delete buoy.group.updateMatrixWorld;
          buoy.group.updateMatrixWorld(true);
        }
      }
      if (!bInRange) continue;
      buoy.group.position.y = 0.04 + Math.sin(fleetTime * 1.5 + buoy.phase) * 0.09;
      buoy.group.rotation.z = Math.sin(fleetTime * 1.2 + buoy.phase) * 0.04;
    }
  }

  update(0);

  return {
    root: fleetRoot,
    ships: activeShips,
    placedSites,
    dynamicExclusions: [wakeMesh, ...channelBuoys.map(b => b.group)],
    buildGrandCargoTreasureShip,
    buildGrandPassengerLouChuan,
    buildJiangnanPleasureBarge,
    update,
  };
}
