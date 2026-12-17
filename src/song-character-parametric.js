import * as THREE from 'three/webgpu';
import { paperParasol,parasolPaper } from './world/paper-parasol.js';
import { bendAtHips, reachGrip } from './world/household-grip.js';
import { sitOnBench } from './world/bench-pose.js';
import { plantRice } from './world/rice-planting.js';
import { liftCup } from './world/travel-tea.js';

// ============================================================================
// 北宋人物「基础 GLB + 实时程序化参数微雕（体型骨骼 / 真实发丝贴片胡须 / 双层宋锦色谱 / 角色器物）」系统
// ----------------------------------------------------------------------------
// 设计原则：
//  - GLB 仅作为 25 套全精雕基础底模，通过确定性 DNA 种子零 GC 实时微雕：
//      1. 骨骼参数化体型（身高、肩宽、胸厚、腰臀、头型微调、老态含胸前倾、步频）
//      2. AAA 级多层曲面发丝透明贴片胡须（256×256 逐根发丝 Alpha 羽化贴图 + 下颌弧面贴合，
//         按 neck 骨骼长度自动反算真实下巴锚点，彻底杜绝尖锥塑料胡与眼鼻错位！）
//      3. 宋代女性发饰（步摇金钗 / 白玉簪 / 宋代簪花牡丹海棠）
//      4. 跨角色动态换装与手持器物（禁军红缨枪 / 巡兵朴刀 / 仕女油纸伞与团扇 / 文士折扇书卷 / 文官朝笏）
//      5. TSL 多通道着色（主衣袍宋代色谱 + 次衣裤裙副色微调 + 肤色冷暖晒黑度 + 两鬓发色花白）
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
  courtClerk: [0x59726b, 0x556979, 0x696558, 0x6c7658, 0x46565a, 0x547477],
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
  // 高僧：禅灰/枯木褐/烟青
  monk: [0x7c746c, 0x6e6860, 0x867a6a, 0x686e70],
};

const SECONDARY_GARMENT_TINTS = [
  0xc8b8a4, 0x98a4a8, 0xa89284, 0x8e9a88, 0xb89698, 0x8692a2, 0xbca884, 0x9c8e9c,
];

const PARASOL_CANOPY_COLORS = [
  0xc93b2c, 0xdca03c, 0x489698, 0xd26a78, 0xeae0c8, 0x4d78a0, 0x5c8e68,
];

const FEMALE_ARCHETYPES = new Set([
  'song-lady', 'song-lady-cloak', 'song-lady-ivory', 'song-lady-plum', 'song-lady-cyan', 'song-lady-celadon',
  'song-woman', 'song-woman-tan', 'song-peasant-woman', 'song-elder-woman', 'song-elder-matron', 'song-girl',
]);
const YOUNG_FEMALE_ARCHETYPES = new Set([
  'song-lady', 'song-lady-cloak', 'song-lady-ivory', 'song-lady-plum', 'song-lady-cyan', 'song-lady-celadon',
  'song-woman', 'song-woman-tan',
]);
const CHILD_ARCHETYPES = new Set(['song-boy', 'song-boy-toddler', 'song-girl', 'song-kid-straw']);
const ARMORED_ARCHETYPES = new Set(['song-guard', 'song-patrol']);
const NO_BEARD_ARCHETYPES = new Set([
  ...FEMALE_ARCHETYPES,
  ...CHILD_ARCHETYPES,
  'song-monk',
]);
const ALREADY_BEARDED_ARCHETYPES = new Set(['song-official', 'song-scholar', 'song-merchant']);
const HAS_BUILT_IN_PROP_ARCHETYPES = new Set(['song-porter']);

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
 */
export function computeCitizenParametricDNA(seed = 1, role = 'townsfolk', archetypeId = 'song-commoner') {
  const rng = makeSeedRng(seed * 7919 + archetypeId.length * 131 + role.length * 53);
  const isChild = CHILD_ARCHETYPES.has(archetypeId);
  const isFemale = FEMALE_ARCHETYPES.has(archetypeId);
  const isArmored = ARMORED_ARCHETYPES.has(archetypeId);
  const isElderBase = archetypeId === 'song-elder-woman' || archetypeId === 'song-elder-matron' || archetypeId === 'song-monk';
  const isGuardRole = role === 'imperialGuard' || role === 'citySoldier' || isArmored;
  const isOfficialRole = role === 'courtOfficial' || archetypeId === 'song-official';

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
    ageTier = ageRoll < 0.74 ? 'youth' : 'adult';
  } else if (role === 'lady' || role === 'parasolLady' || role === 'palaceAttendant') {
    ageTier = ageRoll < 0.68 ? 'youth' : 'adult';
  } else {
    ageTier = ageRoll < 0.26 ? 'youth' : (ageRoll < 0.60 ? 'adult' : (ageRoll < 0.84 ? 'mature' : 'elder'));
  }

  const heightMin = isGuardRole ? 0.98 : (isChild ? 0.91 : 0.94);
  const heightMax = isGuardRole ? 1.06 : (isChild ? 1.09 : 1.06);
  const heightScale = heightMin + rng() * (heightMax - heightMin) - (ageTier === 'elder' ? 0.025 : 0);

  const buildRoll = rng();
  const shoulderScale = isFemale
    ? (0.94 + buildRoll * 0.11)
    : (isGuardRole ? (0.98 + buildRoll * 0.11) : (0.93 + buildRoll * 0.15));
  const torsoDepth = isFemale
    ? (0.94 + rng() * 0.09)
    : (0.93 + buildRoll * 0.15 + (role === 'merchant' || isOfficialRole ? 0.03 : 0));
  const waistWidth = 0.93 + buildRoll * 0.15;
  const headScaleX = 0.96 + rng() * 0.08;
  const headScaleY = 0.965 + rng() * 0.07;
  const headScaleZ = 0.965 + rng() * 0.07;

  const postureBendRad = ageTier === 'elder'
    ? (0.042 + rng() * 0.040)
    : (ageTier === 'mature' ? (0.008 + rng() * 0.020) : (isGuardRole ? -0.015 : (-0.008 + rng() * 0.016)));

  const ageGray = ageTier === 'elder'
    ? (0.55 + rng() * 0.30)
    : (ageTier === 'mature' ? (0.16 + rng() * 0.24) : 0.0);

  // 0=无附加下颔须, 1=壮年柔密短颔须, 2=中年飘逸文士长髯, 3=老翁霜白飘逸长髯
  let beardStyle = 0;
  if (!NO_BEARD_ARCHETYPES.has(archetypeId)) {
    const bRoll = rng();
    if (ageTier === 'elder') {
      beardStyle = bRoll < 0.72 ? 3 : 2;
    } else if (ageTier === 'mature') {
      beardStyle = bRoll < 0.45 ? 2 : (bRoll < 0.85 ? 1 : 0);
    } else if (ageTier === 'adult') {
      beardStyle = ALREADY_BEARDED_ARCHETYPES.has(archetypeId)
        ? (bRoll < 0.28 ? 2 : 0)
        : (bRoll < 0.42 ? 1 : 0);
    }
  }
  const beardColor = ageTier === 'elder'
    ? (ageGray > 0.72 ? 0xc0bab0 : 0x8e8982)
    : (ageTier === 'mature' ? 0x5c554e : 0x3f3731);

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
    hairOrnament = 'song_flower';
  }

  const tan = isGuardRole || role === 'porter' || role === 'hawker' || archetypeId === 'song-laborer'
    ? (0.02 + rng() * 0.08)
    : (isFemale ? (-0.03 + rng() * 0.05) : (-0.02 + rng() * 0.07));
  const rosy = (ageTier === 'child' || ageTier === 'youth') ? (0.015 + rng() * 0.03) : (rng() * 0.02);
  const skinShift = [
    THREE.MathUtils.clamp(1.0 + rosy - tan * 0.35, 0.90, 1.08),
    THREE.MathUtils.clamp(1.0 - tan * 0.55, 0.88, 1.05),
    THREE.MathUtils.clamp(1.0 - tan * 0.90 - rosy * 0.25, 0.84, 1.05),
  ];

  const paletteKey = archetypeId === 'song-monk' ? 'monk' : (SONG_ROLE_PALETTES[role] ? role : 'townsfolk');
  const pal = SONG_ROLE_PALETTES[paletteKey];
  const primaryTint = pal[Math.floor(rng() * pal.length)];
  const secondaryTint = SECONDARY_GARMENT_TINTS[Math.floor(rng() * SECONDARY_GARMENT_TINTS.length)];
  const secondaryStrength = isArmored || archetypeId === 'song-monk'
    ? 0.0
    : (0.16 + rng() * 0.24);
  const roughnessBias = -0.07 + rng() * 0.14;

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
// AAA 级程序化逐根发丝透明贴片卡纹理（256×256 发丝 Color + Alpha + Bump，零外网依赖！）
// ============================================================================
let cachedHairCardMaps = null;

