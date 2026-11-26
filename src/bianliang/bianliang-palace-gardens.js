import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  addOpenCarvedDoors,
  furnishFanlouWineHall,
  furnishDaoistSanqingHall,
  furnishTianwangOrLingguanHall,
  furnishRearSanctumHall,
} from '../song-interiors.js';
import { pushLocalObbCollider } from '../landmarks/song-landmark-materials.js';
import { computeYamenEnterableEntry } from '../song-interior-guide.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  addSongGuardianLionPair,
  addSongDrumStonePair,
  buildAncientGnarledGinkgo,
  buildSongCurvedOctagonalPagoda,
  addDougongBracketRow,
  buildSongSteppedApproach,
  buildSongGrandTower,
  buildSongArchedSkybridge,
  addCraggyCliffBoulders,
  resetStairAuditLog,
  registerWalkableRamp,
  registerWalkablePlatform,
  finalizeWalkableArchitectureSurfaces,
  sampleWalkableArchitectureY,
} from '../song-architecture-kit.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
  buildSongWallParapets,
  buildSongRampartTower,
} from '../song-city-wall-kit.js';
import {
  createSongPlaqueTexture,
  buildSongBellOrDrumTower,
  buildSongConfucianTemple,
  buildSongYamenCompound,
  buildSongPleasurePavilion,
  buildSongWasheTheater,
  buildUrbanAristocratMansion,
} from '../song-city-landmarks.js';
import { createOctagonalCurvedRoofGeometry } from '../song-pagoda.js';
import { buildSongFigure, buildAnimatedSongWalker } from '../song-creatures.js';
import { createBoatMaterials, createBoat } from '../boat.js';
import { createBoatSailTSLMaterial } from '../tsl/terrain-foliage-node.js';
import { createBianliangLivingCrowd } from '../bianliang-living-crowd.js';
import { createBianliangTrafficGraph } from '../bianliang-traffic-graph.js';
import { createRoadCorridorGuard } from '../road-corridor-guard.js';
import { createBianliangAtmosphereFX } from '../bianliang-atmosphere-fx.js';
import {
  BIANLIANG_SPEC,
  createBianliangGroundAt,
  createBianliangBridgeSpecs,
} from '../bianliang-terrain-water.js';
import {
  getRealisticSurfaceTextures,
  createRealisticSongWaterMaterial,
  buildRealisticSongTreeGroup,
  createImperialLotusDrifts,
} from '../bianliang-realism-kit.js';
import { getGlobalWindState } from '../wind-field.js';
import { SONG_BUILDING_BY_ID, createSongBuildingInstancer } from '../song-building-assets.js';
import {
  createSeededRng,
  consolidateGroupByMaterial,
  bakePrototypeParts,
  createLightweightSongRoofGeo,
  createBianliangBuildPrimitives,
} from './bianliang-static-merge.js';

