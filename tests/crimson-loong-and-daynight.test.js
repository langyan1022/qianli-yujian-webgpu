import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { Simulation } from '../src/simulation.js';
import { createDayNightSystem, DAY_NIGHT_PHASES } from '../src/day-night-system.js';
import { SONG_MOUNTAIN_LIGHT_UNIFORMS } from '../src/song-shaders.js';
import { reservedDryLand } from '../src/world/water-lift.js';
import { TELEPORT_FORMATION_SPECS, createTeleportFormations } from '../src/teleport-formations.js';
import { createSeekSeals } from '../src/seek-seals.js';
import { createEncounters } from '../src/encounters.js';
import { createViewpoints } from '../src/viewpoints.js';
import { LANDMARKS } from '../src/config.js';
import { createCodex } from '../src/scroll-codex.js';
import { getSongCityWallMaterials } from '../src/song-city-wall-kit.js';
import { createSongPlaqueTexture, getSongCityLandmarkMaterials } from '../src/song-city-landmarks.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdcd3b6);
scene.fog = new THREE.Fog(0xdcd3b6, 640, 5800);
const world = createWorld(scene, { textures: false });
// Later tests move the shared viewer. Capture the planting before the first
// distance/view compaction changes the live prefix of the instance buffer.
const planting = world.wuxiaWonders.weepingWillows;
const plantedStems = planting.trunkInst?.instanceMatrix.array.slice(0, planting.trunkInst.count * 16);
const plantedFronds = planting.frondInst?.instanceMatrix.array.slice(0, planting.frondInst.count * 16);

test('主世界彻底清除虚假简陋赤龙谷模型，保留澄澈潜龙渊与独立秘境传送法阵，且秘境支持御剑飞行与传送法阵返卷', () => {
  assert.equal(world.crimsonLoongValley, undefined, '主世界严禁再生成简陋版 world.crimsonLoongValley');
  assert.equal(scene.getObjectByName('crimson-loong-valley'), undefined, '主场景中严禁残留虚假悬空楼阁与管状假龙');
  assert.equal(world.sanitizedVertices, 0, '全卷几何体顶点必须 100% 有限无 NaN');

  const sim = new Simulation(world.colliders);
  assert.ok(sim, 'Simulation 应当兼容全卷全部碰撞体');

  const loongSpec = TELEPORT_FORMATION_SPECS.find(s => s.id === 'crimsonLoong');
  assert.ok(loongSpec, 'TELEPORT_FORMATION_SPECS 应包含 crimsonLoong 秘境入口阵枢');
  assert.ok(TELEPORT_FORMATION_SPECS.some(s => s.id === 'yanziwu'), '应包含燕子坞传送金阵');
  assert.ok(TELEPORT_FORMATION_SPECS.some(s => s.id === 'peachBlossomIsland'), '应包含桃花岛传送金阵');

  const formations = createTeleportFormations({ scene: new THREE.Scene(), groundAt: world.landscape.groundAt });
  assert.ok(formations.getFormationById('crimsonLoong'));

  const realmHtmlPath = fileURLToPath(new URL('../public/crimson-loong-realm.html', import.meta.url));
  const html = fs.readFileSync(realmHtmlPath, 'utf8');
  assert.ok(html.includes('RealmHero') && html.includes('setFlightMode'), '赤龙秘境必须内嵌同款竹笠剑仙自在御剑飞行控制');
  assert.ok(html.includes('RealmTeleport') && html.includes('complete-realm-teleport'), '赤龙秘境必须内嵌太极八卦返卷传送法阵与金龙升天仪式');
  assert.ok(
    html.includes('Rock.solidAt') &&
      html.includes('Arch.colliders') &&
      html.includes('Flora.trunks') &&
      html.includes('resolveHeroMove') &&
      html.includes('resolveCameraSpringArm'),
    '赤龙秘境必须具备完整的山体石柱、朱漆殿阁山门、林木树干三维防穿模碰撞与弹簧臂防穿墙相机',
  );
});