function getHairCardTextures() {
  if (cachedHairCardMaps) return cachedHairCardMaps;
  const W = 256, H = 256;
  const colData = new Uint8Array(W * H * 4);
  const bumpData = new Uint8Array(W * H * 4);

  // 生成 7 缕自然分组、细密分丝、梢端羽化透气的写实北宋「飘逸长髯」发丝卡（绝非实心三角块！）
  // 每缕由多根极细毛发组成，发根 24% 柔和渐变融入下颌肤色，下段自然分叉露衣襟透气！
  const strands = [];
  const rng = makeSeedRng(90427);
  const lockCenters = [0.16, 0.27, 0.39, 0.50, 0.61, 0.73, 0.84];
  const lockLengths = [0.54, 0.72, 0.88, 0.98, 0.86, 0.70, 0.52];
  for (let li = 0; li < lockCenters.length; li++) {
    const cU = lockCenters[li];
    const baseLen = lockLengths[li];
    const nInLock = li === 3 ? 22 : (li === 2 || li === 4 ? 18 : 13);
    for (let k = 0; k < nInLock; k++) {
      const spread = (rng() - 0.5) * 0.088;
      const u0 = Math.max(0.05, Math.min(0.95, cU + spread));
      const maxLen = Math.max(0.24, baseLen * (0.68 + rng() * 0.34));
      // 极细发丝（1.2~2.6 像素半宽），保留真实毛发丝缕缝隙与高光对比！
      const width = 0.0042 + rng() * 0.0052;
      const waveAmp = (rng() - 0.5) * 0.022;
      const waveFreq = 1.6 + rng() * 2.0;
      const phase = rng() * Math.PI * 2;
      // 发丝间真实明暗起伏 + 极少丝缕受光提亮，杜绝深色胡须糊成纯黑块！
      const tone = 0.56 + rng() * 0.44;
      const lockPull = cU + (0.5 - cU) * 0.14;
      strands.push({ u0, lockPull, maxLen, width, waveAmp, waveFreq, phase, tone });
    }
  }

  for (let y = 0; y < H; y++) {
    // vTop=0 顶部发根(紧贴下唇/下巴), vTop=1 底部羽化发梢
    const vTop = 1.0 - y / (H - 1);
    // 顶部发根柔和羽化过渡（前 22% 渐显），彻底消除贴片上沿切痕！
    const rootFade = vTop < 0.22 ? Math.pow(vTop / 0.22, 0.85) : 1.0;
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      let cov = 0.0;
      let shadeAcc = 0.0;
      let wAcc = 0.0;
      for (let s = 0; s < strands.length; s++) {
        const st = strands[s];
        if (vTop > st.maxLen) continue;
        const along = vTop / st.maxLen;
        // 每根发丝先朝本缕中心微拢再自然舒展飘落，形成清晰的「三绺长须」透气缝隙！
        const uCur = st.u0 + (st.lockPull - st.u0) * (along * 0.48)
          + Math.sin(along * st.waveFreq + st.phase) * st.waveAmp * along;
        const halfW = st.width * (1.0 - along * 0.62);
        const d = Math.abs(u - uCur);
        if (d < halfW) {
          const tipFade = along > 0.62 ? Math.pow(Math.max(0.0, (1.0 - along) / 0.38), 1.15) : 1.0;
          const profile = Math.cos((d / halfW) * Math.PI * 0.5);
          const a = profile * tipFade * rootFade;
          // 叠加柔软覆盖率（非二值满涂），呈现真发丝层叠透气感！
          cov = 1.0 - (1.0 - cov) * (1.0 - a * 0.82);
          const strandL = st.tone * (0.74 + 0.30 * Math.sin(along * Math.PI * 0.85));
          shadeAcc += strandL * a;
          wAcc += a;
        }
      }
      // 中下段保留适度透光率（max alpha ~ 0.90），发梢自然轻透不死板
      const alphaF = Math.min(0.92, cov * 1.18);
      const alpha = Math.max(0, Math.min(255, Math.round(alphaF * 255)));
      const lum = wAcc > 1e-4 ? Math.min(1.0, shadeAcc / wAcc) : 0.72;
      const cVal = Math.max(0, Math.min(255, Math.round(lum * 255)));
      const idx = (y * W + x) * 4;
      colData[idx] = cVal;
      colData[idx + 1] = Math.round(cVal * 0.985);
      colData[idx + 2] = Math.round(cVal * 0.96);
      colData[idx + 3] = alpha;

      const bVal = Math.max(0, Math.min(255, Math.round((0.30 + 0.70 * cov) * 255)));
      bumpData[idx] = bVal;
      bumpData[idx + 1] = bVal;
      bumpData[idx + 2] = bVal;
      bumpData[idx + 3] = 255;
    }
  }

  const colorMap = new THREE.DataTexture(colData, W, H, THREE.RGBAFormat);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.magFilter = THREE.LinearFilter;
  colorMap.minFilter = THREE.LinearMipmapLinearFilter;
  colorMap.generateMipmaps = true;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.DataTexture(bumpData, W, H, THREE.RGBAFormat);
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.generateMipmaps = true;
  bumpMap.needsUpdate = true;

  cachedHairCardMaps = { colorMap, bumpMap };
  return cachedHairCardMaps;
}

/**
 * 构建贴合下颌轮廓的弧形曲面毛发贴片网格（绝非硬质锥体！）
 * 顶部紧裹下唇与下巴弧面，中下段自然柔和垂贴胸襟衣领！
 */
function buildCurvedBeardSheet({
  arcHalf = 0.54,
  topRadius = 0.038,
  length = 0.11,
  zOut = 0.005,
  zBackEnd = -0.008,
  bottomTaper = 0.78,
  segU = 10,
  segV = 7,
} = {}) {
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const tv = iv / segV; // 0 = 顶部下巴根部 .. 1 = 底部发梢
    const y = -tv * length;
    const rad = topRadius * (1.0 - (1.0 - bottomTaper) * tv * tv);
    // 顶部先贴下巴微弧，向下柔和贴近颈胸衣襟，避免向前翘起像塑料铲！
    const forwardCurve = Math.sin(tv * Math.PI) * zOut + tv * tv * zBackEnd;
    for (let iu = 0; iu <= segU; iu++) {
      const tu = iu / segU;
      const ang = (tu - 0.5) * 2.0 * arcHalf;
      const x = Math.sin(ang) * rad;
      const z = (Math.cos(ang) - 1.0) * rad * 0.85 + forwardCurve;
      pos.push(x, y, z);
      // UV: v=1 对应顶部发根, v=0 对应底部羽化发梢
      uvs.push(tu, 1.0 - tv);
    }
  }
  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 共享轻量程序化骨骼配件几何体缓存（全场景仅建一次，零内存暴涨！）
// ============================================================================
let sharedAccessoryGeos = null;

