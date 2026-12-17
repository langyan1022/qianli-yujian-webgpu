import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { createImperialBianliangWorld } from '../src/song-imperial-bianliang.js';
import { Simulation, insideCollider } from '../src/simulation.js';
import { createXianxiaTouringController } from '../src/xianxia-touring-modes.js';
import { computeCookingSmokeFactor } from '../src/wind-field.js';
import {
  SONG_METRICS,
  createSongArchPrimitiveBuilder,
  validateBuildingMetrics,
} from '../src/song-metrics.js';
import { sampleWalkableArchitectureY } from '../src/walkable-surfaces.js';
import {landmarkSupport} from './helpers/landmark-support.js';

// ============================================================================
// 玩家体验级「世界不变量红线门禁」(World Experience Invariants Gate)
// 永久固化本次根治的全部 6 条玩家体验红线，任何改动破坏台阶、碰撞、人机尺度、
// 马车通行或炊烟时辰驱动都将第一时间在此测试中拦截！
// ============================================================================

const hitsAny = (colliders, pos, margin = 0.42) => colliders.some(c => insideCollider(pos, c, margin));

// 先独立构建并完整审计主世界（避免两个独立入口共用全局可站立表面注册表时互相清空）
const mainScene = new THREE.Scene();
const mainWorld = createWorld(mainScene, { textures: false });

test('红线 1：SONG_METRICS 建筑尺度真源与「建模即碰撞」旋转 OBB 复合原语校验', () => {
  assert.equal(SONG_METRICS.HERO_HEIGHT_M, 1.78);
  assert.ok(SONG_METRICS.MIN_DOOR_CLEAR_HEIGHT_M >= 2.15);
  assert.ok(SONG_METRICS.MIN_RESIDENTIAL_WALL_HEIGHT_M >= 2.75);
  assert.ok(SONG_METRICS.MAX_STAIR_STEP_ERROR_M <= 0.08);

  const g = new THREE.Group();
  const cols = [];
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const yaw = Math.PI * 0.25; // 45 deg rotated building
  const prim = createSongArchPrimitiveBuilder({ parent: g, colliders: cols, ox: 100, oz: -50, baseY: 2.0, yaw, scale: 1 });
  prim.addSolidWall(8.0, 4.0, 0.5, [0, 2.0, 0], mat);
  prim.addSolidColumn(0.25, 0.25, 4.0, [3.0, 2.0, 2.0], mat);

  assert.equal(g.children.length, 2, '复合原语应同步创建 2 个视觉 Mesh');
  assert.equal(cols.length, 2, '复合原语应同步注册 2 个旋转 OBB 碰撞体');
  assert.equal(cols[0].type, 'obb', '旋转建筑墙体必须生成精确 OBB 而非粗略 AABB');

  // insideCollider(point, collider, margin): 墙心必须 100% 阻挡，法向 2.8m 外空地畅通
  assert.equal(insideCollider([100, 3.2, -50], cols[0], 0.35), true, '旋转实墙中心必须 100% 阻挡');
  assert.equal(insideCollider([100 - 2.0, 3.2, -50 - 2.0], cols[0], 0.35), false, '旋转实墙垂直法向 2.8m 外空地必须畅通');

  assert.equal(validateBuildingMetrics({ name: 'bad-house', category: 'residential', wallHeight: 2.2, doorHeight: 1.72 }).ok, false);
  assert.equal(validateBuildingMetrics({ name: 'good-house', category: 'residential', wallHeight: 2.94, doorHeight: 2.24 }).ok, true);
});

