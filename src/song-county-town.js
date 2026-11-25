import * as THREE from 'three/webgpu';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';
import { addSongBambooClump, COUNTY_WATERWAY_POLYLINES } from './plains-and-basins.js';
import {
  getWaterfrontPropMaterials,
  addAshlarRevetmentBlock,
  addCatenaryRope,
  addRopeWrappedBollard,
  addWickerFishTrap,
  addReedBundleProp,
  addSwanNeckDockLantern,
  populateOrganicLotusDrifts,
} from './waterfront-kit.js';
import {
  buildSongMultiStoryShop,
  buildSongBellOrDrumTower,
  buildSongConfucianTemple,
  buildSongYamenCompound,
  buildSongPleasurePavilion,
  buildSongWasheTheater,
  buildSongGentryManor,
  buildUrbanAristocratMansion,
  getSongCityLandmarkMaterials,
  createCityPatrolController,
} from './song-city-landmarks.js';
import {
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  addDougongBracketRow,
  addCraggyCliffBoulders,
} from './song-architecture-kit.js';
import { buildJiangnanPleasureBarge } from './song-treasure-ships.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
  buildSongWallParapets,
  buildSongRampartTower,
} from './song-city-wall-kit.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hash = (a, b = 0) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

// 北宋紧州望县规制 ——「清溪县城」（据《宋会要辑稿·方域门》中下县邑周二里至三里之制缩比：204m × 164m = 33,456㎡，周长 736m，城高二丈二尺即 6.8m）
export const COUNTY_TOWN_SPEC = Object.freeze({
  id: 'qingxi-county-town',
  name: '清溪县城',
  rank: 'county',
  cx: 178,
  cz: 886,
  halfX: 102, // x ∈ [76, 280]，东西阔 204m（外环西护城河 x=59、东护城河 x=297）
  halfZ: 82,  // z ∈ [804, 968]，南北深 164m（外环北护城河 z=787、南护城河 z=985，北接临江大漕埠）
  wallHeight: 6.80,
});

function distToPolyline2D(px, pz, pts) {
  let bestD2 = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][1];
    const bx = pts[i][0], bz = pts[i][1];
    const vx = bx - ax, vz = bz - az;
    const len2 = vx * vx + vz * vz || 1e-6;
    const t = clamp(((px - ax) * vx + (pz - az) * vz) / len2, 0, 1);
    const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) bestD2 = d2;
  }
  return Math.sqrt(bestD2);
}