function getSharedAccessoryGeos() {
  if (sharedAccessoryGeos) return sharedAccessoryGeos;

  // 1) 多层半透明羽化发丝贴片胡须（彻底告别塑料锥体与生硬切边！）
  // 短颔须 (beardStyle=1): 轻薄柔密贴颌短须
  const beardShortOuter = buildCurvedBeardSheet({ arcHalf: 0.50, topRadius: 0.036, length: 0.048, zOut: 0.005, zBackEnd: -0.004, bottomTaper: 0.74 });
  const beardShortInner = buildCurvedBeardSheet({ arcHalf: 0.42, topRadius: 0.032, length: 0.042, zOut: -0.002, zBackEnd: -0.008, bottomTaper: 0.68 });

  // 中年/老翁飘逸宋代三绺长髯 (beardStyle=2/3): 三层错落透气发丝贴片，柔和垂拂衣领！
  const beardLongOuter = buildCurvedBeardSheet({ arcHalf: 0.58, topRadius: 0.039, length: 0.118, zOut: 0.007, zBackEnd: -0.004, bottomTaper: 0.80 });
  const beardLongMid   = buildCurvedBeardSheet({ arcHalf: 0.50, topRadius: 0.036, length: 0.106, zOut: 0.002, zBackEnd: -0.009, bottomTaper: 0.72 });
  const beardLongInner = buildCurvedBeardSheet({ arcHalf: 0.42, topRadius: 0.032, length: 0.092, zOut: -0.004, zBackEnd: -0.013, bottomTaper: 0.66 });

  // 2) 发簪与宋代簪花（以发髻中心为局部原点）
  const pinShaft = new THREE.CylinderGeometry(0.0028, 0.0020, 0.155, 6);
  pinShaft.rotateZ(Math.PI * 0.42);
  pinShaft.translate(0.012, 0.0, -0.018);
  const pinPearl = new THREE.SphereGeometry(0.010, 8, 6);
  pinPearl.translate(0.078, 0.022, -0.018);
  const flowerBloom = new THREE.DodecahedronGeometry(0.024, 0);
  flowerBloom.scale(1.15, 0.72, 1.05);
  flowerBloom.translate(0.054, -0.018, 0.016);

  // 3) 禁军/巡兵手持「大宋红缨长枪」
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

  // 5) 仕女「宋制油纸伞」
  const {pole:paraShaft,sheet:paraCanopy} = paperParasol();
  const paraCap = new THREE.CylinderGeometry(0.032, 0.045, 0.035, 8);
  paraCap.translate(0, 1.235, 0);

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

  // 9) 大宋教坊司演乐舞器物：
  //  - 飘逸真丝水袖（自腕袖垂落展开，重力垂坠并随舞姿云舒卷！）
  const sleeveCuff = new THREE.CylinderGeometry(0.062, 0.044, 0.13, 10, 1, true);
  sleeveCuff.translate(0, 0.02, 0);
  const sleeveRibbon = new THREE.CylinderGeometry(0.054, 0.020, 0.58, 10, 4, true);
  sleeveRibbon.scale(1.30, 1.0, 0.22);
  // 轴向朝向 -Y（自手腕向下自然柔垂，绝不硬邦邦朝天刺出！）
  sleeveRibbon.translate(0, -0.30, 0.02);

  //  - 宋制「镶嵌螺钿曲项四弦琵琶」
  const pipaBody = new THREE.SphereGeometry(0.145, 12, 10);
  pipaBody.scale(0.92, 1.38, 0.32);
  pipaBody.translate(0, 0.04, 0);
  const pipaNeck = new THREE.CylinderGeometry(0.016, 0.024, 0.30, 8);
  pipaNeck.translate(0, 0.28, 0.01);
  const pipaHead = new THREE.BoxGeometry(0.036, 0.068, 0.036);
  pipaHead.rotateX(0.55);
  pipaHead.translate(0, 0.44, -0.015);
  const pipaStrings = new THREE.BoxGeometry(0.038, 0.36, 0.004);
  pipaStrings.translate(0, 0.14, 0.048);

  //  - 宋制「翠玉龙笛」（横吹翠笛）
  const fluteBody = new THREE.CylinderGeometry(0.011, 0.010, 0.44, 8);
  fluteBody.rotateZ(Math.PI * 0.5);
  fluteBody.translate(0.14, 0.06, 0.03);
  const fluteTassel = new THREE.CylinderGeometry(0.008, 0.022, 0.12, 6);
  fluteTassel.translate(0.35, -0.02, 0.03);

  //  - 朱漆双鼓槌 & 鎏金编钟槌
  const drumstickHandle = new THREE.CylinderGeometry(0.009, 0.011, 0.26, 7);
  drumstickHandle.translate(0, 0.13, 0);
  const drumstickTip = new THREE.SphereGeometry(0.018, 8, 6);
  drumstickTip.translate(0, 0.27, 0);

  //  - 汝窑天青酒盏（托于掌心，紧贴手指绝不悬空！）
  const wineCup = new THREE.CylinderGeometry(0.028, 0.016, 0.042, 10);
  wineCup.translate(0, 0.022, 0.022);

  sharedAccessoryGeos = {
    beardShortOuter, beardShortInner,
    beardLongOuter, beardLongMid, beardLongInner,
    pinShaft, pinPearl, flowerBloom,
    spearShaft, spearTip, spearTassel,
    daoHandle, daoGuard, daoBlade,
    paraShaft, paraCanopy, paraCap,
    rfanHandle, rfanDisc, ffanLeaf, scrollBody, tablet,
    sleeveCuff, sleeveRibbon,
    pipaBody, pipaNeck, pipaHead, pipaStrings,
    fluteBody, fluteTassel,
    drumstickHandle, drumstickTip,
    wineCup,
  };
  return sharedAccessoryGeos;
}

let sharedStaticAccMats = null;
const sharedDynamicBeardMats = new Map();
const sharedDynamicFlowerMats = new Map();
const sharedDynamicPropMats = new Map();

