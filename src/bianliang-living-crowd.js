import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uniform } from 'three/tsl';
import { BIANLIANG_SPEC, createBianliangBridgeSpecs } from './bianliang-terrain-water.js';
import {
  createUrbanCrowdGeometries,
  createUrbanDynamicAssetGeometries,
  createWildernessAndLivestockGeometries,
} from './song-creatures.js';
import { getRealisticSurfaceTextures } from './bianliang-realism-kit.js';
import {
  createCrowdTSLMaterial,
  createCarriageRiderTSLMaterial,
  createBannerTSLMaterial,
  createAnimalTSLMaterial,
  createBirdFlockTSLMaterial,
} from './tsl/crowd-fauna-node.js';
import { createBianliangTrafficGraph, sampleArcPolyline } from './bianliang-traffic-graph.js';
import { getClassScheduleForPhase, getSchedulePhaseForHour } from './bianliang-time-system.js';
import {
  createSongCrowdPBRTextures,
  createInstancedMorphDriver,
  createMorphInstancedPBRMaterial,
  createNearSkinnedLODPool,
  createSongHumanPBRMaterial,
  buildSeatedRiderGeometryFromHuman,
  createHumanNearSkinnedLODPool,
  createSongCarriagePBRMaterial,
  loadRealCreatureAssetPack,
  loadRealSongHumanPack,
  loadRealSongCarriagePack,
  updateSkinnedShowcaseActors,
} from './instanced-morph-pipeline.js';
import { computeCitizenParametricDNA } from './song-character-parametric.js';
import { precompileObjectAsync } from './tsl/webgpu-core.js';
import {
  createStaticPersonGrid,
  resolveBianliangCrowdHeroCollision,
  computePedestrianYieldTarget,
} from './world-solid-grounding.js';

// ============================================================================
// 《东京梦华录》×《清明上河图》×《瑞鹤图》北宋开封府活态众生与重兵城防系统 (Native WebGPU TSL)
// - 严密同步孟凡人考古版三重城郭（外城 ±1400/±1520、内城 ±820/±740、宫城 [-340..230, -540..150]）
// - 严格人车分道（马车/骏马/毛驴/双向行人/巡兵各有独立通道，实时防追尾与路口礼让，零穿模！）
// - 全域水系与双御沟精确门禁（同步 47 座名桥 + 跨沟平桥 + 宫苑桥，零涉水零走水渠！）
// - 全部 29 座宫门/内城门/外城门（含瓮城）重兵站岗把守 + 昼启夜闭防穿门实时拦停！
// ============================================================================

const TAU = Math.PI * 2;

const CITIZEN_SILK_PALETTE = [
  0xc94838, 0xdc9e3b, 0x489698, 0xebe3d0, 0xc86b72, 0x4c8e66,
  0x3e6f98, 0xc87a36, 0x7d9868, 0xd8b874, 0x8e5676, 0x568682,
];
const PARASOL_AND_CANOPY_PALETTE = [
  0xd84636, 0xe4a63c, 0x469ba0, 0xdc7280, 0xf0e8d4, 0x4d78a6, 0x56966b,
];
const BANNER_PALETTE = [0xc93b2c, 0xdda036, 0x3b6e94, 0x458868, 0xe8dfc6];

function createRng(seedStart = 1112026) {
  let s = seedStart >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createUrbanCrowdMaterial(timeUniform) {
  const { silkBump } = getRealisticSurfaceTextures();
  return createCrowdTSLMaterial(timeUniform, {
    bumpMap: silkBump,
    bumpScale: 0.018,
    roughness: 0.74,
    guardHeldPole: true,
  });
}

// 全城水系、莲荷双御沟、内金水河、三条小河流、54 座名桥与宫苑桥精确门禁校验器
export function createBianliangWaterGuard(groundAt, solidGrounder = null) {
  const bridges = createBianliangBridgeSpecs(groundAt).map(b => ({
    bx: b.bx,
    bz: b.bz,
    span: b.span,
    halfSpan: b.span * 0.5,
    halfW: b.width * 0.5,
    rise: b.archRise,
    alongZ: b.alongZ,
  }));

  // 同步 song-imperial-bianliang.js 东西横街跨双御沟白玉平拱桥: [[199, 40], [412, 20], [520, 20], [1140, 18]]
  const ditchCrossBridges = [
    [199, 20.0],
    [412, 10.0],
    [520, 10.0],
    [1140, 9.0],
  ];

  const isOnMainBridge = (x, z, margin = 0.6) => {
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      const along = b.alongZ ? (z - b.bz) : (x - b.bx);
      const across = b.alongZ ? Math.abs(x - b.bx) : Math.abs(z - b.bz);
      if (Math.abs(along) <= b.halfSpan + 0.6 && across <= b.halfW - margin) return true;
    }
    return false;
  };

  const isOnDitchCrossBridge = (x, z, margin = 0.5) => {
    if (Math.abs(x) > 15.8) return false;
    for (let i = 0; i < ditchCrossBridges.length; i++) {
      const [cz, halfW] = ditchCrossBridges[i];
      if (Math.abs(z - cz) <= halfW - margin) return true;
    }
    return false;
  };

  // 十里御街莲荷双御沟 (x = ±11.2, 半宽 2.45m)：z ∈ [152..430], [490..836], [884..1516]
  const isInYujieDitch = (x, z, pad = 0.35) => {
    const inZ =
      (z >= 151.6 && z <= 430.6)
      || (z >= 489.4 && z <= 836.6)
      || (z >= 883.4 && z <= 1516.6);
    if (!inZ) return false;
    if (Math.abs(Math.abs(x) - 11.2) > 2.45 + pad) return false;
    // 排除州桥 (z∈[424..496]) 与龙津桥 (z∈[830..890]) 主桥拱坡范围，彻底根除桥坡两端禁军/行人陷入桥面！
    if (isOnMainBridge(x, z, 0)) return false;
    if (isOnDitchCrossBridge(x, z, Math.max(0.2, pad * 0.4))) return false;
    return true;
  };

  const isOnGardenBridge = (x, z) => {
    if (Math.abs(x - (-165)) <= 2.8 && z >= -508 && z <= -428) return true;
    if (Math.abs(z - (-650)) <= 2.6 && x >= -216 && x <= -140) return true;
    if ((Math.abs(z - (-638)) <= 2.4 || Math.abs(z - (-536)) <= 2.4) && x >= 234 && x <= 302) return true;
    // 皇城内金水河十座汉白玉御桥
    if (Math.abs(z - 112) <= 7.0) {
      for (const bx of [-150, -48, 0, 48, 150]) if (Math.abs(x - bx) <= 4.0) return true;
    }
    if (Math.abs(x - (-214)) <= 7.0) {
      for (const bz of [-310, -162, -90, -18, 58]) if (Math.abs(z - bz) <= 4.0) return true;
    }
    // 城内三条小河流人行石拱桥
    if (Math.abs(x - 530) <= 8.5) {
      for (const bz of [42, 110, 295, 472]) if (Math.abs(z - bz) <= 2.2) return true;
    }
    if (Math.abs(x - (-560)) <= 8.5) {
      for (const bz of [85, 290]) if (Math.abs(z - bz) <= 2.2) return true;
    }
    if (Math.abs(z - 985) <= 8.5) {
      for (const bx of [-310, -160, 165, 325]) if (Math.abs(x - bx) <= 2.2) return true;
    }
    return false;
  };

  const isOnForbiddenWater = (x, z, pad = 0.4) => {
    if (isInYujieDitch(x, z, pad)) return true;
    if (groundAt.isInPalaceCanal?.(x, z, pad)) {
      if (isOnGardenBridge(x, z)) return false;
      return true;
    }
    if (groundAt.isInUrbanCreek?.(x, z, pad)) {
      if (isOnMainBridge(x, z, Math.max(0.4, pad * 0.7)) || isOnGardenBridge(x, z)) return false;
      return true;
    }
    if (groundAt.isWater(x, z, pad)) {
      if (isOnMainBridge(x, z, Math.max(0.4, pad * 0.7))) return false;
      if (isOnGardenBridge(x, z)) return false;
      return true;
    }
    // 全域河岸/湖岸浅滩水际门禁：凡非桥面且实际渲染地形低于 0.48m（水际浅滩与河床斜坡），除非上方有实心石驳岸/石纤道承托，
    // 否则严禁行人/陆生动物进入，彻底根除河边、湖边涉水站人与斜坡穿模！
    if (groundAt.meshGroundAt && !isOnMainBridge(x, z, 0.3) && !isOnGardenBridge(x, z)) {
      const meshY = groundAt.meshGroundAt(x, z);
      if (meshY < 0.48) {
        if (solidGrounder) {
          const quayY = solidGrounder.sampleSolidFloorY(x, z, 2.74, { maxClimbUp: 0.85, maxDropDown: 1.25 });
          if (quayY === null || quayY < 1.65) return true;
        } else if (x < -1440) {
          return true;
        }
      }
    }
    return false;
  };

  return {
    bridges,
    ditchCrossBridges,
    isOnMainBridge,
    isOnDitchCrossBridge,
    isInYujieDitch,
    isOnForbiddenWater,
  };
}

function createSurfaceYResolver(groundAt, waterGuard, sampleWalkableArchitectureY = null, sampleCanalFootbridgeY = null, solidGrounder = null) {
  const baseCityY = BIANLIANG_SPEC.cityGroundY + 0.14;
  const basePalaceY = BIANLIANG_SPEC.palaceGroundY + 0.14;
  const { bridges, ditchCrossBridges } = waterGuard;
  const BR_CELL = 64;
  const bridgeGrid = new Map();
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    const rx = (b.alongZ ? b.halfW + 2 : b.halfSpan + 2);
    const rz = (b.alongZ ? b.halfSpan + 2 : b.halfW + 2);
    const gx0 = Math.floor((b.bx - rx) / BR_CELL), gx1 = Math.floor((b.bx + rx) / BR_CELL);
    const gz0 = Math.floor((b.bz - rz) / BR_CELL), gz1 = Math.floor((b.bz + rz) / BR_CELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const k = ((gx + 256) << 10) | (gz + 256);
      let list = bridgeGrid.get(k);
      if (!list) { list = []; bridgeGrid.set(k, list); }
      list.push(b);
    }
  }
  const meshSampler = groundAt.meshGroundAt ?? groundAt;

  return (x, z) => {
    const canalY = sampleCanalFootbridgeY ? sampleCanalFootbridgeY(x, z) : -Infinity;
    const archY = sampleWalkableArchitectureY ? sampleWalkableArchitectureY(x, z) : null;
    const lift = y => {
      const base = Math.max(y, canalY, archY ?? -Infinity);
      // 若已落入显式注册的建筑台基/大殿可步入地面，则直接采信精准建筑地坪，绝不误攀殿内公案/香案桌面！
      if ((archY !== null && archY > 0.5) || !solidGrounder) return base;
      // 当脚下为河岸斜坡/退挖河床/湖底 (base < 2.55) 时，允许探测 3.68m 以内的实心青石驳岸、石纤道与宫苑曲桥顶面，杜绝钻进驳岸或曲桥下方；
      // 平坦街面仍严守 maxClimbUp=1.65m，绝不误攀高屋檐！
      const climbUp = base < 2.55 ? Math.max(1.65, 3.68 - base) : 1.65;
      const solidY = solidGrounder.sampleSolidFloorY(x, z, base, { maxClimbUp: climbUp, maxDropDown: 0.35 });
      if (solidY !== null && solidY > base + 0.05) {
        if (base < 2.55 && solidY > 3.72) return base;
        return solidY + 0.015;
      }
      return base;
    };
    const nearBridges = bridgeGrid.get(((Math.floor(x / BR_CELL) + 256) << 10) | (Math.floor(z / BR_CELL) + 256));
    if (nearBridges) {
      for (let i = 0; i < nearBridges.length; i++) {
        const b = nearBridges[i];
        const along = b.alongZ ? (z - b.bz) : (x - b.bx);
        const across = b.alongZ ? Math.abs(x - b.bx) : Math.abs(z - b.bz);
        if (across <= b.halfW - 0.05 && Math.abs(along) <= b.halfSpan) {
          const t = (along + b.halfSpan) / b.span;
          const deckY = baseCityY + Math.sin(t * Math.PI) * b.rise + 0.035;
          // 州桥/龙津桥等御街主桥与 2.885m 御石路面平顺接轨，彻底消除桥脚 2.885 -> 2.775m 洼陷！
          if (b.bx === 0 && b.alongZ) return lift(Math.max(2.885, deckY));
          return lift(deckY);
        }
      }
    }
    if (Math.abs(x) <= 15.45 && z > 150 && z < 1520) {
      for (let i = 0; i < ditchCrossBridges.length; i++) {
        const [cz, ch] = ditchCrossBridges[i];
        if (Math.abs(z - cz) <= ch) {
          const ax = Math.abs(x);
          if (ax <= 13.85) return lift(3.28);
          const rampT = Math.max(0, 1 - (ax - 13.85) / 1.60);
          return lift(baseCityY + rampT * (3.28 - baseCityY));
        }
      }
    }
    // 中央十里御道御石铺装顶面位于 y = 2.74 + 0.14 = 2.88（确保主角双靴、马车轮蹄与禁军严丝合缝立于石板之上，绝不陷地！）
    if (Math.abs(x) <= 8.85 && ((z >= 151.5 && z <= 430.5) || (z >= 489.5 && z <= 836.5) || (z >= 883.5 && z <= 1516.5))) {
      return lift(2.885);
    }
    const meshY = meshSampler(x, z);
    const inPalace = x >= BIANLIANG_SPEC.palaceMinX && x <= BIANLIANG_SPEC.palaceMaxX && z >= BIANLIANG_SPEC.palaceMinZ && z <= BIANLIANG_SPEC.palaceMaxZ;
    if (inPalace && meshY >= BIANLIANG_SPEC.palaceGroundY - 0.12) return lift(basePalaceY);
    // 城内平坦街区仅在实景地形确为平地 (2.52m~2.72m) 时直出 2.74m；
    // 凡艮岳、延福宫北山、东南繁台与全部河边/湖边斜坡，一律 100% 精准贴合实际渲染的 3D 地形网格 meshY + 0.02（零钻地、零浮空、零 0.5m 跳变！）
    if (x > -1385 && x < 1385 && z > -1505 && z < 1505 && meshY >= 2.52 && meshY <= 2.72) {
      return lift(baseCityY);
    }
    return lift(meshY + 0.02);
  };
}

