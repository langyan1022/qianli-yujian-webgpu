import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createImperialBianliangWorld, BIANLIANG_SPEC } from '../src/song-imperial-bianliang.js';
import { createBianliangWaterGuard } from '../src/bianliang-living-crowd.js';
import { BianliangTimeSystem } from '../src/bianliang-time-system.js';
import { BIANLIANG_CODEX_SITES } from '../src/bianliang-ui-kit.js';
import { BianliangAudioSystem } from '../src/bianliang-audio.js';
import { createXianxiaTouringController } from '../src/xianxia-touring-modes.js';
import { Simulation } from '../src/simulation.js';

const scene = new THREE.Scene();
const world = createImperialBianliangWorld(scene, { previewMode: false });

test('孟凡人考古版北宋东京开封府（2.80km×3.04km 外城 / 1.64km×1.48km 内城 / 570m×690m 宋色宫城）形制、连通水系与零悬空审计', () => {
  assert.ok(world.stats.wardBlockCount >= 1800, `里坊区块数量偏少：${world.stats.wardBlockCount}`);
  assert.ok(world.stats.urbanHouseCount >= 18000, `等效宋式建筑数偏少：${world.stats.urbanHouseCount}`);
  assert.ok(world.stats.colliderCount >= 2000, `汴梁碰撞盒数量偏少：${world.stats.colliderCount}`);
  assert.ok(world.stats.mergedMeshes > 0 && world.stats.mergedMeshes <= 280, `静态地标 2×2 象限合批数异常：${world.stats.mergedMeshes}`);
  assert.ok(world.stats.instancedDrawCalls > 0 && world.stats.instancedDrawCalls <= 720, `里坊 2×2 象限实例化批次异常：${world.stats.instancedDrawCalls}`);
  assert.ok(world.stats.atmosphereFX?.reeds >= 850, `水岸芦苇菖蒲带数量不足：${world.stats.atmosphereFX?.reeds}`);
  assert.ok(world.stats.atmosphereFX?.riverLanterns >= 200, `东京夜市河灯数量不足：${world.stats.atmosphereFX?.riverLanterns}`);
  assert.ok(world.stats.atmosphereFX?.smokePuffs >= 120, `市井炊烟与古刹青烟粒子不足：${world.stats.atmosphereFX?.smokePuffs}`);
  assert.ok(world.stats.atmosphereFX?.towPullers >= 12, `汴河纤夫拉纤队人数不足：${world.stats.atmosphereFX?.towPullers}`);
  assert.equal(BIANLIANG_CODEX_SITES.length, 17, '《东京梦华录》舆图地标图鉴应包含 17 处名胜（含大宋教坊司）');
  assert.ok(BIANLIANG_CODEX_SITES.some(s => s.id === 'jiaofangsi'), '舆图图鉴应包含大宋教坊司');
  assert.ok(world.stats.jiaofangsi?.dancers >= 4 && world.stats.jiaofangsi?.musicians >= 4, '大宋教坊司应配齐霓裳露台舞姬与四部乐工');
  assert.ok(world.surfaceYAt(335, -4) >= 3.8, `教坊司霓裳露台应可登台漫步，实际高度=${world.surfaceYAt(335, -4)}`);
  assert.ok(world.imperialProcession?.group && world.imperialProcession?.state, '御街应装配随机大宋官家与皇后圣驾卤簿出巡仪仗');
  assert.ok(world.imperialProcession.animatedWalkerCount >= 30, `圣驾出巡所有仪仗禁军、轿夫、乐工与侍从必须拥有独立髋/肩关节摆腿动画，实际 ${world.imperialProcession.animatedWalkerCount}`);
  assert.ok(world.imperialProcession.cordonCount >= 40, `圣驾出巡时御街与州桥两厢必须布设夹道清道戒严维序禁军，实际 ${world.imperialProcession.cordonCount}`);
  const portalObj = scene.getObjectByName('bianliang-return-portal');
  world.update(0.05, 0.5, 0.0, new THREE.Vector3(0, 15, 530));
  assert.equal(portalObj?.visible, false, '写实晴空下远望宣德门与州桥不得悬空显示黄色光圈（仅飞近阵心时显露）');
  const zBefore = world.imperialProcession.state.z;
  for (let k = 0; k < 20; k++) world.update(0.1, 1.0 + k * 0.1, 0.0, new THREE.Vector3(0, 15, 530));
  assert.ok(Math.abs(world.imperialProcession.state.z - zBefore) > 2.0, '白昼圣驾卤簿应沿中央御道平稳巡幸行进');
  assert.ok(new BianliangAudioSystem(), 'BianliangAudioSystem 应在 Node 环境下安全构造');
  assert.ok(world.stats.lotusCount >= 1200, `莲荷御沟与皇家湖塘荷叶荷花数量偏少：${world.stats.lotusCount}`);
  assert.ok(world.boats.length >= 80, `四河贯都（汴/蔡/五丈/金水）与金明池演武战船数量不足：${world.boats.length}`);
  assert.ok(world.stats.livingCrowd.totalPeople >= 5000, `全城行人/住客/禁军/百官数量偏少：${world.stats.livingCrowd.totalPeople}`);
  assert.ok(world.stats.livingCrowd.vehicles >= 160, `车马交通数量偏少：${world.stats.livingCrowd.vehicles}`);
  assert.ok(world.stats.livingCrowd.birds >= 180, `瑞鹤与江鸥数量偏少：${world.stats.livingCrowd.birds}`);
  assert.ok(world.stats.livingCrowd.animals >= 900, `汴京动物生态数量偏少：${world.stats.livingCrowd.animals}`);

  // 1) 考古核心纠偏 + 四河贯都 + 有机曲岸湖泊 + 城内小河 + 五大阶层里坊验证：
  //    - 宫城北门「拱辰门 (0, -540)」100% 平坦干爽，绝不与艮岳山体叠合！
  //    - 东北「艮岳万岁山 (+360, -650)」真实位于宫城东北（x > +230）！
  //    - 西郊「金明池 (-1710, +385)」自然有机曲岸（绝非矩形！）且与北侧汴河零重叠！
  //    - 四河贯都（汴河、蔡河、金水河、五丈河）全部自然延伸出外城护龙河直通天际！
  assert.ok(Math.abs(world.groundAt(0, -540) - BIANLIANG_SPEC.palaceGroundY) < 0.2, `拱辰门 (0,-540) 必须平坦无山叠压，实际 y=${world.groundAt(0, -540)}`);
  assert.ok(Math.abs(world.groundAt(0, -510) - BIANLIANG_SPEC.palaceGroundY) < 0.2, `拱辰门内广场应平坦，实际 y=${world.groundAt(0, -510)}`);
  assert.ok(world.groundAt(360, -650) > 25.0, `东北艮岳万岁山 (+360,-650) 应高耸起峰，实际 y=${world.groundAt(360, -650)}`);
  assert.equal(world.groundAt.isInJinmingLake(-1600, 385), true, '新郑门外道北有机曲岸金明池应存在');
  assert.equal(world.groundAt.isInJinmingLake(-1858, 293), false, '金明池西北包络角必须为陆地（严禁矩形池塘）');
  assert.equal(world.groundAt.isInJinmingLake(-1562, 477), false, '金明池东南包络角必须为陆地（严禁矩形池塘）');
  assert.equal(world.groundAt.isInJinmingLake(-1710, world.groundAt.bianRiverCenterZ(-1710)), false, '汴河西段不得与金明池叠压');
  assert.equal(world.groundAt.isInQionglinLake(-1600, 700), true, '新郑门外道南琼林苑池应存在');
  assert.equal(world.groundAt.isInGenyueLakes(268, -596), true, '艮岳大方沼应存在');
  assert.equal(world.groundAt.isInYanfuLake(-175, -648), true, '延福宫明池应存在');
  assert.equal(world.groundAt.isInIronPagodaLake(755, -1040), true, '开宝寺铁塔碧波荷湾应存在');
  assert.ok(world.groundAt.bianRiverCenterZ(-1400) < world.groundAt.bianRiverCenterZ(0) && world.groundAt.bianRiverCenterZ(0) < world.groundAt.bianRiverCenterZ(1400), '汴河应真实自西北向东南斜贯全城');

  // 四大干河全线贯通城外天际 + 城内三条小河流 + 皇宫内金水河验证
  assert.equal(world.groundAt.isWater(-2200, world.groundAt.bianRiverCenterZ(-2200)), true, '汴河西段应流出外城通往西北天际');
  assert.equal(world.groundAt.isWater(2200, world.groundAt.bianRiverCenterZ(2200)), true, '汴河东段应流出外城通往东南天际');
  assert.equal(world.groundAt.isWater(-820, 1940), true, '蔡河西南支（四里桥段）应流出外城通往西南天际');
  assert.equal(world.groundAt.isWater(820, 1940), true, '蔡河东南支应流出外城通往东南天际');
  assert.equal(world.groundAt.isWater(-2200, -1500), true, '五丈河西段应流出外城通往西北天际');
  assert.equal(world.groundAt.isWater(2200, -670), true, '五丈河东段应流出外城通往东北天际');
  assert.equal(world.groundAt.isWater(-2200, -1160), true, '金水河西段应流出外城通往西北天际');
  assert.equal(world.groundAt.isInUrbanCreek(530, 120), true, '东城青楼花柳水巷小河应存在');
  assert.equal(world.groundAt.isInUrbanCreek(-560, 180), true, '西市染坊手工业小河应存在');
  assert.equal(world.groundAt.isInUrbanCreek(-200, 985), true, '南城闾巷小河应存在');
  assert.equal(world.groundAt.isInPalaceCanal(60, 112), true, '皇宫前廷内金水河御溪应存在');

  // 五大社会阶层住宅与商业市井里坊原型齐备验证
  const wardKinds = new Set();
  scene.traverse(obj => {
    if (obj.isInstancedMesh && obj.name?.startsWith('bianliang-ward-inst-')) {
      wardKinds.add(obj.name.split('-')[3]);
    }
  });
  for (const kind of ['officialMansion', 'richEstate', 'commercial', 'courtyards', 'poorQuarter', 'artisan', 'marketPlaza']) {
    assert.ok(wardKinds.has(kind), `缺少汴京里坊阶层类型：${kind}`);
  }

  // 2) 城门昼启夜闭、四正门长方直门两重瓮城 + 八门半圆屈曲瓮城 + 东水门拐子城 + 宫门不全部敞开！
  assert.ok(world.gateControllers.length >= 34, `全城旱门与水门总数应 >= 34，实际 ${world.gateControllers.length}`);
  const rectBarbicans = world.gateControllers.filter(g => g.barbicanStyle === 'rect');
  const semiBarbicans = world.gateControllers.filter(g => g.barbicanStyle === 'semi');
  const guaiziGate = world.gateControllers.find(g => g.barbicanStyle === 'guaizi');
  assert.equal(rectBarbicans.length, 4, `四大御路正门应建 4 座长方形直门两重瓮城，实际 ${rectBarbicans.length}`);
  assert.equal(semiBarbicans.length, 8, `其余 8 座外城旱门应建 8 座半圆形屈曲开门瓮城，实际 ${semiBarbicans.length}`);
  assert.ok(guaiziGate && guaiziGate.id === 'bianeast-outer-water', '汴河东水门应建拐子城');

  world.update(0.05, 1.0, 0.0); // 白昼
  const dayOpenFull = world.gateControllers.filter(g => !g.isWaterGate && g.currentOpen >= 0.85);
  const dayHalfOpen = world.gateControllers.filter(g => !g.isWaterGate && g.currentOpen > 0.05 && g.currentOpen < 0.85);
  const dayClosed = world.gateControllers.filter(g => !g.isWaterGate && g.currentOpen <= 0.05);
  assert.ok(dayOpenFull.length >= 8 && dayHalfOpen.length >= 6 && dayClosed.length >= 4, `白昼城门应呈开启/半启/常闭真实梯度（open=${dayOpenFull.length}, half=${dayHalfOpen.length}, closed=${dayClosed.length}）`);
  const gongchen = world.gateControllers.find(g => g.id === 'gongchen');
  const xuande = world.gateControllers.find(g => g.id === 'xuande');
  const zhuque = world.gateControllers.find(g => g.id === 'zhuque');
  assert.ok(gongchen && gongchen.currentOpen === 0, '拱辰门（皇宫北门）白昼应关闭严守');
  assert.ok(xuande && xuande.doorPairs.length === 5, `宣德门应真实「列五门」（5对朱漆金钉巨扉），实际 ${xuande?.doorPairs?.length}`);

  world.update(0.05, 2.0, 1.0); // 暮鼓闭门（入夜）
  assert.equal(xuande.currentOpen, 0, '入夜宣德门主门必须关闭');
  assert.equal(xuande.currentSideOpen, 0, '入夜宣德门侧门必须关闭');
  assert.equal(zhuque.currentOpen, 0, '入夜朱雀门中央御道门必须关闭');
  assert.ok(zhuque.currentSideOpen >= 0.7, '入夜朱雀门东西夜市侧门应保持微启通行');
  const openPalaceAtNight = world.gateControllers.filter(g => g.isPalace && !g.isWaterGate && (g.currentOpen > 0.01 || g.currentSideOpen > 0.01));
  assert.equal(openPalaceAtNight.length, 0, `入夜后所有宫门必须全部闭合，发现未闭宫门：${openPalaceAtNight.map(g => g.id)}`);

  // 3) 零悬空接地审计
  assert.ok(Array.isArray(world.groundChecks) && world.groundChecks.length >= 30, '缺少接地校验点');
  for (const gc of world.groundChecks) {
    const meshY = world.groundAt.meshGroundAt(gc.x, gc.z);
    assert.ok(gc.baseY <= meshY + 0.35, `检测到悬空 [${gc.name}] at (${gc.x.toFixed(1)}, ${gc.z.toFixed(1)}): baseY=${gc.baseY.toFixed(2)} > meshY=${meshY.toFixed(2)}`);
  }

  // 4) 严禁平民入宫 + 三重城墙与全城门重兵把守验证
  const civilianRoles = new Set([
    'bianliang-sculpted-crowd-scholar', 'bianliang-sculpted-crowd-lady', 'bianliang-sculpted-crowd-parasolLady',
    'bianliang-sculpted-crowd-merchant', 'bianliang-sculpted-crowd-townsfolk', 'bianliang-sculpted-crowd-porter',
    'bianliang-sculpted-crowd-hawker', 'bianliang-sculpted-crowd-child',
  ]);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  let civiliansInPalace = 0;
  let guardsOnWalls = 0;
  let guardsGround = 0;
  scene.traverse(obj => {
    if (!obj.isInstancedMesh || !obj.name?.startsWith('bianliang-sculpted-crowd-')) return;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), `发现 NaN 人物坐标: ${obj.name}`);
      if (civilianRoles.has(obj.name) && p.x >= BIANLIANG_SPEC.palaceMinX && p.x <= BIANLIANG_SPEC.palaceMaxX && p.z >= BIANLIANG_SPEC.palaceMinZ && p.z <= BIANLIANG_SPEC.palaceMaxZ) {
        civiliansInPalace++;
      }
      if (obj.name.endsWith('imperialGuard') || obj.name.endsWith('citySoldier')) {
        if (p.y > 14.0) guardsOnWalls++;
        else guardsGround++;
      }
    }
  });
  assert.equal(civiliansInPalace, 0, `宫城内不得出现平民，实际 ${civiliansInPalace}`);
  assert.ok(guardsOnWalls >= 300, `三重城墙站岗巡逻甲士不足：${guardsOnWalls}`);
  assert.ok(guardsGround >= 240, `29座城门地面把守卫兵与巡城甲士不足：${guardsGround}`);

  // 5) 四水贯都单一连通水系铁律（10m 地形网格覆盖外城护龙河 + 西郊金明池/琼林苑 + 宫苑三池）
  const WSTEP = 10;
  const WMIN = -1900, WMAX = 1660;
  const WN = Math.floor((WMAX - WMIN) / WSTEP) + 1;
  const wGrid = new Uint8Array(WN * WN);
  for (let iz = 0; iz < WN; iz++) {
    const wz = WMIN + iz * WSTEP;
    for (let ix = 0; ix < WN; ix++) {
      if (world.groundAt.meshGroundAt(WMIN + ix * WSTEP, wz) < -0.05) wGrid[iz * WN + ix] = 1;
    }
  }
  const wVis = new Uint8Array(WN * WN);
  let waterComps = 0;
  for (let i = 0; i < wGrid.length; i++) {
    if (!wGrid[i] || wVis[i]) continue;
    waterComps++;
    const stack = [i];
    wVis[i] = 1;
    while (stack.length) {
      const cur = stack.pop();
      const cx = cur % WN, cz = (cur - cx) / WN;
      if (cx > 0 && wGrid[cur - 1] && !wVis[cur - 1]) { wVis[cur - 1] = 1; stack.push(cur - 1); }
      if (cx + 1 < WN && wGrid[cur + 1] && !wVis[cur + 1]) { wVis[cur + 1] = 1; stack.push(cur + 1); }
      if (cz > 0 && wGrid[cur - WN] && !wVis[cur - WN]) { wVis[cur - WN] = 1; stack.push(cur - WN); }
      if (cz + 1 < WN && wGrid[cur + WN] && !wVis[cur + WN]) { wVis[cur + WN] = 1; stack.push(cur + WN); }
    }
  }
  assert.equal(waterComps, 1, `全城四水贯都与园林湖沼应贯通为单一连通水系，实际断为 ${waterComps} 块`);

  // 6) 零平路压水、零水上树
  for (const r of world.roads) {
    const [p0, p1] = r.samples;
    const len = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
    const steps = Math.max(4, Math.ceil(len / 8));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const rx = p0[0] + (p1[0] - p0[0]) * t;
      const rz = p0[2] + (p1[2] - p0[2]) * t;
      assert.equal(world.groundAt.isWater(rx, rz, 0), false, `平路压水穿模：(${rx.toFixed(1)}, ${rz.toFixed(1)})`);
    }
  }
  let treesInWater = 0;
  scene.traverse(obj => {
    if (!obj.isInstancedMesh || !obj.name.startsWith('bianliang-ward-inst-tree')) return;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m); p.setFromMatrixPosition(m);
      if (world.groundAt.isWater(p.x, p.z, 0) || world.groundAt.meshGroundAt(p.x, p.z) < 0.5) treesInWater++;
    }
  });
  assert.equal(treesInWater, 0, `检测到 ${treesInWater} 棵水上浮空树`);
});

