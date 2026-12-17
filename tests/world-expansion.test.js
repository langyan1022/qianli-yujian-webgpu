import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld, createWorldAsync } from '../src/world.js';
import { LANDMARKS } from '../src/config.js';
import { buildSongFigure } from '../src/song-creatures.js';
import {
  buildGrandCargoTreasureShip,
  buildGrandPassengerLouChuan,
  buildJiangnanPleasureBarge,
} from '../src/song-treasure-ships.js';
import { createWeatherSystem, WEATHER_MODE_ORDER } from '../src/weather-system.js';
import { COUNTY_TOWN_SPEC } from '../src/song-county-town.js';
import { ferryAt } from '../src/world/canal-runs.js';
import { WATER_CITY_SPEC } from '../src/song-water-city.js';
import { getSongCityWallMaterials } from '../src/song-city-wall-kit.js';
import { CRIMSON_LOONG_SPEC, createCrimsonLoongValley } from '../src/crimson-loong-valley.js';

const scene = new THREE.Scene();
const bootProgressStages = [];
const sharedWorld = createWorld(scene, {
  textures: false,
  detailScale: 0.72,
  onProgress: (_stage, info) => {
    if (info) bootProgressStages.push(info);
  },
});

test('kiteFlier figures carry bamboo kite reels and never carry shoulder poles', () => {
  // 即使误传 carrying: true，放风筝角色也必须强制禁用扁担箩筐并装备线车
  const directFlier = buildSongFigure({ role: 'kiteFlier', carrying: true, scale: 0.82, seed: 7 });
  assert.equal(directFlier.userData.role, 'kiteFlier');
  assert.equal(directFlier.userData.carrying, false);
  assert.equal(directFlier.userData.kiteReel, true);

  const worldKiteFliers = [];
  sharedWorld.root.traverse(obj => {
    if (typeof obj.name === 'string' && obj.name.includes('kite-flier')) {
      worldKiteFliers.push(obj);
    }
  });
  assert.ok(worldKiteFliers.length >= 6, `expected >= 6 kite fliers across world, got ${worldKiteFliers.length}`);
  for (const flier of worldKiteFliers) {
    assert.equal(flier.userData.carrying, false, `${flier.name} must never carry a shoulder pole`);
    assert.equal(flier.userData.kiteReel, true, `${flier.name} should hold a Song bamboo kite reel`);
  }
});

test('foothill-to-plain transition zones exhibit multi-layered spur and hillock relief', () => {
  const { groundAt } = sharedWorld.landscape;
  // 江南千里沃野南缘山脚向平地过渡横截面（避开村镇盆地与支流，检验支脉余脉与层叠缓丘起伏）
  const samples = [];
  for (let x = 2200; x <= 3250; x += 25) {
    const h = groundAt(x, 1620);
    if (h > 1.5) samples.push(h);
  }
  assert.ok(samples.length >= 20, `expected >= 20 dry foothill samples, got ${samples.length}`);
  const minH = Math.min(...samples);
  const maxH = Math.max(...samples);
  assert.ok(maxH - minH > 6.0, `expected rich foothill relief > 6m, got ${(maxH - minH).toFixed(2)}m`);
});

test('Qingxi County Town features densely packed commercial main streets', () => {
  const buildings = sharedWorld.landscape.buildings;
  const qingxiBuildings = buildings.filter(b =>
    b.group.position.x >= 72 && b.group.position.x <= 284 && b.group.position.z >= 755 && b.group.position.z <= 972,
  );
  assert.ok(
    qingxiBuildings.length >= 120,
    `expected >= 120 packed urban buildings in Qingxi County, got ${qingxiBuildings.length}`,
  );

  // 南北御街南段与东西御街东段均须连绵密排成商业街
  const nsSouthShops = qingxiBuildings.filter(b =>
    Math.abs(b.group.position.x - 178) < 11 && b.group.position.z >= 900 && b.group.position.z <= 962,
  );
  const ewEastShops = qingxiBuildings.filter(b =>
    b.group.position.x >= 194 && b.group.position.x <= 275 && Math.abs(b.group.position.z - 886) < 11,
  );
  assert.ok(nsSouthShops.length >= 16, `expected >= 16 packed shops on N-S Imperial Street, got ${nsSouthShops.length}`);
  assert.ok(ewEastShops.length >= 20, `expected >= 20 packed shops on E-W Imperial Street, got ${ewEastShops.length}`);
});

