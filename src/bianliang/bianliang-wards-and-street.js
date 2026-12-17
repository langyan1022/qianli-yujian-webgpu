import * as THREE from 'three/webgpu';
import { finishBuild } from '../world/build-sections.js';
import { createWardFinishes, wardJoineryMaterial, marketFinishes } from '../tsl/settlement-node.js';
import { wardJoinery } from './ward-joinery.js';
import { wardTrimGeometry, wardTrimMaterial } from './ward-trim.js';
import { collectTrees, gardenFoliage, plantWards } from './ward-garden.js';
import { moatGarden } from './quay-garden.js';
import {gardenPlanting} from './garden-planting.js';
import { buildEastVerge } from './east-verge.js';
import {wornAprons} from './verge-earth.js';
import { riverbankPlants } from '../world/riverbank-trees.js';
import { wardRoofPlan, wardRoofs } from './ward-roofs.js';
import { marketPlan,tabletopShadows,STAGE_ROOF } from './market-plan.js';
import { marketKit } from './market-stage.js';
import { marketCloth } from './market-cloth.js';
import { stagePainting } from './market-painting.js';
import { wardTiles } from '../tsl/ward-tiles.js';
import { cornerCourts, COURT_X, COURT_Z, COURT_STEP, COURT_TREE } from './corner-courts.js';
import { CELL_X, CELL_Z, surveyWard, wardLots } from './ward-lots.js';
import {prefectureStreets} from './prefecture-streets.js';
import { addWalkPlan, gardenWall, walkPlan } from './ward-floorplan.js';
import { splitWaterfront, clearRiverCorners } from './waterside-lots.js';
import { wellLife } from './well-life.js';
import { furnishWards, householdPlan } from './ward-household.js';
import { contactMaterial, wardContacts } from './ward-contact.js';
import { getCurvedXuanshanRoofGeometries } from '../world/xuanshan-roof.js';
import { buildEastMarketArt } from './east-market-art.js';
import { createBuildingShadows } from './building-shadows.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addOpenCarvedDoors, furnishFanlouWineHall } from '../song-interiors.js';
import { computeYamenEnterableEntry } from '../song-interior-guide.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  addSongGuardianLionPair,
  addSongDrumStonePair,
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
  createImperialLotusDrifts,
} from '../bianliang-realism-kit.js';
import { getGlobalWindState } from '../wind-field.js';
import { SONG_BUILDING_BY_ID, createSongBuildingInstancer } from '../song-building-assets.js';
import { bridgePlan } from '../world/landmark-bridges.js';
import {creekCrossings} from './creek-crossings.js';
import {
  createSeededRng,
  consolidateGroupByMaterial,
  bakePrototypeParts,
  createBianliangBuildPrimitives,
} from './bianliang-static-merge.js';

export function buildBianliangWardsAndStreet(ctx) {
  return finishBuild(wardSteps(ctx));
}

