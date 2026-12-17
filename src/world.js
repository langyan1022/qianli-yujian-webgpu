import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { SongStandardNodeMaterial } from './tsl/material-base.js';
import { SONG_TERRAIN_TIME_UNIFORM, SONG_MOUNTAIN_LIGHT_UNIFORMS } from './tsl/terrain-foliage-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { MAP, SCENERY } from './config.js';
import { createHero, updateHero } from './hero.js';
import {setCanopyFocus} from './tsl/canopy-sight.js';
import { createRiver, createShorelineMaterial, sampleRiverSurfaceY, WAKE_TRAIL_LENGTH } from './river.js';
import { createAtmosphere } from './atmosphere.js';
import { createAmbientLife } from './ambient-life.js';
import { ferryMotion, ferryTraffic } from './world/river-crossing.js';
import { canalFleet } from './world/canal-fleet.js';
import { distantFishingFleet } from './world/distant-fleet.js';
import { createVillageLife } from './village-life.js';
import {fieldMirror} from './world/field-mirror.js';
import { actorContact } from './world/actor-contact.js';
import {innHorses} from './world/stable-herd.js';
import { createActorView } from './world/actor-view.js';
import {createWalkerPassing} from './world/walker-passing.js';
import {travelingParty} from './world/wayfarers.js';
import {posternRoutes} from './world/jinxi-links.js';
import { localLights } from './local-lights.js';
import { fenceSegments } from './world/homestead-access.js';
import { pushAlignedOrObbCollider } from './song-metrics.js';
import {crossingColliders} from './world/field-crossings.js';
import { addVillageCraft } from './world/village-craft.js';
import { createVillageShadows } from './world/village-shadows.js';
import { createNearOccluders } from './world/near-occluders.js';
import { createWoodlandBelt } from './world/woodland-belt.js';
import { plantMoat } from './world/moat-verge.js';
import {riverTerraces} from './world/river-terraces.js';
import { pinePlacements, moveFieldPines, scrollPines } from './world/scroll-pines.js';
import { MILL_APPROACH } from './world/world-builders.js';
import { createVillageLighting } from './world/village-lighting.js';
import { placeVillagePavilion } from './world/village-pavilion.js';
import { fieldRicks } from './world/rice-ricks.js';
import { pairRiceShoots } from './world/rice-shoots.js';
import { ridgePalette } from './world/scroll-pigments.js';
import { fieldSurfaces } from './world/field-surfaces.js';
import { createFoliageView, updateNearbyInstances } from './world/foliage-view.js';
import { compactShading } from './world/static-shading.js';
import { createDistrictView } from './world/district-view.js';
import { rampartView } from './world/rampart-view.js';
import { createTerrainLOD } from './world/terrain-lod.js';
import { hideForReflection, restoreAfterReflection, prepareReflection } from './world/reflection-mask.js';
import { createVillageSurfaceMaps, refineVillageBamboo } from './world/village-surfaces.js';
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
import {fishingResidents} from './world/fishing-residents.js';
import {postalTraffic} from './world/postal-traffic.js';
import {relayLife} from './world/relay-life.js';
import {lakePavilions} from './world/cuiwei-pavilion.js';
import { lizhu, lizhuSurface, isLizhuGlen, longxuBed } from './world/lizhu-plan.js';
import { buildLizhuBridge } from './world/lizhu-bridge.js';
import { buildLongxuPool } from './world/longxu-pool.js';
import {bridgeVisitors} from './world/lizhu-visitors.js';
import {lakeCompany} from './world/cuiwei-company.js';
import {relayBuildings} from './world/relay-station.js';
import {fishingWharves,moorSkiffs} from './world/fishing-villages.js';
import { buildSection, yieldToPaintFrame } from './world/build-sections.js';
import { settlementSteps } from './scroll-settlements.js';
import { addSongBambooClump, beginBambooCollector, flushBambooCollector, buildAlluvialPlainSurface, buildCompactTimberPier, basinSteps } from './plains-and-basins.js';
import { createSongVignettes } from './song-vignettes.js';
import { createSongCountyTown, countySteps } from './song-county-town.js';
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
import { createSongNorthernFrontier, northSteps } from './song-northern-frontier.js';
import { createSongWaterCity, waterCitySteps } from './song-water-city.js';
import { createSongWuxiaWondersAndCamps } from './song-wuxia-wonders-and-camps.js';
import { farmlandSteps } from './song-farmlands-and-suburbs.js';
import { prepareTeaCourts } from './world/tea-yard.js';
import { createWorldCollisionGuard } from './world-collision-guard.js';
import { createRoadCorridorGuard } from './road-corridor-guard.js';
import { animalSites } from './world/settlement-footing.js';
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
  random, resetWorldSeed, mesh, box, beam, mergeEntriesDirect, consolidate, consolidateSteps, dedupeStaticMaterials, freezeStaticSubtree,
  mineralTexture, massSeed, terrain, island, staticTileSelection,
} from './world/world-terrain-merge.js';
import {
  roof, house, terrainRibbons, shoreline, pavilion, distantBridge,
  pine, scrollScenes, buildBambooRaftMesh,
} from './world/world-builders.js';

