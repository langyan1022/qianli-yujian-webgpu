import {updateFoliage} from './tsl/seasonal-foliage.js';
import {createMoonDisc} from './tsl/moon-node.js';
import {calendarDay, lunarAngle, solarHour} from './world-calendar.js';
import { clockText } from './world-time.js';
import * as THREE from 'three/webgpu';
import { skyField } from './tsl/weather-field.js';
import { SONG_MOUNTAIN_LIGHT_UNIFORMS } from './song-shaders.js';
import { createStarfieldSprite, createFireflySprite } from './tsl/vfx-world-node.js';
import {launchRiverLights} from './world/river-lanterns.js';
import {riverHeight,scrollDrifts} from './world/scroll-drifts.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// ============================================================================
// 北宋十二时辰晨昏星夜流转预设（兼顾王希孟青绿山水白昼底色、落霞熔金黄昏与汴京万家灯火星夜）
// ============================================================================
export const DAY_NIGHT_PHASES = Object.freeze([
  {
    id: 'morning',
    hour: 9.5,
    shichen: '辰巳',
    label: '辰巳 · 晴翠朝日',
    shortLabel: '辰巳晴翠',
  },
  {
    id: 'noon',
    hour: 12.8,
    shichen: '午未',
    label: '午未 · 日丽中天',
    shortLabel: '午时正阳',
  },
  {
    id: 'dusk',
    hour: 17.85,
    shichen: '申酉',
    label: '申酉 · 落霞熔金',
    shortLabel: '酉时落霞',
  },
  {
    id: 'night',
    hour: 22.0,
    shichen: '戌亥',
    label: '戌亥 · 星河灯市',
    shortLabel: '亥子星夜',
  },
  {
    id: 'dawn',
    hour: 5.85,
    shichen: '寅卯',
    label: '寅卯 · 晓雾破晓',
    shortLabel: '卯时破晓',
  },
]);

