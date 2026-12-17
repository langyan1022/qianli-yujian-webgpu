import * as THREE from 'three/webgpu';
import { buildSection, finishBuild } from './world/build-sections.js';
import {gardenGrass} from './bianliang/garden-grass.js';
import {upperCrossing} from './bianliang/jinglong-deck.js';
import {wineDeckAt} from './bianliang/fanlou-plan.js';
import {estateDeckAt,estateSpanAt} from './bianliang/estate-plan.js';
import {watchWalkAt} from './bianliang/fire-watch-plan.js';
import {waysideVisitors} from './bianliang/wayside-stalls.js';
import {outerVisitors} from './bianliang/outer-visitors.js';
import {paddockHorses} from './world/stable-herd.js';
import {innDeckAt} from './bianliang/wayside-plan.js';
import {riverDeckAt} from './bianliang/panlou-plan.js';
import {musicDeckAt} from './bianliang/music-plan.js';
import {raceBoat,pleasureBoats,berths} from './bianliang/western-lakes.js';
import {regatta} from './bianliang/race-boats.js';
import {moor} from './bianliang/moorings.js';
import {riverWakes} from './bianliang/river-wakes.js';
import { localLights } from './local-lights.js';
import { createCityFlagstoneMaterial } from './tsl/terrain-foliage-node.js';
import { createCityGroundMaterial, revetmentSurfaces } from './tsl/settlement-node.js';
import { createSettlementField } from './tsl/settlement-field.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addOpenCarvedDoors, furnishFanlouWineHall } from './song-interiors.js';
import { computeYamenEnterableEntry, computeConfucianTempleEnterableEntry } from './song-interior-guide.js';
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
} from './song-architecture-kit.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
  buildSongWallParapets,
  buildSongRampartTower,
} from './song-city-wall-kit.js';
import {
  createSongPlaqueTexture,
  buildSongBellOrDrumTower,
  buildSongConfucianTemple,
  buildSongYamenCompound,
  buildUrbanAristocratMansion,
} from './song-city-landmarks.js';
import { imperialParty } from './bianliang/imperial-party.js';
import { buildSongFigure } from './song-creatures.js';
import {cityFleet,stowMast} from './bianliang/city-boats.js';
import { createBianliangLivingCrowd } from './bianliang-living-crowd.js';
import { createEastMarket } from './bianliang/east-market.js';
import { createRiverFestival } from './bianliang/river-festival.js';
import { buildZhouqiao } from './bianliang/zhouqiao.js';
import { createCitySpans } from './bianliang/city-spans.js';
import {riverMarkets,bankClearance} from './bianliang/river-markets.js';
import { buildFair,buildRainbowFair,buildTempleFair,buildWineMarket,buildPlayhouseMarkets,buildPanlouMarket } from './bianliang/rainbow-fair.js';
import { vergeLife } from './bianliang/verge-life.js';
import { AVENUE_SPANS, DITCH_SPANS, DITCH_CROSSINGS, bridgeHeight, WALK_OFFSET } from './bianliang/bridge-profile.js';
import { createHarbor } from './bianliang/harbor.js';
import { storyLife } from './bianliang/story-life.js';
import { palaceService } from './bianliang/palace-service.js';
import { ritualEnsemble } from './bianliang/ritual-ensemble.js';
import { buildInnerQuays, landingSurface, towpathSurface } from './bianliang/inner-quay.js';
import { serveRiverMirror } from './bianliang/river-mirror.js';
import {prepareCanalWater,canalOmissions} from './bianliang/canal-reflection.js';
import {courtPoolAt} from './bianliang/court-pool-plan.js';
import {inBasin,onScholarBridge,basin} from './bianliang/academy-water.js';
import {streetLanterns} from './bianliang/street-lanterns.js';
import { riverReach, caiReach, northReach } from './bianliang/harbor-plan.js';
import { terrainSteps } from './bianliang/city-terrain.js';
import {lowerRiver} from './bianliang/outer-hills.js';
import { createBianliangTrafficGraph } from './bianliang-traffic-graph.js';
import { createRoadCorridorGuard } from './road-corridor-guard.js';
import { createSolidArchitectureGrounder } from './world-solid-grounding.js';
import { createBianliangAtmosphereFX } from './bianliang-atmosphere-fx.js';
import {
  BIANLIANG_SPEC,
  createBianliangGroundAt,
  createBianliangBridgeSpecs,
} from './bianliang-terrain-water.js';
import {
  createRealisticSongWaterMaterial,
  createImperialLotusDrifts,
} from './bianliang-realism-kit.js';
import { getGlobalWindState } from './wind-field.js';
import {canalBanks,canalReaches,stoneBridgeYAt} from './bianliang/creek-crossings.js';
import {buildStoneCrossings} from './bianliang/canal-bridges.js';
import {courtWeathering} from './bianliang/court-weathering.js';
import {imperialSlabs,canalBed} from './tsl/court-slabs.js';
import {carvedCanalBanks} from './bianliang/canal-banks.js';
import { updateStatueVisibility } from './song-statue-assets.js';
import { freezeStaticSubtree } from './world/world-terrain-merge.js';
import {
  createSeededRng,
  consolidateGroupByMaterial,
  createLightweightSongRoofGeo,
  createBianliangBuildPrimitives,
} from './bianliang/bianliang-static-merge.js';
import { buildBianliangWallsAndGates } from './bianliang/bianliang-gates-walls.js';
import {gatehouses} from './bianliang/city-gatehouse.js';
import {gateLions} from './bianliang/gate-lions.js';
import {gateApproaches} from './bianliang/gate-approaches.js';
import {canalHeads} from './bianliang/canal-heads.js';
import {wallFacing} from './tsl/city-brick.js';
import { palaceSteps } from './bianliang/bianliang-palace-gardens.js';
import { landmarkSteps } from './bianliang/bianliang-landmarks.js';
import { wardSteps } from './bianliang/bianliang-wards-and-street.js';
import { createWardVisibility } from './bianliang/ward-visibility.js';

export { BIANLIANG_SPEC, createBianliangGroundAt, createBianliangBridgeSpecs };

// ============================================================================
// 北宋东京开封府（京都汴梁）考古级全城复原引擎
// 严格依据：
//  1. 孟凡人（中国社科院考古所）《北宋东京开封府城的形制布局》（故宫学刊·2008）
//  2. 星球研究所《在开封，寻找东京梦华》（李合群/张劲/刘春迎考古复原成果）
//  3. 张择端《清明上河图》&《金明池争标图》& 宋徽宗《瑞鹤图》& 李诫《营造法式》
// 建筑色系铁律：
//  - 宋代皇宫为【青灰筒板瓦 + 青碧翠绿琉璃脊饰剪边 + 沉稳土朱柱枋 + 碾玉青绿斗拱 + 青白石多层须弥座护栏 + 青灰包砖宫墙】
//    （绝非明清故宫满顶明黄琉璃瓦 + 大红高饱和油漆宫墙！）
//  - 坊巷市井严格遵循《清明上河图》【青灰小瓦 + 素白粉墙 + 深褐原木构架 + 竹席凉棚 + 竹木缚结彩楼欢门 + 编木无柱大虹桥】！
// ============================================================================

// ============================================================================
// 基础合批与轻量化几何构造已抽离至 ./bianliang/bianliang-static-merge.js
// ============================================================================

// The renderer can paint between sections. Geometry audits and offline tools
// exhaust the same generator synchronously, preserving seeded build order.
export function createImperialBianliangWorld(scene, options) {
  return finishBuild(bianliangSteps(scene, options));
}