test('scattered mountain Taoist abbeys, alpine hamlets, and cliff overlooks sit on elevated dry ground', () => {
  const { mountainSanctuaries, groundAt } = sharedWorld.landscape;
  assert.ok(mountainSanctuaries.abbeys.length >= 3, `expected >= 3 mountain abbeys, got ${mountainSanctuaries.abbeys.length}`);
  assert.ok(mountainSanctuaries.alpineVillages.length >= 3, `expected >= 3 alpine villages, got ${mountainSanctuaries.alpineVillages.length}`);
  assert.ok(mountainSanctuaries.overlooks.length >= 5, `expected >= 5 scenic overlooks, got ${mountainSanctuaries.overlooks.length}`);

  for (const abbey of mountainSanctuaries.abbeys) {
    assert.ok(groundAt(abbey.x, abbey.z) > 15, `${abbey.name} must sit high in the mountains`);
  }
  for (const ov of mountainSanctuaries.overlooks) {
    assert.ok(groundAt(ov.x, ov.z) > 12, `${ov.name} must perch on an elevated ridge/cliff`);
  }
});

test('cross-map waterways connect both sides and host cargo and passenger treasure ships', () => {
  const { groundAt, treasureShips } = sharedWorld.landscape;

  // 1) 西侧西塞通津水道、东侧沧溟海门水道、中段云门穿山大峡口、北侧山阴大水道全线通航
  for (const z of [-1150, -750, -350, 50]) {
    assert.ok(groundAt(-9320, z) < -0.20, `West Strait blocked at z=${z}: ${groundAt(-9320, z)}`);
    assert.ok(groundAt(9320, z) < -0.20, `East Sea-Gate blocked at z=${z}: ${groundAt(9320, z)}`);
  }
  for (const z of [-1180, -820, -480, -120, 180]) {
    assert.ok(groundAt(-3680, z) < -0.20, `Central Gorge Strait blocked at z=${z}: ${groundAt(-3680, z)}`);
  }
  for (const x of [-7500, -4200, -2640, -500, 1800, 6200, 8100]) {
    assert.ok(groundAt(x, -1225) < -0.20, `Northern Grand Waterway blocked at x=${x}: ${groundAt(x, -1225)}`);
  }

  // 2) 大型五桅货运宝船与重檐客运楼船往来航行且全程位于深水
  assert.ok(treasureShips.ships.length >= 10, `expected >= 10 treasure ships, got ${treasureShips.ships.length}`);
  const cargoCount = treasureShips.ships.filter(s => s.kind === 'cargo').length;
  const passengerCount = treasureShips.ships.filter(s => s.kind === 'passenger').length;
  assert.ok(cargoCount >= 5 && passengerCount >= 5);

  const beforeX = treasureShips.ships[0].ship.position.x;
  const beforeZ = treasureShips.ships[0].ship.position.z;
  sharedWorld.update(2.0, 2.0, {});
  const movedDist = Math.hypot(
    treasureShips.ships[0].ship.position.x - beforeX,
    treasureShips.ships[0].ship.position.z - beforeZ,
  );
  assert.ok(movedDist > 2.5, `expected treasure ship to sail along waterway, moved ${movedDist.toFixed(2)}m`);
  for (const entry of treasureShips.ships) {
    const g = groundAt(entry.ship.position.x, entry.ship.position.z);
    assert.ok(g < -0.18, `treasure ship on route ${entry.routeId} must stay in deep water, got ${g}`);
  }
  const gorgePair = treasureShips.ships.filter(s => s.routeId === 'central-yunmen-gorge-strait');
  assert.equal(gorgePair.length, 2);
  gorgePair[0].cycleProgress = gorgePair[0].length * 0.50;
  gorgePair[1].cycleProgress = gorgePair[1].length * 1.50;
  treasureShips.update(0);
  const passSep = Math.hypot(
    gorgePair[0].ship.position.x - gorgePair[1].ship.position.x,
    gorgePair[0].ship.position.z - gorgePair[1].ship.position.z,
  );
  assert.ok(passSep > 12, `opposing treasure ships should pass in starboard lanes (>12m apart), got ${passSep.toFixed(2)}m`);
});