function getSharedBeardMat(hex, hairMaps) {
  const key = hex | 0;
  let m = sharedDynamicBeardMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: key,
      map: hairMaps.colorMap,
      bumpMap: hairMaps.bumpMap,
      bumpScale: 0.012,
      alphaTest: 0.02,
      transparent: true,
      depthWrite: false,
      roughness: 0.64,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    m.customProgramCacheKey = () => 'param-acc-beard-v1';
    sharedDynamicBeardMats.set(key, m);
  }
  return m;
}
function getSharedFlowerMat(hex) {
  const key = hex | 0;
  let m = sharedDynamicFlowerMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: key, roughness: 0.62, metalness: 0.02 });
    m.customProgramCacheKey = () => 'param-acc-opaque-v1';
    sharedDynamicFlowerMats.set(key, m);
  }
  return m;
}
function getSharedPropColorMat(hex,canopy=false) {
  const key = (hex | 0) + (canopy ? 0x1000000 : 0);
  let m = sharedDynamicPropMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: hex,
      map: canopy ? parasolPaper() : null,
      roughness: canopy ? .81 : .56,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    m.customProgramCacheKey = () => canopy ? 'param-oiled-plum-paper' : 'param-acc-opaque-ds-v1';
    sharedDynamicPropMats.set(key, m);
  }
  return m;
}
function getSharedStaticAccessoryMats() {
  if (sharedStaticAccMats) return sharedStaticAccMats;
  sharedStaticAccMats = {
    goldMat:    new THREE.MeshStandardMaterial({ color: 0xdca83c, roughness: 0.28, metalness: 0.82 }),
    jadeMat:    new THREE.MeshStandardMaterial({ color: 0xcfe2d4, roughness: 0.32, metalness: 0.08 }),
    woodMat:    new THREE.MeshStandardMaterial({ color: 0x4b2c1a, roughness: 0.70, metalness: 0.04 }),
    steelMat:   new THREE.MeshStandardMaterial({ color: 0xbcc4ce, roughness: 0.28, metalness: 0.86 }),
    crimsonMat: new THREE.MeshStandardMaterial({ color: 0xb82420, roughness: 0.65, metalness: 0.02 }),
    ivoryMat:   new THREE.MeshStandardMaterial({ color: 0xebe2cc, roughness: 0.44, metalness: 0.04 }),
    bambooMat:  new THREE.MeshStandardMaterial({ color: 0x9c7b46, roughness: 0.66, metalness: 0.04 }),
    silkSleeveMat: new THREE.MeshStandardMaterial({
      color: 0xf6ebd8,
      roughness: 0.48,
      metalness: 0.04,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
    sleevePinkMat: new THREE.MeshStandardMaterial({
      color: 0xeb9aa4,
      roughness: 0.46,
      metalness: 0.04,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    }),
    pipaWoodMat: new THREE.MeshStandardMaterial({ color: 0x6b321d, roughness: 0.42, metalness: 0.08 }),
    celadonCupMat: new THREE.MeshStandardMaterial({ color: 0x8ec2b8, roughness: 0.24, metalness: 0.08 }),
  };
  for (const [k, m] of Object.entries(sharedStaticAccMats)) {
    const isSilk = k === 'silkSleeveMat' || k === 'sleevePinkMat';
    m.customProgramCacheKey = () => (isSilk ? 'param-acc-silk-alpha-ds-v1' : 'param-acc-opaque-v1');
  }
  return sharedStaticAccMats;
}

export function createParametricAccessoryWarmupGroup() {
  const g = new THREE.Group();
  g.name = 'async-warmup-parametric-acc';
  const makeGeo = (indexed = true) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    if (indexed) geo.setIndex([0, 1, 2]);
    return geo;
  };
  const geoIdx = makeGeo(true);
  const geoNonIdx = makeGeo(false);
  const sMats = getSharedStaticAccessoryMats();
  const hairMaps = getHairCardTextures();
  const specs = [
    [geoIdx, sMats.goldMat],
    [geoNonIdx, sMats.goldMat],
    [geoIdx, sMats.silkSleeveMat],
    [geoIdx, getSharedBeardMat(0x3f3731, hairMaps)],
    [geoIdx, getSharedPropColorMat(0xdca83c)],
    [geoIdx, getSharedPropColorMat(0xdca83c,true)],
  ];
  for (let i = 0; i < specs.length; i++) {
    const mesh = new THREE.Mesh(specs[i][0], specs[i][1]);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    g.add(mesh);
  }
  return g;
}

/**
 * 扫描并缓存克隆人物的 20 根核心骨骼引用，同时预挂载零分配可切换「发丝贴片胡须/发饰/宋代器物」插件！
 */
export function attachParametricRigKit(cloneRoot, archetypeId = '') {
  const bones = {};
  cloneRoot.traverse(o => {
    if (o.isBone) bones[o.name] = o;
  });

  const geos = getSharedAccessoryGeos();
  const sMats = getSharedStaticAccessoryMats();
  const hairMaps = getHairCardTextures();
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

  // --- 挂载于 head 骨骼的真实发丝贴片胡须与发饰池 ---
  // 按 Blender 实测各角色 head 骨骼与真实唇下/下巴顶点坐标精确锚定，彻底消除文官下巴留白或穿模！
  const CHIN_ANCHORS = {
    'song-official':      { y: -0.036, z: 0.098 },
    'song-scholar':       { y: -0.054, z: 0.088 },
    'song-merchant':      { y: -0.076, z: 0.112 },
    'song-commoner':      { y: -0.076, z: 0.106 },
    'song-laborer':       { y: -0.066, z: 0.090 },
    'song-scholar-white': { y: -0.066, z: 0.098 },
  };
  const headBone = findBoneByName(bones, 'head');
  if (headBone) {
    const neckSpan = Math.max(0.06, Math.min(0.16, headBone.position.y || 0.095));
    const anchor = CHIN_ANCHORS[archetypeId];
    const chinY = anchor ? anchor.y : (-neckSpan + 0.036);
    const chinZ = anchor ? anchor.z : 0.086;
    const pinY = 0.145;

    const { goldMat, jadeMat } = sMats;
    const canBeard = !NO_BEARD_ARCHETYPES.has(archetypeId);
    const beardMat = canBeard ? getSharedBeardMat(0x3f3731, hairMaps) : null;
    const flowerMat = getSharedFlowerMat(0xd44858);
    kit.beardMat = beardMat;
    kit.flowerMat = flowerMat;
    kit.hairMaps = hairMaps;
    kit.beardMeshes = [];
    kit.flowerMeshes = [];
    kit.propColorMeshes = [];

    if (canBeard && beardMat) {
      // 1) 壮年短颔须 (beardStyle=1)
      const gShort = new THREE.Group();
      gShort.visible = false;
      gShort.position.set(0, chinY, chinZ);
      gShort.add(new THREE.Mesh(geos.beardShortOuter, beardMat), new THREE.Mesh(geos.beardShortInner, beardMat));
      gShort.traverse(m => { if (m.isMesh) m.renderOrder = 2; });
      headBone.add(gShort);

      // 2) 中年飘逸长髯 (beardStyle=2)
      const gLong = new THREE.Group();
      gLong.visible = false;
      gLong.position.set(0, chinY, chinZ);
      gLong.add(
        new THREE.Mesh(geos.beardLongOuter, beardMat),
        new THREE.Mesh(geos.beardLongMid, beardMat),
        new THREE.Mesh(geos.beardLongInner, beardMat),
      );
      gLong.traverse(m => { if (m.isMesh) m.renderOrder = 2; });
      headBone.add(gLong);

      // 3) 老翁霜白长髯 (beardStyle=3)
      const gElder = new THREE.Group();
      gElder.visible = false;
      gElder.position.set(0, chinY, chinZ);
      gElder.scale.set(1.04, 1.22, 1.02);
      gElder.add(
        new THREE.Mesh(geos.beardLongOuter, beardMat),
        new THREE.Mesh(geos.beardLongMid, beardMat),
        new THREE.Mesh(geos.beardLongInner, beardMat),
      );
      gElder.traverse(m => { if (m.isMesh) m.renderOrder = 2; });
      headBone.add(gElder);

      kit.headGroups.beard1 = gShort;
      kit.headGroups.beard2 = gLong;
      kit.headGroups.beard3 = gElder;
    }

    // 发饰：金钗 / 玉簪 / 宋代簪花
    if (FEMALE_ARCHETYPES.has(archetypeId) || !archetypeId || archetypeId === 'song-scholar' || archetypeId === 'song-scholar-white') {
      const gGold = new THREE.Group();
      gGold.visible = false;
      gGold.position.set(0, pinY, 0);
      gGold.add(new THREE.Mesh(geos.pinShaft, goldMat), new THREE.Mesh(geos.pinPearl, goldMat));
      headBone.add(gGold);

      const gJade = new THREE.Group();
      gJade.visible = false;
      gJade.position.set(0, pinY, 0);
      gJade.add(new THREE.Mesh(geos.pinShaft, jadeMat), new THREE.Mesh(geos.pinPearl, jadeMat));
      headBone.add(gJade);

      const gFlower = new THREE.Group();
      gFlower.visible = false;
      gFlower.position.set(0, pinY, 0);
      gFlower.add(new THREE.Mesh(geos.flowerBloom, flowerMat));
      headBone.add(gFlower);

      kit.headGroups.gold_hairpin = gGold;
      kit.headGroups.jade_pin = gJade;
      kit.headGroups.song_flower = gFlower;
    }
  }

  // --- 挂载于 hand.R / hand.L / chest 骨骼的角色与乐舞器物池 ---
  const handR = findBoneByName(bones, 'hand.R') || findBoneByName(bones, 'forearm.R');
  const handL = findBoneByName(bones, 'hand.L') || findBoneByName(bones, 'forearm.L');
  const chestBone = findBoneByName(bones, 'chest') || findBoneByName(bones, 'spine');
  kit.leftHandGroups = {};
  kit.chestGroups = {};
  kit.sleeveRibbons = [];

  if (chestBone) {
    const { pipaWoodMat, ivoryMat, goldMat } = sMats;
    const gPipaChest = new THREE.Group();
    gPipaChest.visible = false;
    gPipaChest.position.set(-0.04, 0.07, 0.145);
    gPipaChest.rotation.set(-0.18, 0.08, 0.68);
    gPipaChest.add(
      new THREE.Mesh(geos.pipaBody, pipaWoodMat),
      new THREE.Mesh(geos.pipaNeck, pipaWoodMat),
      new THREE.Mesh(geos.pipaHead, goldMat),
      new THREE.Mesh(geos.pipaStrings, ivoryMat),
    );
    chestBone.add(gPipaChest);
    kit.chestGroups.pipa = gPipaChest;
  }

  if (handL) {
    const { woodMat, crimsonMat, silkSleeveMat, sleevePinkMat } = sMats;
    const gSleeveL = new THREE.Group();
    gSleeveL.visible = false;
    const ribL = new THREE.Mesh(geos.sleeveRibbon, silkSleeveMat);
    const cuffL = new THREE.Mesh(geos.sleeveCuff, sleevePinkMat);
    gSleeveL.add(cuffL, ribL);
    handL.add(gSleeveL);
    kit.sleeveRibbons.push(ribL);
    kit.leftHandGroups.water_sleeves = gSleeveL;

    const gDrumL = new THREE.Group();
    gDrumL.visible = false;
    gDrumL.position.set(0, 0.04, 0.02);
    gDrumL.rotation.set(Math.PI * 0.42, 0, -0.08);
    gDrumL.add(new THREE.Mesh(geos.drumstickHandle, crimsonMat), new THREE.Mesh(geos.drumstickTip, woodMat));
    handL.add(gDrumL);
    kit.leftHandGroups.drumsticks = gDrumL;
  }

  if (handR) {
    const { woodMat, steelMat, crimsonMat, ivoryMat, bambooMat, silkSleeveMat, sleevePinkMat, jadeMat, goldMat, celadonCupMat } = sMats;
    const propColorMat = getSharedPropColorMat(0xd86268);
    kit.propColorMat = propColorMat;

    const gSpear = new THREE.Group();
    gSpear.visible = false;
    gSpear.position.set(0.0, 0.06, 0.03);
    gSpear.rotation.set(Math.PI + 0.06, 0, -0.05);
    gSpear.add(new THREE.Mesh(geos.spearShaft, woodMat), new THREE.Mesh(geos.spearTip, steelMat), new THREE.Mesh(geos.spearTassel, crimsonMat));
    handR.add(gSpear);

    const gDao = new THREE.Group();
    gDao.visible = false;
    gDao.position.set(0.0, 0.06, 0.03);
    gDao.rotation.set(Math.PI + 0.14, 0, -0.08);
    gDao.add(new THREE.Mesh(geos.daoHandle, woodMat), new THREE.Mesh(geos.daoGuard, steelMat), new THREE.Mesh(geos.daoBlade, steelMat));
    handR.add(gDao);

    const gParasol = new THREE.Group();
    gParasol.visible = false;
    gParasol.position.set(0.02, 0.05, 0.02);
    gParasol.rotation.set(Math.PI - 0.14, 0, -0.14);
    kit.parasol=new THREE.Mesh(geos.paraCanopy,getSharedPropColorMat(0xd86268,true));
  kit.parasol.name='plum-paper-parasol';
  gParasol.add(new THREE.Mesh(geos.paraShaft,bambooMat),kit.parasol,new THREE.Mesh(geos.paraCap,woodMat));
    handR.add(gParasol);

    const gRoundFan = new THREE.Group();
    gRoundFan.visible = false;
    gRoundFan.position.set(0.0, 0.06, 0.03);
    gRoundFan.rotation.set(Math.PI * 0.78, 0.25, -0.12);
    gRoundFan.add(new THREE.Mesh(geos.rfanHandle, bambooMat), new THREE.Mesh(geos.rfanDisc, propColorMat));
    handR.add(gRoundFan);

    const gFoldingFan = new THREE.Group();
    gFoldingFan.visible = false;
    gFoldingFan.position.set(0.0, 0.06, 0.03);
    gFoldingFan.rotation.set(Math.PI * 0.80, 0.30, -0.16);
    gFoldingFan.add(new THREE.Mesh(geos.ffanLeaf, ivoryMat));
    handR.add(gFoldingFan);

    const gScroll = new THREE.Group();
    gScroll.visible = false;
    gScroll.position.set(0.0, 0.06, 0.03);
    gScroll.rotation.set(0.3, 0.2, 0.1);
    gScroll.add(new THREE.Mesh(geos.scrollBody, ivoryMat));
    handR.add(gScroll);

    const gTablet = new THREE.Group();
    gTablet.visible = false;
    gTablet.position.set(0.0, 0.04, 0.04);
    gTablet.rotation.set(Math.PI * 0.82, 0.12, -0.08);
    gTablet.add(new THREE.Mesh(geos.tablet, ivoryMat));
    handR.add(gTablet);

    const gSleeveR = new THREE.Group();
    gSleeveR.visible = false;
    const ribR = new THREE.Mesh(geos.sleeveRibbon, silkSleeveMat);
    const cuffR = new THREE.Mesh(geos.sleeveCuff, sleevePinkMat);
    gSleeveR.add(cuffR, ribR);
    handR.add(gSleeveR);
    kit.sleeveRibbons.push(ribR);

    const gFlute = new THREE.Group();
    gFlute.visible = false;
    gFlute.position.set(-0.04, 0.06, 0.02);
    gFlute.rotation.set(0.18, 0.06, -0.22);
    gFlute.add(new THREE.Mesh(geos.fluteBody, jadeMat), new THREE.Mesh(geos.fluteTassel, crimsonMat));
    handR.add(gFlute);

    const gDrumR = new THREE.Group();
    gDrumR.visible = false;
    gDrumR.position.set(0, 0.04, 0.02);
    gDrumR.rotation.set(Math.PI * 0.42, 0, 0.08);
    gDrumR.add(new THREE.Mesh(geos.drumstickHandle, crimsonMat), new THREE.Mesh(geos.drumstickTip, woodMat));
    handR.add(gDrumR);

    const gMallet = new THREE.Group();
    gMallet.visible = false;
    gMallet.position.set(0, 0.04, 0.02);
    gMallet.rotation.set(Math.PI * 0.46, 0, 0.06);
    gMallet.add(new THREE.Mesh(geos.drumstickHandle, woodMat), new THREE.Mesh(geos.drumstickTip, goldMat));
    handR.add(gMallet);

    const gWineCup = new THREE.Group();
    gWineCup.visible = false;
    gWineCup.add(new THREE.Mesh(geos.wineCup, celadonCupMat));
    handR.add(gWineCup);

    kit.handGroups = {
      spear: gSpear,
      dao: gDao,
      parasol: gParasol,
      round_fan: gRoundFan,
      folding_fan: gFoldingFan,
      scroll: gScroll,
      tablet: gTablet,
      water_sleeves: gSleeveR,
      flute: gFlute,
      drumsticks: gDrumR,
      mallet: gMallet,
      winecup: gWineCup,
    };
  }

  for (const g of [
    ...Object.values(kit.headGroups),
    ...Object.values(kit.handGroups),
    ...Object.values(kit.leftHandGroups),
    ...Object.values(kit.chestGroups),
  ]) {
    g.traverse(o => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
        o.frustumCulled = false;
        if (kit.beardMat && o.material === kit.beardMat) kit.beardMeshes.push(o);
        else if (kit.flowerMat && o.material === kit.flowerMat) kit.flowerMeshes.push(o);
        else if (kit.propColorMat && o.material === kit.propColorMat) kit.propColorMeshes.push(o);
      }
    });
  }

  return kit;
}