test('大城内湖画舫湖心岛、青楼衙门文庙瓦舍、城乡大户人家、郊野军营校场及桃花岛/燕子坞/密林三大奇景齐备', () => {
  const groundAt = world.landscape.groundAt;

  // 1) 扩建后清溪县城 · 翠微内湖 (45m × 57m) 与 锦溪州城 · 烟雨翠湖 (135.5m × 110m 双岛巨浸)
  assert.ok(groundAt(90.0, 910.0) < -0.25 && groundAt(122.0, 952.0) < -0.25, '清溪城内扩建后翠微内湖全域水域必须深挖通航');
  assert.ok(groundAt(104.2, 931.0) > 1.85, '清溪城内湖心芳洲必须干燥隆起');
  assert.ok(groundAt(4220.0, 1090.0) < -0.25 && groundAt(4334.0, 1180.0) < -0.25, '锦溪城内扩建后烟雨翠湖 135m×110m 阔水必须深挖通航');
  assert.ok(groundAt(4250.0, 1106.0) > 2.0 && groundAt(4322.0, 1164.0) > 1.95, '锦溪烟雨翠湖双湖心洲（烟雨芳洲与醉月诗屿）均须干燥隆起');
  assert.ok(world.countyTown?.landmarks?.innerLake, '清溪翠微内湖地标记录应存在');
  assert.ok(world.waterCity?.landmarks?.innerLake, '锦溪烟雨翠湖地标记录应存在');

  // 2) 三大城池与八座市镇、乡野村畔的青楼、瓦舍、衙门、文庙与大户人家
  const countyLm = world.countyTown?.landmarks ?? {};
  const waterLm = world.waterCity?.landmarks ?? {};
  const frontierLm = Array.isArray(world.northernFrontier?.landmarks) ? world.northernFrontier.landmarks : [];
  const allLandmarks = [
    countyLm.pleasurePavilion,
    countyLm.washeTheater,
    countyLm.yamen,
    countyLm.confucianTemple,
    ...(countyLm.gentryManors ?? []),
    waterLm.pleasurePavilion,
    waterLm.washeTheater,
    ...(waterLm.gentryManors ?? []),
    ...frontierLm,
    ...(world.marketTowns?.gentryManors ?? []),
    ...(world.wuxiaWonders?.ruralManors ?? []),
  ].filter(Boolean);
  const pleasureCount = allLandmarks.filter(l => l?.kind === 'pleasure-pavilion').length;
  const washeCount = allLandmarks.filter(l => l?.kind === 'washe-theater').length;
  const manorKinds = new Set(['gentry-manor', 'urban-aristocrat-mansion', 'rural-landlord-estate']);
  const manorCount = allLandmarks.filter(l => manorKinds.has(l?.kind)).length;
  const urbanAristocratCount = allLandmarks.filter(l => l?.kind === 'urban-aristocrat-mansion').length;
  const ruralLandlordCount = allLandmarks.filter(l => l?.kind === 'rural-landlord-estate').length;
  assert.ok(pleasureCount >= 3, `三大城池均应建有青楼彩馆，实际 ${pleasureCount}`);
  assert.ok(washeCount >= 3, `三大城池均应建有瓦舍勾栏，实际 ${washeCount}`);
  assert.ok(manorCount >= 16, `城池、市镇与乡野村畔应遍布大户人家庄院（>=16座），实际 ${manorCount}`);
  assert.ok(urbanAristocratCount >= 3, `城内达官显贵四进园林甲第应 >= 3 座，实际 ${urbanAristocratCount}`);
  assert.ok(ruralLandlordCount >= 5, `城外地主老财望楼晒谷大庄园应 >= 5 座，实际 ${ruralLandlordCount}`);

  // 3) 城外三座北宋禁厢演武大营 + 东海无边大海桃花岛竹庄 + 姑苏燕子坞五岛水国 + 苍云迷踪密林
  assert.equal(world.wuxiaWonders?.camps?.length, 3, '三座大城郊外均应建有北宋禁厢军营校场');
  assert.ok(groundAt(10420, 180) > 3.5, '东海桃花岛主峰与竹庄核心地形应高出海面');
  assert.ok(groundAt(10420 + 260, 180) > 0.4 && groundAt(10420 - 260, 180) > 0.4, '扩建后的东海桃花岛东西跨度应逾520米');
  for (const [ox, oz] of [[10920, 180], [9920, 180], [10420, 580], [10420, -220]]) {
    assert.ok(groundAt(ox, oz) < -0.20, `东海桃花岛四周必须为浩瀚无边大海: (${ox}, ${oz}) ground=${groundAt(ox, oz)}`);
  }
  assert.ok(world.wuxiaWonders?.peachBlossom?.totalTrees >= 2200, `桃花岛多树龄四态桃林总数应 >= 2200，实际 ${world.wuxiaWonders?.peachBlossom?.totalTrees}`);
  for (const m of world.wuxiaWonders?.peachBlossom?.instMeshes ?? []) {
    assert.ok(!m.isPoints, '桃花岛落英花瓣严禁使用方形 THREE.Points 点精灵');
  }
  for (const [ix, iz, label] of [
    [3636, 1066, '燕子坞参合庄主岛'],
    [3506, 1104, '燕子坞西岛还施水阁'],
    [3754, 1094, '燕子坞东岛琴韵小筑'],
    [3548, 1184, '燕子坞西南曼陀花庄岛'],
    [3724, 1018, '燕子坞东北听雨竹屿'],
  ]) {
    assert.ok(groundAt(ix, iz) > 1.6, `${label} 地形应干燥高出湖面，实际 ${groundAt(ix, iz).toFixed(2)}`);
  }
  assert.ok(world.wuxiaWonders?.peachBlossom, '桃花岛场景控制器应存在');
  assert.ok(world.wuxiaWonders?.yanziwu, '燕子坞参合庄场景控制器应存在');
  assert.ok(world.wuxiaWonders?.mistyForest, '苍云迷踪密林场景控制器应存在');
});

test('三大城池与八座市镇市井烟火全面繁荣：云朔坐标精准对齐，车马、酒旗与白鸽齐备', () => {
  const stats = world.livingWorld?.stats;
  assert.ok(stats);
  assert.ok(stats.urbanCrowds >= 1500, `城池市井总人数应 >= 1500，实际为 ${stats.urbanCrowds}`);
  assert.ok(stats.urbanCarriages >= 30, `城池彩棚马车应 >= 30，实际为 ${stats.urbanCarriages}`);
  assert.ok(stats.urbanRiders >= 35, `城池执缰骑士应 >= 35，实际为 ${stats.urbanRiders}`);
  assert.ok(stats.urbanBanners >= 150, `迎风旌旗酒幌应 >= 150，实际为 ${stats.urbanBanners}`);
  assert.ok(stats.urbanPigeons >= 90, `盘旋白鸽群应 >= 90，实际为 ${stats.urbanPigeons}`);
});

test('十二时辰昼夜系统：五档时辰平滑切换，入夜繁星明月、万家灯火与祈福孔明灯齐亮，且拍照模式互不冲突', () => {
  const mockRenderer = { toneMappingExposure: 1.0 };
  const sun = new THREE.DirectionalLight(0xfff1d2, 2.25);
  const hemisphere = new THREE.HemisphereLight(0xdce8dc, 0x716748, 0.9);
  const skyUniforms = {
    uSkyHorizon: { value: new THREE.Color(0xdfd6bc) },
    uSkyMid: { value: new THREE.Color(0xa6c5be) },
    uSkyZenith: { value: new THREE.Color(0x6e9ca8) },
    uSunGlowTint: { value: new THREE.Color(0xfff4d6) },
    uAtmosScatterScale: { value: 1.0 },
  };
  let lastLighting = null;
  const mockRendering = {
    sun,
    hemisphere,
    skyUniforms,
    setCelestialLighting(cfg) {
      lastLighting = cfg;
    },
  };

  const dn = createDayNightSystem({
    scene,
    renderer: mockRenderer,
    rendering: mockRendering,
    world,
  });

  assert.equal(DAY_NIGHT_PHASES.length, 5);
  assert.equal(dn.getState().phase, 'morning');
  assert.ok(dn.getState().nightFactor < 0.05);

  // 切换至「亥子星夜」
  const nightState = dn.setPhase('night');
  assert.equal(nightState.phase, 'night');
  assert.ok(nightState.nightFactor > 0.90);
  assert.ok(lastLighting, 'setCelestialLighting 应当被调用');

  assert.ok(dn.starPoints?.visible, '夜间银河星穹应当可见');
  assert.ok(dn.moonGroup?.visible, '夜间皎洁明月应当可见');
  assert.ok(dn.skyLanternMesh?.visible, '夜间城池祈福孔明灯应当升空可见');

  // 拍照模式下昼夜更新绝不覆盖取景滤镜雾色
  scene.fog.color.setHex(0x123456);
  dn.update(2.0, [178, 38, 886], { photoMode: true });
  assert.equal(scene.fog.color.getHex(), 0x123456);

  // 恢复辰巳晴翠白昼，星月孔明灯自动隐去
  const backMorning = dn.setPhase('morning');
  assert.ok(backMorning.nightFactor < 0.05);
  assert.equal(dn.starPoints.visible, false);
  assert.equal(dn.skyLanternMesh.visible, false);
});

