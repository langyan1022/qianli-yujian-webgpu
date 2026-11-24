import * as THREE from 'three';

// ============================================================================
// 北宋人物「基础 GLB + 实时程序化参数微雕（体型骨骼 / 年龄胡须发色 / 双层宋锦色谱 / 角色器物）」系统
// ----------------------------------------------------------------------------
// 设计原则：
//  - GLB 仅作为高质量雕刻基础底模，绝不让街头出现千篇一律的复制人！
//  - 同一基础 GLB 通过确定性 DNA 种子在运行期零 GC 实时微雕：
//      1. 骨骼参数化体型（身高、肩宽、胸厚、腰臀、头型比例、老态含胸前倾、步频）
//      2. 年龄与毛发演化（青年无须 -> 壮年八字胡短须 -> 中年三绺长髯 -> 霜白长须寿眉 + TSL 实时花白发色！）
//      3. 宋代女性发饰（步摇金钗 / 白玉簪 / 宋代簪花牡丹海棠）
//      4. 跨角色动态换装与手持器物（禁军红缨枪 / 巡兵朴刀 / 仕女油纸伞与团扇 / 文士折扇书卷 / 文官朝笏）
//      5. TSL 多通道着色（主衣袍宋代色谱 + 次衣裤裙副色微调 + 肤色冷暖晒黑度 + 织物糙度）
// ============================================================================