test('红线 2：主世界全卷建筑人机尺度合规、台阶零陷脚与可步入殿堂防穿模审计', () => {
  // (a) 所有带尺度元数据的民居（无论缩放 size 大小）皆须满足人机尺度红线
  let checkedHouses = 0;
  for (const b of mainWorld.landscape.buildings) {
    if (!b.metrics) continue;
    checkedHouses++;
    const res = validateBuildingMetrics({ name: b.group?.name || 'house', ...b.metrics });
    assert.equal(res.ok, true, `民居人机尺度不合规: ${res.violations.join('; ')}`);
  }
  assert.ok(checkedHouses >= 20, `应审计至少 20 座带尺度元数据的民居，实际 ${checkedHouses}`);

  // (b) 县衙与州署正堂及东西堂人机尺度 + 石阶逐级误差 <= 0.08m
  for (const [label, yamen] of [
    ['清溪县衙', mainWorld.countyTown?.yamen],
    ['云朔知州衙', mainWorld.northernFrontier?.yamen],
  ]) {
    assert.ok(yamen?.metrics, `${label} 必须附带尺度元数据`);
    const mainRes = validateBuildingMetrics({ name: `${label}-正堂`, ...yamen.metrics });
    assert.equal(mainRes.ok, true, mainRes.violations.join('; '));
    const sideRes = validateBuildingMetrics({
      name: `${label}-东西堂`,
      category: 'civic',
      wallHeight: yamen.metrics.sideWingWallHeight,
      doorHeight: yamen.metrics.sideWingDoorHeight,
      scale: yamen.metrics.scale,
    });
    assert.equal(sideRes.ok, true, sideRes.violations.join('; '));

    const c = Math.cos(yamen.yaw || 0), s = Math.sin(yamen.yaw || 0);
    const courtyardY = mainWorld.surfaceYAt(yamen.x, yamen.z);
    for (let lz = -1.2; lz >= -2.6; lz -= 0.35) {
      const wx = yamen.x + lz * s * yamen.scale;
      const wz = yamen.z + lz * c * yamen.scale;
      const sy = mainWorld.surfaceYAt(wx, wz);
      const expected = yamen.y + (0.06 + 0.90 * (-1.1 - lz) / 1.6) * yamen.scale;
      const expectedEff = Math.max(expected, courtyardY);
      const err = Math.abs(sy - expectedEff);
      assert.ok(
        err <= SONG_METRICS.MAX_STAIR_STEP_ERROR_M + 0.005,
        `${label} 石阶 (lz=${lz.toFixed(2)}) 陷脚/悬空超限: actual=${sy.toFixed(3)}, expected=${expectedEff.toFixed(3)}, err=${err.toFixed(3)}`,
      );
    }
  }

  // (c) 主世界道观与古刹多进殿堂 + 室内防穿模探针
  const abbeys = mainWorld.mountainSanctuaries?.abbeys || [];
  const temples = mainWorld.mountainSanctuaries?.temples || [];
  assert.ok(abbeys.length >= 6, `主世界道观数量不足: ${abbeys.length}`);
  assert.equal(abbeys.filter(a => a.enterable).length, abbeys.length, '所有主世界道观必须升级为可步入三清宝殿');
  assert.ok(temples.length >= 5, `主世界名山古刹数量不足: ${temples.length}`);

  const mainCols = mainWorld.colliders;
  assert.ok(Array.isArray(mainCols) && mainCols.length > 500, '主世界碰撞盒数组必须完整');

  const qx = mainWorld.countyTown.yamen;
  const qxFloor = qx.y + 0.96 * qx.scale;
  assert.equal(hitsAny(mainCols, [qx.x, qxFloor + 0.9, qx.z - 4.0 * qx.scale], 0.38), false, '清溪县衙敞开大门洞必须畅通');
  assert.equal(hitsAny(mainCols, [qx.x, qxFloor + 0.9, qx.z - 8.45 * qx.scale], 0.42), true, '清溪县衙知县公案必须实心阻挡');
  assert.equal(hitsAny(mainCols, [qx.x + 6.61 * qx.scale, qxFloor + 0.9, qx.z - 7.6 * qx.scale], 0.42), true, '清溪县衙东侧墙必须实心阻挡');
  assert.equal(hitsAny(mainCols, [qx.x - 12.0 * qx.scale, qx.y + 1.5, qx.z - 0.5 * qx.scale], 0.42), true, '清溪县衙「西堂」主体必须实心阻挡');

  const qc = abbeys.find(a => a.id === 'qingcheng-abbey');
  assert.ok(qc && qc.enterable, '青城玄真道宫必须存在且可步入');
  const qcFloor = mainWorld.surfaceYAt(qc.x, qc.z - 5.2);
  assert.equal(hitsAny(mainCols, [qc.x, qcFloor + 0.9, qc.z - 5.0], 0.38), false, '青城道宫三清宝殿门口必须畅通');
  assert.equal(hitsAny(mainCols, [qc.x, qcFloor + 0.9, qc.z - 8.9], 0.42), true, '青城道宫三清供案必须实心阻挡');
  assert.ok(Number.isFinite(qc.backHallFloorY) && qc.backHallFloorY > 0, '名山道宫必须具备后进玉皇宝阁台基');

  // (d) 主世界主角防穿人 + 锦溪水城/云朔山城/村落行人零陷地审计（在汴梁构建重置全局可站立注册表之前独立校验！）
  assert.equal(typeof mainWorld.resolveHeroActorCollision, 'function', '主世界必须暴露 resolveHeroActorCollision 主角防穿人接口');
  const firstVil = mainWorld.villageLife.villagers[0];
  assert.ok(firstVil, '主世界应存在活跃村民');
  const mwSep = mainWorld.resolveHeroActorCollision(firstVil.position.x + 0.1, firstVil.position.y, firstVil.position.z + 0.1, 0.34);
  assert.equal(mwSep.hit, true, '主世界主角贴近村民时必须触发实体防穿人分离');
  assert.ok(Math.hypot(mwSep.x - firstVil.position.x, mwSep.z - firstVil.position.z) >= 0.60, '主世界主角不得穿透村民躯体');
  let mwSunkVillagers = 0;
  for (const v of mainWorld.villageLife.villagers) {
    const sy = mainWorld.surfaceYAt(v.position.x, v.position.z, v.position.y + 1.5);
    if (v.position.y < sy - 0.30) mwSunkVillagers++;
  }
  assert.equal(mwSunkVillagers, 0, `主世界锦溪/云朔/村落行人严禁陷地，发现 ${mwSunkVillagers} 名`);
});

