import * as THREE from 'three/webgpu';
import { uniform, materialReference, float, uv, texture } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createGoldenMistAuraMaterial,
  createGoldenMistRibbonMaterial,
  buildSwirlingMistRibbonGeo,
  getGoldenMoteTexture,
} from './xianxia-gold-aura.js';
import { createInstancedParticleSprite } from './tsl/material-base.js';
import {
  createTaijiBaguaPortalTSLMaterial,
  createEtherealAstrolabeTSLMaterial,
  createEtherealLoongTSLMaterial,
  createRitualVortexTSLMaterial,
  createRitualSilkTSLMaterial,
  createRitualWaveTSLMaterial,
} from './tsl/vfx-flight-aura-node.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function lerpAngle(a, b, t) {
  const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * t;
}

// ============================================================================
// 九天太极八卦流光仙阵 · 七大城池与奇观上空御剑传送阵配置（零石柱、纯灵光气旋）
// ============================================================================
export const TELEPORT_FORMATION_SPECS = Object.freeze([
  {
    id: 'ferry',
    name: '望江津 · 启程乾坤金阵',
    shortName: '望江启程阵',
    cityLabel: '起始江面 · 飞梁虹桥',
    tier: '起点枢纽',
    x: -182,
    z: 148,
    altitudeOffset: 52,
    minY: 56,
    lookAt: [-250, 32, -55],
    highlights: '长桥卧波 · 桥村良田 · 卷首青绿群峰',
    description: '凌空悬于起始渡口与长桥春渡之间的流光太极八卦金阵，自此可一念化虹直抵三大雄城与山海重镇。',
    primaryHex: 0xffcf60,
    accentHex: 0xfff5cb,
  },
  {
    id: 'qingxi',
    name: '清溪县城 · 汴虹天璇金阵',
    shortName: '清溪天璇阵',
    cityLabel: '清溪县城（临江州县大邑）',
    tier: '三大城池',
    x: 178,
    z: 736,
    altitudeOffset: 46,
    minY: 50,
    lookAt: [178, 32, 896],
    highlights: '十字御街 · 瓮城谯楼 · 虹桥漕运 · 环城万亩金畴',
    description: '凌空镇守清溪北瓮城江天上空的流光太极八卦金阵，俯瞰汴京风貌十字大街、钟鼓双楼与城外万亩良田。',
    primaryHex: 0xffca56,
    accentHex: 0xfff2c2,
  },
  {
    id: 'yunshuo',
    name: '云朔山城 · 镇北天枢金阵',
    shortName: '云朔天枢阵',
    cityLabel: '云朔山城（全卷最大三叠雄城）',
    tier: '三大城池',
    x: -2640,
    z: -1412,
    altitudeOffset: 52,
    minY: 58,
    lookAt: [-2640, 42, -1625],
    highlights: '三叠石城 · 六座高阁 · 五道跨街飞桥 · 防波巨港',
    description: '高悬北境海湾石堤之上，正对云朔下港、中市、上城三叠雄关及凌空飞架的五道拱形天桥。',
    primaryHex: 0xffd468,
    accentHex: 0xfff6cf,
  },
  {
    id: 'jinxi',
    name: '锦溪州城 · 烟雨天玑金阵',
    shortName: '锦溪天玑阵',
    cityLabel: '锦溪州城（《平江图》规制江南望州大城）',
    tier: '三大城池',
    x: 4360,
    z: 732,
    altitudeOffset: 52,
    minY: 56,
    lookAt: [4360, 28, 1010],
    highlights: '五纵五横水巷 · 州衙子城 · 五十古桥 · 百舸乌篷',
    description: '浮于江南望州大城「锦溪州城」北水关外港上空，十八道水陆城门、知州子城与水心荡飞阁尽收眼底。',
    primaryHex: 0xfac650,
    accentHex: 0xfff3c0,
  },
  {
    id: 'diecui',
    name: '叠翠梯田 · 云耕玉衡金阵',
    shortName: '叠翠玉衡阵',
    cityLabel: '叠翠梯田集（山阴七叠月牙水梯）',
    tier: '奇观重镇',
    x: -1120,
    z: -1512,
    altitudeOffset: 46,
    minY: 54,
    lookAt: [-1120, 34, -1668],
    highlights: '七叠月牙水镜梯田 · 半山碧茶园 · 竹笕引泉',
    description: '临空俯瞰山阴坡地层层叠叠的七级天光水镜梯田与山茶村落，云影金辉共徘徊。',
    primaryHex: 0xffce5c,
    accentHex: 0xfff4c6,
  },
  {
    id: 'bianliang',
    name: '京都汴梁 · 东京皇都金阵',
    shortName: '京都汴梁阵',
    cityLabel: '京都汴梁 · 东京开封府（独立三重城郭皇都）',
    tier: '独立皇都大城',
    x: 245,
    z: -265,
    altitudeOffset: 46,
    minY: 54,
    lookAt: [-170, 88, -240],
    highlights: '外城/内城/紫禁皇城 · 宣德门五凤楼 · 大庆殿 · 樊楼五阁 · 汴河大虹桥与东京夜市',
    description: '独立超大北宋皇都大城：破空入阵即直抵东京开封府，畅游三重城郭、琉璃金瓦紫禁皇城、十里御街千步廊、樊楼、大相国寺、开宝寺铁塔与汴河大虹桥，按 N 键更可赏万家灯火东京夜市。',
    primaryHex: 0xffd252,
    accentHex: 0xfff6cf,
  },
  {
    id: 'crimsonLoong',
    name: '丹枫赤龙谷 · 潜龙秘境金阵',
    shortName: '赤龙秘境阵',
    cityLabel: '丹枫赤龙谷（独立洞天秘境副本）',
    tier: '独立秘境副本',
    x: 5376,
    z: -1518,
    altitudeOffset: 22,
    minY: 26,
    lookAt: [5382, 46, -1648],
    highlights: '1:1 原生复刻《赤龍》 · 支持自在御剑 · 阵中太极金阵返卷',
    description: '独立洞天秘境副本（原生复刻《赤龍 · Crimson Loong》）：破空入阵即可驾剑畅游赤白双龙盘峰奇观，亦可飞入谷中传送金阵随时破空返卷。',
    primaryHex: 0xffc44e,
    accentHex: 0xfff1be,
  },
  {
    id: 'yanziwu',
    name: '姑苏燕子坞 · 参合烟波金阵',
    shortName: '燕子坞金阵',
    cityLabel: '燕子坞 · 参合庄（姑苏五岛水庄群落）',
    tier: '武侠仙侠奇景',
    x: 3636,
    z: 938,
    altitudeOffset: 44,
    minY: 48,
    lookAt: [3636, 16, 1085],
    highlights: '五岛水庄 · 三进坐北朝南参合庄 · 听香水榭 · 还施水阁 · 琴韵小筑 · 曼陀茶花屿',
    description: '浮于姑苏七百米荷荡烟波之上，俯瞰慕容氏五岛水庄：中轴三进参合庄、水上听香水榭、西岛还施水阁、东岛琴韵小筑与曼陀茶花屿。',
    primaryHex: 0xffcb58,
    accentHex: 0xfff3c4,
  },
  {
    id: 'peachBlossomIsland',
    name: '东海桃花岛 · 碧海落英金阵',
    shortName: '桃花岛金阵',
    cityLabel: '东海桃花岛（无边沧海奇门竹庄秘岛）',
    tier: '武侠仙侠奇景',
    x: 10420,
    z: 495,
    altitudeOffset: 46,
    minY: 50,
    lookAt: [10420, 26, 165],
    highlights: '无边东海巨岛 · 清音竹庄竹楼 · 九宫八卦奇门桃阵 · 弹指峰竹亭 · 三维飘瓣',
    description: '悬于画卷东极无边沧海桃花岛南澳上空，七百米巨岛老幼奇桃灼灼成阵，坐北朝南清音竹庄、重檐落英竹楼与弹指峰尽收眼底。',
    primaryHex: 0xffc668,
    accentHex: 0xfff2d2,
  },
  {
    id: 'haimen',
    name: '海门望潮 · 沧海开阳金阵',
    shortName: '海门开阳阵',
    cityLabel: '海门望潮镇（东海高崖望潮海港）',
    tier: '奇观重镇',
    x: 8120,
    z: -1440,
    altitudeOffset: 48,
    minY: 56,
    lookAt: [8120, 28, -1585],
    highlights: '重檐望潮海神阁 · 青石双栈渔港 · 东海万里烟波',
    description: '立于卷末东海高崖海湾上空，远眺海神崇阁、千帆渔埠与水天一色的浩瀚沧溟。',
    primaryHex: 0xffd66c,
    accentHex: 0xfff8d4,
  },
]);