function hash32(n) {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

function makeSeedRng(seed) {
  let s = hash32(seed + 1337) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 北宋历史雅致服饰色谱（按社会阶层区分，与《东京梦华录》公服制度一致！）
export const SONG_ROLE_PALETTES = {
  // 北宋文官公服制度：三品以上紫、五品以上绯、七品以上绿、九品以上青（绝不使用御用明黄！）
  courtOfficial: [0x5e2854, 0x9e2c24, 0x2f6348, 0x345d7e, 0x6f2d4c, 0x8e2824],
  // 北宋禁军重甲卫士：绛红/朱红/玄绛战袍
  imperialGuard: [0xa82a22, 0xb83426, 0x8e2420, 0x9c2e24],
  // 开封府巡城兵/厢军：皂红/玄铁蓝/赭红/深青号衣
  citySoldier: [0x882822, 0x354a5c, 0x6d2c28, 0x2f4352, 0x7b2d24],
  // 北宋文士/儒生：天青/月白/竹青/松烟/莲灰/靛蓝
  scholar: [0x4c8486, 0xc8c4b4, 0x527a66, 0x3c5f80, 0x7c8a7a, 0x6d7d92, 0xa89b82],
  // 商贾掌柜：赭褐/茶色/藏青/墨绿/驼褐/绛紫
  merchant: [0x785038, 0x425668, 0x5d6448, 0x886442, 0x644454, 0x6a5646],
  // 宋代仕女：藕荷粉/青碧/杏黄/梅红/柳绿/月白/丁香紫
  lady: [0xc9747a, 0x589894, 0xd8a85c, 0x966482, 0x729a72, 0xdfd4be, 0x5882a0],
  parasolLady: [0xd4626c, 0x4c9692, 0xdca248, 0x9c5e7c, 0x608e72, 0xe2d8c4, 0x4d789e],
  palaceAttendant: [0xd69c98, 0x92b8ac, 0xdcc288, 0xb298bc, 0xc8a48c],
  // 市井百姓与村妇：素麻/靛青/茶褐/艾绿/苍灰/赭黄
  townsfolk: [0x8a7c68, 0x4a687e, 0x7a5c46, 0x64785e, 0x9a8866, 0x7e5456, 0x5c6870],
  porter: [0x486278, 0x867862, 0x5c6654, 0x6e5a48, 0x4e5c68],
  hawker: [0x506c82, 0x8c6844, 0x647458, 0x785848, 0x967e56],
  // 顽童：桃粉/天青/鹅黄/嫩绿/米白
  child: [0x5ea29e, 0xd88892, 0xdcb460, 0x74a474, 0x6a8eb0, 0xd89668],
  // 高僧：禅灰/枯木褐/烟青（袈裟保持原杏橘色不受染）
  monk: [0x7c746c, 0x6e6860, 0x867a6a, 0x686e70],
};

// 次要衣裙/裤装/衬里副色微调色盘（仅作用于 Q2/Q3 非肤非黑非金属织物！）
const SECONDARY_GARMENT_TINTS = [
  0xc8b8a4, 0x98a4a8, 0xa89284, 0x8e9a88, 0xb89698, 0x8692a2, 0xbca884, 0x9c8e9c,
];

const PARASOL_CANOPY_COLORS = [
  0xc93b2c, 0xdca03c, 0x489698, 0xd26a78, 0xeae0c8, 0x4d78a0, 0x5c8e68,
];

const FEMALE_ARCHETYPES = new Set([
  'song-lady', 'song-lady-cloak', 'song-woman', 'song-peasant-woman', 'song-elder-woman', 'song-girl',
]);
const YOUNG_FEMALE_ARCHETYPES = new Set(['song-lady', 'song-lady-cloak', 'song-woman']);
const CHILD_ARCHETYPES = new Set(['song-boy', 'song-girl', 'song-kid-straw']);
const ARMORED_ARCHETYPES = new Set(['song-guard', 'song-patrol']);
const NO_BEARD_ARCHETYPES = new Set([
  'song-lady', 'song-lady-cloak', 'song-woman', 'song-peasant-woman', 'song-elder-woman',
  'song-boy', 'song-girl', 'song-kid-straw', 'song-monk',
]);
const ALREADY_BEARDED_ARCHETYPES = new Set(['song-official', 'song-scholar', 'song-merchant']);
const HAS_BUILT_IN_PROP_ARCHETYPES = new Set(['song-porter']);

// 精确校准各基础模型 head 骨骼原点到嘴唇/下巴/发髻的局部偏移（由 Blender GLB 实测！）
const HEAD_FACE_ANCHOR = {
  'song-official':      { mouthY: -0.038, z: 0.092, pinY: 0.140 },
  'song-scholar':       { mouthY: -0.038, z: 0.088, pinY: 0.145 },
  'song-guard':         { mouthY: -0.022, z: 0.086, pinY: 0.130 },
  'song-patrol':        { mouthY: -0.022, z: 0.086, pinY: 0.130 },
  'song-merchant':      { mouthY: -0.024, z: 0.082, pinY: 0.130 },
  'song-commoner':      { mouthY: -0.024, z: 0.088, pinY: 0.135 },
  'song-laborer':       { mouthY: -0.022, z: 0.086, pinY: 0.130 },
  'song-lady':          { mouthY: -0.020, z: 0.082, pinY: 0.148 },
  'song-lady-cloak':    { mouthY: -0.020, z: 0.082, pinY: 0.152 },
  'song-woman':         { mouthY: -0.020, z: 0.082, pinY: 0.148 },
  'song-peasant-woman': { mouthY: -0.020, z: 0.082, pinY: 0.142 },
  'song-elder-woman':   { mouthY: -0.020, z: 0.082, pinY: 0.142 },
};

function findBoneByName(bones, name) {
  if (bones[name]) return bones[name];
  const noDot = name.replace(/\./g, '');
  if (bones[noDot]) return bones[noDot];
  const under = name.replace(/\./g, '_');
  if (bones[under]) return bones[under];
  return null;
}

/**
 * 为任意单个北宋市民/官员/士兵生成确定性「程序化参数微雕 DNA」
 * 保证哪怕数十人共享同一基础 GLB，每人身高体态、脸型比例、胡须年龄、发色花白度、主副衣色与随身器物皆截然不同！
 */
export function computeCitizenParametricDNA(seed = 1, role = 'townsfolk', archetypeId = 'song-commoner') {
  const rng = makeSeedRng(seed * 7919 + archetypeId.length * 131 + role.length * 53);
  const isChild = CHILD_ARCHETYPES.has(archetypeId);
  const isFemale = FEMALE_ARCHETYPES.has(archetypeId);
  const isArmored = ARMORED_ARCHETYPES.has(archetypeId);
  const isElderBase = archetypeId === 'song-elder-woman' || archetypeId === 'song-monk';
  const isGuardRole = role === 'imperialGuard' || role === 'citySoldier' || isArmored;
  const isOfficialRole = role === 'courtOfficial' || archetypeId === 'song-official';

  // 1) 年龄层级决定发色花白、胡须款式、含胸体态与步速！
  let ageTier = 'adult';
  const ageRoll = rng();
  if (isChild) {
    ageTier = 'child';
  } else if (isElderBase) {
    ageTier = ageRoll < 0.65 ? 'elder' : 'mature';
  } else if (isOfficialRole) {
    ageTier = ageRoll < 0.28 ? 'elder' : (ageRoll < 0.78 ? 'mature' : 'adult');
  } else if (isGuardRole) {
    ageTier = ageRoll < 0.55 ? 'youth' : (ageRoll < 0.90 ? 'adult' : 'mature');
  } else if (YOUNG_FEMALE_ARCHETYPES.has(archetypeId)) {
    ageTier = ageRoll < 0.72 ? 'youth' : 'adult';
  } else if (role === 'lady' || role === 'parasolLady' || role === 'palaceAttendant') {
    ageTier = ageRoll < 0.68 ? 'youth' : 'adult';
  } else {
    ageTier = ageRoll < 0.25 ? 'youth' : (ageRoll < 0.58 ? 'adult' : (ageRoll < 0.82 ? 'mature' : 'elder'));
  }

  // 2) 骨骼参数化体型微雕
  const heightMin = isGuardRole ? 0.98 : (isChild ? 0.91 : 0.94);
  const heightMax = isGuardRole ? 1.06 : (isChild ? 1.09 : 1.06);
  const heightScale = heightMin + rng() * (heightMax - heightMin) - (ageTier === 'elder' ? 0.025 : 0);

  const buildRoll = rng(); // 0=清瘦 .. 1=魁梧/丰润
  const shoulderScale = isFemale
    ? (0.93 + buildRoll * 0.12)
    : (isGuardRole ? (0.98 + buildRoll * 0.13) : (0.92 + buildRoll * 0.18));
  const torsoDepth = isFemale
    ? (0.94 + rng() * 0.10)
    : (0.92 + buildRoll * 0.18 + (role === 'merchant' || isOfficialRole ? 0.04 : 0));
  const waistWidth = 0.92 + buildRoll * 0.17;
  const headScaleX = 0.955 + rng() * 0.090;
  const headScaleY = 0.960 + rng() * 0.080;
  const headScaleZ = 0.960 + rng() * 0.080;

  // 老翁/老妇轻微含胸前倾，禁军与青年挺拔昂扬
  const postureBendRad = ageTier === 'elder'
    ? (0.045 + rng() * 0.045)
    : (ageTier === 'mature' ? (0.010 + rng() * 0.022) : (isGuardRole ? -0.018 : (-0.01 + rng() * 0.02)));

  // 3) 毛发花白度（TSL 实时作用于发髻/眉须暗区）+ 骨骼挂载胡须款式 / 女性发饰
  const ageGray = ageTier === 'elder'
    ? (0.58 + rng() * 0.30)
    : (ageTier === 'mature' ? (0.16 + rng() * 0.24) : 0.0);

  let beardStyle = 0; // 0=无额外胡须, 1=壮年八字胡短须, 2=中年三绺长髯, 3=老翁霜白长须+寿眉
  if (!NO_BEARD_ARCHETYPES.has(archetypeId)) {
    const bRoll = rng();
    if (ageTier === 'elder') {
      beardStyle = bRoll < 0.72 ? 3 : 2;
    } else if (ageTier === 'mature') {
      beardStyle = bRoll < 0.45 ? 2 : (bRoll < 0.85 ? 1 : 0);
    } else if (ageTier === 'adult') {
      // 若底模本身已有微须（文官/文士/掌柜），小概率叠加丰满长髯，其余底模给 42% 壮年短须
      beardStyle = ALREADY_BEARDED_ARCHETYPES.has(archetypeId)
        ? (bRoll < 0.30 ? 2 : 0)
        : (bRoll < 0.45 ? 1 : 0);
    }
  }
  const beardColor = ageTier === 'elder'
    ? (ageGray > 0.72 ? 0xcac6be : 0x8f8b84)
    : (ageTier === 'mature' ? 0x3b3634 : 0x1b1817);

  let hairOrnament = 'none';
  if (isFemale && !isChild) {
    const oRoll = rng();
    if (role === 'lady' || role === 'parasolLady' || role === 'palaceAttendant') {
      hairOrnament = oRoll < 0.36 ? 'gold_hairpin' : (oRoll < 0.68 ? 'song_flower' : (oRoll < 0.86 ? 'jade_pin' : 'none'));
    } else if (ageTier !== 'elder') {
      hairOrnament = oRoll < 0.32 ? 'jade_pin' : (oRoll < 0.52 ? 'song_flower' : 'none');
    } else {
      hairOrnament = oRoll < 0.40 ? 'jade_pin' : 'none';
    }
  } else if (!isFemale && !isChild && role === 'scholar' && ageTier === 'youth' && rng() < 0.22) {
    // 北宋男子亦兴「簪花」之风（《东京梦华录》）
    hairOrnament = 'song_flower';
  }

  // 4) 肤色冷暖/日晒微调（仅作用于 Q0 与手部肤色像素！）
  const tan = isGuardRole || role === 'porter' || role === 'hawker' || archetypeId === 'song-laborer'
    ? (0.02 + rng() * 0.08)
    : (isFemale ? (-0.03 + rng() * 0.05) : (-0.02 + rng() * 0.07));
  const rosy = (ageTier === 'child' || ageTier === 'youth') ? (0.015 + rng() * 0.03) : (rng() * 0.02);
  const skinShift = [
    THREE.MathUtils.clamp(1.0 + rosy - tan * 0.35, 0.90, 1.08),
    THREE.MathUtils.clamp(1.0 - tan * 0.55, 0.88, 1.05),
    THREE.MathUtils.clamp(1.0 - tan * 0.90 - rosy * 0.25, 0.84, 1.05),
  ];

  // 5) 主衣色（Q1）与副衣/裙裤色（Q2/Q3）微调
  const paletteKey = archetypeId === 'song-monk' ? 'monk' : (SONG_ROLE_PALETTES[role] ? role : 'townsfolk');
  const pal = SONG_ROLE_PALETTES[paletteKey];
  const primaryTint = pal[Math.floor(rng() * pal.length)];
  const secondaryTint = SECONDARY_GARMENT_TINTS[Math.floor(rng() * SECONDARY_GARMENT_TINTS.length)];
  const secondaryStrength = isArmored || archetypeId === 'song-monk'
    ? 0.0
    : (0.18 + rng() * 0.26);
  const roughnessBias = -0.07 + rng() * 0.14;

  // 6) 角色随身可切换宋代器物（挂载于 hand.R 骨骼！）
  let propType = 'none';
  const pRoll = rng();
  if (!HAS_BUILT_IN_PROP_ARCHETYPES.has(archetypeId) && !isChild) {
    if (role === 'imperialGuard') {
      propType = 'spear';
    } else if (role === 'citySoldier') {
      propType = pRoll < 0.62 ? 'spear' : 'dao';
    } else if (role === 'courtOfficial') {
      propType = pRoll < 0.72 ? 'tablet' : 'none';
    } else if (role === 'parasolLady') {
      propType = pRoll < 0.84 ? 'parasol' : 'round_fan';
    } else if (role === 'lady' || role === 'palaceAttendant') {
      propType = pRoll < 0.44 ? 'round_fan' : 'none';
    } else if (role === 'scholar' && archetypeId !== 'song-monk') {
      propType = pRoll < 0.46 ? 'folding_fan' : (pRoll < 0.68 ? 'scroll' : 'none');
    } else if (role === 'merchant') {
      propType = pRoll < 0.24 ? 'folding_fan' : 'none';
    }
  }
  const propColor = PARASOL_CANOPY_COLORS[Math.floor(rng() * PARASOL_CANOPY_COLORS.length)];
  const flowerColor = [0xd44858, 0xe4a846, 0xdf8aa0, 0xefe4cc][Math.floor(rng() * 4)];

  const strideSpeedMul = ageTier === 'elder'
    ? (0.78 + rng() * 0.12)
    : (ageTier === 'child' ? (1.06 + rng() * 0.14) : (0.90 + rng() * 0.22));

  return {
    ageTier,
    heightScale,
    shoulderScale,
    torsoDepth,
    waistWidth,
    headScaleX,
    headScaleY,
    headScaleZ,
    postureBendRad,
    ageGray,
    beardStyle,
    beardColor,
    hairOrnament,
    skinShift,
    primaryTint,
    secondaryTint,
    secondaryStrength,
    roughnessBias,
    propType,
    propColor,
    flowerColor,
    strideSpeedMul,
  };
}

// ============================================================================
// 共享轻量程序化骨骼配件几何体缓存（全场景仅建一次几何体，零内存暴涨！）
// ============================================================================
let sharedAccessoryGeos = null;

function getSharedAccessoryGeos() {
  if (sharedAccessoryGeos) return sharedAccessoryGeos;

  // 1) 胡须几何体（以嘴唇中心为局部原点 (0,0,0)，装配时按 HEAD_FACE_ANCHOR 精准贴合各模型下巴！）
  const mustacheL = new THREE.ConeGeometry(0.0085, 0.038, 6);
  mustacheL.rotateZ(Math.PI * 0.60);
  mustacheL.rotateY(-0.22);
  mustacheL.translate(0.017, -0.004, 0.004);

  const mustacheR = new THREE.ConeGeometry(0.0085, 0.038, 6);
  mustacheR.rotateZ(-Math.PI * 0.60);
  mustacheR.rotateY(0.22);
  mustacheR.translate(-0.017, -0.004, 0.004);

  const goateeShort = new THREE.ConeGeometry(0.017, 0.056, 7);
  goateeShort.rotateX(Math.PI + 0.14);
  goateeShort.scale(1.0, 1.0, 0.52);
  goateeShort.translate(0, -0.046, -0.004);

  const beardLongMain = new THREE.ConeGeometry(0.032, 0.175, 8);
  beardLongMain.rotateX(Math.PI + 0.12);
  beardLongMain.scale(1.05, 1.0, 0.48);
  beardLongMain.translate(0, -0.095, -0.004);

  const beardSideL = new THREE.ConeGeometry(0.012, 0.105, 6);
  beardSideL.rotateX(Math.PI + 0.08);
  beardSideL.rotateZ(-0.14);
  beardSideL.scale(0.8, 1.0, 0.55);
  beardSideL.translate(0.030, -0.068, -0.014);

  const beardSideR = new THREE.ConeGeometry(0.012, 0.105, 6);
  beardSideR.rotateX(Math.PI + 0.08);
  beardSideR.rotateZ(0.14);
  beardSideR.scale(0.8, 1.0, 0.55);
  beardSideR.translate(-0.030, -0.068, -0.014);

  // 2) 发簪与宋代簪花（以发髻中心为局部原点，装配时按 pinY 贴合！）
  const pinShaft = new THREE.CylinderGeometry(0.0028, 0.0020, 0.155, 6);
  pinShaft.rotateZ(Math.PI * 0.42);
  pinShaft.translate(0.012, 0.0, -0.018);
  const pinPearl = new THREE.SphereGeometry(0.010, 8, 6);
  pinPearl.translate(0.078, 0.022, -0.018);
  const flowerBloom = new THREE.DodecahedronGeometry(0.024, 0);
  flowerBloom.scale(1.15, 0.72, 1.05);
  flowerBloom.translate(0.054, -0.018, 0.016);

  // 3) 禁军/巡兵手持「大宋红缨长枪」（挂载于 hand.R，竖立斜持！）
  const spearShaft = new THREE.CylinderGeometry(0.013, 0.014, 2.25, 7);
  const spearTip = new THREE.ConeGeometry(0.024, 0.24, 6);
  spearTip.translate(0, 1.24, 0);
  const spearTassel = new THREE.ConeGeometry(0.040, 0.16, 8);
  spearTassel.rotateX(Math.PI);
  spearTassel.translate(0, 1.04, 0);

  // 4) 巡城兵「宋制朴刀」
  const daoHandle = new THREE.CylinderGeometry(0.014, 0.015, 0.78, 6);
  const daoGuard = new THREE.CylinderGeometry(0.036, 0.036, 0.016, 8);
  daoGuard.translate(0, 0.39, 0);
  const daoBlade = new THREE.BoxGeometry(0.010, 0.72, 0.064);
  daoBlade.translate(0, 0.75, 0.01);

  // 5) 仕女「宋制油纸伞」（竹骨 + 伞面）
  const paraShaft = new THREE.CylinderGeometry(0.010, 0.011, 1.18, 6);
  paraShaft.translate(0, 0.56, 0);
  const paraCanopy = new THREE.ConeGeometry(0.54, 0.22, 14, 1, true);
  paraCanopy.translate(0, 1.12, 0);
  const paraCap = new THREE.CylinderGeometry(0.032, 0.045, 0.035, 8);
  paraCap.translate(0, 1.23, 0);

  // 6) 仕女「宋制纨扇团扇」
  const rfanHandle = new THREE.CylinderGeometry(0.006, 0.007, 0.22, 6);
  rfanHandle.translate(0, 0.10, 0);
  const rfanDisc = new THREE.CylinderGeometry(0.115, 0.115, 0.007, 14);
  rfanDisc.rotateX(Math.PI * 0.5);
  rfanDisc.translate(0, 0.26, 0);

  // 7) 文士「折扇」与「书卷」
  const ffanLeaf = new THREE.CylinderGeometry(0.15, 0.015, 0.008, 10, 1, false, -0.78, 1.56);
  ffanLeaf.rotateX(Math.PI * 0.5);
  ffanLeaf.translate(0, 0.12, 0);
  const scrollBody = new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8);
  scrollBody.rotateZ(Math.PI * 0.5);

  // 8) 文官「象牙朝笏」
  const tablet = new THREE.BoxGeometry(0.052, 0.34, 0.009);
  tablet.translate(0, 0.15, 0);

  sharedAccessoryGeos = {
    mustacheL, mustacheR, goateeShort, beardLongMain, beardSideL, beardSideR,
    pinShaft, pinPearl, flowerBloom,
    spearShaft, spearTip, spearTassel,
    daoHandle, daoGuard, daoBlade,
    paraShaft, paraCanopy, paraCap,
    rfanHandle, rfanDisc, ffanLeaf, scrollBody, tablet,
  };
  return sharedAccessoryGeos;
}

/**
 * 扫描并缓存克隆人物的 20 根核心骨骼引用，同时预挂载一套零分配可切换「胡须/发饰/宋代器物」骨架插件！
 */
export function attachParametricRigKit(cloneRoot, archetypeId = '') {
  const bones = {};
  cloneRoot.traverse(o => {
    if (o.isBone) bones[o.name] = o;
  });

  const geos = getSharedAccessoryGeos();
  const anchor = HEAD_FACE_ANCHOR[archetypeId] || { mouthY: -0.014, z: 0.086, pinY: 0.145 };
  const kit = {
    bones,
    restPos: {},
    beardMat: null,
    flowerMat: null,
    propColorMat: null,
    headGroups: {},
    handGroups: {},
    activeBeard: -1,
    activeOrn: '',
    activeProp: '',
  };

  for (const [bn, b] of Object.entries(bones)) {
    kit.restPos[bn] = b.position.clone();
  }

  // --- 挂载于 head 骨骼的胡须与发饰池（精准锚定各模型实测嘴唇与发髻坐标！） ---
  const headBone = findBoneByName(bones, 'head');
  if (headBone) {
    const beardMat = new THREE.MeshStandardMaterial({ color: 0x1e1a18, roughness: 0.78, metalness: 0.02 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdca83c, roughness: 0.28, metalness: 0.82 });
    const jadeMat = new THREE.MeshStandardMaterial({ color: 0xcfe2d4, roughness: 0.32, metalness: 0.08 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xd44858, roughness: 0.62, metalness: 0.02 });
    kit.beardMat = beardMat;
    kit.flowerMat = flowerMat;

    // 1) 短八字胡+山羊须 (beardStyle=1)
    const gShort = new THREE.Group();
    gShort.visible = false;
    gShort.position.set(0, anchor.mouthY, anchor.z);
    gShort.add(new THREE.Mesh(geos.mustacheL, beardMat), new THREE.Mesh(geos.mustacheR, beardMat), new THREE.Mesh(geos.goateeShort, beardMat));
    headBone.add(gShort);

    // 2) 中年三绺长髯 (beardStyle=2)
    const gLong = new THREE.Group();
    gLong.visible = false;
    gLong.position.set(0, anchor.mouthY, anchor.z);
    gLong.add(
      new THREE.Mesh(geos.mustacheL, beardMat), new THREE.Mesh(geos.mustacheR, beardMat),
      new THREE.Mesh(geos.beardLongMain, beardMat), new THREE.Mesh(geos.beardSideL, beardMat), new THREE.Mesh(geos.beardSideR, beardMat),
    );
    headBone.add(gLong);

    // 3) 老翁霜白飘逸长须 (beardStyle=3)
    const gElder = new THREE.Group();
    gElder.visible = false;
    gElder.position.set(0, anchor.mouthY, anchor.z);
    gElder.scale.set(1.06, 1.15, 1.04);
    gElder.add(
      new THREE.Mesh(geos.mustacheL, beardMat), new THREE.Mesh(geos.mustacheR, beardMat),
      new THREE.Mesh(geos.beardLongMain, beardMat), new THREE.Mesh(geos.beardSideL, beardMat), new THREE.Mesh(geos.beardSideR, beardMat),
    );
    headBone.add(gElder);

    // 发饰：金钗 / 玉簪 / 宋代簪花
    const gGold = new THREE.Group();
    gGold.visible = false;
    gGold.position.set(0, anchor.pinY, 0);
    gGold.add(new THREE.Mesh(geos.pinShaft, goldMat), new THREE.Mesh(geos.pinPearl, goldMat));
    headBone.add(gGold);

    const gJade = new THREE.Group();
    gJade.visible = false;
    gJade.position.set(0, anchor.pinY, 0);
    gJade.add(new THREE.Mesh(geos.pinShaft, jadeMat), new THREE.Mesh(geos.pinPearl, jadeMat));
    headBone.add(gJade);

    const gFlower = new THREE.Group();
    gFlower.visible = false;
    gFlower.position.set(0, anchor.pinY, 0);
    gFlower.add(new THREE.Mesh(geos.flowerBloom, flowerMat));
    headBone.add(gFlower);

    kit.headGroups = {
      beard1: gShort,
      beard2: gLong,
      beard3: gElder,
      gold_hairpin: gGold,
      jade_pin: gJade,
      song_flower: gFlower,
    };
  }

  // --- 挂载于 hand.R / handR 骨骼的角色器物池（兼容 Three.js GLTFLoader 清洗点号后的 handR！） ---
  const handR = findBoneByName(bones, 'hand.R') || findBoneByName(bones, 'forearm.R');
  if (handR) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4b2c1a, roughness: 0.70, metalness: 0.04 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xbcc4ce, roughness: 0.28, metalness: 0.86 });
    const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb82420, roughness: 0.65, metalness: 0.02 });
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xebe2cc, roughness: 0.44, metalness: 0.04 });
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0x9c7b46, roughness: 0.66, metalness: 0.04 });
    const propColorMat = new THREE.MeshStandardMaterial({
      color: 0xd86268,
      roughness: 0.56,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    kit.propColorMat = propColorMat;

    // 注意：hand.R 局部 +Y 轴指向地面（沿手指朝下），故旋转 X=PI 后 +Y 笔直朝天！
    // 长枪（红缨枪）
    const gSpear = new THREE.Group();
    gSpear.visible = false;
    gSpear.position.set(0.0, 0.06, 0.03);
    gSpear.rotation.set(Math.PI + 0.06, 0, -0.05);
    gSpear.add(new THREE.Mesh(geos.spearShaft, woodMat), new THREE.Mesh(geos.spearTip, steelMat), new THREE.Mesh(geos.spearTassel, crimsonMat));
    handR.add(gSpear);

    // 宋制朴刀
    const gDao = new THREE.Group();
    gDao.visible = false;
    gDao.position.set(0.0, 0.06, 0.03);
    gDao.rotation.set(Math.PI + 0.14, 0, -0.08);
    gDao.add(new THREE.Mesh(geos.daoHandle, woodMat), new THREE.Mesh(geos.daoGuard, steelMat), new THREE.Mesh(geos.daoBlade, steelMat));
    handR.add(gDao);

    // 宋制油纸伞
    const gParasol = new THREE.Group();
    gParasol.visible = false;
    gParasol.position.set(0.02, 0.05, 0.02);
    gParasol.rotation.set(Math.PI - 0.14, 0, -0.14);
    gParasol.add(new THREE.Mesh(geos.paraShaft, bambooMat), new THREE.Mesh(geos.paraCanopy, propColorMat), new THREE.Mesh(geos.paraCap, woodMat));
    handR.add(gParasol);

    // 宋制团扇
    const gRoundFan = new THREE.Group();
    gRoundFan.visible = false;
    gRoundFan.position.set(0.0, 0.06, 0.03);
    gRoundFan.rotation.set(Math.PI * 0.78, 0.25, -0.12);
    gRoundFan.add(new THREE.Mesh(geos.rfanHandle, bambooMat), new THREE.Mesh(geos.rfanDisc, propColorMat));
    handR.add(gRoundFan);

    // 文士折扇
    const gFoldingFan = new THREE.Group();
    gFoldingFan.visible = false;
    gFoldingFan.position.set(0.0, 0.06, 0.03);
    gFoldingFan.rotation.set(Math.PI * 0.80, 0.30, -0.16);
    gFoldingFan.add(new THREE.Mesh(geos.ffanLeaf, ivoryMat));
    handR.add(gFoldingFan);

    // 文士书卷
    const gScroll = new THREE.Group();
    gScroll.visible = false;
    gScroll.position.set(0.0, 0.06, 0.03);
    gScroll.rotation.set(0.3, 0.2, 0.1);
    gScroll.add(new THREE.Mesh(geos.scrollBody, ivoryMat));
    handR.add(gScroll);

    // 文官象牙朝笏
    const gTablet = new THREE.Group();
    gTablet.visible = false;
    gTablet.position.set(0.0, 0.04, 0.04);
    gTablet.rotation.set(Math.PI * 0.82, 0.12, -0.08);
    gTablet.add(new THREE.Mesh(geos.tablet, ivoryMat));
    handR.add(gTablet);

    kit.handGroups = {
      spear: gSpear,
      dao: gDao,
      parasol: gParasol,
      round_fan: gRoundFan,
      folding_fan: gFoldingFan,
      scroll: gScroll,
      tablet: gTablet,
    };
  }

  for (const g of [...Object.values(kit.headGroups), ...Object.values(kit.handGroups)]) {
    g.traverse(o => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });
  }

  return kit;
}