test('汴梁人车昼夜双态零涉水/零走双御沟/零互撞穿模/入夜零穿闭门审计', () => {
  const waterGuard = createBianliangWaterGuard(world.groundAt);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();

  let ditchOrWaterPeople = 0;
  let ditchOrWaterVehicles = 0;
  let vehicleOverlaps = 0;
  let vehiclePedOverlaps = 0;
  let closedGateViolations = 0;
  const sampleLog = [];

  // 先连续演进白昼 18 帧，再切换入夜（暮鼓闭门）演进 18 帧！
  for (let step = 0; step < 36; step++) {
    const nf = step >= 18 ? 1.0 : 0.0;
    world.update(0.1, 3.0 + step * 0.1, nf);
    if (step % 6 !== 3) continue;

    const vehicles = [];
    const groundPeople = [];

    const checkClosedGate = (x, z, label) => {
      if (nf < 0.9) return;
      for (const gc of world.gateControllers) {
        if (gc.isWaterGate || (gc.currentOpen >= 0.30 && gc.currentSideOpen >= 0.30)) continue;
        const along = gc.alongX ? (z - gc.gz) : (x - gc.gx);
        const across = gc.alongX ? Math.abs(x - gc.gx) : Math.abs(z - gc.gz);
        if (Math.abs(along) < 3.2 && across < gc.clearHalf - 0.5) {
          if (gc.id === 'zhuque' && gc.currentSideOpen >= 0.45 && across >= 13.8) continue;
          closedGateViolations++;
          if (sampleLog.length < 8) sampleLog.push(`closed-gate ${gc.id} ${label}(${x.toFixed(1)},${z.toFixed(1)})`);
        }
      }
    };

    scene.traverse(obj => {
      if (!obj.isInstancedMesh) return;
      if (obj.name === 'bianliang-sculpted-carriages' || obj.name === 'bianliang-sculpted-riders' || obj.name === 'bianliang-fauna-donkey') {
        const radius = obj.name === 'bianliang-sculpted-carriages' ? 1.65 : 0.85;
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, m); p.setFromMatrixPosition(m);
          if (waterGuard.isOnForbiddenWater(p.x, p.z, 0.25)) {
            ditchOrWaterVehicles++;
            if (sampleLog.length < 6) sampleLog.push(`veh-water ${obj.name} (${p.x.toFixed(1)},${p.z.toFixed(1)})`);
          }
          checkClosedGate(p.x, p.z, obj.name);
          vehicles.push({ name: obj.name, x: p.x, z: p.z, r: radius });
        }
      } else if (obj.name.startsWith('bianliang-sculpted-crowd-')) {
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, m); p.setFromMatrixPosition(m);
          if (p.y > 12.0) continue;
          if (waterGuard.isOnForbiddenWater(p.x, p.z, 0.20)) {
            ditchOrWaterPeople++;
            if (sampleLog.length < 6) sampleLog.push(`ped-water ${obj.name} (${p.x.toFixed(1)},${p.z.toFixed(1)})`);
          }
          checkClosedGate(p.x, p.z, obj.name);
          groundPeople.push({ name: obj.name, x: p.x, z: p.z });
        }
      }
    });

    for (let i = 0; i < vehicles.length; i++) {
      const a = vehicles[i];
      for (let j = i + 1; j < vehicles.length; j++) {
        const b = vehicles[j];
        const minD = a.r + b.r;
        const dx = a.x - b.x, dz = a.z - b.z;
        if (dx * dx + dz * dz < minD * minD) {
          vehicleOverlaps++;
          if (sampleLog.length < 8) sampleLog.push(`veh-overlap ${a.name}(${a.x.toFixed(1)},${a.z.toFixed(1)}) vs ${b.name}(${b.x.toFixed(1)},${b.z.toFixed(1)})`);
        }
      }
    }
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const safeR = v.r + 0.45, safeR2 = safeR * safeR;
      for (let j = 0; j < groundPeople.length; j++) {
        const gp = groundPeople[j];
        const dx = gp.x - v.x, dz = gp.z - v.z;
        if (Math.abs(dx) > safeR || Math.abs(dz) > safeR) continue;
        if (dx * dx + dz * dz < safeR2) {
          vehiclePedOverlaps++;
          if (sampleLog.length < 10) sampleLog.push(`veh-ped ${v.name}(${v.x.toFixed(1)},${v.z.toFixed(1)}) vs ${gp.name}(${gp.x.toFixed(1)},${gp.z.toFixed(1)})`);
        }
      }
    }
  }

  assert.equal(ditchOrWaterPeople, 0, `检测到行人涉水或走双御沟：${ditchOrWaterPeople} 次 (${sampleLog.join('; ')})`);
  assert.equal(ditchOrWaterVehicles, 0, `检测到车马/毛驴涉水或走双御沟：${ditchOrWaterVehicles} 次 (${sampleLog.join('; ')})`);
  assert.equal(vehicleOverlaps, 0, `检测到车马/毛驴相互穿模：${vehicleOverlaps} 次 (${sampleLog.join('; ')})`);
  assert.equal(vehiclePedOverlaps, 0, `检测到行人被车马穿模撞穿：${vehiclePedOverlaps} 次 (${sampleLog.join('; ')})`);
  assert.equal(closedGateViolations, 0, `检测到入夜后行人或车马穿行已闭合城门：${closedGateViolations} 次 (${sampleLog.join('; ')})`);
});