test('因地制宜有机农田：彻底告别死板棋盘格，随地形等高线与水岸呈不规则自然多边形拼镶且面积错落有致', () => {
  const { farmlandsAndSuburbs } = world.landscape;
  assert.ok(farmlandsAndSuburbs.plotCount >= 55);

  const areas = [];
  const landforms = new Set();
  let nonOrthogonalPlots = 0;

  for (const plot of farmlandsAndSuburbs.plots) {
    assert.ok(Array.isArray(plot.corners) && plot.corners.length === 4, '每块农田均应记录四隅有机顶点');
    assert.ok(Number.isFinite(plot.area) && plot.area > 40, `农田面积应合理有效: ${plot.area}`);
    areas.push(plot.area);
    if (plot.landform) landforms.add(plot.landform);

    // 检验四边非等长正交矩形（至少对边长度差或邻边夹角偏离 90°，体现随山就水不规则形态）
    const [c0, c1, c2, c3] = plot.corners;
    const e0 = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]);
    const e1 = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]);
    const e2 = Math.hypot(c3[0] - c2[0], c3[1] - c2[1]);
    const e3 = Math.hypot(c0[0] - c3[0], c0[1] - c3[1]);
    const cosCorner = Math.abs(((c1[0] - c0[0]) * (c3[0] - c0[0]) + (c1[1] - c0[1]) * (c3[1] - c0[1])) / Math.max(1e-6, e0 * e3));
    if (Math.abs(e0 - e2) > 0.35 || Math.abs(e1 - e3) > 0.35 || cosCorner > 0.04) {
      nonOrthogonalPlots++;
    }
  }

  const minArea = Math.min(...areas);
  const maxArea = Math.max(...areas);
  assert.ok(maxArea / minArea > 1.55, `因地制宜农田大小应显著错落 (max/min=${(maxArea / minArea).toFixed(2)})`);
  assert.ok(nonOrthogonalPlots >= Math.floor(farmlandsAndSuburbs.plots.length * 0.80), `至少 80% 农田应呈不规则随势斜切/曲折形态 (${nonOrthogonalPlots}/${farmlandsAndSuburbs.plots.length})`);
  assert.ok(landforms.size >= 2, `农田应自适应多种地貌 (${[...landforms].join(', ')})`);
});

test('三大城池与石铺市镇严禁散养鸡鸭鹅牛羊：城内河街仅游弋红白锦鲤，乡野村落保有充沛农家禽畜', () => {
  const lw = world.livingWorld;
  assert.ok(lw?.animalBuckets && typeof lw.isInsideUrbanCityZone === 'function');

  const ruralOnly = ['chicken', 'goose', 'mallard', 'buffalo', 'goat'];
  for (const sp of ruralOnly) {
    const list = lw.animalBuckets[sp] ?? [];
    for (const item of list) {
      const x = item.mode === 'static' ? item.x : item.cx;
      const z = item.mode === 'static' ? item.z : item.cz;
      assert.equal(
        lw.isInsideUrbanCityZone(x, z),
        false,
        `城池核心区内不应出现散养禽畜 ${sp} @ (${x.toFixed(1)}, ${z.toFixed(1)})`,
      );
    }
  }

  // 锦溪水城与清溪穿城河内必有清雅红白锦鲤群游弋
  const urbanKoi = (lw.animalBuckets.koi ?? []).filter(item => lw.isInsideUrbanCityZone(item.cx ?? item.x, item.cz ?? item.z));
  assert.ok(urbanKoi.length >= 40, `城池运河内应游弋充足红白锦鲤 (>=40)，实际为 ${urbanKoi.length}`);
  assert.ok(lw.stats.speciesCounts.chicken >= 250, `乡野村落散养鸡群仍应充沛 (>=250)，实际为 ${lw.stats.speciesCounts.chicken}`);
});

test('全卷宋式桥梁具备丰富形制材质与逼真桥腹构造（敞肩石拱、汴水虹桥、白麻三折石梁、伸臂木拱、烟雨廊桥、宝带桥亭、青竹栈桥）', () => {
  const { countyTown, waterCity, distantBridges, scroll } = world.landscape;

  // 1) 清溪县城涵盖至少 4 种截然不同的宋代桥梁形制
  const qingxiStyles = new Set(countyTown.bridgeSpans.map(b => b.style).filter(Boolean));
  assert.ok(
    qingxiStyles.size >= 4,
    `清溪县城桥梁形制应 >= 4 种，实际: ${[...qingxiStyles].join(', ')}`,
  );

  // 2) 锦溪水城 27 座古桥涵盖全部 4 种江南材质形制（青石月洞、粉墙重檐廊桥、苏式白麻三折石梁、乌木朱栏伸臂木拱）
  const jinxiStyles = new Set(waterCity.bridges.map(b => b.style).filter(Boolean));
  assert.equal(
    jinxiStyles.size,
    4,
    `锦溪水城应齐聚 4 种江南古桥形制，实际: ${[...jinxiStyles].join(', ')}`,
  );

  // 3) 跨湖远岸大桥升级为多孔连拱棱形分水尖 + 桥心观澜重檐亭
  assert.equal(distantBridges[0]?.bridgeStyle, 'baodai-multi-arch-pavilion');

  // 4) 全卷山溪村落桥梁涵盖石拱、青竹原木、廊桥、虹桥长桥等多种形制
  const scrollStyles = new Set(
    scroll.placedSites
      .filter(s => s.kind === 'bridge' || s.kind === 'long-bridge')
      .map(s => s.bridgeArchetype)
      .filter(Boolean),
  );
  assert.ok(scrollStyles.size >= 3, `主卷山野水乡桥梁应包含 >= 3 种地域形制，实际: ${[...scrollStyles].join(', ')}`);
});