test('Northern Yunshuo Mountain City has embracing mountain backdrop, fjord waterfall, 3-tier wards, and 42m crag', () => {
  const { groundAt, northernFrontier } = sharedWorld.landscape;
  const lowerPortY = groundAt(-2640, -1488);
  const midBazaarY = groundAt(-2640, -1598);
  const upperCitadelY = groundAt(-2646, -1725);
  const lonelyCragY = groundAt(-2450, -1658);
  const fjordWaterY = groundAt(-2504, -1580);
  const backdropPeakY = Math.max(
    groundAt(-2640, -1960),
    groundAt(-2640, -2060),
    groundAt(-2820, -1920),
  );

  assert.ok(lowerPortY > 3.8 && lowerPortY < 6.2, `Lower Harbour expected ~5.15m, got ${lowerPortY.toFixed(2)}m`);
  assert.ok(midBazaarY - lowerPortY > 6.5, `Middle Bazaar must step >6.5m above Lower Port (${midBazaarY.toFixed(2)} vs ${lowerPortY.toFixed(2)})`);
  assert.ok(upperCitadelY - midBazaarY > 8.0, `Upper Citadel must step >8.0m above Middle Bazaar (${upperCitadelY.toFixed(2)} vs ${midBazaarY.toFixed(2)})`);
  assert.ok(lonelyCragY > 38.0, `Lonely Crag expected >38m towering pinnacle, got ${lonelyCragY.toFixed(2)}m`);
  assert.ok(fjordWaterY < -0.25, `East Sea-Fjord Ravine must be navigable deep water, got ${fjordWaterY.toFixed(2)}m`);
  assert.ok(backdropPeakY > 140, `Yunshuo Mountain City must be backed by >=140m embracing peaks, got ${backdropPeakY.toFixed(2)}m`);
  assert.ok(northernFrontier.yunshuoHouses >= 140, `expected >= 140 mountain-city buildings in Yunshuo, got ${northernFrontier.yunshuoHouses}`);
  assert.ok(northernFrontier.waterfalls.length >= 2, `expected fjord waterfall cascade + splash in Yunshuo`);

  // 三座特色北境/海峡古镇均干爽落座且地形高程各具特色
  const xisaiY = groundAt(-8610, -435);
  const diecuiLowY = groundAt(-1120, -1608);
  const diecuiHighY = groundAt(-1120, -1662);
  const haimenBluffY = groundAt(8120, -1585);
  assert.ok(xisaiY > 2.8 && xisaiY < 6.0, `Xisai Ferry expected ~3.8m, got ${xisaiY.toFixed(2)}m`);
  assert.ok(diecuiHighY - diecuiLowY > 3.2, `Diecui Terrace Town should step across benches (${diecuiLowY.toFixed(2)} -> ${diecuiHighY.toFixed(2)})`);
  assert.ok(haimenBluffY > 9.2, `Haimen Tide Town should perch on a ~10.4m coastal bluff, got ${haimenBluffY.toFixed(2)}m`);
});

