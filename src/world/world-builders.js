import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import {roadsideBanks} from './roadside-banks.js';
import {bedRoad} from './road-profile.js';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { makeWorldTreeWindPositionNode, SONG_TERRAIN_TIME_UNIFORM } from '../tsl/terrain-foliage-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { MAP, SCENERY } from '../config.js';
import { createHero, updateHero } from '../hero.js';
import { createRiver, createShorelineMaterial, sampleRiverSurfaceY, WAKE_TRAIL_LENGTH } from '../river.js';
import { createAtmosphere } from '../atmosphere.js';
import { createAmbientLife } from '../ambient-life.js';
import { createVillageLife } from '../village-life.js';
import { createMountainHamlets } from '../mountain-hamlets.js';
import { createBoat, createBoatMaterials } from '../boat.js';
import { scrollBackdropMasses, scrollExtendedMasses, paleColorAttribute, worldToScrollX, scrollToWorldX, riverCenterAt, riverHalfAt } from '../scroll-world.js';
import { SCROLL_SEGMENTS } from '../scroll-profile.js';
import { WORLD_DISTRICTS, districtAt, districtSpan, districtSouthRidges, districtPeninsulas, districtEdgeMountains, ALLUVIAL_PLAINS, NORTHERN_BACKDROP_RIDGES } from '../world-plan.js';
import { waterScaleAt, mountainSubPeaks, sampleSongMountain } from '../terrain-field.js';
import { applySongMountainShader, createMirrorPaddyMaterial, createSongRoadMaterial } from '../song-shaders.js';
import { buildSongFigure, buildAnimatedSongWalker, buildSongWaterBuffalo, buildSongCormorant, buildSongPastoralScene } from '../song-creatures.js';
import { createWaterfallCascade, createWaterfallSplash, buildRockyStreamBanks, createAlpineTarn } from '../waterfall.js';
import { createShoreWillows } from '../scroll-content.js';
import { createScrollSettlements } from '../scroll-settlements.js';
import { addSongBambooClump, buildAlluvialPlainSurface, buildCompactTimberPier, populatePlainsAndBacksideValleys } from '../plains-and-basins.js';
import { createSongVignettes } from '../song-vignettes.js';
import { createSongCountyTown } from '../song-county-town.js';
import { createSongMarketTowns } from '../song-market-towns.js';
import { createSongPagodas } from '../song-pagoda.js';
import { createWoodlandStiltHomes } from '../song-woodland-stilts.js';
import { createSongWoodlands } from '../song-woodlands.js';
import { createPaintedMeadows } from '../painted-meadows.js';
import { createSongFisherfolk } from '../song-fisherfolk.js';
import { GLOBAL_WIND_UNIFORMS, getGlobalWindState } from '../wind-field.js';
import {
  createSongMountainSanctuaries,
  MOUNTAIN_TEMPLE_SPECS,
  MOUNTAIN_ABBEY_SPECS,
} from '../song-mountain-sanctuaries.js';
import { createSongTreasureShips, buildJiangnanPleasureBarge } from '../song-treasure-ships.js';
import { createSongNorthernFrontier } from '../song-northern-frontier.js';
import { createSongWaterCity } from '../song-water-city.js';
import { createSongWuxiaWondersAndCamps } from '../song-wuxia-wonders-and-camps.js';
import { createSongFarmlandsAndSuburbs } from '../song-farmlands-and-suburbs.js';
import { createWorldCollisionGuard } from '../world-collision-guard.js';
import { createRoadCorridorGuard } from '../road-corridor-guard.js';
import { createSongLivingWorld } from '../song-living-world.js';
import { createSongTransportSystem } from '../song-transport-system.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  addDougongBracketRow,
  getCurvedXuanshanRoofGeometries,
  getCragRockGeometries,
  resetStairAuditLog,
  finalizeWalkableArchitectureSurfaces,
  sampleWalkableArchitectureY,
} from '../song-architecture-kit.js';
import {
  createHomesteadTextures,
  buildAuthenticThatchRoof,
  buildAuthenticHaystack,
  buildSpaciousIrregularCourtyard,
} from '../song-homestead.js';
import {
  createWaterfrontFlora,
  getWaterfrontPropMaterials,
  addCatenaryRope,
  addRopeWrappedBollard,
  addWickerFishTrap,
  addHangingCrookTrap,
  addReedBundleProp,
  addSwanNeckDockLantern,
  createPileWeedSkirtMesh,
} from '../waterfront-kit.js';

import {
  TAU, V, standard, random, mesh, box, beam, consolidate, terrain,
} from './world-terrain-merge.js';
import { SONG_METRICS } from '../song-metrics.js';
import { ruralHouse } from './rural-house.js';
import { openPavilion } from './village-pavilion.js';
import { clipsEaves, compactEaves, reserveEaves } from './rural-plan.js';
import { isInsideUrbanCityZone } from './urban-zones.js';

export const MILL_APPROACH = [[568, 180], [584, 180], [599, 174], [599, 171.6]];

// 北宋《营造法式》高精度曲面屋顶构建器：
// - 大型殿阁门楼（width >= 5.5 && depth >= 3.8）：九脊歇山反宇飞檐 + 鸱吻走兽 + 深退暗木雕花山花悬鱼（彻底告别平直大黄三角山墙！）
// - 中小廊庑民居：凹曲悬山飞檐 + 博风板悬鱼 + 鸱尾正脊
// - 乡野茅舍：厚披檐四阿/悬山茅草顶
export function roof(parent, width, depth, height, position, mats, material = mats.roof, gableMaterial = null) {
  const resolvedMat = material ?? mats.roof;
  const isThatch = resolvedMat === mats.thatch || resolvedMat === mats.thatchDark;
  if (isThatch) {
    return buildAuthenticThatchRoof(parent, width, depth, height, position, mats, resolvedMat, { mesh, beam, box }, gableMaterial);
  }

  const km = getSongArchKitMaterials();
  const group = new THREE.Group();
  group.position.set(...position);
  parent.add(group);

  if (width >= 5.5 && depth >= 3.8) {
    const { tileGeom, trimGeom } = getCurvedXieshanRoofGeometries(width, depth, height);
    mesh(group, tileGeom, resolvedMat);
    mesh(group, trimGeom, km.cypressDark);
    return group;
  }

  const { tileGeom, trimGeom, gableGeom } = getCurvedXuanshanRoofGeometries(width, depth, height);
  mesh(group, tileGeom, resolvedMat);
  mesh(group, trimGeom, km.cypressDark);
  // 杜绝亮黄匾额材质误充山墙大三角，统一采用内退粉墙或深木山花面
  const gableHex = gableMaterial?.color?.getHex?.();
  const safeGableMat = (gableMaterial && gableHex !== 0xd8a83e && gableHex !== 0xd4a43b && gableHex !== 0xcfa243)
    ? gableMaterial
    : mats.wall;
  mesh(group, gableGeom, safeGableMat);
  return group;
}