export function createSongCountyTown({
  root: worldRoot,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  buildings,
  roads,
  boats,
  branches,
  pilingWaterPoints = [],
  detailScale = 1,
  builders: { house, ribbon, box, beam, roof, pine, consolidate, createBoat },
}) {
  const { cx, cz, halfX, halfZ } = COUNTY_TOWN_SPEC;
  const westX = cx - halfX;  // 76
  const eastX = cx + halfX;  // 280
  const northZ = cz - halfZ; // 804
  const southZ = cz + halfZ; // 968

  const townRoot = new THREE.Group();
  townRoot.name = 'qingxi-song-county-town';
  worldRoot.add(townRoot);

  // 静态城池建筑合并组（城垣、马道、四门重檐城楼、双水门水关、护城石拱桥、虹桥州桥、钟鼓楼、状元楼、县衙、河埠头全部按材质合并！）
  const staticGroup = new THREE.Group();
  staticGroup.name = 'county-town-static';
  townRoot.add(staticGroup);

  const wfMats = getWaterfrontPropMaterials(mats);
  const wallKitMats = getSongCityWallMaterials();
  const lmGlobalMats = getSongCityLandmarkMaterials();

  // 县城专属宋式营造材质（城墙采用真实世界米制顺丁青砖灰缝纹理与凹凸贴图，告别无纹理平涂方盒！）
  const townMats = {
    brick: wallKitMats.countyBrick,
    brickDark: wallKitMats.countyBrickDark,
    stoneSlab: mats.stoneSlab ?? new THREE.MeshStandardMaterial({ color: 0x7c8986, roughness: 0.86 }),
    stoneLight: new THREE.MeshStandardMaterial({ color: 0x939d96, roughness: 0.84 }),
    paleGranite: Object.assign(new THREE.MeshStandardMaterial({ color: 0xd0cbc0, roughness: 0.81 }), { userData: { isSongRoad: true } }),
    bridgeTimberDeck: Object.assign((mats.woodLight ? mats.woodLight.clone() : new THREE.MeshStandardMaterial({ color: 0xa58c5e, roughness: 0.84 })), { userData: { isSongRoad: true } }),
    mossArchStone: new THREE.MeshStandardMaterial({ color: 0x566660, roughness: 0.91 }),
    carvedReliefStone: new THREE.MeshStandardMaterial({ color: 0x86918b, roughness: 0.83 }),
    vermilion: new THREE.MeshStandardMaterial({ color: 0x8d342a, roughness: 0.78 }),
    ironGrate: new THREE.MeshStandardMaterial({ color: 0x383e40, roughness: 0.62, metalness: 0.45 }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: 0xffdf9a,
      emissive: 0xd9822b,
      emissiveIntensity: 0.55,
      roughness: 0.55,
    }),
    lanternRed: new THREE.MeshStandardMaterial({
      color: 0xc2402d,
      emissive: 0x8f2416,
      emissiveIntensity: 0.38,
      roughness: 0.65,
    }),
    plaqueGold: new THREE.MeshStandardMaterial({ color: 0xc9a85c, roughness: 0.52, metalness: 0.25 }),
    awningIndigo: new THREE.MeshStandardMaterial({ color: 0x3b596b, roughness: 0.88, side: THREE.DoubleSide }),
    awningOchre: new THREE.MeshStandardMaterial({ color: 0xb58b4c, roughness: 0.88, side: THREE.DoubleSide }),
    awningCeladon: new THREE.MeshStandardMaterial({ color: 0x56786b, roughness: 0.88, side: THREE.DoubleSide }),
    awningCloth: new THREE.MeshStandardMaterial({ color: 0xded4bc, roughness: 0.90, side: THREE.DoubleSide }),
    sack: new THREE.MeshStandardMaterial({ color: 0xc4b083, roughness: 0.95 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x5c6b52, roughness: 0.48, metalness: 0.35 }),
  };

  const flagstoneMat = mats.flagstoneRoad ?? townMats.stoneSlab;
  const gravelMat = mats.gravelRoad ?? mats.sand;
  const dirtMat = mats.dirtRoad ?? mats.sand;

  const addMesh = (parent, geom, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot[0] || rot[1] || rot[2]) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scl[0] !== 1 || scl[1] !== 1 || scl[2] !== 1) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addLantern = (parent, x, y, z, red = true, scale = 1) => {
    beam(parent, [x, y + 0.28 * scale, z], [x, y + 0.08 * scale, z], 0.018 * scale, mats.darkWood, 4);
    addMesh(
      parent,
      new THREE.SphereGeometry(0.19 * scale, 8, 6),
      red ? townMats.lanternRed : townMats.lanternGlow,
      [x, y - 0.08 * scale, z],
      [0, 0, 0],
      [1, 1.22, 1],
    );
    box(parent, [0.22 * scale, 0.05 * scale, 0.22 * scale], [x, y + 0.12 * scale, z], mats.darkWood);
    box(parent, [0.18 * scale, 0.05 * scale, 0.18 * scale], [x, y - 0.28 * scale, z], townMats.plaqueGold);
  };

  // 记录所有护城桥与穿城内河桥面拱曲线/折线，供城中推车商贩、车马与士庶行人平滑拾级过桥！
  const bridgeSpans = [];
  function bridgeDeckYAt(px, pz) {
    let bestY = -Infinity;
    for (let i = 0; i < bridgeSpans.length; i++) {
      const br = bridgeSpans[i];
      const dx = px - br.ax, dz = pz - br.az;
      const along = (dx * br.ux + dz * br.uz) / br.span;
      const rampPad = 1.35 / Math.max(4, br.span);
      if (along < -rampPad || along > 1 + rampPad) continue;
      const cross = Math.abs(-dx * br.uz + dz * br.ux);
      if (cross > br.halfWidth + 0.85) continue;
      const t = clamp(along, 0, 1);
      let y = (br.profileFn
        ? br.profileFn(t)
        : (THREE.MathUtils.lerp(br.ay, br.by, t) + Math.sin(t * Math.PI) * br.archRise)) + 0.075;
      if (along < 0) {
        const u = clamp(1 + along / rampPad, 0, 1);
        y = THREE.MathUtils.lerp(Math.max(0.85, groundAt(px, pz) + 0.06), y, u);
      } else if (along > 1) {
        const u = clamp(1 - (along - 1) / rampPad, 0, 1);
        y = THREE.MathUtils.lerp(Math.max(0.85, groundAt(px, pz) + 0.06), y, u);
      }
      if (y > bestY) bestY = y;
    }
    return bestY;
  }

  const lakeDeckZones = [];

  function walkSurfaceYAt(px, pz, { allowWater = false } = {}) {
    const rawG = groundAt(px, pz);
    let y = allowWater ? rawG : Math.max(0.65, rawG);
    if (rawG >= 0.65 && (groundAt.isInPavedZone?.(px, pz, 0.35) || (px >= 70 && px <= 286 && pz >= 798 && pz <= 974))) {
      y = Math.max(y, rawG + 0.065);
    }
    // 穿城清溪河两岸条石驳岸顶面保护
    const dCanal = distToPolyline2D(px, pz, COUNTY_WATERWAY_POLYLINES.throughCanal);
    if (dCanal >= 5.2 && dCanal <= 9.2 && rawG > 0.45) {
      y = Math.max(y, 2.24);
    }
    for (let i = 0; i < lakeDeckZones.length; i++) {
      const z = lakeDeckZones[i];
      if (px >= z.minX && px <= z.maxX && pz >= z.minZ && pz <= z.maxZ && z.topY > y) {
        y = z.topY;
      }
    }
    const bY = bridgeDeckYAt(px, pz);
    if (bY > y) y = bY;
    return y;
  }

  // 县城街巷铺筑（自动按青石板御街 / 碎石坊巷 / 夯土水巷步道选材，遇水面自动分段不断裂，全量写入 width 禁草！）
  const addTownRoad = (points, width = 4.2, kind = 'gravel') => {
    const mat = kind === 'flagstone' ? flagstoneMat : (kind === 'dirt' ? dirtMat : gravelMat);
    const yLift = kind === 'flagstone' ? 0.058 : 0.046;
    const raw = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const steps = Math.max(4, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        raw.push([THREE.MathUtils.lerp(a[0], b[0], t), THREE.MathUtils.lerp(a[1], b[1], t)]);
      }
    }
    raw.push([points.at(-1)[0], points.at(-1)[1]]);

    const allSamples = [];
    let chain = [];
    const flush = () => {
      if (chain.length >= 2) {
        const roadMesh = ribbon(townRoot, chain, width, mat);
        roadMesh.name = kind === 'flagstone' ? 'county-town-imperial-street' : 'county-town-lane';
        roads.push({ mesh: roadMesh, samples: chain, width });
        allSamples.push(...chain);
      }
      chain = [];
    };
    for (let idx = 0; idx < raw.length; idx++) {
      const [px, pz] = raw[idx];
      const gy = groundAt(px, pz);
      const bDeckY = bridgeDeckYAt(px, pz);
      const onBridge = bDeckY > 0;
      const isEndpoint = idx === 0 || idx === raw.length - 1;
      if (isEndpoint && onBridge) {
        // 桥台精确收口咬合：道路首尾端探入青石桥台，杜绝桥头脱节缝隙！
        chain.push([px, Math.max(gy + yLift, bDeckY - 0.03), pz]);
      } else if (gy >= 0.42 && !onBridge) {
        chain.push([px, gy + yLift, pz]);
      } else {
        if (chain.length >= 1 && onBridge) {
          chain.push([px, Math.max(gy + yLift, bDeckY - 0.03), pz]);
        }
        flush();
      }
    }
    flush();
    return allSamples;
  };

  const isNearWaterway = (px, pz, canalClear = 10.6, moatClear = 11.5) => {
    if (distToPolyline2D(px, pz, COUNTY_WATERWAY_POLYLINES.throughCanal) < canalClear) return true;
    if (
      distToPolyline2D(px, pz, COUNTY_WATERWAY_POLYLINES.westMoat) < moatClear ||
      distToPolyline2D(px, pz, COUNTY_WATERWAY_POLYLINES.eastMoat) < moatClear ||
      distToPolyline2D(px, pz, COUNTY_WATERWAY_POLYLINES.northMoat) < moatClear ||
      distToPolyline2D(px, pz, COUNTY_WATERWAY_POLYLINES.southMoat) < moatClear
    ) return true;
    return false;
  };

  // ============================================================================
  // 1. 宋《营造法式》收分包砖城垣、外侧雉堞射孔垛口、无缝内嵌登城马道、双水关、八敌台与四门城楼
  // ============================================================================
  const wallHeight = COUNTY_TOWN_SPEC.wallHeight; // 6.80m（宋制二丈二尺）
  const wallBottomThick = 4.24; // 底阔含收分
  const wallThick = 3.52;       // 城顶慢道净阔
  const gateHalfClear = 3.7;    // 7.4m 宽城门净宽
  const gatePierHalf = gateHalfClear + 2.5; // 6.2m

  const mamianBastionSpecs = [
    [116, northZ, 0, -1], [238, northZ, 0, -1],
    [104, southZ, 0, 1],  [238, southZ, 0, 1],
    [westX, 844, -1, 0],  [westX, 928, -1, 0],
    [eastX, 864, 1, 0],   [eastX, 932, 1, 0],
  ];

  function buildWallSegment(x0, z0, x1, z1, outwardNx, outwardNz, stairSpec = null) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 2) return;
    const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    let minG = Infinity, maxG = -Infinity;
    const probes = Math.max(4, Math.ceil(len / 4));
    for (let i = 0; i <= probes; i++) {
      const t = i / probes;
      const g = groundAt(THREE.MathUtils.lerp(x0, x1, t), THREE.MathUtils.lerp(z0, z1, t));
      minG = Math.min(minG, g);
      maxG = Math.max(maxG, g);
    }
    const baseBot = Math.min(minG - 0.45, 0.25);
    const topY = maxG + wallHeight;
    const walkTopY = topY + 0.20; // 城顶慢道青石板上表面精确高程

    const segGrp = new THREE.Group();
    segGrp.position.set(mx, 0, mz);
    segGrp.rotation.y = yaw;
    staticGroup.add(segGrp);

    // 青石须弥勒脚 + 《营造法式》上敛下丰收分顺丁青砖墙身（世界米制 UV 零拉伸！）+ 城顶青白石慢道板
    const plinthTop = maxG + 1.12;
    box(segGrp, [len + 0.28, plinthTop - baseBot, wallBottomThick + 0.38], [0, (plinthTop + baseBot) * 0.5, 0], mats.rock);
    addBatteredBrickBlock(
      segGrp,
      [len + 0.10, topY - plinthTop, wallBottomThick],
      [0, (topY + plinthTop) * 0.5, 0],
      townMats.brick,
      { batterRatio: wallThick / wallBottomThick, uvTileMeters: 1.92 },
    );
    box(segGrp, [len + 0.18, 0.20, wallThick + 0.26], [0, topY + 0.10, 0], townMats.stoneSlab);

    // 精确求取指向城外护城河方向的局部 Z 符号（Three.js 绕 Y 旋转 yaw 后局部 +Z 对应世界 (+sin(yaw), 0, +cos(yaw))）
    const localOutZ = Math.sign(Math.sin(yaw) * outwardNx + Math.cos(yaw) * outwardNz) || 1;
    const innerZ = -localOutZ * (wallThick * 0.5 - 0.18);
    const inDir = -localOutZ; // 指向城内方向

    const openCenter = stairSpec ? (stairSpec.localX ?? 0) : 0;
    const openHalf = 1.32;
    const outerGapRanges = [];
    for (const [bx, bz] of mamianBastionSpecs) {
      const lx = (bx - mx) * Math.cos(yaw) - (bz - mz) * Math.sin(yaw);
      const lz = (bx - mx) * Math.sin(yaw) + (bz - mz) * Math.cos(yaw);
      if (Math.abs(lz) < 1.2 && Math.abs(lx) < len * 0.5 - 2.0) {
        outerGapRanges.push([lx - 3.25, lx + 3.25]);
      }
    }
    buildSongWallParapets(segGrp, {
      len,
      walkTopY,
      topThick: wallThick,
      localOutZ,
      brickMat: townMats.brick,
      darkBrickMat: townMats.brickDark,
      slabMat: townMats.stoneSlab,
      roofMat: mats.roof,
      box,
      innerGapRange: stairSpec ? [openCenter - openHalf, openCenter + openHalf] : null,
      outerGapRanges,
      endInset: 0.45,
      merlonStep: 2.34,
      merlonWidth: 1.44,
      merlonHeight: 0.78,
      baseBreastHeight: 0.42,
    });

    if (stairSpec) {
      // 豁口两侧雕花青石望柱（严丝合缝收口宇墙端头！）
      for (const side of [-1, 1]) {
        const postX = openCenter + side * (openHalf + 0.16);
        box(segGrp, [0.34, 0.96, 0.38], [postX, walkTopY + 0.48, innerZ], townMats.stoneLight);
        box(segGrp, [0.42, 0.12, 0.46], [postX, walkTopY + 1.00, innerZ], townMats.stoneSlab);
      }

      // 宋制包砖贴壁登城马道（内嵌 0.28m 咬合城墙内壁，顶层平步平台与 walkTopY 零高差齐平！）
      const dirX = stairSpec.dir ?? 1;
      const stairW = 2.18;
      const stairCenterZ = inDir * (wallThick * 0.5 + stairW * 0.5 - 0.28);
      const outerRailZ = inDir * (wallThick * 0.5 + stairW - 0.28 - 0.14);
      const landLen = 2.64; // 与豁口等宽的顶层平步石平台
      const stepCount = 20;
      const stepRun = 0.76;
      const footWorldX = mx + Math.cos(yaw) * (openCenter - dirX * (landLen * 0.5 + stepCount * stepRun));
      const footWorldZ = mz - Math.sin(yaw) * (openCenter - dirX * (landLen * 0.5 + stepCount * stepRun));
      const groundBase = Math.max(0.85, Math.min(maxG, groundAt(footWorldX, footWorldZ)));
      const riseTotal = walkTopY - groundBase;

      // 顶层平步着陆平台（上表面 === walkTopY）
      const landH = walkTopY - (groundBase - 0.35);
      box(segGrp, [landLen, 0.75, stairW + 0.16], [openCenter, groundBase + 0.02, stairCenterZ], mats.rock);
      addBatteredBrickBlock(
        segGrp,
        [landLen, landH - 0.20, stairW],
        [openCenter, (groundBase - 0.35) + (landH - 0.20) * 0.5, stairCenterZ],
        townMats.brick,
        { batterRatio: 0.96, uvTileMeters: 1.92 },
      );
      box(segGrp, [landLen + 0.08, 0.20, stairW + 0.10], [openCenter, walkTopY - 0.10, stairCenterZ], townMats.stoneSlab);
      // 平台外沿护栏与转角望柱
      addBatteredBrickBlock(segGrp, [landLen + 0.06, 0.68, 0.26], [openCenter, walkTopY + 0.34, outerRailZ], townMats.brickDark, { batterRatio: 0.98 });
      box(segGrp, [landLen + 0.12, 0.09, 0.34], [openCenter, walkTopY + 0.72, outerRailZ], townMats.stoneSlab);
      const turnPostX = openCenter + dirX * (landLen * 0.5 - 0.16);
      box(segGrp, [0.32, 0.94, 0.32], [turnPostX, walkTopY + 0.47, outerRailZ], townMats.stoneLight);

      // 20 级实心包砖斜腋阶梯 + 青白石踏面条石 + 阶梯式护栏扶手 + 可行走碰撞体
      for (let s = 0; s < stepCount; s++) {
        const fracTop = (stepCount - s - 0.2) / stepCount;
        const clampedTop = Math.min(walkTopY - 0.16, Math.max(groundBase + 0.18, groundBase + riseTotal * ((stepCount - s) / stepCount) - 0.12));
        const sxLocal = openCenter - dirX * (landLen * 0.5 + (s + 0.5) * stepRun);
        const bodyBot = groundBase - 0.35;
        const bodyTop = clampedTop - 0.11;
        if (bodyTop > bodyBot + 0.08) {
          box(segGrp, [stepRun + 0.06, Math.min(0.68, bodyTop - bodyBot), stairW + 0.14], [sxLocal, bodyBot + 0.34, stairCenterZ], mats.rock);
          addBatteredBrickBlock(segGrp, [stepRun + 0.04, bodyTop - bodyBot, stairW], [sxLocal, (bodyTop + bodyBot) * 0.5, stairCenterZ], townMats.brick, { batterRatio: 0.98 });
        }
        // 青白石踏板条石（略出挑压缝，彻底消除锯齿方柱感）
        box(segGrp, [stepRun + 0.14, 0.11, stairW + 0.08], [sxLocal, clampedTop - 0.055, stairCenterZ], townMats.stoneSlab);
        // 阶梯砖砌外护栏 + 石压顶
        const railH = 0.58 + 0.06 * fracTop;
        box(segGrp, [stepRun + 0.06, railH, 0.24], [sxLocal, clampedTop + railH * 0.5, outerRailZ], townMats.brickDark);
        box(segGrp, [stepRun + 0.12, 0.08, 0.30], [sxLocal, clampedTop + railH + 0.04, outerRailZ], townMats.stoneSlab);

        // 世界坐标踏步碰撞盒，支持玩家步行直登城头慢道
        const cW = Math.cos(yaw), sW = Math.sin(yaw);
        const wx = mx + cW * sxLocal + sW * stairCenterZ;
        const wz = mz - sW * sxLocal + cW * stairCenterZ;
        colliders.push({
          type: 'box',
          min: [wx - 0.9, bodyBot, wz - 1.1],
          max: [wx + 0.9, clampedTop, wz + 1.1],
        });
      }
      // 坡脚抱鼓石望柱与起步石坪
      const footPostX = openCenter - dirX * (landLen * 0.5 + stepCount * stepRun + 0.12);
      box(segGrp, [0.34, 0.92, 0.34], [footPostX, groundBase + 0.46, outerRailZ], townMats.stoneLight);
      const cW = Math.cos(yaw), sW = Math.sin(yaw);
      const lwx = mx + cW * openCenter + sW * stairCenterZ;
      const lwz = mz - sW * openCenter + cW * stairCenterZ;
      colliders.push({
        type: 'box',
        min: [lwx - 1.4, groundBase - 0.3, lwz - 1.2],
        max: [lwx + 1.4, walkTopY, lwz + 1.2],
      });
      groundAt.addPavedZone?.(
        Math.min(lwx, footWorldX) - 2.2,
        Math.max(lwx, footWorldX) + 2.2,
        Math.min(lwz, footWorldZ) - 2.2,
        Math.max(lwz, footWorldZ) + 2.2,
      );
    }

    // 城墙主体碰撞盒（含胸墙女墙，杜绝穿墙！）
    const minX = Math.min(x0, x1) - (Math.abs(z1 - z0) > Math.abs(x1 - x0) ? wallThick * 0.54 : 0.25);
    const maxX = Math.max(x0, x1) + (Math.abs(z1 - z0) > Math.abs(x1 - x0) ? wallThick * 0.54 : 0.25);
    const minZ = Math.min(z0, z1) - (Math.abs(x1 - x0) >= Math.abs(z1 - z0) ? wallThick * 0.54 : 0.25);
    const maxZ = Math.max(z0, z1) + (Math.abs(x1 - x0) >= Math.abs(z1 - z0) ? wallThick * 0.54 : 0.25);
    colliders.push({ type: 'box', min: [minX, baseBot, minZ], max: [maxX, walkTopY + 0.82, maxZ] });
    return { x0, z0, x1, z1, walkTopY, len };
  }

  // 建造两座穿城水门水关（南水门·清溪水关 [138, 968] 与 东水门·通津水关 [280, 842]）
  function buildWaterGateFortress(wx, wz, yaw, title) {
    const grp = new THREE.Group();
    grp.name = `county-water-gate-${title}`;
    grp.position.set(wx, 0, wz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    const clearHalf = 5.2;  // 10.4m 水关拱券净跨，乌篷小舟可从容穿过！
    const pierW = 3.4;      // 两侧涉水青石条石分水墩（总宽 17.2m）
    const gateD = 4.6;
    // 取两侧岸上城墙基准地面高程，确保水关城台与相邻城垣慢道无缝衔接
    const cY = Math.cos(yaw), sY = Math.sin(yaw);
    const bankA = groundAt(wx - cY * (clearHalf + pierW + 1.5), wz + sY * (clearHalf + pierW + 1.5));
    const bankB = groundAt(wx + cY * (clearHalf + pierW + 1.5), wz - sY * (clearHalf + pierW + 1.5));
    const refG = Math.max(1.45, bankA, bankB);
    const walkTopY = refG + wallHeight + 0.20;
    const archSpringY = 1.65;
    const archCrownY = 3.65;
    const totalW = (clearHalf + pierW) * 2;

    // 左右入水青石分水墩 + 水线青苔浸润带 + 包砖上墙（世界米制 UV）
    for (const side of [-1, 1]) {
      const px = side * (clearHalf + pierW * 0.5);
      box(grp, [pierW + 0.36, 2.55, gateD + 0.56], [px, 0.35, 0], mats.rock);
      box(grp, [pierW + 0.44, 0.55, gateD + 0.64], [px, 0.08, 0], wfMats.wetMossTimber);
      addBatteredBrickBlock(grp, [pierW, walkTopY - 1.82, gateD], [px, 1.62 + (walkTopY - 1.82) * 0.5, 0], townMats.brick, { batterRatio: 0.90 });
      // 船尖形分水金刚雁翅墩头
      for (const fz of [-gateD * 0.5 - 0.35, gateD * 0.5 + 0.35]) {
        const beak = box(grp, [1.15, 1.85, 1.15], [px, 0.55, fz], mats.rock);
        beak.rotation.y = Math.PI * 0.25;
      }
    }

    // 水关石拱券顶与过水铁栅栏（悬于水面 1.85m 之上，留出舟船净空）
    addBatteredBrickBlock(grp, [totalW + 0.16, walkTopY - 0.20 - archCrownY, gateD], [0, (walkTopY - 0.20 + archCrownY) * 0.5, 0], townMats.brick, { batterRatio: 0.94 });
    box(grp, [totalW + 0.32, 0.20, gateD + 0.28], [0, walkTopY - 0.10, 0], townMats.stoneSlab);
    for (const fz of [-gateD * 0.5 - 0.04, gateD * 0.5 + 0.04]) {
      const archSegs = 9;
      for (let s = 0; s < archSegs; s++) {
        const am = ((s + 0.5) / archSegs) * Math.PI;
        const vx = Math.cos(am) * (clearHalf + 0.18);
        const vy = archSpringY + Math.sin(am) * (archCrownY - archSpringY);
        const voussoir = box(grp, [1.88, 0.38, 0.26], [vx, vy, fz], townMats.stoneLight);
        voussoir.rotation.z = am - Math.PI * 0.5;
      }
      addMesh(grp, new THREE.BoxGeometry(2.85, 0.58, 0.18), lmGlobalMats.plaqueQingfeng, [0, walkTopY - 0.68, fz + Math.sign(fz) * 0.06], [0, fz < 0 ? Math.PI : 0, 0]);
    }
    // 水门悬提铁闸栏杆（提于拱腹上方，呈现北宋水关防务细节）
    beam(grp, [-clearHalf + 0.2, archCrownY - 0.35, 0], [clearHalf - 0.2, archCrownY - 0.35, 0], 0.055, townMats.ironGrate, 6);
    for (let gx = -clearHalf + 0.65; gx <= clearHalf - 0.65; gx += 0.72) {
      const barBot = archCrownY - 0.95;
      beam(grp, [gx, barBot, 0], [gx, archCrownY - 0.15, 0], 0.028, townMats.ironGrate, 5);
    }

    // 水关顶面：外侧（+Z）雉堞射孔垛口 + 内侧（-Z）低矮女墙宇墙
    buildSongWallParapets(grp, {
      len: totalW,
      walkTopY,
      topThick: gateD,
      localOutZ: 1,
      brickMat: townMats.brick,
      darkBrickMat: townMats.brickDark,
      slabMat: townMats.stoneSlab,
      roofMat: mats.roof,
      box,
    });
    const pavW = 6.8, pavD = 3.6, pavH = 2.65;
    box(grp, [pavW + 0.4, 0.22, pavD + 0.4], [0, walkTopY + 0.11, 0], townMats.stoneSlab);
    box(grp, [pavW - 0.8, pavH, pavD - 0.6], [0, walkTopY + 0.22 + pavH * 0.5, 0], mats.wall);
    for (const px of [-pavW * 0.46, -pavW * 0.16, pavW * 0.16, pavW * 0.46]) {
      for (const pz of [-pavD * 0.46, pavD * 0.46]) {
        beam(grp, [px, walkTopY + 0.22, pz], [px, walkTopY + 0.22 + pavH, pz], 0.11, townMats.vermilion, 6);
      }
    }
    roof(grp, pavW + 2.2, pavD + 2.0, 1.48, [0, walkTopY + 0.22 + pavH, 0], mats);
    addLantern(grp, -pavW * 0.48, walkTopY + pavH, gateD * 0.48, true, 0.96);
    addLantern(grp, pavW * 0.48, walkTopY + pavH, gateD * 0.48, true, 0.96);

    // 左右分水墩与上层城台碰撞盒（留出中央 10.4m 水门拱洞净空，绝不阻挡舟船！）
    const cA = Math.abs(cY), sA = Math.abs(sY);
    for (const side of [-1, 1]) {
      const lp = side * (clearHalf + pierW * 0.5);
      const pwx = wx + cY * lp;
      const pwz = wz - sY * lp;
      const prx = cA * (pierW * 0.5) + sA * (gateD * 0.52);
      const prz = sA * (pierW * 0.5) + cA * (gateD * 0.52);
      colliders.push({
        type: 'box',
        min: [pwx - prx, -0.8, pwz - prz],
        max: [pwx + prx, walkTopY + 0.85, pwz + prz],
      });
    }
    const rx = cA * (totalW * 0.5) + sA * (gateD * 0.5);
    const rz = sA * (totalW * 0.5) + cA * (gateD * 0.5);
    colliders.push({
      type: 'box',
      min: [wx - rx, archCrownY, wz - rz],
      max: [wx + rx, walkTopY + pavH + 1.6, wz + rz],
    });
  }

  // 四面城垣分段砌筑：
  // - 北城垣东段内嵌一座标准登城马道（紧邻北门东翼，完全避开穿城河）
  // - 南城垣西段为南水门 [138, 968] 留出 17.2m 水关口；南城垣东段内嵌第二座登城马道
  // - 东城垣北段为东水门 [280, 842] 留出水关口
  const wallSegRecords = [
    buildWallSegment(westX + 3.2, northZ, cx - gatePierHalf, northZ, 0, -1),
    buildWallSegment(cx + gatePierHalf, northZ, eastX - 3.2, northZ, 0, -1, { localX: -20, dir: -1 }),

    buildWallSegment(westX + 3.2, southZ, 138 - 8.6, southZ, 0, 1),
    buildWallSegment(138 + 8.6, southZ, cx - gatePierHalf, southZ, 0, 1),
    buildWallSegment(cx + gatePierHalf, southZ, eastX - 3.2, southZ, 0, 1, { localX: -20, dir: 1 }),

    buildWallSegment(westX, northZ + 3.2, westX, cz - gatePierHalf, -1, 0),
    buildWallSegment(westX, cz + gatePierHalf, westX, southZ - 3.2, -1, 0),

    buildWallSegment(eastX, northZ + 3.2, eastX, 842 - 8.6, 1, 0),
    buildWallSegment(eastX, 842 + 8.6, eastX, cz - gatePierHalf, 1, 0),
    buildWallSegment(eastX, cz + gatePierHalf, eastX, southZ - 3.2, 1, 0),
  ].filter(Boolean);

  buildWaterGateFortress(138, southZ, 0, '清溪南水关');
  buildWaterGateFortress(eastX, 842, Math.PI * 0.5, '通津东水关');

  // 八座外凸包砖敌台马面（全数避开四门与双水关，三面外向雉堞垛口与主城墙慢道无缝贯通，无悬空女墙！）
  const qingxiMamianSentries = [];
  for (const [bx, bz, outNx, outNz] of mamianBastionSpecs) {
    const bg = groundAt(bx, bz);
    const topY = bg + wallHeight + 0.10;
    const mx = bx + outNx * 2.75, mz = bz + outNz * 2.75;
    const yaw = outNx !== 0 ? Math.PI * 0.5 : 0;
    const mGrp = new THREE.Group();
    mGrp.position.set(mx, 0, mz);
    mGrp.rotation.y = yaw;
    staticGroup.add(mGrp);
    const fSign = outNx !== 0 ? Math.sign(outNx) : Math.sign(outNz);
    box(mGrp, [6.6, 1.25, 2.8], [0, bg + 0.35, 0], mats.rock);
    addBatteredBrickBlock(mGrp, [6.2, wallHeight - 0.7, 2.55], [0, bg + 0.85 + (wallHeight - 0.7) * 0.5, 0], townMats.brick, { batterRatio: 0.88 });
    box(mGrp, [6.4, 0.20, 2.70], [0, topY, 0], townMats.stoneSlab);
    buildSongWallParapets(mGrp, {
      len: 6.2,
      walkTopY: topY + 0.10,
      topThick: 2.55,
      localOutZ: fSign,
      brickMat: townMats.brick,
      darkBrickMat: townMats.brickDark,
      slabMat: townMats.stoneSlab,
      roofMat: mats.roof,
      box,
      skipInnerWall: true,
    });
    for (const sideX of [-1, 1]) {
      const sideG = new THREE.Group();
      sideG.position.set(sideX * 2.92, 0, 0);
      sideG.rotation.y = -Math.PI * 0.5;
      mGrp.add(sideG);
      buildSongWallParapets(sideG, {
        len: 2.35,
        walkTopY: topY + 0.10,
        topThick: 0.36,
        localOutZ: -sideX,
        brickMat: townMats.brick,
        darkBrickMat: townMats.brickDark,
        slabMat: townMats.stoneSlab,
        roofMat: mats.roof,
        box,
        skipInnerWall: true,
        endInset: 0.24,
      });
    }
    qingxiMamianSentries.push({ x: bx + outNx * 2.85, y: topY + 0.12, z: bz + outNz * 2.85, yaw: Math.atan2(outNx, outNz) });
    const mRx = outNx !== 0 ? 1.5 : 3.25;
    const mRz = outNx !== 0 ? 3.25 : 1.5;
    colliders.push({ type: 'box', min: [mx - mRx, bg - 0.5, mz - mRz], max: [mx + mRx, topY + 0.92, mz + mRz] });
  }

  // 四门重檐歇山城门楼（7.4m 敞开拱券门洞 + 世界米制砖纹墩台 + 外侧雉堞射孔垛口 + 内侧女墙！）
  function buildGatehouse(gx, gz, yaw, gateTitle, isMainGate = false) {
    const g0 = groundAt(gx, gz);
    const grp = new THREE.Group();
    grp.name = `county-gate-${gateTitle}`;
    grp.position.set(gx, g0, gz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    const pierW = 4.6, pierD = 6.0;
    const clearHalf = gateHalfClear;
    const archClearH = 4.30;
    const platformTop = wallHeight + 0.46;
    const walkDiff = (platformTop + 0.24) - (wallHeight + 0.20);
    const totalW = (clearHalf + pierW) * 2;

    for (const side of [-1, 1]) {
      const px = side * (clearHalf + pierW * 0.5);
      box(grp, [pierW + 0.36, 1.38, pierD + 0.40], [px, 0.42, 0], mats.rock);
      addBatteredBrickBlock(grp, [pierW, platformTop - 0.85, pierD], [px, 0.85 + (platformTop - 0.85) * 0.5, 0], townMats.brick, { batterRatio: 0.88 });
      const cCos = Math.abs(Math.cos(yaw)), cSin = Math.abs(Math.sin(yaw));
      const wx = gx + Math.cos(yaw) * px;
      const wz = gz - Math.sin(yaw) * px;
      const rx = cCos * (pierW * 0.5) + cSin * (pierD * 0.5);
      const rz = cSin * (pierW * 0.5) + cCos * (pierD * 0.5);
      colliders.push({ type: 'box', min: [wx - rx, g0 - 0.4, wz - rz], max: [wx + rx, g0 + platformTop + 0.24, wz + rz] });

      // 城台左右两端与城垣慢道衔接的三级青白石过渡台阶（彻底消除城楼台基与城墙慢道断阶！）
      for (let st = 0; st < 3; st++) {
        const sx = side * (totalW * 0.5 + 0.38 + st * 0.48);
        const topStep = (platformTop + 0.24) - ((st + 1) / 3) * walkDiff;
        box(grp, [0.54, 0.28, wallThick - 0.72], [sx, topStep - 0.14, 0], townMats.stoneSlab);
      }
    }

    addBatteredBrickBlock(grp, [totalW + 0.24, platformTop - archClearH, pierD * 0.92], [0, (platformTop + archClearH) * 0.5, 0], townMats.brick, { batterRatio: 0.94 });
    box(grp, [totalW + 0.48, 0.24, pierD + 0.36], [0, platformTop + 0.12, 0], townMats.stoneSlab);

    for (const fz of [-pierD * 0.5 - 0.04, pierD * 0.5 + 0.04]) {
      for (let seg = 0; seg < 7; seg++) {
        const am = ((seg + 0.5) / 7) * Math.PI;
        const vx = Math.cos(am) * (clearHalf + 0.15);
        const vy = 2.78 + Math.sin(am) * 1.48;
        const archBlock = box(grp, [1.56, 0.36, 0.24], [vx, vy, fz], townMats.stoneLight);
        archBlock.rotation.z = am - Math.PI * 0.5;
      }
      addMesh(grp, new THREE.BoxGeometry(2.96, 0.66, 0.20), lmGlobalMats.plaqueQingfeng, [0, platformTop - 0.52, fz + Math.sign(fz) * 0.07], [0, fz < 0 ? Math.PI : 0, 0]);
    }

    for (const side of [-1, 1]) {
      const leaf = box(grp, [0.16, 3.68, 2.95], [side * (clearHalf - 0.22), 1.88, -0.35], townMats.vermilion);
      leaf.rotation.y = side * 0.08;
      for (const ny of [0.95, 1.65, 2.35, 3.05]) {
        box(grp, [0.22, 0.08, 2.55], [side * (clearHalf - 0.22), ny, -0.35], townMats.plaqueGold);
      }
    }

    // 城门台顶：外侧 (+Z) 成排雉堞垛口，内侧 (-Z) 低矮宇墙
    buildSongWallParapets(grp, {
      len: totalW + 0.24,
      walkTopY: platformTop + 0.24,
      topThick: pierD,
      localOutZ: 1,
      brickMat: townMats.brick,
      darkBrickMat: townMats.brickDark,
      slabMat: townMats.stoneSlab,
      roofMat: mats.roof,
      box,
    });

    const baseH = platformTop + 0.24;
    const h1 = isMainGate ? 3.30 : 3.0;
    const w1 = isMainGate ? 12.2 : 10.8;
    const d1 = 4.45;
    box(grp, [w1 + 0.6, 0.30, d1 + 0.6], [0, baseH + 0.15, 0], townMats.stoneSlab);
    box(grp, [w1 - 1.1, h1, d1 - 0.9], [0, baseH + 0.30 + h1 * 0.5, 0], mats.wall);
    for (let ix = -2; ix <= 2; ix++) {
      const colX = (ix / 2) * (w1 * 0.46);
      for (const colZ of [-d1 * 0.48, d1 * 0.48]) {
        beam(grp, [colX, baseH + 0.28, colZ], [colX, baseH + 0.28 + h1, colZ], 0.135, townMats.vermilion, 7);
      }
      if (Math.abs(ix) <= 1) {
        for (const wz of [-d1 * 0.45 + 0.42, d1 * 0.45 - 0.42]) {
          box(grp, [1.36, 1.85, 0.08], [colX, baseH + 1.32, wz], mats.window);
        }
      }
    }
    roof(grp, w1 + 2.6, d1 + 2.2, 1.20, [0, baseH + h1 + 0.18, 0], mats);

    const y2 = baseH + h1 + 0.92;
    const h2 = isMainGate ? 2.70 : 2.38;
    const w2 = w1 * 0.76, d2 = d1 * 0.80;
    box(grp, [w2, h2, d2], [0, y2 + h2 * 0.5, 0], mats.wall);
    for (const cx2 of [-w2 * 0.48, -w2 * 0.16, w2 * 0.16, w2 * 0.48]) {
      for (const cz2 of [-d2 * 0.48, d2 * 0.48]) {
        beam(grp, [cx2, y2, cz2], [cx2, y2 + h2 + 0.1, cz2], 0.11, townMats.vermilion, 6);
      }
    }
    for (const fz of [-d2 * 0.58, d2 * 0.58]) {
      beam(grp, [-w2 * 0.54, y2 + 0.62, fz], [w2 * 0.54, y2 + 0.62, fz], 0.048, townMats.vermilion, 6);
    }
    for (const ux of [-1.6, 0, 1.6]) {
      for (const uz of [-d2 * 0.5 - 0.03, d2 * 0.5 + 0.03]) {
        box(grp, [1.05, 1.38, 0.07], [ux, y2 + 1.18, uz], mats.window);
      }
    }
    roof(grp, w2 + 3.1, d2 + 2.7, isMainGate ? 2.18 : 1.95, [0, y2 + h2 + 0.05, 0], mats);
    for (const side of [-1, 1]) {
      box(grp, [0.36, 0.62, 0.28], [side * (w2 * 0.42), y2 + h2 + (isMainGate ? 2.28 : 2.04), 0], townMats.plaqueGold);
    }

    for (const lx of [-w1 * 0.52, w1 * 0.52]) {
      for (const lz of [-d1 * 0.52, d1 * 0.52]) {
        addLantern(grp, lx, baseH + h1 - 0.1, lz, true, 1.08);
      }
    }
    for (const lx of [-2.4, 2.4]) {
      addLantern(grp, lx, archClearH - 0.15, pierD * 0.5 + 0.25, true, 1.15);
      addLantern(grp, lx, archClearH - 0.15, -pierD * 0.5 - 0.25, true, 1.05);
    }

    const cCos = Math.abs(Math.cos(yaw)), cSin = Math.abs(Math.sin(yaw));
    const uRx = cCos * (w1 * 0.55) + cSin * (pierD * 0.52);
    const uRz = cSin * (w1 * 0.55) + cCos * (pierD * 0.52);
    colliders.push({
      type: 'box',
      min: [gx - uRx, g0 + archClearH, gz - uRz],
      max: [gx + uRx, g0 + y2 + h2 + 2.2, gz + uRz],
    });
  }

  buildGatehouse(cx, northZ, Math.PI, '临江门', true);
  buildGatehouse(cx, southZ, 0, '望山门', true);
  buildGatehouse(westX, cz, -Math.PI * 0.5, '通津门', false);
  buildGatehouse(eastX, cz, Math.PI * 0.5, '迎春门', false);

  // 四隅重檐角楼（收分包砖台基 + 朝外双面雉堞射孔垛口）
  function buildCornerWatchtower(tx, tz) {
    const g0 = groundAt(tx, tz);
    const grp = new THREE.Group();
    grp.position.set(tx, g0, tz);
    staticGroup.add(grp);

    const bastionW = 7.4;
    const topH = wallHeight + 0.36;
    const outX = tx < cx ? -1 : 1;
    const outZ = tz < cz ? -1 : 1;
    box(grp, [bastionW + 0.44, 1.38, bastionW + 0.44], [0, 0.42, 0], mats.rock);
    addBatteredBrickBlock(grp, [bastionW, topH - 0.85, bastionW], [0, 0.85 + (topH - 0.85) * 0.5, 0], townMats.brick, { batterRatio: 0.86 });
    box(grp, [bastionW + 0.36, 0.22, bastionW + 0.36], [0, topH + 0.11, 0], townMats.stoneSlab);
    // 朝外两面雉堞垛口
    for (const mOff of [-2.1, 0, 2.1]) {
      addBatteredBrickBlock(grp, [1.34, 0.84, 0.36], [mOff, topH + 0.64, outZ * (bastionW * 0.43 - 0.16)], townMats.brick, { batterRatio: 0.94 });
      box(grp, [1.46, 0.10, 0.44], [mOff, topH + 1.11, outZ * (bastionW * 0.43 - 0.16)], mats.roof);
      addBatteredBrickBlock(grp, [0.36, 0.84, 1.34], [outX * (bastionW * 0.43 - 0.16), topH + 0.64, mOff], townMats.brick, { batterRatio: 0.94 });
      box(grp, [0.44, 0.10, 1.46], [outX * (bastionW * 0.43 - 0.16), topH + 1.11, mOff], mats.roof);
    }

    const y1 = topH + 0.22;
    const openDirs = [tx < cx ? '+x' : '-x', tz < cz ? '+z' : '-z'];
    buildSongRampartTower(grp, {
      width: 5.0,
      depth: 5.0,
      yBase: y1,
      stories: 2,
      openDirs,
      roofTileMat: mats.roof,
    });
    for (const lx of [-2.35, 2.35]) for (const lz of [-2.35, 2.35]) {
      addLantern(grp, lx, y1 + 2.25, lz, true, 0.92);
    }
    colliders.push({
      type: 'box',
      min: [tx - bastionW * 0.5, g0 - 0.4, tz - bastionW * 0.5],
      max: [tx + bastionW * 0.5, g0 + y1 + 7.2, tz + bastionW * 0.5],
    });
  }

  for (const [tx, tz] of [[westX, northZ], [eastX, northZ], [westX, southZ], [eastX, southZ]]) {
    buildCornerWatchtower(tx, tz);
  }

  // ============================================================================
  // 2. 四门护城敞肩青石大拱桥 + 清溪穿城河青石驳岸 + 汴水编木虹桥 / 龙门石州桥 / 白麻石梁平桥 / 飞檐风雨廊桥
  // ============================================================================
  const addBridgeHeadDrums = (grp, start, end, ay, by, ux, uz, sx, sz, width, mat) => {
    const bridgeYaw = Math.atan2(ux, uz);
    for (const [ep, ey, dirSign] of [[start, ay, 1], [end, by, -1]]) {
      for (const side of [-1, 1]) {
        const dx = ep[0] + sx * side * (width * 0.5 + 0.22) - ux * dirSign * 0.45;
        const dz = ep[1] + sz * side * (width * 0.5 + 0.22) - uz * dirSign * 0.45;
        const base = box(grp, [0.30, 0.36, 0.78], [dx, ey + 0.18, dz], mat);
        base.rotation.y = bridgeYaw;
        addMesh(grp, new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14), mat, [dx, ey + 0.50, dz], [0, bridgeYaw, Math.PI * 0.5]);
      }
    }
  };

  function buildSongStoneArchBridge(start, end, { width = 6.2, archRise = 2.45, openSpandrel = false, name = 'song-arch-bridge' } = {}) {
    const ay = Math.max(1.15, groundAt(start[0], start[1])) + 0.06;
    const by = Math.max(1.15, groundAt(end[0], end[1])) + 0.06;
    const dx = end[0] - start[0], dz = end[1] - start[1];
    const span = Math.hypot(dx, dz) || 1;
    const ux = dx / span, uz = dz / span;
    const sx = -uz, sz = ux;
    const bridgeYaw = Math.atan2(ux, uz);

    const grp = new THREE.Group();
    grp.name = name;
    grp.userData.bridgeStyle = openSpandrel ? 'open-spandrel-stone-arch' : 'bluestone-barrel-arch';
    staticGroup.add(grp);

    const segs = 24;
    const deckPts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const px = THREE.MathUtils.lerp(start[0], end[0], t);
      const pz = THREE.MathUtils.lerp(start[1], end[1], t);
      const py = THREE.MathUtils.lerp(ay, by, t) + Math.sin(t * Math.PI) * archRise;
      deckPts.push([px, py, pz]);
    }
    const deckRibbon = ribbon(townRoot, deckPts, width, flagstoneMat);
    deckRibbon.name = `${name}-deck`;

    // 两端青石八字雁翅桥台 + 水际湿润起券石座 + 四角雕花抱鼓石
    for (const [ep, ey, dirSign] of [[start, ay, 1], [end, by, -1]]) {
      const ab = box(grp, [width + 1.15, ey + 1.45, 2.55], [ep[0], (ey - 1.45) * 0.5, ep[1]], mats.rock);
      ab.rotation.y = bridgeYaw;
      const springX = ep[0] + ux * dirSign * 1.45, springZ = ep[1] + uz * dirSign * 1.45;
      const springPlinth = box(grp, [width + 0.55, 1.35, 1.35], [springX, 0.12, springZ], townMats.mossArchStone);
      springPlinth.rotation.y = bridgeYaw;
    }
    addBridgeHeadDrums(grp, start, end, ay, by, ux, uz, sx, sz, width, townMats.stoneLight);

    // 真实圆弧石砌券筒拱腹（从两岸水际起券石座圆润起拱至桥心拱顶）+ 实腹撞券石墙 / 赵州桥式敞肩小拱券！
    const archStartT = 0.08, archEndT = 0.92;
    for (let i = 1; i < deckPts.length; i++) {
      const t0 = (i - 1) / segs, t1 = i / segs, tm = (t0 + t1) * 0.5;
      const p = deckPts[i - 1], q = deckPts[i];
      const segV = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const segLen = segV.length();
      const mx = (p[0] + q[0]) * 0.5, my = (p[1] + q[1]) * 0.5, mz = (p[2] + q[2]) * 0.5;

      // 桥面板压顶条石 + 桥坡防滑条石阶棱
      const body = box(grp, [width + 0.24, 0.36, segLen + 0.05], [mx, my - 0.20, mz], townMats.stoneSlab);
      body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), segV.clone().normalize());
      if (Math.abs(tm - 0.5) > 0.10) {
        const stepBar = box(grp, [width - 0.32, 0.075, segLen * 0.56], [mx, my + 0.015, mz], townMats.stoneLight);
        stepBar.rotation.y = bridgeYaw;
      }

      // 主圆弧石拱券筒与撞券石腹墙
      if (tm >= archStartT && tm <= archEndT) {
        const u0 = clamp((t0 - archStartT) / (archEndT - archStartT), 0, 1);
        const u1 = clamp((t1 - archStartT) / (archEndT - archStartT), 0, 1);
        const crownApexY = Math.max(ay, by) + archRise - 0.42;
        const springY = 0.52;
        const iy0 = springY + Math.sin(u0 * Math.PI) * (crownApexY - springY);
        const iy1 = springY + Math.sin(u1 * Math.PI) * (crownApexY - springY);
        const archVec = new THREE.Vector3(q[0] - p[0], iy1 - iy0, q[2] - p[2]);
        const archLen = archVec.length();
        const archMidY = (iy0 + iy1) * 0.5;

        // 石砌拱腹券筒 + 外探锁口券脸石边
        const vault = box(grp, [width + 0.32, 0.36, archLen + 0.08], [mx, archMidY, mz], townMats.stoneLight);
        vault.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), archVec.clone().normalize());

        // 撞券石墙（敞肩大拱桥在左右拱肩 tm≈0.22 与 tm≈0.78 留出透空泄洪小券洞！）
        const inReliefOpening = openSpandrel && (Math.abs(tm - 0.22) < 0.065 || Math.abs(tm - 0.78) < 0.065);
        const spandrelTop = my - 0.34;
        const spandrelBot = archMidY + 0.14;
        const spandrelH = spandrelTop - spandrelBot;
        if (spandrelH > 0.18 && !inReliefOpening) {
          const spandrel = box(grp, [width - 0.08, spandrelH, segLen + 0.06], [mx, spandrelBot + spandrelH * 0.5, mz], townMats.brick);
          spandrel.rotation.y = bridgeYaw;
        } else if (inReliefOpening && spandrelH > 0.36) {
          // 敞肩小拱券顶弧楣石
          const lintel = box(grp, [width + 0.18, 0.22, segLen + 0.10], [mx, spandrelTop - 0.08, mz], townMats.stoneLight);
          lintel.rotation.y = bridgeYaw;
        }

        // 正中拱顶吸水兽「龙门石」浮雕锁石
        if (Math.abs(tm - 0.5) < 0.5 / segs) {
          for (const side of [-1, 1]) {
            const kx = mx + sx * side * (width * 0.5 + 0.18);
            const kz = mz + sz * side * (width * 0.5 + 0.18);
            const keystone = box(grp, [0.30, 0.48, 0.46], [kx, archMidY + 0.06, kz], townMats.paleGranite);
            keystone.rotation.y = bridgeYaw;
          }
        }
      }

      colliders.push({
        type: 'box',
        min: [Math.min(p[0], q[0]) - width * 0.46, Math.min(p[1], q[1]) - 0.46, Math.min(p[2], q[2]) - width * 0.46],
        max: [Math.max(p[0], q[0]) + width * 0.46, Math.max(p[1], q[1]) + 0.04, Math.max(p[2], q[2]) + width * 0.46],
      });

      // 透雕青石栏板、寻杖压顶石与仰覆莲望柱
      for (const side of [-1, 1]) {
        const off = (width * 0.5 - 0.18) * side;
        const pmx = mx + sx * off, pmz = mz + sz * off;
        const panel = box(grp, [0.12, 0.52, segLen * 0.86], [pmx, my + 0.38, pmz], townMats.carvedReliefStone);
        panel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), segV.clone().normalize());
        beam(grp, [p[0] + sx * off, p[1] + 0.86, p[2] + sz * off], [q[0] + sx * off, q[1] + 0.86, q[2] + sz * off], 0.068, townMats.stoneLight, 6);
        if (i % 3 === 0 || i === 1 || i === deckPts.length - 1) {
          const postX = q[0] + sx * off, postZ = q[2] + sz * off;
          beam(grp, [postX, q[1] - 0.05, postZ], [postX, q[1] + 1.04, postZ], 0.088, townMats.paleGranite, 6);
          box(grp, [0.25, 0.10, 0.25], [postX, q[1] + 1.08, postZ], townMats.stoneSlab);
          addMesh(grp, new THREE.SphereGeometry(0.095, 8, 6), townMats.paleGranite, [postX, q[1] + 1.18, postZ]);
        }
      }
    }

    addSwanNeckDockLantern(grp, start[0] + sx * (width * 0.52), ay, start[1] + sz * (width * 0.52), sx, sz, mats, true);
    addSwanNeckDockLantern(grp, end[0] - sx * (width * 0.52), by, end[1] - sz * (width * 0.52), -sx, -sz, mats, false);
    groundAt.addPavedZone?.(
      Math.min(start[0], end[0]) - width * 0.65,
      Math.max(start[0], end[0]) + width * 0.65,
      Math.min(start[1], end[1]) - width * 0.65,
      Math.max(start[1], end[1]) + width * 0.65,
    );

    const record = { ax: start[0], az: start[1], ay, by, ux, uz, span, halfWidth: width * 0.5, archRise, samples: deckPts, style: grp.userData.bridgeStyle };
    bridgeSpans.push(record);
    roads.push({ mesh: deckRibbon, samples: deckPts, width: width + 0.8 });
    return record;
  }

  // 《清明上河图》汴水虹桥式双系编木贯拱桥 ——「清溪虹桥」（横跨西御街与穿城清溪交汇处 (138, 886)！）
  function buildSongRainbowTimberBridge(start, end, { width = 6.4, archRise = 2.55 } = {}) {
    const ay = Math.max(1.25, groundAt(start[0], start[1])) + 0.06;
    const by = Math.max(1.25, groundAt(end[0], end[1])) + 0.06;
    const dx = end[0] - start[0], dz = end[1] - start[1];
    const span = Math.hypot(dx, dz) || 1;
    const ux = dx / span, uz = dz / span;
    const sx = -uz, sz = ux;
    const bridgeYaw = Math.atan2(ux, uz);

    const grp = new THREE.Group();
    grp.name = 'qingxi-rainbow-bridge';
    grp.userData.bridgeStyle = 'bianhe-woven-rainbow-timber';
    staticGroup.add(grp);

    // 两岸青石叠涩桥台与抱鼓石
    for (const [ep, ey] of [[start, ay], [end, by]]) {
      const ab = box(grp, [width + 1.35, ey + 1.45, 2.65], [ep[0], (ey - 1.45) * 0.5, ep[1]], mats.rock);
      ab.rotation.y = bridgeYaw;
    }
    addBridgeHeadDrums(grp, start, end, ay, by, ux, uz, sx, sz, width, townMats.paleGranite);

    const segs = 22;
    const deckPts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      deckPts.push([
        THREE.MathUtils.lerp(start[0], end[0], t),
        THREE.MathUtils.lerp(ay, by, t) + Math.sin(t * Math.PI) * archRise,
        THREE.MathUtils.lerp(start[1], end[1], t),
      ]);
    }
    const deckRibbon = ribbon(townRoot, deckPts, width, townMats.bridgeTimberDeck ?? flagstoneMat);
    deckRibbon.name = 'qingxi-rainbow-bridge-deck';

    // 双系统交织贯木拱肋（奇偶错落三折拱与四折拱相互咬合穿插 + 伸出桥侧穿心大横木 + 铁箍锁扣，忠实复刻北宋汴水虹桥！）
    const ribCount = 7;
    const chordSystemA = [0.02, 0.24, 0.50, 0.76, 0.98];
    const chordSystemB = [0.05, 0.34, 0.66, 0.95];
    for (let rIdx = 0; rIdx < ribCount; rIdx++) {
      const off = ((rIdx / (ribCount - 1)) - 0.5) * (width * 0.96);
      const isSystemA = rIdx % 2 === 0;
      const nodes = isSystemA ? chordSystemA : chordSystemB;
      const ribMat = (rIdx === 0 || rIdx === ribCount - 1) ? townMats.vermilion : (isSystemA ? mats.timber : mats.darkWood);
      const dropBias = isSystemA ? 0.48 : 0.62;
      for (let k = 1; k < nodes.length; k++) {
        const t0 = nodes[k - 1], t1 = nodes[k];
        const p0x = THREE.MathUtils.lerp(start[0], end[0], t0) + sx * off;
        const p0z = THREE.MathUtils.lerp(start[1], end[1], t0) + sz * off;
        const p0y = (k === 1 ? 0.65 : THREE.MathUtils.lerp(ay, by, t0) + Math.sin(t0 * Math.PI) * (archRise + 0.18) - dropBias);
        const p1x = THREE.MathUtils.lerp(start[0], end[0], t1) + sx * off;
        const p1z = THREE.MathUtils.lerp(start[1], end[1], t1) + sz * off;
        const p1y = (k === nodes.length - 1 ? 0.65 : THREE.MathUtils.lerp(ay, by, t1) + Math.sin(t1 * Math.PI) * (archRise + 0.18) - dropBias);
        beam(grp, [p0x, p0y, p0z], [p1x, p1y, p1z], 0.115, ribMat, 6);
      }
    }
    // 穿心锁扣横圆木（两端探出拱肋外 0.35m，配熟铁箍环）
    for (const tn of [0.16, 0.28, 0.40, 0.50, 0.60, 0.72, 0.84]) {
      const cxN = THREE.MathUtils.lerp(start[0], end[0], tn);
      const czN = THREE.MathUtils.lerp(start[1], end[1], tn);
      const cyN = THREE.MathUtils.lerp(ay, by, tn) + Math.sin(tn * Math.PI) * archRise - 0.48;
      beam(
        grp,
        [cxN - sx * (width * 0.56), cyN, czN - sz * (width * 0.56)],
        [cxN + sx * (width * 0.56), cyN, czN + sz * (width * 0.56)],
        0.105,
        mats.darkWood,
        7,
      );
    }

    for (let i = 1; i < deckPts.length; i++) {
      const p = deckPts[i - 1], q = deckPts[i];
      const segV = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const segLen = segV.length();
      const mx = (p[0] + q[0]) * 0.5, my = (p[1] + q[1]) * 0.5, mz = (p[2] + q[2]) * 0.5;
      const plank = box(grp, [width + 0.28, 0.22, segLen + 0.04], [mx, my - 0.12, mz], i % 2 === 0 ? mats.wood : mats.timber);
      plank.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), segV.clone().normalize());

      colliders.push({
        type: 'box',
        min: [Math.min(p[0], q[0]) - width * 0.46, Math.min(p[1], q[1]) - 0.35, Math.min(p[2], q[2]) - width * 0.46],
        max: [Math.max(p[0], q[0]) + width * 0.46, Math.max(p[1], q[1]) + 0.04, Math.max(p[2], q[2]) + width * 0.46],
      });

      // 朱漆寻杖勾栏与华板格栅
      for (const side of [-1, 1]) {
        const off = (width * 0.5 - 0.16) * side;
        beam(grp, [p[0] + sx * off, p[1] + 0.94, p[2] + sz * off], [q[0] + sx * off, q[1] + 0.94, q[2] + sz * off], 0.064, townMats.vermilion, 6);
        beam(grp, [p[0] + sx * off, p[1] + 0.54, p[2] + sz * off], [q[0] + sx * off, q[1] + 0.54, q[2] + sz * off], 0.045, mats.timber, 5);
        beam(grp, [p[0] + sx * off, p[1] + 0.24, p[2] + sz * off], [q[0] + sx * off, q[1] + 0.24, q[2] + sz * off], 0.042, townMats.vermilion, 5);
        if (i % 2 === 0 || i === 1 || i === deckPts.length - 1) {
          const postX = q[0] + sx * off, postZ = q[2] + sz * off;
          beam(grp, [postX, q[1] - 0.08, postZ], [postX, q[1] + 1.08, postZ], 0.075, townMats.vermilion, 6);
          box(grp, [0.18, 0.08, 0.18], [postX, q[1] + 1.12, postZ], townMats.plaqueGold);
        }
      }
    }
    // 虹桥桥顶高耸市招望竿、招展酒帘与红纱灯
    const crownPt = deckPts[Math.floor(segs * 0.5)];
    for (const side of [-1, 1]) {
      const lx = crownPt[0] + sx * (width * 0.52) * side;
      const lz = crownPt[2] + sz * (width * 0.52) * side;
      beam(grp, [lx, crownPt[1], lz], [lx, crownPt[1] + 3.45, lz], 0.062, mats.timber, 6);
      addLantern(grp, lx, crownPt[1] + 3.05, lz, true, 1.12);
    }

    groundAt.addPavedZone?.(
      Math.min(start[0], end[0]) - width * 0.65,
      Math.max(start[0], end[0]) + width * 0.65,
      Math.min(start[1], end[1]) - width * 0.65,
      Math.max(start[1], end[1]) + width * 0.65,
    );
    const record = { ax: start[0], az: start[1], ay, by, ux, uz, span, halfWidth: width * 0.5, archRise, samples: deckPts, style: grp.userData.bridgeStyle };
    bridgeSpans.push(record);
    roads.push({ mesh: deckRibbon, samples: deckPts, width: width + 0.8 });
    return record;
  }

  // 苏式白麻花岗岩三折巨梁分水墩平桥 ——「状元石梁平桥」（棱角分明三折梯形轮廓 + 双座破浪三角分水尖花岗石墩！）
  function buildSongGraniteBeamBridge(start, end, { width = 4.5, crownLift = 1.92, name = 'zhuangyuan-granite-beam-bridge' } = {}) {
    const ay = Math.max(1.15, groundAt(start[0], start[1])) + 0.06;
    const by = Math.max(1.15, groundAt(end[0], end[1])) + 0.06;
    const dx = end[0] - start[0], dz = end[1] - start[1];
    const span = Math.hypot(dx, dz) || 1;
    const ux = dx / span, uz = dz / span;
    const sx = -uz, sz = ux;
    const bridgeYaw = Math.atan2(ux, uz);
    const crownY = Math.max(ay, by) + crownLift;

    const profileFn = (t) => {
      if (t < 0.27) return THREE.MathUtils.lerp(ay, crownY, t / 0.27);
      if (t > 0.73) return THREE.MathUtils.lerp(crownY, by, (t - 0.73) / 0.27);
      return crownY;
    };

    const grp = new THREE.Group();
    grp.name = name;
    grp.userData.bridgeStyle = 'suzhou-granite-trapezoid-beam';
    staticGroup.add(grp);

    const segs = 22;
    const deckPts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      deckPts.push([
        THREE.MathUtils.lerp(start[0], end[0], t),
        profileFn(t),
        THREE.MathUtils.lerp(start[1], end[1], t),
      ]);
    }
    const deckRibbon = ribbon(townRoot, deckPts, width, townMats.paleGranite);
    deckRibbon.name = `${name}-deck`;

    // 两岸花岗岩桥台 + 抱鼓石 + 河道两侧排柱式花岗石梁墩（配三角破浪分水尖，保持正中 8.5m 宽航道畅通！）
    for (const [ep, ey] of [[start, ay], [end, by]]) {
      const ab = box(grp, [width + 0.85, ey + 1.25, 2.1], [ep[0], (ey - 1.25) * 0.5, ep[1]], townMats.paleGranite);
      ab.rotation.y = bridgeYaw;
    }
    addBridgeHeadDrums(grp, start, end, ay, by, ux, uz, sx, sz, width, townMats.paleGranite);

    for (const tp of [0.27, 0.73]) {
      const px = THREE.MathUtils.lerp(start[0], end[0], tp);
      const pz = THREE.MathUtils.lerp(start[1], end[1], tp);
      const bedY = -1.15;
      const pierH = crownY - 0.28 - bedY;
      const pier = box(grp, [width + 0.36, pierH, 0.92], [px, bedY + pierH * 0.5, pz], townMats.paleGranite);
      pier.rotation.y = bridgeYaw;
      const cap = box(grp, [width + 0.62, 0.26, 1.22], [px, crownY - 0.26, pz], townMats.stoneLight);
      cap.rotation.y = bridgeYaw;
      for (const side of [-1, 1]) {
        const cwx = px + sx * side * (width * 0.5 + 0.32);
        const cwz = pz + sz * side * (width * 0.5 + 0.32);
        addMesh(grp, new THREE.CylinderGeometry(0.46, 0.56, pierH * 0.88, 3), townMats.paleGranite, [cwx, bedY + pierH * 0.44, cwz], [0, bridgeYaw + (side > 0 ? 0 : Math.PI), 0]);
      }
    }

    // 中跨三道整块白麻花岗岩大石梁 + 两端级级条石斜坡阶梯 + 低矮清雅石栏板
    const midSpanLen = span * 0.48;
    const midX = (start[0] + end[0]) * 0.5, midZ = (start[1] + end[1]) * 0.5;
    for (const bOff of [-width * 0.38, 0, width * 0.38]) {
      const girder = box(grp, [0.58, 0.44, midSpanLen], [midX + sx * bOff, crownY - 0.24, midZ + sz * bOff], townMats.paleGranite);
      girder.rotation.y = bridgeYaw;
    }

    for (let i = 1; i < deckPts.length; i++) {
      const p = deckPts[i - 1], q = deckPts[i];
      const segV = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const segLen = segV.length();
      const mx = (p[0] + q[0]) * 0.5, my = (p[1] + q[1]) * 0.5, mz = (p[2] + q[2]) * 0.5;
      const slab = box(grp, [width + 0.16, 0.26, segLen + 0.04], [mx, my - 0.13, mz], townMats.paleGranite);
      slab.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), segV.clone().normalize());

      colliders.push({
        type: 'box',
        min: [Math.min(p[0], q[0]) - width * 0.46, Math.min(p[1], q[1]) - 0.38, Math.min(p[2], q[2]) - width * 0.46],
        max: [Math.max(p[0], q[0]) + width * 0.46, Math.max(p[1], q[1]) + 0.04, Math.max(p[2], q[2]) + width * 0.46],
      });

      for (const side of [-1, 1]) {
        const off = (width * 0.5 - 0.16) * side;
        beam(grp, [p[0] + sx * off, p[1] + 0.76, p[2] + sz * off], [q[0] + sx * off, q[1] + 0.76, q[2] + sz * off], 0.062, townMats.paleGranite, 4);
        if (i % 3 === 0 || i === 1 || i === deckPts.length - 1 || i === 6 || i === 16) {
          const postX = q[0] + sx * off, postZ = q[2] + sz * off;
          box(grp, [0.20, 0.96, 0.20], [postX, q[1] + 0.44, postZ], townMats.paleGranite);
          box(grp, [0.26, 0.09, 0.26], [postX, q[1] + 0.95, postZ], townMats.stoneSlab);
        }
      }
    }

    groundAt.addPavedZone?.(
      Math.min(start[0], end[0]) - width * 0.65,
      Math.max(start[0], end[0]) + width * 0.65,
      Math.min(start[1], end[1]) - width * 0.65,
      Math.max(start[1], end[1]) + width * 0.65,
    );
    const record = { ax: start[0], az: start[1], ay, by, ux, uz, span, halfWidth: width * 0.5, archRise: crownLift, profileFn, samples: deckPts, style: grp.userData.bridgeStyle };
    bridgeSpans.push(record);
    roads.push({ mesh: deckRibbon, samples: deckPts, width: width + 0.8 });
    return record;
  }

  // 城南清溪八字撑拱飞檐黛瓦「清溪风雨廊桥」（木石叠梁伸臂 + 美人靠飞来椅 + 歇山瓦顶）
  function buildSuburbanCoveredBridge(start, end, { width = 4.8, archRise = 1.88, name = 'south-stream-covered-bridge' } = {}) {
    const ay = Math.max(1.15, groundAt(start[0], start[1])) + 0.06;
    const by = Math.max(1.15, groundAt(end[0], end[1])) + 0.06;
    const dx = end[0] - start[0], dz = end[1] - start[1];
    const span = Math.hypot(dx, dz) || 1;
    const ux = dx / span, uz = dz / span;
    const sx = -uz, sz = ux;
    const bridgeYaw = Math.atan2(ux, uz);

    const grp = new THREE.Group();
    grp.name = name;
    grp.userData.bridgeStyle = 'covered-timber-gallery-bridge';
    staticGroup.add(grp);

    for (const [ep, ey] of [[start, ay], [end, by]]) {
      const ab = box(grp, [width + 1.0, ey + 1.3, 2.3], [ep[0], (ey - 1.3) * 0.5, ep[1]], mats.rock);
      ab.rotation.y = bridgeYaw;
    }

    const segs = 18;
    const deckPts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      deckPts.push([
        THREE.MathUtils.lerp(start[0], end[0], t),
        THREE.MathUtils.lerp(ay, by, t) + Math.sin(t * Math.PI) * archRise,
        THREE.MathUtils.lerp(start[1], end[1], t),
      ]);
    }
    const deckRibbon = ribbon(townRoot, deckPts, width, townMats.bridgeTimberDeck ?? flagstoneMat);
    deckRibbon.name = `${name}-deck`;

    // 桥下八字斜撑老杉木拱架（自两岸石台底斜顶托举桥心大横梁）
    for (const off of [-width * 0.42, 0, width * 0.42]) {
      const s0 = [start[0] + ux * 1.1 + sx * off, 0.55, start[1] + uz * 1.1 + sz * off];
      const m0 = [THREE.MathUtils.lerp(start[0], end[0], 0.34) + sx * off, deckPts[6][1] - 0.28, THREE.MathUtils.lerp(start[1], end[1], 0.34) + sz * off];
      const m1 = [THREE.MathUtils.lerp(start[0], end[0], 0.66) + sx * off, deckPts[12][1] - 0.28, THREE.MathUtils.lerp(start[1], end[1], 0.66) + sz * off];
      const e0 = [end[0] - ux * 1.1 + sx * off, 0.55, end[1] - uz * 1.1 + sz * off];
      beam(grp, s0, m0, 0.11, mats.darkWood, 6);
      beam(grp, m0, m1, 0.115, mats.timber, 6);
      beam(grp, m1, e0, 0.11, mats.darkWood, 6);
    }

    for (let i = 1; i < deckPts.length; i++) {
      const p = deckPts[i - 1], q = deckPts[i];
      const segV = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const segLen = segV.length();
      const mx = (p[0] + q[0]) * 0.5, my = (p[1] + q[1]) * 0.5, mz = (p[2] + q[2]) * 0.5;
      const plank = box(grp, [width + 0.22, 0.24, segLen + 0.04], [mx, my - 0.13, mz], mats.wood);
      plank.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), segV.clone().normalize());

      colliders.push({
        type: 'box',
        min: [Math.min(p[0], q[0]) - width * 0.46, Math.min(p[1], q[1]) - 0.35, Math.min(p[2], q[2]) - width * 0.46],
        max: [Math.max(p[0], q[0]) + width * 0.46, Math.max(p[1], q[1]) + 0.04, Math.max(p[2], q[2]) + width * 0.46],
      });
    }

    // 廊屋朱漆立柱、美人靠长椅、雕花挂落与黛瓦飞檐顶
    const midPt = deckPts[Math.floor(segs * 0.5)];
    const eaveBaseY = midPt[1] + 2.42;
    for (const tp of [0.18, 0.38, 0.62, 0.82]) {
      const idx = Math.round(tp * segs);
      const cp = deckPts[idx];
      for (const side of [-1, 1]) {
        const px = cp[0] + sx * side * (width * 0.5 - 0.22);
        const pz = cp[2] + sz * side * (width * 0.5 - 0.22);
        beam(grp, [px, cp[1] - 0.06, pz], [px, eaveBaseY, pz], 0.095, townMats.vermilion, 8);
      }
    }
    for (const side of [-1, 1]) {
      const bxOff = sx * side * (width * 0.5 - 0.22), bzOff = sz * side * (width * 0.5 - 0.22);
      const bench = box(grp, [0.34, 0.12, span * 0.66], [midPt[0] + bxOff, midPt[1] + 0.44, midPt[2] + bzOff], townMats.vermilion);
      bench.rotation.y = bridgeYaw;
      const backrest = box(grp, [0.09, 0.30, span * 0.66], [midPt[0] + bxOff * 1.07, midPt[1] + 0.74, midPt[2] + bzOff * 1.07], mats.timber);
      backrest.rotation.y = bridgeYaw;
      const lintel = box(grp, [0.16, 0.22, span * 0.70], [midPt[0] + bxOff, eaveBaseY - 0.08, midPt[2] + bzOff], townMats.vermilion);
      lintel.rotation.y = bridgeYaw;
    }
    const covRoof = roof(grp, width + 1.55, span * 0.78, 1.52, [midPt[0], eaveBaseY + 0.08, midPt[2]], mats);
    covRoof.rotation.y = bridgeYaw;
    addLantern(grp, midPt[0] + sx * (width * 0.46), eaveBaseY - 0.26, midPt[2] + sz * (width * 0.46), true, 0.96);
    addLantern(grp, midPt[0] - sx * (width * 0.46), eaveBaseY - 0.26, midPt[2] - sz * (width * 0.46), false, 0.96);

    groundAt.addPavedZone?.(
      Math.min(start[0], end[0]) - width * 0.65,
      Math.max(start[0], end[0]) + width * 0.65,
      Math.min(start[1], end[1]) - width * 0.65,
      Math.max(start[1], end[1]) + width * 0.65,
    );
    const record = { ax: start[0], az: start[1], ay, by, ux, uz, span, halfWidth: width * 0.5, archRise, samples: deckPts, style: grp.userData.bridgeStyle };
    bridgeSpans.push(record);
    roads.push({ mesh: deckRibbon, samples: deckPts, width: width + 0.8 });
    return record;
  }

  // 四门外跨越环城护城河的四座宏阔「赵州桥式敞肩青石大拱桥」
  buildSongStoneArchBridge([cx, 775.5], [cx, 798.2], { width: 6.8, archRise: 2.48, openSpandrel: true, name: 'north-moat-bridge' });
  buildSongStoneArchBridge([cx, 973.8], [cx, 996.5], { width: 6.6, archRise: 2.45, openSpandrel: true, name: 'south-moat-bridge' });
  buildSongStoneArchBridge([47.5, cz], [70.2, cz], { width: 6.0, archRise: 2.38, openSpandrel: true, name: 'west-moat-bridge' });
  buildSongStoneArchBridge([285.8, cz], [308.5, cz], { width: 6.0, archRise: 2.38, openSpandrel: true, name: 'east-moat-bridge' });

  // 穿城清溪河及南郊四座各具材质形制的宋代名桥：
  // 1) 西御街「清溪虹桥」（汴水双系交织编木拱桥，横跨 x = 138 河段）
  buildSongRainbowTimberBridge([128.5, cz], [147.5, cz], { width: 6.4, archRise: 2.52 });
  // 2) 北御街「清溪州桥」（青石实腹龙门石拱桥，横跨 z = 840 河段，正北通临江门、正南接钟鼓楼）
  buildSongStoneArchBridge([cx, 830.8], [cx, 849.2], { width: 6.6, archRise: 2.35, openSpandrel: false, name: 'qingxi-zhou-bridge' });
  // 3) 东北闹市坊「状元石梁平桥」（苏式白麻花岗岩三折石梁分水尖墩桥，连接状元楼前市井与北顺城巷）
  buildSongGraniteBeamBridge([244, 832.2], [244, 850.6], { width: 4.5, crownLift: 1.92, name: 'zhuangyuan-canal-bridge' });
  // 4) 城南郊郭官道外「清溪风雨廊桥」（飞檐黛瓦八字撑拱木石廊桥，横跨南水门外上游清溪 [136, 1012]）
  buildSuburbanCoveredBridge([127.0, 1014], [145.0, 1014], { width: 4.8, archRise: 1.88, name: 'south-stream-bridge' });
  // 5) 西南宏阔「翠微内湖」连通清溪穿城河活水港汊口的青石单孔拱桥
  buildSongStoneArchBridge([130.0, 921.2], [130.0, 936.8], { width: 3.6, archRise: 1.72, openSpandrel: false, name: 'cuiwei-lake-mouth-bridge' });

  // 城内穿城清溪河两岸青石条石驳岸与 5 处江南枕水「河埠头」下水石阶！
  const interiorCanalCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(138, 0, 963),
    new THREE.Vector3(138, 0, 924),
    new THREE.Vector3(138, 0, 886),
    new THREE.Vector3(143, 0, 857),
    new THREE.Vector3(158, 0, 842.5),
    new THREE.Vector3(178, 0, 840),
    new THREE.Vector3(216, 0, 840.2),
    new THREE.Vector3(248, 0, 841.6),
    new THREE.Vector3(274, 0, 842),
  ]);
  {
    const bankSegs = 46;
    const bankOffset = 5.85;
    for (let i = 0; i < bankSegs; i++) {
      const t0 = i / bankSegs, t1 = (i + 1) / bankSegs;
      const p0 = interiorCanalCurve.getPoint(t0);
      const p1 = interiorCanalCurve.getPoint(t1);
      const tan = interiorCanalCurve.getTangent((t0 + t1) * 0.5);
      const nx = -tan.z, nz = tan.x;
      const segLen = p0.distanceTo(p1) + 0.18;
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);

      for (const side of [-1, 1]) {
        const mx = (p0.x + p1.x) * 0.5 + nx * bankOffset * side;
        const mz = (p0.z + p1.z) * 0.5 + nz * bankOffset * side;
        // 仅在西岸 z≈929 留出「翠微内湖」活水通河口（桥台两侧条石驳岸连续贯通封边，绝不漏出泥岸缺口！）
        if (side === 1 && Math.abs(mz - 929.0) < 4.5 && mx < 136) continue;
        const bg = Math.max(1.98, groundAt(mx + nx * side * 2.2, mz + nz * side * 2.2));
        addAshlarRevetmentBlock(staticGroup, [1.26, 1.15, segLen + 0.24], [mx - nx * side * 0.08, -0.22, mz - nz * side * 0.08], yaw, wfMats.mossyWaterBase, 2.2);
        addAshlarRevetmentBlock(staticGroup, [1.14, bg - 0.34, segLen + 0.20], [mx, 0.34 + (bg - 0.34) * 0.5, mz], yaw, wfMats.ashlarRevetment, 2.2);
        addAshlarRevetmentBlock(staticGroup, [1.34, 0.18, segLen + 0.26], [mx - nx * side * 0.05, bg + 0.06, mz - nz * side * 0.05], yaw, wfMats.graniteCoping, 2.0);
        // 沿岸低矮青石寻杖护栏（避开桥台与埠头踏跺）
        if (bridgeDeckYAt(mx, mz) <= 0.4 && i % 7 !== 3) {
          addMesh(staticGroup, new THREE.BoxGeometry(0.12, 0.42, segLen * 0.86), wfMats.carvedBaluster, [mx - nx * side * 0.32, bg + 0.35, mz - nz * side * 0.32], [0, yaw, 0]);
          addMesh(staticGroup, new THREE.BoxGeometry(0.16, 0.08, segLen + 0.04), wfMats.graniteCoping, [mx - nx * side * 0.32, bg + 0.56, mz - nz * side * 0.32], [0, yaw, 0]);
        }
      }
    }

    // 翠微内湖东岸与清溪西岸之间整浇青石长堤台面（x = 130.2, 宽 4.2m），彻底根除泥坡裸露与白带步道折角重叠！
    for (const [za, zb] of [[898.5, 921.6], [936.4, 963.2]]) {
      const len = zb - za;
      const mz = (za + zb) * 0.5;
      const promY = 2.04;
      addAshlarRevetmentBlock(staticGroup, [4.2, promY + 1.2, len], [130.2, (promY - 1.2) * 0.5, mz], 0, wfMats.ashlarRevetment, 2.2);
      addAshlarRevetmentBlock(staticGroup, [4.42, 0.20, len + 0.16], [130.2, promY + 0.06, mz], 0, wfMats.graniteCoping, 2.0);
      lakeDeckZones.push({ minX: 128.0, maxX: 132.4, minZ: za - 0.3, maxZ: zb + 0.3, topY: promY + 0.15 });
      groundAt.addPavedZone?.(127.8, 132.6, za - 0.5, zb + 0.5);
    }

    // 5 处下水青石「河埠头」踏步 + 拴船石柱 + 浣衣捣衣砧与岸台伫立人物（严禁陷入石阶边角！）
    const landingSpots = [
      { t: 0.14, side: -1, role: 'washer' },
      { t: 0.30, side: -1, role: 'scholar' },
      { t: 0.56, side: -1, role: 'washer' },
      { t: 0.72, side: 1, role: 'traveler' }, // 状元楼临河大埠头！
      { t: 0.88, side: -1, role: 'washer' },
    ];
    landingSpots.forEach((sp, idx) => {
      const pt = interiorCanalCurve.getPoint(sp.t);
      const tan = interiorCanalCurve.getTangent(sp.t);
      const nx = -tan.z * sp.side, nz = tan.x * sp.side; // 指向陆岸
      const yaw = Math.atan2(-nx, -nz);                  // 面向河心
      const bankX = pt.x + nx * 6.4, bankZ = pt.z + nz * 6.4;
      const bg = Math.max(1.96, groundAt(bankX + nx * 1.2, bankZ + nz * 1.2));
      const stepGrp = new THREE.Group();
      stepGrp.position.set(bankX, 0, bankZ);
      stepGrp.rotation.y = yaw;
      staticGroup.add(stepGrp);

      box(stepGrp, [3.4, bg + 0.8, 1.1], [0, (bg - 0.8) * 0.5, -0.35], mats.rock);
      box(stepGrp, [3.5, 0.16, 1.2], [0, bg + 0.06, -0.35], townMats.stoneSlab);
      for (let st = 0; st < 5; st++) {
        const sy = bg - st * 0.22;
        box(stepGrp, [3.2, 0.24, 0.58], [0, sy, 0.35 + st * 0.46], townMats.stoneSlab);
      }
      addRopeWrappedBollard(staticGroup, bankX + tan.x * 1.85, -0.2, bg + 0.62, bankZ + tan.z * 1.85, 0.11, mats);
      if (idx % 2 === 0) {
        addWickerFishTrap(staticGroup, bankX - tan.x * 1.5, bg + 0.14, bankZ - tan.z * 1.5, yaw, 0, 0.88, mats);
      }
      const fig = buildSongFigure({
        role: sp.role === 'washer' ? 'washer' : (sp.role === 'scholar' ? 'scholar' : 'villager'),
        carrying: false,
        hat: sp.role !== 'washer' && idx % 2 === 1,
        scale: 0.98,
        seed: 420 + idx * 11,
      });
      fig.position.set(bankX + nx * 0.32, bg + 0.14, bankZ + nz * 0.32);
      fig.rotation.y = yaw;
      townRoot.add(fig);
    });
  }

  // ============================================================================
  // 3. 城心十字重檐钟鼓楼与全城青石板御街、碎石街巷、沿河步道网（严格在桥台收口）
  // ============================================================================
  {
    const gCenter = groundAt(cx, cz);
    groundAt.addPavedZone?.(cx - 8.5, cx + 8.5, cz - 8.5, cz + 8.5);
    const bt = new THREE.Group();
    bt.name = 'county-bell-drum-tower';
    bt.position.set(cx, gCenter, cz);
    staticGroup.add(bt);

    const baseSize = 11.8;
    const archHalf = 2.4;
    const archTop = 3.88;
    const deckTop = 5.0;
    const legW = (baseSize - archHalf * 2) * 0.5;

    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lx = sx * (archHalf + legW * 0.5);
      const lz = sz * (archHalf + legW * 0.5);
      box(bt, [legW + 0.24, 1.15, legW + 0.24], [lx, 0.42, lz], mats.rock);
      box(bt, [legW, archTop - 0.7, legW], [lx, 0.7 + (archTop - 0.7) * 0.5, lz], townMats.brick);
      colliders.push({
        type: 'box',
        min: [cx + lx - legW * 0.5, gCenter - 0.3, cz + lz - legW * 0.5],
        max: [cx + lx + legW * 0.5, gCenter + deckTop, cz + lz + legW * 0.5],
      });
      groundAt.collisionGuard?.registerObstacle({
        x: cx + lx,
        z: cz + lz,
        width: legW + 0.36,
        depth: legW + 0.36,
        yaw: 0,
        kind: 'tower-pier',
        ref: bt,
      });
    }
    box(bt, [baseSize, deckTop - archTop, baseSize], [0, (deckTop + archTop) * 0.5, 0], townMats.brick);
    box(bt, [baseSize + 0.52, 0.24, baseSize + 0.52], [0, deckTop + 0.12, 0], townMats.stoneSlab);
    for (const side of [-1, 1]) {
      const rPos = side * (baseSize * 0.5 - 0.22);
      box(bt, [baseSize, 0.76, 0.22], [0, deckTop + 0.62, rPos], townMats.stoneLight);
      box(bt, [0.22, 0.76, baseSize], [rPos, deckTop + 0.62, 0], townMats.stoneLight);
      addMesh(bt, new THREE.BoxGeometry(2.75, 0.64, 0.16), lmGlobalMats.plaqueBellTower, [0, deckTop - 0.42, side * (baseSize * 0.5 + 0.08)], [0, side < 0 ? Math.PI : 0, 0]);
      addMesh(bt, new THREE.BoxGeometry(2.75, 0.64, 0.16), lmGlobalMats.plaqueDrumTower, [side * (baseSize * 0.5 + 0.08), deckTop - 0.42, 0], [0, side * Math.PI * 0.5, 0]);
    }

    const y1 = deckTop + 0.24, h1 = 3.45, w1 = 8.5;
    box(bt, [w1 - 1.8, h1, w1 - 1.8], [0, y1 + h1 * 0.5, 0], mats.wall);
    for (const px of [-w1 * 0.46, -w1 * 0.16, w1 * 0.16, w1 * 0.46]) {
      for (const pz of [-w1 * 0.46, w1 * 0.46]) {
        beam(bt, [px, y1, pz], [px, y1 + h1 + 0.1, pz], 0.14, townMats.vermilion, 7);
        beam(bt, [pz, y1, px], [pz, y1 + h1 + 0.1, px], 0.14, townMats.vermilion, 7);
      }
    }
    addMesh(bt, new THREE.CylinderGeometry(0.68, 0.76, 0.92, 12), townMats.vermilion, [0, y1 + 1.25, w1 * 0.36], [Math.PI * 0.5, 0, 0]);
    roof(bt, w1 + 3.0, w1 + 3.0, 1.38, [0, y1 + h1 + 0.08, 0], mats);

    const y2 = y1 + h1 + 1.02, h2 = 3.05, w2 = 6.4;
    box(bt, [w2 - 1.4, h2, w2 - 1.4], [0, y2 + h2 * 0.5, 0], mats.wall);
    for (const px of [-w2 * 0.46, 0, w2 * 0.46]) {
      for (const pz of [-w2 * 0.46, w2 * 0.46]) {
        beam(bt, [px, y2, pz], [px, y2 + h2 + 0.1, pz], 0.12, townMats.vermilion, 6);
        beam(bt, [pz, y2, px], [pz, y2 + h2 + 0.1, px], 0.12, townMats.vermilion, 6);
      }
    }
    addMesh(bt, new THREE.CylinderGeometry(0.36, 0.58, 0.96, 10), townMats.bronze, [0, y2 + 1.55, -w2 * 0.32]);
    roof(bt, w2 + 3.4, w2 + 3.4, 2.55, [0, y2 + h2 + 0.06, 0], mats);
    addMesh(bt, new THREE.ConeGeometry(0.32, 1.15, 8), townMats.plaqueGold, [0, y2 + h2 + 2.95, 0]);

    for (const lx of [-w1 * 0.54, w1 * 0.54]) for (const lz of [-w1 * 0.54, w1 * 0.54]) {
      addLantern(bt, lx, y1 + h1 - 0.08, lz, true, 1.18);
      addLantern(bt, lx * 0.78, y2 + h2 - 0.08, lz * 0.78, false, 1.05);
    }
    colliders.push({
      type: 'box',
      min: [cx - baseSize * 0.52, gCenter + archTop, cz - baseSize * 0.52],
      max: [cx + baseSize * 0.52, gCenter + y2 + h2 + 2.8, cz + baseSize * 0.52],
    });
  }

  // 十字青石板御街（自动在护城桥、虹桥、州桥桥台收束接拢！）
  addTownRoad([[cx, 754], [cx, 775.5]], 7.2, 'flagstone');
  addTownRoad([[cx, 798.2], [cx, 830.8]], 6.8, 'flagstone');
  addTownRoad([[cx, 849.2], [cx, cz - 6.5], [cx, cz + 6.5], [cx, 973.8]], 6.8, 'flagstone');
  addTownRoad([[cx, 996.5], [cx, 1038]], 6.2, 'flagstone');
  addTownRoad([[cx, 1034.5], [216.0, 1034.5]], 4.2, 'flagstone'); // 贯通南关大户庄院正门（彻底消除城外孤宅无路！）
  addTownRoad([[116.0, 1014], [145.0, 1014], [cx, 1014]], 5.0, 'flagstone'); // 清溪风雨廊桥连通西侧南关草市与南门御道！

  addTownRoad([[38, cz], [47.5, cz]], 5.6, 'gravel');
  addTownRoad([[70.2, cz], [128.5, cz]], 6.2, 'flagstone');
  addTownRoad([[147.5, cz], [cx - 6.5, cz], [cx + 6.5, cz], [285.8, cz]], 6.4, 'flagstone');
  addTownRoad([[308.5, cz], [348, cz]], 5.6, 'gravel');

  // 穿城清溪河畔青石/碎石河街与四坊横纵坊巷（严格避让清溪县衙南照壁与县学文庙礼制院墙！）
  addTownRoad([[186, 851], [244, 851], [270, 851]], 4.0, 'flagstone'); // 状元楼前临河繁华酒肆街！
  addTownRoad([[186, 829], [244, 829], [270, 829]], 3.4, 'gravel');    // 河北岸顺河巷
  addTownRoad([[150, 896], [150, 956]], 3.4, 'gravel');                 // 西南水巷东岸市巷
  addTownRoad([[86, 852.5], [129, 852.5], [129, 880]], 3.2, 'gravel');  // 西北县衙前街 -> 接通西御街
  addTownRoad([[123.5, 814], [123.5, 852.5]], 3.0, 'gravel');           // 西北县衙东厢吏房巷
  addTownRoad([[80.8, 900.2], [80.8, 962.0], [127.8, 962.0]], 3.0, 'flagstone'); // 翠微内湖西岸与南岸环湖青石堤径
  addTownRoad([[80.8, 900.2], [127.8, 900.2]], 2.8, 'flagstone');       // 翠微内湖北岸翠榭石径
  addTownRoad([[186, 910.0], [232, 910.0]], 3.0, 'gravel');             // 文庙北文昌书肆横巷（填实东南中块大空地！）
  addTownRoad([[232, 926], [276, 926]], 3.4, 'gravel');                 // 东南诗礼坊横街（在东纵街止步，不穿文庙）
  addTownRoad([[232, 961.5], [276, 961.5]], 3.2, 'flagstone');          // 东南翰林第南正门青石大街
  addTownRoad([[232, 852], [232, 961.5]], 3.2, 'gravel');               // 东坊南北纵街
  groundAt.collisionGuard?.syncRoads();

  // ============================================================================
  // 4. 东北枕河商业坊：三层彩楼欢门大酒楼「状元楼」（临穿城清溪河南岸面水而立！）与西北「清溪县衙」
  // ============================================================================
  function buildGrandSongWineTower(wx, wz, yaw = Math.PI) {
    const g0 = groundAt(wx, wz);
    groundAt.addPavedZone?.(wx - 7.5, wx + 7.5, wz - 7.5, wz + 7.5);
    const grp = new THREE.Group();
    grp.name = 'song-cai-lou-wine-tower';
    grp.position.set(wx, g0, wz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    const w = 11.2, d = 8.0;
    box(grp, [w + 0.8, 0.54, d + 0.8], [0, 0.27, 0], townMats.stoneSlab);
    const h1 = 3.20;
    box(grp, [w, h1, d], [0, 0.54 + h1 * 0.5, 0], mats.wall);
    for (let ix = -2; ix <= 2; ix++) {
      const px = ix * (w * 0.22);
      beam(grp, [px, 0.54, d * 0.5 + 0.06], [px, 0.54 + h1, d * 0.5 + 0.06], 0.11, townMats.vermilion, 6);
    }
    box(grp, [2.3, 2.38, 0.10], [0, 1.72, d * 0.5 + 0.04], mats.darkWood);
    for (const wxOff of [-3.2, 3.2]) {
      box(grp, [1.58, 1.48, 0.08], [wxOff, 2.08, d * 0.5 + 0.05], mats.window);
    }
    roof(grp, w + 2.5, d + 2.3, 1.10, [0, 0.54 + h1, 0], mats);

    const y2 = 0.54 + h1 + 0.78, h2 = 2.68, w2 = w * 0.90, d2 = d * 0.88;
    box(grp, [w2 + 0.9, 0.18, d2 + 1.1], [0, y2, 0], mats.wood);
    box(grp, [w2, h2, d2], [0, y2 + h2 * 0.5, 0], mats.wall);
    beam(grp, [-w2 * 0.52, y2 + 0.68, d2 * 0.55 + 0.25], [w2 * 0.52, y2 + 0.68, d2 * 0.55 + 0.25], 0.055, townMats.vermilion, 6);
    for (let r = -4; r <= 4; r++) {
      beam(grp, [r * 1.12, y2 + 0.08, d2 * 0.55 + 0.25], [r * 1.12, y2 + 0.70, d2 * 0.55 + 0.25], 0.036, townMats.vermilion, 5);
    }
    for (const ux of [-2.9, 0, 2.9]) {
      box(grp, [1.50, 1.56, 0.08], [ux, y2 + 1.28, d2 * 0.5 + 0.04], townMats.lanternGlow);
    }
    roof(grp, w2 + 2.6, d2 + 2.4, 1.18, [0, y2 + h2, 0], mats);

    const y3 = y2 + h2 + 0.76, h3 = 2.40, w3 = w * 0.72, d3 = d * 0.72;
    box(grp, [w3, h3, d3], [0, y3 + h3 * 0.5, 0], mats.wall);
    for (const px of [-w3 * 0.48, -w3 * 0.16, w3 * 0.16, w3 * 0.48]) {
      beam(grp, [px, y3, d3 * 0.5 + 0.04], [px, y3 + h3, d3 * 0.5 + 0.04], 0.095, townMats.vermilion, 6);
    }
    for (const ux of [-1.85, 0, 1.85]) {
      box(grp, [1.14, 1.28, 0.08], [ux, y3 + 1.16, d3 * 0.5 + 0.05], townMats.lanternGlow);
    }
    roof(grp, w3 + 3.0, d3 + 2.8, 1.98, [0, y3 + h3, 0], mats);

    // 门前竹木绑扎「彩楼欢门」直迎清溪河街与游船！
    const huanZ = d * 0.5 + 1.85;
    const huanH = 6.35;
    for (const hx of [-2.4, -0.95, 0.95, 2.4]) {
      beam(grp, [hx, 0.1, huanZ], [hx, huanH, huanZ], 0.068, mats.reed, 6);
      beam(grp, [hx, 2.85, d * 0.5 + 0.1], [hx, 3.25, huanZ], 0.052, mats.reed, 5);
    }
    for (const rowY of [3.2, 4.4, 5.6]) {
      beam(grp, [-2.6, rowY, huanZ], [2.6, rowY, huanZ], 0.055, townMats.vermilion, 6);
    }
    for (let k = -2; k <= 1; k++) {
      const xA = k * 1.18, xB = (k + 1) * 1.18;
      beam(grp, [xA, 3.2, huanZ + 0.04], [xB, 4.4, huanZ + 0.04], 0.036, townMats.plaqueGold, 5);
      beam(grp, [xB, 3.2, huanZ + 0.04], [xA, 4.4, huanZ + 0.04], 0.036, townMats.plaqueGold, 5);
      beam(grp, [xA, 4.4, huanZ + 0.04], [xB, 5.6, huanZ + 0.04], 0.036, mats.reed, 5);
      beam(grp, [xB, 4.4, huanZ + 0.04], [xA, 5.6, huanZ + 0.04], 0.036, mats.reed, 5);
    }
    roof(grp, 6.4, 1.55, 0.78, [0, huanH, huanZ], mats, townMats.vermilion, townMats.plaqueGold);
    for (const lx of [-2.15, -0.85, 0.85, 2.15]) {
      addLantern(grp, lx, 3.05, huanZ + 0.18, true, 1.05);
    }

    const wineLmMats = getSongCityLandmarkMaterials();
    addMesh(grp, new THREE.BoxGeometry(2.15, 0.56, 0.10), wineLmMats.plaqueShopSet[0], [0, 0.54 + h1 - 0.24, d * 0.5 + 0.14]);
    addMesh(grp, new THREE.BoxGeometry(1.92, 0.52, 0.10), wineLmMats.plaqueShopSet[0], [0, huanH - 0.36, huanZ + 0.12]);

    const poleX = 4.85, poleZ = d * 0.5 + 1.65;
    beam(grp, [poleX, 0, poleZ], [poleX, 10.4, poleZ], 0.085, mats.timber, 7);
    beam(grp, [poleX - 0.15, 9.8, poleZ], [poleX + 1.65, 9.8, poleZ], 0.048, mats.darkWood, 6);
    addMesh(grp, new THREE.BoxGeometry(1.02, 1.56, 0.045), wineLmMats.bannerShopSet[0], [poleX + 0.86, 8.92, poleZ]);

    for (let j = 0; j < 5; j++) {
      addMesh(grp, new THREE.CylinderGeometry(0.22, 0.18, 0.48, 8), mats.timber, [-3.9 + (j % 3) * 0.52, 0.54 + Math.floor(j / 3) * 0.46, d * 0.5 + 0.82]);
      addMesh(grp, new THREE.SphereGeometry(0.18, 7, 5), townMats.lanternRed, [-3.9 + (j % 3) * 0.52, 0.81 + Math.floor(j / 3) * 0.46, d * 0.5 + 0.82], [0, 0, 0], [1, 0.42, 1]);
    }

    colliders.push({
      type: 'box',
      min: [wx - w * 0.54, g0, wz - d * 0.54],
      max: [wx + w * 0.54, g0 + y3 + h3 + 2.0, wz + d * 0.54],
    });
    groundAt.collisionGuard?.registerObstacle({
      x: wx + Math.sin(yaw) * 0.75,
      z: wz + Math.cos(yaw) * 0.75,
      width: w + 1.6,
      depth: d + 3.2,
      yaw,
      kind: 'wine-tower',
      ref: grp,
    });
  }

  // 状元楼面北临河而建（北瞰清溪穿城河、西望州桥、东邻状元平桥，宋韵水城灵魂焦点！）
  buildGrandSongWineTower(212, 861.5, Math.PI);

  function buildCountyYamen(yx, yz) {
    const g0 = groundAt(yx, yz);
    groundAt.addPavedZone?.(yx - 16, yx + 16, yz - 15, yz + 20);
    const grp = new THREE.Group();
    grp.name = 'qingxi-county-yamen';
    grp.position.set(yx, g0, yz);
    staticGroup.add(grp);

    box(grp, [8.6, 0.46, 0.72], [0, 0.23, 18.2], mats.rock);
    box(grp, [7.8, 2.85, 0.46], [0, 1.85, 18.2], mats.wall);
    box(grp, [2.6, 1.45, 0.52], [0, 1.90, 18.2], mats.jadeRock);
    roof(grp, 9.2, 1.65, 0.68, [0, 3.30, 18.2], mats);

    const wHalf = 14.5, dHalf = 13.5;
    const addYamenWall = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
      const yaw = Math.atan2(-(z1 - z0), x1 - x0);
      const wb = box(grp, [len, 2.25, 0.32], [mx, 1.12, mz], mats.wall);
      wb.rotation.y = yaw;
      const wc = box(grp, [len + 0.18, 0.12, 0.48], [mx, 2.30, mz], mats.roof);
      wc.rotation.y = yaw;
    };
    addYamenWall(-wHalf, -dHalf, wHalf, -dHalf);
    addYamenWall(-wHalf, -dHalf, -wHalf, dHalf);
    addYamenWall(wHalf, -dHalf, wHalf, dHalf);
    addYamenWall(-wHalf, dHalf, -3.8, dHalf);
    addYamenWall(3.8, dHalf, wHalf, dHalf);

    box(grp, [7.8, 3.05, 3.6], [0, 1.52, dHalf], mats.wall);
    box(grp, [2.4, 2.35, 3.72], [0, 1.18, dHalf], townMats.vermilion);
    roof(grp, 9.6, 5.2, 1.45, [0, 3.08, dHalf], mats);
    for (const sx of [-1.85, 1.85]) {
      addMesh(grp, new THREE.CylinderGeometry(0.42, 0.42, 0.28, 10), mats.rock, [sx, 0.58, dHalf + 2.15], [0, 0, Math.PI * 0.5]);
      addLantern(grp, sx * 1.4, 2.75, dHalf + 2.0, true, 1.0);
    }
    for (const px of [-6.8, -4.8]) for (const pz of [dHalf + 1.4, dHalf + 3.4]) {
      beam(grp, [px, 0, pz], [px, 2.45, pz], 0.08, townMats.vermilion, 6);
    }
    roof(grp, 3.1, 3.1, 0.92, [-5.8, 2.45, dHalf + 2.4], mats);
    addMesh(grp, new THREE.CylinderGeometry(0.42, 0.46, 0.56, 10), townMats.vermilion, [-5.8, 1.25, dHalf + 2.4], [Math.PI * 0.5, 0, 0]);

    box(grp, [3.2, 0.08, 18.5], [0, 0.05, 2.5], townMats.stoneSlab);
    box(grp, [14.6, 0.95, 9.2], [0, 0.48, -5.2], mats.rock);
    box(grp, [12.8, 3.85, 7.2], [0, 0.95 + 1.92, -5.4], mats.wall);
    for (let c = -2; c <= 2; c++) {
      beam(grp, [c * 2.8, 0.95, -1.55], [c * 2.8, 4.82, -1.55], 0.145, townMats.vermilion, 7);
    }
    addMesh(grp, new THREE.BoxGeometry(2.8, 0.65, 0.14), lmGlobalMats.plaqueYamenGate, [0, 4.35, -1.42]);
    roof(grp, 16.2, 10.4, 2.45, [0, 4.82, -5.4], mats);

    for (const side of [-1, 1]) {
      box(grp, [3.8, 2.65, 11.6], [side * 10.2, 1.32, 3.2], mats.wall);
      roof(grp, 5.2, 13.0, 1.18, [side * 10.2, 2.68, 3.2], mats);
    }

    colliders.push({
      type: 'box',
      min: [yx - 7.5, g0, yz - 10.2],
      max: [yx + 7.5, g0 + 7.4, yz - 0.5],
    });
  }

  // 清溪县衙升级为完整三进「北宋清溪县署大院」（八字照壁 + 登闻鸣冤鼓亭 + 仪门 + 御箴戒石坊 + 六曹科房 + 重檐亲民正堂 + 后堂清风楼 + 值守衙役！）
  const yamenLandmark = buildSongYamenCompound({
    parent: staticGroup,
    x: 105.0,
    z: 829.5,
    yaw: 0,
    scale: 0.88,
    mats,
    groundAt,
    colliders,
    builders: { roof },
  });

  // 北御街对称「左钟右鼓」双高台重檐楼阁 —— 东「晨钟楼」(199.5, 818.5) 与 西「暮鼓楼」(156.5, 818.5)，严格坐北朝南 (yaw=0)！
  const bellTowerLandmark = buildSongBellOrDrumTower({
    parent: staticGroup,
    x: 199.5,
    z: 818.5,
    kind: 'bell',
    yaw: 0,
    scale: 0.90,
    mats,
    groundAt,
    colliders,
    builders: { roof },
  });
  const drumTowerLandmark = buildSongBellOrDrumTower({
    parent: staticGroup,
    x: 156.5,
    z: 818.5,
    kind: 'drum',
    yaw: 0,
    scale: 0.90,
    mats,
    groundAt,
    colliders,
    builders: { roof },
  });

  // 东南文昌坊「清溪县学文庙」（万仞宫墙 + 半月泮池 + 状元桥 + 棂星门 + 大成殿 + 尊经阁 + 讲学儒生！）
  const confucianTempleLandmark = buildSongConfucianTemple({
    parent: staticGroup,
    x: 207.5,
    z: 939.0,
    yaw: 0,
    scale: 0.80,
    mats,
    groundAt,
    colliders,
    builders: { roof, pine: (grp, wx, wy, wz, sc, m) => pine?.(townRoot, wx, wy, wz, sc, m, branches) },
  });

  // ============================================================================
  // 5. 满满当当的《清明上河图》十里商业长街、十字重檐角楼商肆、彩绘乌头坊门与四坊市井（约 150 栋）
  // ============================================================================
  // 主街与河街全幅青石铺装廊道及禁草带，令店铺门前与山墙夹缝皆为平整青石街沿，绝无野草丛生！
  const addCommercialPromenade = (minX, maxX, minZ, maxZ) => {
    groundAt.addPavedZone?.(minX - 1.2, maxX + 1.2, minZ - 1.2, maxZ + 1.2);
    const stepX = 6.5, stepZ = 6.5;
    for (let px = minX + stepX * 0.5; px < maxX; px += stepX) {
      for (let pz = minZ + stepZ * 0.5; pz < maxZ; pz += stepZ) {
        if (isNearWaterway(px, pz, 7.6, 8.8) || bridgeDeckYAt(px, pz) > 0.5) continue;
        const gy = groundAt(px, pz);
        if (gy < 1.05) continue;
        const w = Math.min(stepX + 0.14, maxX - px + stepX * 0.5);
        const d = Math.min(stepZ + 0.14, maxZ - pz + stepZ * 0.5);
        box(staticGroup, [w, 0.08, d], [px, gy + 0.015, pz], townMats.stoneSlab);
      }
    }
  };
  addCommercialPromenade(cx - 10.6, cx + 10.6, 809, 829);
  addCommercialPromenade(cx - 10.6, cx + 10.6, 851, 963);
  addCommercialPromenade(82, 126, cz - 10.5, cz + 10.5);
  addCommercialPromenade(150, 274, cz - 10.5, cz + 10.5);
  addCommercialPromenade(188, 272, 848, 864);
  addCommercialPromenade(188, 272, 818, 831);
  addCommercialPromenade(cx - 36, cx + 36, 756, 772);

  // 北宋十字街口与虹桥头双层重檐勾栏大商楼（绸缎庄、银楼、国药堂、大茶楼、虹桥酒楼）
  function buildTwoStoryCornerShop(sx, sz, yaw, { w = 6.8, d = 5.8, bannerMat = townMats.awningIndigo, roofTint = undefined } = {}) {
    if (isNearWaterway(sx, sz, 9.6, 10.8)) return false;
    const g0 = groundAt(sx, sz);
    if (g0 < 1.15) return false;
    groundAt.addPavedZone?.(sx - w * 0.65, sx + w * 0.65, sz - d * 0.65, sz + d * 0.65);

    const grp = new THREE.Group();
    grp.position.set(sx, g0, sz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    box(grp, [w + 0.45, 0.44, d + 0.45], [0, 0.18, 0], townMats.stoneSlab);
    const h1 = 2.95;
    box(grp, [w, h1, d], [0, 0.40 + h1 * 0.5, 0], mats.wall);
    // 首层敞口商业柱廊与临街曲尺大柜台
    for (let c = -2; c <= 2; c++) {
      const px = c * (w * 0.22);
      beam(grp, [px, 0.40, d * 0.5 + 0.06], [px, 0.40 + h1, d * 0.5 + 0.06], 0.095, townMats.vermilion, 6);
    }
    box(grp, [w * 0.72, 0.82, 0.58], [0, 0.80, d * 0.5 + 0.36], mats.wood);
    box(grp, [1.65, 2.15, 0.09], [0, 1.48, d * 0.5 + 0.03], mats.darkWood);
    // 出挑前廊斜布篷 + 金字竖匾
    const awning = box(grp, [w * 0.94, 0.07, 1.48], [0, 2.86, d * 0.5 + 0.76], bannerMat);
    awning.rotation.x = 0.24;
    addMesh(grp, new THREE.BoxGeometry(2.15, 0.48, 0.12), lmGlobalMats.plaqueShopSet[Math.abs(Math.round(sx + sz)) % lmGlobalMats.plaqueShopSet.length], [0, 3.16, d * 0.5 + 0.16]);
    roof(grp, w + 1.9, d + 1.8, 0.88, [0, 0.40 + h1, 0], mats, roofTint);

    // 二层出跳平座勾栏雅座与亮格花窗
    const y2 = 0.40 + h1 + 0.62, h2 = 2.48, w2 = w * 0.92, d2 = d * 0.88;
    box(grp, [w2 + 0.72, 0.16, d2 + 0.92], [0, y2, 0], mats.wood);
    box(grp, [w2, h2, d2], [0, y2 + h2 * 0.5, 0], mats.wall);
    beam(grp, [-w2 * 0.52, y2 + 0.62, d2 * 0.54 + 0.22], [w2 * 0.52, y2 + 0.62, d2 * 0.54 + 0.22], 0.048, townMats.vermilion, 5);
    for (let r = -3; r <= 3; r++) {
      beam(grp, [r * (w2 * 0.15), y2 + 0.06, d2 * 0.54 + 0.22], [r * (w2 * 0.15), y2 + 0.64, d2 * 0.54 + 0.22], 0.032, townMats.vermilion, 5);
    }
    for (const wxOff of [-w2 * 0.28, 0, w2 * 0.28]) {
      box(grp, [1.18, 1.32, 0.08], [wxOff, y2 + 1.18, d2 * 0.5 + 0.04], townMats.lanternGlow);
    }
    roof(grp, w2 + 2.15, d2 + 2.05, 1.48, [0, y2 + h2, 0], mats, roofTint);
    addLantern(grp, -w * 0.42, 2.75, d * 0.5 + 1.15, true, 0.96);
    addLantern(grp, w * 0.42, 2.75, d * 0.5 + 1.15, false, 0.96);

    // 招幌望竿
    beam(grp, [w * 0.52, 0.2, d * 0.5 + 0.95], [w * 0.52, 7.6, d * 0.5 + 0.95], 0.065, mats.timber, 6);
    beam(grp, [w * 0.52, 7.2, d * 0.5 + 0.95], [w * 0.52 + 1.65, 7.2, d * 0.5 + 0.95], 0.04, mats.darkWood, 5);
    box(grp, [1.38, 0.95, 0.05], [w * 0.52 + 0.88, 6.62, d * 0.5 + 0.95], bannerMat);

    colliders.push({
      type: 'box',
      min: [sx - Math.max(w, d) * 0.48, g0, sz - Math.max(w, d) * 0.48],
      max: [sx + Math.max(w, d) * 0.48, g0 + y2 + h2 + 1.4, sz + Math.max(w, d) * 0.48],
    });
    groundAt.collisionGuard?.registerObstacle({
      x: sx,
      z: sz,
      width: w + 0.5,
      depth: d + 0.8,
      yaw,
      kind: 'corner-shop',
      ref: grp,
    });
    return true;
  }

  // 十字街口四角与虹桥/州桥桥头 6 座重檐繁华商楼
  buildTwoStoryCornerShop(cx - 8.9, cz - 9.5, Math.PI * 0.5, { bannerMat: townMats.awningCeladon });
  buildTwoStoryCornerShop(cx + 8.9, cz - 9.5, -Math.PI * 0.5, { bannerMat: townMats.awningOchre });
  buildTwoStoryCornerShop(cx - 8.9, cz + 9.5, Math.PI * 0.5, { bannerMat: townMats.awningIndigo });
  buildTwoStoryCornerShop(cx + 8.9, cz + 9.5, -Math.PI * 0.5, { bannerMat: townMats.awningCloth });
  buildTwoStoryCornerShop(122.8, cz + 8.6, Math.PI, { w: 6.4, d: 5.4, bannerMat: townMats.awningOchre });
  buildTwoStoryCornerShop(153.6, cz + 8.6, Math.PI, { w: 6.4, d: 5.4, bannerMat: townMats.awningIndigo });

  // 横跨南北与东西御街的 4 座北宋彩绘乌头坊门牌楼（增添商业长街纵深层次感，净空 4.6m 供车马畅行）
  function buildWardArchway(ax, az, yaw) {
    const ag = groundAt(ax, az);
    if (ag < 1.1) return;
    const grp = new THREE.Group();
    grp.position.set(ax, ag, az);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    const halfSpan = 3.95;
    for (const side of [-1, 1]) {
      const px = side * halfSpan;
      box(grp, [0.68, 0.72, 0.88], [px, 0.36, 0], mats.rock);
      beam(grp, [px, 0.2, 0], [px, 6.15, 0], 0.145, townMats.vermilion, 7);
      beam(grp, [px * 1.32, 0.15, 0], [px * 1.32, 4.75, 0], 0.105, mats.timber, 6);
      beam(grp, [px, 4.35, 0], [px * 1.32, 4.35, 0], 0.08, townMats.vermilion, 5);
      addLantern(grp, px * 0.84, 4.48, 0, side < 0, 0.95);
    }
    beam(grp, [-halfSpan * 1.34, 4.82, 0], [halfSpan * 1.34, 4.82, 0], 0.12, townMats.vermilion, 6);
    beam(grp, [-halfSpan * 1.05, 5.58, 0], [halfSpan * 1.05, 5.58, 0], 0.11, mats.darkWood, 6);
    addMesh(grp, new THREE.BoxGeometry(2.85, 0.62, 0.16), lmGlobalMats.plaqueQingfeng, [0, 5.20, 0]);
    roof(grp, 6.2, 1.95, 0.95, [0, 6.08, 0], mats);
    roof(grp, 2.5, 1.55, 0.65, [-halfSpan * 1.16, 4.78, 0], mats);
    roof(grp, 2.5, 1.55, 0.65, [halfSpan * 1.16, 4.78, 0], mats);
  }
  buildWardArchway(cx, 851.8, 0);
  buildWardArchway(cx, 926.0, 0);
  buildWardArchway(121.5, cz, Math.PI * 0.5);
  buildWardArchway(232.0, cz, Math.PI * 0.5);

  // 城郭内全部采用青瓦粉墙宋制坊郭瓦屋，并为临街店铺自动配齐「出檐坡篷 + 敞口柜台货垛 + 金字招幌 + 马头封火山墙」！
  const URBAN_TILED_VARIANTS = [0, 3, 4, 9];
  const AWNING_CYCLE = [townMats.awningIndigo, townMats.awningOchre, townMats.awningCeladon, townMats.awningCloth];
  let shopSerial = 0;

  function buildUrbanShopHouse(hx, hz, angle, size = 0.96, variant = 0, hasBanner = false, bannerColor = null, withFireGable = false) {
    if (isNearWaterway(hx, hz, 10.2, 11.4)) return null;
    if (groundAt(hx, hz) < 1.15) return null;
    if (groundAt.collisionGuard?.obbOverlapsRoad(hx, hz, 2.55 * size, 2.05 * size, angle, 0.15)) return null;
    if (groundAt.collisionGuard?.obbOverlapsObstacle(hx, hz, 1.75 * size, 1.45 * size, angle, 0, 'buildingOnly')) return null;
    const safeVariant = URBAN_TILED_VARIANTS.includes(variant) ? variant : 0;
    try {
      const onMainAxis = Math.abs(hx - cx) < 12.5 || Math.abs(hz - cz) < 12.5;
      const nearCanal = distToPolyline2D(hx, hz, COUNTY_WATERWAY_POLYLINES.throughCanal) < 20.5;
      const isCommercial = hasBanner || onMainAxis || nearCanal;
      const rec = house(townRoot, hx, hz, size, mats, colliders, groundAt, angle, 1.2, safeVariant, {
        skipCourtyard: isCommercial || safeVariant === 3,
        courtyardScale: 0.58,
        courtyardStyle: 'urban',
      });
      buildings.push(rec);

      const idx = shopSerial++;
      const chosenBanner = bannerColor ?? AWNING_CYCLE[idx % AWNING_CYCLE.length];
      if (isCommercial) {
        const fx = Math.sin(angle), fz = Math.cos(angle);
        const rx = Math.cos(angle), rz = -Math.sin(angle);
        const frontDist = 2.08 * size;
        const cxFront = hx + fx * frontDist;
        const czFront = hz + fz * frontDist;
        const fg = Math.max(rec.baseY - 0.12, groundAt(cxFront, czFront));

        // 1) 临街出檐遮阳坡篷、门楣书丹金字匾额与前檐立柱（令整条长街铺面连成热闹廊市！）
        const lmSignMats = getSongCityLandmarkMaterials();
        const shopFrontGrp = new THREE.Group();
        shopFrontGrp.position.set(hx, rec.baseY, hz);
        shopFrontGrp.rotation.y = angle;
        staticGroup.add(shopFrontGrp);

        addMesh(
          shopFrontGrp,
          new THREE.BoxGeometry(1.42 * size, 0.38 * size, 0.07),
          lmSignMats.plaqueShopSet[idx % lmSignMats.plaqueShopSet.length],
          [0, 1.98 * size, 1.88 * size],
        );

        const awningW = 4.15 * size;
        const awningPane = box(shopFrontGrp, [awningW, 0.06, 1.28], [0, 2.28 * size, 2.24 * size], chosenBanner);
        awningPane.rotation.x = 0.25;
        for (const postSide of [-1, 1]) {
          beam(
            shopFrontGrp,
            [postSide * awningW * 0.46, -0.15, 2.76 * size],
            [postSide * awningW * 0.46, 2.12 * size, 2.76 * size],
            0.038,
            mats.timber,
            5,
          );
        }

        // 2) 敞口铺面木柜台与分类百货陈列（酒坛、绸匹架、粮袋药篓交替）
        const tradeKind = idx % 3;
        box(shopFrontGrp, [1.85 * size, 0.76, 0.54], [-0.72 * size, 0.38, 2.12 * size], mats.wood);
        if (tradeKind === 0) {
          for (let j = 0; j < 2; j++) {
            addMesh(shopFrontGrp, new THREE.CylinderGeometry(0.19, 0.15, 0.42, 7), mats.timber, [1.12 * size + j * 0.42, 0.21, 2.16 * size]);
            addMesh(shopFrontGrp, new THREE.SphereGeometry(0.15, 6, 5), townMats.lanternRed, [1.12 * size + j * 0.42, 0.44, 2.16 * size], [0, 0, 0], [1, 0.4, 1]);
          }
        } else if (tradeKind === 1) {
          beam(shopFrontGrp, [0.78 * size, 0, 2.18 * size], [0.78 * size, 1.52, 2.18 * size], 0.032, mats.darkWood, 5);
          beam(shopFrontGrp, [1.62 * size, 0, 2.18 * size], [1.62 * size, 1.52, 2.18 * size], 0.032, mats.darkWood, 5);
          beam(shopFrontGrp, [0.74 * size, 1.46, 2.18 * size], [1.66 * size, 1.46, 2.18 * size], 0.028, mats.reed, 5);
          box(shopFrontGrp, [0.72 * size, 0.92, 0.05], [1.20 * size, 0.96, 2.18 * size], AWNING_CYCLE[(idx + 1) % AWNING_CYCLE.length]);
        } else {
          addMesh(shopFrontGrp, new THREE.CylinderGeometry(0.24, 0.20, 0.28, 7), townMats.sack, [-0.72 * size, 0.88, 2.12 * size]);
          addMesh(shopFrontGrp, new THREE.BoxGeometry(0.34, 1.38, 0.08), lmGlobalMats.plaqueVertical, [1.58 * size, 1.15, 1.92 * size]);
        }

        // 3) 宋制阶梯式马头封火山墙（每隔数铺耸立一道粉墙黛瓦封火墙，勾勒地道坊市天际线）
        if (withFireGable) {
          const gx = 2.38 * size;
          box(shopFrontGrp, [0.22, 3.05 * size, 3.65 * size], [gx, 1.52 * size, 0], mats.wall);
          box(shopFrontGrp, [0.24, 0.88 * size, 2.15 * size], [gx, 3.35 * size, 0], mats.wall);
          box(shopFrontGrp, [0.32, 0.12, 3.82 * size], [gx, 3.08 * size, 0], mats.roof);
          box(shopFrontGrp, [0.34, 0.12, 2.32 * size], [gx, 3.82 * size, 0], mats.roof);
        }

        // 4) 挑出街面的书丹酒旗茶幌（酒/茶/绸/药双面楷书）与檐灯
        if (hasBanner || idx % 2 === 0) {
          const px = hx + fx * (2.55 * size) + rx * (2.05 * size);
          const pz = hz + fz * (2.55 * size) + rz * (2.05 * size);
          const py = Math.max(fg - 0.1, groundAt(px, pz));
          if (py > 0.95) {
            beam(staticGroup, [px, py, pz], [px, py + 5.35, pz], 0.052, mats.timber, 6);
            beam(staticGroup, [px, py + 5.05, pz], [px + fx * 1.18, py + 5.05, pz + fz * 1.18], 0.035, mats.darkWood, 5);
            const signFlagMat = lmSignMats.bannerShopSet[idx % lmSignMats.bannerShopSet.length];
            const flag = addMesh(
              staticGroup,
              new THREE.BoxGeometry(0.72, 1.08, 0.032),
              signFlagMat,
              [px + fx * 0.62, py + 4.44, pz + fz * 0.62],
              [0, angle + Math.PI * 0.5, 0],
            );
            flag.castShadow = false;
          }
        }
        if (idx % 3 === 0) {
          addLantern(shopFrontGrp, -awningW * 0.42, 2.02 * size, 2.68 * size, idx % 6 === 0, 0.82);
        }
      }
      return rec;
    } catch {
      return null;
    }
  }

  const urbanPlots = [];
  const pushRow = (coords, angle, baseSize = 0.95, commercial = true) => {
    coords.forEach(([px, pz], idx) => {
      const v = URBAN_TILED_VARIANTS[(idx + Math.abs(Math.round(px + pz))) % URBAN_TILED_VARIANTS.length];
      const sz = baseSize + ((idx % 3) - 1) * 0.03;
      const banner = commercial && (idx % 2 === 0);
      const fireGable = commercial && (idx % 3 === 1);
      urbanPlots.push([px, pz, angle, sz, v, banner, AWNING_CYCLE[idx % AWNING_CYCLE.length], fireGable]);
    });
  };

  // (A) 南北十里御街北段（临江门 -> 州桥 -> 钟鼓楼广场）：比屋连檐、铺席接栋！
  pushRow([813.0, 823.8, 855.2, 866.0].map(zVal => [cx - 7.75, zVal]), Math.PI * 0.5, 0.95, true);
  pushRow([813.0, 823.8, 855.2, 866.0].map(zVal => [cx + 7.75, zVal]), -Math.PI * 0.5, 0.95, true);

  // (B) 南北十里御街南段（钟鼓楼广场 -> 望山门）：一二三层错落有致，且保留 17 栋一层瓦肆衔接长街！
  pushRow([903.4, 908.8, 919.6, 932.2, 937.6, 943.0, 953.8, 959.2].map(zVal => [cx - 7.75, zVal]), Math.PI * 0.5, 0.96, true);
  pushRow([903.4, 908.8, 914.2, 919.6, 932.2, 943.0, 948.4, 953.8, 959.2].map(zVal => [cx + 7.75, zVal]), -Math.PI * 0.5, 0.96, true);

  // (C) 东西虹桥御街西段（通津门 -> 清溪虹桥 -> 钟鼓楼广场）：复刻《清明上河图》虹桥大街盛景！
  pushRow([85.6, 91.0, 101.8, 107.2, 118.0, 154.0, 164.8].map(xVal => [xVal, cz - 7.65]), 0, 0.95, true);
  pushRow([85.6, 96.4, 101.8, 112.6, 166.0].map(xVal => [xVal, cz + 7.65]), Math.PI, 0.95, true);

  // (D) 东西御街东段（钟鼓楼广场 -> 迎春门）：一二三层高低相间，保留 21 栋一层临街铺席！
  pushRow([196.6, 207.4, 212.8, 218.2, 223.6, 239.8, 250.6, 256.0, 261.4, 272.0].map(xVal => [xVal, cz - 7.65]), 0, 0.95, true);
  pushRow([196.6, 202.0, 207.4, 212.8, 223.6, 239.8, 245.2, 250.6, 261.4, 266.8, 272.0].map(xVal => [xVal, cz + 7.65]), Math.PI, 0.95, true);

  // (E) 清溪穿城河北岸枕水茶坊绸行长街（避让东晨钟楼广场，一二层临水错落）+ 北城顺城后街（全幅充实！）
  pushRow([210.5, 221.5, 227.0, 238.0, 251.0, 262.0, 267.5].map(xVal => [xVal, 821.6]), 0, 0.94, true);
  pushRow([207, 214, 223, 232, 241, 253, 262, 270].map(xVal => [xVal, 811.4]), 0, 0.92, false);

  // (F) 清溪穿城河南岸（状元楼东西两侧酒肆、果子行、香药铺满满当当衔接成片！）+ 东北坊后巷院落
  pushRow([193.4, 224.0, 238.4, 251.6, 262.6, 268.1].map(xVal => [xVal, 858.8]), Math.PI, 0.95, true);
  pushRow([194.5, 203.5, 212.5, 246.0, 255.0, 264.0, 271.5].map(xVal => [xVal, 868.5]), 0, 0.92, false);

  // (G) 西南穿城水巷东岸连绵枕河市肆与人家（西侧敞开为「翠微内湖 + 湖心芳洲」城内园林水景！）
  pushRow([903.0, 914.6, 920.2, 938.0, 943.8, 955.4].map(zVal => [155.2, zVal]), -Math.PI * 0.5, 0.93, true);
  // 东侧二进里坊民居（填实水巷东岸与南御街之间空档，严格坐北朝南 yaw=0！）
  pushRow([[162.8, 906.0], [162.8, 919.5], [162.8, 932.5], [162.8, 956.5]], 0, 0.88, false);

  // (H) 东坊南北百工街 (x=232)（东侧专辟「醉春花楼」青楼彩馆与坐北朝南「翰林第」四进加园林甲第！）
  for (const zVal of [868.5, 904.5, 917.5, 934.5, 947.5, 954.0]) {
    urbanPlots.push([225.0, zVal, Math.PI * 0.5, 0.92, 0, true, townMats.awningCeladon, false]);
    if (zVal < 925.0) {
      urbanPlots.push([239.0, zVal, -Math.PI * 0.5, 0.92, 4, true, townMats.awningOchre, false]);
    }
  }

  // (H2) 彻底填实「文庙北文昌书肆坊」(x∈[192,220], z∈[898,922]) 与「东市醉春坊周遭大空坪」(x∈[240,273], z∈[898,924])！
  pushRow([[194.5, 902.5], [203.0, 902.5], [211.5, 902.5], [219.5, 902.5]], 0, 0.91, true);
  pushRow([[194.5, 917.2], [203.0, 917.2], [211.5, 917.2], [219.5, 917.2]], Math.PI, 0.91, true);
  pushRow([[243.5, 900.8], [243.5, 910.2], [270.8, 900.8], [270.8, 910.2]], 0, 0.92, false);
  pushRow([[243.5, 920.2], [252.5, 920.2], [261.5, 920.2], [270.5, 920.2]], 0, 0.92, true);
  pushRow([[242.0, 934.5], [242.0, 945.5], [242.0, 954.5]], 0, 0.88, false);

  // (I) 西北县衙东西两厢公房、常平官仓、暮鼓楼前街坊与瓦舍周遭（彻底消除西北象限大片空草坪！）
  for (const xVal of [86.5, 93.2, 122.0]) {
    urbanPlots.push([xVal, 860.5, Math.PI, 0.94, 9, true, townMats.awningOchre, false]);
  }
  pushRow([[86.5, 870.2], [122.0, 870.2]], 0, 0.90, true);
  // 县衙西侧城根常平官仓与值房（坐北朝南 yaw=0）
  pushRow([[84.8, 815.5], [84.8, 826.5], [84.8, 837.5], [84.8, 846.5]], 0, 0.90, false);
  // 县衙东侧六房官署、吏员宅院与内河弯道北岸民居（坐北朝南 yaw=0，避让穿城河与暮鼓楼！）
  pushRow([[129.5, 813.5], [137.8, 813.5], [146.0, 813.5], [129.5, 824.5], [137.8, 824.5], [129.5, 836.5], [129.5, 845.5]], 0, 0.91, false);
  pushRow([[160.5, 859.0], [160.5, 869.0]], 0, 0.90, true);

  // (I2) 南关风雨廊桥西端「南关河畔草市茶肆」（令廊桥西延接通生动水岸小集，彻底消除断头桥！）
  pushRow([[121.0, 1007.2], [130.5, 1007.2]], 0, 0.92, true);
  pushRow([[121.0, 1020.8], [130.5, 1020.8]], Math.PI, 0.92, true);

  let builtTownHouses = 0;
  for (const plot of urbanPlots) {
    if (buildUrbanShopHouse(...plot)) builtTownHouses++;
  }

  // (J) 商业长街穿插二层勾栏商楼（茶坊/绸缎庄/药局）与三层「彩楼欢门」正店大酒楼，彻底打破单层扁平天际线！
  const multiStorySpecs = [
    // 南北御街北段（州桥南北两侧二层、三层酒楼茶肆）
    [cx - 8.1, 818.4, Math.PI * 0.5, 2, 6.2, 5.4, true],
    [cx + 8.1, 818.4, -Math.PI * 0.5, 2, 6.2, 5.4, false],
    [cx - 8.2, 860.6, Math.PI * 0.5, 3, 6.6, 5.6, false],
    [cx + 8.2, 860.6, -Math.PI * 0.5, 2, 6.2, 5.4, true],
    // 南北御街南段（穿插三层欢门酒楼与二层马头墙绸庄）
    [cx - 8.2, 914.2, Math.PI * 0.5, 3, 6.8, 5.6, false],
    [cx + 8.1, 937.6, -Math.PI * 0.5, 2, 6.4, 5.4, true],
    [cx - 8.1, 948.4, Math.PI * 0.5, 2, 6.4, 5.4, true],
    // 东西虹桥御街西段（虹桥桥头三层欢门酒肆与二层茶楼）
    [96.4, cz - 8.0, 0, 2, 6.2, 5.4, true],
    [112.6, cz - 8.1, 0, 3, 6.8, 5.6, false],
    [159.4, cz - 8.0, 0, 2, 6.2, 5.4, false],
    [91.0, cz + 8.0, Math.PI, 2, 6.2, 5.4, true],
    [107.2, cz + 8.0, Math.PI, 2, 6.2, 5.4, false],
    [160.8, cz + 8.1, Math.PI, 3, 6.6, 5.6, false],
    // 东西御街东段（二层、三层大商号高低错落）
    [202.0, cz - 8.0, 0, 2, 6.4, 5.4, true],
    [218.2, cz + 8.1, Math.PI, 3, 6.8, 5.6, false],
    [245.2, cz - 8.0, 0, 2, 6.4, 5.4, false],
    [256.0, cz + 8.0, Math.PI, 2, 6.4, 5.4, true],
    [266.8, cz - 8.1, 0, 3, 6.8, 5.6, false],
    // 穿城清溪河两岸临水二层茶楼、歌馆与三层临水酒楼
    [216.0, 821.8, 0, 2, 6.2, 5.2, true],
    [232.5, 821.8, 0, 3, 6.6, 5.4, false],
    [256.5, 821.8, 0, 2, 6.2, 5.2, true],
    [199.0, 859.2, Math.PI, 2, 6.2, 5.2, true],
    [245.0, 859.2, Math.PI, 2, 6.2, 5.2, false],
    [257.1, 859.2, Math.PI, 3, 6.6, 5.4, false],
    // 西南水巷东岸与东坊百工街二层楼阁
    [155.6, 908.8, -Math.PI * 0.5, 2, 6.0, 5.2, true],
    [155.6, 932.2, -Math.PI * 0.5, 2, 6.0, 5.2, true],
    [155.6, 949.6, -Math.PI * 0.5, 2, 6.0, 5.2, false],
    [224.8, 880.0, Math.PI * 0.5, 2, 6.0, 5.2, false],
    [224.8, 911.0, Math.PI * 0.5, 2, 6.0, 5.2, true],
    [239.2, 875.5, -Math.PI * 0.5, 2, 6.0, 5.2, true],
  ];
  let multiStoryShopCount = 7; // 含十字街与虹桥 6 座双层角楼 + 三层状元楼
  multiStorySpecs.forEach(([mx, mz, myaw, mStories, mw, md, matou], mIdx) => {
    if (isNearWaterway(mx, mz, 9.2, 10.6)) return;
    const built = buildSongMultiStoryShop({
      parent: staticGroup,
      x: mx,
      z: mz,
      yaw: myaw,
      stories: mStories,
      width: mw,
      depth: md,
      hasMatouWall: matou,
      hasHuanmen: mStories >= 3,
      hasBanner: true,
      mats,
      groundAt,
      colliders,
      builders: { roof },
      seed: 101 + mIdx * 13,
    });
    if (built) {
      multiStoryShopCount++;
      const hw = mw * 0.5, hd = md * 0.5;
      const cY = Math.cos(myaw), sY = Math.sin(myaw);
      const footprint = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [
        mx + lx * cY + lz * sY,
        mz - lx * sY + lz * cY,
      ]);
      const cornerGrounds = [...footprint.map(([fx, fz]) => groundAt(fx, fz)), groundAt(mx, mz)];
      const minFG = Math.min(...cornerGrounds);
      const bY = built.baseY;
      const bottom = minFG - 0.35;
      const foundation = box(townRoot, [mw + 0.4, bY - bottom, md + 0.4], [mx, (bY + bottom) * 0.5, mz], mats.rock);
      foundation.rotation.y = myaw;
      const recGrp = new THREE.Group();
      recGrp.position.set(mx, bY, mz);
      buildings.push({
        group: recGrp,
        foundation,
        footprint,
        courtyardFootprint: null,
        courtyardStyle: null,
        isThatchHouse: false,
        baseY: bY,
        bottom,
        maxFoundationRise: Math.max(0.65, bY - minFG + 0.25),
        size: 1.02,
        stories: mStories,
      });
    }
  });

  // (K) 四象限城内里坊自动补密填充（彻底消除西北/东北/西南/东南大片裸露草坪空地，严格避让穿城河、内湖、衙门、文庙、钟鼓楼、主街与既有建筑！）
  {
    let infillSeed = 0;
    for (let pz = northZ + 8.5; pz <= southZ - 8.5; pz += 6.2) {
      const rowShift = ((Math.round(pz) * 11) % 3) * 0.85;
      for (let px = westX + 8.5 + rowShift; px <= eastX - 8.5; px += 6.2) {
        // 严格避让西南翠微内湖园林水岸
        if (px < 148 && pz > 896) continue;
        // 避让穿城清溪河、护城河、桥梁及核心地标礼仪广场
        if (isNearWaterway(px, pz, 8.8, 9.8) || bridgeDeckYAt(px, pz) > 0.25) continue;
        if (Math.hypot(px - cx, pz - cz) < 14.5) continue;
        if (Math.hypot(px - 165.5, pz - 870) < 10.5 || Math.hypot(px - 194.5, pz - 870) < 10.5) continue;
        // 避让县衙、文庙、翰林第、醉春花楼及瓦舍礼仪庭院
        if (px >= 93 && px <= 122 && pz >= 813 && pz <= 858) continue;
        if (px >= 191 && px <= 224 && pz >= 921 && pz <= 960) continue;
        if (px >= 245 && px <= 275 && pz >= 927 && pz <= 963) continue;
        if (px >= 247 && px <= 268 && pz >= 898 && pz <= 920) continue;
        if (px >= 94 && px <= 122 && pz >= 862 && pz <= 878) continue;

        const gHere = groundAt(px, pz);
        if (gHere < 1.25) continue;
        if (groundAt.collisionGuard?.obbOverlapsRoad(px, pz, 3.0, 2.5, 0, 0.25)) continue;
        if (groundAt.collisionGuard?.obbOverlapsObstacle(px, pz, 2.6, 2.2, 0, 0.12, 'buildingOnly')) continue;

        infillSeed++;
        const vPick = URBAN_TILED_VARIANTS[infillSeed % URBAN_TILED_VARIANTS.length];
        if (infillSeed % 5 === 0) {
          const built2 = buildSongMultiStoryShop({
            parent: staticGroup,
            x: px,
            z: pz,
            yaw: 0,
            stories: 2,
            width: 5.5,
            depth: 4.8,
            hasMatouWall: infillSeed % 10 === 0,
            hasHuanmen: false,
            hasBanner: false,
            mats,
            groundAt,
            colliders,
            builders: { roof },
            seed: 700 + infillSeed * 7,
          });
          if (built2) {
            multiStoryShopCount++;
            groundAt.addPavedZone?.(px - 5.2, px + 5.2, pz - 5.2, pz + 5.2);
            continue;
          }
        }
        const rec = buildUrbanShopHouse(px, pz, 0, 0.86 + (infillSeed % 3) * 0.03, vPick, false, null, infillSeed % 4 === 0);
        if (rec) {
          builtTownHouses++;
          groundAt.addPavedZone?.(px - 5.2, px + 5.2, pz - 5.2, pz + 5.2);
        }
      }
    }
  }

  // 水巷东岸后坊五彩晒布高架
  {
    const dx = 162.8, dz = 946.0;
    const dg = groundAt(dx, dz);
    if (dg > 1.2) {
      groundAt.addPavedZone?.(dx - 3.6, dx + 3.6, dz - 4.6, dz + 4.6);
      const dyeMats = [townMats.awningIndigo, townMats.awningCeladon, townMats.awningCloth, townMats.awningOchre];
      for (let r = 0; r < 3; r++) {
        const rz = dz - 2.4 + r * 2.4;
        beam(staticGroup, [dx - 2.2, dg, rz], [dx - 2.2, dg + 3.05, rz], 0.055, mats.timber, 5);
        beam(staticGroup, [dx + 2.2, dg, rz], [dx + 2.2, dg + 3.05, rz], 0.055, mats.timber, 5);
        beam(staticGroup, [dx - 2.4, dg + 2.98, rz], [dx + 2.4, dg + 2.98, rz], 0.042, mats.reed, 5);
        for (const cxOff of [-1.15, 0, 1.15]) {
          const cloth = box(staticGroup, [0.86, 2.15, 0.04], [dx + cxOff, dg + 1.88, rz], dyeMats[(r + Math.round(cxOff + 2)) % dyeMats.length]);
          cloth.rotation.x = 0.08 * ((r % 2) ? 1 : -1);
        }
      }
    }
  }

  // ============================================================================
  // 4c. 清溪城内宏阔「翠微内湖 + 湖心芳洲 + 翠微阁 + 翠微水榭 + 九曲白麻石桥 + 荷风画舫」
  //     （45m × 57m 满坊碧水，繁体自右向左匾额：「翠微閣」「翠微水榭」）
  // ============================================================================
  const qingxiInnerLakeCenter = [106.0, 931.0];
  {
    const km = getSongArchKitMaterials();
    const lmMats = getSongCityLandmarkMaterials();
    const [lx0, lz0] = qingxiInnerLakeCenter;
    const lakeGrp = new THREE.Group();
    lakeGrp.name = 'qingxi-cuiwei-inner-lake';
    staticGroup.add(lakeGrp);

    // 1) 圆角矩形环湖青石条石驳岸（45m × 57m，精准压盖水陆交界，绝不露黄泥滩；东侧 z≈929 留出活水支渠通清溪穿城河）
    const evalLakePt = u => {
      const ang = u * TAU;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const denom = Math.pow(Math.pow(Math.abs(ca), 4.5) + Math.pow(Math.abs(sa), 4.5), 1 / 4.5);
      const wave = 1.0 + 0.024 * Math.sin(ang * 3 + 0.6);
      return [
        lx0 + (ca / denom) * 22.3 * wave,
        lz0 + (sa / denom) * 28.3 * wave,
      ];
    };
    const rimSegs = 60;
    for (let s = 0; s < rimSegs; s++) {
      const [xA, zA] = evalLakePt(s / rimSegs);
      const [xB, zB] = evalLakePt((s + 1) / rimSegs);
      const mx = (xA + xB) * 0.5;
      const mz = (zA + zB) * 0.5;
      if (mx > 123.5 && Math.abs(mz - 929.0) < 5.6) continue;
      const segLen = Math.hypot(xB - xA, zB - zA) + 0.28;
      const yaw = Math.atan2(xB - xA, zB - zA);
      // 保持环湖条石压顶水平齐整（恒定 2.04m），彻底根除西岸误采西城墙坡脚造成的 1.1m 突兀高低断阶！
      const shoreY = 2.04;
      addAshlarRevetmentBlock(lakeGrp, [1.56, 1.15, segLen + 0.14], [mx, -0.22, mz], yaw, wfMats.mossyWaterBase, 2.2);
      addAshlarRevetmentBlock(lakeGrp, [1.45, shoreY - 0.34, segLen], [mx, 0.34 + (shoreY - 0.34) * 0.5, mz], yaw, wfMats.ashlarRevetment, 2.2);
      addAshlarRevetmentBlock(lakeGrp, [1.68, 0.20, segLen + 0.10], [mx, shoreY + 0.06, mz], yaw, wfMats.graniteCoping, 2.0);
      lakeDeckZones.push({ minX: mx - 1.2, maxX: mx + 1.2, minZ: mz - 1.2, maxZ: mz + 1.2, topY: shoreY + 0.16 });
      const nearWestBridge = mx < 86.5 && Math.abs(mz - 931.0) < 2.6;
      const nearNorthXie = mz < 905.5 && Math.abs(mx - 114.5) < 5.6;
      if (!nearWestBridge && !nearNorthXie && s % 6 !== 2) {
        addMesh(lakeGrp, new THREE.BoxGeometry(0.12, 0.48, segLen * 0.88), wfMats.carvedBaluster, [mx, shoreY + 0.40, mz], [0, yaw, 0]);
        addMesh(lakeGrp, new THREE.BoxGeometry(0.17, 0.08, segLen + 0.04), wfMats.graniteCoping, [mx, shoreY + 0.65, mz], [0, yaw, 0]);
      }
    }
    // 活水支渠南北两岸连续条石翼墙驳岸（x ∈ [126.2, 132.8], z = 929 ± 4.8，无缝衔接清溪西岸与翠微东堤，绝无泥口！）
    for (const sideZ of [-4.8, 4.8]) {
      const bg = 2.04;
      addAshlarRevetmentBlock(lakeGrp, [6.8, bg + 1.25, 0.98], [129.6, (bg - 1.25) * 0.5, 929.0 + sideZ], 0, wfMats.ashlarRevetment, 2.2);
      addAshlarRevetmentBlock(lakeGrp, [7.0, 0.18, 1.18], [129.6, bg + 0.06, 929.0 + sideZ], 0, wfMats.graniteCoping, 2.0);
    }

    // 2) 湖心「芳洲」(104.2, 931.0) 条石驳岸、太湖石叠石与重檐歇山「翠微閣」（繁体自右向左匾额）
    const ix0 = 104.2, iz0 = 931.0;
    const isleY = Math.max(1.94, groundAt(ix0, iz0));
    const isleSegs = 24;
    for (let s = 0; s < isleSegs; s++) {
      const a0 = (s / isleSegs) * TAU;
      const a1 = ((s + 1) / isleSegs) * TAU;
      const xA = ix0 + Math.cos(a0) * 6.8, zA = iz0 + Math.sin(a0) * 8.5;
      const xB = ix0 + Math.cos(a1) * 6.8, zB = iz0 + Math.sin(a1) * 8.5;
      const mx = (xA + xB) * 0.5, mz = (zA + zB) * 0.5;
      const segLen = Math.hypot(xB - xA, zB - zA) + 0.24;
      const yaw = Math.atan2(xB - xA, zB - zA);
      addAshlarRevetmentBlock(lakeGrp, [1.26, 1.10, segLen + 0.10], [mx, -0.22, mz], yaw, wfMats.mossyWaterBase, 2.0);
      addAshlarRevetmentBlock(lakeGrp, [1.18, isleY - 0.34, segLen], [mx, 0.34 + (isleY - 0.34) * 0.5, mz], yaw, wfMats.ashlarRevetment, 2.0);
      addAshlarRevetmentBlock(lakeGrp, [1.36, 0.18, segLen + 0.08], [mx, isleY + 0.06, mz], yaw, wfMats.graniteCoping, 1.8);
    }
    lakeDeckZones.push({ minX: ix0 - 6.6, maxX: ix0 + 6.6, minZ: iz0 - 8.3, maxZ: iz0 + 8.3, topY: isleY + 0.15 });
    // 填实芳洲驳岸内侧翠绿草坡洲土，与压顶条石齐平，根除“湖心石浴盆”下陷凹坑！
    const fangzhouCap = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.04, 1.38, 28), mats.grass ?? mats.earth);
    fangzhouCap.scale.set(6.4, 1, 8.1);
    fangzhouCap.position.set(ix0, isleY - 0.58, iz0);
    fangzhouCap.receiveShadow = true;
    lakeGrp.add(fangzhouCap);

    const pav = new THREE.Group();
    pav.position.set(ix0 + 0.5, isleY, iz0);
    lakeGrp.add(pav);
    box(pav, [6.4, 0.52, 6.4], [0, 0.26, 0], townMats.stoneSlab);
    const py1 = 0.52, ph = 2.74;
    for (const px of [-2.55, 2.55]) {
      for (const pz of [-2.55, 2.55]) {
        addMesh(pav, new THREE.CylinderGeometry(0.125, 0.14, ph, 10), km.vermilion, [px, py1 + ph * 0.5, pz]);
        addMesh(pav, new THREE.CylinderGeometry(0.20, 0.24, 0.15, 10), townMats.stoneLight, [px, py1 + 0.075, pz]);
      }
    }
    for (const sz of [-2.55, 2.55]) box(pav, [5.1, 0.42, 0.13], [0, py1 + 0.25, sz], km.vermilion);
    box(pav, [0.13, 0.42, 5.1], [2.55, py1 + 0.25, 0], km.vermilion);
    addDougongBracketRow(pav, { width: 5.3, depth: 5.3, y: py1 + ph + 0.10, countX: 5, countZ: 5, scale: 0.84 });
    const pavRoof = getCurvedXieshanRoofGeometries(8.0, 8.0, 1.66);
    addMesh(pav, pavRoof.tileGeom, km.greyTile, [0, py1 + ph + 0.18, 0]);
    addMesh(pav, pavRoof.trimGeom, km.cypressDark, [0, py1 + ph + 0.18, 0]);
    addMesh(pav, new THREE.BoxGeometry(1.68, 0.50, 0.09), lmMats.plaqueCuiweiPavilion, [-2.68, py1 + ph - 0.16, 0], [0, -Math.PI * 0.5, 0]);
    addMesh(pav, new THREE.BoxGeometry(1.68, 0.50, 0.09), lmMats.plaqueCuiweiPavilion, [2.68, py1 + ph - 0.16, 0], [0, Math.PI * 0.5, 0]);

    addCraggyCliffBoulders(lakeGrp, ix0 + 2.4, isleY + 0.34, iz0 - 4.8, { count: 4, spreadX: 1.5, spreadZ: 1.2, scale: 1.22, seed: 929 });
    addCraggyCliffBoulders(lakeGrp, ix0 + 2.0, isleY + 0.34, iz0 + 5.0, { count: 3, spreadX: 1.4, spreadZ: 1.1, scale: 1.16, seed: 933 });
    addSongBambooClump(townRoot, ix0 - 2.6, iz0 + 4.8, 937, mats, groundAt, 0.80);
    const pavLady = buildSongFigure({ role: 'lady', scale: 0.96, seed: 941 });
    pavLady.position.set(ix0 + 0.2, isleY + py1, iz0 - 0.9);
    pavLady.rotation.y = -Math.PI * 0.5;
    townRoot.add(pavLady);
    const pavScholar = buildSongFigure({ role: 'scholar', scale: 0.96, seed: 942 });
    pavScholar.position.set(ix0 + 1.3, isleY + py1, iz0 + 0.8);
    pavScholar.rotation.y = -Math.PI * 0.65;
    townRoot.add(pavScholar);

    // 3) 北岸凌波挑台「翠微水榭」（配繁体自右向左「翠微水榭」描金匾额！）
    {
      const xieG = new THREE.Group();
      const xieX = 114.5, xieZ = 904.6, xieY = Math.max(2.08, isleY + 0.10);
      xieG.position.set(xieX, xieY, xieZ);
      lakeGrp.add(xieG);
      box(xieG, [8.6, 0.28, 5.4], [0, 0, 0], mats.wood);
      for (const px of [-3.6, 0, 3.6]) {
        for (const pz of [-2.2, 2.2]) {
          addMesh(xieG, new THREE.CylinderGeometry(0.12, 0.14, xieY + 1.25, 8), wfMats.wetMossTimber, [px, -(xieY + 1.25) * 0.5, pz]);
        }
      }
      const xh = 2.54;
      for (const px of [-3.6, -1.2, 1.2, 3.6]) {
        for (const pz of [-2.1, 2.1]) {
          addMesh(xieG, new THREE.CylinderGeometry(0.11, 0.125, xh, 10), km.vermilion, [px, 0.14 + xh * 0.5, pz]);
        }
      }
      box(xieG, [7.2, 0.42, 0.12], [0, 0.36, 2.1], km.vermilion);
      for (const sx of [-3.6, 3.6]) box(xieG, [0.12, 0.42, 4.2], [sx, 0.36, 0], km.vermilion);
      addDougongBracketRow(xieG, { width: 7.4, depth: 4.4, y: 0.14 + xh + 0.10, countX: 5, countZ: 4, scale: 0.80 });
      const xieRoof = getCurvedXieshanRoofGeometries(9.4, 6.4, 1.46);
      addMesh(xieG, xieRoof.tileGeom, km.greyTile, [0, 0.14 + xh + 0.18, 0]);
      addMesh(xieG, xieRoof.trimGeom, km.cypressDark, [0, 0.14 + xh + 0.18, 0]);
      addMesh(xieG, new THREE.BoxGeometry(2.08, 0.50, 0.09), lmMats.plaqueCuiweiXie, [0, 0.14 + xh - 0.16, 2.22]);
      addMesh(xieG, new THREE.BoxGeometry(2.08, 0.50, 0.09), lmMats.plaqueCuiweiXie, [0, 0.14 + xh - 0.16, -2.22]);
      lakeDeckZones.push({ minX: xieX - 4.4, maxX: xieX + 4.4, minZ: xieZ - 2.8, maxZ: xieZ + 2.8, topY: xieY + 0.15 });
    }

    // 4) 西岸七折「九曲白麻石桥」（83.4 -> 97.6 跨水登岛，写入 lakeDeckZones）
    const zigPts = [
      [83.4, 931.0],
      [85.8, 928.6],
      [88.2, 933.4],
      [90.6, 928.6],
      [93.0, 933.2],
      [95.4, 929.2],
      [97.6, 931.0],
    ];
    const zigY = Math.max(2.14, isleY + 0.18);
    for (let i = 1; i < zigPts.length; i++) {
      const [ax, az] = zigPts[i - 1], [bx, bz] = zigPts[i];
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      const segL = Math.hypot(bx - ax, bz - az) + 0.32;
      const yaw = Math.atan2(bx - ax, bz - az);
      addMesh(lakeGrp, new THREE.BoxGeometry(1.96, 0.22, segL), townMats.stoneLight, [mx, zigY, mz], [0, yaw, 0]);
      for (const side of [-0.86, 0.86]) {
        addMesh(lakeGrp, new THREE.BoxGeometry(0.10, 0.48, segL), townMats.stoneLight, [mx + Math.cos(yaw) * side, zigY + 0.32, mz - Math.sin(yaw) * side], [0, yaw, 0]);
      }
      addMesh(lakeGrp, new THREE.CylinderGeometry(0.19, 0.23, zigY + 1.2, 8), mats.rock, [bx, (zigY - 1.2) * 0.5, bz]);
      lakeDeckZones.push({
        minX: Math.min(ax, bx) - 1.2,
        maxX: Math.max(ax, bx) + 1.2,
        minZ: Math.min(az, bz) - 1.2,
        maxZ: Math.max(az, bz) + 1.2,
        topY: zigY + 0.11,
      });
    }

    // 5) 自然群落写实 3D 翠荷粉白菡萏（浮叶+挺水立叶+三重莲瓣金蕊莲蓬+尖苞）+ 两艘双层丝竹画舫 + 两叶乌篷游舟
    populateOrganicLotusDrifts({
      root: townRoot,
      groundAt,
      maxGround: -0.26,
      seedBase: 920,
      avoidFn: (px, pz) => {
        if (Math.hypot(px - 117.5, pz - 916.0) < 6.4 || Math.hypot(px - 116.5, pz - 946.5) < 6.4) return true;
        if (Math.hypot(px - 91.5, pz - 913.5) < 4.5 || Math.hypot(px - 92.5, pz - 948.0) < 4.5) return true;
        if (px < 98.5 && Math.abs(pz - 931.0) < 4.4) return true;
        if (pz < 909.0 && Math.abs(px - 114.5) < 5.8) return true;
        if (px > 120.5 && Math.abs(pz - 929.0) < 5.6) return true;
        return false;
      },
      coves: [
        { cx: 92.5, cz: 921.5, rx: 6.2, rz: 6.5, padCount: 38, bloomRatio: 0.45, whiteRatio: 0.30 },
        { cx: 93.0, cz: 941.0, rx: 6.5, rz: 6.2, padCount: 38, bloomRatio: 0.44, whiteRatio: 0.28 },
        { cx: 103.5, cz: 912.0, rx: 7.5, rz: 5.5, padCount: 42, bloomRatio: 0.46, whiteRatio: 0.34 },
        { cx: 104.5, cz: 950.5, rx: 8.0, rz: 5.8, padCount: 44, bloomRatio: 0.45, whiteRatio: 0.26 },
        { cx: 121.0, cz: 909.0, rx: 5.5, rz: 5.5, padCount: 32, bloomRatio: 0.48, whiteRatio: 0.36 },
        { cx: 121.5, cz: 952.5, rx: 5.8, rz: 5.5, padCount: 32, bloomRatio: 0.44, whiteRatio: 0.30 },
      ],
    });
    for (const [bIdx, [bx, bz, byaw]] of [[117.5, 916.0, 0.58], [116.5, 946.5, 2.48]].entries()) {
      if (groundAt(bx, bz) < -0.22) {
        const barge = buildJiangnanPleasureBarge({ mats, wfMats, builders: { roof }, seed: 960 + bIdx, scale: 0.74 });
        barge.position.set(bx, 0.03, bz);
        barge.rotation.y = byaw;
        barge.userData.origin = barge.position.clone();
        barge.userData.speed = 0;
        townRoot.add(barge);
        boats.push(barge);
      }
    }
    for (const [sIdx, [sx, sz, syaw]] of [[91.5, 913.5, 1.12], [92.5, 948.0, -1.25]].entries()) {
      if (createBoat && boatMaterials && groundAt(sx, sz) < -0.22) {
        const skiff = createBoat(boatMaterials, { canopy: true, action: 'idle' });
        skiff.position.set(sx, 0.24, sz);
        skiff.rotation.y = syaw;
        Object.assign(skiff.userData, { origin: skiff.position.clone(), phase: sIdx * 1.4, speed: 0 });
        townRoot.add(skiff);
        boats.push(skiff);
      }
    }
  }

  const pleasurePavilionLandmark = buildSongPleasurePavilion({
    parent: staticGroup,
    figureParent: townRoot,
    x: 257.5,
    z: 909.5,
    yaw: 0,
    scale: 0.72,
    mats,
    groundAt,
    colliders,
    seed: 971,
  });
  if (pleasurePavilionLandmark) builtTownHouses += 3;

  const washeTheaterLandmark = buildSongWasheTheater({
    parent: staticGroup,
    figureParent: townRoot,
    x: 106.5,
    z: 864.2,
    yaw: 0,
    scale: 0.76,
    mats,
    groundAt,
    colliders,
    seed: 977,
  });
  if (washeTheaterLandmark) builtTownHouses += 2;

  const qingxiGentryManors = [];
  // 城内东南大坊：坐北朝南「翰林第」四进加东路亭台楼阁水榭荷池私家大宅院（yaw=0）
  const qingxiAristocratMansion = buildUrbanAristocratMansion({
    parent: staticGroup,
    figureParent: townRoot,
    x: 257.5,
    z: 944.8,
    yaw: 0,
    scale: 0.62,
    titleVariant: 2,
    mats,
    groundAt,
    colliders,
    seed: 983,
  });
  if (qingxiAristocratMansion) {
    qingxiGentryManors.push(qingxiAristocratMansion);
    builtTownHouses += 9;
  }
  const southSuburbManor = buildSongGentryManor({
    parent: staticGroup,
    figureParent: townRoot,
    x: 216.0,
    z: 1020.0,
    yaw: 0,
    scale: 0.78,
    style: 'townSquire',
    mats,
    groundAt,
    colliders,
    seed: 1001,
  });
  if (southSuburbManor) {
    qingxiGentryManors.push(southSuburbManor);
    builtTownHouses += 5;
  }
  for (const [bx, bz, s] of [
    [131, 824, 11], [163, 829, 17], [150, 869, 23],
    [252, 830, 31], [100, 954, 37], [208, 927, 53],
    [144, 830, 57], [248, 916, 59], [202, 910, 63], [166, 946, 67],
    [116, 1004, 73], [198, 1028, 79],
    [45, 804, 61],  [311, 806, 71], // 护城河外岸翠竹掩映
  ]) {
    if (!isNearWaterway(bx, bz, 7.2, 8.5) && groundAt(bx, bz) > 1.0) {
      addSongBambooClump(townRoot, bx, bz, s, mats, groundAt, detailScale * 0.9);
    }
  }
  if (pine && branches) {
    for (const [px, pz, ps] of [
      [129, 838, 1.14], [194, 853, 1.16], [226, 926, 1.22],
      [90, 956, 1.12],  [266, 954, 1.15],
      [148, 824, 1.08], [166, 868, 1.06], [246, 906, 1.10], [268, 914, 1.12], [206, 872, 1.08],
      // 护城河外岸与南关迎客苍松
      [cx - 22, 1004, 1.28], [cx + 22, 1006, 1.24], [116, 1024, 1.18], [196, 1039, 1.16],
      [42, cz - 18, 1.18],   [314, cz + 18, 1.20],
    ]) {
      const py = groundAt(px, pz);
      if (py > 1.1 && !isNearWaterway(px, pz, 7.5, 8.8)) {
        pine(townRoot, px, py - 0.06, pz, ps, mats, branches);
      }
    }
  }

  // 御街与虹桥头、状元楼前五彩布篷市井摊铺（14 座）
  function buildStreetStall(sx, sz, yaw, awningMat, withUmbrella = false) {
    if (isNearWaterway(sx, sz, 8.2, 9.5)) return false;
    const sg = walkSurfaceYAt(sx, sz);
    if (sg < 0.9) return false;
    const st = new THREE.Group();
    st.position.set(sx, sg, sz);
    st.rotation.y = yaw;
    staticGroup.add(st);

    box(st, [2.35, 0.78, 1.25], [0, 0.39, 0], mats.woodLight);
    if (withUmbrella) {
      beam(st, [0, 0, 0], [0, 2.58, 0], 0.048, mats.reed, 6);
      addMesh(st, new THREE.ConeGeometry(1.78, 0.56, 10), awningMat, [0, 2.52, 0]);
    } else {
      for (const px of [-1.1, 1.1]) for (const pz of [-0.58, 0.58]) {
        beam(st, [px, 0, pz], [px, pz < 0 ? 2.28 : 1.92, pz], 0.042, mats.timber, 5);
      }
      const roofPane = box(st, [2.62, 0.07, 1.65], [0, 2.12, 0], awningMat);
      roofPane.rotation.x = 0.22;
    }
    for (const gx of [-0.68, 0, 0.68]) {
      addMesh(st, new THREE.CylinderGeometry(0.24, 0.20, 0.16, 8), townMats.sack, [gx, 0.86, 0.12]);
      addMesh(st, new THREE.SphereGeometry(0.14, 6, 5), gx < 0 ? townMats.lanternRed : townMats.plaqueGold, [gx, 0.96, 0.12], [0, 0, 0], [1, 0.65, 1]);
    }
    return true;
  }

  const stallSpecs = [
    [cx - 4.3, 858, Math.PI * 0.5, townMats.awningIndigo, false],
    [cx + 4.3, 862, -Math.PI * 0.5, townMats.awningOchre, true],
    [cx - 4.3, 906, Math.PI * 0.5, townMats.awningCeladon, true],
    [cx + 4.3, 912, -Math.PI * 0.5, townMats.awningCloth, false],
    [cx - 4.3, 936, Math.PI * 0.5, townMats.awningOchre, false],
    [cx + 4.3, 942, -Math.PI * 0.5, townMats.awningIndigo, true],
    [cx - 4.3, 954, Math.PI * 0.5, townMats.awningCeladon, true],
    // 东西御街与虹桥东西桥头热闹市集摊位（复刻《清明上河图》虹桥桥头市肆！）
    [98, cz - 4.2, 0, townMats.awningOchre, false],
    [112, cz + 4.2, Math.PI, townMats.awningIndigo, true],
    [125, cz - 4.3, 0, townMats.awningCeladon, true],
    [152, cz - 4.3, 0, townMats.awningOchre, false],
    [206, cz - 4.2, 0, townMats.awningIndigo, true],
    [220, cz + 4.2, Math.PI, townMats.awningCeladon, false],
    [252, cz - 4.2, 0, townMats.awningCloth, true],
    // 状元楼前临河夜市茶摊
    [198, 848.5, Math.PI, townMats.awningIndigo, true],
    [225, 848.5, Math.PI, townMats.awningCeladon, false],
    // 北护城桥北端临江商街早市摊位
    [cx - 5.6, 764, Math.PI * 0.5, townMats.awningIndigo, false],
    [cx + 5.6, 765, -Math.PI * 0.5, townMats.awningOchre, true],
  ];
  stallSpecs.forEach(([sx, sz, yaw, mat, umb], idx) => {
    if (!buildStreetStall(sx, sz, yaw, mat, umb)) return;
    const keeperX = sx - Math.sin(yaw) * 0.88;
    const keeperZ = sz - Math.cos(yaw) * 0.88;
    const kg = walkSurfaceYAt(keeperX, keeperZ);
    if (kg > 0.85) {
      const vendor = buildSongFigure({
        role: idx % 4 === 0 ? 'scholar' : 'vendor',
        carrying: false,
        hat: idx % 3 === 0,
        scale: 1.03,
        seed: 310 + idx * 7,
      });
      vendor.position.set(keeperX, kg, keeperZ);
      vendor.rotation.y = yaw;
      townRoot.add(vendor);
    }
    // 摊前驻足挑选货物的食客/买客（不挑担！）
    if (idx % 2 === 0) {
      const guestX = sx + Math.sin(yaw) * 1.15 + Math.cos(yaw) * 0.32;
      const guestZ = sz + Math.cos(yaw) * 1.15 - Math.sin(yaw) * 0.32;
      const gg = walkSurfaceYAt(guestX, guestZ);
      if (gg > 0.85) {
        const guest = buildSongFigure({
          role: idx % 4 === 0 ? 'villager' : 'scholar',
          carrying: false,
          hat: false,
          scale: 1.01,
          seed: 390 + idx * 11,
        });
        guest.position.set(guestX, gg, guestZ);
        guest.rotation.y = yaw + Math.PI - 0.18;
        townRoot.add(guest);
      }
    }
  });

  // ============================================================================
  // 6. 城内穿城清溪河商业舟楫 & 环城护城河军事防务水栅（护城河严禁行船泊舟！）
  // ============================================================================
  const canalShuttles = [];
  // (a) 环城护城河通江咽喉增设北宋防务「拒马木桩水栅」（铁索横江锁闭护城河口，护城河内绝无任何民船泊入！）
  for (const [gx, gz, gyaw] of [
    [59, 779, 0],
    [297, 779, 0],
  ]) {
    if (groundAt(gx, gz) < -0.10) {
      const grateGrp = new THREE.Group();
      grateGrp.name = 'moat-defense-water-palisade';
      grateGrp.position.set(gx, 0, gz);
      grateGrp.rotation.y = gyaw;
      staticGroup.add(grateGrp);
      const spanW = 12.6;
      for (let px = -spanW * 0.5; px <= spanW * 0.5 + 0.01; px += 0.90) {
        if (Math.abs(px) < 0.85) {
          // 中央铁索横栏封锁水道
          continue;
        }
        beam(grateGrp, [px, -1.15, 0], [px, 1.38, 0], 0.095, mats.darkWood, 6);
        addMesh(grateGrp, new THREE.ConeGeometry(0.10, 0.30, 6), mats.timber, [px, 1.52, 0]);
        pilingWaterPoints.push([gx + px, 0, gz, 0.11]);
      }
      beam(grateGrp, [-spanW * 0.5, 0.92, 0], [spanW * 0.5, 0.92, 0], 0.068, townMats.ironGrate, 6);
      beam(grateGrp, [-spanW * 0.5, 0.38, 0], [spanW * 0.5, 0.38, 0], 0.055, mats.timber, 6);
    }
  }

  // (b) 仅在「城内穿城清溪商业水巷」河埠头顺岸平行停泊乌篷小舟（绝不横拦河心或与航船相撞！）
  for (const [bx, bz, byaw, bScale] of [
    [206.0, 837.2, Math.PI * 0.5, 0.88],
    [234.0, 843.2, -Math.PI * 0.5, 0.86],
    [260.0, 838.6, Math.PI * 0.5, 0.86],
    [134.8, 944.5, 0.0, 0.86],
    [134.8, 905.5, 0.0, 0.84],
  ]) {
    if (groundAt(bx, bz) < -0.18) {
      const skiff = createBoat(boatMaterials, { canopy: true, sail: false, action: 'idle' });
      skiff.position.set(bx, 0.25, bz);
      skiff.rotation.y = byaw;
      skiff.scale.setScalar(bScale);
      skiff.name = 'county-waterway-moored-boat';
      Object.assign(skiff.userData, { origin: skiff.position.clone(), phase: hash(bx, bz) * TAU, speed: 0 });
      worldRoot.add(skiff);
      boats.push(skiff);
    }
  }

  // (c) 4 艘沿城内穿城清溪河分区段往来撑篙穿桥的乌篷船（分区航段互不交叠 + 偏东航道避让西岸泊船，100% 零撞船！）
  for (const [sIdx, [tMin, tMax, initFrac]] of [
    [0.04, 0.26, 0.14],
    [0.30, 0.51, 0.40],
    [0.55, 0.75, 0.65],
    [0.79, 0.96, 0.87],
  ].entries()) {
    const pInit = interiorCanalCurve.getPoint(initFrac);
    const tInit = interiorCanalCurve.getTangent(initFrac);
    const latX = pInit.x + tInit.z * 1.15;
    const latZ = pInit.z - tInit.x * 1.15;
    if (groundAt(latX, latZ) < -0.18) {
      const sampan = createBoat(boatMaterials, { canopy: true, sail: false, action: 'pole' });
      sampan.scale.setScalar(0.86);
      sampan.position.set(latX, 0.25, latZ);
      sampan.name = `qingxi-canal-shuttle-${sIdx}`;
      Object.assign(sampan.userData, { origin: sampan.position.clone(), phase: sIdx * 1.65, speed: 0 });
      worldRoot.add(sampan);
      boats.push(sampan);
      canalShuttles.push({
        boat: sampan,
        tMin,
        tMax,
        phase: sIdx * 1.55,
        rate: 0.082 + (sIdx % 3) * 0.014,
      });
    }
  }

  // ============================================================================
  // 7. 北护城河外「清溪官埠·临江漕运大码头」（位于北护城桥 [z=775.5] 与大江深水 [z=719] 之间！）
  // ============================================================================
  for (const [sx, sz, syaw, svar] of [
    [cx - 14.5, 763.5, Math.PI * 0.5, 3],
    [cx + 14.5, 763.5, -Math.PI * 0.5, 0],
    [cx - 21.5, 763.5, 0, 4],
    [cx - 27.5, 763.5, 0, 9],
    [cx - 33.5, 763.5, 0, 0],
    [cx + 21.5, 763.5, 0, 9],
    [cx + 27.5, 763.5, 0, 4],
    [cx + 33.5, 763.5, 0, 3],
  ]) {
    if (buildUrbanShopHouse(sx, sz, syaw, 0.93, svar, true, townMats.awningOchre, true)) builtTownHouses++;
  }

  const quayZ = 750;
  const quayG = Math.max(0.95, groundAt(cx, quayZ));
  groundAt.addPavedZone?.(cx - 30, cx + 30, quayZ - 5.5, quayZ + 5.5);
  box(staticGroup, [58, quayG + 1.2, 8.8], [cx, (quayG - 1.2) * 0.5 + 0.6, quayZ], mats.rock);
  box(staticGroup, [58.4, 0.18, 9.0], [cx, quayG + 0.09, quayZ], townMats.stoneSlab);
  for (let st = 0; st < 6; st++) {
    const stepY = quayG - st * 0.16;
    box(staticGroup, [8.6, 0.24, 0.95], [cx, stepY, quayZ - 4.5 - st * 0.78], townMats.stoneSlab);
  }
  for (const px of [cx - 4.4, cx - 1.8, cx + 1.8, cx + 4.4]) {
    const isInner = Math.abs(px - cx) < 3;
    const h = isInner ? 5.65 : 4.45;
    box(staticGroup, [0.58, 0.75, 0.78], [px, quayG + 0.38, quayZ + 3.2], mats.rock);
    beam(staticGroup, [px, quayG + 0.2, quayZ + 3.2], [px, quayG + h, quayZ + 3.2], 0.135, townMats.vermilion, 7);
  }
  addMesh(staticGroup, new THREE.BoxGeometry(3.4, 0.62, 0.18), lmGlobalMats.plaqueQingfeng, [cx, quayG + 4.82, quayZ + 3.2]);
  roof(staticGroup, 5.2, 2.1, 0.95, [cx, quayG + 5.55, quayZ + 3.2], mats);
  roof(staticGroup, 3.1, 1.8, 0.72, [cx - 3.1, quayG + 4.38, quayZ + 3.2], mats);
  roof(staticGroup, 3.1, 1.8, 0.72, [cx + 3.1, quayG + 4.38, quayZ + 3.2], mats);

  const pierDeckY = 1.88;
  for (const [pIdx, pierX] of [[0, cx - 16], [1, cx + 16]]) {
    const zStart = quayZ - 3.8;
    const zEnd = 719.0;
    const pierLen = zStart - zEnd;
    const pierW = 4.2;

    for (const xBeam of [pierX - 1.82, pierX + 1.82]) {
      beam(staticGroup, [xBeam, pierDeckY - 0.24, zStart], [xBeam, pierDeckY - 0.24, zEnd], 0.10, mats.darkWood, 6);
    }
    const planks = 44;
    for (let i = 0; i < planks; i++) {
      const tz = THREE.MathUtils.lerp(zStart, zEnd, (i + 0.5) / planks);
      const slat = box(
        staticGroup,
        [pierW + ((i % 3) - 1) * 0.08, 0.12, (pierLen / planks) * 0.88],
        [pierX, pierDeckY - 0.06, tz],
        i % 2 === 0 ? mats.wood : (mats.timber ?? mats.woodLight),
      );
      slat.rotation.z = ((i % 5) - 2) * 0.004;
    }
    for (let pz = zStart - 2; pz >= zEnd; pz -= 5.2) {
      const inWater = groundAt(pierX, pz) < 0.08;
      const isHead = pz <= zEnd + 3;
      for (const sx of [pierX - 1.88, pierX + 1.88]) {
        if (isHead) {
          addRopeWrappedBollard(staticGroup, sx, -1.1, pierDeckY + 0.82, pz, 0.15, mats);
        } else {
          beam(staticGroup, [sx, -1.1, pz], [sx, pierDeckY + 0.35, pz], 0.135, mats.darkWood, 7);
          if (inWater) beam(staticGroup, [sx, -0.42, pz], [sx, 0.38, pz], 0.16, wfMats.wetMossTimber, 8);
        }
        if (inWater) pilingWaterPoints.push([sx, 0, pz, 0.16]);
      }
      if (inWater) {
        beam(staticGroup, [pierX - 1.85, 0.15, pz], [pierX + 1.85, pierDeckY - 0.25, pz], 0.06, mats.wood, 5);
        beam(staticGroup, [pierX + 1.85, 0.15, pz], [pierX - 1.85, pierDeckY - 0.25, pz], 0.06, mats.wood, 5);
      }
    }
    colliders.push({
      type: 'box',
      min: [pierX - pierW * 0.5, pierDeckY - 0.28, zEnd],
      max: [pierX + pierW * 0.5, pierDeckY + 0.04, zStart],
    });

    addSwanNeckDockLantern(staticGroup, pierX + (pIdx === 0 ? -1.85 : 1.85), pierDeckY, zEnd + 1.4, pIdx === 0 ? -1 : 1, -0.4, mats, true);
    addWickerFishTrap(staticGroup, pierX - 1.25, pierDeckY + 0.18, zEnd + 4.8, 0.35, 0, 1.0, mats);
    addReedBundleProp(staticGroup, pierX + 1.25, pierDeckY + 0.02, zEnd + 7.2, -0.4, 0.96, mats);

    for (let s = 0; s < 6; s++) {
      const row = Math.floor(s / 3), col = s % 3;
      addMesh(
        staticGroup,
        new THREE.SphereGeometry(0.38, 7, 6),
        townMats.sack,
        [pierX + (pIdx === 0 ? 1.15 : -1.15), pierDeckY + 0.18 + row * 0.30, zStart - 3.6 - col * 0.68],
        [0, 0.2 * s, 0],
        [1.15, 0.52, 0.85],
      );
    }
    box(staticGroup, [0.92, 0.78, 0.92], [pierX + (pIdx === 0 ? -1.15 : 1.15), pierDeckY + 0.39, zStart - 5.2], mats.wood);
    box(staticGroup, [0.76, 0.64, 0.76], [pierX + (pIdx === 0 ? -1.10 : 1.10), pierDeckY + 1.10, zStart - 5.15], mats.woodLight);

    if (pIdx === 0) {
      const czCrane = zEnd + 2.6;
      beam(staticGroup, [pierX - 0.85, pierDeckY, czCrane], [pierX - 0.18, pierDeckY + 4.35, czCrane - 1.55], 0.10, mats.timber, 6);
      beam(staticGroup, [pierX + 0.85, pierDeckY, czCrane], [pierX + 0.18, pierDeckY + 4.35, czCrane - 1.55], 0.10, mats.timber, 6);
      beam(staticGroup, [pierX, pierDeckY, czCrane + 1.65], [pierX, pierDeckY + 4.35, czCrane - 1.55], 0.085, mats.darkWood, 6);
      beam(staticGroup, [pierX, pierDeckY + 4.30, czCrane - 1.55], [pierX, pierDeckY + 1.95, czCrane - 1.55], 0.026, wfMats.hempRope, 5);
      box(staticGroup, [0.74, 0.68, 0.74], [pierX, pierDeckY + 1.60, czCrane - 1.55], mats.woodLight);
    }

    const mooredSpecs = [
      { bx: pierX - 4.6, bz: zEnd + 2.2, yaw: 0.06, sail: true, scale: 1.24 },
      { bx: pierX + 4.6, bz: zEnd + 5.8, yaw: Math.PI - 0.08, sail: pIdx === 1, scale: pIdx === 1 ? 1.18 : 1.05 },
    ];
    for (const ms of mooredSpecs) {
      if (groundAt(ms.bx, ms.bz) < -0.18) {
        const ship = createBoat(boatMaterials, { canopy: !ms.sail, sail: ms.sail, action: 'idle' });
        ship.position.set(ms.bx, 0.25, ms.bz);
        ship.rotation.y = ms.yaw;
        ship.scale.setScalar(ms.scale);
        ship.name = 'county-wharf-moored-ship';
        Object.assign(ship.userData, { origin: ship.position.clone(), phase: hash(ms.bx, ms.bz) * TAU, speed: 0 });
        worldRoot.add(ship);
        boats.push(ship);
        const bollardX = ms.bx < pierX ? pierX - 1.88 : pierX + 1.88;
        addCatenaryRope(staticGroup, [bollardX, pierDeckY + 0.55, zEnd + 1.2], [ms.bx + (ms.bx < pierX ? 0.8 : -0.8), 0.95, ms.bz], 0.28, 0.024, wfMats.hempRope, 8);
      }
    }
  }

  for (const [sx, sz, hasSail, spd] of [
    [cx - 62, 690, true, 0.88],
    [cx + 68, 684, true, 0.92],
    [52, 704, true, 0.84],
    [306, 706, true, 0.86],
    [cx - 24, 668, false, 0.78],
    [cx + 30, 664, true, 0.90],
    [110, 680, false, 0.76],
    [252, 678, true, 0.88],
  ]) {
    if (groundAt(sx, sz) < -0.26) {
      const trader = createBoat(boatMaterials, { canopy: !hasSail, sail: hasSail, action: 'row' });
      trader.position.set(sx, 0.25, sz);
      trader.scale.setScalar(hasSail ? 1.16 : 0.98);
      Object.assign(trader.userData, { origin: trader.position.clone(), phase: hash(sx, sz) * TAU, speed: spd });
      worldRoot.add(trader);
      boats.push(trader);
    }
  }

  // ============================================================================
  // 8. 鲜活动态市井百态：过桥入城独轮推车商贩、虹桥州桥游人、状元楼食客与春风纸鸢！
  // ============================================================================
  const urbanMovers = [];
  const flyingKites = [];

  function buildSongWheelbarrowPushcart(seed = 1) {
    const group = new THREE.Group();
    group.name = 'song-wheelbarrow-merchant';
    const cart = new THREE.Group();
    group.add(cart);

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 6, 14), mats.darkWood);
    wheel.rotation.y = Math.PI * 0.5;
    wheel.position.set(0, 0.38, 0.68);
    cart.add(wheel);
    for (let sp = 0; sp < 4; sp++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.70, 5), mats.wood);
      spoke.rotation.x = (sp / 4) * Math.PI;
      spoke.position.copy(wheel.position);
      cart.add(spoke);
    }
    for (const sx of [-0.28, 0.28]) {
      beam(cart, [sx, 0.68, -0.35], [sx * 0.65, 0.42, 1.15], 0.032, mats.timber, 5);
      beam(cart, [sx, 0.12, 0.18], [sx, 0.62, 0.18], 0.026, mats.timber, 5);
      addMesh(cart, new THREE.SphereGeometry(0.26, 7, 5), townMats.sack, [sx * 1.18, 0.66, 0.66], [0, 0, 0], [0.95, 0.62, 1.35]);
    }
    box(cart, [0.76, 0.08, 0.96], [0, 0.50, 0.66], mats.woodLight);

    const pusher = buildAnimatedSongWalker({ carrying: false, hat: true, scale: 1.04, seed });
    pusher.group.position.set(0, 0, -0.45);
    if (pusher.arms) {
      pusher.arms[0].rotation.x = -0.62;
      pusher.arms[1].rotation.x = -0.62;
    }
    group.add(pusher.group);
    return { group, wheel, walker: pusher };
  }

  const patrolHeightAt = (px, pz) => walkSurfaceYAt(px, pz);

  const routeDefs = [
    // 北关码头 -> 临江护城桥 -> 临江门 -> 清溪州桥 -> 钟鼓楼（推车商队跨双桥入城！）
    { pts: [[cx - 1.6, quayZ + 5], [cx - 1.6, 787], [cx - 1.6, northZ], [cx - 1.6, 840], [cx - 1.6, cz - 8]], count: 5, cartEvery: 2, speed: 0.68 },
    // 钟鼓楼 -> 望山门 -> 望山护城桥 -> 南关官道
    { pts: [[cx + 1.6, cz + 8], [cx + 1.6, southZ], [cx + 1.6, 985], [cx + 1.6, 1020]], count: 4, cartEvery: 2, speed: 0.66 },
    // 西门外 -> 通津护城桥 -> 通津门 -> 清溪虹桥 -> 钟鼓楼（复刻清明上河图过虹桥人流！）
    { pts: [[40, cz - 1.4], [59, cz - 1.4], [westX, cz - 1.4], [138, cz - 1.4], [cx - 8, cz - 1.4]], count: 5, cartEvery: 2, speed: 0.64 },
    // 钟鼓楼 -> 迎春门 -> 迎春护城桥 -> 东关外
    { pts: [[cx + 8, cz + 1.4], [eastX, cz + 1.4], [297, cz + 1.4], [322, cz + 1.4]], count: 4, cartEvery: 3, speed: 0.65 },
    // 状元楼临河酒肆街 -> 状元平桥 -> 河北岸茶肆游人
    { pts: [[192, 851], [244, 851], [244, 829], [202, 829]], count: 4, cartEvery: 99, speed: 0.56 },
    // 西南枕河水巷漫步士庶
    { pts: [[150, 898], [150, 954]], count: 3, cartEvery: 99, speed: 0.56 },
  ];

  routeDefs.forEach((rd, rIdx) => {
    const cleanPts = groundAt.collisionGuard
      ? groundAt.collisionGuard.sanitizeWalkerPolyline(rd.pts, groundAt, {
          clearance: 0.6,
          minGround: 0.62,
          heightAt: patrolHeightAt,
        })
      : rd.pts;
    if (cleanPts.length < 2) return;
    for (let m = 0; m < rd.count; m++) {
      const isCart = m % rd.cartEvery === 0;
      const actor = isCart
        ? buildSongWheelbarrowPushcart(500 + rIdx * 13 + m)
        : {
            ...buildAnimatedSongWalker({
              carrying: (rIdx + m) % 2 === 0,
              hat: (rIdx + m) % 3 !== 0,
              scale: 1.05,
              seed: 600 + rIdx * 17 + m * 5,
            }),
            wheel: null,
          };
      const walkerRef = actor.walker ?? actor;
      townRoot.add(actor.group);
      const segs = [];
      let totalLen = 0;
      for (let i = 1; i < cleanPts.length; i++) {
        const a = cleanPts[i - 1], b = cleanPts[i];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l > 0.05) {
          segs.push({ a, b, start: totalLen, len: l });
          totalLen += l;
        }
      }
      if (totalLen < 2) continue;
      urbanMovers.push({
        group: actor.group,
        wheel: actor.wheel,
        legs: walkerRef.legs,
        arms: walkerRef.arms,
        isCart,
        segs,
        totalLen,
        speed: rd.speed + (m % 3) * 0.05,
        progress: (m / rd.count) * totalLen * 2,
        walkDist: m * 2.1,
      });
    }
  });

  // 护城河外芳草坪与起飞桥村河滩放飞的 5 只北宋彩绘沙燕纸鸢（手持竹木风筝线车仰首收放，绝不挑担！）
  const kiteSpots = [
    [cx - 46, 1026, 22, 0.3],
    [cx + 54, 1026, 26, -0.4],
    [34, cz + 26, 20, 0.6],
    [324, cz - 22, 24, -0.2],
    [-406, -60, 18, 0.5],
  ];
  const kiteLineMat = new THREE.LineBasicMaterial({ color: 0xe8e2d0, transparent: true, opacity: 0.54 });
  kiteSpots.forEach(([kx, kz, height, yaw], kIdx) => {
    const kg = groundAt(kx, kz);
    if (kg < 0.85) return;
    const flierScale = kIdx % 2 === 0 ? 0.76 : 0.94;
    const child = buildSongFigure({
      role: 'kiteFlier',
      carrying: false,
      hat: false,
      scale: flierScale,
      seed: 810 + kIdx * 9,
    });
    child.name = `song-kite-flier-${kIdx}`;
    child.position.set(kx, kg, kz);
    child.rotation.y = yaw;
    worldRoot.add(child);

    // 旁立仰望喝彩的玩伴或长辈（空手驻足，绝无扁担！）
    if (kIdx % 2 === 0) {
      const compX = kx - Math.cos(yaw) * 1.15 - Math.sin(yaw) * 0.45;
      const compZ = kz + Math.sin(yaw) * 1.15 - Math.cos(yaw) * 0.45;
      const cg = groundAt(compX, compZ);
      if (cg > 0.82) {
        const companion = buildSongFigure({
          role: kIdx === 4 ? 'villager' : 'scholar',
          carrying: false,
          hat: false,
          scale: kIdx === 4 ? 0.72 : 1.0,
          seed: 860 + kIdx * 13,
        });
        companion.position.set(compX, cg, compZ);
        companion.rotation.y = yaw + 0.16;
        worldRoot.add(companion);
      }
    }

    const kite = new THREE.Group();
    kite.name = `song-flying-kite-${kIdx}`;
    const wingMat = kIdx % 2 === 0 ? townMats.lanternRed : townMats.awningIndigo;
    const bodyWing = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.12, 4), wingMat);
    bodyWing.scale.set(1.35, 0.18, 0.85);
    kite.add(bodyWing);
    const innerPatch = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.14, 4), townMats.plaqueGold);
    innerPatch.scale.set(1.15, 0.2, 0.72);
    kite.add(innerPatch);
    const tailLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 2.35), townMats.awningCloth);
    tailLeft.position.set(-0.26, -0.02, -1.25);
    const tailRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 2.35), townMats.awningOchre);
    tailRight.position.set(0.26, -0.02, -1.25);
    kite.add(tailLeft, tailRight);

    const anchorX = kx + Math.sin(yaw) * 9.5;
    const anchorZ = kz + Math.cos(yaw) * 9.5;
    const anchorY = kg + height;
    kite.position.set(anchorX, anchorY, anchorZ);
    kite.rotation.set(0.38, yaw, 0);
    worldRoot.add(kite);

    const handX = kx + Math.sin(yaw) * (0.30 * flierScale);
    const handY = kg + 1.14 * flierScale;
    const handZ = kz + Math.cos(yaw) * (0.30 * flierScale);
    const lineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(handX, handY, handZ),
      new THREE.Vector3((handX + anchorX) * 0.5, kg + height * 0.44, (handZ + anchorZ) * 0.5),
      new THREE.Vector3(anchorX, anchorY, anchorZ),
    ]);
    const stringLine = new THREE.Line(lineGeom, kiteLineMat);
    stringLine.frustumCulled = false;
    stringLine.userData.sceneMergedLine = true;
    worldRoot.add(stringLine);

    flyingKites.push({
      kite,
      tailLeft,
      tailRight,
      lineGeom,
      hand: [handX, handY, handZ],
      anchor: [anchorX, anchorY, anchorZ],
      yaw,
      phase: kIdx * 1.37,
    });
  });

  // 9. 城墙马道、八敌台、四角楼、四城门满编披甲执枪兵丁值守与巡逻 + 城内御街衙役/兵丁结队巡街！
  qingxiMamianSentries.forEach((sp, sIdx) => {
    const gFig = buildSongFigure({ role: 'soldier', carrying: false, hat: true, scale: 1.0, seed: 980 + sIdx * 7 });
    gFig.position.set(sp.x, sp.y + 0.02, sp.z);
    gFig.rotation.y = sp.yaw;
    townRoot.add(gFig);
  });
  for (const [cIdx, [sx, sz, syaw]] of [
    [westX + 2.2, northZ + 1.0, Math.PI],
    [eastX - 2.2, northZ + 1.0, Math.PI],
    [westX + 2.2, southZ - 1.0, 0],
    [eastX - 2.2, southZ - 1.0, 0],
    [cx - 5.2, northZ, Math.PI], [cx + 5.2, northZ, Math.PI],
    [cx - 5.2, southZ, 0],       [cx + 5.2, southZ, 0],
    [westX, cz - 5.2, -Math.PI * 0.5], [westX, cz + 5.2, -Math.PI * 0.5],
    [eastX, cz - 5.2, Math.PI * 0.5],  [eastX, cz + 5.2, Math.PI * 0.5],
  ].entries()) {
    const sg = groundAt(sx, sz) + wallHeight + 0.22;
    const gFig = buildSongFigure({ role: 'soldier', carrying: false, hat: true, scale: 1.0, seed: 1060 + cIdx * 5 });
    gFig.position.set(sx, sg, sz);
    gFig.rotation.y = syaw;
    townRoot.add(gFig);
  }

  const rampartRoutes = wallSegRecords
    .filter(seg => seg.len >= 32)
    .map(seg => {
      const dx = seg.x1 - seg.x0, dz = seg.z1 - seg.z0;
      const uLen = Math.hypot(dx, dz) || 1;
      const inset = 4.2;
      const ax = seg.x0 + (dx / uLen) * inset;
      const az = seg.z0 + (dz / uLen) * inset;
      const bx = seg.x1 - (dx / uLen) * inset;
      const bz = seg.z1 - (dz / uLen) * inset;
      return {
        pts: [[ax, seg.walkTopY, az], [bx, seg.walkTopY, bz]],
        squadSize: seg.len >= 68 ? 3 : 2,
        speed: 0.68,
      };
    });

  const patrolController = createCityPatrolController({
    parent: townRoot,
    groundAt,
    heightAt: walkSurfaceYAt,
    rampartRoutes,
    streetRoutes: [
      // 1) 清溪县衙捕快巡街队（出衙门沿街绕过西南角民居 -> 清溪虹桥 -> 城心谯楼）
      { pts: [[105, 852.5], [129, 852.5], [129, cz - 1.5], [169, cz - 1.5]], roles: ['bailiff', 'bailiff'], speed: 0.68, heightAt: patrolHeightAt },
      // 2) 南北十里御街步兵巡防队（临江门 -> 晨钟暮鼓楼前 -> 清溪州桥 -> 城心 -> 望山门）
      { pts: [[cx + 1.5, 810], [cx + 1.5, 840], [cx + 1.5, 876], [cx + 1.5, 960]], roles: ['soldier', 'soldier', 'soldier'], speed: 0.70, heightAt: patrolHeightAt },
      // 3) 东御街至清溪文庙礼坊衙役巡检队（沿百工街至文庙南棂星门前广场，绝不穿墙入庙！）
      { pts: [[187, cz + 1.5], [232, cz + 1.5], [232, 960], [207.5, 960]], roles: ['bailiff', 'bailiff'], speed: 0.66, heightAt: patrolHeightAt },
      // 4) 状元楼沿河夜市军巡铺队（河街 -> 状元平桥 -> 北河沿）
      { pts: [[194, 851], [244, 851], [244, 829], [212, 829]], roles: ['soldier', 'bailiff'], speed: 0.64, heightAt: patrolHeightAt },
      // 5) 北关临江大漕埠巡检司兵丁
      { pts: [[cx - 20, 754], [cx + 20, 754], [cx + 1.8, 787]], roles: ['soldier', 'soldier'], speed: 0.68, heightAt: patrolHeightAt },
    ],
    staticGuards: [
      // 四门洞外分列披甲执枪守门兵丁（避开门洞中心净空，威武肃立）
      { x: cx - 3.35, z: northZ - 3.2, yaw: Math.PI, role: 'soldier' },
      { x: cx + 3.35, z: northZ - 3.2, yaw: Math.PI, role: 'soldier' },
      { x: cx - 3.35, z: southZ + 3.2, yaw: 0, role: 'soldier' },
      { x: cx + 3.35, z: southZ + 3.2, yaw: 0, role: 'soldier' },
      { x: westX - 3.2, z: cz - 3.25, yaw: -Math.PI * 0.5, role: 'soldier' },
      { x: westX - 3.2, z: cz + 3.25, yaw: -Math.PI * 0.5, role: 'soldier' },
      { x: eastX + 3.2, z: cz - 3.25, yaw: Math.PI * 0.5, role: 'soldier' },
      { x: eastX + 3.2, z: cz + 3.25, yaw: Math.PI * 0.5, role: 'soldier' },
    ],
    seedBase: 920,
  });

  // 合并县城全部静态城垣、水关、石拱桥、虹桥、钟鼓楼、文庙、状元楼与县衙网格，控制 Draw Calls！
  consolidate(staticGroup);

  let townTime = 0;
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();

  function update(dt) {
    if (!(dt > 0)) return;
    townTime += dt;
    patrolController.update(dt);

    for (const m of urbanMovers) {
      const cycle = m.totalLen * 2;
      m.progress = (m.progress + dt * m.speed) % cycle;
      m.walkDist += dt * m.speed;
      const forward = m.progress <= m.totalLen;
      const d = forward ? m.progress : (cycle - m.progress);
      let seg = m.segs[0];
      for (const s of m.segs) {
        if (d >= s.start && d <= s.start + s.len) { seg = s; break; }
      }
      const t = seg.len > 0 ? clamp((d - seg.start) / seg.len, 0, 1) : 0;
      const px = THREE.MathUtils.lerp(seg.a[0], seg.b[0], t);
      const pz = THREE.MathUtils.lerp(seg.a[1], seg.b[1], t);
      const dirSign = forward ? 1 : -1;
      const heading = Math.atan2((seg.b[0] - seg.a[0]) * dirSign, (seg.b[1] - seg.a[1]) * dirSign);
      const gy = walkSurfaceYAt(px, pz);
      let pitch = 0;
      if (m.isCart) {
        const fx = Math.sin(heading) * 0.65, fz = Math.cos(heading) * 0.65;
        const yFront = walkSurfaceYAt(px + fx, pz + fz);
        const yBack = walkSurfaceYAt(px - fx, pz - fz);
        pitch = clamp(-Math.atan2(yFront - yBack, 1.30), -0.34, 0.34);
      }
      m.group.position.set(px, gy + 0.025, pz);
      m.group.rotation.order = 'YXZ';
      m.group.rotation.set(pitch, heading, 0);

      const stride = Math.sin(m.walkDist * 2.5) * 0.26;
      if (m.legs) {
        m.legs[0].rotation.x = stride;
        m.legs[1].rotation.x = -stride;
      }
      if (!m.isCart && m.arms) {
        m.arms[0].rotation.x = -stride * 0.55;
        m.arms[1].rotation.x = stride * 0.55;
      }
      if (m.wheel) {
        m.wheel.rotation.x += dt * m.speed * 2.6;
      }
    }

    for (const cs of canalShuttles) {
      cs.phase += dt * cs.rate;
      const u = (Math.sin(cs.phase) + 1) * 0.5;
      const t = THREE.MathUtils.lerp(cs.tMin, cs.tMax, u);
      interiorCanalCurve.getPoint(t, tmpPt);
      interiorCanalCurve.getTangent(t, tmpTan);
      const dir = Math.cos(cs.phase) >= 0 ? 1 : -1;
      const latX = tmpPt.x + tmpTan.z * 1.15;
      const latZ = tmpPt.z - tmpTan.x * 1.15;
      cs.boat.position.set(latX, 0.25 + Math.sin(townTime * 1.6 + cs.phase) * 0.015, latZ);
      cs.boat.rotation.y = Math.atan2(tmpTan.x * dir, tmpTan.z * dir);
      if (cs.boat.userData.animate) cs.boat.userData.animate(townTime);
    }

    for (const k of flyingKites) {
      const swayX = Math.sin(townTime * 1.15 + k.phase) * 2.35;
      const swayY = Math.sin(townTime * 1.85 + k.phase * 1.4) * 0.95;
      const swayZ = Math.cos(townTime * 0.92 + k.phase) * 1.45;
      const kx = k.anchor[0] + swayX, ky = k.anchor[1] + swayY, kz = k.anchor[2] + swayZ;
      k.kite.position.set(kx, ky, kz);
      k.kite.rotation.z = Math.sin(townTime * 1.6 + k.phase) * 0.22;
      k.kite.rotation.x = 0.36 + Math.sin(townTime * 2.1 + k.phase) * 0.08;
      k.tailLeft.rotation.x = Math.sin(townTime * 4.2 + k.phase) * 0.18;
      k.tailRight.rotation.x = Math.cos(townTime * 4.2 + k.phase) * 0.18;

      const attr = k.lineGeom.attributes.position;
      attr.setXYZ(1, (k.hand[0] + kx) * 0.5, (k.hand[1] + ky) * 0.5 - 1.35, (k.hand[2] + kz) * 0.5);
      attr.setXYZ(2, kx, ky, kz);
      attr.needsUpdate = true;
    }
  }

  update(0.0001);

  const placedSites = [
    { kind: 'town', scrollX: Math.round(worldToScrollX(cx)), x: cx, z: cz, houses: builtTownHouses + multiStoryShopCount },
    { kind: 'ferry', scrollX: Math.round(worldToScrollX(cx)), x: cx, z: 724, houses: 0 },
  ];

  const landmarkMap = {
    yamen: yamenLandmark,
    bellTower: bellTowerLandmark,
    drumTower: drumTowerLandmark,
    confucianTemple: confucianTempleLandmark,
    pleasurePavilion: pleasurePavilionLandmark,
    washeTheater: washeTheaterLandmark,
    gentryManors: qingxiGentryManors,
    innerLake: { center: qingxiInnerLakeCenter, island: [104.2, 931.0] },
  };

  return {
    root: townRoot,
    staticGroup,
    bridgeSpans,
    bridgeDeckYAt: walkSurfaceYAt,
    walkSurfaceYAt,
    canalShuttles,
    multiStoryShopCount,
    monuments: landmarkMap,
    landmarks: landmarkMap,
    yamen: yamenLandmark,
    patrols: patrolController,
    patrolController,
    dynamicExclusions: [
      ...urbanMovers.map(m => m.group),
      ...flyingKites.map(k => k.kite),
      ...patrolController.dynamicExclusions,
    ],
    update,
    placedSites,
    center: [cx, groundAt(cx, cz), cz],
  };
}
