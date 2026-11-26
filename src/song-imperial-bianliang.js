import * as THREE from 'three/webgpu';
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
  buildSongPleasurePavilion,
  buildSongWasheTheater,
  buildUrbanAristocratMansion,
} from './song-city-landmarks.js';
import { createOctagonalCurvedRoofGeometry } from './song-pagoda.js';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';
import { createBoatMaterials, createBoat } from './boat.js';
import { createBoatSailTSLMaterial } from './tsl/terrain-foliage-node.js';
import { createBianliangLivingCrowd } from './bianliang-living-crowd.js';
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
  getRealisticSurfaceTextures,
  createRealisticSongWaterMaterial,
  buildRealisticSongTreeGroup,
  createImperialLotusDrifts,
} from './bianliang-realism-kit.js';
import { getGlobalWindState } from './wind-field.js';
import { SONG_BUILDING_BY_ID, createSongBuildingInstancer } from './song-building-assets.js';
import { freezeStaticSubtree } from './world/world-terrain-merge.js';
import {
  createSeededRng,
  consolidateGroupByMaterial,
  bakePrototypeParts,
  createLightweightSongRoofGeo,
  createBianliangBuildPrimitives,
} from './bianliang/bianliang-static-merge.js';
import { buildBianliangWallsAndGates } from './bianliang/bianliang-gates-walls.js';
import { buildBianliangPalaceAndGardens } from './bianliang/bianliang-palace-gardens.js';
import { buildBianliangLandmarks } from './bianliang/bianliang-landmarks.js';
import { buildBianliangWardsAndStreet } from './bianliang/bianliang-wards-and-street.js';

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