test('汴梁车马与行人长时运行零路口死锁审计（含镜头切换与跨 9 秒绿波周期验证）', () => {
  const camZhou = new THREE.Vector3(0, 22, 460);
  for (let i = 0; i < 600; i++) world.update(0.1, 20.0 + i * 0.1, 0.0, camZhou);
  const camFanlou = new THREE.Vector3(335, 24, -62);
  world.update(0.05, 80.5, 0.0, camFanlou);

  const capturePos = () => {
    const out = {};
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    scene.traverse(obj => {
      if (!obj.isInstancedMesh) return;
      if (obj.name === 'bianliang-sculpted-carriages' || obj.name === 'bianliang-sculpted-riders' || obj.name === 'bianliang-fauna-donkey') {
        const list = [];
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, mat);
          pos.setFromMatrixPosition(mat);
          list.push([pos.x, pos.z]);
        }
        out[obj.name] = list;
      }
    });
    return out;
  };

  const p0 = capturePos();
  for (let i = 0; i < 120; i++) world.update(0.1, 81.0 + i * 0.1, 0.0, camFanlou);
  const p1 = capturePos();

  for (const key of ['bianliang-sculpted-carriages', 'bianliang-sculpted-riders', 'bianliang-fauna-donkey']) {
    const a = p0[key], b = p1[key];
    let moved = 0;
    for (let i = 0; i < a.length; i++) {
      if (Math.hypot(b[i][0] - a[i][0], b[i][1] - a[i][1]) > 0.25) moved++;
    }
    const ratio = moved / Math.max(1, a.length);
    assert.ok(ratio >= 0.94, `${key} 长时运行后出现死锁：仅 ${moved}/${a.length} (${(ratio * 100).toFixed(1)}%) 在畅行`);
  }
});