export function house(parent, x, z, size, mats, colliders, groundAt, angle = 0, foundationLimit = .5, variantSeed, options = {}) {
  const footprint = [[-2.3, -1.8], [2.3, -1.8], [2.3, 1.8], [-2.3, 1.8]].map(([u, v]) => [x + (u * Math.cos(angle) + v * Math.sin(angle)) * size, z + (-u * Math.sin(angle) + v * Math.cos(angle)) * size]);
  const ground = footprint.map(([px, pz]) => groundAt(px, pz));
  const gridDiv = foundationLimit > .5 ? 6 : 4;
  for (let row = 0; row <= gridDiv; row++) for (let column = 0; column <= gridDiv; column++) {
    const u = (column / gridDiv - .5) * 4.6 * size, v = (row / gridDiv - .5) * 3.6 * size;
    const px = x + u * Math.cos(angle) + v * Math.sin(angle), pz = z - u * Math.sin(angle) + v * Math.cos(angle);
    ground.push(groundAt(px, pz));
  }
  if (Math.min(...ground) < .52) throw new Error('房屋地基必须全部位于干燥岸面');
  if (groundAt.isNearWaterfall) {
    for (const [px, pz] of [...footprint, [x, z]]) {
      if (groundAt.isNearWaterfall(px, pz, 9.0)) throw new Error('房屋地基严禁侵占瀑布溪流河道');
    }
  }
  const isFixedWatermill = Math.hypot(x - 599, z - 167.5) < 2;
  if (!isFixedWatermill && !options.allowRoadOverlap && groundAt.collisionGuard?.obbOverlapsRoad(x, z, 2.55 * size, 2.05 * size, angle, 0.16)) {
    throw new Error('房屋地基严禁侵占道路');
  }
  if (!options.allowPaddyOverlap && groundAt.obbOverlapsPaddy?.(x, z, 2.55 * size, 2.05 * size, angle, 0.75)) {
    throw new Error('房屋地基严禁侵占稻田');
  }
  // 10 种北宋城乡民居形制：其中 1/2/5/6/7/8 共 6 种为姿态各异的乡野茅草屋（占默认 60%，严禁配粉白墙与青灰石块台基！），0/3/4/9 为粉墙黛瓦及小楼瓦舍（占 40%）
  const variantHash = Math.abs(Math.sin(x * .093 + z * .071) * 43758.5453) % 1;
  const variant = variantSeed ?? Math.floor(variantHash * 10);
  const isThatchHouse = variant === 1 || variant === 2 || variant === 5 || variant === 6 || variant === 7 || variant === 8;
  const rural=groundAt.buildingsRef && !isFixedWatermill && !options.fixedPlan &&
    options.courtyardStyle !== 'urban' && !isInsideUrbanCityZone(x,z);
  const eaves=rural && compactEaves(x,z,angle,size,isThatchHouse);
  if (rural) {
    const hall = ruralHouse({ parent,x,z,size,angle,variant,thatch:isThatchHouse,
      groundAt,foundationLimit,options,mats,colliders,helpers:{ mesh,box,beam,roof,consolidate } });
    if (hall) return hall;
    if (clipsEaves(groundAt,eaves) || !options.fixedSite && groundAt.collisionGuard?.obbOverlapsObstacle(x,z,2.52*size,2.04*size,angle,.16,'all')) {
      throw new Error('巷弄净空不足，住房不能占用邻宅或围院');
    }
    options = { ...options, checkYard: true };
  }
  const timberMat = mats.timber ?? mats.wood;
  const frameMat = isThatchHouse ? timberMat : mats.darkWood;
  const mudMat = mats.mudWall ?? mats.sand;
  const wattleMat = mats.wattleWall ?? mats.sand;

  // 茅草屋一律采用黄泥夯土矮垫基（绝不用青石条块高台基！），瓦舍士绅宅院方用青石台基
  const baseY = Math.max(...ground) + (isThatchHouse ? .09 : .16), bottom = Math.min(...ground) - .2;
  if (baseY - Math.min(...ground) > foundationLimit) throw new Error(`房屋地基高差超出限制 (${x}, ${z})`);
  const foundation = box(parent, [4.6 * size, baseY - bottom, 3.6 * size], [x, (baseY + bottom) / 2, z], isThatchHouse ? mudMat : options.streetFrame ? mats.stoneSlab??mats.rock : mats.rock);
  foundation.rotation.y = angle;
  const group = new THREE.Group();
  group.position.set(x, baseY, z);
  group.rotation.y = angle;
  group.scale.setScalar(size);
  parent.add(group);
  let resolvedWallMat = mudMat;
  const HM = SONG_METRICS.HOUSE;
  // 无论农舍占地缩放 size 是 0.82 还是 1.2，都强制保底真人家门净高 >= 2.20m、墙高 >= 2.82m，从源头根除低矮压顶小屋！
  const minLocalWall = SONG_METRICS.MIN_RESIDENTIAL_WALL_HEIGHT_M / Math.max(0.5, size) + 0.06;
  const minLocalDoor = SONG_METRICS.MIN_DOOR_CLEAR_HEIGHT_M / Math.max(0.5, size) + 0.05;
  let metricWallH = Math.max(HM.standardThatchWallH, minLocalWall);
  let metricDoorH = Math.max(HM.doorH, minLocalDoor);
  // Keep the window schedule in house coordinates. After the masonry and
  // timbers are batched, panes can share a buffer or live in separate tiles.
  const openings=[];
  function pane([w,h,d],[x,y,z]){
    const face=Math.sign(z);
    openings.push({x,y,z:z+face*d*.5,face,w,h});
    box(group,[w,h,d],[x,y,z],mats.window);
  }

  if (options.streetFrame) {
    // Only the parcel is scaled in the lane kit. The instanced walls,
    // counter and transom keep a common height across the street.
    metricWallH=options.streetFrame.wallHeight/size;
    metricDoorH=options.streetFrame.doorHeight/size;
    resolvedWallMat=mats.wall;
  } else if (variant === 5) {
    // 形制 5：带偏厦柴草棚的农家茅草屋（严格参照 SONG_METRICS.HOUSE 人机尺度！）
    const mainW = 3.16, mainH = Math.max(HM.shedWallH, minLocalWall), mainD = 3.10, mainX = -.52;
    const doorH5 = Math.max(HM.doorH, minLocalDoor);
    metricWallH = mainH;
    metricDoorH = doorH5;
    resolvedWallMat = mudMat;
    box(group, [4.36, .22, 3.34], [0, .11, 0], mudMat);
    box(group, [mainW + .12, .12, mainD + .10], [mainX, .24, 0], mats.darkWood);
    box(group, [mainW + .08, .38, mainD + .06], [mainX, .44, 0], wattleMat);
    box(group, [mainW + .06, .08, mainD + .06], [mainX, 1.32, 0], timberMat);
    box(group, [mainW, mainH, mainD], [mainX, mainH / 2 + .12, 0], mudMat);
    box(group, [.86, doorH5, .07], [mainX - .15, doorH5 * .5 + .12, mainD / 2 + .03], timberMat);
    beam(group, [mainX - .72, 2.40, mainD / 2 + .06], [mainX + .42, 2.40, mainD / 2 + .06], .052, timberMat, 5);
    for (const px of [mainX - mainW / 2 + .16, mainX + mainW / 2 - .16]) for (const pz of [-1.38, 1.38]) {
      beam(group, [px, .2, pz], [px, mainH + .16, pz], .078, timberMat, 6);
    }
    pane([.72, .74, .05], [mainX + .88, 1.76, mainD / 2 + .04]);
    const shutter5 = box(group, [.76, .48, .04], [mainX + .88, 2.04, mainD / 2 + .20], mats.woodLight);
    shutter5.rotation.x = -.76;
    roof(group, 4.52, 4.62, 1.36, [mainX, mainH + .14, 0], mats, mats.thatch, mudMat);
    // 右侧偏厦柴棚（方正直檐单坡斜披茅草小顶，收在 4.6×3.6 台基内）
    for (const pz of [-1.24, 0, 1.24]) {
      beam(group, [1.96, .20, pz], [1.96, 2.05, pz], .068, timberMat, 6);
    }
    beam(group, [1.96, 2.02, -1.42], [1.96, 2.02, 1.42], .055, timberMat, 6);
    buildAuthenticThatchRoof(group, 1.66, 3.68, .50, [1.46, 2.00, 0], mats, mats.thatchDark ?? mats.thatch, { mesh, beam, box }, mudMat, { style: 'shed-side' });
    // 棚下劈柴垛与散束干草捆
    box(group, [.76, .62, 1.65], [1.46, .52, -.32], mats.wood);
    for (let sb = 0; sb < 3; sb++) {
      const bdl = mesh(group, new THREE.CylinderGeometry(.18, .22, .58, 7), sb % 2 ? mats.thatch : (mats.thatchDark ?? mats.thatch), [1.38 + (sb % 2) * .20, .48 + (sb === 2 ? .28 : 0), .82 + (sb - 1) * .24]);
      bdl.rotation.x = Math.PI * .5;
      bdl.rotation.z = (sb - 1) * .14;
    }
  } else if (variant === 8) {
    // 形制 8：敞廊竹阑茅草堂（参照 SONG_METRICS.HOUSE）
    const hallW = 4.08, hallH = Math.max(HM.porchWallH, minLocalWall), hallD = 2.48, hallZ = -.30;
    const doorH8 = Math.max(HM.porchDoorH, minLocalDoor);
    metricWallH = hallH;
    metricDoorH = doorH8;
    resolvedWallMat = wattleMat;
    box(group, [4.36, .22, 3.36], [0, .11, 0], mudMat);
    box(group, [hallW + .12, .12, hallD + .10], [0, .24, hallZ], mats.darkWood);
    box(group, [hallW + .08, .36, hallD + .06], [0, .42, hallZ], mudMat);
    box(group, [hallW + .06, .08, hallD + .06], [0, 1.32, hallZ], timberMat);
    box(group, [hallW, hallH, hallD], [0, hallH / 2 + .14, hallZ], wattleMat);
    box(group, [.92, doorH8, .07], [0, doorH8 * .5 + .13, hallZ + hallD / 2 + .03], timberMat);
    for (const wx of [-1.18, 1.18]) {
      pane([.72, .74, .05], [wx, 1.78, hallZ + hallD / 2 + .04]);
      const shutter8 = box(group, [.76, .48, .04], [wx, 2.06, hallZ + hallD / 2 + .20], mats.woodLight);
      shutter8.rotation.x = -.74;
    }
    // 前檐四根原木廊柱与竹木坐槛栏杆
    for (const vx of [-1.88, -.72, .72, 1.88]) {
      beam(group, [vx, .20, 1.46], [vx, hallH + .16, 1.46], .068, timberMat, 6);
    }
    beam(group, [-1.88, .78, 1.46], [-.72, .78, 1.46], .042, mats.woodLight, 6);
    beam(group, [.72, .78, 1.46], [1.88, .78, 1.46], .042, mats.woodLight, 6);
    roof(group, 5.88, 4.88, 1.42, [0, hallH + .14, -.02], mats, mats.thatch, wattleMat);
  } else {
    const rawWallH = variant === 3 ? HM.shedWallH : variant === 7 ? HM.minWallH : isThatchHouse ? HM.standardThatchWallH : HM.tileWallH;
    const wallHeight = Math.max(rawWallH, minLocalWall);
    const doorHeight = Math.max(HM.tileDoorH, minLocalDoor);
    metricWallH = wallHeight;
    metricDoorH = doorHeight;
    const wallWidth = variant === 4 ? 3.45 : variant === 3 ? 4.42 : variant === 7 ? 3.86 : isThatchHouse ? 4.06 : 4.2;
    // 彻底杜绝茅草屋配粉白墙（variant === 6 采用山乡原木杉板壁，1/7 采用版筑黄泥墙，2 采用竹篾泥墙；仅瓦房 0/3/4/9 用粉墙）
    const wallMaterial = isThatchHouse
      ? ((variant === 1 || variant === 7) ? mudMat : variant === 6 ? timberMat : wattleMat)
      : mats.wall;
    resolvedWallMat = wallMaterial;
    const roofMaterial = (variant === 1 || variant === 6)
      ? mats.thatch
      : (variant === 2 || variant === 7)
        ? (mats.thatchDark ?? mats.thatch)
        : variant === 9
          ? mats.slate
          : mats.roof;

    if (isThatchHouse) {
      // 乡野茅舍：压实黄泥筑基垫坪 + 原木地栿枕木 + 夯土防潮墙脚 + 穿斗露木腰枋（严禁灰白石块垒基！）
      box(group, [wallWidth + .26, .20, 3.34], [0, .10, 0], mudMat);
      box(group, [wallWidth + .12, .12, 3.24], [0, .22, 0], mats.darkWood);
      box(group, [wallWidth + .08, .34, 3.20], [0, .40, 0], variant === 6 ? mudMat : wattleMat);
      box(group, [wallWidth + .06, .08, 3.22], [0, 1.32, 0], timberMat);
    } else {
      box(group, [wallWidth + .28, .42, 3.36], [0, .21, 0], mats.rock);
    }
    box(group, [wallWidth, wallHeight, 3.16], [0, wallHeight / 2 + .06, 0], wallMaterial);
    box(group, [.96, doorHeight, .07], [0, doorHeight * .5 + .06, 1.61], frameMat);
    if (isThatchHouse) {
      // 原木粗过梁门楣
      beam(group, [-.64, doorHeight + .10, 1.64], [.64, doorHeight + .10, 1.64], .055, timberMat, 5);
    } else {
      // 瓦房/市宅精细正门（双扇门缝 + 门坎 + 门前青石踏阶 + 门楣门簪 + 铜铺首门钹）与后墙（-Z）木门格窗，彻底告别白板无门窗墙！
      box(group, [1.34, .16, .38], [0, .08, 1.82], mats.rock);
      box(group, [1.08, .12, .14], [0, .14, 1.63], mats.rock);
      box(group, [1.14, .12, .13], [0, 2.38, 1.64], frameMat);
      box(group, [.03, 2.24, .09], [0, 1.20, 1.63], mats.darkWood);
      box(group, [.08, .08, .06], [-.15, 1.26, 1.65], mats.woodLight);
      box(group, [.08, .08, .06], [.15, 1.26, 1.65], mats.woodLight);
      // 檐下木构额枋与转角托木
      box(group, [wallWidth + .16, .12, .12], [0, wallHeight - .18, 1.62], mats.darkWood);
      box(group, [wallWidth + .16, .12, .12], [0, wallHeight - .18, -1.62], mats.darkWood);
      if (variant === 0 || variant === 3 || variant === 4 || variant === 8) {
        box(group, [1.34, .30, .08], [0, wallHeight - .44, 1.65], mats.darkWood);
        box(group, [1.14, .20, .10], [0, wallHeight - .44, 1.66], mats.woodLight);
      }
      // 后墙（-Z）对景木门与门楣
      box(group, [.90, 2.18, .07], [0, 1.15, -1.61], frameMat);
      box(group, [1.04, .10, .12], [0, 2.28, -1.63], frameMat);
      box(group, [.03, 2.14, .09], [0, 1.15, -1.63], mats.darkWood);
    }
    for (const px of [-wallWidth / 2 + .20, wallWidth / 2 - .20]) for (const pz of [-1.40, 1.40]) {
      beam(group, [px, .18, pz], [px, wallHeight + .16, pz], isThatchHouse ? .078 : .09, frameMat, 6);
    }
    box(group, [wallWidth + .10, .11, 3.26], [0, wallHeight - .02, 0], frameMat);

    const windows = (variant === 1 || variant === 7) ? [-1.08] : variant === 3 ? [-1.32, 1.32] : variant === 4 ? [-.95, .95] : [-1.18, 1.18];
    for (const wx of windows) {
      pane([.72, .68, .04], [wx, wallHeight - .78, 1.62]);
      box(group, [.78, .05, .06], [wx, wallHeight - .78, 1.65], frameMat);
      box(group, [.05, .72, .06], [wx, wallHeight - .78, 1.65], frameMat);
      if (isThatchHouse) {
        // 宋代农舍上支式「支摘竹木窗扇」斜撑开启，生活质感极强
        const shutter = box(group, [.76, .46, .04], [wx, wallHeight - .52, 1.80], mats.woodLight);
        shutter.rotation.x = -.78;
      } else {
        // 瓦房后墙（-Z）同步开设十字花格木窗
        pane([.68, .64, .04], [wx, wallHeight - .78, -1.62]);
        box(group, [.74, .05, .06], [wx, wallHeight - .78, -1.65], frameMat);
        box(group, [.05, .68, .06], [wx, wallHeight - .78, -1.65], frameMat);
      }
    }

    // 乡野农舍生活细节：檐下柴垛、门前披草支蓬、陶瓮、灶台烟囱
    if (variant === 1 || variant === 7) {
      box(group, [.92, .56, .46], [1.18, .44, 1.68], mats.wood);
      beam(group, [.70, .16, 1.90], [.70, .82, 1.90], .035, timberMat, 5);
      beam(group, [1.66, .16, 1.90], [1.66, .82, 1.90], .035, timberMat, 5);
    }
    if (variant === 2) {
      // 门前斜支竹木单坡茅草小披檐
      buildAuthenticThatchRoof(group, 1.88, .92, .34, [0, 2.34, 1.94], mats, mats.thatch, { mesh, beam, box }, wattleMat, { style: 'shed-front' });
      for (const ax of [-.78, .78]) beam(group, [ax, .18, 2.22], [ax, 2.26, 2.22], .038, timberMat, 5);
    }
    if (variant === 6) {
      // 杉木板壁茅舍门畔双陶瓮
      mesh(group, new THREE.CylinderGeometry(.20, .16, .46, 7), timberMat, [1.05, .42, 1.72]);
      mesh(group, new THREE.CylinderGeometry(.16, .13, .36, 7), mudMat, [1.44, .36, 1.68]);
    }
    if (variant === 7) {
      // 农舍黄泥土灶烟囱 + 瓦片遮雨小帽（不用青石烟囱）
      box(group, [.48, 2.15, .48], [1.38, wallHeight + .78, -.55], mudMat);
      box(group, [.60, .10, .60], [1.38, wallHeight + 1.88, -.55], timberMat);
    } else if (variant === 9) {
      box(group, [.52, 2.25, .52], [1.38, wallHeight + .82, -.55], mats.rock);
      box(group, [.66, .14, .66], [1.38, wallHeight + 1.98, -.55], mats.slate);
    }

    if (variant === 3) {
      // 宋式重檐腰檐小楼：首层黛瓦挑出腰檐 + 二层微收粉墙 + 木构平坐美人靠栏杆 + 格扇高窗
      for (const side of [-1, 1]) {
        const skirt = box(group, [wallWidth + .78, .09, .62], [0, wallHeight + .06, side * 1.76], mats.roof);
        skirt.rotation.x = side * .24;
      }
      for (const sideX of [-1, 1]) {
        const sideSkirt = box(group, [.62, .09, 3.88], [sideX * (wallWidth / 2 + .22), wallHeight + .06, 0], mats.roof);
        sideSkirt.rotation.z = -sideX * .24;
      }
      const upperW = 4.02, upperH = 2.08, upperD = 2.86;
      box(group, [upperW, upperH, upperD], [0, wallHeight + upperH / 2, 0], wallMaterial);
      for (const px of [-upperW / 2 + .16, upperW / 2 - .16]) for (const pz of [-upperD / 2 + .12, upperD / 2 - .12]) {
        beam(group, [px, wallHeight, pz], [px, wallHeight + upperH + .08, pz], .075, mats.darkWood);
      }
      beam(group, [-upperW / 2 - .12, wallHeight + .68, 1.62], [upperW / 2 + .12, wallHeight + .68, 1.62], .045, mats.wood);
      for (const rx of [-1.8, -.9, 0, .9, 1.8]) {
        beam(group, [rx, wallHeight + .08, 1.62], [rx, wallHeight + .70, 1.62], .035, mats.darkWood);
      }
      for (const ux of [-1.05, 0, 1.05]) {
        pane([.72, .84, .05], [ux, wallHeight + 1.18, upperD / 2 + .03]);
        box(group, [.78, .05, .07], [ux, wallHeight + 1.18, upperD / 2 + .05], mats.darkWood);
      }
      roof(group, 5.75, 4.75, 1.40, [0, wallHeight + upperH, 0], mats);
    } else if (variant === 4) {
      for (const side of [-1, 1]) {
        box(group, [.18, .92, 3.32], [side * 2.04, .46, 0], mats.rock);
        box(group, [.42, 1.38, .42], [side * 2.04, .69, 1.56], mats.rock);
      }
      roof(group, 5.65, 4.75, 1.20, [0, wallHeight + .08, 0], mats);
    } else {
      const rWidth = isThatchHouse ? 5.65 : 5.6;
      const rDepth = isThatchHouse ? 4.72 : 4.6;
      const rHeight = variant === 7 ? 1.38 : isThatchHouse ? 1.28 : 1.32;
      roof(group, rWidth, rDepth, rHeight, [0, wallHeight + .06, 0], mats, roofMaterial, wallMaterial);
    }
  }

  // 大尺度、不规则自然围合农家院落系统（涵盖树枝荆笆篱、青竹编织篱、斑驳黄泥墙、乱石矮垣与折角漏窗雅院！）
  const isWatermillBuilding = Math.hypot(x - 599, z - 167.5) < 2;
  let courtyardFootprint = null;
  if (!isWatermillBuilding && !options.skipCourtyard) {
    courtyardFootprint = buildSpaciousIrregularCourtyard({
      group,
      x,
      z,
      size,
      angle,
      baseY,
      variant,
      isThatchHouse,
      mats,
      groundAt,
      options,
      helpers: { mesh, box, beam, roof },
    });
  }

  const xs = footprint.map(p => p[0]), zs = footprint.map(p => p[1]);
  const h=options.streetFrame ? options.streetFrame.roofHeight+(variant===3?options.streetFrame.upper:0) : (variant===3?6.2:4.55)*size;
  colliders.push({ type: 'box', min: [Math.min(...xs), bottom, Math.min(...zs)], max: [Math.max(...xs), baseY + h, Math.max(...zs)] });
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: 5.35 * size,
    depth: 4.35 * size,
    yaw: angle,
    kind: 'house',
    ref: group,
  });
  consolidate(group);
  if(eaves)reserveEaves(groundAt,eaves);
  return {
    group,
    foundation,
    footprint,
    courtyardFootprint,
    courtyardStyle: group.userData.courtyardStyle ?? null,
    variant,
    isThatchHouse,
    wallMaterial: resolvedWallMat,
    baseY,
    bottom,
    maxFoundationRise: foundationLimit,
    metrics: { category: 'residential', wallHeight: metricWallH, doorHeight: metricDoorH, scale: size, openings },
  };
}