// 关键帧按 24 小时闭环插值（首尾衔接 0h === 24h）
const KEYFRAMES = [
  {
    h: 0.0, // 子时深宵
    skyHorizon: [0.055, 0.105, 0.185],
    skyMid: [0.028, 0.058, 0.125],
    skyZenith: [0.011, 0.024, 0.062],
    sunGlow: [0.04, 0.07, 0.13],
    scatter: 0.0,
    fogHex: 0x132235,
    fogNear: 380,
    fogFar: 3250,
    sunHex: 0x8fb8e8,
    waterSunHex: 0x9ec8f5,
    sunIntensity: 0.20,
    hemiSkyHex: 0x3b597d,
    hemiGroundHex: 0x19232d,
    hemiIntensity: 0.46,
    envIntensity: 0.11,
    exposure: 0.94,
    cloudDark: [0.09, 0.15, 0.25],
    cloudLit: [0.24, 0.35, 0.50],
    starAlpha: 1.0,
    moonAlpha: 1.0,
    lanternFactor: 1.0,
  },
  {
    h: 4.6, // 寅初将晓
    skyHorizon: [0.12, 0.16, 0.26],
    skyMid: [0.05, 0.09, 0.18],
    skyZenith: [0.018, 0.036, 0.088],
    sunGlow: [0.08, 0.09, 0.14],
    scatter: 0.02,
    fogHex: 0x1f2f44,
    fogNear: 380,
    fogFar: 3250,
    sunHex: 0x9ec0e8,
    waterSunHex: 0xaad0f5,
    sunIntensity: 0.21,
    hemiSkyHex: 0x466488,
    hemiGroundHex: 0x212a33,
    hemiIntensity: 0.47,
    envIntensity: 0.12,
    exposure: 0.94,
    cloudDark: [0.14, 0.20, 0.30],
    cloudLit: [0.32, 0.42, 0.56],
    starAlpha: 0.82,
    moonAlpha: 0.85,
    lanternFactor: 0.92,
  },
  {
    h: 5.85, // 卯时破晓晨曦
    skyHorizon: [0.72, 0.49, 0.40],
    skyMid: [0.29, 0.42, 0.48],
    skyZenith: [0.12, 0.23, 0.37],
    sunGlow: [0.34, 0.16, 0.07],
    scatter: 0.08,
    fogHex: 0xcab6af,
    fogNear: 360,
    fogFar: 3300,
    sunHex: 0xffb98a,
    waterSunHex: 0xffc89e,
    sunIntensity: 1.05,
    hemiSkyHex: 0xc4d4dc,
    hemiGroundHex: 0x6e5d4c,
    hemiIntensity: 0.54,
    envIntensity: 0.20,
    exposure: 0.91,
    cloudDark: [0.46, 0.46, 0.54],
    cloudLit: [0.95, 0.74, 0.64],
    starAlpha: 0.16,
    moonAlpha: 0.22,
    lanternFactor: 0.42,
  },
  {
    h: 9.5, // 辰巳晴翠朝日（默认基准，严格对应《千里江山图》熟绢青绿天色）
    skyHorizon: [.693,.558,.361],
    skyMid: [.389,.531,.494],
    skyZenith: [.179,.342,.438],
    sunGlow: [0.18, 0.12, 0.04],
    scatter: 0.13,
    fogHex: 0xd9d4ba,
    fogNear: 420,
    fogFar: 3500,
    sunHex: 0xffeacc,
    waterSunHex: 0xffedcc,
    sunIntensity: 1.52,
    hemiSkyHex: 0xdcebe4,
    hemiGroundHex: 0x8a7850,
    hemiIntensity: 0.58,
    envIntensity: 0.26,
    exposure: 0.90,
    cloudDark: [0.62, 0.74, 0.71],
    cloudLit: [0.96, 0.93, 0.81],
    starAlpha: 0.0,
    moonAlpha: 0.0,
    lanternFactor: 0.0,
  },
  {
    h: 12.8, // 午未日丽中天
    skyHorizon: [.707,.623,.461],
    skyMid: [.362,.559,.548],
    skyZenith: [.146,.359,.473],
    sunGlow: [0.15, 0.13, 0.06],
    scatter: 0.15,
    fogHex: 0xdad8c2,
    fogNear: 450,
    fogFar: 3650,
    sunHex: 0xfff3dc,
    waterSunHex: 0xfff5e0,
    sunIntensity: 1.66,
    hemiSkyHex: 0xe3f2ee,
    hemiGroundHex: 0x8f8058,
    hemiIntensity: 0.63,
    envIntensity: 0.29,
    exposure: 0.91,
    cloudDark: [0.66, 0.78, 0.77],
    cloudLit: [0.99, 0.97, 0.90],
    starAlpha: 0.0,
    moonAlpha: 0.0,
    lanternFactor: 0.0,
  },
  {
    h: 16.4, // 申时斜阳暖金
    skyHorizon: [0.76, 0.56, 0.34],
    skyMid: [0.39, 0.48, 0.46],
    skyZenith: [0.16, 0.30, 0.42],
    sunGlow: [0.28, 0.15, 0.04],
    scatter: 0.12,
    fogHex: 0xdec49c,
    fogNear: 400,
    fogFar: 3450,
    sunHex: 0xffd29a,
    waterSunHex: 0xffd8a6,
    sunIntensity: 1.42,
    hemiSkyHex: 0xdcd8cc,
    hemiGroundHex: 0x826844,
    hemiIntensity: 0.55,
    envIntensity: 0.24,
    exposure: 0.90,
    cloudDark: [0.60, 0.58, 0.56],
    cloudLit: [0.98, 0.84, 0.65],
    starAlpha: 0.0,
    moonAlpha: 0.0,
    lanternFactor: 0.12,
  },
  {
    h: 17.85, // 酉时落霞熔金（“落霞与孤鹜齐飞，秋水共长天一色”）
    skyHorizon: [0.88, 0.38, 0.17],
    skyMid: [0.45, 0.26, 0.34],
    skyZenith: [0.11, 0.16, 0.31],
    sunGlow: [0.58, 0.21, 0.04],
    scatter: 0.07,
    fogHex: 0xd89668,
    fogNear: 360,
    fogFar: 3300,
    sunHex: 0xff9248,
    waterSunHex: 0xffa458,
    sunIntensity: 1.18,
    hemiSkyHex: 0xc98a78,
    hemiGroundHex: 0x583c32,
    hemiIntensity: 0.50,
    envIntensity: 0.19,
    exposure: 0.92,
    cloudDark: [0.38, 0.24, 0.32],
    cloudLit: [1.0, 0.62, 0.36],
    starAlpha: 0.18,
    moonAlpha: 0.26,
    lanternFactor: 0.72,
  },
  {
    h: 19.3, // 戌初华灯初上
    skyHorizon: [0.18, 0.16, 0.26],
    skyMid: [0.06, 0.10, 0.20],
    skyZenith: [0.018, 0.036, 0.088],
    sunGlow: [0.10, 0.08, 0.12],
    scatter: 0.01,
    fogHex: 0x1d2b40,
    fogNear: 370,
    fogFar: 3250,
    sunHex: 0x9abde6,
    waterSunHex: 0xa6caf2,
    sunIntensity: 0.22,
    hemiSkyHex: 0x446082,
    hemiGroundHex: 0x1e262f,
    hemiIntensity: 0.46,
    envIntensity: 0.12,
    exposure: 0.94,
    cloudDark: [0.12, 0.17, 0.27],
    cloudLit: [0.28, 0.38, 0.52],
    starAlpha: 0.85,
    moonAlpha: 0.90,
    lanternFactor: 0.96,
  },
  {
    h: 24.0, // 闭环回子时
    skyHorizon: [0.055, 0.105, 0.185],
    skyMid: [0.028, 0.058, 0.125],
    skyZenith: [0.011, 0.024, 0.062],
    sunGlow: [0.04, 0.07, 0.13],
    scatter: 0.0,
    fogHex: 0x132235,
    fogNear: 380,
    fogFar: 3250,
    sunHex: 0x8fb8e8,
    waterSunHex: 0x9ec8f5,
    sunIntensity: 0.20,
    hemiSkyHex: 0x3b597d,
    hemiGroundHex: 0x19232d,
    hemiIntensity: 0.46,
    envIntensity: 0.11,
    exposure: 0.94,
    cloudDark: [0.09, 0.15, 0.25],
    cloudLit: [0.24, 0.35, 0.50],
    starAlpha: 1.0,
    moonAlpha: 1.0,
    lanternFactor: 1.0,
  },
];

const SHICHEN_NAMES = [
  '子时 · 夜半', '丑时 · 鸡鸣', '寅时 · 平旦', '卯时 · 日出',
  '辰时 · 食时', '巳时 · 隅中', '午时 · 日中', '未时 · 日昳',
  '申时 · 哺时', '酉时 · 日入', '戌时 · 黄昏', '亥时 · 人定',
];

function shichenForHour(h) {
  const norm = ((h % 24) + 24) % 24;
  const idx = Math.floor(((norm + 1) % 24) / 2);
  return SHICHEN_NAMES[idx];
}