const _postureQ = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);

/**
 * 帧末施加骨骼参数化体型微雕 + 开关胡须/发饰/器物（零 GC、不破坏 Walk/Idle 骨骼关键帧！）
 */
export function applyParametricDNAFrame(kit, dna, forceVisibility = false) {
  if (!kit || !dna) return;
  const { bones } = kit;

  // 1) 骨骼参数化体型微调（动画轨仅驱动 rotation & pelvis.pos，scale 100% 独立安全！）
  if (bones.pelvis) {
    bones.pelvis.scale.set(dna.waistWidth, 1.0, dna.torsoDepth);
  }
  if (bones.spine) {
    const invW = 1.0 / Math.max(0.8, dna.waistWidth);
    const invD = 1.0 / Math.max(0.8, dna.torsoDepth);
    const midX = THREE.MathUtils.lerp(dna.waistWidth, dna.shoulderScale, 0.5) * invW;
    const midZ = dna.torsoDepth * invD;
    bones.spine.scale.set(midX, 1.0, midZ);
    if (Math.abs(dna.postureBendRad) > 0.002) {
      _postureQ.setFromAxisAngle(_xAxis, dna.postureBendRad);
      bones.spine.quaternion.multiply(_postureQ);
    }
  }
  if (bones.chest) {
    const invS = 1.0 / Math.max(0.8, THREE.MathUtils.lerp(dna.waistWidth, dna.shoulderScale, 0.5));
    bones.chest.scale.set(dna.shoulderScale * invS, 1.0, 1.0);
  }
  if (bones.head) {
    // 反向补偿父级 chest.scale.x，确保头部独立按 headScaleX/Y/Z 微雕脸型，绝不随宽肩拉扁！
    const parentX = Math.max(0.8, dna.shoulderScale);
    const parentZ = Math.max(0.8, dna.torsoDepth);
    bones.head.scale.set(dna.headScaleX / parentX, dna.headScaleY, dna.headScaleZ / parentZ);
  }

  // 2) 仅在槽位新绑定人物或显式刷新时切换胡须/发饰/器物可见性及色泽
  if (forceVisibility || kit.activeBeard !== dna.beardStyle) {
    kit.activeBeard = dna.beardStyle;
    if (kit.headGroups.beard1) kit.headGroups.beard1.visible = (dna.beardStyle === 1);
    if (kit.headGroups.beard2) kit.headGroups.beard2.visible = (dna.beardStyle === 2);
    if (kit.headGroups.beard3) kit.headGroups.beard3.visible = (dna.beardStyle === 3);
    if (kit.beardMat) kit.beardMat.color.setHex(dna.beardColor);
  }
  if (forceVisibility || kit.activeOrn !== dna.hairOrnament) {
    kit.activeOrn = dna.hairOrnament;
    if (kit.headGroups.gold_hairpin) kit.headGroups.gold_hairpin.visible = (dna.hairOrnament === 'gold_hairpin');
    if (kit.headGroups.jade_pin) kit.headGroups.jade_pin.visible = (dna.hairOrnament === 'jade_pin');
    if (kit.headGroups.song_flower) kit.headGroups.song_flower.visible = (dna.hairOrnament === 'song_flower');
    if (kit.flowerMat) kit.flowerMat.color.setHex(dna.flowerColor);
  }
  if (forceVisibility || kit.activeProp !== dna.propType) {
    kit.activeProp = dna.propType;
    for (const [pName, grp] of Object.entries(kit.handGroups)) {
      grp.visible = (pName === dna.propType);
    }
    if (kit.propColorMat) kit.propColorMat.color.setHex(dna.propColor);
  }
}