export function terrainRibbons(groundAt){
  const banks=roadsideBanks();
  groundAt.roadTop=banks.sample;
  function route(parent,points,width,material){
    const bed=material?.userData?.roadKind==='flagstone'?banks.stone:banks.earth;
    return ribbon(parent,points,width,material,groundAt,bed);
  }
  route.banks=banks;
  return route;
}

export function ribbon(parent, points, width, material,ground,bed) {
  if(material?.userData?.isSongRoad&&typeof ground==='function'){
    return makeRibbon(parent,material,bedRoad(points,width,ground,bed));
  }
  const positions = [], uvs = [], indices = [];
  let length = 0;
  for (let i = 0; i < points.length; i++) {
    if (i) length += V(points[i]).distanceTo(V(points[i - 1]));
    const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)], direction = new THREE.Vector3(after[0] - before[0], 0, after[2] - before[2]).normalize();
    const dx = -direction.z * width / 2, dz = direction.x * width / 2;
    positions.push(points[i][0] + dx, points[i][1], points[i][2] + dz, points[i][0] - dx, points[i][1], points[i][2] - dz);
    uvs.push(0, length / 12, 1, length / 12);
    if (i) { const a = (i - 1) * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  return makeRibbon(parent,material,{positions,uvs,indices});
}

function makeRibbon(parent,material,{positions,uvs,indices}){
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return mesh(parent, geometry, material);
}