let cachedFormationAssets = null;

// ============================================================================
// 1. 常驻空中「流光太极八卦仙阵」解析距离场（SDF）TSL 材质
// ============================================================================
function createTaijiBaguaPortalMaterial() {
  return createTaijiBaguaPortalTSLMaterial();
}

// ============================================================================
// 2. 传送启动专属「外层金色虚幻大光圈 + 金色虚幻天枢司南双指针」TSL 材质
// ============================================================================
function createEtherealAstrolabeMaterial(ritualUniforms) {
  return createEtherealAstrolabeTSLMaterial(ritualUniforms);
}

// ============================================================================
// 3. 传送启动专属「金色虚幻中国龙」TSL 材质
// ============================================================================
function createEtherealLoongMaterial(ritualUniforms, isEye = false) {
  return createEtherealLoongTSLMaterial(ritualUniforms, isEye);
}

function createSpiritMoteSprite({ positions, colors, map, size = 0.9, opacity = 0.9, name = 'spirit-motes' }) {
  const refSize = materialReference('_moteSize', 'float');
  const refOpacity = materialReference('_uOpacity', 'float');
  const built = createInstancedParticleSprite({
    count: positions.length / 3,
    positions,
    dynamicPositions: true,
    extraAttributes: {
      aColor: { array: colors, itemSize: 3, dynamic: false },
    },
    materialOptions: {
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      fog: false,
    },
    name,
    cacheKey: 'song-spirit-mote-sprite-v1',
    buildNodes: ({ mat, attrs }) => {
      mat._moteSize = size;
      mat._uOpacity = opacity;
      return {
        positionNode: attrs.position,
        sizeNode: refSize,
        colorNode: attrs.aColor,
        opacityNode: texture(map, uv()).a.mul(refOpacity),
      };
    },
  });
  built.material.uniforms = {
    uOpacity: {
      get value() { return built.material._uOpacity; },
      set value(v) { built.material._uOpacity = v; },
    },
  };
  return {
    sprite: built.sprite,
    material: built.material,
    geoShim: { attributes: { position: built.attributes.position } },
  };
}

function tubePartGeo(pts3, radii, radialSegs = 7, tubSegs = 14) {
  const curve = new THREE.CatmullRomCurve3(pts3.map(p => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubSegs, false);
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= tubSegs; i++) {
    const t = i / tubSegs;
    const p = curve.getPoint(t);
    const sc = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(sc));
    const r = THREE.MathUtils.lerp(radii[k], radii[k + 1], sc - k);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * TAU;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r;
      pos.push(p.x + n.x * ca + b.x * sa, p.y + n.y * ca + b.y * sa, p.z + n.z * ca + b.z * sa);
      uvs.push(j / radialSegs, t * 0.65);
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < tubSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const out = g.toNonIndexed();
  g.dispose();
  return out;
}