export function buildBianliangPalaceAndGardens(ctx) {
  const {
    previewMode, rng, root, staticGroup, instancedGroup, dynamicGroup, groundAt, roadCorridorGuard, colliders, buildings, groundChecks, gateControllers, archTex, km, wallKitMats, songPalaceTile, songEmeraldGlaze, songPalaceWallBrick, songPalaceWallBrickDark, songPalaceTimber, songPalaceDougong, songPalaceWallWarm, songStonePave, songRoadFlagstone, songYuDaoStone, songRainbowTimber, songStrawAwning, songBannerCyan, songBannerRed, songBannerOchre, gateDoorCrimsonMat, gateIronStrapMat, gateBronzeStudMat, peonyCrimsonMat, peonyPinkMat, peonyGoldMat, gardenLoamMat, gardenShrubMat, ironPagodaGlaze, ironPagodaTrim, ironPagodaRoof, nightLanternRed, nightLanternGold, nightWindowGlow, mats, addBox, addCyl, addBeam, addMountedLantern, addSongBronzeCauldron, roofBuilder, addOrganicSongTree, pineBuilder, majorAvenuesX, majorAvenuesZ, ditchWaterMat, ditchBedMat,
    plaqueTextures, makePlaqueMat, buildCityGate,
  } = ctx;
  // =========================================================================
  // 4. 北宋大内宫殿群（双轴线 + “工”字型大庆殿/文德殿 + 多层青白石须弥座四面护栏 + 水运仪象台 + 盛景后苑！）
  //    建筑色系严守《大庆殿示意》：青灰瓦 + 青碧翠绿琉璃脊剪边 + 沉稳土朱柱枋 + 碾玉青绿斗拱 + 青白石台基！
  // =========================================================================
  function buildSongImperialHall({ x, z, width, depth, terraceH = 4.6, tiers = 3, wallH = 9.0, doubleEave = true, tileMat = songPalaceTile, ridgeMat = songEmeraldGlaze, yaw = 0, baseY = BIANLIANG_SPEC.palaceGroundY }) {
    const g0 = baseY;
    const g = new THREE.Group();
    g.position.set(x, g0, z);
    g.rotation.y = yaw;
    staticGroup.add(g);

    const effTiers = Math.max(2, tiers);
    const compactSide = !doubleEave && width <= 56;
    const topMargin = effTiers >= 3 ? (width >= 70 ? 5.2 : 4.2) : (compactSide ? 2.8 : 3.8);
    const tierStep = effTiers >= 3 ? (width >= 70 ? 3.0 : 2.4) : (compactSide ? 1.8 : 2.2);
    const th = terraceH / effTiers;
    const useTripleDanbi = effTiers >= 3 || width >= 54;
    const totalStairW = useTripleDanbi ? Math.min(22.0, width * 0.30) : Math.min(10.5, width * 0.34);
    const stairGapHalf = totalStairW * 0.5 + 0.45;
    const postStep = width >= 66 ? 4.4 : 3.8;

    const addStoneBalustradeSeg = (xA, zA, xB, zB, yTop, outX = 0, outZ = 0, withChishou = false) => {
      const dx = xB - xA, dz = zB - zA;
      const len = Math.hypot(dx, dz);
      if (len < 0.8) return;
      const alongX = Math.abs(dx) >= Math.abs(dz);
      const mx = (xA + xB) * 0.5, mz = (zA + zB) * 0.5;
      if (alongX) {
        addBox(g, [len, 0.22, 0.36], [mx, yTop + 0.11, mz], km.marbleWarm);
        addBox(g, [len, 0.68, 0.18], [mx, yTop + 0.56, mz], km.marbleLight, null, 2.2);
        addBox(g, [len + 0.12, 0.15, 0.30], [mx, yTop + 0.98, mz], songYuDaoStone);
      } else {
        addBox(g, [0.36, 0.22, len], [mx, yTop + 0.11, mz], km.marbleWarm);
        addBox(g, [0.18, 0.68, len], [mx, yTop + 0.56, mz], km.marbleLight, null, 2.2);
        addBox(g, [0.30, 0.15, len + 0.12], [mx, yTop + 0.98, mz], songYuDaoStone);
      }
      const spans = Math.max(1, Math.round(len / postStep));
      for (let i = 0; i <= spans; i++) {
        const f = i / spans;
        const px = xA + dx * f, pz = zA + dz * f;
        addBox(g, [0.32, 1.24, 0.32], [px, yTop + 0.62, pz], km.marbleLight);
        addBox(g, [0.40, 0.16, 0.40], [px, yTop + 1.28, pz], songYuDaoStone);
        addBox(g, [0.24, 0.18, 0.24], [px, yTop + 1.44, pz], songYuDaoStone);
        if (withChishou && (i === 0 || i === spans || i % 3 === 0)) {
          addBox(g, [outX !== 0 ? 0.68 : 0.24, 0.20, outZ !== 0 ? 0.68 : 0.24], [px + outX * 0.48, yTop - 0.14, pz + outZ * 0.48], km.marbleLight);
        }
      }
    };

    const bottomMargin = topMargin + (effTiers - 1) * tierStep;
    const bottomW = width + bottomMargin * 2;
    const bottomD = depth + bottomMargin * 2;
    const topD = depth + topMargin * 2;

    for (let t = 0; t < effTiers; t++) {
      const tiersFromTop = (effTiers - 1) - t;
      const margin = topMargin + tiersFromTop * tierStep;
      const wT = width + margin * 2;
      const dT = depth + margin * 2;
      const yBot = t * th;
      const yTop = (t + 1) * th;
      const sink = t === 0 ? 2.2 : 0.55;
      const waistH = Math.max(0.45, th - 0.58);

      addBox(g, [wT + 0.42, 0.34 + sink, dT + 0.42], [0, yBot + (0.34 - sink) * 0.5, 0], km.marbleLight, null, 4.4);
      addBox(g, [wT - 0.54, waistH, dT - 0.54], [0, yBot + 0.32 + waistH * 0.5, 0], km.marbleWarm, null, 4.4);
      addBox(g, [wT + 0.56, 0.34, dT + 0.56], [0, yTop - 0.17, 0], songYuDaoStone, null, 4.4);
      registerWalkablePlatform(g, { x: 0, z: 0, width: wT + 0.4, depth: dT + 0.4, topY: yTop + 0.02 });

      const hx = wT * 0.5 - 0.42;
      const hz = dT * 0.5 - 0.42;
      const chishou = effTiers >= 3;
      for (const sz of [-1, 1]) {
        const rz = sz * hz;
        if (hx - stairGapHalf > 1.2) {
          addStoneBalustradeSeg(-hx, rz, -stairGapHalf, rz, yTop, 0, sz, chishou);
          addStoneBalustradeSeg(stairGapHalf, rz, hx, rz, yTop, 0, sz, chishou);
        }
      }
      for (const sx of [-1, 1]) {
        addStoneBalustradeSeg(sx * hx, -hz, sx * hx, hz, yTop, sx, 0, chishou);
      }
    }
    groundChecks.push({ name: 'imperial-palace-hall', x, z, baseY: g0 - 2.2 });

    // 前后三出陛丹陛御路踏道（阶梯暗托严收于斜坡之下，零凸穿！）
    const stairStartZ = topD * 0.5 - 0.3;
    const stairEndZ = bottomD * 0.5 + (effTiers >= 3 ? 6.4 : (compactSide ? 3.4 : 4.8));
    const stairSteps = effTiers >= 3 ? 16 : 10;
    for (const dirZ of [1, -1]) {
      if (useTripleDanbi) {
        const danbiW = totalStairW * 0.34;
        const sideStairW = (totalStairW - danbiW - 1.4) * 0.5;
        const sideOffsetX = danbiW * 0.5 + 0.7 + sideStairW * 0.5;
        for (const sx of [-1, 1]) {
          buildSongSteppedApproach(g, {
            x: sx * sideOffsetX, zStart: dirZ * stairStartZ, yStart: terraceH,
            zEnd: dirZ * stairEndZ, yEnd: 0.02, width: sideStairW, stepCount: stairSteps,
            withSpiritWay: false, stepMat: songYuDaoStone, railMat: km.marbleLight,
          });
        }
        const run = stairEndZ - stairStartZ;
        const diagLen = Math.hypot(run, terraceH);
        const slopePitch = dirZ * Math.atan2(terraceH, run);
        const midZ = dirZ * (stairStartZ + stairEndZ) * 0.5;
        const midY = terraceH * 0.5;
        for (let wi = 0; wi < 4; wi++) {
          const yTopW = terraceH * ((wi + 0.72) / 4) - 0.22;
          if (yTopW <= 0.12) continue;
          const zReach = run * Math.max(0.14, 1 - (wi + 0.92) / 4);
          addBox(g, [danbiW + 0.16, yTopW, zReach], [0, yTopW * 0.5, dirZ * (stairStartZ + zReach * 0.5)], km.marbleWarm, null, 4.0);
        }
        addBox(g, [danbiW, 0.38, diagLen], [0, midY + 0.02, midZ], songYuDaoStone, [slopePitch, 0, 0], 3.2);
        addBox(g, [danbiW - 0.95, 0.12, diagLen - 0.7], [0, midY + 0.22, midZ], km.marbleWarm, [slopePitch, 0, 0], 2.4);
        registerWalkableRamp(g, {
          x: 0,
          width: danbiW,
          zStart: dirZ * stairStartZ,
          zEnd: dirZ * stairEndZ,
          yStart: terraceH + 0.20,
          yEnd: 0.22,
          stepPad: 0.02,
        });
        for (const sx of [-1, 1]) {
          addBox(g, [0.42, 0.72, diagLen + 0.24], [sx * (danbiW * 0.5 + 0.22), midY + 0.34, midZ], km.marbleLight, [slopePitch, 0, 0]);
        }
      } else {
        buildSongSteppedApproach(g, {
          x: 0, zStart: dirZ * stairStartZ, yStart: terraceH,
          zEnd: dirZ * stairEndZ, yEnd: 0.02, width: totalStairW, stepCount: stairSteps,
          stepMat: songYuDaoStone, railMat: km.marbleLight,
        });
      }
    }

    // 宋式殿身：素白粉墙内芯 + 沉稳土朱下槛裙墙与圆柱 + 碾玉青绿彩画阑额斗拱 + 1:1 比例宋式直棂花窗！
    const coreW = width - 3.6;
    const coreD = depth - 3.6;
    addBox(g, [coreW, wallH, coreD], [0, terraceH + wallH * 0.5, 0], songPalaceWallWarm, null, 6.0);
    const dadoH = Math.min(2.0, wallH * 0.23);
    const winH1 = wallH * 0.54;
    const winY1 = terraceH + dadoH + winH1 * 0.5 + 0.14;
    const winW1 = Math.max(4.0, coreW - 2.6);
    const winD1 = Math.max(4.0, coreD - 2.6);
    addBox(g, [coreW + 0.28, dadoH, coreD + 0.28], [0, terraceH + dadoH * 0.5, 0], songPalaceTimber, null, 4.0);
    addBox(g, [coreW + 0.38, 0.24, coreD + 0.38], [0, terraceH + dadoH + 0.08, 0], songPalaceDougong, null, 4.0);
    addBox(g, [coreW + 0.42, 0.46, coreD + 0.42], [0, terraceH + wallH - 0.35, 0], songPalaceDougong, null, 4.0);
    for (const sz of [-1, 1]) addBox(g, [winW1, winH1, 0.22], [0, winY1, sz * (coreD * 0.5 + 0.12)], nightWindowGlow, null, [2.4, 2.8]);
    for (const sx of [-1, 1]) addBox(g, [0.22, winH1, winD1], [sx * (coreW * 0.5 + 0.12), winY1, 0], nightWindowGlow, null, [2.4, 2.8]);

    const colsX = Math.max(4, Math.min(12, Math.round(width / 7.2)));
    for (let i = 0; i <= colsX; i++) {
      const cx = -width * 0.48 + (i / colsX) * width * 0.96;
      for (const sz of [-depth * 0.48, depth * 0.48]) {
        addCyl(g, 0.46, 0.52, wallH, [cx, terraceH + wallH * 0.5, sz], songPalaceTimber, 8);
        addBox(g, [1.35, 0.46, 1.35], [cx, terraceH + 0.23, sz], km.marbleLight);
      }
      if (Math.abs(cx) <= winW1 * 0.5 + 0.2) {
        for (const sz of [-1, 1]) addBox(g, [0.34, winH1 + 0.24, 0.34], [cx, winY1, sz * (coreD * 0.5 + 0.16)], songPalaceTimber);
      }
    }
    const colsZ = Math.max(2, Math.min(7, Math.round(depth / 7.2)));
    for (let j = 0; j <= colsZ; j++) {
      const cz = -winD1 * 0.5 + (j / colsZ) * winD1;
      for (const sx of [-1, 1]) addBox(g, [0.34, winH1 + 0.24, 0.34], [sx * (coreW * 0.5 + 0.16), winY1, cz], songPalaceTimber);
    }
    addDougongBracketRow(g, { width, depth, y: terraceH + wallH - 0.22, countX: Math.max(6, colsX + 2), countZ: Math.max(4, colsZ + 2), scale: 1.25, mat: songPalaceDougong });

    if (doubleEave) {
      roofBuilder(g, width + 10.5, depth + 9.5, 5.8, [0, terraceH + wallH - 0.2, 0], mats, tileMat, ridgeMat);
      const uW = width * 0.78, uD = depth * 0.72, uH = 5.0, uY = terraceH + wallH + 4.9;
      addBox(g, [uW, uH, uD], [0, uY, 0], songPalaceWallWarm, null, 6.0);
      addBox(g, [uW + 0.36, 0.44, uD + 0.36], [0, uY + uH * 0.5 - 0.22, 0], songPalaceDougong);
      const uWinW = Math.max(4.0, uW - 2.4), uWinD = Math.max(4.0, uD - 2.4), uWinH = 2.55, uWinY = uY + 0.1;
      for (const sz of [-1, 1]) addBox(g, [uWinW, uWinH, 0.20], [0, uWinY, sz * (uD * 0.5 + 0.12)], nightWindowGlow, null, [2.2, 2.4]);
      for (const sx of [-1, 1]) addBox(g, [0.20, uWinH, uWinD], [sx * (uW * 0.5 + 0.12), uWinY, 0], nightWindowGlow, null, [2.2, 2.4]);
      const uBaysX = Math.max(3, Math.min(10, Math.round(uWinW / 5.4)));
      for (let i = 0; i <= uBaysX; i++) {
        const bx = -uWinW * 0.5 + (i / uBaysX) * uWinW;
        for (const sz of [-1, 1]) addBox(g, [0.28, uWinH + 0.2, 0.28], [bx, uWinY, sz * (uD * 0.5 + 0.16)], songPalaceTimber);
      }
      addDougongBracketRow(g, { width: uW, depth: uD, y: terraceH + wallH + 7.2, countX: Math.max(5, uBaysX + 1), countZ: 4, scale: 1.15, mat: songPalaceDougong });
      roofBuilder(g, width * 0.88 + 7.5, depth * 0.84 + 7.5, 8.8, [0, terraceH + wallH + 7.0, 0], mats, tileMat, ridgeMat);
      // 宋式青碧翠绿琉璃正脊 + 鎏金螭吻脊饰（非全顶大黄！）
      addBox(g, [width * 0.54, 0.95, 0.68], [0, terraceH + wallH + 15.85, 0], songEmeraldGlaze);
    } else {
      roofBuilder(g, width + 7.5, depth + 7.5, 6.4, [0, terraceH + wallH - 0.15, 0], mats, tileMat, ridgeMat);
    }

    // 1) 台基实体石墩碰撞（高度止于 g0 + terraceH - 0.28，严防从大殿月台侧壁或台底钻入穿模，同时绝不阻挡御阶登临与台面环行！）
    const totalH = terraceH + wallH + (doubleEave ? 17.5 : 7.5);
    const hwPlinth = (width + 2.8) * 0.5, hdPlinth = (depth + 2.8) * 0.5;
    if (terraceH >= 0.55) {
      colliders.push({
        type: 'box',
        min: [x - (yaw ? hdPlinth : hwPlinth), g0 - 0.65, z - (yaw ? hwPlinth : hdPlinth)],
        max: [x + (yaw ? hdPlinth : hwPlinth), g0 + terraceH - 0.28, z + (yaw ? hwPlinth : hdPlinth)],
      });
    }
    // 2) 殿身实墙碰撞严格收束于大殿核心墙体 coreW×coreD（留空外围三层青白石月台与丹陛踏道，主角可沿御阶顺步登殿环行！）
    const hwCore = (coreW + 0.4) * 0.5, hdCore = (coreD + 0.4) * 0.5;
    colliders.push({
      type: 'box',
      min: [x - (yaw ? hdCore : hwCore), g0 + terraceH - 0.15, z - (yaw ? hwCore : hdCore)],
      max: [x + (yaw ? hdCore : hwCore), g0 + totalH, z + (yaw ? hwCore : hdCore)],
    });
    buildings.push({ x, z, width, depth, kind: 'imperial-palace-hall' });
  }

  // 全宫城石砌庭院铺装 + 东西华门横街 (z=-90) + 中轴青白石御道
  {
    const gP = BIANLIANG_SPEC.palaceGroundY;
    // 避开西北部后苑瑶池 (-265..-65, -505..-432) 铺设宫城全石广场
    addBox(staticGroup, [556, 0.16, 520], [-55, gP + 0.03, -118], songStonePave, null, 7.0);
    addBox(staticGroup, [260, 0.16, 130], [92, gP + 0.03, -468], songStonePave, null, 6.0);
    // 东西华门横街御石大道 (z = -90) + 东轴与西轴青白石御道（南北御道高于东西横街 6cm，消除路口 2cm 近共面闪烁！）
    addBox(staticGroup, [556, 0.24, 22.0], [-55, gP + 0.09, -90], songYuDaoStone, null, 5.4);
    addBox(staticGroup, [26.0, 0.26, 236], [0, gP + 0.14, 30], songYuDaoStone, null, 5.4);
    addBox(staticGroup, [16.0, 0.26, 146], [0, gP + 0.14, -464], songYuDaoStone, null, 5.0);
    addBox(staticGroup, [18.0, 0.26, 540], [-150, gP + 0.14, -135], songYuDaoStone, null, 5.4);

    // 宫城外朝 · 东轴（中轴大礼）：宣德门 -> 大庆门 -> 「工」字型三殿连体大庆殿 + 东西挟殿 + 六十间回廊 + 钟鼓楼！
    buildSongImperialHall({ x: 0, z: 70, width: 56, depth: 18, terraceH: 2.6, tiers: 2, wallH: 6.8, doubleEave: true });
    for (const sx of [-1, 1]) {
      addBox(staticGroup, [46, 5.4, 7.2], [sx * 54, gP + 2.7, 70], songPalaceWallWarm, null, 5.0);
      addBox(staticGroup, [46.4, 1.2, 7.5], [sx * 54, gP + 0.65, 70], songPalaceTimber, null, 5.0);
      roofBuilder(staticGroup, 49, 9.6, 2.8, [sx * 54, gP + 5.4, 70], mats, songPalaceTile, songEmeraldGlaze);
    }
    // ★ 大庆殿（78m×36m 九间主殿 + 东西五间挟殿 + 三层青白石须弥座护栏 + 三出陛御路 + 后柱廊通后阁！）
    buildSongImperialHall({ x: 0, z: -18, width: 78, depth: 36, terraceH: 5.8, tiers: 3, wallH: 11.2, doubleEave: true });
    for (const sx of [-1, 1]) {
      // 东西五间挟殿（与主殿连体构成《大庆殿示意》恢弘三殿连体；台基略错 5cm 杜绝与主殿底阶共面 Z-fighting！）
      buildSongImperialHall({ x: sx * 54, z: -18, width: 26, depth: 22, terraceH: 3.6, tiers: 2, wallH: 7.4, doubleEave: false, baseY: gP - 0.05 });
      // 外朝东西六十间回廊 (x = ±82, z ∈ [-56, +58])
      addBox(staticGroup, [8.6, 5.6, 114], [sx * 82, gP + 2.8, 1], songPalaceWallWarm, null, 5.0);
      addBox(staticGroup, [8.9, 1.3, 114], [sx * 82, gP + 0.65, 1], songPalaceTimber, null, 5.0);
      roofBuilder(staticGroup, 11.4, 118, 3.2, [sx * 82, gP + 5.6, 1], mats, songPalaceTile, songEmeraldGlaze);
      colliders.push({ type: 'box', min: [sx * 82 - 4.8, gP - 0.5, -57], max: [sx * 82 + 4.8, gP + 9.2, 59] });
      // 外朝钟楼/鼓楼
      buildSongBellOrDrumTower({ parent: staticGroup, x: sx * 68, z: 46, kind: sx > 0 ? 'bell' : 'drum', mats, groundAt, colliders, builders: { roof: roofBuilder } });
      // 大庆殿前正统宋制三足双耳青铜巨鼎
      addSongBronzeCauldron(staticGroup, { x: sx * 24, y: gP + 0.11, z: 26, scale: 1.25, colliders });
    }
    // 东侧：崇文院 / 三馆秘阁 & 明堂
    buildSongImperialHall({ x: 158, z: -18, width: 52, depth: 28, terraceH: 3.4, tiers: 2, wallH: 7.6, doubleEave: true });
    buildSongImperialHall({ x: 158, z: 58, width: 46, depth: 24, terraceH: 2.8, tiers: 2, wallH: 6.6, doubleEave: false });

    // 宫城外朝 · 西轴（常朝正衙）：右掖门 -> 端礼门 -> 二府朝堂（中书/门下/枢密）-> 文德门 -> 「工」字型文德殿！
    buildSongImperialHall({ x: -150, z: 72, width: 42, depth: 16, terraceH: 2.4, tiers: 2, wallH: 6.2, doubleEave: false });
    buildSongImperialHall({ x: -150, z: -18, width: 58, depth: 30, terraceH: 4.8, tiers: 3, wallH: 9.6, doubleEave: true });
    buildSongImperialHall({ x: -262, z: 58, width: 48, depth: 22, terraceH: 2.6, tiers: 2, wallH: 6.4, doubleEave: false });
    buildSongImperialHall({ x: -262, z: -18, width: 52, depth: 26, terraceH: 3.0, tiers: 2, wallH: 7.0, doubleEave: false });

    // 宫城内廷（东西华门横街 z=-90 以北！）
    // 1) 东内廷：紫宸殿 -> 崇政殿 -> 延和殿 -> 景福殿
    buildSongImperialHall({ x: -16, z: -162, width: 56, depth: 28, terraceH: 4.4, tiers: 3, wallH: 9.0, doubleEave: true });
    buildSongImperialHall({ x: 24, z: -242, width: 52, depth: 26, terraceH: 3.4, tiers: 2, wallH: 7.8, doubleEave: true });
    buildSongImperialHall({ x: 24, z: -312, width: 44, depth: 22, terraceH: 2.8, tiers: 2, wallH: 6.8, doubleEave: false });
    buildSongImperialHall({ x: 24, z: -372, width: 46, depth: 22, terraceH: 2.8, tiers: 2, wallH: 6.8, doubleEave: false });
    // 2) 西内廷（文德殿正北四殿正重轴！）：垂拱殿 -> 福宁殿（皇帝正寝）-> 柔仪/坤宁殿（皇后正宫）
    buildSongImperialHall({ x: -150, z: -162, width: 56, depth: 28, terraceH: 4.6, tiers: 3, wallH: 9.2, doubleEave: true });
    buildSongImperialHall({ x: -150, z: -242, width: 58, depth: 28, terraceH: 4.8, tiers: 3, wallH: 9.6, doubleEave: true });
    buildSongImperialHall({ x: -150, z: -322, width: 52, depth: 26, terraceH: 3.6, tiers: 2, wallH: 8.0, doubleEave: true });
    // 西侧：集英殿 + 龙图阁 / 天章阁 / 宝文阁（御书三阁！）
    buildSongImperialHall({ x: -268, z: -162, width: 44, depth: 24, terraceH: 3.0, tiers: 2, wallH: 7.0, doubleEave: true });
    buildSongImperialHall({ x: -268, z: -242, width: 44, depth: 22, terraceH: 2.8, tiers: 2, wallH: 6.8, doubleEave: false, tileMat: songEmeraldGlaze });
    buildSongImperialHall({ x: -268, z: -322, width: 44, depth: 22, terraceH: 2.8, tiers: 2, wallH: 6.8, doubleEave: false, tileMat: songEmeraldGlaze });
    // 3) 内廷东侧：凝晖殿、资善堂/皇太子宫、六尚局 + 苏颂「水运仪象台」(+162, -380)！
    buildSongImperialHall({ x: 158, z: -156, width: 48, depth: 24, terraceH: 3.0, tiers: 2, wallH: 7.0, doubleEave: false });
    buildSongImperialHall({ x: 158, z: -234, width: 48, depth: 24, terraceH: 3.0, tiers: 2, wallH: 7.0, doubleEave: true });
    buildSongImperialHall({ x: 158, z: -308, width: 44, depth: 22, terraceH: 2.6, tiers: 2, wallH: 6.4, doubleEave: false });

    // ★ 北宋巅峰科技奇观：苏颂「水运仪象台」（三层木构天文钟楼 + 顶层可开启观星台与青铜浑天仪！）at (+162, -380)
    {
      const sx = 162, sz = -380;
      const sg = new THREE.Group();
      sg.position.set(sx, gP, sz);
      staticGroup.add(sg);
      addBox(sg, [16.5, 2.2, 16.5], [0, 0.7, 0], km.marbleLight, null, 4.0);
      addBox(sg, [12.4, 7.2, 12.4], [0, 5.2, 0], songPalaceWallWarm, null, 4.0);
      addBox(sg, [12.8, 1.4, 12.8], [0, 2.4, 0], km.cypressDark);
      roofBuilder(sg, 16.2, 16.2, 2.6, [0, 8.8, 0], mats, km.greyTile, km.ridgeDark);
      addBox(sg, [9.6, 5.2, 9.6], [0, 12.8, 0], songPalaceTimber, null, 4.0);
      addBox(sg, [10.0, 1.8, 10.0], [0, 13.0, 0], nightWindowGlow, null, [2.2, 1.8]);
      roofBuilder(sg, 13.0, 13.0, 2.2, [0, 15.4, 0], mats, songPalaceTile, songEmeraldGlaze);
      // 顶层露台 + 巨型青铜「浑天仪」三重星环！
      addBox(sg, [8.4, 0.5, 8.4], [0, 17.6, 0], km.marbleLight);
      for (const ang of [0, Math.PI / 3, -Math.PI / 3]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 8, 28), gateBronzeStudMat);
        ring.position.set(0, 20.6, 0);
        ring.rotation.set(ang, ang * 0.7, 0);
        sg.add(ring);
      }
      addCyl(sg, 0.22, 0.34, 3.2, [0, 19.2, 0], km.bronzePatina, 8);
      colliders.push({ type: 'box', min: [sx - 8.5, gP, sz - 8.5], max: [sx + 8.5, gP + 23.5, sz + 8.5] });
    }

    // 宫城庭院古银杏与苍松点缀
    for (const [tx, tz] of [[-86, 98], [86, 98], [-86, -124], [86, -124], [-96, -242], [96, -242], [-210, -242], [116, -340]]) {
      buildAncientGnarledGinkgo(staticGroup, tx, gP, tz, 1.75, Math.abs(tx + tz));
    }
  }

  // =========================================================================
  // 5. 三大皇家盛景园林联动：「大内后苑」+「延福宫（延福五位）」+「景龙门复道」+ 东北「艮岳（万岁山）」！
  //    拱辰门 (0, -540) 100% 平坦阔朗通往延福宫，彻底解决后门与山叠合 & 御花园寒酸问题！
  // =========================================================================
  const peonyMats = [peonyCrimsonMat, peonyPinkMat, peonyGoldMat];
  const addPeonyFlowerbed = (fx, fz, baseY, w = 11.0, d = 8.5, seedIdx = 0) => {
    if (groundAt.isWater(fx, fz, 2.2)) return;
    const fg = new THREE.Group();
    fg.position.set(fx, baseY, fz);
    staticGroup.add(fg);
    addBox(fg, [w + 0.8, 0.50, d + 0.8], [0, 0.25, 0], km.marbleLight, null, 3.2);
    addBox(fg, [w, 0.54, d], [0, 0.70, 0], km.marbleWarm, null, 3.2);
    addBox(fg, [w + 0.45, 0.16, d + 0.45], [0, 1.02, 0], songYuDaoStone, null, 3.2);
    addBox(fg, [w - 0.85, 0.26, d - 0.85], [0, 1.04, 0], gardenLoamMat);
    const cols = Math.max(3, Math.round(w / 2.3));
    const rows = Math.max(2, Math.round(d / 2.3));
    for (let ix = 0; ix < cols; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        const bx = -w * 0.36 + (ix / Math.max(1, cols - 1)) * w * 0.72;
        const bz = -d * 0.34 + (iz / Math.max(1, rows - 1)) * d * 0.68;
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.66 + ((ix + iz + seedIdx) % 3) * 0.13, 0), gardenShrubMat);
        bush.position.set(bx, 1.36, bz);
        bush.scale.set(1.15, 0.72, 1.15);
        fg.add(bush);
        const bloomMat = peonyMats[(ix * 3 + iz + seedIdx) % peonyMats.length];
        for (let b = 0; b < 3; b++) {
          const ang = (b / 3) * Math.PI * 2 + (ix + iz) * 0.7;
          const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), bloomMat);
          flower.position.set(bx + Math.cos(ang) * 0.42, 1.70 + (b % 2) * 0.14, bz + Math.sin(ang) * 0.42);
          fg.add(flower);
        }
      }
    }
  };

  const addFloweringBlossomTree = (bx, bz, scale = 1.08, isPink = true) => {
    if (groundAt.isWater(bx, bz, 2.5)) return;
    const by = groundAt.meshGroundAt(bx, bz) - 0.12;
    const tg = new THREE.Group();
    tg.position.set(bx, by, bz);
    staticGroup.add(tg);
    addCyl(tg, 0.22 * scale, 0.34 * scale, 3.4 * scale, [0, 1.7 * scale, 0], km.ginkgoBark, 7);
    const bMat = isPink ? peonyPinkMat : peonyCrimsonMat;
    for (const [cx, cy, cz, cr] of [[0, 3.8, 0, 1.85], [-1.2, 3.3, 0.7, 1.35], [1.2, 3.4, -0.6, 1.40], [0.4, 3.2, 1.15, 1.25], [-0.5, 4.3, -0.4, 1.30]]) {
      const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(cr * scale, 1), bMat);
      blob.position.set(cx * scale, cy * scale, cz * scale);
      blob.scale.set(1.15, 0.78, 1.15);
      blob.castShadow = true;
      blob.receiveShadow = true;
      tg.add(blob);
    }
  };

  const addGardenLanternPost = (lx, lz, gold = true) => {
    if (groundAt.isWater(lx, lz, 1.5)) return;
    const ly = groundAt.meshGroundAt(lx, lz);
    addBox(staticGroup, [0.76, 0.56, 0.76], [lx, ly + 0.28, lz], km.marbleLight);
    addCyl(staticGroup, 0.11, 0.14, 3.8, [lx, ly + 2.35, lz], songPalaceTimber, 7);
    addBox(staticGroup, [0.95, 0.12, 0.14], [lx, ly + 4.18, lz], gateBronzeStudMat);
    addMountedLantern(staticGroup, { x: lx, topY: ly + 4.15, z: lz, mat: gold ? nightLanternGold : nightLanternRed, radius: 0.34, height: 0.68, cordLen: 0.24 });
  };

  const addSongGardenPavilion = (px, pz, { size = 11.0, tileMat = songEmeraldGlaze, overWater = false, baseYOverride = null } = {}) => {
    const baseY = baseYOverride ?? (overWater ? 3.05 : groundAt.meshGroundAt(px, pz));
    const pg = new THREE.Group();
    pg.position.set(px, baseY, pz);
    staticGroup.add(pg);
    const sink = overWater ? 5.8 : 2.2;
    const pH = 1.65;
    addBox(pg, [size + 3.6, pH * 0.55 + sink, size + 3.6], [0, (pH * 0.55 - sink) * 0.5, 0], overWater ? km.ashlarDark : km.marbleLight, null, 4.0);
    // 束腰汉白玉严止于 pH - 0.20 (1.45m)，彻底消除与顶盖青石 (1.69m) 9.5mm 近共面 Z-fighting！
    addBox(pg, [size + 1.8, pH * 0.42, size + 1.8], [0, pH - 0.20 - pH * 0.21, 0], km.marbleWarm, null, 4.0);
    addBox(pg, [size + 2.2, 0.24, size + 2.2], [0, pH - 0.08, 0], songYuDaoStone, null, 4.0);

    const rHalf = size * 0.5 + 0.85;
    for (const s of [-1, 1]) {
      for (const seg of [[-rHalf, -1.7], [1.7, rHalf]]) {
        const len = seg[1] - seg[0], mid = (seg[0] + seg[1]) * 0.5;
        addBox(pg, [len, 0.78, 0.20], [mid, pH + 0.39, s * rHalf], km.marbleLight);
        addBox(pg, [0.20, 0.78, len], [s * rHalf, pH + 0.39, mid], km.marbleLight);
      }
      for (const cx of [-rHalf, -1.7, 1.7, rHalf]) {
        addBox(pg, [0.28, 1.06, 0.28], [cx, pH + 0.53, s * rHalf], songYuDaoStone);
        addBox(pg, [0.28, 1.06, 0.28], [s * rHalf, pH + 0.53, cx], songYuDaoStone);
      }
    }
    const colH = 5.0, cOff = size * 0.40;
    for (const cx of [-cOff, 0, cOff]) for (const cz of [-cOff, 0, cOff]) {
      if (cx === 0 && cz === 0) continue;
      addCyl(pg, 0.22, 0.25, colH, [cx, pH + colH * 0.5, cz], songPalaceTimber, 7);
      addBox(pg, [0.64, 0.22, 0.64], [cx, pH + 0.11, cz], km.marbleLight);
    }
    addBox(pg, [cOff * 2 + 0.5, 0.32, 0.32], [0, pH + colH - 0.15, cOff], songPalaceDougong);
    addBox(pg, [cOff * 2 + 0.5, 0.32, 0.32], [0, pH + colH - 0.15, -cOff], songPalaceDougong);
    addBox(pg, [0.32, 0.32, cOff * 2 + 0.5], [cOff, pH + colH - 0.15, 0], songPalaceDougong);
    addBox(pg, [0.32, 0.32, cOff * 2 + 0.5], [-cOff, pH + colH - 0.15, 0], songPalaceDougong);
    roofBuilder(pg, size + 3.2, size + 3.2, 3.7, [0, pH + colH - 0.15, 0], mats, tileMat, songEmeraldGlaze);
    addCyl(pg, 0.15, 0.32, 1.1, [0, pH + colH + 3.8, 0], gateBronzeStudMat, 8);
    addCyl(pg, 0.92, 0.60, 0.86, [0, pH + 0.43, 0], songYuDaoStone, 10);
    for (const [dx, dz] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]]) addCyl(pg, 0.32, 0.36, 0.52, [dx, pH + 0.26, dz], km.marbleLight, 8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addMountedLantern(pg, { x: sx * (cOff + 0.28), topY: pH + colH - 0.2, z: sz * (cOff + 0.28), mat: nightLanternGold, radius: 0.32, height: 0.64, cordLen: 0.28 });
    }
    groundChecks.push({ name: `song-garden-pavilion-${px}-${pz}`, x: px, z: pz, baseY: baseY - sink });
    colliders.push({ type: 'box', min: [px - size * 0.52, baseY - 1, pz - size * 0.52], max: [px + size * 0.52, baseY + pH + colH + 4.2, pz + size * 0.52] });
  };

  const cragGroup = new THREE.Group();
  cragGroup.name = 'bianliang-crag-boulders';
  root.add(cragGroup);

  const addGroundedCragBoulders = (cx, cz, { count = 5, spreadX = 16, spreadZ = 10, scale = 3.0, seed = 101 }) => {
    for (let i = 0; i < count; i++) {
      const h1 = ((Math.sin(seed * 127.1 + i * 311.7) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(seed * 269.5 + i * 183.3) * 43758.5453) % 1 + 1) % 1;
      const bx = cx + (h1 - 0.5) * spreadX * 2;
      const bz = cz + (h2 - 0.5) * spreadZ * 2;
      if (groundAt.isWater(bx, bz, 2.2)) continue;
      const by = groundAt.meshGroundAt(bx, bz) - scale * 0.48;
      addCraggyCliffBoulders(cragGroup, bx, by, bz, { count: 1, spreadX: 0, spreadZ: 0, scale, seed: seed + i * 13 });
      groundChecks.push({ name: `genyue-crag-${seed}-${i}`, x: bx, z: bz, baseY: by });
    }
  };

  // (5a) 宫城内「大内后苑」（瑶池三阁 + 保和殿/太清楼/流杯殿 + 10 座牡丹花坛 + 红梅碧桃垂柳 + 御苑长廊！）
  {
    const gP = BIANLIANG_SPEC.palaceGroundY;
    // 后苑瑶池湖心岛「太清楼」(-165, -468) + 南北白玉雕栏仙桥
    addCyl(staticGroup, 15.5, 17.5, 6.0, [-165, 0.12, -468], km.marbleLight, 14);
    addCyl(staticGroup, 16.0, 16.0, 0.34, [-165, 3.22, -468], songYuDaoStone, 14);
    buildSongGrandTower({ parent: staticGroup, x: -165, y: 3.32, z: -468, stories: 3, width: 13.0, depth: 13.0, style: 'northern', mats, colliders, seed: 9 });
    groundChecks.push({ name: 'houyuan-taiqing-tower', x: -165, z: -468, baseY: -2.8 });
    for (const dir of [-1, 1]) {
      const bz = -468 + dir * 27.0;
      addBox(staticGroup, [6.4, 0.82, 26.0], [-165, 3.12, bz], songYuDaoStone, null, 4.0);
      for (const sx of [-2.9, 2.9]) addBox(staticGroup, [0.30, 0.88, 26.0], [-165 + sx, 3.92, bz], km.marbleLight);
      for (const off of [-8, 0, 8]) addBox(staticGroup, [5.4, 5.4, 1.8], [-165, 0.1, bz + off], km.ashlarDark);
    }
    // 东侧后苑名殿：玉宸殿 / 保和殿 / 流杯殿（与瑶池隔中轴御道东西呼应，拱辰门前开阔平坦！）
    buildSongImperialHall({ x: 96, z: -456, width: 42, depth: 22, terraceH: 2.6, tiers: 2, wallH: 6.4, doubleEave: false, tileMat: songEmeraldGlaze });
    buildSongImperialHall({ x: 162, z: -492, width: 34, depth: 18, terraceH: 2.2, tiers: 2, wallH: 5.8, doubleEave: false, tileMat: songPalaceTile });
    addSongGardenPavilion(-288, -468, { size: 10.8, tileMat: songEmeraldGlaze, overWater: true });
    addSongGardenPavilion(-46, -468, { size: 10.6, tileMat: songPalaceTile, overWater: false, baseYOverride: gP });
    addSongGardenPavilion(46, -502, { size: 10.4, tileMat: songEmeraldGlaze, overWater: false, baseYOverride: gP });
    addSongGardenPavilion(-46, -508, { size: 10.4, tileMat: songEmeraldGlaze, overWater: false, baseYOverride: gP });
    // 后苑洛阳牡丹花坛（拱辰门内中轴两侧与东园）
    for (const [fx, fz, fw, fd, si] of [
      [-22, -432, 11.0, 8.0, 0], [22, -432, 11.0, 8.0, 1],
      [-22, -464, 11.0, 8.0, 2], [22, -464, 11.0, 8.0, 0],
      [-22, -496, 11.0, 8.0, 1], [22, -496, 11.0, 8.0, 2],
      [96, -502, 12.0, 8.0, 0], [162, -448, 11.0, 8.0, 1],
    ]) {
      addPeonyFlowerbed(fx, fz, gP, fw, fd, si);
    }
    for (const lz of [-418, -448, -478, -508, -526]) {
      addGardenLanternPost(-9.5, lz, lz % 2 === 0);
      addGardenLanternPost(9.5, lz, lz % 2 !== 0);
    }
    for (const [tx, tz, sc, pink] of [
      [-36, -424, 1.12, true], [36, -424, 1.12, false], [-36, -490, 1.16, false], [36, -490, 1.16, true],
      [62, -440, 1.18, true], [62, -488, 1.15, false], [132, -464, 1.18, true], [132, -512, 1.14, false],
      [-86, -418, 1.15, true], [-145, -418, 1.18, false], [-245, -418, 1.16, true], [-302, -436, 1.15, false],
      [-302, -506, 1.18, true], [-108, -516, 1.12, false],
    ]) {
      addFloweringBlossomTree(tx, tz, sc, pink);
    }
    addGroundedCragBoulders(-98, -418, { count: 4, spreadX: 16, spreadZ: 6, scale: 2.2, seed: 211 });
    addGroundedCragBoulders(62, -426, { count: 4, spreadX: 14, spreadZ: 8, scale: 2.4, seed: 223 });
  }

  // (5b) 宫城之北「延福宫（延福五位）」（严合星球研究所《延福宫平面示意》！拱辰门正北！）
  {
    const gC = BIANLIANG_SPEC.cityGroundY;
    // 延福宫青砖低矮苑墙（西 -340、东 +95、南贴拱辰门、北贴景龙江）
    addBox(staticGroup, [2.6, 5.2, 174], [-340, gC + 2.6, -638], songPalaceWallBrick, null, 5.0);
    addBox(staticGroup, [2.6, 5.2, 66], [95, gC + 2.6, -586], songPalaceWallBrick, null, 5.0);
    addBox(staticGroup, [2.6, 5.2, 66], [95, gC + 2.6, -688], songPalaceWallBrick, null, 5.0);
    // 南排「延福殿」「明春殿」「东西十五阁」（紧邻拱辰门外，严避宫城北墙！）
    buildSongImperialHall({ x: 0, z: -578, width: 46, depth: 20, terraceH: 2.6, tiers: 2, wallH: 6.4, doubleEave: true, baseY: gC });
    buildSongImperialHall({ x: -82, z: -578, width: 34, depth: 18, terraceH: 2.0, tiers: 2, wallH: 5.6, doubleEave: false, baseY: gC });
    buildSongImperialHall({ x: 60, z: -578, width: 32, depth: 18, terraceH: 2.0, tiers: 2, wallH: 5.6, doubleEave: false, baseY: gC });
    // 西北延福明池湖心仙岛「宴春阁」(-230, -650) + 白玉长桥
    addCyl(staticGroup, 18.0, 20.5, 5.8, [-230, 0.1, -650], km.marbleLight, 14);
    addCyl(staticGroup, 18.6, 18.6, 0.34, [-230, 3.05, -650], songYuDaoStone, 14);
    buildSongGrandTower({ parent: staticGroup, x: -230, y: 3.15, z: -650, stories: 3, width: 13.5, depth: 13.5, style: 'northern', mats, colliders, seed: 14 });
    groundChecks.push({ name: 'yanfu-yanchun-pavilion', x: -230, z: -650, baseY: -2.8 });
    addBox(staticGroup, [86.0, 0.72, 6.0], [-173, 3.02, -650], songYuDaoStone, null, 4.0);
    for (const sz of [-2.7, 2.7]) addBox(staticGroup, [86.0, 0.84, 0.30], [-173, 3.74, -650 + sz], km.marbleLight);
    for (const px of [-210, -186, -160, -132]) {
      addBox(staticGroup, [2.2, 5.6, 5.4], [px, 0.2, -650], km.ashlarDark, null, 3.0);
    }
    // 延福宫青石御苑广场、洛阳牡丹花坛与北山巅「飞华亭」(-18, -666) + 丰茂梅桃松柳林！
    addBox(staticGroup, [185, 0.16, 56], [-10, gC + 0.04, -578], songStonePave, null, 6.0);
    for (const [fx, fz, si] of [[-42, -598, 0], [32, -598, 1], [-42, -558, 2], [32, -558, 0]]) {
      addPeonyFlowerbed(fx, fz, gC, 11.0, 7.6, si);
    }
    const yfTopY = groundAt.meshGroundAt(-18, -666) - 0.4;
    addBatteredBrickBlock(staticGroup, [15.0, 10.0, 15.0], [-18, yfTopY - 4.8, -666], km.ashlarDark, { batterRatio: 0.80, uvTileMeters: 3.0 });
    addSongGardenPavilion(-18, -666, { size: 10.2, tileMat: songEmeraldGlaze, overWater: false, baseYOverride: yfTopY + 0.15 });
    addGroundedCragBoulders(-20, -640, { count: 7, spreadX: 52, spreadZ: 20, scale: 2.7, seed: 307 });
    for (const [tx, tz, sc, pink] of [
      [-115, -622, 1.18, true], [-115, -680, 1.22, false], [48, -636, 1.20, true], [48, -692, 1.18, false],
      [-56, -616, 1.15, false], [18, -616, 1.18, true], [-312, -594, 1.20, true], [-312, -698, 1.18, false],
      [74, -662, 1.22, true], [72, -606, 1.15, false], [-82, -638, 1.18, true], [26, -686, 1.20, false],
      [-136, -590, 1.16, true], [76, -708, 1.18, false],
    ]) {
      addFloweringBlossomTree(tx, tz, sc, pink);
    }
    for (const [gx, gz, sc, kind] of [
      [-126, -646, 1.45, 'willow'], [-126, -696, 1.50, 'broadleaf'], [-64, -698, 1.55, 'broadleaf'],
      [18, -708, 1.50, 'ginkgo'], [68, -642, 1.45, 'broadleaf'], [74, -684, 1.52, 'ginkgo'],
      [-86, -672, 1.42, 'broadleaf'], [36, -654, 1.46, 'broadleaf'], [-104, -564, 1.38, 'ginkgo'],
      [82, -564, 1.38, 'broadleaf'], [-308, -648, 1.48, 'willow'],
    ]) {
      if (!groundAt.isWater(gx, gz, 3.0)) {
        addOrganicSongTree(staticGroup, gx, groundAt.meshGroundAt(gx, gz) - 0.14, gz, sc, kind === 'ginkgo', kind);
      }
    }
    for (const [lx, lz] of [[-24, -556], [24, -556], [-24, -604], [24, -604], [66, -630]]) {
      addGardenLanternPost(lx, lz, (lx + lz) % 2 === 0);
    }
  }

  // (5c) 跨街过街天桥「景龙门复道」（严合星球研究所《复道示意》！凌空跨过 X=+120 景龙门大街，连接延福宫与艮岳！）
  {
    const fx0 = 96, fx1 = 154, fz = -630;
    const fBaseY = BIANLIANG_SPEC.cityGroundY;
    const deckY = fBaseY + 9.2;
    for (const ex of [fx0, fx1]) {
      addBox(staticGroup, [11.2, 1.2, 12.8], [ex, fBaseY + 0.6, fz], km.ashlarDark, null, 4.0);
      addBox(staticGroup, [10.4, 8.2, 11.8], [ex, fBaseY + 5.2, fz], songPalaceWallWarm, null, 4.0);
      addBox(staticGroup, [10.8, 1.8, 12.2], [ex, fBaseY + 2.0, fz], songPalaceTimber, null, 4.0);
      for (const sx of [-4.8, 4.8]) for (const sz of [-5.5, 5.5]) {
        addCyl(staticGroup, 0.24, 0.26, 8.2, [ex + sx, fBaseY + 5.2, fz + sz], songPalaceTimber, 7);
      }
      addBox(staticGroup, [10.8, 0.35, 12.4], [ex, deckY, fz], km.cypressDark);
      roofBuilder(staticGroup, 14.0, 15.4, 2.6, [ex, deckY - 0.3, fz], mats, km.greyTile, km.ridgeDark);
      addBox(staticGroup, [9.2, 4.6, 10.2], [ex, deckY + 2.5, fz], songPalaceWallWarm, null, 4.0);
      addBox(staticGroup, [9.5, 1.8, 10.5], [ex, deckY + 2.6, fz], nightWindowGlow, null, [2.2, 1.8]);
      roofBuilder(staticGroup, 12.6, 13.8, 3.2, [ex, deckY + 4.8, fz], mats, songPalaceTile, songEmeraldGlaze);
      colliders.push({ type: 'box', min: [ex - 5.4, fBaseY, fz - 6.2], max: [ex + 5.4, deckY + 8.5, fz + 6.2] });
    }
    // 跨街编木弧形飞虹复道 + 中央宋式重檐歇山过街亭！
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [fx0 + 4.8, fz],
      p1: [fx1 - 4.8, fz],
      deckY: deckY + 0.1,
      archRise: 3.4,
      width: 6.4,
      withPavilion: true,
      tileMat: songPalaceTile,
      colliders,
    });
  }

  // (5d) 东北「艮岳（万岁山 / 华阳宫）」+「上清宝箓宫」（严合星球研究所《艮岳平面示意》& 孟凡人图 30-31！）
  //      位于宫城东北、景龙门大街以东 (X∈[+155..+425], Z∈[-726..-420])，左山右水、三池连贯、亭阁飞耸！
  let shangqingPalaceRef = null;
  {
    const gC = BIANLIANG_SPEC.cityGroundY;
    // 艮岳苑墙与「阳华宫门」(+155, -505)
    addBox(staticGroup, [2.6, 5.4, 88], [155, gC + 2.7, -458], songPalaceWallBrick, null, 5.0);
    addBox(staticGroup, [2.6, 5.4, 146], [155, gC + 2.7, -648], songPalaceWallBrick, null, 5.0);
    addBox(staticGroup, [2.6, 5.4, 306], [425, gC + 2.7, -573], songPalaceWallBrick, null, 5.0);
    addBox(staticGroup, [270, 5.4, 2.6], [290, gC + 2.7, -420], songPalaceWallBrick, null, 5.0);
    buildCityGate({
      gateId: 'yanghua', gx: 155, gz: -512, alongX: false, outSign: -1,
      totalW: 36, clearHalf: 7.0, wallH: 9.5, gateD: 10.0, stories: 1,
      brickMat: songPalaceWallBrick, darkBrickMat: songPalaceWallBrickDark, roofMat: songPalaceTile,
      plaqueMat: makePlaqueMat(plaqueTextures.yanghua), isPalace: true, dayOpen: 0.35, nightOpen: 0.0,
    });
    // 西北角「上清宝箓宫」大宋皇家第一玄门大道宫 (+190, -666，三进宏伟可步入大殿：灵官宝殿 -> 三清宝殿 -> 玉皇通明宝阁 + 东西三官/斗姆配殿！)
    {
      const dx = 190, dz = -666;
      const dBaseY = gC + 0.62;
      addBox(staticGroup, [56, 1.1, 96], [dx, dBaseY - 0.52, dz], songStonePave, null, 5.0);
      addBox(staticGroup, [8.5, 0.14, 88], [dx, dBaseY + 0.08, dz], songYuDaoStone, null, 4.0);
      // 东西道宫院墙与实心防穿模碰撞
      for (const sx of [-27.5, 27.5]) {
        addBox(staticGroup, [0.95, 4.4, 92], [dx + sx, dBaseY + 2.2, dz], songPalaceWallWarm, null, 5.0);
        pushLocalObbCollider(colliders, dx, dz, dBaseY, 0, 1, sx, -0.2, 0, 1.2, 4.8, 92);
      }
      addBox(staticGroup, [56, 4.4, 0.95], [dx, dBaseY + 2.2, dz - 47.5], songPalaceWallWarm, null, 5.0);
      pushLocalObbCollider(colliders, dx, dz, dBaseY, 0, 1, 0, -0.2, -47.5, 56, 4.8, 1.2);

      const buildDaoistPalaceHall = ({
        hx, hz, width, depth, terraceH = 1.8, wallH = 6.0, doorW = 4.8,
        doubleEave = true, passThrough = false, plaqueMat = null, furnishFn = null,
      }) => {
        const hg = new THREE.Group();
        hg.position.set(hx, dBaseY, hz);
        staticGroup.add(hg);
        const platW = width + 4.4, platD = depth + 4.4;
        // 底层汉白玉墩顶面严止于 terraceH - 0.24，彻底消除与顶层青石共面 Z-fighting！
        addBox(hg, [platW, terraceH + 0.36, platD], [0, terraceH * 0.5 - 0.42, 0], km.marbleLight, null, 4.0);
        addBox(hg, [platW + 0.3, 0.24, platD + 0.3], [0, terraceH - 0.12, 0], songYuDaoStone, null, 4.0);
        registerWalkablePlatform(hg, { x: 0, z: 0, width: platW, depth: platD, topY: terraceH + 0.02, baseY: 0 });
        const stairRun = Math.max(2.2, terraceH * 1.95);
        const stairW = Math.min(8.0, doorW + 2.0);
        buildSongSteppedApproach(hg, {
          x: 0, zStart: platD * 0.5 - 0.06, yStart: terraceH, zEnd: platD * 0.5 + stairRun, yEnd: 0.04,
          width: stairW, withSpiritWay: doubleEave && !passThrough, stepMat: songYuDaoStone, railMat: km.marbleLight,
        });
        if (passThrough) {
          buildSongSteppedApproach(hg, {
            x: 0, zStart: -platD * 0.5 + 0.06, yStart: terraceH, zEnd: -platD * 0.5 - stairRun, yEnd: 0.04,
            width: stairW, withSpiritWay: false, stepMat: songYuDaoStone, railMat: km.marbleLight,
          });
        }
        const wt = 0.56;
        const sideW = (width - doorW) * 0.5;
        const sideX = (doorW + sideW) * 0.5;
        const doorH = Math.min(wallH - 1.15, 3.95);
        addBox(hg, [wt, wallH, depth], [-width * 0.5 + wt * 0.5, terraceH + wallH * 0.5, 0], songPalaceWallWarm, null, 4.8);
        addBox(hg, [wt, wallH, depth], [width * 0.5 - wt * 0.5, terraceH + wallH * 0.5, 0], songPalaceWallWarm, null, 4.8);
        for (const sSide of [-1, 1]) {
          addBox(hg, [sideW, wallH, wt], [sSide * sideX, terraceH + wallH * 0.5, depth * 0.5 - wt * 0.5], songPalaceWallWarm, null, 4.8);
        }
        addBox(hg, [doorW, wallH - doorH, wt], [0, terraceH + doorH + (wallH - doorH) * 0.5, depth * 0.5 - wt * 0.5], songPalaceTimber);
        addOpenCarvedDoors(hg, { cx: 0, floorY: terraceH, doorZ: depth * 0.5 - wt * 0.5, openWidth: doorW - 0.25, doorHeight: doorH, inwardSign: -1 });
        if (passThrough) {
          for (const sSide of [-1, 1]) {
            addBox(hg, [sideW, wallH, wt], [sSide * sideX, terraceH + wallH * 0.5, -depth * 0.5 + wt * 0.5], songPalaceWallWarm, null, 4.8);
          }
          addBox(hg, [doorW, wallH - doorH, wt], [0, terraceH + doorH + (wallH - doorH) * 0.5, -depth * 0.5 + wt * 0.5], songPalaceTimber);
          addOpenCarvedDoors(hg, { cx: 0, floorY: terraceH, doorZ: -depth * 0.5 + wt * 0.5, openWidth: doorW - 0.25, doorHeight: doorH, inwardSign: 1 });
        } else {
          addBox(hg, [width, wallH, wt], [0, terraceH + wallH * 0.5, -depth * 0.5 + wt * 0.5], songPalaceWallWarm, null, 4.8);
        }
        const cols = Math.max(4, Math.round(width / 5.4));
        for (let i = 0; i <= cols; i++) {
          const cx0 = -width * 0.48 + (i / cols) * width * 0.96;
          if (Math.abs(cx0) < doorW * 0.5 + 0.45) continue;
          for (const sz of [-depth * 0.5 - 0.55, depth * 0.5 + 0.55]) {
            addCyl(hg, 0.30, 0.35, wallH, [cx0, terraceH + wallH * 0.5, sz], songPalaceTimber, 8);
          }
        }
        if (plaqueMat) {
          addBox(hg, [4.8, 1.24, 0.18], [0, terraceH + wallH - 0.48, depth * 0.5 + 0.65], km.cypressDark);
          addBox(hg, [4.45, 1.02, 0.22], [0, terraceH + wallH - 0.48, depth * 0.5 + 0.68], plaqueMat);
        }
        if (doubleEave) {
          roofBuilder(hg, width + 7.2, depth + 6.4, 3.8, [0, terraceH + wallH - 0.12, 0], mats, songEmeraldGlaze, songPalaceTile);
          const uW = width * 0.78, uD = depth * 0.74, uH = 3.6, uY = terraceH + wallH + 3.2;
          addBox(hg, [uW, uH, uD], [0, uY, 0], songPalaceWallWarm, null, 5.0);
          addBox(hg, [uW - 2.0, 1.9, 0.16], [0, uY + 0.08, uD * 0.5 + 0.10], nightWindowGlow);
          roofBuilder(hg, uW + 5.8, uD + 5.4, 5.6, [0, uY + uH * 0.5 - 0.1, 0], mats, songEmeraldGlaze, songPalaceTile);
        } else {
          roofBuilder(hg, width + 5.8, depth + 5.2, 4.2, [0, terraceH + wallH - 0.10, 0], mats, songEmeraldGlaze, songPalaceTile);
        }
        const colTx = { ox: hx, oz: hz, baseY: dBaseY, yaw: 0, scale: 1 };
        if (furnishFn) furnishFn(hg, colTx, terraceH, width - 1.1, depth - 1.1, wallH);

        pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, 0, -0.4, 0, platW - 0.4, terraceH + 0.12, platD - 0.4);
        pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, -width * 0.5 + wt * 0.5, terraceH - 0.05, 0, wt + 0.25, wallH + 0.3, depth);
        pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, width * 0.5 - wt * 0.5, terraceH - 0.05, 0, wt + 0.25, wallH + 0.3, depth);
        pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, -sideX, terraceH - 0.05, depth * 0.5 - wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
        pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, sideX, terraceH - 0.05, depth * 0.5 - wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
        if (passThrough) {
          pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, -sideX, terraceH - 0.05, -depth * 0.5 + wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
          pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, sideX, terraceH - 0.05, -depth * 0.5 + wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
        } else {
          pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, 0, terraceH - 0.05, -depth * 0.5 + wt * 0.5, width, wallH + 0.3, wt + 0.25);
        }
        pushLocalObbCollider(colliders, hx, hz, dBaseY, 0, 1, 0, terraceH + wallH - 0.1, 0, width + 2.4, doubleEave ? 11.5 : 5.2, depth + 2.4);
        buildings.push({ x: hx, z: hz, width, depth, kind: 'shangqing-daoist-hall' });
      };

      const pShangqingLingguan = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [26, 54, 52], borderRgb: [242, 204, 94], glyphs: ['靈', '官', '寶', '殿'] }));
      const pShangqingSanqing = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [22, 46, 58], borderRgb: [244, 206, 98], glyphs: ['三', '清', '寶', '殿'] }));
      const pShangqingYuhuang = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [24, 52, 54], borderRgb: [244, 206, 98], glyphs: ['玉', '皇', '寶', '閣'] }));
      const pDaoFaZiRan = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [20, 42, 54], borderRgb: [246, 210, 102], glyphs: ['道', '法', '自', '然'] }));

      // 1) 一进穿堂可步入「灵官宝殿」 (z = -632)
      buildDaoistPalaceHall({
        hx: dx, hz: -632, width: 22, depth: 10, terraceH: 1.0, wallH: 4.8, doorW: 4.2,
        doubleEave: false, passThrough: true, plaqueMat: pShangqingLingguan,
        furnishFn: (hg, colTx, fy0, iw, id, ih) => furnishTianwangOrLingguanHall(hg, {
          cx: 0, floorY: fy0, cz: 0, width: iw, depth: id, height: ih, mode: 'daoist', withPointLight: false, colliders, colliderTransform: colTx,
        }),
      });
      // 2) 二进宏伟可步入主殿「三清宝殿」 (z = -666，三清尊神 + 太极八卦玉地 + 七星长明灯!)
      buildDaoistPalaceHall({
        hx: dx, hz: -666, width: 32, depth: 17, terraceH: 2.0, wallH: 6.6, doorW: 5.4,
        doubleEave: true, passThrough: false, plaqueMat: pShangqingSanqing,
        furnishFn: (hg, colTx, fy0, iw, id, ih) => furnishDaoistSanqingHall(hg, {
          cx: 0, floorY: fy0, cz: 0, width: iw, depth: id, height: ih, plaqueMat: pDaoFaZiRan, statueScale: 1.30, withPointLight: true, colliders, colliderTransform: colTx,
        }),
      });
      // 3) 三进宏伟可步入后阁「玉皇通明宝阁」 (z = -700，玉皇大帝 + 万寿道藏经橱!)
      buildDaoistPalaceHall({
        hx: dx, hz: -700, width: 26, depth: 13, terraceH: 2.0, wallH: 5.4, doorW: 4.2,
        doubleEave: true, passThrough: false, plaqueMat: pShangqingYuhuang,
        furnishFn: (hg, colTx, fy0, iw, id, ih) => furnishRearSanctumHall(hg, {
          cx: 0, floorY: fy0, cz: 0, width: iw, depth: id, height: ih, mode: 'yuhuang', withPointLight: true, colliders, colliderTransform: colTx,
        }),
      });
      // 东西配殿（「三官殿」 & 「斗姆殿」，紧贴东西苑墙）+ 庭心青铜大丹鼎
      for (const sx of [-21.5, 21.5]) {
        addBox(staticGroup, [6.8, 4.6, 18.0], [dx + sx, dBaseY + 2.3, dz], songPalaceWallWarm, null, 4.5);
        roofBuilder(staticGroup, 8.6, 20.2, 2.4, [dx + sx, dBaseY + 4.65, dz], mats, songEmeraldGlaze, songPalaceTile);
        pushLocalObbCollider(colliders, dx, dz, dBaseY, 0, 1, sx, -0.2, 0, 7.2, 7.2, 18.4);
      }
      addSongBronzeCauldron(staticGroup, { x: dx, y: dBaseY, z: -648, scale: 0.86, colliders });

      shangqingPalaceRef = {
        x: dx,
        y: dBaseY,
        z: dz,
        mainDoorPos: [dx, dBaseY + 2.0, -666 + 8.9],
        mainLabelPos: [dx, dBaseY + 22.0, -666],
        arrivalPos: [dx, dBaseY + 0.16, -650.5],
      };
    }

    // 万岁山北主峰（36m 高巅「介亭」+360, -650）& 寿山南次峰（24m「巢云亭 / 芙蓉城」+360, -508）& 西岭亭 (+196, -576)
    const buildGenyuePeakTower = (px, pz, { stories, width, depth, seed, name }) => {
      const my = groundAt.meshGroundAt(px, pz);
      const towerY = my - 0.55;
      addBatteredBrickBlock(staticGroup, [width + 6.5, 16.0, depth + 6.5], [px, towerY - 7.85, pz], km.ashlarDark, { batterRatio: 0.78, uvTileMeters: 3.0 });
      addBox(staticGroup, [width + 4.4, 0.52, depth + 4.4], [px, towerY + 0.12, pz], songStonePave);
      buildSongGrandTower({ parent: staticGroup, x: px, y: towerY + 0.28, z: pz, stories, width, depth, style: 'northern', mats, colliders, seed });
      groundChecks.push({ name, x: px, z: pz, baseY: towerY - 15.8 });
    };
    buildGenyuePeakTower(360, -650, { stories: 4, width: 13.5, depth: 13.5, seed: 2, name: 'genyue-wansui-jieting' });
    buildGenyuePeakTower(360, -508, { stories: 3, width: 12.0, depth: 12.0, seed: 5, name: 'genyue-shoushan-chaoyun' });
    buildGenyuePeakTower(196, -576, { stories: 2, width: 9.8, depth: 9.8, seed: 8, name: 'genyue-west-ridge' });

    // 鉴湖 / 大方沼 / 雁池临水亭榭与石桥
    addSongGardenPavilion(220, -600, { size: 10.6, tileMat: songEmeraldGlaze, overWater: true });
    addSongGardenPavilion(312, -552, { size: 10.4, tileMat: songPalaceTile, overWater: false });
    addSongGardenPavilion(216, -464, { size: 10.6, tileMat: songEmeraldGlaze, overWater: true });
    addSongGardenPavilion(324, -446, { size: 10.0, tileMat: songPalaceTile, overWater: false });
    // 大方沼 & 雁池跨水曲桥（加建水下石墩确保零悬空！）
    for (const bz of [-638, -536]) {
      addBox(staticGroup, [76.0, 0.72, 5.4], [268, 3.02, bz], songYuDaoStone, null, 4.0);
      for (const sz of [-2.4, 2.4]) addBox(staticGroup, [76.0, 0.80, 0.28], [268, 3.72, bz + sz], km.marbleLight);
      for (const px of [234, 256, 280, 302]) addBox(staticGroup, [2.0, 5.4, 4.8], [px, 0.2, bz], km.ashlarDark);
    }
    // 花石纲奇石群 + 盛放梅花桃林 + 宫灯！
    addGroundedCragBoulders(355, -622, { count: 7, spreadX: 32, spreadZ: 18, scale: 3.4, seed: 401 });
    addGroundedCragBoulders(355, -534, { count: 6, spreadX: 28, spreadZ: 16, scale: 3.0, seed: 419 });
    addGroundedCragBoulders(320, -582, { count: 5, spreadX: 20, spreadZ: 14, scale: 2.6, seed: 433 });
    addGroundedCragBoulders(214, -526, { count: 4, spreadX: 16, spreadZ: 12, scale: 2.5, seed: 449 });
    for (const [tx, tz, sc, pink] of [
      [182, -456, 1.18, true], [182, -546, 1.16, false], [312, -620, 1.20, true], [312, -478, 1.18, false],
      [392, -600, 1.22, true], [392, -548, 1.18, false], [392, -686, 1.15, false], [392, -456, 1.18, true],
      [255, -434, 1.15, true], [308, -708, 1.18, false],
    ]) {
      addFloweringBlossomTree(tx, tz, sc, pink);
    }
    for (const [lx, lz] of [[176, -504], [176, -522], [224, -536], [312, -536], [224, -638], [312, -638], [326, -578]]) {
      addGardenLanternPost(lx, lz, (lx + lz) % 2 === 0);
    }
  }
  return { buildSongImperialHall, addFloweringBlossomTree, addGardenLanternPost, addSongGardenPavilion, shangqingPalaceRef };
}