export function shoreline(parent, surface, material) {
  const positions = [], uvs = [], indices = [], segments = 96;
  for (let i = 0; i <= segments; i++) {
    const a = i / segments * TAU, contour = 1 + .095 * Math.sin(a * 3 + surface.x * .017) + .045 * Math.sin(a * 7 + surface.z * .013);
    for (const radius of [.99, 1.09]) {
      positions.push(surface.x + Math.cos(a) * surface.rx * radius * contour, .075, surface.z + Math.sin(a) * surface.rz * radius * contour);
      uvs.push((radius - .99) / .10, i / segments);
    }
    if (i) { const p = (i - 1) * 2; indices.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const waves = mesh(parent, geometry, material);
  waves.castShadow = false;
  waves.receiveShadow = false;
  return waves;
}

export function pavilion(parent, x, z, size, mats, colliders, groundAt, {rest=false}={}) {
  // 多点四角与中点高程包络解算：台基顶面严格高于最高角坡面，深埋条石护脚直至最低角以下，杜绝坡地野草/梅花鹿穿出亭面！
  const hw = 4.6 * size;
  const hd = 4.1 * size;
  let minG = groundAt(x, z);
  let maxG = minG;
  for (const dx of [-hw, 0, hw]) {
    for (const dz of [-hd, 0, hd]) {
      const g = groundAt(x + dx, z + dz);
      if (g < minG) minG = g;
      if (g > maxG) maxG = g;
    }
  }
  const deckTopWorldY = maxG + 0.34 * size;
  const baseWorldY = deckTopWorldY - 0.55 * size;
  const plinthBottomLocal = Math.min(-0.65, (minG - 1.20 - baseWorldY) / size);
  const plinthH = 0.55 - plinthBottomLocal;

  const group = new THREE.Group();
  group.position.set(x, baseWorldY, z);
  group.scale.setScalar(size);
  parent.add(group);

  box(group, [9.15, plinthH, 8.15], [0, 0.55 - plinthH * 0.5, 0], rest?(mats.stoneSlab??mats.rock):mats.rock);
  box(group, [9.36, 0.14, 8.36], [0, 0.50, 0], mats.stoneSlab ?? mats.rock);
  // 前后（±Z）出入口青石踏跺，确保上下坡皆可自然登亭
  if(rest){
    addDougongBracketRow(group,{width:7.85,depth:6.4,y:4.26,countX:6,countZ:5,scale:1.21,mat:mats.timber??mats.wood});
    openPavilion(group,mats,colliders,groundAt,box,baseWorldY,-plinthBottomLocal);
  } else for (const szSign of [-1, 1]) {
    const edgeG = groundAt(x, z + szSign * (hd + 1.1 * size));
    const drop = Math.max(0.28, (deckTopWorldY - edgeG) / size);
    const steps = Math.min(7, Math.max(2, Math.ceil(drop / 0.18)));
    for (let s = 0; s < steps; s++) {
      const stY = 0.55 - (s + 0.5) * (drop / steps);
      const stH = Math.max(0.24, stY - plinthBottomLocal * 0.55);
      box(group, [2.8, stH, 0.42], [0, stY - stH * 0.5 + 0.06, szSign * (4.22 + s * 0.36)], mats.stoneSlab ?? mats.rock);
    }
  }

  for (const px of [-3.7, 3.7]) for (const pz of [-3, 3]) {
    beam(group, [px, .55, pz], [px, 5.2, pz], .17, rest?(mats.timber??mats.wood):mats.darkWood,rest?15:7);
    if(!rest)beam(group, [px, 3.7, pz], [px * .5, 4.9, pz], .12, mats.wood);
  }
  for (const pz of [-3, 3]) beam(group, [-3.7, 4.9, pz], [3.7, 4.9, pz], .15, mats.darkWood);
  roof(group, 10.8, 9.6, 2.5, [0, 4.7, 0], mats);
  if(!rest)for (const px of [-3.7, 3.7]) {
    box(group, [.4, .35, 5.6], [px, 1.05, 0], mats.wood);
    beam(group, [px, 1.8, -2.8], [px, 1.8, 2.8], .09, mats.darkWood);
  }

  groundAt.addPavedZone?.(x - 5.6 * size, x + 5.6 * size, z - 5.2 * size, z + 5.2 * size);
  if(!rest)colliders.push({
    type: 'box',
    min: [x - 4.6 * size, Math.min(minG - 0.5, baseWorldY), z - 4.1 * size],
    max: [x + 4.6 * size, deckTopWorldY, z + 4.1 * size],
  });
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: 9.8 * size,
    depth: (rest?11.48:9.2) * size,
    yaw: 0,
    kind: 'pavilion',
    priority: 1,
    ref: group,
  });
  consolidate(group);
  return group;
}

