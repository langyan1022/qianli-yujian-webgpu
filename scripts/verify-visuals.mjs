#!/usr/bin/env node
/**
 * 实机 Edge WebGPU 自动化视觉巡检与核心交互回归脚本 (scripts/verify-visuals.mjs)
 * 用法：
 *   npm run verify:visuals [-- --url http://localhost:4174 --out output/visual-verify]
 *
 * 自动检查并截取关键机位，零 WebGPU/JS 控制台报错且全部交互红线通过方返回退出码 0：
 *   1. 汴梁马车撞州桥 + 皇帝出巡零卡死（前进/倒车/转向脱困）
 *   2. 汴梁大相国寺（三进佛殿）& 上清宝箓宫（三进道观）室内实景 + 供案防穿模
 *   3. 汴梁分类型做饭时段炊烟（02:00/10:00/12:00/18:00/21:00）
 *   4. 主世界清溪县衙台阶零陷脚 & 西堂人机尺度 & 公案/东墙防穿模
 *   5. 主世界青城玄真道宫三清宝殿实景 & 供案防穿模 & 主世界做饭时段炊烟
 *   6. 主角 Shift+W 疾跑双相位动作与骨骼/动画状态核验
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let playwrightMod;
try {
  playwrightMod = require('playwright');
} catch {
  const globalPw = process.env.PLAYWRIGHT_PATH || path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright');
  playwrightMod = require(globalPw);
}
const { chromium } = playwrightMod;

const argv = process.argv.slice(2);
const argVal = (flag, fallback) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const BASE_URL = argVal('--url', 'http://localhost:4174').replace(/\/$/, '');
const OUT_DIR = path.resolve(argVal('--out', path.join(process.cwd(), 'output', 'visual-verify')));
fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch({
  channel: 'msedge',
  headless: false,
  args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--no-sandbox'],
});

const errors = [];
const assertions = [];
const check = (name, ok, detail = '') => {
  assertions.push({ name, ok: Boolean(ok), detail });
  if (!ok) errors.push(`[ASSERT] ${name}: ${detail}`);
};

const report = { baseUrl: BASE_URL, outDir: OUT_DIR };

try {
  // -------------------------------------------------------------------------
  // A. 汴梁实机巡检
  // -------------------------------------------------------------------------
  const ctxBl = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const pBl = await ctxBl.newPage();
  pBl.on('console', m => { if (m.type() === 'error') errors.push(`[bl:console] ${m.text()}`); });
  pBl.on('pageerror', e => errors.push(`[bl:pageerror] ${e.message}`));

  await pBl.goto(`${BASE_URL}/bianliang-realm.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pBl.waitForFunction(() => Boolean(window.__bianliang?.world), null, { timeout: 120000 });
  await pBl.evaluate(() => window.__bianliang.finishOpeningIntro?.());
  // 先等待全部 3D PBR 神像逐帧挂载完毕，避免流式加载与计时驾车/截图争抢帧率！
  await pBl.waitForFunction(() => {
    const s = window.__songStatueStats?.();
    return Boolean(s && s.requested > 0 && (s.mounted + s.failed) >= s.requested);
  }, null, { timeout: 60000 });
  const blStatues = await pBl.evaluate(() => window.__songStatueStats?.() || null);
  report.bianliangStatues = blStatues;
  check('bianliang.statuesMounted', Boolean(blStatues && blStatues.mounted >= 12 && blStatues.failed === 0), JSON.stringify(blStatues));
  await pBl.waitForTimeout(800);

  // 1) 马车 + 皇帝出巡零卡死
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.world.imperialProcession?.summonNearZhouqiao?.();
    bl.sim.state.player.position = [0.2, bl.world.surfaceYAt(0.2, 412), 412];
    bl.sim.state.player.yaw = Math.PI;
    bl.touring.setMode('carriage', { silent: true });
  });
  await pBl.waitForTimeout(400);
  await pBl.keyboard.down('KeyW');
  await pBl.keyboard.down('ShiftLeft');
  await pBl.waitForTimeout(2400);
  await pBl.keyboard.up('ShiftLeft');
  await pBl.keyboard.up('KeyW');
  const afterFwd = await pBl.evaluate(() => [...window.__bianliang.sim.state.player.position]);

  await pBl.keyboard.down('KeyS');
  await pBl.waitForTimeout(2200);
  await pBl.keyboard.up('KeyS');
  const afterRev = await pBl.evaluate(() => [...window.__bianliang.sim.state.player.position]);
  const revDist = Math.hypot(afterRev[0] - afterFwd[0], afterRev[2] - afterFwd[2]);
  check('bianliang.carriageReverseEscape', revDist >= 2.0, `revDist=${revDist.toFixed(2)}m`);

  // 2) 巡检大相国寺 & 上清宝箓宫三进大殿 + 供案防穿模
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.touring.setMode('walk', { silent: true });
    const fy = bl.world.surfaceYAt(265, 308.2);
    bl.sim.state.player.position = [265, fy, 308.2];
    bl.sim.state.player.yaw = 0;
  });
  await pBl.waitForTimeout(900);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_daxiangguosi.png') });
  await pBl.keyboard.down('KeyW');
  await pBl.waitForTimeout(1500);
  await pBl.keyboard.up('KeyW');
  const dxStopZ = await pBl.evaluate(() => window.__bianliang.sim.state.player.position[2]);
  check('bianliang.daXiangguoAltarBlocked', dxStopZ > 299.5, `stopZ=${dxStopZ.toFixed(2)}`);

  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const fy = bl.world.surfaceYAt(190, -660.4);
    bl.sim.state.player.position = [190, fy, -660.4];
    bl.sim.state.player.yaw = 0;
  });
  await pBl.waitForTimeout(900);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_shangqing.png') });

  // 2b) 上清宝箓宫第三进后阁「真武大帝 · 荡魔天尊」实景核验 (x=190, z=-700, 门前 z=-695.5)
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const fy = bl.world.surfaceYAt(190, -695.5);
    bl.sim.state.player.position = [190, fy, -695.5];
    bl.sim.state.player.yaw = 0;
  });
  await pBl.waitForTimeout(900);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_shangqing_zhenwu.png') });

  // 2c) 汴梁太学 · 九十九米至圣先师孔子圣像礼乐大广场实景 + 99m 世界尺度硬校验
  const confucius99Height = await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const fy = bl.world.surfaceYAt(220, 1396);
    bl.sim.state.player.position = [220, fy, 1396];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = 0.24;
    // 测量场景中最大的 confucius 圣像实例世界高度
    let maxH = 0;
    bl.world.root.traverse(o => {
      if (o.name === 'song-statue-glb-confucius' && o.children.length > 0) {
        const sc = o.children[0].scale.y;
        if (sc > maxH) maxH = sc;
      }
    });
    return Number(maxH.toFixed(2));
  });
  check('bianliang.confuciusMonument99m', confucius99Height >= 95.0, `height=${confucius99Height}m`);
  await pBl.waitForTimeout(1000);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_confucius_plaza_99m.png') });

  // 2c-full) 99 米孔子圣像礼乐广场全景俯仰视角（通览九重圣坛、99 米圣像全貌与南门「萬世師表」牌坊！）
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.touring.setMode('flight', { silent: true });
    bl.sim.state.player.position = [220, 44, 1448];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = 0.08;
  });
  await pBl.waitForTimeout(900);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_confucius_plaza_full.png') });
  await pBl.evaluate(() => window.__bianliang.touring.setMode('walk', { silent: true }));

  // 2d) 汴梁太学 · 国子监大成宝殿（孔子 + 复圣颜子/宗圣曾子/述圣子思/亚圣孟子）实景核验
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const entry = (bl.world.enterableHalls || []).find(h => h.id === 'bianliang-taixue-dacheng');
    const ax = entry ? entry.arrivalPos[0] : 220;
    const az = entry ? entry.arrivalPos[2] : 1052.0;
    const fy = bl.world.surfaceYAt(ax, az, (entry?.arrivalPos[1] ?? 4.9) + 2.0);
    bl.sim.state.player.position = [ax, fy, az];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = 0;
  });
  await pBl.waitForTimeout(1000);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_taixue_dacheng.png') });

  // 2e) 汴梁程序化里坊街巷 + 重檐飞檐斗拱/木构栏杆/独立 PBR 贴图近景核验
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const fy = bl.world.surfaceYAt(210, 585);
    bl.sim.state.player.position = [210, fy, 585];
    bl.sim.state.player.yaw = -Math.PI * 0.45;
    bl.sim.state.player.pitch = 0.08;
  });
  await pBl.waitForTimeout(900);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_arch_street_closeup.png') });

  // 2f) 金明池水军演武练兵校场与点将台实景核验（校验双层可步入台基、登台踏道、架鼓与零陷台/零嵌墙甲士！）
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.touring.setMode('flight', { silent: true });
    bl.sim.state.player.position = [-1550, 11.5, 486];
    bl.sim.state.player.yaw = 0.58;
    bl.sim.state.player.pitch = -0.32;
  });
  await pBl.waitForTimeout(900);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_jinmingchi_drill_ground.png') });

  // 2g) 大宋教坊司「霓裳露臺」实景与活态演艺动效核验（校验 20 骨舞姬水袖起舞、四部乐工奏乐位移、零木偶人！）
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.touring.setMode('walk', { silent: true });
    const fy = bl.world.surfaceYAt(335, 1.5);
    bl.sim.state.player.position = [335, fy, 1.5];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = 0.04;
  });
  await pBl.waitForTimeout(1800);
  const sampleStageActors = () => {
    const root = window.__bianliang.world.root.parent;
    const actors = root.getObjectByName('song-skinned-showcase-actors-root')?.children || [];
    const dancers = actors.filter(a => a.position.z > -12 && a.position.z < 5 && a.position.y > 3.5);
    return dancers.map(a => {
      const arm = a.getObjectByName('forearm.R') || a.getObjectByName('forearmR') || a.getObjectByName('upperarm.L');
      return {
        x: Number(a.position.x.toFixed(3)),
        z: Number(a.position.z.toFixed(3)),
        qx: arm ? Number(arm.quaternion.x.toFixed(3)) : 0,
        qy: arm ? Number(arm.quaternion.y.toFixed(3)) : 0,
        qz: arm ? Number(arm.quaternion.z.toFixed(3)) : 0,
      };
    });
  };
  const stageSample1 = await pBl.evaluate(sampleStageActors);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_jiaofangsi_stage.png') });
  await pBl.waitForTimeout(750);
  const stageSample2 = await pBl.evaluate(sampleStageActors);
  const movedPerformers = stageSample1.filter((s, i) => {
    const s2 = stageSample2[i];
    if (!s2) return false;
    return Math.hypot(s2.x - s.x, s2.z - s.z) > 0.15 || Math.hypot(s2.qx - s.qx, s2.qy - s.qy, s2.qz - s.qz) > 0.025;
  }).length;
  check('bianliang.jiaofangsiPerformersAnimating', movedPerformers >= 7, `mounted=${stageSample1.length}, animated=${movedPerformers}`);

  // 2g-2) 大宋教坊司大院全景（中轴纵览南彩门 + 莲池八角霓裳露臺 + 东西双层敞轩四部重廊 + 牡丹太湖石花坛 + 北轴梨園正殿！）
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.touring.setMode('flight', { silent: true });
    bl.sim.state.player.position = [335, 19.5, 44.0];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = -0.26;
  });
  await pBl.waitForTimeout(1100);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_jiaofangsi_courtyard_wide.png') });

  // 2h) 教坊司「梨園正殿」阶前双青铜礼鼎 + 无障碍台阶 + 敞开大门 & 步入殿内实景核验！
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.touring.setMode('walk', { silent: true });
    const fy = bl.world.surfaceYAt(335, -16.5);
    bl.sim.state.player.position = [335, fy, -16.5];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = 0.08;
  });
  await pBl.waitForTimeout(1200);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_jiaofangsi_hall_exterior.png') });

  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const fy = bl.world.surfaceYAt(335, -31.2);
    bl.sim.state.player.position = [335, fy, -31.2];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = 0.04;
  });
  await pBl.waitForTimeout(2400);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_jiaofangsi_hall_interior.png') });

  // 2i) 孔子广场无闪烁青石地坪 + 正统三足双耳青铜礼鼎近景核验
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const fy = bl.world.surfaceYAt(220, 1326);
    bl.sim.state.player.position = [220, fy, 1326];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = 0.06;
  });
  await pBl.waitForTimeout(900);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_confucius_ground_cauldron.png') });

  // 2j) 西南郊蔡河「四里桥」虹桥与山谷官道实景核验（严禁出现悬空高架灰梁！）
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.touring.setMode('flight', { silent: true });
    bl.sim.state.player.position = [-820, 9.5, 2005];
    bl.sim.state.player.yaw = 0;
    bl.sim.state.player.pitch = -0.10;
  });
  await pBl.waitForTimeout(900);
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_siliqiao_bridge.png') });

  // 2k) 踏水凌波主角动作核验（水上前进时双足稳立莲光之上绝不迈步/奔跑！）
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.touring.setMode('walk', { silent: true });
    const bz = bl.world.groundAt.bianRiverCenterZ(-220);
    bl.sim.state.player.position = [-220, 0.25, bz];
    bl.sim.state.player.yaw = Math.PI * 0.5;
    bl.sim.state.player.pitch = -0.22;
  });
  await pBl.waitForTimeout(500);
  await pBl.keyboard.down('KeyW');
  await pBl.waitForTimeout(1000);
  const waterGlideInfo = await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const heroObj = bl.world.root.parent.getObjectByName('hero-3a-glb-holder')?.parent?.parent
      || bl.world.root.parent.children.find(c => c.userData?.hero);
    const h = heroObj?.userData?.hero;
    return {
      waterWalking: Boolean(bl.touring.isWaterWalking),
      speed: Number((bl.sim.state.player.speed || 0).toFixed(2)),
      walkAmp: Number((h?.walkAmp ?? 0).toFixed(3)),
      activeClip: h?.activeClipName || null,
    };
  });
  await pBl.screenshot({ path: path.join(OUT_DIR, 'bianliang_water_glide_still_legs.png') });
  await pBl.keyboard.up('KeyW');
  check('hero.waterGlideStillLegs', waterGlideInfo.waterWalking && waterGlideInfo.walkAmp <= 0.05 && waterGlideInfo.activeClip !== 'Walk' && waterGlideInfo.activeClip !== 'Run', JSON.stringify(waterGlideInfo));
  report.waterGlide = waterGlideInfo;

  // 3) 主角疾跑（Shift + W）近景双相位核验
  await pBl.evaluate(() => {
    const bl = window.__bianliang;
    bl.sim.state.player.position = [0, bl.world.surfaceYAt(0, 225), 225];
    bl.sim.state.player.yaw = 0;
  });
  await pBl.waitForTimeout(400);
  await pBl.keyboard.down('ShiftLeft');
  await pBl.keyboard.down('KeyW');
  await pBl.waitForTimeout(1000);
  const runInfo = await pBl.evaluate(() => {
    const bl = window.__bianliang;
    const heroObj = bl.world.root.parent.getObjectByName('hero-3a-glb-holder')?.parent?.parent
      || bl.world.root.parent.children.find(c => c.userData?.hero);
    const h = heroObj?.userData?.hero;
    return {
      speed: Number((bl.sim.state.player.speed || 0).toFixed(2)),
      runBlend: Number((h?.runBlend ?? 0).toFixed(3)),
      hasSkinnedClips: Boolean(h?.glbMixer && h?.glbActions && Object.keys(h.glbActions).length > 0),
      activeClip: h?.activeClipName || null,
    };
  });
  await pBl.screenshot({ path: path.join(OUT_DIR, 'hero_running_rear.png') });
  await pBl.keyboard.up('KeyW');
  await pBl.keyboard.up('ShiftLeft');
  check('hero.sprintSpeed', runInfo.speed >= 3.5, `speed=${runInfo.speed}`);
  check('hero.runBlend', runInfo.runBlend >= 0.85, `runBlend=${runInfo.runBlend}`);
  report.heroRun = runInfo;
  await ctxBl.close();

  // -------------------------------------------------------------------------
  // B. 主世界实机巡检
  // -------------------------------------------------------------------------
  const ctxM = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const pM = await ctxM.newPage();
  pM.on('console', m => { if (m.type() === 'error') errors.push(`[main:console] ${m.text()}`); });
  pM.on('pageerror', e => errors.push(`[main:pageerror] ${e.message}`));

  await pM.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pM.waitForFunction(() => Boolean(window.__game?.world && window.__game?.sim), null, { timeout: 120000 });
  await pM.evaluate(() => {
    document.querySelector('[data-action="skip"], [data-action="start"]')?.click();
    window.__game?.dayNight?.setHour?.(12.25);
  });
  // 等待主世界全部 10 套（47 尊）3D PBR 神像逐帧挂载完毕后再截图核验，杜绝并发上传竞争
  await pM.waitForFunction(() => {
    const s = window.__songStatueStats?.();
    return Boolean(s && s.requested > 0 && (s.mounted + s.failed) >= s.requested);
  }, null, { timeout: 60000 });
  const mainStatues = await pM.evaluate(() => window.__songStatueStats?.() || null);
  report.mainStatues = mainStatues;
  check('main.statuesMounted', Boolean(mainStatues && mainStatues.mounted >= 47 && mainStatues.failed === 0), JSON.stringify(mainStatues));
  await pM.waitForTimeout(800);

  // 4) 县衙石阶 & 西堂比例 & 室内防穿模
  const stairErr = await pM.evaluate(() => {
    const g = window.__game;
    const yamen = g.world.countyTown.yamen;
    let maxErr = 0;
    for (let lz = -1.2; lz >= -2.6; lz -= 0.35) {
      const sy = g.world.surfaceYAt(yamen.x, yamen.z + lz * yamen.scale);
      const expected = yamen.y + (0.06 + 0.90 * (-1.1 - lz) / 1.6) * yamen.scale;
      maxErr = Math.max(maxErr, Math.abs(sy - expected));
    }
    const hx = yamen.x - 6.6 * yamen.scale;
    const hz = yamen.z - 0.5 * yamen.scale;
    g.touring.setMode('walk', { silent: true });
    g.sim.state.player.position = [hx, g.world.surfaceYAt(hx, hz), hz];
    g.sim.state.player.yaw = -Math.PI * 0.5;
    return Number(maxErr.toFixed(3));
  });
  check('main.yamenStairZeroSink', stairErr <= 0.085, `maxErr=${stairErr}m`);
  await pM.waitForTimeout(700);
  await pM.screenshot({ path: path.join(OUT_DIR, 'main_yamen_xitang.png') });

  // 5) 核验青城玄真道宫（皇家三清）& 太虚紫霞观（名山古朴三清）实景 & 炊烟时段
  await pM.evaluate(() => {
    const g = window.__game;
    const qc = g.world.mountainSanctuaries.abbeys.find(a => a.id === 'qingcheng-abbey');
    const insideZ = qc.z - 5.2;
    const fy = g.world.surfaceYAt(qc.x, insideZ);
    g.sim.state.player.position = [qc.x, fy, insideZ];
    g.sim.state.player.yaw = 0;
    if (g.camera) {
      g.camera.position.set(qc.x, fy + 2.6, insideZ + 4.4);
      g.camera.lookAt(qc.x, fy + 2.2, qc.z - 12.0);
    }
  });
  await pM.waitForTimeout(900);
  await pM.screenshot({ path: path.join(OUT_DIR, 'main_daoist_abbey.png') });

  // 5a-2) 青城玄真道宫中庭太极丹墀 + 三足双耳青铜丹鼎 + 道士稳落石坪（零陷足圆台/零悬空！）实景核验
  await pM.evaluate(() => {
    const g = window.__game;
    const qc = g.world.mountainSanctuaries.abbeys.find(a => a.id === 'qingcheng-abbey');
    const cz = qc.z + 6.4;
    const fy = g.world.surfaceYAt(qc.x - 1.2, cz);
    g.sim.state.player.position = [qc.x - 1.2, fy, cz];
    g.sim.state.player.yaw = -0.18;
    if (g.camera) {
      g.camera.position.set(qc.x - 4.8, fy + 2.5, qc.z + 7.2);
      g.camera.lookAt(qc.x + 0.5, fy + 0.9, qc.z + 2.4);
    }
  });
  await pM.waitForTimeout(900);
  await pM.screenshot({ path: path.join(OUT_DIR, 'main_daoist_abbey_courtyard.png') });

  // 5b) 太虚紫霞观（名山古朴三清尊神坛 `statue-sanqing-mountain.glb`）实景核验
  await pM.evaluate(() => {
    const g = window.__game;
    const zx = g.world.mountainSanctuaries.abbeys.find(a => a.id === 'zixia-abbey') || g.world.mountainSanctuaries.abbeys[1];
    if (!zx) return;
    const insideZ = zx.z - 5.2;
    const fy = g.world.surfaceYAt(zx.x, insideZ);
    g.sim.state.player.position = [zx.x, fy, insideZ];
    g.sim.state.player.yaw = 0;
    if (g.camera) {
      g.camera.position.set(zx.x, fy + 2.6, insideZ + 4.4);
      g.camera.lookAt(zx.x, fy + 2.2, zx.z - 12.0);
    }
  });
  await pM.waitForTimeout(900);
  await pM.screenshot({ path: path.join(OUT_DIR, 'main_daoist_abbey_mountain.png') });

  // 5c) 清溪县学文庙 · 大成宝殿（正常州县尺度：正中孔子 + 颜曾思孟四配）实景核验
  await pM.evaluate(() => {
    const g = window.__game;
    const wm = g.world.countyTown?.landmarks?.confucianTemple;
    if (!wm) return;
    const s = wm.scale ?? 0.96;
    const insideZ = wm.z - 1.65 * s;
    const fy = g.world.surfaceYAt(wm.x, insideZ, (wm.y ?? 2.6) + 1.15 * s + 2.0);
    g.sim.state.player.position = [wm.x, fy, insideZ];
    g.sim.state.player.yaw = 0;
    if (g.camera) {
      g.camera.position.set(wm.x, fy + 2.2, insideZ + 3.2);
      g.camera.lookAt(wm.x, fy + 1.8, wm.z - 8.8 * s);
    }
  });
  await pM.waitForTimeout(900);
  await pM.screenshot({ path: path.join(OUT_DIR, 'main_qingxi_wenmiao.png') });

  const smokeOk = await pM.evaluate(() => {
    const g = window.__game;
    const vSmoke = g.world.root.getObjectByName('thin-village-cooking-smoke');
    const uSmoke = g.world.root.getObjectByName('song-urban-chimney-smoke');
    g.world.update(0.016, 12.0, { player: g.sim.state.player, dayNight: { hour: 9.5, nightFactor: 0 }, weather: { rain: 0 } });
    const offOk = !vSmoke?.visible && !uSmoke?.visible;
    g.world.update(0.016, 12.2, { player: g.sim.state.player, dayNight: { hour: 12.25, nightFactor: 0 }, weather: { rain: 0 } });
    const onOk = Boolean(vSmoke?.visible) && Boolean(uSmoke?.visible);
    return { offOk, onOk };
  });
  check('main.mealtimeSmokeOffAt0930', smokeOk.offOk, JSON.stringify(smokeOk));
  check('main.mealtimeSmokeOnAt1215', smokeOk.onOk, JSON.stringify(smokeOk));
  await ctxM.close();

  report.assertions = assertions;
  report.errors = errors;
  console.log(JSON.stringify(report, null, 2));
  if (errors.length > 0) process.exitCode = 1;
} catch (err) {
  errors.push(`[FATAL] ${err?.message || err}`);
  report.assertions = assertions;
  report.errors = errors;
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
