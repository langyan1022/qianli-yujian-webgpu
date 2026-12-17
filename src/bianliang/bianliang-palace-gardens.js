import * as THREE from 'three/webgpu';
import { finishBuild } from '../world/build-sections.js';
import {pavementPieces,palacePaving} from './creek-crossings.js';
import {palaceHalls} from './palace-halls.js';
import {paveCourt,yanfuPaving} from './outer-courts.js';
import {courtGroves,courtyardTrees} from './court-groves.js';
import {astronomicalClock} from './clepsydra.js';
import {islandPavilions} from './garden-terraces.js';
import {lakeBridges} from './lake-bridges.js';
import {gardenHouse} from './garden-pavilions.js';
import {yanghuaApproach} from './garden-gate.js';
import {jinglong} from './jinglong.js';
import {shangqing} from './shangqing.js';
import {outerGardens} from './garden-boundary.js';
import {palaceFlowers} from './garden-flowers.js';
import {gardenSluice} from './garden-sluice.js';
import {hillWalks} from './garden-stairs.js';
import {gardenPaving} from './garden-paving.js';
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
  buildSongCurvedOctagonalPagoda,
  addDougongBracketRow,
  buildSongSteppedApproach,
  buildSongGrandTower,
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
import {
  createSeededRng,
  consolidateGroupByMaterial,
  bakePrototypeParts,
  createLightweightSongRoofGeo,
  createBianliangBuildPrimitives,
} from './bianliang-static-merge.js';

import {courtPools} from './court-pools.js';
import {innerGardens} from './court-parcels.js';
import {plantCourts} from './court-planting.js';
import {innerCourts} from './inner-courts.js';

export function buildBianliangPalaceAndGardens(ctx) {
  return finishBuild(palaceSteps(ctx));
}

