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
  precompileSceneMaterialsAsync,
  precompileObjectAsync,
  registerActiveWebGPUContext,
  bakeSkyPMREM,
  createSkyBaker,
  skyReflection,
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
  assert.equal(typeof THREE.WebGPURenderer.prototype.updateFrame, 'function', '需要含手动帧控制的 r188dev 快照');
  assert.equal(typeof TSL.orthonormalBasis, 'function');
  assert.equal(typeof THREE.RenderPipeline, 'function');
  assert.equal(typeof TSL.reflector, 'function');
  assert.equal(typeof TSL.pass, 'function');
  assert.equal(typeof createSongWebGPURenderer, 'function');
  assert.equal(typeof createSongRenderPipeline, 'function');
  assert.equal(typeof bakeSkyPMREM, 'function');
});

test('昼夜反射共用强度和天空立方体，独立环境仍能换图', t => {
  const a = new THREE.CubeRenderTarget(256);
  const b = new THREE.CubeRenderTarget(256);
  const shared = new THREE.Scene();
  shared.environmentIntensity = .37;
  const reflections = skyReflection(shared);
  assert.equal(reflections.strength.groupNode, TSL.renderGroup);
  assert.equal(reflections.strength.value, .37);
  const pass = t.mock.method(THREE.PMREMGenerator.prototype, 'fromScene',
    (_scene, _blur, _near, _far, options) => options.renderTarget ?? a);
  const material = new THREE.MeshBasicNodeMaterial();
  const sky = createSkyBaker({}, material);
  const target = sky.bake();
  reflections.setMap(target.texture);
  const binding = shared.environmentNode;
  assert.equal(shared.environmentIntensity, 1);
  reflections.strength.value = .14;
  const night = sky.bake({renderTarget: target});
  reflections.setMap(night.texture);
  assert.equal(pass.mock.calls[0].this, pass.mock.calls[1].this);
  assert.equal(pass.mock.calls[1].arguments[4].renderTarget, a);
  assert.equal(shared.environmentNode, binding);
  assert.equal(reflections.strength.value, .14);
  reflections.setMap(b.texture);
  assert.equal(shared.environment, b.texture);
  assert.notEqual(shared.environmentNode, binding);
  sky.dispose();
  a.dispose();
  b.dispose();
  material.dispose();
});

test('高画质切换复用场景深度，保留昼夜光晕参数，释放后可重建', t => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const direct = t.mock.fn();
  const renderer = { backend: { isWebGPUBackend: true }, render: direct };
  const composed = t.mock.method(THREE.RenderPipeline.prototype, 'render', () => {});
  const pipe = createSongRenderPipeline(renderer, scene, camera, { enabled: false });
  pipe.setBloom({ strength: .23, radius: .42, threshold: .96 });
  pipe.render();
  assert.equal(direct.mock.callCount(), 1);
  assert.equal(pipe.scenePass, null);
  pipe.setEnabled(true);
  pipe.render();
  assert.equal(pipe.isActive(), true);
  assert.equal(composed.mock.callCount(), 1);
  const pass = pipe.scenePass;
  assert.equal(pass.renderTarget.texture.colorSpace, THREE.ColorManagement.workingColorSpace);
  assert.equal(pass.getTextureNode('depth'), pipe.contact.depthNode);
  assert.equal(pipe.filter.depthNode, pipe.contact.depthNode);
  assert.equal(pipe.filter.inputNode, pipe.contact.getTextureNode());
  assert.equal(pipe.filter.camera, camera);
  assert.equal(pipe.bloomNode.strength.value, .23);
  assert.equal(pipe.bloomNode.threshold.value, .96);
  pipe.setEnabled(false);
  pipe.render();
  assert.equal(pipe.isActive(), false);
  assert.equal(direct.mock.callCount(), 2);
  pipe.setBloom({ strength: .04, threshold: 1.62 });
  pipe.setEnabled(true);
  pipe.render();
  assert.equal(pipe.scenePass, pass);
  assert.equal(pipe.bloomNode.strength.value, .04);
  pipe.dispose();
  assert.equal(pipe.contact, null);
  assert.equal(pipe.isActive(), false);
  pipe.render();
  assert.notEqual(pipe.scenePass, pass);
  assert.equal(composed.mock.callCount(), 3);
  pipe.dispose();
});

test('场景与深度保留原生 4K，仅限制模糊层，缩回窗口后恢复常规采样', t=>{
  let width=3840,height=2160;
  const renderer={
    backend:{isWebGPUBackend:true}, getDrawingBufferSize:v=>v.set(width,height),
  };
  t.mock.method(THREE.RenderPipeline.prototype,'render',()=>{});
  const pipe=createSongRenderPipeline(renderer,new THREE.Scene(),new THREE.PerspectiveCamera());
  pipe.render();
  const pass=pipe.scenePass;
  assert.equal(pass.getResolutionScale(),1);
  assert.equal(pass.getTextureNode('depth'),pipe.contact.depthNode);
  assert.equal(pipe.contact.samples.value,12);
  assert.equal(pipe.filter.iterations,2);
  assert.equal(pipe.contact.resolutionScale,1/3);
  assert.equal(pipe.bloomNode.getResolutionScale(),2/9);
  width=1920;height=1080;
  pipe.render();
  assert.equal(pipe.scenePass,pass);
  assert.equal(pipe.contact.resolutionScale,.5);
  assert.equal(pipe.bloomNode.getResolutionScale(),1/3);
  pipe.dispose();
});