function buildEtherealChineseLoongRig(ritualUniforms) {
  const root = new THREE.Group();
  root.name = 'ritual-ethereal-chinese-loong';

  const loongMat = createEtherealLoongMaterial(ritualUniforms, false);
  const eyeMat = createEtherealLoongMaterial(ritualUniforms, true);

  // 1) 实时柔体蜿蜒神龙躯干网格 + 26 枚背脊火焰龙鳍（56 节脊柱 × 12 径向分段）
  const spineSegs = 56;
  const radSegs = 12;
  const ringStride = radSegs + 1;
  const bodyVertCount = (spineSegs + 1) * ringStride;
  const bodyPositions = new Float32Array(bodyVertCount * 3);
  const bodyNormals = new Float32Array(bodyVertCount * 3);
  const bodyUvs = new Float32Array(bodyVertCount * 2);
  const bodyIndices = [];

  for (let i = 0; i <= spineSegs; i++) {
    const t = i / spineSegs;
    for (let j = 0; j <= radSegs; j++) {
      const k = (i * ringStride + j) * 2;
      bodyUvs[k] = j / radSegs;
      bodyUvs[k + 1] = t;
    }
  }
  for (let i = 0; i < spineSegs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * ringStride + j;
      const b = a + ringStride;
      bodyIndices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.BufferAttribute(bodyPositions, 3));
  bodyGeo.setAttribute('normal', new THREE.BufferAttribute(bodyNormals, 3));
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(bodyUvs, 2));
  bodyGeo.setIndex(bodyIndices);
  const bodyMesh = new THREE.Mesh(bodyGeo, loongMat);
  bodyMesh.frustumCulled = false;
  bodyMesh.renderOrder = 8;
  root.add(bodyMesh);

  // 背脊连绵火焰龙鳍网格（随脊柱实时起伏）
  const finCount = 26;
  const finPositions = new Float32Array(finCount * 3 * 3);
  const finNormals = new Float32Array(finCount * 3 * 3);
  const finUvs = new Float32Array(finCount * 3 * 2);
  for (let f = 0; f < finCount; f++) {
    const uBase = (f + 2) / (finCount + 4);
    const k = f * 6;
    finUvs[k] = 0.5; finUvs[k + 1] = uBase;
    finUvs[k + 2] = 0.5; finUvs[k + 3] = uBase + 0.02;
    finUvs[k + 4] = 0.5; finUvs[k + 5] = uBase + 0.85 * (1 - uBase);
  }
  const finGeo = new THREE.BufferGeometry();
  finGeo.setAttribute('position', new THREE.BufferAttribute(finPositions, 3));
  finGeo.setAttribute('normal', new THREE.BufferAttribute(finNormals, 3));
  finGeo.setAttribute('uv', new THREE.BufferAttribute(finUvs, 2));
  const finMesh = new THREE.Mesh(finGeo, loongMat);
  finMesh.frustumCulled = false;
  finMesh.renderOrder = 8;
  root.add(finMesh);

  // 2) 精雕正统东方瑞龙首（局部朝向 +Z 为前吻，+Y 为额顶，±X 为左右角须）
  const headGroup = new THREE.Group();
  headGroup.renderOrder = 9;
  const headParts = [];

  const toBaked = g => {
    const ni = g.index ? g.toNonIndexed() : g.clone();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    if (!ni.attributes.uv) {
      ni.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ni.attributes.position.count * 2), 2));
    }
    g.dispose();
    return ni;
  };

  // 饱满龙颅与昂扬龙额
  const cranium = new THREE.SphereGeometry(0.62, 14, 12);
  cranium.scale(0.92, 0.82, 1.32);
  cranium.translate(0, 0.14, 0.25);
  headParts.push(toBaked(cranium));

  // 宽阔上扬东方龙吻与如意鼻头
  const snout = new THREE.CylinderGeometry(0.34, 0.52, 1.35, 10);
  snout.rotateX(Math.PI * 0.46);
  snout.translate(0, 0.08, 1.02);
  headParts.push(toBaked(snout));

  const noseBridge = new THREE.SphereGeometry(0.34, 10, 8);
  noseBridge.scale(0.95, 0.68, 1.15);
  noseBridge.translate(0, 0.24, 1.62);
  headParts.push(toBaked(noseBridge));

  // 微张咆哮下颌
  const jaw = new THREE.CylinderGeometry(0.22, 0.38, 1.12, 8);
  jaw.rotateX(Math.PI * 0.62);
  jaw.translate(0, -0.32, 0.88);
  headParts.push(toBaked(jaw));

  for (const sx of [-1, 1]) {
    // 高耸龙眉骨
    const brow = new THREE.SphereGeometry(0.22, 8, 6);
    brow.scale(0.85, 0.72, 1.45);
    brow.translate(sx * 0.38, 0.36, 0.58);
    headParts.push(toBaked(brow));

    // 鹿角式三叉修长神龙角（正统华夏神龙标志！）
    headParts.push(
      tubePartGeo(
        [
          [sx * 0.30, 0.42, 0.18],
          [sx * 0.62, 0.92, -0.45],
          [sx * 0.86, 1.38, -1.25],
          [sx * 0.96, 1.78, -2.05],
        ],
        [0.14, 0.105, 0.068, 0.018],
        7,
        16,
      ),
      // 第一分叉鹿角枝
      tubePartGeo(
        [
          [sx * 0.58, 0.86, -0.38],
          [sx * 0.88, 1.24, -0.32],
          [sx * 1.02, 1.52, -0.48],
        ],
        [0.082, 0.048, 0.014],
        6,
        9,
      ),
      // 第二分叉鹿角枝
      tubePartGeo(
        [
          [sx * 0.78, 1.22, -0.96],
          [sx * 0.64, 1.62, -1.18],
        ],
        [0.064, 0.014],
        6,
        7,
      ),
      // 飘逸修长龙须（3.4m S 形迎风飞舞）
      tubePartGeo(
        [
          [sx * 0.32, 0.12, 1.52],
          [sx * 0.95, 0.28, 1.18],
          [sx * 1.48, -0.10, 0.15],
          [sx * 1.82, 0.22, -1.15],
          [sx * 1.56, 0.48, -2.25],
        ],
        [0.055, 0.042, 0.028, 0.016, 0.005],
        6,
        18,
      ),
    );

    // 颊侧与脑后六绺如意流云火焰龙鬃
    for (let m = 0; m < 3; m++) {
      const my = -0.08 + m * 0.28;
      headParts.push(
        tubePartGeo(
          [
            [sx * 0.48, my, 0.05 - m * 0.12],
            [sx * (0.92 + m * 0.12), my + 0.22, -0.58 - m * 0.22],
            [sx * (1.12 + m * 0.15), my + 0.52, -1.35 - m * 0.28],
          ],
          [0.11, 0.068, 0.012],
          6,
          10,
        ),
      );
    }
  }

  const headMerged = mergeGeometries(headParts, false);
  headParts.forEach(g => g.dispose());
  headGroup.add(new THREE.Mesh(headMerged, loongMat));

  // 点睛炽白神目
  const eyeGeo = new THREE.SphereGeometry(0.11, 8, 8);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(sx * 0.42, 0.24, 0.66);
    headGroup.add(eye);
  }
  root.add(headGroup);

  // 3) 四足矫健探云鹰爪龙肢（前双爪 s=0.19，后双爪 s=0.56）+ 火焰分叉龙尾羽
  const buildClawLimbGroup = sideSign => {
    const g = new THREE.Group();
    const parts = [
      // 肩臂 -> 前腕 -> 掌心
      tubePartGeo(
        [
          [0, 0, 0],
          [sideSign * 0.68, -0.46, -0.28],
          [sideSign * 0.92, -0.88, 0.26],
          [sideSign * 0.86, -1.08, 0.68],
        ],
        [0.26, 0.19, 0.14, 0.12],
        7,
        12,
      ),
      // 肘部火焰流云毛簇
      tubePartGeo(
        [
          [sideSign * 0.72, -0.52, -0.24],
          [sideSign * 0.98, -0.44, -0.88],
          [sideSign * 1.08, -0.28, -1.38],
        ],
        [0.095, 0.055, 0.012],
        5,
        8,
      ),
    ];
    // 四趾苍劲龙爪（前三趾张握、后一距钩）
    for (let c = -1; c <= 1; c++) {
      parts.push(
        tubePartGeo(
          [
            [sideSign * 0.86 + c * 0.11, -1.08, 0.68],
            [sideSign * 0.92 + c * 0.22, -1.16, 1.06],
            [sideSign * 0.88 + c * 0.26, -1.36, 1.24],
          ],
          [0.058, 0.038, 0.008],
          5,
          7,
        ),
      );
    }
    parts.push(
      tubePartGeo(
        [
          [sideSign * 0.84, -1.10, 0.58],
          [sideSign * 0.82, -1.28, 0.28],
        ],
        [0.048, 0.010],
        5,
        5,
      ),
    );
    const merged = mergeGeometries(parts, false);
    parts.forEach(p => p.dispose());
    g.add(new THREE.Mesh(merged, loongMat));
    return g;
  };

  const limbs = [
    { group: buildClawLimbGroup(1), station: 0.19, side: 1 },
    { group: buildClawLimbGroup(-1), station: 0.22, side: -1 },
    { group: buildClawLimbGroup(1), station: 0.56, side: 1 },
    { group: buildClawLimbGroup(-1), station: 0.59, side: -1 },
  ];
  for (const l of limbs) root.add(l.group);

  // 舒展三叉流火龙尾羽（锚定于脊柱末端 s=1.0）
  const tailGroup = new THREE.Group();
  const tailParts = [
    tubePartGeo([[0, 0, 0], [0, 0.15, -1.15], [0, 0.38, -2.35]], [0.13, 0.08, 0.012], 6, 10),
    tubePartGeo([[0, 0, 0], [0.36, 0.26, -0.95], [0.68, 0.58, -1.95]], [0.10, 0.06, 0.010], 5, 9),
    tubePartGeo([[0, 0, 0], [-0.36, -0.18, -0.95], [-0.68, -0.42, -1.95]], [0.10, 0.06, 0.010], 5, 9),
  ];
  const tailMerged = mergeGeometries(tailParts, false);
  tailParts.forEach(p => p.dispose());
  tailGroup.add(new THREE.Mesh(tailMerged, loongMat));
  root.add(tailGroup);

  // 预分配姿态计算临时向量，零 GC 抖动
  const spinePts = Array.from({ length: spineSegs + 1 }, () => new THREE.Vector3());
  const tangents = Array.from({ length: spineSegs + 1 }, () => new THREE.Vector3());
  const normals = Array.from({ length: spineSegs + 1 }, () => new THREE.Vector3());
  const binormals = Array.from({ length: spineSegs + 1 }, () => new THREE.Vector3());
  const upHint = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();

  /**
   * 实时更新金色虚幻中国龙沿传送仙阵光圈盘旋/冲霄的游龙身姿
   */
  function updatePose(uProgress, ritualElapsed, portalYaw = 0) {
    const cy = Math.cos(portalYaw);
    const sy = Math.sin(portalYaw);
    // 局部阵面坐标系（rightX, upY, forwardZ）转世界/父节点坐标
    const toWorld = (lx, ly, lz, out) => {
      out.set(lx * cy + lz * sy, ly, -lx * sy + lz * cy);
    };

    const launchT = uProgress < 0.505
      ? smoothstep(0.32, 0.505, uProgress)
      : (1.0 - smoothstep(0.505, 0.82, uProgress));

    // 龙首角度随仪式疾速盘阵腾跃（2.45 秒内昂首游弋约 1.45 圈！）
    const headAngle = ritualElapsed * 3.55 + 0.45;
    const arcSpan = 3.35; // 龙身跨越约 192° 弧长（约 27m 修长神龙！）

    for (let i = 0; i <= spineSegs; i++) {
      const s = i / spineSegs; // 0 = 龙首，1 = 龙尾
      const theta = headAngle - s * arcSpan;

      // 矫健游龙双频蜿蜒波（径向起伏 + 前后穿阵穿梭！）
      const waveR = Math.sin(s * 10.5 - ritualElapsed * 7.2) * 0.92;
      const waveZ = Math.cos(s * 8.2 - ritualElapsed * 6.4) * 2.15;

      // 常态盘旋于外层虚幻大光圈（半径 ~8.15m），化虹冲霄时螺旋升腾拔高！
      const baseR = THREE.MathUtils.lerp(8.15, 5.10, launchT * 0.72) + waveR;
      const climbY = launchT * (26.0 - s * 16.5);

      const lx = Math.cos(theta) * baseR;
      const ly = 2.65 + Math.sin(theta) * baseR * 0.94 + climbY;
      const lz = waveZ + Math.sin(theta * 2.0) * 1.15;

      toWorld(lx, ly, lz, spinePts[i]);
    }

    // 计算平滑切向与无扭结背部法向帧（背部朝外背离阵心，姿态威严自然）
    for (let i = 0; i <= spineSegs; i++) {
      if (i === 0) tangents[i].subVectors(spinePts[0], spinePts[1]).normalize(); // +T 指向龙首前进方向
      else if (i === spineSegs) tangents[i].subVectors(spinePts[i - 1], spinePts[i]).normalize();
      else tangents[i].subVectors(spinePts[i - 1], spinePts[i + 1]).normalize();

      // 令龙背 (+N) 自然朝向光圈外侧偏上
      upHint.set(spinePts[i].x, spinePts[i].y - 2.65 + 3.5, spinePts[i].z).normalize();
      binormals[i].crossVectors(upHint, tangents[i]);
      if (binormals[i].lengthSq() < 1e-5) binormals[i].set(1, 0, 0);
      binormals[i].normalize();
      normals[i].crossVectors(tangents[i], binormals[i]).normalize();
    }

    // 更新龙躯饱满解剖变径网格（颈劲 -> 胸阔 -> 腰矫 -> 尾纤）
    for (let i = 0; i <= spineSegs; i++) {
      const s = i / spineSegs;
      const rBody = s < 0.12
        ? THREE.MathUtils.lerp(0.42, 0.56, s / 0.12)
        : (0.56 * Math.pow(1.0 - (s - 0.12) / 0.88, 0.78) + 0.06);
      const p = spinePts[i];
      const n = normals[i];
      const b = binormals[i];
      for (let j = 0; j <= radSegs; j++) {
        const a = (j / radSegs) * TAU;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const idx3 = (i * ringStride + j) * 3;
        const nx = n.x * ca + b.x * sa;
        const ny = n.y * ca + b.y * sa;
        const nz = n.z * ca + b.z * sa;
        bodyPositions[idx3] = p.x + nx * rBody;
        bodyPositions[idx3 + 1] = p.y + ny * rBody;
        bodyPositions[idx3 + 2] = p.z + nz * rBody;
        bodyNormals[idx3] = nx;
        bodyNormals[idx3 + 1] = ny;
        bodyNormals[idx3 + 2] = nz;
      }
    }
    bodyGeo.attributes.position.needsUpdate = true;
    bodyGeo.attributes.normal.needsUpdate = true;

    // 更新 26 枚背脊火焰龙鳍
    for (let f = 0; f < finCount; f++) {
      const idxS = Math.min(spineSegs - 2, 2 + f * 2);
      const s = idxS / spineSegs;
      const rBody = 0.54 * Math.pow(1.0 - s, 0.72) + 0.06;
      const finH = (0.68 - s * 0.42) * (1.0 + 0.18 * Math.sin(f * 1.7));
      const p0 = spinePts[idxS];
      const p1 = spinePts[idxS + 1];
      const n0 = normals[idxS];
      const t0 = tangents[idxS];
      const b0 = binormals[idxS];

      const k = f * 9;
      finPositions[k] = p0.x + n0.x * (rBody * 0.92);
      finPositions[k + 1] = p0.y + n0.y * (rBody * 0.92);
      finPositions[k + 2] = p0.z + n0.z * (rBody * 0.92);

      finPositions[k + 3] = p1.x + n0.x * (rBody * 0.90);
      finPositions[k + 4] = p1.y + n0.y * (rBody * 0.90);
      finPositions[k + 5] = p1.z + n0.z * (rBody * 0.90);

      finPositions[k + 6] = p0.x + n0.x * (rBody + finH) - t0.x * 0.48;
      finPositions[k + 7] = p0.y + n0.y * (rBody + finH) - t0.y * 0.48;
      finPositions[k + 8] = p0.z + n0.z * (rBody + finH) - t0.z * 0.48;

      for (let v = 0; v < 3; v++) {
        finNormals[k + v * 3] = b0.x;
        finNormals[k + v * 3 + 1] = b0.y;
        finNormals[k + v * 3 + 2] = b0.z;
      }
    }
    finGeo.attributes.position.needsUpdate = true;
    finGeo.attributes.normal.needsUpdate = true;

    // 定位东方瑞龙首（局部 +X=binormal, +Y=normal, +Z=tangent）
    headGroup.position.copy(spinePts[0]);
    rotMat.makeBasis(binormals[0], normals[0], tangents[0]);
    headGroup.quaternion.setFromRotationMatrix(rotMat);

    // 定位四只鹰爪龙足
    for (const limb of limbs) {
      const idxL = Math.min(spineSegs, Math.round(limb.station * spineSegs));
      limb.group.position.copy(spinePts[idxL]);
      rotMat.makeBasis(binormals[idxL], normals[idxL], tangents[idxL]);
      limb.group.quaternion.setFromRotationMatrix(rotMat);
    }

    // 定位分叉流火龙尾
    tailGroup.position.copy(spinePts[spineSegs]);
    rotMat.makeBasis(binormals[spineSegs], normals[spineSegs], tangents[spineSegs]);
    tailGroup.quaternion.setFromRotationMatrix(rotMat);
  }

  // 初始化零时刻有效顶点，确保任意时刻零 NaN
  updatePose(0, 0, 0);

  return {
    root,
    updatePose,
  };
}

function createStarSpiritMoteTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size * 2 - 1;
      const ny = (y + 0.5) / size * 2 - 1;
      const d = Math.hypot(nx, ny);
      const radial = Math.max(0, 1 - d);
      // 十字星芒 + 柔光圆核（保留原传送法阵标志性耀金星芒灵气光点质感！）
      const starCross = Math.exp(-Math.abs(nx) * 8.5) * Math.exp(-Math.abs(ny) * 1.9)
        + Math.exp(-Math.abs(ny) * 8.5) * Math.exp(-Math.abs(nx) * 1.9);
      const alpha = clamp(Math.pow(radial, 2.2) * 0.88 + starCross * 0.48 * radial, 0, 1);
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 238;
      data[idx + 2] = 162;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function getFormationAssets() {
  if (cachedFormationAssets) return cachedFormationAssets;

  const moteTex = getGoldenMoteTexture();
  const starMoteTex = createStarSpiritMoteTexture();

  const portalPlaneGeo = new THREE.PlaneGeometry(21.2, 21.2);
  const ritualAstrolabeGeo = new THREE.PlaneGeometry(26.8, 26.8);
  const groundMistPlaneGeo = new THREE.PlaneGeometry(22.0, 22.0);
  groundMistPlaneGeo.rotateX(-Math.PI * 0.5);

  const groundMistMat = createGoldenMistAuraMaterial({
    coreHex: 0xfff8de,
    mistHex: 0xf2b540,
    opacity: 0.52,
    innerClear: 0.22,
  });

  const mistRibbonMat = createGoldenMistRibbonMaterial({
    coreHex: 0xfff7d4,
    mistHex: 0xf2b33b,
    opacity: 0.68,
  });

  const vortexRibbonGeos = [
    buildSwirlingMistRibbonGeo({
      radius: 7.35,
      heightSpan: 2.8,
      turns: 1.45,
      phase: 0,
      tiltX: Math.PI * 0.5,
      tiltZ: 0.12,
      halfWidth: 0.95,
      segments: 56,
    }),
    buildSwirlingMistRibbonGeo({
      radius: 6.75,
      heightSpan: 2.4,
      turns: 1.35,
      phase: TAU / 3,
      tiltX: Math.PI * 0.5 - 0.20,
      tiltZ: -0.18,
      halfWidth: 0.78,
      segments: 52,
    }),
    buildSwirlingMistRibbonGeo({
      radius: 7.95,
      heightSpan: 3.1,
      turns: 1.25,
      phase: (TAU * 2) / 3,
      tiltX: Math.PI * 0.5 + 0.18,
      tiltZ: 0.15,
      halfWidth: 0.88,
      segments: 56,
    }),
  ];

  // 传送启动专属全局 TSL Uniform（驱动外层虚幻大光圈、虚幻双指针、金色虚幻中国龙与莲波）
  const ritualUniforms = {
    uTime: uniform(0),
    uIntensity: uniform(0),
    uWaveOpacity: uniform(0),
    uNeedleMain: uniform(Math.PI * 0.5),
    uNeedleSub: uniform(-Math.PI * 0.25),
    uHaloExpand: uniform(1.0),
  };

  const ritualAstrolabeMat = createEtherealAstrolabeMaterial(ritualUniforms);
  const ritualVortexMat = createRitualVortexTSLMaterial(ritualUniforms);
  const ritualSilkMat = createRitualSilkTSLMaterial(ritualUniforms);
  const ritualWaveMat = createRitualWaveTSLMaterial(ritualUniforms);

  const ritualVortexGeo = new THREE.CylinderGeometry(4.6, 3.4, 15.5, 48, 1, true);
  ritualVortexGeo.translate(0, 6.8, 0);

  const helixGeoA = buildSwirlingMistRibbonGeo({
    radius: 3.6,
    heightSpan: 16.5,
    turns: 2.1,
    phase: 0,
    tiltX: 0,
    tiltZ: 0,
    halfWidth: 0.42,
    segments: 56,
  });
  const helixGeoB = buildSwirlingMistRibbonGeo({
    radius: 3.2,
    heightSpan: 15.5,
    turns: 2.0,
    phase: TAU / 3,
    tiltX: 0,
    tiltZ: 0,
    halfWidth: 0.36,
    segments: 56,
  });
  const helixGeoC = buildSwirlingMistRibbonGeo({
    radius: 3.9,
    heightSpan: 17.2,
    turns: 1.9,
    phase: (TAU * 2) / 3,
    tiltX: 0,
    tiltZ: 0,
    halfWidth: 0.40,
    segments: 56,
  });

  cachedFormationAssets = {
    moteTex,
    starMoteTex,
    portalPlaneGeo,
    ritualAstrolabeGeo,
    groundMistPlaneGeo,
    groundMistMat,
    mistRibbonMat,
    vortexRibbonGeos,
    ritualUniforms,
    ritualAstrolabeMat,
    ritualVortexMat,
    ritualSilkMat,
    ritualWaveMat,
    ritualVortexGeo,
    helixGeoA,
    helixGeoB,
    helixGeoC,
  };
  return cachedFormationAssets;
}