export function distantBridge(parent, start, end, mats, colliders, groundAt) {
  const wfMats = getWaterfrontPropMaterials(mats);
  const a = [start[0], groundAt(...start) + .08, start[1]], b = [end[0], groundAt(...end) + .08, end[1]], points = [];
  if (a[1] < .6 || b[1] < .6) throw new Error('远岸桥的入口必须接在实地');
  const direction = V(b).sub(V(a)), side = new THREE.Vector3(-direction.z, 0, direction.x).normalize(), span = Math.hypot(direction.x, direction.z);
  const bridgeYaw = Math.atan2(direction.x, direction.z);
  const group = new THREE.Group();
  parent.add(group);

  const stoneBodyMat = mats.stoneSlab ?? mats.rock;
  const paleGraniteMat = standard(0xcfcac0, { roughness: .81 });
  const vermilionMat = standard(0x8d342a, { roughness: .78 });
  const bridgeWidth = 4.8;
  const halfW = bridgeWidth * .5;
  const archRise = Math.min(8.2, Math.max(4.6, span * .044));
  const segCount = 60;
  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    points.push([
      THREE.MathUtils.lerp(a[0], b[0], t),
      THREE.MathUtils.lerp(a[1], b[1], t) + Math.sin(t * Math.PI) * archRise,
      THREE.MathUtils.lerp(a[2], b[2], t),
    ]);
  }
  ribbon(group, points, bridgeWidth, mats.flagstoneRoad ?? stoneBodyMat);

  // 两端八字雁翅青石桥台与抱鼓石
  for (const [ep, dirSign] of [[a, 1], [b, -1]]) {
    const abut = box(group, [bridgeWidth + 1.4, Math.max(1.8, ep[1] + 1.4), 2.8], [ep[0], (ep[1] - 1.2) * .5, ep[2]], mats.rock);
    abut.rotation.y = bridgeYaw;
    for (const s of [-1, 1]) {
      const dx = ep[0] + side.x * s * (halfW + .28) - (direction.x / span) * dirSign * .65;
      const dz = ep[2] + side.z * s * (halfW + .28) - (direction.z / span) * dirSign * .65;
      const drumBase = box(group, [.34, .42, .85], [dx, ep[1] + .21, dz], paleGraniteMat);
      drumBase.rotation.y = bridgeYaw;
      const drum = mesh(group, new THREE.CylinderGeometry(.36, .36, .24, 14), paleGraniteMat, [dx, ep[1] + .56, dz]);
      drum.rotation.z = Math.PI * .5;
      drum.rotation.y = bridgeYaw;
    }
  }

  // 确定涉水重型条石分水尖桥墩节点（多孔宝带连拱制式！）
  const pierIndices = [];
  for (let i = 8; i <= segCount - 8; i += 8) {
    const p = points[i];
    if (groundAt(p[0], p[2]) < .12) pierIndices.push(i);
  }
  const allArchNodes = [0, ...pierIndices, segCount];

  // 1) 重型条石桥墩（墩顶位于水面上 y=0.85m 起券线）+ 上下游破浪「棱形分水尖」+ 水际青苔箍带
  for (const idx of pierIndices) {
    const p = points[idx];
    const bedY = Math.min(-1.65, groundAt(p[0], p[2]) - .45);
    const topPierY = 1.05;
    const pierH = Math.max(2.2, topPierY - bedY);
    const pierCore = box(group, [bridgeWidth + .48, pierH, 2.35], [p[0], bedY + pierH * .5, p[2]], mats.rock);
    pierCore.rotation.y = bridgeYaw;
    const mossH = Math.max(.85, .55 - bedY * .32);
    const mossBand = box(group, [bridgeWidth + .56, mossH, 2.45], [p[0], .08, p[2]], wfMats.wetMossTimber);
    mossBand.rotation.y = bridgeYaw;
    for (const s of [-1, 1]) {
      const cwX = p[0] + side.x * s * (halfW + .68);
      const cwZ = p[2] + side.z * s * (halfW + .68);
      const cutwater = mesh(group, new THREE.CylinderGeometry(1.02, 1.18, pierH * .95, 3), paleGraniteMat, [cwX, bedY + pierH * .475, cwZ]);
      cutwater.rotation.y = bridgeYaw + (s > 0 ? 0 : Math.PI);
    }
    const cap = box(group, [bridgeWidth + .78, .32, 2.68], [p[0], topPierY + .06, p[2]], paleGraniteMat);
    cap.rotation.y = bridgeYaw;
    colliders.push({ type: 'box', min: [p[0] - 1.6, bedY, p[2] - 1.6], max: [p[0] + 1.6, p[1] - .4, p[2] + 1.6] });
  }

  // 2) 多孔宝带连环圆弧石拱券筒（从 y=0.92 水上起券石墩饱满圆润起拱至孔心桥顶，配连续无接缝撞券实腹石墙！）
  const spPos = [], spUv = [], spIdx = [];
  for (let sIdx = 1; sIdx < allArchNodes.length; sIdx++) {
    const i0 = allArchNodes[sIdx - 1], i1 = allArchNodes[sIdx];
    const spanSteps = i1 - i0;
    const pMid = points[Math.floor((i0 + i1) * .5)];
    const crownIntrados = pMid[1] - .44;
    const springStart = sIdx === 1 ? Math.max(.75, a[1] - .55) : .92;
    const springEnd = sIdx === allArchNodes.length - 1 ? Math.max(.75, b[1] - .55) : .92;

    const intradosAt = (u) => {
      const baseSpring = THREE.MathUtils.lerp(springStart, springEnd, u);
      return baseSpring + Math.sin(u * Math.PI) * Math.max(.65, crownIntrados - baseSpring);
    };

    // 连续左右两侧实腹撞券青石墙（严丝合缝无锯齿！）
    for (const s of [-1, 1]) {
      const offX = side.x * s * (halfW - .06), offZ = side.z * s * (halfW - .06);
      const baseV = spPos.length / 3;
      for (let k = 0; k <= spanSteps; k++) {
        const u = k / spanSteps;
        const pt = points[i0 + k];
        const topY = pt[1] - .16;
        const botY = Math.min(topY - .16, intradosAt(u));
        spPos.push(pt[0] + offX, botY, pt[2] + offZ, pt[0] + offX, topY, pt[2] + offZ);
        spUv.push(u, 0, u, 1);
        if (k > 0) {
          const c0 = baseV + (k - 1) * 2, c1 = baseV + k * 2;
          spIdx.push(c0, c1, c0 + 1, c0 + 1, c1, c1 + 1, c0, c0 + 1, c1, c1, c0 + 1, c1 + 1);
        }
      }
    }

    for (let k = 0; k < spanSteps; k++) {
      const u0 = k / spanSteps, u1 = (k + 1) / spanSteps, um = (u0 + u1) * .5;
      const p = points[i0 + k], q = points[i0 + k + 1];
      const segVec = V(q).sub(V(p));
      const segLen = segVec.length();
      const segNorm = segVec.clone().normalize();
      const deckMidY = .5 * (p[1] + q[1]);
      const mx = .5 * (p[0] + q[0]), mz = .5 * (p[2] + q[2]);

      const intradosY0 = intradosAt(u0);
      const intradosY1 = intradosAt(u1);
      const archVec = new THREE.Vector3(q[0] - p[0], intradosY1 - intradosY0, q[2] - p[2]);
      const archLen = archVec.length();
      const archNorm = archVec.clone().normalize();
      const archMidY = .5 * (intradosY0 + intradosY1);

      // 凸出花岗石锁口拱券筒
      const vault = box(group, [bridgeWidth + .26, .38, archLen + .09], [mx, archMidY + .06, mz], paleGraniteMat);
      vault.rotation.set(-Math.asin(THREE.MathUtils.clamp(archNorm.y, -0.99, 0.99)), Math.atan2(archNorm.x, archNorm.z), 0, 'YXZ');

      const slab = box(group, [bridgeWidth + .24, .34, segLen + .05], [mx, deckMidY - .18, mz], stoneBodyMat);
      slab.rotation.set(-Math.asin(THREE.MathUtils.clamp(segNorm.y, -0.99, 0.99)), Math.atan2(segNorm.x, segNorm.z), 0, 'YXZ');
      if ((i0 + k) % 2 === 0 && Math.abs(um - .5) > .08) {
        const tread = box(group, [bridgeWidth - .28, .08, segLen * .52], [mx, deckMidY + .02, mz], paleGraniteMat);
        tread.rotation.y = bridgeYaw;
      }

      colliders.push({
        type: 'box',
        min: [Math.min(p[0], q[0]) - 2.1, Math.min(p[1], q[1]) - .5, Math.min(p[2], q[2]) - 2.1],
        max: [Math.max(p[0], q[0]) + 2.1, Math.max(p[1], q[1]) + .05, Math.max(p[2], q[2]) + 2.1],
      });

      for (const s of [-1, 1]) {
        const rx0 = p[0] + side.x * s * (halfW - .18), rz0 = p[2] + side.z * s * (halfW - .18);
        const rx1 = q[0] + side.x * s * (halfW - .18), rz1 = q[2] + side.z * s * (halfW - .18);
        const rmx = .5 * (rx0 + rx1), rmz = .5 * (rz0 + rz1);
        const panel = box(group, [.13, .54, segLen * .88], [rmx, deckMidY + .42, rmz], paleGraniteMat);
        panel.rotation.set(-Math.asin(THREE.MathUtils.clamp(segNorm.y, -0.99, 0.99)), Math.atan2(segNorm.x, segNorm.z), 0, 'YXZ');
        beam(group, [rx0, p[1] + .88, rz0], [rx1, q[1] + .88, rz1], .068, stoneBodyMat);
        if ((i0 + k) % 3 === 0) {
          beam(group, [rx1, q[1] - .06, rz1], [rx1, q[1] + 1.06, rz1], .088, paleGraniteMat, 6);
          box(group, [.26, .12, .26], [rx1, q[1] + 1.12, rz1], stoneBodyMat);
        }
      }
      if (Math.abs(um - .5) < .5 / spanSteps) {
        for (const s of [-1, 1]) {
          const kx = mx + side.x * s * (halfW + .18), kz = mz + side.z * s * (halfW + .18);
          const key = box(group, [.34, .48, .44], [kx, archMidY + .10, kz], paleGraniteMat);
          key.rotation.y = bridgeYaw;
        }
      }
    }
  }
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
  spGeo.setAttribute('uv', new THREE.Float32BufferAttribute(spUv, 2));
  spGeo.setIndex(spIdx);
  spGeo.computeVertexNormals();
  mesh(group, spGeo, stoneBodyMat);

  // 3) 桥心重檐飞角「观澜桥亭」
  const crown = points[Math.floor(segCount * .5)];
  const ux = direction.x / span, uz = direction.z / span;
  const pavGroup = new THREE.Group();
  pavGroup.position.set(crown[0], crown[1], crown[2]);
  pavGroup.rotation.y = Math.atan2(ux, uz);
  group.add(pavGroup);
  for (const px of [-2.05, 2.05]) {
    for (const pz of [-2.35, 2.35]) {
      beam(pavGroup, [px, -.05, pz], [px, 3.25, pz], .125, vermilionMat, 8);
      box(pavGroup, [.34, .16, .34], [px, .06, pz], paleGraniteMat);
    }
    box(pavGroup, [.34, .12, 4.4], [px, .46, 0], vermilionMat);
    box(pavGroup, [.09, .30, 4.4], [px + Math.sign(px) * .15, .76, 0], vermilionMat);
    box(pavGroup, [.18, .22, 4.8], [px, 3.12, 0], vermilionMat);
  }
  for (const pz of [-2.35, 2.35]) {
    box(pavGroup, [4.3, .22, .18], [0, 3.12, pz], vermilionMat);
  }
  roof(pavGroup, 6.2, 6.8, 1.48, [0, 3.24, 0], mats);
  box(pavGroup, [2.75, .78, 3.05], [0, 3.92, 0], vermilionMat);
  roof(pavGroup, 4.1, 4.5, 1.38, [0, 4.28, 0], mats);

  addSwanNeckDockLantern(group, a[0] + side.x * (halfW + .15), a[1], a[2] + side.z * (halfW + .15), side.x, side.z, mats, false);
  addSwanNeckDockLantern(group, b[0] - side.x * (halfW + .15), b[1], b[2] - side.z * (halfW + .15), -side.x, -side.z, mats, false);
  group.name = 'lake-crossing-baodai-pavilion-bridge';
  group.userData.bridgeStyle = 'baodai-multi-arch-pavilion';
  return { group, entrances: [a, b], samples: points, span, bridgeStyle: 'baodai-multi-arch-pavilion' };
}