test('红线 3：主世界乡村与市镇炊烟统一受做饭时段与降雨总线驱动', () => {
  assert.equal(computeCookingSmokeFactor(2.0, { kind: 'hearth', rain: 0 }), 0);
  assert.equal(computeCookingSmokeFactor(9.5, { kind: 'hearth', rain: 0 }), 0);
  assert.ok(computeCookingSmokeFactor(7.0, { kind: 'hearth', rain: 0 }) > 0.8);
  assert.ok(computeCookingSmokeFactor(12.2, { kind: 'hearth', rain: 0 }) > 0.8);
  assert.ok(computeCookingSmokeFactor(18.0, { kind: 'hearth', rain: 0 }) > 0.8);
  assert.equal(computeCookingSmokeFactor(21.5, { kind: 'hearth', rain: 0 }), 0);
  assert.ok(computeCookingSmokeFactor(21.0, { kind: 'tavern', rain: 0 }) > 0.5, '东京夜市酒楼食肆 21:00 应有炊烟');
  assert.ok(
    computeCookingSmokeFactor(12.2, { kind: 'hearth', rain: 1.0 }) < computeCookingSmokeFactor(12.2, { kind: 'hearth', rain: 0 }) * 0.5,
    '大雨天炊烟应显著压低',
  );

  const vSmoke = mainScene.getObjectByName('thin-village-cooking-smoke');
  const uSmoke = mainScene.getObjectByName('song-urban-chimney-smoke');
  assert.ok(vSmoke && uSmoke, '主世界乡村与城镇炊烟节点必须存在');

  mainWorld.update(0.016, 12.0, { dayNight: { hour: 9.5, nightFactor: 0 }, weather: { rain: 0 } });
  assert.equal(vSmoke.visible, false, '09:30 非饭点乡村炊烟应关闭');
  assert.equal(uSmoke.visible, false, '09:30 非饭点城镇炊烟应关闭');

  mainWorld.update(0.016, 12.2, { dayNight: { hour: 12.25, nightFactor: 0 }, weather: { rain: 0 } });
  assert.equal(vSmoke.visible, true, '12:15 午饭时段乡村炊烟应开启');
  assert.equal(uSmoke.visible, true, '12:15 午饭时段城镇炊烟应开启');

  mainWorld.update(0.016, 12.4, { dayNight: { hour: 22.0, nightFactor: 0.9 }, weather: { rain: 0 } });
  assert.equal(vSmoke.visible, false, '22:00 深夜乡村炊烟应关闭');
  assert.equal(uSmoke.visible, false, '22:00 深夜城镇炊烟应关闭');
});

// 独立构建汴梁世界并审计汴梁全部红线
let blScene = null;
let blWorld = null;
function ensureBianliang() {
  if (!blWorld) {
    blScene = new THREE.Scene();
    blWorld = createImperialBianliangWorld(blScene, { previewMode: false });
  }
  return { blScene, blWorld };
}

test('红线 4：汴梁单一真源 sampleSurfaceProfile 一致性、三进大相国寺/上清宝箓宫室内防穿模审计', () => {
  const { blWorld: bw } = ensureBianliang();
  assert.ok(bw.enterableHalls.some(h => h.id === 'bianliang-daxiangguosi-hall'), '汴梁必须包含可步入三进大相国寺');
  assert.ok(bw.enterableHalls.some(h => h.id === 'bianliang-shangqing-palace'), '汴梁必须包含可步入三进上清宝箓宫道观');

  // 州桥北坡 (z = 416..436) 无凹坑、无干燥桥头误判涉水
  for (let z = 416; z <= 436; z += 4) {
    const p0 = bw.sampleSurfaceProfile(0, z);
    const p9 = bw.sampleSurfaceProfile(9, z);
    assert.ok(p0.surfaceY >= 2.88, `州桥中轴 z=${z} 桥面不得低于 2.88m，实际 ${p0.surfaceY.toFixed(3)}`);
    assert.equal(p9.waterY, 0, `州桥干燥车道边缘 (x=9, z=${z}) 严禁误判为抬升御沟水面，实际 waterY=${p9.waterY}`);
  }

  // 单一真源口径 100% 一致
  const probePts = [[0, 215], [0, 424], [9, 424], [11.2, 260], [60, 112], [530, 120], [335, -4], [265, 301], [190, -666]];
  for (const [px, pz] of probePts) {
    const prof = bw.sampleSurfaceProfile(px, pz);
    assert.equal(bw.surfaceYAt(px, pz), prof.surfaceY);
    assert.equal(bw.isWalkWaterAt(px, pz), prof.isWalkWater);
    assert.equal(bw.walkWaterYAt(px, pz), prof.waterY);
  }

  const blCols = bw.colliders;
  // 大相国寺正殿 (265, 301, depth=22 -> 北背墙 z = 290.35)
  const dxFloor = bw.surfaceYAt(265, 308);
  assert.equal(hitsAny(blCols, [265, dxFloor + 0.9, 308.5], 0.38), false, '大相国寺大雄宝殿敞门必须畅通');
  assert.equal(hitsAny(blCols, [265, dxFloor + 0.9, 301.9], 0.42), true, '大相国寺大殿供案必须实心阻挡');
  assert.equal(hitsAny(blCols, [265, dxFloor + 0.9, 290.35], 0.42), true, '大相国寺大殿北背墙必须实心阻挡');

  // 上清宝箓宫正殿 (190, -666)
  const sqFloor = bw.surfaceYAt(190, -660);
  assert.equal(hitsAny(blCols, [190, sqFloor + 0.9, -659.8], 0.38), false, '上清宝箓宫三清宝殿敞门必须畅通');
  assert.equal(hitsAny(blCols, [190, sqFloor + 0.9, -665.5], 0.42), true, '上清宝箓宫三清供案必须实心阻挡');
  assert.equal(hitsAny(blCols, [190, sqFloor + 0.9, -674.5], 0.42), true, '上清宝箓宫大殿北背墙必须实心阻挡');
});

