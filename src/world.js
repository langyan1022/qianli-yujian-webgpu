import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { SongStandardNodeMaterial } from './tsl/material-base.js';
import { makeWorldTreeWindPositionNode, SONG_TERRAIN_TIME_UNIFORM } from './tsl/terrain-foliage-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { MAP, SCENERY } from './config.js';
import { createHero, updateHero } from './hero.js';
import { createRiver, createShorelineMaterial, sampleRiverSurfaceY, WAKE_TRAIL_LENGTH } from './river.js';
import { createAtmosphere } from './atmosphere.js';
import { createAmbientLife } from './ambient-life.js';
import { createVillageLife } from './village-life.js';
import { createMountainHamlets } from './mountain-hamlets.js';
import { createBoat, createBoatMaterials } from './boat.js';
import { scrollBackdropMasses, scrollExtendedMasses, paleColorAttribute, worldToScrollX, scrollToWorldX, riverCenterAt, riverHalfAt } from './scroll-world.js';
import { SCROLL_SEGMENTS } from './scroll-profile.js';
import { WORLD_DISTRICTS, districtAt, districtSpan, districtSouthRidges, districtPeninsulas, districtEdgeMountains, ALLUVIAL_PLAINS, NORTHERN_BACKDROP_RIDGES } from './world-plan.js';
import { waterScaleAt, mountainSubPeaks, sampleSongMountain } from './terrain-field.js';
import { applySongMountainShader, createMirrorPaddyMaterial, createSongRoadMaterial } from './song-shaders.js';
import { buildSongFigure, buildAnimatedSongWalker, buildSongWaterBuffalo, buildSongCormorant, buildSongPastoralScene } from './song-creatures.js';
import { createWaterfallCascade, createWaterfallSplash, buildRockyStreamBanks, createAlpineTarn } from './waterfall.js';
import { createShoreWillows } from './scroll-content.js';
import { createScrollSettlements } from './scroll-settlements.js';
import { addSongBambooClump, beginBambooCollector, flushBambooCollector, buildAlluvialPlainSurface, buildCompactTimberPier, populatePlainsAndBacksideValleys } from './plains-and-basins.js';
import { createSongVignettes } from './song-vignettes.js';
import { createSongCountyTown } from './song-county-town.js';
import { createSongMarketTowns } from './song-market-towns.js';
import { createSongPagodas } from './song-pagoda.js';
import { createWoodlandStiltHomes } from './song-woodland-stilts.js';
import { createSongWoodlands } from './song-woodlands.js';
import { createPaintedMeadows } from './painted-meadows.js';
import { createSongFisherfolk } from './song-fisherfolk.js';
import { GLOBAL_WIND_UNIFORMS, getGlobalWindState, computeCookingSmokeFactor } from './wind-field.js';
import {
  createSongMountainSanctuaries,
  MOUNTAIN_TEMPLE_SPECS,
  MOUNTAIN_ABBEY_SPECS,
} from './song-mountain-sanctuaries.js';
import { createSongTreasureShips, buildJiangnanPleasureBarge } from './song-treasure-ships.js';
import { createSongNorthernFrontier } from './song-northern-frontier.js';
import { createSongWaterCity } from './song-water-city.js';
import { createSongWuxiaWondersAndCamps } from './song-wuxia-wonders-and-camps.js';
import { createSongFarmlandsAndSuburbs } from './song-farmlands-and-suburbs.js';
import { createWorldCollisionGuard } from './world-collision-guard.js';
import { createRoadCorridorGuard } from './road-corridor-guard.js';
import { createSongLivingWorld } from './song-living-world.js';
import { createSongTransportSystem } from './song-transport-system.js';
import { planMainWorldSongBuildings, createSongBuildingInstancer } from './song-building-assets.js';
import { updateStatueVisibility } from './song-statue-assets.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  getCurvedXuanshanRoofGeometries,
  getCragRockGeometries,
  resetStairAuditLog,
  finalizeWalkableArchitectureSurfaces,
  sampleWalkableArchitectureY,
} from './song-architecture-kit.js';
import {
  createHomesteadTextures,
  buildAuthenticThatchRoof,
  buildAuthenticHaystack,
  buildSpaciousIrregularCourtyard,
} from './song-homestead.js';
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
} from './waterfront-kit.js';

import {
  TAU, V, standard, coastlineClosed, coastHeight, coastGeometry,
  random, resetWorldSeed, mesh, box, beam, mergeEntriesDirect, consolidate, dedupeStaticMaterials, freezeStaticSubtree,
  mineralTexture, massSeed, terrain, island,
} from './world/world-terrain-merge.js';
import {
  roof, house, ribbon, shoreline, pavilion, distantBridge,
  pineCrownGeometry, pine, scrollScenes, buildBambooRaftMesh,
} from './world/world-builders.js';