test('三重城墙（外城 ±1400/±1520、内城 ±820/±740、宫城 -340..230/-540..150）130m/s 100% 防穿墙且宣德门/桥梁畅通', () => {
  const sim = new Simulation(world.colliders);
  sim.setOverdriveUnlocked(true);

  const wallProbes = [
    { name: '外城南墙 (Z=+1520)', start: [-320, 9.0, 1565], yaw: 0, axis: 2, limit: 1508, dir: -1 },
    { name: '外城西墙 (X=-1400)', start: [-1445, 9.0, 180], yaw: Math.PI * 0.5, axis: 0, limit: -1388, dir: 1 },
    { name: '内城南墙 (Z=+740)', start: [240, 8.5, 780], yaw: 0, axis: 2, limit: 728, dir: -1 },
    { name: '宫城南墙 (Z=+150)', start: [-260, 8.5, 184], yaw: 0, axis: 2, limit: 140, dir: -1 },
    { name: '宫城东墙 (X=+230)', start: [266, 8.5, -200], yaw: -Math.PI * 0.5, axis: 0, limit: 220, dir: -1 },
  ];

  for (const probe of wallProbes) {
    const p = sim.state.player;
    p.position = [...probe.start];
    p.velocity = [0, 0, 0];
    p.yaw = probe.yaw;
    p.pitch = 0;
    p.energy = 100;
    sim.forwardSpeed = 85;
    sim.boostHoldTime = 3.0;
    sim.overdriveLevel = 1;
    for (let i = 0; i < 45; i++) sim.update(1 / 30, { forward: 1, boost: true });
    const coord = p.position[probe.axis];
    const passed = probe.dir > 0 ? coord > probe.limit : coord < probe.limit;
    assert.equal(passed, false, `${probe.name} 发生穿墙：终点=${coord.toFixed(2)}，极限=${probe.limit}`);
  }

  // 验证宣德门正门洞 (0, +150) 白昼畅通飞入宫城大庆殿广场
  const p = sim.state.player;
  p.position = [0, 6.2, 182];
  p.velocity = [0, 0, 0];
  p.yaw = 0;
  p.pitch = 0;
  sim.forwardSpeed = 20;
  for (let i = 0; i < 75; i++) sim.update(1 / 30, { forward: 1 });
  assert.ok(p.position[2] < 120, `宣德门正门洞应畅通进入宫城，实际终点 z=${p.position[2].toFixed(2)}`);

  // 验证州桥与东郊《清明上河图》编木大虹桥防卡死脱困
  for (const [label, pos] of [
    ['州桥桥面内部', [0, 7.6, world.groundAt.bianRiverCenterZ(0)]],
    ['东郊编木大虹桥拱顶内部', [1660, 10.2, world.groundAt.bianRiverCenterZ(1660)]],
  ]) {
    p.position = [...pos];
    p.velocity = [0, 0, 0];
    p.yaw = 0;
    p.pitch = 0;
    sim.forwardSpeed = 0;
    for (let i = 0; i < 18; i++) sim.update(1 / 30, { forward: 1 });
    assert.equal(sim.contactAt(p.position), null, `${label} 脱困失败：${JSON.stringify(p.position)}`);
    assert.ok(p.speed > 5, `${label} 脱困后速度过低 (${p.speed.toFixed(2)})`);
  }
});