test('红线 5：汴梁马车冲入州桥 + 皇帝出巡场景零卡死（可倒车、可转向脱困）', () => {
  const { blScene: bs, blWorld: bw } = ensureBianliang();
  const sim = new Simulation(bw.colliders);
  const touring = createXianxiaTouringController({
    scene: bs,
    sim,
    groundAt: bw.groundAt,
    surfaceYAt: bw.surfaceYAt,
    waterLevel: 0.2,
    isWaterAt: bw.isWalkWaterAt,
    waterYAt: bw.walkWaterYAt,
    isBlockedDynamic: bw.isBlockedDynamic,
    colliders: bw.colliders,
    worldBounds: 2200,
    onToast: () => {},
  });

  bw.imperialProcession?.summonNearZhouqiao?.();
  sim.state.player.position = [0.2, bw.surfaceYAt(0.2, 412), 412];
  sim.state.player.yaw = Math.PI; // 面南 (+Z) 直冲州桥北坡与皇帝卤簿
  assert.equal(touring.setMode('carriage', { silent: true }), true, '应能正常切入马车模式');

  let t = 1.0;
  for (let i = 0; i < 90; i++) {
    t += 1 / 30;
    bw.update(1 / 30, t, 0, null, { hour: 12.0, nightFactor: 0 });
    touring.update(1 / 30, t, { forward: 1, turn: 0, boost: true, ascend: false, descend: false });
  }
  const afterFwd = [...sim.state.player.position];

  // 制动并倒车 (S) 2.5s（含高速制动减速期）必须顺利后撤 >= 2.0m，绝不卡死！
  for (let i = 0; i < 75; i++) {
    t += 1 / 30;
    bw.update(1 / 30, t, 0, null, { hour: 12.0, nightFactor: 0 });
    touring.update(1 / 30, t, { forward: -1, turn: 0, boost: false, ascend: false, descend: false });
  }
  const afterRev = [...sim.state.player.position];
  const revDist = Math.hypot(afterRev[0] - afterFwd[0], afterRev[2] - afterFwd[2]);
  assert.ok(revDist >= 2.0, `马车撞桥/仪仗后倒车距离过短 (卡死风险): revDist=${revDist.toFixed(2)}m`);

  // 右转 + 前行 1.5s 必须可自由变向驶离
  const yawBeforeTurn = sim.state.player.yaw;
  for (let i = 0; i < 45; i++) {
    t += 1 / 30;
    bw.update(1 / 30, t, 0, null, { hour: 12.0, nightFactor: 0 });
    touring.update(1 / 30, t, { forward: 1, turn: -1, boost: false, ascend: false, descend: false });
  }
  assert.ok(Math.abs(sim.state.player.yaw - yawBeforeTurn) > 0.25, '马车转向应灵敏响应，不得锁死');
});

test('红线 6：汴梁分类型炊烟（灶烟/酒楼/香火/染坊）按做饭与夜市时段精准启停', () => {
  const { blScene: bs, blWorld: bw } = ensureBianliang();
  const blSmoke = bs.getObjectByName('bianliang-hearth-and-incense-smoke');
  assert.ok(blSmoke, '汴梁炊烟与香烟精灵必须存在');

  for (let k = 0; k < 4; k++) bw.update(0.016, 20 + k * 0.1, 0.9, null, { hour: 2.0, nightFactor: 0.9 });
  assert.equal(blSmoke.visible, false, '02:00 深夜汴梁全城炊烟/香烟应关闭');

  for (let k = 0; k < 4; k++) bw.update(0.016, 21 + k * 0.1, 0.0, null, { hour: 10.0, nightFactor: 0.0 });
  assert.equal(blSmoke.userData.activeByKind.hearth, 0, '10:00 汴梁民居灶烟应关闭');
  assert.equal(blSmoke.userData.activeByKind.tavern, 0, '10:00 汴梁酒楼灶烟应关闭');

  for (let k = 0; k < 4; k++) bw.update(0.016, 22 + k * 0.1, 0.0, null, { hour: 12.2, nightFactor: 0.0 });
  assert.ok(blSmoke.userData.activeByKind.hearth > 0, '12:12 汴梁民居午饭灶烟应升起');
  assert.ok(blSmoke.userData.activeByKind.tavern > 0, '12:12 汴梁酒楼午饭炊烟应升起');

  for (let k = 0; k < 4; k++) bw.update(0.016, 23 + k * 0.1, 0.85, null, { hour: 21.0, nightFactor: 0.85 });
  assert.equal(blSmoke.userData.activeByKind.hearth, 0, '21:00 汴梁民居灶烟应熄灭');
  assert.ok(blSmoke.userData.activeByKind.tavern > 0, '21:00 汴梁夜市酒楼食肆应保持烟火气');
});

