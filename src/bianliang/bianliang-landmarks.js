import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  addOpenCarvedDoors,
  furnishFanlouWineHall,
  furnishTempleBuddhaHall,
  furnishTianwangOrLingguanHall,
  furnishRearSanctumHall,
  furnishJiaofangMusicHall,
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
import { registerSkinnedShowcaseActor } from '../instanced-morph-pipeline.js';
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
import { mountSongSculptedStatue } from '../song-statue-assets.js';
import {
  createSeededRng,
  consolidateGroupByMaterial,
  bakePrototypeParts,
  createLightweightSongRoofGeo,
  createBianliangBuildPrimitives,
} from './bianliang-static-merge.js';

export function buildBianliangLandmarks(ctx) {
  const {
    previewMode, rng, root, staticGroup, instancedGroup, dynamicGroup, groundAt, roadCorridorGuard, colliders, buildings, groundChecks, gateControllers, archTex, km, wallKitMats, songPalaceTile, songEmeraldGlaze, songPalaceWallBrick, songPalaceWallBrickDark, songPalaceTimber, songPalaceDougong, songPalaceWallWarm, songStonePave, songRoadFlagstone, songYuDaoStone, songRainbowTimber, songStrawAwning, songBannerCyan, songBannerRed, songBannerOchre, gateDoorCrimsonMat, gateIronStrapMat, gateBronzeStudMat, peonyCrimsonMat, peonyPinkMat, peonyGoldMat, gardenLoamMat, gardenShrubMat, ironPagodaGlaze, ironPagodaTrim, ironPagodaRoof, nightLanternRed, nightLanternGold, nightWindowGlow, mats, addBox, addCyl, addBeam, addMountedLantern, addSongBronzeCauldron, roofBuilder, addOrganicSongTree, pineBuilder, majorAvenuesX, majorAvenuesZ, ditchWaterMat, ditchBedMat,
    plaqueTextures, makePlaqueMat, buildCityGate,
    buildSongImperialHall, addFloweringBlossomTree, addGardenLanternPost, addSongGardenPavilion,
  } = ctx;
  // =========================================================================
  // 7. 东京开封府真实考古坐标十二大传世地标 + 《清明上河图》竹木「彩楼欢门」+ 四园苑！
  // =========================================================================
  const reservedLandmarks = [];
  const reserveBox = (x, z, hw, hd) => reservedLandmarks.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });

  // 辅助：建造《清明上河图》& 星球研究所《彩楼欢门拆解示意》正宗「竹木缚结·彩楼欢门」！
  const buildSongCaiLouHuanMen = (hx, hz, { yaw = 0, scale = 1.0 } = {}) => {
    const hy = BIANLIANG_SPEC.cityGroundY;
    const hg = new THREE.Group();
    hg.position.set(hx, hy, hz);
    hg.rotation.y = yaw;
    hg.scale.setScalar(scale);
    staticGroup.add(hg);
    // 底部四根高耸缚结主立柱 + 中段平座格子竹架 + 挑出反翘腰檐/上檐斜撑 + 顶冠双旗杆 + 彩绸绣球红灯笼！
    const pXs = [-6.2, -2.4, 2.4, 6.2];
    for (const px of pXs) {
      const h = Math.abs(px) < 3 ? 11.4 : 9.4;
      addBox(hg, [0.95, 0.65, 0.95], [px, 0.32, 0], km.marbleLight);
      addCyl(hg, 0.16, 0.20, h, [px, 0.5 + h * 0.5, 0], km.cedarWarm, 7);
      // 两侧外张竹木斜撑（《彩楼欢门拆解示意》灵魂剪影！）
      if (Math.abs(px) > 5) {
        const s = Math.sign(px);
        addBeam(hg, [px, 5.4, 0], [px + s * 3.0, 8.2, 0], 0.08, km.cedarWarm, 5);
        addBeam(hg, [px, 7.6, 0], [px + s * 3.4, 10.6, 0], 0.08, km.cedarWarm, 5);
      }
    }
    for (const fy of [5.4, 7.4, 9.2]) {
      addBox(hg, [13.2, 0.24, 0.36], [0, fy, 0], km.cedarWarm);
      addBox(hg, [13.0, 0.42, 0.08], [0, fy - 0.34, 0.24], fy === 7.4 ? songBannerCyan : songBannerRed);
    }
    // 彩楼平座与斜格交叉竹网
    addBox(hg, [6.2, 0.22, 1.8], [0, 7.2, 0], songPalaceTimber);
    for (let xi = -2; xi <= 2; xi++) {
      addBeam(hg, [xi * 1.1, 7.4, 0.3], [xi * 1.1 + 0.9, 10.6, 0.3], 0.055, km.cedarWarm, 5);
      addBeam(hg, [xi * 1.1 + 0.9, 7.4, 0.3], [xi * 1.1, 10.6, 0.3], 0.055, km.cedarWarm, 5);
    }
    // 尖顶彩楼冠架 + 居中酒楼金匾 + 垂挂红金宫灯 + 两翼高挑酒旗！
    addBeam(hg, [-2.8, 10.6, 0], [0, 14.2, 0], 0.10, songPalaceTimber, 5);
    addBeam(hg, [2.8, 10.6, 0], [0, 14.2, 0], 0.10, songPalaceTimber, 5);
    addBox(hg, [4.6, 1.25, 0.24], [0, 8.3, 0.36], km.towerPlaque);
    for (const [lx, ly, lm] of [[-4.3, 5.2, nightLanternRed], [0, 5.2, nightLanternGold], [4.3, 5.2, nightLanternRed], [-2.0, 10.2, nightLanternGold], [2.0, 10.2, nightLanternGold]]) {
      addMountedLantern(hg, { x: lx, topY: ly, z: 0.36, mat: lm, radius: 0.38, height: 0.74, cordLen: 0.28 });
    }
    for (const sx of [-1, 1]) {
      addCyl(hg, 0.05, 0.07, 13.8, [sx * 7.4, 6.9, 0], km.cypressDark, 5);
      addBox(hg, [0.95, 2.8, 0.05], [sx * 8.0, 11.4, 0], sx > 0 ? songBannerOchre : songBannerRed);
    }
  };

  // ★ (1) 樊楼（白矾楼 / 丰乐楼）— 历史真址在「东华门外景明坊宫市」at (+335, -165)！
  //       五楼相向、三层相高、飞桥连阁 + 门首正宗北宋竹木「彩楼欢门」迎东华门横街 (z=-90)！
  let fanlouPlinthH = 1.62;
  {
    const fx = 335, fz = -165, fy = BIANLIANG_SPEC.cityGroundY;
    reserveBox(fx, fz, 64, 58);
    addBox(staticGroup, [120, 0.65, 108], [fx, fy + 0.18, fz], songStonePave, null, 6.0);
    const mainTower = buildSongGrandTower({ parent: staticGroup, x: fx, y: fy, z: fz, stories: 5, width: 22.0, depth: 19.0, style: 'northern', openSouthEntrance: true, mats, colliders, seed: 1 });
    fanlouPlinthH = mainTower.plinthH ?? fanlouPlinthH;
    addOpenCarvedDoors(mainTower.group, { cx: 0, floorY: mainTower.plinthH, doorZ: 9.06, openWidth: 5.0, doorHeight: 3.05, inwardSign: -1 });
    furnishFanlouWineHall(mainTower.group, {
      floorY: mainTower.plinthH,
      width: 21.1,
      depth: 18.1,
      height: 3.85,
      withPointLight: true,
      colliders,
      colliderTransform: { ox: fx, oz: fz, baseY: fy, yaw: 0, scale: 1 },
    });
    const wings = [[fx - 34, fz - 28], [fx + 34, fz - 28], [fx - 34, fz + 28], [fx + 34, fz + 28]];
    const bIdx = 2;
    const deckY = mainTower.floorY[bIdx];
    for (let wi = 0; wi < wings.length; wi++) {
      const [wx, wz] = wings[wi];
      const wingT = buildSongGrandTower({ parent: staticGroup, x: wx, y: fy, z: wz, stories: 4, width: 15.5, depth: 14.5, style: 'northern', mats, colliders, seed: 3 + wi });
      const sx = Math.sign(wx - fx), sz = Math.sign(wz - fz);
      const p0 = [fx + sx * (mainTower.balconyHalfW[bIdx] - 0.7), fz + sz * (mainTower.balconyHalfD[bIdx] - 0.7)];
      const p1 = [wx - sx * (wingT.balconyHalfW[bIdx] - 0.7), wz - sz * (wingT.balconyHalfD[bIdx] - 0.7)];
      buildSongArchedSkybridge({ parent: staticGroup, p0, p1, deckY, archRise: 3.0, width: 4.0, withPavilion: false, tileMat: km.greyTile, colliders });
    }
    buildSongCaiLouHuanMen(fx, fz + 48, { yaw: 0, scale: 1.35 });
  }

  // ★ (1b) 大宋教坊司（宣徽院教坊司 · 梨园乐舞大院）— 历史真址紧邻宫城东华门外、樊楼之南、潘楼之北 at (+335, -10)！
  //        含三间歇山彩门牌楼「大宋教坊司」+ 中庭莲池水榭八角重檐「霓裳露臺」歌舞大戏台（实时旋舞水袖舞姬 + 琵琶/古筝/羯鼓四部乐工）
  //        + 北侧重檐「梨園正殿」+ 东西「四部习乐回廊（大曲部/法曲部/龜茲部/鼓笛部）」+ 宣徽铜鼎檀香炉 + 绯桃杏花宫灯雅院！
  const jiaofangDancers = [];
  const jiaofangMusicians = [];
  {
    const jx = 335, jz = -10, jy = BIANLIANG_SPEC.cityGroundY;
    reserveBox(jx, jz, 58, 50);
    groundChecks.push({ name: 'song-jiaofangsi-court', x: jx, z: jz, baseY: jy - 0.5 });

    const jfStatic = new THREE.Group();
    jfStatic.name = 'song-jiaofangsi-compound';
    jfStatic.position.set(jx, jy, jz);
    staticGroup.add(jfStatic);

    // 1) 青石汉白玉大院台基与中轴玉道 (106m × 90m)
    addBox(jfStatic, [106, 0.56, 90], [0, -0.14, 0], songStonePave, null, 6.0);
    addBox(jfStatic, [12.0, 0.16, 84], [0, 0.18, 0], songYuDaoStone, null, 4.0);

    // 2) 宋式素白粉墙 + 翠绿琉璃瓦顶四面院墙（正南留 26m 宽阔牌楼广场口）
    addBox(jfStatic, [0.95, 4.2, 88], [-52.5, 2.1, 0], songPalaceWallWarm, null, 6.0);
    addBox(jfStatic, [1.55, 0.36, 88.8], [-52.5, 4.35, 0], songEmeraldGlaze);
    addBox(jfStatic, [0.95, 4.2, 88], [52.5, 2.1, 0], songPalaceWallWarm, null, 6.0);
    addBox(jfStatic, [1.55, 0.36, 88.8], [52.5, 4.35, 0], songEmeraldGlaze);
    addBox(jfStatic, [106, 4.2, 0.95], [0, 2.1, -44.5], songPalaceWallWarm, null, 6.0);
    addBox(jfStatic, [106.8, 0.36, 1.55], [0, 4.35, -44.5], songEmeraldGlaze);
    for (const sx of [-1, 1]) {
      addBox(jfStatic, [39.5, 4.2, 0.95], [sx * 32.8, 2.1, 44.5], songPalaceWallWarm, null, 5.0);
      addBox(jfStatic, [40.2, 0.36, 1.55], [sx * 32.8, 4.35, 44.5], songEmeraldGlaze);
    }

    // 3) 正南三间歇山彩门大牌楼「大宋教坊司」(local z = +44.5, world z = +34.5)
    const jfPlaqueMain = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [112, 22, 20], borderRgb: [242, 202, 92], glyphs: ['大', '宋', '教', '坊', '司'] }));
    const jfPlaqueHall = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [118, 22, 28], borderRgb: [244, 206, 98], glyphs: ['梨', '園', '正', '殿'] }));
    const jfPlaqueStage = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [108, 26, 36], borderRgb: [244, 204, 96], glyphs: ['霓', '裳', '露', '臺'] }));
    const jfPlaqueInnerStage = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [132, 24, 34], borderRgb: [246, 208, 96], glyphs: ['大', '曲', '霓', '裳'] }));
    const jfPlaqueEast1 = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [32, 54, 48], borderRgb: [236, 196, 88], glyphs: ['大', '曲', '部'] }));
    const jfPlaqueEast2 = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [32, 54, 48], borderRgb: [236, 196, 88], glyphs: ['法', '曲', '部'] }));
    const jfPlaqueWest1 = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [78, 30, 34], borderRgb: [236, 196, 88], glyphs: ['龜', '茲', '部'] }));
    const jfPlaqueWest2 = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [78, 30, 34], borderRgb: [236, 196, 88], glyphs: ['鼓', '笛', '部'] }));

    const gzGate = 44.5;
    for (const [px, ph] of [[-12.2, 8.8], [-5.2, 11.4], [5.2, 11.4], [12.2, 8.8]]) {
      addBox(jfStatic, [1.65, 1.15, 1.65], [px, 0.58, gzGate], km.marbleLight);
      addCyl(jfStatic, 0.34, 0.40, ph, [px, 0.9 + ph * 0.5, gzGate], songPalaceTimber, 10);
    }
    // 碾玉青绿斗拱额枋与朱漆大横梁
    addBox(jfStatic, [26.2, 0.85, 1.15], [0, 7.6, gzGate], songPalaceTimber);
    addBox(jfStatic, [25.6, 0.62, 0.95], [0, 8.35, gzGate], songPalaceDougong);
    addBox(jfStatic, [12.0, 0.92, 1.25], [0, 10.6, gzGate], songPalaceTimber);
    addBox(jfStatic, [11.6, 0.68, 1.05], [0, 11.35, gzGate], songPalaceDougong);
    // 醒目御赐金字巨匾「大宋教坊司」（正背双面清晰可读！）
    addBox(jfStatic, [8.6, 2.22, 0.28], [0, 9.65, gzGate + 0.56], km.cypressDark);
    const mainPlaqueMesh = addBox(jfStatic, [8.2, 1.92, 0.16], [0, 9.65, gzGate + 0.72], jfPlaqueMain);
    mainPlaqueMesh.name = 'jiaofangsi-main-plaque';
    addBox(jfStatic, [8.2, 1.92, 0.16], [0, 9.65, gzGate - 0.72], jfPlaqueMain);
    // 三重宋式反宇飞檐歇山牌楼顶
    roofBuilder(jfStatic, 14.8, 5.2, 3.0, [0, 11.75, gzGate], mats, songPalaceTile, songEmeraldGlaze);
    roofBuilder(jfStatic, 8.4, 4.2, 2.1, [-8.8, 9.0, gzGate], mats, songPalaceTile, songEmeraldGlaze);
    roofBuilder(jfStatic, 8.4, 4.2, 2.1, [8.8, 9.0, gzGate], mats, songPalaceTile, songEmeraldGlaze);
    // 门前汉白玉抱鼓石 + 宫灯 + 高挑教坊丝竹大旗
    addSongDrumStonePair(jfStatic, gzGate + 3.2, 6.2, 1.45, km.marbleLight);
    for (const [lx, ly, lm] of [[-8.6, 7.2, nightLanternRed], [-2.8, 7.2, nightLanternGold], [2.8, 7.2, nightLanternGold], [8.6, 7.2, nightLanternRed]]) {
      addMountedLantern(jfStatic, { x: lx, topY: ly, z: gzGate + 0.72, mat: lm, radius: 0.42, height: 0.82, cordLen: 0.34 });
    }
    for (const sx of [-1, 1]) {
      addCyl(jfStatic, 0.06, 0.08, 12.6, [sx * 14.6, 6.3, gzGate + 1.8], km.cypressDark, 6);
      addBox(jfStatic, [1.25, 3.6, 0.06], [sx * 15.35, 10.1, gzGate + 1.8], sx > 0 ? songBannerRed : songBannerOchre);
      colliders.push({ type: 'box', min: [jx + sx * 32.8 - 19.8, jy, jz + gzGate - 1.0], max: [jx + sx * 32.8 + 19.8, jy + 5.2, jz + gzGate + 1.0] });
    }

    // 4) 中庭「霓裳露臺 · 莲池水榭八角重檐歌舞大戏台」(local z = +6, world z = -4)
    const stZ = 6.0;
    const poolW = 30.0, poolD = 26.0;
    // 汉白玉雕栏莲池池底与实时 WebGPU 菲涅尔水镜（高程 y = 2.96，严守全城地形单一连通水系测试！）
    addBox(jfStatic, [poolW, 0.14, poolD], [0, 0.14, stZ], ditchBedMat);
    const jfPoolGeo = new THREE.PlaneGeometry(poolW - 0.6, poolD - 0.6, 2, 2);
    jfPoolGeo.rotateX(-Math.PI / 2);
    const jfPoolWater = new THREE.Mesh(jfPoolGeo, ditchWaterMat);
    jfPoolWater.position.set(jx, jy + 0.36, jz + stZ);
    jfPoolWater.userData.noConsolidate = true;
    jfPoolWater.name = 'jiaofangsi-lotus-pool-water';
    root.add(jfPoolWater);
    // 莲池四圈汉白玉雕石池岸（南北留 5.6m 宽汉白玉石桥接通！）
    for (const sx of [-1, 1]) {
      addBox(jfStatic, [0.75, 0.62, poolD + 0.8], [sx * (poolW * 0.5), 0.38, stZ], km.marbleLight);
    }
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        addBox(jfStatic, [11.6, 0.62, 0.75], [sx * 9.5, 0.38, stZ + sz * (poolD * 0.5)], km.marbleLight);
      }
    }
    // 莲池浮水翠荷叶与粉白盛莲 (24 朵，复用已有宫苑青绿材质零新增合批开销！)
    for (let li = 0; li < 24; li++) {
      const ang = (li / 24) * Math.PI * 2 + 0.13;
      const rad = 10.2 + (li % 3) * 1.15;
      const lx = Math.cos(ang) * rad;
      const lz = stZ + Math.sin(ang) * rad * 0.86;
      if (Math.abs(lx) < 3.4) continue; // 留出南北玉桥净水通道
      const padR = 0.52 + (li % 4) * 0.12;
      addCyl(jfStatic, padR, padR, 0.04, [lx, 0.40, lz], gardenShrubMat, 9);
      if (li % 2 === 0) {
        addCyl(jfStatic, 0.20, 0.09, 0.24, [lx + 0.12, 0.52, lz - 0.08], li % 4 === 0 ? peonyPinkMat : km.whitePlaster, 7);
      }
    }
    // 南北双跨汉白玉御桥（宽 5.4m，登台步梯无障碍可行走！）
    for (const bSign of [-1, 1]) {
      const bzMid = stZ + bSign * 10.6;
      addBox(jfStatic, [5.4, 0.62, 6.2], [0, 0.66, bzMid], songYuDaoStone, [bSign * 0.11, 0, 0], 3.0);
      for (const sx of [-1, 1]) {
        addBox(jfStatic, [0.24, 0.85, 6.0], [sx * 2.55, 1.24, bzMid], km.marbleLight, [bSign * 0.11, 0, 0]);
        addBox(jfStatic, [0.42, 1.32, 0.42], [sx * 2.55, 1.18, stZ + bSign * 13.2], km.marbleLight);
        addCyl(jfStatic, 0.24, 0.20, 0.50, [sx * 2.55, 2.02, stZ + bSign * 13.2], nightLanternGold, 7);
      }
    }
    // 八角汉白玉须弥座「霓裳露臺」主舞池（半径 8.8m，台面相对城基 +1.34m -> world y = 3.94m！铺织金牡丹圆毯 + 八角寻杖勾栏！）
    addCyl(jfStatic, 9.2, 9.6, 0.72, [0, 0.48, stZ], km.ashlarDark, 8);
    addCyl(jfStatic, 8.8, 9.0, 0.58, [0, 1.02, stZ], km.marbleLight, 8);
    addCyl(jfStatic, 8.4, 8.4, 0.08, [0, 1.30, stZ], km.cedarWarm, 8); // 温润楠木响板舞池地板
    // 中央绯红织金牡丹圆毯（清晰分层杜绝 Z-fighting，舞池瞬间华贵！）
    addCyl(jfStatic, 5.25, 5.25, 0.035, [0, 1.36, stZ], km.goldTrim, 24);
    addCyl(jfStatic, 4.88, 4.88, 0.045, [0, 1.375, stZ], songBannerRed, 24);
    const stageTopY = 1.34;
    registerWalkablePlatform(jfStatic, { x: 0, z: stZ, width: 16.4, depth: 16.4, topY: stageTopY, baseY: 0.0 });
    registerWalkablePlatform(jfStatic, { x: 0, z: 0, width: 90, depth: 108, topY: 0.34, baseY: -0.2 });
    // 八角朱漆立柱 + 镂空寻杖勾栏（南北桥口敞开！）+ 绣金宫幔 + 双层宫灯 + 舞台地灯与牡丹青瓷瓶！
    const octPts = [];
    for (let oct = 0; oct < 8; oct++) {
      const ang = (oct / 8) * Math.PI * 2 + Math.PI / 8;
      const cx = Math.cos(ang) * 7.65;
      const cz = stZ + Math.sin(ang) * 7.65;
      octPts.push({ ang, cx, cz });
      addBox(jfStatic, [0.85, 0.45, 0.85], [cx, stageTopY + 0.22, cz], km.marbleLight);
      addCyl(jfStatic, 0.24, 0.28, 6.8, [cx, stageTopY + 3.6, cz], songPalaceTimber, 8);
      addCyl(jfStatic, 0.34, 0.28, 0.32, [cx, stageTopY + 6.38, cz], km.goldTrim, 8);
      // 精致垂挂双层鎏金流苏宫灯（替代旧版僵硬大广告牌方板！）
      addMountedLantern(jfStatic, { x: Math.cos(ang) * 8.28, topY: stageTopY + 6.45, z: stZ + Math.sin(ang) * 8.28, mat: oct % 2 === 0 ? nightLanternRed : nightLanternGold, radius: 0.36, height: 0.72, cordLen: 0.30 });
      addMountedLantern(jfStatic, { x: Math.cos(ang) * 7.12, topY: stageTopY + 6.20, z: stZ + Math.sin(ang) * 7.12, mat: oct % 2 === 0 ? nightLanternGold : nightLanternRed, radius: 0.26, height: 0.54, cordLen: 0.56 });
      // 柱脚精致宋式「鎏金莲花宫灯熏炉座」（替代旧版粗糙大红圆锥花盆！）
      if (oct % 2 === 0) {
        const vx = Math.cos(ang) * 6.95, vz = stZ + Math.sin(ang) * 6.95;
        addBox(jfStatic, [0.46, 0.14, 0.46], [vx, stageTopY + 0.07, vz], km.cypressDark);
        addCyl(jfStatic, 0.14, 0.20, 0.34, [vx, stageTopY + 0.30, vz], km.ashlarDark, 8);
        addCyl(jfStatic, 0.22, 0.15, 0.20, [vx, stageTopY + 0.56, vz], gateBronzeStudMat, 10);
        addCyl(jfStatic, 0.17, 0.19, 0.10, [vx, stageTopY + 0.70, vz], km.goldTrim, 10);
        addCyl(jfStatic, 0.08, 0.13, 0.16, [vx, stageTopY + 0.82, vz], nightLanternGold, 8);
      }
    }
    for (let oct = 0; oct < 8; oct++) {
      const a = octPts[oct], b = octPts[(oct + 1) % 8];
      const mx = (a.cx + b.cx) * 0.5, mz = (a.cz + b.cz) * 0.5;
      const edgeLen = Math.hypot(b.cx - a.cx, b.cz - a.cz);
      const edgeYaw = Math.atan2(b.cx - a.cx, b.cz - a.cz);
      // 柱间上楣彩绸挂落帷幔 + 鎏金流苏边
      addBox(jfStatic, [0.10, 0.78, edgeLen - 0.65], [mx, stageTopY + 6.08, mz], oct % 2 === 0 ? songBannerRed : songBannerCyan, [0, edgeYaw, 0]);
      addBox(jfStatic, [0.14, 0.14, edgeLen - 0.55], [mx, stageTopY + 5.66, mz], km.goldTrim, [0, edgeYaw, 0]);
      // 除南北正桥入口外，其余六边装设宋制朱漆寻杖勾栏
      if (Math.abs(mx) > 2.2) {
        addBox(jfStatic, [0.18, 0.14, edgeLen - 0.6], [mx, stageTopY + 0.86, mz], songPalaceTimber, [0, edgeYaw, 0]);
        addBox(jfStatic, [0.12, 0.10, edgeLen - 0.6], [mx, stageTopY + 0.44, mz], km.goldTrim, [0, edgeYaw, 0]);
        addBox(jfStatic, [0.18, 0.20, edgeLen - 0.6], [mx, stageTopY + 0.14, mz], km.marbleLight, [0, edgeYaw, 0]);
      }
    }
    // 八角亭额枋与「霓裳露臺」金匾
    addCyl(jfStatic, 7.85, 7.85, 0.65, [0, stageTopY + 6.75, stZ], songPalaceDougong, 8);
    addBox(jfStatic, [4.6, 1.18, 0.18], [0, stageTopY + 6.35, stZ + 7.75], jfPlaqueStage);
    const lowerOctRoof = new THREE.Mesh(createOctagonalCurvedRoofGeometry(3.2, 10.8, 2.55, 0.55, 4, 6), songPalaceTile);
    lowerOctRoof.position.set(0, stageTopY + 7.05, stZ);
    lowerOctRoof.castShadow = true;
    lowerOctRoof.receiveShadow = true;
    jfStatic.add(lowerOctRoof);
    addCyl(jfStatic, 3.6, 3.6, 1.55, [0, stageTopY + 9.45, stZ], songPalaceDougong, 8);
    const upperOctRoof = new THREE.Mesh(createOctagonalCurvedRoofGeometry(0.18, 6.2, 3.35, 0.50, 4, 6), songEmeraldGlaze);
    upperOctRoof.position.set(0, stageTopY + 10.15, stZ);
    upperOctRoof.castShadow = true;
    upperOctRoof.receiveShadow = true;
    jfStatic.add(upperOctRoof);
    addCyl(jfStatic, 0.08, 0.34, 1.9, [0, stageTopY + 14.1, stZ], gateBronzeStudMat, 8); // 鎏金宝顶刹柱

    // ★ 霓裳露臺实时歌舞演艺班底（直挂 20 骨真骨骼表演角色 + followTransform + 飘逸真丝水袖 + 琵琶/横笛/鼓槌，绝不与人群争夺 6 槽池导致静止呆立！）
    const stageDyn = new THREE.Group();
    stageDyn.name = 'jiaofangsi-stage-performance';
    stageDyn.position.set(jx, jy + stageTopY, jz + stZ);
    dynamicGroup.add(stageDyn);

    const stageDancerPresets = [
      { arch: 'song-lady-plum', robe: 0xc84c68 },
      { arch: 'song-lady-cyan', robe: 0x3b8c84 },
      { arch: 'song-lady-ivory', robe: 0xdca04c },
      { arch: 'song-lady-celadon', robe: 0x58947a },
    ];
    for (let di = 0; di < 4; di++) {
      const dancerPivot = new THREE.Group();
      const fig = buildSongFigure({ role: 'lady', scale: 1.02, seed: 301 + di * 19, skipPooled: true });
      const dp = stageDancerPresets[di % stageDancerPresets.length];
      registerSkinnedShowcaseActor(fig, {
        archetype: dp.arch,
        role: 'lady',
        robeColor: dp.robe,
        tintStrength: 0.84,
        height: 1.65,
        walkWeight: 0.56,
        animSpeed: 0.92,
        perfMode: 'dance',
        followTransform: true,
        mountRange: 96,
        animRange: 72,
        seed: 301 + di * 19,
      });
      dancerPivot.add(fig);
      stageDyn.add(dancerPivot);
      jiaofangDancers.push({
        group: dancerPivot,
        fig,
        radius: 3.15,
        angle: (di / 4) * Math.PI * 2,
        speed: 0.58,
        phase: di * 1.57,
      });
    }
    // 舞台北缘四部乐工（20 骨真骨骼实时抚筝/抱琵琶/吹翠笛/击建鼓，绝不呆立不动！）
    const musSpecs = [
      { x: -3.4, z: -4.4, kind: 'guzheng', arch: 'song-lady-celadon', role: 'lady', robe: 0x4c8a7c, seed: 411 },
      { x: -1.2, z: -4.9, kind: 'pipa', arch: 'song-lady-cloak', role: 'lady', robe: 0xb6526c, seed: 423 },
      { x: 1.2, z: -4.9, kind: 'flute', arch: 'song-lady-ivory', role: 'lady', robe: 0xd69650, seed: 437 },
      { x: 3.4, z: -4.4, kind: 'drum', arch: 'song-scholar', role: 'scholar', robe: 0x3b6874, seed: 449 },
    ];
    for (const ms of musSpecs) {
      const mPivot = new THREE.Group();
      mPivot.position.set(ms.x, 0, ms.z);
      const mFig = buildSongFigure({ role: ms.role, scale: 1.00, seed: ms.seed, skipPooled: true });
      registerSkinnedShowcaseActor(mFig, {
        archetype: ms.arch,
        role: ms.role,
        robeColor: ms.robe,
        tintStrength: 0.84,
        height: ms.role === 'scholar' ? 1.74 : 1.64,
        perfMode: ms.kind,
        followTransform: true,
        mountRange: 96,
        animRange: 72,
        seed: ms.seed,
      });
      mPivot.add(mFig);
      if (ms.kind === 'guzheng') {
        addBox(mPivot, [1.68, 0.12, 0.42], [0, 0.78, 0.88], km.cedarWarm);
        addBox(mPivot, [1.44, 0.04, 0.26], [0, 0.86, 0.88], gateBronzeStudMat);
        for (const lx of [-0.66, 0.66]) addBox(mPivot, [0.09, 0.78, 0.34], [lx, 0.39, 0.88], km.cypressDark);
      } else if (ms.kind === 'drum') {
        addBox(mPivot, [0.92, 0.12, 0.72], [0, 0.06, 0.96], km.cypressDark);
        for (const lx of [-0.36, 0.36]) addBox(mPivot, [0.08, 0.62, 0.08], [lx, 0.40, 0.96], km.cypressDark);
        const drumBody = addCyl(mPivot, 0.40, 0.40, 0.56, [0, 0.86, 0.96], songPalaceTimber, 12);
        drumBody.rotation.z = Math.PI * 0.5;
        const drumHead = addCyl(mPivot, 0.36, 0.36, 0.60, [0, 0.86, 0.96], songYuDaoStone, 12);
        drumHead.rotation.z = Math.PI * 0.5;
      }
      stageDyn.add(mPivot);
      jiaofangMusicians.push({ group: mPivot, fig: mFig, phase: ms.seed * 0.17 });
    }

    // 5) 北轴两层重檐可步入主殿「梨園正殿 · 宣徽演乐堂」(world z = -38.5, local z = -28.5)
    //    彻底升级为真实敞开三间朱漆雕花大门 + 汉白玉无障碍中轴丹陛踏道 + 宋制编钟编磬宣徽乐堂室内 + 阶前东西双尊三足青铜宝鼎！
    {
      const hallLocalZ = -28.5;
      const hx = jx, hz = jz + hallLocalZ;
      const hallBaseY = jy + 0.20;
      const width = 48.0, depth = 19.0, terraceH = 2.2, wallH = 6.8, doorW = 7.4;
      const platW = width + 6.0, platD = depth + 5.4;
      const hg = new THREE.Group();
      hg.name = 'jiaofangsi-liyuan-main-hall';
      hg.position.set(hx, hallBaseY, hz);
      staticGroup.add(hg);

      // 两重汉白玉须弥座高台（底墩严止于 terraceH - 0.28，绝不与顶盖青石共面 Z-fighting！）
      addBox(hg, [platW, terraceH + 0.52, platD], [0, terraceH * 0.5 - 0.54, 0], km.marbleLight, null, 4.4);
      addBox(hg, [platW - 0.9, terraceH * 0.42, platD - 0.9], [0, terraceH * 0.46, 0], km.marbleWarm, null, 4.4);
      addBox(hg, [platW + 0.4, 0.28, platD + 0.4], [0, terraceH - 0.14, 0], songYuDaoStone, null, 4.4);
      registerWalkablePlatform(hg, { x: 0, z: 0, width: platW, depth: platD, topY: terraceH + 0.02, baseY: 0 });

      // 宽阔无障碍中轴丹陛石阶（宽 9.4m，自台缘 local z=-16.4 顺降落庭 local z=-11.0，与莲池北桥留足 3.3m 净空，绝无香炉堵梯！）
      const stairRun = 5.4;
      buildSongSteppedApproach(hg, {
        x: 0,
        zStart: platD * 0.5 - 0.08,
        yStart: terraceH,
        zEnd: platD * 0.5 + stairRun,
        yEnd: 0.06,
        width: 9.4,
        withSpiritWay: true,
        stepMat: songYuDaoStone,
        railMat: km.marbleLight,
      });

      // 殿前高台三面汉白玉寻杖雕栏与望柱（正中留 9.8m 宏阔丹陛踏道口，彻底消除光秃台面！）
      for (const sSide of [-1, 1]) {
        const railLen = (platW * 0.5) - 5.2;
        const railMidX = sSide * (5.2 + railLen * 0.5);
        const railZ = platD * 0.5 - 0.38;
        addBox(hg, [railLen, 0.22, 0.34], [railMidX, terraceH + 0.11, railZ], km.marbleWarm);
        addBox(hg, [railLen, 0.66, 0.18], [railMidX, terraceH + 0.54, railZ], km.marbleLight, null, 2.2);
        addBox(hg, [railLen + 0.12, 0.14, 0.30], [railMidX, terraceH + 0.94, railZ], songYuDaoStone);
        for (let ri = 0; ri <= 5; ri++) {
          const rpx = sSide * (5.2 + (ri / 5) * railLen);
          addBox(hg, [0.34, 1.24, 0.34], [rpx, terraceH + 0.62, railZ], km.marbleLight);
          addBox(hg, [0.40, 0.16, 0.40], [rpx, terraceH + 1.28, railZ], km.goldTrim);
        }
        // 东西侧缘护栏
        addBox(hg, [0.18, 0.86, platD - 0.8], [sSide * (platW * 0.5 - 0.38), terraceH + 0.43, 0], km.marbleLight, null, 2.4);
      }

      // 中空四壁 + 朱漆裙墙 + 青绿彩画额枋 + 7.4m 宽阔三间大敞朱漆雕花隔扇大门 + 垂花门罩绣金彩幔！
      const wt = 0.64;
      const sideW = (width - doorW) * 0.5;
      const sideX = (doorW + sideW) * 0.5;
      const doorH = 4.65;
      addBox(hg, [wt, wallH, depth], [-width * 0.5 + wt * 0.5, terraceH + wallH * 0.5, 0], songPalaceWallWarm, null, 5.0);
      addBox(hg, [wt, wallH, depth], [width * 0.5 - wt * 0.5, terraceH + wallH * 0.5, 0], songPalaceWallWarm, null, 5.0);
      addBox(hg, [width, wallH, wt], [0, terraceH + wallH * 0.5, -depth * 0.5 + wt * 0.5], songPalaceWallWarm, null, 5.0);
      for (const sSide of [-1, 1]) {
        addBox(hg, [sideW, wallH, wt], [sSide * sideX, terraceH + wallH * 0.5, depth * 0.5 - wt * 0.5], songPalaceWallWarm, null, 5.0);
        // 正面朱漆裙墙 + 碾玉青绿彩画腰枋 + 雕花格扇窗（消除光秃大白墙！）
        addBox(hg, [sideW + 0.12, 1.55, 0.24], [sSide * sideX, terraceH + 0.78, depth * 0.5 + 0.04], songPalaceTimber, null, 4.0);
        addBox(hg, [sideW + 0.18, 0.32, 0.28], [sSide * sideX, terraceH + 1.66, depth * 0.5 + 0.06], songPalaceDougong);
        addBox(hg, [sideW + 0.18, 0.44, 0.28], [sSide * sideX, terraceH + wallH - 0.36, depth * 0.5 + 0.06], songPalaceDougong);
        addBox(hg, [Math.max(3.6, sideW - 2.2), wallH * 0.48, 0.20], [sSide * sideX, terraceH + 3.45, depth * 0.5 + 0.10], nightWindowGlow, null, [2.0, 2.2]);
        // 正门两侧朱漆门柱 + 垂悬绯红绣金宫幔 + 迎宾暖光宫灯！
        const dpx = sSide * (doorW * 0.5 + 0.24);
        addCyl(hg, 0.34, 0.40, wallH, [dpx, terraceH + wallH * 0.5, depth * 0.5 + 0.65], songPalaceTimber, 8);
        addBox(hg, [0.98, 0.36, 0.98], [dpx, terraceH + 0.18, depth * 0.5 + 0.65], km.marbleLight);
        addBox(hg, [1.05, 3.85, 0.14], [sSide * (doorW * 0.5 - 0.48), terraceH + 2.85, depth * 0.5 + 0.46], songBannerRed);
        addBox(hg, [1.10, 0.16, 0.18], [sSide * (doorW * 0.5 - 0.48), terraceH + 0.96, depth * 0.5 + 0.48], km.goldTrim);
        addMountedLantern(hg, { x: dpx + sSide * 0.85, topY: terraceH + wallH - 0.65, z: depth * 0.5 + 0.95, mat: nightLanternRed, radius: 0.40, height: 0.78, cordLen: 0.32 });
        addMountedLantern(hg, { x: sSide * (doorW * 0.5 + 5.8), topY: terraceH + wallH - 0.65, z: depth * 0.5 + 0.95, mat: nightLanternGold, radius: 0.36, height: 0.72, cordLen: 0.32 });
      }
      addBox(hg, [doorW, wallH - doorH, wt], [0, terraceH + doorH + (wallH - doorH) * 0.5, depth * 0.5 - wt * 0.5], songPalaceTimber);
      addBox(hg, [doorW + 1.2, 0.34, 0.92], [0, terraceH + doorH + 0.18, depth * 0.5 + 0.28], songPalaceDougong);
      addOpenCarvedDoors(hg, { cx: 0, floorY: terraceH, doorZ: depth * 0.5 - wt * 0.5, openWidth: doorW - 0.30, doorHeight: doorH, inwardSign: -1 });

      // 外周宏阔朱漆檐柱 + 碾玉青绿斗拱 + 「梨園正殿」金匾 + 重檐歇山大屋顶
      const cols = 8;
      for (let i = 0; i <= cols; i++) {
        const cx0 = -width * 0.48 + (i / cols) * width * 0.96;
        if (Math.abs(cx0) < doorW * 0.5 + 0.55) continue;
        for (const sz of [-depth * 0.5 - 0.65, depth * 0.5 + 0.65]) {
          addCyl(hg, 0.36, 0.42, wallH, [cx0, terraceH + wallH * 0.5, sz], songPalaceTimber, 8);
          addBox(hg, [1.02, 0.38, 1.02], [cx0, terraceH + 0.19, sz], km.marbleLight);
        }
      }
      addDougongBracketRow(hg, { width: width + 1.4, depth: depth + 1.4, y: terraceH + wallH - 0.22, countX: cols + 2, countZ: 5, scale: 1.18, mat: songPalaceDougong });
      addBox(hg, [6.2, 1.56, 0.22], [0, terraceH + wallH - 0.65, depth * 0.5 + 0.72], km.cypressDark);
      addBox(hg, [5.85, 1.32, 0.24], [0, terraceH + wallH - 0.65, depth * 0.5 + 0.76], jfPlaqueHall);

      roofBuilder(hg, width + 8.8, depth + 7.8, 4.6, [0, terraceH + wallH - 0.15, 0], mats, songPalaceTile, songEmeraldGlaze);
      const uW = width * 0.78, uD = depth * 0.74, uH = 4.3, uY = terraceH + wallH + 3.9;
      addBox(hg, [uW, uH, uD], [0, uY, 0], songPalaceWallWarm, null, 5.0);
      addBox(hg, [uW - 2.6, 2.25, 0.18], [0, uY + 0.1, uD * 0.5 + 0.10], nightWindowGlow, null, [2.2, 2.4]);
      addDougongBracketRow(hg, { width: uW, depth: uD, y: uY + uH * 0.5 - 0.15, countX: cols, countZ: 4, scale: 1.08, mat: songPalaceDougong });
      roofBuilder(hg, uW + 7.0, uD + 6.4, 7.0, [0, uY + uH * 0.5 - 0.1, 0], mats, songPalaceTile, songEmeraldGlaze);

      const colTx = { ox: hx, oz: hz, baseY: hallBaseY, yaw: 0, scale: 1 };
      furnishJiaofangMusicHall(hg, {
        cx: 0,
        floorY: terraceH,
        cz: 0,
        width: width - 1.4,
        depth: depth - 1.4,
        height: wallH,
        plaqueMat: jfPlaqueInnerStage,
        withPointLight: true,
        colliders,
        colliderTransform: colTx,
      });

      // 台基实体石墩 + 分片四壁（中门 7.4m 净空敞开可步入！）+ 屋顶碰撞体
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, 0, -0.4, 0, platW - 0.4, terraceH + 0.12, platD - 0.4);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, -width * 0.5 + wt * 0.5, terraceH - 0.05, 0, wt + 0.25, wallH + 0.3, depth);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, width * 0.5 - wt * 0.5, terraceH - 0.05, 0, wt + 0.25, wallH + 0.3, depth);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, -sideX, terraceH - 0.05, depth * 0.5 - wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, sideX, terraceH - 0.05, depth * 0.5 - wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, 0, terraceH - 0.05, -depth * 0.5 + wt * 0.5, width, wallH + 0.3, wt + 0.25);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, 0, terraceH + wallH - 0.1, 0, width + 3.0, 13.5, depth + 3.0);
      buildings.push({ x: hx, z: hz, width, depth, kind: 'jiaofangsi-main-hall' });

      // 殿外前廊喜庆丝绸欢门彩帷 + 高台牡丹花箱 + 阶前东西双座「御苑汉白玉太湖赏石牡丹花缸」（自然球簇枝叶与多瓣花朵，告别蛋糕桶感！）
      for (const sSide of [-1, 1]) {
        const pxEdge = sSide * 11.2;
        const pzEdge = -12.6;
        // 汉白玉方池须弥座 + 太湖奇石 + 成簇翠叶与错落牡丹花苞
        addBox(jfStatic, [3.0, 0.44, 3.0], [pxEdge, 0.22, pzEdge], km.marbleLight);
        addBox(jfStatic, [2.5, 0.32, 2.5], [pxEdge, 0.58, pzEdge], km.marbleWarm);
        addBox(jfStatic, [2.15, 0.14, 2.15], [pxEdge, 0.78, pzEdge], gardenLoamMat);
        addBox(jfStatic, [0.58, 0.92, 0.48], [pxEdge, 1.24, pzEdge], km.ashlarDark, [0.06, 0.32, -0.05]);
        for (const [ox, oy, oz, bm, r0] of [
          [-0.55, 1.02, 0.48, peonyCrimsonMat, 0.24],
          [0.54, 1.04, 0.42, peonyPinkMat, 0.22],
          [-0.48, 0.98, -0.46, peonyGoldMat, 0.22],
          [0.52, 1.00, -0.44, peonyCrimsonMat, 0.24],
          [0.05, 1.12, 0.62, peonyPinkMat, 0.20],
        ]) {
          addCyl(jfStatic, 0.34, 0.44, 0.34, [pxEdge + ox, oy, pzEdge + oz], gardenShrubMat, 7);
          const fCluster = new THREE.Mesh(new THREE.DodecahedronGeometry(r0, 0), bm);
          fCluster.position.set(pxEdge + ox, oy + 0.24, pzEdge + oz);
          jfStatic.add(fCluster);
        }
        // 高台玉栏内鎏金牡丹花盆 & 喜庆绸幔
        addBox(jfStatic, [4.8, 0.56, 1.15], [sSide * 9.8, terraceH + 0.28, depth * 0.5 + 1.25], km.marbleWarm);
        for (const bx0 of [-1.5, 0, 1.5]) {
          addCyl(jfStatic, 0.42, 0.54, 0.36, [sSide * 9.8 + bx0, terraceH + 0.74, depth * 0.5 + 1.25], gardenShrubMat, 7);
          addCyl(jfStatic, 0.22, 0.14, 0.22, [sSide * 9.8 + bx0, terraceH + 1.02, depth * 0.5 + 1.25], bx0 === 0 ? peonyCrimsonMat : peonyPinkMat, 6);
        }
        addBox(hg, [sideW - 1.2, 0.68, 0.14], [sSide * (sideX + 0.4), terraceH + wallH - 0.88, depth * 0.5 + 0.62], sSide > 0 ? songBannerRed : songBannerCyan);
        addBox(hg, [sideW - 1.0, 0.12, 0.18], [sSide * (sideX + 0.4), terraceH + wallH - 1.22, depth * 0.5 + 0.64], km.goldTrim);
      }
    }

    // 6) 东西两翼双层敞轩「四部习乐赏舞重廊」（东：大曲部/法曲部；西：龜茲部/鼓笛部）
    //    彻底告别死板白盒子！一层朱漆美人靠敞廊 + 赏乐茶座 + 二层退台勾栏听曲雅座重檐 + 8 名 3A 活态观舞雅客与乐师！
    const jfAudienceGroup = new THREE.Group();
    jfAudienceGroup.name = 'jiaofangsi-gallery-audience';
    jfAudienceGroup.position.set(jx, jy, jz);
    dynamicGroup.add(jfAudienceGroup);

    for (const [side, p1, p2] of [[1, jfPlaqueEast1, jfPlaqueEast2], [-1, jfPlaqueWest1, jfPlaqueWest2]]) {
      const wx = side * 40.5;
      const rotY = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      const frontColX = wx - side * 5.6;   // 临池敞轩前廊柱线 (x = ±34.9)
      const innerWallX = wx - side * 1.4;  // 退后 4.2m 的后厢墙（留出宽敞敞轩观舞游廊！）
      // 廊台基座（分层防共面）
      addBox(jfStatic, [12.4, 0.72, 46.8], [wx, 0.36, 4.0], km.marbleLight, null, 4.0);
      registerWalkablePlatform(jfStatic, { x: wx, z: 4.0, width: 12.4, depth: 46.8, topY: 0.72, baseY: 0.0 });
      // 后厢建筑主体（一层）
      addBox(jfStatic, [6.6, 4.8, 44.0], [wx + side * 2.2, 3.12, 4.0], songPalaceWallWarm, null, 5.0);
      addBox(jfStatic, [6.76, 1.25, 44.2], [wx + side * 2.2, 1.35, 4.0], songPalaceTimber, null, 4.0);
      // 敞轩通长青绿斗拱额枋 + 垂挂绯红/翠绿绸幔
      addBox(jfStatic, [0.46, 0.56, 44.8], [frontColX, 5.18, 4.0], songPalaceDougong);
      addBox(jfStatic, [0.16, 0.72, 44.2], [frontColX - side * 0.14, 4.58, 4.0], side > 0 ? songBannerRed : songBannerCyan);
      addBox(jfStatic, [0.20, 0.12, 44.2], [frontColX - side * 0.16, 4.20, 4.0], km.goldTrim);
      for (let kz = -16; kz <= 24; kz += 5.0) {
        addBox(jfStatic, [0.68, 0.34, 0.68], [frontColX, 0.89, kz], km.marbleLight);
        addCyl(jfStatic, 0.20, 0.24, 4.6, [frontColX, 3.05, kz], songPalaceTimber, 8);
        // 临池敞轩雕花格扇暖窗
        if (kz < 24) {
          const midZ = kz + 2.5;
          addBox(jfStatic, [0.18, 2.75, 3.4], [innerWallX + side * 0.2, 2.95, midZ], nightWindowGlow, null, [1.8, 2.0]);
          addMountedLantern(jfStatic, { x: frontColX - side * 0.48, topY: 4.95, z: midZ, mat: (Math.round(kz) % 2 === 0) ? nightLanternGold : nightLanternRed, radius: 0.30, height: 0.60, cordLen: 0.24 });
          // 除中央登廊口外，装设宋式「美人靠」曲栏与观舞赏茶圆案！
          if (Math.abs(midZ - 6.0) > 3.2) {
            addBox(jfStatic, [0.52, 0.42, 4.4], [frontColX + side * 0.22, 0.94, midZ], km.cedarWarm); // 美人靠座板
            addBox(jfStatic, [0.14, 0.62, 4.4], [frontColX - side * 0.04, 1.38, midZ], songPalaceTimber, [0, 0, side * 0.18]); // 寻杖靠背
            if (Math.abs(midZ - 16.0) < 12.0) {
              addBox(jfStatic, [0.92, 0.72, 1.45], [frontColX + side * 1.9, 1.08, midZ], km.darkWalnut); // 观乐茶案
              addCyl(jfStatic, 0.11, 0.14, 0.24, [frontColX + side * 1.9, 1.54, midZ - 0.18], songEmeraldGlaze, 7); // 青瓷茶壶
            }
          }
        }
      }
      // 一层腰檐 + 二层退台「勾栏听曲雅座」重楼！
      roofBuilder(jfStatic, 13.6, 47.4, 2.0, [wx, 5.50, 4.0], mats, songPalaceTile, songEmeraldGlaze);
      addBox(jfStatic, [8.4, 3.6, 40.4], [wx + side * 1.2, 8.2, 4.0], songPalaceWallWarm, null, 5.0);
      addBox(jfStatic, [0.22, 0.85, 41.2], [wx - side * 4.4, 6.95, 4.0], songPalaceTimber); // 二层勾栏
      addBox(jfStatic, [0.26, 0.12, 41.4], [wx - side * 4.4, 7.42, 4.0], km.goldTrim);
      for (let kz = -14; kz <= 22; kz += 6.0) {
        addCyl(jfStatic, 0.16, 0.18, 3.6, [wx - side * 4.35, 8.2, kz], songPalaceTimber, 7);
        addBox(jfStatic, [0.16, 2.0, 3.8], [wx - side * 3.05, 8.2, kz + 2.5], nightWindowGlow, null, [1.8, 1.8]);
        addMountedLantern(jfStatic, { x: wx - side * 4.75, topY: 9.75, z: kz + 2.5, mat: (Math.round(kz) % 2 === 0) ? nightLanternRed : nightLanternGold, radius: 0.26, height: 0.52, cordLen: 0.20 });
      }
      addBox(jfStatic, [3.6, 0.96, 0.18], [frontColX - side * 0.24, 5.38, -5.5], p1, [0, rotY, 0]);
      addBox(jfStatic, [3.6, 0.96, 0.18], [frontColX - side * 0.24, 5.38, 13.5], p2, [0, rotY, 0]);
      roofBuilder(jfStatic, 11.4, 44.2, 3.1, [wx + side * 0.4, 10.05, 4.0], mats, songPalaceTile, songEmeraldGlaze);
      colliders.push({ type: 'box', min: [jx + wx + (side > 0 ? -1.4 : -5.6), jy, jz - 19], max: [jx + wx + (side > 0 ? 5.6 : 1.4), jy + 13.2, jz + 27] });

      // 敞轩观舞雅客与四部乐师（一层 4 名 + 二层听曲雅座 2 名，接入 20 骨赏舞摇扇/举盏动作，绝不僵立！）
      for (const [idx, [az, arch, role, robe, pm]] of [
        [-6.5, 'song-scholar', 'scholar', 0x426f76, 'fan'],
        [1.0, 'song-lady-plum', 'lady', 0xc86472, 'watch'],
        [11.0, 'song-official', 'courtOfficial', 0x7c2d2a, 'toast'],
        [18.5, 'song-lady-celadon', 'lady', 0x4c8a7a, 'fan'],
      ].entries()) {
        const sd = 520 + (side > 0 ? 40 : 0) + idx * 13;
        const useShowcase = idx === 1 || idx === 2;
        const fig = buildSongFigure({ role, scale: 1.00, robeColor: robe, seed: sd, skipPooled: useShowcase });
        if (useShowcase) {
          registerSkinnedShowcaseActor(fig, {
            archetype: arch,
            role,
            robeColor: robe,
            tintStrength: 0.84,
            perfMode: pm,
            followTransform: true,
            mountRange: 80,
            animRange: 64,
            seed: sd,
          });
        }
        fig.position.set(frontColX + side * 1.15, 0.72, az);
        fig.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        jfAudienceGroup.add(fig);
      }
      for (const [idx, [az, role, robe]] of [
        [-2.0, 'lady', 0xd69652],
        [12.0, 'scholar', 0x3b6672],
      ].entries()) {
        const uFig = buildSongFigure({ role, scale: 1.00, robeColor: robe, seed: 570 + (side > 0 ? 20 : 0) + idx * 17 });
        uFig.position.set(wx - side * 3.85, 6.52, az);
        uFig.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        jfAudienceGroup.add(uFig);
      }
    }

    // 7) 庭院四角皇家汉白玉「太湖赏石牡丹花坛」+ 迎宾侍女雅客 + 古银杏绯桃宫灯
    for (const [fx, fz] of [[-23.5, 25.0], [23.5, 25.0], [-23.5, -13.5], [23.5, -13.5]]) {
      addBox(jfStatic, [5.6, 0.48, 5.6], [fx, 0.24, fz], km.marbleLight);
      addBox(jfStatic, [5.0, 0.32, 5.0], [fx, 0.56, fz], km.marbleWarm);
      addBox(jfStatic, [4.5, 0.14, 4.5], [fx, 0.74, fz], gardenLoamMat);
      for (const cx0 of [-2.4, 2.4]) for (const cz0 of [-2.4, 2.4]) {
        addBox(jfStatic, [0.34, 0.92, 0.34], [fx + cx0, 0.46, fz + cz0], km.marbleLight);
      }
      // 居中立太湖玲珑赏石（错落峰石）
      addBox(jfStatic, [1.05, 1.55, 0.85], [fx, 1.48, fz], km.ashlarDark, [0.08, 0.35, -0.06]);
      addBox(jfStatic, [0.72, 1.05, 0.65], [fx + 0.52, 1.24, fz - 0.32], km.marbleWarm, [-0.10, 0.72, 0.12]);
      // 环石多层次翠绿花丛与成簇牡丹小花苞（告别旧版扁平冰球圆柱！）
      for (let bi = 0; bi < 8; bi++) {
        const ba = (bi / 8) * Math.PI * 2 + 0.28;
        const br = 1.45 + (bi % 2) * 0.32;
        const bx = fx + Math.cos(ba) * br;
        const bz = fz + Math.sin(ba) * br;
        const bMat = bi % 3 === 0 ? peonyCrimsonMat : (bi % 3 === 1 ? peonyPinkMat : peonyGoldMat);
        addCyl(jfStatic, 0.48, 0.62, 0.38, [bx, 0.96, bz], gardenShrubMat, 7);
        for (const [px0, py0, pz0] of [[0, 0.24, 0], [0.22, 0.18, 0.16], [-0.20, 0.16, -0.18]]) {
          addCyl(jfStatic, 0.14, 0.08, 0.14, [bx + px0, 1.04 + py0, bz + pz0], bMat, 6);
        }
      }
    }
    // 南牌楼迎宾宣徽侍女与入苑赏舞贵客（4 名 3A 活态人物！）
    for (const [gx, gz, gyaw, arch, role, robe, pm, sd] of [
      [-6.8, 36.5, 0.25, 'song-lady-plum', 'lady', 0xc95e68, 'fan', 601],
      [6.8, 36.5, -0.25, 'song-lady-cyan', 'lady', 0x4b8a7c, 'watch', 607],
      [-5.2, 24.5, 0.15, 'song-scholar', 'scholar', 0x3f6874, 'fan', 613],
      [5.4, 26.2, -0.20, 'song-merchant', 'merchant', 0x865436, 'watch', 619],
    ]) {
      const gFig = buildSongFigure({ role, scale: 1.00, robeColor: robe, seed: sd, skipPooled: true });
      registerSkinnedShowcaseActor(gFig, {
        archetype: arch,
        role,
        robeColor: robe,
        tintStrength: 0.84,
        perfMode: pm,
        followTransform: true,
        mountRange: 80,
        animRange: 64,
        seed: sd,
      });
      gFig.position.set(gx, 0.26, gz);
      gFig.rotation.y = gyaw;
      jfAudienceGroup.add(gFig);
    }

    buildAncientGnarledGinkgo(staticGroup, jx - 28, jy + 0.16, jz - 22, 1.95, 71);
    buildAncientGnarledGinkgo(staticGroup, jx + 28, jy + 0.16, jz - 22, 1.90, 73);
    for (const [tx, tz, sc, pink] of [
      [jx - 26, jz + 28, 1.24, true], [jx + 26, jz + 28, 1.22, false],
      [jx - 24, jz + 50, 1.22, true], [jx + 24, jz + 50, 1.18, true],
      [jx - 38, jz + 49, 1.16, false], [jx + 38, jz + 49, 1.16, false],
    ]) {
      addFloweringBlossomTree(tx, tz, sc, pink);
    }
    for (const [lx, lz] of [
      [jx - 18, jz + 32], [jx + 18, jz + 32],
      [jx - 20, jz + 6], [jx + 20, jz + 6],
      [jx - 18, jz - 14], [jx + 18, jz - 14],
    ]) {
      addGardenLanternPost(lx, lz, (lx + lz) % 2 === 0);
    }
  }

  // ★ (2) 大相国寺（北宋天下第一皇家大刹与万姓交易大集）— 历史真址在「州桥之东、汴河大街北」at (+265, +305)！
  //        宏伟三进可步入中轴大殿：一进穿堂「天王宝殿」(弥勒/韦陀/四大天王) -> 二进重檐「大雄宝殿」(横三世佛巨像) ->
  //        三进重阁「资圣藏经宝阁」(观音金像/龙藏经橱) + 东西「罗汉堂/伽蓝殿」+ 东西钟鼓楼 + 全套防穿模碰撞！
  let daXiangguoRef = null;
  {
    const tx = 265, tz = 305, ty = BIANLIANG_SPEC.cityGroundY;
    reserveBox(tx, tz, 76, 66);
    addBox(staticGroup, [144, 2.0, 124], [tx, ty - 0.6, tz], songStonePave, null, 6.0);
    // 寺院四面宏阔粉墙（南墙留 28m 宽山门广场通口）+ 实心防穿模碰撞体
    for (const sx of [-71, 71]) {
      addBox(staticGroup, [1.2, 5.4, 122], [tx + sx, ty + 2.6, tz], songPalaceWallWarm, null, 6.0);
      pushLocalObbCollider(colliders, tx, tz, ty, 0, 1, sx, -0.2, 0, 1.4, 5.8, 122);
    }
    addBox(staticGroup, [142, 5.4, 1.2], [tx, ty + 2.6, tz - 61], songPalaceWallWarm, null, 6.0);
    pushLocalObbCollider(colliders, tx, tz, ty, 0, 1, 0, -0.2, -61, 142, 5.8, 1.4);
    for (const sx of [-44, 44]) {
      addBox(staticGroup, [54, 5.0, 1.2], [tx + sx, ty + 2.4, tz + 60], songPalaceWallWarm, null, 5.0);
      pushLocalObbCollider(colliders, tx, tz, ty, 0, 1, sx, -0.2, 60, 54, 5.4, 1.4);
    }

    const hallBaseY = ty + 0.30;
    const buildEnterableSanctuaryHall = ({
      hx, hz, width, depth, terraceH = 2.0, wallH = 6.2, doorW = 5.4,
      doubleEave = true, passThrough = false, tileMat = songPalaceTile, ridgeMat = songEmeraldGlaze,
      plaqueMat = null, furnishFn = null,
    }) => {
      const hg = new THREE.Group();
      hg.position.set(hx, hallBaseY, hz);
      staticGroup.add(hg);
      const platW = width + 5.6, platD = depth + 5.4;
      // 底层汉白玉墩顶面严止于 terraceH - 0.28，彻底消除与顶层青白石面砖共面 Z-fighting！
      addBox(hg, [platW, terraceH + 0.52, platD], [0, terraceH * 0.5 - 0.54, 0], km.marbleLight, null, 4.4);
      addBox(hg, [platW - 0.8, terraceH * 0.42, platD - 0.8], [0, terraceH * 0.48, 0], km.marbleWarm, null, 4.4);
      addBox(hg, [platW + 0.4, 0.28, platD + 0.4], [0, terraceH - 0.14, 0], songYuDaoStone, null, 4.4);
      registerWalkablePlatform(hg, { x: 0, z: 0, width: platW, depth: platD, topY: terraceH + 0.02, baseY: 0 });
      const stairRun = Math.max(2.6, terraceH * 1.95);
      const stairW = Math.min(10.0, doorW + 2.4);
      buildSongSteppedApproach(hg, {
        x: 0, zStart: platD * 0.5 - 0.08, yStart: terraceH, zEnd: platD * 0.5 + stairRun, yEnd: 0.04,
        width: stairW, withSpiritWay: doubleEave && !passThrough, stepMat: songYuDaoStone, railMat: km.marbleLight,
      });
      if (passThrough) {
        buildSongSteppedApproach(hg, {
          x: 0, zStart: -platD * 0.5 + 0.08, yStart: terraceH, zEnd: -platD * 0.5 - stairRun, yEnd: 0.04,
          width: stairW, withSpiritWay: false, stepMat: songYuDaoStone, railMat: km.marbleLight,
        });
      }
      // 中空四壁 + 大敞朱漆雕花大门（穿堂殿南北双敞门直通！）
      const wt = 0.62;
      const sideW = (width - doorW) * 0.5;
      const sideX = (doorW + sideW) * 0.5;
      const doorH = Math.min(wallH - 1.25, 4.25);
      addBox(hg, [wt, wallH, depth], [-width * 0.5 + wt * 0.5, terraceH + wallH * 0.5, 0], songPalaceWallWarm, null, 5.0);
      addBox(hg, [wt, wallH, depth], [width * 0.5 - wt * 0.5, terraceH + wallH * 0.5, 0], songPalaceWallWarm, null, 5.0);
      for (const sSide of [-1, 1]) {
        addBox(hg, [sideW, wallH, wt], [sSide * sideX, terraceH + wallH * 0.5, depth * 0.5 - wt * 0.5], songPalaceWallWarm, null, 5.0);
      }
      addBox(hg, [doorW, wallH - doorH, wt], [0, terraceH + doorH + (wallH - doorH) * 0.5, depth * 0.5 - wt * 0.5], songPalaceTimber);
      addOpenCarvedDoors(hg, { cx: 0, floorY: terraceH, doorZ: depth * 0.5 - wt * 0.5, openWidth: doorW - 0.25, doorHeight: doorH, inwardSign: -1 });
      if (passThrough) {
        for (const sSide of [-1, 1]) {
          addBox(hg, [sideW, wallH, wt], [sSide * sideX, terraceH + wallH * 0.5, -depth * 0.5 + wt * 0.5], songPalaceWallWarm, null, 5.0);
        }
        addBox(hg, [doorW, wallH - doorH, wt], [0, terraceH + doorH + (wallH - doorH) * 0.5, -depth * 0.5 + wt * 0.5], songPalaceTimber);
        addOpenCarvedDoors(hg, { cx: 0, floorY: terraceH, doorZ: -depth * 0.5 + wt * 0.5, openWidth: doorW - 0.25, doorHeight: doorH, inwardSign: 1 });
      } else {
        addBox(hg, [width, wallH, wt], [0, terraceH + wallH * 0.5, -depth * 0.5 + wt * 0.5], songPalaceWallWarm, null, 5.0);
      }
      // 外周宏阔朱漆檐柱 + 暖光花窗 + 斗拱 + 重檐九脊歇山大顶
      const cols = Math.max(4, Math.round(width / 6.0));
      for (let i = 0; i <= cols; i++) {
        const cx = -width * 0.48 + (i / cols) * width * 0.96;
        if (Math.abs(cx) < doorW * 0.5 + 0.5) continue;
        for (const sz of [-depth * 0.5 - 0.6, depth * 0.5 + 0.6]) {
          addCyl(hg, 0.34, 0.40, wallH, [cx, terraceH + wallH * 0.5, sz], songPalaceTimber, 8);
          addBox(hg, [0.95, 0.36, 0.95], [cx, terraceH + 0.18, sz], km.marbleLight);
        }
      }
      for (const sSide of [-1, 1]) {
        addBox(hg, [Math.max(2.6, sideW - 2.4), wallH * 0.45, 0.18], [sSide * sideX, terraceH + wallH * 0.52, depth * 0.5 + 0.08], nightWindowGlow);
      }
      addDougongBracketRow(hg, { width: width + 1.4, depth: depth + 1.4, y: terraceH + wallH - 0.22, countX: cols + 2, countZ: 5, scale: 1.15, mat: songPalaceDougong });
      if (plaqueMat) {
        addBox(hg, [5.4, 1.38, 0.20], [0, terraceH + wallH - 0.55, depth * 0.5 + 0.72], km.cypressDark);
        addBox(hg, [5.0, 1.15, 0.24], [0, terraceH + wallH - 0.55, depth * 0.5 + 0.76], plaqueMat);
      }
      if (doubleEave) {
        roofBuilder(hg, width + 8.6, depth + 7.6, 4.4, [0, terraceH + wallH - 0.15, 0], mats, tileMat, ridgeMat);
        const uW = width * 0.78, uD = depth * 0.74, uH = 4.2, uY = terraceH + wallH + 3.8;
        addBox(hg, [uW, uH, uD], [0, uY, 0], songPalaceWallWarm, null, 5.0);
        addBox(hg, [uW - 2.4, 2.2, 0.18], [0, uY + 0.1, uD * 0.5 + 0.10], nightWindowGlow);
        addDougongBracketRow(hg, { width: uW, depth: uD, y: uY + uH * 0.5 - 0.15, countX: cols, countZ: 4, scale: 1.05, mat: songPalaceDougong });
        roofBuilder(hg, uW + 6.8, uD + 6.2, 6.8, [0, uY + uH * 0.5 - 0.1, 0], mats, tileMat, ridgeMat);
      } else {
        roofBuilder(hg, width + 6.8, depth + 6.2, 5.0, [0, terraceH + wallH - 0.12, 0], mats, tileMat, ridgeMat);
      }
      const colTx = { ox: hx, oz: hz, baseY: hallBaseY, yaw: 0, scale: 1 };
      if (furnishFn) furnishFn(hg, colTx, terraceH, width - 1.2, depth - 1.2, wallH);

      // 台基实体石墩 + 分片四壁 + 屋顶防飞穿精确碰撞体
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, 0, -0.4, 0, platW - 0.4, terraceH + 0.12, platD - 0.4);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, -width * 0.5 + wt * 0.5, terraceH - 0.05, 0, wt + 0.25, wallH + 0.3, depth);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, width * 0.5 - wt * 0.5, terraceH - 0.05, 0, wt + 0.25, wallH + 0.3, depth);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, -sideX, terraceH - 0.05, depth * 0.5 - wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, sideX, terraceH - 0.05, depth * 0.5 - wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
      if (passThrough) {
        pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, -sideX, terraceH - 0.05, -depth * 0.5 + wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
        pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, sideX, terraceH - 0.05, -depth * 0.5 + wt * 0.5, sideW, wallH + 0.3, wt + 0.25);
      } else {
        pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, 0, terraceH - 0.05, -depth * 0.5 + wt * 0.5, width, wallH + 0.3, wt + 0.25);
      }
      pushLocalObbCollider(colliders, hx, hz, hallBaseY, 0, 1, 0, terraceH + wallH - 0.1, 0, width + 3.0, doubleEave ? 13.5 : 6.2, depth + 3.0);
      buildings.push({ x: hx, z: hz, width, depth, kind: 'da-xiangguo-hall' });
    };

    const pXiangguoMain = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [118, 24, 18], borderRgb: [244, 204, 96], glyphs: ['大', '相', '國', '寺'] }));
    const pXiangguoTianwang = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [36, 46, 52], borderRgb: [238, 198, 90], glyphs: ['天', '王', '寶', '殿'] }));
    const pXiangguoZisheng = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [32, 48, 44], borderRgb: [238, 198, 90], glyphs: ['資', '聖', '藏', '經'] }));

    // 1) 一进穿堂可步入「天王宝殿」 (z = tz + 42)
    buildEnterableSanctuaryHall({
      hx: tx, hz: tz + 42, width: 34, depth: 14, terraceH: 1.5, wallH: 5.6, doorW: 5.4,
      doubleEave: false, passThrough: true, tileMat: km.greyTile, ridgeMat: km.ridgeDark,
      plaqueMat: pXiangguoTianwang,
      furnishFn: (hg, colTx, fy0, iw, id, ih) => furnishTianwangOrLingguanHall(hg, {
        cx: 0, floorY: fy0, cz: 0, width: iw, depth: id, height: ih, mode: 'buddhist', withPointLight: false, colliders, colliderTransform: colTx,
      }),
    });
    // 2) 二进宏伟可步入主殿「大雄宝殿」 (z = tz - 4，横三世佛巨像!)
    buildEnterableSanctuaryHall({
      hx: tx, hz: tz - 4, width: 46, depth: 22, terraceH: 2.6, wallH: 7.4, doorW: 6.4,
      doubleEave: true, passThrough: false, tileMat: songPalaceTile, ridgeMat: songEmeraldGlaze,
      plaqueMat: pXiangguoMain,
      furnishFn: (hg, colTx, fy0, iw, id, ih) => furnishTempleBuddhaHall(hg, {
        cx: 0, floorY: fy0, cz: 0, width: iw, depth: id, height: ih, tripleBuddha: true, statueScale: 1.48, withPointLight: true, colliders, colliderTransform: colTx,
      }),
    });
    // 3) 三进宏伟可步入后阁「资圣藏经宝阁」 (z = tz - 44，慈航观音像与龙藏经橱!)
    buildEnterableSanctuaryHall({
      hx: tx, hz: tz - 44, width: 34, depth: 14, terraceH: 2.0, wallH: 5.8, doorW: 4.8,
      doubleEave: true, passThrough: false, tileMat: songPalaceTile, ridgeMat: songEmeraldGlaze,
      plaqueMat: pXiangguoZisheng,
      furnishFn: (hg, colTx, fy0, iw, id, ih) => furnishRearSanctumHall(hg, {
        cx: 0, floorY: fy0, cz: 0, width: iw, depth: id, height: ih, mode: 'sutra', withPointLight: true, colliders, colliderTransform: colTx,
      }),
    });
    // 东西罗汉堂/伽蓝配殿 + 东西钟鼓重楼
    buildSongImperialHall({ x: tx - 56, z: tz + 4, width: 16, depth: 28, terraceH: 2.0, tiers: 2, wallH: 5.4, doubleEave: false, tileMat: songEmeraldGlaze, baseY: hallBaseY });
    buildSongImperialHall({ x: tx + 56, z: tz + 4, width: 16, depth: 28, terraceH: 2.0, tiers: 2, wallH: 5.4, doubleEave: false, tileMat: songEmeraldGlaze, baseY: hallBaseY });
    buildSongBellOrDrumTower({ parent: staticGroup, x: tx - 46, z: tz + 34, kind: 'bell', yaw: 0, scale: 1.15, mats, groundAt, colliders, builders: { roof: roofBuilder } });
    buildSongBellOrDrumTower({ parent: staticGroup, x: tx + 46, z: tz + 34, kind: 'drum', yaw: 0, scale: 1.15, mats, groundAt, colliders, builders: { roof: roofBuilder } });
    buildAncientGnarledGinkgo(staticGroup, tx - 38, ty, tz + 30, 2.2, 41);
    buildAncientGnarledGinkgo(staticGroup, tx + 38, ty, tz + 30, 2.1, 47);

    // ★ 《东京梦华录》大相国寺「万姓交易」庙会大集：前庭东西两列彩篷香药/书画/珍玩集市摊位！
    {
      const fairMats = [songBannerRed, songBannerCyan, songBannerOchre, songStrawAwning];
      let fi = 0;
      for (const fzOff of [16, 26]) {
        for (const fxOff of [-34, -22, 22, 34]) {
          const fg = new THREE.Group();
          fg.position.set(tx + fxOff, ty + 0.32, tz + fzOff);
          staticGroup.add(fg);
          const fMat = fairMats[(fi++) % fairMats.length];
          addBox(fg, [5.2, 0.85, 2.6], [0, 0.45, 0], km.cedarWarm);
          for (const px of [-2.4, 2.4]) for (const pz of [-1.2, 1.2]) {
            addCyl(fg, 0.07, 0.08, 2.9, [px, 1.48, pz], km.cypressDark, 5);
          }
          addBox(fg, [5.8, 0.12, 3.2], [0, 3.05, 0], fMat, [0.16 * (fzOff > 20 ? 1 : -1), 0, 0]);
          addMountedLantern(fg, { x: 0, topY: 2.92, z: fzOff > 20 ? 1.3 : -1.3, mat: fi % 2 === 0 ? nightLanternGold : nightLanternRed, radius: 0.24, height: 0.46, cordLen: 0.20 });
          colliders.push({ type: 'box', min: [tx + fxOff - 2.6, ty, tz + fzOff - 1.35], max: [tx + fxOff + 2.6, ty + 3.2, tz + fzOff + 1.35] });
        }
      }
    }
    addSongBronzeCauldron(staticGroup, { x: tx, y: hallBaseY, z: tz + 21, scale: 0.96, colliders });
    const drumGroup = new THREE.Group();
    drumGroup.position.set(tx, ty + 0.32, 0);
    staticGroup.add(drumGroup);
    addSongDrumStonePair(drumGroup, tz + 59, 8.5, 1.85, km.marbleLight);

    daXiangguoRef = {
      x: tx,
      y: hallBaseY,
      z: tz,
      mainDoorPos: [tx, hallBaseY + 2.6, tz - 4 + 11.4],
      mainLabelPos: [tx, hallBaseY + 26.5, tz - 4],
      arrivalPos: [tx, hallBaseY + 0.22, tz + 16.5],
    };
  }

  // ★ (3) 开封府署（包拯府衙）— 历史真址在「州桥之西、浚仪桥西北」at (-255, +305)！
  let kaifengYamenRef = null;
  {
    reserveBox(-255, 305, 50, 52);
    kaifengYamenRef = buildSongYamenCompound({ parent: staticGroup, x: -255, z: 305, yaw: 0, scale: 1.56, mats, groundAt, colliders, builders: { roof: roofBuilder } });
  }

  // ★ (4) 左祖右社与准 T 字广场官署：景灵东宫/太庙 (+118, +295) & 景灵西宫/尚书省 (-118, +295)！
  {
    reserveBox(118, 295, 44, 48);
    buildSongImperialHall({ x: 118, z: 295, width: 48, depth: 24, terraceH: 2.8, tiers: 2, wallH: 6.6, doubleEave: true, baseY: BIANLIANG_SPEC.cityGroundY });
    reserveBox(-118, 295, 44, 48);
    buildSongImperialHall({ x: -118, z: 295, width: 48, depth: 24, terraceH: 2.8, tiers: 2, wallH: 6.6, doubleEave: true, baseY: BIANLIANG_SPEC.cityGroundY });
  }

  // ★ (5) 潘楼、三大瓦肆勾栏（桑家瓦子/中瓦子/南城瓦肆）、青楼歌馆水巷、染坊大院与《清明上河图》商市！
  {
    const silkRoseMat = new THREE.MeshStandardMaterial({ color: 0xd44b66, roughness: 0.72, side: THREE.DoubleSide });
    const silkJadeMat = new THREE.MeshStandardMaterial({ color: 0x3f8f7c, roughness: 0.74, side: THREE.DoubleSide });
    const addCourtesanWaterfrontDecor = (cx, cz, yaw = 0) => {
      const cy = BIANLIANG_SPEC.cityGroundY;
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.rotation.y = yaw;
      staticGroup.add(cg);
      // 垂挂绛红/桃粉绮罗丝幔 + 朱漆雕花廊栏 + 满庭桃树红灯！
      for (const sx of [-12, -4, 4, 12]) {
        addBox(cg, [1.8, 3.6, 0.12], [sx, 5.2, 13.8], Math.abs(sx) > 8 ? silkRoseMat : songBannerRed);
        addMountedLantern(cg, { x: sx, topY: 7.4, z: 14.5, mat: nightLanternRed, radius: 0.38, height: 0.74, cordLen: 0.30 });
      }
      addFloweringBlossomTree(cx - 18, cz + 14, 1.22, true);
      addFloweringBlossomTree(cx + 18, cz + 14, 1.18, false);
    };

    // ① 潘楼（金融中心 + 醉花阴青楼歌馆）at (+325, +115) 临潘楼街 (z=185) + 彩楼欢门！
    reserveBox(325, 115, 38, 38);
    buildSongPleasurePavilion({ parent: staticGroup, figureParent: dynamicGroup, x: 325, z: 115, yaw: 0, scale: 1.68, mats, groundAt, colliders, seed: 817 });
    buildSongCaiLouHuanMen(325, 154, { yaw: 0, scale: 1.15 });
    addCourtesanWaterfrontDecor(325, 115, 0);

    // ② 青楼水巷「翠红楼 / 碧桃轩」（临东内城青楼小河 x=+530！）at (+580, +105)
    reserveBox(580, 105, 36, 36);
    buildSongPleasurePavilion({ parent: staticGroup, figureParent: dynamicGroup, x: 580, z: 105, yaw: -Math.PI * 0.5, scale: 1.64, mats, groundAt, colliders, seed: 823 });
    buildSongCaiLouHuanMen(546, 105, { yaw: Math.PI * 0.5, scale: 1.05 });
    addCourtesanWaterfrontDecor(580, 105, -Math.PI * 0.5);

    // ③ 汴河畔「水调歌头乐楼」（临汴河南岸与西御路！）at (-335, +595)
    reserveBox(-335, 595, 36, 34);
    buildSongPleasurePavilion({ parent: staticGroup, figureParent: dynamicGroup, x: -335, z: 595, yaw: Math.PI, scale: 1.60, mats, groundAt, colliders, seed: 839 });
    buildSongCaiLouHuanMen(-335, 558, { yaw: Math.PI, scale: 1.05 });
    addCourtesanWaterfrontDecor(-335, 595, Math.PI);

    // ④ 三大瓦肆勾栏（桑家瓦子 +595,+295 / 中瓦子 -595,+635 / 南城大瓦肆 -315,+1270，让位东侧 99m 孔子圣像礼乐广场！）
    for (const [wx, wz, sc, seed] of [
      [595, 295, 1.76, 801],
      [-595, 635, 1.66, 809],
      [-315, 1270, 1.68, 829],
    ]) {
      reserveBox(wx, wz, 38, 36);
      buildSongWasheTheater({ parent: staticGroup, figureParent: dynamicGroup, x: wx, z: wz, yaw: 0, scale: sc, mats, groundAt, colliders, seed });
      buildSongCaiLouHuanMen(wx, wz + 30, { yaw: 0, scale: 0.96 });
    }
    // ★ 青楼水巷 (x=530) 与桑家瓦子街区细部肌理：沿岸雕石灯柱、矮白墙青瓦花栏与盛开桃李，彻底消除素灰地面条带！
    for (let cz = -30; cz <= 480; cz += 44) {
      if (Math.abs(cz - 185) < 22 || Math.abs(cz - 412) < 22) continue;
      for (const side of [-1, 1]) {
        const lx = 530 + side * 7.2;
        if (!groundAt.isWater(lx, cz, 1.5)) addGardenLanternPost(lx, cz, (cz % 88 === 0));
      }
    }
    for (const [bx, bz] of [[562, 232], [634, 248], [634, 344], [556, 355], [562, 54], [614, 154]]) {
      addFloweringBlossomTree(bx, bz, 1.15, (bx + bz) % 2 === 0);
    }
    // 桑家瓦子庭院素白花墙与彩灯围界
    addBox(staticGroup, [0.55, 2.2, 62], [632, BIANLIANG_SPEC.cityGroundY + 1.1, 295], km.whitePlaster);
    addBox(staticGroup, [0.95, 0.28, 62.6], [632, BIANLIANG_SPEC.cityGroundY + 2.3, 295], km.greyTile);
    addBox(staticGroup, [72, 2.2, 0.55], [595, BIANLIANG_SPEC.cityGroundY + 1.1, 260], km.whitePlaster);
    addBox(staticGroup, [72.6, 0.28, 0.95], [595, BIANLIANG_SPEC.cityGroundY + 2.3, 260], km.greyTile);

    // ⑤ 孙羊正店 (+135,+392)、任店 (-140,+210)、赵太丞家香药铺 (+420,+295) 与东郊虹桥「十千脚店」(+1615,+998) 彩楼欢门！
    buildSongCaiLouHuanMen(135, 392, { yaw: 0, scale: 1.02 });
    buildSongCaiLouHuanMen(-140, 212, { yaw: 0, scale: 1.02 });
    buildSongCaiLouHuanMen(428, 295, { yaw: Math.PI * 0.5, scale: 0.96 });
    reserveBox(1612, 995, 24, 24);
    buildSongGrandTower({ parent: staticGroup, x: 1612, y: BIANLIANG_SPEC.cityGroundY, z: 995, stories: 3, width: 17.5, depth: 14.5, style: 'northern', mats, colliders, seed: 47 });
    buildSongCaiLouHuanMen(1624, 1012, { yaw: 0.4, scale: 1.08 });
    reserveBox(1712, 1122, 24, 24);
    buildSongGrandTower({ parent: staticGroup, x: 1712, y: BIANLIANG_SPEC.cityGroundY, z: 1122, stories: 3, width: 16.5, depth: 14.0, style: 'northern', mats, colliders, seed: 53 });
    buildSongCaiLouHuanMen(1698, 1104, { yaw: Math.PI + 0.35, scale: 1.02 });

    // ⑥ 《清明上河图》「大染坊晒布大院」（临西内城染坊小河 x=-560！）at (-612, +285)
    {
      const dx = -612, dz = 285, dy = BIANLIANG_SPEC.cityGroundY;
      reserveBox(dx, dz, 32, 28);
      addBox(staticGroup, [56, 0.32, 48], [dx, dy + 0.08, dz], songStonePave, null, 5.0);
      const clothMats = [songBannerCyan, songBannerRed, songBannerOchre, silkRoseMat, silkJadeMat];
      for (let ri = 0; ri < 5; ri++) {
        const rz = dz - 16 + ri * 8;
        for (const px of [-18, -6, 6, 18]) addCyl(staticGroup, 0.14, 0.18, 9.2, [dx + px, dy + 4.6, rz], km.cypressDark, 6);
        addBox(staticGroup, [37, 0.18, 0.18], [dx, dy + 9.0, rz], km.cedarWarm);
        for (let ci = 0; ci < 6; ci++) {
          const cx = dx - 15 + ci * 6;
          addBox(staticGroup, [2.2, 6.8, 0.08], [cx, dy + 5.4, rz + 0.15], clothMats[(ri + ci) % clothMats.length], [0.06 * ((ci % 2) ? 1 : -1), 0, 0]);
        }
      }
      // 石染缸阵列
      for (let vi = 0; vi < 6; vi++) {
        addCyl(staticGroup, 1.05, 0.85, 1.25, [dx - 22, dy + 0.65, dz - 15 + vi * 6], km.ashlarDark, 10);
      }
    }

    // ⑦ 六大「漕运木栈大码头」（汴河州桥/东角门/大虹桥、蔡河龙津桥、五丈河铁塔、金水河！）带吊货木架、粮袋垛、酒缸与系缆桩！
    {
      const sackMat = new THREE.MeshStandardMaterial({ color: 0xc2aa7c, roughness: 0.92 });
      const jarMat = new THREE.MeshStandardMaterial({ color: 0x76482e, roughness: 0.58 });
      const wharfSpecs = [
        { wx: -165, wz: groundAt.bianRiverCenterZ(-165) - 24, yaw: 0, dirZ: 1 },
        { wx: 645, wz: groundAt.bianRiverCenterZ(645) + 24, yaw: Math.PI, dirZ: -1 },
        { wx: 1580, wz: groundAt.bianRiverCenterZ(1580) - 24, yaw: 0, dirZ: 1 },
        { wx: 1742, wz: groundAt.bianRiverCenterZ(1742) + 24, yaw: Math.PI, dirZ: -1 },
        { wx: -195, wz: 860 + 18, yaw: Math.PI, dirZ: -1 },
        { wx: 320, wz: groundAt.wuzhangNorthCenterZ(320) + 18, yaw: Math.PI, dirZ: -1 },
      ];
      for (const wf of wharfSpecs) {
        const wg = new THREE.Group();
        wg.position.set(wf.wx, 0, wf.wz);
        wg.rotation.y = wf.yaw;
        staticGroup.add(wg);
        // 伸入水面的坚固木栈道 + 桩柱 + 吊货木杆 + 粮袋酒缸堆垛
        addBox(wg, [28, 0.36, 9.2], [0, 2.35, 3.6], km.cedarWarm, null, 3.0);
        for (const px of [-12, -4, 4, 12]) for (const pz of [0.5, 7.2]) {
          addCyl(wg, 0.24, 0.28, 5.2, [px, 0.0, pz], km.cypressDark, 6);
        }
        // 木质起吊货架
        addCyl(wg, 0.16, 0.20, 6.8, [-8, 5.6, 5.8], km.cypressDark, 6);
        addBeam(wg, [-8, 8.4, 5.8], [-4.5, 9.6, 8.2], 0.10, km.cedarWarm, 5);
        // 堆叠粮食麻袋与陶土酒坛
        for (let s = 0; s < 5; s++) {
          addBox(wg, [2.1, 1.0, 1.3], [2 + s * 1.9, 3.0, 1.4], sackMat);
          if (s < 3) addBox(wg, [1.9, 0.9, 1.2], [3 + s * 1.9, 3.9, 1.4], sackMat);
        }
        for (let j = 0; j < 4; j++) addCyl(wg, 0.42, 0.56, 1.15, [-3.5 + j * 1.35, 3.05, 2.2], jarMat, 8);
      }
    }

    // 巡铺（世界最早城市消防望火楼！）
    for (const [fx, fz] of [[-565, 265], [645, -185], [-210, 625], [620, 625]]) {
      reserveBox(fx, fz, 12, 12);
      const fy = BIANLIANG_SPEC.cityGroundY;
      addBox(staticGroup, [7.5, 1.2, 7.5], [fx, fy + 0.6, fz], km.ashlarDark);
      for (const sx of [-2.8, 2.8]) for (const sz of [-2.8, 2.8]) {
        addCyl(staticGroup, 0.22, 0.28, 13.5, [fx + sx, fy + 7.4, fz + sz], km.cypressDark, 6);
      }
      addBox(staticGroup, [7.2, 0.35, 7.2], [fx, fy + 13.8, fz], km.cedarWarm);
      roofBuilder(staticGroup, 8.8, 8.8, 2.4, [fx, fy + 16.6, fz], mats, km.greyTile, km.ridgeDark);
    }
  }

  // ★ (6) 太学 / 国子监文庙 — 历史真址在「龙津桥南、御街之东」at (+220, +1055)（避开南城花柳小河 z=985！）
  //       大成宝殿可步入供奉 3D PBR「至圣先师孔子 + 颜曾思孟四配」；
  //       正南跨街 (220, 1300) 筑 164m×226m「万世师表礼乐大广场」，九重须弥汉白玉圣坛上巍然耸立「99 米至圣先师孔子圣像」！
  let taixueWenmiaoRef = null;
  let confuciusPlazaRef = null;
  {
    reserveBox(220, 1055, 48, 52);
    taixueWenmiaoRef = buildSongConfucianTemple({ parent: staticGroup, x: 220, z: 1055, yaw: 0, scale: 1.80, mats, groundAt, colliders, builders: { roof: roofBuilder, pine: pineBuilder } });

    const px = 220, pz = 1300, py = BIANLIANG_SPEC.cityGroundY;
    const statueZ = 1262;
    reserveBox(px, pz, 92, 126);

    // 1) 164m × 226m 宏阔礼乐青石广场台基（底层暗石护裙顶面严止于 plazaY - 0.24，彻底消除 37,064㎡ 共面 Z-fighting 闪烁！）
    const plazaY = py + 0.45;
    addBox(staticGroup, [166, 2.36, 228], [px, plazaY - 0.24 - 1.18, pz], km.ashlarDark, null, 6.0);
    addBox(staticGroup, [164, 0.24, 226], [px, plazaY - 0.12, pz], songStonePave, null, 8.0);
    registerWalkablePlatform(staticGroup, { x: px, z: pz, width: 164, depth: 226, topY: plazaY, baseY: py });
    // 中轴汉白玉神道御路 + 前庭礼乐同心石雕圆坛 (z = 1358，每阶明确抬高 0.08m，彻底杜绝 2cm 近共面重影闪烁！)
    addBox(staticGroup, [22.0, 0.08, 218.0], [px, plazaY + 0.04, pz], km.marbleLight, null, 4.0);
    addCyl(staticGroup, 24.0, 24.5, 0.16, [px, plazaY + 0.08, 1358], km.marbleWarm, 32);
    addCyl(staticGroup, 18.2, 18.2, 0.24, [px, plazaY + 0.12, 1358], songStonePave, 32);
    addCyl(staticGroup, 12.0, 12.0, 0.32, [px, plazaY + 0.16, 1358], km.marbleLight, 28);
    // 广场四周汉白玉望柱栏板（东西南北四向留 28m~38m 宏阔敞口迎宾！）
    const railH = 1.08;
    for (const side of [-1, 1]) {
      // 南/北缘分左右两段
      for (const ez of [pz - 112.2, pz + 112.2]) {
        addBox(staticGroup, [62.0, railH, 0.55], [px + side * 50.5, plazaY + railH * 0.5, ez], km.marbleLight);
      }
      // 东/西缘分南北两段
      for (const ex of [px - 81.2, px + 81.2]) {
        addBox(staticGroup, [0.55, railH, 92.0], [ex, plazaY + railH * 0.5, pz + side * 66.0], km.marbleLight);
      }
    }

    // 2) 南大门四柱三间冲天汉白玉大牌坊「萬世師表」(z = 1408，居中留 11m 宽阔御道，仰望 99 米圣像极佳画框！)
    const archZ = 1408;
    const pWanShiShiBiao = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [108, 22, 18], borderRgb: [246, 206, 94], glyphs: ['萬', '世', '師', '表'] }));
    for (const [ax, ah] of [[-12.6, 11.4], [-5.8, 14.2], [5.8, 14.2], [12.6, 11.4]]) {
      addBox(staticGroup, [1.85, 1.35, 2.2], [px + ax, plazaY + 0.675, archZ], km.ashlarDark);
      addCyl(staticGroup, 0.52, 0.60, ah, [px + ax, plazaY + ah * 0.5, archZ], km.marbleLight, 12);
      addCyl(staticGroup, 0.68, 0.56, 0.92, [px + ax, plazaY + ah + 0.45, archZ], km.goldTrim, 10);
      colliders.push({ type: 'box', min: [px + ax - 1.1, plazaY, archZ - 1.2], max: [px + ax + 1.1, plazaY + ah, archZ + 1.2] });
    }
    addBox(staticGroup, [26.8, 0.72, 0.76], [px, plazaY + 9.2, archZ], songPalaceTimber);
    addBox(staticGroup, [12.8, 0.78, 0.82], [px, plazaY + 11.9, archZ], songPalaceTimber);
    addBox(staticGroup, [6.4, 1.55, 0.34], [px, plazaY + 10.55, archZ + 0.32], pWanShiShiBiao);
    addBox(staticGroup, [6.4, 1.55, 0.34], [px, plazaY + 10.55, archZ - 0.32], pWanShiShiBiao);
    roofBuilder(staticGroup, 14.8, 4.6, 2.35, [px, plazaY + 12.65, archZ], mats, songEmeraldGlaze, km.goldTrim);
    for (const sx of [-9.2, 9.2]) {
      roofBuilder(staticGroup, 8.6, 3.8, 1.75, [px + sx, plazaY + 9.85, archZ], mats, songEmeraldGlaze, km.goldTrim);
    }

    // 3) 三层九重须弥汉白玉圣坛 (centered at (220, 1262)，总高 5.5m，四向可步登石阶直达圣像足下！)
    const t1Top = plazaY + 2.0;
    const t2Top = t1Top + 1.8;
    const altarTopY = t2Top + 1.7;
    addBox(staticGroup, [60.0, 2.0, 62.0], [px, plazaY + 1.0, statueZ], km.marbleWarm, null, 5.0);
    addBox(staticGroup, [50.0, 1.8, 52.0], [px, t1Top + 0.9, statueZ], km.marbleLight, null, 5.0);
    addBox(staticGroup, [42.0, 1.7, 44.0], [px, t2Top + 0.85, statueZ], km.marbleWarm, null, 4.0);
    registerWalkablePlatform(staticGroup, { x: px, z: statueZ, width: 60.0, depth: 62.0, topY: t1Top, baseY: plazaY });
    registerWalkablePlatform(staticGroup, { x: px, z: statueZ, width: 50.0, depth: 52.0, topY: t2Top, baseY: t1Top });
    registerWalkablePlatform(staticGroup, { x: px, z: statueZ, width: 42.0, depth: 44.0, topY: altarTopY, baseY: t2Top });
    // 南向三叠丹陛礼乐大石阶（宽 16m，内置蟠龙云纹御路丹陛，拾阶而上直抵 99 米圣像台座！）
    buildSongSteppedApproach(staticGroup, { x: px, zStart: statueZ + 31.0, yStart: t1Top, zEnd: statueZ + 38.5, yEnd: plazaY, width: 16.0, withSpiritWay: true });
    buildSongSteppedApproach(staticGroup, { x: px, zStart: statueZ + 26.0, yStart: t2Top, zEnd: statueZ + 31.0, yEnd: t1Top, width: 13.0, withSpiritWay: true });
    buildSongSteppedApproach(staticGroup, { x: px, zStart: statueZ + 22.0, yStart: altarTopY, zEnd: statueZ + 26.0, yEnd: t2Top, width: 11.0, withSpiritWay: true });
    // 圣坛南前庭正统宋制「三足双耳青铜礼乐巨鼎」 (z = 1312，彻底替代砖纹圆桶花盆！)
    addSongBronzeCauldron(staticGroup, { x: px, y: plazaY + 0.08, z: 1312, scale: 1.48, colliders });

    // 4) 巍峨「99 米至圣先师 · 孔子行教巨型圣像」（坐北朝南面迎正午金阳，与东北开宝铁塔共筑北宋东京南北双天际线奇观！）
    mountSongSculptedStatue(staticGroup, {
      key: 'confucius',
      pos: [px, altarTopY - 0.05, statueZ],
      rotY: 0,
      targetHeight: 99.0,
      castShadow: false,
      frustumCulled: true,
    });
    // 圣像核心防穿模碰撞体（底座至冠顶）
    colliders.push({ type: 'box', min: [px - 17.5, altarTopY - 0.2, statueZ - 19.5], max: [px + 17.5, altarTopY + 99.5, statueZ + 19.5] });
    groundChecks.push({ name: 'bianliang-confucius-plaza-99m', x: px, z: statueZ, baseY: py - 2.15 });

    // 5) 东西礼乐华表灯柱、四隅御碑亭与千年杏坛古银杏林
    for (const side of [-1, 1]) {
      for (const lz of [1325, 1352, 1379, 1400]) {
        const hx = px + side * 32.0;
        addBox(staticGroup, [2.2, 1.1, 2.2], [hx, plazaY + 0.55, lz], km.marbleLight);
        addCyl(staticGroup, 0.36, 0.44, 11.2, [hx, plazaY + 6.7, lz], km.marbleWarm, 10);
        addBox(staticGroup, [2.4, 0.28, 0.34], [hx, plazaY + 11.2, lz], km.marbleLight);
        addCyl(staticGroup, 0.52, 0.46, 0.95, [hx, plazaY + 12.6, lz], nightLanternGold, 8);
      }
      for (const pzPav of [1222, 1368]) {
        const vx = px + side * 58.0;
        addBox(staticGroup, [9.2, 0.95, 9.2], [vx, plazaY + 0.475, pzPav], km.marbleLight);
        for (const ox of [-3.4, 3.4]) for (const oz of [-3.4, 3.4]) {
          addCyl(staticGroup, 0.26, 0.30, 6.2, [vx + ox, plazaY + 4.05, pzPav + oz], songPalaceTimber, 8);
        }
        addBox(staticGroup, [1.8, 3.6, 0.48], [vx, plazaY + 2.75, pzPav], km.marbleWarm);
        roofBuilder(staticGroup, 11.4, 11.4, 2.8, [vx, plazaY + 7.25, pzPav], mats, songEmeraldGlaze, km.goldTrim);
        colliders.push({ type: 'box', min: [vx - 4.6, plazaY, pzPav - 4.6], max: [vx + 4.6, plazaY + 10.2, pzPav + 4.6] });
      }
      for (let gi = 0; gi < 5; gi++) {
        buildAncientGnarledGinkgo(staticGroup, px + side * 68.0, plazaY + 0.05, 1205 + gi * 46, 2.25, 131 + gi * 11 + (side > 0 ? 5 : 0));
      }
    }

    confuciusPlazaRef = {
      x: px,
      z: statueZ,
      plazaY,
      altarTopY,
      statueHeight: 99.0,
      doorPos: [px, plazaY, 1372],
      labelPos: [px, altarTopY + 105.0, statueZ],
      arrivalPos: [px, plazaY + 0.14, 1388],
      arrivalYaw: 0,
    };
  }

  // ★ (7) 开宝寺「天下第一塔」十三层褐紫铁色琉璃铁塔 — 历史真址在「东北外城、五丈河畔马行街东」at (+620, -1040)！
  //       正统褐紫铁色琉璃砖外衣 + 巍峨直插云霄 (~110m 高！) + 开宝寺山门围墙、古银杏与铁塔碧波荷湾「接引水榭」！
  {
    const px = 620, pz = -1040, py = BIANLIANG_SPEC.cityGroundY;
    reserveBox(px, pz, 68, 72);
    // 二层汉白玉须弥座佛台 + 开宝寺素白花墙青瓦围界
    addBox(staticGroup, [110, 5.2, 118], [px, py - 2.0, pz], km.ashlarDark, null, 5.0);
    addBox(staticGroup, [106, 0.60, 114], [px, py + 0.55, pz], songStonePave, null, 6.0);
    addBox(staticGroup, [0.95, 3.6, 112], [px - 53, py + 2.4, pz], songPalaceWallWarm, null, 5.0);
    addBox(staticGroup, [1.45, 0.35, 112.6], [px - 53, py + 4.35, pz], km.greyTile);
    addBox(staticGroup, [106, 3.6, 0.95], [px, py + 2.4, pz - 57], songPalaceWallWarm, null, 5.0);
    addBox(staticGroup, [106.6, 0.35, 1.45], [px, py + 4.35, pz - 57], km.greyTile);
    for (const [lx, lz] of [[px - 22, pz + 24], [px + 22, pz + 24], [px - 26, pz - 24], [px + 26, pz - 24], [px + 48, pz - 12], [px + 48, pz + 12]]) {
      addGardenLanternPost(lx, lz, true);
    }
    addBox(staticGroup, [42, 2.2, 42], [px, py + 1.65, pz], km.marbleLight, null, 4.0);
    addBox(staticGroup, [38, 1.4, 38], [px, py + 3.25, pz], songYuDaoStone, null, 4.0);
    groundChecks.push({ name: 'kaibao-iron-pagoda-base', x: px, z: pz, baseY: py - 4.6 });
    // 巍峨十三层褐紫琉璃铁塔（scale 4.10，全城天际线最高地标，正统褐铁琉璃釉面！）
    buildSongCurvedOctagonalPagoda(staticGroup, px, py + 3.95, pz, {
      tiers: 13,
      scale: 4.10,
      wallMat: ironPagodaGlaze,
      trimMat: ironPagodaTrim,
      roofMat: ironPagodaRoof,
      railMat: ironPagodaTrim,
    });
    colliders.push({ type: 'box', min: [px - 16.0, py - 1.0, pz - 16.0], max: [px + 16.0, py + 135, pz + 16.0] });
    // 开宝寺南山门大殿
    buildSongImperialHall({ x: px, z: pz + 44, width: 34, depth: 16, terraceH: 2.0, tiers: 2, wallH: 5.4, doubleEave: false, tileMat: songPalaceTile, ridgeMat: songEmeraldGlaze, baseY: py + 0.6 });
    buildAncientGnarledGinkgo(staticGroup, px - 34, py + 0.6, pz + 24, 2.4, 61);
    buildAncientGnarledGinkgo(staticGroup, px + 34, py + 0.6, pz + 24, 2.3, 67);
    addFloweringBlossomTree(px - 42, pz - 32, 1.24, true);
    addFloweringBlossomTree(px + 38, pz - 34, 1.20, false);
    // 铁塔东侧临湖「接引水榭」at (+710, -1040)
    addSongGardenPavilion(710, -1040, { size: 11.5, tileMat: songEmeraldGlaze, overWater: true });
    addBox(staticGroup, [32.0, 0.58, 5.4], [684, 3.05, -1040], songYuDaoStone, null, 4.0);
  }

  // ★ (8) 天清寺繁塔（六角九层古塔）— 历史真址在「东南外城蔡河东岸繁台高地」at (+645, +1310)！
  {
    const px = 645, pz = 1310;
    const py = groundAt.meshGroundAt(px, pz);
    reserveBox(px, pz, 52, 52);
    addBox(staticGroup, [72, 6.0, 72], [px, py - 2.6, pz], km.ashlarDark, null, 5.0);
    addBox(staticGroup, [70, 0.55, 70], [px, py + 0.40, pz], songStonePave, null, 5.0);
    groundChecks.push({ name: 'tianqing-fanta-pagoda', x: px, z: pz, baseY: py - 5.6 });
    buildSongCurvedOctagonalPagoda(staticGroup, px, py + 0.60, pz, { tiers: 9, scale: 2.75 });
    colliders.push({ type: 'box', min: [px - 12.0, py - 1.0, pz - 12.0], max: [px + 12.0, py + 82, pz + 12.0] });
  }

  // ★ (9) 西郊「金明池」皇家水军演武大湖（自然曲岸非矩形！严居汴河以南 + 水心五殿 + 骆驼虹仙桥/仙桥牌楼 + 宝津楼 + 北湾「奥屋」战船坞 + 水军练兵校场点将台！）
  //       & 道南自然曲湖「琼林苑」+ 城外三大御园（玉津园 / 宜春苑 / 瑞圣园）
  {
    const jx = -1710, jz = 385;
    // 自然圆形叠石湖心仙岛底座（彻底告别方形仙岛！）
    addCyl(staticGroup, 38, 42, 5.6, [jx, -0.25, jz], km.ashlarDark, 20);
    addCyl(staticGroup, 38.5, 38.5, 0.42, [jx, 2.52, jz], songStonePave, 20);
    // 《金明池争标图》中央「水心五殿」
    buildSongGrandTower({ parent: staticGroup, x: jx, y: 2.65, z: jz, stories: 4, width: 21.0, depth: 18.0, style: 'northern', mats, colliders, seed: 6 });
    buildSongGrandTower({ parent: staticGroup, x: jx, y: 2.65, z: jz - 26, stories: 2, width: 12.5, depth: 11.0, style: 'northern', mats, colliders, seed: 12 });
    buildSongGrandTower({ parent: staticGroup, x: jx, y: 2.65, z: jz + 26, stories: 2, width: 12.5, depth: 11.0, style: 'northern', mats, colliders, seed: 15 });
    buildSongGrandTower({ parent: staticGroup, x: jx - 20, y: 2.65, z: jz, stories: 2, width: 11.0, depth: 10.5, style: 'northern', mats, colliders, seed: 18 });
    buildSongGrandTower({ parent: staticGroup, x: jx + 20, y: 2.65, z: jz, stories: 2, width: 11.0, depth: 10.5, style: 'northern', mats, colliders, seed: 21 });
    groundChecks.push({ name: 'jinming-island-five-halls', x: jx, z: jz, baseY: -3.0 });
    // ★ 《金明池争标图》灵魂建筑：十二节拱起朱栏「骆驼虹仙桥」+ 两端扎实落地青石桥台 + 桥顶三间翠瓦「仙桥牌楼」！
    {
      const brX0 = jx + 34, brX1 = jx + 184; // -1676 -> -1526，稳固落脚干爽东岸宝津楼前，绝不悬空断于水面！
      const brSpan = brX1 - brX0;
      const brSegs = 12;
      const archRise = 5.2;
      const brBaseY = 2.72;
      // 两端扎实落地青石桥台驳岸（深深嵌入仙岛与东岸干地！）
      for (const endX of [brX0 - 1.5, brX1 + 1.5]) {
        addBox(staticGroup, [5.4, 6.2, 9.6], [endX, -0.35, jz], km.ashlarDark, null, 3.4);
        addBox(staticGroup, [5.8, 0.42, 10.0], [endX, brBaseY + 0.04, jz], songYuDaoStone, null, 3.6);
      }
      for (let i = 0; i < brSegs; i++) {
        const t0 = i / brSegs, t1 = (i + 1) / brSegs;
        const x0 = brX0 + t0 * brSpan, x1 = brX0 + t1 * brSpan;
        const y0 = brBaseY + Math.sin(t0 * Math.PI) * archRise;
        const y1 = brBaseY + Math.sin(t1 * Math.PI) * archRise;
        const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        const tiltZ = Math.atan2(y1 - y0, x1 - x0);
        addBox(staticGroup, [segLen + 0.16, 0.68, 7.8], [mx, my - 0.30, jz], songYuDaoStone, [0, 0, tiltZ], 4.2);
        // 朱漆雕花「骆驼桥」长栏 + 望柱宫灯！
        for (const sz of [-3.65, 3.65]) {
          addBox(staticGroup, [segLen + 0.12, 0.96, 0.28], [mx, my + 0.56, jz + sz], songPalaceTimber, [0, 0, tiltZ]);
          addBeam(staticGroup, [x0, y0 + 1.18, jz + sz], [x1, y1 + 1.18, jz + sz], 0.12, songRainbowTimber, 6);
          if (i % 2 === 0) {
            addBox(staticGroup, [0.42, 1.62, 0.42], [x0, y0 + 0.80, jz + sz], km.marbleLight);
            if (i === 2 || i === 6 || i === 10) {
              addMountedLantern(staticGroup, { x: x0, topY: y0 + 2.35, z: jz + sz, mat: nightLanternRed, radius: 0.30, height: 0.60, cordLen: 0.20 });
            }
          }
        }
        // 水下高墩石柱（桥拱中央留出 48m 宽敞航道供御龙舟穿过！）
        if (i === 0 || i === 2 || i === 4 || i === 8 || i === 10) {
          addBox(staticGroup, [2.4, y0 + 3.8, 6.8], [x0, (y0 - 3.8) * 0.5, jz], km.ashlarDark, null, 3.4);
        }
      }
      // 桥拱正顶三间「仙桥牌楼」（四根朱漆冲天柱 + 碾玉斗拱 + 翠绿琉璃歇山顶 + 鎏金匾额 + 红宫灯！）
      const pfx = (brX0 + brX1) * 0.5;
      const pfy = brBaseY + archRise;
      for (const pzOff of [-3.6, -1.6, 1.6, 3.6]) {
        const colH = Math.abs(pzOff) < 2 ? 7.6 : 6.2;
        addBox(staticGroup, [0.85, 0.65, 0.85], [pfx, pfy + 0.32, jz + pzOff], km.marbleLight);
        addCyl(staticGroup, 0.22, 0.26, colH, [pfx, pfy + 0.5 + colH * 0.5, jz + pzOff], songPalaceTimber, 8);
      }
      addBox(staticGroup, [0.55, 0.55, 8.2], [pfx, pfy + 5.6, jz], songPalaceDougong);
      addBox(staticGroup, [0.52, 0.95, 3.0], [pfx, pfy + 6.75, jz], km.towerPlaque);
      roofBuilder(staticGroup, 3.4, 5.2, 2.2, [pfx, pfy + 7.75, jz], mats, songPalaceTile, songEmeraldGlaze);
      roofBuilder(staticGroup, 2.8, 3.2, 1.6, [pfx, pfy + 6.35, jz - 2.65], mats, songEmeraldGlaze, songEmeraldGlaze);
      roofBuilder(staticGroup, 2.8, 3.2, 1.6, [pfx, pfy + 6.35, jz + 2.65], mats, songEmeraldGlaze, songEmeraldGlaze);
      for (const lzOff of [-2.5, 2.5]) {
        addMountedLantern(staticGroup, { x: pfx + 0.55, topY: pfy + 5.5, z: jz + lzOff, mat: nightLanternGold, radius: 0.34, height: 0.68, cordLen: 0.24 });
        addMountedLantern(staticGroup, { x: pfx - 0.55, topY: pfy + 5.5, z: jz + lzOff, mat: nightLanternGold, radius: 0.34, height: 0.68, cordLen: 0.24 });
      }
    }
    buildSongGrandTower({ parent: staticGroup, x: -1536, y: 2.6, z: 432, stories: 3, width: 20.0, depth: 16.0, style: 'northern', mats, colliders, seed: 24 });

    // ★ 金明池「神卫虎翼水军演武练兵校场」at (-1562, +472)：双层可步入青石校场与点将台 + 南向登台石阶 + 宋制架鼓 + 帅旗 + 箭靶！
    {
      const dx = -1562, dz = 472, dy = BIANLIANG_SPEC.cityGroundY;
      const yardTopY = dy + 1.20;
      const stageTopY = dy + 2.90;
      // 1) 下层 28×22m 练兵青石台基（同步注册可步入平台 + 南向登台石阶，杜绝兵卒与玩家陷台！）
      addBox(staticGroup, [28, 1.4, 22], [dx, dy + 0.5, dz], songStonePave, null, 4.0);
      registerWalkablePlatform(staticGroup, { x: dx, z: dz, width: 28.0, depth: 22.0, topY: yardTopY, baseY: dy - 0.2 });
      // 四周青白石护栏（南侧中段预留 4.6m 登台阶梯缺口）
      addBox(staticGroup, [28.2, 0.85, 0.36], [dx, yardTopY + 0.42, dz - 10.7], km.marbleLight);
      for (const sx of [-8.2, 8.2]) addBox(staticGroup, [11.6, 0.85, 0.36], [dx + sx, yardTopY + 0.42, dz + 10.7], km.marbleLight);
      for (const sx of [-13.7, 13.7]) addBox(staticGroup, [0.36, 0.85, 21.6], [dx + sx, yardTopY + 0.42, dz], km.marbleLight);
      buildSongSteppedApproach(staticGroup, {
        x: dx, z: dz, width: 4.2,
        zStart: 10.8, yStart: yardTopY, zEnd: 13.4, yEnd: dy + 0.05,
        stepMat: songStonePave, railMat: km.marbleLight,
      });

      // 2) 上层 10×8m「点将台」（同步注册可步入平台 + 登台石阶 + 东西北护栏）
      addBox(staticGroup, [10.0, 1.70, 8.0], [dx, yardTopY + 0.85, dz - 5.0], km.marbleLight, null, 3.0);
      registerWalkablePlatform(staticGroup, { x: dx, z: dz - 5.0, width: 10.0, depth: 8.0, topY: stageTopY, baseY: yardTopY });
      buildSongSteppedApproach(staticGroup, {
        x: dx, z: dz, width: 3.0,
        zStart: -1.0, yStart: stageTopY, zEnd: 2.3, yEnd: yardTopY,
        stepMat: km.bluestone, railMat: km.marbleLight,
      });
      for (const sx of [-11, -5, 5, 11]) {
        addCyl(staticGroup, 0.08, 0.11, 10.5, [dx + sx, yardTopY + 5.25, dz - 8.4], km.cypressDark, 6);
        addBox(staticGroup, [1.8, 3.2, 0.08], [dx + sx + 0.9, yardTopY + 8.65, dz - 8.4], sx < 0 ? songBannerRed : songBannerOchre);
      }
      // 3) 两面宋制卧架朱漆大红战鼓（稳立于点将台面 stageTopY 之上，双木架承托鼓身零互相穿插！）
      for (const gx of [-3.4, 3.4]) {
        const gcx = dx + gx, gcz = dz - 6.0;
        addBox(staticGroup, [1.55, 0.16, 1.15], [gcx, stageTopY + 0.08, gcz], km.cypressDark);
        for (const px of [-0.62, 0.62]) {
          addBox(staticGroup, [0.16, 1.15, 0.18], [gcx + px, stageTopY + 0.66, gcz], km.cypressDark);
        }
        const drumCyl = addCyl(staticGroup, 0.82, 0.82, 1.12, [gcx, stageTopY + 1.48, gcz], songBannerRed, 14);
        drumCyl.rotation.z = Math.PI * 0.5;
        const drumHead = addCyl(staticGroup, 0.76, 0.76, 1.18, [gcx, stageTopY + 1.48, gcz], songYuDaoStone, 14);
        drumHead.rotation.z = Math.PI * 0.5;
        colliders.push({
          type: 'box',
          min: [gcx - 0.95, stageTopY, gcz - 0.92],
          max: [gcx + 0.95, stageTopY + 2.4, gcz + 0.92],
        });
      }
      // 水军神射手箭靶阵列 (沿校场西缘排开！)
      for (let ti = 0; ti < 6; ti++) {
        const tx = -1625 - ti * 14, tz = 486;
        if (groundAt.isWater(tx, tz, 2.0)) continue;
        addBox(staticGroup, [0.16, 2.4, 0.16], [tx - 0.7, dy + 1.2, tz], km.cypressDark);
        addBox(staticGroup, [0.16, 2.4, 0.16], [tx + 0.7, dy + 1.2, tz], km.cypressDark);
        addCyl(staticGroup, 0.85, 0.85, 0.18, [tx, dy + 1.65, tz], songStrawAwning, 12);
        addCyl(staticGroup, 0.34, 0.34, 0.22, [tx, dy + 1.65, tz], songBannerRed, 10);
      }
    }
    // 北岸港湾「奥屋」五间巨型水军战船坞 at (-1710, +254)（严居汴河 z=192 与金明池北岸之间！）
    for (let bi = -2; bi <= 2; bi++) {
      const ox = jx + bi * 18;
      addBox(staticGroup, [14.0, 6.4, 22.0], [ox, 4.8, 254], km.cedarWarm, null, 4.0);
      roofBuilder(staticGroup, 16.2, 24.5, 3.4, [ox, 8.0, 254], mats, km.greyTile, km.ridgeDark);
    }

    // 琼林苑（新郑门外道南自然曲岸湖，进士御宴处！）at (-1690, +700)
    const qx = -1690, qz = 700;
    addCyl(staticGroup, 30, 33, 5.6, [qx, -0.25, qz], km.ashlarDark, 18);
    addCyl(staticGroup, 30.5, 30.5, 0.4, [qx, 2.45, qz], songStonePave, 18);
    registerWalkablePlatform(staticGroup, { x: qx, z: qz, width: 56, depth: 56, topY: 2.66, baseY: -1.0 });
    buildSongGrandTower({ parent: staticGroup, x: qx, y: 2.55, z: qz, stories: 4, width: 19.5, depth: 16.5, style: 'northern', mats, colliders, seed: 22 });
    groundChecks.push({ name: 'qionglin-island-hall', x: qx, z: qz, baseY: -3.0 });
    // 琼林苑白玉长桥（由岛东 -1664 直抵干爽东岸 -1526，配水下石墩、两岸桥台与望柱宫灯，彻底消除悬空断桥！）
    addBox(staticGroup, [138, 0.68, 6.8], [-1595, 2.55, qz], songYuDaoStone, null, 4.4);
    for (const sz of [-3.1, 3.1]) addBox(staticGroup, [138, 0.80, 0.30], [-1595, 3.16, qz + sz], km.marbleLight);
    for (const px of [-1662, -1636, -1608, -1580, -1552, -1528]) {
      addBox(staticGroup, [2.6, 5.8, 6.2], [px, -0.35, qz], km.ashlarDark, null, 3.2);
      for (const sz of [-3.1, 3.1]) {
        addBox(staticGroup, [0.42, 1.48, 0.42], [px, 3.24, qz + sz], km.marbleLight);
      }
    }
    addBox(staticGroup, [6.2, 6.0, 9.2], [-1525, -0.35, qz], km.ashlarDark, null, 3.4);
    addBox(staticGroup, [6.6, 0.42, 9.6], [-1525, 2.66, qz], songYuDaoStone, null, 3.6);

    // 城外三大御园（南薰门外「玉津园」、新宋门外「宜春苑」、陈桥门外「瑞圣园」！）
    for (const [gx, gz, seed] of [[240, 1740, 31], [1690, 360, 37], [1060, -1740, 43]]) {
      reserveBox(gx, gz, 34, 30);
      const gy = groundAt.meshGroundAt(gx, gz);
      addBox(staticGroup, [56, 1.2, 48], [gx, gy - 0.1, gz], songStonePave, null, 5.0);
      registerWalkablePlatform(staticGroup, { x: gx, z: gz, width: 56, depth: 48, topY: gy + 0.50, baseY: gy - 0.7 });
      buildSongGrandTower({ parent: staticGroup, x: gx, y: gy + 0.45, z: gz, stories: 3, width: 16.0, depth: 14.0, style: 'northern', mats, colliders, seed });
      groundChecks.push({ name: `suburb-garden-${seed}`, x: gx, z: gz, baseY: gy - 0.7 });
    }

    // ★ (9b) 汴京三大实体官驿马厩 / 马坊（马行街官驿大马厩、州桥南官马坊、金明池校场军马厩！）
    //        配五间敞轩灰瓦马棚、木隔栏、草料槽、石砌饮水马槽、金黄草垛、围栏与石拴马桩，彻底解决「城中无马厩 + 裸马游荡人行道」！
    const buildSongCityStableCompound = ({ x, z, alongZ = true, seed = 1 }) => {
      const yardW = alongZ ? 22.0 : 28.0;
      const yardD = alongZ ? 28.0 : 22.0;
      reserveBox(x, z, yardW * 0.5 + 3.5, yardD * 0.5 + 3.5);
      const gy = BIANLIANG_SPEC.cityGroundY;
      const sg = new THREE.Group();
      sg.position.set(x, gy, z);
      if (!alongZ) sg.rotation.y = Math.PI * 0.5;
      staticGroup.add(sg);

      // 1) 夯土草垫马院地坪与四周青石矮基
      addBox(sg, [21.0, 0.24, 27.0], [0, 0.12, 0], km.ashlarDark, null, 4.0);
      addBox(sg, [19.8, 0.14, 25.8], [0, 0.24, 0], km.cedarWarm, null, 4.0);

      // 2) 西侧五开间宋式灰瓦木构敞棚马厩（长 25m × 深 6.4m，内置 5 间标准隔栏马位！）
      const barnX = -5.6;
      // 后山粉墙防风壁 + 底座青石裙墙
      addBox(sg, [0.48, 3.6, 25.0], [barnX - 3.0, 2.0, 0], km.whitePlaster, null, 4.0);
      addBox(sg, [0.62, 1.0, 25.2], [barnX - 3.0, 0.7, 0], km.ashlarDark, null, 4.0);
      // 南北山墙
      for (const endZ of [-12.4, 12.4]) {
        addBox(sg, [6.2, 3.6, 0.44], [barnX, 2.0, endZ], km.whitePlaster, null, 3.0);
        addBox(sg, [6.4, 1.0, 0.56], [barnX, 0.7, endZ], km.ashlarDark, null, 3.0);
      }
      // 6 根前檐实木大柱 + 额枋檩条 + 5 间木质马位隔栏与木质草料槽！
      for (let bi = 0; bi <= 5; bi++) {
        const bz = -12.0 + bi * 4.8;
        addCyl(sg, 0.16, 0.18, 3.75, [barnX + 2.9, 2.1, bz], km.cypressDark, 6);
        if (bi > 0 && bi < 5) {
          addBox(sg, [4.6, 0.14, 0.14], [barnX + 0.4, 1.25, bz], km.cedarWarm);
          addBox(sg, [4.6, 0.14, 0.14], [barnX + 0.4, 0.72, bz], km.cedarWarm);
          addCyl(sg, 0.08, 0.09, 1.55, [barnX + 2.55, 0.95, bz], km.cypressDark, 5);
        }
        if (bi < 5) {
          // 马槽内木制草料架与干草
          const midZ = bz + 2.4;
          addBox(sg, [0.78, 0.62, 3.2], [barnX - 2.15, 0.68, midZ], km.cedarWarm);
          addBox(sg, [0.58, 0.34, 2.8], [barnX - 2.15, 1.06, midZ], km.marbleWarm);
        }
      }
      addBox(sg, [0.24, 0.28, 25.4], [barnX + 2.9, 3.92, 0], km.cypressDark);
      const barnRoof = new THREE.Mesh(createLightweightSongRoofGeo(7.8, 26.6, 2.05, true), km.greyTile);
      barnRoof.position.set(barnX, 3.86, 0);
      sg.add(barnRoof);
      addMountedLantern(sg, { x: barnX + 3.25, topY: 3.72, z: -7.2, mat: nightLanternGold, radius: 0.24, height: 0.48, cordLen: 0.18 });
      addMountedLantern(sg, { x: barnX + 3.25, topY: 3.72, z: 7.2, mat: nightLanternRed, radius: 0.24, height: 0.48, cordLen: 0.18 });

      // 3) 院内青石饮水大马槽（蓄清澈溪水）、双草料大垛与东侧木栅栏拴马横杠！
      addBox(sg, [1.55, 0.88, 6.2], [4.2, 0.68, 0], km.ashlarDark, null, 2.0);
      const troughWater = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 5.5), ditchWaterMat);
      troughWater.rotation.x = -Math.PI * 0.5;
      troughWater.position.set(x + (alongZ ? 4.2 : 0), gy + 1.12, z + (alongZ ? 0 : -4.2));
      if (!alongZ) troughWater.rotation.z = Math.PI * 0.5;
      troughWater.userData.noConsolidate = true;
      root.add(troughWater);

      // 干草料垛 × 2（使用已跨象限复用材质，零增加合批块！）
      addCyl(sg, 0.82, 1.95, 2.75, [6.2, 1.55, -8.8], km.cedarWarm, 10);
      addCyl(sg, 0.72, 1.68, 2.35, [6.6, 1.35, 8.6], km.cedarWarm, 10);

      // 东侧拴马桩横杠 + 马院低矮木栅栏（北/南留宽敞马匹出入通道！）
      for (const hz of [-7.5, -2.5, 2.5, 7.5]) {
        addBox(sg, [0.24, 1.48, 0.24], [7.8, 0.96, hz], km.marbleLight);
      }
      addBox(sg, [0.12, 0.12, 15.4], [7.8, 1.24, 0], km.cypressDark);
      for (const endZ of [-12.6, 12.6]) {
        addBox(sg, [10.6, 0.14, 0.14], [3.6, 1.18, endZ], km.cedarWarm);
        addBox(sg, [10.6, 0.14, 0.14], [3.6, 0.68, endZ], km.cedarWarm);
        for (const px of [-1.2, 2.0, 5.2, 8.6]) {
          addCyl(sg, 0.08, 0.09, 1.48, [px, 0.92, endZ], km.cypressDark, 5);
        }
      }
      // 马厩建筑防穿模碰撞体
      const cw = alongZ ? 3.8 : 13.0;
      const cd = alongZ ? 13.0 : 3.8;
      const cxOff = alongZ ? -5.6 : 0;
      const czOff = alongZ ? 0 : -5.6;
      colliders.push({ type: 'box', min: [x + cxOff - cw, gy, z + czOff - cd], max: [x + cxOff + cw, gy + 5.6, z + czOff + cd] });
      buildings.push({ x, z, width: yardW, depth: yardD, kind: `bianliang-city-stable-${seed}` });
    };

    buildSongCityStableCompound({ x: 506, z: -224, alongZ: true, seed: 1 });   // ① 马行街官驿大马厩
    buildSongCityStableCompound({ x: -300, z: 636, alongZ: false, seed: 2 });  // ② 州桥南官马坊
    buildSongCityStableCompound({ x: -1522, z: 492, alongZ: true, seed: 3 });  // ③ 金明池校场军马厩
  }

  // ★ (10) 十二座王公官宦甲第（吴越王钱俶宅 / 尚书府第 / 枢密使府 / 翰林学士府）+ 州桥/大虹桥/马行街彩棚食肆长街！
  {
    for (const [idx, [mx, mz]] of [
      [-645, -240], [-645, 58], [-645, -455], [-510, -240],
      [645, -260], [645, 58], [645, -455], [335, -310],
      [-955, 760], [955, 290], [955, -520], [-210, -955],
    ].entries()) {
      reserveBox(mx, mz, 48, 38);
      buildUrbanAristocratMansion({ parent: staticGroup, figureParent: dynamicGroup, x: mx, z: mz, yaw: 0, scale: 1.38, titleVariant: idx % 2, mats, groundAt, colliders, seed: 910 + idx * 17 });
    }

    // 州桥汴河两岸 + 东郊大虹桥桥头 + 蔡河龙津桥头《清明上河图》彩棚食肆茶摊与遮阳草棚！
    const stallCanopyMats = [songBannerRed, songBannerCyan, songStrawAwning, songBannerOchre];
    const ceramicJarMat = new THREE.MeshStandardMaterial({ color: 0x7a4a2e, roughness: 0.56 });
    const steamerMat = new THREE.MeshStandardMaterial({ color: 0xd4b982, roughness: 0.82 });
    const pennantMat = new THREE.MeshStandardMaterial({ color: 0xe6d4a8, roughness: 0.85, side: THREE.DoubleSide });
    let stallIdx = 0;
    const stallXs = [];
    for (let bx = -360; bx <= 360; bx += 24) { if (Math.abs(bx) >= 44) stallXs.push(bx); }
    for (let bx = 1550; bx <= 1770; bx += 22) { if (Math.abs(bx - 1660) >= 26) stallXs.push(bx); }
    for (const bx of stallXs) {
      const cz = groundAt.bianRiverCenterZ(bx);
      const czAhead = groundAt.bianRiverCenterZ(bx + 3.0);
      const hw = groundAt.bianRiverHalfWAt(bx);
      const riverYaw = -Math.atan2(czAhead - cz, 3.0);
      for (const side of [-1, 1]) {
        const sz = cz + side * (hw + 9.4);
        if (groundAt.isWater(bx, sz, 2.5) || groundAt.isInUrbanCreek(bx, sz, 2.5)) continue;
        if (Math.abs(sz - 412) < 16 || Math.abs(sz - 520) < 16) continue;
        const py = BIANLIANG_SPEC.cityGroundY;
        const sg = new THREE.Group();
        sg.position.set(bx, py, sz);
        sg.rotation.y = riverYaw + (side > 0 ? Math.PI : 0);
        staticGroup.add(sg);

        const canopyMat = stallCanopyMats[(stallIdx++) % stallCanopyMats.length];
        addBox(sg, [6.4, 0.28, 3.8], [0, 0.14, 0], km.ashlarDark, null, 3.0);
        addBox(sg, [6.1, 0.08, 3.5], [0, 0.30, 0], km.cedarWarm, null, 3.0);
        for (const pxOff of [-2.9, 2.9]) for (const pzOff of [-1.6, 1.6]) addCyl(sg, 0.10, 0.11, 3.0, [pxOff, 1.80, pzOff], km.cypressDark, 6);
        addBox(sg, [6.1, 0.15, 0.15], [0, 3.22, 1.6], km.cypressDark);
        addBox(sg, [6.1, 0.15, 0.15], [0, 3.22, -1.6], km.cypressDark);
        addBox(sg, [7.0, 0.12, 2.5], [0, 3.66, 1.0], canopyMat, [0.34, 0, 0]);
        addBox(sg, [7.0, 0.12, 2.5], [0, 3.66, -1.0], canopyMat, [-0.34, 0, 0]);
        addBox(sg, [7.15, 0.16, 0.22], [0, 4.08, 0], km.cypressDark);
        addBox(sg, [4.5, 0.94, 0.82], [-0.4, 0.78, 0.62], km.cedarWarm);
        addBox(sg, [4.66, 0.08, 0.94], [-0.4, 1.28, 0.62], km.darkWalnut);
        for (const jx of [-2.0, -1.35, 0.7]) addCyl(sg, 0.16, 0.22, 0.46, [jx, 1.54, 0.62], ceramicJarMat, 7);
        addCyl(sg, 0.25, 0.25, 0.54, [-0.35, 1.58, 0.62], steamerMat, 8);
        addBox(sg, [1.22, 0.74, 1.08], [2.0, 0.68, 0.35], km.darkWalnut);
        const lMat = stallIdx % 2 === 0 ? nightLanternGold : nightLanternRed;
        addMountedLantern(sg, { x: -2.2, topY: 3.14, z: 1.68, mat: lMat, radius: 0.26, height: 0.52, cordLen: 0.22 });
        addMountedLantern(sg, { x: 2.2, topY: 3.14, z: 1.68, mat: lMat === nightLanternGold ? nightLanternRed : nightLanternGold, radius: 0.26, height: 0.52, cordLen: 0.22 });
        addCyl(sg, 0.04, 0.05, 4.4, [-3.2, 2.25, 1.75], km.cypressDark, 5);
        addBox(sg, [0.66, 1.25, 0.04], [-3.64, 3.62, 1.75], pennantMat);
      }
    }
  }
  return {
    reservedLandmarks,
    reserveBox,
    buildSongCaiLouHuanMen,
    fanlouPlinthH,
    jiaofangDancers,
    jiaofangMusicians,
    kaifengYamenRef,
    daXiangguoRef,
    taixueWenmiaoRef,
    confuciusPlazaRef,
  };
}
