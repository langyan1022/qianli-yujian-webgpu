import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';

import {
  SongStandardNodeMaterial,
  SongLambertNodeMaterial,
  createInstancedParticleSprite,
} from '../src/tsl/material-base.js';
import {
  createSongWebGPURenderer,
  createSongRenderPipeline,
  bakeSkyPMREM,
} from '../src/tsl/webgpu-core.js';
import { createSongSkyDome, createBianliangSkyDome } from '../src/tsl/sky-node.js';
import {
  createGreatRiverTSLMaterial,
  createShorelineTSLMaterial,
  createBianliangWaterTSLMaterial,
  createWaterwheelStreamTSLMaterial,
  createWaterwheelFoamRingTSLMaterial,
} from '../src/tsl/water-node.js';
import {
  applySongMountainTSL,
  createSongRoadTSLMaterial,
  createMirrorPaddyTSLMaterial,
  createBianliangFoliageTSLMaterial,
  createWaterfrontFloraTSLMaterial,
  createForkedVeinLotusPadTSLMaterial,
  createBoatSailTSLMaterial,
  createTreasureShipSailTSLMaterial,
} from '../src/tsl/terrain-foliage-node.js';
import {
  createCrowdTSLMaterial,
  createCarriageRiderTSLMaterial,
  createBannerTSLMaterial,
  createAnimalTSLMaterial,
  createBirdFlockTSLMaterial,
} from '../src/tsl/crowd-fauna-node.js';
import {
  createMountainCloudLayer,
  createWaterfallCascadeTSLMaterial,
  createAlpineTarnTSLMaterial,
  createStarfieldSprite,
  createFireflySprite,
} from '../src/tsl/vfx-world-node.js';
import {
  createAirRibbonTSLMaterial,
  createWaterVWakeTSLMaterial,
  createGateRingTSLMaterial,
  createTaijiBaguaPortalTSLMaterial,
  createEtherealLoongTSLMaterial,
  createProtectiveQiShieldTSLMaterial,
  createQiShockRingTSLMaterial,
} from '../src/tsl/vfx-flight-aura-node.js';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const srcDir = path.join(rootDir, 'src');

function collectJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectJsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) results.push(full);
  }
  return results;
}

test('Three.js r188dev WebGPU + TSL + RenderPipeline 依赖与版本校验', () => {
  assert.ok(String(THREE.REVISION).startsWith('188'), `应使用 Three.js r188+，实际 REVISION=${THREE.REVISION}`);
  assert.equal(typeof THREE.WebGPURenderer, 'function');
  assert.equal(typeof THREE.RenderPipeline, 'function');
  assert.equal(typeof TSL.reflector, 'function');
  assert.equal(typeof TSL.pass, 'function');
  assert.equal(typeof createSongWebGPURenderer, 'function');
  assert.equal(typeof createSongRenderPipeline, 'function');
  assert.equal(typeof bakeSkyPMREM, 'function');
});