function* generateWorld(scene, { textures = true, quality = 'high' } = {}) {
  const step = (stage, percent, label, detail) => ({ stage, percent, label, detail });
  yield step('mountains', 4, '研墨调青 · 铺展宣绡与江河水脉', '调配石青石绿矿物设色，生成万里长卷底纹与水波着色器…');
  const detailScale = quality === 'low' ? .35 : quality === 'medium' ? .72 : 1;
  resetWorldSeed(72819);
  beginBambooCollector();
  const root = new THREE.Group();
  root.name = 'long-scroll-landscape';
  scene.add(root);
  const colliders = [], branches = [], waterMeshes = [], boats = [];
  const mineral = textures ? mineralTexture() : null, river = createRiver(), atmosphere = createAtmosphere();
  const homesteadTex = textures ? createHomesteadTextures() : null;
  const archTex = textures ? getSongArchTextures() : null;
  const boatMaterials = createBoatMaterials();
  const mats = {
    mountain: standard(0xffffff, { vertexColors: true, map: mineral, bumpMap: mineral, bumpScale: .065 }),
    earth: standard(0xffffff, { vertexColors: true, roughness: .94 }),
    rock: standard(0x698574, { map: mineral, bumpMap: mineral, bumpScale: .035 }),
    blueRock: standard(0x3a7b92, { map: mineral, bumpMap: mineral, bumpScale: .05 }),
    jadeRock: standard(0x5b917d, { map: mineral, bumpMap: mineral, bumpScale: .05 }),
    wood: standard(0x745b3f, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    woodLight: standard(0xad9364, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .020 }),
    darkWood: standard(0x3a4d42, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    roof: standard(0x3a5f56, { side: THREE.DoubleSide, roughness: .80, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .036 }),
    thatch: standard(0xb89f60, { side: THREE.DoubleSide, roughness: .95, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .16 }),
    thatchDark: standard(0x8e7b4b, { side: THREE.DoubleSide, roughness: .97, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .16 }),
    mudWall: standard(0xc9b487, { roughness: .95, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .08 }),
    wattleWall: standard(0xb7a06f, { roughness: .94, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .09 }),
    timber: standard(0x836844, { roughness: .86, map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    slate: standard(0x4a5962, { roughness: .82, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .032 }),
    stoneSlab: standard(0x788583, { roughness: .86, map: archTex?.ashlarMap ?? mineral, bumpMap: archTex?.ashlarBump ?? mineral, bumpScale: .032 }),
    flagstoneRoad: createSongRoadMaterial('flagstone'),
    gravelRoad: createSongRoadMaterial('gravel'),
    dirtRoad: createSongRoadMaterial('dirt'),
    reed: standard(0x7c8a52),
    reedTip: standard(0xc8bc8e),
    wall: standard(0xdcd1b6, { roughness: .88, map: archTex?.plasterMap ?? null, bumpMap: archTex?.plasterMap ?? null, bumpScale: .020 }),
    foliage: standard(0x2f5a43),
    sand: standard(0xb5a476, { roughness: .94, map: mineral, bumpMap: mineral, bumpScale: .025 }),
    window: standard(0x5e583c, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .012 }),
    water: river.material,
  };
  mats.mountain.userData.noCastShadow = true;
  mats.earth.userData.noCastShadow = true;
  applySongMountainShader(mats.mountain, { isEarth: false });
  applySongMountainShader(mats.earth, { isEarth: true });

  root.add(river, atmosphere.clouds);
  waterMeshes.push(river);
  resetStairAuditLog();

  // 废除旧版水平切片 mistPlanes（原 10 张 y=128/150/172m 的 1400×480 水平半透明矩形会在远景海湾拉出笔直半透明带并横切圆锥山体）；
  // 山腰烟岚全权交由 applySongMountainShader 三维曲面连续雾化与高空柔边流云自然呈现！
  const mistPlanes = [];

  function massPalette(index) {
    const a = massSeed(index, 11), b = massSeed(index, 17), c = massSeed(index, 23);
    const warm = new THREE.Color(0xb59863).offsetHSL((a - .5) * .028, (b - .5) * .06, (c - .5) * .05);
    const green = new THREE.Color(0x69915c).offsetHSL((b - .5) * .032, (a - .5) * .07, (c - .5) * .04);
    const jade = new THREE.Color(0x459476).offsetHSL((c - .5) * .028, (a - .5) * .08, (b - .5) * .04);
    const blue = new THREE.Color(0x287696).offsetHSL((a - .5) * .024, (b - .5) * .06, (c - .5) * .035);
    const deep = new THREE.Color(0x1a4c76).offsetHSL((c - .5) * .018, (a - .5) * .05, (b - .5) * .03);
    return { warm, green, jade, blue, deep };
  }

  // =========================================================================
  // Phase A: 统一山川水系地貌构建（所有陆地、山体、半岛、洲渚先入 surfaces 确定真实 groundAt）
  // =========================================================================
  const masses = [
    {
      x: -650, z: -300, rx: 165, rz: 100, height: 67,
      terraces: [
        { x: -642, z: -322, rx: 44, rz: 38, y: 44.0, slopeZ: -.055, slopeX: 0, strength: .985 },
        { x: -640, z: -280, rx: 36, rz: 28, y: 31.0, slopeZ: -.22, slopeX: 0, strength: .94 },
      ],
    },
    { x: -480, z: -270, rx: 105, rz: 105, height: 94 },
    {
      x: -260, z: -240, rx: 110, rz: 110, height: 96,
      terraces: [
        { x: -222, z: -218, rx: 42, rz: 36, y: 52.0, slopeZ: -.055, slopeX: 0, strength: .985 },
        { x: -220, z: -180, rx: 34, rz: 26, y: 38.5, slopeZ: -.22, slopeX: 0, strength: .94 },
        { x: -268, z: -178, rx: 22, rz: 18, y: 28.0, slopeZ: -.08, slopeX: 0, strength: .96 },
      ],
    },
    {
      x: SCENERY.mainPeak[0], z: SCENERY.mainPeak[2], rx: 98, rz: 108, height: SCENERY.mainPeak[1], mainPeak: true,
      terraces: [
        { x: -222, z: -218, rx: 42, rz: 36, y: 52.0, slopeZ: -.055, slopeX: 0, strength: .985 },
        { x: -220, z: -180, rx: 34, rz: 26, y: 38.5, slopeZ: -.22, slopeX: 0, strength: .94 },
      ],
    },
    { x: -95, z: -180, rx: 90, rz: 74, height: 63 },
    { x: -390, z: -145, rx: 82, rz: 50, height: 30 },
    { x: SCENERY.waterfall[0], z: SCENERY.waterfall[2], rx: 119, rz: 110, height: SCENERY.waterfall[1], channel: true },
    {
      x: 570, z: -245, rx: 115, rz: 99, height: 81,
      terraces: [
        { x: 575, z: -245, rx: 42, rz: 36, y: 36.0, slopeZ: -.055, slopeX: 0, strength: .985 },
        { x: 552, z: -198, rx: 22, rz: 18, y: 22.0, slopeZ: -.08, slopeX: 0, strength: .96 },
      ],
    },
    { x: 710, z: -330, rx: 180, rz: 113, height: 72 },
    { x: -820, z: -445, rx: 165, rz: 88, height: 58 },
    { x: -420, z: -450, rx: 160, rz: 80, height: 67 },
    { x: 30, z: -440, rx: 170, rz: 65, height: 31 },
    { x: 285, z: -430, rx: 120, rz: 68, height: 43 },
    { x: 650, z: -470, rx: 195, rz: 60, height: 50 },
    { x: -1110, z: -360, rx: 260, rz: 210, height: 180, alpineFalls: { u: -.10, v: -.26, rU: .14, rV: .115, dirV: 1 } },
    {
      x: -1530, z: -570, rx: 350, rz: 260, height: 260,
      terraces: [
        { x: -1490, z: -445, rx: 58, rz: 48, y: 52.0, slopeZ: -.09, slopeX: .01, strength: .985 },
        { x: -1572, z: -392, rx: 52, rz: 44, y: 29.5, slopeZ: -.11, slopeX: -.01, strength: .98 },
      ],
    },
    { x: -1970, z: -700, rx: 300, rz: 270, height: 350 },
    { x: -2410, z: -620, rx: 390, rz: 310, height: 420, alpineFalls: { u: .08, v: -.24, rU: .13, rV: .11, dirV: 1 } },
    {
      x: -2880, z: -760, rx: 330, rz: 260, height: 300,
      terraces: [
        { x: -2860, z: -565, rx: 48, rz: 42, y: 54.0, slopeZ: -.06, slopeX: 0, strength: .985 },
      ],
    },
    { x: -3190, z: -680, rx: 330, rz: 260, height: 245 },
    { x: -1260, z: -990, rx: 400, rz: 160, height: 240 },
    { x: -2200, z: -1000, rx: 470, rz: 155, height: 220 },
    { x: -2980, z: -1010, rx: 390, rz: 145, height: 190 },
    { x: -2100, z: 760, rx: 290, rz: 215, height: 185 },
    {
      x: -2820, z: 1080, rx: 350, rz: 250, height: 270,
      terraces: [
        { x: -2805, z: 965, rx: 58, rz: 48, y: 46.5, slopeZ: .09, slopeX: -.01, strength: .985 },
      ],
    },
    { x: -3260, z: 1260, rx: 250, rz: 260, height: 175 },
    // Mass 26: 半山古寺与山寺邻舍（内置自然山腰平坡台地，坡脚顺畅入江）
    {
      x: 1100, z: -340, rx: 290, rz: 210, height: 175, streamChannel: true,
      terraces: [
        { x: 1114, z: -230, rx: 68, rz: 54, y: 23.0, slopeZ: -.18, slopeX: -.015, strength: .98 },
        { x: 1106, z: -175, rx: 78, rz: 48, y: 11.5, slopeZ: -.24, slopeX: 0, strength: .92 },
      ],
    },
    {
      x: 1580, z: -540, rx: 360, rz: 250, height: 270,
      terraces: [
        { x: 1555, z: -415, rx: 58, rz: 48, y: 54.5, slopeZ: -.09, slopeX: -.01, strength: .985 },
        { x: 1638, z: -365, rx: 52, rz: 44, y: 28.0, slopeZ: -.11, slopeX: .01, strength: .98 },
      ],
    },
    { x: 2000, z: -660, rx: 330, rz: 270, height: 330 },
    // Mass 29: 东岭山居与临江栈道渡口（内置宽阔山腰缓坡台地与顺坡引道，西侧高耸天池悬瀑避开东坡山居）
    {
      x: 2460, z: -600, rx: 390, rz: 290, height: 470,
      alpineFalls: { u: -.28, v: -.24, rU: .13, rV: .11, dirV: 1 },
      terraces: [
        { x: 2560, z: -423, rx: 82, rz: 76, y: 31.5, slopeZ: -.18, slopeX: -.015, strength: .985 },
        { x: 2552, z: -358, rx: 92, rz: 56, y: 15.2, slopeZ: -.28, slopeX: 0, strength: .94 },
      ],
    },
    { x: 2930, z: -740, rx: 340, rz: 300, height: 370 },
    { x: 3280, z: -930, rx: 290, rz: 210, height: 250 },
    { x: 1390, z: -995, rx: 380, rz: 155, height: 210 },
    { x: 2230, z: -1000, rx: 470, rz: 155, height: 240 },
    { x: 3080, z: -1005, rx: 400, rz: 140, height: 180 },
    { x: 2040, z: 1910, rx: 310, rz: 230, height: 185 },
    { x: 2650, z: 1980, rx: 390, rz: 280, height: 285 },
    { x: 3280, z: 1940, rx: 340, rz: 250, height: 205 },
  ];

  // 北岸山脉鞍部余脉（自然衔接各大主峰，并在 x = -3680 劈开「云门穿山大峡口」贯通南北水道！）
  const northernSaddles = [
    { x: -6400, z: -560, rx: 440, rz: 250, height: 155 },
    {
      x: -5050, z: -620, rx: 460, rz: 260, height: 178,
      terraces: [{ x: -5020, z: -485, rx: 56, rz: 46, y: 38.5, slopeZ: -.09, slopeX: .01, strength: .985 }],
    },
    { x: -4120, z: -590, rx: 330, rz: 250, height: 228 },
    {
      x: -3260, z: -430, rx: 270, rz: 215, height: 215,
      terraces: [{ x: -3445, z: -435, rx: 44, rz: 38, y: 36.0, slopeZ: 0, slopeX: -.11, strength: .98 }],
    },
    {
      x: -800, z: -520, rx: 340, rz: 220, height: 125,
      terraces: [{ x: -642, z: -322, rx: 44, rz: 38, y: 44.0, slopeZ: -.055, slopeX: 0, strength: .985 }],
    },
    {
      x: 1600, z: -560, rx: 390, rz: 240, height: 195,
      terraces: [{ x: 1785, z: -455, rx: 48, rz: 42, y: 42.0, slopeZ: -.06, slopeX: 0, strength: .985 }],
    },
    { x: 3950, z: -680, rx: 460, rz: 260, height: 215 },
    {
      x: 4800, z: -660, rx: 440, rz: 250, height: 165,
      terraces: [
        { x: 4790, z: -520, rx: 56, rz: 46, y: 42.0, slopeZ: -.09, slopeX: 0, strength: .985 },
        { x: 4620, z: -495, rx: 48, rz: 42, y: 38.5, slopeZ: -.06, slopeX: 0, strength: .985 },
      ],
    },
    { x: 6050, z: -740, rx: 470, rz: 250, height: 145 },
    { x: 7200, z: -590, rx: 440, rz: 250, height: 185 },
    // 丹枫赤龙谷 360° 崇山峻岭四面合围峰群（怀抱中央潜龙幽潭 x≈5380, z≈-1555，使其深藏群山腹地而非浮于海面，且避让 x<=4350 与 x>=5850 航线端头）
    { x: 5380, z: -1950, rx: 430, rz: 280, height: 355 },
    { x: 4960, z: -1830, rx: 350, rz: 270, height: 310 },
    { x: 5780, z: -1830, rx: 335, rz: 265, height: 318 },
    { x: 4955, z: -1535, rx: 335, rz: 280, height: 285 },
    { x: 5765, z: -1560, rx: 295, rz: 235, height: 275 },
    { x: 5065, z: -1205, rx: 310, rz: 235, height: 258 },
    { x: 5380, z: -1195, rx: 285, rz: 230, height: 236 },
    { x: 5555, z: -1245, rx: 215, rz: 195, height: 228 },
    { x: 5260, z: -915, rx: 380, rz: 245, height: 215 },
  ];

  let waterfallTerrain, monasteryStreamTerrain;
  const terrainSurfaces = [], alpineWaterfallSurfaces = [];
  masses.push(...scrollBackdropMasses(), ...scrollExtendedMasses(), ...northernSaddles);

  const densityAt = x => {
    const scrollX = worldToScrollX(x);
    const segment = SCROLL_SEGMENTS.find(([from, to]) => scrollX >= from && scrollX < to);
    return segment ? segment[5] : .06;
  };

  const mossPositions = [];
  const halfMassIdx = Math.floor(masses.length / 2);
  for (let i = 0; i < masses.length; i++) {
    if (i === halfMassIdx) {
      yield step('mountains-core', 12, '皴染重峦 · 叠筑千峰竞秀', '刻画矾头主峰、折带岩脉与高山天池冰斗…');
    }
    const mass = masses[i];
    const retries = mass.scrollSegment === undefined ? 1 : 6;
    const atlasIndex = i < 9 || [14, 15, 17, 26, 27, 29, 36].includes(i);
    let made = null;
    for (let attempt = 0; attempt < retries; attempt++) {
      const colliderCount = colliders.length;
      made = terrain(root, { ...mass, seedIndex: i + attempt * 97, palette: massPalette(i) }, mats, colliders, atlasIndex);
      if (mass.pale) paleColorAttribute(made.mesh.geometry, mass.z < -700 ? .32 : .18);
      if (coastlineClosed(made.mesh.geometry)) break;
      root.remove(made.mesh);
      made.mesh.geometry.dispose();
      colliders.length = colliderCount;
      made = null;
    }
    if (made) {
      terrainSurfaces.push(made);
      if (i === 6) waterfallTerrain = made;
      if (i === 26) monasteryStreamTerrain = made;
      if (mass.alpineFalls) alpineWaterfallSurfaces.push(made);
      const segmentDensity = densityAt(mass.x);
      if (!mass.pale && mass.height > 55) {
        const mossCount = Math.round(Math.max(2, Math.min(48, segmentDensity * 330 * detailScale)));
        for (let k = 0; k < mossCount; k++) {
          const angle = massSeed(i, k + 101) * TAU, radius = .18 + massSeed(i, k + 111) * .56;
          const px = mass.x + Math.cos(angle) * radius * mass.rx, pz = mass.z + Math.sin(angle) * radius * mass.rz;
          const baseY = made.heightAt(px, pz);
          if (baseY < mass.height * .36) continue;
          // 采样四邻域最低高程，跳过陡峭网格弦切带并深嵌岩坡，彻底杜绝山腰悬空绿石块！
          const minNeighborY = Math.min(
            baseY,
            made.heightAt(px + 2.4, pz),
            made.heightAt(px - 2.4, pz),
            made.heightAt(px, pz + 2.4),
            made.heightAt(px, pz - 2.4),
          );
          if (baseY - minNeighborY > 1.85) continue;
          const mSize = .48 + massSeed(i, k + 121) * .68;
          mossPositions.push([px, minNeighborY - mSize * .22, pz, mSize]);
        }
      }
    }
  }

  yield step('mountains-far', 20, '远岫横云 · 合拢南北群山屏障', '推远南岸夹江峭壁、北山远黛与四隅山郭…');

  // 南岸远山主脊 + 千峰层叠段夹江峭壁 + 北山山后远黛屏障（合拢南北群山视野）
  const southRidgeSpecs = [
    ...districtSouthRidges(),
    [-2560, 580, 290, 175, 225],
    [-1320, 595, 270, 165, 210],
  ];
  for (let idx = 0; idx < southRidgeSpecs.length; idx++) {
    const [rx, rz, w, d, height] = southRidgeSpecs[idx];
    const isSouthGorgeFalls = rx === -2560 && rz === 580;
    const made = terrain(
      root,
      {
        x: rx,
        z: rz,
        rx: w,
        rz: d,
        height,
        alpineFalls: isSouthGorgeFalls ? { u: -.22, v: .24, rU: .13, rV: .11, dirV: -1 } : null,
        seedIndex: 400 + idx,
        palette: massPalette(Math.round(rx / 100) + 13),
      },
      mats,
      colliders,
      isSouthGorgeFalls,
    );
    if (rz > 980) paleColorAttribute(made.mesh.geometry, .18);
    terrainSurfaces.push(made);
    if (isSouthGorgeFalls) alpineWaterfallSurfaces.push(made);
  }
  for (let idx = 0; idx < NORTHERN_BACKDROP_RIDGES.length; idx++) {
    const [rx, rz, w, d, height] = NORTHERN_BACKDROP_RIDGES[idx];
    const made = terrain(root, { x: rx, z: rz, rx: w, rz: d, height, pale: true, seedIndex: 460 + idx, palette: massPalette(Math.round(rx / 100) + 41) }, mats, colliders, false);
    paleColorAttribute(made.mesh.geometry, .24);
    terrainSurfaces.push(made);
  }

  // 半岛矶头（江湾洲渚段调至双水道之间的洲渚带 z=350..380，绝不堵塞 z=620..720 南支航道）
  const peninsulaSpecs = districtPeninsulas().map(([px, pz, w, d, h]) => {
    if (px > 1600 && px < 4800 && pz > 420) return [px, 365, w * .92, 125, h];
    return [px, pz, w, d, h];
  });
  for (let idx = 0; idx < peninsulaSpecs.length; idx++) {
    const [rx, rz, w, d, height] = peninsulaSpecs[idx];
    const surface = terrain(root, { x: rx, z: rz, rx: w, rz: d, height, seedIndex: 520 + idx, palette: massPalette(Math.round(rx / 100) + 29) }, mats, colliders, false);
    terrainSurfaces.push(surface);
  }

  // 卷首与卷尾四隅远山屏障（真实连续山体取代旧版圆柱圆锥）
  const surroundSpecs = districtEdgeMountains();
  for (let idx = 0; idx < surroundSpecs.length; idx++) {
    const [mx, mz, rx, rz, height] = surroundSpecs[idx];
    const surface = terrain(root, { x: mx, z: mz, rx, rz, height, pale: true, seedIndex: 620 + idx, palette: massPalette(70 + idx) }, mats, colliders, false);
    paleColorAttribute(surface.mesh.geometry, .22);
    terrainSurfaces.push(surface);
  }

  yield step('plains-west', 28, '开疆平畴 · 塑形江南冲积沃野', '开凿九大冲积平原、蜿蜒内河水系与山麓坡积扇…');

  // 广袤冲积大平原与蜿蜒内陆大河（传入全部山脉锚点以塑形“山脚支脉余脉 -> 山前坡积扇 -> 层叠缓丘岗垄”丰富过渡带！）
  const foothillAnchors = terrainSurfaces.map(s => [s.x, s.z, s.rx, s.rz, Math.max(20, s.max[1])]);
  const alluvialPlainSurfaces = [];
  for (let pIdx = 0; pIdx < ALLUVIAL_PLAINS.length; pIdx++) {
    if (pIdx === Math.ceil(ALLUVIAL_PLAINS.length / 2)) {
      yield step('plains-east', 32, '疏浚川泽 · 贯通山阴平川与海门滩涂', '雕琢云朔山台、叠翠等高线梯田与海门渔港岸线…');
    }
    alluvialPlainSurfaces.push(
      buildAlluvialPlainSurface(root, ALLUVIAL_PLAINS[pIdx], mats, colliders, { coastGeometry, coastHeight }, textures, foothillAnchors),
    );
  }

  // 山脊苍松与青绿山石点缀
  const earlyMountainRocks = [];
  terrainSurfaces.filter((surface, index) => surface.components && (index < 9 || (index >= 14 && index < 42))).forEach(surface => {
    surface.components.forEach((p, i) => {
      const px = surface.x + p.x * surface.rx, pz = surface.z + (p.z + .12) * surface.rz;
      const py = surface.heightAt(px, pz);
      if (py > 5) pine(root, px, py - .15, pz, (.75 + random() * .68) * (surface.rx > 200 ? 1.55 : 1), mats, branches);
      if (i === 0 || i === 4) return;
      const xx = surface.x + (p.x + p.sx * .46) * surface.rx, zz = surface.z + (p.z + p.sz * .58) * surface.rz;
      const yy = surface.heightAt(xx, zz), size = 1.4 + random() * 1.5;
      if (yy > 2.5) {
        const cragGeoms = getCragRockGeometries();
        const rock = mesh(root, cragGeoms[i % cragGeoms.length], i % 2 ? mats.blueRock : mats.jadeRock, [xx, yy - size * .36, zz], [size * .95, size * .78, size * 1.35]);
        rock.rotation.y = .3 + i * .72;
        rock.rotation.z = (random() - .5) * .16;
        earlyMountainRocks.push({ mesh: rock, x: xx, z: zz, size });
      }
    });
  });

  yield step('islands', 37, '烟波洲渚 · 点染江心沙洲与瀑布飞泉', '生成五十二处沙洲群岛与百米高山悬瀑水网…');
  // 32 处核心洲渚（精确承接既有桥村、水磨、长桥与四大聚落）
  const shores = [
    [-390, -50, 61, 44], [-260, -45, 31, 25], [-445, -96, 46, 28], [-80, -104, 42, 22], [92, -60, 73, 25], [183, -84, 28, 16],
    [-600, 185, 85, 35], [560, 180, 95, 37], [685, 230, 67, 22],
    [-1120, 70, 104, 47], [-1430, 280, 150, 85], [-1730, 410, 175, 90], [-1980, 180, 100, 48], [-2300, 390, 170, 70], [-2650, 120, 120, 55], [-3070, 320, 155, 80],
    [-1860, 540, 76, 29], [-1550, 470, 63, 28], [-2170, 460, 87, 33], [-1260, 540, 72, 30], [-2700, 520, 85, 32],
    [1120, 105, 116, 54], [1490, 300, 150, 86], [1760, 140, 95, 42], [2040, 340, 166, 80], [2380, 110, 120, 50], [2700, 400, 160, 84], [3130, 200, 145, 75],
    [1710, 470, 80, 33], [2250, 550, 70, 27], [2920, 560, 85, 35], [1230, 620, 85, 34],
  ];

  // 按七大区段水系章法有机布置洲渚（卷首与平阔段彻底敞开 650~1100m 浩荡大江主航道！）
  const generatedShores = [
    // 卷首水口：洲渚退居南侧沙湾(z≈470..530)，令 z∈[-200,400] 成为浩浩汤汤的开阔大江！
    [-8750, 480, 110, 48, 2.0], [-7950, 510, 122, 52, 2.8], [-6680, 470, 105, 45, 2.2],
    // 江天渔村：主江与南支航道(z≈540..660)之间的错落渔浦群岛（避开 x=-3680 云门穿山水道南口！）
    [-6080, 340, 145, 68, 4.2], [-5620, 415, 125, 58, 2.6], [-5120, 355, 155, 72, 5.0],
    [-4640, 420, 132, 62, 3.2], [-4180, 345, 148, 66, 4.4], [-3390, 415, 126, 56, 2.8],
    // 江湾洲渚东段(3350..4680)：延续双水道洲渚链，南侧留通畅内河(z≈615..725)
    [3480, 260, 138, 64, 3.8], [3690, 475, 112, 50, 2.2], [3980, 335, 152, 72, 4.8],
    [4290, 485, 108, 48, 2.0], [4560, 310, 135, 62, 3.4],
    // 平阔烟波(4800..7200)：江心完全留白，仅在南岸远水天际点缀两叶孤屿（「大江浩渺、一苇横江」）
    [5580, 890, 68, 30, 6.5], [6480, 920, 62, 28, 5.8],
    // 卷尾人家(7200..9000)：山环水抱田园洲渚，承接归山村落
    [7420, 265, 142, 68, 2.8], [7860, 355, 158, 76, 3.6], [8320, 240, 136, 64, 2.5], [8760, 340, 148, 70, 3.2],
  ];

  const islandSurfaces = [
    ...shores.map(([x, z, rx, rz]) => island(root, x, z, rx, rz, mats, colliders, 0)),
    ...generatedShores.map(([x, z, rx, rz, relief = 0]) => island(root, x, z, rx, rz, mats, colliders, relief)),
  ];

  // 东邪「东海桃花岛」奇门落英秘岛（孤悬画卷极东无边大海，720m × 540m 宏阔海岛，x=10420, z=180，四望沧海无际！）
  const peachBlossomSurface = island(root, 10420, 180, 360, 270, mats, colliders, 24.5);

  // 所有山脉、广袤平原与岛屿全部汇总为统一权威地形表 surfaces（附 512m 空间网格加速，令百万次高程采样提速 30 倍）！
  const surfaces = [...terrainSurfaces, ...alluvialPlainSurfaces, ...islandSurfaces, peachBlossomSurface];
  const SURFACE_CELL = 512;
  const surfaceBuckets = new Map();
  for (const surface of surfaces) {
    const cx0 = Math.floor(surface.min[0] / SURFACE_CELL);
    const cx1 = Math.floor(surface.max[0] / SURFACE_CELL);
    const cz0 = Math.floor(surface.min[2] / SURFACE_CELL);
    const cz1 = Math.floor(surface.max[2] / SURFACE_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = cx * 8192 + cz;
        let list = surfaceBuckets.get(key);
        if (!list) { list = []; surfaceBuckets.set(key, list); }
        list.push(surface);
      }
    }
  }
  const groundAt = (x, z) => {
    let height = -.32;
    const list = surfaceBuckets.get(Math.floor(x / SURFACE_CELL) * 8192 + Math.floor(z / SURFACE_CELL));
    if (!list) return height;
    for (let i = 0; i < list.length; i++) {
      const surface = list[i];
      if (x >= surface.min[0] && x <= surface.max[0] && z >= surface.min[2] && z <= surface.max[2]) {
        const h = surface.heightAt(x, z);
        if (h > height) height = h;
      }
    }
    return height;
  };

  // 预先追踪全卷每一条瀑布溪涧与高山天池湖域并挂载到 groundAt，确保任何房屋、水磨与农家大院绝不侵占瀑布溪流！
  const waterfallStreams = [];
  const waterfallTarns = [];
  if (waterfallTerrain?.channelPoints?.length) {
    waterfallStreams.push({ points: waterfallTerrain.channelPoints, halfWidth: 5.5 });
  }
  if (monasteryStreamTerrain?.channelPoints?.length) {
    waterfallStreams.push({ points: monasteryStreamTerrain.channelPoints, halfWidth: 5.5 });
  }
  [waterfallTerrain, monasteryStreamTerrain, ...alpineWaterfallSurfaces].forEach(surf => {
    if (!surf?.tarnSpec) return;
    const ts = surf.tarnSpec;
    waterfallTarns.push({
      cx: surf.x + ts.u * surf.rx,
      cz: surf.z + ts.v * surf.rz,
      rx: surf.rx * ts.rU + 12,
      rz: surf.rz * ts.rV + 12,
    });
  });
  const alpineWaterfallPaths = alpineWaterfallSurfaces.map(surf => {
    if (!surf?.channelPoints || surf.channelPoints.length < 4) return null;
    const dirZ = surf.tarnSpec?.dirV ?? 1;
    const rawPts = [];
    let prevY = Infinity;
    for (const [px, , pz] of surf.channelPoints) {
      const g = groundAt(px, pz);
      if (g <= -.12 && rawPts.length >= 3) {
        rawPts.push([px, .04, pz]);
        prevY = .04;
        break;
      }
      const nextY = Math.min(prevY - .04, Math.max(.08, g + .24));
      rawPts.push([px, nextY, pz]);
      prevY = nextY;
    }
    for (let step = 0; step < 140 && prevY > .10; step++) {
      const last = rawPts.at(-1);
      let best = null;
      for (let s = 0; s < 17; s++) {
        const ang = (s / 16 - .5) * Math.PI * 1.15;
        const nx = last[0] + Math.sin(ang) * 2.8;
        const nz = last[2] + Math.cos(ang) * dirZ * 2.8;
        const ng = groundAt(nx, nz);
        if (!best || ng < best[3]) best = [nx, Math.max(.04, Math.min(prevY - .03, ng + .22)), nz, ng];
      }
      if (!best || best[3] > prevY + .35) break;
      rawPts.push([best[0], best[1], best[2]]);
      prevY = best[1];
      if (best[3] <= -.10) {
        rawPts[rawPts.length - 1][1] = .04;
        prevY = .04;
        break;
      }
    }
    if (rawPts.length < 6 || rawPts.at(-1)[1] > .8) return null;
    waterfallStreams.push({ points: rawPts, halfWidth: 6.5 });
    return rawPts;
  });
  groundAt.waterfallStreams = waterfallStreams;
  groundAt.isNearWaterfall = (px, pz, pad = 9.0) => {
    for (const tarn of waterfallTarns) {
      const ux = (px - tarn.cx) / (tarn.rx + pad);
      const uz = (pz - tarn.cz) / (tarn.rz + pad);
      if (ux * ux + uz * uz <= 1) return true;
    }
    for (const stream of waterfallStreams) {
      const pts = stream?.points;
      if (!pts || pts.length < 2) continue;
      const limitSq = ((stream.halfWidth ?? 5.5) + pad) ** 2;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1][0], az = pts[i - 1][2];
        const bx = pts[i][0], bz = pts[i][2];
        const vx = bx - ax, vz = bz - az;
        const lenSq = vx * vx + vz * vz || 1e-6;
        const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
        const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
        if (dx * dx + dz * dz < limitSq) return true;
      }
    }
    return false;
  };

  // 水田与硬质铺装禁草空间哈希索引（供草甸、野花、林木与村落植被 O(1) 查询，彻底杜绝稻田与道路长草！）
  const paddyPlots = [];
  const paddyBuckets = new Map();
  const PADDY_CELL = 24;
  const pointInTri2D = (px, pz, ax, az, bx, bz, cx, cz) => {
    const d1 = (px - bx) * (az - bz) - (ax - bx) * (pz - bz);
    const d2 = (px - cx) * (bz - cz) - (bx - cx) * (pz - cz);
    const d3 = (px - ax) * (cz - az) - (cx - ax) * (pz - az);
    const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(hasNeg && hasPos);
  };
  const distSqToSeg2D = (px, pz, ax, az, bx, bz) => {
    const vx = bx - ax, vz = bz - az;
    const l2 = vx * vx + vz * vz || 1e-6;
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
    const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
    return dx * dx + dz * dz;
  };
  groundAt.paddyPlots = paddyPlots;
  groundAt.addPaddyPlot = (q00, q10, q11, q01, maybeYaw = 0) => {
    if (!Array.isArray(q00)) {
      const cx0 = Number(q00), cz0 = Number(q10);
      const hw = Number(q11) || 8, hd = Number(q01) || 8;
      if (!Number.isFinite(cx0) || !Number.isFinite(cz0)) return;
      const ca = Math.cos(maybeYaw || 0), sa = Math.sin(maybeYaw || 0);
      const rot = (lx, lz) => [cx0 + lx * ca - lz * sa, cz0 + lx * sa + lz * ca];
      q00 = rot(-hw, -hd);
      q10 = rot(hw, -hd);
      q11 = rot(hw, hd);
      q01 = rot(-hw, hd);
    }
    if (!Array.isArray(q00) || !Array.isArray(q10) || !Array.isArray(q11) || !Array.isArray(q01)) return;
    const minX = Math.min(q00[0], q10[0], q11[0], q01[0]);
    const maxX = Math.max(q00[0], q10[0], q11[0], q01[0]);
    const minZ = Math.min(q00[1], q10[1], q11[1], q01[1]);
    const maxZ = Math.max(q00[1], q10[1], q11[1], q01[1]);
    if (!Number.isFinite(minX) || !Number.isFinite(maxZ)) return;
    const cx = (q00[0] + q10[0] + q11[0] + q01[0]) * 0.25;
    const cz = (q00[1] + q10[1] + q11[1] + q01[1]) * 0.25;
    const y = groundAt(cx, cz);
    const plot = { q: [q00, q10, q11, q01], minX, maxX, minZ, maxZ, cx, y, cz };
    paddyPlots.push(plot);
    const c0 = Math.floor((minX - 3) / PADDY_CELL), c1 = Math.floor((maxX + 3) / PADDY_CELL);
    const r0 = Math.floor((minZ - 3) / PADDY_CELL), r1 = Math.floor((maxZ + 3) / PADDY_CELL);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = `${c},${r}`;
        let list = paddyBuckets.get(key);
        if (!list) { list = []; paddyBuckets.set(key, list); }
        list.push(plot);
      }
    }
  };
  groundAt.isInPaddy = (px, pz, margin = 1.25) => {
    if (!Number.isFinite(px) || !Number.isFinite(pz)) return false;
    const m = Math.max(0, margin);
    const mSq = m * m;
    const cellReach = m <= 3 ? 0 : Math.ceil((m - 3) / PADDY_CELL);
    const baseC = Math.floor(px / PADDY_CELL);
    const baseR = Math.floor(pz / PADDY_CELL);
    const seen = cellReach > 0 ? new Set() : null;
    for (let r = baseR - cellReach; r <= baseR + cellReach; r++) {
      for (let c = baseC - cellReach; c <= baseC + cellReach; c++) {
        const list = paddyBuckets.get(`${c},${r}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (seen) {
            if (seen.has(p)) continue;
            seen.add(p);
          }
          if (px < p.minX - m || px > p.maxX + m || pz < p.minZ - m || pz > p.maxZ + m) continue;
          const [a, b, cPt, d] = p.q;
          if (
            pointInTri2D(px, pz, a[0], a[1], b[0], b[1], cPt[0], cPt[1]) ||
            pointInTri2D(px, pz, a[0], a[1], cPt[0], cPt[1], d[0], d[1])
          ) return true;
          if (m > 0) {
            if (
              distSqToSeg2D(px, pz, a[0], a[1], b[0], b[1]) <= mSq ||
              distSqToSeg2D(px, pz, b[0], b[1], cPt[0], cPt[1]) <= mSq ||
              distSqToSeg2D(px, pz, cPt[0], cPt[1], d[0], d[1]) <= mSq ||
              distSqToSeg2D(px, pz, d[0], d[1], a[0], a[1]) <= mSq
            ) return true;
          }
        }
      }
    }
    return false;
  };
  groundAt.obbOverlapsPaddy = (cx, cz, hw, hd, yaw = 0, margin = 0.6) => {
    if (!Number.isFinite(cx) || !Number.isFinite(cz) || paddyPlots.length === 0) return false;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const rotX = (u, v) => cx + u * ca + v * sa;
    const rotZ = (u, v) => cz - u * sa + v * ca;
    const probeOffsets = [
      [0, 0],
      [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd],
      [0, -hd], [0, hd], [-hw, 0], [hw, 0],
    ];
    for (let i = 0; i < probeOffsets.length; i++) {
      const [u, v] = probeOffsets[i];
      if (groundAt.isInPaddy(rotX(u, v), rotZ(u, v), margin)) return true;
    }
    const extX = Math.abs(hw * ca) + Math.abs(hd * sa) + margin;
    const extZ = Math.abs(hw * sa) + Math.abs(hd * ca) + margin;
    const c0 = Math.floor((cx - extX - 3) / PADDY_CELL);
    const c1 = Math.floor((cx + extX + 3) / PADDY_CELL);
    const r0 = Math.floor((cz - extZ - 3) / PADDY_CELL);
    const r1 = Math.floor((cz + extZ + 3) / PADDY_CELL);
    const seen = new Set();
    const limU = hw + margin, limV = hd + margin;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const list = paddyBuckets.get(`${c},${r}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (seen.has(p)) continue;
          seen.add(p);
          if (p.maxX < cx - extX || p.minX > cx + extX || p.maxZ < cz - extZ || p.minZ > cz + extZ) continue;
          const pts = p.q;
          for (let k = 0; k <= 4; k++) {
            const wx = k === 4 ? p.cx : pts[k][0];
            const wz = k === 4 ? p.cz : pts[k][1];
            const dx = wx - cx, dz = wz - cz;
            const lu = dx * ca - dz * sa;
            const lv = dx * sa + dz * ca;
            if (Math.abs(lu) <= limU && Math.abs(lv) <= limV) return true;
          }
        }
      }
    }
    return false;
  };

  const pavedZones = [];
  const pavedBuckets = new Map();
  const PAVED_CELL = 24;
  groundAt.pavedZones = pavedZones;
  groundAt.addPavedZone = (minX, maxX, minZ, maxZ) => {
    const loX = Math.min(minX, maxX), hiX = Math.max(minX, maxX);
    const loZ = Math.min(minZ, maxZ), hiZ = Math.max(minZ, maxZ);
    const zone = { minX: loX, maxX: hiX, minZ: loZ, maxZ: hiZ };
    pavedZones.push(zone);
    const c0 = Math.floor((loX - 3) / PAVED_CELL), c1 = Math.floor((hiX + 3) / PAVED_CELL);
    const r0 = Math.floor((loZ - 3) / PAVED_CELL), r1 = Math.floor((hiZ + 3) / PAVED_CELL);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = `${c},${r}`;
        let list = pavedBuckets.get(key);
        if (!list) { list = []; pavedBuckets.set(key, list); }
        list.push(zone);
      }
    }
  };
  groundAt.isInPavedZone = (px, pz, margin = 0.85) => {
    const key = `${Math.floor(px / PAVED_CELL)},${Math.floor(pz / PAVED_CELL)}`;
    const list = pavedBuckets.get(key);
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      if (px >= z.minX - margin && px <= z.maxX + margin && pz >= z.minZ - margin && pz <= z.maxZ + margin) return true;
    }
    return false;
  };

  // 水际烟波拍岸与岛岸植被
  const shoreMaterial = createShorelineMaterial(mats.water.uniforms.time);
  const shoreNoise = value => { const n = Math.sin(value * 12.9898 + 7.71) * 43758.5453; return n - Math.floor(n); };
  for (const surface of islandSurfaces) {
    shoreline(root, surface, shoreMaterial);
    const count = surface.x === 92 ? 12 : Math.max(6, Math.round(surface.rx * .12));
    for (let i = 0; i < Math.max(2, Math.round(count * detailScale)); i++) {
      const px = surface.x + (random() - .5) * surface.rx * 1.25, pz = surface.z + (random() - .5) * surface.rz * .82;
      const py = groundAt(px, pz);
      if (py > .85) pine(root, px, py - .04, pz, .72 + random() * 1.1, mats, branches);
    }
  }
  shoreline(root, peachBlossomSurface, shoreMaterial);

  // 苔点实例化（北宋攒点山林灌丛与苍苔叶簇，0 多面体石球！）
  if (mossPositions.length > 0) {
    const mPos = [], mCol = [], mIdx = [];
    const cRoot = new THREE.Color(0x1b3728);
    const cMid = new THREE.Color(0x2d583d);
    const cTip = new THREE.Color(0x528255);
    const cTmp = new THREE.Color();
    for (let b = 0; b < 11; b++) {
      const a = (b / 11) * TAU + (b % 2) * 0.19;
      const tilt = 0.34 + (b % 3) * 0.24;
      const ca = Math.cos(a), sa = Math.sin(a);
      const len = 0.88 + (b % 4) * 0.14;
      const hw = 0.24;
      const px = -sa * hw, pz = ca * hw;
      const v0 = mPos.length / 3;
      mPos.push(
        ca * 0.10 - px * 0.65, -0.18, sa * 0.10 - pz * 0.65,
        ca * 0.10 + px * 0.65, -0.18, sa * 0.10 + pz * 0.65,
        ca * len * 0.56 - px, len * Math.cos(tilt) * 0.58, sa * len * 0.56 - pz,
        ca * len * 0.56 + px, len * Math.cos(tilt) * 0.58, sa * len * 0.56 + pz,
        ca * len * Math.sin(tilt + 0.35), len * Math.cos(tilt * 0.82), sa * len * Math.sin(tilt + 0.35),
      );
      cTmp.copy(cMid).lerp(cTip, (b % 3) * 0.35);
      mCol.push(
        cRoot.r, cRoot.g, cRoot.b,
        cRoot.r, cRoot.g, cRoot.b,
        cMid.r, cMid.g, cMid.b,
        cMid.r, cMid.g, cMid.b,
        cTmp.r, cTmp.g, cTmp.b,
      );
      mIdx.push(v0, v0 + 1, v0 + 3, v0, v0 + 3, v0 + 2, v0 + 2, v0 + 3, v0 + 4);
    }
    const mossGeometry = new THREE.BufferGeometry();
    mossGeometry.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    mossGeometry.setAttribute('color', new THREE.Float32BufferAttribute(mCol, 3));
    mossGeometry.setIndex(mIdx);
    mossGeometry.computeVertexNormals();
    const mossMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: .90,
      side: THREE.DoubleSide,
    });
    const moss = new THREE.InstancedMesh(mossGeometry, mossMaterial, mossPositions.length);
    const mossMatrix = new THREE.Matrix4();
    const mossQuat = new THREE.Quaternion();
    const mossUp = new THREE.Vector3(0, 1, 0);
    mossPositions.forEach(([x, y, z, size], index) => {
      mossQuat.setFromAxisAngle(mossUp, (index * 2.39996) % TAU);
      mossMatrix.compose(new THREE.Vector3(x, y + size * 0.08, z), mossQuat, new THREE.Vector3(size * 1.12, size * .88, size * 1.12));
      moss.setMatrixAt(index, mossMatrix);
    });
    moss.instanceMatrix.needsUpdate = true;
    moss.name = 'painted-moss-dots';
    root.add(moss);
  }

  // 分区生态植被（苍松、潇湘修竹、浅滩荻芦，全部严格检验真实 groundAt 高程）
  // 分区生态植被（苍松、潇湘修竹 + 移植自 What the water keeps 的 14 羽芒荻芦花穗、天鹅绒香蒲与黄菖蒲）
  const waterfrontTime = uniform(0);
  const waterfrontFlora = createWaterfrontFlora({
    root,
    groundAt,
    islandSurfaces,
    plains: ALLUVIAL_PLAINS,
    detailScale,
    timeUniform: waterfrontTime,
  });
  {
    const vegetationZones = [[-9600, -4300, 'pine'], [-4300, -400, 'bamboo'], [-400, 3400, 'reed'], [3400, 9600, 'mixed']];
    const vegetationAt = x => vegetationZones.find(([from, to]) => x >= from && x < to)?.[2] ?? 'mixed';
    const addBambooClump = (x, z, s) => addSongBambooClump(root, x, z, s, mats, groundAt, detailScale);
    const addReedClump = (x, z, s) => {
      const count = Math.max(4, Math.round((8 + shoreNoise(s) * 6) * detailScale));
      for (let k = 0; k < count; k++) {
        const px = x + (shoreNoise(s + k * 3) - .5) * 7, pz = z + (shoreNoise(s + k * 5) - .5) * 7;
        const ground = groundAt(px, pz);
        if (ground > .22 || ground < -.55) continue;
        const height = 1.7 + shoreNoise(s + k * 7) * 1.5;
        const lean = (shoreNoise(s + k * 9) - .5) * .32;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(.032, .052, height * .82, 4), mats.reed);
        stalk.name = 'reed-stalk';
        stalk.position.set(px, .12 + height * .41, pz);
        stalk.rotation.z = lean;
        root.add(stalk);
        if (k % 3 === 0) {
          const head = new THREE.Mesh(new THREE.ConeGeometry(.068, height * .3, 4), mats.reedTip);
          head.name = 'reed-head';
          head.position.set(px + lean * .18, .12 + height * .88, pz);
          head.rotation.z = lean;
          root.add(head);
        }
      }
    };
    islandSurfaces.forEach((surface, index) => {
      const zone = vegetationAt(surface.x);
      for (let k = 0; k < Math.max(2, Math.round(7 * detailScale)); k++) {
        const radius = zone === 'reed' ? .92 + shoreNoise(index * 13 + k) * .12 : .52 + shoreNoise(index * 11 + k) * .3;
        const angle = shoreNoise(index * 7 + k) * TAU;
        const px = surface.x + Math.cos(angle) * surface.rx * radius, pz = surface.z + Math.sin(angle) * surface.rz * radius;
        const ground = groundAt(px, pz);
        if (zone === 'pine' || zone === 'mixed') {
          if (ground > 1.15) pine(root, px, ground - .08, pz, .95 + shoreNoise(index * 13 + k) * .75, mats, branches);
        } else if (zone === 'bamboo') {
          if (ground > .85) addBambooClump(px, pz, index * 19 + k);
        } else if (ground < .22 && ground > -.5) {
          addReedClump(px, pz, index * 23 + k);
        }
      }
    });
  }

  // =========================================================================
  // Phase B: 人文村落、桥梁码头、镜面水田、舟楫航标与精雕宋代点景人物动物
  // =========================================================================
  const settlements = [[-1430, 280], [-1730, 410], [1490, 300], [2700, 400]];
  const roads = [];
  groundAt.roadsRef = roads;
  const collisionGuard = createWorldCollisionGuard({ roads });
  groundAt.collisionGuard = collisionGuard;
  const roadCorridorGuard = createRoadCorridorGuard({
    cellSize: 24,
    waterCheck: (x, z) => groundAt(x, z) < 0.32,
  });
  groundAt.roadCorridorGuard = roadCorridorGuard;
  function road(points, width = 2.4) {
    const sampled = [];
    for (let i = 1; i < points.length; i++) {
      const segLen = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      const steps = Math.max(12, Math.ceil(segLen / 1.5));
      for (let j = 0; j < steps; j++) {
        const t = j / steps, x = THREE.MathUtils.lerp(points[i - 1][0], points[i][0], t), z = THREE.MathUtils.lerp(points[i - 1][1], points[i][1], t);
        sampled.push([x, groundAt(x, z) + .035, z]);
      }
    }
    const last = points.at(-1);
    sampled.push([last[0], groundAt(...last) + .035, last[1]]);
    const roadMat = width >= 2.5 ? mats.gravelRoad : mats.dirtRoad;
    const roadMesh = ribbon(root, sampled, width, roadMat);
    roads.push({ mesh: roadMesh, samples: sampled, width });
    collisionGuard.syncRoads();
    return roadMesh;
  }
  road([[-428, -34], [-411, -34], [-398, -31], [-385, -36], [-367, -35]], 2.6);
  road([[-393, -75], [-396, -61], [-392, -47], [-391, -32], [-390, -20]], 2.0);
  road([[-255, -35], [-246, -45], [-253, -54]], 2.2);
  road([[-392, -47], [-384, -52], [-374, -54], [-365, -52]], 1.35);
  road([[-396, -61], [-398, -68], [-400, -69]], 1.2);
  for (const [x, z] of settlements) {
    road([[x - 42, z - 6], [x + 26, z - 6], [x + 40.5, z + 1.0]], 3.1);
    road([[x - 4, z - 31], [x - 4, z + 30]], 2.6);
  }
  road([[1525, 294], [1542, 280], [1560, 270]], 3);
  road([[1720, 155], [1745, 145], [1770, 140]], 3);

  const buildings = [];
  groundAt.buildingsRef = buildings;
  const bridgeVillageVariants = [0, 1, 2, 5, 3, 6, 1, 4, 7, 2, 8, 9];
  const bridgeVillage = [[-416, -44, 1.04, .12], [-402, -45, .87, -.13], [-376, -46, 1.07, .17], [-366, -56.4, .95, -.12], [-381, -62, 1.12, .14], [-371, -72, .86, -.17], [-400, -72.6, .96, .11], [-414, -65, .98, -.10], [-423, -55, .83, .18], [-381, -75, .90, .08], [-428, -39.6, .81, -.14], [-405, -58, .93, .20]];
  bridgeVillage.forEach(([x, z, size, angle], idx) => {
    let placed = null;
    try {
      placed = house(root, x, z, size, mats, colliders, groundAt, angle, .5, bridgeVillageVariants[idx]);
    } catch {
      for (let r = 1.0; r <= 9.0 && !placed; r += 1.0) {
        for (let aStep = 0; aStep < 12 && !placed; aStep++) {
          const a = (aStep / 12) * TAU;
          try {
            placed = house(root, x + Math.cos(a) * r, z + Math.sin(a) * r, size, mats, colliders, groundAt, angle, .5, bridgeVillageVariants[idx]);
          } catch {}
        }
      }
    }
    if (placed) buildings.push(placed);
  });
  for (const [hx, hz, hs] of [[-429, -62, .95], [-363, -67, 1.02]]) {
    const hg = groundAt(hx, hz);
    if (hg > .9) {
      buildAuthenticHaystack(root, hx, hg, hz, hs, mats, { mesh, beam });
    }
  }
  for (let i = 0; i < 7; i++) {
    try {
      buildings.push(house(root, 534 + i * 6.8, 177 + (i % 2) * 7.5, .76 + random() * .22, mats, colliders, groundAt, .22 + (i % 3 - 1) * .12, .5, [1, 2, 0, 5, 6, 7, 4][i]));
    } catch {}
  }
  for (let i = 0; i < 5; i++) {
    try {
      buildings.push(house(root, 76 + i * 7.2, -59 + (i % 2) * 5.2, .62 + random() * .18, mats, colliders, groundAt, -.28, .5, [1, 6, 0, 2, 5][i]));
    } catch {}
  }
  const settlementVariants = [1, 0, 2, 5, 6, 4, 7, 1, 8, 3, 2, 9, 5, 6, 0, 1, 7, 2];
  for (const [cx, cz] of settlements) {
    // 18 栋紧凑聚族民居（严格避开 z=cz-6 与 x=cx-4 十字主街，茅瓦相间、街巷绵密）
    const homes = [
      [-38, -15], [-28, -14], [-18, -15], [5, -15], [15, -14], [25, -15], [35, -16],
      [-36, 4], [-26, 5], [-15, 4], [5, 4], [15, 5], [26, 4], [36, 6],
      [-31, -24], [19, -24], [-24, 16], [18, 16],
    ];
    for (let i = 0; i < homes.length; i++) {
      const [dx, dz] = homes[i], x = cx + dx, z = cz + dz;
      try {
        buildings.push(house(root, x, z, .84 + random() * .26, mats, colliders, groundAt, (random() - .5) * .32, .5, settlementVariants[i % settlementVariants.length]));
      } catch {}
    }
    for (const [hdx, hdz] of [[-44, -14], [42, -14], [-34, 18], [29, 17]]) {
      const hx = cx + hdx, hz = cz + hdz, hg = groundAt(hx, hz);
      if (hg > .95) {
        buildAuthenticHaystack(root, hx, hg, hz, 1.0, mats, { mesh, beam });
      }
    }
    pavilion(root, cx + 47, cz + 4, 1.3, mats, colliders, groundAt);
  }

  const distantBridges = [distantBridge(root, [1560, 270], [1720, 155], mats, colliders, groundAt)];

  const wfMatsMain = getWaterfrontPropMaterials(mats);
  const pilingWaterPoints = [];
  const bridge = new THREE.Group();
  root.add(bridge);
  const bx = SCENERY.bridge.x, bz = SCENERY.bridge.z, bh = 6.4;
  const entranceX = [-367, -255], entrances = entranceX.map(x => [x, groundAt(x, bz) + .05, bz]);
  const heightAt = x => (x < -335 ? THREE.MathUtils.lerp(entrances[0][1], bh, (x - entranceX[0]) / (-335 - entranceX[0])) : x > -285 ? THREE.MathUtils.lerp(bh, entrances[1][1], (x + 285) / (entranceX[1] + 285)) : bh);
  const bridgeSamples = Array.from({ length: 57 }, (_, i) => {
    const x = THREE.MathUtils.lerp(...entranceX, i / 56);
    return [x, heightAt(x), bz];
  });
  const bridgeDeck = ribbon(bridge, bridgeSamples, 3.8, mats.woodLight);
  bridgeDeck.name = 'bridge-deck';
  const pierFeet = [];
  for (let i = 1; i < bridgeSamples.length; i++) {
    const a = bridgeSamples[i - 1], b = bridgeSamples[i], length = V(b).distanceTo(V(a));
    const midX = (a[0] + b[0]) / 2, midY = (a[1] + b[1]) / 2;
    const pitchZ = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const slab = box(bridge, [length, .28, 3.8], [midX, midY - .14, bz], mats.wood);
    slab.rotation.z = pitchZ;
    colliders.push({ type: 'box', min: [a[0], Math.min(a[1], b[1]) - .28, bz - 1.9], max: [b[0], Math.max(a[1], b[1]), bz + 1.9] });
    // 风化横铺木板肌理与桥侧双纵梁（置于 root 上，严格保持 bridge 中心桥洞净高 bh - 0.28 不变）
    for (let s = 0; s < 3; s++) {
      const st = (s + .5) / 3;
      const sx = THREE.MathUtils.lerp(a[0], b[0], st), sy = THREE.MathUtils.lerp(a[1], b[1], st);
      const slat = box(root, [length * .29, .08, 3.92 + ((i + s) % 3 - 1) * .06], [sx, sy - .06, bz], (i + s) % 2 ? mats.wood : (mats.timber ?? mats.woodLight));
      slat.rotation.z = pitchZ;
    }
    for (const zBeam of [bz - 1.56, bz + 1.56]) {
      beam(root, [a[0], a[1] - .31, zBeam], [b[0], b[1] - .31, zBeam], .085, mats.darkWood, 6);
    }
  }
  for (const x of [-325, -295]) {
    for (const z of [bz - 1.3, bz + 1.3]) {
      if (groundAt(x, z) > .05) throw new Error('桥墩必须位于水道内');
      const foot = [x, -.45, z];
      pierFeet.push(foot);
      pilingWaterPoints.push([x, 0, z, .23]);
      beam(bridge, foot, [x, bh - .28, z], .22, mats.darkWood);
      beam(root, [x, -.45, z], [x, .42, z], .245, wfMatsMain.wetMossTimber, 8);
      colliders.push({ type: 'box', min: [x - .22, -.45, z - .22], max: [x + .22, bh - .28, z + .22] });
      beam(bridge, [x - 3, bh - .3, z], [x, bh - 2.3, z], .13, mats.wood);
      beam(bridge, [x + 3, bh - .3, z], [x, bh - 2.3, z], .13, mats.wood);
    }
    // 桥墩横向交叉剪刀撑
    beam(root, [x, .55, bz - 1.28], [x, bh - 1.1, bz + 1.28], .075, mats.wood, 6);
    beam(root, [x, .55, bz + 1.28], [x, bh - 1.1, bz - 1.28], .075, mats.wood, 6);
  }
  for (const side of [-1, 1]) {
    const rail = bridgeSamples.map(([x, y, z]) => [x, y + 1.05, z + side * 1.75]);
    for (let i = 0; i < rail.length; i += 2) {
      beam(bridge, [rail[i][0], rail[i][1] - 1.05, rail[i][2]], rail[i], .055, mats.darkWood);
      if (i + 2 < rail.length) {
        addCatenaryRope(
          root,
          [rail[i][0], rail[i][1] - .36, rail[i][2]],
          [rail[i + 2][0], rail[i + 2][1] - .36, rail[i + 2][2]],
          .10,
          .018,
          wfMatsMain.hempRope,
          5,
        );
      }
    }
    for (let i = 1; i < rail.length; i++) {
      beam(bridge, rail[i - 1], rail[i], .065, mats.wood);
      beam(bridge, rail[i - 1].map((v, a) => (a === 1 ? v - .55 : v)), rail[i].map((v, a) => (a === 1 ? v - .55 : v)), .035, mats.wood);
    }
  }
  // 桥侧斜探叉木垂挂竹编鱼篓与桥头弯钩风灯
  for (const [tx, sideZ] of [[-336, 1], [-322, -1], [-298, 1], [-282, -1]]) {
    addHangingCrookTrap(root, tx, heightAt(tx), bz + sideZ * 1.82, 0, sideZ, mats);
  }
  addSwanNeckDockLantern(root, -363, heightAt(-363), bz + 1.82, -.35, .94, mats, true);
  addSwanNeckDockLantern(root, -259, heightAt(-259), bz - 1.82, .35, -.94, mats, false);
  for (const x of [bx - 2.5, bx + 2.5]) for (const z of [bz - 1.4, bz + 1.4]) beam(bridge, [x, bh, z], [x, bh + 3.64, z], .11, mats.darkWood);
  for (const z of [bz - 1.4, bz + 1.4]) beam(bridge, [bx - 2.6, bh + 3.55, z], [bx + 2.6, bh + 3.55, z], .12, mats.darkWood);
  for (const x of [bx - 2.5, bx + 2.5]) beam(bridge, [x, bh + 3.55, bz - 1.5], [x, bh + 3.55, bz + 1.5], .10, mats.darkWood);
  roof(bridge, 6.5, 5.4, 1.5, [bx, bh + 3.3, bz], mats);

  const dockEntrance = [-390, groundAt(-390, -20) + .05, -20], dockEnd = [-390, 1.92, 12];
  const dockSamples = Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    return [-390, THREE.MathUtils.lerp(dockEntrance[1], dockEnd[1], t), THREE.MathUtils.lerp(-20, 12, t)];
  });
  const dockDeck = ribbon(root, dockSamples, 3.5, mats.woodLight);
  dockDeck.name = 'dock-deck';
  for (let i = 1; i < dockSamples.length; i++) {
    const a = dockSamples[i - 1], b = dockSamples[i], length = V(b).distanceTo(V(a));
    const pitchX = -Math.atan2(b[1] - a[1], b[2] - a[2]);
    const plank = box(root, [3.5, .20, length], [-390, (a[1] + b[1]) / 2 - .11, (a[2] + b[2]) / 2], mats.wood);
    plank.rotation.x = pitchX;
    // 风化错落横铺木板条与两侧承重夹桩纵梁（复刻 What the water keeps 栈桥质感）
    for (let s = 0; s < 3; s++) {
      const st = (s + .5) / 3;
      const sy = THREE.MathUtils.lerp(a[1], b[1], st), sz = THREE.MathUtils.lerp(a[2], b[2], st);
      const slat = box(root, [3.62 + ((i + s) % 3 - 1) * .09, .075, length * .29], [-390 + ((i + s) % 2 ? .02 : -.02), sy - .045, sz], (i + s) % 2 ? mats.wood : (mats.timber ?? mats.woodLight));
      slat.rotation.x = pitchX;
    }
    for (const xWale of [-391.68, -388.32]) {
      beam(root, [xWale, a[1] - .24, a[2]], [xWale, b[1] - .24, b[2]], .075, mats.darkWood, 6);
    }
  }
  for (let z = -4; z <= 12; z += 8) for (const x of [-391.5, -388.5]) beam(root, [x, -.5, z], [x, 1.96, z], .12, mats.darkWood);
  for (let z = -8; z <= 12; z += 5) {
    const inWater = groundAt(-390, z) < .10;
    const deckYHere = THREE.MathUtils.lerp(dockEntrance[1], dockEnd[1], (z + 20) / 32);
    for (const x of [-391.55, -388.45]) {
      const topY = z === 12 ? 2.68 : deckYHere + .32;
      if (z >= 7) {
        addRopeWrappedBollard(root, x, -.65, topY, z, .135, mats);
      } else {
        beam(root, [x, -.65, z], [x, topY, z], .125, mats.darkWood);
        if (inWater) beam(root, [x, -.42, z], [x, .38, z], .145, wfMatsMain.wetMossTimber, 8);
      }
      if (inWater) pilingWaterPoints.push([x, 0, z, .14]);
    }
    if (inWater) {
      beam(root, [-391.52, .18, z], [-388.48, deckYHere - .24, z], .052, mats.wood, 5);
      beam(root, [-388.48, .18, z], [-391.52, deckYHere - .24, z], .052, mats.wood, 5);
    }
  }
  for (const xFend of [-391.68, -388.32]) {
    addCatenaryRope(root, [xFend, 2.22, 7], [xFend, 2.38, 12], .18, .022, wfMatsMain.hempRope, 7);
  }
  colliders.push({ type: 'box', min: [-391.75, 1.6, -20], max: [-388.25, 1.96, 12] });

  // 关键不变量：桥村码头停泊渔舟作为第一艘 speed===0 船只入列！
  const fishing = createBoat(boatMaterials, { canopy: true, action: 'idle' });
  fishing.position.set(-386, .25, 9);
  fishing.rotation.y = 0;
  Object.assign(fishing.userData, { origin: fishing.position.clone(), phase: 0, speed: 0 });
  root.add(fishing);
  boats.push(fishing);
  // 真实悬链缆绳将乌篷渔舟系于栈桥缠绳木桩，栈桥陈列竹编鱼篓、苇束与弯钩风灯
  addCatenaryRope(root, [-388.45, 2.36, 12], [-386.35, .82, 10.6], .28, .024, wfMatsMain.hempRope, 8);
  addCatenaryRope(root, [-388.45, 2.18, 7], [-386.45, .78, 7.5], .22, .020, wfMatsMain.hempRope, 7);
  addWickerFishTrap(root, -390.95, 2.12, 9.6, .36, 0, .96, mats);
  addWickerFishTrap(root, -391.08, 2.10, 8.7, 1.18, -.16, .84, mats);
  addReedBundleProp(root, -389.1, 1.88, 2.8, .48, .94, mats);
  addSwanNeckDockLantern(root, -391.38, 1.92, 11.2, -.85, .52, mats, true);
  for (const zMill of [154.7, 159, 164]) for (const xMill of [596.2, 601.8]) {
    if (groundAt(xMill, zMill) < .08) pilingWaterPoints.push([xMill, 0, zMill, .14]);
  }
  for (let i = 4; i < 24; i += 4) {
    const fx = THREE.MathUtils.lerp(632, 665, i / 23);
    if (groundAt(fx, 177) < .08) {
      pilingWaterPoints.push([fx, 0, 175.65, .15], [fx, 0, 178.35, .15]);
    }
  }

  // 检验任意水面坐标是否处于真实开阔水域（绝不搁浅在洲渚或山脚上）
  const isOpenWater = (x, z, radius = 9, maxGround = -.22) => {
    if (groundAt(x, z) > maxGround) return false;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * TAU;
      if (groundAt(x + Math.cos(ang) * radius, z + Math.sin(ang) * radius) > maxGround) return false;
    }
    return true;
  };
  const findOpenWaterNear = (x, preferZ, maxShift = 220) => {
    for (let step = 0; step <= maxShift; step += 12) {
      for (const sign of [1, -1]) {
        const cz = preferZ + (step === 0 ? 0 : sign * step);
        if (isOpenWater(x, cz, 10, -.24)) return cz;
      }
    }
    return null;
  };

  for (let i = 0; i < 9; i++) {
    const bx0 = -420 + i * 128, bz0 = findOpenWaterNear(bx0, 22 + (i % 3) * 35, 120);
    if (bz0 === null) continue;
    const boat = createBoat(boatMaterials, { canopy: i % 2 === 0, action: i % 2 === 0 ? 'pole' : 'row' });
    boat.position.set(bx0, .25, bz0);
    boat.scale.setScalar(.85 + random() * .2);
    Object.assign(boat.userData, { origin: boat.position.clone(), phase: random() * TAU, speed: .8 + random() * .45 });
    root.add(boat);
    boats.push(boat);
  }
  for (const [x, z] of [
    [-8650, 95], [-7800, 125], [-7050, 85],
    [-1280, 350], [-1600, 170], [-2250, 170], [-2880, 440],
    [1310, 210], [1880, 370], [2540, 220], [2920, 350],
    [-5200, 140], [-4200, 180], [4100, 95],
    [5320, 185], [5850, 210], [6380, 255], [6820, 190], [7650, 90],
    // 增密大江全卷与锦溪江南水城外江航道舟楫往来
    [-6100, 165], [-3320, 210], [-920, 145], [480, 115], [960, 175],
    [3420, 240], [3780, 310], [4040, 420], [4280, 520], [4480, 490], [4720, 340], [5040, 240],
  ]) {
    const wz = findOpenWaterNear(x, z, 180);
    if (wz === null) continue;
    const isJiangnanBarge = x >= 3400 && x <= 4800 && boats.length % 2 === 0;
    if (isJiangnanBarge) {
      const barge = buildJiangnanPleasureBarge(0.90, boats.length + 17);
      barge.position.set(x, .03, wz);
      Object.assign(barge.userData, { origin: barge.position.clone(), phase: random() * TAU, speed: .82 + random() * .28 });
      root.add(barge);
      boats.push(barge);
      continue;
    }
    const isGrandReach = x < -6500 || (x > 4900 && x < 7100);
    const sail = isGrandReach || boats.length % 3 === 0;
    const boat = createBoat(boatMaterials, { canopy: !sail && boats.length % 2 === 0, sail, action: sail ? 'row' : 'pole' });
    boat.position.set(x, .25, wz);
    boat.scale.setScalar(sail ? 1.16 : 1.04);
    Object.assign(boat.userData, { origin: boat.position.clone(), phase: random() * TAU, speed: .78 + random() * .34 });
    root.add(boat);
    boats.push(boat);
  }

  // 主峰东侧三叠飞泉 + 全卷群峰环抱高山天池（高山蓄水湖泊 -> 溢口石梁 -> 多级悬泉飞瀑直泻大江！）
  const fallsPath = waterfallTerrain.channelPoints.map(([x, y, z]) => [x, Math.max(.035, y), z]);
  const fallsCascade = createWaterfallCascade({ points: fallsPath, width: 3.95, colorTop: 0x7fb4c4, colorBottom: 0xf1f8f2 });
  const fallsMesh = fallsCascade.mesh;
  root.add(fallsMesh);
  buildRockyStreamBanks(root, fallsPath, mats, groundAt, { halfWidth: 2.35, seed: 11 });
  const outlet = fallsPath.at(-1);
  const fallsSplash = createWaterfallSplash({ x: outlet[0], y: .05, z: outlet[2], radius: 2.45, seed: 11 });
  root.add(fallsSplash.group);
  const waterfalls = [fallsCascade, fallsSplash];
  const alpineExclusions = [fallsSplash.group];
  for (const ledgeRatio of [0.34, 0.66]) {
    const lp = fallsPath[Math.floor(fallsPath.length * ledgeRatio)];
    if (lp && lp[1] > 2.2) {
      const ledgeSplash = createWaterfallSplash({ x: lp[0], y: lp[1] + .06, z: lp[2], radius: 1.55, seed: Math.round(ledgeRatio * 100) });
      root.add(ledgeSplash.group);
      waterfalls.push(ledgeSplash);
      alpineExclusions.push(ledgeSplash.group);
    }
  }

  // 为主峰飞泉、古寺溪瀑及四大高山悬泉山体全部装设三面环峰蓄水天池
  [waterfallTerrain, monasteryStreamTerrain, ...alpineWaterfallSurfaces].forEach((surf, tIdx) => {
    if (!surf?.tarnSpec) return;
    const ts = surf.tarnSpec;
    const tarn = createAlpineTarn({
      cx: surf.x + ts.u * surf.rx,
      cz: surf.z + ts.v * surf.rz,
      waterY: ts.lakeY,
      rx: surf.rx * ts.rU * .88,
      rz: surf.rz * ts.rV * .88,
      spillDirZ: ts.dirV,
      spillX: surf.x + ts.spillU * surf.rx,
      spillZ: surf.z + ts.spillV * surf.rz,
      mats,
      groundAt,
      seed: 21 + tIdx * 13,
    });
    root.add(tarn.group);
    waterfalls.push(tarn);
    // 仅排除动态水面与落水溅雾，令天池四周 110+ 块静态环岸青石并入主卷静态批次（立减 ~108 Draw Calls！）
    alpineExclusions.push(tarn.lakeMesh);
    if (tarn.lipSplash?.group) alpineExclusions.push(tarn.lipSplash.group);
  });

  // 构建四处百米级高山天池悬瀑（西岭云峰、千峰北壁、千峰南壁、东岭主峰）直泻入江
  alpineWaterfallSurfaces.forEach((_, aIdx) => {
    const rawPts = alpineWaterfallPaths[aIdx];
    if (!rawPts) return;
    const alpineCascade = createWaterfallCascade({
      points: rawPts,
      width: 3.65,
      colorTop: 0x8cb8c8,
      colorBottom: 0xeef7f0,
    });
    alpineCascade.mesh.name = `alpine-lake-waterfall-${aIdx}`;
    root.add(alpineCascade.mesh);
    waterfalls.push(alpineCascade);
    alpineExclusions.push(alpineCascade.mesh);
    buildRockyStreamBanks(root, rawPts, mats, groundAt, { halfWidth: 2.35, seed: 51 + aIdx * 17 });

    const midPt = rawPts[Math.floor(rawPts.length * .52)];
    if (midPt && midPt[1] > 8) {
      const midSplash = createWaterfallSplash({ x: midPt[0], y: midPt[1] + .06, z: midPt[2], radius: 1.5, seed: 61 + aIdx * 11 });
      root.add(midSplash.group);
      waterfalls.push(midSplash);
      alpineExclusions.push(midSplash.group);
    }
    const footPt = rawPts.at(-1);
    const footSplash = createWaterfallSplash({ x: footPt[0], y: .05, z: footPt[2], radius: 2.05, seed: 81 + aIdx * 19 });
    root.add(footSplash.group);
    waterfalls.push(footSplash);
    alpineExclusions.push(footSplash.group);
  });

  const mountainPines = [[-222, -155], [-287, -158], [-145, -127], [390, -121], [481, -121], [510, -163]];
  for (const [x, z] of mountainPines) for (let i = 0; i < 6; i++) {
    const px = x + i * 2.8, pz = z + random() * 6, py = groundAt(px, pz);
    if (py > .2) pine(root, px, py - .04, pz, .8 + random() * .7, mats, branches);
  }

  const details = scrollScenes(root, mats, boatMaterials, groundAt, colliders, buildings, roads, boats, monasteryStreamTerrain?.channelPoints ?? []);
  yield step('settlements', 44, '长桥卧波 · 构筑飞梁水磨与沿江村舍', '搭建主卷虹桥、水碓磨坊、垂柳江岸与山坞人家…');
  const scrollSettlements = createScrollSettlements({
    root, mats, boatMaterials, groundAt, colliders, roads, buildings, boats,
    builders: { house, pavilion, ribbon, box, beam, roof, createBoat },
  });
  const willows = createShoreWillows({ root, mats, groundAt, surfaces });
  const mountainHamlets = createMountainHamlets({
    root, mats, groundAt, surfaces, colliders, roads, buildings,
    builders: {
      house: (x, z, size, angle, foundationLimit) => house(root, x, z, size, mats, colliders, groundAt, angle, foundationLimit),
      pavilion: (x, z, size) => pavilion(root, x, z, size, mats, colliders, groundAt),
      box, beam, roof, ribbon, consolidate,
    },
  });
  for (const ferry of mountainHamlets.ferries) {
    const boat = createBoat(boatMaterials, { canopy: true, action: 'idle' });
    boat.position.fromArray(ferry.boatPosition);
    boat.rotation.y = ferry.boatYaw;
    Object.assign(boat.userData, { origin: boat.position.clone(), phase: random() * TAU, speed: 0 });
    boat.name = 'mountain-ferry-moored-boat';
    root.add(boat);
    boats.push(boat);
  }

  // =========================================================================
  // 真实水陆交界人文点景：精雕沿河行旅、青竹鱼鹰筏、溪畔浣衣妇、观山高士、渔梁与渡口
  // =========================================================================
  const riverLandmarkSites = [], riverWalkers = [], riverRafts = [];

  // 在洲渚与平缓河岸精确定位紧贴水际线的「近水干岸沿 (y≈0.55..1.25) -> 深水 (y<-0.25)」交界点
  function findTrueShoreTransition(surface, angleHint = -Math.PI / 2) {
    for (let step = 0; step < 16; step++) {
      const a = angleHint + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * .26;
      const dirX = Math.cos(a), dirZ = Math.sin(a);
      const baseX = surface.x + dirX * surface.rx * .74;
      const baseZ = surface.z + dirZ * surface.rz * .74;
      const baseY = groundAt(baseX, baseZ);
      if (baseY < .8 || baseY > 4.2) continue;
      for (let dist = 6; dist <= 36; dist += 2.5) {
        const wx = baseX + dirX * dist, wz = baseZ + dirZ * dist;
        if (isOpenWater(wx, wz, 5, -.24)) {
          // 沿该射线反向退回最近的水际干岸边缘（距水面仅 6~9m），避免栈桥横跨大片沙滩
          let edgeX = baseX, edgeZ = baseZ, edgeY = baseY;
          for (let back = 3; back <= dist; back += 2) {
            const tx = wx - dirX * back, tz = wz - dirZ * back, ty = groundAt(tx, tz);
            if (ty >= .52) { edgeX = tx; edgeZ = tz; edgeY = ty; break; }
          }
          const landX = edgeX - dirX * 2.2, landZ = edgeZ - dirZ * 2.2;
          const landY = Math.max(.6, groundAt(landX, landZ));
          return { landX, landY, landZ, edgeX, edgeY, edgeZ, waterX: wx, waterZ: wz, dirX, dirZ, yaw: Math.atan2(dirX, dirZ) };
        }
      }
    }
    return null;
  }

  // 1. 洲渚与江岸真实立体木埠头、渔梁、溪畔浣衣妇与观山高士
  const vignetteIslands = islandSurfaces.filter((_, idx) => idx % 2 === 0);
  vignetteIslands.forEach((surface, idx) => {
    const shore = findTrueShoreTransition(surface, idx % 2 === 0 ? -Math.PI * .5 : Math.PI * .5);
    if (!shore) return;
    if (idx % 3 === 0) {
      // 紧凑三维宋式木栈埠头 + 观山高士/候船行旅
      const pier = buildCompactTimberPier(root, shore, mats, { box, beam });
      const scholar = buildSongFigure({ role: idx % 6 === 0 ? 'scholar' : 'traveler', scale: 1.05, seed: idx + 5 });
      scholar.position.set(shore.landX, shore.landY, shore.landZ);
      scholar.rotation.y = shore.yaw;
      root.add(scholar);
      riverLandmarkSites.push({ kind: 'ferry', scrollX: Math.round(worldToScrollX(pier.endX)), x: pier.endX, z: pier.endZ, houses: 0 });
    } else if (idx % 3 === 1) {
      // 浅水竹编渔梁（设在真实近岸浅水中）+ 蓑衣斗笠守梁渔父
      const wx = shore.waterX, wz = shore.waterZ;
      for (let p = -2; p <= 2; p++) {
        const px = wx - shore.dirZ * p * 1.8, pz = wz + shore.dirX * p * 1.8;
        beam(root, [px, -.8, pz], [px, 1.15, pz], .055, mats.darkWood);
      }
      const netMat = new THREE.MeshBasicMaterial({ color: 0xdce4cf, transparent: true, opacity: .36, side: THREE.DoubleSide });
      netMat.userData.noCastShadow = true;
      const net = new THREE.Mesh(new THREE.PlaneGeometry(7.2, .95), netMat);
      net.castShadow = false;
      net.position.set(wx, .55, wz);
      net.rotation.y = shore.yaw;
      root.add(net);
      const fisherman = buildSongFigure({ role: 'fisherman', hat: true, cape: true, rod: true, scale: 1.06, seed: idx + 11 });
      fisherman.position.set(shore.landX, shore.landY, shore.landZ);
      fisherman.rotation.y = shore.yaw;
      root.add(fisherman);
      riverLandmarkSites.push({ kind: 'weir', scrollX: Math.round(worldToScrollX(wx)), x: wx, z: wz, houses: 0 });
    } else {
      // 溪石浣衣村妇（立于真实岸边湿石旁，绝不泡在深水中央）
      const gy = groundAt(shore.edgeX, shore.edgeZ);
      if (gy > .5) {
        const washer = buildSongFigure({ role: 'washer', scale: 1.04, seed: idx + 19 });
        washer.position.set(shore.edgeX, gy, shore.edgeZ);
        washer.rotation.y = shore.yaw;
        root.add(washer);
        const flatStone = mesh(root, new THREE.CylinderGeometry(.52, .62, .22, 8), mats.rock, [shore.edgeX + shore.dirX * .55, gy + .06, shore.edgeZ + shore.dirZ * .55]);
        flatStone.scale.z = .78;
      }
    }
  });

  // 2. 沿江洲渚挑担行旅与牧牛人（真实宋人从容步速 ~0.70 m/s，按真实步幅摆腿摆袖，绝不飞奔！）
  // 2. 沿江洲渚挑担行旅与骑牛牧童（真实宋人从容步速 ~0.68 m/s；骑牛横笛/遥指杏花村牧童与水牛四蹄自然迈步！）
  // 先在起飞桥村河畔草滩配置一处骑牛吹笛牧童展示点景，开局近岸即可一眼欣赏！
  {
    const heroPastoralX = -356, heroPastoralZ = -48;
    const heroPastoralG = groundAt(heroPastoralX, heroPastoralZ);
    if (heroPastoralG > .65) {
      const heroBoy = buildSongPastoralScene({ mode: 'ridingFlute', animated: false, scale: 1.02, seed: 3 });
      heroBoy.group.position.set(heroPastoralX, heroPastoralG, heroPastoralZ);
      heroBoy.group.rotation.y = .68;
      root.add(heroBoy.group);
    }
  }
  const walkerIslands = islandSurfaces.filter(s => s.rx >= 72);
  walkerIslands.slice(0, 14).forEach((surface, idx) => {
    const spanX = surface.rx * .52;
    const zLine = surface.z + (idx % 2 ? .12 : -.12) * surface.rz;
    if (groundAt(surface.x - spanX, zLine) < .65 || groundAt(surface.x + spanX, zLine) < .65) return;
    for (let member = 0; member < 2; member++) {
      const baseStartX = surface.x + (member - .5) * 4.5;
      const baseStartZ = zLine + (member ? .8 : -.8);
      const baseSpan = Math.max(14, spanX - 5);
      let chosenStartX = null, chosenStartZ = null, chosenSpan = null;
      for (const candidateSpan of [baseSpan, Math.max(14, baseSpan * .68), 14]) {
        for (const zOff of [0, 5.5, -5.5, 11, -11, 17, -17, 24, -24]) {
          const czCandidate = baseStartZ + zOff;
          let dryAndClear = true;
          for (let s = 0; s <= 8; s++) {
            const sx = THREE.MathUtils.lerp(baseStartX - candidateSpan, baseStartX + candidateSpan, s / 8);
            if (groundAt(sx, czCandidate) < .65) { dryAndClear = false; break; }
          }
          if (!dryAndClear) continue;
          if (collisionGuard.segmentHitsObstacle(baseStartX - candidateSpan, czCandidate, baseStartX + candidateSpan, czCandidate, .58, 'walker')) continue;
          chosenStartX = baseStartX;
          chosenStartZ = czCandidate;
          chosenSpan = candidateSpan;
          break;
        }
        if (chosenStartZ !== null) break;
      }
      if (chosenStartZ === null) continue;

      const isPastoralRider = idx % 3 === 0 && member === 0;
      const walker = isPastoralRider
        ? buildSongPastoralScene({
            mode: idx % 6 === 0 ? 'ridingFlute' : 'ridingPointing',
            animated: true,
            scale: .98,
            seed: idx * 5 + 1,
          })
        : buildAnimatedSongWalker({
            carrying: (idx + member) % 2 === 0,
            hat: (idx + member) % 3 !== 1,
            scale: 1.08,
            seed: idx * 7 + member * 3,
          });
      const walkSpan = chosenSpan;
      const initPhase = (riverWalkers.length === 0) ? 0 : (idx * .85 + member * 1.1);
      const startX = chosenStartX;
      const startZ = chosenStartZ;
      const initX = startX + Math.sin(initPhase) * walkSpan;
      walker.group.position.set(initX, groundAt(initX, startZ), startZ);
      root.add(walker.group);
      if (idx % 4 === 0 && member === 0) {
        const buffalo = buildSongWaterBuffalo({ scale: .92, animated: false });
        buffalo.group.position.set(-1.35, 0, -.55);
        buffalo.group.rotation.y = Math.PI * .5;
        walker.group.add(buffalo.group);
      }
      riverWalkers.push({
        ...walker,
        isQuadruped: isPastoralRider,
        startX,
        walkSpan,
        fixedZ: startZ,
        phase: initPhase,
        linearSpeed: isPastoralRider ? .56 : (.68 + ((idx + member) % 3) * .06),
        walkDist: (idx * 3 + member) * 1.7,
      });
      if (member === 0 && idx % 3 === 0) {
        riverLandmarkSites.push({ kind: 'traveler', scrollX: Math.round(worldToScrollX(startX)), x: startX, z: startZ, houses: 0 });
      }
    }
  });

  // 3. 主航道顺流缓漂青竹鱼鹰筏（真实缓流漂速 ~0.58 m/s，全程校验深水走廊）
  for (let raftIdx = 0; raftIdx < 9; raftIdx++) {
    const nominalX = -7600 + raftIdx * 1900;
    const driftRange = 90;
    let chosenX = null, chosenZ = null;
    for (const shiftX of [0, -220, 220, -440, 440]) {
      const candidateX = nominalX + shiftX;
      const centerZ = riverCenterAt(candidateX);
      for (let stepZ = 0; stepZ <= 240; stepZ += 16) {
        for (const sign of [1, -1]) {
          const cz = centerZ + (raftIdx % 2 ? 24 : -24) + (stepZ === 0 ? 0 : sign * stepZ);
          let clear = true;
          for (let sx = candidateX - driftRange - 12; sx <= candidateX + driftRange + 12; sx += 15) {
            if (!isOpenWater(sx, cz, 7, -.24)) { clear = false; break; }
          }
          if (clear) { chosenX = candidateX; chosenZ = cz; break; }
        }
        if (chosenZ !== null) break;
      }
      if (chosenZ !== null) break;
    }
    if (chosenX === null || chosenZ === null) continue;
    const raft = buildBambooRaftMesh(mats);
    const initPhase = raftIdx === 0 ? 0 : raftIdx * .9;
    raft.position.set(chosenX + Math.sin(initPhase) * driftRange, .03, chosenZ);
    const rafter = buildSongFigure({ role: 'rafter', hat: true, cape: true, scale: 1.04, seed: raftIdx + 31 });
    rafter.position.set(-.55, .14, 0);
    rafter.rotation.y = Math.PI / 2;
    raft.add(rafter);
    const bird = buildSongCormorant({ scale: 1.05, spreadWings: raftIdx % 2 === 0 });
    bird.position.set(1.55, .24, .06);
    bird.rotation.y = Math.PI / 2;
    raft.add(bird);
    root.add(raft);
    riverRafts.push({
      group: raft,
      bird,
      baseX: chosenX,
      laneZ: chosenZ,
      driftRange,
      phase: initPhase,
      linearSpeed: .56 + (raftIdx % 3) * .08,
    });
  }

  // =========================================================================
  // 南支水道真实水村吊脚水榭（water-village 架于真实水面 groundAt < -0.25）、渡船、浮标与洲渚行人
  // =========================================================================
  function buildStiltWaterVillage(islandSurface, angleToWater, seedVal) {
    const shore = findTrueShoreTransition(islandSurface, angleToWater);
    if (!shore) return null;
    // 向外推进至确保水深 groundAt < -0.26 的真实水面处架设木桩水榭与连廊
    let wx = shore.waterX, wz = shore.waterZ;
    for (let d = 9; d <= 26; d += 3) {
      const tx = shore.edgeX + shore.dirX * d, tz = shore.edgeZ + shore.dirZ * d;
      if (isOpenWater(tx, tz, 6.5, -.26)) { wx = tx; wz = tz; break; }
    }
    if (groundAt(wx, wz) >= -.22) return null;

    const deckY = 1.85;
    const villageGroup = new THREE.Group();
    villageGroup.name = 'song-stilt-water-village';
    villageGroup.position.set(wx, 0, wz);
    villageGroup.rotation.y = shore.yaw;
    root.add(villageGroup);

    // 水上主木平台 + 8 根深入江底的乌木桥桩
    box(villageGroup, [11.6, .24, 7.8], [0, deckY, 0], mats.woodLight);
    for (const px of [-5.0, -1.7, 1.7, 5.0]) for (const pz of [-3.3, 3.3]) {
      beam(villageGroup, [px, -2.2, pz], [px, deckY + .95, pz], .13, mats.darkWood);
    }
    // 三座错落宋式临水吊脚渔舍（带木门、支摘格窗、穿斗立柱、加厚草脊与叉手压脊木）
    const decorateCabin = (grp, cw, ch, cd, wallM, roofM, postM, isThatch) => {
      box(grp, [cw, ch, cd], [0, ch * .5, 0], wallM);
      for (const cx of [-cw * .49, cw * .49]) for (const cz of [-cd * .49, cd * .49]) {
        beam(grp, [cx, 0, cz], [cx, ch, cz], .06, postM, 5);
      }
      box(grp, [.74, 1.56, .08], [0, .78, cd * .5 + .03], postM);
      for (const face of [1, -1]) {
        const fz = face * (cd * .5 + .03);
        for (const wx of [-cw * .28, cw * .28]) {
          if (face === 1 && Math.abs(wx) < .5) continue;
          box(grp, [.56, .54, .06], [wx, 1.18, fz], mats.window);
          box(grp, [.66, .07, .09], [wx, 1.48, fz], postM);
        }
      }
      for (const sx of [-cw * .5 - .03, cw * .5 + .03]) {
        box(grp, [.06, .52, .58], [sx, 1.18, 0], mats.window);
      }
      roof(grp, cw + 1.18, cd + 1.08, isThatch ? 1.22 : 1.14, [0, ch + .02, 0], mats, roofM, wallM);
    };

    const h1 = new THREE.Group();
    h1.position.set(-3.2, deckY + .12, -.5);
    h1.rotation.y = .10;
    villageGroup.add(h1);
    decorateCabin(h1, 3.7, 2.20, 3.1, mats.mudWall, mats.thatch, mats.timber, true);

    const h2 = new THREE.Group();
    h2.position.set(.45, deckY + .12, .65);
    h2.rotation.y = -.14;
    villageGroup.add(h2);
    const midTile = Math.round(seedVal * 10) % 3 === 0;
    decorateCabin(
      h2, 3.5, 2.28, 3.0,
      midTile ? mats.wall : mats.wattleWall,
      midTile ? mats.roof : mats.thatchDark,
      midTile ? mats.darkWood : mats.timber,
      !midTile,
    );

    const h3 = new THREE.Group();
    h3.position.set(3.85, deckY + .12, -.35);
    h3.rotation.y = -.24;
    villageGroup.add(h3);
    decorateCabin(h3, 3.0, 1.98, 2.7, mats.mudWall, mats.thatch, mats.timber, true);

    // 水榭四围木栏杆与晒网竹竿
    beam(villageGroup, [-5.4, deckY + .82, 3.6], [5.4, deckY + .82, 3.6], .052, mats.wood);
    beam(villageGroup, [-5.4, deckY + .82, -3.6], [-1.5, deckY + .82, -3.6], .052, mats.wood);
    beam(villageGroup, [1.5, deckY + .82, -3.6], [5.4, deckY + .82, -3.6], .052, mats.wood);
    // 短促立体木栈桥连接水际干岸边缘与水上吊脚楼（带木桩支撑，绝无沙滩长纸条）
    const spanDx = wx - shore.edgeX, spanDz = wz - shore.edgeZ;
    const spanLen = Math.hypot(spanDx, spanDz);
    if (spanLen > 1 && spanLen < 28) {
      const midX = (shore.edgeX + wx) * .5, midZ = (shore.edgeZ + wz) * .5;
      const bridgePlank = box(root, [spanLen, .16, 1.9], [midX, (shore.edgeY + .25 + deckY) * .5, midZ], mats.woodLight);
      bridgePlank.rotation.y = Math.atan2(-spanDz, spanDx);
      beam(root, [midX, -1.2, midZ], [midX, deckY + .1, midZ], .10, mats.darkWood);
    }
    colliders.push({ type: 'box', min: [wx - 4.6, -.5, wz - 3.8], max: [wx + 4.6, deckY + 3.6, wz + 3.8] });
    collisionGuard.registerObstacle({
      x: wx,
      z: wz,
      width: 12.0,
      depth: 8.2,
      yaw: shore.yaw,
      kind: 'water-village',
      ref: villageGroup,
    });

    // 水榭旁真实水面停泊乌篷渔舟
    const boatX = wx + shore.dirX * 6.8, boatZ = wz + shore.dirZ * 6.8;
    if (isOpenWater(boatX, boatZ, 5, -.24)) {
      const moored = createBoat(boatMaterials, { canopy: true, action: 'idle' });
      moored.scale.setScalar(.92);
      moored.position.set(boatX, .25, boatZ);
      moored.rotation.y = shore.yaw + Math.PI * .5;
      Object.assign(moored.userData, { origin: moored.position.clone(), phase: seedVal, speed: 0 });
      root.add(moored);
      boats.push(moored);
    }

    riverLandmarkSites.push({ kind: 'water-village', scrollX: Math.round(worldToScrollX(wx)), x: wx, z: wz, houses: 2 });
    return { island: islandSurface, wx, wz, boatX, boatZ };
  }

  // 在江天渔村、江湾洲渚、平阔烟波天际孤屿与卷尾洲渚布置 9 处真实临水吊脚水村
  const southVillageCenters = [];
  const waterVillageCandidates = islandSurfaces.filter(s => (
    (s.x >= -6200 && s.x <= -3400 && s.z > 280) ||
    (s.x >= 1700 && s.x <= 4650 && s.z > 300) ||
    (s.x >= 5400 && s.x <= 6600 && s.z > 800) ||
    (s.x >= 7350 && s.x <= 8800 && s.z > 220)
  ));
  waterVillageCandidates.forEach((surface, idx) => {
    if (riverLandmarkSites.filter(s => s.kind === 'water-village').length >= 10 && idx % 2 === 1) return;
    const built = buildStiltWaterVillage(surface, Math.PI * .5, idx * 1.3);
    if (built) southVillageCenters.push([surface.x, surface.z, built.wx, built.wz, surface]);
  });

  // 南支内河渡船航线与水上航标浮灯（全程校验 100% 连续深水航道，绝无陆上行舟或泥饼垫底！）
  const southShuttles = [], southBuoys = [], southWalkers = [];
  const buoyMaterial = new THREE.MeshStandardMaterial({ color: 0xf2bc68, emissive: 0x6e4312, emissiveIntensity: .55, roughness: .58 });
  const shuttleCorridors = [
    { fromX: -6050, toX: -3650, z: 575 },
    { fromX: 1820, toX: 3180, z: 665 },
    { fromX: 3360, toX: 4680, z: 655 },
  ];
  shuttleCorridors.forEach((corridor, routeIndex) => {
    // 采样验证整条航线全部处于真实深水
    let validStart = null, validEnd = null;
    for (let x = corridor.fromX; x <= corridor.toX; x += 40) {
      if (isOpenWater(x, corridor.z, 8, -.24)) {
        if (validStart === null) validStart = x;
        validEnd = x;
      } else if (validStart !== null && validEnd - validStart > 360) {
        break;
      } else {
        validStart = null;
      }
    }
    if (validStart === null || validEnd - validStart < 280) return;
    const from = [validStart + 30, corridor.z], to = [validEnd - 30, corridor.z];
    let allClear = true;
    for (let t = 0; t <= 1.001; t += .05) {
      const sx = THREE.MathUtils.lerp(from[0], to[0], t);
      if (groundAt(sx, corridor.z) > -.22) { allClear = false; break; }
    }
    if (!allClear) return;

    const routeLen = Math.max(80, Math.hypot(to[0] - from[0], to[1] - from[1]));
    const initPhase = routeIndex === 0 ? 0 : routeIndex * .9;
    const initT = (Math.sin(initPhase) + 1) * .5;
    const shuttle = createBoat(boatMaterials, { canopy: true, action: 'pole' });
    shuttle.scale.setScalar(.94);
    shuttle.position.set(THREE.MathUtils.lerp(from[0], to[0], initT), .25, THREE.MathUtils.lerp(from[1], to[1], initT));
    Object.assign(shuttle.userData, { origin: shuttle.position.clone(), phase: initPhase, speed: 0 });
    root.add(shuttle);
    boats.push(shuttle);
    southShuttles.push({ boat: shuttle, from, to, routeLen, phase: initPhase, linearSpeed: 1.05 });

    // 水面木桩航标灯浮（直接立于清波之中，不垫圆形沙洲）
    for (let buoyIndex = 1; buoyIndex <= 3; buoyIndex++) {
      const t = buoyIndex / 4;
      const bx0 = THREE.MathUtils.lerp(from[0], to[0], t), bz0 = corridor.z + (buoyIndex % 2 ? 12 : -12);
      if (groundAt(bx0, bz0) > -.22) continue;
      beam(root, [bx0, -1.8, bz0], [bx0, 1.55, bz0], .10, mats.darkWood, 6);
      const buoy = new THREE.Mesh(new THREE.OctahedronGeometry(.46, 1), buoyMaterial);
      buoy.position.set(bx0, 1.85, bz0);
      root.add(buoy);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(.58, .28, 8), mats.darkWood);
      cap.position.set(0, .38, 0);
      buoy.add(cap);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffdca0, transparent: true, opacity: .18, depthWrite: false });
      glowMat.userData.noCastShadow = true;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.95, 10, 8), glowMat);
      glow.castShadow = false;
      glow.position.set(bx0, 1.85, bz0);
      root.add(glow);
      southBuoys.push({ mesh: buoy, glow, phase: bx0 * .05 + bz0 * .03, baseY: 1.85 });
    }
  });

  // 南岸洲渚村落行人（从容漫步 ~0.56 m/s，步态沉稳自然）
  southVillageCenters.slice(0, 6).forEach(([baseCx, baseCz, , , surface], islandIndex) => {
    if (southWalkers.length >= 8) return;
    const baseR = Math.min(14, surface.rz * .32);
    let chosenCenter = null, chosenR = null;
    const centerShifts = [
      [0, 0], [0, -10], [0, 10], [-14, 0], [14, 0],
      [-14, -10], [14, -10], [-22, 0], [22, 0], [0, -18], [0, 18],
    ];
    for (const rTry of [baseR, Math.max(6.5, baseR * .72), 6.5]) {
      for (const [dx, dz] of centerShifts) {
        const cxTry = baseCx + dx, czTry = baseCz + dz;
        let ringOk = true;
        let prevX = null, prevZ = null;
        for (let k = 0; k <= 16; k++) {
          const ang = (k / 16) * TAU;
          const px = cxTry + Math.cos(ang) * rTry;
          const pz = czTry + Math.sin(ang) * rTry * .62;
          if (groundAt(px, pz) < .68 || collisionGuard.pointInObstacle(px, pz, .58, 'walker')) {
            ringOk = false;
            break;
          }
          if (prevX !== null && collisionGuard.segmentHitsObstacle(prevX, prevZ, px, pz, .55, 'walker')) {
            ringOk = false;
            break;
          }
          prevX = px;
          prevZ = pz;
        }
        if (ringOk) {
          chosenCenter = [cxTry, czTry];
          chosenR = rTry;
          break;
        }
      }
      if (chosenCenter) break;
    }
    if (!chosenCenter) return;

    const [cx, cz] = chosenCenter;
    const walkR = chosenR;
    for (let member = 0; member < 2; member++) {
      const walker = buildAnimatedSongWalker({
        carrying: member === 0,
        hat: (islandIndex + member) % 2 === 0,
        scale: .98,
        seed: 80 + islandIndex * 5 + member,
      });
      const initPhase = (southWalkers.length === 0) ? Math.PI * .5 : (islandIndex * 1.3 + member * Math.PI);
      const gx = cx + Math.cos(initPhase) * walkR, gz = cz + Math.sin(initPhase) * walkR * .62;
      walker.group.position.set(gx, Math.max(1.0, groundAt(gx, gz)), gz);
      root.add(walker.group);
      southWalkers.push({
        ...walker,
        center: [cx, cz],
        radius: walkR,
        phase: initPhase,
        linearSpeed: .54 + member * .06,
        walkDist: (islandIndex * 3 + member) * 1.5,
      });
    }
  });

  // 南支水道跨岸虹桥/石拱桥（自动搜索北侧洲渚干岸与南侧平畴干岸之间的真实窄水口，彻底杜绝断头桥！）
  for (const probeX of [-5100, 2260, 2920, 3980]) {
    let northBankZ = null, southBankZ = null;
    for (let z = 340; z <= 640; z += 6) {
      if (groundAt(probeX, z) > .85 && groundAt(probeX, z + 14) < -.15) { northBankZ = z - 2; break; }
    }
    if (northBankZ === null) continue;
    for (let z = northBankZ + 28; z <= 920; z += 6) {
      if (groundAt(probeX, z) > .85 && groundAt(probeX, z - 12) < -.15) { southBankZ = z + 2; break; }
    }
    if (southBankZ === null || southBankZ - northBankZ < 35 || southBankZ - northBankZ > 260) continue;
    let hasWater = false;
    for (let z = northBankZ + 12; z < southBankZ - 12; z += 8) {
      if (groundAt(probeX, z) < -.2) { hasWater = true; break; }
    }
    if (hasWater) {
      distantBridges.push(distantBridge(root, [probeX, northBankZ], [probeX, southBankZ], mats, colliders, groundAt));
    }
  }

  // =========================================================================
  // 江南广袤冲积大平原 + 山体另一侧（北山背坡河谷大平川）：村落、阡陌乡道、成片水田、石拱桥与内河舟楫
  // =========================================================================
  yield step('river-vignettes', 51, '百舸千帆 · 排布渔浦吊脚楼与渡船航标', '安放江天渔村、水上航标灯浮与跨水石拱桥…');
  const paddyMaterial = createMirrorPaddyMaterial(mats.water.uniforms.time);
  const bundMat = standard(0x7c744e, { roughness: .96 });
  populatePlainsAndBacksideValleys({
    root,
    plains: ALLUVIAL_PLAINS,
    mats,
    boatMaterials,
    paddyMaterial,
    bundMat,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    distantBridges,
    landmarkSites: riverLandmarkSites,
    detailScale,
    branches,
    builders: { house, pavilion, distantBridge, ribbon, box, beam, roof, createBoat, pine },
  });
  yield step('plains', 58, '阡陌炊烟 · 营建平原聚落与连片稻畴', '铺设乡野庄园、村旁镜面水田带与内河舟楫…');

  // 北宋临江大邑「清溪县城」与五座无城墙水陆草市乡镇（构建完整「州县—草市集镇—乡野村墟」三级人间烟火聚落体系！）
  const countyTown = createSongCountyTown({
    root,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    branches,
    pilingWaterPoints,
    detailScale,
    builders: { house, pavilion, ribbon, box, beam, roof, pine, consolidate, createBoat },
  });
  riverLandmarkSites.push(...countyTown.placedSites);
  yield step('county-town', 65, '州县冠冕 · 筑造清溪县城与水陆草市', '立起城垣瓮城、十字御街、文庙州衙与望江木塔…');

  const marketTowns = createSongMarketTowns({
    root,
    mats,
    groundAt,
    colliders,
    buildings,
    roads,
    branches,
    detailScale,
    builders: { house, pavilion, ribbon, box, beam, roof, pine, consolidate },
  });
  riverLandmarkSites.push(...marketTowns.placedSites);

  // 临江小高地北宋八角五层六檐楼阁式观景木塔（清溪县城西畔临江望江木塔 + 沧浪/云梦沿江高地木塔，支持近距榫卯展构！）
  const pagodas = createSongPagodas({
    root,
    mats,
    groundAt,
    colliders,
    roads,
    builders: { ribbon, box, beam, roof },
  });
  riverLandmarkSites.push(...pagodas.placedSites);

  // 群山之间的零散云霞道观、幽谷山村与绝壁松风观景胜地
  const mountainSanctuaries = createSongMountainSanctuaries({
    root,
    mats,
    groundAt,
    colliders,
    buildings,
    roads,
    branches,
    detailScale,
    builders: { house, ribbon, box, beam, roof, pine, consolidate },
  });
  riverLandmarkSites.push(...mountainSanctuaries.placedSites);
  yield step('sanctuaries', 71, '深山钟磬 · 修造飞檐古刹与玄门道宫', '雕琢叠涩山门、九脊歇山大殿、八角舍利塔与千年古银杏…');

  // 贯通地图东西海门、云门穿山大峡口与山阴沧溟水道的五桅货运大宝船与重檐客运大楼船船队
  const treasureShips = createSongTreasureShips({
    root,
    mats,
    groundAt,
    boats,
    builders: { box, beam, roof, consolidate },
  });
  riverLandmarkSites.push(...treasureShips.placedSites);
  yield step('treasure-ships', 76, '沧溟楼船 · 扬帆五桅宝船与穿峡舰队', '启航跨海商船、重檐客运楼船与穿峡护航舟师…');

  // 山阴三叠磐石高台县城「云朔山城」（含飞云入海深涧大瀑布、望海孤峰飞云栈桥、双阙望火塔深水宝船港）与三座差异化地形市镇
  const northernFrontier = createSongNorthernFrontier({
    root,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    branches,
    pilingWaterPoints,
    detailScale,
    paddyMaterial,
    bundMat,
    treasureShipBuilders: treasureShips,
    builders: { house, ribbon, box, beam, roof, pine, consolidate, createBoat },
  });
  riverLandmarkSites.push(...northernFrontier.placedSites);
  if (northernFrontier.waterfalls?.length) waterfalls.push(...northernFrontier.waterfalls);
  yield step('northern-frontier', 82, '朔方雄城 · 垒筑云朔山城与叠翠梯田', '构筑弧形防波石堤、贯木飞云虹桥、层叠梯田与海门渔埠…');

  // 江南平江式双棋盘水陆大城 —— 「锦溪水城」（十座通航水关 + 三纵三横水巷 + 二十七座月桥烟雨廊桥 + 160+ 粉墙黛瓦枕水楼阁 + 百舸争流画舫乌篷！）
  const waterCity = createSongWaterCity({
    root,
    mats,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    branches,
    pilingWaterPoints,
    treasureShipBuilders: treasureShips,
    builders: { house, ribbon, box, roof, pine, consolidate },
  });
  riverLandmarkSites.push(...waterCity.placedSites);
  yield step('water-city', 87, '烟雨水国 · 雕琢锦溪水城与二十七桥', '贯通三纵三横水巷、十道水关、烟雨廊桥与乌篷画舫…');

  // 武侠仙侠奇景与城外禁厢演武大营：三座郊野军营校场 + 东邪桃花岛 + 姑苏燕子坞（参合庄/还施水阁/听香水榭）+ 苍云迷踪密林 + 乡野大户庄院！
  const wuxiaWonders = createSongWuxiaWondersAndCamps({
    root,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    boats,
    builders: {
      ribbon,
      box,
      beam,
      roof,
      pine: (grp, wx, wy, wz, sc, m) => pine(grp, wx, wy, wz, sc, m, branches),
      consolidate,
      createBoat,
    },
  });
  riverLandmarkSites.push(...(wuxiaWonders.placedSites ?? []));

  // 十五座环城卫星村落与五大类北宋特色农田（油菜花田 / 金黄麦田与晒麦场 / 半山层叠茶园 / 城郊精耕菜畦瓜棚 / 江南桑基鱼塘）
  const farmlandsAndSuburbs = createSongFarmlandsAndSuburbs({
    root,
    mats,
    plains: ALLUVIAL_PLAINS,
    extraVillages: [
      ...(scrollSettlements.placedSites ?? []),
      ...(marketTowns.placedSites ?? []),
    ],
    groundAt,
    colliders,
    buildings,
    roads,
    branches,
    detailScale,
    builders: { house, ribbon, box, beam, roof, pine, consolidate },
  });
  riverLandmarkSites.push(...farmlandsAndSuburbs.placedSites);
  yield step('farmlands', 91, '村田相依 · 铺展五色农畴与城郊桑麻', '环绕村落排布连片菜花、金麦、茶垄、菜畦与桑基鱼塘…');

  // 密林修竹与缓丘林坡间的北宋干栏高脚草堂、双层望竹敞轩木楼及不规则柴扉篱笆小院
  const woodlandStilts = createWoodlandStiltHomes({
    root,
    mats,
    groundAt,
    colliders,
    buildings,
    roads,
    detailScale,
    builders: { mesh, box, beam, roof },
  });
  for (const site of woodlandStilts.sites) {
    collisionGuard.registerObstacle({
      x: site.x,
      z: site.z,
      width: 5.2 * site.size,
      depth: 4.6 * site.size,
      yaw: site.angle,
      kind: 'stilt-house',
      ref: site.building?.group,
    });
    if (site.building?.courtyardFootprint?.length >= 3) {
      collisionGuard.registerPolygonObstacle(site.building.courtyardFootprint, 'courtyard');
    }
  }
  collisionGuard.syncRoads();
  riverLandmarkSites.push(...woodlandStilts.placedSites);

  // 全卷水陆立体交通体系：有人洲岛渡口码头与横水渡、村村通陆路支线、宋制官道急递铺驿站/十里长亭茶寮与江心望火航标
  const transportSystem = createSongTransportSystem({
    root,
    mats,
    boatMaterials,
    islandSurfaces,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    southShuttles,
    pilingWaterPoints,
    placedSites: [...riverLandmarkSites, ...(scrollSettlements.placedSites ?? [])],
    mountainSanctuaries,
    builders: { ribbon, box, beam, roof, consolidate, createBoat },
  });
  riverLandmarkSites.push(...transportSystem.placedSites);
  for (const rObj of earlyMountainRocks) {
    const pad = rObj.size * 1.15 + 1.8;
    if (groundAt.isInPavedZone(rObj.x, rObj.z, pad) || collisionGuard.pointNearRoad?.(rObj.x, rObj.z, pad)) {
      root.remove(rObj.mesh);
    }
  }

  // 后置复核沿江行旅与南岸洲渚行人走廊，确保晚生成的郊野民居/干栏小院/津渡驿站亦零侵占行人路线
  for (const rw of riverWalkers) {
    if (collisionGuard.segmentHitsObstacle(rw.startX - rw.walkSpan, rw.fixedZ, rw.startX + rw.walkSpan, rw.fixedZ, .55, 'walker')) {
      for (const spanTry of [rw.walkSpan, Math.max(12, rw.walkSpan * .65), 12]) {
        let resolved = false;
        for (const zShift of [0, 6, -6, 12, -12, 18, -18, 25, -25]) {
          const zTry = rw.fixedZ + zShift;
          let dry = true;
          for (let s = 0; s <= 6; s++) {
            const sx = THREE.MathUtils.lerp(rw.startX - spanTry, rw.startX + spanTry, s / 6);
            if (groundAt(sx, zTry) < .65) { dry = false; break; }
          }
          if (!dry) continue;
          if (!collisionGuard.segmentHitsObstacle(rw.startX - spanTry, zTry, rw.startX + spanTry, zTry, .55, 'walker')) {
            rw.fixedZ = zTry;
            rw.walkSpan = spanTry;
            const wx = rw.startX + Math.sin(rw.phase) * rw.walkSpan;
            rw.group.position.set(wx, groundAt(wx, rw.fixedZ), rw.fixedZ);
            resolved = true;
            break;
          }
        }
        if (resolved) break;
      }
    }
  }

  // 提前同步全部官道与城街路权走廊，供 15 类 Blender 实雕宋代建筑全域防穿模规划使用（先于林木生成，树木自动绕开建筑！）
  roadCorridorGuard.ingestWorldRoads(roads, 1.0);
  const mainWorldSongBuildingPlacements = planMainWorldSongBuildings({
    groundAt,
    collisionGuard,
    roadCorridorGuard,
    colliders,
    buildings,
  });
  const songBuildingInstancer = createSongBuildingInstancer(root, mainWorldSongBuildingPlacements, {
    namePrefix: 'world-sculpted-bldg',
    castShadowLod0: true,
    streetNearScale: 0.78,
    streetFarScale: 0.70,
  });

  // 全卷苍翠混交林、万竿潇湘竹海、十里绯桃林、农家硕果园与山野水岸灌木丛（并环抱每处林间高脚屋与竹篱小院）
  const woodlands = createSongWoodlands({
    root,
    surfaces,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    groundAt,
    stiltSites: woodlandStilts.sites,
    detailScale,
  });
  riverLandmarkSites.push(...woodlands.placedSites);
  yield step('woodlands', 95, '万木春深 · 晕染潇湘竹海与十里桃林', '植下层峦苍松、万竿修竹、春郊绯桃与山间高脚草堂…');

  // 渔村、江滩、内河与湖畔北宋渔家风物：搁浅残破旧渔舟、竹竿晾晒菱纹麻渔网架、鱼篓修网渔翁与水岸四角扳罾大网
  const fisherfolk = createSongFisherfolk({
    root,
    mats,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    groundAt,
    detailScale,
  });
  riverLandmarkSites.push(...(fisherfolk.placedSites ?? []));

  // Painted Valley + touch-grass 手绘茵茵柔草甸与四色缤纷花草地（近景清晰、中景没骨柔晕、远景山水花色罩染 + 千亩芳甸花海！）
  const paintedMeadows = createPaintedMeadows({
    root,
    mats,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    groundAt,
    detailScale,
    builders: { ribbon },
  });
  riverLandmarkSites.push(...(paintedMeadows.placedSites ?? []));
  yield step('meadows', 98, '芳甸点睛 · 罩染四色花海与人间风物', '点缀千亩芳草花甸、水岸荷塘、白鹅酒旗与御剑仙踪…');

  const weedSkirtMesh = createPileWeedSkirtMesh(pilingWaterPoints, waterfrontTime);
  if (weedSkirtMesh) root.add(weedSkirtMesh);

  // 全卷北宋风物小景系统：水村山郭酒旗茶肆、春岸绯桃落英、浅湾十里碧荷红莲、曲项白鹅、晒秋竹匾、青蓝染布、大竹筒水车与苍松石案雅集
  const songVignettes = createSongVignettes({
    root,
    mats,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    groundAt,
    detailScale,
    builders: { box, beam, roof },
  });

  // 主角御剑入画与柔光补光
  const player = createHero();
  player.position.set(...MAP.start);
  root.add(player);
  const heroFill = new THREE.PointLight(0xffe9ce, .38, 3.8, 2);
  heroFill.position.set(0, 1.72, -.62);
  player.add(heroFill);

  const ambient = createAmbientLife(root, boats, groundAt, colliders);
  let sharedIdleCrewMeshes = null;
  for (const boat of boats) {
    if (!boat?.isGroup) continue;
    if (boat.userData?.skipConsolidate || boat.userData?.isGrandTreasureShip) continue;
    // boat.hullTemplate 已在 src/boat.js 内按材质合批并全局共享几何体，禁止逐船 consolidate 克隆 565 份数百 MB 重复网格！
    const crew = boat.getObjectByName('boat-crew');
    const idle = (boat.userData.action ?? 'pole') === 'idle' && !(boat.userData.speed > 0);
    if (crew && idle) {
      try {
        if (!sharedIdleCrewMeshes) {
          consolidate(crew);
          sharedIdleCrewMeshes = [];
          crew.traverse(obj => {
            if (obj.isMesh) {
              obj.castShadow = false;
              obj.matrixAutoUpdate = false;
              sharedIdleCrewMeshes.push(obj);
            }
          });
        } else if (sharedIdleCrewMeshes.length > 0) {
          crew.clear();
          for (let ci = 0; ci < sharedIdleCrewMeshes.length; ci++) {
            const srcMesh = sharedIdleCrewMeshes[ci];
            const cloneMesh = new THREE.Mesh(srcMesh.geometry, srcMesh.material);
            cloneMesh.position.copy(srcMesh.position);
            cloneMesh.rotation.copy(srcMesh.rotation);
            cloneMesh.scale.copy(srcMesh.scale);
            cloneMesh.castShadow = false;
            cloneMesh.receiveShadow = srcMesh.receiveShadow;
            cloneMesh.matrixAutoUpdate = false;
            cloneMesh.updateMatrix();
            crew.add(cloneMesh);
          }
        }
      } catch (error) { console.warn('空闲船夫共享合并失败', error); }
    }
    boat.traverse(object => {
      if (object.isMesh) {
        object.castShadow = false;
        object.matrixAutoUpdate = false;
      }
    });
    if (crew) {
      crew.traverse(object => { if (object.isMesh) object.castShadow = false; });
      if (idle) crew.visible = true;
    }
  }

  // 统一主世界单一真相可行走表面高程查询（涵括：地形、主虹桥、三大城池 60+ 拱桥/石阶/驳岸、武侠奇观及全部建筑踏道/月台！）
  // 提前在创建 villageLife 之前声明，确保锦溪水城/云朔山城/清溪县城全部乡村行人 100% 稳立石街台面零陷地！
  const surfaceYAt = (x, z, refY = Infinity) => {
    const gy = groundAt(x, z);
    const onMainBridge = x >= -367 && x <= -255 && Math.abs(z - bz) <= 2.35;
    const brY = onMainBridge ? heightAt(x) : -Infinity;
    let cityY = -Infinity;
    if (x >= 20 && x <= 340 && z >= 750 && z <= 1040 && countyTown?.walkSurfaceYAt) {
      cityY = Math.max(cityY, countyTown.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (x >= 4080 && x <= 4640 && z >= 770 && z <= 1250 && waterCity?.walkSurfaceYAt) {
      cityY = Math.max(cityY, waterCity.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (northernFrontier?.walkSurfaceYAt && ((x >= -2820 && x <= -2380 && z >= -1840 && z <= -1380) || x <= -8400 || x >= 7900)) {
      cityY = Math.max(cityY, northernFrontier.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (wuxiaWonders?.walkSurfaceYAt) {
      cityY = Math.max(cityY, wuxiaWonders.walkSurfaceYAt(x, z));
    }
    const archY = sampleWalkableArchitectureY(x, z, refY);
    return Math.max(gy, brY, cityY, archY);
  };

  const villageLife = createVillageLife(root, { groundAt, surfaceYAt, buildings, roads, surfaces, colliders });
  const livingWorld = createSongLivingWorld({
    root,
    groundAt,
    surfaces,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    placedSites: [...riverLandmarkSites, ...(scrollSettlements.placedSites ?? [])],
    countyTown,
    waterCity,
    northernFrontier,
  });
  const pineBuildingBoxes = buildings.map(building => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of building.footprint) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    }
    let cMinX = 1, cMaxX = -1, cMinZ = 1, cMaxZ = -1;
    if (building.courtyardFootprint?.length) {
      cMinX = Infinity; cMaxX = -Infinity; cMinZ = Infinity; cMaxZ = -Infinity;
      for (const p of building.courtyardFootprint) {
        if (p[0] < cMinX) cMinX = p[0];
        if (p[0] > cMaxX) cMaxX = p[0];
        if (p[1] < cMinZ) cMinZ = p[1];
        if (p[1] > cMaxZ) cMaxZ = p[1];
      }
    }
    return { minX: minX - 2.3, maxX: maxX + 2.3, minZ: minZ - 2.3, maxZ: maxZ + 2.3, cMinX: cMinX - 0.5, cMaxX: cMaxX + 0.5, cMinZ: cMinZ - 0.5, cMaxZ: cMaxZ + 0.5 };
  });
  const pineRoadBoxes = roads.map(roadItem => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of roadItem.samples) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
    return { minX: minX - 2, maxX: maxX + 2, minZ: minZ - 2, maxZ: maxZ + 2, samples: roadItem.samples };
  });
  const PINE_CELL = 64;
  const pineBldGrid = new Map();
  const pineRoadGrid = new Map();
  const addToGrid = (grid, minX, maxX, minZ, maxZ, item) => {
    const gx0 = Math.floor(minX / PINE_CELL), gx1 = Math.floor(maxX / PINE_CELL);
    const gz0 = Math.floor(minZ / PINE_CELL), gz1 = Math.floor(maxZ / PINE_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(item);
      }
    }
  };
  for (let i = 0; i < pineBuildingBoxes.length; i++) {
    const b = pineBuildingBoxes[i];
    const ux0 = b.cMinX <= b.cMaxX ? Math.min(b.minX, b.cMinX) : b.minX;
    const ux1 = b.cMinX <= b.cMaxX ? Math.max(b.maxX, b.cMaxX) : b.maxX;
    const uz0 = b.cMinZ <= b.cMaxZ ? Math.min(b.minZ, b.cMinZ) : b.minZ;
    const uz1 = b.cMinZ <= b.cMaxZ ? Math.max(b.maxZ, b.cMaxZ) : b.maxZ;
    addToGrid(pineBldGrid, ux0, ux1, uz0, uz1, b);
  }
  for (let i = 0; i < pineRoadBoxes.length; i++) {
    const r = pineRoadBoxes[i];
    addToGrid(pineRoadGrid, r.minX, r.maxX, r.minZ, r.maxZ, r);
  }
  const removedPines = new Set();
  for (const tree of root.children.filter(object => object.name === 'pine')) {
    const tx = tree.position.x, tz = tree.position.z;
    const gKey = `${Math.floor(tx / PINE_CELL)},${Math.floor(tz / PINE_CELL)}`;
    const bCand = pineBldGrid.get(gKey);
    let intersectsBuilding = false;
    if (bCand) {
      for (let i = 0; i < bCand.length; i++) {
        const b = bCand[i];
        if ((tx > b.minX && tx < b.maxX && tz > b.minZ && tz < b.maxZ) ||
            (tx > b.cMinX && tx < b.cMaxX && tz > b.cMinZ && tz < b.cMaxZ)) {
          intersectsBuilding = true;
          break;
        }
      }
    }
    let intersectsRoad = false;
    if (!intersectsBuilding) {
      const rCand = pineRoadGrid.get(gKey);
      if (rCand) {
        for (let i = 0; i < rCand.length && !intersectsRoad; i++) {
          const r = rCand[i];
          if (tx > r.minX && tx < r.maxX && tz > r.minZ && tz < r.maxZ) {
            const samps = r.samples;
            for (let j = 0; j < samps.length; j++) {
              const dx = samps[j][0] - tx, dz = samps[j][2] - tz;
              if (dx * dx + dz * dz < 4) { intersectsRoad = true; break; }
            }
          }
        }
      }
    }
    const intersectsPaved = !intersectsBuilding && !intersectsRoad && Boolean(groundAt.isInPavedZone?.(tx, tz, 1.2));
    if (intersectsBuilding || intersectsRoad || intersectsPaved) {
      removedPines.add(tree);
      tree.removeFromParent();
    }
  }
  if (removedPines.size > 0) {
    let w = 0;
    for (let i = 0; i < branches.length; i++) {
      if (!removedPines.has(branches[i].parent)) branches[w++] = branches[i];
    }
    branches.length = w;
  }

  const foliageTime = uniform(0);
  const worldWindPosNode = makeWorldTreeWindPositionNode();
  // 注意：mats.foliage 会经 consolidate 合批为世界坐标静态块，绝不可注入依赖本地 positionGeometry.y 的风摆节点，
  // 否则村舍庭院矮灌木会在合批后随世界高程横向漂移穿墙；松冠仅通过 InstancedMesh 专用材质 pineCrownMaterial 轻摆。
  const pineCrownMaterial = standard(0xffffff, {
    vertexColors: true,
    roughness: .85,
    side: THREE.DoubleSide,
  });
  pineCrownMaterial.positionNode = worldWindPosNode;
  const crownInstances = new THREE.InstancedMesh(pineCrownGeometry, pineCrownMaterial, branches.length);
  root.add(crownInstances);
  root.updateWorldMatrix(true, true);
  const rootInverse = root.matrixWorld.clone().invert(), crownMatrix = new THREE.Matrix4();
  branches.forEach((branch, i) => {
    crownInstances.setMatrixAt(i, crownMatrix.copy(rootInverse).multiply(branch.matrixWorld));
    branch.visible = false;
  });
  crownInstances.computeBoundingSphere();

  flushBambooCollector(root, mats);
  consolidate(bridge, new Set([bridgeDeck]));

  yield step('pre-consolidate', 99, '合卷润色 · 凝练万象山河光影', '合并全卷静态批次，校验无瑕网格与水面波光…');
  // 贴地台基、平铺道路与细微动态点景免投射冗余阴影（主体殿宇楼阁、山峦、巨舰与飞剑完整投射阴影，Draw Call 立减 2000+！）
  for (const b of buildings) {
    if (b?.foundation) b.foundation.castShadow = false;
  }
  for (const r of roads) {
    if (r?.mesh) r.mesh.castShadow = false;
  }
  for (const boat of boats) {
    if (boat && !boat.userData?.isGrandTreasureShip) {
      boat.traverse(obj => { if (obj.isMesh) obj.castShadow = false; });
    }
  }
  for (const dyn of [
    ...countyTown.dynamicExclusions,
    ...marketTowns.dynamicExclusions,
    ...northernFrontier.dynamicExclusions,
    ...waterCity.dynamicExclusions,
    ...wuxiaWonders.dynamicExclusions,
    ...farmlandsAndSuburbs.dynamicExclusions,
    ...transportSystem.dynamicExclusions,
    ...mountainHamlets.exclusions,
    ...details.dynamic,
    ...riverWalkers.map(w => w.group),
    ...southWalkers.map(w => w.group),
    ...riverRafts.map(r => r.group),
    ...alpineExclusions,
    ...scrollSettlements.animated,
    ...songVignettes.dynamic,
  ]) {
    dyn?.traverse?.(obj => { if (obj.isMesh) obj.castShadow = false; });
  }
  const bridgeRoadMeshes = roads
    .filter(r => r?.samples?.some(p => Math.abs(p[0] + 310) < 180 && Math.abs(p[2]) < 180))
    .map(r => r.mesh)
    .filter(Boolean);

  // ★ 全卷无损材质去重 + 缺失 UV 兜底（覆盖全部静态标准材质与无自定义节点的静态 NodeMaterial，立减数百个重复 WGSL 管线编译与 Draw Call！）
  dedupeStaticMaterials(root);

  // 合并静态建筑与点景网格，完整保留所有动态行人、竹筏、航标、烟云、舟楫与水面！
  consolidate(root, new Set([
    player,
    atmosphere.clouds,
    ambient.root,
    villageLife.root,
    livingWorld.root,
    countyTown.staticGroup,
    marketTowns.staticGroup,
    mountainSanctuaries.staticGroup,
    northernFrontier.staticGroup,
    waterCity.staticGroup,
    wuxiaWonders.staticGroup,
    farmlandsAndSuburbs.staticGroup,
    transportSystem.staticGroup,
    ...mistPlanes,
    ...mountainHamlets.exclusions,
    ...details.dynamic,
    ...details.foundations.map(item => item.mesh),
    details.ferry.deck,
    ...waterMeshes,
    ...boats,
    ...riverWalkers.map(walker => walker.group),
    ...southWalkers.map(walker => walker.group),
    ...riverRafts.map(raft => raft.group),
    ...southBuoys.flatMap(buoy => [buoy.mesh, buoy.glow].filter(Boolean)),
    ...branches,
    ...surfaces.map(s => s.mesh),
    ...buildings.map(b => b.foundation),
    bridge,
    ...bridgeRoadMeshes,
    dockDeck,
    fallsMesh,
    ...alpineExclusions,
    ...(weedSkirtMesh ? [weedSkirtMesh] : []),
    ...scrollSettlements.animated,
    ...songVignettes.dynamic,
    ...countyTown.dynamicExclusions,
    ...marketTowns.dynamicExclusions,
    ...pagodas.dynamicExclusions,
    ...mountainSanctuaries.dynamicExclusions,
    ...treasureShips.dynamicExclusions,
    ...northernFrontier.dynamicExclusions,
    ...waterCity.dynamicExclusions,
    ...wuxiaWonders.dynamicExclusions,
    ...farmlandsAndSuburbs.dynamicExclusions,
    ...transportSystem.dynamicExclusions,
    woodlands.root,
    fisherfolk.root,
    paintedMeadows.root,
  ]));
  branches.forEach(branch => branch.removeFromParent());
  {
    const deadPines = [];
    root.traverse(obj => {
      if (obj.name === 'pine' && obj.children.length === 0) deadPines.push(obj);
    });
    for (let i = 0; i < deadPines.length; i++) deadPines[i].removeFromParent();
  }

  // 全局材质去重后对八大片区静态组做二次合批与矩阵冻结（合并去重后的同材质碎块并收拢至空间区块，立省数百 Draw Call 与万级矩阵遍历！）
  const districtStaticGroups = [
    countyTown.staticGroup,
    marketTowns.staticGroup,
    mountainSanctuaries.staticGroup,
    northernFrontier.staticGroup,
    waterCity.staticGroup,
    wuxiaWonders.staticGroup,
    farmlandsAndSuburbs.staticGroup,
    transportSystem.staticGroup,
  ].filter(Boolean);
  for (let i = 0; i < districtStaticGroups.length; i++) {
    const sg = districtStaticGroups[i];
    try { consolidate(sg, new Set()); } catch (err) { /* ignore */ }
    freezeStaticSubtree(sg, { freezeUpdate: true });
  }
  freezeStaticSubtree(woodlands.root, { freezeUpdate: true });
  freezeStaticSubtree(paintedMeadows.root, { freezeUpdate: true });
  freezeStaticSubtree(fisherfolk.root, { freezeUpdate: true });
  if (villageLife?.root) {
    const vActors = new Set(villageLife.actorMeshes ?? []);
    const hasVillageActor = node => {
      if (vActors.has(node)) return true;
      for (let ci = 0; ci < node.children.length; ci++) {
        if (hasVillageActor(node.children[ci])) return true;
      }
      return false;
    };
    for (let i = 0; i < villageLife.root.children.length; i++) {
      const ch = villageLife.root.children[i];
      if (!hasVillageActor(ch)) freezeStaticSubtree(ch, { freezeUpdate: true });
    }
  }

  // 预合并全部房屋台基为单批次网格（零克隆直写加速，节省 ~2400 Draw Calls！）
  root.updateWorldMatrix(true, true);
  // 冻结全卷全部踏道/丹陛/高台可行走表面世界矩阵，保证徒步与NPC登阶零陷膝！
  finalizeWalkableArchitectureSurfaces();
  const rootInvForFoundations = root.matrixWorld.clone().invert();
  const foundationGeosByMat = new Map();
  const fMat4 = new THREE.Matrix4();
  for (const b of buildings) {
    const f = b?.foundation;
    if (!f?.isMesh || !f.geometry?.attributes?.position || !f.material) continue;
    const totalCount = f.geometry.index ? f.geometry.index.count : f.geometry.attributes.position.count;
    if (totalCount <= 0) continue;
    fMat4.copy(rootInvForFoundations).multiply(f.matrixWorld);
    const key = f.material.uuid + ':' + Object.keys(f.geometry.attributes).sort().join(',');
    let bucket = foundationGeosByMat.get(key);
    if (!bucket) {
      bucket = { material: f.material, entries: [] };
      foundationGeosByMat.set(key, bucket);
    }
    bucket.entries.push({ geom: f.geometry, me: Float64Array.from(fMat4.elements), start: 0, count: totalCount });
  }
  const foundationBatchMeshes = [];
  for (const { material, entries } of foundationGeosByMat.values()) {
    const mergedF = mergeEntriesDirect(entries);
    if (mergedF) {
      const fm = mesh(root, mergedF, material);
      fm.castShadow = false;
      fm.receiveShadow = true;
      fm.visible = false;
      freezeStaticSubtree(fm, { freezeUpdate: true });
      foundationBatchMeshes.push(fm);
    }
  }
  // 按 1600m 空间网格预合并 265 座山体与沙洲地形网格为 ~20 块静态地形（浏览器首帧无缝切换，立减 ~245 Draw Call 且 100% 兼容 Node 地形单测！）
  const terrainBatchSources = [...terrainSurfaces, ...islandSurfaces, peachBlossomSurface];
  const terrainBuckets = new Map();
  const TERRAIN_TILE = 1600;
  for (let i = 0; i < terrainBatchSources.length; i++) {
    const s = terrainBatchSources[i];
    const sm = s?.mesh;
    if (!sm?.isMesh || !sm.geometry?.attributes?.position || !sm.material) continue;
    const totalCount = sm.geometry.index ? sm.geometry.index.count : sm.geometry.attributes.position.count;
    if (totalCount <= 0) continue;
    fMat4.copy(rootInvForFoundations).multiply(sm.matrixWorld);
    const tx = Math.floor((s.x ?? 0) / TERRAIN_TILE);
    const tz = Math.floor((s.z ?? 0) / TERRAIN_TILE);
    const isIsland = sm.name === 'continuous-island-coast';
    const attrKey = Object.keys(sm.geometry.attributes).sort().join(',');
    const key = `${isIsland ? 'I' : 'M'}:${sm.material.uuid}:${attrKey}:${tx},${tz}`;
    let bucket = terrainBuckets.get(key);
    if (!bucket) {
      bucket = { material: sm.material, isIsland, tx, tz, entries: [] };
      terrainBuckets.set(key, bucket);
    }
    bucket.entries.push({ geom: sm.geometry, me: Float64Array.from(fMat4.elements), start: 0, count: totalCount });
  }
  const terrainBatchMeshes = [];
  for (const { material, isIsland, tx, tz, entries } of terrainBuckets.values()) {
    const mergedT = mergeEntriesDirect(entries);
    if (mergedT) {
      mergedT.computeBoundingSphere();
      const tm = mesh(root, mergedT, material);
      tm.name = isIsland ? `continuous-island-coast-tile-${tx}_${tz}` : `continuous-mountain-coast-tile-${tx}_${tz}`;
      tm.castShadow = false;
      tm.receiveShadow = true;
      tm.frustumCulled = true;
      tm.visible = false;
      tm.userData.isTerrainTile = true;
      tm.userData.tileCenterX = mergedT.boundingSphere?.center?.x ?? (tx * TERRAIN_TILE + TERRAIN_TILE * 0.5);
      tm.userData.tileCenterZ = mergedT.boundingSphere?.center?.z ?? (tz * TERRAIN_TILE + TERRAIN_TILE * 0.5);
      tm.userData.tileRadius = mergedT.boundingSphere?.radius ?? (TERRAIN_TILE * 0.72);
      freezeStaticSubtree(tm, { freezeUpdate: true });
      terrainBatchMeshes.push(tm);
    }
  }
  let foundationsBatched = false;
  root.matrixAutoUpdate = false;

  // 为全卷 ~15,000 株实例化古木树干建立 O(1) 空间哈希圆柱碰撞网格（trunkGrid，彻底告别林木穿模且零性能损耗！）
  {
    const TRUNK_CELL = 16;
    const trunkCells = new Map();
    const instM = new THREE.Matrix4();
    const worldM = new THREE.Matrix4();
    const tPos = new THREE.Vector3();
    const tQuat = new THREE.Quaternion();
    const tScale = new THREE.Vector3();
    let indexedTrunkCount = 0;

    const classifyTrunkMesh = obj => {
      if (!obj.isInstancedMesh || obj.count <= 0) return null;
      const n = (obj.name || '').toLowerCase();
      if (obj.userData?.isTreeTrunkCollider) return { radius: 0.44, height: 5.4 };
      if (n.startsWith('broadleaf-trunks-')) return { radius: 0.42, height: 6.2 };
      if (n.startsWith('song-cypresses-')) return { radius: 0.45, height: 7.4 };
      if (n.startsWith('peach-grove-trunks-')) return { radius: 0.36, height: 4.5 };
      if (n.startsWith('orchard-trunks-')) return { radius: 0.34, height: 4.2 };
      if (n === 'willow-trunks' || n === 'jiangnan-weeping-willow-trunks') return { radius: 0.40, height: 5.2 };
      return null;
    };

    root.traverse(obj => {
      const spec = classifyTrunkMesh(obj);
      if (!spec) return;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instM);
        worldM.multiplyMatrices(obj.matrixWorld, instM);
        worldM.decompose(tPos, tQuat, tScale);
        const s = Math.max(0.4, (Math.abs(tScale.x) + Math.abs(tScale.z)) * 0.5);
        const sy = Math.max(0.4, Math.abs(tScale.y));
        const tx = tPos.x, ty = tPos.y, tz = tPos.z;
        // 保护起始点附近空中安全区
        if (Math.hypot(tx - MAP.start[0], tz - MAP.start[2]) < 14) continue;
        const r = Math.min(1.1, spec.radius * s);
        const topY = ty + spec.height * sy;
        const gx = Math.floor(tx / TRUNK_CELL);
        const gz = Math.floor(tz / TRUNK_CELL);
        const key = `${gx},${gz}`;
        let bucket = trunkCells.get(key);
        if (!bucket) {
          bucket = [];
          trunkCells.set(key, bucket);
        }
        bucket.push(tx, tz, r, ty - 0.5, topY);
        indexedTrunkCount++;
      }
    });

    if (indexedTrunkCount > 0) {
      colliders.push({
        type: 'trunkGrid',
        cell: TRUNK_CELL,
        cells: trunkCells,
        count: indexedTrunkCount,
      });
    }
  }

  const noopWorldMatrix = () => {};
  const setObjMatrixFrozen = (obj, frozen) => {
    if (!obj) return;
    if (frozen) {
      obj.updateMatrixWorld = noopWorldMatrix;
    } else if (obj.updateMatrixWorld === noopWorldMatrix) {
      delete obj.updateMatrixWorld;
      obj.updateMatrixWorld(true);
    }
  };

  const wideCullSet = new Set([
    ...boats.filter(Boolean),
    ...riverRafts.map(r => r?.group).filter(Boolean),
  ]);
  // 收集细微动态行人/小舟供视距裁剪（舟楫保留 720m 视距，细小陆上行人/农夫/僧道收束至 260m，立减近百万远距人物面数！）
  const positionCulledProps = [
    ...boats.filter(b => b && !b.userData?.isGrandTreasureShip),
    ...riverWalkers.map(w => w.group),
    ...southWalkers.map(w => w.group),
    ...riverRafts.map(r => r.group),
    ...scrollSettlements.animated,
    ...songVignettes.dynamic.filter(o => o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...farmlandsAndSuburbs.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...marketTowns.dynamicExclusions.filter(o => o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...mountainSanctuaries.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...northernFrontier.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...transportSystem.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...countyTown.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...waterCity.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...(wuxiaWonders.dynamicGroup?.children ?? []).filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
  ].filter(Boolean);

  // WebGPU TSL 平面反射通道（ReflectorBaseNode.updateBefore）：镜像渲染时跳过细碎草花、农田茶树、村间鸡犬、
  // 远处细微行人，并收束反射视距至 3400m 且复用主通道阴影贴图（主相机 100% 完整保留，省去大量重复渲染！）
  let waterMirrorWarmupDefer = 0;
  let curViewerSpeed = 0;
  const setWaterMirrorWarmupDefer = (frames = 0) => { waterMirrorWarmupDefer = Math.max(0, frames | 0); };
  const reflBase = river?.userData?.reflector?._reflectorBaseNode;
  if (reflBase && typeof reflBase.updateBefore === 'function') {
    const skipInWaterMirror = [
      player,
      woodlands.root,
      villageLife.root,
      livingWorld.root,
      paintedMeadows.root,
      fisherfolk.root,
      ambient.root,
      farmlandsAndSuburbs.root,
      transportSystem.root,
      marketTowns.root,
      mountainSanctuaries.root,
      countyTown.staticGroup,
      northernFrontier.staticGroup,
      waterCity.staticGroup,
      wuxiaWonders.staticGroup,
      wuxiaWonders.dynamicGroup,
      ...(waterfrontFlora?.meshes ?? []),
      ...farmlandsAndSuburbs.dynamicExclusions,
      ...transportSystem.dynamicExclusions,
      ...countyTown.dynamicExclusions,
      ...marketTowns.dynamicExclusions,
      ...pagodas.dynamicExclusions,
      ...mountainSanctuaries.dynamicExclusions,
      ...northernFrontier.dynamicExclusions,
      ...waterCity.dynamicExclusions,
      ...wuxiaWonders.dynamicExclusions,
      ...scrollSettlements.animated,
      ...riverWalkers.map(w => w.group),
      ...southWalkers.map(w => w.group),
      ...details.dynamic,
      ...songVignettes.dynamic,
      ...alpineExclusions,
      ...alluvialPlainSurfaces.map(s => s?.mesh),
      waterCity.root,
      northernFrontier.root,
    ].filter(Boolean);
    root.traverse(obj => {
      if (obj.isInstancedMesh && /^(mountain-pine-crowns|mountain-pine-trunks|peach-grove-blossoms|bamboo-(stalks|crowns|shoots))/i.test(obj.name || '')) {
        skipInWaterMirror.push(obj);
      }
    });
    const origUpdateBefore = reflBase.updateBefore;
    let reflFrameTick = 0;
    let cachedPooledHumansRoot = null;
    let cachedSceneVfxSkips = null;
    let lastSceneChildCount = -1;
    let lastReflCamX = NaN, lastReflCamY = NaN, lastReflCamZ = NaN, lastReflQuatDot = 0;
    const lastReflQuat = new THREE.Quaternion();
    reflBase.updateBefore = function (frame) {
      // 首帧 96% 预热期间暂缓平面水镜二次渲染，进画第 2 帧在揭幕丝绢渐隐期间立刻补齐镜面反射，直降首帧卡顿！
      if (waterMirrorWarmupDefer > 0) {
        waterMirrorWarmupDefer--;
        return;
      }
      // 内陆低空（如城内街巷）且距主江 >235m 时跳过水镜；镜头静止每 9 帧、缓飞每 4 帧、疾飞 (>22m/s) 每 6 帧刷新！
      const camCheck = frame?.camera;
      if (camCheck && reflFrameTick > 2 && camCheck.position.y < 16 && Math.abs(camCheck.position.z - riverCenterAt(camCheck.position.x)) > 235) {
        return;
      }
      let camStatic = false;
      if (camCheck && Number.isFinite(lastReflCamX)) {
        const cd2 = (camCheck.position.x - lastReflCamX) ** 2 + (camCheck.position.y - lastReflCamY) ** 2 + (camCheck.position.z - lastReflCamZ) ** 2;
        lastReflQuatDot = Math.abs(camCheck.quaternion.dot(lastReflQuat));
        camStatic = cd2 < 0.04 && lastReflQuatDot > 0.99992;
      }
      const reflStep = curViewerSpeed > 22 ? 6 : (camStatic ? 9 : 4);
      if (reflFrameTick++ > 1 && (reflFrameTick % reflStep) !== 0) return;
      if (camCheck) {
        lastReflCamX = camCheck.position.x;
        lastReflCamY = camCheck.position.y;
        lastReflCamZ = camCheck.position.z;
        lastReflQuat.copy(camCheck.quaternion);
      }
      if (!cachedPooledHumansRoot || !cachedPooledHumansRoot.parent) {
        cachedPooledHumansRoot = scene.getObjectByName('pooled-world-humans-lod') || null;
      }
      if (!cachedSceneVfxSkips || scene.children.length !== lastSceneChildCount) {
        lastSceneChildCount = scene.children.length;
        cachedSceneVfxSkips = [];
        for (let i = 0; i < scene.children.length; i++) {
          const ch = scene.children[i];
          const nm = ch?.name || '';
          if (nm.startsWith('sword-') || nm.startsWith('wind-gust') || nm.startsWith('compact-rain') || nm === 'song-buildings-real' || nm === 'song-skinned-showcase-actors-root') {
            cachedSceneVfxSkips.push(ch);
          }
        }
      }
      const pooledHumansRoot = cachedPooledHumansRoot;
      const prevPooledVis = pooledHumansRoot ? pooledHumansRoot.visible : false;
      if (pooledHumansRoot) pooledHumansRoot.visible = false;
      const prevVfxVis = new Array(cachedSceneVfxSkips.length);
      for (let i = 0; i < cachedSceneVfxSkips.length; i++) {
        prevVfxVis[i] = cachedSceneVfxSkips[i].visible;
        cachedSceneVfxSkips[i].visible = false;
      }
      const prevVis = new Array(skipInWaterMirror.length);
      for (let i = 0; i < skipInWaterMirror.length; i++) {
        prevVis[i] = skipInWaterMirror[i].visible;
        skipInWaterMirror[i].visible = false;
      }
      const hiddenTerrainTiles = [];
      const reflCamX = camCheck ? camCheck.position.x : viewerPosition.x;
      const reflCamZ = camCheck ? camCheck.position.z : viewerPosition.z;
      for (let i = 0; i < terrainBatchMeshes.length; i++) {
        const tm = terrainBatchMeshes[i];
        if (!tm?.visible) continue;
        const dx = (tm.userData.tileCenterX ?? 0) - reflCamX;
        const dz = (tm.userData.tileCenterZ ?? 0) - reflCamZ;
        const maxD = 920 + (tm.userData.tileRadius ?? 1000);
        if (dx * dx + dz * dz > maxD * maxD) {
          hiddenTerrainTiles.push(tm);
          tm.visible = false;
        }
      }
      const cam = frame?.camera;
      const prevFar = cam?.far;
      const reflFarLimit = curViewerSpeed > 22 ? 780 : 950;
      const clampedFar = Boolean(cam && typeof cam.updateProjectionMatrix === 'function' && prevFar > reflFarLimit);
      if (clampedFar) {
        cam.far = reflFarLimit;
        cam.updateProjectionMatrix();
      }
      const shadowMap = frame?.renderer?.shadowMap;
      const prevShadowAuto = shadowMap?.autoUpdate;
      if (shadowMap) shadowMap.autoUpdate = false;
      try {
        return origUpdateBefore.call(this, frame);
      } finally {
        if (shadowMap) shadowMap.autoUpdate = prevShadowAuto;
        if (clampedFar) {
          cam.far = prevFar;
          cam.updateProjectionMatrix();
        }
        for (let i = 0; i < hiddenTerrainTiles.length; i++) {
          hiddenTerrainTiles[i].visible = true;
        }
        if (pooledHumansRoot) pooledHumansRoot.visible = prevPooledVis;
        for (let i = 0; i < cachedSceneVfxSkips.length; i++) {
          cachedSceneVfxSkips[i].visible = prevVfxVis[i];
        }
        for (let i = 0; i < skipInWaterMirror.length; i++) {
          skipInWaterMirror[i].visible = prevVis[i];
        }
      }
    };
  }

  // P0 GPU 分层视距与阴影裁剪表 + 20km 全卷超宽静态 InstancedMesh 实例紧凑器（彻底消除千万级远景草木/庄稼/芦苇/林冠三角面！）
  let instCullTable = null;
  let staticInstCompactors = null;
  let lastCullX = 1e9, lastCullZ = 1e9;
  let lastCompactX = 1e9, lastCompactZ = 1e9;
  const isDescendantOf = (obj, ancestor) => {
    if (!ancestor) return false;
    let p = obj;
    while (p) {
      if (p === ancestor) return true;
      p = p.parent;
    }
    return false;
  };
  const villageActorSet = new Set(villageLife?.actorMeshes ?? []);
  const buildInstCullTable = () => {
    const list = [];
    const compactors = [];
    const tmpBox = new THREE.Box3();
    const tmpSphere = new THREE.Sphere();
    const tmpVec = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.traverse(obj => {
      if (!obj.isMesh || obj.isWater) return;
      if (isDescendantOf(obj, player)) return;
      const inDynamicLife = isDescendantOf(obj, livingWorld?.root) || villageActorSet.has(obj) || isDescendantOf(obj, ambient?.root);
      const nm = obj.name || '';
      const pnm = obj.parent?.name || '';
      const isFineFoliage = /tea-bushes|wheat-fields|rapeseed|vegetable-beds|rice-seedling|paddy|reeds|cattails|yellow-iris|shrubs|fallen-petals|baskets|shoots|moss-dots|meadow|crop|flower|grass|lotus|lily|tuft|petal|bush/i.test(nm)
        || /rice-seedling|painted-valley-flower-meadows/i.test(pnm)
        || isDescendantOf(obj, paintedMeadows?.root);
      const isWuxiaInstFoliage = Boolean(obj.isInstancedMesh && isDescendantOf(obj, wuxiaWonders?.dynamicGroup));
      const isTreeChunk = !isFineFoliage && (
        /broadleaf|cypress|bamboo|peach-grove|orchard|pine|willow|tree|canopy|crown|trunk/i.test(nm)
        || isDescendantOf(obj, woodlands?.root)
        || isWuxiaInstFoliage
      );
      const isTerrainOrHorizon = /continuous-mountain-coast|continuous-plain-coast|continuous-island-coast|alluvial-plain-|reflective-great-river/i.test(nm)
        || obj.material === mats.mountain
        || obj.material === mats.earth;
      if (isTerrainOrHorizon) {
        if (obj.castShadow) obj.castShadow = false;
        obj.matrixAutoUpdate = false;
      }
      const isMergedPropChunk = !isTerrainOrHorizon && !isFineFoliage && !isTreeChunk && (
        nm === 'long-scroll-static-chunk'
        || nm === 'song-fisherfolk-props-merged'
        || nm === 'song-fishing-nets-merged'
        || /temple-buddha-procedural-fallback/i.test(pnm)
        || /temple-buddha-procedural-fallback/i.test(obj.parent?.parent?.name || '')
        || isDescendantOf(obj, villageLife?.root)
        || isDescendantOf(obj, wuxiaWonders?.staticGroup)
        || isDescendantOf(obj, farmlandsAndSuburbs?.root)
      );
      if (!inDynamicLife && (isMergedPropChunk || isFineFoliage || isTreeChunk) && !isDescendantOf(obj, transportSystem?.root)) {
        obj.matrixAutoUpdate = false;
      }
      if (obj.isInstancedMesh) {
        if (!obj.boundingSphere) obj.computeBoundingSphere();
        if (obj.boundingSphere) {
          tmpSphere.copy(obj.boundingSphere).applyMatrix4(obj.matrixWorld);
        } else {
          tmpBox.setFromObject(obj);
          tmpBox.getBoundingSphere(tmpSphere);
        }
        if (!Number.isFinite(tmpSphere.radius) || tmpSphere.radius <= 0) return;

        // 对大跨度静态 InstancedMesh（林木区块 >160m，全卷其他实例化 >650m）启用近清远淡按距离动态紧凑缓冲！
        const compactRadMin = (isFineFoliage || isTreeChunk) ? 160 : 650;
        if (!inDynamicLife && obj.count >= 48 && tmpSphere.radius > compactRadMin && obj.instanceMatrix.usage !== THREE.DynamicDrawUsage) {
          const total = obj.count;
          const baseMat = new Float32Array(obj.instanceMatrix.array);
          const baseCol = obj.instanceColor ? new Float32Array(obj.instanceColor.array) : null;
          const instAttrs = [];
          const attrs = obj.geometry?.attributes;
          if (attrs) {
            for (const aName of Object.keys(attrs)) {
              const attr = attrs[aName];
              if (attr?.isInstancedBufferAttribute && attr.count >= total) {
                instAttrs.push({
                  attr,
                  itemSize: attr.itemSize,
                  base: new Float32Array(attr.array),
                });
              }
            }
          }
          const xs = new Float32Array(total);
          const zs = new Float32Array(total);
          const wm = obj.matrixWorld;
          for (let i = 0; i < total; i++) {
            const off = i * 16;
            tmpVec.set(baseMat[off + 12], baseMat[off + 13], baseMat[off + 14]).applyMatrix4(wm);
            xs[i] = tmpVec.x;
            zs[i] = tmpVec.z;
          }
          const isMountainPine = /mountain-pine/i.test(nm) || /mountain-pine/i.test(pnm);
          const cullR = isFineFoliage ? 105 : (isMountainPine ? 360 : (isTreeChunk ? 245 : 500));
          // 远景大块林木树冠/植被紧凑实例关闭全局阴影投射，避免 50 万+ 树冠三角面重复光栅入阴影贴图！
          if (isTreeChunk || isFineFoliage) obj.castShadow = false;
          obj.frustumCulled = false;
          compactors.push({
            obj,
            total,
            baseMat,
            baseCol,
            instAttrs,
            xs,
            zs,
            cullR2: cullR * cullR,
          });
          return;
        }
      } else {
        if (!obj.castShadow && !isMergedPropChunk && !obj.userData?.isTerrainTile) return;
        if (!obj.geometry?.boundingSphere) obj.geometry?.computeBoundingSphere();
        if (obj.geometry?.boundingSphere) {
          tmpSphere.copy(obj.geometry.boundingSphere).applyMatrix4(obj.matrixWorld);
        } else {
          return;
        }
      }
      if (inDynamicLife) return;
      const isTerrainTile = Boolean(obj.userData?.isTerrainTile);
      if (!isFineFoliage && !isTreeChunk && !isMergedPropChunk && !isTerrainTile && !obj.castShadow) return;
      if (!Number.isFinite(tmpSphere.radius) || tmpSphere.radius <= 0) return;
      const isFisherProp = nm === 'song-fisherfolk-props-merged' || nm === 'song-fishing-nets-merged';
      if (obj.castShadow) obj.userData.willCastShadow = true;
      list.push({
        obj,
        cx: tmpSphere.center.x,
        cz: tmpSphere.center.z,
        radius: tmpSphere.radius,
        origCastShadow: Boolean(obj.castShadow),
        maxVisDist: isTerrainTile ? 2850 : (isFineFoliage ? 132 : (isTreeChunk ? 330 : (isFisherProp ? 310 : (isMergedPropChunk ? 310 : 0)))),
      });
    });
    staticInstCompactors = compactors;
    return list;
  };

  const viewerPosition = new THREE.Vector3(...MAP.start);
  const prevViewerPos = new THREE.Vector3(...MAP.start);
  let wakeDirX = 0, wakeDirZ = -1, wakeTrailTimer = 0, wakeInitialized = false;
  let compactQueueIdx = -1;
  let compactTargetX = 0, compactTargetZ = 0, compactFastScale = 1.0;
  let lastFastLodState = false;
  function update(dt, time, state = {}) {
    mats.water.uniforms.time.value = time;
    SONG_TERRAIN_TIME_UNIFORM.value = time;
    if (dt > 0) {
      foliageTime.value += dt;
      waterfrontTime.value += dt;
    }
    atmosphere.update(time);
    updateHero(player, dt, time, state);
    if (state.player) {
      if (!foundationsBatched) {
        foundationsBatched = true;
        for (const b of buildings) {
          if (b?.foundation) {
            b.foundation.visible = false;
            b.foundation.removeFromParent();
          }
        }
        for (const fm of foundationBatchMeshes) fm.visible = true;
        if (terrainBatchMeshes.length > 0) {
          for (let i = 0; i < terrainBatchSources.length; i++) {
            const sm = terrainBatchSources[i]?.mesh;
            if (sm) {
              sm.visible = false;
              sm.removeFromParent();
            }
          }
          for (let i = 0; i < terrainBatchMeshes.length; i++) terrainBatchMeshes[i].visible = true;
        }
      }
      viewerPosition.fromArray(state.player.position);
      const rawSpd = state.player?.speed ?? (dt > 1e-4 ? viewerPosition.distanceTo(prevViewerPos) / dt : 0);
      curViewerSpeed = Number.isFinite(rawSpd) ? rawSpd : 0;
      const vx = viewerPosition.x, vz = viewerPosition.z;
      const fastFlightLod = curViewerSpeed > 34;
      const boatMaxDistSq = fastFlightLod ? (520 * 520) : (720 * 720);
      const figMaxDistSq = fastFlightLod ? (200 * 200) : (260 * 260);
      for (let i = 0; i < positionCulledProps.length; i++) {
        const obj = positionCulledProps[i];
        const dx = obj.position.x - vx, dz = obj.position.z - vz;
        const isWide = wideCullSet.has(obj) || /boat|ship|ferry|raft|barge|bridge|banner|smoke|gate/i.test(obj.name || '');
        const inRange = dx * dx + dz * dz <= (isWide ? boatMaxDistSq : figMaxDistSq);
        if (obj.visible !== inRange) {
          obj.visible = inRange;
          setObjMatrixFrozen(obj, !inRange);
        }
      }
      if (!instCullTable) instCullTable = buildInstCullTable();
      const cullThreshSq = fastFlightLod ? (90 * 90) : (18 * 18);
      if (fastFlightLod !== lastFastLodState || (vx - lastCullX) * (vx - lastCullX) + (vz - lastCullZ) * (vz - lastCullZ) > cullThreshSq) {
        lastCullX = vx;
        lastCullZ = vz;
        lastFastLodState = fastFlightLod;
        const visScale = fastFlightLod ? 0.78 : 1.0;
        for (let i = 0; i < instCullTable.length; i++) {
          const item = instCullTable[i];
          const d = Math.hypot(item.cx - vx, item.cz - vz);
          if (item.maxVisDist > 0) {
            item.obj.visible = d <= item.maxVisDist * visScale + item.radius;
          }
          if (item.origCastShadow) {
            item.obj.castShadow = item.obj.visible && d <= 85 + Math.min(item.radius * 0.25, 45);
          }
        }
        updateStatueVisibility(vx, vz);
      }
      const compactThreshSq = fastFlightLod ? (110 * 110) : (32 * 32);
      const compactJumpSq = (vx - lastCompactX) * (vx - lastCompactX) + (vz - lastCompactZ) * (vz - lastCompactZ);
      if (staticInstCompactors && (compactQueueIdx < 0) && (compactJumpSq > compactThreshSq)) {
        lastCompactX = vx;
        lastCompactZ = vz;
        compactTargetX = vx;
        compactTargetZ = vz;
        compactFastScale = fastFlightLod ? 0.65 : 1.0;
        compactQueueIdx = 0;
      }
      if (staticInstCompactors && compactQueueIdx >= 0) {
        // 分帧紧凑刷新（瞬移大跳时加速清空远区残留实例，常规飞行每帧 2~3 组 + addUpdateRange 局部上传！）
        const isTeleportJump = compactJumpSq > 260 * 260;
        const maxPerFrame = dt === 0 ? staticInstCompactors.length : (isTeleportJump ? 12 : (fastFlightLod ? 2 : 3));
        const endCi = Math.min(staticInstCompactors.length, compactQueueIdx + maxPerFrame);
        const cvx = compactTargetX, cvz = compactTargetZ;
        const rScaleSq = compactFastScale * compactFastScale;
        for (let ci = compactQueueIdx; ci < endCi; ci++) {
          const sc = staticInstCompactors[ci];
          const { obj, total, baseMat, baseCol, instAttrs, xs, zs, cullR2 } = sc;
          const effR2 = cullR2 <= (240 * 240) ? (cullR2 * rScaleSq) : cullR2;
          const dstMat = obj.instanceMatrix.array;
          const dstCol = baseCol && obj.instanceColor ? obj.instanceColor.array : null;
          let active = 0;
          for (let i = 0; i < total; i++) {
            const dx = xs[i] - cvx;
            const dz = zs[i] - cvz;
            if (dx * dx + dz * dz <= effR2) {
              const srcOff = i * 16;
              dstMat.set(baseMat.subarray(srcOff, srcOff + 16), active * 16);
              if (dstCol) {
                const cSrc = i * 3, cDst = active * 3;
                dstCol[cDst] = baseCol[cSrc];
                dstCol[cDst + 1] = baseCol[cSrc + 1];
                dstCol[cDst + 2] = baseCol[cSrc + 2];
              }
              for (let ai = 0; ai < instAttrs.length; ai++) {
                const ia = instAttrs[ai];
                const sz = ia.itemSize;
                const sOff = i * sz, dOff = active * sz;
                for (let k = 0; k < sz; k++) ia.attr.array[dOff + k] = ia.base[sOff + k];
              }
              active++;
            }
          }
          obj.count = active;
          obj.visible = active > 0;
          if (active > 0) {
            obj.instanceMatrix.clearUpdateRanges?.();
            obj.instanceMatrix.addUpdateRange?.(0, active * 16);
            obj.instanceMatrix.needsUpdate = true;
            if (dstCol && obj.instanceColor) {
              obj.instanceColor.clearUpdateRanges?.();
              obj.instanceColor.addUpdateRange?.(0, active * 3);
              obj.instanceColor.needsUpdate = true;
            }
            for (let ai = 0; ai < instAttrs.length; ai++) {
              const ia = instAttrs[ai];
              ia.attr.clearUpdateRanges?.();
              ia.attr.addUpdateRange?.(0, active * ia.itemSize);
              ia.attr.needsUpdate = true;
            }
          }
        }
        compactQueueIdx = endCi >= staticInstCompactors.length ? -1 : endCi;
      }
      const qingxiDistSq = (vx - 178) * (vx - 178) + (vz - 885) * (vz - 885);
      const qingxiVisible = qingxiDistSq <= 680 * 680;
      for (const dyn of countyTown.dynamicExclusions) {
        if (dyn && !dyn.isInstancedMesh) dyn.visible = qingxiVisible;
      }
      const jinxiDistSq = (vx - 4360) * (vx - 4360) + (vz - 1010) * (vz - 1010);
      if (waterCity?.root) waterCity.root.visible = jinxiDistSq <= 2650 * 2650;
      const jinxiVisible = jinxiDistSq <= 750 * 750;
      for (const dyn of waterCity.dynamicExclusions) {
        if (dyn && !dyn.isInstancedMesh) dyn.visible = jinxiVisible;
      }
      const yunshuoDistSq = (vx + 2640) * (vx + 2640) + (vz + 1615) * (vz + 1615);
      if (northernFrontier?.root) northernFrontier.root.visible = yunshuoDistSq <= 2650 * 2650;
      const yunshuoVisible = yunshuoDistSq <= 780 * 780;
      for (const p of northernFrontier.patrols ?? []) {
        if (p?.group) p.group.visible = yunshuoVisible;
      }
    }
    let viewerSpeed = state.player?.speed ?? 0;
    if (state.player) {
      if (dt > 1e-4 && !viewerSpeed) {
        viewerSpeed = viewerPosition.distanceTo(prevViewerPos) / dt;
      }
      prevViewerPos.copy(viewerPosition);
    }
    // 实时驱动江面低空掠水“一剑分波”凯尔文尾迹、悬停镇水涟漪与近处舟楫水纹
    const wakeUniform = mats.water.uniforms.uWakePos?.value;
    const wakeVelUniform = mats.water.uniforms.uWakeVel?.value;
    const wakeTrail = mats.water.uniforms.uWakeTrail?.value;
    if (wakeUniform) {
      const pv = state.player?.velocity;
      const hSpeed = pv ? Math.hypot(pv[0], pv[2]) : viewerSpeed;
      let targetDirX = wakeDirX, targetDirZ = wakeDirZ;
      if (pv && hSpeed > 0.35) {
        targetDirX = pv[0] / hSpeed;
        targetDirZ = pv[2] / hSpeed;
      } else if (state.player) {
        targetDirX = Math.sin(state.player.yaw);
        targetDirZ = -Math.cos(state.player.yaw);
      }
      const dirBlend = dt > 0 ? (1 - Math.exp(-14 * dt)) : 1;
      wakeDirX = THREE.MathUtils.lerp(wakeDirX, targetDirX, dirBlend);
      wakeDirZ = THREE.MathUtils.lerp(wakeDirZ, targetDirZ, dirBlend);
      const dirNorm = Math.hypot(wakeDirX, wakeDirZ) || 1;
      wakeDirX /= dirNorm;
      wakeDirZ /= dirNorm;

      // 泛舟/踏水/低空御剑三态统一驱动大江凯尔文 V 字分波水纹与船首/足底破浪涟漪！
      const isBoatMode = state.touringMode === 'boat';
      const isWaterWalkMode = Boolean(state.waterWalking);
      const bowOffset = isBoatMode ? 3.85 : (isWaterWalkMode ? 0.35 : 2.25);
      const bowX = viewerPosition.x + wakeDirX * bowOffset;
      const bowZ = viewerPosition.z + wakeDirZ * bowOffset;
      const groundUnderSword = Math.min(groundAt(viewerPosition.x, viewerPosition.z), groundAt(bowX, bowZ));
      const overWater = groundUnderSword < -0.05;
      const waterSurfaceY = sampleRiverSurfaceY(bowX, bowZ, time);
      const altAboveWater = viewerPosition.y - waterSurfaceY;
      const lowAltFade = isBoatMode
        ? (overWater ? (0.55 + Math.min(0.65, hSpeed * 0.085)) : 0)
        : (isWaterWalkMode
          ? (overWater ? Math.max(0, 1 - altAboveWater / 3.0) * (0.62 + Math.min(0.45, hSpeed * 0.045)) : 0)
          : (overWater ? (1 - THREE.MathUtils.smoothstep(altAboveWater, 1.82, 10.6)) : 0));
      const boostFactor = state.player?.boosting ? 1 : THREE.MathUtils.smoothstep(hSpeed, isBoatMode ? 9 : 34, isBoatMode ? 18 : 96);

      wakeUniform.set(bowX, altAboveWater, bowZ, lowAltFade);
      if (wakeVelUniform) {
        wakeVelUniform.set(wakeDirX, wakeDirZ, hSpeed, boostFactor);
      }

      if (wakeTrail && wakeTrail.length === WAKE_TRAIL_LENGTH) {
        const minSkimSpeed = isBoatMode ? 0.45 : (isWaterWalkMode ? 0.55 : 1.8);
        const fullSkimSpeed = isBoatMode ? 3.5 : (isWaterWalkMode ? 4.2 : 7.2);
        const activeSkim = lowAltFade * THREE.MathUtils.smoothstep(hSpeed, minSkimSpeed, fullSkimSpeed);
        const baseHalfW = isBoatMode ? (0.72 + 0.25 * boostFactor) : (isWaterWalkMode ? (0.36 + 0.16 * boostFactor) : (0.34 + 0.16 * boostFactor));
        const jumpDist = Math.hypot(bowX - wakeTrail[1].x, bowZ - wakeTrail[1].y);
        if (!wakeInitialized || jumpDist > 34) {
          for (let k = 0; k < WAKE_TRAIL_LENGTH; k++) {
            wakeTrail[k].set(bowX - wakeDirX * (k * 0.35), bowZ - wakeDirZ * (k * 0.35), baseHalfW, 0);
          }
          wakeInitialized = true;
        } else if (dt > 0) {
          wakeTrailTimer += dt;
          const expandRate = isBoatMode
            ? (0.98 + Math.min(hSpeed, 22) * 0.09)
            : (1.28 + Math.min(hSpeed, 96) * 0.036);
          const decay = Math.exp(-dt * (isBoatMode ? 0.65 : 1.12));
          for (let k = 1; k < WAKE_TRAIL_LENGTH; k++) {
            wakeTrail[k].z = Math.min(11.5, wakeTrail[k].z + dt * expandRate);
            wakeTrail[k].w *= decay;
            if (wakeTrail[k].w < 0.002) wakeTrail[k].w = 0;
          }
          const targetSpacing = isBoatMode
            ? THREE.MathUtils.clamp(0.95 + hSpeed * 0.075, 0.95, 3.6)
            : THREE.MathUtils.clamp(1.55 + hSpeed * 0.048, 1.55, 5.2);
          if (jumpDist >= targetSpacing || (wakeTrailTimer >= 0.075 && jumpDist >= 0.35)) {
            for (let k = WAKE_TRAIL_LENGTH - 1; k >= 2; k--) {
              wakeTrail[k].copy(wakeTrail[k - 1]);
            }
            // 若该采样点岸线已高于水面，自动截断尾迹强度防止冲上陆地
            const sampleShoreFade = 1 - THREE.MathUtils.smoothstep(groundUnderSword, -0.10, -0.02);
            wakeTrail[1].set(bowX, bowZ, baseHalfW, activeSkim * sampleShoreFade);
            wakeTrailTimer = 0;
          }
        }
        const liveShoreFade = 1 - THREE.MathUtils.smoothstep(groundUnderSword, -0.10, -0.02);
        wakeTrail[0].set(
          bowX + wakeDirX * 0.28,
          bowZ + wakeDirZ * 0.28,
          baseHalfW * 0.72,
          activeSkim * liveShoreFade,
        );
      }
    }
    const activityCenters = mats.water.uniforms.uActivityCenters?.value;
    if (activityCenters && boats.length > 0) {
      // 选出距玩家最近的 6 艘江舟更新动态涟漪槽位 [6..11]
      let s0 = null, s1 = null, s2 = null, s3 = null, s4 = null, s5 = null;
      let d0 = Infinity, d1 = Infinity, d2 = Infinity, d3 = Infinity, d4 = Infinity, d5 = Infinity;
      for (let bi = 0; bi < boats.length; bi++) {
        const bp = boats[bi].position;
        const dx = bp.x - viewerPosition.x, dz = bp.z - viewerPosition.z;
        const d2Sq = dx * dx + dz * dz;
        if (d2Sq < d0) { d5 = d4; s5 = s4; d4 = d3; s4 = s3; d3 = d2; s3 = s2; d2 = d1; s2 = s1; d1 = d0; s1 = s0; d0 = d2Sq; s0 = boats[bi]; }
        else if (d2Sq < d1) { d5 = d4; s5 = s4; d4 = d3; s4 = s3; d3 = d2; s3 = s2; d2 = d1; s2 = s1; d1 = d2Sq; s1 = boats[bi]; }
        else if (d2Sq < d2) { d5 = d4; s5 = s4; d4 = d3; s4 = s3; d3 = d2; s3 = s2; d2 = d2Sq; s2 = boats[bi]; }
        else if (d2Sq < d3) { d5 = d4; s5 = s4; d4 = d3; s4 = s3; d3 = d2Sq; s3 = boats[bi]; }
        else if (d2Sq < d4) { d5 = d4; s5 = s4; d4 = d2Sq; s4 = boats[bi]; }
        else if (d2Sq < d5) { d5 = d2Sq; s5 = boats[bi]; }
      }
      const picked = [s0, s1, s2, s3, s4, s5];
      for (let k = 0; k < 6; k++) {
        const bItem = picked[k];
        if (bItem && activityCenters[6 + k]) {
          const moving = (bItem.userData?.speed ?? 0) > .1 || bItem.userData?.isGrandTreasureShip ? 1.15 : .78;
          const wakeR = bItem.userData?.wakeRadius ?? 5.8;
          activityCenters[6 + k].set(bItem.position.x, bItem.position.z, wakeR, moving);
        }
      }
    }
    for (const waterfall of waterfalls) {
      if (waterfall.material) waterfall.update(dt);
      else waterfall.update(dt, time);
    }
    const scoopWheels = groundAt.scoopWaterwheels;
    if (scoopWheels && scoopWheels.length > 0 && dt > 0) {
      const hV = Boolean(state?.player?.position);
      const vpx = viewerPosition.x, vpz = viewerPosition.z;
      for (let i = 0; i < scoopWheels.length; i++) {
        const w = scoopWheels[i];
        if (!w?.spinner) continue;
        if (hV) {
          const dx = w.x - vpx, dz = w.z - vpz;
          if (dx * dx + dz * dz > 950 * 950) continue;
        }
        w.spinner.rotation.x = (w.spinner.rotation.x + dt * w.speed) % TAU;
      }
    }
    const hasViewer = Boolean(state?.player?.position);
    const activeViewer = hasViewer ? viewerPosition : null;
    const smokeHour = state?.dayNight?.hour ?? 12.0;
    const smokeRain = state?.weather?.rain ?? getGlobalWindState().rain ?? 0;
    const hearthSmokeFactor = computeCookingSmokeFactor(smokeHour, { kind: 'hearth', rain: smokeRain });
    ambient.update(dt, activeViewer);
    villageLife.update(dt, activeViewer, hearthSmokeFactor);
    livingWorld.update(dt, activeViewer, hearthSmokeFactor);
    details.update(dt, time);
    songVignettes.update(dt);
    countyTown.update(dt);
    marketTowns.update(dt);
    pagodas.update(dt, viewerPosition);
    mountainSanctuaries.update(dt);
    treasureShips.update(dt, viewerPosition);
    northernFrontier.update(dt);
    waterCity.update(dt);
    wuxiaWonders.update(dt, time, viewerPosition);
    farmlandsAndSuburbs.update(dt, activeViewer);
    transportSystem.update(dt);
    woodlands.update(dt);
    fisherfolk.update?.(dt);
    paintedMeadows.update(dt, viewerPosition);
    songBuildingInstancer.update(activeViewer, {
      isFastFlight: viewerSpeed > 22,
      isStreetLevel: hasViewer ? (viewerPosition.y - Math.max(0, groundAt(viewerPosition.x, viewerPosition.z))) < 22 : false,
    });

    const wLive = getGlobalWindState();
    const wBoost = 0.75 + wLive.strength * 2.2;
    const vx = viewerPosition.x, vz = viewerPosition.z;
    const WORLD_DYN_R2 = 820 * 820;
    for (const buoy of southBuoys) {
      if (hasViewer && dt > 0 && (buoy.mesh.position.x - vx) ** 2 + (buoy.mesh.position.z - vz) ** 2 > WORLD_DYN_R2) continue;
      const bobY = buoy.baseY + Math.sin(time * (1.35 + wLive.strength * 1.2) + buoy.phase) * (.09 * wBoost);
      buoy.mesh.position.y = bobY;
      buoy.mesh.rotation.z = Math.sin(time * (1.2 + wLive.strength * 1.1) + buoy.phase) * (.05 * wBoost);
      if (buoy.glow) buoy.glow.position.y = bobY;
    }
    for (const shuttle of southShuttles) {
      if (hasViewer && dt > 0 && (shuttle.boat.position.x - vx) ** 2 + (shuttle.boat.position.z - vz) ** 2 > 1100 * 1100) continue;
      const phaseRate = (shuttle.linearSpeed * 2) / shuttle.routeLen;
      shuttle.phase += dt * phaseRate;
      const t = (Math.sin(shuttle.phase) + 1) * .5;
      const shuttleX = shuttle.from[0] + (shuttle.to[0] - shuttle.from[0]) * t;
      const shuttleZ = shuttle.from[1] + (shuttle.to[1] - shuttle.from[1]) * t;
      const dir = Math.cos(shuttle.phase) >= 0 ? 1 : -1;
      shuttle.boat.position.set(shuttleX, .25 + Math.sin(time * (1.5 + wLive.strength * 1.2) + shuttle.phase) * (.03 * wBoost), shuttleZ);
      shuttle.boat.rotation.y = Math.atan2((shuttle.to[0] - shuttle.from[0]) * dir, (shuttle.to[1] - shuttle.from[1]) * dir);
      shuttle.boat.rotation.z = Math.sin(time * (1.4 + wLive.strength * 1.1) + shuttle.phase) * (.025 * wBoost);
      if (shuttle.boat.userData.animate) shuttle.boat.userData.animate(time, viewerPosition);
    }
    for (const walker of southWalkers) {
      if (hasViewer && dt > 0 && (walker.center[0] - vx) ** 2 + (walker.center[1] - vz) ** 2 > WORLD_DYN_R2) continue;
      const angularRate = walker.linearSpeed / Math.max(4, walker.radius * .82);
      walker.phase += dt * angularRate;
      walker.walkDist += dt * walker.linearSpeed;
      const wx = walker.center[0] + Math.cos(walker.phase) * walker.radius;
      const wz = walker.center[1] + Math.sin(walker.phase) * walker.radius * .62;
      const gy = Math.max(.85, groundAt(wx, wz));
      walker.group.position.set(wx, gy + Math.abs(Math.sin(walker.walkDist * 2.35)) * .018, wz);
      walker.group.rotation.y = Math.atan2(-Math.sin(walker.phase) * walker.radius, Math.cos(walker.phase) * walker.radius * .62);
      const stride = Math.sin(walker.walkDist * 2.35) * .25;
      if (walker.legs) { walker.legs[0].rotation.x = stride; walker.legs[1].rotation.x = -stride; }
      if (walker.arms) { walker.arms[0].rotation.x = -stride * .5; walker.arms[1].rotation.x = stride * .5; }
    }
    for (const plane of mistPlanes) {
      plane.position.x += dt * (1.2 + wLive.strength * 6.5) * wLive.dirX;
      if (plane.position.x > 9600) plane.position.x = -9600;
      if (plane.position.x < -9600) plane.position.x = 9600;
    }
    for (const raft of riverRafts) {
      if (hasViewer && dt > 0 && (raft.baseX - vx) ** 2 + (raft.laneZ - vz) ** 2 > 1050 * 1050) continue;
      const angularRate = raft.linearSpeed / raft.driftRange;
      raft.phase += dt * angularRate;
      const driftX = raft.baseX + Math.sin(raft.phase) * raft.driftRange;
      const dir = Math.cos(raft.phase) >= 0 ? 1 : -1;
      raft.group.position.x = driftX;
      raft.group.position.z = raft.laneZ + Math.sin(raft.phase * 2.0) * 1.6;
      raft.group.rotation.y = dir > 0 ? 0 : Math.PI;
      raft.group.position.y = .025 + Math.sin(time * (1.6 + wLive.strength * 1.3) + raft.baseX * .01) * (.022 * wBoost);
      raft.group.rotation.z = Math.sin(time * (1.4 + wLive.strength * 1.2) + raft.baseX * .02) * (.022 * wBoost);
      raft.bird.position.y = .24 + Math.sin(time * 2.1 + raft.baseX * .01) * .02;
      raft.bird.rotation.z = Math.sin(time * 1.6) * .035;
    }
    for (const walker of riverWalkers) {
      if (hasViewer && dt > 0 && (walker.startX - vx) ** 2 + (walker.fixedZ - vz) ** 2 > WORLD_DYN_R2) continue;
      const angularRate = walker.linearSpeed / walker.walkSpan;
      walker.phase += dt * angularRate;
      const speedFactor = Math.abs(Math.cos(walker.phase));
      walker.walkDist += dt * walker.linearSpeed * speedFactor;
      const walkX = walker.startX + Math.sin(walker.phase) * walker.walkSpan;
      const walkZ = walker.fixedZ;
      const gy = Math.max(.65, groundAt(walkX, walkZ));
      walker.group.position.set(walkX, gy + Math.abs(Math.sin(walker.walkDist * 2.35)) * .016 * speedFactor, walkZ);
      walker.group.rotation.y = Math.cos(walker.phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      const stride = Math.sin(walker.walkDist * 2.35) * .24 * (.35 + .65 * speedFactor);
      if (walker.legs) {
        if (walker.isQuadruped && walker.legs.length >= 4) {
          walker.legs[0].rotation.x = stride;
          walker.legs[1].rotation.x = -stride;
          walker.legs[2].rotation.x = -stride;
          walker.legs[3].rotation.x = stride;
        } else {
          walker.legs[0].rotation.x = stride;
          walker.legs[1].rotation.x = -stride;
        }
      }
      if (walker.arms) { walker.arms[0].rotation.x = -stride * .5; walker.arms[1].rotation.x = stride * .5; }
    }
    scrollSettlements.update(dt);
  }

  function setGrowth(t) { root.scale.y = Math.max(.01, t); }
  for (const site of riverLandmarkSites) scrollSettlements.placedSites.push(site);

  const landscape = {
    surfaces, groundAt, buildings, roads, collisionGuard, livingWorld, distantBridges, details, mountainHamlets,
    countyTown, marketTowns, pagodas, mountainSanctuaries, treasureShips, northernFrontier,
    waterCity, wuxiaWonders, farmlandsAndSuburbs, transportSystem, waterfalls,
    woodlandStilts, woodlands, fisherfolk, paintedMeadows,
    scroll: { settlements: scrollSettlements.stats, placedSites: scrollSettlements.placedSites },
    willows: { count: willows.count, placements: willows.placements },
    bridge: { deck: bridgeDeck, deckMesh: bridgeDeck, entrances, samples: bridgeSamples, pierFeet, heightAt, center: [bx, bh, bz], centerClearance: bh - .28 },
    dock: { deck: dockDeck, entrance: dockEntrance, end: dockEnd, samples: dockSamples },
    waterfall: { mesh: fallsMesh, centerline: fallsPath },
  };

  // 补齐所有 2D collisionGuard 障碍物的 3D 物理防穿模包围盒（空间哈希 O(1) 匹配，敞轩亭台拆分为基座+屋盖碰撞）
  if (Array.isArray(collisionGuard?.obstacles) && Array.isArray(colliders)) {
    const CELL = 24;
    const boxGrid = new Map();
    for (const c of colliders) {
      if (c.type !== 'box' || (c.max[1] - c.min[1]) <= 1.8) continue;
      const gx0 = Math.floor((c.min[0] - 2.0) / CELL);
      const gx1 = Math.floor((c.max[0] + 2.0) / CELL);
      const gz0 = Math.floor((c.min[2] - 2.0) / CELL);
      const gz1 = Math.floor((c.max[2] + 2.0) / CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = `${gx},${gz}`;
          let arr = boxGrid.get(key);
          if (!arr) { arr = []; boxGrid.set(key, arr); }
          arr.push(c);
        }
      }
    }
    const skipKinds = new Set([
      'stair',
      'bailu-academy',
      'camp',
      'temple-compound',
      'abbey-compound',
      'scenic-overlook',
      'confucian-temple',
      'yamen-compound',
      'gentry-manor',
      'urban-aristocrat-mansion',
      'rural-landlord-estate',
      'prefectural-sub-citadel',
      'pagoda',
      'haimen-lighthouse',
    ]);
    const openPavilionKinds = new Set(['pavilion', 'ferry-pavilion', 'wayfarer-pavilion', 'sea-pavilion']);
    const heightByKind = {
      shrine: 4.8,
      'beacon-tower': 12.5,
      watermill: 5.4,
      'estate-wall': 3.3,
      wall: 3.1,
      stall: 3.0,
      'wharf-stall': 3.0,
      'wharf-cargo': 2.0,
      'wharf-cart': 1.9,
      well: 1.4,
    };
    for (const o of collisionGuard.obstacles) {
      if (!o || skipKinds.has(o.kind)) continue;
      const bucket = boxGrid.get(`${Math.floor(o.x / CELL)},${Math.floor(o.z / CELL)}`);
      let has3D = false;
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const b = bucket[i];
          if (o.x >= b.min[0] - 2.0 && o.x <= b.max[0] + 2.0 && o.z >= b.min[2] - 2.0 && o.z <= b.max[2] + 2.0) {
            has3D = true;
            break;
          }
        }
      }
      if (has3D) continue;
      const gy = Math.max(0.2, groundAt(o.x, o.z));
      const c = Math.abs(Math.cos(o.yaw || 0)), s = Math.abs(Math.sin(o.yaw || 0));
      const w = Math.max(1.2, (o.halfW ? o.halfW * 2 : o.width) || 3.2);
      const d = Math.max(1.2, (o.halfD ? o.halfD * 2 : o.depth) || 3.2);
      const hw = (w * c + d * s) * 0.46;
      const hd = (w * s + d * c) * 0.46;
      if (openPavilionKinds.has(o.kind)) {
        colliders.push(
          { type: 'box', min: [o.x - hw, gy - 1.5, o.z - hd], max: [o.x + hw, gy + 0.55, o.z + hd] },
          { type: 'box', min: [o.x - hw * 1.08, gy + 2.75, o.z - hd * 1.08], max: [o.x + hw * 1.08, gy + 5.2, o.z + hd * 1.08] },
        );
      } else {
        const h = heightByKind[o.kind] ?? 3.4;
        colliders.push({
          type: 'box',
          min: [o.x - hw, gy - 1.2, o.z - hd],
          max: [o.x + hw, gy + h, o.z + hd],
        });
      }
    }
  }

  let sanitizedVertices = 0;
  const seenGeos = new Set();
  root.traverse(object => {
    if (object.isInstancedMesh && !object.boundingSphere) {
      object.computeBoundingSphere();
    }
    const geometry = object.geometry;
    if (!geometry || seenGeos.has(geometry) || !geometry.attributes?.position) return;
    seenGeos.add(geometry);
    const array = geometry.attributes.position.array;
    const len = array.length;
    let changed = false;
    for (let index = 0; index < len; index++) {
      const v = array[index];
      if (!(v === v && v > -1e30 && v < 1e30)) { array[index] = 0; changed = true; sanitizedVertices++; }
    }
    if (changed) {
      geometry.attributes.position.needsUpdate = true;
      geometry.computeBoundingSphere();
      if (geometry.computeBoundingBox) geometry.computeBoundingBox();
    } else if (!geometry.boundingSphere) {
      geometry.computeBoundingSphere();
    }
  });

  // 汇总主世界全部官道与城街路权走廊供 CI 与动态校验共享！
  roadCorridorGuard.ingestWorldRoads(roads, 1.0);

  // 主角与主世界全量村民、三大城池市井人潮、车马及沿江洲渚行人实时碰撞分离（根除主角穿人！）
  const resolveHeroActorCollision = (x, y, z, heroRadius = 0.34) => {
    let cx = x, cz = z, hit = false;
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
    if (villageLife?.resolveActorCollision) {
      const r1 = villageLife.resolveActorCollision(cx, y, cz, heroRadius);
      if (r1.hit) { hit = true; cx = r1.x; cz = r1.z; }
    }
    if (livingWorld?.resolveActorCollision) {
      const r2 = livingWorld.resolveActorCollision(cx, y, cz, heroRadius);
      if (r2.hit) { hit = true; cx = r2.x; cz = r2.z; }
    }
    for (let i = 0; i < riverWalkers.length; i++) {
      const gp = riverWalkers[i].group?.position;
      if (gp) pushCircle(gp.x, gp.y, gp.z, riverWalkers[i].isQuadruped ? 0.65 : 0.34);
    }
    for (let i = 0; i < southWalkers.length; i++) {
      const gp = southWalkers[i].group?.position;
      if (gp) pushCircle(gp.x, gp.y, gp.z, 0.34);
    }
    return { hit, x: cx, z: cz };
  };

  update(0, 0, {});
  return {
    root, player, heroFill, colliders, waterMeshes, mats, update, setGrowth, boats,
    birds: ambient.birds, ambient, villageLife, livingWorld, collisionGuard, roadCorridorGuard,
    surfaceYAt, resolveHeroActorCollision, bridge, landscape,
    riverWalkers, riverRafts, riverLandmarkSites, sanitizedVertices,
    southShuttles, southWalkers, southBuoys, southVillageCenters,
    songVignettes, countyTown, marketTowns, pagodas, mountainSanctuaries, treasureShips, northernFrontier,
    waterCity, wuxiaWonders, farmlandsAndSuburbs, transportSystem, waterfalls,
    woodlandStilts, woodlands, fisherfolk, paintedMeadows, songBuildingInstancer,
    planDistrictAt: value => districtAt(value),
    waterScaleAt,
    setWaterMirrorWarmupDefer,
  };
}