test('翠嶂潜龙渊深藏四面崇山峻岭之中：北南东西四向皆耸立百米高山，中央保留潜龙幽潭深水', () => {
  const { groundAt } = world.landscape;
  assert.ok(
    groundAt(5380, -1555) < -0.20,
    '潜龙渊中心必须保持高山深潭水面',
  );

  const maxElevAlongRay = (dx, dz) => {
    let peak = -Infinity;
    for (let d = 140; d <= 520; d += 15) {
      peak = Math.max(peak, groundAt(5380 + dx * d, -1555 + dz * d));
    }
    return peak;
  };
  const northPeak = maxElevAlongRay(0, -1);
  const southPeak = maxElevAlongRay(0, 1);
  const westPeak = maxElevAlongRay(-1, 0);
  const eastPeak = maxElevAlongRay(1, 0);

  assert.ok(northPeak > 150, `龙谷北侧应有崇山屏障 (>150m)，实际 ${northPeak.toFixed(1)}m`);
  assert.ok(southPeak > 130, `龙谷南侧应有锁谷群山合围 (>130m)，绝不敞露海面，实际 ${southPeak.toFixed(1)}m`);
  assert.ok(westPeak > 140, `龙谷西侧应有千仞山壁 (>140m)，实际 ${westPeak.toFixed(1)}m`);
  assert.ok(eastPeak > 135, `龙谷东侧应有千仞山壁 (>135m)，实际 ${eastPeak.toFixed(1)}m`);
});

test('大面积水田普遍配备纵横水道沟渠、圆润覆草泥埂与江岸筒车/陂塘提水设施，且无房屋压田、筒车可转动、引水槽不横穿水面、绿植灌木不风飘穿墙', () => {
  const { groundAt, buildings } = world.landscape;
  const stats = groundAt.paddyBeltStats ?? [];
  const paddyBeltCount = stats.length;
  const bundMeshCount = stats.filter(s => s.hasBunds).length;
  const multiPlotBelts = stats.filter(s => s.builtPlots >= 2);
  const canalMeshCount = multiPlotBelts.filter(s => s.hasCanals).length;
  const scoopWheelCount = stats.filter(s => s.hasScoopWheel).length;

  assert.ok(paddyBeltCount >= 12, `全卷应有充足连片水田带 (>=12)，实际 ${paddyBeltCount}`);
  assert.equal(bundMeshCount, paddyBeltCount, '每片水田带均须生成圆润覆草泥埂网格');
  assert.ok(
    canalMeshCount >= Math.floor(multiPlotBelts.length * 0.90),
    `大面积水田应普遍配备水道沟渠 (>=90%)，实际 ${canalMeshCount}/${multiPlotBelts.length}`,
  );
  assert.ok(scoopWheelCount >= 3, `临河水田带应架设竹筒水车自大河取水入渠 (>=3)，实际 ${scoopWheelCount}`);

  // 1) 严格零房屋/庭院落入水田
  let bldInPaddy = 0;
  for (const b of buildings) {
    const bx = b?.group?.position?.x;
    const bz = b?.group?.position?.z;
    if (!Number.isFinite(bx) || !Number.isFinite(bz)) continue;
    const pts = [[bx, bz], ...(b.footprint || []), ...(b.courtyardFootprint || [])];
    if (pts.some(([px, pz]) => groundAt.isInPaddy(px, pz, 0))) bldInPaddy++;
  }
  assert.equal(bldInPaddy, 0, `全卷严禁任何房屋或庭院角点落入水田，实际 ${bldInPaddy}`);

  // 2) 江岸大筒车均装配独立旋转轮盘与 YXZ 斜向流槽，且随 world.update() 真实转动
  const scoopWheels = groundAt.scoopWaterwheels ?? [];
  assert.ok(scoopWheels.length >= 3, `scoopWaterwheels 应包含所有临河筒车 (>=3)，实际 ${scoopWheels.length}`);
  for (const {route,radius,head} of scoopWheels) {
    assert.ok(route.length>=3 && radius*1.81-.09>head+.3, '筒车须能越过接水木槽');
    for (let j=1;j<route.length;j++) {
      const a=route[j-1], b=route[j];
      assert.ok(a.y>b.y,'木槽必须顺坡落水');
      for(let k=0;k<=10;k++) {
        const t=k/10, x=a.x+(b.x-a.x)*t, z=a.z+(b.z-a.z)*t;
        assert.ok(!reservedDryLand(x,z), '木槽不得穿过后建的院墙');
        assert.ok(a.y+(b.y-a.y)*t-groundAt(x,z)>.16,'木槽底板入土');
      }
    }
  }
  const w0 = scoopWheels[0];
  const prevRot = w0.spinner.rotation.x;
  world.update(0.5, 1.0, { player: { position: [w0.x, 2, w0.z] } });
  assert.notEqual(w0.spinner.rotation.x, prevRot, '临河大筒车应在 world.update() 中持续旋转');

  scene.traverse(obj => {
    if (obj.name !== 'river-irrigation-waterwheel') return;
    let hasSpinner = false;
    let chuteBad = false;
    obj.traverse(ch => {
      if (ch.name === 'river-scoop-wheel-spinner') hasSpinner = true;
      if (ch.material?.name === 'waterwheel-flow-chute') {
        if (ch.parent?.rotation?.order !== 'YXZ') chuteBad = true;
      }
    });
    assert.ok(hasSpinner, '每座临河筒车均须具备独立可旋轮体 river-scoop-wheel-spinner');
    assert.equal(chuteBad, false, '每条引水木枧流槽均须采用 YXZ 欧拉序并斜向下注接水石池');
  });

  // 3) 静态合批灌木（mats.foliage）绝不可绑定 positionNode 风摆，以免世界坐标合批后整株飘移穿墙
  assert.equal(world.mats.foliage.positionNode ?? null, null, '静态公用 mats.foliage 禁止绑定世界风摆 positionNode');
});