const _postureQ = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);

/**
 * 帧末施加骨骼参数化体型微雕 + 开关发丝贴片胡须/发饰/器物（零 GC！）
 */
export function applyParametricDNAFrame(kit, dna, forceVisibility = false) {
  if (!kit || !dna) return;
  const { bones } = kit;

  if (bones.pelvis) {
    // Leave both bending axes at unit scale below the waist so hip
    // flexion can be counter-rotated at the thighs without foot sliding.
    bones.pelvis.scale.set(dna.waistWidth, 1, 1);
  }
  if (bones.spine) {
    const invW = 1.0 / Math.max(0.8, dna.waistWidth);
    const midX = THREE.MathUtils.lerp(dna.waistWidth, dna.shoulderScale, 0.5) * invW;
    bones.spine.scale.set(midX, 1, dna.torsoDepth);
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
    const parentX = Math.max(0.8, dna.shoulderScale);
    const parentZ = Math.max(0.8, dna.torsoDepth);
    bones.head.scale.set(dna.headScaleX / parentX, dna.headScaleY, dna.headScaleZ / parentZ);
  }

  if (forceVisibility || kit.activeBeard !== dna.beardStyle) {
    kit.activeBeard = dna.beardStyle;
    if (kit.headGroups.beard1) kit.headGroups.beard1.visible = (dna.beardStyle === 1);
    if (kit.headGroups.beard2) kit.headGroups.beard2.visible = (dna.beardStyle === 2);
    if (kit.headGroups.beard3) kit.headGroups.beard3.visible = (dna.beardStyle === 3);
    if (kit.beardMeshes?.length && kit.hairMaps) {
      const m = getSharedBeardMat(dna.beardColor, kit.hairMaps);
      kit.beardMat = m;
      for (let i = 0; i < kit.beardMeshes.length; i++) kit.beardMeshes[i].material = m;
    }
  }
  if (forceVisibility || kit.activeOrn !== dna.hairOrnament) {
    kit.activeOrn = dna.hairOrnament;
    if (kit.headGroups.gold_hairpin) kit.headGroups.gold_hairpin.visible = (dna.hairOrnament === 'gold_hairpin');
    if (kit.headGroups.jade_pin) kit.headGroups.jade_pin.visible = (dna.hairOrnament === 'jade_pin');
    if (kit.headGroups.song_flower) kit.headGroups.song_flower.visible = (dna.hairOrnament === 'song_flower');
    if (kit.flowerMeshes?.length) {
      const m = getSharedFlowerMat(dna.flowerColor);
      kit.flowerMat = m;
      for (let i = 0; i < kit.flowerMeshes.length; i++) kit.flowerMeshes[i].material = m;
    }
  }
  if (forceVisibility || kit.activeProp !== dna.propType) {
    kit.activeProp = dna.propType;
    for (const [pName, grp] of Object.entries(kit.handGroups)) {
      grp.visible = (pName === dna.propType);
    }
    for (const [pName, grp] of Object.entries(kit.leftHandGroups || {})) {
      grp.visible = (pName === dna.propType);
    }
    for (const [pName, grp] of Object.entries(kit.chestGroups || {})) {
      grp.visible = (pName === dna.propType);
    }
    if (kit.parasol && dna.propType==='parasol')kit.parasol.material=getSharedPropColorMat(dna.propColor,true);
    if (kit.propColorMeshes?.length) {
      const m = getSharedPropColorMat(dna.propColor);
      kit.propColorMat = m;
      for (let i = 0; i < kit.propColorMeshes.length; i++) kit.propColorMeshes[i].material = m;
    }
  }
}