// Preserve the scroll's seeded positions and two random draws per tree.
// District poses are resolved once all parent groups have been positioned.
export function pine(parent,x,y,z,size,mats,branches){
  const age=Math.abs(Math.sin(x*127.1+z*311.7)*43758.5453)%1;
  const shape=Math.abs(Math.sin(x*269.5+z*183.3)*29431.7123)%1;
  const form=age<.2?0:age<.38?1:age<.6?2:age<.82?3:4;
  const base=[.52,1.18,.94,1.02,.86][form];
  const spread=[.24,.34,.30,.32,.34][form];
  const scale=size*(base+shape*spread);
  const anchor=new THREE.Object3D();
  anchor.name='pine';
  anchor.position.set(x,y,z);
  const yaw=random()*TAU,bend=random()-.5;
  anchor.rotation.y=yaw+(form===4&&bend<0?Math.PI:0);
  anchor.scale.set(scale*(1+bend*.242),scale,scale*(1-bend*.219));
  anchor.userData.pineForm=form;
  anchor.userData.pineTone=new THREE.Color(.829+shape*.206,.838+age*.239,.772+shape*.296);
  parent.add(anchor);
  branches.push(anchor);
}

export function scrollScenes(root, mats, boatMaterials, groundAt, colliders, buildings, roads, boats, monasteryStreamPoints = []) {
  const foundations = [], paths = [], dynamic = [];
  function terrace(x, z, width, depth) {
    const footprint = [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]].map(([dx, dz]) => [x + dx, z + dz]);
    const heights = [];
    for (let row = 0; row <= 8; row++) for (let column = 0; column <= 8; column++) heights.push(groundAt(x + (column / 8 - .5) * width, z + (row / 8 - .5) * depth));
    if (Math.min(...heights) < .5) throw new Error('亭阁基座必须完整连接岸面');
    const top = Math.max(...heights) + .16, bottom = Math.min(...heights) - .2;
    const foundation = box(root, [width, top - bottom, depth], [x, (top + bottom) / 2, z], mats.rock);
    colliders.push({ type: 'box', min: [x - width / 2, bottom, z - depth / 2], max: [x + width / 2, top, z + depth / 2] });
    groundAt.addPavedZone?.(x - width / 2, x + width / 2, z - depth / 2, z + depth / 2);
    foundations.push({ mesh: foundation, footprint, top, bottom });
    return top;
  }
  function path(points, width = 2.1) {
    const samples = [];
    for (let segment = 1; segment < points.length; segment++) {
      const a = points[segment - 1], b = points[segment], count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .3);
      for (let i = 0; i < count; i++) {
        const t = i / count, x = THREE.MathUtils.lerp(a[0], b[0], t), z = THREE.MathUtils.lerp(a[1], b[1], t), height = groundAt(x, z);
        if (height < .4) throw new Error('通往亭阁的道路必须连接干燥地面');
        samples.push([x, height + .08, z]);
      }
    }
    const end = points.at(-1);
    samples.push([end[0], groundAt(...end) + .08, end[1]]);
    const roadMesh = ribbon(root, samples, width, mats.dirtRoad ?? mats.sand,groundAt);
    roads.push({ mesh: roadMesh, samples, width });
    paths.push({ mesh: roadMesh, samples, width });
    groundAt.collisionGuard?.syncRoads();
    return samples;
  }

  const mill = house(root, 599, 167.5, 1.5, mats, colliders, groundAt);
  mill.group.name = 'river-watermill';
  buildings.push(mill);
  path(MILL_APPROACH);
  const millPorch = box(root, [6.4, .22, 10.4], [599, mill.baseY - .11, 159.5], mats.woodLight);
  colliders.push({ type: 'box', min: [595.8, mill.baseY - .22, 154.3], max: [602.2, mill.baseY, 164.7] });
  for (const x of [596.2, 601.8]) for (const z of [154.7, 159, 164]) beam(root, [x, groundAt(x, z) - .25, z], [x, mill.baseY, z], .13, mats.darkWood);
  beam(root, [599, 2.65, 154], [608.4, 2.65, 154], .16, mats.darkWood);
  const wheel = new THREE.Group();
  wheel.name = 'turning-watermill-wheel';
  wheel.position.set(607, 2.65, 154);
  root.add(wheel);
  dynamic.push(wheel);
  if (groundAt(607, 154) > -.08) throw new Error('水磨轮下方必须有江水');
  for (const x of [-.48, .48]) {
    const rim = mesh(wheel, new THREE.TorusGeometry(2.72, .12, 7, 40), mats.darkWood, [x, 0, 0]);
    rim.rotation.y = Math.PI / 2;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; beam(wheel, [x, 0, 0], [x, Math.sin(a) * 2.72, Math.cos(a) * 2.72], .085, mats.wood); }
  }
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * TAU, paddle = box(wheel, [1.15, .16, .8], [0, Math.sin(a) * 2.72, Math.cos(a) * 2.72], mats.woodLight);
    paddle.rotation.x = -a;
  }
  consolidate(wheel);

  const pavilionBase = terrace(620, 177, 13, 11);
  const riverPavilion = pavilion(root, 620, 177, 1.15, mats, colliders, () => pavilionBase);
  riverPavilion.name = 'river-view-pavilion';
  groundAt.collisionGuard?.registerObstacle({
    x: 620,
    z: 177,
    width: 9.2 * 1.15,
    depth: 8.2 * 1.15,
    yaw: 0,
    kind: 'pavilion',
    ref: riverPavilion,
  });
  path([[603.8, 171.6], [610, 177], [613.2, 177]]);
  path([[626.8, 177], [632, 177]]);
  const wfMats = getWaterfrontPropMaterials(mats);
  const ferrySamples = Array.from({ length: 24 }, (_, i) => {
    const t = i / 23;
    return [THREE.MathUtils.lerp(632, 665, t), THREE.MathUtils.lerp(groundAt(632, 177) + .12, 2.05, t), 177];
  });
  const ferryDeck = ribbon(root, ferrySamples, 3.2, mats.woodLight);
  ferryDeck.name = 'eastern-ferry-pier';
  for (let i = 1; i < ferrySamples.length; i++) {
    const a = ferrySamples[i - 1], b = ferrySamples[i], center = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .12, 177];
    const plank = box(root, [b[0] - a[0] - .03, .22, 3.26 + ((i % 3) - 1) * .08], center, i % 2 ? mats.wood : (mats.timber ?? mats.wood));
    plank.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
    colliders.push({ type: 'box', min: [a[0], Math.min(a[1], b[1]) - .24, 175.4], max: [b[0], Math.max(a[1], b[1]), 178.6] });
    for (const zWale of [175.48, 178.52]) {
      beam(root, [a[0], a[1] - .26, zWale], [b[0], b[1] - .26, zWale], .075, mats.darkWood, 6);
    }
    if (i % 4 === 0) {
      const inWater = groundAt(b[0], 177) < .15;
      for (const z of [175.65, 178.35]) {
        beam(root, [b[0], groundAt(b[0], z) - .35, z], [b[0], b[1] + .8, z], .15, mats.darkWood);
        if (inWater) beam(root, [b[0], -.42, z], [b[0], .38, z], .172, wfMats.wetMossTimber, 8);
      }
      if (inWater) {
        beam(root, [b[0], .22, 175.68], [b[0], b[1] - .26, 178.32], .055, mats.wood, 5);
        beam(root, [b[0], .22, 178.32], [b[0], b[1] - .26, 175.68], .055, mats.wood, 5);
      }
    }
  }
  addRopeWrappedBollard(root, 664.2, -.55, 2.86, 178.42, .15, mats);
  addRopeWrappedBollard(root, 664.2, -.55, 2.82, 175.58, .15, mats);
  const ferryBoat = createBoat(boatMaterials, { canopy: true, action: 'idle' });
  ferryBoat.position.set(665, .25, 183);
  ferryBoat.rotation.y = Math.PI / 2;
  ferryBoat.scale.setScalar(1.2);
  ferryBoat.name = 'ferry-moored-boat';
  if (groundAt(665, 183) > -.08) throw new Error('渡口船只必须停在水面');
  Object.assign(ferryBoat.userData, { origin: ferryBoat.position.clone(), phase: 1.8, speed: 0 });
  root.add(ferryBoat);
  boats.push(ferryBoat);
  beam(root, [663, 2.6, 178.4], [665, 1.1, 181], .025, mats.darkWood);
  addCatenaryRope(root, [664.2, 2.52, 178.42], [665, 1.08, 181.1], .28, .024, wfMats.hempRope, 8);
  addWickerFishTrap(root, 661.4, 2.26, 175.95, .42, 0, .95, mats);
  addReedBundleProp(root, 658.4, 2.03, 178.02, -.35, .92, mats);
  addSwanNeckDockLantern(root, 663.6, 2.04, 175.65, .6, -.8, mats, true);

  const monasteryBase = terrace(1090, -236, 18, 15), monastery = new THREE.Group();
  monastery.name = 'mountain-side-monastery';
  monastery.position.set(1090, monasteryBase, -236);
  root.add(monastery);
  box(monastery, [15, .35, 11], [0, .175, 0], mats.rock);
  box(monastery, [12, 4.9, 8], [0, 2.7, 0], mats.wall);
  for (const x of [-6.5, 6.5]) for (const z of [-4.7, 4.7]) beam(monastery, [x, .35, z], [x, 5.5, z], .2, mats.darkWood);
  roof(monastery, 19, 15, 2.8, [0, 5.2, 0], mats);
  box(monastery, [8, 3.2, 6], [0, 8.3, 0], mats.wall);
  roof(monastery, 12, 10, 3, [0, 9.9, 0], mats);
  for (const x of [-4, 0, 4]) {
    box(monastery, [1.2, 2, .08], [x, 2.1, 4.05], mats.darkWood);
    box(monastery, [1.6, .09, .1], [x, 2.1, 4.12], mats.woodLight);
  }
  for (const x of [-2.5, 2.5]) box(monastery, [1.4, 1.6, .1], [x, 8.3, 3.06], mats.darkWood);
  colliders.push({ type: 'box', min: [1082.5, monasteryBase, -241.5], max: [1097.5, monasteryBase + 13, -230.5] });
  const mountainPath = path([[1104, -172], [1116, -190], [1112, -208], [1090, -223.5]], 2.1);
  for (let i = 1; i < mountainPath.length; i += 2) {
    const a = mountainPath[i - 1], b = mountainPath[i], height = Math.max(a[1], b[1]);
    const step = box(root, [2.1, .16, .6], [b[0], height + .02, b[2]], mats.rock);
    step.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]);
  }
  const entryStairs = [], entranceHeight = mountainPath.at(-1)[1], entranceEnd = monasteryBase - .01;
  function entranceStep(startZ, endZ, top) {
    const width = 3, depth = startZ - endZ, centerZ = (startZ + endZ) / 2, heights = [];
    for (let row = 0; row <= 4; row++) for (let column = 0; column <= 8; column++) heights.push(groundAt(1090 + (column / 8 - .5) * width, THREE.MathUtils.lerp(startZ, endZ, row / 4)));
    const bottom = Math.min(...heights) - .12;
    const safeTop = Math.max(top, Math.max(...heights) + .04);
    box(root, [width, safeTop - bottom, depth + .006], [1090, (safeTop + bottom) / 2, centerZ], mats.rock);
    colliders.push({ type: 'box', min: [1088.5, bottom, endZ - .003], max: [1091.5, safeTop, startZ + .003] });
    entryStairs.push({ startZ, endZ, top: safeTop, bottom, width });
  }
  const entranceCount = Math.max(4, Math.ceil(Math.abs(entranceEnd - entranceHeight) / .22));
  for (let i = 0; i < entranceCount; i++) {
    entranceStep(
      THREE.MathUtils.lerp(-223.5, -228.52, i / entranceCount),
      THREE.MathUtils.lerp(-223.5, -228.52, (i + 1) / entranceCount),
      THREE.MathUtils.lerp(entranceHeight, entranceEnd, (i + 1) / entranceCount),
    );
  }
  entranceStep(-229.7, -230.11, monasteryBase + .17);
  entranceStep(-230.11, -230.52, monasteryBase + .34);

  let cascadePath = monasteryStreamPoints.length >= 6
    ? monasteryStreamPoints.map(([x, y, z], idx, arr) => [x, idx === arr.length - 1 ? .005 : Math.max(.02, groundAt(x, z) + .2), z])
    : null;
  if (!cascadePath) {
    for (const start of [[1196, -375], [1205, -295], [1195, -295], [1165, -310], [1140, -315], [1225, -255]]) {
      const points = [[start[0], groundAt(...start) + .2, start[1]]];
      if (points[0][1] < 45) continue;
      for (let i = 0; i < 420; i++) {
        const previous = points.at(-1);
        let next = null;
        for (let sample = 0; sample < 24; sample++) {
          const angle = -Math.PI * .75 + sample / 23 * Math.PI * 1.5, x = previous[0] + Math.sin(angle) * 1.5, z = previous[2] + Math.cos(angle) * 1.5, height = groundAt(x, z) + .2;
          const draining = height < previous[1] - .003 || (previous[1] < .35 && height <= previous[1] + 1e-5);
          if (draining && (!next || height < next[1] - 1e-6 || (Math.abs(height - next[1]) < 1e-6 && z > next[2]))) next = [x, height, z];
        }
        if (!next) break;
        points.push(next);
        if (groundAt(next[0], next[2]) < -.08) { next[1] = .005; cascadePath = points; break; }
      }
      if (cascadePath) break;
    }
  }
  if (!cascadePath) throw new Error('山间瀑布必须连续流向江面');
  if (groundAt.waterfallStreams) groundAt.waterfallStreams.push({ points: cascadePath, halfWidth: 5.5 });
  const eastCascade = createWaterfallCascade({ points: cascadePath, width: 2.85, colorTop: 0x8fb8c6, colorBottom: 0xe8f3ec });
  eastCascade.mesh.name = 'eastern-mountain-cascade';
  root.add(eastCascade.mesh);
  dynamic.push(eastCascade.mesh);
  buildRockyStreamBanks(root, cascadePath, mats, groundAt, { halfWidth: 1.78, seed: 77 });
  const mouth = cascadePath.at(-1);
  const eastSplash = createWaterfallSplash({ x: mouth[0], y: .04, z: mouth[2], radius: 1.55, seed: 77 });
  root.add(eastSplash.group);
  dynamic.push(eastSplash.group);
  return {
    foundations, paths, dynamic,
    mill: { building: mill, porch: millPorch, wheel },
    pavilion: riverPavilion,
    ferry: { deck: ferryDeck, samples: ferrySamples, boat: ferryBoat },
    monastery: { group: monastery, base: monasteryBase, path: mountainPath, entryStairs },
    cascade: { mesh: eastCascade.mesh, path: cascadePath },
    update(dt, time = 0) {
      if (dt > 0) {
        wheel.rotation.x -= dt * .28;
        eastCascade.update(dt);
        eastSplash.update(dt, time);
      }
    },
  };
}