export function createBianliangLivingCrowd({
  parent,
  groundAt,
  previewMode = false,
  roadCorridorGuard = null,
  sampleWalkableArchitectureY = null,
  sampleCanalFootbridgeY = null,
  solidGrounder = null,
}) {
  const rng = createRng(1112026);
  const crowdRoot = new THREE.Group();
  crowdRoot.name = 'bianliang-living-crowd';
  parent.add(crowdRoot);

  const timeUniform = uniform(0);
  const waterGuard = createBianliangWaterGuard(groundAt, solidGrounder);
  const surfaceYAt = createSurfaceYResolver(groundAt, waterGuard, sampleWalkableArchitectureY, sampleCanalFootbridgeY, solidGrounder);
  const resolveSolidSpot = (x, z, approxY, opts = {}) => {
    if (!solidGrounder) return { ok: true, x, y: approxY, z };
    return solidGrounder.resolveSafeActorSpot(x, z, approxY, { waterGuard, roadGuard: roadCorridorGuard, baseYAt: surfaceYAt, ...opts });
  };
  const trafficGraph = createBianliangTrafficGraph(waterGuard);
  const sampleScratch = { x: 0, z: 0, ux: 0, uz: 1, yaw: 0, segIdx: 0 };

  const roleToSocialClass = role => {
    if (role === 'courtOfficial') return 'official';
    if (role === 'porter' || role === 'hawker') return 'porter';
    if (role === 'scholar') return 'scholar';
    if (role === 'lady' || role === 'parasolLady') return 'lady';
    if (role === 'imperialGuard' || role === 'citySoldier') return 'patrol';
    return 'merchant';
  };

  const useBrowserMorph = typeof window !== 'undefined';
  const crowdPBR = createSongCrowdPBRTextures();
  const crowdGeos = createUrbanCrowdGeometries({ compact: true, withMorphs: useBrowserMorph });
  const dynAssets = createUrbanDynamicAssetGeometries({ compact: true });
  const crowdMat = useBrowserMorph
    ? createMorphInstancedPBRMaterial({
        clothTint: true,
        bumpMap: crowdPBR.silkBump,
        roughnessMap: crowdPBR.silkRough,
        bumpScale: 0.022,
        roughness: 0.64,
        metalness: 0.05,
        doubleSide: false,
      })
    : createUrbanCrowdMaterial(timeUniform);
  const crowdMatDouble = useBrowserMorph
    ? createMorphInstancedPBRMaterial({
        clothTint: true,
        bumpMap: crowdPBR.silkBump,
        roughnessMap: crowdPBR.silkRough,
        bumpScale: 0.022,
        roughness: 0.64,
        metalness: 0.05,
        doubleSide: true,
      })
    : crowdMat;
  const carriageMat = createCarriageRiderTSLMaterial(timeUniform, { isCarriage: true });
  const riderMat = createCarriageRiderTSLMaterial(timeUniform, { isCarriage: false });
  const bannerMat = createBannerTSLMaterial(timeUniform);
  const craneMat = createBirdFlockTSLMaterial(timeUniform, { roughness: 0.70 });

  const handLanternMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: 0xff9228,
    emissiveIntensity: 0.0,
    roughness: 0.48,
  });

  // 精雕北宋「竹柄手提纸宫灯」合批几何体（细竹挑杆 + 悬绳 + 黑漆上下灯盖 + 温润小灯笼，彻底取代刺眼浮空大黄球！）
  const buildMiniHandLanternGeo = () => {
    const parts = [];
    const pushPart = (geo, hex, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (rx || ry || rz) {
        const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
        g.applyMatrix4(m);
      }
      if (tx || ty || tz) g.translate(tx, ty, tz);
      const count = g.attributes.position.count;
      const col = new Float32Array(count * 3);
      const c = new THREE.Color(hex);
      for (let i = 0; i < count; i++) {
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (g.attributes.uv) g.deleteAttribute('uv');
      parts.push(g);
    };
    // 手持前倾细竹挑杆 (z: 0 -> +0.26, y: 0 -> +0.16)
    pushPart(new THREE.CylinderGeometry(0.009, 0.011, 0.30, 5), 0x4d3720, 0, 0.08, 0.13, 1.02, 0, 0);
    // 挑杆尖垂挂细绳
    pushPart(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 4), 0x2c2016, 0, 0.11, 0.25, 0, 0, 0);
    // 上下深漆木灯盖与提环
    pushPart(new THREE.CylinderGeometry(0.042, 0.048, 0.018, 6), 0x2a1d14, 0, 0.062, 0.25, 0, 0, 0);
    pushPart(new THREE.CylinderGeometry(0.046, 0.036, 0.018, 6), 0x2a1d14, 0, -0.072, 0.25, 0, 0, 0);
    // 紧致暖色宣纸小灯体（半径仅 0.056m、高 0.125m）
    pushPart(new THREE.CylinderGeometry(0.054, 0.056, 0.124, 7), 0xffc66e, 0, -0.005, 0.25, 0, 0, 0);
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
  };

  const isLaneDry = (x0, z0, x1, z1, pad = 0.45) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(8, Math.ceil(len / 4.0));
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      if (waterGuard.isOnForbiddenWater(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, pad)) return false;
    }
    return true;
  };

  // =========================================================================
  // 1. 全城十二类宋代人物、严格单向分道人行道、坊巷小街与三重城防重兵驻守！
  // =========================================================================
  const civilianRoles = ['scholar', 'parasolLady', 'merchant', 'lady', 'townsfolk', 'porter', 'hawker', 'child'];
  const crowdRoles = [...civilianRoles, 'imperialGuard', 'citySoldier', 'courtOfficial', 'palaceAttendant'];
  const roleBuckets = Object.fromEntries(crowdRoles.map(k => [k, []]));

  const PALACE_ATTENDANT_PALETTE = [0xd6b0a6, 0xa8c2b4, 0xd8c89c, 0xb8a8c2, 0xc8b298];
  const COURT_OFFICIAL_PALETTE = [0x6d2a54, 0xa62c24, 0x35624a, 0x7a2f5c];
  const SOLDIER_SURCOAT_PALETTE = [0x8c2822, 0x7b251f, 0x344658, 0x6e2824];

  const pickRoleTint = role => {
    if (role === 'parasolLady') return PARASOL_AND_CANOPY_PALETTE[Math.floor(rng() * PARASOL_AND_CANOPY_PALETTE.length)];
    if (role === 'palaceAttendant') return PALACE_ATTENDANT_PALETTE[Math.floor(rng() * PALACE_ATTENDANT_PALETTE.length)];
    if (role === 'courtOfficial') return COURT_OFFICIAL_PALETTE[Math.floor(rng() * COURT_OFFICIAL_PALETTE.length)];
    if (role === 'imperialGuard') return 0xb43226;
    if (role === 'citySoldier') return SOLDIER_SURCOAT_PALETTE[Math.floor(rng() * SOLDIER_SURCOAT_PALETTE.length)];
    return CITIZEN_SILK_PALETTE[Math.floor(rng() * CITIZEN_SILK_PALETTE.length)];
  };

  const isInsideImperialPalace = (x, z, pad = 6) =>
    x >= BIANLIANG_SPEC.palaceMinX - pad && x <= BIANLIANG_SPEC.palaceMaxX + pad
    && z >= BIANLIANG_SPEC.palaceMinZ - pad && z <= BIANLIANG_SPEC.palaceMaxZ + pad;

  // =========================================================================
  // (1a-1) 全城干道市民：基于《天际线》路网节点图（住宅/官衙/集市/酒楼/瓦肆/码头/城门）动态出行！
  //        所有路口平滑过弯、抵建筑节点小驻后再按时辰选新目的地，彻底杜绝路口瞬移消失！
  // =========================================================================
  let walkerIdSeq = 1;
  let globalPedIdx = 0;
  const initDayState = { getClassSchedule: cls => getClassScheduleForPhase(cls, 'morning_court') };
  const pedBuildingPool = trafficGraph.getBuildingNodesForType('pedestrian');
  const mainPedBuildings = pedBuildingPool.filter(b => b.district !== 'rainbow');
  const graphPedTotal = previewMode ? 680 : 1460;

  for (let i = 0; i < graphPedTotal; i++) {
    const role = civilianRoles[(globalPedIdx++) % civilianRoles.length];
    const socialClass = roleToSocialClass(role);
    const isRainbow = i >= graphPedTotal - (previewMode ? 24 : 52);
    const startNode = isRainbow
      ? (i % 2 === 0 ? 'B_HONGQIAO_N' : 'B_HONGQIAO_S')
      : mainPedBuildings[i % mainPedBuildings.length].id;
    const trip = trafficGraph.pickNextTrip({
      currentNodeId: startNode,
      socialClass,
      agentType: 'pedestrian',
      timeState: initDayState,
      rng,
    });
    if (!trip || !trip.poly) continue;
    const initDist = rng() * Math.max(1.0, trip.poly.totalLen - 2.0);
    sampleArcPolyline(trip.poly, initDist, sampleScratch, 0);
    roleBuckets[role].push({
      id: walkerIdSeq++,
      mode: 'walk',
      isGraph: true,
      agentType: 'pedestrian',
      socialClass,
      currentNodeId: trip.fromId,
      prevNodeId: null,
      targetNodeId: trip.toId,
      poly: trip.poly,
      dist: initDist,
      segIdx: sampleScratch.segIdx,
      dwellTimer: 0,
      baseSpeed: 1.28 + rng() * 0.34,
      ux: sampleScratch.ux,
      uz: sampleScratch.uz,
      dir: 1,
      baseYaw: sampleScratch.yaw,
      curX: sampleScratch.x,
      curZ: sampleScratch.z,
      scale: role === 'child' ? (1.12 + rng() * 0.10) : (1.26 + rng() * 0.12),
      tint: pickRoleTint(role),
      phase: rng() * TAU,
      riverSide: 0,
      riverOffset: 0,
      carryLantern: globalPedIdx % 3 === 0,
    });
  }

  // (1a-1b) 亲水堤岸/广场/御廊/观景步道（一律 loop: false 端头折返，零瞬移、零闪烁！）
  const pedestrianLanes = [];
  const addPedLane = (x0, z0, x1, z1, weight, { kind = 'avenue', riverSide = 0, riverOffset = 0, speed = 1.55, socialClass = 'merchant' } = {}) => {
    if (kind !== 'riverQuay' && !isLaneDry(x0, z0, x1, z1, 0.45)) return;
    pedestrianLanes.push({ x0, z0, x1, z1, weight, kind, riverSide, riverOffset, speed, socialClass });
  };

  // ① 十里御街外廊漫步道 (±25.2)、州桥观景栏步道 (±24.2) 与南薰门关厢步道 (±22.2)
  for (const [zA, zB] of [[222, 404], [530, 824], [896, 1488]]) {
    addPedLane(-25.2, zA, -25.2, zB, 8, { kind: 'yujie', speed: 1.46 });
    addPedLane(25.2, zB, 25.2, zA, 8, { kind: 'yujie', speed: 1.46 });
  }
  addPedLane(-24.2, 496, -24.2, 424, 12, { kind: 'yujie', speed: 1.38, socialClass: 'scholar' });
  addPedLane(24.2, 424, 24.2, 496, 12, { kind: 'yujie', speed: 1.38, socialClass: 'lady' });
  addPedLane(-22.2, 1665, -22.2, 1545, 5, { kind: 'yujie', speed: 1.50, socialClass: 'porter' });
  addPedLane(22.2, 1545, 22.2, 1665, 5, { kind: 'yujie', speed: 1.50, socialClass: 'porter' });
  // 樊楼彩楼欢门前广场漫步客流 (z = -104.5 / -110.5，严避 z = -90 车马道！)
  addPedLane(282, -104.5, 388, -104.5, 11, { speed: 1.75, socialClass: 'scholar' });
  addPedLane(388, -110.5, 282, -110.5, 11, { speed: 1.75, socialClass: 'lady' });
  // 大宋教坊司门前乐舞广场与东西回廊游人步道 (避开中庭莲池露台！)
  addPedLane(284, 43.0, 386, 43.0, 11, { speed: 1.70, socialClass: 'lady' });
  addPedLane(386, 48.0, 284, 48.0, 11, { speed: 1.70, socialClass: 'scholar' });
  addPedLane(299.5, 22, 299.5, -26, 7, { speed: 1.55, socialClass: 'scholar' });
  addPedLane(370.5, -26, 370.5, 22, 7, { speed: 1.55, socialClass: 'lady' });
  // 州桥东市「宋韵繁华商业步行长街」(z=612, x∈[76..428]) 与北向「临河茶肆水巷」(x=248, z∈[536..608]) 摩肩接踵双向人潮！
  addPedLane(76, 610.0, 426, 610.0, 18, { speed: 1.44, socialClass: 'scholar' });
  addPedLane(426, 614.0, 76, 614.0, 18, { speed: 1.40, socialClass: 'lady' });
  addPedLane(96, 611.8, 382, 611.8, 12, { speed: 1.32, socialClass: 'porter' });
  addPedLane(246.4, 608, 246.4, 536, 9, { speed: 1.38, socialClass: 'scholar' });
  addPedLane(249.6, 536, 249.6, 608, 9, { speed: 1.36, socialClass: 'lady' });
  // 景龙门大街 (+120) 与青楼水巷小河两岸 (x=530±8.5) + 蔡河龙津桥两岸 + 金明池东岸观赛步道！
  addPedLane(113.5, -552, 113.5, -1440, 7, { speed: 1.48 });
  addPedLane(126.5, -1440, 126.5, -552, 7, { speed: 1.48 });
  addPedLane(521.5, 496, 521.5, -52, 10, { speed: 1.38, socialClass: 'lady' });
  addPedLane(538.5, -52, 538.5, 496, 10, { speed: 1.38, socialClass: 'scholar' });
  addPedLane(-410, 835, -42, 835, 8, { speed: 1.40, socialClass: 'porter' });
  addPedLane(42, 835, 420, 835, 8, { speed: 1.40, socialClass: 'porter' });
  addPedLane(-410, 885, -42, 885, 8, { speed: 1.40, socialClass: 'porter' });
  addPedLane(42, 885, 420, 885, 8, { speed: 1.40, socialClass: 'porter' });
  // 金明池东岸观赛步道（严守西护龙河外岸与金明池东岸之间的干爽绿坪，彻底避开 z=300..332 引水渠与浅水斜岸！）
  addPedLane(-1526, 438, -1526, 358, 7, { speed: 1.42 });
  addPedLane(-1530, 358, -1530, 438, 7, { speed: 1.42 });

  // 汴河南北曲岸石堤亲水漫步道（与 hw + 7.6 岸堤烟柳保持 > 2.2m 净空，行人零擦树干！）
  for (const [qx0, qx1] of [[-756, -582], [-538, -474], [-406, -44], [44, 424], [554, 756]]) {
    const w = Math.max(3.5, (qx1 - qx0) / 40);
    addPedLane(qx0, 0, qx1, 0, w, { kind: 'riverQuay', riverSide: -1, riverOffset: 4.15, speed: 1.38 });
    addPedLane(qx1, 0, qx0, 0, w, { kind: 'riverQuay', riverSide: -1, riverOffset: 5.25, speed: 1.38 });
    addPedLane(qx0, 0, qx1, 0, w, { kind: 'riverQuay', riverSide: 1, riverOffset: 4.15, speed: 1.38 });
    addPedLane(qx1, 0, qx0, 0, w, { kind: 'riverQuay', riverSide: 1, riverOffset: 5.25, speed: 1.38 });
  }
  // 内城/外城顺城环路干爽步道
  for (const rx of [-790, 790]) {
    addPedLane(rx - 3.2, -685, rx - 3.2, 685, 6, { speed: 1.46 });
    addPedLane(rx + 3.2, 685, rx + 3.2, -685, 6, { speed: 1.46 });
  }
  for (const rx of [-1368, 1368]) {
    addPedLane(rx - 3.2, -1450, rx - 3.2, 1450, 6, { speed: 1.46 });
    addPedLane(rx + 3.2, 1450, rx + 3.2, -1450, 6, { speed: 1.46 });
  }

  const totalPedWeight = pedestrianLanes.reduce((s, l) => s + l.weight, 0) || 1;
  const localScenicWalkers = previewMode ? 480 : 1020;

  for (let li = 0; li < pedestrianLanes.length; li++) {
    const lane = pedestrianLanes[li];
    const dx = lane.x1 - lane.x0, dz = lane.z1 - lane.z0;
    const len = Math.hypot(dx, dz) || 1;
    const desired = Math.max(3, Math.round((lane.weight / totalPedWeight) * localScenicWalkers));
    const maxSafeCount = Math.max(3, Math.floor(len / 4.2));
    const count = Math.min(desired, maxSafeCount);
    const ux = dx / len, uz = dz / len;
    const baseYaw = Math.atan2(dx, dz);

    for (let k = 0; k < count; k++) {
      const role = civilianRoles[(globalPedIdx++) % civilianRoles.length];
      const t = (k + 0.18 + rng() * 0.64) / count;
      roleBuckets[role].push({
        id: walkerIdSeq++,
        mode: 'walk',
        loop: false, // 严格端头自然掉头，彻底消除半道瞬移消失！
        socialClass: lane.socialClass ?? roleToSocialClass(role),
        x0: lane.x0, z0: lane.z0, x1: lane.x1, z1: lane.z1,
        len, ux, uz, baseYaw, t, dir: k % 2 === 0 ? 1 : -1,
        speed: (lane.speed * 1.42) / len,
        scale: role === 'child' ? (1.12 + rng() * 0.10) : (1.26 + rng() * 0.12),
        tint: pickRoleTint(role),
        phase: rng() * TAU,
        riverSide: lane.kind === 'riverQuay' ? lane.riverSide : 0,
        riverOffset: lane.kind === 'riverQuay' ? lane.riverOffset : 0,
        carryLantern: globalPedIdx % 3 === 0,
      });
    }
  }

  // (1a-2) 全城坊巷小街烟火行人 + 里坊住客群落（官宦区/富人区/商业街/平民院落/穷人区全覆盖！）
  const alleySegments = [];
  const tryAddAlleySeg = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 16) return;
    const steps = Math.max(6, Math.ceil(len / 8));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const sx = THREE.MathUtils.lerp(x0, x1, t);
      const sz = THREE.MathUtils.lerp(z0, z1, t);
      if (isInsideImperialPalace(sx, sz, 22)) return;
      if (sx >= 272 && sx <= 398 && sz >= -64 && sz <= 46) return; // 避开大宋教坊司院落与莲池露台！
      if (sx >= -368 && sx <= 448 && sz >= -756 && sz <= -404) return;
      if (waterGuard.isOnForbiddenWater(sx, sz, 10.0)) return;
      if ((Math.abs(Math.abs(sx) - 820) < 24 && Math.abs(sz) <= 770) || (Math.abs(Math.abs(sz) - 740) < 24 && Math.abs(sx) <= 850)) return;
      if (Math.abs(sx) > 1336 || Math.abs(sz) > 1448) return;
      if (Math.abs(sx) < 58 && sz >= 145) return;
      if (Math.abs(sx - 460) < 24 || Math.abs(sx + 440) < 24 || Math.abs(Math.abs(sx) - 1100) < 24) return;
      if (Math.abs(sz - 185) < 24 || Math.abs(sz - 412) < 24 || Math.abs(sz - 520) < 24 || Math.abs(sz - 1140) < 24 || Math.abs(sz + 1140) < 24 || Math.abs(sz + 90) < 24) return;
      if (solidGrounder) {
        const sy = surfaceYAt(sx, sz);
        if (solidGrounder.hitsSolidWall(sx, sy, sz, 1.35) || solidGrounder.hitsColliderAtChest(sx, sy, sz, 1.15)) return;
      }
    }
    alleySegments.push({ x0, z0, x1, z1, len });
  };
  for (let gx = -1282; gx <= 1280; gx += 84) {
    const ax = gx + 21;
    for (let gz = -1360; gz <= 1320; gz += 152) tryAddAlleySeg(ax, gz + 19, ax, gz + 133);
  }
  for (let gz = -1380; gz <= 1360; gz += 76) {
    const az = gz + 19;
    for (let gx = -1240; gx <= 1140; gx += 168) tryAddAlleySeg(gx + 21, az, gx + 147, az);
  }

  const alleyWalkers = previewMode ? 480 : 1220;
  const alleyStaticCount = previewMode ? 320 : 860;
  const marketStaticCount = previewMode ? 320 : 760;

  const staticOccupancy = new Map();
  const tryReserveStaticSpot = (x, z, minDist = 1.15) => {
    const gx = Math.floor(x / 2.0), gz = Math.floor(z / 2.0);
    const minD2 = minDist * minDist;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const bucket = staticOccupancy.get(`${gx + ox},${gz + oz}`);
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i += 2) {
        const dx = x - bucket[i], dz = z - bucket[i + 1];
        if (dx * dx + dz * dz < minD2) return false;
      }
    }
    const key = `${gx},${gz}`;
    let arr = staticOccupancy.get(key);
    if (!arr) { arr = []; staticOccupancy.set(key, arr); }
    arr.push(x, z);
    return true;
  };

  if (alleySegments.length > 0) {
    const perSeg = Math.max(2, Math.ceil(alleyWalkers / alleySegments.length));
    let spawnedAlley = 0;
    for (let si = 0; si < alleySegments.length && spawnedAlley < alleyWalkers; si++) {
      const seg = alleySegments[si];
      const dx = seg.x1 - seg.x0, dz = seg.z1 - seg.z0;
      const ux = dx / seg.len, uz = dz / seg.len;
      const nx = -uz, nz = ux;
      const cnt = Math.min(perSeg, alleyWalkers - spawnedAlley);
      for (let k = 0; k < cnt; k++) {
        const role = civilianRoles[(spawnedAlley * 3 + 1) % civilianRoles.length];
        const forward = k % 2 === 0;
        const lat = forward ? 0.95 : -0.95;
        const sx0 = (forward ? seg.x0 : seg.x1) + nx * lat;
        const sz0 = (forward ? seg.z0 : seg.z1) + nz * lat;
        const sx1 = (forward ? seg.x1 : seg.x0) + nx * lat;
        const sz1 = (forward ? seg.z1 : seg.z0) + nz * lat;
        const t = (Math.floor(k / 2) + 0.25 + rng() * 0.5) / Math.max(1, Math.ceil(cnt / 2));
        roleBuckets[role].push({
          id: walkerIdSeq++,
          mode: 'walk', loop: false,
          socialClass: roleToSocialClass(role),
          x0: sx0, z0: sz0, x1: sx1, z1: sz1,
          len: seg.len, ux: forward ? ux : -ux, uz: forward ? uz : -uz,
          baseYaw: Math.atan2(sx1 - sx0, sz1 - sz0),
          t: Math.min(0.96, t), dir: 1, speed: 1.24 / seg.len,
          scale: role === 'child' ? (1.12 + rng() * 0.10) : (1.24 + rng() * 0.12),
          tint: pickRoleTint(role), phase: rng() * TAU,
          riverSide: 0, riverOffset: 0, carryLantern: spawnedAlley % 3 === 0,
        });
        spawnedAlley++;
      }
    }
    // 门前院落乘凉/闲谈/打水/晒衣「坊巷住客」双人/三人小组！
    for (let i = 0; i < alleyStaticCount; i++) {
      const seg = alleySegments[Math.floor(rng() * alleySegments.length)];
      const t = 0.12 + rng() * 0.76;
      const role = civilianRoles[Math.floor(rng() * civilianRoles.length)];
      const x = THREE.MathUtils.lerp(seg.x0, seg.x1, t) + (rng() > 0.5 ? 1.8 : -1.8);
      const z = THREE.MathUtils.lerp(seg.z0, seg.z1, t) + (rng() - 0.5) * 1.1;
      if (isInsideImperialPalace(x, z, 12) || waterGuard.isOnForbiddenWater(x, z, 3.0)) continue;
      const safe = resolveSolidSpot(x, z, surfaceYAt(x, z), { radius: 0.34 });
      if (!safe.ok) continue;
      if (!tryReserveStaticSpot(safe.x, safe.z, 1.2)) continue;
      roleBuckets[role].push({
        mode: 'idle', x: safe.x, z: safe.z, y: safe.y, yaw: rng() * TAU,
        scale: role === 'child' ? 1.14 : (1.24 + rng() * 0.12),
        tint: pickRoleTint(role), phase: rng() * TAU, carryLantern: i % 2 === 0,
      });
    }
  }

  // (1b) 真实考古地标市集、三大瓦肆勾栏看客、青楼歌馆雅客、染坊工匠、漕运码头脚夫、金明池观赛百姓与大虹桥观舟众人！
  const marketHubs = [
    { cx: 335, cz: -108, rx: 46, rz: 10 },   // 东华门外樊楼彩楼欢门前酒客
    { cx: 335, cz: 46, rx: 38, rz: 8 },      // 宣徽院教坊司牌楼前闻乐雅客
    { cx: 265, cz: 378, rx: 50, rz: 12 },    // 州桥东大相国寺万人交易市场
    { cx: -255, cz: 365, rx: 34, rz: 10 },   // 州桥西开封府衙前百姓
    { cx: 325, cz: 162, rx: 34, rz: 10 },    // 潘楼街 / 醉花阴青楼欢门前
    { cx: 552, cz: 105, rx: 14, rz: 24 },    // 青楼水巷「翠红楼 / 碧桃轩」门前雅客
    { cx: -335, cz: 552, rx: 32, rz: 10 },   // 汴河畔「水调歌头乐楼」雅客
    { cx: 595, cz: 332, rx: 36, rz: 14 },    // 桑家瓦子勾栏戏场看戏人群！
    { cx: 156, cz: 612, rx: 46, rz: 4.2 },   // 州桥东市商业长街西段挑货逛店百姓！
    { cx: 248, cz: 612, rx: 14, rz: 6.5 },   // 商业长街中段古井水巷茶市客流！
    { cx: 398, cz: 611, rx: 14, rz: 7.5 },   // 商业长街东端古戏台听戏茶客！
    { cx: -595, cz: 672, rx: 34, rz: 12 },   // 中瓦子勾栏看戏人群！
    { cx: -315, cz: 1318, rx: 30, rz: 10 },  // 南城大瓦肆看戏人群（同步移至迁建后的南城瓦肆前！）
    { cx: -612, cz: 314, rx: 28, rz: 10 },   // 大染坊晒布大院染工与布商
    { cx: 620, cz: -978, rx: 38, rz: 12 },   // 开宝寺十三层铁塔香客与游人
    { cx: 1618, cz: 1010, rx: 24, rz: 12 },  // 东郊大虹桥北桥头「十千脚店」市集
    { cx: 1704, cz: 1112, rx: 24, rz: 12 },  // 东郊大虹桥南桥头市集
    { cx: -1506, cz: 424, rx: 6, rz: 18 },   // 金明池宝津楼东岸干爽绿坪观龙舟演武百姓！
    { cx: -165, cz: groundAt.bianRiverCenterZ(-165) - 34, rx: 24, rz: 8 }, // 州桥西漕运码头脚夫
    { cx: 645, cz: groundAt.bianRiverCenterZ(645) + 34, rx: 24, rz: 8 },   // 东角门漕运码头脚夫
  ];
  for (let m = 0; m < marketStaticCount; m++) {
    const hub = marketHubs[m % marketHubs.length];
    const role = civilianRoles[Math.floor(rng() * civilianRoles.length)];
    const x = hub.cx + (rng() - 0.5) * 2 * hub.rx;
    const z = hub.cz + (rng() - 0.5) * 2 * hub.rz;
    if (isInsideImperialPalace(x, z, 10) || waterGuard.isOnForbiddenWater(x, z, 2.8)) continue;
    if (Math.abs(z - 412) < 12 || Math.abs(z - 185) < 12 || Math.abs(z + 90) < 12 || Math.abs(x - 1660) < 12) continue;
    const safe = resolveSolidSpot(x, z, surfaceYAt(x, z), { radius: 0.34 });
    if (!safe.ok) continue;
    if (!tryReserveStaticSpot(safe.x, safe.z, 1.25)) continue;
    roleBuckets[role].push({
      mode: 'idle', x: safe.x, z: safe.z, y: safe.y, yaw: rng() * TAU,
      scale: role === 'child' ? 1.14 : (1.26 + rng() * 0.12),
      tint: pickRoleTint(role), phase: rng() * TAU, carryLantern: m % 2 === 0,
    });
  }

  // ★ 《清明上河图》经典大虹桥桥面两栏「凭栏观舟百姓 + 伞下摊主」（内收至 ±8.1m 净空处，彻底避免嵌入栏杆！）
  {
    const rbz = groundAt.bianRiverCenterZ(1660);
    for (let si = -6; si <= 6; si++) {
      const bz = rbz + si * 5.2;
      for (const side of [-1, 1]) {
        const bx = 1660 + side * 8.1;
        const safe = resolveSolidSpot(bx, bz, surfaceYAt(bx, bz), { radius: 0.32, maxSearchR: 2.2, snapDownIfFloating: false });
        if (!safe.ok) continue;
        const role = si % 2 === 0 ? 'merchant' : civilianRoles[Math.abs(si * 3 + (side > 0 ? 1 : 0)) % civilianRoles.length];
        roleBuckets[role].push({
          mode: 'idle', x: safe.x, z: safe.z, y: safe.y,
          yaw: side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5,
          scale: 1.28, tint: pickRoleTint(role), phase: rng() * TAU, carryLantern: Math.abs(si) % 2 === 0,
        });
      }
    }
  }

  // 州桥夜市与东郊大虹桥每个彩棚食肆配齐摊主与食客
  const stallXs = [];
  for (let bx = -360; bx <= 360; bx += 24) { if (Math.abs(bx) >= 44) stallXs.push(bx); }
  for (let bx = 1550; bx <= 1770; bx += 22) { if (Math.abs(bx - 1660) >= 26) stallXs.push(bx); }
  for (const bx of stallXs) {
    const cz = groundAt.bianRiverCenterZ(bx);
    const hw = groundAt.bianRiverHalfWAt(bx);
    for (const side of [-1, 1]) {
      const sz = cz + side * (hw + 9.4);
      if (waterGuard.isOnForbiddenWater(bx, sz, 2.5)) continue;
      if (Math.abs(sz - 412) < 16 || Math.abs(sz - 520) < 16) continue;
      const mSafe = resolveSolidSpot(bx - 0.4, sz + side * 0.2, surfaceYAt(bx - 0.4, sz + side * 0.2), { radius: 0.30, maxSearchR: 2.2 });
      if (mSafe.ok) {
        roleBuckets.merchant.push({
          mode: 'idle', x: mSafe.x, z: mSafe.z, y: mSafe.y,
          yaw: side > 0 ? Math.PI : 0, scale: 1.28, tint: pickRoleTint('merchant'), phase: rng() * TAU, carryLantern: false,
        });
      }
      for (let c = 0; c < 3; c++) {
        const cRole = civilianRoles[Math.floor(rng() * civilianRoles.length)];
        const cx = bx + (c - 1) * 1.5;
        const czPos = sz - side * 2.3;
        if (waterGuard.isOnForbiddenWater(cx, czPos, 2.0)) continue;
        const cSafe = resolveSolidSpot(cx, czPos, surfaceYAt(cx, czPos), { radius: 0.30, maxSearchR: 2.2 });
        if (!cSafe.ok) continue;
        roleBuckets[cRole].push({
          mode: 'idle', x: cSafe.x, z: cSafe.z, y: cSafe.y,
          yaw: side > 0 ? 0 : Math.PI, scale: cRole === 'child' ? 1.12 : 1.26,
          tint: pickRoleTint(cRole), phase: rng() * TAU, carryLantern: c === 0,
        });
      }
    }
  }

  // =========================================================================
  // (1c) 三重城墙高密度站岗卫兵 + 列队巡逻甲士 + 全部 29 座城门/瓮城明岗重兵 + 金明池水军演武大阵！
  // =========================================================================
  const addSentry = (role, x, y, z, yaw, scale = 1.38) => {
    const isHighWall = y >= 10.0;
    if (!isHighWall && waterGuard.isOnForbiddenWater(x, z, 0.45)) return;
    const tint = pickRoleTint(role);
    const phase = rng() * TAU;
    const safe = resolveSolidSpot(x, z, y, {
      radius: 0.32,
      allowHighWall: isHighWall,
      maxClimbUp: isHighWall ? 1.5 : 2.5,
      snapDownIfFloating: true,
      maxSearchR: isHighWall ? 2.4 : 3.4,
    });
    if (!safe.ok) return;
    roleBuckets[role].push({
      mode: 'idle', x: safe.x, z: safe.z, y: safe.y, yaw, scale, tint, phase, carryLantern: false,
    });
  };
  const addPatrolSquad = (role, x0, z0, x1, z1, { fixedY = null, squadSize = 4, speed = 1.48, scale = 1.38 } = {}) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 14) return;
    if (fixedY == null && !isLaneDry(x0, z0, x1, z1, 0.5)) return;
    let sx0 = x0, sz0 = z0, sx1 = x1, sz1 = z1;
    if (solidGrounder && fixedY == null) {
      const san = solidGrounder.sanitizeSegmentLane(x0, z0, x1, z1, null, { radius: 0.32, waterGuard });
      if (san.ok) { sx0 = san.x0; sz0 = san.z0; sx1 = san.x1; sz1 = san.z1; }
    }
    const laneHalfW = fixedY != null ? 0.52 : 0.88;
    const turnArcLen = Math.PI * laneHalfW;
    const loopLen = len * 2 + turnArcLen * 2;
    const baseDist = (0.18 + rng() * 0.60) * len;
    const tint = pickRoleTint(role);
    const ux = (sx1 - sx0) / len, uz = (sz1 - sz0) / len;
    // 右侧法向 (rx, rz) = (-uz, ux)：去程沿 +laneHalfW，端头做平滑 180° 半圆弧调头，回程沿 -laneHalfW，绝无瞬间后转与同队互穿！
    const rx = -uz, rz = ux;
    for (let m = 0; m < squadSize; m++) {
      const loopDist = ((baseDist - m * 2.55) % loopLen + loopLen) % loopLen;
      roleBuckets[role].push({
        id: walkerIdSeq++, mode: 'walk', loop: false, isPatrol: true,
        x0: sx0, z0: sz0, x1: sx1, z1: sz1, len, ux, uz, rx, rz, laneHalfW, turnArcLen, loopLen, loopDist,
        baseYaw: Math.atan2(sx1 - sx0, sz1 - sz0),
        t: THREE.MathUtils.clamp(loopDist / len, 0.02, 0.98), dir: 1,
        speed: speed / len, patrolSpeedMps: speed, fixedY, scale, tint, phase: m * 0.65,
        riverSide: 0, riverOffset: 0, carryLantern: false,
      });
    }
  };

  // --- A. 宫城四面城墙高密度御林禁军站岗与巡逻 (每 18m 一岗！) ---
  {
    const wY = BIANLIANG_SPEC.cityGroundY + 13.5 + 0.06;
    for (const [x0, x1, z, faceYaw] of [
      [-322, -176, 150, 0], [-124, -68, 150, 0], [68, 124, 150, 0], [176, 212, 150, 0],
      [-322, -242, -540, Math.PI], [-186, -34, -540, Math.PI], [34, 212, -540, Math.PI],
    ]) {
      for (let sx = x0; sx <= x1; sx += 18) addSentry('imperialGuard', sx, wY, z + (faceYaw === 0 ? 1.5 : -1.5), faceYaw, 1.40);
      if (x1 - x0 >= 40) addPatrolSquad('imperialGuard', x0 + 6, z, x1 - 6, z, { fixedY: wY, squadSize: 4, speed: 1.45, scale: 1.40 });
    }
    for (const [wx, faceYaw, spans] of [
      [-340, -Math.PI * 0.5, [[-524, -124], [-56, 134]]],
      [230, Math.PI * 0.5, [[-524, -338], [-282, -124], [-56, 134]]],
    ]) {
      for (const [z0, z1] of spans) {
        for (let sz = z0; sz <= z1; sz += 18) addSentry('imperialGuard', wx + (wx > 0 ? 1.5 : -1.5), wY, sz, faceYaw, 1.40);
        if (z1 - z0 >= 48) addPatrolSquad('imperialGuard', wx, z0 + 8, wx, z1 - 8, { fixedY: wY, squadSize: 4, speed: 1.45, scale: 1.40 });
      }
    }
    // 宣德门城台与东西双阙顶部仪仗金甲禁军（俯瞰御街一眼可见！）
    const xWalkY = BIANLIANG_SPEC.cityGroundY + 13.5 + 2.4 + 0.08;
    for (const sx of [-42, -34, -26, -18, -10, 10, 18, 26, 34, 42]) addSentry('imperialGuard', sx, xWalkY, 156, 0, 1.42);
    for (const side of [-1, 1]) {
      addSentry('imperialGuard', side * 56 - 5, xWalkY, 186, 0, 1.42);
      addSentry('imperialGuard', side * 56 + 5, xWalkY, 186, 0, 1.42);
      addSentry('imperialGuard', side * 56, xWalkY, 168, side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 1.40);
    }
  }

  // --- B. 内城四面城墙重兵站岗与巡逻 (每 26m 一岗！) ---
  {
    const wY = BIANLIANG_SPEC.cityGroundY + 15.0 + 0.06;
    for (const [x0, x1, z, faceYaw] of [
      [-796, -472, 740, 0], [-408, -54, 740, 0], [54, 428, 740, 0], [492, 796, 740, 0],
      [-796, -472, -740, Math.PI], [-408, -260, -740, Math.PI], [-198, 86, -740, Math.PI], [154, 236, -740, Math.PI], [296, 424, -740, Math.PI], [496, 796, -740, Math.PI],
    ]) {
      for (let sx = x0; sx <= x1; sx += 26) addSentry('citySoldier', sx, wY, z + (faceYaw === 0 ? 1.8 : -1.8), faceYaw, 1.38);
      if (x1 - x0 >= 80) addPatrolSquad('citySoldier', x0 + 14, z, x1 - 14, z, { fixedY: wY, squadSize: 4, speed: 1.42, scale: 1.38 });
    }
    for (const [wx, faceYaw, spans] of [
      [-820, -Math.PI * 0.5, [[-716, -124], [-56, 150], [220, 310], [392, 484], [556, 716]]],
      [820, Math.PI * 0.5, [[-716, -124], [-56, 150], [220, 376], [448, 538], [622, 716]]],
    ]) {
      for (const [z0, z1] of spans) {
        for (let sz = z0; sz <= z1; sz += 28) addSentry('citySoldier', wx + (wx > 0 ? 1.8 : -1.8), wY, sz, faceYaw, 1.38);
        if (z1 - z0 >= 64) addPatrolSquad('citySoldier', wx, z0 + 12, wx, z1 - 12, { fixedY: wY, squadSize: 4, speed: 1.42, scale: 1.38 });
      }
    }
  }

  // --- C. 外城四面城墙 + 全部 12 座瓮城城头高密度站岗与巡逻 (每 32m 一岗！) ---
  {
    const wY = BIANLIANG_SPEC.cityGroundY + 18.0 + 0.06;
    for (const [x0, x1, z, faceYaw] of [
      [-1368, -796, 1520, 0], [-724, -572, 1520, 0], [-508, -54, 1520, 0], [54, 508, 1520, 0], [572, 724, 1520, 0], [796, 1368, 1520, 0],
      [-1368, -1016, -1520, Math.PI], [-944, -216, -1520, Math.PI], [-144, 420, -1520, Math.PI], [500, 1024, -1520, Math.PI], [1096, 1368, -1520, Math.PI],
    ]) {
      for (let sx = x0; sx <= x1; sx += 32) addSentry('citySoldier', sx, wY, z + (faceYaw === 0 ? 2.2 : -2.2), faceYaw, 1.40);
      if (x1 - x0 >= 110) addPatrolSquad('citySoldier', x0 + 20, z, x1 - 20, z, { fixedY: wY, squadSize: 5, speed: 1.45, scale: 1.40 });
    }
    for (const [wx, faceYaw, spans] of [
      [-1400, -Math.PI * 0.5, [[-1486, -1372], [-1306, -1054], [-986, -736], [-664, -16], [56, 170], [250, 480], [560, 1486]]],
      [1400, Math.PI * 0.5, [[-1486, -874], [-806, -16], [56, 372], [452, 898], [982, 1486]]],
    ]) {
      for (const [z0, z1] of spans) {
        for (let sz = z0; sz <= z1; sz += 34) addSentry('citySoldier', wx + (wx > 0 ? 2.2 : -2.2), wY, sz, faceYaw, 1.40);
        if (z1 - z0 >= 100) addPatrolSquad('citySoldier', wx, z0 + 20, wx, z1 - 20, { fixedY: wY, squadSize: 5, speed: 1.45, scale: 1.40 });
      }
    }
    // 东水门「拐子城」两岸箭堡守城甲士
    const gY = BIANLIANG_SPEC.cityGroundY + 16.0 + 0.06;
    for (const side of [-1, 1]) {
      for (const dx of [1416, 1424, 1432]) addSentry('citySoldier', dx, gY, 940 + side * 31.5, Math.PI * 0.5, 1.40);
    }
  }

  // --- D. 全城 29 座宫门/内城门/外城门（含瓮城内外明岗与城头卫兵）地面重兵站岗盘查！ ---
  {
    // 1) 宣德门五门御前金甲禁军（紧贴五座门洞外侧明岗 + 御道双排礼卫仪仗 + 门内守卫，一眼震撼！）
    for (const side of [-1, 1]) {
      // 直接分列五座朱漆大门外侧 z = 159.5（完全敞亮无遮挡！）
      for (const gx of [6.8, 16.8, 26.8]) {
        addSentry('imperialGuard', side * gx, surfaceYAt(side * gx, 159.5), 159.5, 0, 1.44);
        addSentry('imperialGuard', side * gx, surfaceYAt(side * gx, 138.0), 138.0, 0, 1.42);
      }
      // 宣德门前御道双排礼卫仪仗禁军 (x = ±7.8，严格立于宣德门前广场北段，完全避开 z = 207 东西横街车马道，零撞击穿模！)
      for (const gz of [163, 168, 173, 178, 184]) {
        addSentry('imperialGuard', side * 7.8, surfaceYAt(side * 7.8, gz), gz, side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 1.42);
      }
      // 宣德门广场外翼与双阙前禁军站岗
      for (const gx of [36, 46]) {
        addSentry('imperialGuard', side * gx, surfaceYAt(side * gx, 166), 166, 0, 1.40);
      }
    }
    // 2) 其余 6 座宫门 + 阳华门重兵把守（特别强化拱辰门内外重兵！）
    const palaceGateGuards = [
      { gx: -150, gz: 150, halfGap: 6.2, alongX: true },
      { gx: 150, gz: 150, halfGap: 6.2, alongX: true },
      { gx: 0, gz: -540, halfGap: 7.4, alongX: true },
      { gx: -340, gz: -90, halfGap: 7.4, alongX: false },
      { gx: 230, gz: -90, halfGap: 7.4, alongX: false },
      { gx: 230, gz: -310, halfGap: 6.0, alongX: false },
      { gx: 155, gz: -512, halfGap: 5.8, alongX: false },
    ];
    for (const pg of palaceGateGuards) {
      for (const side of [-1, 1]) {
        for (const depthOff of [-10.0, 10.0, -15.5, 15.5]) {
          const sx = pg.alongX ? pg.gx + side * pg.halfGap : pg.gx + depthOff;
          const sz = pg.alongX ? pg.gz + depthOff : pg.gz + side * pg.halfGap;
          const yaw = pg.alongX ? (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) : (side > 0 ? Math.PI : 0);
          addSentry('imperialGuard', sx, surfaceYAt(sx, sz), sz, yaw, 1.40);
        }
      }
    }
    // 3) 全部 12 座内城门 + 12 座外城门（含瓮城内外双层明岗 + 瓮城城头守兵，绝不嵌入城砖！）
    const cityGateGuardSpecs = [
      { gx: 0, gz: 740, halfGap: 25.0, alongX: true, outSign: 1 },
      { gx: -440, gz: 740, halfGap: 8.6, alongX: true, outSign: 1 },
      { gx: 460, gz: 740, halfGap: 8.6, alongX: true, outSign: 1 },
      { gx: -440, gz: -740, halfGap: 8.6, alongX: true, outSign: -1 },
      { gx: 120, gz: -740, halfGap: 8.6, alongX: true, outSign: -1 },
      { gx: 460, gz: -740, halfGap: 9.4, alongX: true, outSign: -1 },
      { gx: -820, gz: 185, halfGap: 9.4, alongX: false, outSign: -1 },
      { gx: -820, gz: 520, halfGap: 9.4, alongX: false, outSign: -1 },
      { gx: -820, gz: -90, halfGap: 8.2, alongX: false, outSign: -1 },
      { gx: 820, gz: 185, halfGap: 9.4, alongX: false, outSign: 1 },
      { gx: 820, gz: 412, halfGap: 9.4, alongX: false, outSign: 1 },
      { gx: 820, gz: -90, halfGap: 8.2, alongX: false, outSign: 1 },
      // 外城 12 门（配齐内侧门卫 + 瓮城外门明岗 + 瓮城城头守军！）
      { gx: 0, gz: 1520, halfGap: 24.4, alongX: true, outSign: 1, barbican: 'rect', wallH: 20.2 },
      { gx: -760, gz: 1520, halfGap: 8.8, alongX: true, outSign: 1, barbican: 'semi', wallH: 19.0 },
      { gx: 760, gz: 1520, halfGap: 8.8, alongX: true, outSign: 1, barbican: 'semi', wallH: 19.0 },
      { gx: -980, gz: -1520, halfGap: 8.4, alongX: true, outSign: -1, barbican: 'semi', wallH: 18.8 },
      { gx: -180, gz: -1520, halfGap: 8.4, alongX: true, outSign: -1, barbican: 'semi', wallH: 18.8 },
      { gx: 460, gz: -1520, halfGap: 9.8, alongX: true, outSign: -1, barbican: 'rect', wallH: 19.5 },
      { gx: 1060, gz: -1520, halfGap: 8.4, alongX: true, outSign: -1, barbican: 'semi', wallH: 18.8 },
      { gx: -1400, gz: 520, halfGap: 9.8, alongX: false, outSign: -1, barbican: 'rect', wallH: 19.6 },
      { gx: -1400, gz: 20, halfGap: 9.2, alongX: false, outSign: -1, barbican: 'semi', wallH: 19.0 },
      { gx: -1400, gz: -700, halfGap: 8.4, alongX: false, outSign: -1, barbican: 'semi', wallH: 18.8 },
      { gx: 1400, gz: 412, halfGap: 9.8, alongX: false, outSign: 1, barbican: 'rect', wallH: 19.6 },
      { gx: 1400, gz: 20, halfGap: 9.2, alongX: false, outSign: 1, barbican: 'semi', wallH: 19.0 },
    ];
    for (const gg of cityGateGuardSpecs) {
      // 瓮城外门明岗站在 outerZ 之外（完全脱离城砖，正对护龙河桥头一眼可见！）
      const depths = gg.barbican === 'rect'
        ? [-12.5, gg.outSign * 21.0, gg.outSign * 38.5]
        : (gg.barbican === 'semi' ? [-11.5, gg.outSign * 14.0, gg.outSign * 31.5] : [-10.5, 10.5]);
      for (const side of [-1, 1]) {
        for (const depthOff of depths) {
          const sx = gg.alongX ? gg.gx + side * gg.halfGap : gg.gx + depthOff;
          const sz = gg.alongX ? gg.gz + depthOff : gg.gz + side * gg.halfGap;
          const yaw = gg.alongX ? (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) : (side > 0 ? Math.PI : 0);
          addSentry('citySoldier', sx, surfaceYAt(sx, sz), sz, yaw, 1.40);
        }
        // 南薰门、朱雀门中央御门再加双排直门禁军明岗！
        if (gg.halfGap > 20) {
          for (const dExtra of [gg.outSign * 39.5, -12.5]) {
            const sx = gg.gx + side * 7.6;
            const sz = gg.gz + dExtra;
            addSentry('imperialGuard', sx, surfaceYAt(sx, sz), sz, 0, 1.42);
          }
        }
      }
      // 瓮城城头站岗甲士（rect 瓮城外顶 & 左右翼墙顶；semi 瓮城弧顶！）
      if (gg.barbican === 'rect') {
        const bTopY = BIANLIANG_SPEC.cityGroundY + (gg.wallH - 2.4) + 0.06;
        const outOff = gg.outSign * 33.2;
        const faceOutYaw = gg.alongX ? (gg.outSign > 0 ? 0 : Math.PI) : (gg.outSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        for (const off of [-gg.halfGap - 5, -gg.halfGap * 0.5, gg.halfGap * 0.5, gg.halfGap + 5]) {
          const wx = gg.alongX ? gg.gx + off : gg.gx + outOff;
          const wz = gg.alongX ? gg.gz + outOff : gg.gz + off;
          addSentry('citySoldier', wx, bTopY, wz, faceOutYaw, 1.40);
        }
      } else if (gg.barbican === 'semi') {
        const bTopY = BIANLIANG_SPEC.cityGroundY + (gg.wallH - 2.6) + 0.06;
        const faceOutYaw = gg.alongX ? (gg.outSign > 0 ? 0 : Math.PI) : (gg.outSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        for (const ang of [0.55, 1.57, 2.58]) {
          const lx = Math.cos(ang) * 22.5, lz = gg.outSign * (6.2 + Math.sin(ang) * 22.5);
          const wx = gg.alongX ? gg.gx + lx : gg.gx + lz;
          const wz = gg.alongX ? gg.gz + lz : gg.gz + lx;
          addSentry('citySoldier', wx, bTopY, wz, faceOutYaw, 1.38);
        }
      }
    }
    // 开封府署衙役守门 at (-255, +352) + 大虹桥税卡守兵
    for (const side of [-1, 1]) {
      for (const dz of [0, 5.5]) {
        const sx = -255 + side * 7.2, sz = 352 + dz;
        addSentry('citySoldier', sx, surfaceYAt(sx, sz), sz, side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 1.38);
      }
      addSentry('citySoldier', 1660 + side * 11.4, surfaceYAt(1660 + side * 11.4, 1015), 1015, 0, 1.38);
      addSentry('citySoldier', 1660 + side * 11.4, surfaceYAt(1660 + side * 11.4, 1105), 1105, Math.PI, 1.38);
    }

    // 4) ★ 金明池「神卫虎翼水军演武练兵方阵」（点将台主将与亲卫稳立台内 + 24 名列阵甲士稳立石台，全由 surfaceYAt 自动着地，零手猜 +Y！）
    addSentry('imperialGuard', -1562.0, surfaceYAt(-1562.0, 469.2), 469.2, 0, 1.44);
    addSentry('imperialGuard', -1564.8, surfaceYAt(-1564.8, 469.2), 469.2, 0, 1.40);
    addSentry('imperialGuard', -1559.2, surfaceYAt(-1559.2, 469.2), 469.2, 0, 1.40);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        const sx = -1572.0 + col * 4.0;
        const sz = 475.2 + row * 2.5;
        addSentry(row === 0 ? 'imperialGuard' : 'citySoldier', sx, surfaceYAt(sx, sz), sz, Math.PI, 1.38);
      }
    }
    // 水军弓箭兵对靶演练队 + 奥屋战船坞守卫！
    for (let ti = 0; ti < 6; ti++) {
      const sx = -1625 - ti * 14, sz = 496;
      addSentry('citySoldier', sx, surfaceYAt(sx, sz), sz, Math.PI, 1.38);
    }
    for (let bi = -2; bi <= 2; bi++) {
      const ox = -1710 + bi * 18;
      addSentry('citySoldier', ox, surfaceYAt(ox, 268), 268, 0, 1.38);
    }
    addPatrolSquad('citySoldier', -1526, 280, -1526, 460, { squadSize: 5, speed: 1.55, scale: 1.40 });
  }

  // --- E. 城内主干道、宣德门广场与护龙河城堤巡城兵队（昼夜巡弋！） ---
  const cityStreetPatrols = [
    [-26.6, 214, -26.6, 400], [26.6, 400, 26.6, 214],
    [-26.6, 540, -26.6, 710], [26.6, 710, 26.6, 540],
    [-26.6, 900, -26.6, 1110], [26.6, 1110, 26.6, 900],
    [-26.6, 1170, -26.6, 1480], [26.6, 1480, 26.6, 1170],
    [-190, 170, -72, 170], [72, 170, 190, 170], // 宣德门准 T 字广场巡城禁军！
    [60, 421.0, 420, 421.0], [500, 421.0, 770, 421.0],
    [-770, 529.0, -480, 529.0], [-400, 529.0, -60, 529.0],
    [469.2, 220, 469.2, 385], [469.2, -700, 469.2, -130], [469.2, -1200, 469.2, -820],
    [-449.0, -700, -449.0, 140], [129.0, -700, 129.0, -560],
    [-794.5, -680, -794.5, 140], [794.5, -680, 794.5, 140],
    [-1373.0, -960, -1373.0, -120], [1373.0, -780, 1373.0, 360],
    [-440, 1546, -80, 1546], [80, 1546, 440, 1546], // 南薰门外护龙河绿堤巡逻兵队！
  ];
  for (const [x0, z0, x1, z1] of cityStreetPatrols) {
    addPatrolSquad('citySoldier', x0, z0, x1, z1, { squadSize: 5, speed: 1.52, scale: 1.38 });
  }

  // --- F. 宫城大内禁军、文武百官与后苑宫娥（严避内金水河 z=112 / x=-214 与后苑瑶池！） ---
  {
    for (const [zs, xAbs] of [[[132, 126, 122], 18], [[40, 32, 24, 16], 24], [[-116, -124], 24]]) {
      for (const gz of zs) for (const side of [-1, 1]) {
        addSentry('imperialGuard', side * xAbs, surfaceYAt(side * xAbs, gz), gz, side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 1.40);
      }
    }
    const palacePatrols = [
      [-120, 126, -30, 126], [30, 126, 120, 126],
      [-310, -90, -40, -90], [40, -90, 205, -90],
      [-86, -120, 86, -120], [-86, -204, 86, -204],
      [-40, -526, 180, -526], [-180, -412, 180, -412],
    ];
    for (const [x0, z0, x1, z1] of palacePatrols) {
      addPatrolSquad('imperialGuard', x0, z0, x1, z1, { squadSize: 5, speed: 1.48, scale: 1.40 });
    }
    // 东轴大庆殿与西轴文德殿上朝文武百官（精准踏过内金水河中央/西轴白玉御桥，远离护栏零嵌壁！）
    for (const seg of [
      { xs: [-2.4, -0.8, 0.8, 2.4], z0: 132, z1: 98, perCol: previewMode ? 4 : 6 },
      { xs: [-12, -5, 5, 12], z0: 42, z1: 18, perCol: previewMode ? 3 : 5 },
      { xs: [-151.6, -150.5, -149.5, -148.4], z0: 132, z1: 96, perCol: previewMode ? 3 : 5 },
      { xs: [-156, -152, -148, -144], z0: 44, z1: 18, perCol: previewMode ? 3 : 5 },
    ]) {
      const len = Math.abs(seg.z1 - seg.z0);
      for (const lx of seg.xs) {
        const goNorth = (Math.round(lx * 10) % 2 === 0);
        const sz0 = goNorth ? seg.z0 : seg.z1;
        const sz1 = goNorth ? seg.z1 : seg.z0;
        for (let k = 0; k < seg.perCol; k++) {
          roleBuckets.courtOfficial.push({
            id: walkerIdSeq++, mode: 'walk', loop: false,
            socialClass: 'official',
            x0: lx, z0: sz0, x1: lx, z1: sz1, len, ux: 0, uz: goNorth ? -1 : 1,
            baseYaw: goNorth ? Math.PI : 0, t: (k + 0.3) / seg.perCol, dir: 1,
            speed: 1.02 / len, scale: 1.32, tint: pickRoleTint('courtOfficial'),
            phase: rng() * TAU, riverSide: 0, riverOffset: 0, carryLantern: k % 2 === 0,
          });
        }
      }
    }
    // 大内后苑与东西六宫宫娥漫步
    const attendantPaths = [
      [-4.0, -522, -4.0, -408], [4.0, -408, 4.0, -522],
      [-92, -398, 120, -398], [120, -402, -92, -402],
      [-96, -206, -96, -110], [-92, -110, -92, -206],
      [92, -370, 92, -110], [96, -110, 96, -370],
    ].filter(([x0, z0, x1, z1]) => isLaneDry(x0, z0, x1, z1, 0.5));
    const attPerPath = previewMode ? 3 : 6;
    for (const [x0, z0, x1, z1] of attendantPaths) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
      for (let a = 0; a < attPerPath; a++) {
        roleBuckets.palaceAttendant.push({
          id: walkerIdSeq++, mode: 'walk', loop: false,
          socialClass: 'lady',
          x0, z0, x1, z1, len, ux, uz, baseYaw: Math.atan2(x1 - x0, z1 - z0),
          t: (a + 0.35) / attPerPath, dir: 1, speed: 1.08 / len, scale: 1.24,
          tint: pickRoleTint('palaceAttendant'), phase: rng() * TAU,
          riverSide: 0, riverOffset: 0, carryLantern: false,
        });
      }
    }
  }

  // 构建 12 类人物 GPU InstancedMesh
  const crowdGroups = [];
  const allWalkers = [];
  const lanternBearers = [];
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let totalPeople = 0;

  // 仅允许空手行进的普通百姓（书生/商贾/仕女/市民）在深夜执竹柄小宫灯，严禁给持枪士兵、挑担货郎、打伞仕女、朝官与宫女配黄球！
  const LANTERN_ELIGIBLE_ROLES = new Set(['scholar', 'merchant', 'lady', 'townsfolk']);

  for (const role of crowdRoles) {
    const list = roleBuckets[role];
    if (!list.length || !crowdGeos[role]) continue;
    totalPeople += list.length;
    const geo = crowdGeos[role].clone();
    let animAttr = null;
    if (!useBrowserMorph) {
      const animArr = new Float32Array(list.length * 4);
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        item._a0 = item.phase;
        item._a1 = item.mode === 'walk' ? 7.6 : 1.75;
        item._a2 = item.mode === 'walk' ? 0.42 : 0.0;
        item._a3 = item.mode === 'walk' ? 0.0 : 1.0;
        animArr[i * 4] = item._a0;
        animArr[i * 4 + 1] = item._a1;
        animArr[i * 4 + 2] = item._a2;
        animArr[i * 4 + 3] = item._a3;
      }
      animAttr = new THREE.InstancedBufferAttribute(animArr, 4);
      animAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aCrowdAnim', animAttr);
    }
    const roleMat = (role === 'parasolLady' || role === 'hawker') ? crowdMatDouble : crowdMat;
    const instCap = useBrowserMorph ? Math.min(list.length, 180) : list.length;
    const inst = new THREE.InstancedMesh(geo, roleMat, instCap);
    inst.name = `bianliang-sculpted-crowd-${role}`;
    inst.frustumCulled = false;
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      tmpColor.setHex(item.tint);
      item._r = tmpColor.r;
      item._g = tmpColor.g;
      item._b = tmpColor.b;
      if (i < instCap) inst.setColorAt(i, tmpColor);
      if (item.mode === 'idle') {
        if (i < instCap) {
          dummy.position.set(item.x, item.y, item.z);
          dummy.rotation.set(0, item.yaw, 0);
          dummy.scale.setScalar(item.scale);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
      } else if (item.isGraph) {
        item.curY = surfaceYAt(item.curX, item.curZ);
        item.curYaw = item.baseYaw;
        allWalkers.push(item);
      } else if (item.isPatrol && item.loopLen > 0) {
        item.curX = THREE.MathUtils.lerp(item.x0, item.x1, item.t) + item.rx * item.laneHalfW;
        item.curZ = THREE.MathUtils.lerp(item.z0, item.z1, item.t) + item.rz * item.laneHalfW;
        item.curY = item.fixedY != null ? item.fixedY : surfaceYAt(item.curX, item.curZ);
        item.curYaw = item.baseYaw;
        allWalkers.push(item);
      } else {
        item.curX = THREE.MathUtils.lerp(item.x0, item.x1, item.t);
        item.curZ = THREE.MathUtils.lerp(item.z0, item.z1, item.t);
        if (item.riverSide) {
          const hw = groundAt.bianRiverHalfWAt ? groundAt.bianRiverHalfWAt(item.curX) : BIANLIANG_SPEC.bianRiverHalfW;
          item.curZ = groundAt.bianRiverCenterZ(item.curX) + item.riverSide * (hw + item.riverOffset);
        }
        item.curY = item.fixedY != null ? item.fixedY : surfaceYAt(item.curX, item.curZ);
        item.curYaw = item.baseYaw;
        allWalkers.push(item);
      }
      if (item.carryLantern && item.mode === 'walk' && LANTERN_ELIGIBLE_ROLES.has(role) && (i % 4 === 0)) {
        lanternBearers.push(item);
      }
    }
    if (inst.instanceColor) {
      inst.instanceColor.setUsage(THREE.DynamicDrawUsage);
      inst.instanceColor.needsUpdate = true;
    }
    const morphDriver = useBrowserMorph ? createInstancedMorphDriver(inst) : null;
    crowdRoot.add(inst);
    crowdGroups.push({ role, mesh: inst, cap: instCap, list, animAttr, morphDriver, accumDt: 0 });
  }

  const handLanternGeo = buildMiniHandLanternGeo();
  const handLanternInst = new THREE.InstancedMesh(handLanternGeo, handLanternMat, Math.max(1, lanternBearers.length));
  handLanternInst.frustumCulled = false;
  handLanternInst.count = 0;
  handLanternInst.visible = false;
  crowdRoot.add(handLanternInst);

  // =========================================================================
  // 2. 《天际线》路网节点图车马系统：宋式彩棚太平马车 + 骏马骑士 + 驮粮毛驴商队
  //    每辆车马/骑手/毛驴按【社会阶层 × 十二时辰】自真实建筑节点出发、经 Dijkstra 路网与路口平滑圆弧转弯、
  //    抵达目标建筑节点小驻后再规划下一趟行程，数学上彻底消除路口瞬移/消失/闪现！
  // =========================================================================
  const carriageList = [];
  const riderList = [];
  const donkeyEntries = [];
  const allVehicles = [];
  let vehicleIdSeq = 1;
  // 独立车马编队随机流 + 初始安全车距校验：彻底解耦车马初始点位与行人数量变化，杜绝同向两车刷在 0.8m 内锁死！
  const fleetRng = createRng(9602026);

  const populateGraphVehicleFleet = ({
    targetCount,
    cruiseSpeed,
    halfLen,
    halfW,
    scaleBase,
    kind,
    palette,
    socialClasses,
    rainbowCount = 0,
    outList,
  }) => {
    const bPool = trafficGraph.getBuildingNodesForType(kind).filter(b => b.district !== 'rainbow');
    if (!bPool.length) return;
    const minSpawnSepSq = (kind === 'carriage' ? 11.5 : 5.5) ** 2;
    let spawned = 0;
    for (let i = 0; i < targetCount; i++) {
      const isRainbow = rainbowCount > 0 && i >= targetCount - rainbowCount;
      const socialClass = socialClasses[i % socialClasses.length];
      const startNode = isRainbow
        ? (i % 2 === 0 ? 'B_HONGQIAO_N' : 'B_HONGQIAO_S')
        : bPool[i % bPool.length].id;
      const trip = trafficGraph.pickNextTrip({
        currentNodeId: startNode,
        socialClass,
        agentType: kind,
        timeState: initDayState,
        rng: fleetRng,
      });
      if (!trip || !trip.poly) continue;
      const maxD = Math.max(4.0, trip.poly.totalLen - 6.0);
      let initDist = fleetRng() * maxD;
      for (let tries = 0; tries < 14; tries++) {
        sampleArcPolyline(trip.poly, initDist, sampleScratch, 0);
        let clear = true;
        for (let vi = 0; vi < allVehicles.length; vi++) {
          const ov = allVehicles[vi];
          const dx = sampleScratch.x - ov.curX;
          const dz = sampleScratch.z - ov.curZ;
          if (dx * dx + dz * dz < minSpawnSepSq) {
            clear = false;
            break;
          }
        }
        if (clear) break;
        initDist = (initDist + 15.7) % maxD;
      }
      sampleArcPolyline(trip.poly, initDist, sampleScratch, 0);
      const entry = {
        id: vehicleIdSeq++,
        kind,
        socialClass,
        isGraph: true,
        currentNodeId: trip.fromId,
        prevNodeId: null,
        targetNodeId: trip.toId,
        poly: trip.poly,
        dist: initDist,
        segIdx: sampleScratch.segIdx,
        dwellTimer: 0,
        stuckTimer: 0,
        ux: sampleScratch.ux,
        uz: sampleScratch.uz,
        yaw: sampleScratch.yaw,
        cruiseSpeed: cruiseSpeed * (0.92 + fleetRng() * 0.16),
        halfLen,
        halfW,
        physR: kind === 'carriage' ? 1.65 : 0.85,
        moving: true,
        curX: sampleScratch.x,
        curZ: sampleScratch.z,
        scale: scaleBase + fleetRng() * 0.08,
        tint: palette[(spawned++) % palette.length],
        phase: fleetRng() * TAU,
        motion: 'lane',
        rate: 6.4,
        gaitAmp: 0.18,
        nodAmp: 0.08,
      };
      outList.push(entry);
      allVehicles.push(entry);
    }
  };

  populateGraphVehicleFleet({
    targetCount: previewMode ? 76 : 148,
    cruiseSpeed: 5.8,
    halfLen: 3.4,
    halfW: 1.15,
    scaleBase: 1.24,
    kind: 'carriage',
    palette: PARASOL_AND_CANOPY_PALETTE,
    socialClasses: ['official', 'merchant', 'official', 'scholar', 'merchant', 'lady'],
    rainbowCount: previewMode ? 2 : 2,
    outList: carriageList,
  });
  populateGraphVehicleFleet({
    targetCount: previewMode ? 56 : 100,
    cruiseSpeed: 7.2,
    halfLen: 1.75,
    halfW: 0.72,
    scaleBase: 1.26,
    kind: 'rider',
    palette: CITIZEN_SILK_PALETTE,
    socialClasses: ['official', 'merchant', 'patrol', 'official', 'merchant'],
    rainbowCount: previewMode ? 2 : 2,
    outList: riderList,
  });
  populateGraphVehicleFleet({
    targetCount: previewMode ? 42 : 72,
    cruiseSpeed: 3.9,
    halfLen: 1.45,
    halfW: 0.62,
    scaleBase: 1.32,
    kind: 'donkey',
    palette: [0xffffff, 0xe4dcd0, 0xc8bfb2],
    socialClasses: ['donkey'],
    rainbowCount: 0,
    outList: donkeyEntries,
  });

  // 初始防重叠分散（沿自身真实路网曲线微移，严禁重叠、严守干爽且首帧自动让开圣驾出巡中央御道！）
  for (let i = 0; i < allVehicles.length; i++) {
    const v = allVehicles[i];
    for (let k = 0; k < 12 && Math.abs(v.curX) < 15.0 && v.curZ >= 365 && v.curZ <= 585; k++) {
      v.dist = (v.dist + 18.0) % Math.max(8.0, v.poly.totalLen);
      sampleArcPolyline(v.poly, v.dist, sampleScratch, 0);
      v.curX = sampleScratch.x; v.curZ = sampleScratch.z;
      v.ux = sampleScratch.ux; v.uz = sampleScratch.uz;
      v.yaw = sampleScratch.yaw; v.segIdx = sampleScratch.segIdx;
    }
  }
  for (let pass = 0; pass < 8; pass++) {
    let anyMoved = false;
    for (let i = 0; i < allVehicles.length; i++) {
      const a = allVehicles[i];
      for (let j = i + 1; j < allVehicles.length; j++) {
        const b = allVehicles[j];
        const minD = a.halfLen + b.halfLen + 3.4;
        const dx = b.curX - a.curX, dz = b.curZ - a.curZ;
        if (dx * dx + dz * dz < minD * minD) {
          b.dist = (b.dist + minD + 5.0) % Math.max(8.0, b.poly.totalLen);
          sampleArcPolyline(b.poly, b.dist, sampleScratch, 0);
          b.curX = sampleScratch.x;
          b.curZ = sampleScratch.z;
          b.ux = sampleScratch.ux;
          b.uz = sampleScratch.uz;
          b.yaw = sampleScratch.yaw;
          b.segIdx = sampleScratch.segIdx;
          anyMoved = true;
        }
      }
    }
    if (!anyMoved) break;
  }

  const makeVehicleInst = (geoSrc, mat, list, name, rate, amp) => {
    const geo = geoSrc.clone();
    const anim = new Float32Array(list.length * 4);
    for (let i = 0; i < list.length; i++) {
      list[i]._a0 = list[i].phase; list[i]._a1 = rate; list[i]._a2 = amp; list[i]._a3 = 1.0;
      anim[i * 4] = list[i]._a0; anim[i * 4 + 1] = rate; anim[i * 4 + 2] = amp; anim[i * 4 + 3] = 1.0;
    }
    const animAttr = new THREE.InstancedBufferAttribute(anim, 4);
    animAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aVehAnim', animAttr);
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < list.length; i++) {
      tmpColor.setHex(list[i].tint);
      list[i]._r = tmpColor.r; list[i]._g = tmpColor.g; list[i]._b = tmpColor.b;
      mesh.setColorAt(i, tmpColor);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.userData._animAttr = animAttr;
    crowdRoot.add(mesh);
    return mesh;
  };
  const carriageMesh = makeVehicleInst(dynAssets.carriage, carriageMat, carriageList, 'bianliang-sculpted-carriages', 9.6, 0.36);
  const riderMesh = makeVehicleInst(dynAssets.rider, riderMat, riderList, 'bianliang-sculpted-riders', 12.6, 0.42);
  let sculptedCarriageBuckets = null;

  // =========================================================================
  // 3. 320+ 三重城头迎风大纛旌旗、十里御街/马行街/大虹桥招展酒幌与金明池水军战旗！
  // =========================================================================
  const bannerSpecs = [];
  for (let bx = -310; bx <= 200; bx += 36) {
    if (Math.abs(bx) < 62) continue;
    bannerSpecs.push({ x: bx, y: BIANLIANG_SPEC.cityGroundY + 14.5, z: 150, yaw: 0.2, scale: 1.80, tint: 0xdda036 });
  }
  for (let bx = -740; bx <= 740; bx += 58) {
    if (Math.abs(bx) < 52) continue;
    bannerSpecs.push({ x: bx, y: BIANLIANG_SPEC.cityGroundY + 16.0, z: 740, yaw: 0.2, scale: 1.88, tint: 0xc93b2c });
  }
  for (let bx = -1320; bx <= 1320; bx += 84) {
    if (Math.abs(bx) < 56 || Math.abs(bx + 760) < 38 || Math.abs(bx - 760) < 38) continue;
    bannerSpecs.push({ x: bx, y: BIANLIANG_SPEC.cityGroundY + 19.0, z: 1520, yaw: 0.2, scale: 2.0, tint: 0xc93b2c });
  }
  for (let bz = 236; bz <= 1465; bz += 42) {
    // 严格避让全部东西向干道/跨河桥/城门交叉口（207宣德横街、412东御路、460州桥、520西御路、740朱雀门、860龙津桥、1140南外城横街），绝不插进车马道！
    if (
      Math.abs(bz - 207) < 26
      || Math.abs(bz - 412) < 28
      || Math.abs(bz - 460) < 48
      || Math.abs(bz - 520) < 28
      || Math.abs(bz - 740) < 42
      || Math.abs(bz - 860) < 38
      || Math.abs(bz - 1140) < 30
    ) continue;
    for (const sx of [-1, 1]) {
      const bx = sx * 29.4;
      if (roadCorridorGuard?.isBlocked(bx, bz, 0.9)) continue;
      bannerSpecs.push({ x: bx, y: BIANLIANG_SPEC.cityGroundY + 0.2, z: bz, yaw: sx > 0 ? Math.PI : 0, scale: 1.32, tint: BANNER_PALETTE[Math.abs(Math.round(bz)) % BANNER_PALETTE.length] });
    }
  }
  // 州桥东市宋韵商业步行长街两侧迎风招展酒幌商旗（严居门廊外沿 z = 612 ± 6.2m，绝不挡中央步行道！）
  for (const bx of [106, 120, 148, 162, 198, 212, 280, 294, 308, 342, 356, 370]) {
    for (const side of [-1, 1]) {
      bannerSpecs.push({
        x: bx,
        y: BIANLIANG_SPEC.cityGroundY + 1.8,
        z: 612 + side * 6.25,
        yaw: side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5,
        scale: 1.08,
        tint: BANNER_PALETTE[(bx + (side > 0 ? 1 : 0)) % BANNER_PALETTE.length],
      });
    }
  }
  // 金明池水军演武场迎风猎猎战旗
  for (let i = 0; i < 10; i++) {
    bannerSpecs.push({ x: -1586 + i * 5.2, y: BIANLIANG_SPEC.cityGroundY + 0.2, z: 462, yaw: 0.15, scale: 1.55, tint: i % 2 === 0 ? 0xc93b2c : 0xdda036 });
  }
  const bGeo = dynAssets.banner.clone();
  const bAnim = new Float32Array(bannerSpecs.length * 4);
  for (let i = 0; i < bannerSpecs.length; i++) {
    const h0 = ((i * 0.6180339887) % 1);
    const h1 = (((i + 7) * 0.7548776662) % 1);
    bAnim[i * 4] = h0 * TAU; bAnim[i * 4 + 1] = 3.6 + h1 * 1.4; bAnim[i * 4 + 2] = 1.0; bAnim[i * 4 + 3] = 0.0;
  }
  bGeo.setAttribute('aBannerAnim', new THREE.InstancedBufferAttribute(bAnim, 4));
  const bannerMesh = new THREE.InstancedMesh(bGeo, bannerMat, bannerSpecs.length);
  bannerMesh.name = 'bianliang-wind-banners';
  bannerMesh.frustumCulled = false;
  for (let i = 0; i < bannerSpecs.length; i++) {
    const bs = bannerSpecs[i];
    dummy.position.set(bs.x, bs.y, bs.z); dummy.rotation.set(0, bs.yaw, 0); dummy.scale.setScalar(bs.scale); dummy.updateMatrix();
    bannerMesh.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(bs.tint); bannerMesh.setColorAt(i, tmpColor);
  }
  bannerMesh.instanceMatrix.needsUpdate = true;
  if (bannerMesh.instanceColor) bannerMesh.instanceColor.needsUpdate = true;
  crowdRoot.add(bannerMesh);

  // =========================================================================
  // 4. 210 只《瑞鹤图》白鹤与飞鸽盘旋宣德门 + 大虹桥 + 艮岳 + 开宝寺铁塔 + 金明池 + 南薰门！
  // =========================================================================
  const birdCount = previewMode ? 110 : 210;
  const birdFlocks = [
    { cx: 0, cz: 150, alt: 54, rMin: 36, rMax: 118, scale: 3.2 },
    { cx: -50, cz: -120, alt: 82, rMin: 80, rMax: 195, scale: 3.2 },
    { cx: 310, cz: -590, alt: 70, rMin: 42, rMax: 118, scale: 2.9 },
    { cx: 620, cz: -1040, alt: 118, rMin: 40, rMax: 115, scale: 3.1 },
    { cx: -1710, cz: 385, alt: 48, rMin: 70, rMax: 165, scale: 2.9 },
    { cx: 1660, cz: 1060, alt: 46, rMin: 45, rMax: 130, scale: 2.9 },
    { cx: 0, cz: 1520, alt: 58, rMin: 55, rMax: 145, scale: 3.0 },
  ];
  const birdData = [];
  for (let b = 0; b < birdCount; b++) {
    const fl = birdFlocks[b % birdFlocks.length];
    birdData.push({
      cx: fl.cx, cz: fl.cz, alt: fl.alt + (rng() - 0.5) * 20,
      radius: fl.rMin + rng() * (fl.rMax - fl.rMin), angle: rng() * TAU,
      angSpeed: (0.14 + rng() * 0.14) * (b % 3 === 0 ? -1 : 1),
      phase: rng() * TAU, scale: fl.scale * (0.88 + rng() * 0.3),
    });
  }
  const pGeo = dynAssets.pigeon.clone();
  const pAnim = new Float32Array(birdCount * 4);
  for (let i = 0; i < birdCount; i++) {
    pAnim[i * 4] = birdData[i].phase; pAnim[i * 4 + 1] = 11.5 + rng() * 3.5; pAnim[i * 4 + 2] = 1.0; pAnim[i * 4 + 3] = 0.0;
  }
  pGeo.setAttribute('aBirdAnim', new THREE.InstancedBufferAttribute(pAnim, 4));
  const birdMesh = new THREE.InstancedMesh(pGeo, craneMat, birdCount);
  birdMesh.name = 'bianliang-ruihe-cranes';
  birdMesh.frustumCulled = false;
  birdMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  crowdRoot.add(birdMesh);

  // =========================================================================
  // 4b. 十五大类活态百兽飞禽游鱼（1,200+ 只！四河/御沟/内金水河/御苑/坊巷/农舍全覆盖！）
  //     锦鲤/绿头野鸭/白鹭/宫苑梅花鹿/芙蓉锦鸡/艮岳灵猿/骏马/毛驴/田园犬/狸猫/公鸡/大白鹅/水牛/野兔！
  // =========================================================================
  const beasts = createWildernessAndLivestockGeometries();
  const dynamicAnimalGroups = [];
  let totalAnimals = 0;

  const isOrbitDry = (cx, cz, rx, rz, pad = 1.5) => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      if (waterGuard.isOnForbiddenWater(cx + Math.cos(a) * rx, cz + Math.sin(a) * rz, pad)) return false;
    }
    return true;
  };
  const spawnAnimalGroup = ({ key, geo, matOpts, entries, tints = [0xffffff] }) => {
    if (!geo || !entries.length) return null;
    // 陆地静态与巡游动物统一经 solidGrounder 自动着地防陷台/防嵌墙（水生锦鲤/野鸭/白鹭除外）
    const isAquatic = Boolean(matOpts?.isAquatic) || key === 'mallard' || key === 'egret' || key === 'koi';
    let cleanEntries = entries;
    if (solidGrounder && !isAquatic) {
      cleanEntries = [];
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (e.motion === 'static') {
          const safe = resolveSolidSpot(e.x, e.z, e.y ?? surfaceYAt(e.x, e.z), { radius: 0.24, maxSearchR: 2.8 });
          if (!safe.ok) continue;
          cleanEntries.push({ ...e, x: safe.x, y: safe.y, z: safe.z });
        } else if (e.motion === 'orbit') {
          let orbitClean = true;
          for (let k = 0; k < 24; k++) {
            const ang = (k / 24) * TAU;
            const ox = e.cx + Math.cos(ang) * e.rx;
            const oz = e.cz + Math.sin(ang) * e.rz;
            if (waterGuard.isOnForbiddenWater(ox, oz, 0.45)) { orbitClean = false; break; }
            const oy = e.useSurfaceY ? surfaceYAt(ox, oz) : (e.useGroundY ? Math.max(surfaceYAt(ox, oz), groundAt.meshGroundAt(ox, oz)) : (e.y ?? surfaceYAt(ox, oz)));
            if (solidGrounder.findSlabSwallowingFeet(ox, oy, oz) || solidGrounder.hitsSolidWall(ox, oy, oz, 0.30)) {
              orbitClean = false;
              break;
            }
          }
          if (!orbitClean) {
            const safe = resolveSolidSpot(e.cx, e.cz, surfaceYAt(e.cx, e.cz), { radius: 0.30, maxSearchR: 3.6 });
            if (!safe.ok) continue;
            cleanEntries.push({ ...e, motion: 'static', x: safe.x, y: safe.y, z: safe.z, yaw: e.angle, gaitAmp: 0 });
          } else {
            cleanEntries.push(e);
          }
        } else {
          cleanEntries.push(e);
        }
      }
    }
    if (!cleanEntries.length) return null;
    totalAnimals += cleanEntries.length;
    const gClone = geo.clone();
    const animArr = new Float32Array(cleanEntries.length * 4);
    for (let i = 0; i < cleanEntries.length; i++) {
      const e = cleanEntries[i];
      e._a0 = e.phase; e._a1 = e.rate ?? 5.5;
      e._a2 = e.gaitAmp ?? 0.16; e._a3 = e.nodAmp ?? 0.08;
      animArr[i * 4] = e._a0; animArr[i * 4 + 1] = e._a1;
      animArr[i * 4 + 2] = e._a2; animArr[i * 4 + 3] = e._a3;
    }
    const animAttr = new THREE.InstancedBufferAttribute(animArr, 4);
    animAttr.setUsage(THREE.DynamicDrawUsage);
    gClone.setAttribute('aAnim', animAttr);
    const mat = createAnimalTSLMaterial(timeUniform, { ...matOpts, roughness: matOpts?.isAquatic ? 0.34 : 0.78 });
    const inst = new THREE.InstancedMesh(gClone, mat, cleanEntries.length);
    inst.name = `bianliang-fauna-${key}`;
    inst.frustumCulled = false;
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < cleanEntries.length; i++) {
      const e = cleanEntries[i];
      tmpColor.setHex(e.tint ?? tints[i % tints.length]);
      e._r = tmpColor.r; e._g = tmpColor.g; e._b = tmpColor.b;
      inst.setColorAt(i, tmpColor);
      if (e.motion === 'static') {
        dummy.position.set(e.x, e.y, e.z); dummy.rotation.set(0, e.yaw, 0); dummy.scale.setScalar(e.scale); dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
    }
    if (inst.instanceColor) {
      inst.instanceColor.setUsage(THREE.DynamicDrawUsage);
      inst.instanceColor.needsUpdate = true;
    }
    inst.userData._animAttr = animAttr;
    crowdRoot.add(inst);
    const grp = { key, mesh: inst, entries: cleanEntries, animAttr };
    dynamicAnimalGroups.push(grp);
    return grp;
  };

  // 1) 红白锦鲤（莲荷双御沟 + 皇城内金水河 + 后苑瑶池 + 延福宫明池 + 艮岳三池 + 西郊金明池 + 铁塔荷湾 + 青楼水巷小河！）
  const koiEntries = [];
  for (let i = 0; i < (previewMode ? 140 : 280); i++) {
    if (i < 75) {
      const side = i % 2 === 0 ? -1 : 1;
      const zCenter = i < 25 ? (210 + (i / 25) * 195) : (i < 50 ? (545 + ((i - 25) / 25) * 265) : (905 + ((i - 50) / 25) * 580));
      koiEntries.push({ motion: 'orbit', cx: side * 11.2, cz: zCenter, rx: 1.0, rz: 4.0, y: 2.88, angle: rng() * TAU, angSpeed: (0.45 + rng() * 0.4) * (i % 2 === 0 ? 1 : -1), scale: 1.75 + rng() * 0.50, phase: rng() * TAU, rate: 5.5, gaitAmp: 0.14, nodAmp: 0.04 });
    } else if (i < 115) {
      // 皇城内金水河 (z = 112) & 青楼水巷小河 (x = 530) 锦鲤群！
      if (i % 2 === 0) {
        koiEntries.push({ motion: 'orbit', cx: -195 + rng() * 365, cz: 112, rx: 4.5, rz: 1.4, y: 3.60, angle: rng() * TAU, angSpeed: 0.48, scale: 1.75, phase: rng() * TAU, rate: 5.5, gaitAmp: 0.15, nodAmp: 0.04 });
      } else {
        koiEntries.push({ motion: 'orbit', cx: 530, cz: -40 + rng() * 520, rx: 2.2, rz: 4.5, y: 2.86, angle: rng() * TAU, angSpeed: -0.45, scale: 1.75, phase: rng() * TAU, rate: 5.5, gaitAmp: 0.15, nodAmp: 0.04 });
      }
    } else {
      const poolList = [
        [-165, -468, 70, 22], [-230, -648, 56, 36], [268, -596, 36, 26], [268, -474, 38, 20], [-1710, 385, 110, 75], [755, -1040, 44, 46],
      ];
      const [px, pz, rxS, rzS] = poolList[i % poolList.length];
      koiEntries.push({ motion: 'orbit', cx: px + (rng() - 0.5) * rxS, cz: pz + (rng() - 0.5) * rzS, rx: 3.2 + rng() * 4.5, rz: 3.2 + rng() * 4.5, y: -0.06, angle: rng() * TAU, angSpeed: (0.35 + rng() * 0.35) * (i % 2 === 0 ? 1 : -1), scale: 1.95 + rng() * 0.55, phase: rng() * TAU, rate: 5.2, gaitAmp: 0.16, nodAmp: 0.04 });
    }
  }
  spawnAnimalGroup({ key: 'koi', geo: beasts.koi, matOpts: { isAquatic: true }, entries: koiEntries, tints: [0xffffff, 0xffd2a6, 0xffb89a, 0xff8c5a] });

  // 2) 绿头野鸭（横贯汴河、蔡河、五丈河、金水河、金明池、琼林苑与艮岳三池！）
  const mallardEntries = [];
  for (let i = 0; i < (previewMode ? 72 : 140); i++) {
    let xBase, zBase;
    const grp = i % 6;
    if (grp === 0 || grp === 1) { xBase = -1100 + rng() * 2950; zBase = groundAt.bianRiverCenterZ(xBase) + (rng() - 0.5) * 26; }
    else if (grp === 2) { xBase = -420 + rng() * 840; zBase = 860 + (rng() - 0.5) * 20; } // 蔡河
    else if (grp === 3) { xBase = -1250 + rng() * 1950; zBase = groundAt.wuzhangNorthCenterZ(xBase) + (rng() - 0.5) * 20; } // 五丈河
    else if (grp === 4) { xBase = -1710 + (rng() - 0.5) * 180; zBase = 385 + (rng() - 0.5) * 120; } // 金明池
    else { xBase = 268 + (rng() - 0.5) * 56; zBase = -596 + (rng() - 0.5) * 130; } // 艮岳三池
    mallardEntries.push({ motion: 'orbit', cx: xBase, cz: zBase, rx: 4.0 + rng() * 5.0, rz: 2.5 + rng() * 3.2, y: 0.04, angle: rng() * TAU, angSpeed: (0.28 + rng() * 0.25) * (i % 2 === 0 ? 1 : -1), scale: 1.65 + rng() * 0.40, phase: rng() * TAU, rate: 3.5, gaitAmp: 0.02, nodAmp: 0.06 });
  }
  spawnAnimalGroup({ key: 'mallard', geo: beasts.mallard, matOpts: { legTopY: 0.05, isBiped: true }, entries: mallardEntries, tints: [0xffffff, 0xe8e2d4] });

  // 3) 涉水白鹭（四河两岸 + 金明池 + 铁塔荷湾 + 艮岳！）
  const egretEntries = [];
  for (let i = 0; i < (previewMode ? 44 : 88); i++) {
    const pick = i % 5;
    let x, z, y;
    if (pick === 0) {
      x = -900 + rng() * 2600;
      const hw = groundAt.bianRiverHalfWAt ? groundAt.bianRiverHalfWAt(x) : 24;
      z = groundAt.bianRiverCenterZ(x) + (i % 2 === 0 ? -1 : 1) * (hw + 0.8);
      y = 2.86;
    } else if (pick === 1) {
      x = -420 + rng() * 840; z = 860 + (i % 2 === 0 ? -19 : 19); y = 2.86;
    } else if (pick === 2) {
      x = -1200 + rng() * 1900; z = groundAt.wuzhangNorthCenterZ(x) + (i % 2 === 0 ? -19 : 19); y = 2.86;
    } else if (pick === 3) {
      const ang = rng() * TAU; x = -1710 + Math.cos(ang) * 144; z = 385 + Math.sin(ang) * 90; y = 0.04;
    } else {
      const ang = rng() * TAU; x = 268 + Math.cos(ang) * 44; z = -596 + Math.sin(ang) * 32; y = 0.04;
    }
    egretEntries.push({ motion: 'static', x, y, z, yaw: rng() * TAU, scale: 1.75 + rng() * 0.35, phase: rng() * TAU, rate: 2.2, gaitAmp: 0.0, nodAmp: 0.14 });
  }
  spawnAnimalGroup({ key: 'egret', geo: beasts.egret, matOpts: { legTopY: 0.55, isBiped: true }, entries: egretEntries });

  // 4) 宫城大内后苑 + 东北艮岳万岁山 + 延福宫 + 琼林苑梅花灵鹿（严格检验轨道 100% 干爽！）
  const deerEntries = [];
  for (let i = 0; i < (previewMode ? 42 : 84); i++) {
    const zone = i % 4;
    for (let tries = 0; tries < 10; tries++) {
      const cx = zone === 0 ? (330 + (rng() - 0.5) * 115) : (zone === 1 ? (-18 + (rng() - 0.5) * 130) : (zone === 2 ? (85 + (rng() - 0.5) * 140) : (-1690 + (rng() - 0.5) * 44)));
      const cz = zone === 0 ? (-580 + (rng() - 0.5) * 210) : (zone === 1 ? (-665 + (rng() - 0.5) * 70) : (zone === 2 ? (-472 + (rng() - 0.5) * 86) : (700 + (rng() - 0.5) * 36)));
      const rx = 4.2 + rng() * 4.5, rz = 3.8 + rng() * 4.0;
      if (!isOrbitDry(cx, cz, rx, rz, 2.5)) continue;
      deerEntries.push({ motion: 'orbit', cx, cz, rx, rz, angle: rng() * TAU, angSpeed: (0.14 + rng() * 0.12) * (i % 2 === 0 ? 1 : -1), scale: 1.48 + rng() * 0.25, phase: rng() * TAU, rate: 4.2, gaitAmp: 0.16, nodAmp: 0.10, useGroundY: true });
      break;
    }
  }
  spawnAnimalGroup({ key: 'deer', geo: beasts.deer, matOpts: { legTopY: 0.56 }, entries: deerEntries, tints: [0xffffff, 0xf2e0c4, 0xdfb88e] });

  // 4b) 艮岳/延福宫/大内后苑「芙蓉锦鸡」与「奇峰灵猿」（还原宋徽宗《艮岳记》万岁山珍禽奇兽！）
  const pheasantEntries = [];
  for (let i = 0; i < (previewMode ? 24 : 48); i++) {
    const zone = i % 3;
    const cx = zone === 0 ? (340 + (rng() - 0.5) * 100) : (zone === 1 ? (-18 + (rng() - 0.5) * 110) : (60 + (rng() - 0.5) * 110));
    const cz = zone === 0 ? (-580 + (rng() - 0.5) * 180) : (zone === 1 ? (-662 + (rng() - 0.5) * 60) : (-475 + (rng() - 0.5) * 70));
    if (!isOrbitDry(cx, cz, 3.0, 3.0, 2.0)) continue;
    pheasantEntries.push({ motion: 'orbit', cx, cz, rx: 2.5 + rng() * 2.5, rz: 2.5 + rng() * 2.5, angle: rng() * TAU, angSpeed: 0.38, scale: 1.65, phase: rng() * TAU, rate: 6.2, gaitAmp: 0.12, nodAmp: 0.10, useGroundY: true });
  }
  spawnAnimalGroup({ key: 'pheasant', geo: beasts.pheasant, matOpts: { legTopY: 0.18, isBiped: true }, entries: pheasantEntries });

  const monkeyEntries = [];
  for (let i = 0; i < (previewMode ? 14 : 28); i++) {
    const x = 355 + (rng() - 0.5) * 90, z = -580 + (rng() - 0.5) * 170;
    if (waterGuard.isOnForbiddenWater(x, z, 2.5)) continue;
    monkeyEntries.push({ motion: 'static', x, y: groundAt.meshGroundAt(x, z), z, yaw: rng() * TAU, scale: 1.55, phase: rng() * TAU, rate: 4.5, gaitAmp: 0.08, nodAmp: 0.14 });
  }
  spawnAnimalGroup({ key: 'monkey', geo: beasts.monkey, matOpts: { legTopY: 0.20 }, entries: monkeyEntries });

  // 5) 驮粮毛驴商队 + 马行街/金明池校场系桩骏马！
  const donkeyGroup = spawnAnimalGroup({ key: 'donkey', geo: beasts.donkey, matOpts: { legTopY: 0.58 }, entries: donkeyEntries, tints: [0xffffff, 0xe4dcd0, 0xc8bfb2] });

  // 全城三座宋式实体马厩 + 东郊驿站马坊静立备鞍骏马（四蹄稳踏干地、零人行道穿模、零腾空奔跑僵姿！）
  const horseEntries = [];
  for (const [hx, hz, hYaw] of [
    // ① 马行街官驿大马厩 (中心 x=506, z=-224，南北向五间马棚槽位 + 围栏拴马桩！)
    [502.5, -234, Math.PI * 0.5], [502.5, -229, Math.PI * 0.5], [502.5, -224, Math.PI * 0.5],
    [502.5, -219, Math.PI * 0.5], [502.5, -214, Math.PI * 0.5],
    [512.0, -230, -Math.PI * 0.45], [512.0, -218, -Math.PI * 0.55],
    // ② 州桥南官马坊 (中心 x=-300, z=636，东西向五间马棚槽位 + 围栏拴马桩！)
    [-310, 632.5, Math.PI], [-305, 632.5, Math.PI], [-300, 632.5, Math.PI],
    [-295, 632.5, Math.PI], [-290, 632.5, Math.PI],
    [-306, 642.0, 0.15], [-294, 642.0, -0.18],
    // ③ 金明池水军校场战马马厩 (中心 x=-1522, z=492，五间军马马棚！)
    [-1526.0, 482, Math.PI * 0.5], [-1526.0, 487, Math.PI * 0.5], [-1526.0, 492, Math.PI * 0.5],
    [-1526.0, 497, Math.PI * 0.5], [-1526.0, 502, Math.PI * 0.5],
    // ④ 东郊大虹桥客栈驿马院 (避开街道！)
    [1568, 926, 0.4], [1574, 926, -0.3], [1746, 1180, -0.8],
  ]) {
    if (waterGuard.isOnForbiddenWater(hx, hz, 2.5)) continue;
    horseEntries.push({
      motion: 'static', x: hx, y: surfaceYAt(hx, hz), z: hz,
      yaw: hYaw, scale: 1.16, phase: rng() * TAU, rate: 2.2, gaitAmp: 0.0, nodAmp: 0.08,
    });
  }
  spawnAnimalGroup({
    key: 'horse',
    geo: dynAssets.saddledStandingHorse || beasts.horse,
    matOpts: { legTopY: 0.65 },
    entries: horseEntries,
    tints: [0xffffff, 0xead8be, 0xbfa282, 0xd8d0c4],
  });

  // 6) 坊巷中华田园犬（半数接入路网节点图沿坊巷/集市步行街自主游走，半数于市井广场嬉戏！）& 夜市狸猫 & 农家公鸡 & 大虹桥白鹅 & 城外水牛 & 野兔！
  const dogEntries = [];
  const dogBuildings = trafficGraph.getBuildingNodesForType('dog').filter(b => b.district !== 'rainbow');
  const totalDogs = previewMode ? 42 : 84;
  const graphDogCount = Math.floor(totalDogs * 0.55);
  for (let i = 0; i < totalDogs; i++) {
    if (i < graphDogCount && dogBuildings.length > 1) {
      const startId = dogBuildings[i % dogBuildings.length].id;
      const trip = trafficGraph.pickNextTrip({
        currentNodeId: startId,
        socialClass: 'dog',
        agentType: 'dog',
        timeState: initDayState,
        rng,
        preferLocalRadius: 380,
      });
      if (trip && trip.poly) {
        const d0 = rng() * Math.max(2.0, trip.poly.totalLen - 3.0);
        sampleArcPolyline(trip.poly, d0, sampleScratch, 0);
        dogEntries.push({
          motion: 'graph',
          socialClass: 'dog',
          currentNodeId: trip.fromId,
          prevNodeId: null,
          targetNodeId: trip.toId,
          poly: trip.poly,
          dist: d0,
          segIdx: sampleScratch.segIdx,
          dwellTimer: 0,
          baseSpeed: 1.48 + rng() * 0.46,
          curX: sampleScratch.x,
          curZ: sampleScratch.z,
          curYaw: sampleScratch.yaw,
          scale: 1.48 + rng() * 0.22,
          phase: rng() * TAU,
          rate: 7.5,
          gaitAmp: 0.15,
          nodAmp: 0.06,
        });
        continue;
      }
    }
    const hub = marketHubs[i % marketHubs.length];
    for (let tries = 0; tries < 6; tries++) {
      const cx = hub.cx + (rng() - 0.5) * hub.rx, cz = hub.cz + (rng() - 0.5) * hub.rz;
      const rx = 2.4 + rng() * 2.8, rz = 2.0 + rng() * 2.4;
      if (!isOrbitDry(cx, cz, rx, rz, 2.5)) continue;
      dogEntries.push({ motion: 'orbit', cx, cz, rx, rz, angle: rng() * TAU, angSpeed: (0.45 + rng() * 0.35) * (i % 2 === 0 ? 1 : -1), scale: 1.48 + rng() * 0.22, phase: rng() * TAU, rate: 7.5, gaitAmp: 0.15, nodAmp: 0.06, useSurfaceY: true });
      break;
    }
  }
  spawnAnimalGroup({ key: 'dog', geo: beasts.dog, matOpts: { legTopY: 0.28 }, entries: dogEntries, tints: [0xffffff, 0xe8d4b0, 0xb88c5c, 0x6c5e54] });

  const catEntries = [];
  for (let i = 0; i < (previewMode ? 32 : 64); i++) {
    const hub = marketHubs[i % marketHubs.length];
    const x = hub.cx + (rng() - 0.5) * hub.rx * 1.2, z = hub.cz + (rng() - 0.5) * hub.rz * 1.2;
    if (waterGuard.isOnForbiddenWater(x, z, 2.5)) continue;
    catEntries.push({ motion: 'static', x, y: surfaceYAt(x, z), z, yaw: rng() * TAU, scale: 1.52, phase: rng() * TAU, rate: 2.5, gaitAmp: 0.0, nodAmp: 0.08 });
  }
  spawnAnimalGroup({ key: 'cat', geo: beasts.cat, matOpts: { legTopY: 0.18 }, entries: catEntries, tints: [0xffffff, 0xf2e4cc, 0xc4b8aa] });

  const chickenEntries = [];
  for (let i = 0; i < (previewMode ? 55 : 110); i++) {
    const zone = i % 4;
    const cx = zone === 0 ? (1580 + rng() * 240) : (zone === 1 ? (-1240 + rng() * 260) : (zone === 2 ? (980 + rng() * 320) : (-340 + rng() * 680)));
    const cz = zone === 0 ? (groundAt.bianRiverCenterZ(cx) + (i % 2 === 0 ? 1 : -1) * (64 + rng() * 75)) : (zone === 1 ? (980 + rng() * 380) : (zone === 2 ? (980 + rng() * 380) : (1665 + rng() * 110)));
    if (!isOrbitDry(cx, cz, 2.4, 2.4, 2.5)) continue;
    chickenEntries.push({ motion: 'orbit', cx, cz, rx: 1.8 + rng() * 2.0, rz: 1.8 + rng() * 2.0, angle: rng() * TAU, angSpeed: 0.52 + rng() * 0.3, scale: 1.55, phase: rng() * TAU, rate: 8.0, gaitAmp: 0.12, nodAmp: 0.14, useGroundY: true });
  }
  spawnAnimalGroup({ key: 'chicken', geo: beasts.chicken, matOpts: { legTopY: 0.14, isBiped: true }, entries: chickenEntries, tints: [0xffffff, 0xf0d6b2, 0xd8a678] });

  const gooseEntries = [];
  for (let i = 0; i < (previewMode ? 44 : 88); i++) {
    let x, z;
    if (i < 54) {
      x = 1555 + rng() * 340;
      const hw = groundAt.bianRiverHalfWAt ? groundAt.bianRiverHalfWAt(x) : 24;
      z = groundAt.bianRiverCenterZ(x) + (i % 2 === 0 ? 1 : -1) * (hw + 16 + rng() * 44);
    } else {
      x = -460 + rng() * 920;
      z = 860 + (i % 2 === 0 ? 1 : -1) * (24 + rng() * 14);
    }
    if (!isOrbitDry(x, z, 3.5, 3.5, 2.5)) continue;
    gooseEntries.push({ motion: 'orbit', cx: x, cz: z, rx: 3.2, rz: 3.2, angle: rng() * TAU, angSpeed: 0.35 + rng() * 0.25, scale: 1.62, phase: rng() * TAU, rate: 5.5, gaitAmp: 0.10, nodAmp: 0.10, useGroundY: true });
  }
  spawnAnimalGroup({ key: 'goose', geo: beasts.goose, matOpts: { legTopY: 0.22, isBiped: true }, entries: gooseEntries });

  const buffaloEntries = [];
  for (let i = 0; i < (previewMode ? 24 : 48); i++) {
    const ang = (i / 48) * TAU;
    const rad = 1840 + rng() * 360;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (!isOrbitDry(x, z, 8, 8, 6.0)) continue;
    buffaloEntries.push({ motion: 'orbit', cx: x, cz: z, rx: 7 + rng() * 8, rz: 6 + rng() * 8, angle: rng() * TAU, angSpeed: 0.08 + rng() * 0.06, scale: 1.58 + rng() * 0.22, phase: rng() * TAU, rate: 3.2, gaitAmp: 0.15, nodAmp: 0.10, useGroundY: true });
  }
  spawnAnimalGroup({ key: 'buffalo', geo: beasts.buffalo, matOpts: { legTopY: 0.65 }, entries: buffaloEntries, tints: [0xffffff, 0xc8ccc8] });

  const hareEntries = [];
  for (let i = 0; i < (previewMode ? 14 : 28); i++) {
    const ang = (i / 28) * TAU + 0.2;
    const rad = 1750 + rng() * 380;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (!isOrbitDry(x, z, 4, 4, 4.0)) continue;
    hareEntries.push({ motion: 'orbit', cx: x, cz: z, rx: 3.5 + rng() * 3.5, rz: 3.5 + rng() * 3.5, angle: rng() * TAU, angSpeed: 0.55 + rng() * 0.3, scale: 1.65, phase: rng() * TAU, rate: 9.0, gaitAmp: 0.18, nodAmp: 0.08, useGroundY: true });
  }
  spawnAnimalGroup({ key: 'hare', geo: beasts.hare, matOpts: { legTopY: 0.16 }, entries: hareEntries });

  // =========================================================================
  // 4c. 浏览器异步接入开源写实 GLB/FBX 生物（WebGPU InstancedMesh Morph + 近景真骨骼 SkinnedMesh LOD！）
  //     - Horse.glb  (15 帧奔跑 Morph) -> 148 辆马车辕马 + 100 名骑士骏马 + 马行街/金明池拴马桩战马
  //     - Stork.glb  (13 帧展翅 Morph) -> 210 只盘旋《瑞鹤图》仙鹤
  //     - Fox.glb    (骨骼烘焙 12 帧 Morph + 近景 38m 实时 SkinnedMesh) -> 84 只坊巷犬狐
  // =========================================================================
  let morphCraneMesh = null;
  let morphCraneDriver = null;
  let carriageHorseMorphMesh = null;
  let carriageHorseMorphDriver = null;
  let carriageCoachmanMesh = null;
  let pendingSculptedCarriageBuckets = null;
  const activateBianliangCarriagesIfReady = () => {
    if (!pendingSculptedCarriageBuckets || !carriageHorseMorphMesh) return;
    sculptedCarriageBuckets = pendingSculptedCarriageBuckets;
    pendingSculptedCarriageBuckets = null;
    carriageMesh.visible = false;
  };
  let riderHorseMorphMesh = null;
  let riderHorseMorphDriver = null;
  let sculptedRiderBuckets = null;
  let riderSaddleSwapped = false;
  const swapRiderMeshToSaddleOnly = () => {
    if (riderSaddleSwapped || !riderHorseMorphMesh || !sculptedRiderBuckets || !dynAssets.riderSaddle) return;
    riderSaddleSwapped = true;
    const oldAnim = riderMesh.userData._animAttr;
    const sadGeo = dynAssets.riderSaddle.clone();
    sadGeo.translate(0, 0.02, 0.02);
    if (oldAnim) sadGeo.setAttribute('aVehAnim', oldAnim);
    const oldGeo = riderMesh.geometry;
    riderMesh.geometry = sadGeo;
    oldGeo?.dispose?.();
  };
  let foxNearLOD = null;
  let foxNearOccupied = null;

  const HORSE_COAT_PALETTE = [0x9e582c, 0x7a3d1c, 0xc9b89c, 0x4b3324, 0xb87644, 0xd8d2c6];

  if (useBrowserMorph) {
    loadRealCreatureAssetPack().then(async pack => {
      if (!pack) return;
      // 1) 210 只盘旋《瑞鹤图》仙鹤 -> 真实 Stork.glb 13 帧扇翅 Morph InstancedMesh！
      if (pack.crane?.geometry) {
        const cMat = createMorphInstancedPBRMaterial({
          bumpMap: crowdPBR.furBump,
          bumpScale: 0.015,
          roughness: 0.60,
          metalness: 0.04,
          vertexColors: true,
          doubleSide: true,
        });
        const craneCap = Math.min(birdCount, 96);
        morphCraneMesh = new THREE.InstancedMesh(pack.crane.geometry.clone(), cMat, craneCap);
        morphCraneMesh.name = 'bianliang-ruihe-cranes-morph';
        morphCraneMesh.frustumCulled = false;
        morphCraneMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        morphCraneDriver = createInstancedMorphDriver(morphCraneMesh);
        await precompileObjectAsync(morphCraneMesh);
        birdMesh.visible = false;
        crowdRoot.add(morphCraneMesh);
      }

      // 2) 真实 Horse.glb 15 帧奔行 Morph InstancedMesh -> 接管全城 148 辆马车辕马 + 100 名骑手战马 + 拴马桩名马！
      if (pack.horse?.geometry) {
        const hMat = createMorphInstancedPBRMaterial({
          bumpMap: crowdPBR.furBump,
          bumpScale: 0.016,
          roughness: 0.56,
          metalness: 0.05,
          vertexColors: true,
        });

        // (a) 148 辆马车辕马
        if (carriageList.length > 0 && dynAssets.carriageBox) {
          const oldAnim = carriageMesh.userData._animAttr;
          const boxGeo = dynAssets.carriageBox.clone();
          if (oldAnim) boxGeo.setAttribute('aVehAnim', oldAnim);
          const oldGeo = carriageMesh.geometry;
          carriageMesh.geometry = boxGeo;
          oldGeo?.dispose?.();

          const cHorseCap = carriageList.length;
          carriageHorseMorphMesh = new THREE.InstancedMesh(pack.horse.geometry.clone(), hMat, cHorseCap);
          carriageHorseMorphMesh.name = 'bianliang-carriage-horses-morph';
          carriageHorseMorphMesh.frustumCulled = false;
          carriageHorseMorphMesh.receiveShadow = true;
          carriageHorseMorphMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          for (let i = 0; i < carriageList.length; i++) {
            tmpColor.setHex(HORSE_COAT_PALETTE[i % HORSE_COAT_PALETTE.length]);
            carriageList[i]._hr = tmpColor.r; carriageList[i]._hg = tmpColor.g; carriageList[i]._hb = tmpColor.b;
            carriageHorseMorphMesh.setColorAt(i, tmpColor);
          }
          if (carriageHorseMorphMesh.instanceColor) {
            carriageHorseMorphMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
            carriageHorseMorphMesh.instanceColor.needsUpdate = true;
          }
          carriageHorseMorphDriver = createInstancedMorphDriver(carriageHorseMorphMesh);
          await precompileObjectAsync(carriageHorseMorphMesh);
          crowdRoot.add(carriageHorseMorphMesh);
          // 1:1 配套宋代坐姿马车夫 + 双股牛皮缰绳 + 竹鞭（彻底根除全城空马车奔跑！）
          if (dynAssets.carriageCoachman && !carriageCoachmanMesh) {
            const cmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.04 });
            carriageCoachmanMesh = new THREE.InstancedMesh(dynAssets.carriageCoachman.clone(), cmMat, cHorseCap);
            carriageCoachmanMesh.name = 'bianliang-carriage-coachmen';
            carriageCoachmanMesh.frustumCulled = false;
            carriageCoachmanMesh.receiveShadow = true;
            carriageCoachmanMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            carriageCoachmanMesh.count = 0;
            carriageCoachmanMesh.visible = false;
            crowdRoot.add(carriageCoachmanMesh);
          }
          activateBianliangCarriagesIfReady();
        }

        // (b) 100 名驰骋骑士战马（按 Horse.glb 全帧抬蹄归一化后真实背高严密落鞍 +0.02m，紧贴马背零悬空零陷背！）
        if (riderList.length > 0 && dynAssets.riderTop) {
          const oldAnim = riderMesh.userData._animAttr;
          const topGeo = dynAssets.riderTop.clone();
          topGeo.translate(0, 0.02, 0.02);
          if (oldAnim) topGeo.setAttribute('aVehAnim', oldAnim);
          const oldGeo = riderMesh.geometry;
          riderMesh.geometry = topGeo;
          oldGeo?.dispose?.();

          const rHorseCap = Math.min(riderList.length, 80);
          riderHorseMorphMesh = new THREE.InstancedMesh(pack.horse.geometry.clone(), hMat, rHorseCap);
          riderHorseMorphMesh.name = 'bianliang-rider-horses-morph';
          riderHorseMorphMesh.frustumCulled = false;
          riderHorseMorphMesh.receiveShadow = true;
          riderHorseMorphMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          for (let i = 0; i < riderList.length; i++) {
            tmpColor.setHex(HORSE_COAT_PALETTE[(i + 2) % HORSE_COAT_PALETTE.length]);
            riderList[i]._hr = tmpColor.r; riderList[i]._hg = tmpColor.g; riderList[i]._hb = tmpColor.b;
            if (i < rHorseCap) riderHorseMorphMesh.setColorAt(i, tmpColor);
          }
          if (riderHorseMorphMesh.instanceColor) {
            riderHorseMorphMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
            riderHorseMorphMesh.instanceColor.needsUpdate = true;
          }
          riderHorseMorphDriver = createInstancedMorphDriver(riderHorseMorphMesh);
          crowdRoot.add(riderHorseMorphMesh);
          swapRiderMeshToSaddleOnly();
        }

        // (c) 马厩静立备鞍骏马保留四蹄稳踏地面的 saddledStandingHorse（绝不替换为腾空奔跑姿 Horse.glb！）

        // (d) 72 匹驮粮毛驴商队 -> 升级为 Horse.glb 派生写实长耳四蹄着地 Morph 毛驴 + 严密贴背双侧竹编驮篓（彻底告别低模灰肉肠与浮空大蛋！）
        if (donkeyGroup && pack.donkey?.geometry) {
          const DONKEY_COAT_PALETTE = [0x8c877f, 0x7a756e, 0x9b948a, 0x6f6b65, 0xa59d91];
          const dCap = Math.min(donkeyEntries.length, 64);
          const dInst = new THREE.InstancedMesh(pack.donkey.geometry.clone(), hMat, dCap);
          dInst.name = 'bianliang-fauna-donkey-morph';
          dInst.frustumCulled = false;
          dInst.receiveShadow = true;
          dInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          for (let i = 0; i < donkeyEntries.length; i++) {
            tmpColor.setHex(DONKEY_COAT_PALETTE[i % DONKEY_COAT_PALETTE.length]);
            donkeyEntries[i]._r = tmpColor.r;
            donkeyEntries[i]._g = tmpColor.g;
            donkeyEntries[i]._b = tmpColor.b;
            if (i < dCap) dInst.setColorAt(i, tmpColor);
          }
          if (dInst.instanceColor) {
            dInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
            dInst.instanceColor.needsUpdate = true;
          }
          const dDriver = createInstancedMorphDriver(dInst);
          donkeyGroup.mesh.visible = false;
          donkeyGroup.mesh = dInst;
          donkeyGroup.animAttr = null;
          donkeyGroup.morphDriver = dDriver;
          donkeyGroup.scaleMul = 0.78;
          crowdRoot.add(dInst);

          if (dynAssets.donkeyPack) {
            const pMat = new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.86,
              metalness: 0.02,
            });
            const pInst = new THREE.InstancedMesh(dynAssets.donkeyPack.clone(), pMat, dCap);
            pInst.name = 'bianliang-donkey-panniers';
            pInst.frustumCulled = false;
            pInst.receiveShadow = true;
            pInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            donkeyGroup.packMesh = pInst;
            crowdRoot.add(pInst);
          }
        }
      }

      // 3) 真实骨骼动画 中华田园犬·大黄 (song-dog-dahuang.glb，兜底 Fox.glb) -> 远中景 12 帧 Morph InstancedMesh + 近景 40m 实时 SkinnedMesh LOD！
      const dogAsset = pack.dog?.geometry ? pack.dog : pack.fox;
      const isRealDahuang = Boolean(pack.dog?.geometry);
      if (dogAsset?.geometry) {
        const dogGrp = dynamicAnimalGroups.find(g => g.key === 'dog');
        if (dogGrp) {
          const DOG_COAT_TINTS = isRealDahuang
            ? [0xffffff, 0xffffff, 0xffffff, 0xfff0d4, 0xd8a272, 0x9c8e80]
            : [0xffffff];
          const fMat = createMorphInstancedPBRMaterial({
            textureMap: dogAsset.textureMap || null,
            normalMap: dogAsset.normalMap || null,
            normalScale: 0.65,
            roughnessMap: dogAsset.roughnessMap || null,
            bumpMap: dogAsset.normalMap ? null : crowdPBR.furBump,
            bumpScale: 0.012,
            roughness: isRealDahuang ? 0.80 : 0.68,
            metalness: 0.02,
            vertexColors: !dogAsset.textureMap,
          });
          const dogCap = Math.min(dogGrp.entries.length, 48);
          const fInst = new THREE.InstancedMesh(dogAsset.geometry.clone(), fMat, dogCap);
          fInst.name = 'bianliang-fauna-dog-morph';
          fInst.frustumCulled = false;
          fInst.receiveShadow = true;
          fInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          for (let i = 0; i < dogGrp.entries.length; i++) {
            const hex = DOG_COAT_TINTS[i % DOG_COAT_TINTS.length];
            dogGrp.entries[i]._tintHex = hex;
            tmpColor.setHex(hex);
            dogGrp.entries[i]._r = tmpColor.r;
            dogGrp.entries[i]._g = tmpColor.g;
            dogGrp.entries[i]._b = tmpColor.b;
            if (i < dogCap) fInst.setColorAt(i, tmpColor);
          }
          if (fInst.instanceColor) {
            fInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
            fInst.instanceColor.needsUpdate = true;
          }
          const fDriver = createInstancedMorphDriver(fInst);
          fInst.count = 0;
          fInst.visible = false;
          dogGrp.mesh.visible = false;
          dogGrp.mesh = fInst;
          dogGrp.animAttr = null;
          dogGrp.morphDriver = fDriver;
          dogGrp.morphSpeedMul = isRealDahuang ? 1.12 : 1.25;
          dogGrp.scaleMul = isRealDahuang ? 0.68 : 0.85;
          crowdRoot.add(fInst);

          // 近景高精度真骨骼大黄池改为首次靠近 <= 26m 时按需懒创建（最多 4 槽），消除 T=+10s 瞬间克隆 10 套 15k 骨骼模型卡顿！
          if (dogAsset.sourceScene && dogAsset.clip) {
            dogPackAsset = dogAsset;
          }
        }
      }
    });
  }

  // =========================================================================
  // =========================================================================
  // 4c-2. 浏览器异步接入 6 套 Blender 5.2 不同形制北宋精雕马车 GLB（木构卷棚厢车 / 青漆鎏金敞轩车 /
  //       黑漆鎏金紫帷油壁车 / 朱漆攒尖亭顶敞车 / 双轮木栏商运大车 / 市井卷棚客车），
  //       按社会阶层混编分配 + GPU TSL 双轮物理滚转 + 匹配真实奔跑 Horse.glb 辕马！
  // =========================================================================
  const CARRIAGE_STYLE_ORDER = [
    'carriage-wood-cabin',
    'carriage-noble-pavilion',
    'carriage-lacquer-noble',
    'carriage-vermilion-canopy',
    'carriage-freight-cart',
    'carriage-folk-covered',
  ];
  if (useBrowserMorph && carriageList.length > 0) {
    loadRealSongCarriagePack().then(async cPack => {
      if (!cPack) return;
      const avail = CARRIAGE_STYLE_ORDER.filter(id => cPack[id]?.geometry);
      if (!avail.length) return;

      const pickStyleFor = (vc, idx) => {
        // 确保全城 6 种不同形制宋代马车全部登场，同时兼顾社会阶层匹配！
        if (idx < avail.length) return avail[idx];
        const cls = vc.socialClass || 'merchant';
        if (cls === 'official') {
          const pool = ['carriage-vermilion-canopy', 'carriage-noble-pavilion', 'carriage-lacquer-noble'].filter(id => cPack[id]);
          if (pool.length) return pool[idx % pool.length];
        }
        if (cls === 'lady') {
          const pool = ['carriage-lacquer-noble', 'carriage-noble-pavilion', 'carriage-wood-cabin'].filter(id => cPack[id]);
          if (pool.length) return pool[idx % pool.length];
        }
        if (cls === 'porter') {
          const pool = ['carriage-freight-cart', 'carriage-folk-covered'].filter(id => cPack[id]);
          if (pool.length) return pool[idx % pool.length];
        }
        return avail[idx % avail.length];
      };

      const styleGroups = new Map(avail.map(id => [id, []]));
      for (let i = 0; i < carriageList.length; i++) {
        const sid = pickStyleFor(carriageList[i], i);
        styleGroups.get(sid).push(carriageList[i]);
      }

      // 按 6 款 Blender 宋式马车前辕踏板与车厢敞口实测定位车夫座（严避马臀 z>0.95 且高出前栏板清晰可见！）
      const BL_COACHMAN_SEAT = {
        'carriage-wood-cabin':       [0.64, 0.98],
        'carriage-noble-pavilion':   [0.34, 0.98],
        'carriage-lacquer-noble':    [0.62, 0.98],
        'carriage-vermilion-canopy': [0.46, 1.00],
        'carriage-freight-cart':     [0.64, 0.96],
        'carriage-folk-covered':     [0.64, 0.94],
      };
      const buckets = [];
      for (const [sid, subList] of styleGroups.entries()) {
        if (!subList.length) continue;
        const cEntry = cPack[sid];
        const [seatZ, seatY] = BL_COACHMAN_SEAT[sid] || [0.88, 0.74];
        const cap = Math.max(1, subList.length);
        const geo = cEntry.geometry.clone();
        const animArr = new Float32Array(cap * 4);
        for (let i = 0; i < subList.length; i++) {
          const vc = subList[i];
          vc._horseOffZ = cEntry.horseOffsetZ ?? 1.85;
          vc._seatZ = seatZ;
          vc._seatY = seatY;
          vc._wheelR = cEntry.wheelRadius ?? 0.62;
          animArr[i * 4] = vc._a0 ?? vc.phase;
          animArr[i * 4 + 1] = vc._a1 ?? 9.6;
          animArr[i * 4 + 2] = vc._a2 ?? 0.36;
          animArr[i * 4 + 3] = vc.wheelAngle ?? vc.phase;
        }
        const animAttr = new THREE.InstancedBufferAttribute(animArr, 4);
        animAttr.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aVehAnim', animAttr);

        const cMat = createSongCarriagePBRMaterial(cEntry.srcMaterial, {
          timeUniform,
          isInstanced: true,
          hasTintZone: cEntry.hasTintZone,
          tintStrength: sid === 'carriage-lacquer-noble' ? 0.82 : 0.72,
          wheelCenterY: cEntry.wheelCenterY,
          wheelCenterZ: cEntry.wheelCenterZ,
          wheelRadius: cEntry.wheelRadius,
          wheelMinX: cEntry.wheelMinX,
          carriageKey: sid,
        });
        const inst = new THREE.InstancedMesh(geo, cMat, cap);
        inst.name = `bianliang-blender-${sid}`;
        inst.frustumCulled = false;
        inst.receiveShadow = true;
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < subList.length; i++) {
          tmpColor.setRGB(subList[i]._r ?? 1, subList[i]._g ?? 1, subList[i]._b ?? 1);
          inst.setColorAt(i, tmpColor);
        }
        if (inst.instanceColor) {
          inst.instanceColor.setUsage(THREE.DynamicDrawUsage);
          inst.instanceColor.needsUpdate = true;
        }
        inst.userData._animAttr = animAttr;
        inst.count = 0;
        inst.visible = false;
        await precompileObjectAsync(inst);
        crowdRoot.add(inst);
        buckets.push({ id: sid, list: subList, mesh: inst, scaleMul: 0.96 });
      }
      if (buckets.length > 0) {
        pendingSculptedCarriageBuckets = buckets;
        activateBianliangCarriagesIfReady();
      }
    });
  }

  // =========================================================================
  // 4d. 浏览器异步接入 25 套 100% 雕刻骨骼北宋人物 .glb + 跨角色基础模型复用 + 实时程序化参数微雕！
  // =========================================================================
  const ROLE_TO_HUMAN_ARCHETYPE = {
    scholar: {
      split: [
        { id: 'song-scholar',       scaleMul: 0.78, tintStrength: 0.86 },
        { id: 'song-scholar-white', scaleMul: 0.78, tintStrength: 0.86 },
        { id: 'song-merchant',      scaleMul: 0.78, tintStrength: 0.82 },
        { id: 'song-monk',          scaleMul: 0.78, tintStrength: 0.60 },
      ],
    },
    merchant: {
      split: [
        { id: 'song-merchant',      scaleMul: 0.78, tintStrength: 0.76 },
        { id: 'song-commoner',      scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-scholar',       scaleMul: 0.78, tintStrength: 0.84 },
      ],
    },
    lady: {
      split: [
        { id: 'song-lady',          scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady-celadon',  scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady-plum',     scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady-cyan',     scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady-ivory',    scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-woman',         scaleMul: 0.78, tintStrength: 0.84 },
      ],
    },
    parasolLady: {
      split: [
        { id: 'song-lady-cloak',    scaleMul: 0.78, tintStrength: 0.82 },
        { id: 'song-lady-plum',     scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady-cyan',     scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady',          scaleMul: 0.78, tintStrength: 0.84 },
      ],
    },
    palaceAttendant: {
      split: [
        { id: 'song-lady',          scaleMul: 0.77, tintStrength: 0.86 },
        { id: 'song-lady-ivory',    scaleMul: 0.77, tintStrength: 0.84 },
        { id: 'song-lady-celadon',  scaleMul: 0.77, tintStrength: 0.84 },
        { id: 'song-woman',         scaleMul: 0.77, tintStrength: 0.84 },
      ],
    },
    imperialGuard: { id: 'song-guard',    scaleMul: 0.78, tintStrength: 0.88 },
    citySoldier: {
      split: [
        { id: 'song-patrol',        scaleMul: 0.78, tintStrength: 0.88 },
        { id: 'song-patrol',        scaleMul: 0.78, tintStrength: 0.88 },
        { id: 'song-guard',         scaleMul: 0.77, tintStrength: 0.84 },
      ],
    },
    courtOfficial: { id: 'song-official', scaleMul: 0.78, tintStrength: 0.90 },
    townsfolk: {
      split: [
        { id: 'song-woman',         scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-woman-tan',     scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-peasant-woman', scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-elder-woman',   scaleMul: 0.78, tintStrength: 0.74 },
        { id: 'song-elder-matron',  scaleMul: 0.78, tintStrength: 0.74 },
        { id: 'song-commoner',      scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-laborer',       scaleMul: 0.78, tintStrength: 0.80 },
      ],
    },
    porter: {
      split: [
        { id: 'song-porter',        scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-commoner',      scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-laborer',       scaleMul: 0.78, tintStrength: 0.80 },
      ],
    },
    hawker: {
      split: [
        { id: 'song-porter',        scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-peasant-woman', scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-woman-tan',     scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-merchant',      scaleMul: 0.78, tintStrength: 0.76 },
      ],
    },
    child: {
      split: [
        { id: 'song-boy',           scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-boy-toddler',   scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-girl',          scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-kid-straw',     scaleMul: 0.78, tintStrength: 0.82 },
      ],
    },
  };
  const HUMAN_NEAR_LOD_BUDGET = {
    'song-official':      3,
    'song-guard':         4,
    'song-patrol':        3,
    'song-scholar':       3,
    'song-scholar-white': 2,
    'song-monk':          2,
    'song-merchant':      3,
    'song-commoner':      2,
    'song-laborer':       2,
    'song-porter':        2,
    'song-lady':          2,
    'song-lady-cloak':    2,
    'song-lady-ivory':    2,
    'song-lady-plum':     2,
    'song-lady-cyan':     2,
    'song-lady-celadon':  2,
    'song-woman':         2,
    'song-woman-tan':     2,
    'song-peasant-woman': 2,
    'song-elder-woman':   2,
    'song-elder-matron':  2,
    'song-boy':           2,
    'song-boy-toddler':   2,
    'song-girl':          2,
    'song-kid-straw':     2,
  };
  const HUMAN_NEAR_R2 = 24 * 24;
  const MAX_BL_SKINNED_HUMANS = 12;
  let humanNearPools = null;
  let humanPackRef = null;
  let dogPackAsset = null;
  const humanNearCands = Object.fromEntries(Object.keys(HUMAN_NEAR_LOD_BUDGET).map(k => [k, []]));
  const globalBlHumanCands = [];
  const humanNearOccupied = new Set();

  if (useBrowserMorph) {
    loadRealSongHumanPack().then(async humanPack => {
      if (!humanPack) return;
      const sharedMorphMats = new Map();
      const getMorphMat = (archId, tintStrength, srcMat) => {
        const matKey = `${archId}_${tintStrength.toFixed(2)}`;
        let hMat = sharedMorphMats.get(matKey);
        if (!hMat) {
          hMat = createSongHumanPBRMaterial(srcMat, {
            isInstancedMorph: true,
            tintStrength,
            archetypeKey: archId,
          });
          sharedMorphMats.set(matKey, hMat);
        }
        return hMat;
      };
      const buildMorphInst = async (roleLabel, origRole, spec, listSlice, capSlice) => {
        const entry = humanPack[spec.id];
        if (!entry?.geometry) return null;
        const hMat = getMorphMat(spec.id, spec.tintStrength, entry.srcMaterial);
        const hInst = new THREE.InstancedMesh(entry.geometry.clone(), hMat, Math.max(1, capSlice));
        hInst.name = `bianliang-blender-human-${roleLabel}`;
        hInst.frustumCulled = false;
        hInst.receiveShadow = true;
        hInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < listSlice.length; i++) {
          const it = listSlice[i];
          const dna = computeCitizenParametricDNA((it.id || i + 1) + spec.id.length * 97, origRole, spec.id);
          it._dna = dna;
          it.tint = dna.primaryTint;
          tmpColor.setHex(dna.primaryTint);
          it._r = tmpColor.r; it._g = tmpColor.g; it._b = tmpColor.b;
          if (i < capSlice) hInst.setColorAt(i, tmpColor);
        }
        if (hInst.instanceColor) {
          hInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
          hInst.instanceColor.needsUpdate = true;
        }
        const hDriver = createInstancedMorphDriver(hInst);
        hInst.count = 0;
        hInst.visible = false;
        await precompileObjectAsync(hInst);
        crowdRoot.add(hInst);
        const speedMul =
          (spec.id === 'song-lady' || spec.id === 'song-lady-cloak' || spec.id === 'song-elder-woman' || spec.id === 'song-monk') ? 0.88
            : (spec.id === 'song-boy' || spec.id === 'song-girl' || spec.id === 'song-kid-straw') ? 1.15
              : (spec.id === 'song-guard' || spec.id === 'song-patrol') ? 1.06 : 0.98;
        return { hInst, hDriver, speedMul };
      };

      const origLen = crowdGroups.length;
      for (let g = 0; g < origLen; g++) {
        const grp = crowdGroups[g];
        const origRole = grp.role;
        const cfg = ROLE_TO_HUMAN_ARCHETYPE[origRole];
        if (!cfg) continue;

        if (cfg.split) {
          const validSplits = cfg.split.filter(s => humanPack[s.id]?.geometry);
          if (!validSplits.length) continue;
          const buckets = validSplits.map(() => []);
          for (let i = 0; i < grp.list.length; i++) {
            buckets[i % validSplits.length].push(grp.list[i]);
          }
          grp.mesh.visible = false;
          for (let si = 0; si < validSplits.length; si++) {
            const spec = validSplits[si];
            const subList = buckets[si];
            if (!subList.length) continue;
            const subCap = Math.max(1, Math.min(grp.cap, subList.length));
            const built = await buildMorphInst(`${origRole}-${spec.id}-${si}`, origRole, spec, subList, subCap);
            if (!built) continue;
            if (si === 0) {
              grp.list = subList;
              grp.cap = subCap;
              grp.mesh = built.hInst;
              grp.animAttr = null;
              grp.morphDriver = built.hDriver;
              grp.scaleMul = spec.scaleMul;
              grp.archetypeId = spec.id;
              grp.tintStrength = spec.tintStrength;
              grp.morphSpeedMul = built.speedMul;
            } else {
              crowdGroups.push({
                role: `${origRole}_${spec.id}_${si}`,
                mesh: built.hInst,
                cap: subCap,
                list: subList,
                animAttr: null,
                morphDriver: built.hDriver,
                accumDt: 0,
                scaleMul: spec.scaleMul,
                archetypeId: spec.id,
                tintStrength: spec.tintStrength,
                morphSpeedMul: built.speedMul,
              });
            }
          }
          continue;
        }

        const built = await buildMorphInst(origRole, origRole, cfg, grp.list, grp.cap);
        if (!built) continue;
        grp.mesh.visible = false;
        grp.mesh = built.hInst;
        grp.animAttr = null;
        grp.morphDriver = built.hDriver;
        grp.scaleMul = cfg.scaleMul;
        grp.archetypeId = cfg.id;
        grp.tintStrength = cfg.tintStrength;
        grp.morphSpeedMul = built.speedMul;
      }

      // 25 套近景真骨骼池改为首次靠近 <= 24m 时按需懒创建（每帧最多建 1 组），彻底根除加载完瞬间克隆百余骨骼触发 Windows GPU 冻屏！
      humanPackRef = humanPack;
      humanNearPools = {};

      // 将全城所有骑马骑士从旧程序化木偶（riderTop）无缝升级为 5 类 Blender 精雕骨骼跨鞍北宋骑士（禁军骑将/巡城马卒/朝服骑官/策马书生/行商骑客）！
      if (riderList.length > 0) {
        const RIDER_ARCHS = [
          { id: 'song-guard',    tintStrength: 0.72 },
          { id: 'song-patrol',   tintStrength: 0.80 },
          { id: 'song-official', tintStrength: 0.86 },
          { id: 'song-scholar',  tintStrength: 0.84 },
          { id: 'song-merchant', tintStrength: 0.78 },
        ].filter(spec => humanPack[spec.id]?.sourceScene);
        if (RIDER_ARCHS.length > 0) {
          const rBuckets = [];
          const byArch = RIDER_ARCHS.map(() => []);
          for (let i = 0; i < riderList.length; i++) {
            byArch[i % RIDER_ARCHS.length].push(riderList[i]);
          }
          for (let ai = 0; ai < RIDER_ARCHS.length; ai++) {
            const spec = RIDER_ARCHS[ai];
            const subList = byArch[ai];
            if (!subList.length) continue;
            const entry = humanPack[spec.id];
            const riderGeo = buildSeatedRiderGeometryFromHuman(entry, { saddleY: 1.42, saddleZ: 0.02, scale: 0.85 });
            if (!riderGeo) continue;
            const rMat = createSongHumanPBRMaterial(entry.srcMaterial, {
              isStaticInstanced: true,
              tintStrength: spec.tintStrength,
              archetypeKey: spec.id,
            });
            const rCap = Math.min(subList.length, 28);
            const rInst = new THREE.InstancedMesh(riderGeo, rMat, Math.max(1, rCap));
            rInst.name = `bianliang-sculpted-rider-${spec.id}`;
            rInst.frustumCulled = false;
            rInst.receiveShadow = true;
            rInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            for (let j = 0; j < subList.length; j++) {
              const vc = subList[j];
              tmpColor.setHex(vc.tint ?? 0xffffff);
              vc._r = tmpColor.r; vc._g = tmpColor.g; vc._b = tmpColor.b;
              if (j < rCap) rInst.setColorAt(j, tmpColor);
            }
            if (rInst.instanceColor) {
              rInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
              rInst.instanceColor.needsUpdate = true;
            }
            rInst.count = 0;
            rInst.visible = false;
            crowdRoot.add(rInst);
            rBuckets.push({ id: spec.id, list: subList, mesh: rInst });
          }
          if (rBuckets.length > 0) {
            sculptedRiderBuckets = rBuckets;
            swapRiderMeshToSaddleOnly();
          }
        }
      }
    });
  }

  const mPos = new THREE.Vector3();
  const mQuat = new THREE.Quaternion();
  const mScale = new THREE.Vector3();
  const mMat = new THREE.Matrix4();
  const mEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const pedGrid = new Map();
  const pedCellPool = [];
  let pedPoolUsed = 0;
  const PED_CELL = 2.4;

  const staticPersonIndex = createStaticPersonGrid(crowdGroups, 3.0);
  const resolveHeroActorCollision = (x, y, z, heroRadius = 0.34) => resolveBianliangCrowdHeroCollision({
    x, y, z, heroRadius, staticPersonIndex, pedGrid, pedCell: PED_CELL, vehGrid, vehCell: VEH_CELL, surfaceYAt,
  });

  const vehGrid = new Map();
  const vehCellPool = [];
  let vehPoolUsed = 0;
  const VEH_CELL = 16.0;
  const activeClosedGates = [];
  let updateFrameTick = 0;
  let lastIdleCullX = 1e9;
  let lastIdleCullZ = 1e9;
  const CROWD_DRAW_R2 = useBrowserMorph ? (220 * 220) : (620 * 620);
  const CROWD_RENDER_R2 = useBrowserMorph ? (128 * 128) : (240 * 240);
  const VEHICLE_DRAW_R2 = 200 * 200;
  const CRANE_DRAW_R2 = 420 * 420;
  const ANIMAL_DRAW_R2 = useBrowserMorph ? (115 * 115) : (220 * 220);
  const sampleMeshY = groundAt.meshGroundAt ?? groundAt;

  // 零分配直写平面 Y 轴旋转缩放矩阵到 InstancedMesh 底层 Float32Array（比 Euler->Quat->compose 快 6 倍！）
  const markBufRange = (attr, count, itemSize) => {
    if (!attr || count <= 0) return;
    if (typeof attr.clearUpdateRanges === 'function') {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, count * itemSize);
    }
    attr.needsUpdate = true;
  };
  const writeFlatMatrix = (arr, index, x, y, z, yaw, sx, sy = sx, sz = sx) => {
    const o = index * 16;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    arr[o] = c * sx; arr[o + 1] = 0;  arr[o + 2] = -s * sx; arr[o + 3] = 0;
    arr[o + 4] = 0;  arr[o + 5] = sy; arr[o + 6] = 0;       arr[o + 7] = 0;
    arr[o + 8] = s * sz; arr[o + 9] = 0;  arr[o + 10] = c * sz; arr[o + 11] = 0;
    arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z;      arr[o + 15] = 1;
  };

  const rebuildPedGrid = () => {
    pedGrid.clear();
    pedPoolUsed = 0;
    for (let i = 0; i < allWalkers.length; i++) {
      const p = allWalkers[i];
      if (p.fixedY != null || p._hiddenFar) continue;
      const key = ((Math.floor(p.curX / PED_CELL) + 2048) << 12) | (Math.floor(p.curZ / PED_CELL) + 2048);
      let cell = pedGrid.get(key);
      if (!cell) {
        cell = pedPoolUsed < pedCellPool.length ? pedCellPool[pedPoolUsed++] : (pedCellPool[pedPoolUsed++] = []);
        cell.length = 0;
        pedGrid.set(key, cell);
      }
      cell.push(p);
    }
  };

  const rebuildVehGrid = () => {
    vehGrid.clear();
    vehPoolUsed = 0;
    for (let i = 0; i < allVehicles.length; i++) {
      const v = allVehicles[i];
      const key = ((Math.floor(v.curX / VEH_CELL) + 512) << 10) | (Math.floor(v.curZ / VEH_CELL) + 512);
      let cell = vehGrid.get(key);
      if (!cell) {
        cell = vehPoolUsed < vehCellPool.length ? vehCellPool[vehPoolUsed++] : (vehCellPool[vehPoolUsed++] = []);
        cell.length = 0;
        vehGrid.set(key, cell);
      }
      cell.push(v);
    }
  };

  // 闭门阻拦校验：仅扫描当前帧已闭合城门（白昼极少、入夜精准拦截，零 O(N*36) 浪费！）
  const isPointInClosedGate = (x, z, extraPad = 2.0) => {
    const n = activeClosedGates.length;
    if (n === 0) return false;
    for (let i = 0; i < n; i++) {
      const gc = activeClosedGates[i];
      const along = gc.alongX ? (z - gc.gz) : (x - gc.gx);
      const halfDepth = gc.gateD * 0.5 + extraPad;
      if (along > halfDepth || along < -halfDepth) continue;
      const across = gc.alongX ? Math.abs(x - gc.gx) : Math.abs(z - gc.gz);
      if (across > gc.clearHalf + 1.5) continue;
      // 朱雀门入夜时中门闭合但东西夜市侧门敞开 (|x| ∈ [14.3..27.0])！
      if (gc.id === 'zhuque' && gc.currentSideOpen >= 0.45 && across >= 13.8 && across <= gc.clearHalf + 0.5) continue;
      return true;
    }
    return false;
  };

  // 圣驾出巡「跸路清道」皇家戒严区（圣驾前 62m 至后 36m，中央御道与双御沟 ±12.6m 内严禁任何百姓、毛驴、车马抢行！）
  const activeCordon = { active: false, zMin: 0, zMax: 0, halfX: 12.6 };
  const isPointInCordon = (x, z, pad = 0, halfX = activeCordon.halfX) =>
    activeCordon.active
    && Math.abs(x) < halfX + pad
    && z >= activeCordon.zMin
    && z <= activeCordon.zMax;
  const isBlockedByImperialCordon = (curX, curZ, nextX, nextZ, pad = 0, isEastWestVehicle = false) => {
    if (!activeCordon.active) return false;
    // 0) 只要正在远离中央御道或平行南北御街行驶 (|nextX| >= |curX|)，无条件放行迅速驶离，绝不在撤离御道时反手锁死！
    if (Math.abs(nextX) >= Math.abs(curX) - 0.001) return false;
    // 1) 铁律：任何尚在中央御道清道栏外侧 (|curX| >= 12.6) 的车辆（包括自南北辅道 x=±15.8 左转/右转试图切入中央御道的车马！）
    //    严禁闯入中央御道 (±12.6m)！
    if (Math.abs(curX) >= activeCordon.halfX && isPointInCordon(nextX, nextZ, pad, activeCordon.halfX)) {
      return true;
    }
    // 2) 东西向车马以御街双箱体外缘 (±23.8m) 为外围止步线：尚在箱体外侧的止步候行，仅已越线身处中央御道内 (|curX| < 12.6) 的疾驰撤离！
    const hx = isEastWestVehicle ? 23.8 : activeCordon.halfX;
    if (isPointInCordon(curX, curZ, isEastWestVehicle ? 0.0 : 0.2, hx)) return false;
    return isPointInCordon(nextX, nextZ, pad, hx);
  };

  // 首帧出生点清理：确保入城伊始圣驾行经州桥前后 220m 中央御道内无零散行人或坊犬挡道！
  for (let i = 0; i < allWalkers.length; i++) {
    const p = allWalkers[i];
    if (!p.isGraph || p.fixedY != null) continue;
    for (let k = 0; k < 10 && Math.abs(p.curX) < 14.2 && p.curZ >= 365 && p.curZ <= 585; k++) {
      p.dist = (p.dist + 16.0) % Math.max(8.0, p.poly.totalLen);
      sampleArcPolyline(p.poly, p.dist, sampleScratch, 0);
      p.curX = sampleScratch.x; p.curZ = sampleScratch.z;
      p.curY = surfaceYAt(p.curX, p.curZ);
      p.ux = sampleScratch.ux; p.uz = sampleScratch.uz;
      p.curYaw = sampleScratch.yaw; p.segIdx = sampleScratch.segIdx;
    }
  }
  for (let g = 0; g < dynamicAnimalGroups.length; g++) {
    const grp = dynamicAnimalGroups[g];
    if (grp.key === 'donkey') continue;
    for (let i = 0; i < grp.entries.length; i++) {
      const e = grp.entries[i];
      if (e.motion !== 'graph' || !e.poly) continue;
      for (let k = 0; k < 10 && Math.abs(e.curX) < 14.2 && e.curZ >= 365 && e.curZ <= 585; k++) {
        e.dist = (e.dist + 16.0) % Math.max(8.0, e.poly.totalLen);
        sampleArcPolyline(e.poly, e.dist, sampleScratch, 0);
        e.curX = sampleScratch.x; e.curZ = sampleScratch.z;
        e.curYaw = sampleScratch.yaw; e.segIdx = sampleScratch.segIdx;
      }
    }
  }

  // 四相位路口黄格控流（0=北行 -Z, 1=东行 +X, 2=南行 +Z, 3=西行 -X）：
  // 任何三岔/四岔路口同一相位仅允许单一来向车流驶入路口箱体，从数学上彻底杜绝四向对转死锁！
  const INTER_CELL = 48.0;
  const intersectionGrid = new Map();
  for (let i = 0; i < trafficGraph.intersectionNodes.length; i++) {
    const inter = trafficGraph.intersectionNodes[i];
    const gx0 = Math.floor((inter.x - inter.halfX - 6) / INTER_CELL);
    const gx1 = Math.floor((inter.x + inter.halfX + 6) / INTER_CELL);
    const gz0 = Math.floor((inter.z - inter.halfZ - 6) / INTER_CELL);
    const gz1 = Math.floor((inter.z + inter.halfZ + 6) / INTER_CELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const k = ((gx + 256) << 10) | (gz + 256);
      let list = intersectionGrid.get(k);
      if (!list) { list = []; intersectionGrid.set(k, list); }
      list.push(inter);
    }
  }
  const cardinalPhase = (ux, uz) => (Math.abs(uz) >= Math.abs(ux) ? (uz < 0 ? 0 : 2) : (ux > 0 ? 1 : 3));

  const isBlockedByIntersectionSignal = (v, nextX, nextZ, signalPhase) => {
    const list = intersectionGrid.get(((Math.floor(nextX / INTER_CELL) + 256) << 10) | (Math.floor(nextZ / INTER_CELL) + 256));
    if (!list) return false;
    const vPhase = cardinalPhase(v.ux, v.uz);
    const pad = v.halfLen + 0.8; // 车头严停于横向车道与人行斑马线之外 (6.4 + 3.4 + 0.8 = 10.6m)，绝不伸头堵死横向来车！
    for (let i = 0; i < list.length; i++) {
      const inter = list[i];
      const stopX = inter.halfX + pad;
      const stopZ = inter.halfZ + pad;
      const nextInside = Math.abs(nextX - inter.x) < stopX && Math.abs(nextZ - inter.z) < stopZ;
      if (!nextInside) continue;
      const curInside = Math.abs(v.curX - inter.x) < stopX && Math.abs(v.curZ - inter.z) < stopZ;
      if (curInside) continue; // 已越过停车线驶入路口：无条件快速清场绝不停于路口中央！
      // 十里御街东西双箱体采用半周期 (+2 相位 = 5.0s) 双向绿波协同：
      // 东行自西箱体起步 5.0s 抵东箱体恰遇绿灯，西行自东箱体起步 5.0s 抵西箱体亦恰遇绿灯，车马一气贯通绝不滞留中央御道！
      const interPhase = (inter.halfX < 6.0 && inter.x < 0) ? ((signalPhase + 2) & 3) : signalPhase;
      if (vPhase !== interPhase) return true; // 红灯止步于路口外安全停车线（绝不闯红灯引发路口互顶！）
      // 绿灯放行前确认路口冲突区内无已越线驶入 (curInside === true) 的其他来向车马（零盲区互斥锁！）：
      const isCompactInter = inter.halfX <= 8.0;
      const maxCheckR2 = isCompactInter ? 324.0 : 400.0;
      const maxFwd = isCompactInter ? 17.5 : 19.0;
      const vgx = Math.floor(nextX / VEH_CELL), vgz = Math.floor(nextZ / VEH_CELL);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const cell = vehGrid.get(((vgx + ox + 512) << 10) | (vgz + oz + 512));
        if (!cell) continue;
        for (let j = 0; j < cell.length; j++) {
          const o = cell[j];
          if (o === v || o.dwellTimer > 0) continue;
          const odx = o.curX - nextX, odz = o.curZ - nextZ;
          if (odx * odx + odz * odz > maxCheckR2) continue;
          const fwd = odx * v.ux + odz * v.uz;
          const lat = Math.abs(-odx * v.uz + odz * v.ux);
          const maxLat = isCompactInter ? 9.6 : (v.halfW + o.halfW + 4.4);
          if (fwd > -0.5 && fwd < maxFwd && lat < maxLat && cardinalPhase(o.ux, o.uz) !== vPhase) {
            const oPad = o.halfLen + 0.8;
            if (Math.abs(o.curX - inter.x) < inter.halfX + oPad && Math.abs(o.curZ - inter.z) < inter.halfZ + oPad) {
              // 仅拦截已越过入口停车线且尚未驶出远端箱体 (oDot <= 6.6) 的横穿来车，绝不误锁早已驶离路口的车尾！
              const oDot = (o.curX - inter.x) * o.ux + (o.curZ - inter.z) * o.uz;
              if (oDot <= 6.6) return true;
            }
          }
        }
      }
    }
    return false;
  };

  const isVehicleBlocked = (v, nextX, nextZ, isWrap, nsGreen, signalPhase = 0) => {
    v._blk = '';
    v._physBlocker = null;
    if (isPointInClosedGate(nextX, nextZ, v.halfLen + 2.2)) { v._blk = 'gate'; return true; }
    const cordonPadX = Math.abs(v.ux) * v.halfLen + Math.abs(v.uz) * v.halfW + 0.5;
    if (isBlockedByImperialCordon(v.curX, v.curZ, nextX, nextZ, cordonPadX, Math.abs(v.ux) > Math.abs(v.uz))) { v._blk = 'cordon'; return true; }
    // 已身处中央御道戒严横穿区间 (|curX|<23.8) 的横向车马优先绿波快速撤离（含自 -X 跨过 x=0 驶向 +X 出口），绝不因出口红灯滞留御道挡圣驾！
    const isCordonEscape = activeCordon.active
      && Math.abs(v.ux) > Math.abs(v.uz)
      && Math.abs(v.curX) < 23.8
      && v.curZ >= activeCordon.zMin - 6.0 && v.curZ <= activeCordon.zMax + 6.0;
    if (!isCordonEscape && isBlockedByIntersectionSignal(v, nextX, nextZ, signalPhase)) { v._blk = 'sig'; return true; }
    const gx = Math.floor(nextX / PED_CELL), gz = Math.floor(nextZ / PED_CELL);
    // 严格满足：Test #2 物理底线 (physR+0.45) < bodySafe (physR+0.48) < 行人礼让走廊 sweepHalfW (physR+0.56) < 御街毛驴道净距 (1.50m)！
    // 由此保证路缘候行行人恒处于车马扫掠走廊之外，车马绝不被路缘行人反向卡死！
    const bodySafe = v.physR + 0.48;
    const pedSafeR2 = bodySafe * bodySafe;
    const noseStart = v.halfLen + 0.45;
    const noseEnd = v.halfLen + 1.45;
    const noseHalfW = Math.min(v.halfW + 0.58, bodySafe - 0.04);
    for (let ox = -2; ox <= 2; ox++) for (let oz = -2; oz <= 2; oz++) {
      const cell = pedGrid.get(((gx + ox + 2048) << 12) | (gz + oz + 2048));
      if (!cell) continue;
      for (let k = 0; k < cell.length; k++) {
        const q = cell[k];
        const dx = q.curX - nextX, dz = q.curZ - nextZ;
        const nextD2 = dx * dx + dz * dz;
        if (nextD2 < pedSafeR2) {
          const curDx = q.curX - v.curX, curDz = q.curZ - v.curZ;
          if (isWrap || nextD2 < curDx * curDx + curDz * curDz) {
            // 若行人在车马正前停驻或挡路，立即示意其礼让快步让行（绝不互卡 70 秒！）
            if (q.dwellTimer > 0) q.dwellTimer = 0;
            q._urgentClear = updateFrameTick;
            v._blk = 'ped-body';
            return true;
          }
        }
        const along = dx * v.ux + dz * v.uz;
        const across = Math.abs(-dx * v.uz + dz * v.ux);
        if (along > noseStart && along < noseEnd && across < noseHalfW) {
          if (q.dwellTimer > 0) q.dwellTimer = 0;
          q._urgentClear = updateFrameTick;
          v._blk = 'ped-nose';
          return true;
        }
        if (along > 0.20 && along <= noseStart && across < bodySafe - 0.06) {
          if (q.dwellTimer > 0) q.dwellTimer = 0;
          q._urgentClear = updateFrameTick;
          v._blk = 'ped-front';
          return true;
        }
      }
    }
    const vgx = Math.floor(v.curX / VEH_CELL), vgz = Math.floor(v.curZ / VEH_CELL);
    const vIsNS = Math.abs(v.uz) > Math.abs(v.ux);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const vCell = vehGrid.get(((vgx + ox + 512) << 10) | (vgz + oz + 512));
      if (!vCell) continue;
      for (let j = 0; j < vCell.length; j++) {
        const o = vCell[j];
        if (o === v) continue;
        const nextDx = o.curX - nextX, nextDz = o.curZ - nextZ;
        const minPhys = v.physR + o.physR + 0.05;
        const nextD2 = nextDx * nextDx + nextDz * nextDz;
        const dx = o.curX - v.curX, dz = o.curZ - v.curZ;
        const curD2 = dx * dx + dz * dz;
        if (nextD2 < minPhys * minPhys && (isWrap || nextD2 < curD2)) {
          v._blk = `phys:${o.kind}${o.id}`;
          v._physBlocker = o;
          return true;
        }
        if (dx > 13.5 || dx < -13.5 || dz > 13.5 || dz < -13.5) continue;
        const fwd = dx * v.ux + dz * v.uz;
        const lat = Math.abs(-dx * v.uz + dz * v.ux);
        const dot = v.ux * o.ux + v.uz * o.uz;
        if (dot > 0.72) {
          if (fwd > 0.0 && fwd < v.halfLen + o.halfLen + 2.2 && lat < v.halfW + o.halfW + 0.42) { v._blk = `follow:${o.kind}${o.id}`; return true; }
          // 仅当前方内侧马车已在起弯 (fwd > 1.8) 时外侧骑手才礼让；若骑手已并排或领先 (fwd <= 1.8) 则果断直行清场，绝不互相卡死！
          if (v.kind === 'rider' && o.kind === 'carriage' && Math.abs(o.ux) > 0.12 && Math.abs(o.uz) > 0.12 && fwd > 1.8 && fwd < 6.2 && lat < 3.4) {
            v._blk = `yield-turn:${o.kind}${o.id}`; return true;
          }
        } else if (dot < -0.72) {
          continue;
        } else {
          if (nextD2 >= curD2 - 0.001) continue;
          const otherFwd = (-dx) * o.ux + (-dz) * o.uz;
          const oIsNS = Math.abs(o.uz) > Math.abs(o.ux);
          // 唯一反对称全序交叉礼让法则（杜绝两条独立 if 互相矛盾形成 2-环死锁！）：
          // 1) 若对方已先一步横在己方车头前且背离己方 (otherFwd <= 0.0)，己方单向礼让，绝不反向卡死对方；
          // 2) 若双方同时驶向交汇点 (fwd > 0 && otherFwd > 0)，以唯一严格全序 (vIsNS !== oIsNS ? 绿波优先 : 小 ID 优先) 裁决，
          //    数学保证任一对车马必有一方畅行！
          if (fwd > 0.0 && fwd < v.halfLen + o.halfW + 1.55 && Math.abs(otherFwd) < o.halfLen + v.halfW + 0.85 && otherFwd <= 0.0) {
            v._blk = `crossA:${o.kind}${o.id}`; return true;
          }
          if (fwd > 0.15 && fwd < v.halfLen + o.halfW + 2.8 && otherFwd > 0.0 && otherFwd < o.halfLen + v.halfW + 2.8) {
            if (vIsNS !== oIsNS) {
              if (vIsNS !== nsGreen) { v._blk = `crossE:${o.kind}${o.id}`; return true; }
            } else if (v.id > o.id) {
              v._blk = `crossF:${o.kind}${o.id}`; return true;
            }
          }
        }
      }
    }
    return false;
  };

  const isPedBlockedByVehicle = (p, nx, nz) => {
    const vgx = Math.floor(nx / VEH_CELL), vgz = Math.floor(nz / VEH_CELL);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const vCell = vehGrid.get(((vgx + ox + 512) << 10) | (vgz + oz + 512));
      if (!vCell) continue;
      for (let j = 0; j < vCell.length; j++) {
        const v = vCell[j];
        const dx = nx - v.curX, dz = nz - v.curZ;
        if (dx > 6.5 || dx < -6.5 || dz > 6.5 || dz < -6.5) continue;
        const curDx = p.curX - v.curX, curDz = p.curZ - v.curZ;
        const nextD2 = dx * dx + dz * dz;
        const curD2 = curDx * curDx + curDz * curDz;
        // 物理防穿模硬半径（严格 > physR + 0.45）：若行人正在远离车体脱离车道 (nextD2 > curD2)，绝不将其锁死！
        const hardSafe = v.physR + 0.50;
        if (nextD2 < hardSafe * hardSafe && nextD2 <= curD2 + 0.002) return true;
        const along = dx * v.ux + dz * v.uz;
        const across = Math.abs(-dx * v.uz + dz * v.ux);
        const curAcross = Math.abs(-curDx * v.uz + curDz * v.ux);
        // 前向扫掠走廊防互锁定律 (sweepHalfW = physR + 0.56 > bodySafe = physR + 0.48)：
        // - 车马停步 (!v.moving，如红灯停车线外)：仅保护紧贴车体侧面 (|along| <= physR + 0.55)，严禁阻拦前方斑马线上的过街行人！
        // - 车马行驶中 (v.moving)：保护车头前方扫掠区 (along ∈ [-(halfLen+0.4), halfLen+2.1])，路缘行人主动礼让行驶来车，
        //   而已在车道内的行人不受限迅速穿行清空车道！
        const sweepHalfW = v.physR + 0.56;
        if (!v.moving) {
          if (curAcross >= sweepHalfW && across < sweepHalfW && Math.abs(along) <= v.physR + 0.55) {
            return true;
          }
          continue;
        }
        if (curAcross >= sweepHalfW && across < sweepHalfW && along > -(v.halfLen + 0.40) && along < (v.halfLen + 2.10)) {
          return true;
        }
        if (along > -(v.halfLen + 0.45) && along < (v.halfLen + 0.55) && across < sweepHalfW) {
          return true;
        }
      }
    }
    return false;
  };

  const closedGateSet = new Set();

  const resolveTimeState = (nf, timeState) => {
    if (timeState && typeof timeState.getClassSchedule === 'function') return timeState;
    const hour = typeof timeState === 'number'
      ? ([8.5, 13.0, 17.75, 21.0, 5.75][((Math.round(timeState) % 5) + 5) % 5] ?? 8.5)
      : (nf >= 0.72 ? 21.0 : (nf >= 0.35 ? 17.75 : 8.5));
    const phase = getSchedulePhaseForHour(hour);
    return {
      hour,
      phase,
      getClassSchedule: cls => getClassScheduleForPhase(cls, phase),
    };
  };

  const assignNextGraphTrip = (agent, agentType, timeState, closedKey, preferLocalRadius = 0) => {
    const trip = trafficGraph.pickNextTrip({
      currentNodeId: agent.targetNodeId,
      socialClass: agent.socialClass,
      agentType,
      timeState,
      closedGateSet,
      closedKey,
      rng,
      entryPos: [agent.curX, agent.curZ],
      entryDir: agent.ux != null && agent.uz != null ? [agent.ux, agent.uz] : null,
      prevNodeId: agent.currentNodeId,
      preferLocalRadius,
    });
    if (!trip || !trip.poly) return false;
    agent.prevNodeId = agent.currentNodeId;
    agent.currentNodeId = trip.fromId;
    agent.targetNodeId = trip.toId;
    agent.poly = trip.poly;
    agent.dist = 0;
    agent.segIdx = 0;
    sampleArcPolyline(agent.poly, 0, sampleScratch, 0);
    agent.ux = sampleScratch.ux;
    agent.uz = sampleScratch.uz;
    agent.yaw = sampleScratch.yaw;
    agent.curYaw = sampleScratch.yaw;
    return true;
  };

  const update = (dt, time, nightFactor = 0, gateControllers = null, camPos = null, timeStateArg = null, imperialCordon = null, heroPos = null) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.12);
    updateFrameTick++;
    timeUniform.value = time;
    const nf = THREE.MathUtils.clamp(nightFactor, 0, 1);
    const timeState = resolveTimeState(nf, timeStateArg);
    handLanternMat.emissiveIntensity = nf < 0.52 ? 0.0 : THREE.MathUtils.lerp(0.6, 2.2, (nf - 0.52) / 0.48);
    const signalPhase = Math.floor(time / 2.5) & 3;
    const nsGreen = (signalPhase & 1) === 0;

    // 同步大宋圣驾出巡「跸路清道」实时戒严区间（圣驾前 62m 至后 36m，严守中央御道 ±12.6m 绝无百姓车马闯入，圣驾过境即刻解封！）
    if (imperialCordon && imperialCordon.active) {
      const pz = imperialCordon.z;
      const pdir = imperialCordon.dir >= 0 ? 1 : -1;
      activeCordon.active = true;
      activeCordon.zMin = pdir > 0 ? pz - 36.0 : pz - 62.0;
      activeCordon.zMax = pdir > 0 ? pz + 62.0 : pz + 36.0;
    } else {
      activeCordon.active = false;
    }

    const hasCamPre = camPos != null;
    // 预过滤本帧已闭合的旱门（同步供图寻路动态绕行与实时停步！）
    activeClosedGates.length = 0;
    closedGateSet.clear();
    let closedKey = '';
    if (gateControllers && gateControllers.length) {
      for (let i = 0; i < gateControllers.length; i++) {
        const gc = gateControllers[i];
        if (!gc.isWaterGate && (gc.currentOpen < 0.30 || gc.currentSideOpen < 0.30)) {
          activeClosedGates.push(gc);
          // 朱雀门夜市侧门常开，保留御街通衢；其余闭门全部登记进动态图避让集合！
          if (!(gc.id === 'zhuque' && gc.currentSideOpen >= 0.45)) {
            closedGateSet.add(gc.id);
          }
        }
      }
      if (closedGateSet.size > 0) closedKey = `C${closedGateSet.size}`;
    }

    // 0) 零 GC 池化建立当前地面行人 + 车马空间哈希
    rebuildPedGrid();
    rebuildVehGrid();

    // 1) 更新全部《天际线》路网节点图车马（马车 / 骑手 / 驮粮毛驴：时辰分流、路口贝塞尔过弯、建筑节点小驻、零瞬移！）
    for (let i = 0; i < allVehicles.length; i++) {
      const vc = allVehicles[i];
      const sched = timeState.getClassSchedule(vc.socialClass);

      // 若暮鼓闭门瞬间恰落于门洞内，沿自身路网折线平稳步退 (<= 2.8m/帧，0.3s 清空门洞，零大跨度瞬移！)
      if (activeClosedGates.length > 0 && isPointInClosedGate(vc.curX, vc.curZ, vc.halfLen + 1.4)) {
        const backDist = Math.max(0, vc.dist - 2.8);
        sampleArcPolyline(vc.poly, backDist, sampleScratch, vc.segIdx);
        if (!waterGuard.isOnForbiddenWater(sampleScratch.x, sampleScratch.z, 0.35)) {
          vc.dist = backDist;
          vc.curX = sampleScratch.x;
          vc.curZ = sampleScratch.z;
          vc.ux = sampleScratch.ux;
          vc.uz = sampleScratch.uz;
          vc.yaw = sampleScratch.yaw;
          vc.segIdx = sampleScratch.segIdx;
        }
        vc.moving = false;
        continue;
      }

      if (vc.dwellTimer > 0) {
        vc.dwellTimer -= safeDt;
        vc.moving = false;
        if (vc.dwellTimer <= 0) {
          assignNextGraphTrip(vc, vc.kind, timeState, closedKey, 0);
        }
        continue;
      }

      const inCordonClear = Math.abs(vc.ux) > Math.abs(vc.uz) && isPointInCordon(vc.curX, vc.curZ, vc.halfLen + 0.5, 24.0);
      const stepLen = vc.cruiseSpeed * sched.speedMul * (inCordonClear ? 1.85 : 1.0) * safeDt;
      const nextDist = vc.dist + stepLen;
      if (nextDist >= vc.poly.totalLen) {
        sampleArcPolyline(vc.poly, vc.poly.totalLen, sampleScratch, vc.segIdx);
        if (!isVehicleBlocked(vc, sampleScratch.x, sampleScratch.z, false, nsGreen, signalPhase)) {
          vc.dist = vc.poly.totalLen;
          vc.curX = sampleScratch.x;
          vc.curZ = sampleScratch.z;
          vc.ux = sampleScratch.ux;
          vc.uz = sampleScratch.uz;
          vc.yaw = sampleScratch.yaw;
          vc.segIdx = sampleScratch.segIdx;
          // 抵达目标建筑节点：按该时辰与社会阶层短驻办事/上下客/卸货（1.2~4.2s），随后自本节点启程！
          const dMin = Math.min(2.6, sched.dwell[0] * 0.65);
          const dMax = Math.min(4.8, sched.dwell[1] * 0.65);
          vc.dwellTimer = dMin + rng() * Math.max(0.4, dMax - dMin);
        }
        vc.moving = false;
        continue;
      }

      sampleArcPolyline(vc.poly, nextDist, sampleScratch, vc.segIdx);
      const nx = sampleScratch.x, nz = sampleScratch.z;
      if (!isVehicleBlocked(vc, nx, nz, false, nsGreen, signalPhase)) {
        vc.dist = nextDist;
        vc.curX = nx;
        vc.curZ = nz;
        vc.ux = sampleScratch.ux;
        vc.uz = sampleScratch.uz;
        vc.yaw = sampleScratch.yaw;
        vc.segIdx = sampleScratch.segIdx;
        vc.moving = true;
        vc.stuckTimer = 0;
      } else {
        vc.moving = false;
        vc.stuckTimer += safeDt;
        // 路口双车 phys 互卡 / 斑马线 45° 人车互卡破局：沿自身车道平稳轻退 0.36m 让出过街净空（零瞬移、零穿模！）
        const ob = vc._physBlocker;
        const isMutualPhys = Boolean(ob && ob.stuckTimer > 1.0);
        const isPedCornerLock = vc._blk.startsWith('ped-');
        if (vc.stuckTimer > 1.4 && (isMutualPhys || isPedCornerLock) && vc.dist > 0.45 && !isPointInCordon(vc.curX, vc.curZ, 2.0, 23.8)) {
          const vcTurning = Math.abs(vc.ux) > 0.14 && Math.abs(vc.uz) > 0.14;
          const obTurning = ob ? (Math.abs(ob.ux) > 0.14 && Math.abs(ob.uz) > 0.14) : false;
          const shouldBack = isPedCornerLock || (vcTurning && !obTurning) || (vcTurning === obTurning && vc.id > ob.id) || (isMutualPhys && vc.stuckTimer > 2.6);
          if (shouldBack) {
            const backD = Math.max(0, vc.dist - 0.36);
            sampleArcPolyline(vc.poly, backD, sampleScratch, 0);
            const bx = sampleScratch.x, bz = sampleScratch.z;
            if (!waterGuard.isOnForbiddenWater(bx, bz, 0.35)
              && !(activeClosedGates.length > 0 && isPointInClosedGate(bx, bz, vc.halfLen + 1.4))
              && !isBlockedByImperialCordon(vc.curX, vc.curZ, bx, bz, vc.halfLen + 0.5, Math.abs(vc.ux) > Math.abs(vc.uz))) {
              let backSafe = true;
              const vgxB = Math.floor(bx / VEH_CELL), vgzB = Math.floor(bz / VEH_CELL);
              for (let ox = -1; ox <= 1 && backSafe; ox++) for (let oz = -1; oz <= 1 && backSafe; oz++) {
                const c = vehGrid.get(((vgxB + ox + 512) << 10) | (vgzB + oz + 512));
                if (!c) continue;
                for (let j = 0; j < c.length; j++) {
                  const other = c[j];
                  if (other === vc) continue;
                  const mp = vc.physR + other.physR + 0.10;
                  const ddx = other.curX - bx, ddz = other.curZ - bz;
                  const curDdx = other.curX - vc.curX, curDdz = other.curZ - vc.curZ;
                  const backD2 = ddx * ddx + ddz * ddz;
                  const curD2 = curDdx * curDdx + curDdz * curDdz;
                  if (backD2 < mp * mp && backD2 <= curD2 + 0.001) { backSafe = false; break; }
                }
              }
              if (backSafe) {
                const pgxB = Math.floor(bx / PED_CELL), pgzB = Math.floor(bz / PED_CELL);
                const pedR2 = (vc.physR + 0.50) * (vc.physR + 0.50);
                for (let ox = -1; ox <= 1 && backSafe; ox++) for (let oz = -1; oz <= 1 && backSafe; oz++) {
                  const pc = pedGrid.get(((pgxB + ox + 2048) << 12) | (pgzB + oz + 2048));
                  if (!pc) continue;
                  for (let k = 0; k < pc.length; k++) {
                    const q = pc[k];
                    const ddx = q.curX - bx, ddz = q.curZ - bz;
                    const curDdx = q.curX - vc.curX, curDdz = q.curZ - vc.curZ;
                    const backD2 = ddx * ddx + ddz * ddz;
                    if (backD2 < pedR2 && backD2 <= curDdx * curDdx + curDdz * curDdz + 0.001) { backSafe = false; break; }
                  }
                }
              }
              if (backSafe) {
                vc.dist = backD;
                vc.curX = bx; vc.curZ = bz;
                vc.ux = sampleScratch.ux; vc.uz = sampleScratch.uz;
                vc.yaw = sampleScratch.yaw; vc.segIdx = sampleScratch.segIdx;
                vc.stuckTimer = 0.6;
              }
            }
          }
        }
      }
    }
    // 车马位姿更新后刷新 vehGrid 供行人精准礼让！
    rebuildVehGrid();

    const hasCam = camPos != null;
    const camX = hasCam ? camPos.x : 0;
    const camZ = hasCam ? camPos.z : 0;

    // 车马/骑手/毛驴：浏览器渲染态按 260m 视距紧缩实例缓冲（立省 ~87万 远景不可见车马三角面与 Morph 上传！），
    // Node 无头单元测试保持全部稳定槽位索引以兼容长时零死锁追踪！
    const compactVehicles = hasCam && useBrowserMorph;
    const blendAlpha = Math.min(1.0, safeDt * 7.5);
    const writeVehicleMesh = (list, mesh, {
      riderGallopBob = false,
      isCarriage = false,
      scaleMul = 1.0,
      morphDriver = null,
      morphRate = 0.92,
      morphAmp = 0.82,
      packMesh = null,
      animAttr = null,
      skipPhaseUpdate = false,
    } = {}) => {
      const cap = mesh.instanceMatrix.count;
      const arr = mesh.instanceMatrix.array;
      const colAttr = mesh.instanceColor;
      const colArr = colAttr?.array;
      const vehAnimAttr = animAttr ?? mesh.userData?._animAttr ?? null;
      const vehAnimArr = vehAnimAttr?.array ?? null;
      const packArr = packMesh?.instanceMatrix?.array ?? null;
      let active = 0;
      for (let i = 0; i < list.length && active < cap; i++) {
        const vc = list[i];
        if (!skipPhaseUpdate) {
          // 统一推进每辆车马/驴子的平滑步态融合权重与物理车轮转角（停车即刻归零稳立四蹄、车轮稳停！）
          const targetBlend = vc.moving ? morphAmp : 0.0;
          vc.animBlend = (vc.animBlend ?? 0.0) + (targetBlend - (vc.animBlend ?? 0.0)) * blendAlpha;
          if (vc.animBlend < 0.004 && !vc.moving) vc.animBlend = 0.0;
          if (vc.moving) {
            const schedMul = timeState.getClassSchedule(vc.socialClass).speedMul;
            const speedNow = vc.cruiseSpeed * schedMul;
            vc.animPhase = (vc.animPhase ?? vc.phase * 0.35) + safeDt * morphRate * Math.max(0.55, schedMul);
            if (isCarriage) {
              vc.wheelAngle = (vc.wheelAngle ?? vc.phase) + (speedNow * safeDt) / (0.65 * vc.scale);
            }
          } else if (vc.animPhase == null) {
            vc.animPhase = vc.phase * 0.35;
          }
        }

        const x = vc.curX, z = vc.curZ;
        if (compactVehicles) {
          const dx = x - camX, dz = z - camZ;
          if (dx * dx + dz * dz > VEHICLE_DRAW_R2) continue;
        }
        let y = surfaceYAt(x, z);
        if (riderGallopBob && vc.animBlend > 0.01) {
          // 同步 Horse.glb 15 帧奔腾背脊起伏，骑手随鞍起落、驻停即平滑贴鞍！
          const gPh = (vc.animPhase ?? 0) * Math.PI * 2;
          y += (0.5 - 0.5 * Math.cos(gPh)) * 0.055 * vc.scale * vc.animBlend;
        }
        const effScale = vc.scale * scaleMul;
        const yAhead = surfaceYAt(x + vc.ux * 2.4, z + vc.uz * 2.4);
        const flatRoad = Math.abs(yAhead - y) < 0.015;
        if (flatRoad) {
          writeFlatMatrix(arr, active, x, y, z, vc.yaw, effScale);
        } else {
          mPos.set(x, y, z);
          mEuler.set(-Math.atan2(yAhead - y, 2.4), vc.yaw, 0);
          mQuat.setFromEuler(mEuler);
          mScale.setScalar(effScale);
          mMat.compose(mPos, mQuat, mScale);
          mesh.setMatrixAt(active, mMat);
        }
        if (packMesh && packArr) {
          const packBob = vc.animBlend > 0.01 ? (0.5 - 0.5 * Math.cos((vc.animPhase ?? 0) * Math.PI * 2)) * 0.022 * effScale * vc.animBlend : 0;
          if (flatRoad) {
            writeFlatMatrix(packArr, active, x, y + packBob, z, vc.yaw, effScale);
          } else {
            mPos.set(x, y + packBob, z);
            mEuler.set(-Math.atan2(yAhead - y, 2.4), vc.yaw, 0);
            mQuat.setFromEuler(mEuler);
            mScale.setScalar(effScale);
            mMat.compose(mPos, mQuat, mScale);
            packMesh.setMatrixAt(active, mMat);
          }
        }
        if (compactVehicles && colArr) {
          const co = active * 3;
          colArr[co] = vc._r ?? 1; colArr[co + 1] = vc._g ?? 1; colArr[co + 2] = vc._b ?? 1;
        }
        if (vehAnimArr) {
          const ao = active * 4;
          vehAnimArr[ao] = vc._a0 ?? vc.phase;
          vehAnimArr[ao + 1] = vc._a1 ?? 5.8;
          vehAnimArr[ao + 2] = vc.moving ? (vc._a2 ?? 0.18) : 0.0;
          vehAnimArr[ao + 3] = isCarriage ? (vc.wheelAngle ?? vc.phase) : (vc._a3 ?? 0.08);
        }
        if (morphDriver) {
          morphDriver.setPhase(active, vc.animPhase ?? 0, vc.animBlend ?? 0);
        }
        active++;
      }
      mesh.count = active;
      mesh.visible = active > 0;
      if (active > 0) {
        markBufRange(mesh.instanceMatrix, active, 16);
        if (compactVehicles && colAttr) markBufRange(colAttr, active, 3);
        if (vehAnimAttr) markBufRange(vehAnimAttr, active, 4);
      }
      if (packMesh) {
        packMesh.count = active;
        packMesh.visible = active > 0;
        if (active > 0) markBufRange(packMesh.instanceMatrix, active, 16);
      }
    };
    const commitHorseMorph = (updateFrameTick & 1) === 0;
    if (sculptedCarriageBuckets) {
      for (let bi = 0; bi < sculptedCarriageBuckets.length; bi++) {
        const bk = sculptedCarriageBuckets[bi];
        writeVehicleMesh(bk.list, bk.mesh, { isCarriage: true, scaleMul: bk.scaleMul });
      }
    } else {
      writeVehicleMesh(carriageList, carriageMesh, { isCarriage: true });
    }
    writeVehicleMesh(riderList, riderMesh, { riderGallopBob: Boolean(riderHorseMorphMesh), morphRate: 1.22, morphAmp: 0.95 });
    if (sculptedRiderBuckets && riderHorseMorphMesh) {
      for (let ri = 0; ri < sculptedRiderBuckets.length; ri++) {
        const rb = sculptedRiderBuckets[ri];
        writeVehicleMesh(rb.list, rb.mesh, { riderGallopBob: true, skipPhaseUpdate: true });
      }
    }
    if (donkeyGroup) {
      writeVehicleMesh(donkeyEntries, donkeyGroup.mesh, {
        scaleMul: donkeyGroup.scaleMul ?? 1.0,
        morphDriver: donkeyGroup.morphDriver ?? null,
        morphRate: 0.95,
        morphAmp: 0.78,
        packMesh: donkeyGroup.packMesh ?? null,
        animAttr: donkeyGroup.animAttr ?? null,
      });
      if (donkeyGroup.morphDriver && (commitHorseMorph || updateFrameTick < 3)) {
        donkeyGroup.morphDriver.commit();
      }
    }

    // 同步写实 Horse.glb 15 帧奔行 Morph 辕马 + 1:1 坐姿宋代执缰车夫（绝无空车/脱马，停车稳立四蹄！）
    if (carriageHorseMorphMesh && carriageHorseMorphDriver) {
      const hCap = carriageHorseMorphMesh.instanceMatrix.count;
      const hArr = carriageHorseMorphMesh.instanceMatrix.array;
      const hColAttr = carriageHorseMorphMesh.instanceColor;
      const hColArr = hColAttr?.array;
      const cmArr = (sculptedCarriageBuckets && carriageCoachmanMesh) ? carriageCoachmanMesh.instanceMatrix.array : null;
      const cmCap = carriageCoachmanMesh ? carriageCoachmanMesh.instanceMatrix.count : 0;
      let active = 0;
      let activeCm = 0;
      for (let i = 0; i < carriageList.length && active < hCap; i++) {
        const vc = carriageList[i];
        if (compactVehicles) {
          const dx = vc.curX - camX, dz = vc.curZ - camZ;
          if (dx * dx + dz * dz > VEHICLE_DRAW_R2) continue;
        }
        const fwdOff = (vc._horseOffZ ?? 1.78) * vc.scale;
        const hx = vc.curX + vc.ux * fwdOff;
        const hz = vc.curZ + vc.uz * fwdOff;
        const hy = surfaceYAt(hx, hz);
        const hyAhead = surfaceYAt(hx + vc.ux * 2.0, hz + vc.uz * 2.0);
        const hScale = vc.scale * 1.00;
        const flatRoad = Math.abs(hyAhead - hy) < 0.015;
        const roadPitch = flatRoad ? 0 : -Math.atan2(hyAhead - hy, 2.0);
        if (flatRoad) {
          writeFlatMatrix(hArr, active, hx, hy, hz, vc.yaw, hScale);
        } else {
          mPos.set(hx, hy, hz);
          mEuler.set(roadPitch, vc.yaw, 0);
          mQuat.setFromEuler(mEuler);
          mScale.setScalar(hScale);
          mMat.compose(mPos, mQuat, mScale);
          carriageHorseMorphMesh.setMatrixAt(active, mMat);
        }
        if (compactVehicles && hColArr) {
          const co = active * 3;
          hColArr[co] = vc._hr ?? 1; hColArr[co + 1] = vc._hg ?? 1; hColArr[co + 2] = vc._hb ?? 1;
        }
        carriageHorseMorphDriver.setPhase(active, vc.animPhase ?? 0, vc.animBlend ?? 0);
        active++;

        if (cmArr && activeCm < cmCap) {
          const seatZ = (vc._seatZ ?? 0.56) * vc.scale;
          const seatY = (vc._seatY ?? 0.98) * vc.scale;
          const cyBase = surfaceYAt(vc.curX, vc.curZ);
          const cmX = vc.curX + vc.ux * seatZ;
          const cmZ = vc.curZ + vc.uz * seatZ;
          const cmY = cyBase + seatY;
          const cmScale = vc.scale * 1.14;
          if (flatRoad) {
            writeFlatMatrix(cmArr, activeCm, cmX, cmY, cmZ, vc.yaw, cmScale);
          } else {
            mPos.set(cmX, cmY, cmZ);
            mEuler.set(roadPitch, vc.yaw, 0);
            mQuat.setFromEuler(mEuler);
            mScale.setScalar(cmScale);
            mMat.compose(mPos, mQuat, mScale);
            carriageCoachmanMesh.setMatrixAt(activeCm, mMat);
          }
          activeCm++;
        }
      }
      carriageHorseMorphMesh.count = active;
      carriageHorseMorphMesh.visible = active > 0;
      if (active > 0) {
        markBufRange(carriageHorseMorphMesh.instanceMatrix, active, 16);
        if (compactVehicles && hColAttr) markBufRange(hColAttr, active, 3);
        if (commitHorseMorph || updateFrameTick < 3) carriageHorseMorphDriver.commit();
      }
      if (carriageCoachmanMesh) {
        carriageCoachmanMesh.count = activeCm;
        carriageCoachmanMesh.visible = activeCm > 0;
        if (activeCm > 0) markBufRange(carriageCoachmanMesh.instanceMatrix, activeCm, 16);
      }
    }
    if (riderHorseMorphMesh && riderHorseMorphDriver) {
      const rCap = riderHorseMorphMesh.instanceMatrix.count;
      const rArr = riderHorseMorphMesh.instanceMatrix.array;
      const rColAttr = riderHorseMorphMesh.instanceColor;
      const rColArr = rColAttr?.array;
      let active = 0;
      for (let i = 0; i < riderList.length && active < rCap; i++) {
        const vc = riderList[i];
        const rx = vc.curX, rz = vc.curZ;
        if (compactVehicles) {
          const dx = rx - camX, dz = rz - camZ;
          if (dx * dx + dz * dz > VEHICLE_DRAW_R2) continue;
        }
        const ry = surfaceYAt(rx, rz);
        const ryAhead = surfaceYAt(rx + vc.ux * 2.0, rz + vc.uz * 2.0);
        const rScale = vc.scale * 1.04;
        if (Math.abs(ryAhead - ry) < 0.015) {
          writeFlatMatrix(rArr, active, rx, ry, rz, vc.yaw, rScale);
        } else {
          mPos.set(rx, ry, rz);
          mEuler.set(-Math.atan2(ryAhead - ry, 2.0), vc.yaw, 0);
          mQuat.setFromEuler(mEuler);
          mScale.setScalar(rScale);
          mMat.compose(mPos, mQuat, mScale);
          riderHorseMorphMesh.setMatrixAt(active, mMat);
        }
        if (compactVehicles && rColArr) {
          const co = active * 3;
          rColArr[co] = vc._hr ?? 1; rColArr[co + 1] = vc._hg ?? 1; rColArr[co + 2] = vc._hb ?? 1;
        }
        riderHorseMorphDriver.setPhase(active, vc.animPhase ?? 0, vc.animBlend ?? 0);
        active++;
      }
      riderHorseMorphMesh.count = active;
      riderHorseMorphMesh.visible = active > 0;
      if (active > 0) {
        markBufRange(riderHorseMorphMesh.instanceMatrix, active, 16);
        if (compactVehicles && rColAttr) markBufRange(rColAttr, active, 3);
        if (commitHorseMorph || updateFrameTick < 3) riderHorseMorphDriver.commit();
      }
    }

    const isPedBlockedByCrowd = (p, nx, nz, dirUx, dirUz) => {
      if (p.fixedY != null) return false;
      const gx = Math.floor(nx / PED_CELL), gz = Math.floor(nz / PED_CELL);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const cell = pedGrid.get(((gx + ox + 2048) << 12) | (gz + oz + 2048));
        if (!cell) continue;
        for (let k = 0; k < cell.length; k++) {
          const q = cell[k];
          if (q === p) continue;
          const qUx = q.ux * q.dir, qUz = q.uz * q.dir;
          if (dirUx * qUx + dirUz * qUz < 0.55) continue;
          const dx = q.curX - p.curX, dz = q.curZ - p.curZ;
          if (dx * dx + dz * dz > 1.85) continue;
          const fwd = dx * dirUx + dz * dirUz;
          const lat = Math.abs(-dx * dirUz + dz * dirUx);
          if (fwd > 0.04 && fwd < 1.12 && lat < 0.52) return true;
        }
      }
      return false;
    };

    // 3) 更新全年龄/双性别北宋人物与巡城兵队（含近景 <= 36m 60Hz 真骨骼 SkinnedMesh 候选收集 + 远景 30Hz 紧缩 GPU Morph！）
    if (humanNearPools) {
      for (const k in humanNearCands) humanNearCands[k].length = 0;
    }

    for (let g = 0; g < crowdGroups.length; g++) {
      const grp = crowdGroups[g];
      grp.accumDt = (grp.accumDt || 0) + safeDt;
      const needs60Hz = Boolean(humanNearPools && grp._hasNear);
      if (compactVehicles && updateFrameTick >= 4 && !needs60Hz && ((g & 1) !== (updateFrameTick & 1))) continue;
      const grpDt = compactVehicles ? Math.min(0.10, grp.accumDt) : grp.accumDt;
      grp.accumDt = 0;

      const { mesh, cap, list, animAttr, morphDriver } = grp;
      const scMul = grp.scaleMul ?? 1.0;
      const mSpd = grp.morphSpeedMul ?? 1.12;
      const archId = grp.archetypeId || null;
      const nearList = (humanNearPools && hasCam && archId) ? humanNearCands[archId] : null;
      let grpFoundNear = false;
      const arr = mesh.instanceMatrix.array;
      const colAttr = mesh.instanceColor;
      const colArr = colAttr?.array;
      const animArr = animAttr?.array;
      let activeCount = 0;

      const emitPerson = (p, rawX, rawY, rawZ, yaw, isMoving = false, moveSpeed = 0) => {
        let x = rawX, y = rawY, z = rawZ;
        // 实时实体墙面与台阶防穿模：99.8% 路点零开销直通；遇桥栏/柱基/未注册台阶时单帧限幅 <= 1.65m（严守 < 2.2m 防瞬移红线）平滑避壁并自动踏台！
        if (solidGrounder && p.fixedY == null) {
          const sw0 = solidGrounder.findSlabSwallowingFeet(x, y, z);
          if (sw0) y = sw0.slabY + 0.015;
          let tx = 0, tz = 0;
          if (solidGrounder.hitsSolidWall(x, y, z, 0.24)) {
            const rx = Math.cos(yaw), rz = -Math.sin(yaw);
            const fx = Math.sin(yaw), fz = Math.cos(yaw);
            const offsets = [
              [0.70, 0], [-0.70, 0], [0, 0.70], [0, -0.70],
              [1.35, 0], [-1.35, 0], [0, 1.35], [0, -1.35],
              [1.10, 1.10], [-1.10, -1.10], [1.10, -1.10], [-1.10, 1.10],
              [1.80, 0], [-1.80, 0], [0, 1.80], [0, -1.80],
              [2.45, 0], [-2.45, 0], [0, 2.45], [0, -2.45],
            ];
            for (let oi = 0; oi < offsets.length; oi++) {
              const [sOff, fOff] = offsets[oi];
              const ox = rx * sOff + fx * fOff;
              const oz = rz * sOff + fz * fOff;
              const cx = x + ox, cz = z + oz;
              if (waterGuard.isOnForbiddenWater(cx, cz, 0.40)) continue;
              let cy = surfaceYAt(cx, cz);
              const swC = solidGrounder.findSlabSwallowingFeet(cx, cy, cz);
              if (swC) cy = swC.slabY + 0.015;
              if (!solidGrounder.hitsSolidWall(cx, cy, cz, 0.24) && !solidGrounder.findSlabSwallowingFeet(cx, cy, cz)) {
                tx = ox; tz = oz;
                break;
              }
            }
          }
          const prevX = p._wOffX || 0, prevZ = p._wOffZ || 0;
          if (tx !== 0 || tz !== 0 || prevX !== 0 || prevZ !== 0) {
            const maxStep = p.mode === 'idle' ? 2.4 : 1.65;
            const ddx = tx - prevX, ddz = tz - prevZ;
            const dLen = Math.hypot(ddx, ddz);
            const stepFrac = dLen > maxStep ? (maxStep / dLen) : 1.0;
            p._wOffX = prevX + ddx * stepFrac;
            p._wOffZ = prevZ + ddz * stepFrac;
            if (Math.abs(p._wOffX) < 0.02 && Math.abs(p._wOffZ) < 0.02 && tx === 0 && tz === 0) {
              p._wOffX = 0; p._wOffZ = 0;
            }
            const nx = x + p._wOffX, nz = z + p._wOffZ;
            if (!waterGuard.isOnForbiddenWater(nx, nz, 0.35)) {
              let ny = surfaceYAt(nx, nz);
              const swN = solidGrounder.findSlabSwallowingFeet(nx, ny, nz);
              if (swN) ny = swN.slabY + 0.015;
              if (!solidGrounder.hitsSolidWall(nx, ny, nz, 0.24)) {
                x = nx; z = nz; y = ny;
              } else if (tx !== 0 || tz !== 0) {
                const fx2 = x + tx, fz2 = z + tz;
                let fy2 = surfaceYAt(fx2, fz2);
                const swF = solidGrounder.findSlabSwallowingFeet(fx2, fy2, fz2);
                if (swF) fy2 = swF.slabY + 0.015;
                if (!waterGuard.isOnForbiddenWater(fx2, fz2, 0.35) && !solidGrounder.hitsSolidWall(fx2, fy2, fz2, 0.24)) {
                  p._wOffX = tx; p._wOffZ = tz;
                  x = fx2; z = fz2; y = fy2;
                }
              } else {
                p._wOffX = 0; p._wOffZ = 0;
              }
            }
          }
        }
        // 近景行人主动礼让主角与对向错肩避让（消除行人与主角及行人之间穿身！）
        if (p.mode === 'walk' && p.fixedY == null && (!hasCam || ((x - camX) * (x - camX) + (z - camZ) * (z - camZ)) <= 1850)) {
          const yielded = computePedestrianYieldTarget({
            p, x, y, z, yaw, heroPos, pedGrid, pedCell: PED_CELL, grpDt, waterGuard, surfaceYAt, solidGrounder,
          });
          if (yielded) { x = yielded.x; y = yielded.y; z = yielded.z; }
        }
        let d2 = Infinity;
        const baseSc = p.scale * scMul;
        // 真实步频严格对齐水平位移 ÷ 单周期步幅（成人约 1.24m/周期 × 体型比例），彻底根除滑步漂移！
        const effStride = Math.max(0.75, 1.24 * baseSc);
        const effAnimSpeed = isMoving && moveSpeed > 0.05 ? Math.min(2.4, moveSpeed / effStride) : 0.0;
        p._animPhase = (p._animPhase ?? p.phase * 0.35) + (effAnimSpeed > 0 ? grpDt * effAnimSpeed : 0);
        if (hasCam) {
          const rdx = x - camX, rdz = z - camZ;
          d2 = rdx * rdx + rdz * rdz;
          if (d2 > CROWD_RENDER_R2) return;
          if (nearList && d2 <= HUMAN_NEAR_R2) {
            grpFoundNear = true;
            nearList.push({
              ref: p,
              x,
              y,
              z,
              yaw,
              scale: baseSc,
              tint: p.tint,
              tintStrength: grp.tintStrength,
              dna: p._dna || null,
              isMoving,
              phase: p.phase,
              animSpeed: isMoving ? Math.max(0.55, effAnimSpeed) : 0.85,
              d2,
            });
          }
        }
        if (humanNearOccupied.size > 0 && humanNearOccupied.has(p)) return;
        if (activeCount >= cap) return;
        const dna = p._dna;
        if (dna) {
          writeFlatMatrix(arr, activeCount, x, y, z, yaw, baseSc * dna.shoulderScale, baseSc * dna.heightScale, baseSc * dna.torsoDepth);
        } else {
          writeFlatMatrix(arr, activeCount, x, y, z, yaw, baseSc);
        }
        if (colArr) {
          const co = activeCount * 3;
          colArr[co] = p._r ?? 1; colArr[co + 1] = p._g ?? 1; colArr[co + 2] = p._b ?? 1;
        }
        if (animArr) {
          const ao = activeCount * 4;
          animArr[ao] = p._a0 ?? 0; animArr[ao + 1] = p._a1 ?? 1.75; animArr[ao + 2] = p._a2 ?? 0; animArr[ao + 3] = p._a3 ?? 1;
        }
        if (morphDriver) {
          morphDriver.setPhase(activeCount, p._animPhase, isMoving ? 1.0 : 0.0);
        }
        activeCount++;
      };

      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.mode !== 'walk') {
          if (hasCam) {
            const idx = p.x - camX, idz = p.z - camZ;
            if ((idx * idx + idz * idz) > CROWD_DRAW_R2) continue;
          }
          emitPerson(p, p.x, p.y, p.z, p.yaw);
          continue;
        }

        const pSched = timeState.getClassSchedule(p.socialClass ?? 'merchant');
        const speedMul = pSched.speedMul;
        let stepDt = grpDt;
        const wasHiddenFar = Boolean(p._hiddenFar);

        // --- A. 《天际线》路网节点图步行市民 ---
        if (p.isGraph) {
          if (hasCam) {
            const cdx = p.curX - camX, cdz = p.curZ - camZ;
            const dist2 = cdx * cdx + cdz * cdz;
            if (dist2 > CROWD_DRAW_R2) {
              if (p.dwellTimer > 0) {
                p.dwellTimer -= safeDt;
                if (p.dwellTimer <= 0) assignNextGraphTrip(p, 'pedestrian', timeState, closedKey, 0);
              } else {
                const farClear = isPointInCordon(p.curX, p.curZ, 0.8);
                const nd = p.dist + p.baseSpeed * speedMul * (farClear ? 1.75 : 1.0) * safeDt;
                const sampFar = nd >= p.poly.totalLen ? p.poly.totalLen : nd;
                sampleArcPolyline(p.poly, sampFar, sampleScratch, p.segIdx);
                if (!isBlockedByImperialCordon(p.curX, p.curZ, sampleScratch.x, sampleScratch.z, 0.8)) {
                  if (nd >= p.poly.totalLen) {
                    p.dist = p.poly.totalLen;
                    p.curX = sampleScratch.x; p.curZ = sampleScratch.z;
                    p.ux = sampleScratch.ux; p.uz = sampleScratch.uz;
                    p.curYaw = sampleScratch.yaw; p.segIdx = sampleScratch.segIdx;
                    p.dwellTimer = pSched.dwell[0] + rng() * Math.max(0.5, pSched.dwell[1] - pSched.dwell[0]);
                  } else {
                    p.dist = nd;
                    p.curX = sampleScratch.x; p.curZ = sampleScratch.z;
                    p.ux = sampleScratch.ux; p.uz = sampleScratch.uz;
                    p.curYaw = sampleScratch.yaw; p.segIdx = sampleScratch.segIdx;
                  }
                }
              }
              p._hiddenFar = true;
              continue;
            }
          }
          p._hiddenFar = false;
          if (wasHiddenFar) {
            for (let nudge = 0; nudge < 4; nudge++) {
              if (!isPedBlockedByVehicle(p, p.curX, p.curZ) && !(activeClosedGates.length > 0 && isPointInClosedGate(p.curX, p.curZ, 1.8))) break;
              p.dist = THREE.MathUtils.clamp(p.dist + (nudge % 2 === 0 ? 1.8 : -2.4), 0, p.poly.totalLen);
              sampleArcPolyline(p.poly, p.dist, sampleScratch, p.segIdx);
              p.curX = sampleScratch.x; p.curZ = sampleScratch.z;
              p.ux = sampleScratch.ux; p.uz = sampleScratch.uz;
              p.curYaw = sampleScratch.yaw; p.segIdx = sampleScratch.segIdx;
            }
            p.curY = surfaceYAt(p.curX, p.curZ);
          }
          if (hasCam) {
            const cdx = p.curX - camX, cdz = p.curZ - camZ;
            if (cdx * cdx + cdz * cdz > 144400) {
              if ((p.id & 1) !== (updateFrameTick & 1)) {
                emitPerson(p, p.curX, p.curY, p.curZ, p.curYaw);
                continue;
              }
              stepDt = safeDt * 2;
            }
          }

          if (activeClosedGates.length > 0 && isPointInClosedGate(p.curX, p.curZ, 1.4)) {
            const backDist = Math.max(0, p.dist - 2.8);
            sampleArcPolyline(p.poly, backDist, sampleScratch, p.segIdx);
            if (!waterGuard.isOnForbiddenWater(sampleScratch.x, sampleScratch.z, 0.35)) {
              p.dist = backDist;
              p.curX = sampleScratch.x; p.curZ = sampleScratch.z;
              p.curY = surfaceYAt(p.curX, p.curZ);
              p.ux = sampleScratch.ux; p.uz = sampleScratch.uz;
              p.curYaw = sampleScratch.yaw; p.segIdx = sampleScratch.segIdx;
            }
            emitPerson(p, p.curX, p.curY, p.curZ, p.curYaw);
            continue;
          }

          if (p.dwellTimer > 0) {
            p.dwellTimer -= stepDt;
            if (p.dwellTimer <= 0) {
              assignNextGraphTrip(p, 'pedestrian', timeState, closedKey, 0);
            }
            emitPerson(p, p.curX, p.curY, p.curZ, p.curYaw);
            continue;
          }

          const inCordonClear = isPointInCordon(p.curX, p.curZ, 0.8);
          const urgentYield = p._urgentClear === updateFrameTick;
          const liveSpeed = p.baseSpeed * speedMul * (inCordonClear ? 1.75 : (urgentYield ? 1.65 : 1.0));
          const nd = p.dist + liveSpeed * stepDt;
          const reachedEnd = nd >= p.poly.totalLen;
          const sampDist = reachedEnd ? p.poly.totalLen : nd;
          sampleArcPolyline(p.poly, sampDist, sampleScratch, p.segIdx);
          const nx = sampleScratch.x, nz = sampleScratch.z;
          const blocked = (activeClosedGates.length > 0 && isPointInClosedGate(nx, nz, 1.6))
            || isBlockedByImperialCordon(p.curX, p.curZ, nx, nz, 0.8)
            || isPedBlockedByVehicle(p, nx, nz)
            || (!urgentYield && isPedBlockedByCrowd(p, nx, nz, sampleScratch.ux, sampleScratch.uz));

          if (!blocked) {
            p.dist = sampDist;
            p.curX = nx; p.curZ = nz;
            p.curY = surfaceYAt(nx, nz);
            p.ux = sampleScratch.ux; p.uz = sampleScratch.uz;
            p.curYaw = sampleScratch.yaw;
            p.segIdx = sampleScratch.segIdx;
            if (reachedEnd) {
              p.dwellTimer = pSched.dwell[0] + rng() * Math.max(0.5, pSched.dwell[1] - pSched.dwell[0]);
            }
          }
          emitPerson(p, p.curX, p.curY, p.curZ, p.curYaw, !blocked && p.dwellTimer <= 0, !blocked ? liveSpeed : 0);
          continue;
        }

        // --- B. 亲水堤岸 / 御廊 / 广场 / 坊巷 / 城墙巡兵（一律端头平滑折返，零瞬移！） ---
        if (hasCam) {
          const cdx = p.curX - camX, cdz = p.curZ - camZ;
          const dist2 = cdx * cdx + cdz * cdz;
          if (dist2 > CROWD_DRAW_R2) {
            let ft = p.t + p.dir * p.speed * speedMul * safeDt;
            if (ft > 1) { ft = 1; p.dir = -1; }
            else if (ft < 0) { ft = 0; p.dir = 1; }
            p.t = ft;
            p.curX = p.x0 + (p.x1 - p.x0) * ft;
            p.curZ = p.z0 + (p.z1 - p.z0) * ft;
            if (p.riverSide) {
              const hw = groundAt.bianRiverHalfWAt ? groundAt.bianRiverHalfWAt(p.curX) : BIANLIANG_SPEC.bianRiverHalfW;
              p.curZ = groundAt.bianRiverCenterZ(p.curX) + p.riverSide * (hw + p.riverOffset);
            }
            p._hiddenFar = true;
            continue;
          }
        }
        p._hiddenFar = false;
        if (wasHiddenFar && p.fixedY == null) {
          for (let nudge = 0; nudge < 4; nudge++) {
            if (!isPedBlockedByVehicle(p, p.curX, p.curZ) && !(activeClosedGates.length > 0 && isPointInClosedGate(p.curX, p.curZ, 1.8))) break;
            const stepT = (1.8 / p.len) * (nudge % 2 === 0 ? 1 : -2);
            p.t = THREE.MathUtils.clamp(p.t + stepT, 0.01, 0.99);
            p.curX = p.x0 + (p.x1 - p.x0) * p.t;
            p.curZ = p.z0 + (p.z1 - p.z0) * p.t;
            if (p.riverSide) {
              const hw = groundAt.bianRiverHalfWAt ? groundAt.bianRiverHalfWAt(p.curX) : BIANLIANG_SPEC.bianRiverHalfW;
              p.curZ = groundAt.bianRiverCenterZ(p.curX) + p.riverSide * (hw + p.riverOffset);
            }
          }
          p.curY = surfaceYAt(p.curX, p.curZ);
        }
        if (hasCam) {
          const cdx = p.curX - camX, cdz = p.curZ - camZ;
          if (cdx * cdx + cdz * cdz > 144400) {
            if ((p.id & 1) !== (updateFrameTick & 1)) {
              emitPerson(p, p.curX, p.curY, p.curZ, p.curYaw);
              continue;
            }
            stepDt = safeDt * 2;
          }
        }

        if (p.fixedY == null && activeClosedGates.length > 0 && isPointInClosedGate(p.curX, p.curZ, 1.4)) {
          const backT = THREE.MathUtils.clamp(p.t - p.dir * (2.8 / p.len), 0.0, 1.0);
          const bx = p.x0 + (p.x1 - p.x0) * backT;
          const bz = p.z0 + (p.z1 - p.z0) * backT;
          if (!waterGuard.isOnForbiddenWater(bx, bz, 0.35)) {
            p.t = backT; p.curX = bx; p.curZ = bz; p.curY = surfaceYAt(bx, bz);
          }
          emitPerson(p, p.curX, p.curY, p.curZ, p.curYaw);
          continue;
        }

        // 城防与御街巡逻兵队：采用 C1 连续闭合跑道双列循环（去程 +laneHalfW -> 端头半圆弧平滑调头 -> 回程 -laneHalfW），彻底根除瞬间后转与队员互穿！
        if (p.isPatrol && p.loopLen > 0) {
          const mps = (p.patrolSpeedMps || 1.48) * speedMul;
          const nextDist = (p.loopDist + mps * stepDt) % p.loopLen;
          const L = p.len, R = p.laneHalfW, A = p.turnArcLen;
          let nx, nz, tx, tz;
          if (nextDist <= L) {
            const frac = nextDist / L;
            nx = p.x0 + (p.x1 - p.x0) * frac + p.rx * R;
            nz = p.z0 + (p.z1 - p.z0) * frac + p.rz * R;
            tx = p.ux; tz = p.uz;
          } else if (nextDist <= L + A) {
            const th = ((nextDist - L) / A) * Math.PI;
            const c = Math.cos(th), s = Math.sin(th);
            nx = p.x1 + p.rx * (R * c) + p.ux * (R * s);
            nz = p.z1 + p.rz * (R * c) + p.uz * (R * s);
            tx = -p.rx * s + p.ux * c;
            tz = -p.rz * s + p.uz * c;
          } else if (nextDist <= L * 2 + A) {
            const frac = 1 - (nextDist - L - A) / L;
            nx = p.x0 + (p.x1 - p.x0) * frac - p.rx * R;
            nz = p.z0 + (p.z1 - p.z0) * frac - p.rz * R;
            tx = -p.ux; tz = -p.uz;
          } else {
            const th = ((nextDist - L * 2 - A) / A) * Math.PI;
            const c = Math.cos(th), s = Math.sin(th);
            nx = p.x0 - p.rx * (R * c) - p.ux * (R * s);
            nz = p.z0 - p.rz * (R * c) - p.uz * (R * s);
            tx = p.rx * s - p.ux * c;
            tz = p.rz * s - p.uz * c;
          }
          const blocked = p.fixedY == null && (
            (activeClosedGates.length > 0 && isPointInClosedGate(nx, nz, 1.6))
            || isBlockedByImperialCordon(p.curX, p.curZ, nx, nz, 0.8)
            || isPedBlockedByVehicle(p, nx, nz)
          );
          if (!blocked) {
            p.loopDist = nextDist;
            p.curX = nx; p.curZ = nz;
            p.curY = p.fixedY != null ? p.fixedY : surfaceYAt(nx, nz);
            p.curYaw = Math.atan2(tx, tz);
          }
          emitPerson(p, p.curX, p.curY, p.curZ, p.curYaw, !blocked, !blocked ? mps : 0);
          continue;
        }

        let nt = p.t + p.dir * p.speed * speedMul * stepDt;
        let ndir = p.dir;
        if (nt > 1) { nt = 1; ndir = -1; }
        else if (nt < 0) { nt = 0; ndir = 1; }

        let nx = p.x0 + (p.x1 - p.x0) * nt;
        let nz = p.z0 + (p.z1 - p.z0) * nt;
        let dx = (p.x1 - p.x0) * ndir;
        let dz = (p.z1 - p.z0) * ndir;
        if (p.riverSide) {
          const hw = groundAt.bianRiverHalfWAt ? groundAt.bianRiverHalfWAt(nx) : BIANLIANG_SPEC.bianRiverHalfW;
          const cz = groundAt.bianRiverCenterZ(nx);
          const czAhead = groundAt.bianRiverCenterZ(nx + (dx >= 0 ? 3.0 : -3.0));
          nz = cz + p.riverSide * (hw + p.riverOffset);
          dz = (czAhead - cz) * (Math.abs(dx) / 3.0);
        }

        const dirLen = Math.hypot(dx, dz) || 1;
        const blocked = p.fixedY == null && (
          (activeClosedGates.length > 0 && isPointInClosedGate(nx, nz, 1.6))
          || isBlockedByImperialCordon(p.curX, p.curZ, nx, nz, 0.8)
          || isPedBlockedByVehicle(p, nx, nz)
          || (!p.isPatrol && isPedBlockedByCrowd(p, nx, nz, dx / dirLen, dz / dirLen))
        );

        if (!blocked) {
          p.t = nt; p.dir = ndir; p.curX = nx; p.curZ = nz;
          p.curY = p.fixedY != null ? p.fixedY : surfaceYAt(nx, nz);
          p.curYaw = Math.atan2(dx, dz);
        }

        const laneMetersPerSec = (p.speed || 0) * (p.len || 1) * speedMul;
        emitPerson(p, p.curX, p.curY, p.curZ, p.curYaw, !blocked, !blocked ? laneMetersPerSec : 0);
      }

      grp._hasNear = grpFoundNear;
      mesh.count = activeCount;
      mesh.visible = activeCount > 0;
      if (activeCount > 0) {
        markBufRange(mesh.instanceMatrix, activeCount, 16);
        if (colAttr) markBufRange(colAttr, activeCount, 3);
        if (animAttr) markBufRange(animAttr, activeCount, 4);
        // 12 类人物分批错峰提交小型 180 行 morphTexture（每帧仅传 2-3 张 5KB 小纹理，根除 WebGPU Staging 阻塞！）
        if (morphDriver && ((g % 4) === (updateFrameTick % 4) || updateFrameTick < 4)) morphDriver.commit();
      }
    }

    // 3b) 刷新近景 <= 24m 真骨骼 SkinnedMesh 人物池（全局硬上限 <= 12 名最近百姓 + 按需懒建每帧最多 1 组！）
    if (humanNearPools && hasCam) {
      humanNearOccupied.clear();
      globalBlHumanCands.length = 0;
      for (const archId in humanNearCands) {
        const list = humanNearCands[archId];
        for (let i = 0; i < list.length; i++) {
          list[i]._archId = archId;
          globalBlHumanCands.push(list[i]);
        }
        list.length = 0;
      }
      if (globalBlHumanCands.length > MAX_BL_SKINNED_HUMANS) {
        globalBlHumanCands.sort((a, b) => a.d2 - b.d2);
        globalBlHumanCands.length = MAX_BL_SKINNED_HUMANS;
      }
      for (let i = 0; i < globalBlHumanCands.length; i++) {
        const c = globalBlHumanCands[i];
        humanNearCands[c._archId].push(c);
      }
      let lazyCreatedBlPool = 0;
      for (const archId in humanNearCands) {
        const cands = humanNearCands[archId];
        let pool = humanNearPools[archId];
        if (!pool && cands.length > 0 && lazyCreatedBlPool < 1 && humanPackRef?.[archId]?.sourceScene) {
          lazyCreatedBlPool++;
          const entry = humanPackRef[archId];
          pool = createHumanNearSkinnedLODPool({
            parent: crowdRoot,
            sourceScene: entry.sourceScene,
            srcMaterial: entry.srcMaterial,
            walkClip: entry.walkClip,
            idleClip: entry.idleClip,
            maxSlots: Math.min(3, HUMAN_NEAR_LOD_BUDGET[archId] || 2),
            baseScale: entry.baseScale ?? 1.0,
            yOffset: entry.yOffset ?? 0,
            rotY: 0,
            maxDist: 24,
            tintStrength: archId === 'song-official' ? 0.90 : 0.84,
            name: `bianliang-human-skinned-lod-${archId}`,
          });
          humanNearPools[archId] = pool;
        }
        if (pool) {
          const occ = pool.update(safeDt, cands);
          for (const ref of occ) humanNearOccupied.add(ref);
        }
      }
    }
    if (useBrowserMorph) {
      updateSkinnedShowcaseActors(safeDt, camPos, 32);
    }

    // 白昼/黄昏（nf < 0.52）彻底隐藏所有手提灯笼，仅在深宵夜色（nf >= 0.52）于 240m 内为少量空手夜行百姓展现宋式竹柄小宫灯！
    if (nf < 0.52) {
      handLanternInst.count = 0;
      handLanternInst.visible = false;
    } else {
      const lArr = handLanternInst.instanceMatrix.array;
      const LANTERN_R2 = 240 * 240;
      let lActive = 0;
      for (let i = 0; i < lanternBearers.length; i++) {
        const p = lanternBearers[i];
        const bx = p.mode === 'walk' ? (p.curX ?? p.x0 ?? 0) : p.x;
        const bz = p.mode === 'walk' ? (p.curZ ?? p.z0 ?? 0) : p.z;
        if (hasCam) {
          const ldx = bx - camX, ldz = bz - camZ;
          if (ldx * ldx + ldz * ldz > LANTERN_R2) continue;
        }
        const by = p.mode === 'walk' ? (p.curY ?? BIANLIANG_SPEC.cityGroundY) : p.y;
        const yaw = p.mode === 'walk' ? (p.curYaw ?? 0) : p.yaw;
        const handR = 0.28 * (p.scale || 1.25);
        const hx = bx + Math.cos(yaw) * handR + Math.sin(yaw) * 0.14;
        const hz = bz - Math.sin(yaw) * handR + Math.cos(yaw) * 0.14;
        writeFlatMatrix(lArr, lActive++, hx, by + 0.96 * (p.scale || 1.25) / 1.25, hz, yaw, 1.0);
      }
      handLanternInst.count = lActive;
      handLanternInst.visible = lActive > 0;
      if (lActive > 0) handLanternInst.instanceMatrix.needsUpdate = true;
    }

    const activeBirdMesh = morphCraneMesh || birdMesh;
    const birdCap = activeBirdMesh.instanceMatrix.count;
    const birdScaleMul = morphCraneMesh ? 0.72 : 1.0;
    let activeBirds = 0;
    for (let b = 0; b < birdData.length; b++) {
      const bd = birdData[b];
      bd.angle += bd.angSpeed * safeDt;
      if (activeBirds >= birdCap) continue;
      const x = bd.cx + Math.cos(bd.angle) * bd.radius;
      const z = bd.cz + Math.sin(bd.angle) * bd.radius;
      if (compactVehicles) {
        const dx = x - camX, dz = z - camZ;
        if (dx * dx + dz * dz > CRANE_DRAW_R2) continue;
      }
      const yaw = Math.atan2(-Math.sin(bd.angle) * bd.angSpeed, Math.cos(bd.angle) * bd.angSpeed);
      mPos.set(x, bd.alt + Math.sin(time * 1.4 + bd.phase) * 2.8, z);
      mEuler.set(0, yaw, bd.angSpeed > 0 ? -0.22 : 0.22);
      mQuat.setFromEuler(mEuler); mScale.setScalar(bd.scale * birdScaleMul); mMat.compose(mPos, mQuat, mScale);
      activeBirdMesh.setMatrixAt(activeBirds, mMat);
      if (morphCraneDriver) {
        morphCraneDriver.setPhase(activeBirds, time * 0.90 + bd.phase * 0.28, 1.0);
      }
      activeBirds++;
    }
    activeBirdMesh.count = activeBirds;
    activeBirdMesh.visible = activeBirds > 0;
    if (activeBirds > 0) {
      markBufRange(activeBirdMesh.instanceMatrix, activeBirds, 16);
      if (morphCraneDriver && ((updateFrameTick & 1) === 1 || updateFrameTick < 3)) morphCraneDriver.commit();
    }

    // 近景 26m 坊巷中华田园犬按需懒建真实骨骼 LOD0 SkinnedMesh（最多 4 槽），中远景走轻量 1.9k 面 LOD1 Morph！
    const dogGroupForLOD = dynamicAnimalGroups.find(g => g.key === 'dog');
    if (dogGroupForLOD && hasCam) {
      if (!foxNearLOD && dogPackAsset?.sourceScene && dogPackAsset?.clip) {
        let hasNearDog = false;
        const nearR2 = 26 * 26;
        for (let di = 0; di < dogGroupForLOD.entries.length; di++) {
          const de = dogGroupForLOD.entries[di];
          if (de._hiddenFar) continue;
          const dx = (de.motion === 'orbit' ? de.cx : de.curX) - camX;
          const dz = (de.motion === 'orbit' ? de.cz : de.curZ) - camZ;
          if (dx * dx + dz * dz <= nearR2) { hasNearDog = true; break; }
        }
        if (hasNearDog) {
          foxNearLOD = createNearSkinnedLODPool({
            parent: crowdRoot,
            sourceScene: dogPackAsset.sourceScene,
            clip: dogPackAsset.clip,
            runClip: dogPackAsset.runClip,
            maxSlots: Math.min(4, dogPackAsset.nearLODSlots ?? 4),
            baseScale: dogPackAsset.baseScale,
            yOffset: dogPackAsset.yOffset,
            rotY: dogPackAsset.rotY ?? 0,
            maxDist: Math.min(26, dogPackAsset.nearLODDist ?? 26),
            name: 'bianliang-dog-skinned-lod',
          });
        }
      }
      if (foxNearLOD) {
        const dogLodScaleMul = dogGroupForLOD.scaleMul ?? 0.68;
        const dogSchedNear = timeState.getClassSchedule('dog');
        foxNearOccupied = foxNearLOD.update(safeDt, dogGroupForLOD.entries, camPos, (e) => {
          if (e._hiddenFar) return null;
          const effSc = (e.scale ?? 1.5) * dogLodScaleMul;
          const strideLen = 0.94 * Math.max(0.65, effSc);
          if (e.motion === 'graph') {
            const spd = e.dwellTimer > 0 ? 0.0 : (e.baseSpeed ?? 1.65) * dogSchedNear.speedMul;
            const rate = spd > 0.05 ? Math.min(2.4, spd / strideLen) : 0.0;
            return { x: e.curX, y: surfaceYAt(e.curX, e.curZ), z: e.curZ, yaw: e.curYaw, scale: effSc, tint: e._tintHex ?? 0xffffff, animSpeed: rate, useRun: spd > 2.25, runSpeed: spd / (strideLen * 1.45) };
          }
          if (e.motion === 'orbit') {
            const ox = e.cx + Math.cos(e.angle) * e.rx;
            const oz = e.cz + Math.sin(e.angle) * e.rz;
            const oy = e.useSurfaceY ? surfaceYAt(ox, oz) : Math.max(2.1, sampleMeshY(ox, oz) - 0.04);
            const vx = -Math.sin(e.angle) * e.rx * e.angSpeed;
            const vz = Math.cos(e.angle) * e.rz * e.angSpeed;
            const spd = Math.hypot(vx, vz);
            const oyaw = Math.atan2(vx, vz);
            const rate = Math.min(2.2, Math.max(0.45, spd / strideLen));
            return { x: ox, y: oy, z: oz, yaw: oyaw, scale: effSc, tint: e._tintHex ?? 0xffffff, animSpeed: rate, useRun: spd > 2.25 };
          }
          return null;
        });
      } else {
        foxNearOccupied = null;
      }
    } else {
      foxNearOccupied = null;
    }

    const dogSched = timeState.getClassSchedule('dog');
    for (let g = 0; g < dynamicAnimalGroups.length; g++) {
      const grp = dynamicAnimalGroups[g];
      const { key, mesh, entries, animAttr, morphDriver } = grp;
      if (key === 'donkey') continue;
      grp.accumDt = (grp.accumDt || 0) + safeDt;
      if (compactVehicles && updateFrameTick >= 4 && ((g & 1) !== (updateFrameTick & 1))) continue;
      const aDt = compactVehicles ? Math.min(0.10, grp.accumDt) : grp.accumDt;
      grp.accumDt = 0;
      const aCap = mesh.instanceMatrix.count;
      const arr = mesh.instanceMatrix.array;
      const colAttr = mesh.instanceColor;
      const colArr = colAttr?.array;
      const animArr = animAttr?.array;
      const scMul = grp.scaleMul ?? 1.0;
      const mSpeed = grp.morphSpeedMul ?? 1.0;
      let activeCount = 0;
      const isAquaticGrp = key === 'koi' || key === 'mallard' || key === 'egret';
      const emitAnimal = (e, rawX, rawY, rawZ, yaw, idx = -1, isMoving = true) => {
        if (activeCount >= aCap) return;
        if (key === 'dog' && foxNearOccupied && idx >= 0 && foxNearOccupied.has(idx)) return;
        let x = rawX, y = rawY, z = rawZ;
        if (solidGrounder && !isAquaticGrp && solidGrounder.hitsSolidWall(x, y, z, 0.24)) {
          const rx = Math.cos(yaw), rz = -Math.sin(yaw);
          for (const off of [1.0, -1.0, 2.0, -2.0]) {
            const cx = x + rx * off, cz = z + rz * off;
            if (waterGuard.isOnForbiddenWater(cx, cz, 0.40)) continue;
            const cy = surfaceYAt(cx, cz);
            if (!solidGrounder.hitsSolidWall(cx, cy, cz, 0.24) && !solidGrounder.findSlabSwallowingFeet(cx, cy, cz)) {
              x = cx; y = cy; z = cz;
              break;
            }
          }
        }
        if (hasCam) {
          const rdx = x - camX, rdz = z - camZ;
          if (rdx * rdx + rdz * rdz > ANIMAL_DRAW_R2) return;
        }
        writeFlatMatrix(arr, activeCount, x, y, z, yaw, e.scale * scMul);
        if (colArr) {
          const co = activeCount * 3;
          colArr[co] = e._r ?? 1; colArr[co + 1] = e._g ?? 1; colArr[co + 2] = e._b ?? 1;
        }
        if (animArr) {
          const ao = activeCount * 4;
          animArr[ao] = e._a0 ?? 0; animArr[ao + 1] = e._a1 ?? 5.5; animArr[ao + 2] = isMoving ? (e._a2 ?? 0.16) : 0.0; animArr[ao + 3] = e._a3 ?? 0.08;
        }
        if (morphDriver) {
          morphDriver.setPhase(activeCount, time * mSpeed + (e.phase ?? 0) * 0.35, isMoving ? 1.0 : 0.0);
        }
        activeCount++;
      };
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (e.motion === 'static') {
          emitAnimal(e, e.x, e.y, e.z, e.yaw, i, false);
          continue;
        }
        if (e.motion === 'graph') {
          let stepDt = aDt;
          if (hasCam) {
            const adx = e.curX - camX, adz = e.curZ - camZ;
            const ad2 = adx * adx + adz * adz;
            if (ad2 > CROWD_DRAW_R2) {
              e._hiddenFar = true;
              continue;
            }
            e._hiddenFar = false;
            if (ad2 > 144400) {
              if ((i & 1) !== (updateFrameTick & 1)) {
                emitAnimal(e, e.curX, surfaceYAt(e.curX, e.curZ), e.curZ, e.curYaw, i, e.dwellTimer <= 0);
                continue;
              }
              stepDt = safeDt * 2;
            }
          }
          if (e.dwellTimer > 0) {
            e.dwellTimer -= stepDt;
            if (e.dwellTimer <= 0) assignNextGraphTrip(e, 'dog', timeState, closedKey, 380);
          } else {
            const dogClear = isPointInCordon(e.curX, e.curZ, 0.8);
            const nd = e.dist + e.baseSpeed * dogSched.speedMul * (dogClear ? 1.75 : 1.0) * stepDt;
            const reached = nd >= e.poly.totalLen;
            sampleArcPolyline(e.poly, reached ? e.poly.totalLen : nd, sampleScratch, e.segIdx);
            if (!(activeClosedGates.length > 0 && isPointInClosedGate(sampleScratch.x, sampleScratch.z, 1.5))
              && !isBlockedByImperialCordon(e.curX, e.curZ, sampleScratch.x, sampleScratch.z, 0.8)) {
              e.dist = reached ? e.poly.totalLen : nd;
              e.curX = sampleScratch.x;
              e.curZ = sampleScratch.z;
              e.curYaw = sampleScratch.yaw;
              e.segIdx = sampleScratch.segIdx;
              if (reached) {
                e.dwellTimer = dogSched.dwell[0] + rng() * Math.max(0.5, dogSched.dwell[1] - dogSched.dwell[0]);
              }
            }
          }
          emitAnimal(e, e.curX, surfaceYAt(e.curX, e.curZ), e.curZ, e.curYaw, i, e.dwellTimer <= 0);
          continue;
        }
        if (e.motion !== 'orbit') continue;
        let stepDt = aDt;
        if (hasCam) {
          const adx = e.cx - camX, adz = e.cz - camZ;
          const ad2 = adx * adx + adz * adz;
          if (ad2 > CROWD_DRAW_R2) {
            e._hiddenFar = true;
            continue;
          }
          e._hiddenFar = false;
          if (ad2 > 144400) {
            if ((i & 1) !== (updateFrameTick & 1)) {
              const x0 = e.cx + Math.cos(e.angle) * e.rx;
              const z0 = e.cz + Math.sin(e.angle) * e.rz;
              const yaw0 = Math.atan2(-Math.sin(e.angle) * e.rx * e.angSpeed, Math.cos(e.angle) * e.rz * e.angSpeed);
              const y0 = e.useSurfaceY ? surfaceYAt(x0, z0) : (e.useGroundY ? Math.max(surfaceYAt(x0, z0), sampleMeshY(x0, z0) - 0.02) : e.y);
              emitAnimal(e, x0, y0, z0, yaw0, i, true);
              continue;
            }
            stepDt = safeDt * 2;
          }
        }
        e.angle += e.angSpeed * stepDt;
        const x = e.cx + Math.cos(e.angle) * e.rx;
        const z = e.cz + Math.sin(e.angle) * e.rz;
        const yaw = Math.atan2(-Math.sin(e.angle) * e.rx * e.angSpeed, Math.cos(e.angle) * e.rz * e.angSpeed);
        const y = e.useSurfaceY ? surfaceYAt(x, z) : (e.useGroundY ? Math.max(surfaceYAt(x, z), sampleMeshY(x, z) - 0.02) : e.y);
        emitAnimal(e, x, y, z, yaw, i, true);
      }
      mesh.count = activeCount;
      mesh.visible = activeCount > 0;
      if (activeCount > 0) {
        markBufRange(mesh.instanceMatrix, activeCount, 16);
        if (colAttr) markBufRange(colAttr, activeCount, 3);
        if (animAttr) markBufRange(animAttr, activeCount, 4);
        if (morphDriver && ((g % 4) === (updateFrameTick % 4) || updateFrameTick < 4)) morphDriver.commit();
      }
    }
  };

  // 玩家主动点击「偶遇圣驾出巡」瞬移圣驾至州桥时，将恰处中央御道幅面内的零星横向车马/行人沿原路网折线顺移至戒严线外，
  // 确保镜头切入瞬间圣驾前路 100% 澄澈肃穆（常规连续行进全程由实时跸路清道规则自然让行，绝不调用此函数）
  const clearRoyalWayBand = (zMin = 418, zMax = 540) => {
    for (let i = 0; i < allVehicles.length; i++) {
      const v = allVehicles[i];
      const isEW = Math.abs(v.ux) > Math.abs(v.uz);
      if (!isEW) continue;
      if (v.curZ < zMin || v.curZ > zMax || Math.abs(v.curX) >= 24.5) continue;
      for (let k = 0; k < 14 && Math.abs(v.curX) < 28.5; k++) {
        const cand = (v.dist + 12.0) % Math.max(8.0, v.poly.totalLen);
        sampleArcPolyline(v.poly, cand, sampleScratch, 0);
        if (waterGuard.isOnForbiddenWater(sampleScratch.x, sampleScratch.z, 0.35)) continue;
        v.dist = cand;
        v.curX = sampleScratch.x; v.curZ = sampleScratch.z;
        v.ux = sampleScratch.ux; v.uz = sampleScratch.uz;
        v.yaw = sampleScratch.yaw; v.segIdx = sampleScratch.segIdx;
      }
    }
    for (let i = 0; i < allWalkers.length; i++) {
      const p = allWalkers[i];
      if (!p.isGraph || p.fixedY != null) continue;
      if (p.curZ < zMin || p.curZ > zMax || Math.abs(p.curX) >= 13.5) continue;
      for (let k = 0; k < 10 && Math.abs(p.curX) < 14.5; k++) {
        p.dist = (p.dist + 12.0) % Math.max(8.0, p.poly.totalLen);
        sampleArcPolyline(p.poly, p.dist, sampleScratch, 0);
        p.curX = sampleScratch.x; p.curZ = sampleScratch.z;
        p.curY = surfaceYAt(p.curX, p.curZ);
        p.ux = sampleScratch.ux; p.uz = sampleScratch.uz;
        p.curYaw = sampleScratch.yaw; p.segIdx = sampleScratch.segIdx;
      }
    }
    for (let g = 0; g < dynamicAnimalGroups.length; g++) {
      const grp = dynamicAnimalGroups[g];
      if (grp.key === 'donkey') continue;
      for (let i = 0; i < grp.entries.length; i++) {
        const e = grp.entries[i];
        if (e.motion !== 'graph' || !e.poly) continue;
        if (e.curZ < zMin || e.curZ > zMax || Math.abs(e.curX) >= 13.5) continue;
        for (let k = 0; k < 10 && Math.abs(e.curX) < 14.5; k++) {
          e.dist = (e.dist + 12.0) % Math.max(8.0, e.poly.totalLen);
          sampleArcPolyline(e.poly, e.dist, sampleScratch, 0);
          e.curX = sampleScratch.x; e.curZ = sampleScratch.z;
          e.curYaw = sampleScratch.yaw; e.segIdx = sampleScratch.segIdx;
        }
      }
    }
  };

  update(0.016, 0, 0, null);

  return {
    root: crowdRoot,
    update,
    clearRoyalWayBand,
    resolveHeroActorCollision,
    waterGuard,
    surfaceYAt,
    trafficGraph,
    getTrafficDebug: () => allVehicles.filter(v => v.stuckTimer > 8).map(v => ({
      id: v.id, kind: v.kind, x: +v.curX.toFixed(1), z: +v.curZ.toFixed(1),
      ux: +v.ux.toFixed(2), uz: +v.uz.toFixed(2), blk: v._blk, stuck: +v.stuckTimer.toFixed(1),
      nearPeds: allWalkers.filter(p => Math.hypot(p.curX - v.curX, p.curZ - v.curZ) < 5.2).map(p => ({
        id: p.id, mode: p.mode, isGraph: !!p.isGraph, x: +p.curX.toFixed(1), z: +p.curZ.toFixed(1),
        dwell: +(p.dwellTimer || 0).toFixed(1), fixedY: p.fixedY ?? null,
      })),
    })),
    stats: {
      totalPeople,
      vehicles: carriageList.length + riderList.length,
      carriages: carriageList.length,
      riders: riderList.length,
      donkeys: donkeyEntries.length,
      banners: bannerSpecs.length,
      birds: birdCount,
      animals: totalAnimals,
      trafficGraph: trafficGraph.stats,
    },
  };
}