test('夜晚灯光物理合理性：远山不泛金光白雾、主角暗处补光收敛、贴地暖光严格位于实体灯笼正下方干燥陆面', () => {
  const dn = createDayNightSystem({
    scene,
    renderer: { toneMappingExposure: 1, getPixelRatio: () => 1 },
    rendering: { sun: { intensity: 1 }, hemisphere: { intensity: 0.5 }, setCelestialLighting() {} },
    world,
  });

  dn.setPhase('night');
  assert.ok(SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor.value > 0.90, '夜间山体着色器 uNightFactor 应接近 1 以关闭日照泥金并暗化烟岚');
  assert.ok(SONG_MOUNTAIN_LIGHT_UNIFORMS.uMistColor.value.r < 0.08, '夜间山腰烟岚应随夜色幽暗沉淀，绝不泛白发光');
  assert.ok(world.heroFill.intensity <= 0.06, `夜间主角无灯处随身补光应大幅收敛 (<=0.06)，实际 ${world.heroFill.intensity}`);

  const { groundAt, waterCity, countyTown, northernFrontier } = world.landscape;
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  assert.ok(dn.lanternPoolMesh.count > 10, '城池与市镇实体灯笼下方应生成贴地柔光暖池');
  for (let i = 0; i < dn.lanternPoolMesh.count; i++) {
    dn.lanternPoolMesh.getMatrixAt(i, mat4);
    pos.setFromMatrixPosition(mat4);
    const walkY = Math.max(
      groundAt(pos.x, pos.z),
      waterCity?.cityWalkHeightAt?.(pos.x, pos.z) ?? -99,
      countyTown?.bridgeDeckYAt?.(pos.x, pos.z) ?? -99,
      northernFrontier?.walkSurfaceYAt?.(pos.x, pos.z) ?? -99,
    );
    assert.ok(walkY >= 0.45, `灯笼暖光池严禁浮于空江水面: (${pos.x.toFixed(1)}, ${pos.z.toFixed(1)}) walkY=${walkY.toFixed(2)}`);
  }
  dn.setPhase('morning');
});

test('3D 仙侠斗笠剑仙主角造型：青竹细篾斗笠、白玉莲台笠顶、丝缎墨发瀑与飞仙仙袍零 NaN 且完整支持克隆与境界剑光', () => {
  const player = world.player;
  const hero = player?.userData?.hero;
  assert.ok(hero, '主角必须挂载 userData.hero');
  assert.ok(hero.materials.silver?.isMeshStandardMaterial);
  assert.ok(hero.materials.silverShade?.isMeshStandardMaterial);
  assert.ok(hero.materials.edge?.isMeshStandardMaterial);
  assert.ok(hero.materials.bambooWeave, '应具备人字斜纹青竹斗笠编织材质');
  const hat = player.getObjectByName('immortal-bamboo-hat');
  assert.ok(hat, '主角应佩戴青竹细篾剑仙斗笠以遮眉隐目展现侠客风范');
  assert.ok(hat.children.length >= 20, '斗笠应包含细篾曲面、放射竹骨、藤箍与颌下青玉珠扣');
  assert.ok(player.getObjectByName('white-jade-immortal-crown'), '斗笠之巅应具备白玉鎏金莲台笠顶');
  assert.ok(player.getObjectByName('immortal-hair-cascade-joint'), '应具备丝缎墨发长瀑关节');
  assert.ok(player.getObjectByName('immortal-flowing-robes-lower'), '应具备修长燕尾开衩仙袍长裾');

  let nanVerts = 0;
  player.traverse(obj => {
    const arr = obj.geometry?.attributes?.position?.array;
    if (!arr) return;
    for (let i = 0; i < arr.length; i++) {
      if (!Number.isFinite(arr[i])) nanVerts++;
    }
  });
  assert.equal(nanVerts, 0, '主角斗笠、仙衣与灵剑网格严禁存在 NaN 顶点');

  const cloned = player.clone(true);
  assert.ok(cloned, '主角模型必须支持完整深克隆');
});

test('空中传送阵与仙宝奇遇取景圈全面升级为无石柱流光太极八卦与半透明金色雾气（零金镯子 TorusGeometry）', () => {
  const testScene = new THREE.Scene();
  const formations = createTeleportFormations({ scene: testScene, groundAt: () => 2 });
  assert.equal(formations.nodes.length, TELEPORT_FORMATION_SPECS.length);

  let torusCount = 0;
  let wheelCount = 0;
  formations.root.traverse(obj => {
    if (obj.name === 'taiji-bagua-aerial-wheel') wheelCount++;
    if (obj.isMesh && obj.geometry?.type === 'TorusGeometry') torusCount++;
  });
  assert.equal(wheelCount, TELEPORT_FORMATION_SPECS.length, '每座传送阵均须具备凌空竖立太极八卦流光主阵轮');
  assert.equal(torusCount, 0, '空中传送阵严禁残留任何石柱或实心金属圆环');

  const seals = createSeekSeals({
    scene: testScene,
    sites: [{ kind: 'village', scrollX: 4000, x: 100, z: 100 }],
    anchors: [{ x: 0, z: 0 }],
    groundAt: () => 2,
  });
  const viewpoints = createViewpoints({ scene: testScene });
  const encounters = createEncounters({
    scene: testScene,
    world: { player: { position: [0, 25, 0], yaw: 0 } },
    ui: { toast() {} },
    sim: { refillEnergy() {}, state: { player: { position: [0, 25, 0], yaw: 0 } } },
    progression: { add() {} },
    groundAt: () => -0.6,
    bounds: { max: [9600, 700, 1700] },
  });
  encounters.spawn('orb');

  let bangleCount = 0;
  for (const grp of [seals.group, viewpoints.group, encounters.group]) {
    grp.traverse(obj => {
      if (obj.isMesh && (obj.geometry?.type === 'TorusGeometry' || obj.geometry?.type === 'RingGeometry')) {
        bangleCount++;
      }
    });
  }
  assert.equal(bangleCount, 0, '寻胜宝物、奇遇灵光仙门与取景点严禁残留生硬实心金镯子 TorusGeometry / RingGeometry');
});