// 宋式青竹弯筏（微翘竹排首尾 + 横档竹篾绑扎 + 竹鱼篓）
export function buildBambooRaftMesh(mats) {
  const raft = new THREE.Group();
  raft.name = 'river-raft';
  const bambooMat = standard(0x7c8f52, { roughness: .82 });
  const ropeMat = standard(0x5b4a31, { roughness: .92 });
  for (let idx = 0; idx < 6; idx++) {
    const zOff = (idx - 2.5) * .28;
    const pts = [
      new THREE.Vector3(-2.15, .14, zOff),
      new THREE.Vector3(-1.1, .06, zOff),
      new THREE.Vector3(.2, .05, zOff),
      new THREE.Vector3(1.35, .09, zOff),
      new THREE.Vector3(2.25, .28, zOff),
    ];
    const culm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, .072, 7, false), bambooMat);
    culm.castShadow = true;
    culm.receiveShadow = true;
    raft.add(culm);
  }
  for (const xBar of [-1.35, -.35, .75, 1.65]) {
    const yBar = xBar > 1.2 ? .15 : .09;
    beam(raft, [xBar, yBar, -.82], [xBar, yBar, .82], .042, ropeMat, 6);
  }
  // 鼓腹收颈竹编鱼篓 + 竹箍圈口
  const creelProfile = [
    new THREE.Vector2(.01, 0),
    new THREE.Vector2(.15, .01),
    new THREE.Vector2(.24, .11),
    new THREE.Vector2(.23, .22),
    new THREE.Vector2(.14, .31),
    new THREE.Vector2(.16, .35),
  ];
  const creel = new THREE.Mesh(new THREE.LatheGeometry(creelProfile, 16), mats.woodLight);
  creel.position.set(-.12, .12, .22);
  creel.castShadow = true;
  raft.add(creel);
  const creelRim = new THREE.Mesh(new THREE.TorusGeometry(.155, .016, 6, 16), ropeMat);
  creelRim.rotation.x = Math.PI / 2;
  creelRim.position.set(-.12, .465, .22);
  raft.add(creelRim);
  const creelMouth = new THREE.Mesh(new THREE.CircleGeometry(.14, 14), mats.darkWood);
  creelMouth.rotation.x = -Math.PI / 2;
  creelMouth.position.set(-.12, .455, .22);
  raft.add(creelMouth);
  return raft;
}
