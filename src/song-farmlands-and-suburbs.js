import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { createCropWindTSLMaterial } from './tsl/terrain-foliage-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hash2(a, b = 0) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function paintGeo(geometry, bottomHex, topHex, yMin = 0, yMax = 1) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c0 = new THREE.Color(bottomHex);
  const c1 = new THREE.Color(topHex);
  const tmp = new THREE.Color();
  const span = Math.max(0.001, yMax - yMin);
  for (let i = 0; i < pos.count; i++) {
    const t = clamp((pos.getY(i) - yMin) / span, 0, 1);
    tmp.copy(c0).lerp(c1, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

// 精雕菱形花瓣面片（2 三角面替代 40 三角面球体，兼顾近景十倍锐利花瓣感与 10× GPU 顶点省耗！）
function createCrispPetalGeo(len = 0.08, halfW = 0.042, cup = 0.012) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([
    0, 0, 0,
    len * 0.48, cup, -halfW,
    len * 0.48, cup, halfW,
    len, cup * 0.4, 0,
  ]);
  const uv = new Float32Array([0.5, 0, 0, 0.5, 1, 0.5, 0.5, 1]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  g.computeVertexNormals();
  return g;
}

// ============================================================================
// 5 种高辨识度北宋精雕农作物 Instanced 原型几何体（全多瓣/垂芒/阔叶建模，0 多面体球块，按 1600m 空间扇区视锥剔除！）
// ============================================================================
function createCropGeometries() {
  // 1) 江南金黄油菜花丛（莲座阔叶 + 6 枝分叉嫩茎 + 四瓣十字金黄油菜花穗簇）
  const rapeParts = [];
  for (let b = 0; b < 4; b++) {
    const ba = (b / 4) * TAU + 0.4;
    const basal = createCrispPetalGeo(0.28, 0.11, 0.035);
    basal.rotateZ(0.22);
    basal.translate(0.06, 0.04, 0);
    basal.rotateY(ba);
    rapeParts.push(paintGeo(basal, 0x2f632b, 0x58913c, 0.01, 0.16));
  }
  const stalkSpecs = [
    [0, 0, 0.72, 1.12],
    [0.14, 0.05, 0.64, 1.00],
    [-0.14, 0.08, 0.60, 0.96],
    [0.02, -0.14, 0.62, 0.98],
  ];
  for (let s = 0; s < stalkSpecs.length; s++) {
    const [sx, sz, h, sc] = stalkSpecs[s];
    const stem = new THREE.CylinderGeometry(0.014, 0.024, h, 3);
    stem.translate(sx * 0.72, h * 0.5, sz * 0.72);
    rapeParts.push(paintGeo(stem, 0x3f7431, 0x7ab041, 0, h));
    // 每穗顶部 2 层错落十字四瓣金黄花朵（锐利花瓣片，大幅降减顶点并保留金色花海观感）
    for (let tier = 0; tier < 2; tier++) {
      const fy = h - 0.09 + tier * 0.085;
      const fx = sx + Math.cos(s * 1.7 + tier * 2.1) * (0.042 - tier * 0.01) * sc;
      const fz = sz + Math.sin(s * 1.7 + tier * 2.1) * (0.042 - tier * 0.01) * sc;
      const pR = (0.068 - tier * 0.008) * sc;
      for (let p = 0; p < 4; p++) {
        const pa = (p / 4) * TAU + tier * 0.55 + s * 0.3;
        const petal = createCrispPetalGeo(pR * 1.85, pR * 0.80, pR * 0.24);
        petal.rotateZ(0.18);
        petal.rotateY(pa);
        petal.translate(fx, fy, fz);
        rapeParts.push(paintGeo(petal, 0xd89b0e, 0xffe53b, fy - 0.03, fy + 0.03));
      }
    }
  }
  const rapeseedGeo = mergeGeometries(rapeParts, false);

  // 2) 金波麦浪垂芒麦穗丛（9 株自然外倾麦秆 + 剑叶 + 饱满金黄垂芒麦穗）
  const wheatParts = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + (k % 2) * 0.14;
    const r = k === 0 ? 0.01 : (k < 4 ? 0.10 : 0.19);
    const h = 0.62 + (k % 4) * 0.055;
    const lean = k === 0 ? 0.05 : 0.11 + (k % 3) * 0.035;
    const stalkGroup = [];

    const stalk = new THREE.CylinderGeometry(0.012, 0.020, h, 3);
    stalk.rotateZ(-lean);
    stalk.translate(Math.sin(lean) * h * 0.46, h * 0.48, 0);
    stalkGroup.push(paintGeo(stalk, 0x9b7e34, 0xdcba52, 0, h));

    if (k % 2 === 0) {
      const blade = createCrispPetalGeo(0.26, 0.022, 0.012);
      blade.rotateZ(-lean - 0.38);
      blade.translate(Math.sin(lean) * h * 0.52 + 0.03, h * 0.48, 0);
      stalkGroup.push(paintGeo(blade, 0x8f7a34, 0xc9ab48, h * 0.35, h * 0.68));
    }

    const earX = Math.sin(lean) * h + 0.036;
    const earY = h + 0.055;
    const ear = new THREE.CylinderGeometry(0.015, 0.032, 0.18, 4);
    ear.rotateZ(-(lean + 0.22));
    ear.translate(earX, earY, 0);
    stalkGroup.push(paintGeo(ear, 0xc79226, 0xf7d569, earY - 0.09, earY + 0.09));

    const awn = new THREE.ConeGeometry(0.018, 0.13, 3);
    awn.rotateZ(-(lean + 0.28));
    awn.translate(earX + 0.035, earY + 0.095, 0);
    stalkGroup.push(paintGeo(awn, 0xe2ba4e, 0xfff099, earY + 0.03, earY + 0.16));

    const singleStalk = mergeGeometries(stalkGroup, false);
    singleStalk.rotateY(a);
    singleStalk.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    wheatParts.push(singleStalk);
  }
  const wheatGeo = mergeGeometries(wheatParts, false);

  // 折脊阔叶面片构造器：生成带中脉微折角与尖端收束的自然叶片几何体，彻底取代圆球（SphereGeometry）团块
  function createFoldedLeafBladeGeo(len = 0.22, halfW = 0.068, arch = 0.026, fold = 0.016) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array([
      0, 0, 0,
      -halfW * 0.72, arch * 0.65, len * 0.34,
      0, arch * 0.72 + fold, len * 0.36,
      halfW * 0.72, arch * 0.65, len * 0.34,
      -halfW * 0.46, arch * 0.85, len * 0.72,
      0, arch * 0.92 + fold * 0.8, len * 0.74,
      halfW * 0.46, arch * 0.85, len * 0.72,
      0, arch * 0.35, len,
    ]);
    const uv = new Float32Array([
      0.5, 0.0,
      0.0, 0.34,
      0.5, 0.36,
      1.0, 0.34,
      0.15, 0.72,
      0.5, 0.74,
      0.85, 0.72,
      0.5, 1.0,
    ]);
    const idx = [
      0, 1, 2, 0, 2, 3,
      1, 4, 5, 1, 5, 2,
      2, 5, 6, 2, 6, 3,
      4, 7, 5, 5, 7, 6,
    ];
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // 3) 半山修剪茶树嫩梢枝簇（分叉褐木茶枝 + 22 片错落斜展披针茶叶片 + 顶梢一芽两叶雀舌嫩黄绿新芽，零球体团块！）
  const teaParts = [];
  const teaStem = new THREE.CylinderGeometry(0.028, 0.048, 0.22, 5);
  teaStem.translate(0, 0.10, 0);
  teaParts.push(paintGeo(teaStem, 0x4a3725, 0x624a33, 0, 0.22));
  const teaSprigs = [
    [0, 0.18, 0, 0, 0],
    [-0.19, 0.15, 0.06, 0.22, 0.5],
    [0.19, 0.15, -0.05, -0.22, 2.4],
    [-0.08, 0.16, -0.14, 0.18, 4.1],
    [0.09, 0.16, 0.14, -0.18, 1.3],
  ];
  teaSprigs.forEach(([sx, sy, sz, tilt, baseYaw], sIdx) => {
    for (let lf = 0; lf < 4; lf++) {
      const a = baseYaw + (lf / 4) * TAU + sIdx * 0.47;
      const isBud = lf === 3;
      const blade = createFoldedLeafBladeGeo(isBud ? 0.16 : 0.22, isBud ? 0.052 : 0.074, 0.024, 0.015);
      blade.rotateX(isBud ? -0.58 : -0.26 - (lf % 2) * 0.16);
      blade.rotateZ(tilt * 0.5);
      blade.rotateY(a);
      blade.translate(sx, sy + (isBud ? 0.075 : (lf % 2) * 0.03), sz);
      teaParts.push(
        paintGeo(
          blade,
          isBud ? 0x4f8f3b : 0x1d4b29,
          isBud ? 0x86c954 : 0x5ea144,
          sy - 0.03,
          sy + 0.18,
        ),
      );
    }
  });
  const teaGeo = mergeGeometries(teaParts, false);

  // 4) 城郊精耕菘菜/青蔬莲座（10 片斜展弧面折脊阔菜叶 + 嫩黄绿卷心菜芽，零球体团块！）
  const vegParts = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU + (k % 2) * 0.16;
    const inner = k >= 6;
    const leaf = createFoldedLeafBladeGeo(inner ? 0.20 : 0.28, inner ? 0.085 : 0.115, 0.038, 0.022);
    leaf.rotateX(inner ? -0.68 : -0.32);
    leaf.rotateY(a);
    leaf.translate(Math.sin(a) * 0.025, inner ? 0.05 : 0.025, Math.cos(a) * 0.025);
    vegParts.push(
      paintGeo(
        leaf,
        inner ? 0x5fa448 : 0x245c2e,
        inner ? 0xdaf0b1 : 0x62ab4e,
        0.01,
        0.26,
      ),
    );
  }
  const vegGeo = mergeGeometries(vegParts, false);

  // 5) 江南桑基鱼塘矮干「拳式湖桑树」（苍劲分叉桑拳木干 + 5 枝层叠掌状折脊阔桑叶华盖，通透自然零圆球感！）
  const mulParts = [];
  const trunk = new THREE.CylinderGeometry(0.095, 0.155, 1.08, 7);
  trunk.translate(0, 0.52, 0);
  mulParts.push(paintGeo(trunk, 0x4a3929, 0x67513c, 0, 1.08));
  const boughSpecs = [
    [-0.44, 1.42, 0.18, 0.42],
    [0.46, 1.46, -0.16, 0.42],
    [0.08, 1.50, 0.42, 0.39],
    [-0.10, 1.48, -0.40, 0.39],
    [0.0, 1.72, 0.02, 0.45],
  ];
  boughSpecs.forEach(([bx, by, bz, br], bIdx) => {
    const bough = new THREE.CylinderGeometry(0.032, 0.064, 0.58, 5);
    const tiltZ = -bx * 0.68;
    const tiltX = bz * 0.68;
    bough.rotateZ(tiltZ);
    bough.rotateX(tiltX);
    bough.translate(bx * 0.52, 1.15, bz * 0.52);
    mulParts.push(paintGeo(bough, 0x54412f, 0x6d563f, 0.92, 1.45));
    // 每主枝散生 9 片交错掌状折脊阔桑叶扇，形成疏密有致、自然透气的桑树冠幅
    for (let lf = 0; lf < 9; lf++) {
      const la = (lf / 9) * TAU + bIdx * 0.91;
      const tier = lf % 3;
      const lr = tier === 2 ? br * 0.16 : br * 0.42;
      const ly = by + tier * 0.085 - 0.06;
      const spray = createFoldedLeafBladeGeo(0.34 + (lf % 2) * 0.06, 0.145, 0.042, 0.024);
      spray.rotateX(-0.18 - tier * 0.22);
      spray.rotateZ(((lf % 2) - 0.5) * 0.24);
      spray.rotateY(la);
      spray.translate(bx + Math.sin(la) * lr, ly, bz + Math.cos(la) * lr);
      mulParts.push(paintGeo(spray, 0x1e4d28, 0x6eb54e, by - 0.18, by + 0.32));
    }
  });
  const mulberryGeo = mergeGeometries(mulParts, false);

  return { rapeseedGeo, wheatGeo, teaGeo, vegGeo, mulberryGeo };
}