test('仙侠三态游览引擎（落地漫步 / 自动踏水凌波绝不水中走路 / 青篷仙舟限航水域绝不上岸）与桥面高度验证', () => {
  const sim = new Simulation(world.colliders);
  assert.equal(typeof world.surfaceYAt, 'function', 'world.surfaceYAt 必须暴露供落地漫步使用');
  // 州桥、大虹桥、金明池骆驼虹仙桥顶面高度应高于河水（走桥时不触发踏水！）
  assert.ok(world.surfaceYAt(0, world.groundAt.bianRiverCenterZ(0)) > 7.0, '州桥桥顶高度异常');
  assert.ok(world.surfaceYAt(1660, world.groundAt.bianRiverCenterZ(1660)) > 10.0, '东郊大虹桥桥顶高度异常');
  assert.ok(world.surfaceYAt(-1610, 385) > 7.5, '金明池骆驼虹仙桥拱顶高度异常');

  const testScene = new THREE.Scene();
  const dummyHero = new THREE.Group();
  dummyHero.userData.hero = { sword: new THREE.Group(), swordAura: new THREE.Group(), rider: new THREE.Group() };
  testScene.add(dummyHero);

  const touring = createXianxiaTouringController({
    scene: testScene,
    sim,
    heroPlayer: dummyHero,
    surfaceYAt: (x, z) => world.surfaceYAt(x, z),
    waterYAt: () => 0.0,
    isWaterAt: (x, z) => world.groundAt.isWater(x, z, 0),
  });

  // 1) 御街干地落地漫步：不触发踏水、隐藏脚下巨剑
  sim.state.player.position = [0, 28, 320];
  sim.state.player.yaw = 0;
  assert.equal(touring.setMode('walk', { silent: true }), true);
  assert.equal(touring.isWalking, true);
  assert.equal(touring.isWaterWalking, false);
  assert.equal(dummyHero.userData.hero.sword.visible, false, '落地漫步时应隐去脚下飞剑');
  assert.ok(sim.state.player.position[1] >= 2.5, `御街漫步高度异常：${sim.state.player.position[1]}`);

  // 2) 步入汴河/金明池开阔水面：严禁沉入水底走路，自动切换仙家「踏水凌波」浮行于水面之上！
  sim.state.player.position = [-1630, 12, 340]; // 金明池开阔湖面
  assert.equal(touring.setMode('flight', { silent: true }), true);
  assert.equal(touring.setMode('walk', { silent: true }), true);
  assert.equal(touring.isWaterWalking, true, '步入开阔水域应自动催动仙家轻功「踏水凌波」');
  for (let i = 0; i < 15; i++) {
    touring.update(1 / 30, i * 0.033, { forward: 1, turn: 0 });
    assert.ok(sim.state.player.position[1] > 0.05, `踏水凌波绝不得沉入水底：y=${sim.state.player.position[1]}`);
  }

  // 3) 召唤青篷仙舟泛游金明池：严格限于水域航行，冲向东岸绝不搁浅上岸！
  assert.equal(touring.setMode('boat', { silent: true }), true);
  assert.equal(touring.isBoating, true);
  sim.state.player.yaw = Math.PI * 0.5; // 朝东岸直冲
  for (let i = 0; i < 90; i++) {
    touring.update(1 / 30, i * 0.033, { forward: 1, turn: 0 });
    assert.equal(world.groundAt.isWater(sim.state.player.position[0], sim.state.player.position[2], 0), true, '青篷仙舟严禁冲上陆地搁浅！');
  }

  // 4) 切回御剑飞行：立即恢复飞剑可见并升空
  assert.equal(touring.setMode('flight', { silent: true }), true);
  assert.equal(dummyHero.userData.hero.sword.visible, true, '重返御剑飞行时必须恢复飞剑可见');
  assert.ok(sim.state.player.position[1] >= 2.2, '收舟升空后高度应抬离水面');

  // 5) 真实三维跳跃与高低差物理回归门禁：
  //    (a) 踏水凌渡城内河道时，不得平走直接穿墙走上高出水面 2.5m 的青石岸堤路面；
  //    (b) 按空格起跳 + 空中二段轻功可优雅跃上高出河道的青石路面；
  //    (c) 御街荷花御沟平走被红杈子拦挡，按空格起跳可干净越过荷花御沟；
  //    (d) 低矮台阶/教坊司霓裳露台 (+1.2m) 平走被台壁拦挡，起跳可稳步跃上台面！
  const jumpTour = createXianxiaTouringController({
    scene: testScene,
    sim,
    heroPlayer: dummyHero,
    surfaceYAt: (x, z) => world.surfaceYAt(x, z),
    waterYAt: (x, z) => world.walkWaterYAt(x, z),
    isWaterAt: (x, z) => world.groundAt.isWater(x, z, 0),
    isWalkWaterAt: (x, z) => world.isWalkWaterAt(x, z),
  });

  // (a) 汴河河面 (x=120, z=bianCenter) 朝南岸高出河面 2.5m 的路面直走：绝不可无跳直接走上高堤！
  const bianZ = world.groundAt.bianRiverCenterZ(120);
  const bianHW = world.groundAt.bianRiverHalfWAt(120);
  sim.state.player.position = [120, 4.0, bianZ + bianHW - 3.5];
  sim.state.player.yaw = Math.PI; // 朝 +Z 南岸直走
  assert.equal(jumpTour.setMode('walk', { silent: true }), true);
  assert.equal(jumpTour.isWaterWalking, true, '汴河水面应自动踏水凌波');
  for (let i = 0; i < 45; i++) {
    jumpTour.update(1 / 30, i * 0.033, { forward: 1, turn: 0, jump: false });
  }
  assert.ok(sim.state.player.position[1] < 1.2, `凌渡城内河渠时不得无跳直接走上高出河道的岸堤路面：y=${sim.state.player.position[1]}`);

  // (b) 紧贴岸边起跳 + 二段轻功跃上南岸路面 (y ≈ 2.74)
  for (let i = 0; i < 55; i++) {
    const pressJump = i === 1 || i === 12;
    jumpTour.update(1 / 30, 2.0 + i * 0.033, { forward: 1, turn: 0, jump: pressJump });
  }
  assert.ok(sim.state.player.position[1] >= 2.4, `按空格二段轻功应能从河渠稳健跃上高岸路面：y=${sim.state.player.position[1]}`);

  // (c) 十里御街荷花双御沟 (x=+11.2, z=320)：平走被护栏阻挡，按空格+疾步/二段跃可干净飞跃至东侧便道 (x > 13.6)！
  sim.state.player.position = [8.1, 4.0, 320];
  sim.state.player.yaw = Math.PI * 0.5; // 朝 +X 跨东侧荷花御沟
  assert.equal(jumpTour.setMode('flight', { silent: true }), true);
  assert.equal(jumpTour.setMode('walk', { silent: true }), true);
  for (let i = 0; i < 20; i++) {
    jumpTour.update(1 / 30, 5.0 + i * 0.033, { forward: 1, turn: 0, jump: false });
  }
  assert.ok(sim.state.player.position[0] < 9.1, `平走应被御沟红杈子拦在沟外：x=${sim.state.player.position[0]}`);
  for (let i = 0; i < 60; i++) {
    const pressJump = i === 1 || i === 14;
    jumpTour.update(1 / 30, 6.0 + i * 0.033, { forward: 1, turn: 0, boost: true, jump: pressJump });
  }
  assert.ok(sim.state.player.position[0] > 13.6, `按空格起跳应能干净越过御街荷花窄渠抵达东侧路面：x=${sim.state.player.position[0]}`);

  // (d) 教坊司中庭低矮台基「霓裳露台」(y = 3.94, 距池面仅 +0.98m)：从东侧荷花池起跳一跃即可稳登台面！
  sim.state.player.position = [345.0, 5.0, -4.0];
  sim.state.player.yaw = -Math.PI * 0.5; // 朝 -X 面向霓裳露台
  assert.equal(jumpTour.setMode('flight', { silent: true }), true);
  assert.equal(jumpTour.setMode('walk', { silent: true }), true);
  for (let i = 0; i < 45; i++) {
    const pressJump = i === 2;
    jumpTour.update(1 / 30, 9.0 + i * 0.033, { forward: 1, turn: 0, jump: pressJump });
  }
  assert.ok(
    Math.hypot(sim.state.player.position[0] - 335, sim.state.player.position[2] - (-4)) < 9.0
      && sim.state.player.position[1] >= 3.85,
    `单次起跳应能稳登低矮台阶/露台：pos=${sim.state.player.position.map(v => v.toFixed(2)).join(',')}`,
  );
});