test('丹枫赤龙谷独立秘境副本：1:1 原生复刻开源《赤龍 · Crimson Loong》且与 20km 主卷渲染彻底解耦防卡死', () => {
  const loongSpec = TELEPORT_FORMATION_SPECS.find(s => s.id === 'crimsonLoong');
  assert.ok(loongSpec, 'TELEPORT_FORMATION_SPECS 应包含 crimsonLoong');
  assert.equal(loongSpec.tier, '独立秘境副本', '丹枫赤龙谷阵枢应标识为独立秘境副本');

  const realmHtmlPath = fileURLToPath(new URL('../public/crimson-loong-realm.html', import.meta.url));
  assert.ok(fs.existsSync(realmHtmlPath), 'public/crimson-loong-realm.html 独立秘境副本入口必须存在');
  const html = fs.readFileSync(realmHtmlPath, 'utf8');
  assert.ok(html.length > 1_500_000, '独立秘境副本应内联完整原版 Three 渲染管线与全部赤龍开源模块');
  assert.ok(html.includes('exit-crimson-loong-realm'), '独立秘境副本必须具备破空出谷消息回传桥');
  assert.ok(html.includes('compileAsync'), '独立秘境副本必须启用异步着色器预热以消除首帧卡顿');

  const mainJsPath = fileURLToPath(new URL('../src/main.js', import.meta.url));
  const mainJs = fs.readFileSync(mainJsPath, 'utf8');
  assert.ok(!mainJs.includes('crimson-loong-engine.js'), '主卷 main.js 必须彻底移除高开销内联引擎以杜绝双世界抢显存卡死');
  assert.ok(mainJs.includes('enterCrimsonLoongRealm'), '主卷 main.js 必须接入独立秘境副本切换控制');
});

test('全卷零未定义默认纯白材质，且云朔海港三座木栈桥经凹口青石踏跺石阶平顺衔接 5m 石驳岸', () => {
  let defaultWhiteCount = 0;
  scene.traverse(obj => {
    if (!obj.isMesh && !obj.isInstancedMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (
        !m ||
        (m.type === 'MeshBasicMaterial' &&
          m.color?.getHex() === 0xffffff &&
          !m.map &&
          !m.alphaMap &&
          m.opacity === 1 &&
          !m.transparent &&
          !m.vertexColors)
      ) {
        defaultWhiteCount++;
      }
    }
  });
  assert.equal(defaultWhiteCount, 0, '全卷崇楼屋顶、城墙女墙、廊桥勾栏与茶园严禁出现未定义材质回退的纯白 MeshBasicMaterial');

  const walkYAt = world.northernFrontier?.walkSurfaceYAt ?? world.landscape?.northernFrontier?.walkSurfaceYAt;
  assert.equal(typeof walkYAt, 'function', '云朔山城应暴露 walkSurfaceYAt 行走高度查询');
  const cx = -2640;
  for (const pierX of [cx - 30, cx, cx + 30]) {
    const yPlaza = walkYAt(pierX, -1446.2);
    const yMidStair = walkYAt(pierX, -1439.5);
    const yPierDeck = walkYAt(pierX, -1425.0);
    assert.ok(yPlaza >= 4.7, `栈桥 x=${pierX} 岸上台坪应高于 4.7m，实际 ${yPlaza.toFixed(2)}m`);
    assert.ok(
      yMidStair < yPlaza - 0.5 && yMidStair > yPierDeck + 0.5,
      `栈桥 x=${pierX} 凹口踏跺中段高度应平滑过渡，实际 plaza=${yPlaza.toFixed(2)}, mid=${yMidStair.toFixed(2)}, pier=${yPierDeck.toFixed(2)}`,
    );
    assert.ok(Math.abs(yPierDeck - 1.79) < 0.16, `栈桥 x=${pierX} 栈道桥面高度应约为 1.79m，实际 ${yPierDeck.toFixed(2)}m`);
  }
});