test('汴京预热仅上传同一材质和顶点格式的一个建筑样本，过场后恢复可见性',async()=>{
  const scene=new THREE.Scene(),root=new THREE.Group(),camera=new THREE.PerspectiveCamera();
  scene.add(root);
  const stone=new THREE.MeshStandardMaterial(),geometry=new THREE.PlaneGeometry();
  const wall=new THREE.Mesh(geometry,stone),second=wall.clone(),trim=wall.clone();
  trim.geometry=geometry.clone();
  trim.geometry.deleteAttribute('uv');
  const other=wall.clone(),scarf=wall.clone(),room=wall.clone(),portal=wall.clone();
  other.material=stone.clone();
  scarf.morphTargetInfluences=[0];
  room.visible=false;
  const group=wall.clone();
  group.add(new THREE.Object3D());
  const stalls=new THREE.InstancedMesh(geometry,stone,4);
  root.add(wall,second,other,trim,scarf,room,group,stalls);
  scene.add(portal);
  const samples=[];
  const renderer={async compileAsync(){
    await Promise.resolve();
    const shown=[];
    scene.traverseVisible(o=>{if(o.isMesh)shown.push(o);});
    samples.push([shown,wall.frustumCulled]);
  }};
  for(const sampleStatic of [true,false]){
    await precompileSceneMaterialsAsync(renderer,scene,camera,[],{visibleRoot:root,sampleStatic});
    assert.ok(wall.visible&&second.visible&&wall.frustumCulled&&!room.visible);
    assert.equal(stalls.count,4);
  }
  const normal=[wall,second,other,trim,scarf,group,stalls,portal];
  assert.deepEqual(samples[0],[normal.filter(o=>o!==second),false]);
  assert.deepEqual(samples[1],[normal,false]);
});

test('预编译复用游戏 HDR 缓冲，在下一帧前归还目标，关闭后处理时不额外分配', async()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  let target=null;
  const seen=[],renderer={
    backend:{isWebGPUBackend:true},samples:4,
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget:t=>{target=t;},
    async compileAsync(){seen.push(target);await Promise.resolve();seen.push(target);},
  };
  const pipe=createSongRenderPipeline(renderer,scene,camera);
  const compile=()=>precompileSceneMaterialsAsync(renderer,scene,camera);
  const task=compile();
  assert.equal(target,null);
  await task;
  assert.ok(pipe.scenePass);
  assert.equal(seen[0],pipe.scenePass.renderTarget);
  assert.equal(seen[0].samples,4);
  assert.equal(seen[1],null);
  pipe.setEnabled(false);
  await compile();
  assert.equal(seen[2],null);
  pipe.setEnabled(true);
  const mirror=new THREE.RenderTarget(1,1);
  target=mirror;
  await compile();
  assert.equal(seen[4],mirror);
  assert.equal(target,mirror);
  mirror.dispose();
  pipe.dispose();
});

test('每组动态村民的形变纹理单独预热，复用场景通道上下文并即时归还渲染状态', async()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const mat=new THREE.MeshStandardMaterial(),geo=new THREE.BoxGeometry();
  geo.morphAttributes.position=[geo.attributes.position.clone()];
  let target=null;
  const jobs=[];
  const renderer={
    isRenderer:true,_callDepth:-1,backend:{isWebGPUBackend:true},samples:0,
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget:t=>{target=t;},
    async compileAsync(mesh){
      jobs.push([mesh,target,this._callDepth,mesh.count,mesh.visible]);
      await Promise.resolve();
      jobs.push([target,this._callDepth]);
    },
  };
  const pipe=createSongRenderPipeline(renderer,scene,camera);
  registerActiveWebGPUContext(renderer,scene,camera);
  const crowd=()=>{
    const m=new THREE.InstancedMesh(geo,mat,2);
    m.setMorphAt(0,{morphTargetInfluences:[1]});
    m.count=0;
    m.visible=false;
    return m;
  };
  const a=crowd(),b=crowd();
  await Promise.all([a,b,a].map(precompileObjectAsync));
  const hdr=pipe.scenePass.renderTarget;
  assert.deepEqual(jobs,[[a,hdr,0,1,true],[null,-1],[b,hdr,0,1,true],[null,-1]]);
  assert.equal(a.count,0);
  assert.equal(b.visible,false);
  assert.equal(geo.drawRange.count,Infinity);
  // Ordinary instanced props still share the same preflight.
  pipe.setEnabled(false);
  const plain=new THREE.BoxGeometry();
  const p=new THREE.InstancedMesh(plain,mat,2);
  const q=new THREE.InstancedMesh(plain,mat,2);
  await Promise.all([p,q].map(precompileObjectAsync));
  assert.deepEqual(jobs.slice(4),[[p,null,-1,1,true],[null,-1]]);
  pipe.dispose();
  for(const m of [a,b,p,q])m.dispose();
  geo.dispose();
  plain.dispose();
  mat.dispose();
});

test('预览页关闭后处理时，切换高画质仍保持直接渲染', t => {
  const renderer = { backend: { isWebGPUBackend: true }, render: t.mock.fn() };
  const pipe = createSongRenderPipeline(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), { available: false });
  pipe.setEnabled(true);
  pipe.render();
  assert.equal(pipe.isActive(), false);
  assert.equal(pipe.scenePass, null);
  assert.equal(renderer.render.mock.callCount(), 1);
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
  const cloudSky = createSongSkyDome({cloudSky:true});
  assert.ok(cloudSky.material.colorNode.isNode);
  cloudSky.material.dispose();
  cloudSky.mesh.geometry.dispose();
  const blSky = createBianliangSkyDome();
  assert.ok(blSky.mesh.isMesh && blSky.uniforms.uNightFactor?.isNode);

  const greatRiver = createGreatRiverTSLMaterial({ usePlanarReflection: true });
  assert.equal(greatRiver.material.uniforms.uWakeTrail.value.length,16);
  assert.equal(greatRiver.material.uniforms.uActivityCenters.value.length,12);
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
