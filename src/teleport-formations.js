import * as THREE from 'three/webgpu';
import { eastSea } from './realm-links.js';
import { RITUAL_HANDOFF } from './portal/flight-time.js';
import { createFormationDial } from './formation-dial.js';
import { uniform, materialReference, float, uv, texture } from 'three/tsl';
import { buildEtherealChineseLoongRig } from './ritual-loong.js';
import {
  createGoldenMistAuraMaterial,
  createGoldenMistRibbonMaterial,
  buildSwirlingMistRibbonGeo,
  getGoldenMoteTexture,
} from './xianxia-gold-aura.js';
import { createInstancedParticleSprite } from './tsl/material-base.js';
import {
  createEtherealAstrolabeTSLMaterial,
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
// 九天太极八卦流光仙阵 · 城池、奇观与洞天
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
    highlights: '州桥东市 · 宣德门 · 汴河灯火',
    description: '入京后按 Esc 可步入东市，在茶摊前按 X 搭话。入夜沿汴河赏灯。',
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
    highlights: '赤白双龙 · 云瀑枫林',
    description: '御剑穿行丹枫与云瀑之间，循湖上金阵返卷。',
    primaryHex: 0xffc44e,
    accentHex: 0xfff1be,
  },
  {
    id: 'huaguo',
    name: '东海尽头 · 花果山金阵',
    shortName: '花果山阵',
    cityLabel: '花果山 · 水帘洞天',
    tier: '独立秘境副本',
    x: eastSea.x,
    z: eastSea.z,
    altitudeOffset: eastSea.altitude,
    minY: eastSea.altitude,
    lookAt: [eastSea.summit, 118, eastSea.z],
    highlights: '桃林猿声 · 水帘洞天',
    description: '东海尽头，穿云望见群峰。循桃林石径过溪，瀑后别有洞天。',
    primaryHex: 0xffcc67,
    accentHex: 0xffdece,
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
// 1. 传送启动专属「外层金色虚幻大光圈 + 金色虚幻天枢司南双指针」TSL 材质
// ============================================================================
function createEtherealAstrolabeMaterial(ritualUniforms) {
  return createEtherealAstrolabeTSLMaterial(ritualUniforms);
}

// ============================================================================
// 2. 传送启动专属灵气光点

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
    astrolabeTilt,
    chineseLoong,
    ritualMoteGeo,
    ritualMoteMeta,
    ritualMoteMat,
    vortexMesh,
    helixGroup,
    shockwaveGroup,
  };
}