test('画卷深度完善：宋式石板纹铺装、江南拂水垂柳、白鹿松风书院、望海航标石塔渔澳与图鉴/取景全打通', () => {
  const groundAt = world.landscape.groundAt;

  // 1) 程序化宋式青石板与北方花岗条石纹贴图（即使在 textures: false 下亦可用 DataTexture）
  const wallMats = getSongCityWallMaterials();
  assert.ok(wallMats.jiangnanBluestonePave?.map, '江南青石板铺装材质必须具备程序化分缝贴图');
  assert.ok(wallMats.northFlagstonePave?.map, '北方花岗条石铺装材质必须具备程序化分缝贴图');

  // 2) 江南拂水垂柳批量实例化系统（仅 2 个 InstancedMesh 覆盖湖岸水巷）
  const willowTrunks = scene.getObjectByName('jiangnan-weeping-willow-trunks');
  const willowFronds = scene.getObjectByName('jiangnan-weeping-willow-fronds');
  assert.ok(willowTrunks?.isInstancedMesh, '全卷水岸应存在垂柳树干 InstancedMesh');
  assert.ok(willowFronds?.isInstancedMesh, '全卷水岸应存在垂柳柔丝枝帘 InstancedMesh');
  assert.equal(willowTrunks, planting.trunkInst);
  assert.equal(willowFronds, planting.frondInst);
  const planted = plantedStems.length / 16;
  assert.ok(planted >= 60, `垂柳植栽数量应 >= 60 株，实际 ${planted}`);
  assert.equal(planted, planting.count);
  assert.deepEqual(plantedStems, plantedFronds, '全卷每株树干与垂丝必须同位、同向、同缩放');
  assert.equal(willowTrunks.count, willowFronds.count, '垂柳树干与柳丝帘实例数应严格一致');

  // 3) 北宋山林讲学圣地 · 白鹿松风书院 (1320, 952)
  assert.ok(groundAt(1320, 952) > 5.0, `白鹿松风书院山麓台坪海拔应高于 5m，实际 ${groundAt(1320, 952).toFixed(2)}m`);
  assert.ok(world.wuxiaWonders?.bailuAcademy, '白鹿松风书院控制器应存在');
  const walkY = world.wuxiaWonders.walkSurfaceYAt(1320, 952 + 12);
  assert.ok(walkY >= groundAt(1320, 952 + 12) - 0.5, '白鹿书院泮池状元桥面行走高度查询应正常');

  // 4) 海丝航标奇观 · 望海航标石塔 (7932, 844) 与临海晒网渔澳 (7886, 790) + 入海木栈埠系泊真水渔舟
  assert.ok(groundAt(7932, 844) > 4.0, `望海航标石塔海岬基座应高于海面 4m，实际 ${groundAt(7932, 844).toFixed(2)}m`);
  assert.ok(groundAt(7886, 790) > 0.8, `海门晒网渔澳沙坪应高于水面，实际 ${groundAt(7886, 790).toFixed(2)}m`);
  assert.ok(groundAt(7886, 756) < -0.20, `海门渔澳木栈渔埠外端 (7886, 756) 必须伸入真实水域 (< -0.20m)，实际 ${groundAt(7886, 756).toFixed(2)}m`);
  const coveBoats = world.boats.filter(b => Math.hypot(b.position.x - 7886, b.position.z - 760) < 28);
  assert.ok(coveBoats.length >= 2, `海门晒网渔澳木栈埠旁应至少系泊 2 艘宋式渔舟，实际 ${coveBoats.length} 艘`);
  assert.ok(world.wuxiaWonders?.haimenBeacon, '望海航标石塔与晒网渔澳控制器应存在');
  world.wuxiaWonders.haimenBeacon.update(0.1, 1.5);
  world.wuxiaWonders.update(0.1, 1.6);

  // 5) 探索系统打通：地图 LANDMARKS、22 处取景胜迹与长卷图鉴解锁
  assert.ok(LANDMARKS.some(l => l.id === 'bailuAcademy'), 'LANDMARKS 应包含白鹿松风书院');
  assert.ok(LANDMARKS.some(l => l.id === 'haimenLighthouse'), 'LANDMARKS 应包含望海航标石塔');

  const vpSystem = createViewpoints({
    scene: new THREE.Scene(),
    landmarks: LANDMARKS,
    groundAt,
  });
  assert.ok(vpSystem.items.length >= 20, `精选取景胜迹数量应 >= 20 处，实际 ${vpSystem.items.length}`);

  const allSites = [
    ...(world.landscape.scroll?.placedSites ?? []),
    ...(world.landscape.riverLandmarkSites ?? []),
  ];
  const unlockedLabels = [];
  const codex = createCodex({
    sites: allSites,
    storageKey: 'test-codex-polish',
    radius: 65,
    onUnlock: entry => unlockedLabels.push(entry.label),
  });
  codex.update([1320, 25, 952]);
  codex.update([7932, 25, 844]);
  assert.ok(
    unlockedLabels.some(l => l.includes('白鹿松风书院')),
    `飞越白鹿松风书院应解锁对应图鉴词条，实际解锁: ${unlockedLabels.join(', ')}`,
  );
  assert.ok(
    unlockedLabels.some(l => l.includes('望海航标石塔')),
    `飞越望海航标石塔应解锁对应图鉴词条，实际解锁: ${unlockedLabels.join(', ')}`,
  );
});