function buildRitualFxGroup(assets) {
  const group = new THREE.Group();
  group.name = 'teleport-ritual-3d-fx';
  group.visible = false;

  // 1) 传送启动专属「外层虚幻大光圈 + 金色虚幻天枢司南双指针」罗盘面（与竖立八卦轮同轴对齐）
  const astrolabePivot = new THREE.Group();
  astrolabePivot.name = 'ritual-ethereal-astrolabe';
  astrolabePivot.position.y = 2.65;
  const astrolabeTilt = new THREE.Group();
  astrolabeTilt.rotation.x = -0.12;
  const astrolabeMesh = new THREE.Mesh(assets.ritualAstrolabeGeo, assets.ritualAstrolabeMat);
  astrolabeMesh.position.z = 0.24;
  astrolabeMesh.renderOrder = 7;
  astrolabeTilt.add(astrolabeMesh);
  astrolabePivot.add(astrolabeTilt);
  group.add(astrolabePivot);

  // 2) 传送启动专属「盘阵腾骧 · 金色虚幻中国龙」
  const chineseLoong = buildEtherealChineseLoongRig(assets.ritualUniforms);
  group.add(chineseLoong.root);

  // 3) 传送启动激涌升腾的 96 枚金色星芒灵气光点（伴随虚幻神龙与光圈冲霄！）
  const ritualMoteCount = 96;
  const ritualMotePos = new Float32Array(ritualMoteCount * 3);
  const ritualMoteColors = new Float32Array(ritualMoteCount * 3);
  const ritualMoteMeta = [];
  const rc1 = new THREE.Color(0xffd262);
  const rc2 = new THREE.Color(0xfff9da);
  const rcMix = new THREE.Color();
  for (let i = 0; i < ritualMoteCount; i++) {
    const baseAngle = (i / ritualMoteCount) * TAU * 3;
    const radius = 3.2 + ((i * 11) % 17) * 0.45;
    const phase = (i * 0.29) % 1;
    const speed = 0.38 + (i % 5) * 0.08;
    ritualMoteMeta.push({ baseAngle, radius, phase, speed });
    rcMix.copy(rc1).lerp(rc2, (i % 4) * 0.30);
    ritualMoteColors[i * 3] = rcMix.r;
    ritualMoteColors[i * 3 + 1] = rcMix.g;
    ritualMoteColors[i * 3 + 2] = rcMix.b;
    ritualMotePos[i * 3] = Math.cos(baseAngle) * radius;
    ritualMotePos[i * 3 + 1] = -1.5 + phase * 32.0;
    ritualMotePos[i * 3 + 2] = Math.sin(baseAngle) * radius;
  }
  const ritualMotesBuilt = createSpiritMoteSprite({
    positions: ritualMotePos,
    colors: ritualMoteColors,
    map: assets.starMoteTex,
    size: 1.08,
    opacity: 0.92,
    name: 'ritual-spirit-motes',
  });
  const ritualMotes = ritualMotesBuilt.sprite;
  const ritualMoteGeo = ritualMotesBuilt.geoShim;
  const ritualMoteMat = ritualMotesBuilt.material;
  ritualMotes.renderOrder = 8;
  group.add(ritualMotes);

  // 4) 护身金色灵雾气旋与莲波
  const vortexMesh = new THREE.Mesh(assets.ritualVortexGeo, assets.ritualVortexMat);
  group.add(vortexMesh);

  const helixGroup = new THREE.Group();
  helixGroup.position.y = 7.5;
  helixGroup.add(new THREE.Mesh(assets.helixGeoA, assets.ritualSilkMat));
  helixGroup.add(new THREE.Mesh(assets.helixGeoB, assets.ritualSilkMat));
  helixGroup.add(new THREE.Mesh(assets.helixGeoC, assets.ritualSilkMat));
  group.add(helixGroup);

  const shockwaveGroup = new THREE.Group();
  shockwaveGroup.position.y = 0.22;
  shockwaveGroup.add(new THREE.Mesh(assets.groundMistPlaneGeo, assets.ritualWaveMat));
  group.add(shockwaveGroup);

  return {
    group,
    astrolabePivot,
    chineseLoong,
    ritualMoteGeo,
    ritualMoteMeta,
    ritualMoteMat,
    vortexMesh,
    helixGroup,
    shockwaveGroup,
  };
}