test('红线 7：主角 GLB 资产具备标准人形骨架与 Idle/Walk/Run/Jump/SwordFlight 五条动画剪辑', () => {
  const glbPath = path.resolve(process.cwd(), 'public', 'assets', 'hero-lixiaoyao.glb');
  assert.ok(fs.existsSync(glbPath), 'hero-lixiaoyao.glb 必须存在');
  const buf = fs.readFileSync(glbPath);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', '文件头必须为合法 GLB');
  const jsonLen = buf.readUInt32LE(12);
  const doc = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  assert.ok((doc.skins || []).length >= 1, '主角 GLB 必须包含标准蒙皮骨架 (skins >= 1)');
  assert.ok((doc.skins[0].joints || []).length >= 20, `主角骨架关节数不足: ${doc.skins[0].joints?.length}`);
  const animNames = new Set((doc.animations || []).map(a => a.name));
  for (const req of ['Idle', 'Walk', 'Run', 'Jump', 'SwordFlight']) {
    assert.ok(animNames.has(req), `主角 GLB 缺少必备动画剪辑: ${req}（实际: ${[...animNames].join(', ')}）`);
  }
});

test('红线 8：十尊佛道儒 3D PBR 圣像（佛道五尊 + 文庙孔子及颜曾思孟四配）合规压缩，且汴梁太学广场实装 99 米孔子圣像', () => {
  const statueFiles = [
    'statue-zhenwu.glb',
    'statue-sanqing-imperial.glb',
    'statue-sanqing-mountain.glb',
    'statue-shakyamuni-triad.glb',
    'statue-shakyamuni-solo.glb',
    'statue-confucius.glb',
    'statue-yanzi.glb',
    'statue-zengzi.glb',
    'statue-zisi.glb',
    'statue-mengzi.glb',
  ];
  for (const fname of statueFiles) {
    const fp = path.resolve(process.cwd(), 'public', 'assets', 'statues', fname);
    assert.ok(fs.existsSync(fp), `缺少神像 GLB 资产: ${fname}`);
    const size = fs.statSync(fp).size;
    assert.ok(size > 50_000 && size < 2_000_000, `神像 ${fname} 体积异常 (${(size / 1024).toFixed(1)} KB)，须经减面与 WebP+Draco 优化`);
    const buf = fs.readFileSync(fp);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF', `${fname} 文件头必须为合法 GLB`);
    const jsonLen = buf.readUInt32LE(12);
    const doc = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
    assert.ok((doc.meshes || []).length >= 1, `${fname} 必须包含网格`);
    assert.ok((doc.images || []).length >= 2, `${fname} 必须包含完整 PBR 贴图`);
  }
  const { blWorld: bw } = ensureBianliang();
  assert.ok(bw.confuciusPlaza && bw.confuciusPlaza.statueHeight === 99, '汴梁太学礼乐广场必须配置 99 米至圣先师孔子圣像');
  const hallIds = new Set((bw.enterableHalls || []).map(h => h.id));
  assert.ok(hallIds.has('bianliang-confucius-plaza'), '汴梁入殿导览须包含 99 米孔子圣像广场');
  assert.ok(hallIds.has('bianliang-taixue-dacheng'), '汴梁入殿导览须包含太学大成宝殿');
});