test('三大升级专项验证：老中幼密集桃海与宏阔内湖三级大书院、全卷繁体右起横匾招牌、全城零半截入地人物', () => {
  const groundAt = world.landscape.groundAt;

  // 1) 东邪桃花岛：336m×236m 大岛 + 1,150+ 株老·中·青·幼多代密集桃海
  const pb = world.wuxiaWonders?.peachBlossom;
  assert.ok(pb && pb.totalTrees >= 1150, `桃花岛桃树总量应 >= 1150 株，实际 ${pb?.totalTrees}`);
  assert.ok(pb.ageCounts?.ancient >= 110, `千年虬干老桃应 >= 110 株，实际 ${pb.ageCounts?.ancient}`);
  assert.ok(pb.ageCounts?.prime >= 550, `盛年与青壮绯桃应 >= 550 株，实际 ${pb.ageCounts?.prime}`);
  assert.ok(pb.ageCounts?.young >= 160, `稚龄幼桃苗应 >= 160 株，实际 ${pb.ageCounts?.young}`);

  // 2) 白鹿松风书院：108m × 136m 依山三级礼制台地（北前庭 < 中院 < 后山尊经高阁）+ 燕子坞万顷荷荡 + 苍云密林古樟
  const acad = world.wuxiaWonders?.bailuAcademy;
  assert.equal(acad?.width, 108, '白鹿松风书院面阔应扩建至 108m 三路规制');
  assert.equal(acad?.depth, 136, '白鹿松风书院进深应扩建至 136m 三进台地');
  assert.ok(
    groundAt(1320, 900) + 0.8 < groundAt(1320, 952) && groundAt(1320, 952) + 1.0 < groundAt(1320, 1004),
    `白鹿松风书院地形必须呈北低南高三级礼制台地，实际 ${groundAt(1320, 900).toFixed(2)} -> ${groundAt(1320, 952).toFixed(2)} -> ${groundAt(1320, 1004).toFixed(2)}`,
  );
  assert.ok((world.wuxiaWonders?.yanziwu?.lotusCount ?? 0) >= 400, `燕子坞万顷荷荡莲叶应 >= 400 株，实际 ${world.wuxiaWonders?.yanziwu?.lotusCount}`);
  assert.ok((world.wuxiaWonders?.mistyForest?.camphorCount ?? 0) >= 350, `苍云密林多龄级古樟应 >= 350 株，实际 ${world.wuxiaWonders?.mistyForest?.camphorCount}`);

  // 3) 繁体中文 + 横匾自右向左书写像素级验证（以「酒樓」横匾为例，右侧像素块应等于单字「酒」，左侧应等于单字「樓」）
  const lmMats = getSongCityLandmarkMaterials();
  assert.ok(Array.isArray(lmMats.plaqueWine) && lmMats.plaqueWine.length === 6, '横匾材质应为 6 面盒体材质数组（四周深木框、前后书法匾心）');
  const texPair = createSongPlaqueTexture({ glyphs: ['wine', 'tower'], vertical: false });
  const texWineOnly = createSongPlaqueTexture({ glyphs: ['wine', 'wine'], vertical: false });
  const texTowerOnly = createSongPlaqueTexture({ glyphs: ['tower', 'tower'], vertical: false });
  const w = texPair.image.width, h = texPair.image.height;
  let leftDiffTower = 0, rightDiffWine = 0;
  for (let y = 8; y < h - 8; y++) {
    for (let x = 8; x < Math.floor(w * 0.45); x++) {
      const idx = (y * w + x) * 4;
      leftDiffTower += Math.abs(texPair.image.data[idx] - texTowerOnly.image.data[idx]);
    }
    for (let x = Math.ceil(w * 0.55); x < w - 8; x++) {
      const idx = (y * w + x) * 4;
      rightDiffWine += Math.abs(texPair.image.data[idx] - texWineOnly.image.data[idx]);
    }
  }
  assert.equal(leftDiffTower, 0, '横匾「酒樓」左半侧必须严格绘制繁体「樓」字（自右向左读）');
  assert.equal(rightDiffWine, 0, '横匾「酒樓」右半侧必须严格绘制繁体「酒」字（自右向左读）');

  const realmHtmlPath = fileURLToPath(new URL('../public/crimson-loong-realm.html', import.meta.url));
  const realmHtml = fs.readFileSync(realmHtmlPath, 'utf8');
  assert.ok(realmHtml.includes("fillText('赤', w * 0.72") && realmHtml.includes("fillText('龍', w * 0.28"), '赤龙秘境山门大匾「赤龍」亦须繁体且自右向左排布');

  // 4) 全卷人物与巡防兵卒零半截入地验证（推进模拟帧后，校验巡逻兵与奇景动态人物世界坐标高度均不低于脚下地面）
  world.update?.(0.16, 1.0, [178, 25, 886]);
  const checkGroupFiguresAboveGround = (grp, label) => {
    if (!grp) return 0;
    grp.updateMatrixWorld(true);
    let checked = 0;
    const wp = new THREE.Vector3();
    for (const child of grp.children) {
      if (!child.isGroup) continue;
      child.getWorldPosition(wp);
      // 仅检查陆上人物/动物（排除江海船只）
      const gy = groundAt(wp.x, wp.z);
      if (gy < 0.35) continue;
      checked++;
      assert.ok(
        wp.y >= gy - 0.18,
        `${label} 严禁出现半截陷入地面的角色: (${wp.x.toFixed(1)}, ${wp.z.toFixed(1)}) worldY=${wp.y.toFixed(2)} < groundY=${gy.toFixed(2)}`,
      );
    }
    return checked;
  };
  const checkedWuxia = checkGroupFiguresAboveGround(world.wuxiaWonders?.dynamicGroup, '武侠奇景与大营书院人物');
  const checkedWaterPatrol = checkGroupFiguresAboveGround(world.waterCity?.patrols?.group, '锦溪巡城兵卒');
  const checkedCountyPatrol = checkGroupFiguresAboveGround(world.countyTown?.patrols?.group, '清溪巡城兵卒');
  const checkedFrontierPatrol = (world.northernFrontier?.patrols ?? []).reduce(
    (sum, p) => sum + checkGroupFiguresAboveGround(p?.group, '云朔山城巡防兵卒'),
    0,
  );
  let checkedUrbanCrowd = 0;
  const instMat = new THREE.Matrix4();
  const instPos = new THREE.Vector3();
  world.livingWorld?.root?.traverse(obj => {
    if (!obj.isInstancedMesh || !obj.name.startsWith('song-urban-crowd-')) return;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, instMat);
      instPos.setFromMatrixPosition(instMat);
      const gy = groundAt(instPos.x, instPos.z);
      if (gy < 0.25) {
        assert.ok(
          instPos.y >= 1.8,
          `市井人群 (${obj.name}#${i}) 严禁在河湖水中行走: (${instPos.x.toFixed(1)}, ${instPos.z.toFixed(1)}) worldY=${instPos.y.toFixed(2)} groundY=${gy.toFixed(2)}`,
        );
        continue;
      }
      checkedUrbanCrowd++;
      assert.ok(
        instPos.y >= gy - 0.08,
        `市井人群 (${obj.name}#${i}) 严禁半截陷入地面: (${instPos.x.toFixed(1)}, ${instPos.z.toFixed(1)}) worldY=${instPos.y.toFixed(2)} < groundY=${gy.toFixed(2)}`,
      );
    }
  });
  assert.ok(checkedWuxia >= 90, `应校验至少 90 名大营/书院/奇景动态角色高度，实际校验 ${checkedWuxia} 名`);
  assert.ok(checkedUrbanCrowd >= 400, `应校验至少 400 名全卷城池市镇市井人物高度，实际校验 ${checkedUrbanCrowd} 名`);
  assert.ok(
    checkedWaterPatrol + checkedCountyPatrol + checkedFrontierPatrol >= 20,
    `应校验至少 20 名锦溪/清溪/云朔三城巡防兵卒高度，实际校验 ${checkedWaterPatrol + checkedCountyPatrol + checkedFrontierPatrol} 名`,
  );
});

test('江南垂柳跨区首帧只保留本地植株，转到视野边缘也不会留下悬空柳帘', () => {
  const { trunkInst: stems, frondInst: fronds } = planting;
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .22, 6800);
  let time = 10;
  function visit(x, z, yaw = null) {
    camera.position.set(x, 4, z);
    camera.rotation.y = yaw ?? 0;
    const player = { position: [x, 4, z], speed: 0, yaw: 0 };
    world.update(1 / 60, time += 1 / 60, { player }, yaw === null ? null : camera);
    assert.equal(stems.count, fronds.count);
    assert.equal(stems.visible, stems.count > 0);
    assert.equal(fronds.visible, stems.visible);
    const current = stems.instanceMatrix.array.slice(0, stems.count * 16);
    assert.deepEqual(fronds.instanceMatrix.array.subarray(0, fronds.count * 16), current);
    if (yaw === null) {
      const expected = [];
      for (let i = 0; i < plantedStems.length; i += 16) {
        if ((plantedStems[i + 12] - x) ** 2 + (plantedStems[i + 14] - z) ** 2 <= 245 ** 2) {
          expected.push(...plantedStems.subarray(i, i + 16));
        }
      }
      assert.deepEqual(current, Float32Array.from(expected));
    }
    return stems.count;
  }
  const qingxi = visit(178, 885);
  assert.ok(qingxi > 0 && qingxi < planting.count);
  for (const [x, z, yaw] of [[4360, 1010, 1.35], [3650, 1066, 1.95]]) {
    const near = visit(x, z);
    const inView = visit(x, z, yaw);
    assert.ok(inView > 0 && inView < near);
  }
  assert.equal(visit(10420, 180), 0);
  assert.equal(visit(178, 885), qingxi);
});