// ============================================================================
// 实时 20 骨教坊乐舞编舞驱动器（零 GC 分配，叠加于 Skeleton 动画之上！）
// - perfMode: 'dance' | 'guzheng' | 'pipa' | 'flute' | 'drum' | 'chime' | 'watch' | 'toast' | 'fan'
// - 在人物局部坐标系 (+X=左, +Y=上, +Z=面朝前) 中精准指向目标肢体向量，100% 免疫骨骼 Roll 惯例差异！
// ============================================================================
const _chA = new THREE.Vector3();
const _chB = new THREE.Vector3();
const _chCur = new THREE.Vector3();
const _chTgt = new THREE.Vector3();
const _chAx = new THREE.Vector3();
const _chCWQ = new THREE.Quaternion();
const _chPQ = new THREE.Quaternion();
const _chPQInv = new THREE.Quaternion();
const _chWQ = new THREE.Quaternion();
const _chDQ = new THREE.Quaternion();

function rotateBoneCharAxis(bone, cloneRoot, axX, axY, axZ, rad) {
  if (!bone || !bone.parent || Math.abs(rad) < 1e-4) return;
  cloneRoot.getWorldQuaternion(_chCWQ);
  _chAx.set(axX, axY, axZ).normalize().applyQuaternion(_chCWQ);
  _chWQ.setFromAxisAngle(_chAx, rad);
  bone.parent.getWorldQuaternion(_chPQ).normalize();
  _chPQInv.copy(_chPQ).invert();
  _chDQ.copy(_chPQInv).multiply(_chWQ).multiply(_chPQ);
  bone.quaternion.premultiply(_chDQ).normalize();
  bone.updateMatrixWorld(true);
}

function aimBoneCharDir(cloneRoot, bone, child, lx, ly, lz, blend = 1.0) {
  if (!bone || !child || !bone.parent || blend <= 1e-4) return;
  cloneRoot.getWorldQuaternion(_chCWQ);
  bone.getWorldPosition(_chA);
  child.getWorldPosition(_chB);
  _chCur.subVectors(_chB, _chA);
  if (_chCur.lengthSq() < 1e-7) return;
  _chCur.normalize();
  _chTgt.set(lx, ly, lz).normalize().applyQuaternion(_chCWQ);
  _chWQ.setFromUnitVectors(_chCur, _chTgt);
  bone.parent.getWorldQuaternion(_chPQ).normalize();
  _chPQInv.copy(_chPQ).invert();
  _chDQ.copy(_chPQInv).multiply(_chWQ).multiply(_chPQ);
  if (blend >= 0.999) {
    bone.quaternion.premultiply(_chDQ).normalize();
  } else {
    _chPQ.copy(bone.quaternion).premultiply(_chDQ);
    bone.quaternion.slerp(_chPQ, blend);
  }
  bone.updateMatrixWorld(true);
}