test('红线 9：全城真 3D 网格级防穿模审计（零半身陷台、零半身嵌墙、零悬空哨兵、零教坊司穿胸方条与超标巨人）', () => {
  const { blScene: bs, blWorld: bw } = ensureBianliang();
  const grounder = bw.solidGrounder;
  assert.ok(grounder, '汴梁世界必须挂载 solidGrounder 真 3D 实体着地索引');

  // 1) 校验金明池演武练兵校场双层台基已正确注册可步入高度（点将台 ~5.50m，校场石台 ~3.80m）
  const yardY = bw.surfaceYAt(-1562, 476);
  const stageY = bw.surfaceYAt(-1562, 468);
  assert.ok(yardY >= 3.75 && yardY <= 3.90, `金明池校场下层石台高度异常: ${yardY.toFixed(2)}m`);
  assert.ok(stageY >= 5.45 && stageY <= 5.60, `金明池点将台高度异常: ${stageY.toFixed(2)}m`);

  // 2) 全量扫描汴梁人物、甲士、动物与车马的真实 3D 网格穿透
  let gardenRocks = 0;
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  bs.updateMatrixWorld(true);
  let checked = 0;
  let sunkCount = 0;
  let wallCount = 0;
  let floatCount = 0;
  const badSamples = [];

  bs.traverse(obj => {
    if (!obj.visible || !obj.isInstancedMesh) return;
    const nm = obj.name || '';
    if (/ward-inst|song-building|sculpted-building|bridge|house|shop|hall|gate|wall|lantern|banner|bird|crane|smoke|pack|egret|mallard|koi|turtle|fish|gull|pigeon|cattail|reed|lotus/i.test(nm)) return;
    // Scholar's rocks have a centre pivot. Check actual mesh / terrain
    // contact independently of actors, whose origin is at their feet.
    if (nm === 'garden-rock-scholar') {
      const vertices = obj.geometry.attributes.position;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, m4);
        m4.premultiply(obj.matrixWorld);
        let low = Infinity, high = -Infinity;
        for (let j = 0; j < vertices.count; j++) {
          pos.fromBufferAttribute(vertices, j).applyMatrix4(m4);
          const dy = pos.y - bw.groundAt.meshGroundAt(pos.x, pos.z);
          low = Math.min(low, dy);
          high = Math.max(high, dy);
          if (low <= 0 && high > .1) break;
        }
        assert.ok(low <= .02 && high > .1, `太湖石 ${i} 未正常入土 [${low}, ${high}]`);
        gardenRocks++;
      }
      return;
    }
    const isActor = /crowd|soldier|guard|citizen|scholar|merchant|lady|porter|hawker|child|official|attendant|fauna-|carriage/i.test(nm);
    if (!isActor) return;
    const isVehicle = /carriage/i.test(nm);
    for (let i = 0; i < (obj.count ?? 0); i++) {
      obj.getMatrixAt(i, m4);
      m4.premultiply(obj.matrixWorld);
      m4.decompose(pos, quat, scl);
      if (scl.lengthSq() < 0.01 || pos.y < -500) continue;
      checked++;
      const sw = grounder.findSlabSwallowingFeet(pos.x, pos.y, pos.z);
      if (sw) {
        sunkCount++;
        if (badSamples.length < 5) badSamples.push(`SUNK:${nm}@(${pos.x.toFixed(1)},${pos.y.toFixed(2)},${pos.z.toFixed(1)})<${sw.slabY.toFixed(2)}`);
      }
      if (grounder.hitsSolidWall(pos.x, pos.y, pos.z, isVehicle ? 0.25 : 0.22)) {
        wallCount++;
        if (badSamples.length < 5) badSamples.push(`WALL:${nm}@(${pos.x.toFixed(1)},${pos.y.toFixed(2)},${pos.z.toFixed(1)})`);
      }
      const supportY = Math.max(bw.surfaceYAt(pos.x, pos.z, pos.y), grounder.findHighestSolidBelow(pos.x, pos.y, pos.z));
      if (pos.y > supportY + 0.55) {
        floatCount++;
        if (badSamples.length < 5) badSamples.push(`FLOAT:${nm}@(${pos.x.toFixed(1)},${pos.y.toFixed(2)},${pos.z.toFixed(1)})>${supportY.toFixed(2)}`);
      }
    }
  });

  assert.ok(gardenRocks > 0, '应核对园林太湖石底面');
  assert.ok(checked >= 5000, `应扫描至少 5000 名汴梁角色/动物，实际仅扫描 ${checked}`);
  assert.equal(sunkCount, 0, `汴梁全城零陷台红线失败 (${sunkCount}): ${badSamples.join('; ')}`);
  assert.equal(wallCount, 0, `汴梁全城零嵌墙红线失败 (${wallCount}): ${badSamples.join('; ')}`);
  assert.ok(floatCount <= 2, `汴梁全城悬空红线超标 (${floatCount}): ${badSamples.join('; ')}`);

  // 3) 教坊司演艺舞台人物缩放合规且严禁浮空穿胸矩形板件
  const jfStage = bs.getObjectByName('jiaofangsi-stage-performance');
  assert.ok(jfStage, '教坊司霓裳露臺演艺组必须存在');
  let oversized = 0;
  let floatingPlanks = 0;
  jfStage.traverse(sub => {
    if (sub.userData?.role && sub.scale && sub.scale.y > 1.25) oversized++;
    if (sub.isMesh && sub.geometry?.type === 'BoxGeometry') {
      const p = sub.geometry.parameters;
      if (p && Math.max(p.width, p.depth) >= 1.5 && p.height <= 0.08 && sub.position.y >= 1.2) floatingPlanks++;
    }
  });
  assert.equal(oversized, 0, `教坊司舞台人物不得超标巨人化，发现 ${oversized} 处`);
  assert.equal(floatingPlanks, 0, `教坊司舞台不得残留浮空穿胸方条水袖，发现 ${floatingPlanks} 处`);

  // 4) 全城河边/湖边/繁台山丘主角防钻地与防浮空门禁 + 零落水/零钻坡行人门禁
  const mg = bw.groundAt.meshGroundAt;
  const underFoot=landmarkSupport(bw.songBuildingInstancer,bs);
  let heroBurrow = 0, heroFloat = 0, actBurrow = 0, actInVisWater = 0;
  const bhSamples = [];
  for (let x = -2000; x <= 2000; x += 24) {
    for (let z = -1900; z <= 1900; z += 24) {
      const prof = bw.sampleSurfaceProfile(x, z);
      const meshY = mg(x, z);
      const archY = sampleWalkableArchitectureY(x, z) ?? -99;
      const heroY = (prof.isWalkWater && prof.surfaceY < prof.waterY + 0.16) ? prof.waterY + 0.14 : prof.surfaceY;
      const solidAtBank = grounder.sampleSolidFloorY(x, z, Math.max(meshY, heroY), { maxClimbUp: 3.4, maxDropDown: 3.5 });
      const solidBelow = grounder.findHighestSolidBelow(x, heroY, z);
      const visBurrowFloor = Math.max(meshY, (solidAtBank !== null && solidAtBank < 3.48) ? solidAtBank : -99);
      let visSupportFloor = Math.max(meshY, archY, solidBelow, 0);
      if(!prof.isWalkWater&&heroY>visSupportFloor+.55){
        // The static solid index has no instanced buildings. Only credit
        // support if a visible architectural triangle is actually underfoot.
        const surface=underFoot(x,heroY,z);
        if(Math.abs(heroY-surface)<.081)visSupportFloor=Math.max(visSupportFloor,surface);
      }
      if (heroY < visBurrowFloor - 0.35 && visBurrowFloor < 20) {
        heroBurrow++;
        if (bhSamples.length < 5) bhSamples.push(`BURROW@(${x},${z}):hero=${heroY.toFixed(2)}<vis=${visBurrowFloor.toFixed(2)}`);
      }
      if (!prof.isWalkWater && heroY > visSupportFloor + 0.55) {
        heroFloat++;
        if (bhSamples.length < 5) bhSamples.push(`FLOAT@(${x},${z}):hero=${heroY.toFixed(2)}>sup=${visSupportFloor.toFixed(2)}`);
      }
    }
  }
  assert.equal(heroBurrow, 0, `汴梁河岸/湖岸/繁台主角严禁钻地 (${heroBurrow}): ${bhSamples.join('; ')}`);
  assert.equal(heroFloat, 0, `汴梁河岸/湖岸主角严禁悬空 (${heroFloat}): ${bhSamples.join('; ')}`);

  bs.traverse(obj => {
    if (!obj.visible || !obj.isInstancedMesh) return;
    const nm = obj.name || '';
    if (nm === 'garden-rock-scholar') return;
    if (!/crowd|soldier|guard|citizen|scholar|merchant|lady|porter|hawker|child|official|attendant|fauna-/i.test(nm)) return;
    if (/bird|crane|egret|mallard|koi|turtle|fish|gull|pigeon/i.test(nm)) return;
    for (let i = 0; i < (obj.count ?? 0); i++) {
      obj.getMatrixAt(i, m4);
      m4.premultiply(obj.matrixWorld);
      m4.decompose(pos, quat, scl);
      if (scl.lengthSq() < 0.01 || pos.y < -500) continue;
      const meshY = mg(pos.x, pos.z);
      const solidY = grounder.sampleSolidFloorY(pos.x, pos.z, pos.y, { maxClimbUp: 2.0, maxDropDown: 2.0 });
      if (pos.y < meshY - 0.25) {
        actBurrow++;
        if (bhSamples.length < 5) bhSamples.push(`ACT_BURROW:${nm}@(${pos.x.toFixed(1)},${pos.y.toFixed(2)},${pos.z.toFixed(1)})<mesh=${meshY.toFixed(2)}`);
      }
      if (meshY < 0.05 && (solidY === null || solidY < 0.2) && pos.y < 3.5) {
        // Bridges and boathouses above a submerged riverbed aren't part of
        // the terrain. Require an actual triangle within 4 cm of the feet.
        const deck = underFoot(pos.x, pos.y, pos.z);
        if (deck > .2 && Math.abs(deck - pos.y) < .04) continue;
        actInVisWater++;
        if (bhSamples.length < 5) bhSamples.push(`ACT_WATER:${nm}@(${pos.x.toFixed(1)},${pos.y.toFixed(2)},${pos.z.toFixed(1)})`);
      }
    }
  });
  assert.equal(actBurrow, 0, `汴梁全城行人严禁钻地 (${actBurrow}): ${bhSamples.join('; ')}`);
  assert.equal(actInVisWater, 0, `汴梁全城行人严禁落水/陷河床 (${actInVisWater}): ${bhSamples.join('; ')}`);

  // 5) 汴梁主角防穿人实测（贴近点将台主将/街市行人必触发实体分离，严禁穿身！）
  assert.equal(typeof bw.resolveHeroActorCollision, 'function', '汴梁世界必须暴露 resolveHeroActorCollision 主角防穿人接口');
  const blCmdY = bw.surfaceYAt(-1562, 469.2);
  const blSep = bw.resolveHeroActorCollision(-1562, blCmdY, 469.35, 0.34);
  assert.equal(blSep.hit, true, '汴梁主角贴近将领/行人时必须触发实体防穿人分离');
  assert.ok(Math.hypot(blSep.x - (-1562), blSep.z - 469.2) >= 0.60, '汴梁主角不得穿透人物躯体');

  // 6) 全城零大面积共面 Z-fighting（含孔子广场、大相国寺、上清宫、十字路口！）与零城郊悬空高架路面门禁
  const largeQuads = [];
  bs.traverse(obj => {
    if (!obj.isMesh || obj.isInstancedMesh || !obj.geometry) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat || (mat.transparent && (mat.opacity ?? 1) < 0.92)) return;
    if (/terrain|water|ditch|lotus|tree|leaf/i.test(obj.name || '')) return;
    const gPos = obj.geometry.attributes?.position;
    if (!gPos) return;
    const gIdx = obj.geometry.index;
    const triN = gIdx ? Math.floor(gIdx.count / 3) : Math.floor(gPos.count / 3);
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
    const seen = new Set();
    for (let t = 0; t < triN; t++) {
      const i0 = gIdx ? gIdx.getX(t * 3) : t * 3;
      const i1 = gIdx ? gIdx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = gIdx ? gIdx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(gPos, i0).applyMatrix4(obj.matrixWorld);
      vB.fromBufferAttribute(gPos, i1).applyMatrix4(obj.matrixWorld);
      vC.fromBufferAttribute(gPos, i2).applyMatrix4(obj.matrixWorld);
      e1.subVectors(vB, vA); e2.subVectors(vC, vA); nrm.crossVectors(e1, e2);
      const area2 = nrm.length();
      if (area2 < 32.0) continue;
      nrm.multiplyScalar(1 / area2);
      const minY = Math.min(vA.y, vB.y, vC.y), maxY = Math.max(vA.y, vB.y, vC.y);
      if (nrm.y < 0.98 || maxY - minY > 0.02 || maxY < 2.4 || maxY > 10.0) continue;
      const minX = Math.min(vA.x, vB.x, vC.x), maxX = Math.max(vA.x, vB.x, vC.x);
      const minZ = Math.min(vA.z, vB.z, vC.z), maxZ = Math.max(vA.z, vB.z, vC.z);
      const key = `${minX.toFixed(1)}|${maxX.toFixed(1)}|${minZ.toFixed(1)}|${maxZ.toFixed(1)}|${maxY.toFixed(3)}`;
      if (!seen.has(key)) {
        seen.add(key);
        largeQuads.push({ src: obj.name || 'm', minX, maxX, minZ, maxZ, y: maxY });
      }
    }
  });
  let coplanarViolations = 0;
  const zfSamples = [];
  for (let i = 0; i < largeQuads.length; i++) {
    const a = largeQuads[i];
    for (let j = i + 1; j < largeQuads.length; j++) {
      const b = largeQuads[j];
      const dy = Math.abs(a.y - b.y);
      if (dy > 0.030) continue;
      if (a.src === b.src && dy < 0.001) continue;
      const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      if (ox > 8.0 && oz > 8.0) {
        coplanarViolations++;
        if (zfSamples.length < 5) {
          zfSamples.push(`ZF@(${((Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) * 0.5).toFixed(0)},${((Math.max(a.minZ, b.minZ) + Math.min(a.maxZ, b.maxZ)) * 0.5).toFixed(0)})dy=${dy.toFixed(4)}(${ox.toFixed(0)}x${oz.toFixed(0)})`);
        }
      }
    }
  }
  assert.equal(coplanarViolations, 0, `汴梁大型地坪/台基/路口严禁共面 Z-fighting (${coplanarViolations}): ${zfSamples.join('; ')}`);

  // 7) 城郊官道严格贴地（杜绝西南四里桥、东郊虹桥等处出现长条悬空灰梁！）
  let floatingRoads = 0;
  const frSamples = [];
  for (const r of (bw.roads || [])) {
    if (!r.samples || r.samples.length < 2) continue;
    for (let s = 0; s < r.samples.length - 1; s++) {
      const p0 = r.samples[s], p1 = r.samples[s + 1];
      for (const t of [0.15, 0.5, 0.85]) {
        const rx = p0[0] + (p1[0] - p0[0]) * t;
        const ry = p0[1] + (p1[1] - p0[1]) * t;
        const rz = p0[2] + (p1[2] - p0[2]) * t;
        const g = Math.max(bw.groundAt(rx, rz), mg(rx, rz));
        if (g > 1.8 && ry - g > 0.45) {
          floatingRoads++;
          if (frSamples.length < 5) frSamples.push(`ROAD_FLOAT@(${rx.toFixed(0)},${rz.toFixed(0)}):ry=${ry.toFixed(2)}>g=${g.toFixed(2)}`);
        }
      }
    }
  }
  assert.equal(floatingRoads, 0, `汴梁官道严禁悬空于山坡或桥畔 (${floatingRoads}): ${frSamples.join('; ')}`);

  // 8) 教坊司「梨園正殿」开放敞门可步入验证（登阶无香炉堵路、殿内台面齐平可直入！）
  const liyuanHallY = bw.surfaceYAt(335, -38.5);
  assert.ok(liyuanHallY >= 4.90 && liyuanHallY <= 5.20, `教坊司梨园正殿内厅可步入高程异常: ${liyuanHallY.toFixed(2)}m`);
  const doorBlocked = bw.colliders.some(c => {
    if (c.type === 'obb' && c.center && c.half) {
      const inX = Math.abs(335 - c.center[0]) < c.half[0] + 0.25;
      const inZ = Math.abs(-29.0 - c.center[2]) < c.half[2] + 0.25;
      const inY = (liyuanHallY + 1.0) >= (c.center[1] - c.half[1]) && (liyuanHallY + 1.0) <= (c.center[1] + c.half[1]);
      return inX && inZ && inY;
    }
    return false;
  });
  assert.equal(doorBlocked, false, '教坊司梨园正殿正门(335,-29)必须保持畅通敞开，不得被实体碰撞体封死');

  // 9) 零木偶人回退红线：buildSongFigure 必须 100% 路由至 3A GLB 真骨骼/形态人物池（不得对 seated / emperor / empress 绕开降级！）
  const creaturesSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'song-creatures.js'), 'utf8');
  assert.doesNotMatch(creaturesSrc, /!opts\.seated\s*&&\s*!opts\.riding/, 'buildSongFigure 严禁对 seated/riding 人物绕开 registerPooledWorldHuman 回退木偶人');
  const atmSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'bianliang-atmosphere-fx.js'), 'utf8');
  assert.doesNotMatch(atmSrc, /function buildTowPullerGeometry/, '汴河纤夫严禁使用圆柱球头木偶几何，须接入 3A 精雕人物');
});