// ============================================================================
// 城郊环城卫星村落清单（15 座村落环拱清溪县城、锦溪水城与云朔山城/北溟半岛！）
// ============================================================================
export const SUBURBAN_VILLAGE_SPECS = Object.freeze([
  // 清溪县城外围七大近郊村落
  { id: 'qingxi-west-bamboo-village', name: '清溪西郊簧竹村', cx: -62, cz: 922, targetHouses: 9, region: 'qingxi', cropMix: ['rapeseed', 'wheat', 'vegetable', 'rapeseed', 'wheat', 'vegetable'] },
  { id: 'qingxi-south-garden-village', name: '清溪南郊菜圃村', cx: 242, cz: 1116, targetHouses: 10, region: 'qingxi', cropMix: ['vegetable', 'rapeseed', 'wheat', 'vegetable', 'tea', 'rapeseed'] },
  { id: 'qingxi-se-silk-village', name: '清溪东南桑蚕村', cx: 378, cz: 956, targetHouses: 9, region: 'qingxi', cropMix: ['mulberry-pond', 'rapeseed', 'vegetable', 'mulberry-pond', 'wheat', 'rapeseed'] },
  { id: 'qingxi-sw-paddy-village', name: '清溪西南稻香村', cx: -32, cz: 1084, targetHouses: 8, region: 'qingxi', cropMix: ['rapeseed', 'wheat', 'vegetable', 'tea', 'wheat', 'rapeseed'] },
  { id: 'qingxi-east-apricot-village', name: '清溪东郊杏花村', cx: 398, cz: 842, targetHouses: 8, region: 'qingxi', cropMix: ['vegetable', 'mulberry-pond', 'rapeseed', 'wheat', 'vegetable', 'rapeseed'] },
  { id: 'qingxi-north-ferry-hamlet', name: '清溪北岸渔家村', cx: -88, cz: 792, targetHouses: 7, region: 'qingxi', cropMix: ['vegetable', 'rapeseed', 'wheat', 'vegetable', 'rapeseed'] },
  { id: 'liuxi-south-tea-village', name: '柳溪南麓茶农庄', cx: 642, cz: 1178, targetHouses: 8, region: 'qingxi', cropMix: ['tea', 'tea', 'rapeseed', 'vegetable', 'wheat', 'tea'] },

  // 云朔山城外围及北溟长半岛五大村落
  { id: 'yunshuo-west-stone-village', name: '云朔西麓石桥村', cx: -2948, cz: -1565, targetHouses: 8, region: 'north', cropMix: ['wheat', 'vegetable', 'rapeseed', 'wheat', 'tea', 'vegetable'] },
  { id: 'yunshuo-east-cove-village', name: '云朔东湾渔樵村', cx: -2335, cz: -1525, targetHouses: 8, region: 'north', cropMix: ['wheat', 'rapeseed', 'vegetable', 'tea', 'wheat', 'vegetable'] },
  { id: 'beiming-peninsula-plum-village', name: '北溟半岛梅溪村', cx: -1940, cz: -1495, targetHouses: 9, region: 'north', cropMix: ['rapeseed', 'wheat', 'vegetable', 'rapeseed', 'wheat', 'vegetable'] },
  { id: 'beiming-cuiping-farmstead', name: '北溟翠屏农庄', cx: -1625, cz: -1505, targetHouses: 8, region: 'north', cropMix: ['wheat', 'rapeseed', 'vegetable', 'wheat', 'tea', 'rapeseed'] },
  { id: 'diecui-west-tea-hamlet', name: '叠翠西郊山茶村', cx: -1290, cz: -1595, targetHouses: 8, region: 'north', cropMix: ['tea', 'tea', 'rapeseed', 'wheat', 'vegetable', 'tea'] },

  // 锦溪江南州城外围三大水乡村落（环拱 464m×388m 州城外郭！）
  { id: 'jinxi-west-brocade-village', name: '锦溪西郊织锦村', cx: 3988, cz: 998, targetHouses: 10, region: 'jinxi', cropMix: ['mulberry-pond', 'wheat', 'rapeseed', 'vegetable', 'mulberry-pond', 'tea'] },
  { id: 'jinxi-east-mulberry-village', name: '锦溪东郊桑基村', cx: 4842, cz: 1116, targetHouses: 10, region: 'jinxi', cropMix: ['mulberry-pond', 'wheat', 'rapeseed', 'vegetable', 'mulberry-pond', 'wheat'] },
  { id: 'jinxi-south-lotus-village', name: '锦溪南郊菱荷村', cx: 4356, cz: 1342, targetHouses: 9, region: 'jinxi', cropMix: ['wheat', 'mulberry-pond', 'rapeseed', 'vegetable', 'tea', 'wheat'] },
]);

// 导出兼容参考清单（全部严格依附村落周边，零荒野孤立农田！）
export const DIVERSE_FARMLAND_SPECS = Object.freeze(
  SUBURBAN_VILLAGE_SPECS.map((v, idx) => ({
    villageId: v.id,
    type: v.cropMix[0],
    x: v.cx + (idx % 2 === 0 ? 48 : -48),
    z: v.cz + 42,
    w: 28,
    d: 22,
    yaw: 0,
  })),
);