export function applyPerformanceChoreography(cloneRoot, kit, perfMode, time, seed = 1, effort = 1, brush = null, seat = null) {
  if (!cloneRoot || !kit?.bones || !perfMode) return;
  const b = kit.bones;
  const get = n => findBoneByName(b, n);
  const ph = (seed * 0.73) % (Math.PI * 2);
  const t = time + ph;
  const spine = get('spine');
  const chest = get('chest');
  const head = get('head');
  const uL = get('upperarm.L');
  const fL = get('forearm.L');
  const hL = get('hand.L');
  const uR = get('upperarm.R');
  const fR = get('forearm.R');
  const hR = get('hand.R');

  cloneRoot.updateWorldMatrix(true,true);
  if (perfMode==='rest-on-bench' && seat) {
    sitOnBench(cloneRoot,b);
    const lap=(t+(seat.guest>0?4.1:0))%11.57;
    const smooth=THREE.MathUtils.smoothstep;
    const sip=smooth(lap,2.3,3.87)*(1-smooth(lap,5.06,6.61));
    const tilt=smooth(lap,3.71,4.45)*(1-smooth(lap,4.64,5.11));
    const beat=Math.max(0,Math.sin(t*.89))**3;
    const look=(seat.look*.86+.127*Math.sin(.93*t))*(1-.71*sip);
    const reply=seat.greets;
    const wave=reply==null ? 0 : THREE.MathUtils.smoothstep(reply,.31,.72)
      *(1-THREE.MathUtils.smoothstep(reply,1.54,2.22));
    const nod=reply==null ? 0 : .251*Math.sin(Math.PI*THREE.MathUtils.smoothstep(reply,.34,1.12));
    rotateBoneCharAxis(spine,cloneRoot,1,0,0,.081+.061*beat);
    rotateBoneCharAxis(chest,cloneRoot,0,1,0,(look+seat.turn)*.28);
    rotateBoneCharAxis(head,cloneRoot,0,1,0,look*.56+seat.turn*.67);
    rotateBoneCharAxis(head,cloneRoot,1,0,0,nod-.083+.096*Math.cos(.91*t)+.18*sip-.281*tilt);
    liftCup(cloneRoot,kit,seat,sip,tilt,t);
    aimBoneCharDir(cloneRoot,uR,fR,-.24-.42*wave,-.94+.33*beat+.98*wave,.23+.11*beat+.19*wave);
    aimBoneCharDir(cloneRoot,fR,hR,.36+.17*beat,-.56+.44*beat,.87);
    if(wave>0)aimBoneCharDir(cloneRoot,fR,hR,Math.sin(reply*9.17)*.39,.94,.19,wave);
    return;
  }

  if (perfMode === 'wave-back' || perfMode === 'porter-nod') {
    // Time is relative to the player's gesture. Loaded shoulders stay level.
    const nod = Math.sin(Math.PI * THREE.MathUtils.smoothstep(time, .36, 1.32));
    rotateBoneCharAxis(head, cloneRoot, 1, 0, 0, nod * .26);
    if (perfMode === 'porter-nod') return;
    const reach = THREE.MathUtils.smoothstep(time, .33, .85) * (1 - THREE.MathUtils.smoothstep(time, 1.62, 2.28));
    const wrist = Math.sin((time - .78) * 10) * .32;
    rotateBoneCharAxis(chest, cloneRoot, 0, 1, 0, reach * .12);
    aimBoneCharDir(cloneRoot, uR, fR, -.72, .04, .62, reach);
    aimBoneCharDir(cloneRoot, fR, hR, wrist, .95, .15, reach);
    return;
  }

  if (perfMode==='mill-grain' && brush) {
    const size=cloneRoot.parent?.scale.y??1;
    // A tall worker or one standing uphill needs to keep more weight
    // over the fixed rim, even when the moving crank comes toward them.
    let support=0;
    if (brush.rim && uL && fL && hL) {
      const upper=uL.getWorldPosition(_chA);
      const arm=upper.distanceTo(fL.getWorldPosition(_chB)) + _chB.distanceTo(hL.getWorldPosition(_chTgt));
      support=THREE.MathUtils.clamp(upper.y-brush.rim.tip.y-arm-.035,0,.165);
    }
    const bend=.47+.552*brush.reach+.78*Math.max(0,1-size)+support*(2.98-2.5*brush.reach);
    bendAtHips(get('pelvis'),get('thigh.L'),get('thigh.R'),bend*.54);
    rotateBoneCharAxis(spine,cloneRoot,1,0,0,bend*.31);
    rotateBoneCharAxis(chest,cloneRoot,1,0,0,bend*.15);
    rotateBoneCharAxis(head,cloneRoot,1,0,0,.22-bend*.23);
    rotateBoneCharAxis(chest,cloneRoot,0,1,0,.12+brush.reach*.19);
    rotateBoneCharAxis(get('clavicle.R'),cloneRoot,0,1,0,.12+brush.reach*.18);
    reachGrip(cloneRoot,uR,fR,hR,brush,.006,-1);
    if(brush.rim)reachGrip(cloneRoot,uL,fL,hL,brush.rim,0,1);
    return;
  }
  if (brush) {
    const height=cloneRoot.parent?.scale.y??1;
    const sweep=Math.sin(time*3.1+seed)*effort;
    bendAtHips(get('pelvis'),get('thigh.L'),get('thigh.R'),effort*.135);
    rotateBoneCharAxis(spine,cloneRoot,1,0,0,effort*.12);
    rotateBoneCharAxis(chest,cloneRoot,0,1,0,sweep*.18-.08);
    rotateBoneCharAxis(head,cloneRoot,1,0,0,effort*.29);
    reachGrip(cloneRoot,uL,fL,hL,brush,1.058*height,1);
    if (perfMode==='sweep-yard') {
      reachGrip(cloneRoot,uR,fR,hR,brush,1.27*height,-1);
      return;
    }
  }

  if (perfMode==='plant-rice') {
    plantRice(cloneRoot,kit,t,effort);
    return;
  }
  if (perfMode==='inspect-rice') {
    const turn=effort*Math.sin(t*1.09);
    const shade=effort*THREE.MathUtils.smoothstep(Math.sin(t*1.257),-.652,.393);
    rotateBoneCharAxis(chest,cloneRoot,0,1,0,turn*.2);
    rotateBoneCharAxis(head,cloneRoot,0,1,0,turn*.396);
    rotateBoneCharAxis(head,cloneRoot,1,0,0,.237*effort);
    aimBoneCharDir(cloneRoot,uR,fR,-.72,.012,.747,shade);
    aimBoneCharDir(cloneRoot,fR,hR,.94,1,.092,shade);
    return;
  }
  if (perfMode === 'tend-garden' || perfMode === 'tie-beans') {
    const tying=perfMode==='tie-beans';
    const pick=Math.sin(t*2.41), reach=.5-.5*Math.cos(t*1.32);
    const bend=effort*(tying?.13:.66+reach*.48);
    rotateBoneCharAxis(spine,cloneRoot,1,0,0,bend*.6);
    rotateBoneCharAxis(chest,cloneRoot,1,0,0,bend*.4);
    rotateBoneCharAxis(chest,cloneRoot,0,1,0,pick*.18*effort);
    rotateBoneCharAxis(head,cloneRoot,1,0,0,(tying?-.19:.23)*effort);
    for(const side of [-1,1]){
      const a=pick*side;
      const u=side===1?uL:uR, f=side===1?fL:fR, h=side===1?hL:hR;
      aimBoneCharDir(cloneRoot,u,f,side*.14,tying?-.48:-.88,.35+a*.21,effort);
      aimBoneCharDir(cloneRoot,f,h,-side*.59,(tying?.72:-.68)+a*.24,.62+a*.27,effort);
    }
    return;
  }

  if (perfMode==='watch-river') {
    // Follow a boat with the gaze and shade the eyes while standing at the rail.
    const glance=Math.sin(t*.73), lift=effort*THREE.MathUtils.smoothstep(Math.sin(t*.89),-.72,.41);
    rotateBoneCharAxis(chest,cloneRoot,0,1,0,glance*.17*effort);
    rotateBoneCharAxis(head,cloneRoot,0,1,0,glance*.29*effort);
    rotateBoneCharAxis(head,cloneRoot,1,0,0,effort*.125);
    aimBoneCharDir(cloneRoot,uR,fR,-.61,-.14,.8,lift);
    aimBoneCharDir(cloneRoot,fR,hR,.47,1,-.18,lift);
    return;
  }
  if (perfMode==='feed-horses') {
    const spread=Math.sin(t*2.43),reach=.5-.5*Math.cos(t*2.43);
    const bend=effort*(.31+.16*reach);
    rotateBoneCharAxis(spine,cloneRoot,1,0,0,bend*.72);
    rotateBoneCharAxis(chest,cloneRoot,1,0,0,bend*.49);
    rotateBoneCharAxis(chest,cloneRoot,0,1,0,spread*effort*.22);
    rotateBoneCharAxis(head,cloneRoot,1,0,0,effort*.24);
    aimBoneCharDir(cloneRoot,uL,fL,.16,-.83,.58,effort);
    aimBoneCharDir(cloneRoot,fL,hL,-.08,-.52,.83,effort);
    aimBoneCharDir(cloneRoot,uR,fR,-.14+spread*.31,-.81,.41+.38*reach,effort);
    aimBoneCharDir(cloneRoot,fR,hR,.24+spread*.5,-.41+.27*reach,.81,effort);
    return;
  }
  if (perfMode==='serve-travellers' || perfMode==='brew-tea' || perfMode==='dry-harvest') {
    const pot=perfMode!=='dry-harvest';
    const reach=.5-.5*Math.cos(t*(pot?1.13:1.57));
    const pick=Math.sin(t*(pot?1.13:3.14));
    const bend=effort*(.24+reach*.27);
    rotateBoneCharAxis(spine,cloneRoot,1,0,0,bend*.69);
    rotateBoneCharAxis(chest,cloneRoot,1,0,0,bend*.45);
    rotateBoneCharAxis(chest,cloneRoot,0,1,0,effort*.13*pick);
    rotateBoneCharAxis(head,cloneRoot,1,0,0,effort*.22);
    for (const side of [-1,1]) {
      const u=side===1?uL:uR, f=side===1?fL:fR, h=side===1?hL:hR;
      const beat=side*pick;
      aimBoneCharDir(cloneRoot,u,f,side*.11,-.91,.32+beat*.25,effort);
      aimBoneCharDir(cloneRoot,f,h,-side*.39+pick*.18,(pot?-.41:-.23)+beat*.37,.76+beat*.18,effort);
    }
    return;
  }

  if (perfMode === 'sort-tea') {
    // Two staggered reaches over a raised basket. Keep both soles planted.
    const lean = .5 - .5 * Math.cos(t * 1.32);
    const pick = Math.sin(t * 2.64);
    rotateBoneCharAxis(spine, cloneRoot, 1, 0, 0, .16 + lean * .28);
    rotateBoneCharAxis(chest, cloneRoot, 1, 0, 0, .14 + lean * .16);
    rotateBoneCharAxis(chest, cloneRoot, 0, 1, 0, pick * .095);
    rotateBoneCharAxis(head, cloneRoot, 1, 0, 0, .24 - lean * .12);
    aimBoneCharDir(cloneRoot, uL, fL, .11, -.84, .34 + pick * .18);
    aimBoneCharDir(cloneRoot, uR, fR, -.11, -.84, .34 - pick * .18);
    aimBoneCharDir(cloneRoot, fL, hL, -.52, -.35 + pick * .39, .72);
    aimBoneCharDir(cloneRoot, fR, hR, .52, -.35 - pick * .39, .72);
    return;
  }

  if (perfMode === 'dance') {
    // 大宋《霓裳羽衣舞》：柔腰云手、左升右敛、顾盼生姿 + 水袖飞扬！
    const phrase = t * 1.35;
    const alt = Math.sin(phrase); // -1..+1 左右主势舒展交替
    const liftL = THREE.MathUtils.clamp(0.5 + 0.5 * alt, 0, 1);
    const liftR = 1.0 - liftL;
    const sway = Math.sin(phrase * 2.0) * 0.14;

    rotateBoneCharAxis(spine, cloneRoot, 0, 0, 1, alt * 0.14);
    rotateBoneCharAxis(spine, cloneRoot, 0, 1, 0, sway * 1.4);
    rotateBoneCharAxis(chest, cloneRoot, 1, 0, 0, -0.06 + Math.cos(phrase) * 0.08);
    rotateBoneCharAxis(chest, cloneRoot, 0, 1, 0, alt * 0.24);
    rotateBoneCharAxis(head, cloneRoot, 0, 1, 0, -alt * 0.28);
    rotateBoneCharAxis(head, cloneRoot, 0, 0, 1, alt * 0.12);

    // 左臂（高举托掌/云手 <-> 腹前柔抱按掌）
    aimBoneCharDir(
      cloneRoot, uL, fL,
      THREE.MathUtils.lerp(0.68, 0.72, liftL),
      THREE.MathUtils.lerp(-0.18, 0.76, liftL) + Math.sin(t * 2.7) * 0.12,
      THREE.MathUtils.lerp(0.68, 0.34, liftL),
      0.92,
    );
    aimBoneCharDir(
      cloneRoot, fL, hL,
      THREE.MathUtils.lerp(-0.28, 0.38, liftL),
      THREE.MathUtils.lerp(0.32, 0.94, liftL) + Math.cos(t * 2.7) * 0.14,
      THREE.MathUtils.lerp(0.90, 0.22, liftL),
      0.92,
    );

    // 右臂（与左臂形成舒展对称舞姿，双水袖随腕飘落！）
    aimBoneCharDir(
      cloneRoot, uR, fR,
      THREE.MathUtils.lerp(-0.68, -0.72, liftR),
      THREE.MathUtils.lerp(-0.18, 0.76, liftR) - Math.sin(t * 2.7) * 0.12,
      THREE.MathUtils.lerp(0.68, 0.34, liftR),
      0.92,
    );
    aimBoneCharDir(
      cloneRoot, fR, hR,
      THREE.MathUtils.lerp(0.28, -0.38, liftR),
      THREE.MathUtils.lerp(0.32, 0.94, liftR) - Math.cos(t * 2.7) * 0.14,
      THREE.MathUtils.lerp(0.90, 0.22, liftR),
      0.92,
    );

    if (kit.sleeveRibbons?.length) {
      // 水袖始终受重力朝世界 -Y 垂落并随腕舞出柔和S形波浪（先抵消手腕旋转再施加流风摆动！）
      const alignGravitySleeve = (rib, parentHand, sgn, idx) => {
        if (!rib || !parentHand) return;
        parentHand.getWorldQuaternion(_chPQ);
        _chPQInv.copy(_chPQ).invert();
        _chTgt.set(sgn * (0.28 + Math.sin(t * 2.5 + idx) * 0.26), -0.92, -0.18 + Math.cos(t * 2.1 + idx) * 0.16).normalize();
        _chCur.set(0, -1, 0);
        _chWQ.setFromUnitVectors(_chCur, _chTgt);
        rib.quaternion.copy(_chPQInv).multiply(_chWQ);
      };
      alignGravitySleeve(kit.sleeveRibbons[0], hL, 1, 0);
      alignGravitySleeve(kit.sleeveRibbons[1], hR, -1, 1.5);
    }
    return;
  }

  if (perfMode === 'guzheng') {
    // 十三弦古筝抚琴：微倾伏案，左指按弦揉韵，右掌来回拂挑琴弦！
    const strum = Math.sin(t * 4.2);
    const wave = Math.sin(t * 1.8);
    rotateBoneCharAxis(spine, cloneRoot, 1, 0, 0, 0.16);
    rotateBoneCharAxis(chest, cloneRoot, 1, 0, 0, 0.10 + wave * 0.04);
    rotateBoneCharAxis(head, cloneRoot, 1, 0, 0, 0.18);
    rotateBoneCharAxis(head, cloneRoot, 0, 1, 0, strum * 0.12);

    aimBoneCharDir(cloneRoot, uL, fL, 0.26, -0.54, 0.78 + wave * 0.08, 0.95);
    aimBoneCharDir(cloneRoot, fL, hL, -0.06, -0.22 + Math.sin(t * 5.2) * 0.10, 0.96, 0.95);
    aimBoneCharDir(cloneRoot, uR, fR, -0.24 + strum * 0.18, -0.52, 0.80, 0.95);
    aimBoneCharDir(cloneRoot, fR, hR, 0.08 + strum * 0.22, -0.18 + Math.cos(t * 5.8) * 0.14, 0.96, 0.95);
    return;
  }

  if (perfMode === 'pipa') {
    // 怀抱曲项琵琶：左手托柱按品，右手轮指拂弦！
    const strum = Math.sin(t * 4.9) * 0.75 + Math.sin(t * 2.15) * 0.35;
    const sway = Math.sin(t * 1.6);
    rotateBoneCharAxis(chest, cloneRoot, 0, 1, 0, sway * 0.12);
    rotateBoneCharAxis(head, cloneRoot, 0, 0, 1, 0.10 + sway * 0.09);
    aimBoneCharDir(cloneRoot, uL, fL, 0.56 + sway * 0.06, -0.16 + sway * 0.08, 0.78, 0.95);
    aimBoneCharDir(cloneRoot, fL, hL, -0.34, 0.72 + sway * 0.10, 0.56, 0.95);
    aimBoneCharDir(cloneRoot, uR, fR, -0.32, -0.55 + Math.cos(t * 2.15) * 0.08, 0.74, 0.95);
    aimBoneCharDir(cloneRoot, fR, hR, 0.58 + Math.cos(t * 3.1) * 0.14, 0.34 + strum * 0.30, 0.68, 0.95);
    return;
  }

  if (perfMode === 'flute') {
    // 翠玉横笛：双臂右举至腮唇畔，随律幽雅摇曳（全臂随笛声轻盈起伏！）
    const sway = Math.sin(t * 1.85);
    const lilt = Math.cos(t * 2.35) * 0.16;
    const breath = Math.cos(t * 3.1) * 0.10;
    rotateBoneCharAxis(chest, cloneRoot, 0, 0, 1, sway * 0.11);
    rotateBoneCharAxis(chest, cloneRoot, 0, 1, 0, sway * 0.16);
    rotateBoneCharAxis(head, cloneRoot, 0, 0, 1, 0.09 + sway * 0.12);
    aimBoneCharDir(cloneRoot, uL, fL, 0.34 + sway * 0.12, 0.06 + breath, 0.92, 0.95);
    aimBoneCharDir(cloneRoot, fL, hL, -0.58 + sway * 0.14, 0.68 + breath + lilt * 0.5, 0.38, 0.95);
    aimBoneCharDir(cloneRoot, uR, fR, -0.56 + sway * 0.14, 0.14 + breath * 0.8, 0.78 + lilt * 0.4, 0.95);
    aimBoneCharDir(cloneRoot, fR, hR, 0.24 + sway * 0.20, 0.82 + breath, 0.42 + lilt, 0.95);
    return;
  }

  if (perfMode === 'drum' || perfMode === 'chime') {
    // 击建鼓 / 奏编钟：双槌交替扬落叩击，意气飞扬！
    const beatL = Math.max(0, Math.sin(t * 3.8));
    const beatR = Math.max(0, -Math.sin(t * 3.8));
    const recoilR = Math.sin(t * 1.9) * 0.22;
    const torsoRot = Math.sin(t * 2.2) * 0.12;
    rotateBoneCharAxis(spine, cloneRoot, 1, 0, 0, 0.10);
    rotateBoneCharAxis(chest, cloneRoot, 0, 1, 0, torsoRot);
    rotateBoneCharAxis(head, cloneRoot, 1, 0, 0, 0.08 + Math.abs(Math.sin(t * 3.8)) * 0.06);
    if (perfMode === 'drum') {
      aimBoneCharDir(cloneRoot, uL, fL, 0.28, -0.35 + beatL * 0.38, 0.86, 0.95);
      aimBoneCharDir(cloneRoot, fL, hL, -0.14, 0.10 + beatL * 0.56, 0.88, 0.95);
    } else {
      aimBoneCharDir(cloneRoot, uL, fL, 0.28, -0.68, 0.55, 0.9);
      aimBoneCharDir(cloneRoot, fL, hL, -0.20, 0.18, 0.88, 0.9);
    }
    aimBoneCharDir(cloneRoot, uR, fR, -0.28, -0.25 + beatR * 0.46, 0.86, 0.95);
    aimBoneCharDir(cloneRoot, fR, hR, 0.10 + Math.cos(t * 2.3) * 0.22, 0.15 + beatR * 0.62 + recoilR, 0.86, 0.95);
    return;
  }

  if (perfMode === 'toast' || perfMode === 'fan' || perfMode === 'watch') {
    // 堂上观舞雅客：顾盼微笑、轻轻挥扇 / 举盏品茗！
    const look = Math.sin(t * 0.95);
    rotateBoneCharAxis(chest, cloneRoot, 0, 1, 0, look * 0.14);
    rotateBoneCharAxis(head, cloneRoot, 0, 1, 0, look * 0.26);
    rotateBoneCharAxis(head, cloneRoot, 1, 0, 0, Math.sin(t * 1.9) * 0.06);
    if (perfMode === 'toast' || perfMode === 'fan') {
      const wave = Math.sin(t * 2.4);
      aimBoneCharDir(cloneRoot, uR, fR, -0.26, -0.44 + (perfMode === 'toast' ? 0.18 : 0.08), 0.82, 0.90);
      aimBoneCharDir(cloneRoot, fR, hR, 0.36 + wave * 0.14, 0.52 + wave * 0.12, 0.72, 0.90);
      aimBoneCharDir(cloneRoot, uL, fL, 0.24, -0.78, 0.46, 0.85);
      aimBoneCharDir(cloneRoot, fL, hL, -0.22, -0.10, 0.94, 0.85);
    } else {
      aimBoneCharDir(cloneRoot, uL, fL, 0.25, -0.68, 0.54, 0.85);
      aimBoneCharDir(cloneRoot, fL, hL, -0.35, 0.24, 0.86, 0.85);
      aimBoneCharDir(cloneRoot, uR, fR, -0.25, -0.68, 0.54, 0.85);
      aimBoneCharDir(cloneRoot, fR, hR, 0.35, 0.24, 0.86, 0.85);
    }
  }
}