function createMoonAndGlowTextures() {
  const size = 128;
  const moonData = new Uint8Array(size * size * 4);
  const glowData = new Uint8Array(size * size * 4);
  const half = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5 - half) / half;
      const v = (y + 0.5 - half) / half;
      const r = Math.hypot(u, v);
      const idx = (y * size + x) * 4;

      // 柔光暖晕纹理（用于月华光晕与城池街巷夜灯暖池）
      const glow = Math.pow(clamp(1 - r, 0, 1), 2.35);
      glowData[idx] = 255;
      glowData[idx + 1] = 232;
      glowData[idx + 2] = 188;
      glowData[idx + 3] = Math.round(glow * 255);

      // 精雕满月冰轮纹理（含桂影月海暗斑与边缘临边昏暗）
      if (r <= 0.96) {
        const nr = r / 0.96;
        const z = Math.sqrt(Math.max(0, 1 - nr * nr));
        const maria =
          0.14 * Math.sin(u * 4.2 + 0.7) * Math.cos(v * 3.6 - 0.4) +
          0.08 * Math.sin(u * 8.5 - v * 6.2 + 1.2);
        const shade = clamp(0.84 + z * 0.18 - Math.max(0, maria) * 0.55, 0.62, 1.0);
        const edgeAlpha = 1 - smoothstep(0.90, 0.96, r);
        moonData[idx] = Math.round(252 * shade);
        moonData[idx + 1] = Math.round(246 * shade);
        moonData[idx + 2] = Math.round(226 * shade);
        moonData[idx + 3] = Math.round(edgeAlpha * 255);
      }
    }
  }

  const moonTex = new THREE.DataTexture(moonData, size, size, THREE.RGBAFormat);
  moonTex.colorSpace = THREE.SRGBColorSpace;
  moonTex.needsUpdate = true;

  const glowTex = new THREE.DataTexture(glowData, size, size, THREE.RGBAFormat);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  glowTex.needsUpdate = true;

  return { moonTex, glowTex };
}