export function createImperialBianliangWorld(scene, { previewMode = false, planarReflection = false } = {}) {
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
  const realTex = getRealisticSurfaceTextures();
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
  const songPalaceWallBrick = new THREE.MeshStandardMaterial({
    color: 0xb7b1a3,
    roughness: 0.85,
    map: wallKitMats.countyBrick?.map ?? archTex.ashlarMap,
    bumpMap: wallKitMats.countyBrick?.bumpMap ?? archTex.ashlarBump,
    bumpScale: 0.065,
  });
  const songPalaceWallBrickDark = new THREE.MeshStandardMaterial({
    color: 0x9b9588,
    roughness: 0.88,
    map: wallKitMats.countyBrick?.map ?? archTex.ashlarMap,
    bumpMap: wallKitMats.countyBrick?.bumpMap ?? archTex.ashlarBump,
    bumpScale: 0.072,
  });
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
  const songStonePave = new THREE.MeshStandardMaterial({
    color: 0xbcb7a8,
    roughness: 0.85,
    map: archTex.ashlarMap,
    bumpMap: archTex.ashlarBump,
    bumpScale: 0.010,
  });
  const songRoadFlagstone = new THREE.MeshStandardMaterial({
    color: 0xb7b0a0,
    roughness: 0.85,
    map: realTex.flagstoneMap,
    bumpMap: realTex.flagstoneBump,
    bumpScale: 0.018,
  });
  const songYuDaoStone = new THREE.MeshStandardMaterial({
    color: 0xded8c8,
    roughness: 0.74,
    map: archTex.ashlarMap,
    bumpMap: archTex.ashlarBump,
    bumpScale: 0.008,
  });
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

  // ⑤ 开宝寺十三层「褐紫铁色琉璃铁塔」正统北宋琉璃砖材质（《天下第一塔》远望如铁，实为褐紫铁色釉面琉璃砖！）
  const ironPagodaGlaze = new THREE.MeshStandardMaterial({
    color: 0x5d372b,
    roughness: 0.34,
    metalness: 0.22,
    map: wallKitMats.countyBrick?.map ?? archTex.ashlarMap,
    bumpMap: wallKitMats.countyBrick?.bumpMap ?? archTex.ashlarBump,
    bumpScale: 0.055,
  });
  const ironPagodaTrim = new THREE.MeshStandardMaterial({
    color: 0x4b2b20,
    roughness: 0.38,
    metalness: 0.18,
    map: archTex.woodGrainMap,
    bumpMap: archTex.woodGrainBump,
    bumpScale: 0.025,
  });
  const ironPagodaRoof = new THREE.MeshStandardMaterial({
    color: 0x3b221a,
    roughness: 0.30,
    metalness: 0.22,
    map: archTex.tileMap,
    bumpMap: archTex.tileBump,
    bumpScale: 0.036,
    side: THREE.DoubleSide,
  });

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
    addSongBronzeCauldron,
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
    reflectionScale: 0.28,
  });
  const ditchWaterMat = createRealisticSongWaterMaterial({ polygonOffset: false, usePlanarReflection: false });
  {
    const terrainSize = 5600;
    const segs = Math.min(380, groundAt.terrainSegs ?? 380);
    const geo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const posAttr = geo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const cCityStone = new THREE.Color(0x918c7d);
    const cPalace = new THREE.Color(0xc5bea9);
    const cPlainGrass = new THREE.Color(0x5b7f50);
    const cFieldGold = new THREE.Color(0xa6a352);
    const cHillJade = new THREE.Color(0x315f4d);
    const cRockShale = new THREE.Color(0x767262);
    const cLoessWarm = new THREE.Color(0x9b8c66);
    const cRiverBed = new THREE.Color(0x1b3c40);
    const tmpC = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      let y = groundAt(x, z);
      // 严防地形网格斜切汴河/蔡河/五丈河/金水河青石驳岸时在河面伸出灰三角土坡穿模：
      // 在全线装配青石驳岸与石砌堤路的河段内，将仅用于渲染的地形顶点略向岸内退挖 8.2m（由上方 12.6m 青石堤路无缝覆盖，物理 groundAt 不变！）
      if (y > 0.2 && Math.abs(x) <= 1880 && z >= -1840 && z <= 2060) {
        const nearWalledRiver = (x >= -1850 && x <= 1950 && groundAt.isInBianRiver(x, z, 8.2))
          || (z >= 835 && z <= 2050 && !(Math.abs(x) < 34 && Math.abs(z - 860) < 28) && groundAt.isInCaiRiver(x, z, 8.2))
          || (x >= -1840 && x <= 1910 && z <= -780 && groundAt.isInWuzhangRiver(x, z, 8.2))
          || (x >= -1840 && x <= -876 && groundAt.isInJinshuiRiver(x, z, 8.2));
        if (nearWalledRiver) y = -2.8;
      }
      posAttr.setY(i, y);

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
        const slopeEst = Math.abs(groundAt(x + 14, z) - y) + Math.abs(groundAt(x, z + 14) - y);
        const rockBand = THREE.MathUtils.smoothstep(slopeEst, 3.2, 8.8) * hT;
        tmpC.copy(cPlainGrass).lerp(cFieldGold, THREE.MathUtils.clamp((fNoise + 0.35) * 0.45, 0, 0.55) * (1 - hT));
        tmpC.lerp(cLoessWarm, THREE.MathUtils.smoothstep(y, 4, 24) * (1 - hT) * 0.32);
        tmpC.lerp(cHillJade, hT * 0.85);
        tmpC.lerp(cRockShale, rockBand * 0.62);
        if (dist > 2350) tmpC.lerp(cHillJade, 0.30);
      }
      colors[i * 3] = tmpC.r;
      colors[i * 3 + 1] = tmpC.g;
      colors[i * 3 + 2] = tmpC.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrainMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: realTex.terrainMap,
      bumpMap: realTex.terrainBump,
      bumpScale: 0.42,
      roughness: 0.92,
      metalness: 0.02,
    }));
    terrainMesh.receiveShadow = true;
    terrainMesh.userData.noConsolidate = true;
    terrainMesh.name = 'bianliang-terrain';
    root.add(terrainMesh);

    colliders.push({
      type: 'heightfield',
      min: [-2800, -14, -2800],
      max: [2800, 260, 2800],
      // 同步实际渲染的 10m 三角地形网格 meshGroundAt 与解析高程，彻底杜绝低空御剑钻入河岸/湖岸绿坡与繁台！
      heightAt: (x, z) => (groundAt.meshGroundAt ? Math.max(groundAt.meshGroundAt(x, z), groundAt(x, z)) : groundAt(x, z)),
    });

    const waterGeo = new THREE.PlaneGeometry(5640, 5640, 1, 1);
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
  const yujieSpans = [[152, 430], [490, 836], [884, 1516]];
  for (const [zA, zB] of yujieSpans) {
    const zm = (zA + zB) * 0.5, zLen = zB - zA;
    addBox(staticGroup, [17.4, 0.28, zLen], [0, 2.74, zm], songYuDaoStone, null, 6.4);
    roads.push({ samples: [[0, 2.88, zA], [0, 2.88, zB]], width: 17.4 });
    for (const sx of [-1, 1]) {
      addRoadRibbon([sx * 21.6, zA], [sx * 21.6, zB], 16.0, songRoadFlagstone, 0.088);
    }
  }
  // 宣德门前「准 T 字形宫廷广场」全石铺装（x ∈ [-210, +210], z ∈ [150, 212]）
  for (const sx of [-1, 1]) {
    addBox(staticGroup, [160.0, 0.18, 56.0], [sx * 108.0, 2.66, 178.0], songStonePave, null, 6.0);
  }
  addDryRoadRibbon([0, 1524], [0, 1760], 44.0, songRoadFlagstone, 0.088);

  // ★ 莲荷双御沟 + 红漆杈子 + 青灰瓦「御廊」+ 黑漆杈子（完整还原星球研究所《御街示意》！）
  const ditchBedMat = new THREE.MeshStandardMaterial({ color: 0x103338, roughness: 0.92 });
  {
    const crossBridgeSpecs = [[199, 40.0], [412, 20.0], [520, 20.0], [1140, 18.0]];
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
    for (const [z0, z1] of yujieSpans) {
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
        // 汉白玉沟帮与红漆杈子在四座跨沟御桥（宣德门广场/州桥北/州桥南/南横街）口精准断开，彻底杜绝横向车马行人穿栏杆穿模！
        for (const [ra, rb] of railPieces) {
          const rm = (ra + rb) * 0.5, rLen = rb - ra;
          addBox(staticGroup, [0.46, 0.64, rLen], [dx - 2.22, 2.94, rm], km.marbleLight, null, 4.0);
          addBox(staticGroup, [0.46, 0.64, rLen], [dx + 2.22, 2.94, rm], km.marbleLight, null, 4.0);
          addBox(staticGroup, [0.14, 0.16, rLen], [sx * 8.92, 3.52, rm], songPalaceTimber);
          addBox(staticGroup, [0.10, 0.12, rLen], [sx * 8.92, 3.24, rm], songPalaceTimber);
          // 双御沟两侧汉白玉沟帮与红漆杈子实体防穿模碰撞体（两侧护栏挡步防车马坠沟，腾空御沟水面可轻功飞跃跨沟或踏水戏莲！）
          const innerTopY = 3.56;
          const outerTopY = 3.28;
          colliders.push({ type: 'box', min: [dx - 2.42, 1.5, ra], max: [dx - 1.98, sx > 0 ? innerTopY : outerTopY, rb] });
          colliders.push({ type: 'box', min: [dx + 1.98, 1.5, ra], max: [dx + 2.42, sx < 0 ? innerTopY : outerTopY, rb] });
        }
      }
    }
    // 双御沟北端起水口（宣德门广场 z=152）加筑汉白玉券拱暗渠涵洞与铁栅，绝不生硬平截断于砖面！
    for (const sx of [-1, 1]) {
      const dx = sx * 11.2;
      addBox(staticGroup, [5.1, 1.38, 0.92], [dx, 3.22, 151.6], km.marbleLight, null, 3.0);
      addBox(staticGroup, [5.4, 0.24, 1.12], [dx, 3.98, 151.6], songYuDaoStone, null, 3.0);
      addBox(staticGroup, [3.1, 0.72, 0.56], [dx, 2.94, 152.0], km.ashlarDark);
      for (const bxOff of [-1.0, -0.5, 0, 0.5, 1.0]) {
        addCyl(staticGroup, 0.036, 0.036, 0.74, [dx + bxOff, 2.96, 152.08], km.cypressDark, 5);
      }
    }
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
      addBox(staticGroup, [27.8, 0.22, cw], [0, 3.16, cz], songYuDaoStone, null, 4.4);
      for (const sx of [-1, 1]) {
        // 引桥坡道自御沟外帮 (|x|=13.65, y=3.27) 平顺落至御街地面 (|x|=15.40, y=2.74)，
        // 严密让出 x=±15.8 南北向车马主干道，彻底杜绝直行马车撞坡阶穿模！
        addBox(staticGroup, [1.80, 0.16, cw], [sx * 14.52, 2.925, cz], songYuDaoStone, [0, 0, -sx * 0.29], 3.2);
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

  // ★ (c) 四河贯都全线青石驳岸（汴河 + 蔡河 + 五丈河 + 金水河，自动于水系交汇口敞开！）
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
        addBox(staticGroup, [segLen + 0.8, 4.6, 3.2], [wx, 0.55, wz], km.ashlarDark, [0, yaw, 0], 4.0);
        addBox(staticGroup, [segLen + 0.85, 0.34, 3.5], [wx, 2.82, wz], km.marbleWarm, [0, yaw, 0], 4.0);
        // 紧贴驳岸内侧铺设 12.6m 宽宋式青石纤道堤路（顶面 y=2.615 顺平覆土且稳低于横穿官道 >=5.5cm，零路口闪烁！）
        const apA = cA + side * (hwA + 7.8), apB = cB + side * (hwB + 7.8);
        const apm = (apA + apB) * 0.5;
        const apX = alongX ? m : apm, apZ = alongX ? apm : m;
        if (!groundAt.isWater(apX, apZ, 0.4) && !groundAt.isInUrbanCreek(apX, apZ, 0.4)) {
          addBox(staticGroup, [segLen + 1.8, 0.36, 12.6], [apX, 2.435, apZ], songStonePave, [0, yaw, 0], 6.0);
        }
      }
    }
  };
  // ① 汴河全线驳岸
  addSplineEmbankment({
    u0: -1860, u1: 1960, segs: 152,
    halfWAt: groundAt.bianRiverHalfWAt, centerAt: groundAt.bianRiverCenterZ, alongX: true,
    skipFn: (x, z) => groundAt.isInOuterMoat(x, z, 2) || groundAt.isInJinshuiRiver(x, z, 0) || groundAt.isInJinmingLake(x, z, 0) || groundAt.isInUrbanCreek(x, z, 0),
  });
  // ② 蔡河全线驳岸（西南广利水门 -> 龙津桥 -> 东南普济水门！）
  addSplineEmbankment({
    u0: -475, u1: 485, segs: 40, halfWAt: () => 17.5, centerAt: () => 860, alongX: true,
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
    u0: -1850, u1: 840, segs: 96, halfWAt: () => 17.5, centerAt: groundAt.wuzhangNorthCenterZ, alongX: true,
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
      isMarble = false, footbridges = [], capStart = false, capEnd = false,
    }) => {
      const alongZ = Math.abs(z1 - z0) >= Math.abs(x1 - x0);
      const len = Math.hypot(x1 - x0, z1 - z0);
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
      const hw = width * 0.5;
      const bankMat = isMarble ? km.marbleLight : km.ashlarDark;
      const capMat = isMarble ? songYuDaoStone : km.marbleWarm;
      const segs = Math.max(4, Math.ceil(len / 24));
      if (alongZ) {
        addBox(staticGroup, [width + 0.2, 0.14, len], [mx, baseY - 0.11, mz], ditchBedMat);
        const wGeo = new THREE.PlaneGeometry(width, len, 1, segs);
        wGeo.rotateX(-Math.PI / 2);
        const wMesh = new THREE.Mesh(wGeo, ditchWaterMat);
        wMesh.position.set(mx, waterY, mz);
        wMesh.userData.noConsolidate = true;
        root.add(wMesh);
        for (const s of [-1, 1]) {
          addBox(staticGroup, [0.95, 0.72, len], [mx + s * (hw + 0.45), baseY + 0.24, mz], bankMat, null, 4.0);
          addBox(staticGroup, [1.10, 0.18, len], [mx + s * (hw + 0.45), baseY + 0.64, mz], capMat, null, 4.0);
        }
        if (capStart) addCanalCulvertCap(mx, z0, width, baseY, true, z1 >= z0 ? -1 : 1, bankMat, capMat);
        if (capEnd) addCanalCulvertCap(mx, z1, width, baseY, true, z1 >= z0 ? 1 : -1, bankMat, capMat);
      } else {
        addBox(staticGroup, [len, 0.14, width + 0.2], [mx, baseY - 0.11, mz], ditchBedMat);
        const wGeo = new THREE.PlaneGeometry(len, width, segs, 1);
        wGeo.rotateX(-Math.PI / 2);
        const wMesh = new THREE.Mesh(wGeo, ditchWaterMat);
        wMesh.position.set(mx, waterY, mz);
        wMesh.userData.noConsolidate = true;
        root.add(wMesh);
        for (const s of [-1, 1]) {
          addBox(staticGroup, [len, 0.72, 0.95], [mx, baseY + 0.24, mz + s * (hw + 0.45)], bankMat, null, 4.0);
          addBox(staticGroup, [len, 0.18, 1.10], [mx, baseY + 0.64, mz + s * (hw + 0.45)], capMat, null, 4.0);
        }
        if (capStart) addCanalCulvertCap(x0, mz, width, baseY, false, x1 >= x0 ? -1 : 1, bankMat, capMat);
        if (capEnd) addCanalCulvertCap(x1, mz, width, baseY, false, x1 >= x0 ? 1 : -1, bankMat, capMat);
      }
      // 小石拱人行桥 + 水岸青石洗衣/泊船「水埠头」台阶！
      for (const fbPos of footbridges) {
        const bx = alongZ ? mx : fbPos;
        const bz = alongZ ? fbPos : mz;
        const bSpan = width + 5.0;
        const bW = isMarble ? 8.2 : 4.8;
        const fg = new THREE.Group();
        fg.position.set(bx, baseY + 0.2, bz);
        if (!alongZ) fg.rotation.y = Math.PI * 0.5;
        staticGroup.add(fg);
        for (let si = 0; si < 7; si++) {
          const t0 = si / 7, t1 = (si + 1) / 7, tm = (t0 + t1) * 0.5;
          const xA = -bSpan * 0.5 + t0 * bSpan, xB = -bSpan * 0.5 + t1 * bSpan;
          const yA = Math.sin(t0 * Math.PI) * (isMarble ? 1.85 : 1.45);
          const yB = Math.sin(t1 * Math.PI) * (isMarble ? 1.85 : 1.45);
          const segL = Math.hypot(xB - xA, yB - yA);
          const ang = Math.atan2(yB - yA, xB - xA);
          addBox(fg, [segL + 0.1, 0.34, bW], [(xA + xB) * 0.5, (yA + yB) * 0.5 + 0.24, 0], songYuDaoStone, [0, 0, ang], 3.0);
          for (const rs of [-1, 1]) {
            addBox(fg, [segL + 0.08, 0.72, 0.22], [(xA + xB) * 0.5, (yA + yB) * 0.5 + 0.74, rs * (bW * 0.5 - 0.16)], km.marbleLight, [0, 0, ang]);
          }
        }
      }
    };

    // ① 东内城「青楼水巷 / 桑家瓦子小河」(x = +530, z ∈ [-64..+512]，北端暗渠石涵洞引水、南端直通汴河！)
    addArchitecturalCanal({ x0: 530, z0: -64, x1: 530, z1: 512, width: 10.6, waterY: 2.94, footbridges: [42, 110, 295, 472], capStart: true });
    // ② 西内城「州桥西市染坊小河」(x = -560, z ∈ [+10..+368]，北端暗渠石涵洞引水、南端直通汴河！)
    addArchitecturalCanal({ x0: -560, z0: 10, x1: -560, z1: 368, width: 10.2, waterY: 2.94, footbridges: [85, 290], capStart: true });
    // ③ 南外城「蔡河北岸花柳小河」(z = +985，东西两翼皆筑券拱水闸涵洞贯通御街与蔡河！)
    addArchitecturalCanal({ x0: -492, z0: 985, x1: -44, z1: 985, width: 10.2, waterY: 2.94, footbridges: [-310, -160], capStart: true, capEnd: true });
    addArchitecturalCanal({ x0: 44, z0: 985, x1: 500, z1: 985, width: 10.2, waterY: 2.94, footbridges: [165, 325], capStart: true, capEnd: true });
    // ④ 皇城大内「内金水河」（北端自后苑瑶池出水涵洞引流至 (-214, +112) 转折向东、东端入暗渠涵洞归东水门！）
    addArchitecturalCanal({
      x0: -214, z0: -445, x1: -214, z1: 115.6, width: 7.2, waterY: 3.68, baseY: BIANLIANG_SPEC.palaceGroundY,
      isMarble: true, footbridges: [-310, -162, -90, -18, 58], capStart: true,
    });
    addArchitecturalCanal({
      x0: -217.6, z0: 112, x1: 185, z1: 112, width: 7.4, waterY: 3.68, baseY: BIANLIANG_SPEC.palaceGroundY,
      isMarble: true, footbridges: [-150, -48, 0, 48, 150], capEnd: true,
    });
  }


  const blCtx = {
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
    ironPagodaGlaze,
    ironPagodaTrim,
    ironPagodaRoof,
    nightLanternRed,
    nightLanternGold,
    nightWindowGlow,
    mats,
    addBox,
    addCyl,
    addBeam,
    addMountedLantern,
    addSongBronzeCauldron,
    roofBuilder,
    addOrganicSongTree,
    pineBuilder,
    majorAvenuesX,
    majorAvenuesZ,
    ditchWaterMat,
    ditchBedMat,
  };

  // 3. 考古级三重城郭建造器（外城 / 内城 / 宫城）
  const { plaqueTextures, makePlaqueMat, buildCityGate } = buildBianliangWallsAndGates(blCtx);
  Object.assign(blCtx, { plaqueTextures, makePlaqueMat, buildCityGate });

  // 4 & 5. 北宋大内宫殿群 + 三大皇家盛景园林（后苑 / 延福宫 / 景龙门复道 / 艮岳）
  const {
    buildSongImperialHall,
    addFloweringBlossomTree,
    addGardenLanternPost,
    addSongGardenPavilion,
    shangqingPalaceRef,
  } = buildBianliangPalaceAndGardens(blCtx);
  Object.assign(blCtx, { buildSongImperialHall, addFloweringBlossomTree, addGardenLanternPost, addSongGardenPavilion });


  // =========================================================================
  // 6. 54 座跨水名桥建造器（特设《清明上河图》「编木无柱大虹桥」带桥面彩伞商摊、乌头华表与桥下倒桅大漕船！）
  // =========================================================================
  function buildBianliangBridge({ bx, bz, span, width, archRise, alongZ = true, style = 'zhouqiao', heroRainbow = false }) {
    const baseY = BIANLIANG_SPEC.cityGroundY + 0.14;
    const isRainbow = style === 'rainbow';
    const g = new THREE.Group();
    g.position.set(bx, 0, bz);
    if (!alongZ) g.rotation.y = Math.PI * 0.5;
    staticGroup.add(g);

    const deckMat = isRainbow ? km.cedarWarm : songYuDaoStone;
    const railMat = isRainbow ? songRainbowTimber : km.marbleLight;
    const segs = heroRainbow ? 18 : 14;
    const samples = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = -span * 0.5 + t * span;
      const y = baseY + Math.sin(t * Math.PI) * archRise;
      samples.push([z, y]);
    }

    if (isRainbow) {
      // 《清明上河图》正宗「编木无柱大虹桥」：绝不设河心桥墩！由朱赭巨木折线纵横编织成七道大木拱肋凌空飞跨汴河！
      for (const sx of [-1, 1]) {
        addBatteredBrickBlock(g, [width + 3.4, 7.6, 11.2], [0, 0.2, sx * (span * 0.48)], km.ashlarDark, { batterRatio: 0.90, uvTileMeters: 3.0 });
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
      // 虹桥两端四根标志性高耸朱漆「乌头表柱」+ 宫灯！
      for (const endSign of [-1, 1]) {
        const pz = endSign * (span * 0.47);
        for (const sx of [-1, 1]) {
          const px = sx * (width * 0.48);
          addBox(g, [1.4, 1.1, 1.4], [px, baseY + 0.55, pz], km.marbleLight);
          addCyl(g, 0.30, 0.36, heroRainbow ? 9.6 : 7.4, [px, baseY + (heroRainbow ? 4.8 : 3.6), pz], songRainbowTimber, 8);
          addBox(g, [0.95, 0.95, 0.95], [px, baseY + (heroRainbow ? 9.7 : 7.3), pz], km.cypressDark);
          addMountedLantern(g, { x: px - sx * 0.78, topY: baseY + (heroRainbow ? 8.8 : 6.8), z: pz, mat: nightLanternRed, radius: 0.45, height: 0.86, cordLen: 0.30, armFrom: [px, baseY + (heroRainbow ? 8.8 : 6.8), pz] });
        }
      }
      // ★ 《清明上河图》经典大虹桥灵魂细节：桥面东西两侧鳞次栉比的彩伞摊贩与竹席食摊！
      if (heroRainbow) {
        const umbMats = [songBannerRed, songBannerOchre, songBannerCyan, songStrawAwning];
        for (let si = 2; si <= segs - 2; si += 2) {
          const [sz, sy] = samples[si];
          const [szN, syN] = samples[Math.min(segs, si + 1)];
          const pitch = -Math.atan2(syN - sy, szN - sz);
          for (const sx of [-1, 1]) {
            const ux = sx * (width * 0.5 - 2.35);
            const uMat = umbMats[(si + (sx > 0 ? 1 : 0)) % umbMats.length];
            // 摊案木桌 + 瓷罐/货筐
            addBox(g, [1.5, 0.82, 2.8], [ux, sy + 0.46, sz], km.cedarWarm, [pitch, 0, 0]);
            addBox(g, [0.65, 0.45, 0.65], [ux - sx * 0.15, sy + 1.05, sz - 0.6], km.darkWalnut);
            addCyl(g, 0.22, 0.28, 0.48, [ux - sx * 0.15, sy + 1.08, sz + 0.55], songBannerOchre, 7);
            // 高挑彩布大遮阳伞 / 竹蓬！
            addCyl(g, 0.055, 0.07, 3.3, [ux + sx * 0.45, sy + 1.68, sz], km.cypressDark, 6);
            const umbCone = new THREE.Mesh(new THREE.ConeGeometry(1.78, 0.68, 10), uMat);
            umbCone.position.set(ux + sx * 0.2, sy + 3.45, sz);
            umbCone.castShadow = true;
            g.add(umbCone);
          }
        }
      }
    } else {
      // 州桥 / 龙津桥 / 青白石拱桥（双实心石墩置于 ±span/6 即 ±12m，留出 21.4m 宽阔中孔通航漕船零撞墩！）
      const pierCount = span <= 24 ? 0 : 2;
      for (let p = 0; p < pierCount; p++) {
        const frac = (p + 1) / (pierCount + 1);
        const pz = -span * 0.5 + frac * span;
        const py = baseY + Math.sin(frac * Math.PI) * archRise;
        const pierTopY = py - 0.72;
        const pierBotY = -3.8;
        addBox(g, [width - 1.2, pierTopY - pierBotY, 2.6], [0, (pierTopY + pierBotY) * 0.5, pz], km.ashlarDark, null, 3.6);
      }
      if (width >= 44) {
        for (const ez of [-span * 0.47, span * 0.47]) {
          for (const sx of [-1, 1]) {
            const px = sx * (width * 0.502);
            addBox(g, [1.22, 1.35, 1.22], [px, baseY + 0.68, ez], km.marbleLight);
            addCyl(g, 0.30, 0.35, 7.8, [px, baseY + 5.2, ez], songPalaceTimber, 8);
            addMountedLantern(g, { x: px - sx * 0.85, topY: baseY + 8.6, z: ez, mat: nightLanternGold, radius: 0.44, height: 0.86, cordLen: 0.30, armFrom: [px, baseY + 8.6, ez] });
          }
        }
      }
    }

    for (let i = 1; i < samples.length; i++) {
      const [z0, y0] = samples[i - 1], [z1, y1] = samples[i];
      const mz = (z0 + z1) * 0.5, my = (y0 + y1) * 0.5;
      const dz = z1 - z0, dy = y1 - y0;
      const segLen = Math.hypot(dz, dy);
      const pitch = -Math.atan2(dy, dz);
      addBox(g, [width + 0.45, 0.68, segLen + 0.12], [0, my - 0.32, mz], deckMat, [pitch, 0, 0], 4.5);
      for (const sx of [-1, 1]) {
        const rx = sx * (width * 0.5 - 0.34);
        addBeam(g, [rx, y0 + 1.35, z0], [rx, y1 + 1.35, z1], 0.13, railMat, 6);
        addBox(g, [0.24, 0.88, segLen * 0.92], [rx, my + 0.58, mz], railMat, [pitch, 0, 0]);
        if (i % 3 === 0) {
          addBox(g, [0.46, 1.75, 0.46], [rx, y1 + 0.84, z1], railMat);
          addBox(g, [0.60, 0.14, 0.60], [rx, y1 + 1.76, z1], gateBronzeStudMat);
          addCyl(g, 0.32, 0.28, 0.64, [rx, y1 + 2.15, z1], isRainbow ? nightLanternRed : nightLanternGold, 7);
        }
      }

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
  for (const bs of bridgeSpecs) buildBianliangBridge(bs);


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
  } = buildBianliangLandmarks(blCtx);
  Object.assign(blCtx, { reservedLandmarks, reserveBox, buildSongCaiLouHuanMen });

  // 8. 20,000+ 栋五大社会分区里坊 + 州桥东市商业步行长街 + 15 类宋代实雕建筑 + 城市林带
  const {
    wardBlockCount,
    urbanHouseCount,
    sculptedBuildingPlacements,
    farWardSilhouetteMeshes,
    lotusDrifts,
    songBuildingInstancer,
    instancedDrawCalls,
  } = buildBianliangWardsAndStreet(blCtx);


  // 平面路面/地坪/渠底/微小灯笼不投射阴影，大幅削减阴影图顶点负载且画质零损失！
  for (const m of [songRoadFlagstone, songStonePave, songYuDaoStone, ditchBedMat, nightLanternRed, nightLanternGold]) {
    if (m) {
      m.userData = m.userData || {};
      m.userData.noCastShadow = true;
    }
  }
  // 合并静态组前锁定全部踏道与三层须弥座月台世界矩阵，供徒步实时登阶贴合！
  finalizeWalkableArchitectureSurfaces();
  const mergedMeshes = consolidateGroupByMaterial(
    staticGroup,
    animatedLanternMaterials.map(item => item.mat),
  );

  // =========================================================================
  // 9. 动态生命：四河贯都百舸争流（汴河/蔡河/五丈河/金水河全线行舟！）+ 经典虹桥「倒桅过大船」+ 金明池「虎翼水军战船与争标龙舟」！
  //    真实动效与高帧率并重：
  //    - 船壳与乌篷仅烘焙一次（每船 2 DrawCall），剔除静态假人与静态帆；
  //    - 每艘行舟装配独立【零 GC 实时撑船竹篙/摇橹船夫 + 破水涟漪环】与【TSL 实时迎风鼓腹波浪帆 + 船首夜灯】！
  //    - 船速严守北宋写实漕运慢航（1.0~2.1 m/s，绝不飞速飙船！），船艏(-Z)顺流向前！
  // =========================================================================
  const boatMats = createBoatMaterials();
  const citySailMat = createBoatSailTSLMaterial(boatMats);
  const boatSkinMat = new THREE.MeshStandardMaterial({ color: 0xc2926a, roughness: 0.68 });
  const boatTunicMat = new THREE.MeshStandardMaterial({ color: 0x354d58, roughness: 0.86 });
  const boatStrawMat = new THREE.MeshStandardMaterial({ color: 0xa68e56, roughness: 0.92, side: THREE.DoubleSide });
  const boatBambooPoleMat = new THREE.MeshStandardMaterial({ color: 0x9b8648, roughness: 0.82 });
  const boatOarWoodMat = new THREE.MeshStandardMaterial({ color: 0x6c4f30, roughness: 0.86 });
  const boatSplashMat = new THREE.MeshBasicMaterial({ color: 0xe6f0e4, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });

  const boatSharedGeos = {
    legs: new THREE.CylinderGeometry(0.14, 0.17, 0.72, 7),
    torso: new THREE.CylinderGeometry(0.18, 0.15, 0.68, 8),
    cloak: new THREE.ConeGeometry(0.32, 0.42, 8, 1, true),
    head: new THREE.SphereGeometry(0.135, 8, 7),
    hat: new THREE.ConeGeometry(0.36, 0.17, 10),
    arm: new THREE.CylinderGeometry(0.048, 0.042, 0.56, 6),
    pole: new THREE.CylinderGeometry(0.028, 0.036, 5.6, 6),
    oarShaft: new THREE.CylinderGeometry(0.034, 0.044, 3.85, 6),
    oarBlade: new THREE.BoxGeometry(0.24, 0.92, 0.04),
    mast: new THREE.CylinderGeometry(0.055, 0.078, 4.9, 7),
    boom: new THREE.CylinderGeometry(0.036, 0.036, 2.75, 6),
    batten: new THREE.CylinderGeometry(0.020, 0.020, 2.42, 5),
    stay: new THREE.CylinderGeometry(0.014, 0.014, 3.8, 4),
    sailPlane: (() => {
      const sg = new THREE.PlaneGeometry(2.38, 3.25, 10, 12);
      const pos = sg.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        pos.setZ(i, Math.cos((x / 1.19) * Math.PI * 0.5) * 0.24 + (y + 1.62) * 0.012);
      }
      sg.computeVertexNormals();
      return sg;
    })(),
    splashRing: new THREE.RingGeometry(0.22, 0.46, 18),
    bowLantern: new THREE.SphereGeometry(0.16, 7, 6),
  };

  const bakedHullCache = new Map();
  const createCityBoat = ({ canopy = true, action = 'row', sail = false } = {}) => {
    const hullKey = canopy ? 'canopy' : 'open';
    let hullParts = bakedHullCache.get(hullKey);
    if (!hullParts) {
      const proto = createBoat(boatMats, { canopy, action: 'idle', sail: false });
      const pg = proto.group ?? proto;
      // 剥离静态船夫与水面涟漪环，仅烘焙纯净船壳+乌篷（零冻僵假人、零静死帆！）
      if (pg.userData?.rig?.root) pg.remove(pg.userData.rig.root);
      pg.children.slice().forEach(ch => {
        if (ch.material?.transparent) pg.remove(ch);
      });
      pg.updateMatrixWorld(true);
      hullParts = bakePrototypeParts(pg);
      bakedHullCache.set(hullKey, hullParts);
    }

    const g = new THREE.Group();
    g.name = `bianliang-boat-${hullKey}-${action}-${sail ? 'sail' : 'nosail'}`;
    for (let pi = 0; pi < hullParts.length; pi++) {
      const p = hullParts[pi];
      if (p.mat?.transparent) continue;
      const m = new THREE.Mesh(p.geo, p.mat);
      m.castShadow = p.mat === boatMats.wood || p.mat === boatMats.bamboo;
      m.receiveShadow = true;
      g.add(m);
    }

    // 船首夜航暖光灯笼（白昼微暖，入夜水面摇曳金红！）
    const lanternPost = new THREE.Mesh(boatSharedGeos.arm, boatOarWoodMat);
    lanternPost.position.set(0, 0.72, -3.55);
    g.add(lanternPost);
    const bowLantern = new THREE.Mesh(boatSharedGeos.bowLantern, nightLanternGold);
    bowLantern.position.set(0, 1.02, -3.62);
    g.add(bowLantern);

    // 实时迎风鼓帆桅杆组（未烘焙独立网格，TSL 实时迎风鼓腹波浪 + 随风偏转横摇！）
    let sailRig = null;
    if (sail) {
      sailRig = new THREE.Group();
      sailRig.name = 'boat-live-sail-rig';
      sailRig.position.set(0, 0.25, -1.25);
      const mast = new THREE.Mesh(boatSharedGeos.mast, boatOarWoodMat);
      mast.position.set(0, 2.45, 0);
      mast.castShadow = true;
      sailRig.add(mast);
      const stay = new THREE.Mesh(boatSharedGeos.stay, boatOarWoodMat);
      stay.position.set(0, 1.85, -1.25);
      stay.rotation.x = -0.58;
      sailRig.add(stay);

      const yardPivot = new THREE.Group();
      yardPivot.position.set(0, 2.65, 0.04);
      const sailMesh = new THREE.Mesh(boatSharedGeos.sailPlane, citySailMat);
      sailMesh.castShadow = true;
      yardPivot.add(sailMesh);
      // 宋式竹骨横桁（硬帆五道竹筋，迎风极具北宋漕船韵味！）
      for (const by of [-1.52, -0.76, 0.0, 0.76, 1.52]) {
        const bm = new THREE.Mesh(by === -1.52 ? boatSharedGeos.boom : boatSharedGeos.batten, boatBambooPoleMat);
        bm.rotation.z = Math.PI * 0.5;
        bm.position.set(0, by, 0.14);
        yardPivot.add(bm);
      }
      sailRig.add(yardPivot);
      sailRig.userData.yardPivot = yardPivot;
      g.userData.sailRig = sailRig;
      g.add(sailRig);
    }

    // 实时活动宋代船夫（竹篙撑船 / 船尾摇橹划水 + 破水涟漪环，零 GC 零分配！）
    const crewRoot = new THREE.Group();
    crewRoot.name = `boat-live-crew-${action}`;
    const isPole = action === 'pole';
    const baseZ = isPole ? -1.85 : 2.40;
    const baseX = isPole ? 0.44 : 0.04;
    crewRoot.position.set(baseX, 0.18, baseZ);
    crewRoot.rotation.y = isPole ? Math.PI : 0;

    const legsMesh = new THREE.Mesh(boatSharedGeos.legs, boatTunicMat);
    legsMesh.position.set(0, 0.36, 0);
    crewRoot.add(legsMesh);

    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.70, 0);
    crewRoot.add(torsoPivot);

    const torsoMesh = new THREE.Mesh(boatSharedGeos.torso, boatTunicMat);
    torsoMesh.position.set(0, 0.34, 0);
    torsoMesh.castShadow = true;
    torsoPivot.add(torsoMesh);

    const cloakMesh = new THREE.Mesh(boatSharedGeos.cloak, boatStrawMat);
    cloakMesh.position.set(0, 0.44, 0);
    torsoPivot.add(cloakMesh);

    const headMesh = new THREE.Mesh(boatSharedGeos.head, boatSkinMat);
    headMesh.position.set(0, 0.78, 0);
    torsoPivot.add(headMesh);

    const hatMesh = new THREE.Mesh(boatSharedGeos.hat, boatStrawMat);
    hatMesh.position.set(0, 0.91, 0);
    torsoPivot.add(hatMesh);

    const armsPivot = new THREE.Group();
    armsPivot.position.set(0, 0.56, 0.08);
    torsoPivot.add(armsPivot);
    for (const sx of [-0.18, 0.18]) {
      const am = new THREE.Mesh(boatSharedGeos.arm, boatTunicMat);
      am.position.set(sx, -0.14, 0.20);
      am.rotation.x = -1.15;
      armsPivot.add(am);
    }

    let polePivot = null;
    let oarPivot = null;
    if (isPole) {
      polePivot = new THREE.Group();
      polePivot.position.set(0.28, 0.42, 0.28);
      const poleMesh = new THREE.Mesh(boatSharedGeos.pole, boatBambooPoleMat);
      poleMesh.position.set(0, -0.55, 0);
      poleMesh.castShadow = true;
      polePivot.add(poleMesh);
      armsPivot.add(polePivot);
    } else {
      oarPivot = new THREE.Group();
      oarPivot.position.set(0, 0.56, 3.06);
      const shaft = new THREE.Mesh(boatSharedGeos.oarShaft, boatOarWoodMat);
      shaft.position.set(0, 0, 0.35);
      shaft.rotation.x = Math.PI * 0.5 + 0.32;
      shaft.castShadow = true;
      oarPivot.add(shaft);
      const blade = new THREE.Mesh(boatSharedGeos.oarBlade, boatOarWoodMat);
      blade.position.set(0, -0.56, 2.08);
      blade.rotation.x = Math.PI * 0.5 + 0.32;
      oarPivot.add(blade);
      g.add(oarPivot);
    }
    g.add(crewRoot);

    const splashRing = new THREE.Mesh(boatSharedGeos.splashRing, boatSplashMat);
    splashRing.rotation.x = -Math.PI * 0.5;
    splashRing.visible = false;
    g.add(splashRing);

    const phaseOffset = Math.sin(baseZ * 7.1 + (sail ? 1.9 : 0.4)) * 3.14;
    g.userData.action = action;
    g.userData.hasSail = Boolean(sail);
    g.userData.hasLiveCrew = true;
    g.userData.travel = 0;
    g.userData.speed = 1.4;
    g.userData.animate = (elapsed, viewer = null, windInfo = null) => {
      if (viewer) {
        const dx = viewer.x - g.position.x;
        const dz = viewer.z - g.position.z;
        if (dx * dx + dz * dz > 420 * 420) {
          crewRoot.visible = false;
          splashRing.visible = false;
          return;
        }
      }
      crewRoot.visible = true;
      const spd = Math.max(0.45, g.userData.speed ?? 1.4);
      const travel = g.userData.travel ?? (elapsed * spd);

      if (sailRig && sailRig.userData.yardPivot) {
        const wStr = windInfo ? windInfo.strength : 0.35;
        const sway = Math.sin(elapsed * (1.35 + wStr * 1.4) + phaseOffset);
        const gust = Math.cos(elapsed * 0.82 + phaseOffset * 1.3);
        // 帆桁迎风偏转与微倾，配合 TSL 帆面波浪实现浑然天成的鼓帆动感！
        sailRig.userData.yardPivot.rotation.y = sway * (0.14 + wStr * 0.16) + gust * 0.08;
        sailRig.userData.yardPivot.rotation.x = 0.06 + wStr * 0.12 + sway * 0.04;
      }

      if (isPole && polePivot) {
        // 真实竹篙撑船周期：前插水底用力向后撑推 (0..0.68) -> 提篙离水前摆回位 (0.68..1.0)
        const cycleLen = 4.6;
        const p = (((travel / cycleLen) + phaseOffset * 0.15) % 1 + 1) % 1;
        const isPower = p < 0.68;
        const u = isPower ? (p / 0.68) : ((p - 0.68) / 0.32);
        const smoothU = u * u * (3 - 2 * u);
        if (isPower) {
          const pushArc = Math.sin(u * Math.PI);
          crewRoot.position.z = THREE.MathUtils.lerp(-2.22, -1.28, u);
          torsoPivot.rotation.x = 0.18 + pushArc * 0.44;
          torsoPivot.rotation.y = -0.18 + u * 0.24;
          armsPivot.rotation.x = -0.35 + u * 0.72;
          polePivot.rotation.x = THREE.MathUtils.lerp(-0.56, 0.58, u);
          polePivot.rotation.z = -0.26 - pushArc * 0.10;
          polePivot.position.y = 0.38 - pushArc * 0.18;
          splashRing.visible = true;
          const ringScale = 0.65 + u * 1.35;
          splashRing.scale.set(ringScale, ringScale, 1);
          splashRing.position.set(1.18, -0.02, THREE.MathUtils.lerp(-3.25, -0.85, u));
        } else {
          const liftArc = Math.sin(smoothU * Math.PI);
          crewRoot.position.z = THREE.MathUtils.lerp(-1.28, -2.22, smoothU);
          torsoPivot.rotation.x = 0.18 - liftArc * 0.10;
          torsoPivot.rotation.y = 0.06 - smoothU * 0.24;
          armsPivot.rotation.x = THREE.MathUtils.lerp(0.37, -0.35, smoothU) - liftArc * 0.36;
          polePivot.rotation.x = THREE.MathUtils.lerp(0.58, -0.56, smoothU);
          polePivot.rotation.z = -0.26 - liftArc * 0.38;
          polePivot.position.y = 0.38 + liftArc * 0.58;
          splashRing.visible = false;
        }
      } else if (oarPivot) {
        // 真实宋代船尾摇橹/划桨周期：船夫左右拧腰推拉长橹，橹叶水下画“8”字破水生波！
        const stroke = travel * 1.65 + elapsed * 0.55 + phaseOffset;
        const s1 = Math.sin(stroke);
        const c1 = Math.cos(stroke);
        crewRoot.position.x = 0.04 + s1 * 0.14;
        torsoPivot.rotation.x = 0.18 + Math.abs(s1) * 0.20;
        torsoPivot.rotation.y = s1 * 0.36;
        torsoPivot.rotation.z = -s1 * 0.12;
        armsPivot.rotation.x = -0.22 + c1 * 0.24;
        armsPivot.rotation.y = s1 * 0.32;
        oarPivot.rotation.y = -s1 * 0.52;
        oarPivot.rotation.x = c1 * 0.14;
        oarPivot.rotation.z = s1 * 0.28;
        splashRing.visible = true;
        const rSc = 0.72 + Math.abs(c1) * 0.85;
        splashRing.scale.set(rSc, rSc, 1);
        splashRing.position.set(-s1 * 0.95, -0.02, 4.95);
      }
    };

    return g;
  };
  // ① 汴河 36 艘漕船（横贯城外至东郊大虹桥！写实慢航 1.15~2.0 m/s，顺流撑船鼓帆，全航道严居桥洞 21.4m 主航孔零撞墩！）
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
    const heroBarge = createBoat(boatMats, { canopy: true, action: 'pole', sail: false });
    const bg = heroBarge.group ?? heroBarge;
    bg.traverse(o => { if (o.isMesh && o.parent?.name?.startsWith('rig-')) o.castShadow = false; });
    bg.scale.setScalar(1.68);
    // 船头放倒的长木桅杆（经典倒桅过虹桥瞬间！）
    const loweredMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 7.2, 6), km.cedarWarm);
    loweredMast.rotation.x = Math.PI * 0.44;
    loweredMast.position.set(0, 1.55, 0.6);
    bg.add(loweredMast);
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
  // ⑤ 西郊金明池 12 艘「神卫虎翼水军战舰 & 争标大龙舟」（插朱红战旗于船尾，稳健破浪演武 ~1.7~2.2 m/s！）
  const warPoleGeo = new THREE.CylinderGeometry(0.035, 0.045, 3.2, 5);
  const warFlagGeo = new THREE.BoxGeometry(0.05, 1.15, 1.45);
  for (let i = 0; i < 12; i++) {
    const isFlagship = i % 4 === 0;
    const bGroup = createCityBoat({ canopy: isFlagship, action: 'row', sail: false });
    bGroup.scale.setScalar(isFlagship ? 1.65 : 1.32);
    // 船尾 (+Z) 加插猩红/鎏金宋军虎翼战旗！
    const flagPole = new THREE.Mesh(warPoleGeo, km.cypressDark);
    flagPole.position.set(0, 1.8, 2.35);
    bGroup.add(flagPole);
    const warFlag = new THREE.Mesh(warFlagGeo, isFlagship ? songBannerOchre : songBannerRed);
    warFlag.position.set(0, 2.9, 3.05);
    bGroup.add(warFlag);
    dynamicGroup.add(bGroup);
    boats.push({ group: bGroup, kind: 'lakeOrbit', cx: -1710, cz: 385, rx: isFlagship ? 96 : 74, rz: isFlagship ? 62 : 52, angle: (i / 12) * Math.PI * 2, speed: (isFlagship ? 0.020 : -0.026) * (1 + (i % 3) * 0.08) });
  }
  // ⑥ 琼林苑 / 延福宫 / 艮岳 / 铁塔荷湾 + 青楼水巷画舫游船！（优雅慢游 ~1.0~1.5 m/s）
  for (const sb of [
    { cx: -230, cz: -648, rx: 48, rz: 32, speed: 0.026, angle: 0.4 },
    { cx: 268, cz: -596, rx: 28, rz: 20, speed: -0.034, angle: 2.1 },
    { cx: 755, cz: -1040, rx: 36, rz: 38, speed: 0.030, angle: 1.1 },
    { cx: -1690, cz: 700, rx: 68, rz: 58, speed: -0.022, angle: 3.1 },
  ]) {
    const bGroup = createCityBoat({ canopy: true, action: 'row', sail: false });
    bGroup.scale.setScalar(1.22);
    dynamicGroup.add(bGroup);
    boats.push({ group: bGroup, kind: 'lakeOrbit', ...sb });
  }
  // 青楼水巷小河 (x=530) 泊岸红灯画舫
  for (const [cx, cz] of [[530, 82], [530, 136], [530, 260], [530, 340], [-560, 250]]) {
    const sg = createCityBoat({ canopy: true, action: 'pole', sail: false });
    sg.scale.setScalar(0.82);
    sg.position.set(cx, 2.96, cz);
    dynamicGroup.add(sg);
    boats.push({ group: sg, kind: 'mooredCreek', x: cx, y: 2.98, z: cz, phase: cz * 0.1 });
  }

  // 城内小河与内金水河人行石拱桥精确桥面采样（供漫步、百官、游人与跳跃顺坡过桥，绝不平穿桥腹！）
  const sampleCanalFootbridgeY = (x, z) => {
    const baseCity = BIANLIANG_SPEC.cityGroundY + 0.2;
    const basePal = BIANLIANG_SPEC.palaceGroundY + 0.2;
    // ① 东内城青楼水巷小河 (x = 530, width 10.6 -> span 15.6)
    if (Math.abs(x - 530) <= 7.8) {
      for (const bz of [42, 110, 295, 472]) {
        if (Math.abs(z - bz) <= 2.45) {
          const t = (x - (530 - 7.8)) / 15.6;
          return baseCity + 0.42 + Math.sin(t * Math.PI) * 1.45;
        }
      }
    }
    // ② 西内城染坊小河 (x = -560, width 10.2 -> span 15.2)
    if (Math.abs(x - (-560)) <= 7.6) {
      for (const bz of [85, 290]) {
        if (Math.abs(z - bz) <= 2.45) {
          const t = (x - (-560 - 7.6)) / 15.2;
          return baseCity + 0.42 + Math.sin(t * Math.PI) * 1.45;
        }
      }
    }
    // ③ 南外城蔡河北岸花柳小河 (z = 985, width 10.2 -> span 15.2)
    if (Math.abs(z - 985) <= 7.6) {
      for (const bx of [-310, -160, 165, 325]) {
        if (Math.abs(x - bx) <= 2.45) {
          const t = (z - (985 - 7.6)) / 15.2;
          return baseCity + 0.42 + Math.sin(t * Math.PI) * 1.45;
        }
      }
    }
    // ④ 皇城内金水河十座汉白玉御桥 (x = -214 span 12.2 / z = 112 span 12.4)
    if (Math.abs(x - (-214)) <= 6.1) {
      for (const bz of [-310, -162, -90, -18, 58]) {
        if (Math.abs(z - bz) <= 4.15) {
          const t = (x - (-214 - 6.1)) / 12.2;
          return basePal + 0.42 + Math.sin(t * Math.PI) * 1.85;
        }
      }
    }
    if (Math.abs(z - 112) <= 6.2) {
      for (const bx of [-150, -48, 0, 48, 150]) {
        if (Math.abs(x - bx) <= 4.15) {
          const t = (z - (112 - 6.2)) / 12.4;
          return basePal + 0.42 + Math.sin(t * Math.PI) * 1.85;
        }
      }
    }
    return -Infinity;
  };

  // 先锁定所有建筑台基与踏道世界坐标，并直接基于实景 staticGroup 构建真 3D 实体着地与防穿墙索引！
  finalizeWalkableArchitectureSurfaces();
  const solidGrounder = createSolidArchitectureGrounder(staticGroup, {
    colliders,
    baseSurfaceYAt: (x, z) => {
      const canalY = sampleCanalFootbridgeY(x, z);
      const archY = sampleWalkableArchitectureY(x, z);
      const gY = groundAt.meshGroundAt ? groundAt.meshGroundAt(x, z) : groundAt(x, z);
      return Math.max(canalY, archY ?? -Infinity, gY);
    },
    maxY: 28.0,
  });

  // 全城活态众生 + 全部城门重兵站岗巡逻 + 真 3D 实景着地与零穿墙/零沉陷/零悬空纠偏！
  const livingCrowd = createBianliangLivingCrowd({
    parent: dynamicGroup,
    groundAt,
    previewMode,
    roadCorridorGuard,
    sampleWalkableArchitectureY,
    sampleCanalFootbridgeY,
    solidGrounder,
  });
  // 全城动态烟火氛围：1,400+ 水岸芦苇菖蒲 + 260 盏东京夜市河灯 + 180 缕随风炊烟古刹青烟 + 汴河纤夫拉纤队！
  const atmosphereFX = createBianliangAtmosphereFX({ parent: dynamicGroup, groundAt, surfaceYAt: livingCrowd.surfaceYAt, previewMode });

  // 大宋教坊司中庭汉白玉荷花池水域判定（排除中央八角霓裳露台与南北玉桥）
  const isInJiaofangLotusPool = (x, z) => {
    if (Math.abs(x - 335) >= 14.3 || Math.abs(z - (-4)) >= 12.3) return false;
    if (Math.hypot(x - 335, z - (-4)) <= 8.95) return false;
    if (Math.abs(x - 335) <= 2.85 && z >= -18 && z <= 10) return false;
    return true;
  };

  // 汴梁全域统一表面/水深单一真源（与实际渲染 10m 三角地形 meshGroundAt + 实心石驳岸/桥面 100% 同步，根除河边/湖边主角钻地与浮空！）
  const sampleSurfaceProfile = (x, z) => {
    const inPalaceCanal = Boolean(groundAt.isInPalaceCanal?.(x, z, -0.25));
    const inYujieDitch = Boolean(livingCrowd.waterGuard?.isInYujieDitch?.(x, z, -0.36));
    const inUrbanCreek = Boolean(groundAt.isInUrbanCreek?.(x, z, -0.35));
    const inLotusPool = isInJiaofangLotusPool(x, z);
    const meshY = groundAt.meshGroundAt ? groundAt.meshGroundAt(x, z) : groundAt(x, z);

    const archY = sampleWalkableArchitectureY(x, z);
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
    } else if (x >= -1676 && x <= -1526 && Math.abs(z - 385) <= 4.0) {
      // 金明池东岸「骆驼虹仙桥」
      const t = (x - (-1676)) / 150;
      surfaceY = Math.max(archY, 2.72 + Math.sin(t * Math.PI) * 5.2 + 0.08);
      isWalkWater = meshY < 0.08;
    } else if (x >= -1664 && x <= -1524 && Math.abs(z - 700) <= 3.6) {
      // 琼林苑东岸平拱石桥
      surfaceY = Math.max(archY, 2.90);
      isWalkWater = meshY < 0.08;
    } else if (Math.hypot(x - 335, z - (-4)) <= 8.8) {
      // 大宋教坊司「霓裳露臺」八角大戏台
      surfaceY = Math.max(archY, BIANLIANG_SPEC.cityGroundY + 1.34);
    } else if (Math.abs(x - 335) <= 2.8 && z >= -18 && z <= 10 && Math.abs(z - (-4)) > 8.2 && Math.abs(z - (-4)) <= 14.0) {
      const t = 1 - (Math.abs(z - (-4)) - 8.2) / 5.8;
      surfaceY = Math.max(archY, BIANLIANG_SPEC.cityGroundY + 0.18 + t * 1.16);
    } else if (inLotusPool) {
      isWalkWater = true;
      waterY = 2.96;
      surfaceY = Math.max(archY, BIANLIANG_SPEC.cityGroundY - 0.08);
    } else if (inYujieDitch) {
      isWalkWater = true;
      waterY = 2.96;
      surfaceY = Math.max(archY, 2.54);
    } else if (inPalaceCanal && livingCrowd.waterGuard?.isOnForbiddenWater(x, z, 0)) {
      isWalkWater = true;
      waterY = 3.68;
      surfaceY = Math.max(archY, 3.22);
    } else if (inUrbanCreek && livingCrowd.waterGuard?.isOnForbiddenWater(x, z, 0)) {
      isWalkWater = true;
      waterY = 2.94;
      surfaceY = Math.max(archY, 2.48);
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
  const surfaceYAt = (x, z) => sampleSurfaceProfile(x, z).surfaceY;

  // =========================================================================
  // 10b. 御街随机「大宋圣驾卤簿 · 官家与皇后御辇出巡」（《大驾卤簿图书》/《东京梦华录》宣德门巡幸御街！）
  //      严格行于中央 17.4m 汉白玉御道 (x ∈ [-5.6..+5.6])，绝不侵占双御沟 (±11.2) 与常规车马人行道！
  //      每名禁军、轿夫、御辇、凤辇独立采样桥拱曲率高程，过州桥严密贴合桥面零悬空零穿模；
  //      白昼随机间隔 (28~55s) 启驾出宣德门巡幸至朱雀门折返，入夜暮鼓闭门自动回銮绝不穿闭门！
  // =========================================================================
  const imperialProcession = (() => {
    const procGroup = new THREE.Group();
    procGroup.name = 'bianliang-imperial-procession';
    dynamicGroup.add(procGroup);

    const imperialGoldSilk = new THREE.MeshStandardMaterial({ color: 0xe6b83e, roughness: 0.48, metalness: 0.16, side: THREE.DoubleSide });
    const imperialCrimsonSilk = new THREE.MeshStandardMaterial({ color: 0xb82c24, roughness: 0.56, side: THREE.DoubleSide });
    const empressJadeSilk = new THREE.MeshStandardMaterial({ color: 0x2f8a74, roughness: 0.50, metalness: 0.10, side: THREE.DoubleSide });
    const empressRoseSilk = new THREE.MeshStandardMaterial({ color: 0xd95f78, roughness: 0.58, side: THREE.DoubleSide });
    const imperialGoldTrim = gateBronzeStudMat;

    const units = []; // { obj, lx, lz, phase, isPalanquin, flagMesh, bobAmp, walker, holdRight, holdLeft }
    const addUnit = (obj, lx, lz, opts = {}) => {
      procGroup.add(obj);
      units.push({
        obj,
        lx,
        lz,
        phase: opts.phase ?? ((lx * 1.3 + lz * 0.7) % (Math.PI * 2)),
        isPalanquin: Boolean(opts.isPalanquin),
        flagMesh: opts.flagMesh ?? null,
        bobAmp: opts.bobAmp ?? 0.08,
        walker: opts.walker ?? null,
        holdRight: Boolean(opts.holdRight),
        holdLeft: Boolean(opts.holdLeft),
      });
    };

    // 繁体金字朱漆「肅靜」「迴避」御街清道仪仗牌材质
    const plaqueSujingMat = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [122, 22, 20], borderRgb: [244, 204, 90], glyphs: ['肅', '靜'], vertical: true }));
    const plaqueHuibiMat = makePlaqueMat(createSongPlaqueTexture({ bgRgb: [122, 22, 20], borderRgb: [244, 204, 90], glyphs: ['迴', '避'], vertical: true }));
    const makeAnimatedProcPerson = ({ role = 'soldier', color = null, scale = 1.15, seed = 1, hat = false, withWeapon = false, armorStyle = undefined }) => {
      const w = buildAnimatedSongWalker({ role, carrying: false, hat, color, scale, seed, withWeapon, armorStyle });
      const pivot = new THREE.Group();
      pivot.add(w.group);
      return { pivot, walker: w };
    };

    // ① 前导开道金甲禁军仪仗队 (4 名关节摆腿行进甲士) + 高擎日月龙凤大纛旗与「肅靜/迴避」仪仗！
    for (const [gx, gz, withFlag] of [
      [-3.2, 16.5, true], [3.2, 16.5, true],
      [-2.8, 13.0, false], [2.8, 13.0, false],
    ]) {
      const { pivot: gPivot, walker } = makeAnimatedProcPerson({ role: 'imperialGuard', color: 0x9c2822, scale: 1.18, seed: Math.round(500 + gx * 7 + gz * 3), withWeapon: false });
      addCyl(gPivot, 0.036, 0.044, withFlag ? 4.4 : 3.2, [0.26, withFlag ? 2.2 : 1.6, 0.18], km.cypressDark, 8);
      addCyl(gPivot, 0.11, 0.045, 0.36, [0.26, withFlag ? 4.45 : 3.25, 0.18], imperialGoldTrim, 8);
      let flagMesh = null;
      if (withFlag) {
        flagMesh = addBox(gPivot, [0.06, 1.70, 1.08], [0.26, 3.45, -0.42], gx < 0 ? imperialGoldSilk : imperialCrimsonSilk);
      } else {
        addBox(gPivot, [0.54, 0.98, 0.08], [0.26, 2.55, 0.20], gx < 0 ? plaqueSujingMat : plaqueHuibiMat);
      }
      addUnit(gPivot, gx, gz, { flagMesh, bobAmp: 0.075, walker, holdRight: true });
    }

    // ② 御前教坊细乐前导鼓吹手 (2 名关节摆腿行进乐工，朱袍击鼓吹管)
    for (const [mx, mz, isDrum] of [[-2.4, 9.8, true], [2.4, 9.8, false]]) {
      const { pivot: mPivot, walker } = makeAnimatedProcPerson({ role: 'bailiff', color: 0xb03828, scale: 1.36, seed: isDrum ? 611 : 619 });
      if (isDrum) {
        addCyl(mPivot, 0.28, 0.28, 0.34, [0, 1.32, 0.44], imperialCrimsonSilk, 10);
        addCyl(mPivot, 0.25, 0.25, 0.36, [0, 1.32, 0.44], songYuDaoStone, 10);
      } else {
        const horn = addCyl(mPivot, 0.08, 0.025, 1.15, [0.10, 1.82, 0.56], imperialGoldTrim, 7);
        horn.rotation.x = Math.PI * 0.40;
      }
      addUnit(mPivot, mx, mz, { bobAmp: 0.07, walker, holdRight: true, holdLeft: isDrum });
    }

    // ③ 核心仪仗：大宋官家「玉辂逍遥御辇」(八人抬朱漆鎏金重檐华盖御辇，端坐赭黄龙袍宋帝！)
    {
      const empLitter = new THREE.Group();
      empLitter.name = 'emperor-jade-palanquin';
      // 两根加长朱漆鎏金龙首辇杠 (长度 7.2m)
      for (const sx of [-1.18, 1.18]) {
        addBox(empLitter, [0.16, 0.16, 7.4], [sx, 1.32, 0], songPalaceTimber);
        addBox(empLitter, [0.22, 0.22, 0.42], [sx, 1.32, 3.75], imperialGoldTrim);
        addBox(empLitter, [0.22, 0.22, 0.42], [sx, 1.32, -3.75], imperialGoldTrim);
      }
      // 须弥座玉辇轿台 + 朱漆描金雕栏 + 龙椅御榻
      addBox(empLitter, [2.48, 0.34, 2.86], [0, 1.48, 0], imperialCrimsonSilk);
      addBox(empLitter, [2.62, 0.12, 3.00], [0, 1.66, 0], imperialGoldTrim);
      // 雕花后背靠屏与左右扶手（正前完全敞开，高空与路侧一眼清晰看见端坐御辇的大宋官家！）
      addBox(empLitter, [2.25, 1.55, 0.16], [0, 2.45, -1.28], imperialCrimsonSilk);
      addBox(empLitter, [2.05, 1.35, 0.18], [0, 2.48, -1.22], imperialGoldSilk);
      for (const sx of [-1.12, 1.12]) {
        addBox(empLitter, [0.14, 0.68, 2.65], [sx, 2.02, 0], imperialGoldTrim);
        addCyl(empLitter, 0.08, 0.09, 2.38, [sx, 2.86, 1.24], songPalaceTimber, 8);
        addCyl(empLitter, 0.08, 0.09, 2.38, [sx, 2.86, -1.24], songPalaceTimber, 8);
        // 垂挂明黄织金辇幔
        addBox(empLitter, [0.06, 0.72, 2.46], [sx * 1.02, 3.68, 0], imperialGoldSilk);
      }
      addBox(empLitter, [2.36, 0.56, 0.06], [0, 3.74, 1.28], imperialGoldSilk);
      // 重檐鎏金攒尖宝顶玉辇华盖
      const empRoof = new THREE.Mesh(createOctagonalCurvedRoofGeometry(0.18, 2.28, 1.12, 0.28, 3, 5), imperialGoldSilk);
      empRoof.position.set(0, 4.02, 0);
      empLitter.add(empRoof);
      addCyl(empLitter, 0.06, 0.22, 0.78, [0, 5.26, 0], imperialGoldTrim, 8);
      for (const sx of [-1.18, 1.18]) for (const sz of [-1.28, 1.28]) {
        addMountedLantern(empLitter, { x: sx * 1.12, topY: 3.92, z: sz * 1.06, mat: nightLanternGold, radius: 0.18, height: 0.36, cordLen: 0.16 });
      }
      // 端坐御辇的大宋官家（参数化 3A 写实头面 + 赭黄龙袍 + 玉带 + 北宋展脚金冠！）
      const emperor = buildSongFigure({ role: 'emperor', seated: true, scale: 1.12, seed: 1001 });
      emperor.position.set(0, 1.46, -0.14);
      empLitter.add(emperor);
      addUnit(empLitter, 0, 3.8, { isPalanquin: true, bobAmp: 0.045 });

      // 8 名关节摆腿朱衣御辇轿夫（齐步抬杠行进！）
      for (const sx of [-1.18, 1.18]) {
        for (const bz of [-2.9, -1.9, 1.9, 2.9]) {
          const { pivot, walker } = makeAnimatedProcPerson({ role: 'soldier', color: 0xa42b22, scale: 1.14, seed: Math.round(700 + sx * 13 + bz * 17), withWeapon: false });
          addUnit(pivot, sx, 3.8 + bz, { bobAmp: 0.085, walker, holdRight: true, holdLeft: true });
        }
      }
      // 官家御辇两翼：2 柄高挑「曲柄黄金龙伞华盖」+ 2 柄朱红「雉尾障扇」关节迈步仪仗侍从！
      for (const sx of [-1, 1]) {
        const { pivot: paraHolder, walker: wPara } = makeAnimatedProcPerson({ role: 'bailiff', color: 0xb67b26, scale: 1.34, seed: sx > 0 ? 741 : 749 });
        addCyl(paraHolder, 0.045, 0.055, 4.35, [0, 2.2, 0.24], imperialGoldTrim, 6);
        const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.42, 0.62, 12), imperialGoldSilk);
        canopy.position.set(0, 4.45, 0.24);
        paraHolder.add(canopy);
        addCyl(paraHolder, 1.44, 1.44, 0.18, [0, 4.10, 0.24], imperialCrimsonSilk, 12);
        addUnit(paraHolder, sx * 3.15, 4.6, { bobAmp: 0.07, walker: wPara, holdRight: true, holdLeft: true });

        const { pivot: fanHolder, walker: wFan } = makeAnimatedProcPerson({ role: 'villager', color: 0xc44842, scale: 1.30, seed: sx > 0 ? 761 : 769 });
        addCyl(fanHolder, 0.035, 0.04, 3.4, [0, 1.72, 0.20], songPalaceTimber, 6);
        addBox(fanHolder, [0.95, 1.15, 0.07], [0, 3.35, 0.20], imperialCrimsonSilk);
        addBox(fanHolder, [0.58, 0.72, 0.09], [0, 3.38, 0.20], imperialGoldSilk);
        addUnit(fanHolder, sx * 3.35, 1.8, { bobAmp: 0.07, walker: wFan, holdRight: true });
      }
    }

    // ④ 皇后仪仗：大宋皇后「厌翟翠盖凤辇」(六人抬青翠描金凤辇，端坐翟衣九龙花钗凤冠皇后！)
    {
      const qnLitter = new THREE.Group();
      qnLitter.name = 'empress-phoenix-palanquin';
      for (const sx of [-1.06, 1.06]) {
        addBox(qnLitter, [0.15, 0.15, 6.4], [sx, 1.30, 0], songPalaceTimber);
        addBox(qnLitter, [0.20, 0.20, 0.36], [sx, 1.30, 3.25], imperialGoldTrim);
        addBox(qnLitter, [0.20, 0.20, 0.36], [sx, 1.30, -3.25], imperialGoldTrim);
      }
      addBox(qnLitter, [2.26, 0.32, 2.54], [0, 1.46, 0], empressJadeSilk);
      addBox(qnLitter, [2.40, 0.10, 2.68], [0, 1.63, 0], imperialGoldTrim);
      addBox(qnLitter, [2.04, 1.46, 0.16], [0, 2.38, -1.14], empressJadeSilk);
      addBox(qnLitter, [1.84, 1.24, 0.18], [0, 2.40, -1.08], empressRoseSilk);
      for (const sx of [-1.00, 1.00]) {
        addBox(qnLitter, [0.12, 0.62, 2.36], [sx, 1.96, 0], imperialGoldTrim);
        addCyl(qnLitter, 0.07, 0.08, 2.24, [sx, 2.76, 1.10], songPalaceTimber, 8);
        addCyl(qnLitter, 0.07, 0.08, 2.24, [sx, 2.76, -1.10], songPalaceTimber, 8);
        addBox(qnLitter, [0.06, 0.68, 2.20], [sx * 1.02, 3.54, 0], empressRoseSilk);
      }
      addBox(qnLitter, [2.14, 0.50, 0.06], [0, 3.60, 1.14], empressRoseSilk);
      const qnRoof = new THREE.Mesh(createOctagonalCurvedRoofGeometry(0.16, 2.08, 1.02, 0.28, 3, 5), empressJadeSilk);
      qnRoof.position.set(0, 3.88, 0);
      qnLitter.add(qnRoof);
      addCyl(qnLitter, 0.05, 0.20, 0.72, [0, 5.02, 0], imperialGoldTrim, 8);
      for (const sx of [-1.06, 1.06]) for (const sz of [-1.14, 1.14]) {
        addMountedLantern(qnLitter, { x: sx * 1.12, topY: 3.78, z: sz * 1.06, mat: nightLanternRed, radius: 0.17, height: 0.34, cordLen: 0.15 });
      }
      // 端坐凤辇的大宋皇后（参数化 3A 写实仕女头面 + 青翠翟衣 + 宋制九龙花钗凤冠！）
      const empress = buildSongFigure({ role: 'empress', seated: true, scale: 1.06, seed: 1002 });
      empress.position.set(0, 1.44, -0.10);
      qnLitter.add(empress);
      addUnit(qnLitter, 0, -6.4, { isPalanquin: true, bobAmp: 0.042 });

      // 6 名关节摆腿凤辇轿夫 + 两翼翡翠华盖宫伞 + 2 名提宫灯迈步宫娥
      for (const sx of [-1.06, 1.06]) {
        for (const bz of [-2.4, 1.5, 2.4]) {
          const { pivot, walker } = makeAnimatedProcPerson({ role: 'soldier', color: 0x9b2d26, scale: 1.12, seed: Math.round(800 + sx * 11 + bz * 19), withWeapon: false });
          addUnit(pivot, sx, -6.4 + bz, { bobAmp: 0.085, walker, holdRight: true, holdLeft: true });
        }
      }
      for (const sx of [-1, 1]) {
        const { pivot: qPara, walker: wQPara } = makeAnimatedProcPerson({ role: 'villager', color: 0x3b8672, scale: 1.30, seed: sx > 0 ? 851 : 859 });
        addCyl(qPara, 0.04, 0.05, 4.1, [0, 2.08, 0.22], imperialGoldTrim, 6);
        const qCanopy = new THREE.Mesh(new THREE.ConeGeometry(1.32, 0.56, 12), empressJadeSilk);
        qCanopy.position.set(0, 4.20, 0.22);
        qPara.add(qCanopy);
        addCyl(qPara, 1.34, 1.34, 0.16, [0, 3.88, 0.22], empressRoseSilk, 12);
        addUnit(qPara, sx * 3.05, -5.8, { bobAmp: 0.068, walker: wQPara, holdRight: true, holdLeft: true });

        const { pivot: maid, walker: wMaid } = makeAnimatedProcPerson({ role: 'villager', color: 0xd46b82, scale: 1.26, seed: sx > 0 ? 871 : 877 });
        addMountedLantern(maid, { x: sx * 0.36, topY: 1.88, z: 0.36, mat: nightLanternRed, radius: 0.15, height: 0.30, cordLen: 0.14 });
        addUnit(maid, sx * 2.9, -8.8, { bobAmp: 0.065, walker: wMaid, holdRight: sx > 0, holdLeft: sx < 0 });
      }
    }

    // ⑤ 随驾两翼行进清道护卫禁军 (10 名，列于御道两侧 ±6.4m 阔步齐行护驾！) + 殿后御林禁军 (4 名 + 龙凤大旗)
    for (const side of [-1, 1]) {
      for (const fz of [-11.5, -5.5, 0.5, 6.5, 12.5]) {
        const { pivot: flPivot, walker: wFl } = makeAnimatedProcPerson({ role: 'soldier', color: 0x942720, scale: 1.16, seed: Math.round(920 + side * 23 + fz * 5), withWeapon: false });
        addCyl(flPivot, 0.026, 0.032, 3.1, [side * 0.26, 1.55, 0.14], km.cypressDark, 8);
        addCyl(flPivot, 0.075, 0.032, 0.34, [side * 0.26, 3.16, 0.14], imperialGoldTrim, 8);
        addBox(flPivot, [0.12, 0.26, 0.12], [side * 0.26, 2.86, 0.14], imperialCrimsonSilk); // 红缨枪穗！
        addUnit(flPivot, side * 6.4, fz, { bobAmp: 0.08, walker: wFl, holdRight: side > 0, holdLeft: side < 0 });
      }
    }
    for (const [gx, gz, withFlag] of [
      [-2.8, -13.2, false], [2.8, -13.2, false],
      [-3.2, -16.8, true], [3.2, -16.8, true],
    ]) {
      const { pivot: gPivot, walker } = makeAnimatedProcPerson({ role: 'imperialGuard', color: 0x9c2822, scale: 1.18, seed: Math.round(900 + gx * 9 + gz * 5), withWeapon: false });
      addCyl(gPivot, 0.032, 0.040, withFlag ? 4.2 : 3.0, [0.26, withFlag ? 2.1 : 1.5, 0.16], km.cypressDark, 8);
      let flagMesh = null;
      if (withFlag) {
        flagMesh = addBox(gPivot, [0.06, 1.65, 1.05], [0.26, 3.35, -0.42], gx < 0 ? imperialCrimsonSilk : empressJadeSilk);
      }
      addUnit(gPivot, gx, gz, { flagMesh, bobAmp: 0.08, walker, holdRight: true });
    }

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
      speed: 3.15,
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

    const syncUnitPoses = (time, moving) => {
      const yaw = state.dir > 0 ? 0 : Math.PI;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        const wx = u.lx * state.dir;
        const wz = state.z + u.lz * state.dir;
        const wy = surfaceYAt(wx, wz);
        const gaitCycle = time * 6.8 + u.phase;
        const strideSin = moving ? Math.sin(gaitCycle) : 0;
        const bob = moving ? Math.abs(strideSin) * u.bobAmp : 0;
        u.obj.position.set(wx, wy + bob, wz);
        u.obj.rotation.y = yaw;
        if (u.walker) {
          // 真实髋/肩关节阔步摆腿与摆臂（抬轿夫双手托杠、执戟甲士右手稳持仪仗、双腿虎步生风！）
          u.walker.leftLeg.rotation.x = strideSin * 0.62;
          u.walker.rightLeg.rotation.x = -strideSin * 0.62;
          u.walker.leftArm.rotation.x = u.holdLeft ? (-0.52 + strideSin * 0.08) : (-strideSin * 0.44);
          u.walker.rightArm.rotation.x = u.holdRight ? (-0.52 - strideSin * 0.08) : (strideSin * 0.44);
        }
        if (u.isPalanquin) {
          const yFront = surfaceYAt(wx, wz + state.dir * 2.6);
          const yBack = surfaceYAt(wx, wz - state.dir * 2.6);
          u.obj.rotation.x = -Math.atan2(yFront - yBack, 5.2);
          u.obj.rotation.z = moving ? Math.sin(time * 3.4 + u.phase) * 0.016 : 0;
        } else {
          u.obj.rotation.x = 0;
          u.obj.rotation.z = moving ? strideSin * 0.028 : 0;
        }
        if (u.flagMesh) {
          u.flagMesh.rotation.y = Math.sin(time * 4.2 + u.phase) * 0.24;
        }
      }
      syncCordon(time, true);
    };

    const summonNearZhouqiao = () => {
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

    const updateProcession = (dt, time, nf, timeState = null) => {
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
          state.z -= state.speed * 1.8 * safeDt;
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
    const animatedWalkerCount = units.filter(u => Boolean(u.walker)).length;
    return {
      group: procGroup,
      cordonGroup,
      cordonCount: cordonGuards.length,
      animatedWalkerCount,
      state,
      update: updateProcession,
      summonNearZhouqiao,
    };
  })();

  // 返卷太极金阵（真实感优先：默认隐于九天之外绝不破坏汴京晴空写实画卷，仅当御剑飞近九霄阵心 < 42m 时方柔光显现！）
  const portalPos = BIANLIANG_SPEC.returnPortal;
  const portalGroup = new THREE.Group();
  portalGroup.position.set(portalPos[0], portalPos[1], portalPos[2]);
  portalGroup.name = 'bianliang-return-portal';
  portalGroup.visible = false;
  dynamicGroup.add(portalGroup);
  const outerRingMat = new THREE.MeshBasicMaterial({ color: 0xffd56a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(22.0, 25.0, 64), outerRingMat);
  outerRing.rotation.x = -Math.PI / 2;
  portalGroup.add(outerRing);
  const innerRingMat = new THREE.MeshBasicMaterial({ color: 0xfff4c6, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(14.0, 15.8, 48), innerRingMat);
  innerRing.rotation.x = -Math.PI / 2;
  portalGroup.add(innerRing);
  const haloDiscMat = new THREE.MeshBasicMaterial({ color: 0xffc850, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
  const haloDisc = new THREE.Mesh(new THREE.CircleGeometry(22.0, 64), haloDiscMat);
  haloDisc.rotation.x = -Math.PI / 2;
  portalGroup.add(haloDisc);

  const syncAtmosphere = ({ skyTop, skyHorizon, sunColor, sunPos, fogColor, fogDensity, night }) => {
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
    boats[i]._shadowMeshes = collectShadowMeshes(boats[i].group, 0.45);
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
    atmosphereFX.root,
    portalGroup,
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

  // WebGPU TSL 汴河/金明池平面水镜反射加速包装器：
  // 镜像通道跳过万级行人/车马/舟楫/御剑气浪特效/主角/细碎荷莲与阴影二次更新，并收束反射视距至 820m、每 3 帧刷新！
  let blWaterMirrorWarmupDefer = 0;
  const setWaterMirrorWarmupDefer = (frames = 0) => { blWaterMirrorWarmupDefer = Math.max(0, frames | 0); };
  const blReflBase = waterMat.userData?.reflector?._reflectorBaseNode;
  if (blReflBase && typeof blReflBase.updateBefore === 'function') {
    const skipInBianliangMirror = [
      livingCrowd.root,
      instancedGroup,
      songBuildingInstancer?.root,
      imperialProcession.group,
      imperialProcession.cordonGroup,
      atmosphereFX.root,
      portalGroup,
      ...boats.map(b => b.group),
    ].filter(Boolean);
    const origBlUpdateBefore = blReflBase.updateBefore;
    let blReflTick = 0;
    let blSceneVfxSkips = null;
    let blLastSceneChildren = -1;
    blReflBase.updateBefore = function (frame) {
      if (blWaterMirrorWarmupDefer > 0) {
        blWaterMirrorWarmupDefer--;
        return;
      }
      if (blReflTick++ > 1 && (blReflTick % 4) !== 0) return;
      if (!blSceneVfxSkips || scene.children.length !== blLastSceneChildren) {
        blLastSceneChildren = scene.children.length;
        blSceneVfxSkips = [];
        for (let i = 0; i < scene.children.length; i++) {
          const ch = scene.children[i];
          const nm = ch?.name || '';
          if (nm.startsWith('sword-') || nm.startsWith('wind-gust') || nm.startsWith('compact-rain') || ch?.userData?.hero) {
            blSceneVfxSkips.push(ch);
          }
        }
      }
      const prevVfxVis = new Array(blSceneVfxSkips.length);
      for (let i = 0; i < blSceneVfxSkips.length; i++) {
        prevVfxVis[i] = blSceneVfxSkips[i].visible;
        blSceneVfxSkips[i].visible = false;
      }
      const prevVis = new Array(skipInBianliangMirror.length);
      for (let i = 0; i < skipInBianliangMirror.length; i++) {
        prevVis[i] = skipInBianliangMirror[i].visible;
        skipInBianliangMirror[i].visible = false;
      }
      const cam = frame?.camera;
      const prevFar = cam?.far;
      const clampedFar = Boolean(cam && typeof cam.updateProjectionMatrix === 'function' && prevFar > 820);
      if (clampedFar) {
        cam.far = 820;
        cam.updateProjectionMatrix();
      }
      const shadowMap = frame?.renderer?.shadowMap;
      const prevShadowAuto = shadowMap?.autoUpdate;
      if (shadowMap) shadowMap.autoUpdate = false;
      try {
        return origBlUpdateBefore.call(this, frame);
      } finally {
        if (shadowMap) shadowMap.autoUpdate = prevShadowAuto;
        if (clampedFar) {
          cam.far = prevFar;
          cam.updateProjectionMatrix();
        }
        for (let i = 0; i < blSceneVfxSkips.length; i++) {
          blSceneVfxSkips[i].visible = prevVfxVis[i];
        }
        for (let i = 0; i < skipInBianliangMirror.length; i++) {
          skipInBianliangMirror[i].visible = prevVis[i];
        }
      }
    };
  }

  const wardCompactors = [];
  instancedGroup.traverse(o => {
    if (!o.isInstancedMesh || o.count < 1) return;
    const nm = o.name || '';
    const total = o.count;
    const baseMat = new Float32Array(o.instanceMatrix.array);
    const baseCol = o.instanceColor ? new Float32Array(o.instanceColor.array) : null;
    const xs = new Float32Array(total);
    const zs = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      xs[i] = baseMat[i * 16 + 12];
      zs[i] = baseMat[i * 16 + 14];
    }
    if (!o.boundingSphere) o.computeBoundingSphere();
    const origSphere = o.boundingSphere ? o.boundingSphere.clone() : new THREE.Sphere(new THREE.Vector3(0, 0, 0), 2600);
    const isTree = nm.includes('-tree');
    const isGreenery = nm.includes('urban-flower') || nm.includes('urban-grass') || nm.includes('urban-bamboo');
    const isPad = nm.includes('sculpted-pads');
    const isLotus = nm.includes('lotus') || (!nm.startsWith('bianliang-ward-inst-') && !isGreenery && !isPad);
    const isDetailWard = nm.includes('poorQuarter') || nm.includes('artisan') || nm.includes('marketPlaza');
    const aerialR = isLotus ? 220 : (isGreenery ? 240 : (isTree ? 440 : (isPad ? 660 : (isDetailWard ? 600 : 750))));
    const streetR = isLotus ? 160 : (isGreenery ? 180 : (isTree ? 290 : (isPad ? 420 : (isDetailWard ? 360 : 450))));
    wardCompactors.push({
      mesh: o,
      total,
      baseMat,
      baseCol,
      xs,
      zs,
      origSphere,
      aerialR,
      streetR,
    });
  });
  // 冻结京都汴梁静态地标城垣组与全城里坊实例化组的世界矩阵，彻底消除每帧数千节点矩阵空转！
  root.updateWorldMatrix(true, true);
  freezeStaticSubtree(staticGroup, { freezeUpdate: true });
  freezeStaticSubtree(instancedGroup, { freezeUpdate: true });
  root.matrixAutoUpdate = false;
  let wardCompacted = false;
  let lastWardCamX = Infinity;
  let lastWardCamZ = Infinity;
  let lastWardStreet = null;
  let wardQueueIdx = -1;
  let wardTargetX = 0;
  let wardTargetZ = 0;
  let wardTargetStreet = false;
  let lastShadowCamX = Infinity;
  let lastShadowCamZ = Infinity;
  let fxTick = 0;
  let fxDtAccum = 0;

  // 实时动态防穿模障碍查询（入夜闭合城门/宫门扉 + 巡幸御街的圣驾卤簿玉辇凤辇！）
  const isBlockedDynamic = (nx, nz, floorY, radius = 0.48) => {
    // 1) 闭合城门与宫门实木门扉（朱雀门入夜仅东西侧门放行，正门严闭！）
    if (floorY < 11.5) {
      for (let i = 0; i < gateControllers.length; i++) {
        const gc = gateControllers[i];
        if (gc.isWaterGate) continue;
        if (gc.currentOpen >= 0.35 && gc.currentSideOpen >= 0.35) continue;
        const along = gc.alongX ? (nz - gc.gz) : (nx - gc.gx);
        const across = gc.alongX ? Math.abs(nx - gc.gx) : Math.abs(nz - gc.gz);
        if (Math.abs(along) < 2.2 + radius && across < gc.clearHalf + radius) {
          if (gc.id === 'zhuque' && gc.currentSideOpen >= 0.45 && across >= 13.6) continue;
          if (gc.currentOpen >= 0.35 && across < 6.5) continue;
          return true;
        }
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
    // 1) 教坊司霓裳露臺四舞姬与四部乐工
    if (Math.abs(cx - 335) < 16 && Math.abs(cz + 10) < 20) {
      for (let i = 0; i < jiaofangDancers.length; i++) {
        jiaofangDancers[i].group.getWorldPosition(_actorWorldTmp);
        pushCircle(_actorWorldTmp.x, _actorWorldTmp.y, _actorWorldTmp.z, 0.34);
      }
      for (let i = 0; i < jiaofangMusicians.length; i++) {
        jiaofangMusicians[i].group.getWorldPosition(_actorWorldTmp);
        pushCircle(_actorWorldTmp.x, _actorWorldTmp.y, _actorWorldTmp.z, 0.38);
      }
    }
    // 2) 汴河东郊 16 名纤夫
    const pullers = atmosphereFX?.pullerSpecs;
    if (pullers && cx > 1150) {
      for (let i = 0; i < pullers.length; i++) {
        const ps = pullers[i];
        pushCircle(ps.x, ps.y, ps.z, 0.36);
      }
    }
    return { hit, x: cx, z: cz };
  };

  let lastLanternNf = -1;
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

    // 更新距镜头最近的 6 艘 NPC 行舟实时水面涟漪（让汴河全线行舟皆生水波！）
    const boatRipples = waterMat.uniforms.uBoatRipples?.value;
    if (boatRipples && boats.length > 0) {
      let n0 = null, n1 = null, n2 = null, n3 = null, n4 = null, n5 = null;
      let d0 = 260 * 260, d1 = d0, d2 = d0, d3 = d0, d4 = d0, d5 = d0;
      for (let i = 0; i < boats.length; i++) {
        const bg = boats[i].group;
        if (!bg.visible) continue;
        const dx = bg.position.x - camX, dz = bg.position.z - camZ;
        const d2s = dx * dx + dz * dz;
        if (d2s < d0) { d5 = d4; n5 = n4; d4 = d3; n4 = n3; d3 = d2; n3 = n2; d2 = d1; n2 = n1; d1 = d0; n1 = n0; d0 = d2s; n0 = bg; }
        else if (d2s < d1) { d5 = d4; n5 = n4; d4 = d3; n4 = n3; d3 = d2; n3 = n2; d2 = d1; n2 = n1; d1 = d2s; n1 = bg; }
        else if (d2s < d2) { d5 = d4; n5 = n4; d4 = d3; n4 = n3; d3 = d2; n3 = n2; d2 = d2s; n2 = bg; }
        else if (d2s < d3) { d5 = d4; n5 = n4; d4 = d3; n4 = n3; d3 = d2s; n3 = bg; }
        else if (d2s < d4) { d5 = d4; n5 = n4; d4 = d2s; n4 = bg; }
        else if (d2s < d5) { d5 = d2s; n5 = bg; }
      }
      const picked = [n0, n1, n2, n3, n4, n5];
      for (let k = 0; k < 6; k++) {
        const bg = picked[k];
        if (bg) {
          const spd = bg.userData?.speed ?? 1.0;
          boatRipples[k].set(bg.position.x, bg.position.z, 4.6, spd > 0.2 ? 0.85 : 0.40);
        } else {
          boatRipples[k].set(0, 0, 4.0, 0);
        }
      }
    }

    // 暮鼓闭门 / 晨钟启扉：所有宫门、外城 12 门（含瓮城重门）、内城 10 门与水门玄铁闸随昼夜平滑启闭！
    const nightCloseBlend = THREE.MathUtils.smoothstep(nf, 0.28, 0.72);
    for (let i = 0; i < gateControllers.length; i++) {
      const gc = gateControllers[i];
      const mainOpen = THREE.MathUtils.lerp(gc.dayOpen, gc.nightOpen, nightCloseBlend);
      const sideOpen = THREE.MathUtils.lerp(gc.daySideOpen, gc.nightSideOpen, nightCloseBlend);
      gc.applyOpen(mainOpen, sideOpen);
    }

    imperialProcession.update(dt, time, nf, timeState);
    if (hasCam) {
      const pdx = camX, pdz = camZ - imperialProcession.state.z;
      const nearProc = (pdx * pdx + pdz * pdz) <= 185 * 185;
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
      const isStreetLevel = (camPos.y ?? 20) < 24;
      const wardMoveThreshSq = isStreetLevel ? (28 * 28) : (48 * 48);
      if (!wardCompacted || isStreetLevel !== lastWardStreet || (wardQueueIdx < 0 && (camX - lastWardCamX) ** 2 + (camZ - lastWardCamZ) ** 2 > wardMoveThreshSq)) {
        lastWardCamX = camX;
        lastWardCamZ = camZ;
        lastWardStreet = isStreetLevel;
        wardTargetX = camX;
        wardTargetZ = camZ;
        wardTargetStreet = isStreetLevel;
        wardQueueIdx = 0;
      }
      if (wardQueueIdx >= 0) {
        // 首帧全刷，运行期每帧分片处理 6 组里坊紧凑器 + 局部 addUpdateRange 上传，彻底消除高空疾飞 286ms CPU/总线尖峰！
        const maxPerFrame = !wardCompacted ? (wardCompactors.length + 1) : 6;
        const endWi = Math.min(wardCompactors.length, wardQueueIdx + maxPerFrame);
        const wcx = wardTargetX;
        const wcz = wardTargetZ;
        const wStreet = wardTargetStreet;
        for (let wi = wardQueueIdx; wi < endWi; wi++) {
          const wc = wardCompactors[wi];
          const { mesh, total, baseMat, baseCol, xs, zs, aerialR, streetR } = wc;
          const cullR = wStreet ? streetR : aerialR;
          const cullR2 = cullR * cullR;
          const dstMat = mesh.instanceMatrix.array;
          const dstCol = baseCol && mesh.instanceColor ? mesh.instanceColor.array : null;
          let active = 0;
          for (let i = 0; i < total; i++) {
            const dx = xs[i] - wcx;
            const dz = zs[i] - wcz;
            if (dx * dx + dz * dz <= cullR2) {
              const srcOff = i * 16;
              const dstOff = active * 16;
              dstMat.set(baseMat.subarray(srcOff, srcOff + 16), dstOff);
              if (dstCol) {
                const cSrc = i * 3;
                const cDst = active * 3;
                dstCol[cDst] = baseCol[cSrc];
                dstCol[cDst + 1] = baseCol[cSrc + 1];
                dstCol[cDst + 2] = baseCol[cSrc + 2];
              }
              active++;
            }
          }
          mesh.count = active;
          mesh.visible = active > 0;
          if (active > 0) {
            mesh.instanceMatrix.clearUpdateRanges?.();
            mesh.instanceMatrix.addUpdateRange?.(0, active * 16);
            mesh.instanceMatrix.needsUpdate = true;
            if (dstCol && mesh.instanceColor) {
              mesh.instanceColor.clearUpdateRanges?.();
              mesh.instanceColor.addUpdateRange?.(0, active * 3);
              mesh.instanceColor.needsUpdate = true;
            }
          }
          if (mesh.boundingSphere) {
            mesh.boundingSphere.center.set(wcx, 18, wcz);
            mesh.boundingSphere.radius = cullR + 55;
          }
        }
        if (endWi >= wardCompactors.length) {
          // 同步更新远景万户剪影 LOD（在细节坊块截断半径附近无缝接棒，绵延覆盖至 2850m 外城全境！）
          if (farWardSilhouetteMeshes) {
            const fw = farWardSilhouetteMeshes;
            const minR = wStreet ? 340 : 640;
            const maxR = 2850;
            const minR2 = minR * minR;
            const maxR2 = maxR * maxR;
            const wDst = fw.wallInst.instanceMatrix.array;
            const rDst = fw.roofInst.instanceMatrix.array;
            let farActive = 0;
            for (let i = 0; i < fw.total; i++) {
              const dx = fw.xs[i] - wcx;
              const dz = fw.zs[i] - wcz;
              const d2 = dx * dx + dz * dz;
              if (d2 >= minR2 && d2 <= maxR2) {
                const slice = fw.baseMat.subarray(i * 16, i * 16 + 16);
                const dstOff = farActive * 16;
                wDst.set(slice, dstOff);
                rDst.set(slice, dstOff);
                farActive++;
              }
            }
            fw.wallInst.count = farActive;
            fw.wallInst.visible = farActive > 0;
            fw.roofInst.count = farActive;
            fw.roofInst.visible = farActive > 0;
            if (farActive > 0) {
              fw.wallInst.instanceMatrix.clearUpdateRanges?.();
              fw.wallInst.instanceMatrix.addUpdateRange?.(0, farActive * 16);
              fw.wallInst.instanceMatrix.needsUpdate = true;
              fw.roofInst.instanceMatrix.clearUpdateRanges?.();
              fw.roofInst.instanceMatrix.addUpdateRange?.(0, farActive * 16);
              fw.roofInst.instanceMatrix.needsUpdate = true;
            }
          }
          wardCompacted = true;
          wardQueueIdx = -1;
        } else {
          wardQueueIdx = endWi;
        }
      }
    } else if (wardCompacted) {
      wardCompacted = false;
      lastWardCamX = Infinity;
      lastWardCamZ = Infinity;
      lastWardStreet = null;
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
      for (let wi = 0; wi < wardCompactors.length; wi++) {
        const wc = wardCompactors[wi];
        wc.mesh.instanceMatrix.array.set(wc.baseMat);
        if (wc.baseCol && wc.mesh.instanceColor) {
          wc.mesh.instanceColor.array.set(wc.baseCol);
          wc.mesh.instanceColor.needsUpdate = true;
        }
        wc.mesh.count = wc.total;
        wc.mesh.visible = true;
        wc.mesh.instanceMatrix.needsUpdate = true;
        if (wc.mesh.boundingSphere) wc.mesh.boundingSphere.copy(wc.origSphere);
      }
    }
    livingCrowd.update(dt, time, nf, gateControllers, camPos, timeState, imperialProcession.state, heroPos);
    songBuildingInstancer.update(camPos, {
      isStreetLevel: hasCam ? (camPos.y ?? 20) < 24 : false,
      isFastFlight: false,
    });
    // 炊烟与纤夫按 20Hz 节流刷新 GPU 粒子缓冲，零肉眼差异并省去每帧 4 次 GPU Staging 拷贝！
    fxTick++;
    fxDtAccum += dt;
    if (!hasCam || fxTick % 3 === 0 || fxTick <= 2) {
      atmosphereFX.update(fxDtAccum, time, nf, timeState?.hour, getGlobalWindState().rain);
      fxDtAccum = 0;
    }

    // 大宋教坊司「霓裳露臺」四舞姬舒袖旋舞 + 四部乐工轻俯律动（仅驱动人物本身，不掀翻古筝案与鼓架！）
    const nearJiaofang = !hasCam || ((camX - 335) * (camX - 335) + (camZ + 10) * (camZ + 10) <= 220 * 220);
    if (nearJiaofang) {
      for (let i = 0; i < jiaofangDancers.length; i++) {
        const d = jiaofangDancers[i];
        const ang = d.angle + time * d.speed;
        d.group.position.set(
          Math.cos(ang) * d.radius,
          0.02 + Math.abs(Math.sin(time * 2.2 + d.phase)) * 0.04,
          Math.sin(ang) * d.radius,
        );
        d.group.rotation.y = -ang + Math.sin(time * 1.4 + d.phase) * 0.35;
        if (d.fig) {
          d.fig.rotation.z = Math.sin(time * 2.2 + d.phase) * 0.06;
        }
      }
      for (let i = 0; i < jiaofangMusicians.length; i++) {
        const m = jiaofangMusicians[i];
        const target = m.fig || m.group;
        target.rotation.z = Math.sin(time * 2.4 + m.phase) * 0.045;
        target.rotation.x = Math.sin(time * 3.6 + m.phase) * 0.035;
      }
    }

    const portalDist = camPos ? Math.hypot(camPos.x - portalPos[0], camPos.y - portalPos[1], camPos.z - portalPos[2]) : 999;
    const portalVis = THREE.MathUtils.clamp(1.0 - (portalDist - 18) / 28, 0, 1);
    portalGroup.visible = portalVis > 0.01;
    if (portalGroup.visible) {
      outerRingMat.opacity = 0.65 * portalVis;
      innerRingMat.opacity = 0.55 * portalVis;
      haloDiscMat.opacity = 0.12 * portalVis;
      outerRing.rotation.z = time * 0.35;
      innerRing.rotation.z = -time * 0.58;
      portalGroup.position.y = portalPos[1] + Math.sin(time * 1.6) * 1.1;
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
      desc: '包拯权知开封府审案正堂，拾阶跨入大敞朱门，可见「明镜高悬」巨匾、公案惊堂木、虎头龙虎狗三铡与堂前衙役。',
      yamen: kaifengYamenRef,
    }),
    {
      id: 'bianliang-jiaofangsi-court',
      name: '大宋教坊司 · 梨园霓裳露台',
      shortName: '大宋教坊司',
      seal: '入苑赏舞',
      sealShort: '入苑赏舞',
      region: '东华门外 · 樊楼之南',
      desc: '宣徽院教坊司开放乐舞大院，步入彩门牌楼即可近赏莲池水榭八角霓裳露台上的水袖舞姬与琵琶古筝四部乐工。',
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
    sampleSurfaceProfile,
    surfaceYAt,
    solidGrounder,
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
    imperialProcession,
    trafficGraph: livingCrowd.trafficGraph ?? null,
    roadCorridorGuard,
    songBuildingInstancer,
    enterableHalls,
    taixueWenmiao: taixueWenmiaoRef,
    confuciusPlaza: confuciusPlazaRef,
    returnPortal: portalPos,
    syncAtmosphere,
    setWaterMirrorWarmupDefer,
    updateWaterWake,
    update,
    spec: BIANLIANG_SPEC,
    stats: {
      wardBlockCount,
      urbanHouseCount,
      totalBuildings: buildings.length,
      colliderCount: colliders.length,
      mergedMeshes,
      instancedDrawCalls,
      lotusCount: lotusDrifts.padCount + lotusDrifts.bloomCount,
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