// Progress budgets follow measured world construction costs. Report a step
// immediately before its work so the text names the operation in flight.
function* generateWorld(scene, { textures = true, quality = 'high' } = {}) {
  const step = (stage, percent, label, detail) => ({ stage, percent, label, detail });
  yield step('mountains', 0, '石青石绿', '正在铺设江面、山石与木构的底色');
  const detailScale = quality === 'low' ? .35 : quality === 'medium' ? .72 : 1;
  resetWorldSeed(72819);
  beginBambooCollector();
  const root = new THREE.Group();
  root.name = 'long-scroll-landscape';
  scene.add(root);
  const colliders = [], branches = [], waterMeshes = [], boats = [];
  const mineral = textures ? mineralTexture() : null, river = createRiver(), atmosphere = createAtmosphere();
  const homesteadTex = textures ? createVillageSurfaceMaps() : null;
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
    roof: standard(0x586363, { side: THREE.DoubleSide, roughness: .80, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .063 }),
    thatch: standard(0xb79460, { side: THREE.DoubleSide, roughness: .95, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .045 }),
    thatchDark: standard(0x938159, { side: THREE.DoubleSide, roughness: .97, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .045 }),
    mudWall: standard(0xecd1a2, { roughness: .95, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .031 }),
    wattleWall: standard(0xd0ae78, { roughness: .94, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .031 }),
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
    return ridgePalette(a,b,c);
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
  yield step('near-peaks', 1.5, '近山初现', '正在勾勒主峰与峰间河谷');
  for (let i = 0; i < masses.length; i++) {
    if (i === halfMassIdx) {
      yield step('mountains-core', 3.7, '皴染重峦', '正在雕刻山脊、溪流与高山天池');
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

  yield step('mountains-far', 5, '远岫横云', '正在连接南岸群山与夹江峭壁');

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
  yield step('backdrop', 6, '北山远黛', '正在修整远山与沿岸半岛');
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

  yield step('plains-west', 7, '沃野初开', '正在塑造冲积平原与山麓缓坡');

  // 广袤冲积大平原与蜿蜒内陆大河（传入全部山脉锚点以塑形“山脚支脉余脉 -> 山前坡积扇 -> 层叠缓丘岗垄”丰富过渡带！）
  const foothillAnchors = terrainSurfaces.map(s => [s.x, s.z, s.rx, s.rz, Math.max(20, s.max[1])]);
  const alluvialPlainSurfaces = [];
  for (let pIdx = 0; pIdx < ALLUVIAL_PLAINS.length; pIdx++) {
    if (pIdx) {
      yield step('plains-east', 7+7*pIdx/ALLUVIAL_PLAINS.length, '疏浚川泽',
        '正在雕刻平川与河道　'+(pIdx+1)+' / '+ALLUVIAL_PLAINS.length);
    }
    alluvialPlainSurfaces.push(
      buildAlluvialPlainSurface(root, ALLUVIAL_PLAINS[pIdx], mats, colliders, { coastGeometry, coastHeight }, foothillAnchors),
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

  yield step('islands', 14, '烟波洲渚', '正在铺设沙洲、岛屿与溪瀑');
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
  function indexSurface(surface) {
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
  for(const surface of surfaces)indexSurface(surface);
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
  // More streams are registered while settlements are built. Index each finished
  // polyline on first use so those additions participate in the same query.
  const streamExtents = new WeakMap();
  groundAt.isNearWaterfall = (px, pz, pad = 9.0) => {
    for (const tarn of waterfallTarns) {
      const ux = (px - tarn.cx) / (tarn.rx + pad);
      const uz = (pz - tarn.cz) / (tarn.rz + pad);
      if (ux * ux + uz * uz <= 1) return true;
    }
    for (const stream of waterfallStreams) {
      const pts = stream?.points;
      if (!pts || pts.length < 2) continue;
      let box = streamExtents.get(pts);
      if (!box || box.count !== pts.length) {
        box = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity, count: pts.length };
        for (const [x,,z] of pts) {
          box.minX = Math.min(box.minX, x); box.maxX = Math.max(box.maxX, x);
          box.minZ = Math.min(box.minZ, z); box.maxZ = Math.max(box.maxZ, z);
        }
        streamExtents.set(pts, box);
      }
      const limit = (stream.halfWidth ?? 5.5) + pad;
      if (px < box.minX - limit || px > box.maxX + limit || pz < box.minZ - limit || pz > box.maxZ + limit) continue;
      const limitSq = limit * limit;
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
  groundAt.fields=fieldSurfaces();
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
  yield step('shores', 15.3, '沿岸草木', '正在布置水草、芦苇与岸线');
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
  const ribbon=terrainRibbons(groundAt);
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
  groundAt.harvestSites=[];
  collisionGuard.registerRoadPolyline(MILL_APPROACH,2.1);
  // The stone bridge is built after the eastern homes. Reserve its skew
  // approach, including the projecting abutments, before fitting the yards.
  const eastBridge=[[1560,270],[1720,155]];
  collisionGuard.registerRoadPolyline(eastBridge,6.45);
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
      groundAt.harvestSites.push([hx,hz,hs]);
    }
  }
  yield step('rainbow', 16.2, '长桥卧波', '正在搭建虹桥与渡口');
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
        const yaw = (dz > -6 ? Math.PI : 0) + (random() - .5) * .14;
        buildings.push(house(root, x, z, .84 + random() * .26, mats, colliders, groundAt, yaw, .5,
          settlementVariants[i % settlementVariants.length], { maxSideways:1.7, yardWidth:9.37 }));
      } catch {}
    }
    for (const [hdx, hdz] of [[-44, -14], [42, -14], [-34, 18], [29, 17]]) {
      const hx = cx + hdx, hz = cz + hdz, hg = groundAt(hx, hz);
      if (hg > .95) {
        groundAt.harvestSites.push([hx,hz,1]);
      }
    }
    placeVillagePavilion(pavilion,root,cx+47,cz+4,1.3,mats,colliders,groundAt);
  }

  const distantBridges = [distantBridge(root, ...eastBridge, mats, colliders, groundAt)];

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
  // Other landing surveys must see the original bridge-village wharf.
  // The elevated deck above already supplies the physical contact.
  collisionGuard.registerObstacle({x:-390,z:-4,width:3.58,depth:32,yaw:0,
    kind:'ferry-pier',ref:{userData:{hasPhysicalWalls:true}}});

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
    if (groundAt(x, z)>maxGround||groundAt.nearFishingWharf?.(x,z,radius))return false;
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
  const fallsCascade = createWaterfallCascade({ points: fallsPath, width: 3.95, colorTop: 0x90becc, colorBottom: 0x50877d });
  const fallsMesh = fallsCascade.mesh;
  root.add(fallsMesh);
  buildRockyStreamBanks(root, fallsPath, mats, groundAt, {
    halfWidth: 2.35, seed: 11, skipBanks:(x,z)=>z>=lizhu.z-57 && z<=lizhu.z+18,
  });
  const outlet = fallsPath.at(-1);
  const fallsSplash = createWaterfallSplash({ x: outlet[0], y: .05, z: outlet[2], radius: 2.45, seed: 11 });
  root.add(fallsSplash.group);
  const waterfalls = [fallsCascade, fallsSplash];
  const alpineExclusions = [fallsSplash.group];
  for (const ledgeRatio of [0.34, 0.5]) {
    const lp = fallsPath[Math.floor(fallsPath.length * ledgeRatio)];
    if (lp && lp[1] > 2.2) {
      const ledgeSplash = createWaterfallSplash({ x: lp[0], y: lp[1] + .06, z: lp[2], radius: ledgeRatio>.4?.86:1.55, density: ledgeRatio>.4?.225:1, seed: Math.round(ledgeRatio * 100) });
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

  const scrollSettlements = yield* buildSection(settlementSteps({
    root, mats, boatMaterials, groundAt, colliders, roads, buildings, boats,
    builders: { house, pavilion, ribbon, box, beam, roof, createBoat },
  }), 'settlements', 18, 26, '沿江村舍', '正在沿水脉布置山村、庄院与渡口');
  yield step('hamlets', 26, '杨柳人家', '正在布置河岸垂柳与山坞人家');
  const willows = createShoreWillows({ root, mats, groundAt, surfaces });
  const mountainHamlets = createMountainHamlets({
    root, mats, groundAt, surfaces, colliders, roads, buildings,
    builders: {
      house: (x, z, size, angle, foundationLimit) => house(root, x, z, size, mats, colliders, groundAt, angle, foundationLimit, undefined, {fixedSite:true}),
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
      const loaded=!isPastoralRider&&(idx+member)%2===0;
      const walker = isPastoralRider
        ? buildSongPastoralScene({
            mode: idx % 6 === 0 ? 'ridingFlute' : 'ridingPointing',
            animated: true,
            scale: .98,
            seed: idx * 5 + 1,
          })
        : buildAnimatedSongWalker({
            role:loaded?'porter':'villager',
            carrying:loaded,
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
      riverWalkers.push({
        ...walker,
        isQuadruped: isPastoralRider, loaded,
        startX,
        walkSpan,
        fixedZ: startZ,
        phase: initPhase,
        linearSpeed:isPastoralRider?.671:(.927+((idx+member)%3)*.09),
        walkDist: (idx * 3 + member) * 1.7,
      });
      if(idx%4===0&&member===0){
        // Keep the accompanying ox independent when the skinned figure
        // takes over and the placeholder's children are released.
        const animal=buildSongWaterBuffalo({scale:.92,grazing:true,animated:true});
        animal.group.position.copy(walker.group.position);
        root.add(animal.group);
        riverWalkers.push({...animal,isQuadruped:true,grazing:true,
          startX,walkSpan,fixedZ:startZ,phase:initPhase+.19,linearSpeed:.479,walkDist:idx*.86});
      }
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
  // Build the smaller island households from the same shore survey as
  // the long fishing villages. Their doors, steps and docks share a datum.
  function buildStiltWaterVillage(island,angleHint,seed) {
    for(const turn of [0,-.64,.64,-1.22,1.22]){
      const edge=findTrueShoreTransition(island,angleHint+turn);
      if(!edge)continue;
      const shore={
        x:edge.edgeX,z:edge.edgeZ,direction:Math.atan2(-edge.dirZ,-edge.dirX),distance:0,
      };
      const village=scrollSettlements.fishing.add(shore,2,seed,riverLandmarkSites);
      if(!village)continue;
      const {x,z}=village;
      riverLandmarkSites.push({kind:'water-village',scrollX:Math.round(worldToScrollX(x)),x,z,houses:2});
      return village;
    }
  }

  const southVillageCenters = [];
  const waterVillageCandidates = islandSurfaces.filter(s => (
    (s.x >= -6200 && s.x <= -3400 && s.z > 280) ||
    (s.x >= 1700 && s.x <= 4650 && s.z > 300) ||
    (s.x >= 5400 && s.x <= 6600 && s.z > 800) ||
    (s.x >= 7350 && s.x <= 8800 && s.z > 220)
  ));
  yield step('vignettes', 27.8, '百舸千帆', '正在布置沿岸船只与渡口行人');
  waterVillageCandidates.forEach((surface, idx) => {
    if (riverLandmarkSites.filter(s => s.kind === 'water-village').length >= 10 && idx % 2 === 1) return;
    const built = buildStiltWaterVillage(surface, Math.PI * .5, idx * 1.3);
    if (built) southVillageCenters.push([surface.x, surface.z, built.x, built.z, surface]);
  });

  // 南支内河渡船航线与水上航标浮灯（全程校验 100% 连续深水航道，绝无陆上行舟或泥饼垫底！）
  moorSkiffs(scrollSettlements.fishing.sites,root,boats,boatMaterials);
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
        role:member?'villager':'porter',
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
        center:chosenCenter,loaded:!member,
        radius: walkR,
        phase: initPhase,
        linearSpeed:.836+islandIndex*.029,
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

  const paddyMaterial = createMirrorPaddyMaterial(mats.water.uniforms.time);
  const bundMat = standard(0x7c744e, { roughness: .96 });
  yield* buildSection(basinSteps({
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
  }), 'plains', 29, 38, '阡陌平畴', '正在布置平原聚落与水田');


  // 北宋临江大邑「清溪县城」与五座无城墙水陆草市乡镇（构建完整「州县—草市集镇—乡野村墟」三级人间烟火聚落体系！）
  const countyTown = yield* buildSection(countySteps({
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
  }), 'county-town', 38, 43, '清溪县城', '正在砌筑清溪城墙与水关');
  riverLandmarkSites.push(...countyTown.placedSites);
  yield step('markets', 43, '水陆草市', '正在布置集镇、铺面与古塔');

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
  yield step('sanctuaries', 45, '深山钟磬', '正在修筑山门、寺殿与道观');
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
  yield step('treasure-ships', 48, '沧溟楼船', '正在布置宝船与穿峡船队');

  // 贯通地图东西海门、云门穿山大峡口与山阴沧溟水道的五桅货运大宝船与重檐客运大楼船船队
  const treasureShips = createSongTreasureShips({
    root,
    mats,
    groundAt,
    boats,
    builders: { box, beam, roof, consolidate },
  });
  riverLandmarkSites.push(...treasureShips.placedSites);


  // 山阴三叠磐石高台县城「云朔山城」（含飞云入海深涧大瀑布、望海孤峰飞云栈桥、双阙望火塔深水宝船港）与三座差异化地形市镇
  const northernFrontier = yield* buildSection(northSteps({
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
  }), 'northern-frontier', 50, 55, '云朔山城', '正在修筑山城的码头、石堤与烽灯');
  riverLandmarkSites.push(...northernFrontier.placedSites);
  if (northernFrontier.waterfalls?.length) waterfalls.push(...northernFrontier.waterfalls);


  // 江南平江式双棋盘水陆大城 —— 「锦溪水城」（十座通航水关 + 三纵三横水巷 + 二十七座月桥烟雨廊桥 + 160+ 粉墙黛瓦枕水楼阁 + 百舸争流画舫乌篷！）
  const waterCity = yield* buildSection(waterCitySteps({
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
  }), 'water-city', 55, 62, '烟雨锦溪', '正在开辟运河、河埠与水巷');
  riverLandmarkSites.push(...waterCity.placedSites);
  yield step('camps', 62, '江湖行旅', '正在营建山庄、营寨与驿站');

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
  yield step('crossings', 64.5, '山路相通', '正在校准过桥与涉水的落脚点');
  crossingColliders(groundAt,colliders);
  const farmlandsAndSuburbs = yield* buildSection(farmlandSteps({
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
  }), 'farmlands', 65, 72, '村田相依', '正在修建近郊村舍与井台');
  riverLandmarkSites.push(...farmlandsAndSuburbs.placedSites);
  yield step('woodland-homes', 72, '林间草堂', '正在营建林中高脚屋');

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
      const outline = site.building.courtyardFootprint;
      collisionGuard.registerPolygonObstacle(outline, {
        kind:'courtyard', yaw:site.angle, ref:{outline,style:site.fenceStyle,scale:site.size},
      });
    }
  }
  collisionGuard.syncRoads();
  riverLandmarkSites.push(...woodlandStilts.placedSites);

  // 全卷水陆立体交通体系：有人洲岛渡口码头与横水渡、村村通陆路支线、宋制官道急递铺驿站/十里长亭茶寮与江心望火航标
  yield step('transport', 72.7, '车马往来', '正在连接沿河驿路、集市与村道');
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
    shoreRoutes:scrollSettlements.ferryRoutes,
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

  // Reserve the sites before planting the adjoining streets and woodland.
  roadCorridorGuard.ingestWorldRoads(roads, 1.0);
  yield step('landmarks', 74, '点景楼阁', '正在安放沿河楼阁、挑台与驿马');
  const mainWorldSongBuildingPlacements = planMainWorldSongBuildings({
    groundAt,collisionGuard,roadCorridorGuard,colliders,ferryGate:countyTown.ferry.gate,
  });
  const songBuildingInstancer = createSongBuildingInstancer(root, mainWorldSongBuildingPlacements, {
    namePrefix: 'world-sculpted-bldg',
    colliders,
    groundAt:(x,z)=>x>=4080&&x<=4640&&z>=770&&z<=1250
      ? waterCity.walkSurfaceYAt(x,z,{allowWater:true}) : Math.max(groundAt(x,z),countyTown.ferry.sample(x,z)),
    castShadowLod0: true,
    streetNearScale: 0.78,
    streetFarScale: 0.70,
  });
  const postHorses=innHorses(root,songBuildingInstancer.placements);
  const balconies=riverTerraces(countyTown.streetCraft,songBuildingInstancer.placements,groundAt,colliders,countyTown.streetLights);
  countyTown.riverTerraces=balconies;
  const moatVerge=plantMoat(countyTown.streetCraft,groundAt,roadCorridorGuard,colliders,countyTown.cuiwei.survey.bank);
  countyTown.moat.verge=moatVerge.stats;

  // 全卷苍翠混交林、万竿潇湘竹海、十里绯桃林、农家硕果园与山野水岸灌木丛（并环抱每处林间高脚屋与竹篱小院）
  yield step('woodlands', 75.4, '万木春深', '正在布置竹海、桃林与苍松');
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
  yield step('fisherfolk', 76, '渔歌互答', '正在布置渔村与江上人家');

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
  yield step('meadows', 77, '芳甸春色', '正在布置山间草甸与岸边花木');
  const paintedMeadows = createPaintedMeadows({
    clearing: isLizhuGlen,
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
  yield step('village-animals', 78, '闲庭生趣', '正在安排村落里的家禽与牲畜');

  const weedSkirtMesh = createPileWeedSkirtMesh(pilingWaterPoints, waterfrontTime);
  if (weedSkirtMesh) root.add(weedSkirtMesh);

  // 全卷北宋风物小景系统：水村山郭酒旗茶肆、春岸绯桃落英、浅湾十里碧荷红莲、曲项白鹅、晒秋竹匾、青蓝染布、大竹筒水车与苍松石案雅集
  const settleAnimal=animalSites(groundAt,surfaceYAt,colliders);
  const songVignettes = createSongVignettes({
    settleAnimal,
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
  yield step('hero', 79.5, '御剑游江', '正在装配主角与渡口船只');
  const player = createHero(quality);
  player.position.set(...MAP.start);
  root.add(player);
  const heroFill = new THREE.PointLight(0xffe9ce, .38, 3.8, 2);
  heroFill.position.set(0, 1.72, -.62);
  player.add(heroFill);

  scrollSettlements.outerLanes();
  const ferries=[...southShuttles,...scrollSettlements.ferryRoutes];
  const piers=[...transportSystem.piers,...scrollSettlements.piers];
  const galleries=scrollSettlements.galleries;
  const landings=[...piers,...galleries];
  ferryTraffic(groundAt,landings,ferries);
  const ambient = createAmbientLife(root, boats, groundAt, colliders,ferries);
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
      if (!object.isMesh) return;
      object.castShadow=false;
      // The splash ring and articulated crew must keep updating. Only the
      // rigid hull meshes are fixed in local space.
      if (object.parent===boat && object.name!=='pole-surface-ripple') {
        if(object.matrixAutoUpdate)object.updateMatrix();
        object.matrixAutoUpdate=false;
      }
    });
    if (crew) {
      crew.traverse(object => { if (object.isMesh) object.castShadow = false; });
      if (idle) crew.visible = true;
    }
  }

  // Town paving, steps, bridges and banks support villagers, animals and the traveller.
  function surfaceYAt(x, z, refY = Infinity) {
    const gy = groundAt(x, z);
    const onMainBridge = x >= -367 && x <= -255 && Math.abs(z - bz) <= 2.35;
    const brY = onMainBridge ? heightAt(x) : -Infinity;
    let cityY = -Infinity;
    if (x >= 20 && x <= 340 && z >= 719 && z <= 1040 && countyTown?.walkSurfaceYAt) {
      cityY = Math.max(cityY,balconies.sample(x,z), countyTown.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (x >= 4080 && x <= 4640 && z >= 750 && z <= 1250 && waterCity?.walkSurfaceYAt) {
      cityY = Math.max(cityY, waterCity.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (northernFrontier?.walkSurfaceYAt && ((x >= -2820 && x <= -2380 && z >= -1840 && z <= -1380)
      || (Math.abs(x+1120)<80&&Math.abs(z+1635)<84) || x <= -8400 || x >= 7900)) {
      cityY = Math.max(cityY, northernFrontier.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (wuxiaWonders?.walkSurfaceYAt) {
      cityY = Math.max(cityY, wuxiaWonders.walkSurfaceYAt(x, z, refY));
    }
    const archY = sampleWalkableArchitectureY(x, z, refY);
    if(x>35&&x<325&&z>760&&z<1050)cityY=Math.max(cityY,moatVerge.rockY(x,z));
    const fieldY = groundAt.fields.footing(x,z);
    return Math.max(longxuBed(x,z,gy),brY,cityY,archY,fieldY,lizhuSurface(x,z,refY),ribbon.banks.sample(x,z),
      songBuildingInstancer.bridgeYAt(x,z),songBuildingInstancer.floorAt(x,z));
  }

  yield step('lizhu', 80.7, '廊桥听水', '正在搭建廊桥、龙须潭与临湖亭台');
  const teaPlots=prepareTeaCourts(buildings,groundAt,colliders);
  const villageLighting=textures?createVillageLighting(mats):null;
  const fishingVillages=fishingWharves(scrollSettlements.fishing.sites,colliders,villageLighting,landings);
  const relays=relayBuildings(transportSystem,colliders,villageLighting,fishingVillages);
  const lakeHalls=lakePavilions(countyTown.cuiwei,colliders,villageLighting,fishingVillages);
  const lizhuBridge=buildLizhuBridge(colliders,villageLighting,fishingVillages);
  const longxu=buildLongxuPool(groundAt,lizhuBridge.wood,lizhuBridge.relic.pulse);
  indexSurface(longxu.ledges.field);
  colliders.push(longxu.ledges.field);
  longxu.reflection.relic=lizhuBridge.relic.mesh;
  longxu.reflection.gallery=lizhuBridge.root.getObjectByName('lizhu-timber-and-ashlar');
  addVillageCraft(root, buildings, mats, groundAt, villageLighting,fieldRicks(groundAt,colliders));
  const passing=createWalkerPassing(colliders,surfaceYAt,sampleRiverSurfaceY);
  yield step('village-life', 82, '市井烟火', '正在安排村民的日常行程');
  const villageLife = createVillageLife(root, {
    passing,
    groundAt, surfaceYAt, buildings, roads, surfaces, colliders, hero:player.userData.hero,
    teaPlots,villageLighting,clearing:isLizhuGlen,
    gateRoutes:posternRoutes(surfaceYAt),
    stableRoutes:wuxiaWonders.camps.map(c=>c.feeding),
  });
  yield step('pines', 84, '松风入林', '正在为行人和屋舍留出林间空地');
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
    if (intersectsBuilding || intersectsRoad || intersectsPaved || isLizhuGlen(tx,tz)) {
      tree.removeFromParent();
    }
  }
  const pineStands=pinePlacements(root,branches);
  const fieldPines=moveFieldPines(pineStands,groundAt);

  flushBambooCollector(root, mats);
  refineVillageBamboo(root);
  consolidate(bridge, new Set([bridgeDeck]));

  yield step('pre-consolidate', 85, '万象合卷', '正在整理山水与城郭的材质');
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
    ...countyTown.dynamicExclusions.filter(obj => obj !== countyTown.streetCraft),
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
  for (const part of consolidateSteps(root, new Set([
    player,
    atmosphere.clouds,
    ambient.root,
    villageLife.root,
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
  ]), { palette: true, deduped: true })) {
    yield step('consolidate',86+part*5,'合并山水','正在合并村舍、栈桥与沿江景物');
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
    yield step('district-batches',91+3.5*i/districtStaticGroups.length,'整理城郭',
      '正在合并城郭与乡野景物　'+(i+1)+' / '+districtStaticGroups.length);
    consolidate(sg, new Set(), { palette: true, deduped: true });
    freezeStaticSubtree(sg, { freezeUpdate: true });
  }
  // The tower, lamps, quays and bridges animate light and visibility only.
  // Their fixed transforms can share a depth map, even for instanced masonry.
  freezeStaticSubtree(countyTown.streetCraft, { freezeUpdate: true });
  freezeStaticSubtree(woodlands.root, { freezeUpdate: true });
  freezeStaticSubtree(paintedMeadows.root, { freezeUpdate: true });
  freezeStaticSubtree(fisherfolk.root, { freezeUpdate: true });
  if (villageLife?.root) {
    const vActors = new Set(villageLife.dynamicMeshes);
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
  yield step('walkable', 94.5, '石阶与河岸', '正在校准建筑台阶与地面高度');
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
  // 分块仅改变渲染批次，保留原有海岸线、碰撞面与地形高度查询。
  const terrainBatchSources = [...terrainSurfaces, ...islandSurfaces, peachBlossomSurface];
  yield step('terrain-tiles', 95, '山河合卷', '正在整理山峰、平原与岛屿');
  const terrainBuckets = new Map();
  const TERRAIN_TILE = 800;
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
  const terrainLOD = createTerrainLOD([...terrainBatchMeshes, ...alluvialPlainSurfaces.map(s => s.mesh)]);
  let foundationsBatched = false;
  root.matrixAutoUpdate = false;

  const pines=scrollPines(root,pineStands);
  pines.stats.fieldPines=fieldPines;
  // Index permanent trunks before any batches change their counts.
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
      if (obj.userData?.trunkProfile) return obj.userData.trunkProfile;
      if (obj.userData?.isTreeTrunkCollider) return { radius: 0.44, height: 5.4 };
      // Orchard stems use unit geometry scaled by the tree's height.
      if (n === 'sophora-trunks') return { radius: .078, height: .63 };
      if (n.startsWith('broadleaf-trunks-')) return { radius: .073, height: .55 };
      if (n.startsWith('song-cypresses-')) return { radius: .047, height: 1.17 };
      if (n.startsWith('peach-grove-trunks-')) return { radius: .066, height: .42 };
      if (n.startsWith('orchard-trunks-')) return { radius: .064, height: .44 };
      if (n === 'willow-trunks' || n === 'jiangnan-weeping-willow-trunks') return { radius: 0.40, height: 5.2 };
      return null;
    };

    function indexTrunk(transform,spec){
      transform.decompose(tPos, tQuat, tScale);
      const s = Math.max(0.4, (Math.abs(tScale.x) + Math.abs(tScale.z)) * 0.5);
      const sy = Math.max(0.4, Math.abs(tScale.y));
      const tx = tPos.x, ty = tPos.y, tz = tPos.z;
      // 保护起始点附近空中安全区
      if (Math.hypot(tx - MAP.start[0], tz - MAP.start[2]) < 14) return;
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
      // Keep the stride in sync with insideCollider and hitsSolidWall.
      bucket.push(tx, tz, ty - .5, topY, r);
      indexedTrunkCount++;
    }
    pines.indexTrunks(indexTrunk);
    root.traverse(obj => {
      const spec = classifyTrunkMesh(obj);
      if (!spec) return;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instM);
        worldM.multiplyMatrices(obj.matrixWorld, instM);
        indexTrunk(worldM,spec);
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

  // Crowd batches are dynamic. Build after the woodland index so deer
  // can choose runs that avoid real trunks as well as walls and roads.
  yield step('living-world', 96, '人行舟渡', '正在衔接行人与舟楫的路线');
  const livingWorld = createSongLivingWorld({
    settleAnimal,
    passing,
    glades:songVignettes.deerPlacements,
    trunks:colliders.find(c=>c.type==='trunkGrid'),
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

  // Ambient life owns both hiding and thawing each boat. Two independent
  // distance checks could wake its crew while leaving the hull matrix frozen.
  const boatSet = new Set(boats);
  const wideCullSet = new Set(riverRafts.map(r => r?.group).filter(Boolean));
  const positionCulledProps = [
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
  ].filter(o => o && !boatSet.has(o)).map(obj=>({
    obj,wide:wideCullSet.has(obj) || /boat|ship|ferry|raft|barge|bridge|banner|smoke|gate/i.test(obj.name),
  }));

  // Water captures share the main pass's shadow map and restore visibility
  // even if the reflection renderer unwinds with an exception.

  let mirrorEnabled = true;
  const setWaterMirrorEnabled=enabled=>{mirrorEnabled=enabled;};
  let curViewerSpeed = 0;
  const fishingFleet=distantFishingFleet(root,boats);
  const jinxiFleet=canalFleet(waterCity.root,boats);

  const reflBase = river?.userData?.reflector?.reflector;
  let skipInWaterMirror, prepareWaterMirror;
  if (reflBase && typeof reflBase.updateBefore === 'function') {
    const {uMirrorVP,uMirrorMix,night}=river.material.uniforms;
    // The river is opaque. Submit it after the banks so the GPU can
    // reject covered fragments and report whether any water was visible.
    river.renderOrder=37;
    river.occlusionTest=true;
    const mirrorStats=river.userData.mirrorStats={visible:0,hidden:0,captures:0};
    let missed=0;
    const eye=new THREE.Vector3(),heading=new THREE.Quaternion();
    const reflectedHulls=boats.map(boat=>[boat,boat.getObjectByName('boat-crew')]);
    skipInWaterMirror = [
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
      northernFrontier.staticGroup,
      waterCity.staticGroup,
      wuxiaWonders.staticGroup,
      ...(waterfrontFlora?.meshes ?? []),
      ...farmlandsAndSuburbs.dynamicExclusions,
      ...transportSystem.dynamicExclusions,
      ...countyTown.dynamicExclusions.filter(o=>!o.userData?.reflectOnWater),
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
    ].filter(o=>o&&o!==root&&o!==scene);
    root.traverse(obj => {
      if (obj.userData.reflectionDetail ||
          obj.userData.villageCraft && /-yard-|-worn-earth|-rick|-post-bases|-step-caps/.test(obj.name) ||
          obj.isInstancedMesh && /^(mountain-pine-(crowns|trunks|copse)|peach-grove-blossoms|bamboo-(stalks|crowns|shoots))/i.test(obj.name || '')) {
        skipInWaterMirror.push(obj);
      }
    });
    function hideMirrorDetails(hidden,camCheck) {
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
      // Keep the fill light slot stable. Dropping the player's entire
      // subtree would create another shader for every lit material.
      for (const part of player.children) {
        if (part!==heroFill) hideForReflection(hidden,part);
      }
      hideForReflection(hidden, cachedPooledHumansRoot);
      for (const object of cachedSceneVfxSkips) hideForReflection(hidden, object);
      for (const object of skipInWaterMirror) hideForReflection(hidden, object);
      const reflCamX = camCheck ? camCheck.position.x : viewerPosition.x;
      const reflCamZ = camCheck ? camCheck.position.z : viewerPosition.z;
      for(const [hull,crew] of reflectedHulls){
        if(!hull.visible)continue;
        const d2=(hull.position.x-reflCamX)**2+(hull.position.z-reflCamZ)**2;
        if(d2>200*200&&!hull.userData.isGrandTreasureShip)hideForReflection(hidden,hull);
        else if(d2>25*25)hideForReflection(hidden,crew);
      }
      for (let i = 0; i < terrainBatchMeshes.length; i++) {
        const tm = terrainBatchMeshes[i];
        if (!tm?.visible) continue;
        const dx = (tm.userData.tileCenterX ?? 0) - reflCamX;
        const dz = (tm.userData.tileCenterZ ?? 0) - reflCamZ;
        const maxD = 920 + (tm.userData.tileRadius ?? 1000);
        if (dx * dx + dz * dz > maxD * maxD) hideForReflection(hidden, tm);
      }
    }
    prepareWaterMirror = (renderer,camera,onProgress) =>
      prepareReflection(renderer,scene,camera,reflBase,(hidden,cam)=>{
        hideForReflection(hidden,river);
        hideMirrorDetails(hidden,cam);
      },onProgress);
    const hiddenInMirror = [];
    const origUpdateBefore = reflBase.updateBefore;
    let reflFrameTick = 0;
    let cachedPooledHumansRoot = null;
    let cachedSceneVfxSkips = null;
    let lastSceneChildCount = -1;
    let lastReflCamX = NaN, lastReflCamY = NaN, lastReflCamZ = NaN, lastReflQuatDot = 0;
    const lastReflQuat = new THREE.Quaternion();
    let lastReflNight=-1;
    reflBase.updateBefore = function (frame) {
      // A planar reflection renders the scene again. It must not open a
      // nested render pass while compileAsync has no active render target.
      if (!mirrorEnabled) {
        uMirrorMix.value=0;
        return;
      }
      // Inland boat channels and lakes still need a fresh reflection. Probe
      // the nearby ground once per 8 m cell rather than on every mirror tap.
      const camCheck = frame?.camera;
      // Query results refer to an earlier frame. A camera cut, a turn
      // or a crossing at speed must not inherit an occluded river.
      if(camCheck && frame.renderer?.backend?.isWebGPUBackend) {
        const hidden=frame.renderer.isOccluded?.(river);
        const moving=eye.distanceToSquared(camCheck.position)>.16 ||
          Math.abs(heading.dot(camCheck.quaternion))<.99992;
        eye.copy(camCheck.position);
        heading.copy(camCheck.quaternion);
        if(hidden)mirrorStats.hidden++;
        else mirrorStats.visible++;
        missed=hidden && !moving ? missed+1 : 0;
        if(missed>2) {
          uMirrorMix.value=0;
          return;
        }
      }
      let bank=false;
      if(camCheck){
        const {x,y,z}=camCheck.position;
        const inland=Math.abs(z-riverCenterAt(x))>235;
        if(inland&&y<28){
          const tx=Math.floor(x/8),tz=Math.floor(z/8);
          const cache=this.bankProbe;
          if(!cache||cache.x!==tx||cache.z!==tz) {
            let wet=false;
            for(let i=-5;i<=5&&!wet;i++)for(let j=-5;j<=5;j++){
              if(groundAt((tx+i+.5)*8,(tz+j+.5)*8)<.24){wet=true;break;}
            }
            this.bankProbe={x:tx,z:tz,wet};
          }
          bank=this.bankProbe.wet;
          if(!bank&&y<16&&reflFrameTick>2){
            uMirrorMix.value=0;
            return;
          }
        }
      }
      let camStatic = false;
      if (camCheck && Number.isFinite(lastReflCamX)) {
        const cd2 = (camCheck.position.x - lastReflCamX) ** 2 + (camCheck.position.y - lastReflCamY) ** 2 + (camCheck.position.z - lastReflCamZ) ** 2;
        lastReflQuatDot = Math.abs(camCheck.quaternion.dot(lastReflQuat));
        camStatic = cd2 < 0.04 && lastReflQuatDot > 0.99992;
      }
      const shift=camCheck&&((camCheck.position.x-lastReflCamX)**2+(camCheck.position.z-lastReflCamZ)**2>25||
        lastReflQuatDot<.996 || Math.abs(lastReflNight-night.value)>.05 || !uMirrorMix.value);
      const reflStep = curViewerSpeed > 22 ? 5 : (camStatic ? 8 : (bank ? 3 : 4));
      if (reflFrameTick++ > 1 && !shift && (reflFrameTick % reflStep) !== 0) return;
      if (camCheck) {
        lastReflCamX = camCheck.position.x;
        lastReflCamY = camCheck.position.y;
        lastReflCamZ = camCheck.position.z;
        lastReflQuat.copy(camCheck.quaternion);
      }
      hideMirrorDetails(hiddenInMirror,camCheck);
      const cam = frame?.camera;
      const prevFar = cam?.far;
      const reflFarLimit = bank ? 316 : curViewerSpeed > 22 ? 493 : 775;
      const clampedFar = Boolean(cam && typeof cam.updateProjectionMatrix === 'function' && prevFar > reflFarLimit);
      if (clampedFar) {
        cam.far = reflFarLimit;
        cam.updateProjectionMatrix();
      }
      const shadowMap = frame?.renderer?.shadowMap;
      const prevShadowAuto = shadowMap?.autoUpdate;
      if (shadowMap) shadowMap.autoUpdate = false;
      const fill=heroFill.intensity;
      heroFill.intensity=0;
      try {
        const result=origUpdateBefore.call(this, frame);
        uMirrorVP.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
        lastReflNight=night.value;
        uMirrorMix.value=1;
        mirrorStats.captures++;
        return result;
      } finally {
        heroFill.intensity=fill;
        if (shadowMap) shadowMap.autoUpdate = prevShadowAuto;
        if (clampedFar) {
          cam.far = prevFar;
          cam.updateProjectionMatrix();
        }
        restoreAfterReflection(hiddenInMirror);
      }
    };
  }

  // P0 GPU 分层视距与阴影裁剪表 + 20km 全卷超宽静态 InstancedMesh 实例紧凑器（彻底消除千万级远景草木/庄稼/芦苇/林冠三角面！）
  let instCullTable = null, selectTiles;
  let staticInstCompactors = null;
  const districts=createDistrictView(
    rampartView([...countyTown.wallSegRecords,...waterCity.wallSegRecords]),waterCity.skyline);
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
  yield step('culling', 97.8, '远近层次', '正在安排远山与近景的绘制顺序');
  const villageActorSet = new Set(villageLife?.dynamicMeshes);
  // The two willow draws use identical placements. Cull the whole tree once,
  // including its overhanging fronds, so a turn cannot leave a detached curtain.
  const { trunkInst: willowStems, frondInst: willowCurtains } = wuxiaWonders.weepingWillows;
  let curtainRadius = 0;
  if (willowCurtains) {
    willowCurtains.instanceMatrix = willowStems.instanceMatrix;
    willowCurtains.frustumCulled = false;
    if (!willowCurtains.geometry.boundingSphere) willowCurtains.geometry.computeBoundingSphere();
    const sphere = willowCurtains.geometry.boundingSphere;
    curtainRadius = sphere.center.length() + sphere.radius;
  }
  const buildInstCullTable = () => {
    const list = [];
    const compactors = [];
    const tmpBox = new THREE.Box3();
    const tmpSphere = new THREE.Sphere();
    const tmpVec = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.traverse(obj => {
      if (!obj.isMesh || obj.isWater || obj === willowCurtains || obj.userData.shadowOnly || obj.userData.woodlandBatch) return;
      if (paintedMeadows.dynamicRings.includes(obj)) return;
      if (isDescendantOf(obj, player)) return;
      const inDynamicLife = isDescendantOf(obj, livingWorld?.root) || villageActorSet.has(obj) || isDescendantOf(obj, ambient?.root);
      const nm = obj.name || '';
      const pnm = obj.parent?.name || '';
      const isFineFoliage = /tea-bushes|wheat-fields|rapeseed|vegetable-beds|rice-seedling|paddy|reeds|cattails|yellow-iris|shrubs|fallen-petals|baskets|shoots|moss-dots|meadow|crop|flower|grass|lotus|lily|tuft|petal|bush/i.test(nm)
        || /rice-seedling|painted-valley-flower-meadows/i.test(pnm)
        || isDescendantOf(obj, paintedMeadows?.root);
      const isWuxiaInstFoliage = Boolean(obj.isInstancedMesh && isDescendantOf(obj, wuxiaWonders?.dynamicGroup));
      const isTreeChunk = !isFineFoliage && (
        /broadleaf|cypress|bamboo|peach-grove|peach-blossoms|sophora|orchard|pine|willow|tree|canopy|crown|trunk/i.test(nm)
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
      // Only the tips of the water weeds sway in the vertex shader. Their
      // roots, the towpath and the lake shore are fixed across the whole map.
      if (textures && !inDynamicLife) {
        if (obj === weedSkirtMesh) districts.add(obj, 12);
        else if (!obj.matrixWorldAutoUpdate) {
          if (nm === 'long-scroll-static-chunk') {
            compactShading(obj.geometry);
            districts.add(obj,24,isDescendantOf(obj,waterCity.staticGroup));
          }
          else if (nm === 'qingxi-towpath-and-landings' || nm === 'cuiwei-shore') districts.add(obj, 10);
        }
      }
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
        const villageCraft = obj.userData.villageCraft === true;
        const rice = nm === 'rice-seedling-instances';
        // Fixed rows of roof tiles, balconies and lanterns span a whole
        // district. Exclude moving shutters, light pools and distance LODs
        // whose owner already manages instance order.
        const street = obj.count >= 3 && obj.count === obj.instanceMatrix.count &&
          obj.frustumCulled && !obj.morphTexture && !obj.matrixWorldAutoUpdate &&
          (obj.userData.streetDetail===true || isDescendantOf(obj, countyTown.streetCraft));
        if (!inDynamicLife && (rice || street || villageCraft || (obj.count >= 48 && tmpSphere.radius > compactRadMin)) && obj.instanceMatrix.usage === THREE.StaticDrawUsage) {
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
                  base: attr.array.slice(),
                });
              }
            }
          }
          const xs = new Float32Array(total);
          const zs = new Float32Array(total);
          // Sills, shutters and individual grass blades can dominate the cost
          // inside a town. Compact the per-instance lamp/cloth channels with
          // the same frustum and reflection test as the foliage.
          const byView = street || villageCraft || isTreeChunk || isFineFoliage;
          const ys = byView ? new Float32Array(total) : null;
          const radii = byView ? new Float32Array(total) : null;
          const wm = obj.matrixWorld;
          const local = new THREE.Matrix4();
          if (byView && !obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
          const sphere = obj.geometry.boundingSphere;
          // The distance filter uses the stem, not the crown centre.
          const extent = byView ? sphere.center.length() + sphere.radius : 0;
          const bound = byView ? Math.max(extent, obj === willowStems ? curtainRadius : 0) * wm.getMaxScaleOnAxis() : 0;
          for (let i = 0; i < total; i++) {
            const off = i * 16;
            if (street) tmpVec.copy(sphere.center).applyMatrix4(local.fromArray(baseMat, off)).applyMatrix4(wm);
            else tmpVec.set(baseMat[off + 12], baseMat[off + 13], baseMat[off + 14]).applyMatrix4(wm);
            xs[i] = tmpVec.x;
            zs[i] = tmpVec.z;
            if (byView) {
              ys[i] = tmpVec.y;
              radii[i] = street ? sphere.radius * wm.getMaxScaleOnAxis() * local.getMaxScaleOnAxis()
                : bound * local.fromArray(baseMat, off).getMaxScaleOnAxis();
            }
          }
          const isMountainPine = /mountain-pine/i.test(nm) || /mountain-pine/i.test(pnm);
          const smallBed = /yard-(vine|allium|crop|trellis)|rick-binding|pan-tiles-/.test(nm);
          const craftReach = /yard-(cane|lash)|craft-grass/.test(nm) ? 26 : smallBed ? 47 : /firewood|winnower|drying-rack|straw/.test(nm) ? 78 : 117;
          const lod = obj.userData.orchardLOD;
          // A terrace used to remain visible up to 132 m from its bounding
          // sphere. Preserve even the far row at that distance.
          const cullR = rice ? 132 + 2 * tmpSphere.radius
            : street ? 1640 : lod ? 530 : villageCraft ? craftReach : isFineFoliage ? 105 : (isMountainPine ? 360 : (isTreeChunk ? 245 : 500));
          // 远景大块林木树冠/植被紧凑实例关闭全局阴影投射，避免 50 万+ 树冠三角面重复光栅入阴影贴图！
          if (!street && (isTreeChunk || isFineFoliage)) obj.castShadow = false;
          if (!street) obj.frustumCulled = false;
          compactors.push({
            lod, street,
            obj,
            total,
            baseMat,
            baseCol,
            instAttrs,
            xs, ys, zs, radii,
            near: new Uint32Array(0), nearCount: 0,
            cx: tmpSphere.center.x, cz: tmpSphere.center.z,
            outerR2: (tmpSphere.radius + cullR) ** 2,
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
    // Add siblings only after traversal, and exclude both levels from the river.
    for (const batch of compactors) {
      if (batch.obj.name !== 'rice-seedling-instances') continue;
      const far = pairRiceShoots(batch);
      skipInWaterMirror?.push(far);
    }
    // Resolve near-field door, eave and yard batches first after a long jump.
    compactors.sort((a, b) => Number(!!b.obj.userData.villageCraft) - Number(!!a.obj.userData.villageCraft));
    staticInstCompactors = compactors;
    selectTiles=staticTileSelection(list);
    return list;
  };

  yield step('company',98.1,'水榭人家','正在安放渡口、廊桥与驿路上的行人');
  root.add(fishingVillages.root,relays.root,lakeHalls.root,lizhuBridge.root,longxu.group);
  const roadBanks=ribbon.banks.build(root);
  fishingVillages.residents=fishingResidents(fishingVillages.root,fishingVillages.sites,fishingVillages.wood,passing,null,landings);
  const residentPack=fishingVillages.residents.pack;
  lakeHalls.company=lakeCompany(lakeHalls.root,lakeHalls,residentPack);
  lizhuBridge.company=bridgeVisitors(lizhuBridge.root,lizhuBridge.wood,residentPack);
  relays.life=relayLife(relays.root,transportSystem.postStations,residentPack);
  relays.traffic=postalTraffic(relays.root,transportSystem.dispatches,groundAt,residentPack,q=>{
    villageLife.collectActors(q);
    livingWorld?.collectActors(q);
  });
  const villageShadows = textures ? createVillageShadows(root,buildings,villageLife,groundAt.villagePavilions) : null;
  const updateOccluders = textures ? createNearOccluders(root) : null;
  const nearbyLights=textures?localLights(root,{
    keep:heroFill,lamps:villageLighting.lamps,
    streetLights:[...countyTown.streetLights,...waterCity.streetLights,...songBuildingInstancer.streetLights],
    openings:[...countyTown.shops.openings,...countyTown.lanes.openings],
  }):null;
  const woodlandBelt = textures && typeof window !== 'undefined' ? createWoodlandBelt(root, {
    groundAt,colliders,isClearForMeadow: paintedMeadows.isClearForMeadow,
    urban: (x,z)=>livingWorld.isInsideUrbanCityZone(x,z,true),
    fringe:{submit(eye,planes,visible,emit){
      moatVerge.submit(eye,planes,visible,emit);
      longxu.shores.submit(eye,planes,visible,emit);
    }}, playerWake:paintedMeadows.playerWake,
  }) : null;
  const viewerPosition = new THREE.Vector3(...MAP.start);
  const prevViewerPos = new THREE.Vector3(...MAP.start);
  let wakeDirX = 0, wakeDirZ = -1, wakeTrailTimer = 0, wakeInitialized = false;
  let compactQueueIdx = -1;
  let compactTargetX = 0, compactTargetZ = 0, compactFastScale = 1.0;
  let lastFastLodState = false;
  const updateFoliageView = createFoliageView(districts);
  const actorGround = { surfaceYAt, direction: SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir.value, sunlight: 0, walkingShadows: false };
  actorGround.view = root.userData.actorView = createActorView();
  const paddyMirror=textures && typeof window!=='undefined'
    ?fieldMirror(scene,groundAt,buildings,player,villageLife,livingWorld.herd,longxu.reflection):null;
  function update(dt, time, state = {}, camera = null, walkingShadows = false) {
    root.userData.walkingShadows = walkingShadows;
    paddyMirror?.step(dt);
    mats.water.uniforms.time.value = time;
    SONG_TERRAIN_TIME_UNIFORM.value = time;
    if (dt > 0) {
      waterfrontTime.value += dt;
    }
    atmosphere.update(time);
    updateHero(player, dt, time, state, walkingShadows);
    player.userData.hero.selectDetail?.(camera, player);
    setCanopyFocus(player.position,state.touringMode==='walk'&&player.visible);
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
      terrainLOD.update(vx, vz);
      const fastFlightLod = curViewerSpeed > 34;
      const boatMaxDistSq = fastFlightLod ? (520 * 520) : (720 * 720);
      const figMaxDistSq = fastFlightLod ? (200 * 200) : (260 * 260);
      for (let i = 0; i < positionCulledProps.length; i++) {
        const {obj,wide} = positionCulledProps[i];
        const dx = obj.position.x - vx, dz = obj.position.z - vz;
        const inRange = dx * dx + dz * dz <= (wide ? boatMaxDistSq : figMaxDistSq);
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
          const d2 = (item.cx-vx)**2 + (item.cz-vz)**2;
          if (item.maxVisDist > 0) {
            item.obj.visible = d2 <= (item.maxVisDist * visScale + item.radius)**2;
          }
          if (item.origCastShadow) {
            item.obj.castShadow = item.obj.visible && d2 <= (85 + Math.min(item.radius * 0.25, 45))**2;
          }
        }
        selectTiles();
        updateStatueVisibility(vx, vz);
      }
      const compactThreshSq = fastFlightLod ? (110 * 110) : (32 * 32);
      const compactJumpSq = (vx - lastCompactX) * (vx - lastCompactX) + (vz - lastCompactZ) * (vz - lastCompactZ);
      const jumped = compactJumpSq > 260 * 260;
      if (staticInstCompactors && (jumped || (compactQueueIdx < 0 && compactJumpSq > compactThreshSq))) {
        lastCompactX = vx;
        lastCompactZ = vz;
        compactTargetX = vx;
        compactTargetZ = vz;
        compactFastScale = fastFlightLod ? 0.65 : 1.0;
        compactQueueIdx = 0;
      }
      if (staticInstCompactors && compactQueueIdx >= 0) {
        // Discard the old destination after a jump. Refresh trunks, crowns and
        // household details together so a newly arrived player never sees the old set.
        const maxPerFrame = dt === 0 || jumped ? staticInstCompactors.length
          : Math.max(3, Math.ceil(staticInstCompactors.length / (fastFlightLod ? 10 : 14)));
        const endCi = Math.min(staticInstCompactors.length, compactQueueIdx + maxPerFrame);
        const cvx = compactTargetX, cvz = compactTargetZ;
        const rScaleSq = compactFastScale * compactFastScale;
        for (let ci = compactQueueIdx; ci < endCi; ci++) {
          const sc = staticInstCompactors[ci];
          const r2 = sc.cullR2;
          updateNearbyInstances(sc, cvx, cvz, r2 <= 240 * 240 ? r2 * rScaleSq : r2);
        }
        compactQueueIdx = endCi >= staticInstCompactors.length ? -1 : endCi;
      }
      if (staticInstCompactors) updateFoliageView(staticInstCompactors, camera,
        SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir.value, walkingShadows ? 51 : 108);
      if (willowCurtains) {
        willowCurtains.count = willowStems.count;
        willowCurtains.visible = willowStems.visible;
      }
      const qingxiDistSq = (vx - 178) * (vx - 178) + (vz - 885) * (vz - 885);
      const qingxiVisible = qingxiDistSq <= 680 * 680;
      for (const dyn of countyTown.dynamicExclusions) {
        if (dyn && !dyn.isInstancedMesh) dyn.visible = qingxiVisible;
      }
      const jinxiDistSq = (vx - 4360) * (vx - 4360) + (vz - 1010) * (vz - 1010);
      if (waterCity?.root) {
        waterCity.root.visible = jinxiDistSq <= 2650 * 2650;
        setObjMatrixFrozen(waterCity.root,!waterCity.root.visible);
      }
      const jinxiVisible = jinxiDistSq <= 750 * 750;
      for (const dyn of waterCity.dynamicExclusions) {
        if (dyn && !dyn.isInstancedMesh) dyn.visible = jinxiVisible;
      }
      const yunshuoDistSq = (vx + 2640) * (vx + 2640) + (vz + 1615) * (vz + 1615);
      if (northernFrontier?.root) {
        northernFrontier.root.visible = yunshuoDistSq <= 2650 * 2650;
        setObjMatrixFrozen(northernFrontier.root,!northernFrontier.root.visible);
      }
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
      if(waterfall.group?.name==='plunge-pool-splash'){
        const {x,z}=waterfall.group.position;
        waterfall.group.visible=!state.player || (x-viewerPosition.x)**2+(z-viewerPosition.z)**2<440*440;
        if(!waterfall.group.visible)continue;
      }
      if (waterfall.material) waterfall.update(dt);
      else waterfall.update(dt, time);
    }
    const scoopWheels = groundAt.scoopWaterwheels;
    if (scoopWheels && scoopWheels.length > 0) {
      const hV = Boolean(state?.player?.position);
      const vpx = viewerPosition.x, vpz = viewerPosition.z;
      for (let i = 0; i < scoopWheels.length; i++) {
        const w = scoopWheels[i];
        if (!w?.spinner) continue;
        const dx=w.x-vpx, dz=w.z-vpz;
        w.root.visible=!hV || dx*dx+dz*dz<620*620;
        if(w.root.visible && dt>0)w.spinner.rotation.x = (w.spinner.rotation.x + dt * w.speed) % TAU;
      }
    }
    const hasViewer = Boolean(state?.player?.position);
    const activeViewer = hasViewer ? viewerPosition : null;
    villageShadows?.update(activeViewer);
    updateOccluders?.(activeViewer,walkingShadows);
    woodlandBelt?.update(camera, activeViewer);
    villageLighting?.update(activeViewer,state.dayNight?.nightFactor??0);
    fishingVillages.update(viewerPosition);
    relays.update(viewerPosition);
    lakeHalls.update(viewerPosition);
    lizhuBridge.update(viewerPosition);
    lizhuBridge.relic.update(dt,viewerPosition);
    nearbyLights?.update(activeViewer,state.dayNight?.nightFactor??0);
    const smokeHour = state?.dayNight?.hour ?? 12.0;
    const smokeRain = state?.weather?.rain ?? getGlobalWindState().rain ?? 0;
    const hearthSmokeFactor = computeCookingSmokeFactor(smokeHour, { kind: 'hearth', rain: smokeRain });
    // Keep the timetable running in distant reaches, animate the visible boatmen once in ambient.
    for (const shuttle of southShuttles) ferryMotion(shuttle,dt);
    scrollSettlements.update(dt);
    ambient.update(dt, activeViewer, curViewerSpeed>34?520:720);
    const isWalking = state.touringMode==='walk' && !state.player?.walkAirborne && !state.waterWalking;
    const lead=player.userData.hero;
    lead.boots.step(lead.motion?.soles,groundAt.fields,dt,isWalking);
    const sunlight = (1 - (state.dayNight?.nightFactor ?? 0)) * (1 - smokeRain);
    actorGround.sunlight = sunlight;
    actorGround.walkingShadows = walkingShadows;
    actorGround.direction = SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir.value;
    actorGround.view.update(camera,actorGround.direction);
    passing.begin(isWalking ? activeViewer : null,dt);
    wayfarers.update(dt,activeViewer);
    fishingVillages.residents.update(dt,smokeHour,activeViewer,isWalking?activeViewer:null);
    relays.life.update(dt,smokeHour,activeViewer,isWalking?activeViewer:null);
    lakeHalls.company.update(dt,smokeHour,activeViewer,isWalking?activeViewer:null);
    lizhuBridge.company.update(dt,smokeHour,activeViewer,isWalking?activeViewer:null);
    villageLife.update(dt, activeViewer, hearthSmokeFactor, SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir.value, sunlight, isWalking ? activeViewer : null, smokeHour,
      Math.max(state.weather?.snow??0,state.weather?.snowCover??0));
    livingWorld.update(dt, activeViewer, hearthSmokeFactor, smokeHour, SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir.value, sunlight,
      state.touringMode==='walk' && !state.waterWalking ? activeViewer : null);
    relays.traffic.update(dt,smokeHour,activeViewer,isWalking?activeViewer:null);
    details.update(dt, time);
    songVignettes.update(dt,activeViewer);
    countyTown.update(dt,activeViewer,smokeHour,smokeRain,state.dayNight?.nightFactor??0);
    balconies.light(time,state.dayNight?.nightFactor??0,0,activeViewer);
    moatVerge.update(activeViewer);
    longxu.update(activeViewer);
    pines.update(activeViewer);
    marketTowns.update(dt);
    pagodas.update(dt, viewerPosition);
    mountainSanctuaries.update(dt);
    treasureShips.update(dt, viewerPosition);
    northernFrontier.update(dt);
    waterCity.update(dt,activeViewer,state.dayNight?.nightFactor??0);
    wuxiaWonders.update(dt, time, viewerPosition);
    farmlandsAndSuburbs.update(dt,activeViewer,smokeHour,isWalking?activeViewer:null,actorGround.view);
    transportSystem.update(dt,activeViewer,getGlobalWindState().strength);
    woodlands.update(dt);
    fisherfolk.update?.(dt);
    paintedMeadows.update(dt, viewerPosition, camera);
    postHorses.update(activeViewer,time);
    songBuildingInstancer.update(activeViewer, {
      night: state.dayNight?.nightFactor ?? 0,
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
    fishingFleet.update(activeViewer);
    jinxiFleet.update();
  }

  function setGrowth(t) { root.scale.y = Math.max(.01, t); }
  for (const site of riverLandmarkSites) scrollSettlements.placedSites.push(site);

  const landscape = {
    pines:pines.stats,
    surfaces, groundAt, buildings, roads, collisionGuard, livingWorld, distantBridges, details, mountainHamlets,
    countyTown, marketTowns, pagodas, mountainSanctuaries, treasureShips, northernFrontier,
    waterCity, wuxiaWonders, farmlandsAndSuburbs, transportSystem, waterfalls,
    woodlandStilts, woodlands, fisherfolk, paintedMeadows,
    scroll: { piers, galleries, ferries, settlements: scrollSettlements.stats, placedSites: scrollSettlements.placedSites, fishing: scrollSettlements.fishing.sites },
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
      'entry-path',
      'rick',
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
      if (!o || skipKinds.has(o.kind) || o.ref?.userData?.hasPhysicalWalls) continue;
      const wall=o.ref?.userData?.physicalWall;
      if (wall) {
        pushAlignedOrObbCollider(colliders,{...wall,ox:o.x,oz:o.z,yaw:o.yaw,tag:o.kind});
        continue;
      }
      if (o.kind==='courtyard' && o.ref?.outline) {
        fenceSegments(colliders,o.ref.outline,o.ref.style,groundAt,o.ref.scale);
        continue;
      }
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

  // Fences and orchard trunks can both invalidate a planned village lane.
  yield step('wayfarers',98.55,'村道通行','正在检查村道与沿岸行人的落脚点');
  const wayfarers=travelingParty({
    shore:southWalkers,river:riverWalkers,road:scrollSettlements.roadTravelers,
  },groundAt,colliders,passing,surfaceYAt);

  let sanitizedVertices = 0;
  yield step('validation', 99, '核对地貌', '正在检查山石、屋舍与道路的边界');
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

  const resolveHeroActorCollision = (x, y, z, heroRadius = .34) => {
    const query = actorContact(x,y,z,heroRadius);
    villageLife?.collectActors(query);
    fishingVillages.residents.collectActors(query);
    relays.life.collectActors(query);
    relays.traffic.collectActors(query);
    lakeHalls.company.collectActors(query);
    lizhuBridge.company.collectActors(query);
    postHorses.collectActors(query);
    countyTown.deliveries.collectActors(query);
    countyTown.landings.collectActors(query);
    countyTown.shops.collectActors(query);
    countyTown.fair.collectActors(query);
    countyTown.lanes.collectActors(query);
    livingWorld?.collectActors(query);
    farmlandsAndSuburbs.wells.collectActors(query);
    for (const camp of wuxiaWonders.camps) camp.collectActors(query);
    wayfarers.collectActors(query);
    return query.solve();
  };

  update(0, 0, {});
  return {
    root, player, heroFill, actorGround, colliders, waterMeshes, mats, update, setGrowth, boats, terrainLOD, districtStats:districts.stats,
    birds: ambient.birds, ambient, villageLife, livingWorld, collisionGuard, roadCorridorGuard,
    paddyMirror, surfaceYAt, resolveHeroActorCollision, bridge, landscape, lizhuBridge, longxu,
    riverWalkers, riverRafts, riverLandmarkSites, roadTravelers:scrollSettlements.roadTravelers, wayfarers, sanitizedVertices,
    southShuttles, southWalkers, southBuoys, southVillageCenters, fishingVillages, relays, roadBanks, lakeHalls,
    songVignettes, countyTown, marketTowns, pagodas, mountainSanctuaries, treasureShips, northernFrontier,
    waterCity, wuxiaWonders, farmlandsAndSuburbs, transportSystem, waterfalls,
    woodlandStilts, woodlands, woodlandBelt, fisherfolk, paintedMeadows, songBuildingInstancer, postHorses,
    planDistrictAt: value => districtAt(value),
    waterScaleAt, setWaterMirrorEnabled, prepareWaterMirror, prepareDistricts:districts.prepareNear,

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
    roof: standard(0x586363, { side: THREE.DoubleSide, roughness: .80, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .063 }),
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
  const plainSurfaces = nearbyPlains.map(p => buildAlluvialPlainSurface(root, p, mats, colliders, { coastGeometry, coastHeight }));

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
  const ribbon=terrainRibbons(groundAt);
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
  const stands=pinePlacements(root,branches);
  try { consolidate(root, new Set()); } catch (e) {}
  scrollPines(root,stands,true);
  ribbon.banks.build(root);

  return { root, spec, buildings, roads };
}