function buildSingleFormationGroup(spec, yPos, arrivalYaw, assets, dial) {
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
    face: dial.mount(portalTilt),
    reveal: 1,
    setReveal(alpha) {
      if (this.reveal === alpha) return;
      this.reveal = alpha;
      risingMotes.material.uniforms.uOpacity.value = .92 * alpha;
      motes.material.uniforms.uOpacity.value = .88 * alpha;
      // The soft ground and ribbon materials are shared across gates.
      // Avoid changing their uniforms when just one wheel recedes.
      baseMistDisc.visible = vortexSwirlGroup.visible = alpha > .35;
    },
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
  specs = TELEPORT_FORMATION_SPECS,
  nearOnly = false,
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
  const guardian = new THREE.Group();
  guardian.name = 'formation-guardian';
  guardian.visible = false;
  root.add(guardian);
  const dragon = ritualFx.chineseLoong;
  const dial = createFormationDial(dragon.headGroup);
  let summonedFace;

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

  const nodes = specs.map(spec => {
    const groundY = Math.max(0, groundAt ? groundAt(spec.x, spec.z) : 0);
    const y = Math.max(spec.minY ?? 42, groundY + (spec.altitudeOffset ?? 45));

    const [lx, ly, lz] = spec.lookAt;
    const dx = lx - spec.x;
    const dz = lz - spec.z;
    const arrivalYaw = Math.atan2(dx, -dz);
    const horizDist = Math.max(1, Math.hypot(dx, dz));
    const arrivalPitch = clamp(Math.atan2(ly - (y + 1.8), horizDist) * 0.45, -0.22, 0.08);

    const visuals = buildSingleFormationGroup(spec, y, arrivalYaw, assets, dial);
    visuals.group.visible = !nearOnly;
    root.add(visuals.group);

    return {
      ...spec,
      position: [spec.x, y, spec.z],
      arrivalPosition: [spec.x, y + 1.85, spec.z],
      arrivalYaw,
      arrivalPitch,
      visuals,
      resonance: 0,
      spin: 0,
      ritualSpinPhase: 0,
    };
  });

  let elapsed = 0;
  let arrivalCooldown = 0;
  let latchedNodeId = null;
  let arrivalId = null;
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

    const isDeparture = u < RITUAL_HANDOFF;
    const activeNode = isDeparture ? ritual.sourceNode : ritual.targetNode;
    const anchor = isDeparture
      ? (ritual.sourceNode ? ritual.sourceNode.position : ritual.sourcePos)
      : ritual.targetNode.position;
    const portalYaw = activeNode?.visuals?.currentYaw ?? ritual.targetNode.arrivalYaw ?? 0;

    guardian.visible = false;
    if (dragon.root.parent !== ritualFx.group) ritualFx.group.add(dragon.root);
    // Only the departure OR arrival gate belongs in the cinematic. Distant
    // destinations remain in the map and are visible again on free flight.
    for (const node of nodes) node.visuals.group.visible = node === activeNode;
    // Leave the destination unobstructed once the camera reaches the gate.
    // Keep the trigger alive so the player can still choose an onward trip.
    const reveal = !isDeparture && activeNode?.id === arrivalId ? 1 - smoothstep(.88, 1, u) : 1;
    activeNode?.visuals.setReveal(reveal);
    if (!activeNode) summonedFace ??= dial.mount(ritualFx.astrolabeTilt);
    if (summonedFace) summonedFace.visible = !activeNode;
    const face = activeNode?.visuals.face ?? summonedFace;
    const seconds = elapsed + ritual.elapsed * 2;
    if (!activeNode) {
      face.material.uniforms.uTime.value = seconds;
      face.material.uniforms.uSpin.value = seconds;
      face.material.uniforms.uResonance.value = 1;
    }
    face.rotation.z = seconds * .065;
    face.material.opacity = .93 * reveal;
    dial.focus(face, seconds, 1);
    ritualFx.group.visible = true;
    ritualFx.group.position.set(anchor[0], anchor[1], anchor[2]);
    ritualFx.astrolabePivot.rotation.y = portalYaw;
    assets.ritualUniforms.uTime.value = elapsed + ritual.elapsed * 1.65;

    // 司南双指针动态校位：起阵阶段疾旋寻星，锁定天顶方位后激发冲霄金虹！
    const needleSweep = 1.0 - Math.pow(1.0 - clamp(u / 0.36, 0, 1), 2.8);
    const settleSpin = u > RITUAL_HANDOFF ? (1.0 - smoothstep(RITUAL_HANDOFF, 0.88, u)) * 1.8 : 0.0;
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
      const landT = clamp((u - RITUAL_HANDOFF) / (1 - RITUAL_HANDOFF), 0, 1);
      const fadeOut = 1 - smoothstep(0.78, 1.0, u);
      assets.ritualUniforms.uIntensity.value = (0.62 + 0.58 * (1 - landT * 0.35)) * fadeOut;
      assets.ritualUniforms.uHaloExpand.value = THREE.MathUtils.lerp(1.12, 1.0, smoothstep(RITUAL_HANDOFF, 0.85, u));

      const vortexR = THREE.MathUtils.lerp(0.78, 1.38, smoothstep(0.52, 0.96, u));
      ritualFx.vortexMesh.scale.set(vortexR, THREE.MathUtils.lerp(1.58, 0.72, landT), vortexR);
      ritualFx.vortexMesh.rotation.y = -ritual.elapsed * 3.2;

      ritualFx.helixGroup.visible = true;
      ritualFx.helixGroup.rotation.y = -ritual.elapsed * 4.4;
      ritualFx.helixGroup.position.y = 7.5 + (1 - smoothstep(RITUAL_HANDOFF, 0.82, u)) * 12.0;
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

  function triggerRitual(sourcePos, sourceNode, targetNode, duration = 2.45, startElapsed = 0) {
    if (!targetNode) return null;
    const origin = Array.isArray(sourcePos) ? [...sourcePos] : [...targetNode.position];
    ritual = {
      active: true,
      elapsed: clamp(startElapsed, 0, Math.max(0.4, duration)),
      duration: Math.max(0.4, duration),
      progress: 0,
      phase: 1,
      phaseKey: 'gather',
      sourcePos: origin,
      sourceNode: sourceNode ?? null,
      targetNode,
      targetId: targetNode.id,
    };
    arrivalCooldown = ritual.duration - ritual.elapsed + 1.8;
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
    arrivalId = latchedNodeId = targetId || null;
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

      const isRitualSource = ritual?.active && ritual.progress < RITUAL_HANDOFF && ritual.sourceNode === node;
      const isRitualTarget = ritual?.active && ritual.progress >= RITUAL_HANDOFF && ritual.targetNode === node;
      const closeEnough = distXZ < 1650 || isRitualSource || isRitualTarget;
      // The capital gate sits directly above Xuande Gate on the opening
      // sightline. Reveal it on approach or when explicitly summoned.
      let reveal = nearOnly && !ritual?.active ? 1 - smoothstep(64, 104, dist3D) : 1;
      if (!ritual?.active && node.id === arrivalId) {
        const clear = smoothstep(12, 21.5, Math.hypot(distXZ, absDy * 1.45));
        reveal *= clear;
        if (clear === 1) arrivalId = null;
      }
      if (!ritual?.active) node.visuals.group.visible = distXZ < 1850 && reveal > 0;
      if (!node.visuals.group.visible) continue;

      const targetRes = (isRitualSource || isRitualTarget) ? 1.0 : 1 - smoothstep(14, 56, dist3D);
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
      node.spin += dt * (1.0 + node.resonance * 1.45);
      const spinPhase = node.spin + node.ritualSpinPhase;
      v.face.material.uniforms.uTime.value = elapsed;
      v.face.material.uniforms.uSpin.value = spinPhase;
      v.face.material.uniforms.uResonance.value = node.resonance;

      let desiredYaw = node.arrivalYaw;
      if (!isRitualSource && !isRitualTarget && distXZ > 34) {
        const toPlayerYaw = Math.atan2(px - nx, pz - nz);
        const altYaw = toPlayerYaw + Math.PI;
        const d1 = Math.abs(((toPlayerYaw - node.arrivalYaw + Math.PI) % TAU + TAU) % TAU - Math.PI);
        const d2 = Math.abs(((altYaw - node.arrivalYaw + Math.PI) % TAU + TAU) % TAU - Math.PI);
        const faceYaw = d1 <= d2 ? toPlayerYaw : altYaw;
        const farBlend = smoothstep(34, 96, distXZ) * 0.85;
        desiredYaw = lerpAngle(node.arrivalYaw, faceYaw, farBlend);
      }
      v.currentYaw = dt > 0 ? lerpAngle(v.currentYaw, desiredYaw, Math.min(1, dt * 4.5)) : desiredYaw;
      v.portalWheel.rotation.y = v.currentYaw;

      if (ritual?.active) {
        v.portalWheel.scale.setScalar(1);
        v.portalWheel.position.y = 2.65;
      } else {
        v.portalWheel.scale.setScalar(1.0 + smoothstep(85, 420, dist3D) * 0.46);
        v.portalWheel.position.y = 2.65 + Math.sin(elapsed * 1.35 + node.x * 0.01) * 0.22;
        v.face.rotation.z = elapsed * .065;
        v.face.material.opacity = (.61 + .32 * node.resonance) * reveal;
        v.setReveal(reveal);
      }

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

    // Share the rig across all gates. Keep its slow patrol independent of the
    // departure/landing state so merely flying past never triggers travel.
    const near = nearestDist3D < (nearOnly ? 96 : 165) && nearest?.visuals.group.visible ? nearest : null;
    const yaw = near?.visuals.currentYaw ?? 0;
    dial.focus(near?.visuals.face, elapsed, near?.resonance);
    guardian.visible = (playing || modalOpen) && !!near && nearestDist3D < 96 && arrivalCooldown <= 0;
    if (guardian.visible) {
      if (dragon.root.parent !== guardian) guardian.add(dragon.root);
      guardian.position.fromArray(near.position);
      const glow = near.visuals.reveal * (1 - smoothstep(55, 96, nearestDist3D));
      assets.ritualUniforms.uIntensity.value = glow * (.68 + .25 * near.resonance);
      assets.ritualUniforms.uTime.value = elapsed;
      dragon.updatePose(.25, elapsed * .23, yaw);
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
    specs,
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