export function* palaceSteps(ctx) {
  const {
    previewMode, rng, root, staticGroup, instancedGroup, dynamicGroup, groundAt, roadCorridorGuard, colliders, buildings, groundChecks, gateControllers, archTex, km, wallKitMats, songPalaceTile, songEmeraldGlaze, songPalaceWallBrick, songPalaceWallBrickDark, songPalaceTimber, songPalaceDougong, songPalaceWallWarm, songStonePave, songRoadFlagstone, songYuDaoStone, songRainbowTimber, songStrawAwning, songBannerCyan, songBannerRed, songBannerOchre, gateDoorCrimsonMat, gateIronStrapMat, gateBronzeStudMat, peonyCrimsonMat, peonyPinkMat, peonyGoldMat, gardenLoamMat, gardenShrubMat, nightLanternGold, nightWindowGlow, mats, addBox, addCyl, addBeam, addMountedLantern, roofBuilder, addOrganicSongTree, pineBuilder, majorAvenuesX, majorAvenuesZ, ditchWaterMat, ditchBedMat,
    makePlaqueMat, buildCityGate,
  } = ctx;
  // =========================================================================
  // 4. 北宋大内宫殿群（双轴线 + “工”字型大庆殿/文德殿 + 多层青白石须弥座四面护栏 + 水运仪象台 + 盛景后苑！）
  //    建筑色系严守《大庆殿示意》：青灰瓦 + 青碧翠绿琉璃脊剪边 + 沉稳土朱柱枋 + 碾玉青绿斗拱 + 青白石台基！
  // =========================================================================
  const palaces=palaceHalls(root,ctx.settlementLight,colliders);
  function buildSongImperialHall({ x, z, width, depth, terraceH = 4.6, tiers = 3, wallH = 9.0, doubleEave = true, tileMat = songPalaceTile, role, bays, label, room, levels, forecourt, rearCourt, groundLanding, joint, yaw = 0, baseY = BIANLIANG_SPEC.palaceGroundY }) {
    const g0=baseY;
    groundChecks.push({ name:'imperial-palace-hall',x,z,baseY:g0-2.2 });
    const hall=palaces.add({x,z,width,depth,terraceH,wallH,doubleEave,baseY,yaw,tiers,
      role,bays,label,room,levels,forecourt,rearCourt,groundLanding,joint,verdant:tileMat===songEmeraldGlaze});
    // 1) 台基实体石墩碰撞（高度止于 g0 + terraceH - 0.28，严防从大殿月台侧壁或台底钻入穿模，同时绝不阻挡御阶登临与台面环行！）
    const hwPlinth = (width + 2.8) * 0.5, hdPlinth = (depth + 2.8) * 0.5;
    if (terraceH >= 0.55) {
      colliders.push({
        type: 'box',
        min: [x - (yaw ? hdPlinth : hwPlinth), g0 - 0.65, z - (yaw ? hwPlinth : hdPlinth)],
        max: [x + (yaw ? hdPlinth : hwPlinth), g0 + terraceH - 0.28, z + (yaw ? hwPlinth : hdPlinth)],
      });
    }
    buildings.push({x,z,width,depth,kind:'imperial-palace-hall',label,passage:hall.gate?hall.opening:0});
  }

  // 全宫城石砌庭院铺装 + 东西华门横街 (z=-90) + 中轴青白石御道
  {
    const gP = BIANLIANG_SPEC.palaceGroundY;
    for(const [w,h,d,x,y,z,dressed] of palacePaving){
      for(const [dims,pos] of pavementPieces([w,h,d],[x,gP+y,z])){
        addBox(staticGroup,dims,pos,dressed?songYuDaoStone:songStonePave);
      }
    }

    // 宫城外朝 · 东轴（中轴大礼）：宣德门 -> 大庆门 -> 「工」字型三殿连体大庆殿 + 东西挟殿 + 六十间回廊 + 钟鼓楼！
    buildSongImperialHall({ label:'大慶門', role:'gate', bays:7, x: 0, z: 70, width: 56, depth: 18, terraceH: 2.6, tiers: 2, wallH: 6.8, doubleEave: true });
    palaces.arcades(gP);
    // ★ 大庆殿（78m×36m 九间主殿 + 东西五间挟殿 + 三层青白石须弥座护栏 + 三出陛御路 + 后柱廊通后阁！）
    buildSongImperialHall({ label:'大慶殿', room:'throne', role:'state', bays:9, x: 0, z: -18, width: 78, depth: 36, terraceH: 5.8, tiers: 3, wallH: 11.2, doubleEave: true });
    for (const sx of [-1, 1]) {
      // 挟殿台基按大庆殿前两层台明收口，保留一段咬合。
      buildSongImperialHall({ role:'wing', bays:5, joint:[-4.18*sx,-7.18*sx], x: sx * 54, z: -18, width: 26, depth: 22, terraceH: 3.6, tiers: 2, wallH: 7.4, doubleEave: false, baseY: gP - 0.05 });
      // 外朝钟楼/鼓楼
      palaces.tower(sx*68,46,gP+.11,sx>0?'bell':'drum');
      // 大庆殿前正统宋制三足双耳青铜巨鼎
      palaces.censer(sx*24,gP+.11,26,1.25);
    }
    // 东侧：崇文院 / 三馆秘阁 & 明堂
    buildSongImperialHall({ label:'秘閣', room:'books', levels:1, role:'garden', bays:7, x: 158, z: -18, width: 52, depth: 28, terraceH: 3.4, tiers: 2, wallH: 7.6, doubleEave: true });
    buildSongImperialHall({ label:'崇文院', room:'school', role:'wing', bays:7, x: 158, z: 58, width: 46, depth: 24, terraceH: 2.8, tiers: 2, wallH: 6.6, doubleEave: false });

    // 宫城外朝 · 西轴（常朝正衙）：右掖门 -> 端礼门 -> 二府朝堂（中书/门下/枢密）-> 文德门 -> 「工」字型文德殿！
    buildSongImperialHall({ label:'文德門', role:'gate', bays:5, x: -150, z: 72, width: 42, depth: 16, terraceH: 2.4, tiers: 2, wallH: 6.2, doubleEave: false });
    buildSongImperialHall({ label:'文德殿', room:'audience', role:'civil', bays:7, x: -150, z: -18, width: 58, depth: 30, terraceH: 4.8, tiers: 3, wallH: 9.6, doubleEave: true });
    buildSongImperialHall({ label:'樞密院', room:'office', x: -262, z: 58, width: 48, depth: 22, terraceH: 2.6, tiers: 2, wallH: 6.4, doubleEave: false });
    buildSongImperialHall({ label:'中書省', room:'office', x: -262, z: -18, width: 52, depth: 26, terraceH: 3.0, tiers: 2, wallH: 7.0, doubleEave: false });

    yield [0.19, '正在营建紫宸殿与内廷'];
    // 宫城内廷（东西华门横街 z=-90 以北！）
    // 1) 东内廷：紫宸殿 -> 崇政殿 -> 延和殿 -> 景福殿
    buildSongImperialHall({ label:'紫宸殿', room:'throne', role:'civil', bays:7, x: -16, z: -162, width: 56, depth: 28, terraceH: 4.4, tiers: 3, wallH: 9.0, doubleEave: true });
    buildSongImperialHall({ label:'崇政殿', room:'audience', role:'inner', bays:7, x: 24, z: -242, width: 52, depth: 26, terraceH: 3.4, tiers: 2, wallH: 7.8, doubleEave: true });
    buildSongImperialHall({ label:'延和殿', room:'office', role:'inner', bays:5, x: 24, z: -312, width: 44, depth: 22, terraceH: 2.8, tiers: 2, wallH: 6.8, doubleEave: false });
    buildSongImperialHall({ label:'景福殿', room:'tea', role:'garden', bays:5, x: 24, z: -372, width: 46, depth: 22, terraceH: 2.8, tiers: 2, wallH: 6.8, doubleEave: false });
    // 2) 西内廷（文德殿正北四殿正重轴！）：垂拱殿 -> 福宁殿（皇帝正寝）-> 柔仪/坤宁殿（皇后正宫）
    buildSongImperialHall({ label:'垂拱殿', room:'audience', role:'inner', bays:7, x: -150, z: -162, width: 56, depth: 28, terraceH: 4.6, tiers: 3, wallH: 9.2, doubleEave: true });
    buildSongImperialHall({ label:'福寧殿', room:'chamber', role:'inner', bays:7, x: -150, z: -242, width: 58, depth: 28, terraceH: 4.8, tiers: 3, wallH: 9.6, doubleEave: true });
    buildSongImperialHall({ label:'坤寧殿', room:'chamber', role:'inner', bays:7, x: -150, z: -322, width: 52, depth: 26, terraceH: 3.6, tiers: 2, wallH: 8.0, doubleEave: true });
    // 西侧：集英殿 + 龙图阁 / 天章阁 / 宝文阁（御书三阁！）
    buildSongImperialHall({ label:'集英殿', room:'feast', role:'wing', bays:5, x: -268, z: -162, width: 44, depth: 24, terraceH: 3.0, tiers: 2, wallH: 7.0, doubleEave: true });
    buildSongImperialHall({ label:'龍圖閣', room:'books', levels:1, role:'garden', bays:5, x: -268, z: -242, width: 44, depth: 22, terraceH: 2.8, tiers: 2, wallH: 6.8, doubleEave: false, tileMat: songEmeraldGlaze });
    buildSongImperialHall({ label:'天章閣', room:'books', levels:2, role:'garden', bays:5, x: -268, z: -322, width: 44, depth: 22, terraceH: 2.8, tiers: 2, wallH: 6.8, doubleEave: false, tileMat: songEmeraldGlaze });
    // 3) 内廷东侧：凝晖殿、资善堂/皇太子宫、六尚局 + 苏颂「水运仪象台」(+162, -380)！
    buildSongImperialHall({ label:'凝暉殿', room:'feast', role:'wing', bays:7, x: 158, z: -156, width: 48, depth: 24, terraceH: 3.0, tiers: 2, wallH: 7.0, doubleEave: false });
    buildSongImperialHall({ label:'資善堂', room:'school', role:'inner', bays:7, x: 158, z: -234, width: 48, depth: 24, terraceH: 3.0, tiers: 2, wallH: 7.0, doubleEave: true });
    buildSongImperialHall({ label:'六尚局', room:'pantry', role:'garden', bays:5, x: 158, z: -308, width: 44, depth: 22, terraceH: 2.6, tiers: 2, wallH: 6.4, doubleEave: false });

    yield [0.36, '正在布置水运仪象台与宫中庭院'];
    // 北宋水运仪象台，南面报时，背面水轮，中层浑象，上层活动观测顶。
    palaces.landmark(162,gP+.11,-380,0,12,'palace-water-clock',astronomicalClock);
    innerCourts(palaces,gP);
    courtGroves(palaces,staticGroup,gP);
    courtPools(palaces,ctx.ditchWaterMat);
    palaces.courtPlants=plantCourts({palaces,staticGroup},gP);
  }

  // =========================================================================
  // 5. 三大皇家盛景园林联动：「大内后苑」+「延福宫（延福五位）」+「景龙门复道」+ 东北「艮岳（万岁山）」！
  //    拱辰门 (0, -540) 100% 平坦阔朗通往延福宫，彻底解决后门与山叠合 & 御花园寒酸问题！
  // =========================================================================
  const addPeonyFlowerbed=palaceFlowers(palaces,groundAt);

  const addFloweringBlossomTree = (bx, bz, scale = 1.08, isPink = true) => {
    if (groundAt.isWater(bx, bz, 2.5)) return;
    const by = groundAt.meshGroundAt(bx, bz) - 0.12;
    addOrganicSongTree(staticGroup,bx,by,bz,scale,false,isPink?'peach':'apricot');
  };

  const addGardenLanternPost = (x,z,gold=true,yaw=x>0?Math.PI:0,base) => {
    if (!groundAt.isWater(x,z,1.5)) ctx.lanternSites.push({x,z,gold,yaw,base});
  };

  const addSongGardenPavilion=(px,pz,{size,tileMat=songEmeraldGlaze,label,stories,peak}={})=>
    gardenHouse(palaces,groundAt,groundChecks,px,pz,{size,stories,peak,label,green:tileMat===songEmeraldGlaze});


  yield [0.52, '正在布置后苑亭阁'];
  // (5a) 宫城内「大内后苑」（瑶池三阁 + 保和殿/太清楼/流杯殿 + 10 座牡丹花坛 + 红梅碧桃垂柳 + 御苑长廊！）
  {
    const gP = BIANLIANG_SPEC.palaceGroundY;
    // 南北瑶池桥、明池五孔长桥、鉴湖与雁池的两道石桥共用一组拱券断面。
    for(const [i,[x,z,w]] of innerGardens.court.entries()){
      addSongGardenPavilion(x,z,{size:w-1.1,label:['聽竹','照水','候漏'][i],stories:i===0?2:1});
    }
    islandPavilions(palaces,colliders,groundChecks);
    lakeBridges(root,colliders,palaces,ctx.settlementLight);
    palaces.sluice=gardenSluice(palaces);
    palaces.paths=gardenPaving(root,groundAt,ctx.settlementLight);
    // 东侧后苑名殿：玉宸殿 / 保和殿 / 流杯殿（与瑶池隔中轴御道东西呼应，拱辰门前开阔平坦！）
    buildSongImperialHall({ label:'保和殿', role:'garden', bays:5, x: 96, z: -456, width: 42, depth: 22, terraceH: 2.6, tiers: 2, wallH: 6.4, doubleEave: false, tileMat: songEmeraldGlaze });
    buildSongImperialHall({ label:'流杯殿', role:'garden', bays:5, x: 162, z: -492, width: 34, depth: 18, terraceH: 2.2, tiers: 2, wallH: 5.8, doubleEave: false, tileMat: songPalaceTile });
    addSongGardenPavilion(-274,-468);
    addSongGardenPavilion(-46,-468,{size:10.6,tileMat:songPalaceTile,label:'望春'});
    addSongGardenPavilion(46,-502,{label:'含芳'});
    addSongGardenPavilion(-46,-508,{label:'留雲'});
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
      addGardenLanternPost(-9.5,lz,true,0,gP+.11);
      addGardenLanternPost(9.5,lz,false,Math.PI,gP+.11);
    }
    for (const [tx, tz, sc, pink] of [
      [-36, -424, 1.12, true], [36, -424, 1.12, false], [-36, -490, 1.16, false], [36, -490, 1.16, true],
      [62, -440, 1.18, true], [62, -488, 1.15, false], [132, -464, 1.18, true], [132, -512, 1.14, false],
      [-86, -418, 1.15, true], [-145, -418, 1.18, false], [-245, -418, 1.16, true], [-302, -436, 1.15, false],
      [-302, -506, 1.18, true], [-108, -516, 1.12, false],
    ]) {
      addFloweringBlossomTree(tx, tz, sc, pink);
    }
  }

  yield [0.65, '正在营建延福宫'];
  // (5b) 宫城之北「延福宫（延福五位）」（严合星球研究所《延福宫平面示意》！拱辰门正北！）
  {
    const gC = BIANLIANG_SPEC.cityGroundY;
    // 延福宫青砖低矮苑墙（西 -340、东 +95、南贴拱辰门、北贴景龙江）
    outerGardens(palaces,gC);
    const verge=[];
    for(const f of [-1,1]){
      // Behind the street lamps, leave the two walking lanes and the
      // turn to Yanghua Gate unobstructed. The bases meet the paving.
      const east=f>0,yaw=east?Math.PI:0;
      for(const z of [-705,-681,-658,-641,-618,-599,-564]){
        ctx.lanternSites.push({x:east?132.277:108.744,z,gold:z%3!==0,yaw,base:gC});
      }
      for(const [i,z] of [-701,-686,-674,-663,-649,-615,-603,-560].entries()){
        const species=['broadleaf','ginkgo','broadleaf','peach','apricot'];
        verge.push([east?145.319+.821*Math.cos(i):100.129+.627*Math.sin(i),
          z+(east?.924:-1.358)*Math.cos(2.19*i),1.538+.214*Math.cos(i*3.31+f),species[(i+(east?0:2))%5]]);
      }
    }
    courtyardTrees(palaces,staticGroup,gC+.018,verge);
    // 南排「延福殿」「明春殿」「东西十五阁」（紧邻拱辰门外，严避宫城北墙！）
    buildSongImperialHall({ label:'延福殿', role:'inner', bays:7, x: 0, z: -578, width: 46, depth: 20, terraceH: 2.6, tiers: 2, wallH: 6.4, doubleEave: true, baseY: gC, forecourt:gC+yanfuPaving.rise });
    buildSongImperialHall({ label:'明春殿', role:'garden', bays:5, x: -82, z: -578, width: 34, depth: 18, terraceH: 2.0, tiers: 2, wallH: 5.6, doubleEave: false, baseY: gC, forecourt:gC+yanfuPaving.rise });
    buildSongImperialHall({ role:'garden', bays:5, x: 60, z: -578, width: 32, depth: 18, terraceH: 2.0, tiers: 2, wallH: 5.6, doubleEave: false, baseY: gC, forecourt:gC+yanfuPaving.rise });
    // 延福宫青石御苑广场、洛阳牡丹花坛与北山巅「飞华亭」(-18, -666) + 丰茂梅桃松柳林！
    paveCourt(addBox,staticGroup,songStonePave,gC,yanfuPaving);
    for (const [fx, fz, si] of [[-42, -598, 0], [32, -598, 1], [-42, -558, 2], [32, -558, 0]]) {
      addPeonyFlowerbed(fx, fz, gC, 11.0, 7.6, si);
    }
    addSongGardenPavilion(-18,-666,{size:10.2,peak:true,label:'飛華亭'});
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
      addGardenLanternPost(lx,lz,true,lx<0?0:Math.PI);
    }
  }

  yield [0.85, '正在铺设景龙门复道与艮岳山径'];
  // 景龙门复道：上层通延福宫、艮岳，车马走桥下大街。
  jinglong(palaces);

  // (5d) 东北「艮岳（万岁山 / 华阳宫）」+「上清宝箓宫」（严合星球研究所《艮岳平面示意》& 孟凡人图 30-31！）
  //      位于宫城东北、景龙门大街以东 (X∈[+155..+425], Z∈[-726..-420])，左山右水、三池连贯、亭阁飞耸！
  let shangqingPalaceRef = null;
  {
    const gC = BIANLIANG_SPEC.cityGroundY;
    // 阳华门在宫城北墙以外，面向景龙门大街。留出流杯殿西廊和后阶。
    yanghuaApproach(palaces,155,-581);
    buildCityGate({
      gateId: 'yanghua', gx: 155, gz: -581, alongX: false, outSign: -1,
      totalW: 36, clearHalf: 7.0, wallH: 9.5, gateD: 10.0, stories: 1,
      brickMat: songPalaceWallBrick, darkBrickMat: songPalaceWallBrickDark, roofMat: songPalaceTile,
      isPalace: true, dayOpen: 0.76, nightOpen: 0.0,
    });
    shangqingPalaceRef=shangqing(ctx,palaces);

    // 万岁山北主峰（36m 高巅「介亭」+360, -650）& 寿山南次峰（24m「巢云亭 / 芙蓉城」+360, -508）& 西岭亭 (+196, -576)
    addSongGardenPavilion(360,-650,{stories:4,size:13.5,peak:true,label:'介亭'});
    addSongGardenPavilion(360,-508,{stories:3,size:12,peak:true,tileMat:songPalaceTile,label:'巢雲亭'});
    addSongGardenPavilion(196,-576,{stories:2,size:9.8,peak:true,label:'西嶺亭'});

    // 鉴湖 / 大方沼 / 雁池临水亭榭与石桥
    addSongGardenPavilion(220,-600);
    addSongGardenPavilion(312,-552,{tileMat:songPalaceTile,label:'聽松'});
    addSongGardenPavilion(216,-464);
    addSongGardenPavilion(321,-446,{size:10,tileMat:songPalaceTile,label:'臨風'});
    // 花石纲奇石群 + 盛放梅花桃林 + 宫灯！
    hillWalks(palaces);
    for (const [tx, tz, sc, pink] of [
      [182, -456, 1.18, true], [182, -546, 1.16, false], [312, -620, 1.20, true], [312, -478, 1.18, false],
      [392, -600, 1.22, true], [392, -548, 1.18, false], [392, -686, 1.15, false], [392, -456, 1.18, true],
      [255, -434, 1.15, true], [308, -708, 1.18, false],
    ]) {
      addFloweringBlossomTree(tx, tz, sc, pink);
    }
    for (const [lx, lz] of [[166, -568], [166, -594], [238, -517.47], [297.573, -525.715], [229, -642.24], [308, -642], [338, -578]]) {
      addGardenLanternPost(lx,lz,true,lx<268?0:Math.PI);
    }
  }
  return { palaces, buildSongImperialHall, addFloweringBlossomTree, addGardenLanternPost, addSongGardenPavilion, shangqingPalaceRef };
}