function buildSingleFormationGroup(spec, yPos, arrivalYaw, assets) {
  const group = new THREE.Group();
  group.name = `teleport-formation-${spec.id}`;
  group.position.set(spec.x, yPos, spec.z);

  const portalWheel = new THREE.Group();
  portalWheel.name = 'taiji-bagua-aerial-wheel';
  portalWheel.position.y = 2.65;
  portalWheel.rotation.y = arrivalYaw;
  group.add(portalWheel);

  const portalTilt = new THREE.Group();
  portalTilt.rotation.x = -0.12;
  portalWheel.add(portalTilt);

  const portalMat = createTaijiBaguaPortalMaterial();
  const mainPortalMesh = new THREE.Mesh(assets.portalPlaneGeo, portalMat);
  mainPortalMesh.renderOrder = 6;
  portalTilt.add(mainPortalMesh);

  const vortexSwirlGroup = new THREE.Group();
  for (const rGeo of assets.vortexRibbonGeos) {
    const rm = new THREE.Mesh(rGeo, assets.mistRibbonMat);
    rm.renderOrder = 5;
    vortexSwirlGroup.add(rm);
  }
  portalTilt.add(vortexSwirlGroup);

  const baseMistDisc = new THREE.Mesh(assets.groundMistPlaneGeo, assets.groundMistMat);
  baseMistDisc.position.y = -0.25;
  baseMistDisc.renderOrder = 4;
  group.add(baseMistDisc);

  const cPrimary = new THREE.Color(spec.primaryHex || 0xffcf60);
  const cAccent = new THREE.Color(spec.accentHex || 0xfff5cb);
  const cMix = new THREE.Color();

  // A. 完整保留并强化原传送法阵标志性「螺旋升腾耀金星芒灵气光点柱」(108 枚自 -2m 盘旋升腾至 +34m！)
  const risingCount = 108;
  const risingPos = new Float32Array(risingCount * 3);
  const risingColors = new Float32Array(risingCount * 3);
  const risingMeta = [];
  for (let i = 0; i < risingCount; i++) {
    const baseAngle = (i / risingCount) * TAU * 3;
    const radius = 2.4 + ((i * 13) % 19) * 0.58;
    const phase = (i * 0.37) % 1;
    const speed = 0.08 + (i % 5) * 0.025;
    risingMeta.push({ baseAngle, radius, phase, speed });
    cMix.copy(cPrimary).lerp(cAccent, (i % 4) * 0.32);
    risingColors[i * 3] = cMix.r;
    risingColors[i * 3 + 1] = cMix.g;
    risingColors[i * 3 + 2] = cMix.b;

    const swirl0 = baseAngle + phase * 2.4;
    const curR0 = radius * (1 - phase * 0.28);
    risingPos[i * 3] = Math.cos(swirl0) * curR0;
    risingPos[i * 3 + 1] = -2.0 + phase * 36.0;
    risingPos[i * 3 + 2] = Math.sin(swirl0) * curR0;
  }
  const risingBuilt = createSpiritMoteSprite({
    positions: risingPos,
    colors: risingColors,
    map: assets.starMoteTex,
    size: 0.98,
    opacity: 0.92,
    name: 'teleport-spirit-motes',
  });
  const risingMotes = risingBuilt.sprite;
  const risingMoteGeo = risingBuilt.geoShim;
  risingMotes.renderOrder = 7;
  group.add(risingMotes);

  // B. 环绕竖立太极八卦阵轮飞旋的 72 枚贴轮金芒星点
  const moteCount = 72;
  const motePos = new Float32Array(moteCount * 3);
  const moteColors = new Float32Array(moteCount * 3);
  const moteMeta = [];

  for (let i = 0; i < moteCount; i++) {
    const baseAngle = (i / moteCount) * TAU * 2;
    const radius = 4.6 + ((i * 11) % 17) * 0.30;
    const zJitter = (((i * 7) % 13) - 6) * 0.32;
    const speed = 0.24 + (i % 5) * 0.06;
    moteMeta.push({ baseAngle, radius, zJitter, speed });
    cMix.copy(cPrimary).lerp(cAccent, (i % 4) * 0.32);
    moteColors[i * 3] = cMix.r;
    moteColors[i * 3 + 1] = cMix.g;
    moteColors[i * 3 + 2] = cMix.b;
    motePos[i * 3] = Math.cos(baseAngle) * radius;
    motePos[i * 3 + 1] = Math.sin(baseAngle) * radius;
    motePos[i * 3 + 2] = zJitter;
  }
  const wheelBuilt = createSpiritMoteSprite({
    positions: motePos,
    colors: moteColors,
    map: assets.starMoteTex,
    size: 0.72,
    opacity: 0.88,
    name: 'wheel-spirit-motes',
  });
  const motes = wheelBuilt.sprite;
  const moteGeo = wheelBuilt.geoShim;
  motes.renderOrder = 7;
  portalTilt.add(motes);

  return {
    group,
    portalWheel,
    portalMat,
    vortexSwirlGroup,
    baseMistDisc,
    risingMoteGeo,
    risingMeta,
    moteGeo,
    moteMeta,
    currentYaw: arrivalYaw,
  };
}