test('Grand Song ships use continuous spline-lofted curved hulls with underwater keels and billowed sails (zero LEGO boxes)', () => {
  const cargo = buildGrandCargoTreasureShip(1);
  const louchuan = buildGrandPassengerLouChuan(1);
  const barge = buildJiangnanPleasureBarge(1, 3);

  for (const ship of [cargo, louchuan, barge]) {
    assert.equal(ship.userData.hullLofted, true);
    let totalVertices = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    ship.traverse(obj => {
      if (obj.isMesh && obj.geometry?.attributes?.position) {
        const pos = obj.geometry.attributes.position;
        totalVertices += pos.count;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    });
    assert.ok(totalVertices >= 1200, `${ship.name} should have rich spline-lofted geometry (>=1200 verts), got ${totalVertices}`);
    assert.ok(minY < -0.65, `${ship.name} must have submerged curved keel (< -0.65m), got ${minY.toFixed(2)}m`);
    assert.ok(maxY > 2.2, `${ship.name} should have tall superstructure/sails, got ${maxY.toFixed(2)}m`);
  }
});

test('Qingxi defensive moat is strictly free of boats, while multi-story shops, Bell/Drum towers, Wenmiao, Yamen, and patrols thrive', () => {
  const { countyTown } = sharedWorld.landscape;
  assert.ok(countyTown.multiStoryShopCount >= 30, `expected >= 30 2F/3F shops in Qingxi, got ${countyTown.multiStoryShopCount}`);
  assert.ok(countyTown.landmarks.bellTower && countyTown.landmarks.drumTower, 'Bell & Drum towers must be present');
  assert.ok(countyTown.landmarks.confucianTemple, 'Confucian Temple (Wenmiao) must be present');
  assert.ok(countyTown.landmarks.yamen, 'Three-courtyard Yamen compound must be present');
  assert.ok(countyTown.patrolController.rampartCount >= 6, `expected >= 6 rampart soldiers, got ${countyTown.patrolController.rampartCount}`);
  assert.ok(countyTown.patrolController.streetCount >= 8, `expected >= 8 street patrollers, got ${countyTown.patrolController.streetCount}`);

  // 严格校验西、东、南护城河及北护城河非清溪口段内零船只！
  for (const boat of sharedWorld.boats) {
    const bx = boat.position.x;
    const bz = boat.position.z;
    const inWestMoat = bx >= 49 && bx <= 71 && bz >= 774 && bz <= 996;
    const inEastMoat = bx >= 285 && bx <= 307 && bz >= 774 && bz <= 996;
    const inSouthMoat = bx >= 49 && bx <= 307 && bz >= 981 && bz <= 997 && Math.abs(bx - 138) > 12;
    const inNorthMoat = bx >= 49 && bx <= 307 && bz >= 773 && bz <= 789 && Math.abs(bx - 270) > 14;
    assert.equal(
      inWestMoat || inEastMoat || inSouthMoat || inNorthMoat,
      false,
      `Forbidden boat found inside Qingxi defensive moat at (${bx.toFixed(1)}, ${bz.toFixed(1)})`,
    );
  }
});

test('Jiangnan Prefectural Water City (Jinxi Zhoucheng) features 5x5 navigable canals, 5.38x county area, inner Yacheng, 55+ bridges, 320+ buildings, and 45+ boats', () => {
  const { groundAt, waterCity } = sharedWorld.landscape;
  assert.ok(waterCity, 'waterCity must be instantiated');
  assert.ok(waterCity.totalBuildings >= 320, `expected >= 320 Jiangnan prefectural buildings, got ${waterCity.totalBuildings}`);
  assert.ok(waterCity.bridgeCount >= 55, `expected >= 55 stone moon & gallery bridges, got ${waterCity.bridgeCount}`);
  assert.ok(waterCity.boatCount >= 45, `expected >= 45 water-city boats, got ${waterCity.boatCount}`);
  assert.ok(waterCity.movingBoatCount >= 28, `expected >= 28 moving canal boats, got ${waterCity.movingBoatCount}`);

  // 考据层级：按《宋会要辑稿·方域门》与《平江图》，锦溪州城面积 (464×388) 为清溪县城 (204×164) 的 5.38 倍
  const countyArea = (COUNTY_TOWN_SPEC.halfX * 2) * (COUNTY_TOWN_SPEC.halfZ * 2);
  const prefectArea = (WATER_CITY_SPEC.eastX - WATER_CITY_SPEC.westX) * (WATER_CITY_SPEC.southZ - WATER_CITY_SPEC.northZ);
  const ratio = prefectArea / countyArea;
  assert.ok(ratio >= 5.0 && ratio <= 6.5, `expected prefectural-to-county area ratio ~5.38x, got ${ratio.toFixed(2)}x`);
  assert.ok(WATER_CITY_SPEC.wallHeight > COUNTY_TOWN_SPEC.wallHeight + 1.2, 'prefectural wall must stand taller than county wall');

  // 五纵五横城内运河与四面环城外护城河均为真实通航深水，旱门外设护城河石拱桥衔接城外干爽官道
  for (const lx of WATER_CITY_SPEC.longCanalsX) {
    assert.ok(groundAt(lx, 960) < -0.25, `Longitudinal canal x=${lx} must be deep water, got ${groundAt(lx, 960)}`);
  }
  for (const cz of WATER_CITY_SPEC.crossCanalsZ) {
    assert.ok(groundAt(4330, cz) < -0.25, `Cross canal z=${cz} must be deep water, got ${groundAt(4330, cz)}`);
  }
  assert.ok(groundAt(4111.5, 1010) < -0.28, `Jinxi west outer moat must be deep water, got ${groundAt(4111.5, 1010)}`);
  assert.ok(sharedWorld.landscape.waterCity.bridgeDeckYAt(4111.5, 1010) > 2.5, `Jinxi west moat bridge must span over outer moat`);
  assert.ok(groundAt(4088, 1010) > 1.5, `Jinxi Prefectural City should have dry outer approach road west of the moat`);
});

test('Deep mountains host both ancient Buddhist monasteries (with pagodas) and Taoist palaces', () => {
  const { mountainSanctuaries } = sharedWorld.landscape;
  assert.ok(mountainSanctuaries.temples.length >= 5, `expected >= 5 mountain Buddhist temples, got ${mountainSanctuaries.temples.length}`);
  assert.ok(mountainSanctuaries.abbeys.length >= 5, `expected >= 5 mountain Taoist abbeys, got ${mountainSanctuaries.abbeys.length}`);
});

test('Diverse farmlands (5 crop types), 12+ peri-urban satellite villages, and 12+ vast contiguous forests populate the landscape', () => {
  const { farmlandsAndSuburbs, woodlands } = sharedWorld.landscape;
  assert.ok(farmlandsAndSuburbs.villageCount >= 12, `expected >= 12 suburban satellite villages, got ${farmlandsAndSuburbs.villageCount}`);
  for (const cropType of ['rapeseed', 'wheat', 'tea', 'vegetable', 'mulberry-pond']) {
    assert.ok(
      (farmlandsAndSuburbs.countsByType[cropType] ?? 0) >= 3,
      `expected >= 3 plots of ${cropType}, got ${farmlandsAndSuburbs.countsByType[cropType]}`,
    );
  }
  assert.ok(woodlands.stats.grandForests >= 12, `expected >= 12 vast contiguous forests, got ${woodlands.stats.grandForests}`);
  assert.ok(woodlands.stats.forestTrees >= 2200, `expected >= 2200 forest trees, got ${woodlands.stats.forestTrees}`);
});

test('Standalone dynamic weather system controls clear, mist, localized rain cells, and global rain', () => {
  const testScene = new THREE.Scene();
  testScene.fog = new THREE.Fog(0xdcd3b6, 640, 5800);
  const weather = createWeatherSystem({
    scene: testScene,
    groundAt: sharedWorld.landscape.groundAt,
    waterfalls: sharedWorld.landscape.waterfalls,
  });

  assert.equal(WEATHER_MODE_ORDER.length, 9);
  weather.setWeather('clear', { immediate: true });
  weather.update(0.05, [178, 30, 886]);
  assert.equal(weather.getRainIntensityAt(178, 886), 0);
  const clearWind = weather.getState().windStrength;

  // 晴空大风模式（「长风万里」）：无雨但风力显著增强，驱动植物、帆船与波浪！
  weather.setWeather('windy', { immediate: true });
  weather.update(0.05, [178, 30, 886]);
  assert.equal(weather.getRainIntensityAt(178, 886), 0);
  assert.ok(weather.getState().windStrength > clearWind + 0.35, `expected strong wind in windy mode, got ${weather.getState().windStrength}`);

  // 局部雨模式（「东边日出西边雨」）：雨云团中心有雨，远离所有雨云团处晴朗无雨
  weather.setWeather('localized-heavy', { immediate: true });
  const cell0 = weather.getState().cells[0];
  weather.update(0.05, [cell0.x, 30, cell0.z]);
  const rainInsideCell = weather.getRainIntensityAt(cell0.x, cell0.z);
  const rainFarAway = weather.getRainIntensityAt(-8800, 1800);
  assert.ok(rainInsideCell > 0.65, `expected strong rain inside localized cell, got ${rainInsideCell}`);
  assert.equal(rainFarAway, 0, `expected zero rain far outside localized cells, got ${rainFarAway}`);

  // 全境大雨模式：全图任意坐标皆大雨滂沱
  weather.setWeather('global-heavy', { immediate: true });
  weather.update(0.05, [-8800, 30, 1800]);
  assert.ok(weather.getRainIntensityAt(-8800, 1800) > 0.85, 'global-heavy should rain across entire map');
  assert.equal(weather.rainMesh.visible, true);

  // 循环切换
  const cycled = weather.cycleWeather();
  assert.equal(cycled.mode, 'clear');
});

test('Progressive world loading reports 15+ monotonic stages up to 100% and exports createWorldAsync', () => {
  assert.equal(typeof createWorldAsync, 'function');
  assert.ok(bootProgressStages.length >= 15, `expected >= 15 progressive loading stages, got ${bootProgressStages.length}`);
  let prevPct = 0;
  for (const st of bootProgressStages) {
    assert.ok(st.percent >= prevPct, `progress percent must be monotonic (${prevPct} -> ${st.percent})`);
    assert.ok(typeof st.label === 'string' && st.label.length >= 4, 'each stage must provide a Chinese poetic label');
    assert.ok(typeof st.detail === 'string' && st.detail.length >= 4, 'each stage must provide stage detail');
    prevPct = st.percent;
  }
  assert.equal(bootProgressStages.at(-1).percent, 100);
  assert.equal(bootProgressStages[0].percent,0);
  assert.equal(bootProgressStages.filter(s=>s.percent===100).length,1);
  for(const stage of ['plains','settlements','water-city','northern-frontier','consolidate','district-batches']){
    const steps=bootProgressStages.filter(s=>s.stage===stage);
    assert.ok(steps.length>=3,`${stage} should report intermediate construction progress`);
    assert.ok(steps.every((s,i)=>!i||s.percent>steps[i-1].percent),stage);
  }
});

test('Every farmland plot clusters near an anchor village (zero isolated wilderness fields) in multi-plot patchworks', () => {
  const { farmlandsAndSuburbs } = sharedWorld.landscape;
  assert.ok(farmlandsAndSuburbs.plotCount >= 55, `expected >= 55 farmland plots across villages, got ${farmlandsAndSuburbs.plotCount}`);

  const plotsPerVillage = new Map();
  for (const plot of farmlandsAndSuburbs.plots) {
    assert.ok(
      Number.isFinite(plot.distToVillage) && plot.distToVillage <= 135,
      `farmland plot (${plot.x.toFixed(1)}, ${plot.z.toFixed(1)}) is too far from its village (${plot.distToVillage?.toFixed(1)}m)`,
    );
    plotsPerVillage.set(plot.villageId, (plotsPerVillage.get(plot.villageId) ?? 0) + 1);
  }
  for (const [vId, count] of plotsPerVillage.entries()) {
    assert.ok(count >= 2, `village ${vId} should have a multi-plot farmland cluster (>=2 plots), got ${count}`);
  }
});

test('Map landmarks highlight all 3 walled cities and 4 major towns with dedicated tiers', () => {
  const cities = LANDMARKS.filter(l => l.tier === 'city').map(l => l.id).sort();
  assert.deepEqual(cities, ['countyTown', 'jinxiWaterCity', 'yunshuoCity']);
  const towns = LANDMARKS.filter(l => l.tier === 'town').map(l => l.id).sort();
  assert.deepEqual(towns, ['diecuiTown', 'haimenTown', 'marketTown', 'xisaiTown']);
});

test('Zero NaN sanitized vertices, Song coursed brick wall textures + outer merlons, mountain trails, island piers, post stations, and Crimson Loong engine', () => {
  assert.equal(sharedWorld.sanitizedVertices, 0, `expected zero NaN vertices across world, got ${sharedWorld.sanitizedVertices}`);

  // 1) 宋式城墙青砖灰缝纹理与凹凸贴图齐备
  const wallMats = getSongCityWallMaterials();
  for (const key of ['countyBrick', 'prefectBrick', 'northAshlarBrick']) {
    assert.ok(wallMats[key]?.map?.isDataTexture, `${key} must carry procedural coursed brick DataTexture`);
    assert.ok(wallMats[key]?.bumpMap?.isDataTexture, `${key} must carry procedural mortar bumpMap DataTexture`);
  }

  // 2) 山间古刹、道观、高山村落与观景台全数连通盘山青石阶道
  const { mountainSanctuaries, transportSystem } = sharedWorld.landscape;
  assert.ok(
    Array.isArray(mountainSanctuaries.mountainTrails) && mountainSanctuaries.mountainTrails.length >= 16,
    `expected >= 16 mountain switchback trails from sanctuaries/villages/overlooks, got ${mountainSanctuaries.mountainTrails?.length}`,
  );

  // 3) 全域水陆立体交通体系：有人岛屿必配码头渡船，官道设急递铺驿站与航标灯楼
  assert.ok(transportSystem, 'transportSystem must be instantiated');
  assert.ok(transportSystem.islandPiers.length >= 8, `expected >= 8 inhabited island ferry piers, got ${transportSystem.islandPiers.length}`);
  assert.ok(
    transportSystem.islandPiers.some(p => Math.hypot(p.islandX - 92, p.islandZ - (-60)) < 45),
    'inhabited central river island (92, -60) must have a dedicated ferry pier',
  );
  assert.ok(transportSystem.postStations.length >= 5, `expected >= 5 trunk-road post stations / ten-li pavilions, got ${transportSystem.postStations.length}`);
  assert.ok(transportSystem.riverBeacons.length >= 6, `expected >= 6 river navigation beacons, got ${transportSystem.riverBeacons.length}`);

  // 4) 原生 WebGPU 丹枫赤龙谷秘境模块验证（绝不污染 THREE.ShaderChunk）
  assert.equal(CRIMSON_LOONG_SPEC.id, 'crimson-loong-valley');
  assert.equal(typeof createCrimsonLoongValley, 'function');
});

test('the ferry network can be hidden in the reflection without hiding the landscape', () => {
  const {transportSystem}=sharedWorld.landscape;
  assert.notEqual(transportSystem.root,sharedWorld.root);
  assert.equal(transportSystem.root.parent,sharedWorld.root);
  assert.equal(transportSystem.staticGroup.parent,transportSystem.root);
  assert.ok(sharedWorld.root.getObjectByName('qingxi-rainbow-bridge-deck'));
  assert.ok(!transportSystem.root.getObjectByName('qingxi-rainbow-bridge-deck'));
});

test('both directions of the four ferry runs clear the canal bed and tied boats',()=>{
  const {countyTown,groundAt}=sharedWorld.landscape;
  const {berths,canalShuttles}=countyTown;
  assert.equal(berths.length,5);
  assert.equal(canalShuttles.length,4);
  const position=new THREE.Vector3();
  for(const run of canalShuttles){
    for(let t=0;t<run.half*2;t+=.216){
      const {yaw}=ferryAt(run,t,position);
      const dx=Math.sin(yaw),dz=Math.cos(yaw);
      for(let a=-3.48;a<2.87;a+=.414){
        const x=position.x+a*dx,z=position.z+a*dz;
        for(const side of [-.5,.5])assert.ok(groundAt(x+side*dz,z-side*dx)<-.152);
        for(const {boat} of berths){
          const sx=Math.sin(boat.rotation.y),sz=Math.cos(boat.rotation.y);
          const vx=x-boat.position.x,vz=z-boat.position.z;
          const l=THREE.MathUtils.clamp(vx*sx+vz*sz,-4.05*boat.scale.x,3.25*boat.scale.x);
          const d=Math.hypot(vx-l*sx,vz-l*sz);
          assert.ok(d>2.15,`Turn basin ${run.id} only has ${d}m between centrelines`);
        }
      }
    }
  }
});

test('Qingxi ferry hull and crew share the current transform after distance culling', () => {
  const boat=sharedWorld.landscape.countyTown.canalShuttles[0].boat;
  const hull=boat.children.find(o=>o.isMesh);
  const crew=boat.getObjectByName('boat-crew');
  const {x,z}=boat.position;
  const player={position:[x,7,z],velocity:[0,0,0],yaw:0,pitch:0,speed:0};
  let t=0;
  const visit=offset=>{
    player.position[0]=x+offset;
    sharedWorld.update(.32,t+=.32,{player});
    scene.updateMatrixWorld();
  };
  visit(1488);
  assert.equal(boat.visible,false);
  visit(805);
  const before=boat.position.clone();
  for(let i=0;i<4;i++){
    visit(4);
    assert.equal(boat.visible,true);
    assert.equal(crew.visible,true);
    for(const child of [hull,crew]){
      const at=new THREE.Vector3().setFromMatrixPosition(child.matrixWorld);
      assert.ok(at.distanceTo(boat.position)<1e-5,`${child.name||'hull'} is ${at.distanceTo(boat.position)}m from the ferry`);
    }
  }
  assert.ok(boat.position.distanceTo(before)>.02);
});