export function createWorld(scene, options = {}) {
  const { onProgress } = options;
  const iter = generateWorld(scene, options);
  let res = iter.next();
  while (!res.done) {
    if (typeof onProgress === 'function') onProgress(res.value.stage, res.value);
    res = iter.next();
  }
  if (typeof onProgress === 'function') {
    onProgress('ready', { stage: 'ready', percent: 100, label: '画卷初成 · 御剑乘风破云来', detail: '千里江山万象齐备，即刻入画御剑！' });
  }
  return res.value;
}

function yieldToPaintFrame() {
  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const fallback = setTimeout(finish, 26);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        clearTimeout(fallback);
        setTimeout(finish, 0);
      });
    }
  });
}

export async function createWorldAsync(scene, options = {}) {
  const { onProgress } = options;
  const iter = generateWorld(scene, options);
  let res = iter.next();
  while (!res.done) {
    if (typeof onProgress === 'function') {
      await onProgress(res.value);
    }
    await yieldToPaintFrame();
    res = iter.next();
  }
  const doneInfo = { stage: 'ready', percent: 100, label: '画卷初成 · 御剑乘风破云来', detail: '千里江山万象齐备，即刻入画御剑！' };
  if (typeof onProgress === 'function') {
    await onProgress(doneInfo);
  }
  return res.value;
}