test('天际线式路网建筑节点图零瞬移 + 十二时辰分阶层编排 + 皇帝每日至多出巡一次 + 真实撑船鼓帆慢航审计', () => {
  // 1) 《天际线》路网与建筑节点图完整度
  assert.ok(world.trafficGraph, 'world.trafficGraph 必须暴露全城路网建筑节点图');
  assert.ok(world.trafficGraph.stats.buildingNodes >= 25, `建筑目的地节点数量不足：${world.trafficGraph.stats.buildingNodes}`);
  assert.ok(world.trafficGraph.stats.directedEdges >= 120, `路网有向边数量不足：${world.trafficGraph.stats.directedEdges}`);
  for (const cat of ['palace', 'office', 'residence_noble', 'residence_common', 'market', 'entertainment', 'dock', 'temple', 'academy', 'gate']) {
    assert.ok((world.trafficGraph.buildingsByCategory.get(cat)?.length ?? 0) >= 1, `路网缺少建筑节点分类：${cat}`);
  }

  // 2) 全城车马与行人连续 120 帧零瞬移 / 零路口闪现消失审计 (maxSingleFrameJump <= 3.2m)
  const snapMeshPositions = () => {
    const out = new Map();
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    scene.traverse(obj => {
      if (!obj.isInstancedMesh) return;
      if (
        obj.name === 'bianliang-sculpted-carriages'
        || obj.name === 'bianliang-sculpted-riders'
        || obj.name === 'bianliang-fauna-donkey'
        || obj.name.startsWith('bianliang-sculpted-crowd-')
      ) {
        const arr = new Float32Array(obj.count * 2);
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, mat);
          pos.setFromMatrixPosition(mat);
          arr[i * 2] = pos.x;
          arr[i * 2 + 1] = pos.z;
        }
        out.set(obj.name, arr);
      }
    });
    return out;
  };

  const ts = new BianliangTimeSystem({ startDay: 1, startHour: 8.5, realSecondsPerGameHour: 40 });
  world.update(0.05, 100.0, 0.0, null, ts.getSnapshot());
  let prev = snapMeshPositions();
  let maxJump = 0;
  let worstLabel = '';
  for (let f = 0; f < 100; f++) {
    const snap = ts.update(0.1);
    world.update(0.1, 100.1 + f * 0.1, snap.nightFactor, null, snap);
    const cur = snapMeshPositions();
    for (const [name, arr] of cur) {
      const pArr = prev.get(name);
      if (!pArr) continue;
      for (let i = 0; i < arr.length; i += 2) {
        const d = Math.hypot(arr[i] - pArr[i], arr[i + 1] - pArr[i + 1]);
        if (d > maxJump) {
          maxJump = d;
          worstLabel = `${name}[${i / 2}] (${pArr[i].toFixed(1)},${pArr[i + 1].toFixed(1)})->(${arr[i].toFixed(1)},${arr[i + 1].toFixed(1)})`;
        }
      }
    }
    prev = cur;
  }
  assert.ok(maxJump <= 3.2, `检测到路口或动线瞬移跳变：maxJump=${maxJump.toFixed(2)}m at ${worstLabel}`);

  // 3) 大宋十二时辰社会阶层需求分化验证（早朝官宦赴阙 > 深夜；夜市文士商贾赴瓦肆 > 破晓；贩夫早市 > 深夜）
  const dawnSnap = new BianliangTimeSystem({ startHour: 6.0 }).getSnapshot();
  const nightSnap = new BianliangTimeSystem({ startHour: 21.0 }).getSnapshot();
  const deepSnap = new BianliangTimeSystem({ startHour: 2.0 }).getSnapshot();
  assert.ok(dawnSnap.getClassSchedule('official').weights.palace > nightSnap.getClassSchedule('official').weights.palace || !nightSnap.getClassSchedule('official').weights.palace, '破晓早朝时辰官宦赴宫城朝堂权重应高于深夜');
  assert.ok(dawnSnap.getClassSchedule('porter').speedMul > deepSnap.getClassSchedule('porter').speedMul * 2.0, '破晓贩夫走卒上工节律应显著高于子丑深夜');
  assert.ok(nightSnap.getClassSchedule('scholar').weights.entertainment > dawnSnap.getClassSchedule('scholar').weights.entertainment * 2.0, '戌亥夜市文士赴樊楼/教坊/瓦肆权重应显著高于破晓');
  assert.ok(nightSnap.getClassSchedule('patrol').speedMul > dawnSnap.getClassSchedule('patrol').speedMul, '戌亥夜市巡城甲士巡夜频率应高于白昼');

  // 4) 皇帝与皇后每日至多出巡一次铁律验证（同一天回宫后不再二次出巡！）
  const ip = world.imperialProcession;
  assert.equal(ip.state.maxOutingsPerDay, 1, '皇帝与皇后每日出巡上限必须为 1 次');
  ip.summonNearZhouqiao();
  const day1Snap = new BianliangTimeSystem({ startDay: 5, startHour: 9.0 }).getSnapshot();
  ip.state.dayCycle = 5;
  ip.state.outingsToday = 1;
  // 模拟走完一整趟南巡并折返入宣德门
  for (let s = 0; s < 2600 && ip.state.phase !== 'completedForDay'; s++) {
    ip.update(0.1, 200 + s * 0.1, 0.0, day1Snap);
  }
  assert.equal(ip.state.phase, 'completedForDay', '当日圣驾巡幸礼毕归宫后应进入 completedForDay');
  // 同一天再过 300 秒绝不得再次自动出巡！
  for (let s = 0; s < 3000; s++) {
    ip.update(0.1, 500 + s * 0.1, 0.0, day1Snap);
  }
  assert.equal(ip.state.active, false, '同一日内圣驾不得多次重复出巡');
  assert.equal(ip.state.phase, 'completedForDay', '同一日内圣驾应保持回宫休整状态');

  // 5) 全城百舸撑船/摇橹实时动画 + 未烘焙鼓帆 + 真实写实船速审计 (<= 2.6 m/s)
  let animatedBoats = 0;
  let liveSailBoats = 0;
  let maxBoatLinearSpeed = 0;
  for (const b of world.boats) {
    if (b.kind === 'mooredCreek') continue;
    assert.equal(typeof b.group.userData.animate, 'function', `行舟 ${b.kind} 缺少实时船夫撑船/摇橹动画钩子`);
    animatedBoats++;
    if (b.hasSail) {
      assert.ok(b.group.getObjectByName('boat-live-sail-rig'), '帆船必须挂载独立未烘焙的实时鼓帆组件 boat-live-sail-rig');
      liveSailBoats++;
    }
    let linSpeed = 0;
    if (b.kind === 'bianRiver' || b.kind === 'wuzhangRiver' || b.kind === 'jinshuiRiver' || b.kind === 'heroRainbowBarge') {
      linSpeed = b.speed;
    } else if (b.kind === 'caiRiverFull') {
      linSpeed = b.speed * 3650;
    } else if (b.kind === 'lakeOrbit') {
      linSpeed = Math.abs(b.speed) * Math.max(b.rx, b.rz);
    }
    if (linSpeed > maxBoatLinearSpeed) maxBoatLinearSpeed = linSpeed;
  }
  assert.ok(animatedBoats >= 80, `具备实时撑船/摇橹动画的行舟数量不足：${animatedBoats}`);
  assert.ok(liveSailBoats >= 12, `具备独立迎风鼓帆的宋代漕船数量不足：${liveSailBoats}`);
  assert.ok(maxBoatLinearSpeed <= 2.6, `船只航速过快不真实：maxSpeed=${maxBoatLinearSpeed.toFixed(2)} m/s（应 <= 2.6 m/s）`);

  // 6) 圣驾出巡「跸路清道」零挡道审计（皇帝与皇后御驾经过州桥与州桥南口时，中央御道内零车马/毛驴/百姓敢拦在圣驾前！）
  ip.summonNearZhouqiao();
  const zhouCam = new THREE.Vector3(0, 26, 520);
  for (let s = 0; s < 100; s++) world.update(0.1, 800 + s * 0.1, 0.0, zhouCam);
  const pz = ip.state.z;
  const pdir = ip.state.dir;
  const zLo = pdir > 0 ? pz - 32 : pz - 58;
  const zHi = pdir > 0 ? pz + 58 : pz + 32;
  let royalWayIntruders = 0;
  const intruderSamples = [];
  const matChk = new THREE.Matrix4();
  const posChk = new THREE.Vector3();
  scene.traverse(obj => {
    if (!obj.isInstancedMesh) return;
    if (obj.name !== 'bianliang-sculpted-carriages'
      && obj.name !== 'bianliang-sculpted-riders'
      && obj.name !== 'bianliang-fauna-donkey'
      && !obj.name.startsWith('bianliang-sculpted-crowd-')) return;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, matChk);
      posChk.setFromMatrixPosition(matChk);
      if (posChk.y < -100 || posChk.y > 12) continue;
      if (Math.abs(posChk.x) < 10.5 && posChk.z >= zLo && posChk.z <= zHi) {
        royalWayIntruders++;
        if (intruderSamples.length < 6) intruderSamples.push(`${obj.name}(${posChk.x.toFixed(1)},${posChk.z.toFixed(1)})`);
      }
    }
  });
  assert.equal(royalWayIntruders, 0, `圣驾出巡中央御道 (z∈[${zLo.toFixed(0)}..${zHi.toFixed(0)}]) 出现拦驾百姓或车马：${royalWayIntruders} 处 (${intruderSamples.join('; ')})`);
});