export function* bianliangSteps(scene, { previewMode = false, planarReflection = false } = {}) {
  yield { percent: 6, label: '丹青铺陈', detail: '正在调配宫墙与街巷用材' };
  resetStairAuditLog();
  const rng = createSeededRng(9602800);
  const root = new THREE.Group();
  root.name = 'imperial-bianliang-world';
  scene.add(root);

  const staticGroup = new THREE.Group();
  staticGroup.name = 'bianliang-static-landmarks-and-walls';
  root.add(staticGroup);

  const instancedGroup = new THREE.Group();
  instancedGroup.name = 'bianliang-instanced-megacity-wards';
  root.add(instancedGroup);

  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'bianliang-dynamic-life';
  root.add(dynamicGroup);

  const groundAt = createBianliangGroundAt();
  // 全城统一路权走廊防穿模守卫（自动载入全城 70 条交通路网与水域边界，严格守护树/坊/灯/旗零侵入车马与人行道！）
  const roadCorridorGuard = createRoadCorridorGuard({
    cellSize: 24,
    waterCheck: (x, z, r) => groundAt.isWater(x, z, Math.max(1.5, r)) || groundAt.isInUrbanCreek(x, z, 2.5) || groundAt.isInPalaceCanal(x, z, 2.0),
  });
  roadCorridorGuard.ingestBianliangTrafficGraph(
    createBianliangTrafficGraph({ isOnForbiddenWater: () => false }),
  );
  const colliders = [];
  const buildings = [];
  const groundChecks = [];
  const roads = [];
  const boats = [];
  const gateControllers = [];
  const animatedLanternMaterials = [];

  const archTex = getSongArchTextures();
  const km = getSongArchKitMaterials();
  const wallKitMats = getSongCityWallMaterials();

  // =========================================================================
  // 正统北宋官式建筑《营造法式》与《清明上河图》材质体系（彻底告别明清故宫金黄大红！）
  // =========================================================================
  // ① 宋宫大殿屋瓦：深青灰素面筒板瓦 + 青碧翠绿琉璃瓦脊、鸱吻、剪边（严合《大庆殿示意》与《瑞鹤图》！）
  const songPalaceTile = new THREE.MeshStandardMaterial({
    color: 0x4b5b5f,
    roughness: 0.66,
    metalness: 0.05,
    map: archTex.tileMap,
    bumpMap: archTex.tileBump,
    bumpScale: 0.038,
    side: THREE.DoubleSide,
  });
  const songEmeraldGlaze = new THREE.MeshStandardMaterial({
    color: 0x2c6b58,
    roughness: 0.34,
    metalness: 0.14,
    map: archTex.tileMap,
    bumpMap: archTex.tileBump,
    bumpScale: 0.032,
    side: THREE.DoubleSide,
  });
  // ② 宋代宫城砖石包砌城墙（温润青灰砖，非明清大红涂墙！）
  const songPalaceWallBrick = wallFacing(true);
  const songPalaceWallBrickDark = wallFacing(true,true);
  // ③ 宋宫殿身沉稳土朱丹漆柱枋 + 《营造法式》碾玉青绿彩画斗拱 + 素白粉壁 + 青白石台基
  const songPalaceTimber = new THREE.MeshStandardMaterial({
    color: 0x974736,
    roughness: 0.68,
    map: archTex.woodGrainMap,
    bumpMap: archTex.woodGrainBump,
    bumpScale: 0.018,
  });
  const songPalaceDougong = new THREE.MeshStandardMaterial({
    color: 0x35695c,
    roughness: 0.62,
    map: archTex.woodGrainMap,
    bumpMap: archTex.woodGrainBump,
    bumpScale: 0.018,
  });
  const songPalaceWallWarm = new THREE.MeshStandardMaterial({
    color: 0xe8e1d2,
    roughness: 0.86,
    map: archTex.plasterMap,
    bumpMap: archTex.plasterMap,
    bumpScale: 0.022,
  });
  const apron=typeof window!=='undefined'?courtWeathering():null;
  const songStonePave=imperialSlabs(false,apron);
  const settlementLight = !previewMode && typeof window!=='undefined' ? createSettlementField() : null;
  const songRoadFlagstone = createCityFlagstoneMaterial();
  settlementLight?.light(songRoadFlagstone,{shade:.59,spill:1.62});
  const songYuDaoStone=imperialSlabs(true,apron);
  settlementLight?.light(songYuDaoStone,{shade:.45,spill:1.15});
  settlementLight?.light(songStonePave,{shade:.51,spill:1.32});
  // ④ 《清明上河图》特色材质：编木拱虹桥朱赭大木 + 铺面竹席茅草遮阳凉棚 + 城门朱漆鎏金门钉巨扉
  const songRainbowTimber = new THREE.MeshStandardMaterial({
    color: 0x873a2a,
    roughness: 0.74,
    map: archTex.woodGrainMap,
    bumpMap: archTex.woodGrainBump,
    bumpScale: 0.024,
  });
  const songStrawAwning = new THREE.MeshStandardMaterial({
    color: 0xcab07c,
    roughness: 0.88,
    map: archTex.thatchMap,
    bumpMap: archTex.thatchBump,
    bumpScale: 0.032,
    side: THREE.DoubleSide,
  });
  const songBannerCyan = new THREE.MeshStandardMaterial({ color: 0x346374, roughness: 0.82, side: THREE.DoubleSide });
  const songBannerRed = new THREE.MeshStandardMaterial({ color: 0xa23a2c, roughness: 0.82, side: THREE.DoubleSide });
  const songBannerOchre = new THREE.MeshStandardMaterial({ color: 0xc79542, roughness: 0.82, side: THREE.DoubleSide });

  const gateDoorCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0x6f221b,
    roughness: 0.58,
    metalness: 0.08,
    map: archTex.woodGrainMap,
    bumpMap: archTex.woodGrainBump,
    bumpScale: 0.022,
  });
  const gateIronStrapMat = new THREE.MeshStandardMaterial({ color: 0x292725, roughness: 0.48, metalness: 0.65 });
  const gateBronzeStudMat = new THREE.MeshStandardMaterial({ color: 0xc29842, roughness: 0.40, metalness: 0.56 });

  const peonyCrimsonMat = new THREE.MeshStandardMaterial({ color: 0xc5344a, roughness: 0.74 });
  const peonyPinkMat = new THREE.MeshStandardMaterial({ color: 0xe6849c, roughness: 0.74 });
  const peonyGoldMat = new THREE.MeshStandardMaterial({ color: 0xe4b54a, roughness: 0.70 });
  const gardenLoamMat = new THREE.MeshStandardMaterial({ color: 0x4b3d2f, roughness: 0.94 });
  const gardenShrubMat = new THREE.MeshStandardMaterial({ color: 0x2f643b, roughness: 0.84 });

  const nightLanternRed = new THREE.MeshStandardMaterial({
    color: 0xd9422c,
    emissive: 0xff6a1f,
    emissiveIntensity: 0.46,
    roughness: 0.50,
  });
  const nightLanternGold = new THREE.MeshStandardMaterial({
    color: 0xf4cb58,
    emissive: 0xffb338,
    emissiveIntensity: 0.44,
    roughness: 0.46,
  });
  const nightWindowGlow = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    map: archTex.latticeWindowMap,
    emissive: 0xffaa42,
    emissiveMap: archTex.latticeWindowMap,
    emissiveIntensity: 0.08,
    roughness: 0.62,
  });
  animatedLanternMaterials.push(
    { mat: nightLanternRed, day: 0.38, night: 2.95 },
    { mat: nightLanternGold, day: 0.36, night: 2.85 },
    { mat: nightWindowGlow, day: 0.06, night: 2.40 },
    { mat: km.lanternSilkRed, day: 0.36, night: 2.55 },
    { mat: km.xuanPaperGlow, day: 0.16, night: 1.85 },
  );

  const mats = {
    wall: km.whitePlaster,
    wood: km.cedarWarm,
    darkWood: km.cypressDark,
    timber: km.darkWalnut,
    woodLight: km.cedarWarm,
    roof: km.greyTile,
    tile: km.greyTile,
    rock: km.ashlarDark,
    stone: km.bluestone,
    flagstoneRoad: songRoadFlagstone,
    vermilion: songPalaceTimber,
    gold: gateBronzeStudMat,
    leaf: km.camphorLeafDeep,
    pine: km.cypressLeafDeep,
  };

  const {
    addBox,
    addCyl,
    addBeam,
    addMountedLantern,
    roofBuilder,
    addOrganicSongTree,
    pineBuilder,
  } = createBianliangBuildPrimitives({
    km,
    songPalaceTile,
    songEmeraldGlaze,
    songPalaceTimber,
    gateBronzeStudMat,
    nightLanternRed,
  });

  // =========================================================================
  // 1. 5600m × 5600m 中原地形 + WebGPU 菲涅尔河水着色器 + 碰撞高度场
  // =========================================================================
  const waterMat = createRealisticSongWaterMaterial({
    polygonOffset: true,
    usePlanarReflection: Boolean(planarReflection),
    reflectionScale: 0.48,
  });
  const ditchWaterMat = createRealisticSongWaterMaterial({
    polygonOffset:false,canal:true,usePlanarReflection:Boolean(planarReflection),reflectionScale:.50,
  });
  {
    const cCityStone = new THREE.Color(0x918c7d);
    const cPalace = new THREE.Color(0xc5bea9);
    const cPlainGrass = new THREE.Color(0x5b7f50);
    const cFieldGold = new THREE.Color(0xa6a352);
    const cHillJade = new THREE.Color(0x315f4d);
    const cRockShale = new THREE.Color(0x767262);
    const cLoessWarm = new THREE.Color(0x9b8c66);
    const cRiverBed = new THREE.Color(0x1b3c40);
    const tmpC = new THREE.Color();

    const terrainMat=createCityGroundMaterial(BIANLIANG_SPEC.outerHalfX, BIANLIANG_SPEC.outerHalfZ,waterMat.uniforms);
    settlementLight?.light(terrainMat,{shade:.68,spill:1.58});
    const terrainMesh=yield* buildSection(terrainSteps(groundAt,terrainMat,(x,y,z,background=false)=>{
      if (y < 0.2) {
        tmpC.copy(cRiverBed);
      } else if (x >= BIANLIANG_SPEC.palaceMinX && x <= BIANLIANG_SPEC.palaceMaxX && z >= BIANLIANG_SPEC.palaceMinZ && z <= BIANLIANG_SPEC.palaceMaxZ) {
        tmpC.copy(cPalace);
      } else if (x >= 155 && x <= 425 && z >= -726 && z <= -420) {
        const rockMask = THREE.MathUtils.smoothstep(y, 12, 34);
        tmpC.copy(cHillJade).lerp(cRockShale, rockMask * 0.48);
      } else if (x >= -112 && x <= 78 && z >= -722 && z <= -608 && y > 4.2) {
        tmpC.copy(cPlainGrass).lerp(cHillJade, THREE.MathUtils.smoothstep(y, 4.2, 16) * 0.72);
      } else if (Math.abs(x) <= BIANLIANG_SPEC.outerHalfX + 4 && Math.abs(z) <= BIANLIANG_SPEC.outerHalfZ + 4) {
        // 城内石板铺装；外城四角贫民棚户与农圃区略带温暖黄土草意，破除全城死灰单调！
        const outerCorner = (Math.abs(x) > 1060 && Math.abs(z) > 1120) ? 0.28 : 0.0;
        tmpC.copy(cCityStone).lerp(cLoessWarm, outerCorner);
      } else if (Math.abs(x) <= BIANLIANG_SPEC.outerHalfX + 48 && Math.abs(z) <= BIANLIANG_SPEC.outerHalfZ + 48) {
        // 外城城墙与护龙河之间 46m 城根护堤：碧草青茵，绝非光秃灰土！
        tmpC.copy(cPlainGrass).lerp(cLoessWarm, 0.16);
      } else {
        const dist = Math.hypot(x, z);
        const hT = THREE.MathUtils.smoothstep(y, 8, 76);
        const fNoise = Math.sin(x * 0.0085) * Math.cos(z * 0.0085);
        const slopeEst = background?4.811+2.211*fNoise:Math.abs(groundAt(x + 14, z) - y) + Math.abs(groundAt(x, z + 14) - y);
        const rockBand = THREE.MathUtils.smoothstep(slopeEst, 3.2, 8.8) * hT;
        tmpC.copy(cPlainGrass).lerp(cFieldGold, THREE.MathUtils.clamp((fNoise + 0.35) * 0.45, 0, 0.55) * (1 - hT));
        tmpC.lerp(cLoessWarm, THREE.MathUtils.smoothstep(y, 4, 24) * (1 - hT) * 0.32);
        tmpC.lerp(cHillJade, hT * 0.85);
        tmpC.lerp(cRockShale, rockBand * 0.62);
        if (dist > 2350) tmpC.lerp(cHillJade, 0.30);
      }
      return tmpC;
    }), 'terrain', 8, 12, '引水入汴', '正在铺设中原地势与河道');
    root.add(terrainMesh);

    colliders.push({
      type: 'heightfield',
      min: [-2800, -14, -2800],
      max: [2800, 260, 2800],
      // 同步实际渲染的 10m 三角地形网格 meshGroundAt 与解析高程，彻底杜绝低空御剑钻入河岸/湖岸绿坡与繁台！
      heightAt: (x, z) => (groundAt.meshGroundAt ? Math.max(groundAt.meshGroundAt(x, z), groundAt(x, z)) : groundAt(x, z)),
    });

    const extent=groundAt.terrainSize+2*lowerRiver;
    const waterGeo = new THREE.PlaneGeometry(extent,extent,1,1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = 0.0;
    waterMesh.userData.noConsolidate = true;
    waterMesh.name = 'bianliang-water';
    if (waterMat.userData?.reflector?.target) {
      waterMat.userData.reflector.target.rotation.x = -Math.PI / 2;
      waterMesh.add(waterMat.userData.reflector.target);
    }
    root.add(waterMesh);
  }

  yield { percent: 12, label: '御街初成', detail: '正在铺设御道与两侧水渠' };
  // =========================================================================
  // 2. 四条御路 + 准 T 字形宫廷广场 + 《东京梦华录》御街（御道/双御沟/红黑杈子/御廊！）
  // =========================================================================
  const majorAvenuesX = [-1100, -760, -440, 0, 120, 460, 760, 1100];
  const majorAvenuesZ = [-1140, -700, -90, 20, 185, 412, 520, 1140];

  const addRoadRibbon = (p0, p1, width, mat = songRoadFlagstone, yOff = 0.07) => {
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const yaw = Math.atan2(dx, dz);
    // 南北干道恒高于东西干道 0.05m，彻底消除十字路口 2mm~10mm 近共面 Z-fighting 闪烁！
    const alongNS = Math.abs(dz) >= Math.abs(dx);
    const dirYOff = yOff + (alongNS ? 0.050 : 0.0);
    const sampleRoadGround = (x, z) => {
      const g = groundAt.meshGroundAt ? Math.max(groundAt(x, z), groundAt.meshGroundAt(x, z)) : groundAt(x, z);
      return Math.max(2.15, g);
    };
    const checkCount = Math.max(2, Math.ceil(len / 12));
    let minG = Infinity, maxG = -Infinity;
    for (let i = 0; i <= checkCount; i++) {
      const t = i / checkCount;
      const g = sampleRoadGround(p0[0] + dx * t, p0[1] + dz * t);
      if (g < minG) minG = g;
      if (g > maxG) maxG = g;
    }
    if (maxG - minG <= 0.08) {
      const mx = (p0[0] + p1[0]) * 0.5, mz = (p0[1] + p1[1]) * 0.5;
      const gy = (minG + maxG) * 0.5 + dirYOff;
      addBox(staticGroup, [width, 0.16, len + 0.8], [mx, gy - 0.06, mz], mat, [0, yaw, 0], 6.4);
      roads.push({ samples: [[p0[0], gy, p0[1]], [p1[0], gy, p1[1]]], width });
      return;
    }
    // 城郊起伏丘陵/护城河引坡道路：按 <= 12m 分段贴合地形坡面（附 0.56m 实心路基深压入土），彻底杜绝长条悬空「高架灰梁」穿桥穿山！
    const segs = Math.max(2, Math.ceil(len / 12));
    const roadSamples = [];
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const x0 = p0[0] + dx * t0, z0 = p0[1] + dz * t0;
      const x1 = p0[0] + dx * t1, z1 = p0[1] + dz * t1;
      const y0 = sampleRoadGround(x0, z0) + dirYOff;
      const y1 = sampleRoadGround(x1, z1) + dirYOff;
      if (i === 0) roadSamples.push([x0, y0, z0]);
      roadSamples.push([x1, y1, z1]);
      const segHoriz = Math.hypot(x1 - x0, z1 - z0);
      const dy = y1 - y0;
      const segLen = Math.hypot(segHoriz, dy);
      const pitch = -Math.atan2(dy, segHoriz);
      const segGrp = new THREE.Group();
      segGrp.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.10, (z0 + z1) * 0.5);
      segGrp.rotation.y = yaw;
      staticGroup.add(segGrp);
      addBox(segGrp, [width, 0.62, segLen + 0.55], [0, -0.28, 0], mat, [pitch, 0, 0], 6.4);
    }
    roads.push({ samples: roadSamples, width });
  };

  const addDryRoadRibbon = (p0, p1, width, mat = songRoadFlagstone, yOff = 0.07, { avoidDitches = false } = {}) => {
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz);
    if (len < 2) return;
    const steps = Math.max(4, Math.ceil(len / 4));
    const isBlocked = (x, z) => {
      if (groundAt.isWater(x, z, 2.2) || groundAt.isInUrbanCreek(x, z, 1.5)) return true;
      if (avoidDitches && z >= 148 && z <= 1524 && Math.abs(x) <= 13.8) return true;
      return false;
    };
    let segStart = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = p0[0] + dx * t;
      const z = p0[1] + dz * t;
      const dry = !isBlocked(x, z);
      if (dry && segStart === null) segStart = [x, z];
      else if (!dry && segStart !== null) {
        const ptPrev = [p0[0] + dx * ((i - 1) / steps), p0[1] + dz * ((i - 1) / steps)];
        if (Math.hypot(ptPrev[0] - segStart[0], ptPrev[1] - segStart[1]) >= 4.0) {
          addRoadRibbon(segStart, ptPrev, width, mat, yOff);
        }
        segStart = null;
      }
    }
    if (segStart !== null && Math.hypot(p1[0] - segStart[0], p1[1] - segStart[1]) >= 4.0) {
      addRoadRibbon(segStart, p1, width, mat, yOff);
    }
  };

  // (a) 南面御路 · 十里御街（严合《御街示意》：中央御道 -> 桃李垂柳 -> 莲荷双御沟 -> 红杈子 -> 灰瓦御廊 -> 黑杈子！）
  const yujieSpans = AVENUE_SPANS;
  for (const [zA, zB] of yujieSpans) {
    roads.push({ samples: [[0, 2.88, zA], [0, 2.88, zB]], width: 17.4 });
    // The gate apron is the only surface on the fall of the ramp.
    // Begin the regular paving once its flat bearing is below the apron.
    const start=Math.max(zA,164.044);
    for (const sx of [-1, 1]) {
      addRoadRibbon([sx * 21.6, start], [sx * 21.6, zB], 16.0, songRoadFlagstone, .088);
    }
  }
  // 宣德门前「准 T 字形宫廷广场」全石铺装（x ∈ [-210, +210], z ∈ [150, 212]）
  for (const sx of [-1, 1]) {
    addBox(staticGroup, [160.0, 0.18, 56.0], [sx * 108.0, 2.66, 178.0], songStonePave, null, 6.0);
  }
  addDryRoadRibbon([0, 1524], [0, 1760], 44.0, songRoadFlagstone, 0.088);

  const stoneBanks=carvedCanalBanks({staticGroup,parent:instancedGroup,addBox});
  const ditchBedMat=canalBed();
  {
    const crossBridgeSpecs = DITCH_CROSSINGS.map(([z,h])=>[z,2*h]);
    const splitSpanByBridges = (z0, z1) => {
      let pieces = [[z0, z1]];
      for (const [cz, cw] of crossBridgeSpecs) {
        const cutA = cz - cw * 0.5, cutB = cz + cw * 0.5;
        const next = [];
        for (const [a, b] of pieces) {
          if (b <= cutA || a >= cutB) { next.push([a, b]); continue; }
          if (a < cutA) next.push([a, cutA]);
          if (b > cutB) next.push([cutB, b]);
        }
        pieces = next;
      }
      return pieces.filter(([a, b]) => b - a > 0.6);
    };
    const blackFenceMat = new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.80 });
    for (const [z0, z1] of DITCH_SPANS) {
      const zm = (z0 + z1) * 0.5, zLen = z1 - z0;
      const segZ = Math.max(4, Math.ceil(zLen / 20));
      const railPieces = splitSpanByBridges(z0, z1);
      for (const sx of [-1, 1]) {
        const dx = sx * 11.2;
        addBox(staticGroup, [4.2, 0.14, zLen], [dx, 2.57, zm], ditchBedMat);
        const ditchGeo = new THREE.PlaneGeometry(4.18, zLen, 1, segZ);
        ditchGeo.rotateX(-Math.PI / 2);
        const ditchMesh = new THREE.Mesh(ditchGeo, ditchWaterMat);
        ditchMesh.position.set(dx, 2.96, zm);
        ditchMesh.userData.noConsolidate = true;
        root.add(ditchMesh);
        // Interrupt both the stone bank and the carpentry at every crossing.
        for (const [ra, rb] of railPieces) {
          const rm = (ra + rb) * 0.5, rLen = rb - ra;
          stoneBanks.edge(dx-2.22,rm,true,rLen,2.62,3.26,.46);
          stoneBanks.edge(dx+2.22,rm,true,rLen,2.62,3.26,.46,.46,false,-1);
          stoneBanks.rail(sx*8.92,ra,rb);
          const innerTopY = 3.81;
          const outerTopY = 3.28;
          colliders.push({ type: 'box', min: [dx - 2.42, 1.5, ra], max: [dx - 1.98, sx > 0 ? innerTopY : outerTopY, rb] });
          colliders.push({ type: 'box', min: [dx + 1.98, 1.5, ra], max: [dx + 2.42, sx < 0 ? innerTopY : outerTopY, rb] });
        }
      }
    }
    canalHeads(root,colliders,settlementLight);
    for (const [zMouth, dirZ] of [[430.5, 1], [489.5, -1], [836.5, 1], [883.5, -1], [1515.5, 1]]) {
      for (const sx of [-1, 1]) {
        const dx = sx * 11.2;
        addBox(staticGroup, [4.8, 3.2, 1.8], [dx, 1.45, zMouth + dirZ * 0.8], km.ashlarDark, null, 3.0);
        const spillGeo = new THREE.PlaneGeometry(3.8, 3.6, 1, 2);
        spillGeo.rotateX(-Math.PI / 2 + dirZ * 0.78);
        const spillMesh = new THREE.Mesh(spillGeo, ditchWaterMat);
        spillMesh.position.set(dx, 1.48, zMouth + dirZ * 1.65);
        spillMesh.userData.noConsolidate = true;
        root.add(spillMesh);
      }
    }
    for (const [cz, cw] of crossBridgeSpecs) {
      // The walkable crown and both ramps are meshed by createCitySpans.
      addBox(staticGroup,[27.68,.32,cw],[0,3.061,cz],km.ashlarDark,null,4.4);
      for (const sx of [-1, 1]) {
        addBox(staticGroup,[1.74,.21,cw],[sx*14.62,2.846,cz],km.ashlarDark,[0,0,-sx*.326],3.2);
        for (const sz of [-1, 1]) {
          addBox(staticGroup, [5.4, 0.56, 0.36], [sx * 11.2, 3.50, cz + sz * (cw * 0.5 - 0.18)], km.marbleLight);
        }
      }
    }
    const galleryRuns = [[218, 390], [546, 712], [906, 1114], [1166, 1468]];
    for (const [gA, gB] of galleryRuns) {
      const gm = (gA + gB) * 0.5, gLen = gB - gA;
      const posts = Math.max(4, Math.floor(gLen / 10));
      for (const sx of [-1, 1]) {
        const gx = sx * 31.8;
        addBox(staticGroup, [5.0, 0.28, gLen], [gx, 2.74, gm], songStonePave, null, 4.0);
        addBox(staticGroup, [0.24, 0.24, gLen], [gx - sx * 2.1, 6.22, gm], km.cypressDark);
        addBox(staticGroup, [0.24, 0.24, gLen], [gx + sx * 2.1, 6.22, gm], km.cypressDark);
        addBox(staticGroup, [0.12, 0.56, gLen], [gx - sx * 2.35, 3.16, gm], songPalaceTimber);
        addBox(staticGroup, [0.12, 0.56, gLen], [gx + sx * 2.35, 3.16, gm], blackFenceMat);
        for (let pi = 0; pi <= posts; pi++) {
          const pz = gA + (pi / posts) * gLen;
          addCyl(staticGroup, 0.15, 0.17, 3.45, [gx - sx * 2.1, 4.54, pz], km.cypressDark, 6);
          addCyl(staticGroup, 0.15, 0.17, 3.45, [gx + sx * 2.1, 4.54, pz], km.cypressDark, 6);
          if (pi % 2 === 0 && pi < posts) {
            addMountedLantern(staticGroup, { x: gx - sx * 2.15, topY: 6.08, z: pz + (gLen / posts) * 0.5, mat: pi % 4 === 0 ? nightLanternGold : nightLanternRed, radius: 0.28, height: 0.56, cordLen: 0.24 });
          }
        }
        const gRoof = new THREE.Mesh(createLightweightSongRoofGeo(6.4, gLen + 1.2, 1.55, true), km.greyTile);
        gRoof.position.set(gx, 6.22, gm);
        staticGroup.add(gRoof);
        // 开放十里御街青灰瓦「御廊」步入漫游：注册 2.88m 青石廊台为可通行台面，两端畅通无阻，
        // 仅保留顶部瓦檐防飞穿与两侧 0.58m 低矮红黑杈子栏杆（亦可按空格轻功一跃入廊！）
        registerWalkablePlatform(staticGroup, { x: gx, z: gm, width: 5.0, depth: gLen, topY: 2.88 });
        colliders.push({ type: 'box', min: [gx - 3.1, 5.95, gA - 0.6], max: [gx + 3.1, 7.9, gB + 0.6] });
        colliders.push({ type: 'box', min: [gx - sx * 2.35 - 0.14, 2.88, gA], max: [gx - sx * 2.35 + 0.14, 3.46, gB] });
        colliders.push({ type: 'box', min: [gx + sx * 2.35 - 0.14, 2.88, gA], max: [gx + sx * 2.35 + 0.14, 3.46, gB] });
      }
    }
  }

  // (b) 其余三条御路 + 宣德门前东西横街 + 棋盘主干道网（自动遇水停步接桥！）
  addDryRoadRibbon([14, 412], [1740, 412], 20.0, songRoadFlagstone, 0.068, { avoidDitches: true });
  // 新郑门外西郊御道自然环接金明池与琼林苑西岸官道，绝不生硬断于荒草！
  addDryRoadRibbon([-1872, 520], [-14, 520], 20.0, songRoadFlagstone, 0.068, { avoidDitches: true });
  addDryRoadRibbon([-1872, 265], [-1872, 760], 14.0, songRoadFlagstone, 0.062);
  addDryRoadRibbon([460, 1150], [460, -1720], 20.0, songRoadFlagstone, 0.072);
  addDryRoadRibbon([-1100, 185], [1100, 185], 22.0, songRoadFlagstone, 0.066, { avoidDitches: true });
  addDryRoadRibbon([-1680, 20], [-1090, 20], 19.0, songRoadFlagstone, 0.064);
  addDryRoadRibbon([1090, 20], [1680, 20], 19.0, songRoadFlagstone, 0.064);
  addDryRoadRibbon([-1100, -90], [-344, -90], 18.0, songRoadFlagstone, 0.064);
  addDryRoadRibbon([234, -90], [1100, -90], 18.0, songRoadFlagstone, 0.064);
  addDryRoadRibbon([-1660, -700], [-1090, -700], 17.0, songRoadFlagstone, 0.062);
  addDryRoadRibbon([-1368, 1140], [1368, 1140], 18.0, songRoadFlagstone, 0.062, { avoidDitches: true });
  addDryRoadRibbon([-1368, -1140], [1368, -1140], 17.0, songRoadFlagstone, 0.062);
  addDryRoadRibbon([-440, 1150], [-440, -1488], 18.0, songRoadFlagstone, 0.070);
  addDryRoadRibbon([120, -544], [120, -1488], 18.0, songRoadFlagstone, 0.070);
  addDryRoadRibbon([-760, 720], [-760, 1700], 18.0, songRoadFlagstone, 0.068);
  addDryRoadRibbon([760, 720], [760, 1700], 18.0, songRoadFlagstone, 0.068);
  addDryRoadRibbon([-1100, 1488], [-1100, -1488], 18.0, songRoadFlagstone, 0.070);
  addDryRoadRibbon([1100, 1488], [1100, -1488], 18.0, songRoadFlagstone, 0.070);
  // 南薰门外两排民居之间只有一条窄巷，向东直通玉津园的石径。
  addDryRoadRibbon([22, 1691.49], [242.04, 1691.49], 2.366, songRoadFlagstone, .067);
  addDryRoadRibbon([1660, 880], [1660, 1210], 18.0, songRoadFlagstone, 0.064); // 东郊大虹桥南北官道
  addDryRoadRibbon([-866, 1940], [-718, 1940], 14.0, songRoadFlagstone, 0.062); // 西南郊蔡河四里桥官道（贴合河谷坡势，绝不悬空穿山！）
  for (const ngx of [-980, -180, 1060]) {
    addDryRoadRibbon([ngx, -1700], [ngx, -1140], 16.0, songRoadFlagstone, 0.064);
  }
  for (const s of [-1, 1]) {
    addDryRoadRibbon([s * 790, -712], [s * 790, 712], 14.0, songRoadFlagstone, 0.052);
    addDryRoadRibbon([-790, s * 712], [790, s * 712], 14.0, songRoadFlagstone, 0.052, { avoidDitches: s > 0 });
    addDryRoadRibbon([s * 1368, -1488], [s * 1368, 1488], 16.0, songRoadFlagstone, 0.052);
    addDryRoadRibbon([-1368, s * 1488], [1368, s * 1488], 16.0, songRoadFlagstone, 0.052, { avoidDitches: s > 0 });
  }

  yield { percent: 13, label: '四水贯城', detail: '正在砌筑沿河驳岸' };
  // ★ (c) 四河贯都全线青石驳岸（汴河 + 蔡河 + 五丈河 + 金水河，自动于水系交汇口敞开！）
  const bank = revetmentSurfaces();
  for(const material of Object.values(bank)) {
    settlementLight?.light(material,{shade:.57,spill:1.68});
  }
  const addSplineEmbankment = ({ u0, u1, segs, halfWAt, centerAt, alongX = true, skipFn = null }) => {
    const step = (u1 - u0) / segs;
    for (let i = 0; i < segs; i++) {
      const a = u0 + i * step, b = a + step, m = (a + b) * 0.5;
      const cA = centerAt(a), cB = centerAt(b);
      const hwA = halfWAt(a), hwB = halfWAt(b);
      for (const side of [-1, 1]) {
        const vA = cA + side * (hwA + 1.5), vB = cB + side * (hwB + 1.5);
        const vm = (vA + vB) * 0.5;
        const wx = alongX ? m : vm, wz = alongX ? vm : m;
        if (skipFn && skipFn(wx, wz)) continue;
        const segLen = Math.hypot(step, vB - vA);
        const yaw = alongX ? -Math.atan2(vB - vA, step) : (Math.PI * 0.5 + Math.atan2(vB - vA, step));
        addBox(staticGroup, [segLen + 0.8, 4.6, 3.2], [wx, 0.55, wz], bank.masonry, [0, yaw, 0], 4.0);
        addBox(staticGroup, [segLen + 0.85, 0.34, 3.5], [wx, 2.82, wz], bank.coping, [0, yaw, 0], 4.0);
        // 紧贴驳岸内侧铺设 12.6m 宽宋式青石纤道堤路（顶面 y=2.615 顺平覆土且稳低于横穿官道 >=5.5cm，零路口闪烁！）
        const apA = cA + side * (hwA + 7.8), apB = cB + side * (hwB + 7.8);
        const apm = (apA + apB) * 0.5;
        const apX = alongX ? m : apm, apZ = alongX ? apm : m;
        if (!groundAt.isWater(apX, apZ, 0.4) && !groundAt.isInUrbanCreek(apX, apZ, 0.4)) {
          // Keep the actual triangle surface in the shared grounder.
          // The coping, its treads and the raised bridges overlap this
          // slab, so a forced floor here would hide higher stonework.
          addBox(staticGroup,[segLen+1.8,.64,12.6],[apX,2.295,apZ],bank.path,[0,yaw,0],6);
          const dx=Math.sin(yaw)*side,dz=Math.cos(yaw)*side;
          // Outside the city the shore is 40 cm lower. Stone treads close
          // the exposed edge, so one can cross the entire width on foot.
          const land=groundAt.meshGroundAt(apX+dx*7.27,apZ+dz*7.27);
          if(land>=2.02&&land<2.37){
            for(const [row,y] of [[0,2.472],[1,2.333]]){
              const shift=6.461+.367*row;
              addBox(staticGroup,[segLen+1.948,.52,.417],
                [apX+dx*shift,y-.26,apZ+dz*shift],bank.coping,[0,yaw,0],3.2);
            }
          }
          // Divide the 37.5 cm ledge into two equal rises. This tread also
          // enters the solid floor index used by walkers and the player.
          const offset=side*1.948;
          addBox(staticGroup,[segLen+.884,.231,.417],
            [wx+Math.sin(yaw)*offset,2.687,wz+Math.cos(yaw)*offset],bank.coping,[0,yaw,0]);
        }
      }
    }
  };
  // ① 汴河全线驳岸
  addSplineEmbankment({
    ...riverReach,
    halfWAt: groundAt.bianRiverHalfWAt, centerAt: groundAt.bianRiverCenterZ, alongX: true,
    skipFn: (x, z) => groundAt.isInOuterMoat(x, z, 2) || groundAt.isInJinshuiRiver(x, z, 0) || groundAt.isInJinmingLake(x, z, 0) || groundAt.isInUrbanCreek(x, z, 0),
  });
  // ② 蔡河全线驳岸（西南广利水门 -> 龙津桥 -> 东南普济水门！）
  addSplineEmbankment({
    ...caiReach, halfWAt: () => 17.5, centerAt: () => 860, alongX: true,
    skipFn: (x, z) => Math.abs(x) < 32 || Math.abs(x + 440) < 16 || Math.abs(x - 460) < 16,
  });
  addSplineEmbankment({
    u0: 880, u1: 2100, segs: 48, halfWAt: () => 17.5, centerAt: groundAt.caiWestCenterX, alongX: false,
    skipFn: (x, z) => groundAt.isInOuterMoat(x, z, 3) || Math.abs(z - 1520) < 18 || groundAt.isInUrbanCreek(x, z, 0),
  });
  addSplineEmbankment({
    u0: 880, u1: 2100, segs: 48, halfWAt: () => 17.5, centerAt: groundAt.caiEastCenterX, alongX: false,
    skipFn: (x, z) => groundAt.isInOuterMoat(x, z, 3) || Math.abs(z - 1520) < 18 || groundAt.isInUrbanCreek(x, z, 0),
  });
  // ③ 五丈河全线驳岸（永顺水门 -> 北外城铁塔 -> 善利水门！）
  addSplineEmbankment({
    ...northReach, halfWAt: () => 17.5, centerAt: groundAt.wuzhangNorthCenterZ, alongX: true,
    skipFn: (x, z) => groundAt.isInOuterMoat(x, z, 3) || Math.abs(x + 1400) < 18 || groundAt.isInIronPagodaLake(x, z, 0),
  });
  addSplineEmbankment({
    u0: 872, u1: 1920, segs: 42, halfWAt: () => 17.5, centerAt: groundAt.wuzhangEastCenterZ, alongX: true,
    skipFn: (x, z) => groundAt.isInOuterMoat(x, z, 3) || Math.abs(x - 1400) < 18,
  });
  // ④ 金水河西北斜贯段驳岸（咸丰水门 -> 天波门/景龙江！）
  addSplineEmbankment({
    u0: -1850, u1: -872, segs: 42, halfWAt: () => 16.5, centerAt: groundAt.jinshuiWestCenterZ, alongX: true,
    skipFn: (x, z) => groundAt.isInOuterMoat(x, z, 3) || Math.abs(x + 1400) < 18,
  });

  // ★ (d) 城内三条清韵「小河流 / 水巷支渠」+ 皇城「内金水河」（石岸、暗渠石拱涵洞水闸端墙、小石拱桥与荷叶！）
  {
    const addCanalCulvertCap = (cx, cz, width, baseY, alongZ, faceSign, bankMat, capMat) => {
      // 在小河/御沟未接入大河的端头筑起宋式青石/汉白玉券拱暗渠涵洞 + 铜水栅 + 望柱石帽，彻底告别水面生硬截断于砖路！
      const g = new THREE.Group();
      g.position.set(cx, baseY, cz);
      if (!alongZ) g.rotation.y = Math.PI * 0.5;
      staticGroup.add(g);
      const outZ = faceSign * 0.45;
      // 横跨河口的整幅封口石端墙 + 顶压石帽 + 两端望柱
      addBox(g, [width + 2.1, 1.18, 1.05], [0, 0.42, outZ], bankMat, null, 3.0);
      addBox(g, [width + 2.3, 0.22, 1.24], [0, 1.08, outZ], capMat, null, 3.0);
      for (const sx of [-1, 1]) {
        addBox(g, [0.58, 1.48, 0.58], [sx * (width * 0.5 + 0.55), 0.72, outZ], capMat);
      }
      // 暗渠出水券洞深槽 + 五根竖立玄铁水栅栏杆
      const archW = Math.min(width * 0.62, 5.2);
      addBox(g, [archW, 0.68, 0.42], [0, 0.28, outZ - faceSign * 0.42], km.ashlarDark);
      const barCount = Math.max(4, Math.round(archW / 0.72));
      for (let bi = 0; bi < barCount; bi++) {
        const bx = -archW * 0.44 + (bi / Math.max(1, barCount - 1)) * (archW * 0.88);
        addCyl(g, 0.036, 0.036, 0.68, [bx, 0.28, outZ - faceSign * 0.54], km.cypressDark, 5);
      }
    };

    const addArchitecturalCanal = ({
      x0, z0, x1, z1, width, waterY = 2.86, baseY = BIANLIANG_SPEC.cityGroundY,
      isMarble = false, capStart = false, capEnd = false,
    }) => {
      const alongZ = Math.abs(z1 - z0) >= Math.abs(x1 - x0);
      const len = Math.hypot(x1 - x0, z1 - z0);
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
      const hw = width * 0.5;
      const bankMat = isMarble ? km.marbleLight : km.ashlarDark;
      const capMat = isMarble ? songYuDaoStone : km.marbleWarm;
      const segs = Math.max(4, Math.ceil(len / 24));
      // Cover the ends of the towpaths that meet the canal. Their stone
      // surface is 15 mm above grade, below the bed and the retaining wall.
      const bedY=baseY+(isMarble?-.055:-.009);
      for (const {middle,len:run,low} of canalBanks(x0,z0,x1,z1,alongZ)) {
        for (const s of [-1,1]) {
          const x=alongZ?mx+s*(hw+.45):middle;
          const z=alongZ?middle:mz+s*(hw+.45);
          stoneBanks.edge(x,z,alongZ,run,baseY-.12,baseY+(low?.25:.73),.95,low?.95:1.1,isMarble,-s);
        }
      }
      if (alongZ) {
        addBox(staticGroup, [width + 0.2, 0.14, len], [mx, bedY, mz], ditchBedMat);
        const wGeo = new THREE.PlaneGeometry(width, len, 1, segs);
        wGeo.rotateX(-Math.PI / 2);
        const wMesh = new THREE.Mesh(wGeo, ditchWaterMat);
        wMesh.position.set(mx, waterY, mz);
        wMesh.userData.noConsolidate = true;
        root.add(wMesh);
        if (capStart) addCanalCulvertCap(mx, z0, width, baseY, true, z1 >= z0 ? -1 : 1, bankMat, capMat);
        if (capEnd) addCanalCulvertCap(mx, z1, width, baseY, true, z1 >= z0 ? 1 : -1, bankMat, capMat);
      } else {
        addBox(staticGroup, [len, 0.14, width + 0.2], [mx, bedY, mz], ditchBedMat);
        const wGeo = new THREE.PlaneGeometry(len, width, segs, 1);
        wGeo.rotateX(-Math.PI / 2);
        const wMesh = new THREE.Mesh(wGeo, ditchWaterMat);
        wMesh.position.set(mx, waterY, mz);
        wMesh.userData.noConsolidate = true;
        root.add(wMesh);
        if (capStart) addCanalCulvertCap(x0, mz, width, baseY, false, x1 >= x0 ? -1 : 1, bankMat, capMat);
        if (capEnd) addCanalCulvertCap(x1, mz, width, baseY, false, x1 >= x0 ? 1 : -1, bankMat, capMat);
      }
    };
    for(const reach of canalReaches)addArchitecturalCanal(reach);
    buildStoneCrossings(staticGroup,colliders);
  }


  const blCtx = {
    lanternSites:[],
    settlementLight,
    stoneBanks,
    previewMode,
    rng,
    root,
    staticGroup,
    instancedGroup,
    dynamicGroup,
    groundAt,
    roadCorridorGuard,
    colliders,
    buildings,
    groundChecks,
    gateControllers,
    archTex,
    km,
    wallKitMats,
    songPalaceTile,
    songEmeraldGlaze,
    songPalaceWallBrick,
    songPalaceWallBrickDark,
    songPalaceTimber,
    songPalaceDougong,
    songPalaceWallWarm,
    songStonePave,
    songRoadFlagstone,
    songYuDaoStone,
    songRainbowTimber,
    songStrawAwning,
    songBannerCyan,
    songBannerRed,
    songBannerOchre,
    gateDoorCrimsonMat,
    gateIronStrapMat,
    gateBronzeStudMat,
    peonyCrimsonMat,
    peonyPinkMat,
    peonyGoldMat,
    gardenLoamMat,
    gardenShrubMat,
    nightLanternRed,
    nightLanternGold,
    nightWindowGlow,
    mats,
    addBox,
    addCyl,
    addBeam,
    addMountedLantern,
    roofBuilder,
    addOrganicSongTree,
    pineBuilder,
    majorAvenuesX,
    majorAvenuesZ,
    ditchWaterMat,
    ditchBedMat,
  };

  yield { percent: 14, label: '筑城设门', detail: '正在营建三重城郭' };
  // 3. 考古级三重城郭建造器（外城 / 内城 / 宫城）
  const { gateLayouts, ramparts, wallSegRecords, makePlaqueMat, buildCityGate } = buildBianliangWallsAndGates(blCtx);
  Object.assign(blCtx, { makePlaqueMat, buildCityGate });

  // 4 & 5. 北宋大内宫殿群 + 三大皇家盛景园林（后苑 / 延福宫 / 景龙门复道 / 艮岳）
  const {
    palaces, buildSongImperialHall,
    addFloweringBlossomTree,
    addGardenLanternPost,
    addSongGardenPavilion,
    shangqingPalaceRef,
  } = yield* buildSection(palaceSteps(blCtx),
    'palace', 15, 22, '宫阙初成', '正在营建大庆殿与文德殿');
  const gateFloor=gateApproaches(root,gateControllers,settlementLight);
  Object.assign(blCtx, { palaces, buildSongImperialHall, addFloweringBlossomTree, addGardenLanternPost, addSongGardenPavilion });


  yield { percent: 22, label: '虹桥卧波', detail: '正在架设河桥与码头' };
  // =========================================================================
  // 6. River crossings, stone vaults, timber arches and the Rainbow market.
  // =========================================================================
  const bridgeLanterns = [];
  let crossing;
  function buildBianliangBridge(spec) {
    const {bx,bz,span,width,archRise,alongZ,style,heroRainbow}=spec;
    const baseY = BIANLIANG_SPEC.cityGroundY + 0.14;
    const isRainbow = style === 'rainbow';
    const mainBridge=!previewMode&&alongZ&&bx===0&&bz===BIANLIANG_SPEC.bianRiverZ;
    const g = new THREE.Group();
    g.position.set(bx, 0, bz);
    if (!alongZ) g.rotation.y = Math.PI * 0.5;
    staticGroup.add(g);

    const deckMat = isRainbow ? km.cedarWarm : km.ashlarDark;
    const segs = heroRainbow ? 18 : 14;
    const samples = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = -span * 0.5 + t * span;
      const y = bridgeHeight(spec,z,width*.5)-WALK_OFFSET;
      samples.push([z, y]);
    }

    if (isRainbow) {
      // 《清明上河图》正宗「编木无柱大虹桥」：绝不设河心桥墩！由朱赭巨木折线纵横编织成七道大木拱肋凌空飞跨汴河！
      for (const sx of [-1, 1]) {
        addBatteredBrickBlock(g, [width + 3.4, 5.84, 11.2], [0, -.39, sx * (span * 0.48)], km.ashlarDark, { batterRatio: 0.90, uvTileMeters: 3.0 });
      }
      const ribOffsets = heroRainbow
        ? [-width * 0.46, -width * 0.31, -width * 0.16, 0, width * 0.16, width * 0.31, width * 0.46]
        : [-width * 0.44, -width * 0.22, 0, width * 0.22, width * 0.44];
      for (const rx of ribOffsets) {
        for (let i = 1; i < samples.length; i++) {
          const [z0, y0] = samples[i - 1], [z1, y1] = samples[i];
          addBeam(g, [rx, y0 - 0.72, z0], [rx, y1 - 0.72, z1], heroRainbow ? 0.34 : 0.30, songRainbowTimber, 6);
          // 经典双层交叉编木贯梁剪刀拱肋！
          if (i % 2 === 0 && i < samples.length - 1) {
            const [z2, y2] = samples[Math.min(samples.length - 1, i + 1)];
            addBeam(g, [rx, y0 - 1.48, z0], [rx, y2 - 0.48, z2], heroRainbow ? 0.26 : 0.22, km.cypressDark, 5);
          }
          if (heroRainbow && i > 1 && i % 2 === 1) {
            const [zp, yp] = samples[i - 2];
            addBeam(g, [rx, yp - 0.56, zp], [rx, y1 - 1.56, z1], 0.22, songRainbowTimber, 5);
          }
        }
      }
      // 横向贯木剪刀撑（编木拱结构灵魂！）
      for (let i = 2; i < samples.length - 1; i += 2) {
        const [zi, yi] = samples[i];
        addBox(g, [width + 1.0, 0.38, 0.38], [0, yi - 1.02, zi], km.cypressDark);
      }
    } else if(mainBridge){
      crossing=buildZhouqiao({parent:root,groundAt,colliders,bz,span,width,baseY,archRise,light:settlementLight,bridgeLanterns});
    }

    for (let i = 1; i < samples.length; i++) {
      const [z0, y0] = samples[i - 1], [z1, y1] = samples[i];
      const mz = (z0 + z1) * 0.5, my = (y0 + y1) * 0.5;
      const dz = z1 - z0, dy = y1 - y0;
      const segLen = Math.hypot(dz, dy);
      const pitch = -Math.atan2(dy, dz);
      addBox(g, [width + 0.316, 0.58, segLen + 0.12], [0, my - 0.41, mz], deckMat, [pitch, 0, 0], 4.5);

      const wz0 = alongZ ? bz + z0 : bx + z0;
      const wz1 = alongZ ? bz + z1 : bx + z1;
      if (alongZ) {
        colliders.push({ type: 'box', isBridgeDeck: true, min: [bx - width * 0.48, Math.min(y0, y1) - 0.55, Math.min(wz0, wz1)], max: [bx + width * 0.48, Math.max(y0, y1) + 0.06, Math.max(wz0, wz1)] });
        for (const sx of [-1, 1]) {
          const rx = bx + sx * (width * 0.5 - 0.28);
          colliders.push({ type: 'box', min: [rx - 0.28, Math.min(y0, y1) + 0.08, Math.min(wz0, wz1)], max: [rx + 0.28, Math.max(y0, y1) + 1.55, Math.max(wz0, wz1)] });
        }
      } else {
        colliders.push({ type: 'box', isBridgeDeck: true, min: [Math.min(wz0, wz1), Math.min(y0, y1) - 0.55, bz - width * 0.48], max: [Math.max(wz0, wz1), Math.max(y0, y1) + 0.06, bz + width * 0.48] });
        for (const sx of [-1, 1]) {
          const rz = bz + sx * (width * 0.5 - 0.28);
          colliders.push({ type: 'box', min: [Math.min(wz0, wz1), Math.min(y0, y1) + 0.08, rz - 0.28], max: [Math.max(wz0, wz1), Math.max(y0, y1) + 1.55, rz + 0.28] });
        }
      }
    }
  }

  const bridgeSpecs = createBianliangBridgeSpecs(groundAt);
  // The east approach at Mingchi has a stone landing between the last
  // vault course and the road. Take its load down past the curved bank.
  const ming=bridgeSpecs.find(s=>s.bx===-230&&s.bz===-712);
  const end=ming.span*.5;
  const seat=bridgeHeight(ming,end)-.003;
  const approachX=ming.bx+end+1.134,approachW=2.292;
  addBox(staticGroup,[approachW,1.44,ming.width+.23],[approachX,seat-.72,ming.bz],songStonePave,null,3.8);
  registerWalkablePlatform(staticGroup,{x:approachX,z:ming.bz,width:approachW,depth:ming.width+.23,
    topY:seat,baseY:seat-1.44,exact:true});
  for (const bs of bridgeSpecs) buildBianliangBridge(bs);
  const citySpans=createCitySpans(root,settlementLight,bridgeSpecs,crossing);
  for(const p of citySpans.sources)bridgeLanterns.push([p.x,p.y,p.z,.826]);
  const rainbowFair=previewMode?null:buildRainbowFair(root,bridgeSpecs.find(b=>b.heroRainbow),settlementLight,colliders);
  for(const p of rainbowFair?.sources??[])bridgeLanterns.push([p.x,p.y,p.z,.782]);
  const quayLights=buildInnerQuays(blCtx,bank);


  // 7. 东京开封府十二大传世地标 + 彩楼欢门 + 教坊司 + 金明池四园苑
  const {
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
  } = yield* buildSection(landmarkSteps(blCtx),
    'landmarks', 24, 37, '楼阁临水', '正在营建樊楼与教坊司');
  yield { percent: 37, label: '沿河开市', detail: '正在布置庙会与河市' };
  const templeFair=previewMode?null:buildTempleFair(root,daXiangguoRef.y,settlementLight,colliders);
  const wineFair=previewMode?null:buildWineMarket(root,settlementLight,colliders);
  const playhouseFairs=previewMode?[]:buildPlayhouseMarkets(root,settlementLight,colliders);
  const panFair=previewMode?null:buildPanlouMarket(root,settlementLight,colliders);
  const riverside=previewMode?[]:riverMarkets(groundAt);
  if(!previewMode)blCtx.bankClearance=bankClearance(groundAt,riverside);
  const bankFairs=[];
  for (const [i,m] of riverside.entries()) {
    if (i % 2 === 0) {
      yield { percent: 39 + 2 * i / riverside.length, label: '沿河开市', detail: `正在布置沿岸集市　${i} / ${riverside.length}` };
    }
    bankFairs.push(buildFair(root,m,settlementLight,colliders,'towpath-'+i,m));
  }
  const streetFairs=[templeFair,wineFair,panFair,...playhouseFairs,...bankFairs].filter(Boolean);
  const fairLights=streetFairs.flatMap(f=>f.sources);
  for(const p of fairLights)bridgeLanterns.push([p.x,p.y,p.z,.751]);
  yield { percent: 41, label: '沿河开市', detail: '正在铺设街市临水步道' };
  apron?.bake(palaces,colliders);
  const canalStats=stoneBanks.finish();
  Object.assign(blCtx, { reservedLandmarks, reserveBox, buildSongCaiLouHuanMen });

  // 里坊、州桥东市、程序化建筑及街边绿化。
  const {
    trim: wardTrim,
    garden,
    courts,
    lots,
    placedMainWards,
    wardBlockCount,
    urbanHouseCount,
    sculptedBuildingPlacements,
    buildingShadows,
    farWardSilhouetteMeshes,
    lotusDrifts,
    songBuildingInstancer,
    instancedDrawCalls,
  } = yield* buildSection(wardSteps(blCtx),
    'wards', 42, 48, '坊巷成形', '正在营建沿街屋舍');
  yield { percent: 48, label: '万家灯火', detail: '正在安置宫灯与沿街灯笼' };
  palaces.finish();
  const {eastVerge}=blCtx;

  if(settlementLight){
    // Mounted lamps use nested local transforms. Read them before the
    // street props are merged. Keep only the small world-space records.
    staticGroup.updateWorldMatrix(true,true);
    staticGroup.traverse(o=>{
      if(!o.isMesh || (o.material!==nightLanternRed&&o.material!==nightLanternGold))return;
      const [x,y,z]=o.matrixWorld.elements.slice(12,15);
      if(y<1||y>11)return;
      const m=new THREE.Matrix4().makeTranslation(x,y,z);
      settlementLight.add(m,[{channel:1,x:0,z:0,y:0,r:y>7?7.4:5.45,value:.96}]);
    });
  }


  // 平面路面/地坪/渠底/微小灯笼不投射阴影，大幅削减阴影图顶点负载且画质零损失！
  for (const m of [songRoadFlagstone, songStonePave, songYuDaoStone, ditchBedMat, nightLanternRed, nightLanternGold]) {
    if (m) {
      m.userData = m.userData || {};
      m.userData.noCastShadow = true;
    }
  }
  yield { percent: 49, label: '城郭连缀', detail: '正在整理城中楼阁与街巷' };
  // 合并静态组前锁定全部踏道与三层须弥座月台世界矩阵，供徒步实时登阶贴合！
  finalizeWalkableArchitectureSurfaces();
  const mergedMeshes = consolidateGroupByMaterial(
    staticGroup,
    animatedLanternMaterials.map(item => item.mat),
  );

  yield { percent: 52, label: '百舸争流', detail: '正在准备漕船与画舫' };
  // Both canals and lakes share articulated pole / scull crews.
  const createCityBoat=cityFleet(nightLanternGold);
  const wakeFleet=riverWakes(waterMat.uniforms);
  for (let i = 0; i < 36; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const hasSail = i % 3 === 0;
    const laneOff = hasSail ? dir * (2.6 + (i % 2) * 1.8) : dir * (5.2 + (i % 3) * 1.1);
    const xStart = -2200 + (i / 36) * 4400;
    const bGroup = createCityBoat({ canopy: !hasSail, action: i % 2 === 0 ? 'pole' : 'row', sail: hasSail });
    bGroup.scale.setScalar(hasSail ? (1.14 + (i % 2) * 0.10) : (1.22 + (i % 3) * 0.12));
    dynamicGroup.add(bGroup);
    boats.push({ group: bGroup, kind: 'bianRiver', hasSail, x: xStart, dir, laneOff, speed: 1.15 + (i % 4) * 0.28, phase: i * 1.1 });
  }
  // ★ 《清明上河图》经典大虹桥「倒桅过桥大漕船」实时活动船夫特写（恰好穿过 x=1660 大虹桥拱洞正下！）
  {
    const bg=createCityBoat({canopy:true,action:'pole'});
    bg.scale.setScalar(1.68);
    stowMast(bg);
    dynamicGroup.add(bg);
    boats.push({ group: bg, kind: 'heroRainbowBarge', x: 1656, z: groundAt.bianRiverCenterZ(1656) + 1.5, speed: 1.25, phase: 0.4 });
  }
  // ② 蔡河 / 惠民河 16 艘漕船（SW 广利水门 -> 龙津桥 -> SE 普济水门全线慢航 ~1.4~1.85 m/s！）
  for (let i = 0; i < 16; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const bGroup = createCityBoat({ canopy: true, action: i % 2 === 0 ? 'pole' : 'row', sail: false });
    bGroup.scale.setScalar(1.08);
    dynamicGroup.add(bGroup);
    boats.push({ group: bGroup, kind: 'caiRiverFull', u: i / 16, dir, laneOff: dir * 4.2, speed: 0.00038 + (i % 3) * 0.00007, phase: i * 1.3 });
  }
  // ③ 五丈河 / 广济河 14 艘粮船（西北永顺水门 -> 北外城铁塔 -> 善利水门东北出城！1.10~1.58 m/s）
  for (let i = 0; i < 14; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const bGroup = createCityBoat({ canopy: i % 2 === 0, action: 'pole', sail: i % 4 === 0 });
    bGroup.scale.setScalar(1.10);
    dynamicGroup.add(bGroup);
    boats.push({ group: bGroup, kind: 'wuzhangRiver', hasSail: i % 4 === 0, x: -2100 + (i / 14) * 2900, dir, laneOff: dir * 4.2, speed: 1.10 + (i % 3) * 0.24, phase: i * 1.4 });
  }
  // ④ 金水河 8 艘御苑清波小舟（咸丰水门 -> 景龙江！0.95~1.35 m/s）
  for (let i = 0; i < 8; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const bGroup = createCityBoat({ canopy: true, action: 'row', sail: false });
    bGroup.scale.setScalar(1.02);
    dynamicGroup.add(bGroup);
    boats.push({ group: bGroup, kind: 'jinshuiRiver', x: -2050 + (i / 8) * 1160, dir, laneOff: dir * 3.8, speed: 0.95 + (i % 3) * 0.20, phase: i * 1.5 });
  }
  const dress=regatta(nightLanternGold);
  for(let i=0;i<12;i++){
    const dragon=i%4===0;
    const group=createCityBoat({canopy:dragon,dragon});
    group.scale.setScalar(dragon?1.65:1.32);
    dress(group,i,dragon);
    dynamicGroup.add(group);
    boats.push({group,kind:'lakeOrbit',...raceBoat(i)});
  }
  // The five slots open south. Leave the middle lane clear up to the back wall.
  for(const {i,x,z,size,side} of berths){
    const group=createCityBoat({canopy:i!==1,action:'moored'});
    group.scale.setScalar(size);
    group.rotation.y=Math.PI;    group.position.set(x,.162,z);
    dynamicGroup.add(group);
    boats.push({group,kind:'mooredCreek',x,y:.122,z,phase:i*1.631,tether:moor(group,side)});
  }
  // 游船穿过延福宫和琼林苑的主拱，绕行艮岳和铁塔荷湾。
  for (const sb of pleasureBoats) {
    const bGroup = createCityBoat({ canopy: true, action: 'row', sail: false });
    bGroup.scale.setScalar(1.22);
    dynamicGroup.add(bGroup);
    boats.push({ group: bGroup, kind: 'lakeOrbit', ...sb });
  }
  // 青楼水巷小河 (x=530) 泊岸红灯画舫
  for (const [cx, cz] of [[530, 82], [530, 136], [530, 260], [530, 340], [-560, 250]]) {
    const sg = createCityBoat({canopy:true,action:'moored'});
    sg.scale.setScalar(0.82);
    sg.position.set(cx, 2.96, cz);
    dynamicGroup.add(sg);
    boats.push({ group: sg, kind: 'mooredCreek', x: cx, y: 2.98, z: cz, phase: cz * 0.1 });
  }

  function sampleCanalFootbridgeY(x,z){
    const carved=stoneBridgeYAt(x,z);
    return Number.isFinite(carved)?carved:songBuildingInstancer.bridgeYAt(x,z);
  }

  yield { percent: 53, label: '步入汴梁', detail: '正在衔接石阶与街道路面' };
  // 先锁定所有建筑台基与踏道世界坐标，并直接基于实景 staticGroup 构建真 3D 实体着地与防穿墙索引！
  finalizeWalkableArchitectureSurfaces();
  function streetFloorAt(x,z){
    const gate=gateFloor(x,z)??watchWalkAt(x,z);
    if(gate!=null)return gate;
    const base=estateSpanAt(x,z)??sampleWalkableArchitectureY(x,z);
    const floor=courts.floorAt(x,z)??lots.floorAt(x,z)??towpathSurface(x,z)??landingSurface(x,z)
      ??eastVerge?.paths.at(x,z)??eastVerge?.crops.at(x,z)??palaces.outer?.cropFloorAt(x,z);
    const level=songBuildingInstancer.floorAt(x,z);
    if(Number.isFinite(level))return Math.max(base??-Infinity,floor??-Infinity,level);
    return floor!=null?Math.max(base??-Infinity,floor):base;
  }
  const streetBed=(x,z)=>Math.max(groundAt.meshGroundAt(x,z),streetFloorAt(x,z)??-Infinity);
  const streetLights=streetLanterns(root,blCtx.lanternSites,settlementLight,streetBed,colliders);
  gateLions(root,colliders);
  const solidGrounder = createSolidArchitectureGrounder(staticGroup, {
    colliders,
    baseSurfaceYAt: (x, z) => {
      const canalY = sampleCanalFootbridgeY(x, z);
      const archY = streetFloorAt(x, z);
      const gY = groundAt.meshGroundAt ? groundAt.meshGroundAt(x, z) : groundAt(x, z);
      return Math.max(canalY, archY ?? -Infinity, gY);
    },
    maxY: 28.0,
  });

  yield { percent: 54, label: '街市初醒', detail: '正在安排行人、脚夫与车马' };
  // 全城活态众生 + 全部城门重兵站岗巡逻 + 真 3D 实景着地与零穿墙/零沉陷/零悬空纠偏！
  const packHorses=palaces.horses?.length?paddockHorses(dynamicGroup,palaces.horses):null;
  const livingCrowd = createBianliangLivingCrowd({
    events: previewMode ? [] : [...(rainbowFair?.lanes??[]),...streetFairs.flatMap(f=>f.lanes),...vergeLife(),...waysideVisitors(),...outerVisitors()],
    wards: placedMainWards,
    planting:palaces.planting,
    inns:songBuildingInstancer.placements,
    parent: dynamicGroup,
    groundAt,
    previewMode,
    roadCorridorGuard,
    courts: courts.sites,
    palaceHalls: palaces.halls,
    sampleWalkableArchitectureY: streetFloorAt,
    sampleCanalFootbridgeY,
    bridgeYAt:sampleCanalFootbridgeY,
    solidGrounder,
  });
  yield { percent: 56, label: '两岸炊烟', detail: '正在布置码头、戏台与河灯' };
  // 全城动态烟火氛围：1,400+ 水岸芦苇菖蒲 + 水上莲灯 + 180 缕随风炊烟古刹青烟 + 汴河纤夫拉纤队！
  const atmosphereFX = createBianliangAtmosphereFX({ parent: dynamicGroup, instancedGroup, incense: palaces.incense, waders: livingCrowd.wetland.waders, groundAt, boats, createBoat:createCityBoat,colliders,light:settlementLight,previewMode });
  const eastMarket = previewMode ? null : createEastMarket(dynamicGroup, BIANLIANG_SPEC.cityGroundY + .12, sculptedBuildingPlacements);
  const harbor=previewMode?null:createHarbor(root,groundAt,colliders,settlementLight);
  const theatres=previewMode?null:storyLife(dynamicGroup,placedMainWards);
  const ensemble=previewMode?null:ritualEnsemble(dynamicGroup);
  const riverFestival = previewMode ? null : createRiverFestival(atmosphereFX.root, groundAt,
    bridgeLanterns.concat(harbor.sources.map(p=>[p.x,p.y,p.z,.562])));

  // For a dry deck to take precedence over the lotus pool it must have
  // an actual surface here. A square surrounding the octagon is too wide.
  const isInJiaofangLotusPool=(x,z)=>Math.abs(x-335)<14.62&&Math.abs(z+4)<12.62;

  // 汴梁全域统一表面/水深单一真源（与实际渲染 10m 三角地形 meshGroundAt + 实心石驳岸/桥面 100% 同步，根除河边/湖边主角钻地与浮空！）
  const sampleSurfaceProfile = (x, z, foot) => {
    const upper=upperCrossing(x,z,foot)??wineDeckAt(x,z,foot)??musicDeckAt(x,z,foot)??riverDeckAt(x,z,foot)??innDeckAt(x,z,foot)??estateDeckAt(x,z,foot)??estateSpanAt(x,z)??watchWalkAt(x,z,foot);
    if(upper!=null)return {surfaceY:upper,waterY:0,isWalkWater:false,onDryBridgeOrArch:true};
    const pool=courtPoolAt(x,z);
    if(pool)return {surfaceY:pool.bed,waterY:pool.water,isWalkWater:true,onDryBridgeOrArch:false};
    const landing=harbor?.surface(x,z);
    if(landing)return landing;
    const step=previewMode?null:landingSurface(x,z);
    if(step!=null)return {surfaceY:step,waterY:0,isWalkWater:false,onDryBridgeOrArch:true};
    const inPalaceCanal = Boolean(groundAt.isInPalaceCanal?.(x, z, -0.25));
    const inYujieDitch = Boolean(livingCrowd.waterGuard?.isInYujieDitch?.(x, z, -0.36));
    const inUrbanCreek = Boolean(groundAt.isInUrbanCreek?.(x, z, -0.35));
    const inLotusPool = isInJiaofangLotusPool(x, z);
    const meshY = groundAt.meshGroundAt ? groundAt.meshGroundAt(x, z) : groundAt(x, z);

    const archY = streetFloorAt(x, z);
    const canalBridgeY = sampleCanalFootbridgeY(x, z);
    const onRaisedWater = inYujieDitch || inPalaceCanal || inUrbanCreek || inLotusPool;

    // 1) 抬升景观水域（内金水河 3.68m / 双御沟 2.96m / 城内小河 2.94m / 教坊司荷花池 2.96m）及桥梁/露台优先判定
    let surfaceY;
    let isWalkWater = false;
    let waterY = 0.0;

    if (canalBridgeY > -100) {
      surfaceY = Math.max(archY, canalBridgeY);
      if (onRaisedWater) {
        isWalkWater = true;
        waterY = inPalaceCanal ? 3.68 : ((inYujieDitch || inLotusPool) ? 2.96 : 2.94);
      }
    } else if(taixueWenmiaoRef&&inBasin(x,z,-.113)){
      if(onScholarBridge(x,z)){
        surfaceY=archY;
      }else{
        waterY=basin.water;
        isWalkWater=true;
        surfaceY=meshY;
      }
    } else if(inLotusPool){
      if(archY>2.98||Math.abs(x-335)<2.7){
        surfaceY=archY;
      }else{
        isWalkWater=true;
        waterY=2.96;
        surfaceY=Math.max(archY,2.81);
      }
    } else if (inYujieDitch) {
      isWalkWater = true;
      waterY = 2.96;
      surfaceY = Math.max(archY, 2.64);
    } else if (inPalaceCanal && livingCrowd.waterGuard?.isOnForbiddenWater(x, z, 0)) {
      isWalkWater = true;
      waterY = 3.68;
      surfaceY = Math.max(archY, 3.415);
    } else if (inUrbanCreek && livingCrowd.waterGuard?.isOnForbiddenWater(x, z, 0)) {
      isWalkWater = true;
      waterY = 2.94;
      surfaceY = Math.max(archY, 2.615);
    } else if (archY > 0.5) {
      const baseSurf = livingCrowd.surfaceYAt(x, z);
      surfaceY = archY > baseSurf ? archY : baseSurf;
    } else {
      // 2) 四大干河/护城河/大小湖泊与自然岸坡：以实景渲染地形 meshY + 实心桥面/驳岸为唯一真源！
      //    - 若上方有实心桥梁或石驳岸/纤道承托（baseSurf >= 0.45 且显著高于水面/斜坡）：稳立干岸或桥面；
      //    - 否则只要可见绿坡 meshY >= 0.08：稳立可见地形斜坡 (meshY + 0.02)，绝不钻入绿坡之下！
      //    - 仅当可见地形真正沉于 y=0 水面之下 (meshY < 0.08) 且无桥/石驳岸承托时，无缝切入踏水凌波！
      const onBridge = Boolean(livingCrowd.waterGuard?.isOnMainBridge?.(x, z, 0.1) || livingCrowd.waterGuard?.isOnGardenBridge?.(x, z));
      const baseSurf = livingCrowd.surfaceYAt(x, z);
      const hasSolidBank = baseSurf > meshY + 0.25 && baseSurf >= 0.45;
      if (onBridge || hasSolidBank) {
        surfaceY = Math.max(archY, baseSurf);
        isWalkWater = meshY < 0.08;
      } else if (meshY >= 0.08) {
        surfaceY = Math.max(archY, baseSurf, meshY + 0.02);
        isWalkWater = false;
      } else {
        isWalkWater = true;
        waterY = 0.0;
        surfaceY = Math.min(meshY, -0.20);
      }
    }
    return { surfaceY, isWalkWater, waterY, onDryBridgeOrArch: isWalkWater && surfaceY > waterY + 0.18 };
  };

  const isWalkWaterAt = (x, z) => sampleSurfaceProfile(x, z).isWalkWater;
  const walkWaterYAt = (x, z) => sampleSurfaceProfile(x, z).waterY;
  const surfaceYAt = (x, z, foot) => sampleSurfaceProfile(x, z, foot).surfaceY;
  yield { percent: 57, label: '金吾开道', detail: '正在安置城防与门楼' };
  const entrances=gatehouses(root,gateLayouts,settlementLight,gateControllers,surfaceYAt,ramparts);

  // =========================================================================
  // 10b. 御街随机「大宋圣驾卤簿 · 官家与皇后御辇出巡」（《大驾卤簿图书》/《东京梦华录》宣德门巡幸御街！）
  //      严格行于中央 17.4m 汉白玉御道 (x ∈ [-5.6..+5.6])，绝不侵占双御沟 (±11.2) 与常规车马人行道！
  //      每名禁军、轿夫、御辇、凤辇独立采样桥拱曲率高程，过州桥严密贴合桥面零悬空零穿模；
  //      白昼随机间隔 (28~55s) 启驾出宣德门巡幸至朱雀门折返，入夜暮鼓闭门自动回銮绝不穿闭门！
  // =========================================================================
  yield { percent: 60, label: '金吾开道', detail: '正在准备出巡仪仗' };
  const imperialProcession = (() => {
    const procGroup = new THREE.Group();
    procGroup.name = 'bianliang-imperial-procession';
    dynamicGroup.add(procGroup);

    // 繁体金字朱漆「肅靜」「迴避」御街清道仪仗牌材质
    const plaqueSujingMat = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [122, 22, 20], borderRgb: [244, 204, 90], glyphs: ['肅', '靜'], vertical: true }));
    const plaqueHuibiMat = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [122, 22, 20], borderRgb: [244, 204, 90], glyphs: ['迴', '避'], vertical: true }));
    const party=imperialParty(procGroup,{
      addBox,wood:songPalaceTimber,bronze:gateBronzeStudMat,
      signs:[plaqueSujingMat,plaqueHuibiMat],
      batch:group=>consolidateGroupByMaterial(group,animatedLanternMaterials.map(item=>item.mat)),
    });

    // ⑥ ★ 御街与州桥两厢「殿前班直夹道戒严维序禁军」(48 名！面朝外侧百姓车马肃立执戟与「肅靜/迴避」虎头牌！)
    //     - 州桥桥面 (z ∈ [426..494])：左右 ±10.2m 排班清道，清晰隔开中央御道圣驾与外侧车马行人！
    //     - 十里御街南北段 (z ∈ [214..406], [512..686])：左右 ±8.3m 紧贴双御沟内缘列阵，零涉水零挡车！
    //     - 随圣驾启驾自动列阵戒严，圣驾回銮入宫或入夜暮鼓闭门自动撤岗！
    const cordonGroup = new THREE.Group();
    cordonGroup.name = 'bianliang-imperial-street-cordon';
    dynamicGroup.add(cordonGroup);
    const cordonGuards = [];
    const cordonZs = [
      224, 248, 272, 296, 320, 344, 368, 396,
      428, 441, 454, 467, 480, 493, // 州桥桥面 6 对（12 名）高密度戒严护桥禁军！
      534, 558, 582, 606, 630, 654, 678,
    ];
    for (let ci = 0; ci < cordonZs.length; ci++) {
      const gz = cordonZs[ci];
      const onZhouBridge = gz >= 424 && gz <= 496;
      const gxAbs = onZhouBridge ? 10.2 : 8.3;
      for (const side of [-1, 1]) {
        const gx = side * gxAbs;
        const gy = surfaceYAt(gx, gz);
        const cg = new THREE.Group();
        // 参数化 3A 写实山文铁甲禁军（真实威武身高 ~1.92m，单手持枪无双杆穿插！）
        const fig = buildSongFigure({
          role: 'soldier',
          scale: 1.15,
          seed: 1200 + ci * 7 + (side > 0 ? 1 : 0),
          withWeapon: true,
        });
        cg.add(fig);
        // 每隔一岗左手肃立「肅靜 / 迴避」金字朱漆仪仗牌，与右手长枪自然分立两侧零重叠！
        if (ci % 2 === 0) {
          addCyl(cg, 0.024, 0.028, 2.38, [-0.26, 1.19, 0.16], songPalaceTimber, 8);
          addBox(cg, [0.48, 0.86, 0.07], [-0.26, 2.16, 0.16], side < 0 ? plaqueSujingMat : plaqueHuibiMat);
        }
        cg.position.set(gx, gy, gz);
        // 面朝外侧车马与围观百姓维持秩序！
        cg.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        cordonGroup.add(cg);
        cordonGuards.push({ group: cg, gz, baseY: gy, phase: ci * 0.7 + side });
      }
    }
    // 四大跨御沟十字御桥口「跸路拦道禁军」：立于 x=±12.4（严让中央车道），手举「肅靜 / 迴避」虎头牌直面横向来车，
    // 圣驾临近时于路口横拦清道，所有百姓车马毛驴望牌即止，绝无一人敢闯中央御道挡圣驾前路！
    const crossBlockSpecs = [
      { cz: 207, offs: [-7.5, 7.5] },
      { cz: 412, offs: [-6.8, 6.8] },
      { cz: 520, offs: [-6.8, 6.8] },
    ];
    for (let bi = 0; bi < crossBlockSpecs.length; bi++) {
      const { cz, offs } = crossBlockSpecs[bi];
      for (const dz of offs) {
        const gz = cz + dz;
        for (const side of [-1, 1]) {
          const gx = side * 12.2;
          const gy = surfaceYAt(gx, gz);
          const cg = new THREE.Group();
          const fig = buildSongFigure({
            role: 'imperialGuard',
            scale: 1.16,
            seed: 1800 + bi * 13 + (dz > 0 ? 3 : 0) + (side > 0 ? 1 : 0),
            withWeapon: true,
          });
          cg.add(fig);
          addCyl(cg, 0.024, 0.028, 2.38, [-0.26, 1.19, 0.16], songPalaceTimber, 8);
          addBox(cg, [0.48, 0.86, 0.07], [-0.26, 2.16, 0.16], dz < 0 ? plaqueSujingMat : plaqueHuibiMat);
          cg.position.set(gx, gy, gz);
          cg.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          cordonGroup.add(cg);
          cordonGuards.push({ group: cg, gz: cz, baseY: gy, phase: bi * 1.1 + side, isCrossBlock: true });
        }
      }
    }

    // 真实礼制状态机：皇帝与皇后每日至多出巡一次（首日入城高概率偶遇圣驾过州桥，回銮入宣德门后当日不再重复出巡；
    // 唯有历经夜色转入新一日晨曦方按概率降旨择时再巡一次，玩家亦可点击「偶遇圣驾出巡」随时观礼！）
    let seed = 9601122;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const state = {
      active: true,
      phase: 'outbound', // 'outbound' (+Z 南下过州桥) | 'pause' | 'return' (-Z 北归入宣德门) | 'scheduled' | 'completedForDay'
      z: 462.0,          // 首日启驾正临州桥桥心，州桥南御桥口 (z=520) 同步跸路清道！
      dir: 1,
      speed: 1.62, // On foot, one full left-right stride per second.
      timer: 0,
      outingId: 1,
      dayCycle: 1,
      outingsToday: 1,
      maxOutingsPerDay: 1,
      sawNight: false,
      minZ: 174.0,
      maxZ: 696.0,
    };

    const syncCordon = (time, visible) => {
      cordonGroup.visible = visible;
      if (!visible) return;
      const zMinBlock = state.dir > 0 ? state.z - 36 : state.z - 62;
      const zMaxBlock = state.dir > 0 ? state.z + 62 : state.z + 36;
      for (let i = 0; i < cordonGuards.length; i++) {
        const cg = cordonGuards[i];
        const nearActive = cg.isCrossBlock
          ? (cg.gz >= zMinBlock && cg.gz <= zMaxBlock)
          : (Math.abs(cg.gz - state.z) <= 220);
        cg.group.visible = nearActive;
        if (nearActive) {
          cg.group.rotation.z = Math.sin(time * 1.4 + cg.phase) * 0.015;
        }
      }
    };

    let viewRange=Infinity;
    const syncUnitPoses = (time, moving) => {
      party.place(state,time,moving,surfaceYAt,viewRange);
      syncCordon(time,true);
    };

    const summonNearZhouqiao = (clock = null) => {
      // A manual jump also advances the clock to morning. Consume that dawn
      // here so the next tick cannot replace this outing with a new schedule.
      state.dayCycle = clock?.day ?? state.dayCycle;
      state.sawNight = false;
      state.scheduledHour = null;
      state.active = true;
      state.phase = 'outbound';
      state.dir = 1;
      state.z = 462.0; // 正登州桥桥顶，俯瞰/路侧观赏绝佳且州桥南口同步清道！
      state.timer = 0;
      state.outingsToday = 1;
      state.outingId++;
      procGroup.visible = true;
      livingCrowd.clearRoyalWayBand?.(418, 540);
      syncUnitPoses(0.6, true);
    };

    const updateProcession = (dt, time, nf, timeState = null, eye = null) => {
      viewRange=eye?Math.hypot(eye.x,eye.z-state.z,eye.y??0):Infinity;
      const safeDt = Math.min(Math.max(dt, 0), 0.12);
      // 跨日判定：优先由大宋十二时辰历法 timeState.day 精确换日（或由夜转昼触发），严格保证每日至多一次择时出巡！
      const clockDay = timeState?.day ?? null;
      const clockHour = timeState?.hour ?? null;
      if (clockDay !== null && clockDay > state.dayCycle) {
        state.dayCycle = clockDay;
        state.outingsToday = 0;
        state.sawNight = false;
        if (nextRand() < 0.65) {
          state.phase = 'scheduled';
          state.scheduledHour = 8.75 + nextRand() * 5.25; // 辰末至未正间随机择吉时出巡
          state.timer = 26.0 + nextRand() * 44.0;
        } else {
          state.phase = 'completedForDay';
        }
      } else if (clockDay === null) {
        if (nf >= 0.72) {
          state.sawNight = true;
        } else if (state.sawNight && nf < 0.35) {
          state.sawNight = false;
          state.dayCycle++;
          state.outingsToday = 0;
          if (nextRand() < 0.65) {
            state.phase = 'scheduled';
            state.scheduledHour = null;
            state.timer = 26.0 + nextRand() * 44.0;
          } else {
            state.phase = 'completedForDay';
          }
        }
      }

      // 入夜暮鼓闭门 (nf >= 0.45 或酉初 17:30 后) 时圣驾有序回銮宣德门内并撤去两厢戒严，当日不再出宫！
      if (nf >= 0.45 || (clockHour !== null && (clockHour >= 17.4 || clockHour < 7.5))) {
        if (state.active) {
          state.dir = -1;
          state.phase = 'return';
          state.z -= state.speed * 1.24 * safeDt;
          if (state.z <= state.minZ) {
            state.z = state.minZ;
            state.active = false;
            state.phase = 'completedForDay';
            procGroup.visible = false;
            syncCordon(time, false);
          } else {
            procGroup.visible = true;
            syncUnitPoses(time, true);
          }
        } else {
          procGroup.visible = false;
          syncCordon(time, false);
        }
        return;
      }

      if (state.phase === 'completedForDay') {
        procGroup.visible = false;
        syncCordon(time, false);
        state.active = false;
        return;
      }

      if (state.phase === 'scheduled') {
        procGroup.visible = false;
        syncCordon(time, false);
        state.active = false;
        if (state.outingsToday >= state.maxOutingsPerDay) {
          state.phase = 'completedForDay';
          return;
        }
        const readyByClock = state.scheduledHour != null && clockHour != null && clockHour >= state.scheduledHour;
        state.timer -= safeDt;
        if (readyByClock || (state.scheduledHour == null && state.timer <= 0)) {
          state.active = true;
          state.phase = 'outbound';
          state.dir = 1;
          state.z = state.minZ;
          state.outingsToday++;
          state.outingId++;
          procGroup.visible = true;
        }
        return;
      }

      procGroup.visible = true;
      state.active = true;
      if (state.phase === 'outbound') {
        state.dir = 1;
        state.z += state.speed * safeDt;
        if (state.z >= state.maxZ) {
          state.z = state.maxZ;
          state.phase = 'pause';
          state.timer = 6.0 + nextRand() * 5.0;
        }
        syncUnitPoses(time, true);
      } else if (state.phase === 'pause') {
        state.timer -= safeDt;
        syncUnitPoses(time, false);
        if (state.timer <= 0) {
          state.phase = 'return';
          state.dir = -1;
        }
      } else if (state.phase === 'return') {
        state.dir = -1;
        state.z -= state.speed * safeDt;
        if (state.z <= state.minZ) {
          state.z = state.minZ;
          state.active = false;
          state.phase = 'completedForDay'; // 今日巡幸礼毕回宫，当日绝不再重复出巡！
          procGroup.visible = false;
          syncCordon(time, false);
        } else {
          syncUnitPoses(time, true);
        }
      }
    };

    syncUnitPoses(0.6, true);
    const {animatedWalkerCount}=party;
    return {
      group: procGroup,
      cordonGroup,
      cordonCount: cordonGuards.length,
      animatedWalkerCount,
      state,
      update: updateProcession,
      shade: party.shade,
      summonNearZhouqiao,
    };
  })();

  const syncAtmosphere = ({ skyTop, skyHorizon, sunColor, sunPos, fogColor, fogDensity, night }) => {
    if(sunPos)imperialProcession.shade(new THREE.Vector3(...sunPos));
    for (const wm of [waterMat, ditchWaterMat]) {
      if (skyTop !== undefined) wm.uniforms.uSkyTop.value.setHex(skyTop);
      if (skyHorizon !== undefined) wm.uniforms.uSkyHorizon.value.setHex(skyHorizon);
      if (sunColor !== undefined) wm.uniforms.uSunColor.value.setHex(sunColor);
      if (sunPos) wm.uniforms.uSunDir.value.set(...sunPos).normalize();
      if (fogColor !== undefined) wm.uniforms.uFogColor.value.setHex(fogColor);
      if (fogDensity !== undefined) wm.uniforms.uFogDensity.value = fogDensity;
      if (night !== undefined) wm.uniforms.uNightFactor.value = night;
    }
  };

  // 蔡河全程参数化航线 (u ∈ [0, 1]：西南天际 -> 广利水门 -> 龙津桥 -> 普济水门 -> 东南天际)
  const sampleCaiBoatPose = u => {
    const t = THREE.MathUtils.clamp(u, 0, 1);
    if (t < 0.36) {
      const f = t / 0.36;
      const z = THREE.MathUtils.lerp(2200, 860, f);
      return [groundAt.caiWestCenterX(z), z];
    }
    if (t < 0.64) {
      const f = (t - 0.36) / 0.28;
      return [THREE.MathUtils.lerp(-480, 490, f), 860];
    }
    const f = (t - 0.64) / 0.36;
    const z = THREE.MathUtils.lerp(860, 2200, f);
    return [groundAt.caiEastCenterX(z), z];
  };

  yield { percent: 61, label: '街景入画', detail: '正在整理楼阁与舟车的投影' };
  // 预缓存 NPC 船只与圣驾仪仗的可投射阴影子网格列表，供按距离动态开关阴影（大幅削减远景无用阴影三角面与 Draw Call！）
  const collectShadowMeshes = (grp, minSize = 0) => {
    const out = [];
    const tmpBox = new THREE.Box3();
    const tmpSize = new THREE.Vector3();
    grp?.updateMatrixWorld?.(true);
    grp?.traverse?.(o => {
      if (!o.isMesh || !o.castShadow) return;
      if (minSize > 0 && o.geometry) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        if (o.geometry.boundingBox) {
          tmpBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
          tmpBox.getSize(tmpSize);
          // 剔除头冠/手掌/小穗等细小构件阴影（主躯干与御辇大盖保留实影），圣驾仪仗阴影 Draw Call 直降 75%！
          if (Math.max(tmpSize.x, tmpSize.y, tmpSize.z) < minSize) {
            o.castShadow = false;
            return;
          }
        }
      }
      out.push(o);
    });
    return out;
  };
  // 预计算汴河/五丈河全线桥梁与水门净空区，供帆船自动上演《清明上河图》「倒桅过桥」零穿桥拱！
  const sailArchCrossings = [];
  for (const bs of bridgeSpecs) {
    if (!bs.alongZ) continue;
    sailArchCrossings.push({
      x: bs.bx,
      z: bs.bz,
      halfClearX: (bs.width || 18) * 0.5 + 7.5,
      halfClearZ: (bs.span || 60) * 0.5 + 8.0,
    });
  }
  for (const gc of gateControllers) {
    if (!gc.isWaterGate) continue;
    sailArchCrossings.push({
      x: gc.gx,
      z: gc.gz,
      halfClearX: 16.0,
      halfClearZ: 28.0,
    });
  }

  for (let i = 0; i < boats.length; i++) {
    const group=boats[i].group;
    // Settle the correct scale and stance even if the first view is distant.
    group.userData.animate?.(0);
    boats[i]._shadowMeshes = collectShadowMeshes(group, 0.45);
    boats[i]._shadowOn = true;
  }
  // 仅保留玉辇/凤辇大华盖主影（~14 个大构件），关闭两厢 54 名静止戒严禁军与百余细碎杆件动态投射阴影，
  // 彻底根除驾车驶近圣驾出巡 185m 瞬间同时翻转 323 个动态阴影网格引发的 WebGPU 帧卡顿！
  const procShadowMeshes = collectShadowMeshes(imperialProcession.group, 1.85);
  imperialProcession.cordonGroup.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const cordonShadowMeshes = [];
  let procShadowsOn = true;
  let cordonShadowsOn = false;

  // 预缓存动态地标人物子组（教坊司舞姬乐工、瓦舍青楼戏台等 400+ 子网格），远离 230m 时整组剔除，大幅降低步行 Draw Call！
  const excludedDynRoots = new Set([
    imperialProcession.group,
    imperialProcession.cordonGroup,
    livingCrowd.root,
    eastMarket?.root,
    atmosphereFX.root,
    ...boats.map(b => b.group),
  ].filter(Boolean));
  const dynamicLandmarkGroups = [];
  dynamicGroup.updateMatrixWorld(true);
  const tmpDynBox = new THREE.Box3();
  const tmpDynCenter = new THREE.Vector3();
  for (let i = 0; i < dynamicGroup.children.length; i++) {
    const ch = dynamicGroup.children[i];
    if (excludedDynRoots.has(ch)) continue;
    tmpDynBox.setFromObject(ch);
    if (tmpDynBox.isEmpty()) continue;
    tmpDynBox.getCenter(tmpDynCenter);
    const shMeshes = collectShadowMeshes(ch, 0.65);
    dynamicLandmarkGroups.push({
      obj: ch,
      cx: tmpDynCenter.x,
      cz: tmpDynCenter.z,
      shMeshes,
      shOn: true,
    });
  }

    // 预缓存静态合批区块 AABB（按镜头 ±108m 动态开关 castShadow；远景普通街坊合批块按街面/高空双档距离自动裁剪！）、
  // 小装饰单件距离裁剪及里坊/树木实例化紧凑器
  const mergedShadowChunks = [];
  const mergedDistanceChunks = [];
  const smallStaticProps = [];
  staticGroup.updateMatrixWorld(true);
  const tmpStatSphere = new THREE.Sphere();
  staticGroup.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (!o.geometry?.boundingBox) o.geometry?.computeBoundingBox();
    if (!o.geometry?.boundingSphere) o.geometry?.computeBoundingSphere();
    const bb = o.geometry?.boundingBox;
    if (o.castShadow && bb) {
      const wb = bb.clone().applyMatrix4(o.matrixWorld);
      mergedShadowChunks.push({
        mesh: o,
        minX: wb.min.x,
        maxX: wb.max.x,
        minZ: wb.min.z,
        maxZ: wb.max.z,
        shadowOn: true,
      });
    }
    if (o.name?.startsWith('bianliang-merged-') && o.geometry?.boundingSphere) {
      tmpStatSphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      const cx = tmpStatSphere.center.x;
      const cz = tmpStatSphere.center.z;
      const rad = tmpStatSphere.radius;
      // 保留皇城核心 (|x|<420, z∈[-680,180])、超大城墙/道路合批块 (rad >= 340) 全程常驻；其余外围街区合批块启用远距平顺裁剪！
      const isCoreLandmark = (Math.abs(cx) < 420 && cz > -680 && cz < 240) || rad >= 340;
      if (!isCoreLandmark && rad > 0) {
        mergedDistanceChunks.push({
          mesh: o,
          cx,
          cz,
          rad,
          streetMax: 520 + rad,
          aerialMax: 920 + rad,
        });
      }
    }
    // 未合批的单件匾额/灯笼/饰件（半径 < 26m）超过 240m 自动隐去，立省数百次无用 Draw Call！
    if (!o.name?.startsWith('bianliang-merged-') && o.geometry?.boundingSphere) {
      tmpStatSphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      if (tmpStatSphere.radius > 0 && tmpStatSphere.radius < 26) {
        smallStaticProps.push({
          mesh: o,
          cx: tmpStatSphere.center.x,
          cz: tmpStatSphere.center.z,
          maxR2: (240 + tmpStatSphere.radius) ** 2,
        });
      }
    }
  });

  const canalWater=[];
  root.traverse(o=>{if(o.material===ditchWaterMat)canalWater.push(o);});
  const riverMirror=serveRiverMirror({material:waterMat,scene,groundAt,root,
    omit:[dynamicGroup,instancedGroup,songBuildingInstancer?.root,...canalWater,
      farWardSilhouetteMeshes?.wallInst,farWardSilhouetteMeshes?.roofInst]});
  const canalMirror=serveRiverMirror({material:ditchWaterMat,scene,groundAt,root,
    chooseLevel:prepareCanalWater(root,ditchWaterMat),
    omit:[root.getObjectByName('bianliang-water'),dynamicGroup,...canalWater,
      farWardSilhouetteMeshes?.wallInst,farWardSilhouetteMeshes?.roofInst,
      ...canalOmissions(instancedGroup,songBuildingInstancer?.root)]});
  function setWaterMirrorWarmupDefer(n){
    riverMirror.defer(n);
    canalMirror.defer(n);
  }

  yield { percent: 62, label: '芳草入园', detail: '正在栽植宫苑草木' };
  const wardVisibility = createWardVisibility(instancedGroup, farWardSilhouetteMeshes, garden.detailed);
  const turf=previewMode?null:gardenGrass(dynamicGroup,groundAt,palaces,eastVerge,songBuildingInstancer);
  // 冻结京都汴梁静态地标城垣组与全城里坊实例化组的世界矩阵，彻底消除每帧数千节点矩阵空转！
  root.updateWorldMatrix(true, true);
  freezeStaticSubtree(staticGroup, { freezeUpdate: true });
  freezeStaticSubtree(instancedGroup, { freezeUpdate: true });
  freezeStaticSubtree(garden.detailed, { freezeUpdate: true });
  // Gate leaves have their own controllers under root. Only the fixed
  // stone towers and inscriptions switch meshes here as the eye moves.
  freezeStaticSubtree(entrances.group, { freezeUpdate: true });
  root.matrixAutoUpdate = false;
  let wardCompacted = false;
  let lastShadowCamX = Infinity;
  let lastShadowCamZ = Infinity;
  let fxTick = 0;
  let fxDtAccum = 0;

  // 实时动态防穿模障碍查询（入夜闭合城门/宫门扉 + 巡幸御街的圣驾卤簿玉辇凤辇！）
  const isBlockedDynamic = (nx, nz, floorY, radius = 0.48) => {
    if (floorY < 16) {
      for(const gate of gateControllers){
        if(Math.abs(gate.gx-nx)>74||Math.abs(gate.gz-nz)>74)continue;
        if(gate.contacts.blocked(nx,nz,floorY,radius))return true;
      }
    }
    // 2) 白昼巡幸御街的大宋圣驾卤簿（避让官家玉辇与皇后凤辇，绝不穿模穿过仪仗！）
    const ip = imperialProcession?.state;
    if (ip?.active && floorY < 10.5) {
      if (Math.abs(nx) < 3.4 + radius && nz >= ip.z - 22.5 - radius && nz <= ip.z + 18.0 + radius) {
        return true;
      }
    }
    return false;
  };

  // 汴河/蔡河/金明池玩家泛舟 & 踏水凌波 16 点弯曲凯尔文 V 字水波尾迹更新器
  let blWakeDirX = 0;
  let blWakeDirZ = -1;
  let blWakeTimer = 0;
  let blWakeInit = false;
  const updateWaterWake = (dt, _time, wakeState = null) => {
    const uPos = waterMat.uniforms.uWakePos?.value;
    const uVel = waterMat.uniforms.uWakeVel?.value;
    const trail = waterMat.uniforms.uWakeTrail?.value;
    if (!uPos || !uVel || !trail) return;
    const active = Boolean(wakeState?.active);
    const speed = wakeState?.speed || 0;
    const boost = wakeState?.boost || 0;
    const strength = active ? THREE.MathUtils.clamp(wakeState.strength ?? 0.85, 0, 1.2) : 0;
    const bowX = wakeState?.x ?? uPos.x;
    const bowZ = wakeState?.z ?? uPos.z;
    const targetDx = wakeState?.dirX ?? blWakeDirX;
    const targetDz = wakeState?.dirZ ?? blWakeDirZ;
    const dBlend = dt > 0 ? (1 - Math.exp(-12 * dt)) : 1;
    blWakeDirX = THREE.MathUtils.lerp(blWakeDirX, targetDx, dBlend);
    blWakeDirZ = THREE.MathUtils.lerp(blWakeDirZ, targetDz, dBlend);
    const dLen = Math.hypot(blWakeDirX, blWakeDirZ) || 1;
    blWakeDirX /= dLen;
    blWakeDirZ /= dLen;

    const modeTag = wakeState?.mode === 'boat' ? 1 : (wakeState?.mode === 'waterwalk' ? 2 : 0);
    uPos.set(bowX, modeTag, bowZ, strength);
    uVel.set(blWakeDirX, blWakeDirZ, speed, boost);

    const activeMove = active ? strength * THREE.MathUtils.smoothstep(speed, 0.45, 3.2) : 0;
    const baseHalfW = wakeState?.halfWidth ?? (modeTag === 1 ? 0.72 : 0.36);
    const jumpDist = Math.hypot(bowX - trail[1].x, bowZ - trail[1].y);
    if (!blWakeInit || jumpDist > 32) {
      for (let k = 0; k < trail.length; k++) {
        trail[k].set(bowX - blWakeDirX * (k * 0.4), bowZ - blWakeDirZ * (k * 0.4), baseHalfW, 0);
      }
      blWakeInit = true;
    } else if (dt > 0) {
      blWakeTimer += dt;
      const expandRate = modeTag === 1
        ? (0.95 + Math.min(speed, 22) * 0.095)
        : (0.72 + Math.min(speed, 24) * 0.065);
      const decay = Math.exp(-dt * (active ? (modeTag === 1 ? 0.62 : 1.05) : 2.8));
      for (let k = 1; k < trail.length; k++) {
        trail[k].z = Math.min(9.5, trail[k].z + dt * expandRate);
        trail[k].w *= decay;
        if (trail[k].w < 0.002) trail[k].w = 0;
      }
      const spacing = THREE.MathUtils.clamp(0.95 + speed * 0.075, 0.95, 3.6);
      if (active && (jumpDist >= spacing || (blWakeTimer >= 0.07 && jumpDist >= 0.32))) {
        for (let k = trail.length - 1; k >= 2; k--) {
          trail[k].copy(trail[k - 1]);
        }
        trail[1].set(bowX, bowZ, baseHalfW, activeMove);
        blWakeTimer = 0;
      }
    }
    trail[0].set(bowX + blWakeDirX * 0.25, bowZ + blWakeDirZ * 0.25, baseHalfW * 0.72, activeMove);

    // 同步至御沟/宫池水面着色器
    const dPos = ditchWaterMat.uniforms.uWakePos?.value;
    const dVel = ditchWaterMat.uniforms.uWakeVel?.value;
    const dTrail = ditchWaterMat.uniforms.uWakeTrail?.value;
    if (dPos && dVel && dTrail) {
      dPos.copy(uPos);
      dVel.copy(uVel);
      for (let k = 0; k < trail.length; k++) dTrail[k].copy(trail[k]);
    }
  };

  // 实时主角与全城人物/舞姬/乐师/纤夫/马车碰撞分离（彻底消除主角穿人！）
  const _actorWorldTmp = new THREE.Vector3();
  const resolveHeroActorCollision = (x, y, z, heroRadius = 0.34) => {
    const res = livingCrowd.resolveHeroActorCollision
      ? livingCrowd.resolveHeroActorCollision(x, y, z, heroRadius)
      : { hit: false, x, z };
    let cx = res.x, cz = res.z, hit = res.hit;
    const pushCircle = (ox, oy, oz, otherR) => {
      if (Math.abs(oy - y) > 1.55) return;
      const minD = heroRadius + otherR;
      const dx = cx - ox, dz = cz - oz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minD * minD) return;
      hit = true;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (minD - d) + 0.008;
        cx += (dx / d) * push;
        cz += (dz / d) * push;
      } else {
        cx += minD;
      }
    };
    if(cx>1570&&cx<1754)packHorses?.collectActors({x:cx,z:cz,add:pushCircle});
    if (eastMarket?.root.visible && Math.abs(cz-612)<14) {
      for (const actor of eastMarket.actors) {
        actor.getWorldPosition(_actorWorldTmp);
        pushCircle(_actorWorldTmp.x, _actorWorldTmp.y, _actorWorldTmp.z, .30);
      }
    }
    for(const actor of courts.life?.actors??[]){
      const p=actor.position;
      pushCircle(p.x,p.y,p.z,.298);
    }
    for(const actor of palaceStaff?.actors??[]){
      const p=actor.position;
      pushCircle(p.x,p.y,p.z,actor.userData.sweep??.322);
      if(actor.userData.clearance){
        const c=Math.cos(actor.rotation.y),s=Math.sin(actor.rotation.y);
        for(const [u,v,r] of actor.userData.clearance){
          pushCircle(p.x+c*u+s*v,p.y,p.z-s*u+c*v,r);
        }
      }
      if(actor.userData.bearer){
        const yaw=actor.rotation.y;
        pushCircle(p.x+.421*Math.sin(yaw),p.y,p.z+.421*Math.cos(yaw),.347);
      }
    }
    for(const actor of ensemble?.actors??[]){
      const p=actor.position;
      pushCircle(p.x,p.y,p.z,.328);
    }
    for(const actor of theatres?.actors??[]){
      const p=actor.position;
      pushCircle(p.x,p.y,p.z,.328);
    }
    if(harbor?.root.visible){
      for(const actor of harbor.life.actors){
        actor.getWorldPosition(_actorWorldTmp);
        pushCircle(_actorWorldTmp.x,_actorWorldTmp.y,_actorWorldTmp.z,.302);
      }
    }
    // 2) 汴河东郊 16 名纤夫
    const pullers = atmosphereFX?.pullerSpecs;
    if (pullers && cx > 1150) {
      for (let i = 0; i < pullers.length; i++) {
        const ps = pullers[i];
        if(ps.active)pushCircle(ps.x,ps.y,ps.z,.36);
      }
    }
    return { hit, x: cx, z: cz };
  };

  const palaceStaff=previewMode?null:palaceService(dynamicGroup,palaces,surfaceYAt);
  let lastLanternNf = -1;
  const nearbyLights=previewMode?null:localLights(root,{openings:palaces.openings,streetLights:palaces.sources,lamps:[...quayLights,...citySpans.sources,...(rainbowFair?.sources??[]),...fairLights,...(crossing?.sources??[]),...(harbor?.sources??[])]});
  const update = (dt, time, nightFactor = 0, camPos = null, timeState = null, heroPos = null) => {
    const nf = THREE.MathUtils.clamp(nightFactor, 0, 1);
    waterMat.uniforms.uTime.value = time;
    waterMat.uniforms.uNightFactor.value = nf;
    ditchWaterMat.uniforms.uTime.value = time;
    ditchWaterMat.uniforms.uNightFactor.value = nf;
    if (Math.abs(nf - lastLanternNf) >= 0.002) {
      lastLanternNf = nf;
      for (const item of animatedLanternMaterials) {
        item.mat.emissiveIntensity = THREE.MathUtils.lerp(item.day, item.night, nf);
      }
    }

    const wind = getGlobalWindState();
    const wStr = wind.strength;
    palaces.sluice(camPos,nf,time,wind.rain??0);
    palaces.dyer?.update(time,camPos,wind);
    const waveHeave = 0.038 + wStr * 0.10;
    const wavePitch = 0.012 + wStr * 0.042;
    const waveRoll = 0.016 + wStr * 0.056;
    const nightBoatMul = THREE.MathUtils.lerp(1.0, 0.78, nf);
    const hasCam = camPos != null;
    const camX = hasCam ? camPos.x : 0;
    const camZ = hasCam ? camPos.z : 0;
    const BOAT_DRAW_R2 = (hasCam && (camPos.y ?? 20) < 38) ? (280 * 280) : (480 * 480);
    const BOAT_ANIM_R2 = 165 * 165;
    const BOAT_SHADOW_R2 = 92 * 92;

    for (const b of boats) {
      const bdxPre = hasCam ? (b.group.position.x - camX) : 0;
      const bdzPre = hasCam ? (b.group.position.z - camZ) : 0;
      const nearBoatAnim = !hasCam || (bdxPre * bdxPre + bdzPre * bdzPre <= BOAT_ANIM_R2);
      if (b.kind === 'bianRiver' || b.kind === 'wuzhangRiver' || b.kind === 'jinshuiRiver') {
        const sailSpeedMul = b.hasSail ? THREE.MathUtils.clamp(1.0 + b.dir * wind.dirX * wStr * 0.32, 0.78, 1.38) : 1.0;
        const effSpeed = b.speed * sailSpeedMul * nightBoatMul;
        b.x += b.dir * effSpeed * dt;
        const minX = b.kind === 'jinshuiRiver' ? -2150 : (b.kind === 'wuzhangRiver' ? -2150 : -2250);
        const maxX = b.kind === 'jinshuiRiver' ? -880 : (b.kind === 'wuzhangRiver' ? 820 : 2250);
        if (b.x > maxX) b.x = minX;
        if (b.x < minX) b.x = maxX;
        const fn = b.kind === 'bianRiver' ? groundAt.bianRiverCenterZ : (b.kind === 'wuzhangRiver' ? groundAt.wuzhangNorthCenterZ : groundAt.jinshuiWestCenterZ);
        const cz = fn(b.x);
        const slope = (fn(b.x + 2) - cz) * 0.5;
        b.group.position.set(b.x, 0.16 + Math.sin(time * (1.8 + wStr * 1.5) + b.phase) * waveHeave, cz + b.laneOff);
        b.group.rotation.y = (b.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) - Math.atan(slope);
        b.group.rotation.z = Math.sin(time * (1.6 + wStr * 1.3) + b.phase) * waveRoll;
        b.group.rotation.x = Math.cos(time * (1.3 + wStr * 1.2) + b.phase * 1.3) * wavePitch;
        b.group.userData.speed = effSpeed;
        b.group.userData.travel = (b.group.userData.travel ?? 0) + effSpeed * dt;
        // 《清明上河图》倒桅过桥：凡鼓帆漕船驶近任何跨河石桥或水门 34m 内，自动顺势放倒桅杆并收低帆桁，100% 严禁帆桅穿桥板！
        const sailRig = b.group.userData.sailRig;
        if (sailRig) {
          let foldTarget = 0;
          const bpx = b.group.position.x, bpz = b.group.position.z;
          for (let ci = 0; ci < sailArchCrossings.length; ci++) {
            const cr = sailArchCrossings[ci];
            if (Math.abs(bpz - cr.z) > cr.halfClearZ) continue;
            const adx = Math.abs(bpx - cr.x);
            const inner = cr.halfClearX + 4.0;
            const outer = inner + 24.0;
            if (adx < outer) {
              const t = adx <= inner ? 1.0 : (1.0 - (adx - inner) / 24.0);
              const smooth = t * t * (3 - 2 * t);
              if (smooth > foldTarget) foldTarget = smooth;
            }
          }
          sailRig.rotation.x = foldTarget * 1.38;
          if (sailRig.userData.yardPivot) {
            sailRig.userData.yardPivot.scale.y = 1.0 - foldTarget * 0.58;
          }
        }
        if (nearBoatAnim) b.group.userData.animate?.(time, camPos, wind);
      } else if (b.kind === 'caiRiverFull') {
        const effU = b.speed * nightBoatMul;
        b.u = (b.u + b.dir * effU * dt + 1.0) % 1.0;
        const [cx, cz] = sampleCaiBoatPose(b.u);
        const [nx, nz] = sampleCaiBoatPose((b.u + b.dir * 0.004 + 1.0) % 1.0);
        const dx = nx - cx, dz = nz - cz;
        const dLen = Math.hypot(dx, dz) || 1;
        const perpX = -dz / dLen, perpZ = dx / dLen;
        b.group.position.set(cx + perpX * b.laneOff, 0.16 + Math.sin(time * 1.8 + b.phase) * waveHeave, cz + perpZ * b.laneOff);
        b.group.rotation.y = Math.atan2(-dx, -dz);
        b.group.rotation.z = Math.sin(time * 1.5 + b.phase) * waveRoll;
        const estSpeed = effU * 3650;
        b.group.userData.speed = estSpeed;
        b.group.userData.travel = (b.group.userData.travel ?? 0) + estSpeed * dt;
        if (nearBoatAnim) b.group.userData.animate?.(time, camPos, wind);
      } else if (b.kind === 'heroRainbowBarge') {
        const swayX = Math.sin(time * 0.24) * 3.8;
        const bx = b.x + swayX;
        const bz = groundAt.bianRiverCenterZ(bx) + 1.2;
        const slope = (groundAt.bianRiverCenterZ(bx + 2) - groundAt.bianRiverCenterZ(bx)) * 0.5;
        b.group.position.set(bx, 0.18 + Math.sin(time * 1.6 + b.phase) * waveHeave, bz);
        b.group.rotation.y = -Math.PI * 0.5 - Math.atan(slope);
        b.group.rotation.z = Math.sin(time * 1.4) * waveRoll;
        b.group.userData.speed = b.speed ?? 1.25;
        b.group.userData.travel = (b.group.userData.travel ?? 0) + (b.speed ?? 1.25) * dt;
        if (nearBoatAnim) b.group.userData.animate?.(time, camPos, wind);
      } else if (b.kind === 'mooredCreek') {
        b.group.position.set(b.x, b.y + 0.04 + Math.sin(time * 1.6 + b.phase) * 0.03, b.z);
        b.group.rotation.z = Math.sin(time * 1.3 + b.phase) * 0.03;
        if(nearBoatAnim)b.tether?.();
      } else if (b.kind === 'lakeOrbit') {
        const effAngSpd = b.speed * (0.92 + wStr * 0.16) * nightBoatMul;
        b.angle += effAngSpd * dt;
        const nx = b.cx + Math.cos(b.angle) * b.rx;
        const nz = b.cz + Math.sin(b.angle) * b.rz;
        const vx = -Math.sin(b.angle) * b.rx * effAngSpd;
        const vz = Math.cos(b.angle) * b.rz * effAngSpd;
        const linSpd = Math.hypot(vx, vz);
        b.group.position.set(nx, 0.16 + Math.sin(time * (1.7 + wStr * 1.4) + b.angle) * (waveHeave * 0.85), nz);
        b.group.rotation.y = Math.atan2(-vx, -vz);
        b.group.rotation.z = Math.sin(time * (1.5 + wStr * 1.2) + b.angle) * (waveRoll * 0.85);
        b.group.rotation.x = Math.cos(time * (1.2 + wStr * 1.1) + b.angle) * (wavePitch * 0.85);
        b.group.userData.speed = linSpd;
        b.group.userData.travel = (b.group.userData.travel ?? 0) + linSpd * dt;
        if (nearBoatAnim) b.group.userData.animate?.(time, camPos, wind);
      }

      // 视距与阴影动态裁剪（620m 外远船不绘制，135m 外关闭船体阴影，实测省下 ~180万 无用三角面！）
      if (hasCam) {
        const bdx = b.group.position.x - camX;
        const bdz = b.group.position.z - camZ;
        const bd2 = bdx * bdx + bdz * bdz;
        b.group.visible = bd2 <= BOAT_DRAW_R2;
        const wantShadow = bd2 <= BOAT_SHADOW_R2;
        if (wantShadow !== b._shadowOn && b._shadowMeshes) {
          b._shadowOn = wantShadow;
          for (let si = 0; si < b._shadowMeshes.length; si++) b._shadowMeshes[si].castShadow = wantShadow;
        }
      } else {
        b.group.visible = true;
      }
    }

    wakeFleet(boats,camX,camZ);

    // 暮鼓闭门 / 晨钟启扉：所有宫门、外城 12 门（含瓮城重门）、内城 10 门与水门玄铁闸随昼夜平滑启闭！
    const nightCloseBlend = THREE.MathUtils.smoothstep(nf, 0.28, 0.72);
    for (let i = 0; i < gateControllers.length; i++) {
      const gc = gateControllers[i];
      const mainOpen = THREE.MathUtils.lerp(gc.dayOpen, gc.nightOpen, nightCloseBlend);
      const sideOpen = THREE.MathUtils.lerp(gc.daySideOpen, gc.nightSideOpen, nightCloseBlend);
      livingCrowd.updateGate(gc,mainOpen,sideOpen,heroPos);
    }

    imperialProcession.update(dt, time, nf, timeState, camPos);
    if (hasCam) {
      updateStatueVisibility(camX, camZ);
      const pdx = camX, pdz = camZ - imperialProcession.state.z;
      const distanceSq = pdx * pdx + pdz * pdz;
      // Keep the procession clock and street closures running off screen.
      // The guards span another 220 m of road on either side of the party.
      if ((camPos.y ?? 20) < 38 && distanceSq > 310 * 310) {
        imperialProcession.group.visible = false;
        if (distanceSq > 530 * 530) imperialProcession.cordonGroup.visible = false;
      }
      const nearProc = distanceSq <= 185 * 185;
      if (nearProc !== procShadowsOn) {
        procShadowsOn = nearProc;
        for (let i = 0; i < procShadowMeshes.length; i++) procShadowMeshes[i].castShadow = nearProc;
      }
      if (nearProc !== cordonShadowsOn) {
        cordonShadowsOn = nearProc;
        for (let i = 0; i < cordonShadowMeshes.length; i++) cordonShadowMeshes[i].castShadow = nearProc;
      }
      // 静态地标合批区块阴影按镜头 ±108m 动态开关（严合 96m 阴影视锥！）+ 小件装饰/动态地标人物群按视距裁剪
      if ((camX - lastShadowCamX) ** 2 + (camZ - lastShadowCamZ) ** 2 > 400) {
        lastShadowCamX = camX;
        lastShadowCamZ = camZ;
        const sMinX = camX - 108, sMaxX = camX + 108;
        const sMinZ = camZ - 108, sMaxZ = camZ + 108;
        for (let i = 0; i < mergedShadowChunks.length; i++) {
          const c = mergedShadowChunks[i];
          const hit = sMaxX >= c.minX && sMinX <= c.maxX && sMaxZ >= c.minZ && sMinZ <= c.maxZ;
          if (hit !== c.shadowOn) {
            c.shadowOn = hit;
            c.mesh.castShadow = hit;
          }
        }
        const isStreetCull = (camPos.y ?? 20) < 24;
        for (let i = 0; i < mergedDistanceChunks.length; i++) {
          const mc = mergedDistanceChunks[i];
          const dx = mc.cx - camX, dz = mc.cz - camZ;
          const lim = isStreetCull ? mc.streetMax : mc.aerialMax;
          mc.mesh.visible = (dx * dx + dz * dz) <= lim * lim;
        }
        for (let i = 0; i < smallStaticProps.length; i++) {
          const sp = smallStaticProps[i];
          const dx = sp.cx - camX, dz = sp.cz - camZ;
          sp.mesh.visible = (dx * dx + dz * dz) <= sp.maxR2;
        }
        for (let i = 0; i < dynamicLandmarkGroups.length; i++) {
          const dg = dynamicLandmarkGroups[i];
          const dx = dg.cx - camX, dz = dg.cz - camZ;
          const d2 = dx * dx + dz * dz;
          dg.obj.visible = d2 <= 230 * 230;
          const wantSh = d2 <= 95 * 95;
          if (wantSh !== dg.shOn) {
            dg.shOn = wantSh;
            for (let si = 0; si < dg.shMeshes.length; si++) dg.shMeshes[si].castShadow = wantSh;
          }
        }
      }
      // 里坊民居、古树、花草与远景万户剪影 LOD 紧凑切换（近距高精里坊 -> 远距低面数剪影渐隐入雾，绝不凭空消失露空地！）
      if (farWardSilhouetteMeshes) {
        // 入夜令远方万家灯火剪影在青黛屋檐下泛起克制的温暖微光（0.18，绝不过曝），白昼保持青瓦灰墙远景！
        farWardSilhouetteMeshes.wallMat.emissiveIntensity = nf > 0.25 ? THREE.MathUtils.lerp(0.0, 0.18, (nf - 0.25) / 0.75) : 0.0;
      }
    entrances.update(camPos,nf);
    palaces.update(camPos,nf,timeState?.hour??time/180);
    settlementLight?.update(camPos,nf);
    nearbyLights?.update(camPos,nf);
      wardTrim.update(nf);
      const marketHour=timeState?.hour??(nf>.5?21:10);
      wardVisibility.refresh(camPos,marketHour>=21||marketHour<5.5);
      wardCompacted = true;
    } else if (wardCompacted) {
      wardCompacted = false;
      wardVisibility.restore();
      lastShadowCamX = Infinity;
      lastShadowCamZ = Infinity;
      for (let i = 0; i < mergedShadowChunks.length; i++) {
        if (!mergedShadowChunks[i].shadowOn) {
          mergedShadowChunks[i].shadowOn = true;
          mergedShadowChunks[i].mesh.castShadow = true;
        }
      }
      for (let i = 0; i < mergedDistanceChunks.length; i++) {
        mergedDistanceChunks[i].mesh.visible = true;
      }
      for (let i = 0; i < smallStaticProps.length; i++) smallStaticProps[i].mesh.visible = true;
      for (let i = 0; i < dynamicLandmarkGroups.length; i++) {
        const dg = dynamicLandmarkGroups[i];
        dg.obj.visible = true;
        if (!dg.shOn) {
          dg.shOn = true;
          for (let si = 0; si < dg.shMeshes.length; si++) dg.shMeshes[si].castShadow = true;
        }
      }
    }
    livingCrowd.update(dt, time, nf, gateControllers, camPos, timeState, imperialProcession.state, heroPos);
    turf?.update(camPos,heroPos);
    eastMarket?.update(dt, time, timeState?.hour ?? (nf > .5 ? 21 : 10), camPos, heroPos, nf);
    streetLights?.update(time,nf,camPos);
    crossing?.update(time,nf,camPos);
    citySpans.update(time,nf,camPos);
    const marketHour=timeState?.hour??(nf>.5?21:10);
    rainbowFair?.update(time,nf,camPos,marketHour);
    for(const fair of streetFairs)fair.update(time,nf,camPos,marketHour);
    harbor?.update(time,nf,camPos,heroPos,timeState?.hour??(nf>.5?21:10));
    courts.life?.update(time,timeState?.hour??(nf>.5?21:10),camPos,heroPos);
    theatres?.update(time,timeState?.hour??(nf>.5?21:10),camPos,heroPos);
    palaceStaff?.update(time,marketHour,camPos,heroPos);
    ensemble?.update(time,marketHour,camPos);
    riverFestival?.update(time, nf, timeState?.hour ?? 21, camPos, getGlobalWindState().rain);
    packHorses?.update(camPos,time);
    atmosphereFX.haul?.update(time,marketHour,camPos,heroPos);
    atmosphereFX.flowers?.update(time,nf,camPos,getGlobalWindState().rain);
    songBuildingInstancer.update(camPos, {
      night: nf,
      isStreetLevel: hasCam ? (camPos.y ?? 20) < 24 : false,
      isFastFlight: false,
    });
    buildingShadows?.update(camPos);
    // 炊烟缓冲分帧更新，岸上的手、纤绳和船体则逐帧同步。
    fxTick++;
    fxDtAccum += dt;
    if (!hasCam || fxTick % 3 === 0 || fxTick <= 2) {
      atmosphereFX.update(fxDtAccum, time, nf, timeState?.hour, getGlobalWindState().rain);
      fxDtAccum = 0;
    }
  };

  const enterableHalls = [
    daXiangguoRef ? {
      id: 'bianliang-daxiangguosi-hall',
      name: '大相国寺 · 三进大雄宝殿',
      shortName: '大相国寺',
      seal: '皇家大刹',
      sealShort: '三进大殿',
      region: '州桥东 · 汴河北岸',
      desc: '北宋天下第一皇家大刹！三进宏阔殿宇皆可步入：穿堂「天王宝殿」-> 宏伟重檐「大雄宝殿」（横三世佛巨像）-> 后进「资圣藏经宝阁」（观音与满架龙藏经橱）。',
      doorPos: daXiangguoRef.mainDoorPos,
      labelPos: daXiangguoRef.mainLabelPos,
      arrivalPos: daXiangguoRef.arrivalPos,
      arrivalYaw: 0,
      haloRadius: 2.85,
    } : null,
    shangqingPalaceRef ? {
      id: 'bianliang-shangqing-palace',
      name: '上清宝箓宫 · 三进三清宝殿',
      shortName: '上清宝箓宫',
      seal: '玄门道宫',
      sealShort: '三进道宫',
      region: '艮岳西北 · 皇家道观',
      desc: '宋徽宗敕建皇家第一玄门大道观！三进碧瓦仙殿皆可步入：穿堂「灵官宝殿」-> 重檐「三清宝殿」（三清尊神、太极八卦玉地与七星长明灯）-> 后进「玉皇通明宝阁」。',
      doorPos: shangqingPalaceRef.mainDoorPos,
      labelPos: shangqingPalaceRef.mainLabelPos,
      arrivalPos: shangqingPalaceRef.arrivalPos,
      arrivalYaw: 0,
      haloRadius: 2.65,
    } : null,
    confuciusPlazaRef ? {
      id: 'bianliang-confucius-plaza',
      name: '汴梁太学 · 九十九米孔子圣像礼乐广场',
      shortName: '孔子圣像广场',
      seal: '万世师表',
      sealShort: '99米圣像',
      region: '龙津桥南 · 太学礼乐大广场',
      desc: '北宋东京南城宏阔礼乐广场！九重须弥汉白玉圣坛上巍然耸立 99 米至圣先师孔子行教巨像，前设「萬世師表」冲天石牌坊、青铜礼鼎与华表银杏林。',
      doorPos: confuciusPlazaRef.doorPos,
      labelPos: confuciusPlazaRef.labelPos,
      arrivalPos: confuciusPlazaRef.arrivalPos,
      arrivalYaw: 0,
      haloRadius: 3.4,
    } : null,
    computeConfucianTempleEnterableEntry({
      id: 'bianliang-taixue-dacheng',
      name: '汴梁太学 · 国子监大成宝殿',
      shortName: '太学大成殿',
      region: '龙津桥南 · 御街东太学',
      desc: '北宋最高学府国子监文庙重檐大成宝殿，步入敞门可瞻仰至圣先师孔子与复圣颜子、宗圣曾子、述圣子思、亚圣孟子四配圣像及大晟雅乐编钟编磬。',
      wenmiao: taixueWenmiaoRef,
    }),
    {
      id: 'bianliang-fanlou-hall',
      name: '樊楼 · 正殿大堂',
      shortName: '樊楼正殿',
      seal: '室内精装',
      sealShort: '可步入',
      region: '东华门外 · 景明坊',
      desc: '北宋天下第一茶酒雅楼，大敞五米朱漆雕花隔扇门，内设雅座茶案、酒肆账房、山水挂画、暖纱宫灯与饮宴宾客。',
      doorPos: [335, BIANLIANG_SPEC.cityGroundY + fanlouPlinthH, -155.1],
      labelPos: [335, BIANLIANG_SPEC.cityGroundY + 26.8, -165],
      arrivalPos: [335, BIANLIANG_SPEC.cityGroundY + 0.22, -146.5],
      arrivalYaw: 0,
      haloRadius: 2.55,
    },
    computeYamenEnterableEntry({
      id: 'bianliang-kaifengfu-hall',
      name: '开封府署 · 明镜高悬正堂',
      shortName: '开封府正堂',
      region: '州桥西 · 浚仪桥北',
      desc: '由府门穿过仪门，拾阶入堂，匾题「明镜高悬」。书吏两侧分坐，案上摊开汴河堤岸簿，东西两厢与后库也可步入。',
      yamen: kaifengYamenRef,
    }),
    {
      id: 'bianliang-jiaofangsi-liyuan-hall',
      name: '大宋教坊司 · 宣徽梨園正殿',
      shortName: '梨園正殿',
      seal: '皇家乐府',
      sealShort: '可步入',
      region: '东华门外 · 教坊司北轴',
      desc: '循着池畔的笛声，踏过水榭，两侧琴声渐近。重帘下，三人舒袖，双琴与钟磬隔水相答。入席的老客还记得这支曲子的名字。',
      doorPos: [335, BIANLIANG_SPEC.cityGroundY + 2.40, -29.0],
      labelPos: [335, BIANLIANG_SPEC.cityGroundY + 18.8, -38.5],
      arrivalPos: [335, BIANLIANG_SPEC.cityGroundY + 0.34, -17.0],
      arrivalYaw: 0,
      haloRadius: 2.85,
    },
    {
      id: 'bianliang-jiaofangsi-court',
      name: '大宋教坊司 · 梨园霓裳露台',
      shortName: '大宋教坊司',
      seal: '入苑赏舞',
      sealShort: '入苑赏舞',
      region: '东华门外 · 樊楼之南',
      desc: '宣徽院教坊司开放乐舞大院，步入彩门牌楼即可近赏莲池水榭八角霓裳露台上的舞姬与四部乐工、东西双层敞轩听曲重廊及北轴可步入梨园正殿。',
      doorPos: [335, BIANLIANG_SPEC.cityGroundY + 0.20, 34.5],
      labelPos: [335, BIANLIANG_SPEC.cityGroundY + 16.2, 34.5],
      arrivalPos: [335, BIANLIANG_SPEC.cityGroundY + 0.22, 42.2],
      arrivalYaw: 0,
      haloRadius: 2.65,
    },
  ].filter(Boolean);

  return {
    root,
    groundAt,
    skyUniforms:waterMat.uniforms,
    sampleSurfaceProfile,
    surfaceYAt,
    solidGrounder,
    courts,
    lots,
    theatres,
    ensemble,palaceStaff,
    eastVerge,
    templeFair,wineFair,panFair,playhouseFairs,
    vendors:livingCrowd.vendors,
    fieldCrew:livingCrowd.fieldCrew,
    mounted:livingCrowd.mounted,
    wetland:livingCrowd.wetland,
    gardenAnimals:livingCrowd.gardenAnimals,sika:livingCrowd.sika,pheasants:livingCrowd.pheasants,
    oxHerd:livingCrowd.oxHerd,oxList:livingCrowd.oxList,
    stables:livingCrowd.stables,stableList:livingCrowd.stableList,packHorses,
    koiEntries:livingCrowd.koiEntries,
    waterGuard:livingCrowd.waterGuard,
    isWalkWaterAt,
    walkWaterYAt,
    isBlockedDynamic,
    resolveHeroActorCollision,
    colliders,
    buildings,
    groundChecks,
    roads,
    boats,
    gateControllers,
    entrances,
    wallSegRecords,
    palaces,
    streetLights,
    riverLights:atmosphereFX.flowers,
    haul:atmosphereFX.haul,
    imperialProcession,
    trafficGraph: livingCrowd.trafficGraph ?? null,
    eastMarket,
    harbor,
    roadCorridorGuard,
    songBuildingInstancer,
    enterableHalls,
    taixueWenmiao: taixueWenmiaoRef,
    confuciusPlaza: confuciusPlazaRef,
    returnPortal: BIANLIANG_SPEC.returnPortal,
    syncAtmosphere,
    setWaterMirrorWarmupDefer,
    riverMirror,canalMirror,
    updateWaterWake,
    update,
    spec: BIANLIANG_SPEC,
    stats: {
      wardBlockCount,
      gardenTrees: garden.counts,
      urbanHouseCount,
      totalBuildings: buildings.length,
      colliderCount: colliders.length,
      mergedMeshes,
      instancedDrawCalls,
      lotusCount: lotusDrifts.padCount + lotusDrifts.bloomCount,
      canalStats,
      livingCrowd: livingCrowd.stats,
      atmosphereFX: atmosphereFX.stats,
      sculptedBuildings: {
        placedCount: sculptedBuildingPlacements.length,
        distinctTypes: songBuildingInstancer.distinctIds.length,
        distinctIds: songBuildingInstancer.distinctIds,
      },
      jiaofangsi: { x: 335, z: -10, dancers: jiaofangDancers.length, musicians: jiaofangMusicians.length },
    },
  };
}