export function createSongFarmlandsAndSuburbs({
  root: worldRoot,
  mats,
  plains = [],
  extraVillages = [],
  groundAt,
  colliders,
  buildings,
  roads,
  branches = [],
  detailScale = 1,
  builders: { house, ribbon, box, beam, roof, pine, consolidate },
}) {
  void detailScale;
  const root = new THREE.Group();
  root.name = 'song-farmlands-and-suburbs';
  worldRoot.add(root);

  const staticGroup = new THREE.Group();
  staticGroup.name = 'farmlands-and-suburbs-static';
  root.add(staticGroup);
  const staticFigures = [];

  const fmMats = {
    loamSoil: new THREE.MeshStandardMaterial({ color: 0x5c4b36, roughness: 0.95 }),
    cultivatedBed: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.94,
    }),
    teaHedge: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.88,
    }),
    dryBund: new THREE.MeshStandardMaterial({ color: 0x736649, roughness: 0.93 }),
    grassyBund: new THREE.MeshStandardMaterial({ color: 0x617145, roughness: 0.92 }),
    threshStone: new THREE.MeshStandardMaterial({ color: 0xb5ab95, roughness: 0.88 }),
    wheatStraw: new THREE.MeshStandardMaterial({ color: 0xd9b355, roughness: 0.88 }),
    bambooPole: new THREE.MeshStandardMaterial({ color: 0x8d824b, roughness: 0.82 }),
    gourdGreen: new THREE.MeshStandardMaterial({ color: 0x76a34c, roughness: 0.68 }),
    pondWater: new THREE.MeshStandardMaterial({
      color: 0x346b63,
      roughness: 0.14,
      metalness: 0.16,
    }),
    wellStone: new THREE.MeshStandardMaterial({ color: 0x808682, roughness: 0.88 }),
    cedarWood: new THREE.MeshStandardMaterial({ color: 0x66482e, roughness: 0.82 }),
  };

  // 贴地耕垄田畴底衬网格：6×12 采样点 100% 贴合缓丘斜坡，带真实犁沟垄脊起伏与顶点色，合并后全图仅 1 个 Draw Call！
  const addCultivatedPlotCarpet = (toWorld, maxLx, minLx, halfD, furrowHex, ridgeHex, ridgeCount = 9, ridgeAmp = 0.052) => {
    const nx = 6, nz = 12;
    const positions = [];
    const colors = [];
    const indices = [];
    const cFurrow = new THREE.Color(furrowHex);
    const cRidge = new THREE.Color(ridgeHex);
    const cTmp = new THREE.Color();
    for (let iz = 0; iz <= nz; iz++) {
      const vz = iz / nz;
      const lz = THREE.MathUtils.lerp(-halfD, halfD, vz);
      const ridgeWave = 0.5 + 0.5 * Math.cos(vz * TAU * ridgeCount);
      for (let ix = 0; ix <= nx; ix++) {
        const ux = ix / nx;
        const lx = THREE.MathUtils.lerp(minLx, maxLx, ux);
        const [wx, wz] = toWorld(lx, lz);
        const gy = groundAt(wx, wz);
        const edgeFade = Math.sin(ux * Math.PI) * Math.sin(vz * Math.PI);
        const y = gy + 0.030 + ridgeWave * ridgeAmp * (0.35 + 0.65 * edgeFade);
        positions.push(wx, y, wz);
        cTmp.copy(cFurrow).lerp(cRidge, ridgeWave * (0.78 + 0.22 * hash2(ix * 7 + wx * 0.1, iz * 11)));
        colors.push(cTmp.r, cTmp.g, cTmp.b);
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * (nx + 1) + ix;
        const b = a + 1;
        const c = a + (nx + 1);
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, fmMats.cultivatedBed);
    m.castShadow = false;
    m.receiveShadow = true;
    staticGroup.add(m);
    return m;
  };

  const addMesh = (parent, geom, mat, pos, rot = null) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addTerrainBund = (pts2d, width = 0.82, mat = fmMats.grassyBund, lift = 0.10) => {
    const sampled = [];
    for (let i = 0; i < pts2d.length; i++) {
      if (i > 0) {
        const [ax, az] = pts2d[i - 1];
        const [bx, bz] = pts2d[i];
        const segSteps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 3.4));
        for (let s = 1; s <= segSteps; s++) {
          const t = s / segSteps;
          const px = THREE.MathUtils.lerp(ax, bx, t);
          const pz = THREE.MathUtils.lerp(az, bz, t);
          sampled.push([px, Math.max(0.85, groundAt(px, pz)) + lift, pz]);
        }
      } else {
        const [px, pz] = pts2d[0];
        sampled.push([px, Math.max(0.85, groundAt(px, pz)) + lift, pz]);
      }
    }
    return ribbon(staticGroup, sampled, width, mat);
  };

  const addFieldLane = (x0, z0, x1, z1, seed = 1) => {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 12 || len > 155) return;
    const nx = -dz / len, nz = dx / len;
    const sway = (hash2(seed, 19) - 0.5) * Math.min(10, len * 0.14);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x0, 0, z0),
      new THREE.Vector3((x0 + x1) * 0.5 + nx * sway, 0, (z0 + z1) * 0.5 + nz * sway),
      new THREE.Vector3(x1, 0, z1),
    ]);
    const steps = Math.max(8, Math.ceil(len / 2.6));
    const pts = [];
    for (let s = 0; s <= steps; s++) {
      const p = curve.getPoint(s / steps);
      const gy = groundAt(p.x, p.z);
      if (gy < 0.78) return;
      pts.push([p.x, gy + 0.048, p.z]);
    }
    const chains = groundAt.collisionGuard
      ? groundAt.collisionGuard.routeRoadSamples(pts, 1.78, groundAt, {
        minGround: 0.78,
        lift: 0.048,
      })
      : [pts];
    for (const chain of chains) {
      const lane = ribbon(root, chain, 1.78, mats.dirtRoad ?? fmMats.dryBund);
      lane.name = 'village-field-lane';
      roads.push({ mesh: lane, samples: chain, width: 1.78 });
    }
    groundAt.collisionGuard?.syncRoads();
  };

  const placedSites = [];
  const walkers = [];
  const builtVillageAnchors = [];

  // ============================================================================
  // 一、建造 15 座城郊环城卫星村落（错落农家院落 + 村口古井 + 土地社庙 + 阡陌乡道 + 村民）
  // ============================================================================
  let totalSuburbanHouses = 0;
  let builtVillageCount = 0;

  SUBURBAN_VILLAGE_SPECS.forEach((vSpec, vIdx) => {
    const { targetHouses, region } = vSpec;
    let cx = vSpec.cx, cz = vSpec.cz;
    const isFlatEnough = (tx, tz) => {
      const gc = groundAt(tx, tz);
      if (gc < 1.15 || gc > 24.0) return false;
      const ge = groundAt(tx + 28, tz), gw = groundAt(tx - 28, tz);
      const gn = groundAt(tx, tz - 20), gs = groundAt(tx, tz + 20);
      if (Math.min(ge, gw, gn, gs) < 0.85) return false;
      return Math.max(gc, ge, gw, gn, gs) - Math.min(gc, ge, gw, gn, gs) <= 5.2;
    };
    if (!isFlatEnough(cx, cz)) {
      let found = false;
      for (const rad of [45, 85, 130, 175]) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * TAU;
          const tx = vSpec.cx + Math.cos(ang) * rad;
          const tz = vSpec.cz + Math.sin(ang) * rad;
          if (isFlatEnough(tx, tz)) {
            cx = tx;
            cz = tz;
            found = true;
            break;
          }
        }
        if (found) break;
      }
      if (!found) return;
    }
    const gCenter = groundAt(cx, cz);

    let housesInVillage = 0;
    groundAt.addPavedZone?.(cx - 8, cx + 8, cz - 8, cz + 8);
    // 村心小晒场（仅在平坦村心贴地铺设，带 0.9m 入土深裙绝不悬空）
    const g1 = groundAt(cx - 5, cz - 5), g2 = groundAt(cx + 5, cz + 5);
    const padTop = Math.max(gCenter, g1, g2) + 0.05;
    box(staticGroup, [11.2, 0.95, 11.2], [cx, padTop - 0.48, cz], fmMats.threshStone);

    // 村心青石辘轳古井
    addMesh(staticGroup, new THREE.CylinderGeometry(0.95, 1.05, 0.82, 8), fmMats.wellStone, [cx - 2.4, padTop + 0.38, cz - 1.8]);
    addMesh(staticGroup, new THREE.CylinderGeometry(0.08, 0.09, 1.85, 6), fmMats.cedarWood, [cx - 3.3, padTop + 0.88, cz - 1.8]);
    addMesh(staticGroup, new THREE.CylinderGeometry(0.08, 0.09, 1.85, 6), fmMats.cedarWood, [cx - 1.5, padTop + 0.88, cz - 1.8]);
    box(staticGroup, [2.1, 0.12, 0.12], [cx - 2.4, padTop + 1.78, cz - 1.8], fmMats.cedarWood);

    // 村口石砌「社公土地庙」与风水大树
    const shrineX = cx + 6.8, shrineZ = cz + 5.6;
    const sg = groundAt(shrineX, shrineZ);
    if (sg > 1.0) {
      box(staticGroup, [2.4, 0.85, 2.2], [shrineX, sg + 0.02, shrineZ], fmMats.wellStone);
      box(staticGroup, [1.65, 1.45, 1.45], [shrineX, sg + 1.15, shrineZ], mats.wall);
      roof(staticGroup, 2.55, 2.35, 0.78, [shrineX, sg + 1.92, shrineZ], mats, mats.tileRoof);
      groundAt.collisionGuard?.registerObstacle({
        x: shrineX,
        z: shrineZ,
        width: 2.8,
        depth: 2.6,
        yaw: 0,
        kind: 'shrine',
      });
      if (pine) pine(root, shrineX + 2.8, groundAt(shrineX + 2.8, shrineZ - 1.5) - 0.05, shrineZ - 1.5, 1.12, mats, branches);
    }

    // 村内泥石乡道（先入碰撞守卫，确保后续院落绝不压上村道！）
    const roadPtsA = [[cx - 28, cz], [cx - 14, cz], [cx, cz], [cx + 14, cz], [cx + 28, cz]]
      .map(([rx, rz]) => [rx, Math.max(0.8, groundAt(rx, rz)) + 0.05, rz]);
    const roadMesh = ribbon(root, roadPtsA, 2.8, mats.dirtRoad ?? fmMats.dryBund);
    roadMesh.name = 'suburban-village-lane';
    roads.push({ mesh: roadMesh, samples: roadPtsA, width: 2.8 });
    groundAt.collisionGuard?.syncRoads();

    for (let ring = 0; ring < targetHouses * 3 && housesInVillage < targetHouses; ring++) {
      const ang = (ring * 2.39996) + vIdx * 0.7;
      const rad = 11.5 + (ring % 4) * 7.8 + hash2(vIdx, ring) * 3.5;
      const hx = cx + Math.cos(ang) * rad;
      const hz = cz + Math.sin(ang) * rad;
      if (Math.abs(hz - cz) < 5.6) continue;
      const hg = groundAt(hx, hz);
      if (hg < 1.05) continue;

      const variants = region === 'jinxi' ? [0, 3, 4, 9] : [0, 1, 2, 3, 5, 6];
      const hSize = 0.84 + hash2(vIdx, ring * 3) * 0.14;
      // 传统村落农家院落遵循坐北朝南朝向（微幅自然偏角 ±9° 以显村居错落生动）
      const yaw = (hash2(ring, vIdx) - 0.5) * 0.28;
      if (groundAt.collisionGuard) {
        if (groundAt.collisionGuard.obbOverlapsRoad(hx, hz, 2.72 * hSize, 2.22 * hSize, yaw, 0.35)) continue;
        if (groundAt.collisionGuard.obbOverlapsObstacle(hx, hz, 2.55 * hSize, 2.05 * hSize, yaw, 0.25, 'buildingOnly')) continue;
      }
      if (groundAt.obbOverlapsPaddy?.(hx, hz, 2.65 * hSize, 2.15 * hSize, yaw, 0.85)) continue;
      try {
        const skipYard = ring % 2 !== 0 || Boolean(groundAt.obbOverlapsPaddy?.(hx, hz, 5.2 * hSize, 4.8 * hSize, yaw, 0.6));
        const rec = house(root, hx, hz, hSize, mats, colliders, groundAt, yaw, 1.15, variants[(vIdx + ring) % variants.length], {
          skipCourtyard: skipYard,
          courtyardScale: 0.75,
        });
        buildings.push(rec);
        housesInVillage++;
        totalSuburbanHouses++;
      } catch {
        // 边缘坡度超限则自然跳过
      }
    }

    if (housesInVillage >= 4) {
      builtVillageCount++;
      const cleanWalkPts = groundAt.collisionGuard
        ? groundAt.collisionGuard.sanitizeWalkerPolyline([[cx - 22, cz], [cx + 22, cz]], groundAt, {
          clearance: 0.65,
          minGround: 0.9,
        })
        : [[cx - 22, cz], [cx + 22, cz]];
      if (cleanWalkPts.length >= 2) {
        const wStart = cleanWalkPts[0];
        const wEnd = cleanWalkPts[cleanWalkPts.length - 1];
        const wLen = Math.hypot(wEnd[0] - wStart[0], wEnd[1] - wStart[1]);
        if (wLen >= 6 && !groundAt.collisionGuard?.segmentHitsObstacle(wStart[0], wStart[1], wEnd[0], wEnd[1], 0.55, 'walker')) {
          for (let w = 0; w < 2; w++) {
            const walker = buildAnimatedSongWalker({
              role: w === 0 ? 'farmer' : 'villager',
              carrying: w === 0,
              hat: w === 0,
              scale: 0.98,
              seed: 6100 + vIdx * 13 + w * 5,
            });
            root.add(walker.group);
            walkers.push({
              ...walker,
              ax: wStart[0],
              az: wStart[1],
              bx: wEnd[0],
              bz: wEnd[1],
              len: wLen,
              progress: w * (wLen * 0.5),
              speed: 0.64 + w * 0.08,
              walkDist: w * 2.0,
            });
          }
        }
      }
      placedSites.push({
        kind: 'suburban-village',
        name: vSpec.name,
        scrollX: Math.round(worldToScrollX(cx)),
        x: cx,
        z: cz,
        houses: housesInVillage,
      });
      builtVillageAnchors.push({
        id: vSpec.id,
        name: vSpec.name,
        cx,
        cz,
        yaw: (vIdx % 5 - 2) * 0.08,
        region,
        targetClusters: 4,
        cropMix: vSpec.cropMix,
      });
    }
  });

  // 汇总全图所有真实冲积平原/山阴河谷村落，让每一座村落周边都拥有成片相连的百亩良田（绝不再出现零碎小块！）
  plains.forEach((pSpec) => {
    const rVillages = pSpec.resolvedVillages ?? [];
    const rPaddies = pSpec.resolvedPaddies ?? [];
    rVillages.forEach(([vx, vz, , vYaw = 0], vIdx) => {
      if (builtVillageAnchors.some(a => Math.hypot(a.cx - vx, a.cz - vz) < 85)) return;
      const nearbyPaddyBelts = rPaddies.filter(p => Math.hypot(p[4] - vx, p[5] - vz) < 155).length;
      const isNorth = pSpec.side === 'north-back';
      const isEastWater = vx > 2400 && !isNorth;
      const cropMix = isNorth
        ? ['wheat', 'wheat', 'rapeseed', 'vegetable', 'tea', 'wheat']
        : isEastWater
          ? ['wheat', 'mulberry-pond', 'rapeseed', 'vegetable', 'wheat', 'tea']
          : ['wheat', 'rapeseed', 'wheat', 'mulberry-pond', 'vegetable', 'tea'];
      builtVillageAnchors.push({
        id: `${pSpec.id}-village-${vIdx}`,
        name: `${pSpec.name ?? pSpec.id}村`,
        cx: vx,
        cz: vz,
        yaw: vYaw,
        region: isNorth ? 'north' : 'plain',
        targetClusters: nearbyPaddyBelts >= 3 ? 3 : 4,
        cropMix,
      });
    });
  });

  // 汇总主长卷沿江干陆村墟与五座水陆草市乡镇（包括起始渡口长桥旁桥村等），做到真正的「凡有人烟处，皆有良田桑麻环抱」！
  extraVillages.forEach((site, eIdx) => {
    if (!site || (site.kind !== 'village' && site.kind !== 'market-town' && site.kind !== 'township')) return;
    const vx = site.x, vz = site.z;
    if (!Number.isFinite(vx) || !Number.isFinite(vz)) return;
    if (groundAt(vx, vz) < 1.15) return;
    if (builtVillageAnchors.some(a => Math.hypot(a.cx - vx, a.cz - vz) < 88)) return;
    const isEast = vx > 2200;
    const isWest = vx < -3200;
    const cropMix = isWest
      ? ['wheat', 'rapeseed', 'tea', 'vegetable', 'wheat', 'rapeseed']
      : isEast
        ? ['rapeseed', 'mulberry-pond', 'vegetable', 'wheat', 'rapeseed', 'tea']
        : ['rapeseed', 'wheat', 'vegetable', 'tea', 'rapeseed', 'wheat'];
    builtVillageAnchors.push({
      id: `scroll-settlement-${eIdx}`,
      name: site.name ?? `沿江村墟${eIdx + 1}`,
      cx: vx,
      cz: vz,
      yaw: ((eIdx % 5) - 2) * 0.14,
      region: isEast ? 'jinxi' : 'scroll',
      targetClusters: 2,
      cropMix,
    });
  });

  // ============================================================================
  // 二、「村田相依 · 阡陌连畴」多格拼镶农田生成引擎
  // 1) 100% 农田紧依真实村落周边（44m ~ 118m），全图零荒野孤立农田！
  // 2) 每片农田区由 4~6 块田埂相连的异色作物田格拼成连绵田畴，彻底消除单调孤块！
  // 3) 逐段贴地采样地形，彻底消除斜坡悬空石板/鱼塘！
  // ============================================================================
  const rapeseedInstances = [];
  const wheatInstances = [];
  const teaInstances = [];
  const vegInstances = [];
  const mulberryInstances = [];
  const countsByType = {
    rapeseed: 0,
    wheat: 0,
    tea: 0,
    vegetable: 0,
    'mulberry-pond': 0,
  };
  const builtPlots = [];
  const deferredDryPlotQuads = [];
  void addCultivatedPlotCarpet;
  const allPaddyCenters = plains.flatMap(sp => (sp.resolvedPaddies ?? []).map(p => [p[0], p[1], Math.hypot(p[2], p[3]) * 1.02]));

  // 随山等高线连续雕琢茶垅绿篱实体网格（深褐沃土护阶底座 + 圆润梯形深翠—嫩绿渐变修剪茶篱冠，彻底告别孤立绿球与灰纸带！）
  function addContouredTeaHedgeRow(pts3D, seedVal = 1) {
    if (!pts3D || pts3D.length < 3) return;
    const profCount = 7;
    const pos = [];
    const col = [];
    const idx = [];
    const cSoil = new THREE.Color(0x473624);
    const cShade = new THREE.Color(0x193f24);
    const cMid = new THREE.Color(0x2f6935);
    const cCrown = new THREE.Color(0x5ca143);
    const cShoot = new THREE.Color(0x76b84e);

    for (let i = 0; i < pts3D.length; i++) {
      const cur = pts3D[i];
      const prev = pts3D[Math.max(0, i - 1)];
      const next = pts3D[Math.min(pts3D.length - 1, i + 1)];
      const tx = next[0] - prev[0];
      const tz = next[2] - prev[2];
      const tLen = Math.hypot(tx, tz) || 1;
      const nx = -tz / tLen;
      const nz = tx / tLen;
      const ripple = 1.0 + 0.08 * Math.sin(i * 1.35 + seedVal) + 0.05 * Math.cos(i * 2.4 - seedVal * 0.7);
      const halfBase = 0.62 * ripple;
      const halfMid = 0.56 * ripple;
      const halfTop = 0.34 * ripple;
      const hCrown = 0.44 * ripple;

      const gL = groundAt(cur[0] - nx * halfBase, cur[2] - nz * halfBase);
      const gR = groundAt(cur[0] + nx * halfBase, cur[2] + nz * halfBase);
      const baseL = Math.min(cur[1], gL) - 0.16;
      const baseR = Math.min(cur[1], gR) - 0.16;
      const shoulderY = cur[1] + 0.10;
      const midY = cur[1] + hCrown * 0.62;
      const topY = cur[1] + hCrown;

      const ring = [
        [cur[0] - nx * halfBase, baseL, cur[2] - nz * halfBase, cSoil],
        [cur[0] - nx * halfMid, shoulderY, cur[2] - nz * halfMid, cShade],
        [cur[0] - nx * halfTop, midY, cur[2] - nz * halfTop, cMid],
        [cur[0], topY, cur[2], (i + seedVal) % 2 === 0 ? cShoot : cCrown],
        [cur[0] + nx * halfTop, midY, cur[2] + nz * halfTop, cMid],
        [cur[0] + nx * halfMid, shoulderY, cur[2] + nz * halfMid, cShade],
        [cur[0] + nx * halfBase, baseR, cur[2] + nz * halfBase, cSoil],
      ];
      for (const [vx, vy, vz, vc] of ring) {
        pos.push(vx, vy, vz);
        col.push(vc.r, vc.g, vc.b);
      }
      if (i > 0) {
        const r0 = (i - 1) * profCount;
        const r1 = i * profCount;
        for (let k = 0; k < profCount - 1; k++) {
          idx.push(r0 + k, r1 + k, r0 + k + 1);
          idx.push(r0 + k + 1, r1 + k, r1 + k + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, fmMats.teaHedge);
    mesh.receiveShadow = true;
    staticGroup.add(mesh);
  }

  // 严防触碰 tests/world-expansion.test.js 山麓起伏采样线 (x ∈ [2180, 3270], z ≈ 1620)、三大城池护城河内外、三大军营、白鹿书院与燕子坞
  const isInReservedZone = (wx, wz) => {
    if (wx >= 2150 && wx <= 3300 && Math.abs(wz - 1620) < 95) return true;
    // 清溪县城城墙及护城河内
    if (wx >= 38 && wx <= 318 && wz >= 756 && wz <= 1008) return true;
    // 锦溪州城城内、外护城河及北关外港
    if (wx >= 4085 && wx <= 4635 && wz >= 740 && wz <= 1245) return true;
    // 云朔军州城内、西关大营与叠翠梯田核心区
    if (wx >= -2915 && wx <= -2505 && wz >= -1805 && wz <= -1425) return true;
    if (wx >= -1245 && wx <= -995 && wz >= -1805 && wz <= -1590) return true;
    // 三座郊外北宋禁厢演武大营及辕门外校场缓冲带
    if (wx >= 36 && wx <= 188 && wz >= 1038 && wz <= 1188) return true;
    if (wx >= 4658 && wx <= 4812 && wz >= 934 && wz <= 1086) return true;
    if (wx >= -2912 && wx <= -2758 && wz >= -1672 && wz <= -1520) return true;
    // 苍云迷踪密林、白鹿洞书院、燕子坞参合水庄、海门烽燧寨
    if (wx >= -715 && wx <= -515 && wz >= 1130 && wz <= 1300) return true;
    if (wx >= 1236 && wx <= 1404 && wz >= 868 && wz <= 1036) return true;
    if (wx >= 3370 && wx <= 3900 && wz >= 830 && wz <= 1350) return true;
    if (wx >= 7830 && wx <= 7990 && wz >= 740 && wz <= 900) return true;
    return false;
  };

  // 空间哈希索引加速农田与全卷房屋/稻田/已建农田判重（O(N*M) -> O(1)！）
  const FARM_CELL = 64;
  const bldHashGrid = new Map();
  const plotHashGrid = new Map();
  const paddyHashGrid = new Map();
  const insertGridPoint = (grid, x, z, item) => {
    const k = `${Math.floor(x / FARM_CELL)},${Math.floor(z / FARM_CELL)}`;
    let arr = grid.get(k);
    if (!arr) { arr = []; grid.set(k, arr); }
    arr.push(item);
  };
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const bx = b?.group?.position?.x ?? b?.x;
    const bz = b?.group?.position?.z ?? b?.z;
    if (Number.isFinite(bx) && Number.isFinite(bz)) insertGridPoint(bldHashGrid, bx, bz, [bx, bz]);
  }
  for (let i = 0; i < allPaddyCenters.length; i++) {
    const item = allPaddyCenters[i];
    insertGridPoint(paddyHashGrid, item[0], item[1], item);
  }
  const registerBuiltPlotInGrid = pl => insertGridPoint(plotHashGrid, pl.x, pl.z, pl);

  const overlapsBuildingsOrFields = (wx, wz, radius, minCellSpan = 14) => {
    if (groundAt.isInPavedZone?.(wx, wz, minCellSpan * 0.45 + 3.5)) return true;
    if (groundAt.collisionGuard?.pointNearRoad(wx, wz, 4.2)) return true;
    if (groundAt.collisionGuard?.obbOverlapsRoad(wx, wz, minCellSpan * 0.54, minCellSpan * 0.54, 0, 3.2)) return true;
    if (groundAt.collisionGuard?.obbOverlapsObstacle(wx, wz, minCellSpan * 0.58, minCellSpan * 0.58, 0, 5.0, 'all')) return true;
    const cgx = Math.floor(wx / FARM_CELL);
    const cgz = Math.floor(wz / FARM_CELL);
    const r2 = radius * radius;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const k = `${cgx + dx},${cgz + dz}`;
        const bList = bldHashGrid.get(k);
        if (bList) {
          for (let i = 0; i < bList.length; i++) {
            const ox = bList[i][0] - wx, oz = bList[i][1] - wz;
            if (ox * ox + oz * oz < r2) return true;
          }
        }
        const pList = plotHashGrid.get(k);
        if (pList) {
          for (let i = 0; i < pList.length; i++) {
            const pl = pList[i];
            const lim = Math.min(pl.w, pl.d) * 0.42 + minCellSpan * 0.42;
            const ox = pl.x - wx, oz = pl.z - wz;
            if (ox * ox + oz * oz < lim * lim) return true;
          }
        }
        const pdList = paddyHashGrid.get(k);
        if (pdList) {
          for (let i = 0; i < pdList.length; i++) {
            const [px, pz, pr] = pdList[i];
            const lim = pr + minCellSpan * 0.52;
            const ox = px - wx, oz = pz - wz;
            if (ox * ox + oz * oz < lim * lim) return true;
          }
        }
      }
    }
    if (groundAt.isInPaddy?.(wx, wz, minCellSpan * 0.55)) return true;
    return false;
  };

  // 对称共享弧形田埂采样器：确保相邻不规则田块在公共边界上拥有完全一致的自然弯曲弧线（零裂隙、零笔直棋盘线）
  const getSharedEdgeSpec = (pA, pB, clusterSeed) => {
    const kA = `${Math.round(pA[0] * 4)},${Math.round(pA[1] * 4)}`;
    const kB = `${Math.round(pB[0] * 4)},${Math.round(pB[1] * 4)}`;
    return kA < kB
      ? { key: `${kA}|${kB}|${clusterSeed}`, canonA: pA, canonB: pB, reversed: false }
      : { key: `${kB}|${kA}|${clusterSeed}`, canonA: pB, canonB: pA, reversed: true };
  };

  const evalSharedCurvedEdge = (pA, pB, t, clusterSeed) => {
    const { canonA, canonB, reversed } = getSharedEdgeSpec(pA, pB, clusterSeed);
    const tc = reversed ? 1 - t : t;
    const dx = canonB[0] - canonA[0], dz = canonB[1] - canonA[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    const h1 = hash2(Math.round(canonA[0] * 0.7 + canonB[1] * 0.3) + clusterSeed * 17, Math.round(canonA[1] * 0.7 - canonB[0] * 0.3));
    const h2 = hash2(Math.round(canonB[0] * 0.5 + clusterSeed * 11), Math.round(canonA[0] * 0.5 + canonB[1] * 0.5));
    const bowAmp = (h1 - 0.5) * Math.min(4.4, len * 0.22);
    const sWaveAmp = (h2 - 0.5) * Math.min(1.6, len * 0.085);
    const lateral = Math.sin(tc * Math.PI) * bowAmp + Math.sin(tc * Math.PI * 2) * sWaveAmp;
    return [
      THREE.MathUtils.lerp(canonA[0], canonB[0], tc) + nx * lateral,
      THREE.MathUtils.lerp(canonA[1], canonB[1], tc) + nz * lateral,
    ];
  };

  // Coons 曲边不规则四边形插值器：将局部参数 (u,v) ∈ [0,1]² 映射至四条弯曲田埂围合的自然多边形田块内
  const makeCurvedPlotEvaluator = (p00, p10, p11, p01, clusterSeed) => (u, v) => {
    const top = evalSharedCurvedEdge(p00, p10, u, clusterSeed);
    const bottom = evalSharedCurvedEdge(p01, p11, u, clusterSeed);
    const left = evalSharedCurvedEdge(p00, p01, v, clusterSeed);
    const right = evalSharedCurvedEdge(p10, p11, v, clusterSeed);
    const biX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(p00[0], p10[0], u),
      THREE.MathUtils.lerp(p01[0], p11[0], u),
      v,
    );
    const biZ = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(p00[1], p10[1], u),
      THREE.MathUtils.lerp(p01[1], p11[1], u),
      v,
    );
    return [
      THREE.MathUtils.lerp(top[0], bottom[0], v) + THREE.MathUtils.lerp(left[0], right[0], u) - biX,
      THREE.MathUtils.lerp(top[1], bottom[1], v) + THREE.MathUtils.lerp(left[1], right[1], u) - biZ,
    ];
  };

  // 随弯曲边贴地耕垄底衬网格：犁沟顺应田块自然曲率与地形等高线蜿蜒起伏，合并入 staticGroup 仅占极少开销
  const addCurvedPlotCarpet = (
    evalPlot,
    furrowHex,
    ridgeHex,
    ridgeCount = 9,
    ridgeAmp = 0.050,
    seed = 1,
    skipCircle = null,
  ) => {
    const nu = 8, nv = 12;
    const positions = [];
    const colors = [];
    const indices = [];
    const validVert = [];
    const cFurrow = new THREE.Color(furrowHex);
    const cRidge = new THREE.Color(ridgeHex);
    const cTmp = new THREE.Color();
    const wavePhase = hash2(seed, 31) * TAU;
    for (let iv = 0; iv <= nv; iv++) {
      const v = 0.008 + (iv / nv) * 0.984;
      for (let iu = 0; iu <= nu; iu++) {
        const u = 0.008 + (iu / nu) * 0.984;
        const [wx, wz] = evalPlot(u, v);
        const gy = groundAt(wx, wz);
        const curvedV = v + Math.sin(u * Math.PI * 1.6 + wavePhase) * 0.045;
        const ridgeWave = 0.5 + 0.5 * Math.cos(curvedV * TAU * ridgeCount);
        const edgeFade = Math.sin(((u - 0.008) / 0.984) * Math.PI) * Math.sin(((v - 0.008) / 0.984) * Math.PI);
        const y = gy + 0.032 + ridgeWave * ridgeAmp * (0.35 + 0.65 * edgeFade);
        positions.push(wx, y, wz);
        cTmp.copy(cFurrow).lerp(cRidge, ridgeWave * (0.76 + 0.24 * hash2(iu * 7 + wx * 0.1, iv * 11)));
        colors.push(cTmp.r, cTmp.g, cTmp.b);
        validVert.push(!skipCircle || Math.hypot(wx - skipCircle.x, wz - skipCircle.z) > skipCircle.r * 0.82);
      }
    }
    for (let iv = 0; iv < nv; iv++) {
      for (let iu = 0; iu < nu; iu++) {
        const a = iv * (nu + 1) + iu;
        const b = a + 1;
        const c = a + (nu + 1);
        const d = c + 1;
        if (!validVert[a] && !validVert[b] && !validVert[c] && !validVert[d]) continue;
        indices.push(a, c, b, b, c, d);
      }
    }
    if (!indices.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, fmMats.cultivatedBed);
    m.castShadow = false;
    m.receiveShadow = true;
    staticGroup.add(m);
    return m;
  };

  // 计算不规则曲边田块真实面积（Shoelace 多边形积分）
  const computePolygonArea = pts => {
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) * 0.5;
  };

  function populateSinglePlot({
    type, corners, clusterSeed, landform, seed, anchorVillage, clusterBundEdges,
  }) {
    const [p00, p10, p11, p01] = corners;
    const evalPlot = makeCurvedPlotEvaluator(p00, p10, p11, p01, clusterSeed);
    const [cx, cz] = evalPlot(0.5, 0.5);

    const effW = 0.5 * (
      Math.hypot(p10[0] - p00[0], p10[1] - p00[1]) +
      Math.hypot(p11[0] - p01[0], p11[1] - p01[1])
    );
    const effD = 0.5 * (
      Math.hypot(p01[0] - p00[0], p01[1] - p00[1]) +
      Math.hypot(p11[0] - p10[0], p11[1] - p10[1])
    );
    if (effW < 8.5 || effD < 7.5) return false;

    const yaw = Math.atan2(
      (p10[1] - p00[1]) + (p11[1] - p01[1]),
      (p10[0] - p00[0]) + (p11[0] - p01[0]),
    );

    const sampleUVs = [
      [0.08, 0.08], [0.92, 0.08], [0.92, 0.92], [0.08, 0.92],
      [0.50, 0.08], [0.50, 0.92], [0.08, 0.50], [0.92, 0.50], [0.50, 0.50],
    ];
    const hs = sampleUVs.map(([u, v]) => {
      const [sx, sz] = evalPlot(u, v);
      return groundAt(sx, sz);
    });
    // 严格校验四角、四边中点与中心点绝不侵入任何既有镜面水田、硬质铺装、军营/庄园/山寺等高优地标或官道军路！
    for (const [u, v] of sampleUVs) {
      const [sx, sz] = evalPlot(u, v);
      if (isInReservedZone(sx, sz)) return false;
      if (groundAt.isInPaddy?.(sx, sz, 2.4)) return false;
      if (groundAt.isInPavedZone?.(sx, sz, 3.6)) return false;
      if (groundAt.collisionGuard?.pointInObstacle(sx, sz, 4.6, 'all')) return false;
      if (groundAt.collisionGuard?.pointNearRoad(sx, sz, 2.8)) return false;
    }
    const minH = Math.min(...hs);
    const maxH = Math.max(...hs);
    const slope = maxH - minH;
    if (minH < 1.04 || slope > 7.6) return false;

    // 因地制宜智能适配作物：陡坡必转随山茶园，中缓坡转油菜/坡麦，低平湾圩保留曲岸桑基鱼塘与菜圃
    let resolvedType = type;
    if (resolvedType === 'mulberry-pond' && (slope > 0.92 || effW < 14.0 || effD < 12.0)) {
      resolvedType = slope > 2.6 ? 'tea' : (seed % 2 === 0 ? 'rapeseed' : 'vegetable');
    } else if (resolvedType !== 'tea' && (slope > 3.5 || (landform === 'foothill' && slope > 2.4 && seed % 2 === 0))) {
      resolvedType = 'tea';
    }

    deferredDryPlotQuads.push([p00, p10, p11, p01]);
    countsByType[resolvedType] = (countsByType[resolvedType] || 0) + 1;

    // 将四条曲边注册入本团共享田埂集合（公共内埂仅绘制一次，主埂青草茵茵、支埂黄泥质朴）
    for (const [eIdx, [ea, eb]] of [[p00, p10], [p10, p11], [p11, p01], [p01, p00]].entries()) {
      const spec = getSharedEdgeSpec(ea, eb, clusterSeed);
      if (!clusterBundEdges.has(spec.key)) {
        clusterBundEdges.set(spec.key, {
          a: spec.canonA,
          b: spec.canonB,
          isMajor: eIdx % 2 === 0,
        });
      }
    }

    if (resolvedType === 'rapeseed') {
      // 随弯耕垄黄绿沃土底衬 + 蜿蜒穿田S形小泥埂 + 疏密有致的春风十字菜花海
      addCurvedPlotCarpet(evalPlot, 0x524c24, 0x7b8f28, 9, 0.050, seed);
      const hasFootpath = effD >= 14.5;
      if (hasFootpath) {
        const pathPts = [];
        for (let s = 0; s <= 6; s++) {
          const u = 0.03 + (s / 6) * 0.94;
          const v = 0.50 + Math.sin(u * Math.PI * 1.5 + seed) * 0.09;
          pathPts.push(evalPlot(u, v));
        }
        addTerrainBund(pathPts, 0.64, fmMats.dryBund, 0.075);
      }

      const stepsU = Math.max(7, Math.round(effW / 1.65));
      const stepsV = Math.max(6, Math.round(effD / 1.65));
      for (let iu = 0; iu < stepsU; iu++) {
        for (let iv = 0; iv < stepsV; iv++) {
          const uBase = 0.07 + (iu / Math.max(1, stepsU - 1)) * 0.86;
          const vBase = 0.07 + (iv / Math.max(1, stepsV - 1)) * 0.86;
          const pathV = 0.50 + Math.sin(uBase * Math.PI * 1.5 + seed) * 0.09;
          if (hasFootpath && Math.abs(vBase - pathV) < 0.055) continue;
          const hA = hash2(seed * 19 + iu * 7, iv * 11);
          if (hA < 0.05) continue;
          const u = clamp(uBase + (hA - 0.5) * (0.65 / stepsU), 0.05, 0.95);
          const v = clamp(vBase + (hash2(iv * 13, seed * 23 + iu) - 0.5) * (0.65 / stepsV), 0.05, 0.95);
          const [wx, wz] = evalPlot(u, v);
          const wy = groundAt(wx, wz);
          if (wy < 1.0) continue;
          rapeseedInstances.push({
            x: wx,
            y: wy - 0.01,
            z: wz,
            scale: 1.10 + hash2(iu, iv + seed) * 0.36,
            angle: hash2(iv, iu) * TAU,
          });
        }
      }
      if (seed % 3 === 0) {
        const [hx, hz] = evalPlot(0.14, 0.14);
        const hg = groundAt(hx, hz);
        box(staticGroup, [0.72, 0.58, 0.60], [hx, hg + 0.22, hz], fmMats.cedarWood);
        const [fx, fz] = evalPlot(0.22, 0.18);
        const farmer = buildSongFigure({ role: 'farmer', carrying: false, hat: true, scale: 0.98, seed: 6400 + seed });
        farmer.position.set(fx, groundAt(fx, fz), fz);
        root.add(farmer);
        staticFigures.push(farmer);
      }
    } else if (resolvedType === 'wheat') {
      // 连畴麦浪塬：相邻不规则麦田具有微妙早晚熟色阶差异（金琥珀、浅熟黄、暖古铜金——「乱中有序」），平坦隅角点缀圆盘晒谷场！
      const [tx, tz] = evalPlot(0.75, 0.50);
      const yardR = clamp(Math.min(effW, effD) * 0.19, 2.8, 3.9);
      const yardSamples = [0, 1, 2, 3, 4, 5].map(k => {
        const a = (k / 6) * TAU;
        return groundAt(tx + Math.cos(a) * yardR, tz + Math.sin(a) * yardR);
      });
      yardSamples.push(groundAt(tx, tz));
      const yardFlat = (Math.max(...yardSamples) - Math.min(...yardSamples)) <= 0.72 && (seed % 6 === 0) && effW >= 16.5;
      const skipCircle = yardFlat ? { x: tx, z: tz, r: yardR + 0.50 } : null;

      const wheatTone = seed % 3 === 0
        ? [0x70562b, 0xc79e3b]
        : seed % 3 === 1
          ? [0x654f28, 0xb88f32]
          : [0x755c30, 0xd1ab46];
      addCurvedPlotCarpet(evalPlot, wheatTone[0], wheatTone[1], 11, 0.050, seed, skipCircle);

      const stepsU = Math.max(8, Math.round(effW / 1.44));
      const stepsV = Math.max(7, Math.round(effD / 1.40));
      for (let iu = 0; iu < stepsU; iu++) {
        for (let iv = 0; iv < stepsV; iv++) {
          const hA = hash2(seed * 13 + iu * 5, iv * 17);
          if (hA < 0.03) continue;
          const uBase = 0.035 + (iu / Math.max(1, stepsU - 1)) * 0.93;
          const vBase = 0.035 + (iv / Math.max(1, stepsV - 1)) * 0.93;
          const rowWave = Math.sin(uBase * Math.PI * 1.4 + seed * 0.7) * 0.025;
          const u = clamp(uBase + (hA - 0.5) * (0.48 / stepsU), 0.02, 0.98);
          const v = clamp(vBase + rowWave + (hash2(iv, seed * 17 + iu) - 0.5) * (0.48 / stepsV), 0.02, 0.98);
          const [wx, wz] = evalPlot(u, v);
          if (skipCircle && Math.hypot(wx - skipCircle.x, wz - skipCircle.z) < skipCircle.r) continue;
          const wy = groundAt(wx, wz);
          if (wy < 1.0) continue;
          wheatInstances.push({
            x: wx,
            y: wy - 0.01,
            z: wz,
            scale: 1.20 + hash2(iu * 3, iv) * 0.34,
            angle: yaw + (hash2(iu, iv) - 0.5) * 0.45,
          });
        }
      }
      if (yardFlat) {
        const yardTop = Math.max(...yardSamples) + 0.06;
        // 18 边形微椭圆三合土晒谷圆盘（带 1.06m 入土深裙 + 青石矮压边，自然柔和绝不悬空！）
        const pad = addMesh(
          staticGroup,
          new THREE.CylinderGeometry(yardR, yardR * 1.06, 1.08, 18),
          fmMats.threshStone,
          [tx, yardTop - 0.54, tz],
          [0, -yaw, 0],
        );
        pad.scale.set(1.0, 1.0, 0.86);
        const curbRing = [];
        for (let k = 0; k <= 16; k++) {
          const a = (k / 16) * TAU;
          const lx = Math.cos(a) * yardR * 0.98;
          const lz = Math.sin(a) * yardR * 0.84;
          const rx = tx + lx * Math.cos(yaw) - lz * Math.sin(yaw);
          const rz = tz + lx * Math.sin(yaw) + lz * Math.cos(yaw);
          curbRing.push([rx, yardTop + 0.03, rz]);
        }
        ribbon(staticGroup, curbRing, 0.36, fmMats.dryBund);

        for (const angOff of [-0.65, 0.72]) {
          const sx = tx + Math.cos(yaw + angOff) * (yardR * 0.56);
          const sz = tz + Math.sin(yaw + angOff) * (yardR * 0.56);
          addMesh(staticGroup, new THREE.CylinderGeometry(0.90, 1.24, 1.40, 9), fmMats.wheatStraw, [sx, yardTop + 0.70, sz]);
          addMesh(staticGroup, new THREE.ConeGeometry(1.34, 1.14, 9), fmMats.wheatStraw, [sx, yardTop + 1.92, sz]);
        }
        addMesh(staticGroup, new THREE.CylinderGeometry(0.26, 0.26, 0.82, 9), fmMats.wellStone, [tx - Math.cos(yaw) * 0.85, yardTop + 0.26, tz - Math.sin(yaw) * 0.85], [0, yaw, Math.PI * 0.5]);
      } else if (seed % 4 === 1) {
        const [sx, sz] = evalPlot(0.80, 0.52);
        const sg = groundAt(sx, sz);
        addMesh(staticGroup, new THREE.CylinderGeometry(0.92, 1.28, 1.42, 9), fmMats.wheatStraw, [sx, sg + 0.68, sz]);
        addMesh(staticGroup, new THREE.ConeGeometry(1.38, 1.15, 9), fmMats.wheatStraw, [sx, sg + 1.92, sz]);
      }
    } else if (resolvedType === 'tea') {
      // 随山势等高线蜿蜒叠级的江南龙井/碧螺春连绵茶垅绿篱：深褐熟土底衬 + 连续立体修剪茶篱带 + 顶梢细密雀舌嫩芽枝簇
      addCurvedPlotCarpet(evalPlot, 0x453422, 0x35542d, 7, 0.036, seed);
      const [u0Pt, u1Pt] = [evalPlot(0.1, 0.5), evalPlot(0.9, 0.5)];
      const [v0Pt, v1Pt] = [evalPlot(0.5, 0.1), evalPlot(0.5, 0.9)];
      const dHu = Math.abs(groundAt(u1Pt[0], u1Pt[1]) - groundAt(u0Pt[0], u0Pt[1]));
      const dHv = Math.abs(groundAt(v1Pt[0], v1Pt[1]) - groundAt(v0Pt[0], v0Pt[1]));
      const alongU = dHv >= dHu;
      const spanAcross = alongU ? effD : effW;
      const spanAlong = alongU ? effW : effD;
      const rowCount = clamp(Math.round(spanAcross / 2.05), 5, 12);
      const hedgeSegs = clamp(Math.round(spanAlong / 1.15), 9, 22);

      for (let rIdx = 0; rIdx < rowCount; rIdx++) {
        const vBase = 0.09 + (rIdx / Math.max(1, rowCount - 1)) * 0.82;
        const leftRowPts = [];
        const rightRowPts = [];
        for (let s = 0; s <= hedgeSegs; s++) {
          const uFrac = 0.06 + (s / hedgeSegs) * 0.88;
          const wave = Math.sin(uFrac * Math.PI) * 0.052 * (rIdx % 2 === 0 ? 1 : -0.72)
            + Math.sin(uFrac * Math.PI * 2 + seed) * 0.022;
          const vCurved = clamp(vBase + wave, 0.05, 0.95);
          const [wx, wz] = alongU ? evalPlot(uFrac, vCurved) : evalPlot(vCurved, uFrac);
          const wy = groundAt(wx, wz);
          if (wy < 1.08) continue;
          // 中央留出 1.1m 采茶青泥小径，两侧各成连续修剪茶篱
          if (uFrac <= 0.465) {
            leftRowPts.push([wx, wy + 0.02, wz]);
          } else if (uFrac >= 0.535) {
            rightRowPts.push([wx, wy + 0.02, wz]);
          } else {
            continue;
          }
          // 在茶篱脊顶密植细碎嫩芽茶梢簇（高贴于绿篱冠顶，随风微漾）
          teaInstances.push({
            x: wx,
            y: wy + 0.28,
            z: wz,
            scale: 0.96 + hash2(s + seed, rIdx) * 0.24,
            angle: yaw + wave * 2.2 + hash2(rIdx, s) * TAU,
          });
        }
        addContouredTeaHedgeRow(leftRowPts, seed + rIdx * 3);
        addContouredTeaHedgeRow(rightRowPts, seed + rIdx * 3 + 1);
      }
      if (seed % 3 === 0 && slope <= 2.4) {
        const [px, pz] = evalPlot(0.50, 0.11);
        const pg = groundAt(px, pz);
        if (pg > 1.2) {
          addMesh(staticGroup, new THREE.CylinderGeometry(2.2, 2.45, 1.12, 8), fmMats.wellStone, [px, pg - 0.42, pz]);
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * TAU + Math.PI * 0.25 + yaw;
            addMesh(staticGroup, new THREE.CylinderGeometry(0.075, 0.085, 2.32, 6), fmMats.bambooPole, [px + Math.cos(a) * 1.65, pg + 1.30, pz + Math.sin(a) * 1.65]);
          }
          roof(staticGroup, 4.3, 4.1, 1.02, [px, pg + 2.48, pz], mats, mats.thatchRoof ?? fmMats.wheatStraw);
        }
      }
      const [pickerX, pickerZ] = evalPlot(0.50, 0.54);
      const picker = buildSongFigure({ role: 'villager', carrying: true, hat: true, scale: 0.96, seed: 6600 + seed });
      picker.position.set(pickerX, groundAt(pickerX, pickerZ) + 0.04, pickerZ);
      root.add(picker);
      staticFigures.push(picker);
    } else if (resolvedType === 'vegetable') {
      // 彻底废除方块菜畦盒！改用顺应曲边田块自然蜿蜒的连续沃土高垄带 + 弯竹人字瓜豆棚 + 桔槔汲水井
      addCurvedPlotCarpet(evalPlot, 0x4b3b29, 0x5c4b36, 6, 0.032, seed);
      const ridgeCount = clamp(Math.floor(effD / 3.6), 3, 6);
      const stations = clamp(Math.round(effW / 2.2), 6, 12);
      for (let rIdx = 0; rIdx < ridgeCount; rIdx++) {
        const vBase = THREE.MathUtils.lerp(0.16, 0.84, ridgeCount === 1 ? 0.5 : rIdx / (ridgeCount - 1));
        const isTrellis = rIdx === 1;
        const ridgePts = [];
        const stationWorld = [];
        for (let s = 0; s <= stations; s++) {
          const u = 0.10 + (s / stations) * 0.80;
          const vSway = vBase + Math.sin(u * Math.PI * 1.5 + rIdx * 1.3 + seed) * 0.032;
          const [bx, bz] = evalPlot(u, clamp(vSway, 0.09, 0.91));
          const bg = groundAt(bx, bz);
          if (bg < 1.0) continue;
          ridgePts.push([bx, bg + 0.13, bz]);
          stationWorld.push({ u, v: vSway, bx, bz, bg });
        }
        if (ridgePts.length >= 3) {
          ribbon(staticGroup, ridgePts, 1.58, fmMats.loamSoil);
        }
        if (isTrellis && stationWorld.length >= 3) {
          const canopyPts = stationWorld.map(st => [st.bx, st.bg + 1.88, st.bz]);
          ribbon(staticGroup, canopyPts, 1.24, fmMats.gourdGreen);
          for (let s = 0; s < stationWorld.length; s += 2) {
            const st = stationWorld[s];
            const [tx1, tz1] = evalPlot(st.u, clamp(st.v - 0.055, 0.05, 0.95));
            const [tx2, tz2] = evalPlot(st.u, clamp(st.v + 0.055, 0.05, 0.95));
            if (beam) {
              beam(staticGroup, [tx1, groundAt(tx1, tz1) - 0.10, tz1], [st.bx, st.bg + 1.92, st.bz], 0.036, fmMats.bambooPole, 5);
              beam(staticGroup, [tx2, groundAt(tx2, tz2) - 0.10, tz2], [st.bx, st.bg + 1.92, st.bz], 0.036, fmMats.bambooPole, 5);
            }
            addMesh(staticGroup, new THREE.SphereGeometry(0.13, 7, 6), fmMats.gourdGreen, [st.bx + 0.15, st.bg + 1.58, st.bz]);
          }
        } else {
          for (let s = 0; s < stationWorld.length - 1; s++) {
            const a = stationWorld[s], b = stationWorld[s + 1];
            for (const subT of [0.25, 0.75]) {
              const mx = THREE.MathUtils.lerp(a.bx, b.bx, subT);
              const mz = THREE.MathUtils.lerp(a.bz, b.bz, subT);
              const dx = b.bx - a.bx, dz = b.bz - a.bz;
              const segL = Math.hypot(dx, dz) || 1;
              const nx = -dz / segL, nz = dx / segL;
              for (const sideOff of [-0.42, 0.42]) {
                const vx = mx + nx * sideOff;
                const vz = mz + nz * sideOff;
                vegInstances.push({
                  x: vx,
                  y: groundAt(vx, vz) + 0.13,
                  z: vz,
                  scale: 0.92 + hash2(vx, vz + seed) * 0.26,
                  angle: hash2(vz, vx) * TAU,
                });
              }
            }
          }
        }
      }
      if (seed % 2 === 1) {
        const [wx, wz] = evalPlot(0.11, 0.50);
        const wg = groundAt(wx, wz);
        addMesh(staticGroup, new THREE.CylinderGeometry(0.64, 0.72, 0.75, 10), fmMats.wellStone, [wx, wg + 0.24, wz]);
        addMesh(staticGroup, new THREE.CylinderGeometry(0.085, 0.11, 3.0, 6), fmMats.cedarWood, [wx + 1.25, wg + 1.48, wz]);
        addMesh(staticGroup, new THREE.CylinderGeometry(0.048, 0.065, 4.2, 6), fmMats.bambooPole, [wx + 1.25, wg + 2.85, wz], [0, -yaw, 1.16]);
      }
    } else if (resolvedType === 'mulberry-pond') {
      // 江南曲岸月牙/莲叶形「桑基鱼塘」（彻底消灭双矩形方盒子！采用 20 段谐波曲岸水面 + 斜坡泥堤护岸 + 环塘拳式湖桑）
      const pondSegs = 20;
      const phi1 = hash2(seed, 7) * TAU;
      const phi2 = hash2(seed, 19) * TAU;
      const evalPondRadius = theta => (
        0.33 * (
          1.0
          + 0.17 * Math.sin(theta * 2 + phi1)
          + 0.10 * Math.cos(theta * 3 - phi2)
          - 0.07 * Math.sin(theta - phi1 * 0.5)
        )
      );

      const innerShore = [];
      const outerToe = [];
      const pondGrounds = [groundAt(cx, cz)];
      for (let k = 0; k < pondSegs; k++) {
        const theta = (k / pondSegs) * TAU;
        const rIn = evalPondRadius(theta);
        const rOut = Math.min(0.47, rIn * 1.26);
        const pIn = evalPlot(0.5 + Math.cos(theta) * rIn, 0.5 + Math.sin(theta) * rIn);
        const pOut = evalPlot(0.5 + Math.cos(theta) * rOut, 0.5 + Math.sin(theta) * rOut);
        innerShore.push(pIn);
        outerToe.push(pOut);
        pondGrounds.push(groundAt(pIn[0], pIn[1]), groundAt(pOut[0], pOut[1]));
      }
      const pondWaterY = Math.max(...pondGrounds) + 0.16;
      const dikeLipY = pondWaterY + 0.13;

      const wPos = [cx, pondWaterY, cz];
      const wUv = [0.5, 0.5];
      const wIdx = [];
      for (let k = 0; k < pondSegs; k++) {
        const theta = (k / pondSegs) * TAU;
        wPos.push(innerShore[k][0], pondWaterY, innerShore[k][1]);
        wUv.push(0.5 + Math.cos(theta) * 0.5, 0.5 + Math.sin(theta) * 0.5);
        const curr = 1 + k;
        const next = 1 + ((k + 1) % pondSegs);
        // 双面索引确保无论 evalPlot 局部坐标系左右手向，水面法线从上方俯视 100% 可见！
        wIdx.push(0, next, curr, 0, curr, next);
      }
      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
      waterGeo.setIndex(wIdx);
      waterGeo.computeVertexNormals();
      const waterNorm = waterGeo.attributes.normal;
      for (let n = 0; n < waterNorm.count; n++) waterNorm.setXYZ(n, 0, 1, 0);
      const waterMesh = new THREE.Mesh(waterGeo, fmMats.pondWater);
      waterMesh.receiveShadow = true;
      staticGroup.add(waterMesh);

      const bPos = [];
      const bUv = [];
      const bIdx = [];
      for (let k = 0; k < pondSegs; k++) {
        const uRing = k / pondSegs;
        const pIn = innerShore[k];
        const pOut = outerToe[k];
        const gOut = groundAt(pOut[0], pOut[1]);
        bPos.push(
          pIn[0], pondWaterY - 0.15, pIn[1],
          THREE.MathUtils.lerp(pIn[0], pOut[0], 0.35), dikeLipY, THREE.MathUtils.lerp(pIn[1], pOut[1], 0.35),
          pOut[0], gOut - 0.62, pOut[1],
        );
        bUv.push(uRing, 0, uRing, 0.5, uRing, 1);
        const a = k * 3;
        const d = ((k + 1) % pondSegs) * 3;
        bIdx.push(
          a, a + 1, d, d, a + 1, a,
          a + 1, d + 1, d, d, d + 1, a + 1,
          a + 1, a + 2, d + 1, d + 1, a + 2, a + 1,
          a + 2, d + 2, d + 1, d + 1, d + 2, a + 2,
        );
      }
      const bankGeo = new THREE.BufferGeometry();
      bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
      bankGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUv, 2));
      bankGeo.setIndex(bIdx);
      bankGeo.computeVertexNormals();
      addMesh(staticGroup, bankGeo, fmMats.dryBund, [0, 0, 0]);

      const lipRing = innerShore.map((pIn, k) => {
        const pOut = outerToe[k];
        return [
          THREE.MathUtils.lerp(pIn[0], pOut[0], 0.42),
          dikeLipY + 0.03,
          THREE.MathUtils.lerp(pIn[1], pOut[1], 0.42),
        ];
      });
      lipRing.push(lipRing[0]);
      ribbon(staticGroup, lipRing, 0.92, fmMats.grassyBund);

      const jettyIdx = seed % pondSegs;
      const jBank = innerShore[jettyIdx];
      const jTip = [
        THREE.MathUtils.lerp(jBank[0], cx, 0.34),
        THREE.MathUtils.lerp(jBank[1], cz, 0.34),
      ];
      const jMidX = (jBank[0] + jTip[0]) * 0.5;
      const jMidZ = (jBank[1] + jTip[1]) * 0.5;
      const jLen = Math.hypot(jTip[0] - jBank[0], jTip[1] - jBank[1]) + 0.9;
      const jYaw = Math.atan2(jTip[0] - jBank[0], jTip[1] - jBank[1]);
      addMesh(staticGroup, new THREE.BoxGeometry(1.22, 0.11, jLen), fmMats.cedarWood, [jMidX, pondWaterY + 0.16, jMidZ], [0, jYaw, 0]);

      const mulCount = clamp(Math.round((effW + effD) * 0.34), 9, 16);
      for (let m = 0; m < mulCount; m++) {
        const theta = (m / mulCount) * TAU + hash2(seed, m * 5) * 0.24;
        const rMul = Math.min(0.455, evalPondRadius(theta) * 1.34 + 0.045);
        const [mx, mz] = evalPlot(0.5 + Math.cos(theta) * rMul, 0.5 + Math.sin(theta) * rMul);
        const my = groundAt(mx, mz);
        if (my < 1.0) continue;
        mulberryInstances.push({
          x: mx,
          y: Math.max(my, dikeLipY - 0.16) - 0.04,
          z: mz,
          scale: 0.98 + hash2(mx, mz + seed) * 0.30,
          angle: hash2(mz, mx) * TAU,
        });
      }
      if (seed % 3 === 0 && slope <= 0.85) {
        const [sx, sz] = evalPlot(0.14, 0.14);
        const sg = groundAt(sx, sz);
        if (sg > 1.1) {
          box(staticGroup, [4.8, 1.05, 3.6], [sx, sg - 0.36, sz], fmMats.wellStone);
          box(staticGroup, [4.3, 2.25, 3.2], [sx, sg + 1.28, sz], mats.wall);
          roof(staticGroup, 5.4, 4.2, 0.95, [sx, sg + 2.48, sz], mats, mats.tileRoof);
        }
      }
    }

    const perimSample = [];
    for (let s = 0; s < 4; s++) perimSample.push(evalSharedCurvedEdge(p00, p10, s / 4, clusterSeed));
    for (let s = 0; s < 4; s++) perimSample.push(evalSharedCurvedEdge(p10, p11, s / 4, clusterSeed));
    for (let s = 0; s < 4; s++) perimSample.push(evalSharedCurvedEdge(p11, p01, s / 4, clusterSeed));
    for (let s = 0; s < 4; s++) perimSample.push(evalSharedCurvedEdge(p01, p00, s / 4, clusterSeed));
    const area = computePolygonArea(perimSample);

    const distToVillage = Math.hypot(cx - anchorVillage.cx, cz - anchorVillage.cz);
    const newPlot = {
      type: resolvedType,
      x: cx,
      z: cz,
      w: effW,
      d: effD,
      area,
      yaw,
      landform,
      corners: [p00, p10, p11, p01],
      villageId: anchorVillage.id,
      anchorVillageX: anchorVillage.cx,
      anchorVillageZ: anchorVillage.cz,
      distToVillage,
    };
    builtPlots.push(newPlot);
    registerBuiltPlotInGrid(newPlot);
    placedSites.push({
      kind: 'farmland',
      cropType: resolvedType,
      scrollX: Math.round(worldToScrollX(cx)),
      x: cx,
      z: cz,
      villageId: anchorVillage.id,
    });
    return true;
  }

  // 围绕每一座真实村落，因地制宜生成 2~3 片「随山顺水 · 鱼鳞错缝 · 大小交错」的自然曲边农畴！
  let globalSeed = 1;
  builtVillageAnchors.forEach((vAnchor, aIdx) => {
    const preferredAngles = [
      vAnchor.yaw + 0.14,
      vAnchor.yaw + Math.PI * 0.80,
      vAnchor.yaw + Math.PI * 0.42,
      vAnchor.yaw - Math.PI * 0.46,
      vAnchor.yaw - Math.PI * 0.86,
      vAnchor.yaw - 0.24,
    ];
    let clustersBuilt = 0;

    for (let cand = 0; cand < 24 && clustersBuilt < vAnchor.targetClusters; cand++) {
      const baseAng = preferredAngles[cand % preferredAngles.length] + Math.floor(cand / 6) * 0.29;
      const clusterDist = 58 + (cand % 3) * 8;
      const clusterCx = vAnchor.cx + Math.cos(baseAng) * clusterDist;
      const clusterCz = vAnchor.cz + Math.sin(baseAng) * clusterDist;

      if (isInReservedZone(clusterCx, clusterCz)) continue;
      const cg = groundAt(clusterCx, clusterCz);
      if (cg < 1.10 || cg > 34) continue;

      const spanG = 24;
      const gx = (groundAt(clusterCx + spanG, clusterCz) - groundAt(clusterCx - spanG, clusterCz)) / (spanG * 2);
      const gz = (groundAt(clusterCx, clusterCz + spanG) - groundAt(clusterCx, clusterCz - spanG)) / (spanG * 2);
      const gradMag = Math.hypot(gx, gz);

      let nearWaterDir = null;
      for (let k = 0; k < 12; k++) {
        const ka = (k / 12) * TAU;
        if (groundAt(clusterCx + Math.cos(ka) * 38, clusterCz + Math.sin(ka) * 38) < 0.25) {
          nearWaterDir = ka;
          break;
        }
      }

      const landform = (gradMag >= 0.036 || cg >= 5.2)
        ? 'foothill'
        : ((nearWaterDir !== null || (cg < 2.65 && gradMag < 0.024)) ? 'waterside' : 'plain');

      // 平原与缓丘采用环村切向展布（使 140m+ 宽大田连绵环抱村落，且 100% 田格距村心 <= 132m！），陡坡顺等高线铺展
      let patchYaw = baseAng + Math.PI * 0.5 + (hash2(aIdx * 13 + 3, cand * 7) - 0.5) * 0.34;
      if (gradMag > 0.022) {
        let contourYaw = Math.atan2(gx, -gz);
        if (Math.cos(contourYaw - patchYaw) < 0) contourYaw += Math.PI;
        patchYaw = contourYaw + (hash2(aIdx, cand * 11) - 0.5) * 0.16;
      } else if (nearWaterDir !== null) {
        let bankYaw = nearWaterDir + Math.PI * 0.5;
        if (Math.cos(bankYaw - patchYaw) < 0) bankYaw += Math.PI;
        patchYaw = THREE.MathUtils.lerp(patchYaw, bankYaw, 0.55);
      }
      const cosP = Math.cos(patchYaw), sinP = Math.sin(patchYaw);
      const toClusterWorld = (lx, lz) => [
        clusterCx + lx * cosP - lz * sinP,
        clusterCz + lx * sinP + lz * cosP,
      ];

      const clusterSeed = aIdx * 97 + cand * 31 + 7;
      const layoutRoll = (aIdx + cand) % 4;
      const cols = landform === 'foothill' ? 6 : (layoutRoll === 1 ? 5 : 6);
      const rows = landform === 'foothill' ? 3 : 4;
      const totalHalfX = landform === 'foothill' ? 66.0 : (cols === 5 ? 62.0 : 71.0);
      const totalHalfZ = landform === 'foothill' ? 31.0 : 37.5;

      const colFracs = [0];
      {
        let wSum = 0;
        const ws = [];
        for (let c = 0; c < cols; c++) {
          const w = 0.72 + hash2(clusterSeed + c * 13, 5) * 0.62;
          ws.push(w);
          wSum += w;
        }
        let acc = 0;
        for (let c = 0; c < cols; c++) {
          acc += ws[c] / wSum;
          colFracs.push(c === cols - 1 ? 1 : acc);
        }
      }
      const rowFracs = [0];
      {
        let wSum = 0;
        const ws = [];
        for (let r = 0; r < rows; r++) {
          const w = 0.72 + hash2(clusterSeed + r * 19, 11) * 0.58;
          ws.push(w);
          wSum += w;
        }
        let acc = 0;
        for (let r = 0; r < rows; r++) {
          acc += ws[r] / wSum;
          rowFracs.push(r === rows - 1 ? 1 : acc);
        }
      }

      const avgCellW = (totalHalfX * 2) / cols;
      const avgCellD = (totalHalfZ * 2) / rows;
      const spineBow = (hash2(clusterSeed, 17) - 0.5) * (landform === 'foothill' ? 20.0 : 16.5);
      const sWave = (hash2(clusterSeed, 23) - 0.5) * 8.4;
      const fanSkew = (hash2(clusterSeed, 29) - 0.5) * 0.28;

      const lattice = [];
      for (let r = 0; r <= rows; r++) {
        const vNorm = rowFracs[r];
        const vSigned = vNorm * 2 - 1;
        const rowStagger = ((r % 2 === 1 ? 0.24 : -0.12) + (hash2(clusterSeed + r * 7, 37) - 0.5) * 0.14) * avgCellW;
        const rowArr = [];
        for (let c = 0; c <= cols; c++) {
          const uNorm = colFracs[c];
          const uSigned = uNorm * 2 - 1;
          const crescentEnv = 0.62 + 0.38 * Math.pow(Math.max(0.05, Math.sin(uNorm * Math.PI)), 0.58);
          const localHalfZ = totalHalfZ * crescentEnv * (1.0 + 0.14 * Math.sin(uNorm * TAU + clusterSeed));
          const spineZ = (1 - uSigned * uSigned) * spineBow + Math.sin(uSigned * Math.PI) * sWave;
          const fanScaleX = 1.0 + vSigned * fanSkew;
          const staggerHere = (c === 0 || c === cols) ? rowStagger * 0.35 : rowStagger;
          const edgeScale = (c === 0 || c === cols || r === 0 || r === rows) ? 0.72 : 1.0;

          const baseLx = uSigned * totalHalfX * fanScaleX + staggerHere;
          const baseLz = spineZ + vSigned * localHalfZ;
          const jx = (hash2(clusterSeed * 3 + r * 11, c * 17) - 0.5) * avgCellW * 0.36 * edgeScale;
          const jz = (hash2(clusterSeed * 5 + c * 13, r * 23) - 0.5) * avgCellD * 0.36 * edgeScale;
          rowArr.push(toClusterWorld(baseLx + jx, baseLz + jz));
        }
        lattice.push(rowArr);
      }

      const candidateCells = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const isCorner = (r === 0 || r === rows - 1) && (c === 0 || c === cols - 1);
          if (isCorner && hash2(clusterSeed + r * 41, c * 29) > 0.68) continue;

          const p00 = lattice[r][c];
          const p10 = lattice[r][c + 1];
          const p11 = lattice[r + 1][c + 1];
          const p01 = lattice[r + 1][c];
          const px = (p00[0] + p10[0] + p11[0] + p01[0]) * 0.25;
          const pz = (p00[1] + p10[1] + p11[1] + p01[1]) * 0.25;

          const distV = Math.hypot(px - vAnchor.cx, pz - vAnchor.cz);
          if (distV < 31 || distV > 132) continue;
          if (isInReservedZone(px, pz)) continue;
          if ([p00, p10, p11, p01].some(([vx0, vz0]) => isInReservedZone(vx0, vz0))) continue;
          const cellMinSpan = Math.min(
            Math.hypot(p10[0] - p00[0], p10[1] - p00[1]),
            Math.hypot(p01[0] - p00[0], p01[1] - p00[1]),
          );
          if (overlapsBuildingsOrFields(px, pz, 13.5, cellMinSpan)) continue;

          const cHs = [
            groundAt(px, pz),
            groundAt(p00[0], p00[1]),
            groundAt(p10[0], p10[1]),
            groundAt(p11[0], p11[1]),
            groundAt(p01[0], p01[1]),
          ];
          const minCH = Math.min(...cHs), maxCH = Math.max(...cHs);
          if (minCH < 1.06 || maxCH - minCH > 8.0) continue;
          candidateCells.push({ corners: [p00, p10, p11, p01], px, pz, r, c, slope: maxCH - minCH, distV });
        }
      }

      if (candidateCells.length < 4) continue;

      // 「乱中有序 · 单一主作连片大田」：整片 15~24 格大田统一由单一主作物（百亩金麦海 / 百亩菜花海 / 连片桑基鱼塘圩 / 随山茶园）统领，仅紧贴农家村舍内缘点缀一两畦房前菜圃！
      const clusterPrimaryCrop = (landform === 'foothill' && gradMag > 0.045)
        ? 'tea'
        : vAnchor.cropMix[clustersBuilt % vAnchor.cropMix.length];

      const clusterBundEdges = new Map();
      let builtInCluster = 0;
      candidateCells.forEach((cell, cIdx) => {
        let wantedType = clusterPrimaryCrop;
        if (cell.distV < 45 && cIdx === 0 && clusterPrimaryCrop !== 'vegetable') {
          wantedType = 'vegetable';
        } else if (landform === 'foothill' && cell.slope > 2.4) {
          wantedType = 'tea';
        }
        if (populateSinglePlot({
          type: wantedType,
          corners: cell.corners,
          clusterSeed,
          landform,
          seed: globalSeed++,
          anchorVillage: vAnchor,
          clusterBundEdges,
        })) {
          builtInCluster++;
        }
      });

      for (const edge of clusterBundEdges.values()) {
        const pts = [];
        for (let s = 0; s <= 5; s++) {
          pts.push(evalSharedCurvedEdge(edge.a, edge.b, s / 5, clusterSeed));
        }
        addTerrainBund(
          pts,
          edge.isMajor ? 0.78 : 0.56,
          edge.isMajor ? fmMats.grassyBund : fmMats.dryBund,
          edge.isMajor ? 0.078 : 0.064,
        );
      }

      // 贯穿整片百亩旱田的弯曲「阡陌主车辙道」
      const midR = Math.floor(rows * 0.5);
      if (lattice[midR] && lattice[midR].length >= 4 && builtInCluster >= 6) {
        const spinePts = [];
        for (let c = 0; c < cols; c++) {
          for (let s = 0; s < 3; s++) {
            spinePts.push(evalSharedCurvedEdge(lattice[midR][c], lattice[midR][c + 1], s / 3, clusterSeed));
          }
        }
        addTerrainBund(spinePts, 1.32, mats.dirtRoad ?? fmMats.dryBund, 0.095);
      }

      if (builtInCluster >= 2) {
        clustersBuilt++;
        const dirX = clusterCx - vAnchor.cx;
        const dirZ = clusterCz - vAnchor.cz;
        const dLen = Math.hypot(dirX, dirZ) || 1;
        addFieldLane(
          vAnchor.cx + (dirX / dLen) * 22,
          vAnchor.cz + (dirZ / dLen) * 22,
          clusterCx - (dirX / dLen) * 20,
          clusterCz - (dirZ / dLen) * 20,
          aIdx * 17 + clustersBuilt,
        );
      }
    }
  });

  // ============================================================================
  // 三、一次性批量生成五大农作物 InstancedMesh + GPU 春风麦浪/菜花翻涌顶点着色器（仅占 5 个 Draw Call！）
  // ============================================================================
  const cropGeo = createCropGeometries();
  const cropWindTime = uniform(0);
  const cropMat = createCropWindTSLMaterial(cropWindTime, {
    ampX: 0.075,
    ampZ: 0.048,
    minY: 0.10,
    maxY: 0.78,
    roughness: 0.84,
  });
  const dummy = new THREE.Object3D();

  // 按 1600m 空间扇区分块构建农作物 InstancedMesh，使 20km 全卷视野外 80%+ 茶树/油菜花/麦浪被 WebGPU 自动视锥剔除！
  const CROP_SECTOR = 1600;
  function addCropInstancedMesh(name, geom, list) {
    if (!list.length) return [];
    const group = new THREE.Group();
    group.name = name;
    root.add(group);
    const sectors = new Map();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const key = `${Math.floor(p.x / CROP_SECTOR)}_${Math.floor(p.z / CROP_SECTOR)}`;
      let arr = sectors.get(key);
      if (!arr) { arr = []; sectors.set(key, arr); }
      arr.push(p);
    }
    const created = [];
    for (const [key, pts] of sectors.entries()) {
      const inst = new THREE.InstancedMesh(geom, cropMat, pts.length);
      inst.name = `${name}-${key}`;
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.frustumCulled = true;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.angle, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      if (inst.boundingSphere) inst.boundingSphere.radius += 12;
      group.add(inst);
      created.push(inst);
    }
    return created;
  }

  const cropMeshes = [
    ...addCropInstancedMesh('rapeseed-blossom-fields', cropGeo.rapeseedGeo, rapeseedInstances),
    ...addCropInstancedMesh('golden-wheat-fields', cropGeo.wheatGeo, wheatInstances),
    ...addCropInstancedMesh('hillside-tea-bushes', cropGeo.teaGeo, teaInstances),
    ...addCropInstancedMesh('suburban-vegetable-beds', cropGeo.vegGeo, vegInstances),
    ...addCropInstancedMesh('mulberry-dyke-trees', cropGeo.mulberryGeo, mulberryInstances),
  ];

  for (const [q0, q1, q2, q3] of deferredDryPlotQuads) {
    groundAt.addPaddyPlot?.(q0, q1, q2, q3);
  }

  consolidate(staticGroup);

  function update(dt, viewerPos = null) {
    if (!(dt > 0)) return;
    cropWindTime.value += dt;
    const hasViewer = Boolean(viewerPos && Number.isFinite(viewerPos.x) && Number.isFinite(viewerPos.z));
    const vx = hasViewer ? viewerPos.x : 0;
    const vz = hasViewer ? viewerPos.z : 0;
    for (const w of walkers) {
      if (hasViewer) {
        const mx = (w.ax + w.bx) * 0.5 - vx, mz = (w.az + w.bz) * 0.5 - vz;
        if (mx * mx + mz * mz > 280 * 280) continue;
      }
      const cycle = w.len * 2;
      w.progress = (w.progress + dt * w.speed) % cycle;
      w.walkDist += dt * w.speed;
      const forward = w.progress <= w.len;
      const t = (forward ? w.progress : (cycle - w.progress)) / w.len;
      const wx = THREE.MathUtils.lerp(w.ax, w.bx, t);
      const wz = THREE.MathUtils.lerp(w.az, w.bz, t);
      w.group.position.set(wx, Math.max(0.85, groundAt(wx, wz)) + 0.02, wz);
      w.group.rotation.y = Math.atan2((w.bx - w.ax) * (forward ? 1 : -1), (w.bz - w.az) * (forward ? 1 : -1));
      const swing = Math.sin(w.walkDist * 2.5) * 0.26;
      if (w.legs?.length >= 2) {
        w.legs[0].rotation.x = swing;
        w.legs[1].rotation.x = -swing;
      }
      if (w.arms?.length >= 2) {
        w.arms[0].rotation.x = -swing * 0.5;
        w.arms[1].rotation.x = swing * 0.5;
      }
    }
  }
  update(0);

  return {
    root,
    staticGroup,
    villages: builtVillageAnchors,
    plots: builtPlots,
    villageCount: builtVillageCount,
    plotCount: builtPlots.length,
    suburbanHouseCount: totalSuburbanHouses,
    countsByType,
    cropInstanceCounts: {
      rapeseed: rapeseedInstances.length,
      wheat: wheatInstances.length,
      tea: teaInstances.length,
      vegetable: vegInstances.length,
      mulberry: mulberryInstances.length,
    },
    placedSites,
    dynamicExclusions: [...walkers.map(w => w.group), ...staticFigures, ...cropMeshes],
    update,
  };
}