export function* wardSteps(ctx) {
  const {
    previewMode, rng, root, staticGroup, instancedGroup, dynamicGroup, groundAt, roadCorridorGuard, colliders, buildings, groundChecks, gateControllers, archTex, km, wallKitMats, songPalaceTile, songEmeraldGlaze, songPalaceWallBrick, songPalaceWallBrickDark, songPalaceTimber, songPalaceDougong, songPalaceWallWarm, songStonePave, songRoadFlagstone, songYuDaoStone, songRainbowTimber, songStrawAwning, songBannerCyan, songBannerRed, songBannerOchre, gateDoorCrimsonMat, gateIronStrapMat, gateBronzeStudMat, peonyCrimsonMat, peonyPinkMat, peonyGoldMat, gardenLoamMat, gardenShrubMat, nightLanternRed, nightLanternGold, nightWindowGlow, mats, addBox, addCyl, addBeam, addMountedLantern, roofBuilder, addOrganicSongTree, pineBuilder, majorAvenuesX, majorAvenuesZ, ditchWaterMat, ditchBedMat,
    addFloweringBlossomTree, addGardenLanternPost,
    reservedLandmarks, reserveBox, buildSongCaiLouHuanMen,
  } = ctx;
  // =========================================================================
  // 8. 20,000+ 栋《清明上河图》宋代五大社会分区里坊建筑群：
  //    【官宦宅第区 / 富人园林豪宅区 / 繁华商业街市 / 平民四合院与手工作坊 / 穷人贫民茅舍棚户区】
  //    绝非清一色灰瓦盒！带开放院落（水井/晾衣架/染坊晒布/菜畦/草垛/茶棚/彩旗/高大庭院古树）！
  // =========================================================================
  const mudWallMat = new THREE.MeshStandardMaterial({ color: 0xb59c76, roughness: 0.90, map: archTex.plasterMap, bumpMap: archTex.plasterBump, bumpScale: 0.024 });
  const finishes = createWardFinishes();
  const earthYardMat=finishes.earth;
  const light=ctx.settlementLight;
  if(light)for(const [part,mat] of Object.entries(finishes)){
    light.light(mat,{shade:['slab','earth'].includes(part)?.66:.18,spill:part==='oak'?1.94:1.16});
  }
  const houseShapes = [];
  const addMiniSongHouse = (parent, {
    x, z, w, d, stories = 1, tileMat = km.greyTile, wallMat = km.whitePlaster,
    rotY = 0, withLantern = false, withAwning = false, gable = false,
    thatch = false, shopFlagMat = null, awningMat = null,
  }) => {
    const hg = new THREE.Group();
    hg.name="ward-house";
    hg.position.set(x, 0, z);
    hg.rotation.y = rotY;
    parent.add(hg);
    const h = stories === 3 ? 9.4 : (stories === 2 ? 6.2 : (thatch ? 2.75 : 3.4));
    const baseOff = thatch ? 0.18 : 0.36;
    addBox(hg, [w + 0.44, thatch ? 0.24 : 0.40, d + 0.44], [0, thatch ? 0.12 : 0.20, 0], thatch ? earthYardMat : km.ashlarDark);
    const skin = wallMat === km.marbleWarm ? finishes.mortar : wallMat;
    addBox(hg, [w, h, d], [0, baseOff + h * 0.5, 0], skin);
    // 露明木构框架：四角立柱 + 檐下阑额普柏枋
    for (const sx of [-w * 0.49, w * 0.49]) for (const sz of [-d * 0.49, d * 0.49]) {
      addBox(hg, [0.24, h, 0.24], [sx, baseOff + h * 0.5, sz], km.cypressDark);
    }
    addBox(hg, [w + 0.30, 0.24, d + 0.30], [0, baseOff + h - 0.12, 0], km.cypressDark);
    // 实木大门与雕花暖光窗棂
    const doorH = Math.min(2.12, h * 0.72);
    addBox(hg, [Math.min(3.4,w*.357), doorH, d + 0.14], [0, baseOff + doorH * 0.5, 0], km.darkWalnut);
    if (previewMode && !thatch) {
      addBox(hg, [w - 1.2, Math.min(1.52, h * 0.40), d + 0.11], [0, baseOff + 1.88, 0], nightWindowGlow, null, [2.4, 1.6]);
    }
    if (withAwning) {
      addBox(hg, [w * 0.88, 0.09, 2.3], [0, 2.75, d * 0.5 + 1.05], awningMat ?? songStrawAwning, [0.32, 0, 0]);
      for (const sx of [-w * 0.40, w * 0.40]) {
        addCyl(hg, 0.055, 0.065, 2.48, [sx, 1.48, d * 0.5 + 2.02], km.cypressDark, 5);
      }
    }
    if (shopFlagMat) {
      addCyl(hg, 0.045, 0.055, 4.6, [w * 0.46, 3.6, d * 0.5 + 0.65], km.cypressDark, 5);
      addBox(hg, [0.05, 1.65, 0.78], [w * 0.46, 4.9, d * 0.5 + 1.05], shopFlagMat);
    }
    for(let floor=1;floor<stories;floor++) {
      const level=3.093*(floor-1);
      if(previewMode)addBox(hg,[w-1.2,1.363,d+.11],[0,5.082+level,0],nightWindowGlow,null,[2.4,1.5]);
      addBox(hg,[w+.246,.208,d+.246],[0,3.93+level,0],km.cedarWarm);
    }
    const tileTint=tileMat===songPalaceTile?0x465b5e:0x545b5d;
    houseShapes.push({x,z,w,d,rotY,stories,thatch,withLantern,withAwning,gable,tileTint,
      eave:baseOff+h-.06,rise:stories>=3?2.72:thatch?1.85:2.18});
  };

  // Prototype trees are instanced separately from the roof and masonry.
  const addMiniTree = (parent,x,z,scale=1,gold=false,kind=null) =>
    addOrganicSongTree(parent,x,.258,z,scale*1.31,gold,kind);
  let trees=[],walkable=[];
  function bakeWard(group) {
    trees=collectTrees(group);
    walkable=walkPlan(group,houseShapes,trees);
    for(const h of houseShapes)if(h.thatch){
      const {args,yaw}=wardRoofPlan(h,houseShapes);
      const {tileGeom,trimGeom,gableGeom}=getCurvedXuanshanRoofGeometries(...args);
      for(const [geo,surface] of [[tileGeom,finishes.thatch],[trimGeom,finishes.oak],[gableGeom,finishes.yellowMud]]){
        const mesh=new THREE.Mesh(geo,surface);
        mesh.position.set(h.x,h.eave,h.z);
        mesh.rotation.y=yaw;
        group.add(mesh);
      }
    }
    return bakePrototypeParts(group);
  }
  function addWardFoundation(g,mat=songStonePave){
    const earth=mat===earthYardMat;
    addBox(g,[38.76,.75,34.76],[0,-.235,0],earth?finishes.earth:finishes.slab);
    addBox(g,[38.2,2.2,34.2],[0,-.82,0],earth?finishes.earth:finishes.slab);
  }

  // ① 繁华商业街坊（临街彩棚铺面、招幌酒旗、街心市集摊伞、货筐酒坛与高大古槐！）
  const buildWardProtoCommercial = () => {
    const g = new THREE.Group();
    addWardFoundation(g);
    addMiniSongHouse(g, { x: -12.5, z: 10.6, w: 10.6, d: 6.8, stories: 3, tileMat: km.greyTile, wallMat: km.whitePlaster, withLantern: true, withAwning: true, shopFlagMat: songBannerRed, awningMat: songBannerRed });
    addMiniSongHouse(g, { x: 0.0, z: 10.8, w: 10.8, d: 6.8, stories: 2, tileMat: km.greyTile, wallMat: km.marbleWarm, withLantern: true, withAwning: true, gable: true, shopFlagMat: songBannerOchre, awningMat: songStrawAwning });
    addMiniSongHouse(g, { x: 12.5, z: 10.6, w: 10.6, d: 6.8, stories: 3, tileMat: songPalaceTile, wallMat: km.whitePlaster, withLantern: true, withAwning: true, shopFlagMat: songBannerCyan, awningMat: songBannerCyan });
    addMiniSongHouse(g, { x: -12.4, z: -11.4, w: 10.6, d: 6.8, stories: 2, tileMat: km.greyTile, wallMat: km.marbleWarm, gable: true, withAwning: true, shopFlagMat: songBannerRed });
    addMiniSongHouse(g, { x: 0.2, z: -11.4, w: 10.4, d: 6.8, stories: 3, tileMat: km.greyTile, wallMat: km.whitePlaster, withLantern: true, withAwning: true, shopFlagMat: songBannerOchre });
    addMiniSongHouse(g, { x: 12.4, z: -11.4, w: 10.4, d: 6.8, stories: 2, tileMat: songPalaceTile, wallMat: km.whitePlaster, gable: true, withLantern: true });
    addMiniTree(g, -14.2, -1.2, 1.15, true);
    addMiniTree(g, 14.2, -1.2, 1.18, false);
    return bakeWard(g);
  };

  // ② 平民四合院生活院落（敞亮内院：水井 + 晾衣竹竿彩衣 + 翠绿菜畦 + 石桌石凳 + 高大桃槐古树！）
  const buildWardProtoCourtyards = () => {
    const g = new THREE.Group();
    addWardFoundation(g);
    for (const cx of [-9.4, 9.4]) {
      addBox(g, [17.0, 2.5, 0.42], [cx, 1.25, -15.6], km.whitePlaster);
      addBox(g, [17.0, 2.5, 0.42], [cx, 1.25, 15.6], km.whitePlaster);
      const side=Math.sign(cx);
      addBox(g,[.42,2.5,31.2],[side,1.25,0],km.whitePlaster);
      gardenWall(addBox,g,17.8*side,km.whitePlaster);
      addMiniSongHouse(g, { x: cx, z: -11.0, w: 12.6, d: 5.8, stories: 2, tileMat: km.greyTile, wallMat: km.whitePlaster });
      addMiniSongHouse(g, { x: cx - 5.6, z: -1.8, w: 3.8, d: 8.6, stories: 1, tileMat: km.greyTile, wallMat: km.marbleWarm, gable: true });
      addMiniSongHouse(g, { x: cx + 5.6, z: -1.8, w: 3.8, d: 8.6, stories: 1, tileMat: km.greyTile, wallMat: km.whitePlaster, gable: true });
      addMiniSongHouse(g, { x: cx, z: 12.0, w: 12.4, d: 4.8, stories: 1, tileMat: km.greyTile, wallMat: km.marbleWarm, withLantern: true, gable: true });
      addMiniTree(g, cx + 2.8, 7.6, 1.15, cx > 0);
    }
    return bakeWard(g);
  };

  // ③ 【官宦宅第区】（皇城东西两侧高官大宅：深青灰琉璃脊正殿 + 宏伟朱漆门楼 + 庭院荷池太湖石 + 参天古银杏！）
  const buildWardProtoOfficialMansion = () => {
    const g = new THREE.Group();
    addWardFoundation(g, songYuDaoStone);
    // 高耸素白高墙 + 青瓦墙帽
    addBox(g, [36.8, 3.8, 0.62], [0, 1.9, -15.8], songPalaceWallWarm);
    addBox(g, [36.8, 3.8, 0.62], [0, 1.9, 15.8], songPalaceWallWarm);
    addBox(g, [0.62, 3.8, 32.0], [-18.2, 1.9, 0], songPalaceWallWarm);
    addBox(g, [0.62, 3.8, 32.0], [18.2, 1.9, 0], songPalaceWallWarm);
    // 后进两层高官主厅 + 东西厢房 + 气派乌头大门楼！
    addMiniSongHouse(g, { x: 0, z: -9.8, w: 22.0, d: 8.0, stories: 2, tileMat: songPalaceTile, wallMat: songPalaceWallWarm, withLantern: true });
    addMiniSongHouse(g, { x: -12.8, z: 1.5, w: 5.6, d: 11.4, stories: 1, tileMat: songPalaceTile, wallMat: songPalaceWallWarm });
    addMiniSongHouse(g, { x: 12.8, z: 1.5, w: 5.6, d: 11.4, stories: 1, tileMat: songPalaceTile, wallMat: songPalaceWallWarm });
    addMiniSongHouse(g, { x: 0, z: 12.8, w: 11.2, d: 5.2, stories: 2, tileMat: songEmeraldGlaze, wallMat: songPalaceTimber, withLantern: true });
    // 中庭太湖石池苑 + 参天双银杏！
    addCyl(g, 4.2, 4.5, 0.52, [0, 0.50, 1.5], km.marbleLight, 12);
    addCyl(g, 3.7, 3.7, 0.56, [0, 0.52, 1.5], ditchBedMat, 12);
    addBox(g, [1.8, 2.4, 1.5], [0, 1.5, 1.5], km.ashlarDark);
    addMiniTree(g, -6.8, 4.8, 1.25, true);
    addMiniTree(g, 6.8, 4.8, 1.25, true);
    addMiniTree(g, -7.2, -3.5, 1.15, false);
    addMiniTree(g, 7.2, -3.5, 1.15, false);
    return bakeWard(g);
  };

  // ④ 【富人园林豪宅区】（商贾大户私家园林：翠绿琉璃八角亭 + 雕栏华宅 + 牡丹花圃 + 碧波池 + 满庭桃柳！）
  const buildWardProtoRichEstate = () => {
    const g = new THREE.Group();
    addWardFoundation(g, songYuDaoStone);
    addBox(g, [36.6, 3.0, 0.48], [0, 1.5, -15.6], km.whitePlaster);
    addBox(g, [36.6, 3.0, 0.48], [0, 1.5, 15.6], km.whitePlaster);
    addBox(g, [0.48, 3.0, 31.6], [-18.0, 1.5, 0], km.whitePlaster);
    addBox(g, [0.48, 3.0, 31.6], [18.0, 1.5, 0], km.whitePlaster);
    addMiniSongHouse(g, { x: 0, z: -10.5, w: 16.5, d: 7.0, stories: 3, tileMat: songPalaceTile, wallMat: km.whitePlaster, withLantern: true });
    addMiniSongHouse(g, { x: -12.6, z: 2.2, w: 7.4, d: 10.6, stories: 2, tileMat: km.greyTile, wallMat: km.marbleWarm, withLantern: true });
    addMiniSongHouse(g, { x: 12.6, z: 2.2, w: 7.4, d: 10.6, stories: 2, tileMat: km.greyTile, wallMat: km.whitePlaster, withLantern: true });
    // 庭院翠绿琉璃赏景水亭 + 牡丹花坛 + 满园茂林！
    addMiniSongHouse(g, { x: 0, z: 2.4, w: 7.2, d: 7.2, stories: 1, tileMat: songEmeraldGlaze, wallMat: songPalaceTimber, withLantern: true });
    addBox(g, [6.4, 0.65, 3.8], [0, 0.58, 11.4], km.marbleLight);
    addBox(g, [5.6, 0.72, 3.0], [0, 0.88, 11.4], peonyPinkMat);
    addMiniTree(g, -6.4, -4.6, 1.22, false, 'willow');
    addMiniTree(g, 6.4, -4.6, 1.22, true);
    addMiniTree(g, -6.2, 9.6, 1.18, false);
    addMiniTree(g, 6.2, 9.6, 1.18, false, 'willow');
    return bakeWard(g);
  };

  // ⑤ 【手工作坊与染坊院落】（非瓦房单调感！高架彩色晒布染坊 + 茅草工棚 + 堆木堆粮院子！）
  const buildWardProtoArtisan = () => {
    const g = new THREE.Group();
    addWardFoundation(g, earthYardMat);
    addMiniSongHouse(g, { x: -11.5, z: -10.4, w: 11.0, d: 6.4, stories: 2, tileMat: km.greyTile, wallMat: km.marbleWarm, gable: true, withAwning: true });
    addMiniSongHouse(g, { x: 11.2, z: -10.4, w: 11.2, d: 6.4, stories: 1, thatch: true, wallMat: mudWallMat });
    addMiniSongHouse(g, { x: -12.0, z: 10.2, w: 10.4, d: 6.2, stories: 1, tileMat: km.greyTile, wallMat: km.whitePlaster, withAwning: true, gable: true });
    addMiniTree(g, -13.5, 1.2, 1.15, false);
    return bakeWard(g);
  };

  // ⑥ 【穷人贫民区与城郊茅草棚户院落】（低矮黄土坯茅草屋 + 竹篱笆院墙 + 稻草垛 + 菜畦 + 柴垛 + 晾衣绳 + 杂树！）
  const buildWardProtoPoorQuarter = () => {
    const g = new THREE.Group();
    addWardFoundation(g, earthYardMat);
    // 七座错落低矮茅草土坯小屋 & 半瓦棚屋（绝非富贵瓦房！）
    addMiniSongHouse(g, { x: -10.8, z: -10.2, w: 8.4, d: 5.4, stories: 1, thatch: true, wallMat: mudWallMat });
    addMiniSongHouse(g, { x: 1.8, z: -10.5, w: 7.6, d: 5.2, stories: 1, thatch: true, wallMat: mudWallMat });
    addMiniSongHouse(g, { x: 11.8, z: -9.6, w: 6.8, d: 5.6, stories: 1, tileMat: km.greyTile, wallMat: mudWallMat, gable: true });
    addMiniSongHouse(g, { x: -11.4, z: 2.2, w: 7.2, d: 5.8, stories: 1, thatch: true, wallMat: mudWallMat, rotY: Math.PI * 0.5 });
    addMiniSongHouse(g, { x: 10.6, z: 9.8, w: 8.2, d: 5.4, stories: 1, thatch: true, wallMat: mudWallMat });
    addMiniSongHouse(g, { x: -9.8, z: 10.8, w: 7.4, d: 5.0, stories: 1, thatch: true, wallMat: km.marbleWarm, withAwning: true });
    addMiniTree(g, -3.5, -2.5, 1.18, false, 'willow');
    addMiniTree(g, 5.2, -4.2, 1.12, false);
    return bakeWard(g);
  };

  // ⑦ 【市井茶肆小吃与瓦肆街心广场】（开放社交广场：戏曲说书小台 + 彩伞食摊 + 露天茶桌 + 遮荫古树！）
  const buildWardProtoMarketPlaza = () => {
    const g = new THREE.Group();
    addWardFoundation(g);
    addMiniSongHouse(g, { x: -12.0, z: -11.2, w: 11.4, d: 6.4, stories: 2, tileMat: km.greyTile, wallMat: km.whitePlaster, withLantern: true, withAwning: true, shopFlagMat: songBannerRed });
    addMiniSongHouse(g, { x: 11.8, z: -11.2, w: 11.4, d: 6.4, stories: 2, tileMat: songPalaceTile, wallMat: km.marbleWarm, withLantern: true, withAwning: true, shopFlagMat: songBannerOchre });
    addBox(g, [9.2, 1.25, 6.4], [0, 0.85, -10.8], km.ashlarDark);
    addMiniTree(g, -14.8, -2.2, 1.24, true);
    addMiniTree(g, 14.8, -2.2, 1.24, false);
    return bakeWard(g);
  };

  const buildWardProtoPocket = () => {
    const g = new THREE.Group();
    addBox(g,[18.76,.75,18.76],[0,-.235,0],finishes.slab);
    addBox(g, [18.2, 2.2, 18.2], [0, -0.82, 0], finishes.slab);
    addMiniSongHouse(g, { x: -4.2, z: -4.2, w: 7.6, d: 6.2, stories: 2, tileMat: km.greyTile, wallMat: km.whitePlaster, withLantern: true, gable: true });
    addMiniSongHouse(g, { x: 4.5, z: -4.0, w: 6.6, d: 6.0, stories: 1, thatch: true, wallMat: mudWallMat });
    addMiniSongHouse(g, { x: 3.6, z: 4.4, w: 8.4, d: 6.0, stories: 2, tileMat: songPalaceTile, wallMat: km.whitePlaster, withLantern: true, withAwning: true, shopFlagMat: songBannerRed });
    addMiniTree(g, COURT_TREE.x, COURT_TREE.z, 1.05, true);
    return bakeWard(g);
  };

  const buildProtoTree = kind => {
    const g = new THREE.Group();
    addOrganicSongTree(g, 0, 0, 0, kind === 'willow' ? 1.38 : 1.24, kind === 'ginkgo', kind);
    return bakeWard(g);
  };

  // 索引表：0=commercial, 1=courtyards, 2=poorQuarter, 3=richEstate, 4=treeGreen, 5=treeGold, 6=treeWillow, 7=pocket, 8=officialMansion, 9=artisan, 10=marketPlaza
  const replacement = new Map([
    [km.whitePlaster, finishes.mortar], [songPalaceWallWarm, finishes.mortar],
    [km.darkWalnut, finishes.oak], [km.ashlarDark, finishes.alleyStone],
    [mudWallMat, finishes.yellowMud], [songStrawAwning, finishes.thatch],
  ]);
  function prototype(key, housesPerBlock, h, build) {
    houseShapes.length = 0;
    const parts = build();
    if (housesPerBlock) for (const part of parts) {
      if (replacement.has(part.mat)) part.mat = replacement.get(part.mat);
    }
    const props=householdPlan(key,walkable);
    marketPlan(key,walkable);
    return { key, housesPerBlock, h, props, parts, trees, houses:houseShapes.slice(),plan:walkable };
  }
  const wardProtos = [
    prototype('commercial', 8, 11.0, buildWardProtoCommercial),
    prototype('courtyards', 8, 8.2, buildWardProtoCourtyards),
    prototype('poorQuarter', 7, 5.4, buildWardProtoPoorQuarter),
    prototype('richEstate', 5, 11.2, buildWardProtoRichEstate),
    prototype('treeGreen', 0, 9.0, () => buildProtoTree('broadleaf')),
    prototype('treeGold', 0, 9.0, () => buildProtoTree('ginkgo')),
    prototype('treeWillow', 0, 9.0, () => buildProtoTree('willow')),
    prototype('pocket', 3, 8.2, buildWardProtoPocket),
    prototype('officialMansion', 5, 10.6, buildWardProtoOfficialMansion),
    prototype('artisan', 4, 8.4, buildWardProtoArtisan),
    prototype('marketPlaza', 4, 9.2, buildWardProtoMarketPlaza),
  ];
  const protoMatrices = wardProtos.map(() => []);

  const isWardBlocked = (x, z) => {
    const ax = Math.abs(x), az = Math.abs(z);
    const inCity = ax <= 1340 && az <= 1458;
    const cz = groundAt.bianRiverCenterZ(x);
    const inEastSuburb = x >= 1536 && x <= 1840 && Math.abs(z - cz) >= 54 && Math.abs(z - cz) <= 195;
    const inSouthSuburb = ax >= 52 && ax <= 420 && z >= 1656 && z <= 1830;
    const inWestSuburb = x >= -1840 && x <= -1540 && z >= -180 && z <= 120;
    if (!inCity && !inEastSuburb && !inSouthSuburb && !inWestSuburb) return true;

    if (Math.abs(ax - 820) < 35 && az <= 776) return true;
    if (Math.abs(az - 740) < 35 && ax <= 856) return true;
    if (x >= -368 && x <= 254 && z >= -562 && z <= 214) return true;
    if (x >= -368 && x <= 448 && z >= -756 && z <= -404) return true;
    if (ax < 52 && z >= 145) return true;

    for (const vx of majorAvenuesX) {
      if (vx === 0) continue;
      if (vx === 120 && z > -530) continue;
      if ((vx === -760 || vx === 760) && z < 735) continue;
      if (Math.abs(x - vx) < 23.0) return true;
    }
    for (const vz of majorAvenuesZ) {
      if (vz === 412 && x < -10) continue;
      if (vz === 520 && x > 10) continue;
      if (vz === 20 && ax < 1070) continue;
      if (vz === -700 && x > -1070) continue;
      if (vz === -90 && x > -360 && x < 250) continue;
      if (Math.abs(z - vz) < 22.0) return true;
    }
    if (Math.abs(x - 1660) < 28 && z >= 860 && z <= 1260) return true;
    for (const ngx of [-980, -180, 1060]) {
      if (z < -1120 && Math.abs(x - ngx) < 25) return true;
    }

    if (Math.abs(z - cz) < groundAt.bianRiverHalfWAt(x) + 27) return true;
    if (groundAt.isWater(x, z, 21.0) || groundAt.isInUrbanCreek(x, z, 22.0) || groundAt.meshGroundAt(x, z) < 2.2) return true;
    for (const r of reservedLandmarks) {
      if (x >= r.x0 - 20 && x <= r.x1 + 20 && z >= r.z0 - 18 && z <= r.z1 + 18) return true;
    }
    if (roadCorridorGuard.isBlocked(x, z, 18.0)) return true;
    return false;
  };

  const dummy = new THREE.Object3D();
  let wardBlockCount = 0;
  let urbanHouseCount = 0;
  let blockSeed = 3001;
  const lots=wardLots(),placedMainWards=lots.placed;
  const canalHouses=[],cornerHouses=[];
  const reservations=[];

  // =========================================================================
  // 层叠院落、街边店铺和独立地标共用 15 套营造图样。
  //     先通过 reserveBox() 预留精品单栋用地，再由双档 LOD InstancedMesh 异步流式接管。
  // =========================================================================
  const sculptedBuildingPlacements = [];
  const sculptedCircles = [];
  const sculptedStonePads = [];
  const sculptedEarthPads = [];
  const tryReserveSculptedBuilding = ({
    id,
    x,
    z,
    yaw = 0,
    scale = 1.0,
    scaleXZ = null,
    scaleX = null,
    scaleY = null,
    allowWaterBridge = false,
    yOverride = null,
    skipReserve = false,
    insideReserved = false,
    tightRow = false,
    skipAutoGreenery = false,
    waterPad = 3.5,
    region = 'urban',
    withPad = true,
  }) => {
    const spec = SONG_BUILDING_BY_ID[id];
    if (!spec) return false;
    const sXZ = scaleXZ ?? scale;
    const sY = scaleY ?? scale;
    const hw = spec.width * 0.5 * (scaleX??sXZ);
    const hd = spec.depth * 0.5 * sXZ;
    const ca = Math.abs(Math.cos(yaw)), sa = Math.abs(Math.sin(yaw));
    const extX = hw * ca + hd * sa;
    const extZ = hw * sa + hd * ca;
    const rad = Math.hypot(hw, hd);

    if (!allowWaterBridge) {
      if (groundAt.isWater(x, z, Math.max(waterPad, rad * 0.48)) || groundAt.isInUrbanCreek(x, z, Math.max(2.5, rad * 0.45)) || groundAt.isInPalaceCanal(x, z, 2.5)) {
        return false;
      }
      if (groundAt.meshGroundAt(x, z) < 2.15) return false;
      if (roadCorridorGuard.isBlocked(x, z, Math.max(2.2, tightRow ? Math.min(extX, extZ) * 0.92 : rad * 0.68))) return false;
      // 严禁叠压既有地标与大内皇宫核心建筑（划定专区内紧排商铺可通过 insideReserved 跳过自身街区围框）
      if (!insideReserved) {
        for (let i = 0; i < reservedLandmarks.length; i++) {
          const r = reservedLandmarks[i];
          if (x + extX + 1.5 >= r.x0 && x - extX - 1.5 <= r.x1 && z + extZ + 1.5 >= r.z0 && z - extZ - 1.5 <= r.z1) {
            return false;
          }
        }
      }
      // 临街店铺使用精确的外接矩形，让相邻屋檐之间留出间距。
      for (let i = 0; i < sculptedCircles.length; i++) {
        const c = sculptedCircles[i];
        if (tightRow || c.tightRow) {
          if (Math.abs(x - c.x) < extX + c.extX + 0.45 && Math.abs(z - c.z) < extZ + c.extZ + 0.45) return false;
        } else {
          const minD = rad * 0.78 + c.r + 1.8;
          if ((x - c.x) ** 2 + (z - c.z) ** 2 < minD * minD) return false;
        }
      }
    }

    const gy = allowWaterBridge
      ? BIANLIANG_SPEC.cityGroundY+.031-bridgePlan(id).landing*sY
      : yOverride ?? (groundAt(x, z) - 0.08);
    // 庭院铺地与房屋分批绘制。
    if (withPad && !allowWaterBridge && id !== 'song-celadon-archway' && id !== 'song-waterside-pavilion') {
      const targetPads = (region === 'rural') ? sculptedEarthPads : sculptedStonePads;
      targetPads.push({ x, y: gy + 0.02, z, w: extX * 2 + (tightRow ? 1.4 : 2.8), d: extZ * 2 + (tightRow ? 1.4 : 2.8) });
    }
    sculptedBuildingPlacements.push({
      id,
      x,
      y: gy + (id==='song-inn-stable-yard'||id.startsWith('song-thatch-')?.108:0),
      shopFront: id==='song-two-story-shop'&&skipAutoGreenery&&Math.abs(z-612)===13,
      z,
      yaw,
      scaleXZ: sXZ,
      scaleY: sY,
      scaleX: scaleX ?? sXZ,
      disableDNA: allowWaterBridge,
      region,
      skipAutoGreenery,
      nearR: spec.nearR,
      farR: spec.farR,
    });
    sculptedCircles.push({ x, z, extX, extZ, r: rad * 0.78, tightRow });
    if (!skipReserve && !insideReserved && !allowWaterBridge) {
      reserveBox(x, z, extX + 2.0, extZ + 2.0);
    }
    if (!allowWaterBridge) {
      buildings.push({ x, z, width: extX * 2, depth: extZ * 2, kind: `bianliang-sculpted-${id}` });
    }
    return true;
  };

  // 沿御街、州桥、寺观、瓦肆、河道及四郊布置主要地标。
  const bianZAt = x => groundAt.bianRiverCenterZ(x);
  const curatedBianliangBuildings = [
    // 御街及州桥临街酒楼、茶肆
    { id: 'song-two-story-shop',     x: -64,  z: 590,  yaw: Math.PI * 0.5,  scale: 1.05, region: 'urban' },
    { id: 'song-two-story-shop',     x: 64,   z: 590,  yaw: -Math.PI * 0.5, scale: 1.05, region: 'urban' },
    { id: 'song-two-story-shop',     x: -64,  z: 650,  yaw: Math.PI * 0.5,  scale: 1.04, region: 'urban' },
    { id: 'song-two-story-shop',     x: 64,   z: 650,  yaw: -Math.PI * 0.5, scale: 1.04, region: 'urban' },
    { id: 'song-two-story-shop',     x: -64,  z: 255,  yaw: Math.PI * 0.5,  scale: 1.06, region: 'imperial' },
    { id: 'song-two-story-shop',     x: 64,   z: 255,  yaw: -Math.PI * 0.5, scale: 1.06, region: 'imperial' },
    { id: 'song-two-story-shop',     x: -64,  z: 335,  yaw: Math.PI * 0.5,  scale: 1.04, region: 'imperial' },
    { id: 'song-two-story-shop',     x: 64,   z: 335,  yaw: -Math.PI * 0.5, scale: 1.04, region: 'imperial' },
    // 青碧琉璃三间牌坊 (b04) — 仅严谨落于大相国寺、太学、金明池、琼林苑、大虹桥集市铺装广场入口（绝不突兀孤立于空泥地！）
    { id: 'song-celadon-archway',    x: 265,  z: 388,  yaw: 0,              scale: 1.15, region: 'temple' },
    { id: 'song-celadon-archway',    x: 220,  z: 1126, yaw: 0,              scale: 1.12, region: 'imperial' },
    { id: 'song-celadon-archway',    x: -1536,z: 325,  yaw: -Math.PI * 0.5, scale: 1.12, region: 'imperial' },
    { id: 'song-celadon-archway',    x: -1536,z: 645,  yaw: -Math.PI * 0.5, scale: 1.10, region: 'imperial' },
    { id: 'song-celadon-archway',    x: 1580, z: 952,  yaw: 0,              scale: 1.08, region: 'urban' },
    // 宋式青碧歇山古戏台 (b08) — 严谨落位于桑家瓦子、中瓦子与南瓦肆勾栏戏场广场！
    { id: 'song-opera-stage',        x: 672,  z: 295,  yaw: -Math.PI * 0.5, scale: 1.12, region: 'urban' },
    { id: 'song-opera-stage',        x: -672, z: 635,  yaw: Math.PI * 0.5,  scale: 1.10, region: 'urban' },
    { id: 'song-opera-stage',        x: 372,  z: 1270, yaw: -Math.PI * 0.5, scale: 1.10, region: 'urban' },
    { id: 'song-opera-stage',        x: -220, z: 1260, yaw: 0,              scale: 1.06, region: 'urban' },
    // 宋式重檐朱柱大殿 (b12) — 内外城殿宇、书院大成殿、御苑主殿与佛寺大雄宝殿！
    { id: 'song-double-eave-hall',   x: -175, z: 595,  yaw: 0,              scale: 1.08, region: 'imperial' },
    { id: 'song-double-eave-hall',   x: 430,  z: 295,  yaw: 0,              scale: 1.10, region: 'temple' },
    { id: 'song-double-eave-hall',   x: -440, z: 295,  yaw: 0,              scale: 1.08, region: 'imperial' },
    { id: 'song-double-eave-hall',   x: 440,  z: -1040,yaw: 0,              scale: 1.12, region: 'temple' },
    { id: 'song-double-eave-hall',   x: -440, z: -1040,yaw: 0,              scale: 1.12, region: 'temple' },
    { id: 'song-double-eave-hall',   x: -1685,z: 225,  yaw: 0,              scale: 1.08, region: 'imperial' },
    { id: 'song-double-eave-hall',   x: -1685,z: 842,  yaw: Math.PI,        scale: 1.08, region: 'imperial' },
    // 宋式歇山大殿雅堂 (b01) — 官署偏殿、国子监讲堂、士绅雅堂！（原 (175,595) 让位给州桥东市繁华商业长街，移至前店后宅南院 (175,674)）
    { id: 'song-xieshan-hall',       x: 175,  z: 674,  yaw: 0,              scale: 1.06, region: 'urban' },
    { id: 'song-xieshan-hall',       x: -360, z: 105,  yaw: Math.PI * 0.5,  scale: 1.06, region: 'imperial' },
    { id: 'song-xieshan-hall',       x: 420,  z: -245, yaw: 0,              scale: 1.06, region: 'urban' },
    { id: 'song-xieshan-hall',       x: 132,  z: 1055, yaw: 0,              scale: 1.05, region: 'urban' },
    { id: 'song-xieshan-hall',       x: -220, z: 1055, yaw: 0,              scale: 1.05, region: 'urban' },
    { id: 'song-xieshan-hall',       x: 685,  z: -325, yaw: -Math.PI * 0.5, scale: 1.08, region: 'urban' },
    { id: 'song-xieshan-hall',       x: -685, z: -325, yaw: Math.PI * 0.5,  scale: 1.08, region: 'urban' },
    // 宋式七层八角砖木古塔 (b05) — 四隅名刹古塔（与东北铁塔遥相呼应，天际线层次更丰满！）
    { id: 'song-seven-tier-pagoda',  x: -1120,z: 1085, yaw: 0,              scale: 1.18, region: 'temple' },
    { id: 'song-seven-tier-pagoda',  x: -1120,z: -955, yaw: 0,              scale: 1.18, region: 'temple' },
    { id: 'song-seven-tier-pagoda',  x: 1140, z: 1085, yaw: 0,              scale: 1.18, region: 'temple' },
    { id: 'song-seven-tier-pagoda',  x: -1830,z: 550,  yaw: 0.4,            scale: 1.15, region: 'temple' },
    { id: 'song-seven-tier-pagoda',  x: 1765, z: 890,  yaw: -0.3,           scale: 1.12, region: 'temple' },
    // 宋式临水曲廊水榭 (b02) — 紧贴汴河、蔡河、金明池、琼林苑、铁塔湖驳岸临水观景！
    { id: 'song-waterside-pavilion', x: -120, z: bianZAt(-120) + 37, yaw: Math.PI, scale: 1.06, waterPad: 1.8, region: 'water' },
    { id: 'song-waterside-pavilion', x: 140,  z: bianZAt(140) + 37,  yaw: Math.PI, scale: 1.06, waterPad: 1.8, region: 'water' },
    // This landing has a raised quay. Approach the tea table from the street side.
    { id: 'song-waterside-pavilion', x: -240, z: bianZAt(-240) - 41.6, yaw: Math.PI, scale: 1.06, waterPad: 1.8, region: 'water' },
    { id: 'song-waterside-pavilion', x: 350,  z: bianZAt(350) - 37,  yaw: 0,       scale: 1.06, waterPad: 1.8, region: 'water' },
    { id: 'song-waterside-pavilion', x: 640,  z: bianZAt(640) - 37,  yaw: 0,       scale: 1.05, waterPad: 1.8, region: 'water' },
    { id: 'song-waterside-pavilion', x: -280, z: 822,  yaw: 0,       scale: 1.05, waterPad: 1.8, region: 'water' },
    { id: 'song-waterside-pavilion', x: 280,  z: 898,  yaw: Math.PI, scale: 1.05, waterPad: 1.8, region: 'water' },
    { id: 'song-waterside-pavilion', x: -1548,z: 278,  yaw: -0.6,    scale: 1.08, waterPad: 1.8, region: 'water' },
    { id: 'song-waterside-pavilion', x: -1548,z: 582,  yaw: -0.5,    scale: 1.08, waterPad: 1.8, region: 'water' },
    { id: 'song-waterside-pavilion', x: 688,  z: -955, yaw: -0.6,    scale: 1.06, waterPad: 1.8, region: 'water' },
    // 宋式七间长廊院厅 (b03)、补全完整青瓦粉墙府门合院 (b11)、补全完整粉墙黛瓦四合院 (b14) — 内城官宦与商贾宅第（商业街南侧形成“前店后宅”纵深肌理！）
    { id: 'song-corridor-hall',      x: -175, z: 655,  yaw: 0,              scale: 1.04, region: 'urban' },
    { id: 'song-corridor-hall',      x: 248,  z: 676,  yaw: 0,              scale: 1.02, region: 'urban' },
    { id: 'song-corridor-hall',      x: -510, z: -260, yaw: 0,              scale: 1.05, region: 'imperial' },
    { id: 'song-corridor-hall',      x: 510,  z: -260, yaw: 0,              scale: 1.05, region: 'imperial' },
    { id: 'song-courtyard-gate-wall',x: -115, z: 668,  yaw: 0,              scale: 0.96, region: 'urban' },
    { id: 'song-courtyard-gate-wall',x: 115,  z: 676,  yaw: 0,              scale: 0.96, region: 'urban' },
    { id: 'song-courtyard-gate-wall',x: -440, z: -180, yaw: 0,              scale: 0.98, region: 'imperial' },
    { id: 'song-courtyard-gate-wall',x: 440,  z: -180, yaw: 0,              scale: 0.98, region: 'imperial' },
    { id: 'song-whitewall-courtyard',x: -235, z: 655,  yaw: 0,              scale: 1.04, region: 'urban' },
    { id: 'song-whitewall-courtyard',x: 325,  z: 676,  yaw: 0,              scale: 1.02, region: 'urban' },
    { id: 'song-whitewall-courtyard',x: 485,  z: 65,   yaw: -Math.PI * 0.5, scale: 1.04, region: 'water' },
    { id: 'song-whitewall-courtyard',x: -485, z: 65,   yaw: Math.PI * 0.5,  scale: 1.04, region: 'water' },
    // 宋式驿站马厩小院 (b06)、茅草农舍竹篱小院 (b09)、三合茅草农家大院 (b13) — 东/南/西城郊自然村落错落布局！
    { id: 'song-inn-stable-yard',    x: 1568, z: 932,  yaw: 0.24,           scale: 1.05, region: 'rural' },
    { id: 'song-inn-stable-yard',    x: 1745, z: 1185, yaw: -0.38,          scale: 1.04, region: 'rural' },
    { id: 'song-inn-stable-yard',    x: -162, z: 1705, yaw: Math.PI * 0.5 + 0.14, scale: 1.04, region: 'rural' },
    { id: 'song-inn-stable-yard',    x: 162,  z: 1705, yaw: -Math.PI * 0.5 - 0.18, scale: 1.04, region: 'rural' },
    { id: 'song-thatch-cottage-yard',x: 1625, z: 1190, yaw: -0.26,          scale: 1.05, region: 'rural' },
    { id: 'song-thatch-cottage-yard',x: 265,  z: 1735, yaw: 0.34,           scale: 1.05, region: 'rural' },
    { id: 'song-thatch-cottage-yard',x: -265, z: 1735, yaw: -0.32,          scale: 1.05, region: 'rural' },
    { id: 'song-thatch-cottage-yard',x: -1645,z: -75,  yaw: 0.22,           scale: 1.04, region: 'rural' },
    { id: 'song-thatch-homestead',   x: 1785, z: 995,  yaw: -0.35,          scale: 1.05, region: 'rural' },
    { id: 'song-thatch-homestead',   x: 345,  z: 1745, yaw: 0.18,           scale: 1.05, region: 'rural' },
    { id: 'song-thatch-homestead',   x: -345, z: 1745, yaw: -0.22,          scale: 1.05, region: 'rural' },
    { id: 'song-thatch-homestead',   x: -1755,z: -45,  yaw: 0.38,           scale: 1.05, region: 'rural' },
    ...creekCrossings,
  ];

  for (const cfg of curatedBianliangBuildings) {
    tryReserveSculptedBuilding(cfg);
  }

  // =========================================================================
  yield [0.18, '正在铺设州桥东市'];
  // 8B-2. 「州桥东市 · 宋韵繁华商业步行长街」(z=612, x∈[68..438]，长 370m + 北向临河茶肆水巷 x=248!)
  //       以用户精雕临街二层酒楼店铺 (b15) 为核心，穿插七间长廊绸缎茶楼 (b03)、四合院茶坊 (b14)、
  //       商旅驿站 (b06)、东西入口青碧琉璃三间牌坊 (b04)、东市古戏台广场 (b08) 与汴河水榭 (b02)，
  //       配青石板步行道、凌空跨街红金彩灯长廊、临街茶食商摊、古井桃李广场，零新增静态材质、零侵车马道！
  // =========================================================================
  {
    const csZ = 612;
    const csY = BIANLIANG_SPEC.cityGroundY;
    // 整体预留商业长街、东端戏台广场与北向临河水巷用地，杜绝程序化盒子民居侵入！
    reserveBox(254, csZ, 188, 25);
    reserveBox(398, csZ, 26, 30);
    reserveBox(248, 566, 22, 30);

    // 1) 温暖细腻的青石板商业步行长街路面 + 两侧浅白条石道牙 + 中段古井广场 + 东端古戏台广场 + 临河水巷
    addBox(staticGroup, [396, 0.16, 14.6], [248, csY + 0.04, csZ], songRoadFlagstone, null, 4.8);
    for (const side of [-1, 1]) {
      addBox(staticGroup, [388, 0.22, 0.68], [248, csY + 0.09, csZ + side * 7.25], km.marbleWarm, null, 3.6);
      // 商铺门前青石廊台基面
      addBox(staticGroup, [368, 0.14, 10.6], [248, csY + 0.03, csZ + side * 12.8], songStonePave, null, 5.2);
    }
    // 中段十字水巷茶市小广场 (x=248, z=612) & 北向临河水巷石板道 (高出长街 5cm 杜绝 2cm 近共面重影！)
    addBox(staticGroup, [34, 0.18, 30], [248, csY + 0.08, csZ], songStonePave, null, 4.4);
    addBox(staticGroup, [10.8, 0.16, 70], [248, csY + 0.04, 566], songRoadFlagstone, null, 4.4);
    // 东端戏台集市广场 (x=398, z=612)
    addBox(staticGroup, [46, 0.18, 44], [398, csY + 0.08, csZ], songStonePave, null, 4.6);

    // 2) 临街商铺、茶坊、牌坊、古戏台与临河水榭。
    const commercialStreetBuildings = [
      // 西端御街入口 & 东端马行街入口：青碧琉璃三间牌坊 (b04) 跨街矗立！
      { id: 'song-celadon-archway',    x: 80,  z: csZ,     yaw: Math.PI * 0.5,  scale: 1.14, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-celadon-archway',    x: 432, z: csZ,     yaw: -Math.PI * 0.5, scale: 1.12, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      // 东市广场北侧正中：青碧歇山古戏台 (b08) 坐北朝南面朝戏台听戏茶座！
      { id: 'song-opera-stage',        x: 398, z: 593.5,   yaw: 0,              scale: 1.12, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      // 东市广场南侧：七间长廊看戏茶楼 (b03) 坐南朝北与古戏台隔场相望！
      { id: 'song-corridor-hall',      x: 398, z: 628.5,   yaw: Math.PI,        scale: 0.98, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },

      // 西段北侧临街商铺 (x = 102..224, z = 599.0, yaw = 0 门廊朝南临街！)
      { id: 'song-two-story-shop',     x: 102, z: 599.0,   yaw: 0, scale: 1.04, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 116, z: 599.0,   yaw: 0, scale: 0.98, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-whitewall-courtyard',x: 130, z: 598.2,   yaw: 0, scale: 1.00, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 144, z: 599.0,   yaw: 0, scale: 1.02, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 158, z: 599.0,   yaw: 0, scale: 0.97, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-corridor-hall',      x: 176, z: 598.6,   yaw: 0, scale: 0.96, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 194, z: 599.0,   yaw: 0, scale: 1.03, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 208, z: 599.0,   yaw: 0, scale: 0.99, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 222, z: 599.0,   yaw: 0, scale: 1.05, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },

      // 西段南侧临街商铺 (x = 102..224, z = 625.0, yaw = PI 门廊朝北临街！)
      { id: 'song-two-story-shop',     x: 102, z: 625.0,   yaw: Math.PI, scale: 1.02, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 116, z: 625.0,   yaw: Math.PI, scale: 1.05, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-corridor-hall',      x: 134, z: 625.4,   yaw: Math.PI, scale: 0.96, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 152, z: 625.0,   yaw: Math.PI, scale: 0.99, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-whitewall-courtyard',x: 166, z: 625.8,   yaw: Math.PI, scale: 1.00, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 180, z: 625.0,   yaw: Math.PI, scale: 1.04, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 194, z: 625.0,   yaw: Math.PI, scale: 0.97, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 208, z: 625.0,   yaw: Math.PI, scale: 1.01, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 222, z: 625.0,   yaw: Math.PI, scale: 1.04, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },

      // 北向「临河茶肆水巷」(x = 248, z = 540..590，穿过巷弄即见汴河游船与临水曲廊水榭！)
      { id: 'song-two-story-shop',     x: 235.5, z: 579,   yaw: Math.PI * 0.5,  scale: 0.98, region: 'water', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-whitewall-courtyard',x: 235.5, z: 562,   yaw: Math.PI * 0.5,  scale: 0.98, region: 'water', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 260.5, z: 579,   yaw: -Math.PI * 0.5, scale: 0.98, region: 'water', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-waterside-pavilion', x: 267,   z: 547,   yaw: Math.PI,        scale: 1.04, waterPad: 1.8, region: 'water', insideReserved: true, tightRow: true, skipAutoGreenery: true },

      // 东段北侧临街商铺 (x = 276..368, z = 599.0, yaw = 0)
      { id: 'song-two-story-shop',     x: 276, z: 599.0,   yaw: 0, scale: 1.04, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 290, z: 599.0,   yaw: 0, scale: 0.98, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 304, z: 599.0,   yaw: 0, scale: 1.02, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-inn-stable-yard',    x: 321, z: 596.5,   yaw: 0, scale: 0.92, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 339, z: 599.0,   yaw: 0, scale: 1.00, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-whitewall-courtyard',x: 353, z: 598.2,   yaw: 0, scale: 1.00, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 367, z: 599.0,   yaw: 0, scale: 1.05, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },

      // 东段南侧临街商铺 (x = 276..368, z = 625.0, yaw = PI)
      { id: 'song-two-story-shop',     x: 276, z: 625.0,   yaw: Math.PI, scale: 1.01, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-whitewall-courtyard',x: 290, z: 625.8,   yaw: Math.PI, scale: 1.00, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 304, z: 625.0,   yaw: Math.PI, scale: 1.04, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 318, z: 625.0,   yaw: Math.PI, scale: 0.97, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-corridor-hall',      x: 336, z: 625.4,   yaw: Math.PI, scale: 0.96, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 354, z: 625.0,   yaw: Math.PI, scale: 1.02, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
      { id: 'song-two-story-shop',     x: 368, z: 625.0,   yaw: Math.PI, scale: 1.05, region: 'urban', insideReserved: true, tightRow: true, skipAutoGreenery: true },
    ];
    const streetStart = sculptedBuildingPlacements.length;
    for (const cfg of commercialStreetBuildings) {
      tryReserveSculptedBuilding(cfg);
    }

    // 3) 西口彩楼欢门、沿街灯绳与布棚、古井和戏台茶座。
    buildSongCaiLouHuanMen(92, csZ, {label:'州橋東市', yaw: Math.PI * 0.5, scale: 0.92 });
    // 西口牌坊两侧绯桃杏花夹道迎客，衔接十里御街与繁华商肆！
    addFloweringBlossomTree(84, csZ - 11.5, 1.18, true);
    addFloweringBlossomTree(84, csZ + 11.5, 1.16, false);
    for (const [lx, lz] of [[73, csZ - 6.6], [73, csZ + 6.6], [236, csZ - 8.2], [260, csZ - 8.2], [380, csZ - 7.5], [418, csZ - 7.5], [438, csZ - 6.6], [438, csZ + 6.6]]) {
      addGardenLanternPost(lx,lz,lx>200,Math.sign(lz-csZ)*Math.PI/2,csY+.12);
    }
    // Keep a few lantern strings at bends and entrances. Their tie points follow the same
    // curve as the rope. The individual eave lights are attached to the shop frames.
    const lampSpans = [104, 142, 186, 218, 280, 316, 356, 374];
    for (const lx of lampSpans) {
      const wire = v => [lx, csY + 5.95 + 0.78 * (v / 6.88) ** 2, csZ + v];
      for (const s of [-1, 1]) {
        addCyl(staticGroup, 0.062, 0.091, 6.64, [lx, csY + 3.44, csZ + s * 6.88], km.cypressDark, 6);
      }
      for (let j = -4; j < 4; j++) {
        addBeam(staticGroup, wire(j * 1.72), wire((j + 1) * 1.72), 0.028, km.cypressDark, 5);
      }
      for (const j of [-2, 0, 2]) {
        const [x, topY, z] = wire(j * 1.72);
        addMountedLantern(staticGroup, { x, topY, z, mat: j ? nightLanternGold : nightLanternRed,
          radius: 0.225, height: 0.47, cordLen: 0.23 });
      }
    }
    for (const wz of [586, 572, 558]) {
      for (const x of [242.5, 253.5]) addCyl(staticGroup, 0.065, 0.086, 6.3, [x, csY + 3.27, wz], km.cypressDark, 6);
      addBeam(staticGroup, [242.5, csY + 6.4, wz], [253.5, csY + 6.4, wz], 0.03, km.cypressDark, 5);
      for (const ox of [-3.2, 0, 3.2]) {
        addMountedLantern(staticGroup, { x: 248 + ox, topY: csY + 6.4, z: wz, mat: ox === 0 ? nightLanternGold : nightLanternRed, radius: 0.23, height: 0.44, cordLen: ox === 0 ? 0.54 : 0.36 });
      }
    }
    buildEastMarketArt(ctx, sculptedBuildingPlacements.slice(streetStart), csZ, csY + 0.12);

    // 中段十字广场古石井 + 绯桃杏花树 + 东端古戏台广场听戏木桌凳与古银杏！
    // 中段古石井 (248, 622) — 偏南侧让开十字步行主道
    addCyl(staticGroup, 1.18, 1.26, 0.88, [248, csY + 0.44, csZ + 8.8], km.ashlarDark, 8);
    addCyl(staticGroup, 0.94, 0.94, 0.12, [248, csY + 0.90, csZ + 8.8], km.marbleLight, 8);
    for (const wxOff of [-1.05, 1.05]) addCyl(staticGroup, 0.08, 0.09, 2.45, [248 + wxOff, csY + 1.55, csZ + 8.8], km.cypressDark, 6);
    addBox(staticGroup, [2.7, 0.14, 1.4], [248, csY + 2.86, csZ + 8.8], km.greyTile);
    addFloweringBlossomTree(235, csZ + 11.2, 1.15, true);
    addFloweringBlossomTree(261, csZ + 11.2, 1.12, false);

    // 东端古戏台广场听戏茶桌长凳 (x = 390..406, z = 604..617) + 四角绯桃/古银杏！
    for (const tx of [389, 398, 407]) {
      for (const tz of [605.5, 616.5]) {
        addBox(staticGroup, [1.55, 0.72, 1.05], [tx, csY + 0.36, tz], km.cedarWarm);
        addBox(staticGroup, [1.68, 0.08, 1.16], [tx, csY + 0.75, tz], km.darkWalnut);
        for (const bzOff of [-0.88, 0.88]) {
          addBox(staticGroup, [1.45, 0.42, 0.34], [tx, csY + 0.21, tz + bzOff], km.cedarWarm);
        }
      }
    }
    ctx.addOrganicSongTree(staticGroup,381,csY+.05,597,1.48,true);
    addFloweringBlossomTree(415, 597, 1.20, true);
    addFloweringBlossomTree(382, 626, 1.14, false);
    addFloweringBlossomTree(416, 626, 1.18, true);
  }

  for (let gx = -1820; gx <= 1820; gx += CELL_X) {
    for (let gz = -1444; gz <= 1820; gz += CELL_Z) {
      if (isWardBlocked(gx, gz)) continue;
      const idx = blockSeed++;
      const ax = Math.abs(gx), az = Math.abs(gz);
      const isSuburb = ax > 1360 || az > 1480;
      const isInner = ax < 785 && az < 705;
      const nearBian = Math.abs(gz - groundAt.bianRiverCenterZ(gx)) < 165;
      const nearCommercialStreet = Math.abs(gx) < 230 || Math.abs(gx - 460) < 130 || Math.abs(gz - 185) < 95 || Math.abs(gz - 412) < 90 || Math.abs(gz - 520) < 90 || Math.abs(gx - 530) < 95;
      // 五大真实北宋社会分区选型！
      const isOfficialZone = isInner && gz < 260 && (gx < -340 || (gx > 235 && gz < -150));
      const isRichZone = isInner && !isOfficialZone && (gx > 120 || gz < 360);
      const isPoorZone = isSuburb || (ax > 920 && az > 920) || (gx < -920 && gz > 580) || (gx > 960 && gz < -460);

      let pIdx = 1; // 默认平民四合院
      if (isPoorZone) {
        // 穷人贫民区 & 城郊茅草农舍村落（以低矮茅草土坯棚户为主，夹杂少量染坊/小作坊！）
        pIdx = (isSuburb && idx % 5 === 0) ? 0 : (idx % 6 === 0 ? 9 : 2);
      } else if (isOfficialZone) {
        // 官宦住宅区（皇城东西两翼高官府邸！）
        pIdx = idx % 4 === 0 ? 3 : 8;
      } else if (nearCommercialStreet && (isInner || nearBian)) {
        // 繁华商业街市（十里御街、马行街、潘楼街、州桥、青楼水巷、大虹桥！）
        pIdx = idx % 5 === 0 ? 10 : (idx % 4 === 1 ? 3 : 0);
      } else if (isRichZone) {
        // 富人商贾园林豪宅区
        pIdx = idx % 4 === 0 ? 8 : (idx % 3 === 0 ? 0 : 3);
      } else {
        // 外城平民里坊 + 染坊作坊 + 市井小广场 + 少量贫民屋舍
        const m = idx % 7;
        pIdx = m === 0 ? 10 : (m === 1 || m === 2 ? 9 : (m === 3 ? 2 : 1));
      }

      const p = wardProtos[pIdx];
      // 打破僵硬机械正交格网！民居/郊区/外城坊块引入温和自然错落偏移与尺度微调，形成宽窄相间、曲折烟火的宋代坊巷小胡同！
      let wx = gx, wz = gz;
      const allowOrganicJitter = !nearCommercialStreet || isPoorZone;
      if (allowOrganicJitter) {
        const jx = (rng() - 0.5) * (isPoorZone ? 5.6 : 3.2);
        const jz = (rng() - 0.5) * (isPoorZone ? 4.8 : 2.8);
        if (!isWardBlocked(gx + jx, gz + jz)) {
          wx = gx + jx;
          wz = gz + jz;
        }
      }
      const rotation=(idx%4)*Math.PI*.5+(isSuburb?(rng()-.5)*.24:0);
      // Reserve the original addresses so resizing the houses never
      // rerolls all subsequent households, fruit trees and lamp colours.
      reservations.push({x:wx,z:wz});
      const plan=surveyWard(gx,gz,wx,wz,rotation,.94+rng()*.1,.94+rng()*.1);
      wx=plan.x;
      wz=plan.z;
      const gy=groundAt(wx,wz);
      const sy=.93+rng()*.18;
      const split=splitWaterfront(groundAt,plan);
      if(split){
        for(const pt of split){
          const n=canalHouses.length;
          canalHouses.push({...pt,sy,id:35000+n,yaw:(idx+n)%4*Math.PI*.5});
        }
        continue;
      }
      const site=lots.add(plan,{id:idx,key:p.key,y:gy,sy,h:p.h,isPoor:isPoorZone});
      dummy.position.set(wx,gy,wz);
      dummy.rotation.set(0,site.yaw,0);
      dummy.scale.set(site.scX,site.sy,site.scZ);
      dummy.updateMatrix();
      protoMatrices[pIdx].push(dummy.matrix.clone());
      addWalkPlan(site,p,colliders);
      wardBlockCount++;
      urbanHouseCount += p.housesPerBlock;
      buildings.push({ x: wx, z: wz, width: site.hw*2, depth: site.hd*2, kind: `bianliang-ward-${p.key}` });
    }
  }

  const wardBuckets = new Map();
  const bucketKey = (bx, bz) => `${bx},${bz}`;
  yield [0.32, '正在安置街边院落'];
  for (const w of reservations) {
    const k = bucketKey(Math.floor(w.x / 60), Math.floor(w.z / 60));
    let arr = wardBuckets.get(k);
    if (!arr) { arr = []; wardBuckets.set(k, arr); }
    arr.push(w);
  }
  const hitsExistingWard = (x, z, hw, hd) => {
    const bx = Math.floor(x / 60), bz = Math.floor(z / 60);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = wardBuckets.get(bucketKey(bx + dx, bz + dz));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        if (Math.abs(x - arr[i].x) < 19.5 + hw && Math.abs(z - arr[i].z) < 17.5 + hd) return true;
      }
    }
    return false;
  };
  const isPocketBlocked = (x, z) => {
    const ax = Math.abs(x), az = Math.abs(z);
    if (ax > 1344 || az > 1464) return true;
    if (Math.abs(ax - 820) < 42 && az <= 780) return true;
    if (Math.abs(az - 740) < 42 && ax <= 860) return true;
    if (x >= -360 && x <= 248 && z >= -554 && z <= 206) return true;
    if (x >= -360 && x <= 440 && z >= -748 && z <= -410) return true;
    if (ax < 48 && z >= 145) return true;
    for (const vx of majorAvenuesX) {
      if (vx === 0) continue;
      if (vx === 120 && z > -530) continue;
      if ((vx === -760 || vx === 760) && z < 735) continue;
      if (Math.abs(x - vx) < 20.0) return true;
    }
    for (const vz of majorAvenuesZ) {
      if (vz === 412 && x < -10) continue;
      if (vz === 520 && x > 10) continue;
      if (vz === 20 && ax < 1070) continue;
      if (vz === -700 && x > -1070) continue;
      if (vz === -90 && x > -360 && x < 250) continue;
      if (Math.abs(z - vz) < 20.0) return true;
    }
    for (const ngx of [-980, -180, 1060]) {
      if (z < -1120 && Math.abs(x - ngx) < 18) return true;
    }
    const cz = groundAt.bianRiverCenterZ(x);
    const hw = groundAt.bianRiverHalfWAt(x);
    if (Math.abs(z - cz) < hw + (ax <= 378 ? 22.0 : 15.0)) return true;
    if (groundAt.isWater(x, z, 13.0) || groundAt.isInUrbanCreek(x, z, 13.0) || groundAt.meshGroundAt(x, z) < 2.25) return true;
    for (const r of reservedLandmarks) {
      if (x >= r.x0 - 11 && x <= r.x1 + 11 && z >= r.z0 - 11 && z <= r.z1 + 11) return true;
    }
    if (roadCorridorGuard.isBlocked(x, z, 9.5)) return true;
    return hitsExistingWard(x, z, 9.5, 9.5);
  };

  const courts=cornerCourts(wardProtos[7].houses,colliders);
  for (let col=COURT_X; col<=1340; col+=COURT_STEP) {
    for (let row=COURT_Z; row<=1460; row+=COURT_STEP) {
      if(isPocketBlocked(col,row))continue;
      const idx=blockSeed++;
      const [px,pz]=lots.fitCorner(col,row,idx%3?9.1:8.2);
      const gy = groundAt(px, pz);
      const yaw = (idx % 4) * (Math.PI * 0.5);
      // 街角空地按分区安排宅院、小铺和农家院。
      if (idx % 3 === 0) {
        const ax = Math.abs(px), az = Math.abs(pz);
        const isInner = ax < 785 && az < 705;
        const isCommercial = isInner && (ax < 240 || Math.abs(px - 460) < 130 || Math.abs(pz - 185) < 95 || Math.abs(pz - 412) < 90 || Math.abs(pz - 520) < 90);
        const isOfficial = isInner && pz < 260 && (px < -340 || (px > 235 && pz < -150));
        const isOuterRural = (ax > 960 && az > 920) || (px < -960 && pz > 580) || (px > 960 && pz < -460);
        let pickId = 'song-whitewall-courtyard';
        let pickScale = 0.88;
        let pickRegion = 'urban';
        if (isCommercial) {
          // 商肆小巷以二层廊檐酒楼与白墙黛瓦四合院为主（严禁把戏台随机塞入窄巷！）
          const pool = ['song-two-story-shop', 'song-two-story-shop', 'song-whitewall-courtyard'];
          pickId = pool[idx % pool.length];
          pickScale = 0.86;
          pickRegion = 'urban';
        } else if (isOfficial) {
          const pool = ['song-xieshan-hall', 'song-corridor-hall', 'song-courtyard-gate-wall', 'song-whitewall-courtyard'];
          pickId = pool[idx % pool.length];
          pickScale = (pickId === 'song-corridor-hall' || pickId === 'song-courtyard-gate-wall') ? 0.78 : 0.86;
          pickRegion = 'imperial';
        } else if (isOuterRural) {
          const pool = ['song-thatch-cottage-yard', 'song-thatch-homestead', 'song-inn-stable-yard'];
          pickId = pool[idx % pool.length];
          pickScale = 0.84;
          pickRegion = 'rural';
        } else {
          const pool = ['song-whitewall-courtyard', 'song-two-story-shop', 'song-xieshan-hall', 'song-courtyard-gate-wall'];
          pickId = pool[idx % pool.length];
          pickScale = pickId === 'song-courtyard-gate-wall' ? 0.78 : 0.86;
          pickRegion = 'urban';
        }
        const spec = SONG_BUILDING_BY_ID[pickId];
        (pickRegion === 'rural' ? sculptedEarthPads : sculptedStonePads).push({ x: px, y: gy - 0.04, z: pz, w: 16.2, d: 16.2 });
        sculptedBuildingPlacements.push({
          id: pickId,
          x: px,
          y: gy + (pickId.startsWith('song-thatch-')?.043:-.06),
          z: pz,
          yaw,
          scaleXZ: pickScale,
          scaleY: pickScale,
          region: pickRegion,
          nearR: spec.nearR,
          farR: spec.farR,
        });
        wardBlockCount++;
        urbanHouseCount += wardProtos[7].housesPerBlock;
        buildings.push({ x: px, z: pz, width: 17, depth: 17, kind: `bianliang-sculpted-${pickId}` });
        continue;
      }
      cornerHouses.push({x:px,z:pz,yaw,sy:.94+rng()*.14,id:idx});
    }
  }
  cornerHouses.push(...canalHouses);
  clearRiverCorners(groundAt,roadCorridorGuard,placedMainWards,cornerHouses,
    sculptedBuildingPlacements.filter(o=>o.scaleXZ<.91));
  const added=prefectureStreets(cornerHouses,sculptedBuildingPlacements,buildings,groundAt);
  wardBlockCount+=added;
  urbanHouseCount+=added;
  for(const {x,z,yaw,sy,id} of cornerHouses){
    const gy=groundAt(x,z);
    dummy.position.set(x,gy,z);
    dummy.rotation.set(0,yaw,0);
    dummy.scale.set(1,sy,1);
    dummy.updateMatrix();
    protoMatrices[7].push(dummy.matrix.clone());
    courts.add(x,gy,z,yaw,sy,id);
    wardBlockCount++;
    urbanHouseCount+=wardProtos[7].housesPerBlock;
    buildings.push({x,z,width:18.2,depth:18.2,kind:'bianliang-ward-pocket'});
  }

  yield [0.51, '正在栽植两岸杨柳'];
  // 安全植树辅助器（零水上树、零挡干道、零挡小河与瓮城！）
  const isNearMajorRoad = (x, z) => {
    if (Math.abs(x) < 35 && z >= 145) return true;
    for (const vx of majorAvenuesX) {
      if (vx === 0) continue;
      if (vx === 120 && z > -530) continue;
      if ((vx === -760 || vx === 760) && z < 735) continue;
      if (Math.abs(x - vx) < 12.5) return true;
    }
    for (const vz of majorAvenuesZ) {
      if (vz === 412 && x < -10) continue;
      if (vz === 520 && x > 10) continue;
      if (vz === 20 && Math.abs(x) < 1070) continue;
      if (vz === -700 && x > -1070) continue;
      if (Math.abs(z - vz) < 12.5) return true;
    }
    return false;
  };
  const tryPlaceTree = (protoIdx, tx, tz, scale, { allowNearRoad = false, waterPad = 5.5 } = {}) => {
    if (groundAt.isWater(tx, tz, waterPad) || groundAt.isInUrbanCreek(tx, tz, 3.0) || groundAt.isInPalaceCanal(tx, tz, 2.5)) return false;
    const my = groundAt.meshGroundAt(tx, tz);
    if (my < 2.05) return false;
    // 全域路权走廊硬拦截：严禁任何古树/垂柳/银杏侵入御街、干道、宫墙东大街与大虹桥车马/行人通道！
    if (roadCorridorGuard.isBlocked(tx, tz, 1.35)) return false;
    if (!allowNearRoad && isNearMajorRoad(tx, tz)) return false;
    dummy.rotation.set(0,rng()*Math.PI*2,0);
    if(ctx.bankClearance){
      const point=ctx.bankClearance.tree(tx,tz,(x,z)=>
        groundAt.meshGroundAt(x,z)>2.05&&!groundAt.isWater(x,z,waterPad)&&
        !groundAt.isInUrbanCreek(x,z,3)&&!roadCorridorGuard.isBlocked(x,z,1.35)&&
        !isNearMajorRoad(x,z)&&!courts.at(x,z));
      if(!point)return false;
      [tx,tz]=point;
    }
    dummy.position.set(tx,groundAt.meshGroundAt(tx,tz)-.14,tz);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    protoMatrices[protoIdx].push(dummy.matrix.clone());
    return true;
  };

  // ① 四河贯都全线「两岸烟柳古槐」绿带（汴河 + 蔡河 + 五丈河 + 金水河 + 景龙江！）
  for (let wx = -2350; wx <= 2350; wx += 28) {
    if (Math.abs(wx) < 36 || Math.abs(Math.abs(wx) - 820) < 42 || Math.abs(Math.abs(wx) - 1400) < 42) continue;
    if (Math.abs(wx - 1660) < 28 || Math.abs(wx - 1100) < 24 || Math.abs(wx + 1100) < 24) continue;
    const cz = groundAt.bianRiverCenterZ(wx);
    const hw = groundAt.bianRiverHalfWAt(wx);
    for (const side of [-1, 1]) {
      tryPlaceTree(6, wx, cz + side * (hw + 9.4), 1.08 + rng() * 0.42, { allowNearRoad: false, waterPad: 4.8 });
    }
  }
  // 蔡河全线（横段 + 西南臂至四里桥 + 东南臂至东南平原！）
  for (let x = -470; x <= 480; x += 32) {
    for (const side of [-1, 1]) tryPlaceTree(6, x, 860 + side * 23.0, 1.08 + rng() * 0.36, { waterPad: 5.0 });
  }
  for (let z = 900; z <= 2350; z += 36) {
    if (Math.abs(z - 1140) < 28 || Math.abs(z - 1520) < 44 || Math.abs(z - 1940) < 28) continue;
    const wx = groundAt.caiWestCenterX(z), ex = groundAt.caiEastCenterX(z);
    for (const side of [-1, 1]) {
      tryPlaceTree(6, wx + side * 23.5, z, 1.08 + rng() * 0.38, { waterPad: 5.0 });
      tryPlaceTree(6, ex + side * 23.5, z, 1.08 + rng() * 0.38, { waterPad: 5.0 });
    }
  }
  // 五丈河全线（西北平原 -> 北外城 -> 铁塔 -> 东北平原！）
  for (let x = -2350; x <= 820; x += 34) {
    if (Math.abs(x + 1400) < 44 || Math.abs(x - 460) < 26 || Math.abs(x + 440) < 24 || Math.abs(x + 1100) < 24) continue;
    const wz = groundAt.wuzhangNorthCenterZ(x);
    for (const side of [-1, 1]) tryPlaceTree(6, x, wz + side * 23.5, 1.08 + rng() * 0.38, { waterPad: 5.0 });
  }
  for (let x = 890; x <= 2350; x += 34) {
    if (Math.abs(x - 1400) < 44 || Math.abs(x - 1100) < 24) continue;
    const wz = groundAt.wuzhangEastCenterZ(x);
    for (const side of [-1, 1]) tryPlaceTree(6, x, wz + side * 23.5, 1.08 + rng() * 0.38, { waterPad: 5.0 });
  }
  // 金水河西北斜贯段 + 景龙江 + 城内三条小河流两岸垂柳！
  for (let x = -2350; x <= -890; x += 34) {
    if (Math.abs(x + 1400) < 44 || Math.abs(x + 1100) < 24) continue;
    const jz = groundAt.jinshuiWestCenterZ(x);
    for (const side of [-1, 1]) tryPlaceTree(6, x, jz + side * 22.5, 1.06 + rng() * 0.36, { waterPad: 5.0 });
  }
  for (let x = -780; x <= 780; x += 36) {
    tryPlaceTree(6, x, -804, 1.12 + rng() * 0.35, { waterPad: 5.0 });
  }
  for (let z = -40; z <= 490; z += 34) {
    if (Math.abs(z - 185) < 22 || Math.abs(z - 412) < 22) continue;
    for (const side of [-1, 1]) tryPlaceTree(6, 530 + side * 8.4, z, 0.92 + rng() * 0.25, { waterPad: 3.0 });
  }
  for (let z = 30; z <= 350; z += 34) {
    if (Math.abs(z - 185) < 22) continue;
    for (const side of [-1, 1]) tryPlaceTree(6, -560 + side * 8.2, z, 0.92 + rng() * 0.25, { waterPad: 3.0 });
  }

  // ② 十里御街御廊外缘「桃李银杏垂柳」绿廊（严居 ±26.2m 外侧干爽路缘，100% 让开 ±15.8m 马车/±19m 骑士/±23.1m 人行道零穿模！）
  for (const [z0, z1] of [[230, 392], [552, 704], [912, 1106], [1174, 1468]]) {
    for (let z = z0; z <= z1; z += 36) {
      for (const side of [-1, 1]) {
        tryPlaceTree(Math.floor(z / 36) % 3 === 0 ? 5 : 6, side * 26.2, z, 0.78 + rng() * 0.16, { allowNearRoad: true, waterPad: 2.0 });
      }
    }
  }
  // 外城城墙与护龙河之间 46m 碧草城根护堤垂柳林带（自动严避所有瓮城与城门！）
  for (let c = -1340; c <= 1340; c += 42) {
    const nearSouthGate = Math.abs(c) < 58 || Math.abs(c + 760) < 42 || Math.abs(c - 760) < 42 || Math.abs(c + 540) < 36 || Math.abs(c - 540) < 36;
    const nearNorthGate = Math.abs(c + 980) < 42 || Math.abs(c + 180) < 42 || Math.abs(c - 460) < 46 || Math.abs(c - 1060) < 42;
    if (!nearSouthGate) tryPlaceTree(c % 84 === 0 ? 4 : 6, c, 1554, 1.05 + rng() * 0.30, { allowNearRoad: false, waterPad: 5.5 });
    if (!nearNorthGate) tryPlaceTree(c % 84 === 0 ? 4 : 6, c, -1554, 1.05 + rng() * 0.30, { allowNearRoad: false, waterPad: 5.5 });
  }
  for (let c = -1440; c <= 1440; c += 42) {
    const nearWestGate = Math.abs(c - 520) < 46 || Math.abs(c - 210) < 40 || Math.abs(c - 20) < 42 || Math.abs(c + 700) < 42 || Math.abs(c + 1020) < 36 || Math.abs(c + 1340) < 36;
    const nearEastGate = Math.abs(c - 940) < 44 || Math.abs(c - 412) < 46 || Math.abs(c - 20) < 42 || Math.abs(c + 840) < 36;
    if (!nearWestGate) tryPlaceTree(c % 84 === 0 ? 5 : 6, -1434, c, 1.05 + rng() * 0.30, { allowNearRoad: false, waterPad: 5.5 });
    if (!nearEastGate) tryPlaceTree(c % 84 === 0 ? 5 : 6, 1434, c, 1.05 + rng() * 0.30, { allowNearRoad: false, waterPad: 5.5 });
  }
  for (let c = -1420; c <= 1420; c += 48) {
    for (const s of [-1, 1]) {
      tryPlaceTree(6, c, s * 1646, 1.28 + rng() * 0.36, { allowNearRoad: false, waterPad: 6.0 });
      tryPlaceTree(4, s * 1528, c, 1.28 + rng() * 0.36, { allowNearRoad: false, waterPad: 6.0 });
    }
  }

  // ③ 三大御苑（大内后苑/延福宫/艮岳）、金明池、琼林苑、铁塔湖环湖垂柳苍松 + 皇城翠竹花树！
  for (const ls of [
    { cx: -165, cz: -468, rx: 108, rz: 44, count: 28 },
    { cx: -230, cz: -648, rx: 94, rz: 66, count: 30 },
    { cx: 268, cz: -596, rx: 66, rz: 50, count: 24 },
    { cx: 268, cz: -474, rx: 68, rz: 42, count: 20 },
    { cx: 360, cz: -650, rx: 52, rz: 48, count: 28 },
    { cx: 360, cz: -508, rx: 46, rz: 44, count: 22 },
    { cx: -1710, cz: 385, rx: 175, rz: 118, count: 48 },
    { cx: -1690, cz: 700, rx: 142, rz: 124, count: 34 },
    { cx: 755, cz: -1040, rx: 82, rz: 84, count: 28 },
  ]) {
    for (let i = 0; i < ls.count; i++) {
      const ang = (i / ls.count) * Math.PI * 2 + rng() * 0.08;
      tryPlaceTree(i % 4 === 0 ? 5 : (i % 3 === 0 ? 4 : 6), ls.cx + Math.cos(ang) * ls.rx, ls.cz + Math.sin(ang) * ls.rz, 1.15 + rng() * 0.44, { waterPad: 5.0 });
    }
  }
  // 宣德门前准 T 字广场两侧仪仗松柏银杏 + 大内后苑增密翠林
  for (const [px, pz, pIdx, sc] of [
    [-92, 168, 5, 1.25], [92, 168, 5, 1.25], [-132, 168, 4, 1.22], [132, 168, 4, 1.22],
    [-172, 168, 5, 1.20], [172, 168, 5, 1.20],
    [48, -424, 4, 1.25], [128, -424, 5, 1.25], [-72, -418, 6, 1.22], [-276, -420, 4, 1.22],
    [-42, -526, 5, 1.15], [42, -526, 5, 1.15], [122, -522, 4, 1.20], [192, -460, 6, 1.22],
  ]) {
    tryPlaceTree(pIdx, px, pz, sc, { allowNearRoad: true, waterPad: 3.0 });
  }
  // 城外中原沃野远景林木
  for (let i = 0; i < 720; i++) {
    const ang = (i / 720) * Math.PI * 2 + rng() * 0.04;
    const rad = 1720 + rng() * 920;
    tryPlaceTree(i % 5 === 0 ? 5 : 4, Math.cos(ang) * rad, Math.sin(ang) * rad, 1.55 + rng() * 1.35, { allowNearRoad: true, waterPad: 14.0 });
  }

  // =========================================================================
  // 8C. 全城花花草草与翠竹园林绿意系统（仅 3 个 GPU InstancedMesh，零侵道、零入水、柔化街巷与城垣！）
  //     ① 宋式牡丹/杜鹃/桂花花丛灌木  ② 城垣/水岸/坊巷青草野花丛  ③ 庭院水畔翠竹丛
  // =========================================================================
  {
    const flowerShrubGeo = riverbankPlants('shrub');
    const grassTuftGeo = riverbankPlants('grass');
    const bambooClumpGeo = riverbankPlants('bamboo');
    const greeneryMat = gardenFoliage();
    const shrubMatrices = [], shrubColors = [];
    const grassMatrices = [], grassColors = [];
    const bambooMatrices = [], bambooColors = [];
    const SHRUB_TINTS = [0xffdbe2, 0xffd0c4, 0xfff0c4, 0xf6e6ff, 0xffe4ec, 0xe8f6dc];
    const GRASS_TINTS = [0xffffff, 0xeef5d8, 0xdcecc8, 0xf4f0d0];
    const BAMBOO_TINTS = [0xffffff, 0xe8f5e0, 0xdcf0d4];

    const isGreenerySafe = (x, z, roadPad = 1.65, waterPad = 2.6) => {
      if (groundAt.isWater(x, z, waterPad) || groundAt.isInUrbanCreek(x, z, 1.9) || groundAt.isInPalaceCanal(x, z, 1.8)) return false;
      if (groundAt.meshGroundAt(x, z) < 2.12) return false;
      if (roadCorridorGuard.isBlocked(x, z, roadPad)) return false;
      return true;
    };
    const pushGreenery = (mArr, cArr, palette, x, z, sc, extraY = 0) => {
      const gy = groundAt.meshGroundAt(x, z) + extraY;
      dummy.position.set(x, gy - 0.06, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(sc * (0.90 + rng() * 0.22), sc * (0.85 + rng() * 0.28), sc * (0.90 + rng() * 0.22));
      const color=palette[Math.floor(rng()*palette.length)];
      // Quayside vegetation must not sprout through a courtyard, or displace
      // the random sequence that lays out the rest of the city.
      if(courts.at(x,z)||ctx.bankClearance?.occupied(x,z,1.245))return;
      dummy.updateMatrix();
      mArr.push(dummy.matrix.clone());
      cArr.push(color);
    };

    // (a) 十里御街御廊花坛带 + 宣德门广场/相国寺/开封府/樊楼门前四季花卉灌木！
    for (const [z0, z1] of [[224, 396], [548, 708], [910, 1110], [1172, 1472]]) {
      for (let z = z0; z <= z1; z += 11) {
        for (const side of [-1, 1]) {
          const sx = side * (27.4 + rng() * 1.4);
          if (isGreenerySafe(sx, z, 1.4, 2.0)) pushGreenery(shrubMatrices, shrubColors, SHRUB_TINTS, sx, z, 1.05 + rng() * 0.35);
          if (z % 22 < 11 && isGreenerySafe(side * 28.8, z + 4, 1.3, 2.0)) {
            pushGreenery(grassMatrices, grassColors, GRASS_TINTS, side * 28.8, z + 4, 1.15 + rng() * 0.45);
          }
        }
      }
    }

    // (b) 汴河/蔡河/城内小河水岸花草与翠竹（点缀水巷烟柳，告别光秃石堤与泥地！）
    for (let x = -1320; x <= 1320; x += 22) {
      if (Math.abs(x) < 40 || Math.abs(Math.abs(x) - 820) < 38) continue;
      const cz = groundAt.bianRiverCenterZ(x);
      const hw = groundAt.bianRiverHalfWAt(x);
      for (const side of [-1, 1]) {
        const gx = x + (rng() - 0.5) * 6, gz = cz + side * (hw + 11.2 + rng() * 3.8);
        if (isGreenerySafe(gx, gz, 1.5, 3.0)) {
          if (rng() < 0.46) pushGreenery(shrubMatrices, shrubColors, SHRUB_TINTS, gx, gz, 1.05 + rng() * 0.40);
          else pushGreenery(grassMatrices, grassColors, GRASS_TINTS, gx, gz, 1.25 + rng() * 0.55);
          if (rng() < 0.22) pushGreenery(bambooMatrices, bambooColors, BAMBOO_TINTS, gx + 1.8, gz + side * 1.5, 0.95 + rng() * 0.35);
        }
      }
    }
    for (let z = -50; z <= 495; z += 18) {
      for (const cx of [530, -560]) {
        if (cx === -560 && (z < 20 || z > 358)) continue;
        for (const side of [-1, 1]) {
          const tx = cx + side * (8.6 + rng() * 2.2), tz = z + (rng() - 0.5) * 5;
          if (isGreenerySafe(tx, tz, 1.4, 2.2)) {
            const flowering=rng()<.45;
            // Keep the old number of draws. Transforms and tints must share
            // a single choice of plant for the instance arrays to line up.
            const size=.875+.20*(rng()+rng()+rng());
            pushGreenery(flowering ? shrubMatrices : grassMatrices, flowering ? shrubColors : grassColors, flowering ? SHRUB_TINTS : GRASS_TINTS, tx, tz, size);
            if (rng() < 0.32) pushGreenery(bambooMatrices, bambooColors, BAMBOO_TINTS, tx + side * 1.2, tz, 0.90 + rng() * 0.30);
          }
        }
      }
    }

    // 坊巷院落转角的花丛、翠竹和草簇。
    for (let i = 0; i < placedMainWards.length; i += 2) {
      const w = placedMainWards[i];
      // Tuck roots against the two outer corners of each rotated yard.
      // A random radial offset could put a bamboo clump in the lane.
      const c = Math.cos(w.yaw), s = Math.sin(w.yaw);
      for (const sign of [-1, 1]) {
        const u = (16.6 + .65 * rng()) * w.scX * sign, v = 15.72 * w.scZ;
        const fx = w.x + u * c + v * s, fz = w.z - u * s + v * c;
        if (!isGreenerySafe(fx, fz, .55, 1.45)) continue;
        if (sign > 0 && i % 6 === 0) pushGreenery(bambooMatrices, bambooColors, BAMBOO_TINTS, fx, fz, .82 + rng() * .22);
        else if (sign < 0 && i % 4 === 0) pushGreenery(shrubMatrices, shrubColors, SHRUB_TINTS, fx, fz, .63 + rng() * .24);
        else pushGreenery(grassMatrices, grassColors, GRASS_TINTS, fx, fz, .87 + rng() * .41);
      }
    }
    for (let i = 0; i < sculptedBuildingPlacements.length; i++) {
      const sb = sculptedBuildingPlacements[i];
      if (sb.id === 'song-covered-arch-bridge' || sb.id === 'song-stone-arch-bridge' || sb.skipAutoGreenery) continue;
      for (const side of [-1, 1]) {
        const bx = sb.x + Math.cos(sb.yaw) * (side * 7.8) + Math.sin(sb.yaw) * 5.8;
        const bz = sb.z - Math.sin(sb.yaw) * (side * 7.8) + Math.cos(sb.yaw) * 5.8;
        if (isGreenerySafe(bx, bz, 1.4, 2.4)) {
          if (side < 0 && (sb.id === 'song-whitewall-courtyard' || sb.id === 'song-courtyard-gate-wall' || sb.id === 'song-waterside-pavilion')) {
            pushGreenery(bambooMatrices, bambooColors, BAMBOO_TINTS, bx, bz, 0.85 + rng() * 0.25);
          } else {
            pushGreenery(shrubMatrices, shrubColors, SHRUB_TINTS, bx, bz, 0.96 + rng() * 0.32);
          }
        }
      }
    }

    // (d) 内外城垣城根与护城河堤青草野花带
    for (let c = -1340; c <= 1340; c += 28) {
      for (const wallZ of [1544, -1544, 756, -756]) {
        if (Math.abs(wallZ) < 1000 && Math.abs(c) > 810) continue;
        if (isGreenerySafe(c, wallZ, 1.8, 3.0)) {
          pushGreenery(grassMatrices, grassColors, GRASS_TINTS, c + (rng() - 0.5) * 6, wallZ + (rng() - 0.5) * 4, 1.35 + rng() * 0.6);
        }
      }
    }
    for (let c = -1420; c <= 1420; c += 28) {
      for (const wallX of [1424, -1424, 836, -836]) {
        if (Math.abs(wallX) < 1000 && Math.abs(c) > 730) continue;
        if (isGreenerySafe(wallX, c, 1.8, 3.0)) {
          pushGreenery(grassMatrices, grassColors, GRASS_TINTS, wallX + (rng() - 0.5) * 4, c + (rng() - 0.5) * 6, 1.35 + rng() * 0.6);
        }
      }
    }

    yield [0.67, '正在布置城郊园林'];
    moatGarden(ctx,protoMatrices,[shrubMatrices,shrubColors],[grassMatrices,grassColors],[bambooMatrices,bambooColors]);
    ctx.palaces.planting=gardenPlanting(ctx,protoMatrices,[shrubMatrices,shrubColors],
      [grassMatrices,grassColors],[bambooMatrices,bambooColors]);
    if(!previewMode)ctx.eastVerge=buildEastVerge(ctx,lots,[shrubMatrices,shrubColors],
      [grassMatrices,grassColors],[bambooMatrices,bambooColors]);
    const mountGreeneryLayer = (name, geo, mList, cList) => {
      if (!geo || mList.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, greeneryMat, mList.length);
      inst.name = name;
      const tc = new THREE.Color();
      for (let i = 0; i < mList.length; i++) {
        inst.setMatrixAt(i, mList[i]);
        tc.setHex(cList[i]);
        inst.setColorAt(i, tc);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.frustumCulled = true;
      inst.castShadow = true;
      inst.receiveShadow = true;
      instancedGroup.add(inst);
    };
    mountGreeneryLayer('bianliang-urban-flower-shrubs', flowerShrubGeo, shrubMatrices, shrubColors);
    mountGreeneryLayer('bianliang-urban-grass-tufts', grassTuftGeo, grassMatrices, grassColors);
    mountGreeneryLayer('bianliang-urban-bamboo-clumps', bambooClumpGeo, bambooMatrices, bambooColors);

    // 分别合并石铺、夯土庭院。
    const mountCourtyardPads = (name, pads, mat) => {
      if (!pads.length) return;
      const geo = new THREE.BoxGeometry(1, 0.22, 1);
      const inst = new THREE.InstancedMesh(geo, mat, pads.length);
      inst.name = name;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(p.w, 1.0, p.d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.frustumCulled = true;
      inst.castShadow = false;
      inst.receiveShadow = true;
      instancedGroup.add(inst);
    };
    mountCourtyardPads('bianliang-sculpted-pads-stone', sculptedStonePads, songStonePave);
    wornAprons(ctx,sculptedEarthPads);
  }

  // =========================================================================
  yield [0.85, '正在整理远处屋舍'];
  // 8D. 远景百里汴京万户剪影 LOD（彻底解决 800m 外远处坊巷「凭空消失露空地」问题！
  //     仅 2 个超轻量 InstancedMesh，< 28k 三角面，650m~2850m 绵延渐融于水墨烟岚/汴京夜雾中！）
  // =========================================================================
  let farWardSilhouetteMeshes = null;
  if (placedMainWards.length > 0) {
    const farRoofParts = [];
    const farWallParts = [];
    const pushSimple = (arr, g, tx, ty, tz) => {
      const ng = g.index ? g.toNonIndexed() : g;
      ng.translate(tx, ty, tz);
      if (!ng.attributes.normal) ng.computeVertexNormals();
      if (ng.attributes.uv) ng.deleteAttribute('uv');
      arr.push(ng);
    };
    // 每个远景坊块仅用 3 栋错落简影屋宇（宽大宋式青瓦出檐严盖墙顶，俯瞰纯青黛屋面+檐下微弱暖灯，彻底杜绝大黄块！）
    for (const [bx, bz, bw, bd, bh] of [
      [-9.5, -6.5, 13.5, 9.5, 5.8],
      [9.2, -5.0, 13.0, 10.0, 7.0],
      [0.0, 8.2, 18.0, 8.6, 5.2],
    ]) {
      pushSimple(farWallParts, new THREE.BoxGeometry(bw * 0.92, bh, bd * 0.92), bx, bh * 0.5, bz);
      // 4 棱锥屋面半径 ×0.82（内接半宽 0.58×bw > 0.46×bw），出檐严实扣住墙顶，航拍绝不露出墙盒顶面！
      const rCone = new THREE.ConeGeometry(Math.max(bw, bd) * 0.82, 3.3, 4);
      rCone.rotateY(Math.PI * 0.25);
      rCone.scale(bw / Math.max(bw, bd), 1.0, bd / Math.max(bw, bd));
      pushSimple(farRoofParts, rCone, bx, bh + 1.12, bz);
    }
    const farWallGeo = mergeGeometries(farWallParts, false);
    const farRoofGeo = mergeGeometries(farRoofParts, false);
    farWallParts.forEach(g => g.dispose());
    farRoofParts.forEach(g => g.dispose());

    const farWallMat = new THREE.MeshStandardMaterial({
      color: 0x8e887c,
      emissive: 0xd98432,
      emissiveIntensity: 0.0,
      roughness: 0.94,
      metalness: 0.0,
    });
    farWallMat.userData = { noCastShadow: true };
    const farRoofMat = new THREE.MeshStandardMaterial({
      color: 0x222933,
      roughness: 0.92,
      metalness: 0.02,
    });
    farRoofMat.userData = { noCastShadow: true };

    const totalWards = placedMainWards.length;
    const farBaseMat = new Float32Array(totalWards * 16);
    const farXs = new Float32Array(totalWards);
    const farZs = new Float32Array(totalWards);
    for (let i = 0; i < totalWards; i++) {
      const w = placedMainWards[i];
      dummy.position.set(w.x, w.y ?? BIANLIANG_SPEC.cityGroundY, w.z);
      dummy.rotation.set(0, w.yaw || 0, 0);
      dummy.scale.set(w.scX || 1.0, w.isPoor ? 0.66 : 1.0, w.scZ || 1.0);
      dummy.updateMatrix();
      farBaseMat.set(dummy.matrix.elements, i * 16);
      farXs[i] = w.x;
      farZs[i] = w.z;
    }
    const farWallInst = new THREE.InstancedMesh(farWallGeo, farWallMat, totalWards);
    farWallInst.name = 'bianliang-ward-far-lod-wall';
    farWallInst.frustumCulled = false;
    farWallInst.castShadow = false;
    farWallInst.receiveShadow = false;
    farWallInst.count = 0;
    farWallInst.visible = false;

    const farRoofInst = new THREE.InstancedMesh(farRoofGeo, farRoofMat, 0);
    farRoofInst.instanceMatrix = farWallInst.instanceMatrix;
    farRoofInst.name = 'bianliang-ward-far-lod-roof';
    farRoofInst.frustumCulled = false;
    farRoofInst.castShadow = false;
    farRoofInst.receiveShadow = false;
    farRoofInst.count = 0;
    farRoofInst.visible = false;

    root.add(farWallInst, farRoofInst);
    farWardSilhouetteMeshes = {
      wallInst: farWallInst,
      roofInst: farRoofInst,
      wallMat: farWallMat,
      total: totalWards,
      baseMat: farBaseMat,
      xs: farXs,
      zs: farZs,
    };
  }

  const lotusDrifts = createImperialLotusDrifts({ parent: instancedGroup, groundAt });
  const songBuildingInstancer = createSongBuildingInstancer(instancedGroup, sculptedBuildingPlacements, {
    namePrefix: 'bianliang-sculpted-bldg',
    light,
    colliders,
    castShadowLod0: false,
    streetNearScale: 0.48,
    streetFarScale: 0.56,
    initialCamPos: { x: 0, y: 48, z: 635 },
  });

  // Share wall transforms across each quadrant. Roofs have two separate
  // instance lists because their silhouettes change at a shorter range.
  const garden=plantWards(ctx,wardProtos,protoMatrices);
  let instancedDrawCalls=garden.draws;
  const trim = wardTrimMaterial();
  light?.light(trim.material,{shade:.21,spill:1.04});
  const windows=previewMode?null:wardJoineryMaterial(trim.night);
  if(windows)light?.light(windows,{shade:.197,spill:.81});
  const tiles=wardTiles();
  const floorShade=previewMode?null:contactMaterial();
  light?.light(tiles,{shade:.06,spill:.57});
  const marketFabric=previewMode?null:marketCloth();
  if(marketFabric)light?.light(marketFabric,{shade:.144,spill:1.427});
  const marketWood=previewMode?null:marketFinishes();
  if(marketWood)light?.light(marketWood,{shade:.123,spill:1.197});
  if(!previewMode){
    courts.life=wellLife(dynamicGroup,instancedGroup,courts,tiles);
    instancedDrawCalls+=furnishWards(instancedGroup,wardProtos,protoMatrices,tiles,light,ctx.fodderRicks);
  }
  for (let i = 0; i < wardProtos.length; i++) {
    const matsList = protoMatrices[i];
    if (matsList.length === 0) continue;
    const proto=wardProtos[i];
    if(proto.houses.length){
      function fit(geo,tag,opts,material=tiles){
        if(!geo)return;
        const part=new THREE.InstancedMesh(geo,material,matsList.length);
        part.name='bianliang-ward-inst-'+proto.key+'-'+tag;
        part.receiveShadow=true;
        Object.assign(part.userData,opts);
        for (let k=0;k<matsList.length;k++)part.setMatrixAt(k,matsList[k]);
        part.computeBoundingSphere();
        instancedGroup.add(part);
        instancedDrawCalls++;
      }
      const square=proto.key==='marketPlaza';
      const skyline=square?[...proto.houses,STAGE_ROOF]:proto.houses;
      const coarse=wardRoofs(skyline,false);
      fit(coarse.roof,'roofs',previewMode?{}:{roofLevel:'far'});
      if(!previewMode){
        fit(wardContacts(proto.plan),'floor-contact',{detail:true,wardRange:[72,89]},floorShade);
        const full=wardRoofs(skyline,true);
        const booths=marketKit(proto.key);
        if(booths){
          fit(booths.body,'market-timber',{detail:true,wardRange:[116,137]},marketWood);
          fit(booths.wares,'market-wares',{detail:true,wardRange:[43,56]},marketWood);
          for(const shift of ['day','night']){
            fit(booths[shift],'market-'+shift,{detail:true,wardRange:[43,56],shift},marketWood);
          }
          fit(wardContacts(tabletopShadows(proto.key)),'counter-shade',{detail:true,wardRange:[32,43]},floorShade);
          fit(booths.silk,'market-silk',{detail:true,wardRange:[92,113]},marketFabric);
          if(square){
            const art=stagePainting();
            if(art)fit(art.geometry,'stage-scroll',{detail:true,wardRange:[76,91]},art.mat);
          }
        }
        fit(full.roof,'roofs-high',{roofLevel:'near'});
        fit(full.eaves,'tile-ends',{detail:true,wardRange:[49,62]});
        const wood=wardJoinery(proto.houses);
        fit(wood.frame,'joinery',{detail:true,wardRange:[116,164]},windows);
        fit(wood.fittings,'shutters',{detail:true,wardRange:[59,68]},windows);
      }
    }
    if (proto.housesPerBlock && !previewMode) {
      const sources=[];
      const geo = wardTrimGeometry(proto.key, proto.houses, sources);
      if(light)for(const m of matsList)light.add(m,sources);
      if (geo) {
        const details = new THREE.InstancedMesh(geo, trim.material, matsList.length);
        for (let k = 0; k < matsList.length; k++) details.setMatrixAt(k, matsList[k]);
        details.name = 'local-doorways-' + proto.key;
        details.receiveShadow = true;
        details.computeBoundingSphere();
        instancedGroup.add(details);
        instancedDrawCalls++;
      }
    }
    const splitQ = matsList.length >= 24;
    const quadLists = splitQ ? [[], [], [], []] : [matsList];
    if (splitQ) {
      for (let k = 0; k < matsList.length; k++) {
        const m = matsList[k];
        const q = (m.elements[12] >= 0 ? 1 : 0) + (m.elements[14] >= 0 ? 2 : 0);
        quadLists[q].push(m);
      }
    }
    for (let qi = 0; qi < quadLists.length; qi++) {
      const qMats = quadLists[qi];
      if (qMats.length === 0) continue;
      const transforms = new THREE.InstancedBufferAttribute(new Float32Array(qMats.length * 16), 16);
      for (let k = 0; k < qMats.length; k++) qMats[k].toArray(transforms.array, k * 16);
      for (const part of wardProtos[i].parts) {
        const inst = new THREE.InstancedMesh(part.geo, part.mat, 0);
        inst.instanceMatrix = transforms;
        inst.count = qMats.length;
        inst.computeBoundingSphere();
        inst.computeBoundingBox();
        inst.frustumCulled = true;
        inst.castShadow = false;
        inst.receiveShadow = true;
        inst.name = `bianliang-ward-inst-${wardProtos[i].key}-${instancedDrawCalls++}`;
        instancedGroup.add(inst);
      }
    }
  }
  return {
    courts,
    lots,
    garden,
    buildingShadows: previewMode ? null : createBuildingShadows(root, wardProtos, protoMatrices, songBuildingInstancer),
    trim,
    placedMainWards,
    wardBlockCount,
    urbanHouseCount,
    sculptedBuildingPlacements,
    farWardSilhouetteMeshes,
    lotusDrifts,
    songBuildingInstancer,
    instancedDrawCalls,
  };
}