// 极速单城真机 WebGL 航拍与街巷检视构造器（仅构筑目标城池单幅平原 + 城池全量建筑与道路，1~2s 内完成零超时！）
export function createCityPreview(scene, cityKey = 'yunshuo') {
  resetWorldSeed(72819);
  const presets = {
    yunshuo: {
      cx: -2640, cy: 20, cz: -1615,
      views: [
        { pos: [-2640, 390, -1600], target: [-2640, 18, -1615], fov: 46 },
        { pos: [-2640, 150, -1330], target: [-2640, 20, -1625], fov: 46 },
        { pos: [-2940, 120, -1530], target: [-2640, 22, -1620], fov: 44 },
        { pos: [-2525, 68, -1475], target: [-2645, 22, -1610], fov: 44 },
      ],
    },
    jinxi: {
      cx: 4360, cy: 4, cz: 1010,
      views: [
        { pos: [4360, 560, 1020], target: [4360, 4, 1010], fov: 46 },
        { pos: [4360, 195, 1395], target: [4360, 4, 1015], fov: 46 },
        { pos: [4015, 165, 1215], target: [4360, 4, 1030], fov: 44 },
        { pos: [4285, 62, 1175], target: [4370, 5, 1015], fov: 44 },
      ],
    },
    qingxi: {
      cx: 178, cy: 4, cz: 885,
      views: [
        { pos: [178, 430, 895], target: [178, 4, 885], fov: 46 },
        { pos: [178, 155, 1185], target: [178, 4, 885], fov: 46 },
        { pos: [-95, 140, 1040], target: [178, 4, 885], fov: 44 },
        { pos: [95, 58, 990], target: [178, 5, 865], fov: 44 },
      ],
    },
  };
  const spec = presets[cityKey] ?? presets.yunshuo;
  const root = new THREE.Group();
  root.name = `city-preview-${cityKey}`;
  scene.add(root);

  const colliders = [], branches = [], boats = [], buildings = [], roads = [], pilingWaterPoints = [];
  const mineral = mineralTexture();
  const homesteadTex = createHomesteadTextures();
  const archTex = getSongArchTextures();
  const boatMaterials = createBoatMaterials();
  const fakeTimeUniform = uniform(1.2);
  const waterMat = standard(0x3a6f75, { roughness: .22, metalness: .12 });
  const mats = {
    mountain: standard(0xffffff, { vertexColors: true, map: mineral, bumpMap: mineral, bumpScale: .065 }),
    earth: standard(0xffffff, { vertexColors: true, roughness: .94 }),
    rock: standard(0x698574, { map: mineral, bumpMap: mineral, bumpScale: .035 }),
    blueRock: standard(0x3a7b92, { map: mineral, bumpMap: mineral, bumpScale: .05 }),
    jadeRock: standard(0x5b917d, { map: mineral, bumpMap: mineral, bumpScale: .05 }),
    wood: standard(0x745b3f, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    woodLight: standard(0xad9364, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .020 }),
    darkWood: standard(0x3a4d42, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    roof: standard(0x3a5f56, { side: THREE.DoubleSide, roughness: .80, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .036 }),
    thatch: standard(0xb89f60, { side: THREE.DoubleSide, roughness: .95, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .16 }),
    thatchDark: standard(0x8e7b4b, { side: THREE.DoubleSide, roughness: .97, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .16 }),
    mudWall: standard(0xc9b487, { roughness: .95, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .08 }),
    wattleWall: standard(0xb7a06f, { roughness: .94, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .09 }),
    timber: standard(0x836844, { roughness: .86, map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    slate: standard(0x4a5962, { roughness: .82, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .032 }),
    stoneSlab: standard(0x788583, { roughness: .86, map: archTex?.ashlarMap ?? mineral, bumpMap: archTex?.ashlarBump ?? mineral, bumpScale: .032 }),
    flagstoneRoad: createSongRoadMaterial('flagstone'),
    gravelRoad: createSongRoadMaterial('gravel'),
    dirtRoad: createSongRoadMaterial('dirt'),
    reed: standard(0x7c8a52),
    reedTip: standard(0xc8bc8e),
    wall: standard(0xdcd1b6, { roughness: .88, map: archTex?.plasterMap ?? null, bumpMap: archTex?.plasterMap ?? null, bumpScale: .020 }),
    foliage: standard(0x2f5a43),
    sand: standard(0xb5a476, { roughness: .94, map: mineral, bumpMap: mineral, bumpScale: .025 }),
    window: standard(0x5e583c, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .012 }),
    water: { uniforms: { time: fakeTimeUniform } },
  };
  applySongMountainShader(mats.earth, { isEarth: true });

  const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), waterMat);
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.set(spec.cx, 0, spec.cz);
  waterPlane.receiveShadow = true;
  root.add(waterPlane);

  const nearbyPlains = ALLUVIAL_PLAINS.filter(p => Math.hypot(p.x - spec.cx, p.z - spec.cz) < Math.max(p.rx, p.rz) + 500);
  const plainSurfaces = nearbyPlains.map(p => buildAlluvialPlainSurface(root, p, mats, colliders, { coastGeometry, coastHeight }, true, []));

  const groundAt = (x, z) => {
    let h = -.32;
    for (let i = 0; i < plainSurfaces.length; i++) {
      const s = plainSurfaces[i];
      if (x >= s.min[0] && x <= s.max[0] && z >= s.min[2] && z <= s.max[2]) {
        const sh = s.heightAt(x, z);
        if (sh > h) h = sh;
      }
    }
    return h;
  };
  const pavedZones = [];
  groundAt.pavedZones = pavedZones;
  groundAt.addPavedZone = (minX, maxX, minZ, maxZ) => pavedZones.push({ minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX), minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ) });
  groundAt.isInPavedZone = (px, pz, m = 0.85) => pavedZones.some(z => px >= z.minX - m && px <= z.maxX + m && pz >= z.minZ - m && pz <= z.maxZ + m);
  groundAt.paddyPlots = [];
  groundAt.addPaddyPlot = () => {};
  groundAt.isInPaddy = () => false;
  groundAt.obbOverlapsPaddy = () => false;
  groundAt.isInWaterfallStream = () => false;

  const paddyMaterial = createMirrorPaddyMaterial(fakeTimeUniform);
  const bundMat = standard(0x7c744e, { roughness: .96 });

  if (cityKey === 'qingxi') {
    createSongCountyTown({
      root, mats, boatMaterials, groundAt, colliders, buildings, roads, boats, branches, pilingWaterPoints,
      detailScale: 1,
      builders: { house, pavilion, ribbon, box, beam, roof, pine, consolidate, createBoat },
    });
  } else if (cityKey === 'jinxi') {
    createSongWaterCity({
      root, mats, groundAt, colliders, buildings, roads, boats, branches, pilingWaterPoints,
      builders: { house, ribbon, box, roof, pine, consolidate },
    });
  } else {
    createSongNorthernFrontier({
      root, mats, boatMaterials, groundAt, colliders, buildings, roads, boats, branches, pilingWaterPoints,
      detailScale: 1, paddyMaterial, bundMat,
      builders: { house, ribbon, box, beam, roof, pine, consolidate, createBoat },
    });
  }
  // 将城内全部静态网格合并为 ~40 次 Draw Call，确保软件 WebGL 4 视角秒渲不卡顿！
  try { consolidate(root, new Set()); } catch (e) {}

  if (branches.length > 0) {
    const pineCrownMat = standard(0xffffff, { vertexColors: true, roughness: .85, side: THREE.DoubleSide });
    const crownInstances = new THREE.InstancedMesh(pineCrownGeometry, pineCrownMat, branches.length);
    root.add(crownInstances);
    root.updateWorldMatrix(true, true);
    const rootInv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
    branches.forEach((b, i) => {
      crownInstances.setMatrixAt(i, m4.copy(rootInv).multiply(b.matrixWorld));
      b.visible = false;
    });
    crownInstances.computeBoundingSphere();
  }

  return { root, spec, buildings, roads };
}