test('全量 src 零遗留 WebGLRenderer / ShaderMaterial / RawShaderMaterial / onBeforeCompile / requestPointerLock', () => {
  const files = collectJsFiles(srcDir);
  assert.ok(files.length >= 40, `源码文件数应 >= 40，实际 ${files.length}`);
  const banned = /\b(WebGLRenderer|ShaderMaterial|RawShaderMaterial|onBeforeCompile|requestPointerLock)\b/;
  const offenders = [];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (banned.test(line)) {
        offenders.push(`${path.relative(rootDir, file)}:${idx + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(offenders, [], `严禁残留任何旧版 WebGL/GLSL/鼠标锁定代码:\n${offenders.join('\n')}`);

  assert.equal(fs.existsSync(path.join(srcDir, 'water-webgpu.js')), false, '必须彻底废弃旧版实验 water-webgpu.js');
  assert.equal(fs.existsSync(path.join(srcDir, 'webgpu-scene.js')), false, '必须彻底废弃旧版实验 webgpu-scene.js');
  assert.equal(fs.existsSync(path.join(srcDir, 'crimson-loong-engine.js')), false, '必须彻底移除旧版 crimson-loong-engine.js');
});

test('所有核心原生 TSL 材质与多像素 WebGPU 粒子系统构造无报错且挂载合法节点', () => {
  const std = new SongStandardNodeMaterial({ color: 0x3b6e56 });
  assert.equal(std.isSongStandardNodeMaterial, true);
  assert.equal(std.isMeshStandardMaterial, true);
  const lamb = new SongLambertNodeMaterial({ color: 0xffffff });
  assert.equal(lamb.isSongLambertNodeMaterial, true);

  const songSky = createSongSkyDome();
  assert.ok(songSky.mesh.isMesh && songSky.skyUniforms.uSunDir?.isNode);
  const blSky = createBianliangSkyDome();
  assert.ok(blSky.mesh.isMesh && blSky.uniforms.uNightFactor?.isNode);

  const greatRiver = createGreatRiverTSLMaterial({ usePlanarReflection: true });
  assert.ok(greatRiver.material.isNodeMaterial && greatRiver.reflection?.target);
  assert.ok(
    greatRiver.material.uniforms.uSkyHorizon?.isNode
      && greatRiver.material.uniforms.uFogColor?.isNode
      && greatRiver.material.uniforms.uFogNear?.isNode
      && greatRiver.material.uniforms.uFogFar?.isNode,
    '大江材质应具备远景天际与雾色过渡 uniform',
  );
  const shoreMat = createShorelineTSLMaterial(greatRiver.material.uniforms.time);
  assert.ok(shoreMat.isNodeMaterial);
  const blWater = createBianliangWaterTSLMaterial({ usePlanarReflection: true });
  assert.ok(blWater.isNodeMaterial && blWater.userData.reflector?.target);
  const wwChute = createWaterwheelStreamTSLMaterial({ mode: 'chute', flowAxis: 'u' });
  const wwBasin = createWaterwheelStreamTSLMaterial({ mode: 'basin' });
  const wwCascade = createWaterwheelStreamTSLMaterial({ mode: 'cascade' });
  const wwFoam = createWaterwheelFoamRingTSLMaterial({ isRiverChurn: false });
  assert.ok(wwChute.isSongStandardNodeMaterial && wwChute.uniforms.uTime?.isNode);
  assert.ok(wwBasin.isSongStandardNodeMaterial && wwCascade.isNodeMaterial && wwFoam.isNodeMaterial);

  const mtn = applySongMountainTSL(new SongStandardNodeMaterial(), { isEarth: false });
  assert.ok(typeof mtn.postDiffuseColorNode === 'function');
  assert.ok(createSongRoadTSLMaterial('flagstone').isSongStandardNodeMaterial);
  assert.ok(createMirrorPaddyTSLMaterial().isSongStandardNodeMaterial);
  assert.ok(createBianliangFoliageTSLMaterial(null, 0.3, 0.85).positionNode);
  assert.ok(createWaterfrontFloraTSLMaterial().positionNode);
  assert.ok(createForkedVeinLotusPadTSLMaterial().postDiffuseColorNode);
  assert.ok(createBoatSailTSLMaterial().localPositionNode);
  assert.ok(createTreasureShipSailTSLMaterial().localPositionNode);

  const tU = TSL.uniform(0);
  assert.ok(createCrowdTSLMaterial(tU).localPositionNode);
  assert.ok(createCarriageRiderTSLMaterial(tU, { isCarriage: true }).localPositionNode);
  assert.ok(createBannerTSLMaterial(tU).localPositionNode);
  assert.ok(createAnimalTSLMaterial(tU).localPositionNode);
  assert.ok(createBirdFlockTSLMaterial(tU).localPositionNode);

  const dummyTex = new THREE.DataTexture(new Uint8Array(16), 2, 2);
  const clouds = createMountainCloudLayer({
    name: 'test-clouds',
    centers: [[0, 100, 0, 40, 16]],
    cloudTexture: dummyTex,
    uTime: tU,
    uCloudDark: TSL.uniform(new THREE.Color(0x99aaaa)),
    uCloudLit: TSL.uniform(new THREE.Color(0xfefefe)),
  });
  assert.ok(clouds.sprite.isSprite && clouds.sprite.count === 3);
  assert.ok(createWaterfallCascadeTSLMaterial().uniforms.uTime?.isNode);
  assert.ok(createAlpineTarnTSLMaterial().uniforms.uTime?.isNode);

  const stars = createStarfieldSprite({
    positions: new Float32Array(30),
    colors: new Float32Array(30),
    sizes: new Float32Array(10),
    phases: new Float32Array(10),
  });
  assert.equal(stars.sprite.isSprite, true);
  assert.equal(stars.sprite.count, 10);

  const fireflies = createFireflySprite({
    offsets: new Float32Array(18),
    phases: new Float32Array(6),
  });
  assert.equal(fireflies.sprite.isSprite, true);

  assert.ok(createAirRibbonTSLMaterial({
    origin: new THREE.Vector3(),
    direction: new THREE.Vector3(0, 0, -1),
    right: new THREE.Vector3(1, 0, 0),
    up: new THREE.Vector3(0, 1, 0),
  }).positionNode);
  assert.ok(createWaterVWakeTSLMaterial().uniforms.uTime?.isNode);
  assert.ok(createGateRingTSLMaterial(new THREE.Vector2(8, 8), 0.05, 0, 0.5).positionNode);
  assert.ok(createTaijiBaguaPortalTSLMaterial().uniforms.uSpin?.isNode);
  assert.ok(createEtherealLoongTSLMaterial({ uTime: tU, uIntensity: tU }, false).uniforms.uTime?.isNode);
  const qiShieldMat = createProtectiveQiShieldTSLMaterial();
  assert.ok(qiShieldMat.positionNode && qiShieldMat.uniforms.uSpeedTier?.isNode && qiShieldMat.uniforms.uAltFactor?.isNode);
  const qiRingMat = createQiShockRingTSLMaterial();
  assert.ok(qiRingMat.colorNode && qiRingMat.uniforms.uAltFactor?.isNode);

  const testSprite = createInstancedParticleSprite({
    count: 4,
    positions: new Float32Array(12),
    buildNodes: ({ attrs }) => ({
      positionNode: attrs.position,
      sizeNode: TSL.float(1.0),
      colorNode: TSL.vec3(1, 1, 1),
      opacityNode: TSL.float(1.0),
    }),
  });
  assert.equal(testSprite.sprite.isSprite, true);
  assert.equal(testSprite.sprite.count, 4);

  // 回归门禁：
  // 1) 夜空星辰必须采用等角投影圆形星点（绝无块状 floor(d.mul(215)) 方块星空）
  const skySrc = fs.readFileSync(path.join(srcDir, 'tsl', 'sky-node.js'), 'utf8');
  assert.equal(skySrc.includes('floor(d.mul(215'), false, 'sky-node.js 不得使用块状体素网格星空');
  assert.ok(skySrc.includes('evalStarLayer') && skySrc.includes('atan(uFace)'), 'sky-node.js 应使用等角圆形星点星空');

  // 2) 赤龙秘境保留原版独立演出版 public/crimson-loong-realm.html（不改 WebGPU）
  assert.equal(fs.existsSync(path.join(rootDir, 'public', 'crimson-loong-realm.html')), true, '应保留原版 public/crimson-loong-realm.html');

  // 3) 汴梁宫殿主殿与东西配殿必须采用多层须弥座台基 + 四面青白石雕花护栏望柱，且严守北宋青灰瓦+青碧翠绿琉璃脊（非明清金黄大红！）
  const blFiles = [
    path.join(srcDir, 'song-imperial-bianliang.js'),
    ...collectJsFiles(path.join(srcDir, 'bianliang')),
  ];
  const blSrc = blFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');
  assert.ok(blSrc.includes('addStoneBalustradeSeg') && blSrc.includes('Math.max(2, tiers)'), '主要宫殿台基必须为多层并配青白石护栏');
  assert.ok(blSrc.includes('songPalaceTile') && blSrc.includes('songEmeraldGlaze') && !blSrc.includes('imperialGoldTile'), '宋宫屋瓦应为青灰筒板瓦配青碧翠绿琉璃脊饰，绝非明清金黄大顶');
  assert.ok(blSrc.includes('buildSongCaiLouHuanMen') && blSrc.includes('barbicanStyle') && blSrc.includes('buildBrickArchPortal'), '应包含《清明上河图》竹木彩楼欢门、两类北宋真实瓮城与砖券圆弧拱门洞');
});

test('WGSL 安全门禁：全量 src/tsl 零倒序 smoothstep(HIGH, LOW) 且离剑切泛舟/漫步彻底清空全部御剑特效', async () => {
  const tslDir = path.join(srcDir, 'tsl');
  const tslFiles = collectJsFiles(tslDir);
  const inverted = [];
  const re = /smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,/g;
  for (const file of tslFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(line)) !== null) {
        if (Number(m[1]) >= Number(m[2])) {
          inverted.push(`${path.relative(rootDir, file)}:${idx + 1}: smoothstep(${m[1]}, ${m[2]}, ...)`);
        }
      }
    });
  }
  assert.deepEqual(inverted, [], `WGSL 规范禁止 smoothstep(low >= high) 未定义行为:\n${inverted.join('\n')}`);

  const { FlightEffects } = await import('../src/effects.js');
  const scene = new THREE.Scene();
  const effects = new FlightEffects(scene, () => -4);
  effects.update(0.2, 1.0, {
    player: { position: [0, 4, 0], velocity: [0, 0, -70], yaw: 0, pitch: 0, bank: 0, speed: 70, boosting: true },
  });
  assert.equal(effects.qiShield.visible, true, '高速御剑时应开启护体罡气罩');
  effects.setActive(false);
  assert.equal(effects.qiShield.visible, false, '离剑后必须隐藏护体罡气罩');
  assert.equal(effects.air.visible, false, '离剑后必须隐藏气流丝带');
  assert.equal(effects.airOuter.visible, false, '离剑后必须隐藏外层气流光晕');
  assert.equal(effects.trace.visible, false, '离剑后必须隐藏剑痕');
  assert.equal(effects.rippleMesh.visible, false, '离剑后必须隐藏镇水涟漪');
  assert.equal(effects.waterWake.visible, false, '离剑后必须隐藏御剑破浪尾迹');
  assert.equal(effects.sprayWings.visible, false, '离剑后必须隐藏御剑双翼水幕');
  assert.equal(effects.mist.visible, false, '离剑后必须隐藏御剑水雾粒子');
  assert.ok(effects.qiRings.every(r => !r.mesh.visible), '离剑后必须隐藏全部破空气浪环');
});