export function createDayNightSystem({
  scene,
  renderer = null,
  camera = null,
  rendering = null,
  world = null,
  weather = null,
  initialPhase = 'morning',
  timeline = null,
  cycleDurationSeconds = 360, // 6 分钟完整流转一昼夜十二时辰
  autoCycle = true,
  onPhaseChange = null,
} = {}) {
  const startSpec = DAY_NIGHT_PHASES.find(p => p.id === initialPhase) ?? DAY_NIGHT_PHASES[0];
  let currentHour = startSpec.hour;
  let targetHour = null;
  let autoFlow = Boolean(autoCycle);
  let elapsed = 0;
  let day = 1, timeScale = autoFlow ? 1 : 0;
  function adopt(stamp) {
    day = stamp.day;
    currentHour = stamp.hour;
    timeScale = stamp.timeScale;
    autoFlow = timeScale > 0;
  }
  if (timeline) adopt(timeline.sample());

  const celestialGroup = new THREE.Group();
  celestialGroup.name = 'song-celestial-dome';
  scene.add(celestialGroup);

  const nightWorldGroup = new THREE.Group();
  nightWorldGroup.name = 'song-night-lantern-world';
  scene.add(nightWorldGroup);

  const { moonTex, glowTex } = createMoonAndGlowTextures();

  // ==========================================================================
  // 1. 璀璨星河（2,600 颗恒星 + 斜贯天穹银河星带，单批次 Points，不受远雾灰化）
  // ==========================================================================
  const STAR_COUNT = 2600;
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starColor = new Float32Array(STAR_COUNT * 3);
  const starMeta = new Float32Array(STAR_COUNT * 2); // [size, phase]
  let seed = 902611;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < STAR_COUNT; i++) {
    const inMilkyWay = i < 950;
    let dirX, dirY, dirZ;
    if (inMilkyWay) {
      const bandLon = rand() * TAU;
      const bandLat = (rand() + rand() - 1) * 0.22;
      const x0 = Math.cos(bandLat) * Math.cos(bandLon);
      const y0 = Math.sin(bandLat);
      const z0 = Math.cos(bandLat) * Math.sin(bandLon);
      // 倾斜 52° 横贯夜空
      const tilt = 0.91;
      dirX = x0;
      dirY = Math.abs(y0 * Math.cos(tilt) - z0 * Math.sin(tilt)) + 0.03;
      dirZ = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
    } else {
      const u = rand() * TAU;
      const elev = Math.pow(rand(), 0.72) * 0.96 + 0.03;
      const horiz = Math.sqrt(Math.max(0, 1 - elev * elev));
      dirX = Math.cos(u) * horiz;
      dirY = elev;
      dirZ = Math.sin(u) * horiz;
    }
    const len = Math.hypot(dirX, dirY, dirZ) || 1;
    const dist = 4000;
    starPos[i * 3] = (dirX / len) * dist;
    starPos[i * 3 + 1] = (dirY / len) * dist;
    starPos[i * 3 + 2] = (dirZ / len) * dist;

    const temp = rand();
    const c = temp < 0.22
      ? [0.76, 0.88, 1.0]  // 冰魄青白亮星
      : temp < 0.75
        ? [0.98, 0.96, 0.90] // 素白星辰
        : [1.0, 0.86, 0.66]; // 琥珀金星
    const bright = inMilkyWay ? (0.48 + rand() * 0.45) : (0.62 + rand() * 0.38);
    starColor[i * 3] = c[0] * bright;
    starColor[i * 3 + 1] = c[1] * bright;
    starColor[i * 3 + 2] = c[2] * bright;
    starMeta[i * 2] = (rand() < 0.07 ? 3.4 : 1.35 + rand() * 1.45);
    starMeta[i * 2 + 1] = rand() * TAU;
  }

  const starBuilt = createStarfieldSprite({ positions: starPos, colors: starColor, meta: starMeta });
  const starMat = starBuilt.material;
  const starPoints = starBuilt.sprite;
  celestialGroup.add(starPoints);

  // ==========================================================================
  // 2. 皓月冰轮与月华光晕 + 晨昏金乌日轮（始终面向相机，不受雾效遮蔽）
  // ==========================================================================
  const moonGroup = new THREE.Group();
  moonGroup.name = 'song-full-moon';
  moonGroup.visible = false;
  celestialGroup.add(moonGroup);

  const moonHaloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xbcd8ff,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.scale.set(640, 640, 1);
  moonHalo.renderOrder = -975;
  moonGroup.add(moonHalo);

  const {material:moonDiscMat,phase:moonPhase} = createMoonDisc({
    map: moonTex,
    color: 0xfff8e6,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const moonDisc = new THREE.Sprite(moonDiscMat);
  moonDisc.scale.set(150, 150, 1);
  moonDisc.renderOrder = -974;
  moonGroup.add(moonDisc);

  const sunCoronaMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffa858,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sunCorona = new THREE.Sprite(sunCoronaMat);
  sunCorona.scale.set(780, 780, 1);
  sunCorona.renderOrder = -976;
  sunCorona.visible = false;
  celestialGroup.add(sunCorona);

  // ==========================================================================
  // 3. 实体灯笼贴地柔光暖池（严格依据真实灯笼/火盆坐标投射地面微光，无灯绝不发光！）+ 三大城池上元孔明灯 + 水畔流萤
  // ==========================================================================
  const groundAt = world?.landscape?.groundAt ?? (() => 2);
  const sampleWalkSurfaceY = (wx, wz) => {
    let y = groundAt(wx, wz);
    const wcY = world?.waterCity?.cityWalkHeightAt?.(wx, wz);
    if (Number.isFinite(wcY) && wcY > y) y = wcY;
    const ctY = world?.countyTown?.bridgeDeckYAt?.(wx, wz);
    if (Number.isFinite(ctY) && ctY > y) y = ctY;
    const nfY = world?.northernFrontier?.walkSurfaceYAt?.(wx, wz);
    if (Number.isFinite(nfY) && nfY > y) y = nfY;
    return y;
  };

  const MAX_LANTERN_POOLS = 420;
  const lanternPoolSpots = [];
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI * 0.5);
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xffa23b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const lanternPoolMesh = new THREE.InstancedMesh(poolGeo, poolMat, MAX_LANTERN_POOLS);
  lanternPoolMesh.count = 0;
  lanternPoolMesh.name = 'song-night-street-glow-pools';
  lanternPoolMesh.frustumCulled = false;
  lanternPoolMesh.visible = false;
  const dummy = new THREE.Object3D();
  nightWorldGroup.add(lanternPoolMesh);

  // 上元祈福孔明灯（仅自清溪县城、锦溪水城、云朔山城三大繁华城池袅袅升空，荒野与空江绝不悬灯！）
  const SKY_LANTERN_COUNT = 72;
  const skyLanternGeo = new THREE.CylinderGeometry(0.42, 0.30, 0.92, 8, 1, false);
  const skyLanternMat = new THREE.MeshBasicMaterial({
    color: 0xffcb6b,
    transparent: true,
    opacity: 0,
  });
  const skyLanternMesh = new THREE.InstancedMesh(skyLanternGeo, skyLanternMat, SKY_LANTERN_COUNT);
  skyLanternMesh.name = 'song-night-kongming-lanterns';
  skyLanternMesh.frustumCulled = false;
  skyLanternMesh.visible = false;
  skyLanternMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const lanternHubs = [
    [178, 886, 88],
    [4360, 1010, 102],
    [-2640, -1615, 92],
  ];
  const skyLanternSeeds = [];
  for (let i = 0; i < SKY_LANTERN_COUNT; i++) {
    const hub = lanternHubs[i % lanternHubs.length];
    const ang = rand() * TAU;
    const rad = Math.sqrt(rand()) * hub[2];
    skyLanternSeeds.push({
      x: hub[0] + Math.cos(ang) * rad,
      z: hub[1] + Math.sin(ang) * rad,
      baseY: Math.max(4, groundAt(hub[0], hub[1])) + 10,
      riseSpan: 75 + rand() * 65,
      speed: 1.35 + rand() * 0.85,
      phase: rand() * 100,
      sway: 2.2 + rand() * 2.6,
      scale: 0.9 + rand() * 0.55,
    });
  }
  nightWorldGroup.add(skyLanternMesh);
  const riverLights=world?.landscape?.groundAt?launchRiverLights(
    nightWorldGroup,scrollDrifts(groundAt),
    {surface:riverHeight(world.waterMeshes?.[0]),boats:world.boats},
  ):null;
  const eye=new THREE.Vector3();

  // 环绕镜头水岸草甸夜色流萤（280 点翠金微光）
  const FIREFLY_COUNT = 280;
  const fireflyGeo = new THREE.BufferGeometry();
  const fireflyOffsets = new Float32Array(FIREFLY_COUNT * 3);
  const fireflyPhase = new Float32Array(FIREFLY_COUNT);
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    fireflyOffsets[i * 3] = (rand() - 0.5) * 92;
    fireflyOffsets[i * 3 + 1] = 0.6 + rand() * 9.5;
    fireflyOffsets[i * 3 + 2] = (rand() - 0.5) * 92;
    fireflyPhase[i] = rand() * TAU;
  }
  const fireflyBuilt = createFireflySprite({ offsets: fireflyOffsets, phases: fireflyPhase });
  const fireflyMat = fireflyBuilt.material;
  const fireflyPoints = fireflyBuilt.sprite;
  nightWorldGroup.add(fireflyPoints);

  // ==========================================================================
  // 4. 扫描全卷门窗、纱灯、宫灯、火盆材质，入夜自动点亮万家灯火（零额外 Draw Call！）
  // ==========================================================================
  const trackedWindowMats = [];
  const trackedLanternMats = [];
  const seenMats = new Set();

  function registerMaterialForNight(mat) {
    if (!mat || seenMats.has(mat.uuid) || !mat.isMeshStandardMaterial) return;
    seenMats.add(mat.uuid);
    const baseEmissiveIntensity = mat.emissiveIntensity ?? 0;
    const hex = mat.color?.getHex?.() ?? 0;
    const emHex = mat.emissive?.getHex?.() ?? 0;

    // 已带自发光的纱灯、红灯笼、火盆、亮窗纸
    if (baseEmissiveIntensity > 0.12 && emHex > 0) {
      trackedLanternMats.push({
        mat,
        baseEmissiveHex: emHex,
        baseIntensity: baseEmissiveIntensity,
      });
      return;
    }

    // 白昼暗格木窗（world.mats.window 或深青灰窗棂材质）入夜化作暖橘烛火窗纸！
    if (
      mat === world?.mats?.window ||
      hex === 0x2a3538 ||
      hex === 0x263236 ||
      hex === 0x242e32 ||
      hex === 0x2b363a
    ) {
      trackedWindowMats.push({
        mat,
        dayColor: mat.color.clone(),
        nightColor: new THREE.Color(0xffdfa2),
        nightEmissive: new THREE.Color(0xe68b2e),
      });
    }
  }

  function rebuildPhysicalLanternPools() {
    lanternPoolSpots.length = 0;
    const physicalLanternMats = new Set();
    for (const item of trackedLanternMats) {
      if (item.baseIntensity < 0.25) continue;
      const colHex = item.mat.color?.getHex?.() ?? 0;
      // 排除大面积亮窗纸盒，仅保留实体灯笼、宫灯、纱灯与街角火盆
      if (colHex === 0xffe4a6 || colHex === 0xfff0c2) continue;
      physicalLanternMats.add(item.mat);
    }
    if (physicalLanternMats.size === 0) {
      lanternPoolMesh.count = 0;
      return;
    }

    const scanRoot = world?.root ?? scene;
    scanRoot.updateMatrixWorld?.(true);
    const cellMap = new Map();
    const tmpPos = new THREE.Vector3();
    const instMat = new THREE.Matrix4();
    const CELL_SIZE = 7.5;

    const tryRecordEmitter = (wx, wy, wz) => {
      if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) return;
      const gx = Math.round(wx / CELL_SIZE);
      const gz = Math.round(wz / CELL_SIZE);
      const key = `${gx}:${gz}`;
      if (cellMap.has(key)) return;
      const walkY = sampleWalkSurfaceY(wx, wz);
      // 严守物理合理性：仅在干燥陆地/石驳岸/桥面（walkY >= 0.45）且灯笼悬高 0.55m..7.8m 处投射贴地微光
      if (!Number.isFinite(walkY) || walkY < 0.45) return;
      const clearance = wy - walkY;
      if (clearance < 0.55 || clearance > 7.8) return;
      cellMap.set(key, [wx, walkY + 0.06, wz, THREE.MathUtils.clamp(4.8 + clearance * 0.48, 5.2, 7.6)]);
    };

    const isInsideExcludedGroup = obj => {
      let cur = obj;
      while (cur) {
        if (cur === nightWorldGroup || cur === celestialGroup || cur === world?.player) return true;
        cur = cur.parent;
      }
      return false;
    };

    scanRoot.traverse(obj => {
      if (!obj?.isMesh || !obj.geometry || isInsideExcludedGroup(obj)) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!physicalLanternMats.has(mat)) return;

      if (obj.isInstancedMesh) {
        const count = obj.count ?? 0;
        for (let i = 0; i < count; i++) {
          obj.getMatrixAt(i, instMat);
          tmpPos.set(0, 0, 0).applyMatrix4(instMat).applyMatrix4(obj.matrixWorld);
          tryRecordEmitter(tmpPos.x, tmpPos.y, tmpPos.z);
        }
        return;
      }

      const posAttr = obj.geometry.attributes?.position;
      if (!posAttr || posAttr.count === 0) return;
      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      const radius = obj.geometry.boundingSphere?.radius ?? 0;
      if (radius > 0 && radius <= 1.8) {
        tmpPos.copy(obj.geometry.boundingSphere.center).applyMatrix4(obj.matrixWorld);
        tryRecordEmitter(tmpPos.x, tmpPos.y, tmpPos.z);
      } else {
        // 合并静态批次中的多盏灯笼：抽样顶点还原每盏实体灯笼世界坐标
        const step = Math.max(1, Math.min(8, Math.floor(posAttr.count / 180)));
        for (let i = 0; i < posAttr.count; i += step) {
          tmpPos.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
          tryRecordEmitter(tmpPos.x, tmpPos.y, tmpPos.z);
        }
      }
    });

    for (const spot of cellMap.values()) {
      if (lanternPoolSpots.length >= MAX_LANTERN_POOLS) break;
      lanternPoolSpots.push(spot);
    }
    lanternPoolMesh.count = lanternPoolSpots.length;
    for (let i = 0; i < lanternPoolSpots.length; i++) {
      const [x, y, z, s] = lanternPoolSpots[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s, 1, s);
      dummy.updateMatrix();
      lanternPoolMesh.setMatrixAt(i, dummy.matrix);
    }
    lanternPoolMesh.instanceMatrix.needsUpdate = true;
  }

  function refreshSceneMaterials() {
    if (world?.mats) {
      Object.values(world.mats).forEach(registerMaterialForNight);
    }
    scene.traverse(obj => {
      if (!obj.material) return;
      if (Array.isArray(obj.material)) obj.material.forEach(registerMaterialForNight);
      else registerMaterialForNight(obj.material);
    });
    rebuildPhysicalLanternPools();
  }
  refreshSceneMaterials();

  // ==========================================================================
  // 5. 连续关键帧采样与天体轨迹解算
  // ==========================================================================
  const tmpColorA = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const tmpSunDir = new THREE.Vector3();
  const tmpMoonDir = new THREE.Vector3();
  const tmpActiveDir = new THREE.Vector3();
  let lastLanternApplied = -1;

  function evaluateAtHour(hour) {
    const date = calendarDay(day);
    const h = solarHour(((hour % 24) + 24) % 24, date);
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (h >= KEYFRAMES[i].h && h <= KEYFRAMES[i + 1].h) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }
    const u = smoothstep(k0.h, k1.h, h);
    const lerpArr = (a, b) => [
      THREE.MathUtils.lerp(a[0], b[0], u),
      THREE.MathUtils.lerp(a[1], b[1], u),
      THREE.MathUtils.lerp(a[2], b[2], u),
    ];
    const lerpHex = (ha, hb) => tmpColorA.setHex(ha).lerp(tmpColorB.setHex(hb), u).getHex();

    // 太阳轨迹：6:00 东升 -> 12:30 南天高悬 -> 18:15 西沉；夜间月轮自东北升起高悬南天
    const dayArc = ((h - 6.0) / 12.2) * Math.PI;
    const sunX = -Math.cos(dayArc) * 0.86;
    const sunY = Math.sin(dayArc) * (0.84 + 0.21 * date.daylight);
    const sunZ = 0.48;
    tmpSunDir.set(sunX, Math.max(-0.35, sunY), sunZ).normalize();

    const nightProgress = h >= 18 ? (h - 18) / 12 : (h + 6) / 12;
    const moonArc = nightProgress * Math.PI;
    tmpMoonDir.set(
      Math.cos(moonArc) * 0.68,
      0.24 + Math.sin(moonArc) * 0.56,
      -0.46,
    ).normalize();

    const moonAlpha = THREE.MathUtils.lerp(k0.moonAlpha, k1.moonAlpha, u);
    // 夜间主阴影方向平滑切换至皎洁月光方向，保持山峦建筑立体银辉阴影！
    tmpActiveDir.copy(tmpSunDir).lerp(tmpMoonDir, smoothstep(0.35, 0.85, moonAlpha));
    if (tmpActiveDir.y < 0.14) tmpActiveDir.y = 0.14;
    tmpActiveDir.normalize();

    return {
      hour: h,
      skyHorizon: lerpArr(k0.skyHorizon, k1.skyHorizon),
      skyMid: lerpArr(k0.skyMid, k1.skyMid),
      skyZenith: lerpArr(k0.skyZenith, k1.skyZenith),
      sunGlow: lerpArr(k0.sunGlow, k1.sunGlow),
      scatter: THREE.MathUtils.lerp(k0.scatter, k1.scatter, u),
      fogHex: lerpHex(k0.fogHex, k1.fogHex),
      fogNear: THREE.MathUtils.lerp(k0.fogNear, k1.fogNear, u),
      fogFar: THREE.MathUtils.lerp(k0.fogFar, k1.fogFar, u),
      sunHex: lerpHex(k0.sunHex, k1.sunHex),
      waterSunHex: lerpHex(k0.waterSunHex, k1.waterSunHex),
      sunIntensity: THREE.MathUtils.lerp(k0.sunIntensity, k1.sunIntensity, u),
      hemiSkyHex: lerpHex(k0.hemiSkyHex, k1.hemiSkyHex),
      hemiGroundHex: lerpHex(k0.hemiGroundHex, k1.hemiGroundHex),
      hemiIntensity: THREE.MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, u),
      envIntensity: THREE.MathUtils.lerp(k0.envIntensity, k1.envIntensity, u),
      exposure: THREE.MathUtils.lerp(k0.exposure, k1.exposure, u),
      cloudDark: lerpArr(k0.cloudDark, k1.cloudDark),
      cloudLit: lerpArr(k0.cloudLit, k1.cloudLit),
      starAlpha: THREE.MathUtils.lerp(k0.starAlpha, k1.starAlpha, u),
      moonAlpha,
      lanternFactor: THREE.MathUtils.lerp(k0.lanternFactor, k1.lanternFactor, u),
      sunDir: tmpSunDir.clone(),
      moonDir: tmpMoonDir.clone(),
      activeLightDir: tmpActiveDir.clone(),
    };
  }

  function nearestPhaseForHour(h) {
    const norm = ((h % 24) + 24) % 24;
    let best = DAY_NIGHT_PHASES[0];
    let bestDist = Infinity;
    for (const p of DAY_NIGHT_PHASES) {
      let d = Math.abs(norm - p.hour);
      if (d > 12) d = 24 - d;
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function getState() {
    const norm = ((currentHour % 24) + 24) % 24;
    const sample = evaluateAtHour(norm);
    const phase = nearestPhaseForHour(sample.hour);
    return {
      phase: phase.id,
      phaseId: phase.id,
      label: phase.label,
      shortLabel: phase.shortLabel,
      shichen: shichenForHour(norm),
      clockText: clockText(norm), day, calendar: calendarDay(day), timeScale,
      hour: norm,
      nightFactor: Number(sample.moonAlpha.toFixed(3)),
      autoFlow,
      isNight: sample.hour >= 18.8 || sample.hour <= 5.3,
      isDuskOrDawn: (sample.hour >= 16.8 && sample.hour < 18.8) || (sample.hour > 5.3 && sample.hour <= 6.8),
    };
  }

  let cachedCloudMesh = null;

  function applyVisualState(sample, focusPos, { photoMode = false } = {}) {
    if (rendering?.skyUniforms) {
      rendering.skyUniforms.uSkyHorizon.value.setRGB(...sample.skyHorizon);
      rendering.skyUniforms.uSkyMid.value.setRGB(...sample.skyMid);
      rendering.skyUniforms.uSkyZenith.value.setRGB(...sample.skyZenith);
      rendering.skyUniforms.uSunGlowTint.value.setRGB(...sample.sunGlow);
      rendering.skyUniforms.uAtmosScatterScale.value = sample.scatter;
    }

    if (rendering?.setCelestialLighting) {
      rendering.setCelestialLighting({
        lightDir: sample.activeLightDir,
        skySunDir: sample.sunDir,
        sunColorHex: sample.sunHex,
        waterSunColorHex: sample.waterSunHex,
        hemiSkyHex: sample.hemiSkyHex,
        hemiGroundHex: sample.hemiGroundHex,
        envIntensity: sample.envIntensity,
        nightFactor: sample.moonAlpha,
      });
    }

    // 同步青绿山水着色器昼夜烟岚与泥金勾勒强度（入夜隐去日照泥金，远山烟岚随夜色幽暗沉淀，绝不自发光）
    const nightMistBlend = smoothstep(0.08, 0.88, sample.moonAlpha);
    SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor.value = nightMistBlend;
    SONG_MOUNTAIN_LIGHT_UNIFORMS.uMistColor.value
      .setRGB(.543,.712,.689)
      .lerp(tmpColorB.setRGB(0.032, 0.058, 0.102), nightMistBlend);
    SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir.value.copy(sample.activeLightDir);

    // 主角随身柔光补光随昼夜自适应收敛，杜绝暗夜无灯处角色凭空发亮
    if (world?.heroFill) {
      world.heroFill.intensity = THREE.MathUtils.lerp(0.34, 0.045, nightMistBlend);
      world.heroFill.color.setHex(0xffe9ce).lerp(tmpColorB.setHex(0x88b2dc), nightMistBlend);
    }

    // 云海染色同步（落霞金绯、星夜银黛、晴昼粉青；缓存引用，消除每帧 3.2 万节点 getObjectByName 递归遍历！）
    if (!cachedCloudMesh && world?.root?.getObjectByName) {
      cachedCloudMesh = world.root.getObjectByName('layered-cloud-sea') || null;
    }
    if (cachedCloudMesh?.material?.uniforms?.uCloudDark) {
      cachedCloudMesh.material.uniforms.uCloudDark.value.setRGB(...sample.cloudDark);
      cachedCloudMesh.material.uniforms.uCloudLit.value.setRGB(...sample.cloudLit);
    }

    // 同步雾效基准与光照基准给天气系统，使晴雨烟岚与昼夜晨昏完美叠加！
    if (!photoMode) {
      if (scene.fog) {
        const fogBounds = scene.userData?.fogBounds;
        const maxFar = fogBounds?.far ?? 3650;
        const nearScale = fogBounds?.near ? (fogBounds.near / 420) : 1.0;
        scene.fog.color.setHex(sample.fogHex);
        scene.fog.near = Math.min(maxFar * 0.35, sample.fogNear * nearScale);
        scene.fog.far = Math.min(maxFar, sample.fogFar);
      }
      const dayLight = THREE.MathUtils.smoothstep(sample.sunIntensity, .35, 1.6);
      if (rendering?.sun) rendering.sun.intensity = sample.sunIntensity * (1 + dayLight * .66);
      if (rendering?.hemisphere) rendering.hemisphere.intensity = sample.hemiIntensity * (1 - dayLight * .14);
      if (renderer) renderer.toneMappingExposure = sample.exposure;
      weather?.syncBaseFog?.();
    }

    // 同步青绿远山与大江水面的远景雾色/天际色，确保晨昏晴夜水天一色无断层！
    if (scene.fog) {
      SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogColor.value.copy(scene.fog.color);
      SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogNear.value = scene.fog.near;
      SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogFar.value = scene.fog.far;
    }
    const waterList = world?.waterMeshes;
    if (Array.isArray(waterList)) {
      for (let i = 0; i < waterList.length; i++) {
        const u = waterList[i]?.material?.uniforms;
        if (!u) continue;
        if (u.uSkyHorizon) u.uSkyHorizon.value.setRGB(...sample.skyHorizon);
        if (u.uSkyMid) u.uSkyMid.value.setRGB(...sample.skyMid);
        if (scene.fog) {
          if (u.uFogColor) u.uFogColor.value.copy(scene.fog.color);
          if (u.uFogNear) u.uFogNear.value = scene.fog.near;
          if (u.uFogFar) u.uFogFar.value = scene.fog.far;
        }
      }
    }

    // 星空、皓月与晨昏金乌位置
    const fx = Array.isArray(focusPos) ? focusPos[0] : (focusPos?.x ?? 0);
    const fy = Array.isArray(focusPos) ? focusPos[1] : (focusPos?.y ?? 25);
    const fz = Array.isArray(focusPos) ? focusPos[2] : (focusPos?.z ?? 0);
    celestialGroup.position.set(fx, 0, fz);

    const clearSky = 1 - Math.max(skyField.cloud.value*.97,skyField.rain.value,skyField.snow.value);
    const starLight = sample.starAlpha*clearSky*clearSky;
    const moonLight = sample.moonAlpha*clearSky;
    starPoints.visible = starLight > .01;
    if (starPoints.visible) {
      starMat.uniforms.uTime.value = elapsed;
      starMat.uniforms.uAlpha.value = starLight;
    }

    moonGroup.visible = moonLight > 0.01;
    if (moonGroup.visible) {
      moonGroup.position.copy(sample.moonDir).multiplyScalar(3800);
      moonDiscMat.opacity = clamp(moonLight * 1.05, 0, 1);
      const angle = lunarAngle(calendarDay(day),currentHour);
      moonPhase.value.set(Math.sin(angle),-Math.cos(angle));
      moonHaloMat.opacity = clamp(moonLight * .24 * (1 + moonPhase.value.y), 0, .55);
    }

    const lowSunGlow = clamp(1 - Math.abs(sample.sunDir.y - 0.16) / 0.24, 0, 1) * (1 - sample.moonAlpha) * clearSky;
    sunCorona.visible = lowSunGlow > 0.02;
    if (sunCorona.visible) {
      sunCorona.position.copy(sample.sunDir).multiplyScalar(3900);
      sunCoronaMat.opacity = lowSunGlow * 0.55;
      sunCoronaMat.color.setHex(sample.hour < 12 ? 0xffbe86 : 0xff7e38);
    }

    // 万家灯火材质渐变（仅当 lanternFactor 变化超过阈值时批量更新材质，极省开销）
    const lf = sample.lanternFactor;
    if (Math.abs(lf - lastLanternApplied) > 0.008) {
      lastLanternApplied = lf;
      for (let i = 0; i < trackedWindowMats.length; i++) {
        const w = trackedWindowMats[i];
        w.mat.color.copy(w.dayColor).lerp(w.nightColor, lf * 0.85);
        w.mat.emissive.copy(w.nightEmissive);
        w.mat.emissiveIntensity = lf * 0.96;
      }
      for (let i = 0; i < trackedLanternMats.length; i++) {
        const l = trackedLanternMats[i];
        l.mat.emissiveIntensity = l.baseIntensity * (1.0 + lf * 1.35);
      }
    }

    // 实体灯笼脚下柔光暖池、三大城池祈福孔明灯与水畔流萤动态演进
    lanternPoolMesh.visible = lf > 0.04 && lanternPoolMesh.count > 0;
    if (lanternPoolMesh.visible) {
      poolMat.opacity = lf * 0.20;
    }

    riverLights?.update(elapsed,lf,camera?.position??eye.set(fx,fy,fz),
      Math.max(skyField.rain.value,skyField.snow.value*.51));
    skyLanternMesh.visible = lf*clearSky > 0.22;
    if (skyLanternMesh.visible) {
      skyLanternMat.opacity = smoothstep(0.22, 0.65, lf*clearSky) * 0.94;
      for (let i = 0; i < SKY_LANTERN_COUNT; i++) {
        const s = skyLanternSeeds[i];
        const cycle = (elapsed * s.speed + s.phase * 1.3) % s.riseSpan;
        const y = s.baseY + cycle;
        const x = s.x + Math.sin(elapsed * 0.55 + s.phase) * s.sway;
        const z = s.z + Math.cos(elapsed * 0.48 + s.phase * 1.3) * s.sway;
        const fadeScale = s.scale * Math.sin(clamp(cycle / s.riseSpan, 0.05, 0.95) * Math.PI);
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, elapsed * 0.25 + s.phase, 0);
        dummy.scale.setScalar(Math.max(0.18, fadeScale));
        dummy.updateMatrix();
        skyLanternMesh.setMatrixAt(i, dummy.matrix);
      }
      skyLanternMesh.instanceMatrix.needsUpdate = true;
    }

    fireflyPoints.visible = starLight > 0.25 && fy < 88;
    if (fireflyPoints.visible) {
      fireflyMat.uniforms.uTime.value = elapsed;
      fireflyMat.uniforms.uAlpha.value = smoothstep(0.25, 0.85, starLight) * 0.88;
      fireflyMat.uniforms.uCenter.value.set(fx, fy, fz);
    }
  }

  function setPhase(phaseId, { immediate = true } = {}) {
    const found = DAY_NIGHT_PHASES.find(p => p.id === phaseId);
    if (!found) return getState();
    if (immediate) return setHour(found.hour);
    targetHour = found.hour;
    if (timeline) timeline.setHour(targetHour);
    const st = getState();
    onPhaseChange?.(st);
    return st;
  }

  function cyclePhase() {
    if (timeline) {
      const {hour} = timeline.sample();
      const next = DAY_NIGHT_PHASES.reduce((best, p) =>
        p.hour > hour + .01 && p.hour < best ? p.hour : best, Infinity);
      return setHour(Number.isFinite(next) ? next : Math.min(...DAY_NIGHT_PHASES.map(p => p.hour)));
    }
    const cur = nearestPhaseForHour(currentHour);
    const idx = DAY_NIGHT_PHASES.findIndex(p => p.id === cur.id);
    const next = DAY_NIGHT_PHASES[(idx + 1) % DAY_NIGHT_PHASES.length];
    return setHour(next.hour);
  }

  function setHour(h) {
    if (!Number.isFinite(Number(h))) return getState();
    if (timeline) adopt(timeline.setHour(Number(h)));
    else currentHour = ((Number(h) % 24) + 24) % 24;
    targetHour = null;
    applyVisualState(evaluateAtHour(currentHour), [0, 28, 0]);
    const st = getState();
    onPhaseChange?.(st);
    return st;
  }

  function setAutoFlow(enabled) {
    if (timeline) adopt(timeline.setRate(enabled ? 1 : 0));
    else {
      autoFlow = Boolean(enabled);
      timeScale = autoFlow ? 1 : 0;
    }
    return getState();
  }

  function syncTime(stamp) {
    targetHour = null;
    adopt(stamp);
    const state = getState();
    onPhaseChange?.(state);
    return state;
  }

  function update(dt, focusPosition = [0, 28, 0], { photoMode = false } = {}) {
    const step = Math.max(0, Math.min(dt, 0.1));
    elapsed += step;

    if (targetHour !== null && step > 0) {
      let diff = targetHour - currentHour;
      if (diff > 12) diff -= 24;
      if (diff < -12) diff += 24;
      if (Math.abs(diff) < 0.02) {
        currentHour = targetHour;
        targetHour = null;
      } else {
        currentHour = (currentHour + diff * Math.min(1, step * 3.2) + 24) % 24;
      }
    } else if (timeline && step > 0) {
      adopt(timeline.sample());
    } else if (autoFlow && step > 0 && cycleDurationSeconds > 0) {
      const nextHour = currentHour + (step * 24) / cycleDurationSeconds;
      day += Math.floor(nextHour / 24);
      currentHour = nextHour % 24;
    }

    const sample = evaluateAtHour(currentHour);
    updateFoliage(calendarDay(day),step);
    applyVisualState(sample, focusPosition, { photoMode });
    return getState();
  }

  updateFoliage(calendarDay(day),0);
  // 初始化默认辰巳晴翠天光
  applyVisualState(evaluateAtHour(currentHour), [0, 28, 0]);

  return {
    celestialGroup,
    nightWorldGroup,
    starPoints,
    moonGroup,
    lanternPoolMesh,
    skyLanternMesh,
    riverLights,
    fireflyPoints,
    refreshSceneMaterials,
    getState,
    setPhase,
    cyclePhase,
    setHour,
    syncTime,
    setAutoFlow,
    cycleRate(){
      if (timeline) adopt(timeline.cycleRate());
      else setAutoFlow(!autoFlow);
      return getState();
    },
    evaluateAtHour,
    update,
  };
}