export function createTeleportFormations({
  scene,
  groundAt,
  storage,
  onAttune,
  onEnterFormation,
}) {
  const ATTUNED_KEY = 'qianli-teleport-attuned-v1';
  const assets = getFormationAssets();
  const root = new THREE.Group();
  root.name = 'song-aerial-teleport-formations';
  scene.add(root);

  const ritualFx = buildRitualFxGroup(assets);
  root.add(ritualFx.group);

  let attunedSet = new Set(['ferry']);
  try {
    const raw = storage?.getItem?.(ATTUNED_KEY);
    if (raw) {
      for (const id of JSON.parse(raw)) attunedSet.add(id);
    }
  } catch {
    /* 忽略本地存储读取异常 */
  }

  const persistAttuned = () => {
    try {
      storage?.setItem?.(ATTUNED_KEY, JSON.stringify([...attunedSet]));
    } catch {
      /* 忽略本地存储写入异常 */
    }
  };

  const nodes = TELEPORT_FORMATION_SPECS.map(spec => {
    const groundY = Math.max(0, groundAt ? groundAt(spec.x, spec.z) : 0);
    const y = Math.max(spec.minY ?? 42, groundY + (spec.altitudeOffset ?? 45));

    const [lx, ly, lz] = spec.lookAt;
    const dx = lx - spec.x;
    const dz = lz - spec.z;
    const arrivalYaw = Math.atan2(dx, -dz);
    const horizDist = Math.max(1, Math.hypot(dx, dz));
    const arrivalPitch = clamp(Math.atan2(ly - (y + 1.8), horizDist) * 0.45, -0.22, 0.08);

    const visuals = buildSingleFormationGroup(spec, y, arrivalYaw, assets);
    root.add(visuals.group);

    return {
      ...spec,
      position: [spec.x, y, spec.z],
      arrivalPosition: [spec.x, y + 1.85, spec.z],
      arrivalYaw,
      arrivalPitch,
      visuals,
      resonance: 0,
      ritualSpinPhase: 0,
    };
  });

  let elapsed = 0;
  let arrivalCooldown = 0;
  let latchedNodeId = null;
  let activePromptNode = null;
  let ritual = null;

  function applyRitualVisuals() {
    if (!ritual || !ritual.active) {
      ritualFx.group.visible = false;
      assets.ritualUniforms.uIntensity.value = 0;
      assets.ritualUniforms.uWaveOpacity.value = 0;
      return;
    }

    const u = clamp(ritual.elapsed / Math.max(0.1, ritual.duration), 0, 1);
    ritual.progress = u;
    if (u < 0.34) {
      ritual.phase = 1;
      ritual.phaseKey = 'gather';
    } else if (u < 0.67) {
      ritual.phase = 2;
      ritual.phaseKey = 'rainbow';
    } else {
      ritual.phase = 3;
      ritual.phaseKey = 'descent';
    }

    const isDeparture = u < 0.505;
    const activeNode = isDeparture ? ritual.sourceNode : ritual.targetNode;
    const anchor = isDeparture
      ? (ritual.sourceNode ? ritual.sourceNode.position : ritual.sourcePos)
      : ritual.targetNode.position;
    const portalYaw = activeNode?.visuals?.currentYaw ?? ritual.targetNode.arrivalYaw ?? 0;

    ritualFx.group.visible = true;
    ritualFx.group.position.set(anchor[0], anchor[1], anchor[2]);
    ritualFx.astrolabePivot.rotation.y = portalYaw;
    assets.ritualUniforms.uTime.value = elapsed + ritual.elapsed * 1.65;

    // 司南双指针动态校位：起阵阶段疾旋寻星，锁定天顶方位后激发冲霄金虹！
    const needleSweep = 1.0 - Math.pow(1.0 - clamp(u / 0.36, 0, 1), 2.8);
    const settleSpin = u > 0.505 ? (1.0 - smoothstep(0.505, 0.88, u)) * 1.8 : 0.0;
    assets.ritualUniforms.uNeedleMain.value = Math.PI * 0.5 - (1.0 - needleSweep) * TAU * 1.65 + settleSpin;
    assets.ritualUniforms.uNeedleSub.value = -Math.PI * 0.25 + (1.0 - needleSweep) * TAU * 1.15 - settleSpin * 0.75 + ritual.elapsed * 0.45;

    if (isDeparture) {
      const gatherT = clamp(u / 0.34, 0, 1);
      const launchT = clamp((u - 0.34) / 0.165, 0, 1);
      const intensity = smoothstep(0.0, 0.12, u) * 0.88 + launchT * 0.32;
      assets.ritualUniforms.uIntensity.value = intensity;
      assets.ritualUniforms.uHaloExpand.value = THREE.MathUtils.lerp(0.84, 1.04, smoothstep(0.0, 0.28, u)) + launchT * 0.10;

      const vortexR = THREE.MathUtils.lerp(1.22, 0.78, gatherT * 0.60 + launchT * 0.40);
      const vortexH = THREE.MathUtils.lerp(0.58, 1.65, smoothstep(0.0, 0.45, u));
      ritualFx.vortexMesh.scale.set(vortexR, vortexH, vortexR);
      ritualFx.vortexMesh.rotation.y = ritual.elapsed * 3.6;

      ritualFx.helixGroup.visible = true;
      ritualFx.helixGroup.rotation.y = ritual.elapsed * 4.8;
      ritualFx.helixGroup.position.y = 7.5 + launchT * 16.0;
      ritualFx.helixGroup.scale.set(1.0 - launchT * 0.25, 0.75 + gatherT * 0.48 + launchT * 0.55, 1.0 - launchT * 0.25);

      const pulse = clamp((u - 0.04) / 0.42, 0, 1);
      const s = THREE.MathUtils.lerp(0.45, 1.52, pulse);
      ritualFx.shockwaveGroup.scale.setScalar(s);
      ritualFx.shockwaveGroup.rotation.y = ritual.elapsed * 1.4;
      assets.ritualUniforms.uWaveOpacity.value = Math.sin(pulse * Math.PI) * 0.68;
    } else {
      const landT = clamp((u - 0.505) / 0.495, 0, 1);
      const fadeOut = 1 - smoothstep(0.78, 1.0, u);
      assets.ritualUniforms.uIntensity.value = (0.62 + 0.58 * (1 - landT * 0.35)) * fadeOut;
      assets.ritualUniforms.uHaloExpand.value = THREE.MathUtils.lerp(1.12, 1.0, smoothstep(0.505, 0.85, u));

      const vortexR = THREE.MathUtils.lerp(0.78, 1.38, smoothstep(0.52, 0.96, u));
      ritualFx.vortexMesh.scale.set(vortexR, THREE.MathUtils.lerp(1.58, 0.72, landT), vortexR);
      ritualFx.vortexMesh.rotation.y = -ritual.elapsed * 3.2;

      ritualFx.helixGroup.visible = true;
      ritualFx.helixGroup.rotation.y = -ritual.elapsed * 4.4;
      ritualFx.helixGroup.position.y = 7.5 + (1 - smoothstep(0.505, 0.82, u)) * 12.0;
      ritualFx.helixGroup.scale.set(0.92 + landT * 0.22, 1.12 - landT * 0.30, 0.92 + landT * 0.22);

      const shockT = clamp((u - 0.62) / 0.38, 0, 1);
      const shockEase = 1 - Math.pow(1 - shockT, 2.4);
      const s = THREE.MathUtils.lerp(0.42, 2.25, shockEase);
      ritualFx.shockwaveGroup.scale.setScalar(s);
      ritualFx.shockwaveGroup.rotation.y = -ritual.elapsed * 1.1;
      const shockAlpha = shockT > 0 ? Math.sin(Math.min(1, shockT * 1.15) * Math.PI) * (1 - smoothstep(0.72, 1.0, shockT)) : 0;
      assets.ritualUniforms.uWaveOpacity.value = clamp(shockAlpha * 0.78, 0, 1);
    }

    // 实时驱动「金色虚幻中国龙」沿外层虚幻大光圈盘阵腾骧与伴剑冲霄！
    ritualFx.chineseLoong.updatePose(u, ritual.elapsed, portalYaw);

    // 实时驱动传送仪式专属激涌升腾金色星芒灵气光点
    ritualFx.ritualMoteMat.uniforms.uOpacity.value = clamp(assets.ritualUniforms.uIntensity.value * 0.96, 0, 0.96);
    const rmPos = ritualFx.ritualMoteGeo.attributes.position.array;
    for (let i = 0; i < ritualFx.ritualMoteMeta.length; i++) {
      const m = ritualFx.ritualMoteMeta[i];
      const prog = (m.phase + ritual.elapsed * m.speed * 1.45) % 1;
      const swirlA = m.baseAngle + ritual.elapsed * 2.1 + prog * 3.2;
      const curR = m.radius * (1.06 - prog * 0.30);
      rmPos[i * 3] = Math.cos(swirlA) * curR;
      rmPos[i * 3 + 1] = -1.5 + prog * 34.0;
      rmPos[i * 3 + 2] = Math.sin(swirlA) * curR;
    }
    ritualFx.ritualMoteGeo.attributes.position.needsUpdate = true;
  }

  function triggerRitual(sourcePos, sourceNode, targetNode, duration = 2.45) {
    if (!targetNode) return null;
    const origin = Array.isArray(sourcePos) ? [...sourcePos] : [...targetNode.position];
    ritual = {
      active: true,
      elapsed: 0,
      duration: Math.max(0.4, duration),
      progress: 0,
      phase: 1,
      phaseKey: 'gather',
      sourcePos: origin,
      sourceNode: sourceNode ?? null,
      targetNode,
      targetId: targetNode.id,
    };
    arrivalCooldown = ritual.duration + 1.8;
    activePromptNode = null;
    applyRitualVisuals();
    return ritual;
  }

  function cancelRitual() {
    ritual = null;
    ritualFx.group.visible = false;
    assets.ritualUniforms.uIntensity.value = 0;
    assets.ritualUniforms.uWaveOpacity.value = 0;
  }

  function getCurrentFormation(playerPos = [0, 0, 0]) {
    const px = playerPos?.[0] ?? 0;
    const py = playerPos?.[1] ?? 0;
    const pz = playerPos?.[2] ?? 0;
    let best = null;
    let bestD = Infinity;
    for (const node of nodes) {
      const [nx, ny, nz] = node.position;
      const distXZ = Math.hypot(px - nx, pz - nz);
      const absDy = Math.abs(py - ny);
      if (distXZ <= 16.5 && absDy <= 11.5) {
        const d = Math.hypot(distXZ, absDy);
        if (d < bestD) {
          bestD = d;
          best = node;
        }
      }
    }
    return best;
  }

  function snapshot(playerPos = [0, 0, 0], currentId = null) {
    const activeId = currentId ?? getCurrentFormation(playerPos)?.id ?? null;
    return nodes.map(node => ({
      id: node.id,
      name: node.name,
      shortName: node.shortName,
      cityLabel: node.cityLabel,
      tier: node.tier,
      x: node.x,
      y: node.position[1],
      z: node.z,
      highlights: node.highlights,
      description: node.description,
      attuned: attunedSet.has(node.id),
      distance: Math.round(Math.hypot(playerPos[0] - node.x, playerPos[2] - node.z)),
      isCurrent: node.id === activeId,
    }));
  }

  function getFormationById(id) {
    return nodes.find(n => n.id === id) ?? null;
  }

  function markTeleported(targetId) {
    if (targetId) {
      attunedSet.add(targetId);
      persistAttuned();
    }
    latchedNodeId = targetId || null;
    arrivalCooldown = Math.max(arrivalCooldown, 1.8);
  }

  function update(dt, playerPosition, { playing = true, modalOpen = false } = {}) {
    if (dt > 0) {
      elapsed += dt;
      assets.groundMistMat.uniforms.uTime.value = elapsed;
      assets.mistRibbonMat.uniforms.uTime.value = elapsed;
      if (arrivalCooldown > 0) arrivalCooldown = Math.max(0, arrivalCooldown - dt);
      if (ritual && ritual.active) {
        ritual.elapsed += dt;
        if (ritual.elapsed >= ritual.duration) {
          cancelRitual();
        } else {
          applyRitualVisuals();
        }
      }
    }

    const px = playerPosition?.[0] ?? 0;
    const py = playerPosition?.[1] ?? 0;
    const pz = playerPosition?.[2] ?? 0;

    let nearest = null;
    let nearestDist3D = Infinity;
    let nearestDistXZ = Infinity;
    let nearestAbsDy = Infinity;

    for (const node of nodes) {
      const [nx, ny, nz] = node.position;
      const distXZ = Math.hypot(px - nx, pz - nz);
      const absDy = Math.abs(py - ny);
      const dist3D = Math.hypot(distXZ, absDy * 1.15);
      if (dist3D < nearestDist3D) {
        nearestDist3D = dist3D;
        nearestDistXZ = distXZ;
        nearestAbsDy = absDy;
        nearest = node;
      }

      const isRitualSource = Boolean(ritual?.active && ritual.progress < 0.52 && ritual.sourceNode?.id === node.id);
      const isRitualTarget = Boolean(ritual?.active && ritual.progress >= 0.48 && ritual.targetNode?.id === node.id);
      const closeEnough = distXZ < 1650 || isRitualSource || isRitualTarget;
      node.visuals.group.visible = distXZ < 1850 || isRitualSource || isRitualTarget;
      if (!node.visuals.group.visible) continue;

      const targetRes = (isRitualSource || isRitualTarget) ? 1.0 : smoothstep(56, 14, dist3D);
      node.resonance += (targetRes - node.resonance) * Math.min(1, dt * 5);

      let ritualBoost = 0;
      if (isRitualSource) {
        ritualBoost = smoothstep(0.0, 0.38, ritual.progress) * 5.8;
      } else if (isRitualTarget) {
        ritualBoost = (1 - smoothstep(0.68, 1.0, ritual.progress)) * 4.8;
      }
      if (dt > 0 && ritualBoost > 0) {
        node.ritualSpinPhase += dt * ritualBoost;
      }

      const v = node.visuals;
      const spinPhase = elapsed * (1.0 + node.resonance * 1.45) + node.ritualSpinPhase;
      v.portalMat.uniforms.uTime.value = elapsed;
      v.portalMat.uniforms.uSpin.value = spinPhase;
      v.portalMat.uniforms.uResonance.value = node.resonance;

      let desiredYaw = node.arrivalYaw;
      if (!isRitualSource && !isRitualTarget && distXZ > 34) {
        const toPlayerYaw = Math.atan2(nx - px, -(nz - pz));
        const altYaw = toPlayerYaw + Math.PI;
        const d1 = Math.abs(((toPlayerYaw - node.arrivalYaw + Math.PI) % TAU + TAU) % TAU - Math.PI);
        const d2 = Math.abs(((altYaw - node.arrivalYaw + Math.PI) % TAU + TAU) % TAU - Math.PI);
        const faceYaw = d1 <= d2 ? toPlayerYaw : altYaw;
        const farBlend = smoothstep(34, 96, distXZ) * 0.85;
        desiredYaw = lerpAngle(node.arrivalYaw, faceYaw, farBlend);
      }
      v.currentYaw = dt > 0 ? lerpAngle(v.currentYaw, desiredYaw, Math.min(1, dt * 4.5)) : desiredYaw;
      v.portalWheel.rotation.y = v.currentYaw;

      const distScale = 1.0 + smoothstep(85, 420, dist3D) * 0.46;
      v.portalWheel.scale.setScalar(distScale);
      v.portalWheel.position.y = 2.65 + Math.sin(elapsed * 1.35 + node.x * 0.01) * 0.22;

      v.vortexSwirlGroup.rotation.z = -spinPhase * 0.42;
      v.baseMistDisc.rotation.y = spinPhase * 0.22;

      if (closeEnough && dt > 0) {
        // 1) 保留并实时驱动螺旋升腾耀金星芒灵气光点柱（-2m 至 +34m）
        const rPos = v.risingMoteGeo.attributes.position.array;
        for (let i = 0; i < v.risingMeta.length; i++) {
          const m = v.risingMeta[i];
          const prog = (m.phase + elapsed * m.speed * (1 + node.resonance * 0.8 + ritualBoost * 0.35)) % 1;
          const swirlA = m.baseAngle + elapsed * 0.55 + prog * 2.4;
          const curR = m.radius * (1 - prog * 0.28);
          rPos[i * 3] = Math.cos(swirlA) * curR;
          rPos[i * 3 + 1] = -2.0 + prog * 36.0;
          rPos[i * 3 + 2] = Math.sin(swirlA) * curR;
        }
        v.risingMoteGeo.attributes.position.needsUpdate = true;

        // 2) 环绕竖立太极八卦阵轮飞旋的金芒星点
        const mPos = v.moteGeo.attributes.position.array;
        for (let i = 0; i < v.moteMeta.length; i++) {
          const m = v.moteMeta[i];
          const a = m.baseAngle - elapsed * m.speed * (1 + node.resonance * 0.75 + ritualBoost * 0.30);
          const rCur = m.radius + Math.sin(elapsed * 1.6 + i) * 0.35;
          mPos[i * 3] = Math.cos(a) * rCur;
          mPos[i * 3 + 1] = Math.sin(a) * rCur;
          mPos[i * 3 + 2] = m.zJitter + Math.cos(elapsed * 1.2 + i * 0.7) * 0.45;
        }
        v.moteGeo.attributes.position.needsUpdate = true;
      }
    }

    if (ritual && ritual.active) {
      activePromptNode = null;
      return null;
    }

    if (latchedNodeId) {
      const latchedNode = getFormationById(latchedNodeId);
      if (!latchedNode) {
        latchedNodeId = null;
      } else {
        const [lx, ly, lz] = latchedNode.position;
        if (Math.hypot(px - lx, pz - lz) > 21.5 || Math.abs(py - ly) > 15.0) {
          latchedNodeId = null;
        }
      }
    }

    const isInsideNearest = Boolean(nearest && nearestDistXZ <= 14.5 && nearestAbsDy <= 10.5);

    if (playing && !modalOpen && isInsideNearest) {
      if (!attunedSet.has(nearest.id)) {
        attunedSet.add(nearest.id);
        persistAttuned();
        onAttune?.(nearest, attunedSet.size, nodes.length);
      }

      if (latchedNodeId !== nearest.id && arrivalCooldown <= 0) {
        latchedNodeId = nearest.id;
        activePromptNode = null;
        onEnterFormation?.(nearest);
        return null;
      }

      activePromptNode = nearest;
    } else {
      activePromptNode = null;
    }

    return activePromptNode;
  }

  return {
    root,
    nodes,
    specs: TELEPORT_FORMATION_SPECS,
    update,
    snapshot,
    getFormationById,
    getCurrentFormation,
    markTeleported,
    triggerRitual,
    cancelRitual,
    get ritualState() {
      return ritual ? {
        active: ritual.active,
        phase: ritual.phase,
        phaseKey: ritual.phaseKey,
        progress: ritual.progress,
        elapsed: ritual.elapsed,
        duration: ritual.duration,
        targetId: ritual.targetId,
      } : null;
    },
    get activePromptNode() {
      return activePromptNode;
    },
    get attunedCount() {
      return attunedSet.size;
    },
  };
}
